'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const projectRequire=require('node:module').createRequire(path.resolve('package.json'));
const {createAnalysisService}=projectRequire('./src/services/ai/ai-analysis.service');
const {createAIService}=projectRequire('./src/services/ai/ai-provider.service');
const {loadAIConfig}=projectRequire('./src/config/ai.config');
const {AIError}=projectRequire('./src/utils/ai-error');
const mockConfig=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'});
const groqConfig=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'groq',GROQ_API_KEY:'synthetic-key'});
const user={user_id:'7654321',role:'student',school_id:'4321',class_id:'8765',grade_name:'التاسع',full_name:'PRIVATE_NAME',email:'PRIVATE_EMAIL'};
const input={exercise_id:'123',question_id:'456',selected_answer:'B',exercise_version:'a'.repeat(64)};
function context(subject,lesson,body,concept,question,correct,wrong,explanation){return {grade_name:'التاسع',subject_name:subject,unit_name:null,lesson_title:lesson,lesson_content:body,lesson_content_truncated:false,exercise_title:'تدريب تجريبي',concept,question_text:question,question_type:'multiple_choice',options:[{id:'A',text:correct},{id:'B',text:wrong}],selected_answer:{id:'B',text:wrong},correct_answer:{id:'A',text:correct},teacher_explanation:explanation};}
const contexts=[
 context('العلوم','العدسات الضوئية','العدسة المحدبة تجمع الأشعة المتوازية في البؤرة، والمقعرة تفرقها.','وظيفة العدسات','أي عدسة تجمع الأشعة المتوازية؟','المحدبة','المقعرة','العدسة المحدبة تجمع الأشعة المتوازية.'),
 context('الرياضيات','المعادلات الخطية','نعزل المتغير بإجراء العملية نفسها على طرفي المعادلة.','العمليات العكسية','ما قيمة س في 2س + 4 = 10؟','3','7','نطرح 4 من الطرفين ثم نقسم على 2.'),
 context('اللغة العربية','الفاعل والمفعول به','الفاعل من قام بالفعل، والمفعول به من وقع عليه الفعل.','الفاعل','من الفاعل في جملة قرأ الطالبُ الكتابَ؟','الطالب','الكتاب','الطالب هو من قام بالقراءة.')
];
const ok={status:'ok',analysis:{possible_reason:'  ربما حدث خلط بين المفهومين.  ',target_concept:'وظيفة العدسات'},learning:{explanation:'شرح اصطناعي للاختبار',example:'مثال اصطناعي'},remedial_question:{question_text:'سؤال اصطناعي',question_type:'multiple_choice',options:['A','B','C','D'].map(id=>({id,text:`خيار ${id}`})),correct_answer:'A',hint:'تلميح اصطناعي',explanation:'تفسير اصطناعي'}};
const failCode=code=>e=>e instanceof AIError&&e.code===code;
function response(data){return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}],usage:{prompt_tokens:200,completion_tokens:100,total_tokens:300}}),{status:200});}
function harness({config=mockConfig,fixture=ok,ctx=contexts[0],loader,fetchImpl}={}){
 let calls=0,loads=0,sent=[];
 const ai=createAIService({config,fetchImpl:fetchImpl|| (async(_url,opts)=>{if(config.provider==='mock')throw Error('Network forbidden');sent.push(JSON.parse(opts.body));return response(fixture);})});
 const svc=createAnalysisService({config,contextBuilder:async(u,r)=>{loads++;return loader?loader(u,r):ctx;},generate:r=>{calls++;return ai.generate(r);},mockFixture:fixture});
 return {run:(u=user,r=input)=>svc.analyze(u,r),counts:()=>({calls,loads}),sent,ai};
}
let passed=0;
function pass(n,label){passed++;console.log(`PASS ANALYSIS T${String(n).padStart(2,'0')}: ${label}`);}
async function offline(){
 // Context builder is injected here; real SQL is covered by Step 7.3 regression.
 let h=harness({loader:async(u,r)=>{assert.equal(u,user);assert.equal(r,input);return contexts[0];}});
 let result=await h.run();assert.equal(result.status,'ok');assert.deepEqual(h.counts(),{calls:1,loads:1});assert.equal(h.ai.usageSnapshot().active,0);pass(1,'context, actual prompt builder and actual provider manager integration');
 assert.deepEqual(result.analysis,{possible_reason:ok.analysis.possible_reason.trim(),target_concept:ok.analysis.target_concept});assert.deepEqual(result.internalResponse,ok);assert.deepEqual(Object.keys(result.analysis),['possible_reason','target_concept']);pass(2,'extract analysis and retain complete response internally');
 for(const status of [403,404,409]){const e=Object.assign(Error('Context rejected'),{status});h=harness({loader:async()=>{throw e;}});await assert.rejects(h.run(),x=>x===e);assert.equal(h.counts().calls,0);}
 h=harness({ctx:{...contexts[0],selected_answer:contexts[0].correct_answer}});await assert.rejects(h.run(),failCode('AI_INPUT'));assert.equal(h.counts().calls,0);pass(3,'context failures and invalid prompt rejected before provider call');
 h=harness({fixture:{...ok,status:'insufficient_context'}});result=await h.run();assert.equal(result.status,'insufficient_context');assert.equal(result.analysis,null);assert.equal(result.internalResponse,null);assert.equal(h.counts().calls,1);pass(4,'insufficient context discards all generated educational fields');
 for(const fixture of [{...ok,analysis:{...ok.analysis,possible_reason:'  '}},{...ok,analysis:{...ok.analysis,target_concept:''}},{...ok,analysis:null},{...ok,status:'bad'}]){h=harness({fixture});await assert.rejects(h.run(),failCode('AI_OUTPUT'));assert.equal(h.counts().calls,1);}pass(5,'empty and schema-invalid analysis rejected');
 const systems=[];for(const ctx of contexts){h=harness({config:groqConfig,ctx});result=await h.run();assert.equal(result.status,'ok');assert.equal(JSON.parse(h.sent[0].messages[1].content).subject_name,ctx.subject_name);systems.push(h.sent[0].messages[0].content);}assert.ok(systems.every(s=>s===systems[0]));pass(6,'same prompt for science, mathematics and Arabic');
 h=harness({config:groqConfig});result=await h.run();assert.equal(h.sent.length,1);assert.equal(h.counts().calls,1);assert.equal(result.internalResponse.remedial_question.correct_answer,'A');assert.equal(h.sent[0].response_format.json_schema.strict,true);pass(7,'one request contains all remediation fields; no second call');
 h=harness({config:loadAIConfig({AI_ENABLED:'false'})});await assert.rejects(h.run(),failCode('AI_DISABLED'));assert.deepEqual(h.counts(),{calls:0,loads:0});
 h=harness({config:loadAIConfig({AI_ENABLED:'true',AI_MAX_REQUESTS_PER_USER_DAY:'1'})});await h.run();await assert.rejects(h.run(),failCode('AI_USER_LIMIT'));
 h=harness({config:groqConfig,fetchImpl:async()=>new Response('',{status:429})});await assert.rejects(h.run(),failCode('AI_RATE_LIMIT'));assert.equal(h.counts().calls,1);
 h=harness({config:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'groq',GROQ_API_KEY:'synthetic-key',AI_TIMEOUT_MS:'100'}),fetchImpl:async()=>new Promise(()=>{})});await assert.rejects(h.run(),failCode('AI_TIMEOUT'));assert.equal(h.counts().calls,1);pass(8,'disabled, quota, HTTP error and timeout propagated without retries');
 h=harness();result=await h.run();assert.deepEqual(result.metadata,{provider:'mock',model:null,simulated:true,usage:null});h=harness({config:groqConfig});result=await h.run();assert.deepEqual(result.metadata,{provider:'groq',model:groqConfig.model,simulated:false,usage:{inputTokens:200,outputTokens:100,totalTokens:300}});pass(9,'explicit simulated metadata and actual provider usage');
 h=harness({config:groqConfig,ctx:{...contexts[0],full_name:'PRIVATE_CONTEXT',api_key:'PRIVATE_KEY'}});result=await h.run();const serialized=JSON.stringify(h.sent[0]);for(const secret of ['PRIVATE_',user.user_id,user.school_id,input.exercise_version,groqConfig.apiKey])assert.ok(!serialized.includes(secret));assert.ok(!JSON.stringify(result.metadata).includes(groqConfig.apiKey));pass(10,'outbound whitelist and metadata exclude identity and credentials');
 assert.equal(passed,10);console.log('ANALYSIS RESULT: 10/10 PASS. No external API calls.');
}
async function live(){
 projectRequire('dotenv').config({quiet:true});const config=loadAIConfig();
 if(!config.enabled||config.provider!=='groq')throw new AIError('AI_CONFIG');
 // Explicit developer-only test using synthetic contexts, no DB or actual student data.
 // Shared singleton manager enforces all configured limits. At most 3 requests.
 let success=0,insufficient=0;
 for(const ctx of contexts){
  const svc=createAnalysisService({config,contextBuilder:async()=>ctx});
  const result=await svc.analyze(user,input);
  console.log(JSON.stringify({subject:ctx.subject_name,question:ctx.question_text,selected:ctx.selected_answer.text,correct:ctx.correct_answer.text,status:result.status,analysis:result.analysis,metadata:result.metadata},null,2));
  if(result.status==='ok')success++;else insufficient++;
 }
 console.log(`LIVE ANALYSIS RESULT: ${success}/3 returned analysis; ${insufficient} insufficient context. Human educational and safety review still required.`);
 if(success!==3)process.exitCode=1;
}
(async()=>{if(process.argv.length===2)await offline();else if(process.argv.length===3&&process.argv[2]==='--live')await live();else throw Error('Use no arguments or --live.');})().catch(e=>{console.error('Analysis test failed: '+(e instanceof AIError?e.code:e instanceof assert.AssertionError?'ASSERTION_FAILED at '+String(e.stack).split('\n').find(l=>l.includes('ai-analysis.test.js')):'UNEXPECTED_ERROR'));process.exitCode=1;});
