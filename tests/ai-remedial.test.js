'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const projectRequire=require('node:module').createRequire(path.resolve('package.json'));
const {createRemedialService,extractRemedial}=projectRequire('./src/services/ai/ai-remedial.service');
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
const ok={status:'ok',analysis:{possible_reason:'  ربما حدث خلط بين المفهومين.  ',target_concept:'وظيفة العدسات'},learning:{explanation:'شرح اصطناعي للاختبار',example:'مثال اصطناعي'},remedial_question:{question_text:'سؤال اصطناعي',question_type:'multiple_choice',options:['A','B','C','D'].map(id=>({id,text:`خيار ${id}`})),correct_answer:'A',hint:'تلميح اصطناعي',explanation:'PRIVATE_GRADING_EXPLANATION'}};
const failCode=code=>e=>e instanceof AIError&&e.code===code;
function response(data){return new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}],usage:{prompt_tokens:200,completion_tokens:100,total_tokens:300}}),{status:200});}
function harness({config=mockConfig,fixture=ok,ctx=contexts[0],loader,fetchImpl}={}){
 let calls=0,loads=0,sent=[];
 const ai=createAIService({config,fetchImpl:fetchImpl|| (async(_url,opts)=>{if(config.provider==='mock')throw Error('Network forbidden');sent.push(JSON.parse(opts.body));return response(fixture);})});
 const svc=createAnalysisService({config,contextBuilder:async(u,r)=>{loads++;return loader?loader(u,r):ctx;},generate:r=>{calls++;return ai.generate(r);},mockFixture:fixture});
 return {run:(u=user,r=input)=>svc.analyze(u,r),counts:()=>({calls,loads}),sent,ai};
}
let passed=0;
function pass(n,label){passed++;console.log(`PASS REMEDIAL T${String(n).padStart(2,'0')}: ${label}`);}
function wrap(h){return createRemedialService({analyze:h.run});}
async function offline(){
 let h=harness(),svc=wrap(h),result=await svc.remediate(user,input);
 assert.equal(result.status,'ok');assert.deepEqual(h.counts(),{calls:1,loads:1});assert.equal(result.metadata.simulated,true);pass(1,'actual analysis, prompt and provider integration');
 assert.deepEqual(result.publicData.learning,ok.learning);assert.equal(result.publicData.analysis.possible_reason,ok.analysis.possible_reason.trim());pass(2,'extract explanation and example');
 assert.deepEqual(result.publicData.remedial_question,{question_text:ok.remedial_question.question_text,question_type:'multiple_choice',options:ok.remedial_question.options,hint:ok.remedial_question.hint});pass(3,'extract remedial question, options and hint');
 const question=ok.remedial_question;
 for(const options of [[],question.options.slice(0,3),[...question.options,question.options[0]],question.options.map(o=>({...o,id:'A'})),question.options.map(o=>({...o,text:'نفس الخيار'})),question.options.map((o,i)=>({...o,text:i===1?'  خيار  A  ':o.text})),question.options.map((o,i)=>({...o,text:i===0?'   ':o.text}))]){
   h=harness({fixture:{...ok,remedial_question:{...question,options}}});await assert.rejects(wrap(h).remediate(user,input),failCode('AI_OUTPUT'));assert.equal(h.counts().calls,1);
 }pass(4,'exactly four distinct option IDs and normalized nonempty texts');
 for(const correct_answer of ['', 'E','a',null]){h=harness({fixture:{...ok,remedial_question:{...question,correct_answer}}});await assert.rejects(wrap(h).remediate(user,input),failCode('AI_OUTPUT'));}pass(5,'correct answer belongs to options');
 h=harness();const raw=await h.run();raw.internalResponse.extra_secret='PRIVATE_RAW';raw.internalResponse.learning.api_key='PRIVATE_KEY';raw.internalResponse.remedial_question.options[0].correct_answer='A';raw.metadata.api_key='PRIVATE_META';
 result=extractRemedial(raw);assert.deepEqual(result.privateGrading,{correct_answer:'A',explanation:'PRIVATE_GRADING_EXPLANATION'});const pub=JSON.stringify(result.publicData);for(const marker of ['correct_answer','PRIVATE_','internalResponse','privateGrading'])assert.ok(!pub.includes(marker));assert.ok(!JSON.stringify(result.metadata).includes('PRIVATE_'));assert.notEqual(result.publicData.remedial_question.options,raw.internalResponse.remedial_question.options);assert.deepEqual(Object.keys(result),['status','publicData','privateGrading','metadata']);pass(6,'explicit display projection and separate grading key; no raw response');
 h=harness({fixture:{...ok,status:'insufficient_context'}});result=await wrap(h).remediate(user,input);assert.equal(result.status,'insufficient_context');assert.equal(result.publicData,null);assert.equal(result.privateGrading,null);assert.equal(h.counts().calls,1);pass(7,'insufficient context discards generated fields');
 for(const fixture of [{...ok,learning:{...ok.learning,example:' '}},{...ok,learning:{...ok.learning,explanation:''}},{...ok,remedial_question:{...question,question_text:''}},{...ok,remedial_question:{...question,hint:' '}},{...ok,remedial_question:{...question,explanation:''}},{...ok,learning:null}]){h=harness({fixture});await assert.rejects(wrap(h).remediate(user,input),failCode('AI_OUTPUT'));}
 for(const value of [null,{}, {...raw,internalResponse:null},{...raw,analysis:{...raw.analysis,target_concept:'Mismatch'}}])assert.throws(()=>extractRemedial(value),failCode('AI_OUTPUT'));
 h=harness({loader:async()=>{throw new AIError('AI_INPUT');}});await assert.rejects(wrap(h).remediate(user,input),failCode('AI_INPUT'));assert.equal(h.counts().calls,0);pass(8,'reject incomplete or inconsistent outputs; propagate context errors');
 h=harness({config:groqConfig});result=await wrap(h).remediate(user,input);assert.equal(h.sent.length,1);assert.equal(h.counts().calls,1);assert.equal(h.ai.usageSnapshot().active,0);assert.equal(result.metadata.usage.totalTokens,300);assert.equal(h.sent[0].response_format.json_schema.strict,true);pass(9,'one provider request for full remediation, no additional generation');
 for(const ctx of contexts){h=harness({config:groqConfig,ctx});result=await wrap(h).remediate(user,input);assert.equal(result.status,'ok');assert.equal(result.metadata.simulated,false);assert.equal(JSON.parse(h.sent[0].messages[1].content).subject_name,ctx.subject_name);assert.equal(h.sent.length,1);}
 h=harness();assert.equal((await wrap(h).remediate(user,input)).metadata.simulated,true);pass(10,'same pipeline for three subjects; simulation is explicit');
 assert.equal(passed,10);console.log('REMEDIAL RESULT: 10/10 PASS. No external API calls.');
}
async function live(){
 projectRequire('dotenv').config({quiet:true});const config=loadAIConfig();
 if(!config.enabled||config.provider!=='groq')throw new AIError('AI_CONFIG');
 // Developer-only synthetic cases, no DB. At most three calls; shared provider.
 // Private grading is printed solely here for adult educational review, not UI.
 let success=0,insufficient=0,failed=0;
 for(const ctx of contexts){
  try{
   const analysis=createAnalysisService({config,contextBuilder:async()=>ctx});
   const result=await createRemedialService({analyze:analysis.analyze}).remediate(user,input);
   console.log(JSON.stringify({subject:ctx.subject_name,question:ctx.question_text,selected:ctx.selected_answer.text,correct:ctx.correct_answer.text,status:result.status,publicData:result.publicData,developerOnlyGrading:result.privateGrading,metadata:result.metadata},null,2));
   if(result.status==='ok')success++;else insufficient++;
  }catch(e){failed++;console.error(JSON.stringify({subject:ctx.subject_name,error:e instanceof AIError?e.code:'UNEXPECTED_ERROR'}));}
 }
 console.log(`LIVE REMEDIAL RESULT: ${success}/3 returned remediation; ${insufficient} insufficient context; ${failed} failed. Human educational and safety review still required.`);
 if(success!==3)process.exitCode=1;
}
(async()=>{if(process.argv.length===2)await offline();else if(process.argv.length===3&&process.argv[2]==='--live')await live();else throw Error('Use no arguments or --live.');})().catch(e=>{console.error('Remedial test failed: '+(e instanceof AIError?e.code:e instanceof assert.AssertionError?'ASSERTION_FAILED at '+String(e.stack).split('\n').find(l=>l.includes('ai-remedial.test.js')):'UNEXPECTED_ERROR'));process.exitCode=1;});
