'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {context,digest,promptHash,checkCandidate,readApproved,buildEditedReview}=require('../demo/generate-remediation');
const {startDemo,scopedService,checkedContext}=require('../demo/start-demo');
const {createIntegrationService}=require('../src/services/ai/ai-integration.service');
const {loadAIConfig}=require('../src/config/ai.config');
const {createAttemptStore}=require('../src/services/ai/ai-attempt.service');
const ui=require('./ai-student-ui.test');
const c=context();
// Human-authored OFFLINE TEST fixture, not a Groq output or an approved live artifact.
const fixture={status:'ok',analysis:{possible_reason:'ربما حدث خلط بين وظيفتي العدستين.',target_concept:'تجميع الأشعة وتفريقها'},learning:{explanation:'العدسة المحدبة الرقيقة في الهواء تجمع الأشعة المتوازية قرب البؤرة، أما المقعرة فتفرقها.',example:'عندما تصل أشعة متوازية إلى عدسة مكبرة رقيقة في الهواء فإنها تتقارب بعد مرورها.'},remedial_question:{question_text:'في تجربة تستخدم عدسة رقيقة في الهواء، تباعدت الأشعة المتوازية بعد مرورها. ما نوع العدسة؟',question_type:'multiple_choice',options:[{id:'A',text:'العدسة المحدبة'},{id:'B',text:'العدسة المقعرة'},{id:'C',text:'لوح زجاجي مستو'},{id:'D',text:'مرآة مستوية'}],correct_answer:'B',hint:'لاحظ اتجاه الأشعة قبل مرورها وبعده.',explanation:'العدسة المقعرة الرقيقة في الهواء تفرق الأشعة المتوازية.'}};
const cfg=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'});
let passed=0;function pass(i,t){passed++;console.log(`PASS DEMO T${String(i).padStart(2,'0')}: ${t}`);}
async function fixtureChecks(){
  const u={role:'student',user_id:'1',school_id:'2',class_id:'3',grade_name:c.grade_name},ids={student:'1',school:'2',classId:'3',exercise:'4',question:'5'};
  const inner=createIntegrationService({config:cfg,store:createAttemptStore({secret:'ab'.repeat(32)}),contextBuilder:async()=>checkedContext(c),mockFixture:fixture});
  const svc=scopedService(inner,ids),a=svc.issueAttempt(u,'4','a'.repeat(64),[{question_id:'5',is_correct:false,selected_answer:'B'}]);
  assert.ok(a);assert.equal(svc.issueAttempt({...u,user_id:'2'},'4','a'.repeat(64),[]),null);
  assert.throws(()=>svc.remediate({...u,user_id:'2'},'4',{attempt_token:a.token,question_id:'5'}),e=>e.code==='ATTEMPT_SCOPE');
  assert.throws(()=>checkedContext({...c,lesson_content:'مختلف'}),e=>e.code==='ATTEMPT_CHANGED');
  const r=await svc.remediate(u,'4',{attempt_token:a.token,question_id:'5'});assert.equal(r.status,'ok');assert.equal(r.simulated,true);assert.ok(!JSON.stringify(r).includes('correct_answer'));
  const g=await svc.reassess(u,'4',{attempt_token:a.token,question_id:'5',remediation_id:r.remediation_id,selected_answer:'B'});assert.equal(g.is_correct,true);
  return {r,g};
}
async function candidateChecks(){
  // Validation envelope below is test-only, never persisted or presented as real output.
  const envelope={source:'groq',model:'openai/gpt-oss-120b',simulated:false,generated_at:new Date().toISOString(),context_hash:digest(c),prompt_hash:promptHash(),usage:{inputTokens:1,outputTokens:1,totalTokens:2},response:fixture};
  await checkCandidate(envelope);await assert.rejects(checkCandidate({...envelope,context_hash:'bad'}));await assert.rejects(checkCandidate({...envelope,prompt_hash:'bad'}));await assert.rejects(checkCandidate({...envelope,simulated:true}));
  const invalid=structuredClone(envelope);invalid.response.remedial_question.correct_answer='E';await assert.rejects(checkCandidate(invalid));
  const saved=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../demo/reviewed-remediation.json'),'utf8'));if(saved.status==='pending_review')await assert.rejects(readApproved());else await readApproved();
}
async function checkUI(grade,r,g){const h=ui.harness();h.show(grade);h.transport(async()=>ui.success(r));h.click('ساعدني');await ui.tick();assert.ok(h.text().includes(r.learning.explanation));assert.ok(h.text().includes(r.remedial_question.question_text));assert.ok(h.text().includes('محتوى تجريبي'));assert.equal(h.$('result-list').all('input').length,4);h.click('إظهار تلميح');assert.ok(h.text().includes(r.remedial_question.hint));const radio=h.$('result-list').all('input')[1];radio.checked=true;radio.fire('change');h.transport(async()=>ui.success(g));h.click('تحقق من إجابتي');await ui.tick();assert.ok(h.text().includes(g.explanation));assert.ok(h.$('result-list').all('input').every(n=>n.disabled));assert.equal(h.requests.length,2);}
async function main(){
 const unit=process.argv[2]==='--unit',edited=process.argv[2]==='--edited';if(process.argv.length>3||(process.argv.length>2&&!unit&&!edited))throw Error('Use --unit, --edited or no arguments.');
 if(unit){const {r,g}=await fixtureChecks();pass(8,'scoped service and exact context');await candidateChecks();pass(9,'offline mock, candidate integrity and approval gate');const h=ui.harness();await checkUI(h.result(),r,g);pass(6,'actual UI scripts with simulated DOM and transport');console.log('DEMO UNIT RESULT: 3/3 PASS. Real HTTP/SQL not run.');return;}
 // All HTTP calls must remain local. No provider network traffic during demo tests.
 const nativeFetch=globalThis.fetch;globalThis.fetch=(url,opts)=>{if(new URL(String(url)).hostname!=='127.0.0.1')throw Error('External network forbidden in demo test');return nativeFetch(url,opts);};
 require('dotenv').config({quiet:true});
 const sourceDb=process.env.DB_NAME;
 let d,db;
 try{
   const replay=edited?(await buildEditedReview(JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../demo/candidate-remediation.json'),'utf8')))).corrected_response:fixture;
   d=await startDemo({fixture:replay,port:0});db=d.db;const {ids}=d;
   assert.match(db,/^taiz_demo_[a-f0-9]{16}$/);assert.equal((await d.pool.query('SELECT DATABASE() AS db'))[0][0].db,db);assert.equal((await d.pool.query('SELECT COUNT(*) AS n FROM schools'))[0][0].n,1);pass(1,'isolated loopback demo with synthetic-only database');
   async function req(p,body,cookie,expected=200){const headers={};if(cookie)headers.Cookie=cookie;if(body!==undefined){headers['Content-Type']='application/json';headers.Origin='http://127.0.0.1:3000';}const res=await fetch(d.base+p,{headers,method:body===undefined?'GET':'POST',...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});assert.equal(res.status,expected,`HTTP ${res.status} expected ${expected}: ${p}`);return {json:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};}
   const login=await req('/api/auth/login',{username:'demo_student',password:d.password});const cookie=login.cookie;assert.ok(cookie);assert.equal(login.json.user.user_id,ids.student);assert.equal((await req('/api/auth/me',undefined,cookie)).json.user.user_id,ids.student);pass(2,'actual synthetic student login and session');
   const lessons=await req('/api/student/lessons?subject_id='+ids.subject,undefined,cookie);assert.equal(lessons.json.summary.lessons_count,1);const lesson=await req('/api/student/lessons/'+ids.lesson,undefined,cookie);assert.equal(lesson.json.data.title,c.lesson_title);const route='/api/student/exercises/'+ids.exercise;const details=(await req(route,undefined,cookie)).json.data;assert.equal(details.questions[0].question_text,c.question_text);assert.ok(!Object.hasOwn(details.questions[0],'correct_answer'));pass(3,'real lesson and training endpoints');
   const submit={exercise_version:details.exercise_version,answers:[{question_id:ids.question,selected_answer:c.selected_answer.id}]};const grade=(await req(route+'/submit',submit,cookie)).json.data;assert.equal(grade.percentage,0);assert.equal(grade.incorrect_count,1);assert.ok(grade.attempt.token);pass(4,'traditional grading and signed attempt');
   const b={attempt_token:grade.attempt.token,question_id:ids.question};const r=(await req(route+'/remediate',b,cookie)).json.data;assert.equal(r.status,'ok');assert.equal(r.simulated,true);assert.equal(r.cached,false);assert.deepEqual(r.learning,replay.learning);assert.equal(r.remedial_question.question_text,replay.remedial_question.question_text);assert.ok(!JSON.stringify(r).includes('correct_answer'));const again=(await req(route+'/remediate',b,cookie)).json.data;assert.equal(again.cached,true);assert.equal(again.remediation_id,r.remediation_id);pass(5,'review fixture replay and cache, grading key hidden');
   const payload={...b,remediation_id:r.remediation_id,selected_answer:'B'};const g=(await req(route+'/remediate/submit',payload,cookie)).json.data;assert.equal(g.is_correct,true);assert.equal(g.correct_answer,'B');assert.deepEqual((await req(route+'/remediate/submit',payload,cookie)).json.data,g);await req(route+'/remediate/submit',{...payload,selected_answer:'A'},cookie,409);assert.equal(grade.percentage,0);pass(7,'server-side reassessment and immutable original score');
   // Browser scripts run in the existing simulated DOM against the actual HTTP response data.
   await checkUI(grade,r,g);pass(6,'actual UI scripts show server response and reassessment in simulated DOM');
   const peer=(await req('/api/auth/login',{username:'demo_peer',password:d.peerPassword})).cookie;await req(route+'/remediate',b,peer,403);await req(route+'/remediate',b,null,401);await d.pool.execute('UPDATE lessons SET body=? WHERE lesson_id=?',['سياق مختلف',ids.lesson]);await req(route+'/remediate/submit',payload,cookie,409);await fixtureChecks();pass(8,'scope and exact context revalidation');
   await candidateChecks();assert.equal(process.env.AI_PROVIDER,'mock');assert.equal(process.env.GROQ_API_KEY,'');pass(9,'no external provider calls, candidate integrity and approval gate');
 }finally{try{if(d)await d.close();}finally{globalThis.fetch=nativeFetch;}}
 const mysql=require('mysql2/promise');const conn=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD});try{const [rows]=await conn.execute('SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME=?',[db]);assert.equal(rows.length,0);const [source]=await conn.execute('SELECT COUNT(*) AS n FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME=?',[sourceDb]);assert.equal(source[0].n,1);}finally{await conn.end();}pass(10,'temporary database removed; source schema remains');
 assert.equal(passed,10);console.log('AI END-TO-END RESULT: 10/10 PASS. '+(edited?'Human-approved corrected replay':'Offline synthetic fixture')+'; no external API calls. Browser DOM simulated.');
}
main().catch(e=>{console.error('DEMO TEST FAILED:',e instanceof assert.AssertionError?e.stack:e.code||e.message);process.exitCode=1;});
