'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const unit=process.argv[2]==='--unit';
if(process.argv.length>2&&!unit)throw Error('Use --unit or no arguments.');
// Explicitly offline. Do not read or use a live provider credential.
process.env.AI_ENABLED='true';process.env.AI_PROVIDER='mock';
if(unit){process.env.JWT_SECRET='ab'.repeat(32);process.env.JWT_EXPIRES_IN='24h';}
else require('dotenv').config({quiet:true});
const {loadAIConfig}=require('../src/config/ai.config');
const {createAttemptStore}=require('../src/services/ai/ai-attempt.service');
const integration=require('../src/services/ai/ai-integration.service');
const {createIntegrationService}=integration;
const grading=require('../src/services/student-grading.service');
const gradingController=require('../src/controllers/student-grading.controller');
const remedialController=require('../src/controllers/student-remedial.controller');
const {validateRemediation}=require('../src/validators/student-remedial.validator');
const config=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'});
const user={user_id:'11',school_id:'22',class_id:'33',grade_name:'التاسع',role:'student'};
const exercise='44',version='a'.repeat(64),question='55',correctQuestion='56';
const results=[{question_id:question,selected_answer:'B',is_correct:false},{question_id:correctQuestion,selected_answer:'A',is_correct:true}];
const ctx={grade_name:'التاسع',subject_name:'العلوم',unit_name:null,lesson_title:'العدسات',lesson_content:'العدسة المحدبة تجمع الأشعة المتوازية والمقعرة تفرقها.',lesson_content_truncated:false,exercise_title:'تدريب اصطناعي',concept:'وظائف العدسات',question_text:'أي عدسة تجمع الأشعة المتوازية؟',question_type:'multiple_choice',options:[{id:'A',text:'المحدبة'},{id:'B',text:'المقعرة'}],selected_answer:{id:'B',text:'المقعرة'},correct_answer:{id:'A',text:'المحدبة'},teacher_explanation:'المحدبة تجمع الأشعة.'};
const fixture={status:'ok',analysis:{possible_reason:'ربما حدث خلط بين وظيفتي العدستين.',target_concept:'وظائف العدسات'},learning:{explanation:'العدسة المحدبة تجمع الأشعة المتوازية، والمقعرة تفرقها.',example:'العدسة المكبرة العادية محدبة.'},remedial_question:{question_text:'أي نوع من العدسات يفرق الأشعة المتوازية؟',question_type:'multiple_choice',options:[{id:'A',text:'المقعرة'},{id:'B',text:'المحدبة'},{id:'C',text:'المستوية'},{id:'D',text:'لا شيء مما سبق'}],correct_answer:'A',hint:'فكر في أثر شكل العدسة على اتجاه الأشعة.',explanation:'المقعرة تفرق الأشعة.'}};
const err=code=>e=>e.code===code;
const status=n=>e=>e.status===n;
const newStore=(over={})=>createAttemptStore({secret:'ab'.repeat(32),...over});
function harness({store=newStore(),contextBuilder=async()=>structuredClone(ctx),mockFixture=fixture,cfg=config}={}){
  const service=createIntegrationService({config:cfg,store,contextBuilder,mockFixture});
  const issue=(u=user)=>service.issueAttempt(u,exercise,version,results);
  const a=issue();
  return {service,store,issue,a,run:(u=user,t=a?.token,q=question,e=exercise)=>service.remediate(u,e,{attempt_token:t,question_id:q})};
}
function response(){return {statusCode:200,headers:{},set(k,v){this.headers[k]=v;return this;},status(n){this.statusCode=n;return this;},json(data){this.body=data;return this;}};}
let passed=0;function pass(n,label){passed++;console.log(`PASS AI INTEGRATION T${String(n).padStart(2,'0')}: ${label}`);}
async function httpTest(){
  const {pool}=require('../src/config/database');
  const {jwtSecret,cookieName}=require('../src/config/auth.config');
  const jwt=require('jsonwebtoken');
  const original=pool.execute,originalGetter=integration.getIntegrationService;
  let conn,server,tx=false;
  const suffix=crypto.randomBytes(8).toString('hex');
  try{
    assert.equal(process.env.NODE_ENV,'development');assert.ok(['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST));
    conn=await pool.getConnection();
    const exec=(sql,args=[])=>conn.execute(sql,args),rows=async(sql,args=[])=>(await exec(sql,args))[0];
    assert.ok(['taiz_education_mvp','taiz_education_ai_test'].includes((await rows('SELECT DATABASE() AS db'))[0].db));
    const tables=['schools','school_classes','subjects','school_roster','users','courses','lessons','exercises','exercise_questions'];
    const engines=await rows(`SELECT ENGINE AS engine FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${tables.map(()=>'?').join(',')})`,tables);assert.equal(engines.length,tables.length);assert.ok(engines.every(r=>r.engine==='InnoDB'));
    await conn.beginTransaction();tx=true;pool.execute=(sql,args)=>conn.execute(sql,args);
    const insert=async(sql,args)=>{await exec(sql,args);return (await rows('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id;};
    const s=await insert('INSERT INTO schools(name) VALUES(?)',['TAIZ-TEST-77-'+suffix]);
    const cls=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[s,'التاسع','أ']);
    const cls2=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[s,'الثامن','أ']);
    const sub=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[s,'العلوم']);
    async function account(role,n,classId){const roster=await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[s,classId,'Fixture '+n,role]);const id=await insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[s,roster,'test77_'+suffix+'_'+n,'!temporary-no-login']);return {id,cookie:cookieName+'='+jwt.sign({user_id:id,school_id:s,role},jwtSecret,{algorithm:'HS256',expiresIn:'5m'})};}
    const teacher=await account('teacher',1,null),student=await account('student',2,cls),peer=await account('student',3,cls),otherGrade=await account('student',4,cls2);
    await exec('INSERT INTO courses(school_id,grade_name,subject_id) VALUES(?,?,?)',[s,'التاسع',sub]);
    const lesson=await insert("INSERT INTO lessons(school_id,grade_name,subject_id,teacher_id,title,body,lesson_date,status,published_at) VALUES(?,?,?,?,?,?,CURRENT_DATE,'published',NOW())",[s,'التاسع',sub,teacher.id,ctx.lesson_title,ctx.lesson_content]);
    const ex=await insert("INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(?,?,?,'published')",[s,lesson,ctx.exercise_title]);
    const q=await insert('INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,sort_order,explanation,concept) VALUES(?,?,?,?,?,?,?,?,?)',[s,ex,ctx.question_text,ctx.question_type,JSON.stringify(ctx.options),'A',1,ctx.teacher_explanation,ctx.concept]);
    const q2=await insert('INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,sort_order,explanation,concept) VALUES(?,?,?,?,?,?,?,?,?)',[s,ex,'العدسة المقعرة تفرق الأشعة.','true_false',JSON.stringify([{id:'true',text:'صح'},{id:'false',text:'خطأ'}]),'true',2,null,null]);
    // Use explicit, reviewed synthetic fixture in this process only. Production
    // default Mock remains insufficient_context; no caller can inject fixtures.
    const testService=createIntegrationService({config,mockFixture:fixture});
    integration.getIntegrationService=()=>testService;
    const app=require('../src/app');server=await new Promise((ok,fail)=>{const srv=app.listen(0,'127.0.0.1',()=>ok(srv));srv.once('error',fail);});
    const base='http://127.0.0.1:'+server.address().port,route='/api/student/exercises/'+ex;
    async function req(url,who,body,expected=200,origin='http://localhost:3000'){
      const headers=who?{Cookie:who.cookie}:{};if(body!==undefined){headers.Origin=origin;headers['Content-Type']='application/json';}
      const r=await fetch(base+url,{headers,method:body===undefined?'GET':'POST',...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
      const json=await r.json();assert.equal(r.status,expected,`HTTP ${r.status} expected ${expected}`);return {json,headers:r.headers};
    }
    const details=(await req(route,student)).json.data;
    const payload={exercise_version:details.exercise_version,answers:[{question_id:q,selected_answer:'B'},{question_id:q2,selected_answer:'true'}]};
    const grade=(await req(route+'/submit',student,payload)).json.data;
    assert.equal(grade.percentage,50);assert.equal(grade.correct_count,1);assert.equal(grade.results[0].selected_answer,'B');assert.ok(grade.attempt.token);
    const request={attempt_token:grade.attempt.token,question_id:q};
    await req(route+'/remediate',null,request,401);await req(route+'/remediate',teacher,request,403);await req(route+'/remediate',peer,request,403);await req(route+'/remediate',otherGrade,request,403);
    await req(route+'/remediate',student,{...request,selected_answer:'A'},400);await req(route+'/remediate?school_id='+s,student,request,400);await req(route+'/remediate',student,{...request,question_id:q2},400);await req(route+'/remediate',student,request,403,'https://invalid.example');
    const first=await req(route+'/remediate',student,request);assert.equal(first.json.data.status,'ok');assert.equal(first.json.data.simulated,true);assert.equal(first.json.data.cached,false);assert.match(first.headers.get('cache-control'),/no-store/);assert.ok(!JSON.stringify(first.json).includes('correct_answer'));assert.ok(!JSON.stringify(first.json).includes('privateGrading'));
    const second=await req(route+'/remediate',student,request);assert.equal(second.json.data.cached,true);assert.equal(second.json.data.remediation_id,first.json.data.remediation_id);
    await exec('UPDATE lessons SET body=? WHERE lesson_id=?',['العدسات تغير اتجاه الأشعة المتوازية.',lesson]);const changed=await req(route+'/remediate',student,request);assert.equal(changed.json.data.cached,false);assert.notEqual(changed.json.data.remediation_id,first.json.data.remediation_id);
    await exec("UPDATE exercises SET status='draft' WHERE exercise_id=?",[ex]);await req(route+'/remediate',student,request,404);await exec("UPDATE exercises SET status='published' WHERE exercise_id=?",[ex]);
    await exec('UPDATE exercise_questions SET explanation=? WHERE question_id=?',['تم تحديث تفسير السؤال.',q]);await req(route+'/remediate',student,request,409);
    // Default runtime path: no synthetic fixture is injected by the student.
    integration.getIntegrationService=originalGetter;
    const fresh=(await req(route,student)).json.data;
    const freshGrade=(await req(route+'/submit',student,{...payload,exercise_version:fresh.exercise_version})).json.data;
    const insufficient=(await req(route+'/remediate',student,{attempt_token:freshGrade.attempt.token,question_id:q})).json.data;
    assert.deepEqual(insufficient,{status:'insufficient_context',cached:false,simulated:true});
  }finally{
    integration.getIntegrationService=originalGetter;pool.execute=original;
    try{if(server)await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));}finally{try{if(tx){await conn.rollback();console.log('ROLLBACK: temporary integration test rows discarded.');}}finally{if(conn)conn.release();await pool.end();}}
  }
}
async function run(){
  const originalSubmit=grading.submit,originalGetter=integration.getIntegrationService;
  const baseline={exercise_id:exercise,correct_count:1,incorrect_count:1,percentage:50,results};
  try{grading.submit=async()=>structuredClone(baseline);integration.getIntegrationService=()=>({issueAttempt(){throw Error('simulated failure');}});const res=response();await gradingController.submit({user,studentExerciseId:exercise,body:{exercise_version:version}},res,e=>{throw e;});assert.deepEqual(res.body,{success:true,data:baseline});const t=harness();integration.getIntegrationService=()=>t.service;const r=response();await gradingController.submit({user,studentExerciseId:exercise,body:{exercise_version:version}},r,e=>{throw e;});const {attempt,...data}=r.body.data;assert.deepEqual(data,baseline);assert.ok(attempt.token);}
  finally{grading.submit=originalSubmit;integration.getIntegrationService=originalGetter;}
  pass(1,'traditional grade unchanged; optional attempt failure does not break grading');
  let h=harness();assert.match(h.a.token,/^[a-f0-9]{64}\.[a-f0-9]{64}$/);assert.notEqual(h.issue().token,h.a.token);const record=h.store.resolve(user,exercise,h.a.token,question);assert.equal(record.wrong_answers.get(question),'B');assert.equal(record.exercise_version,version);assert.ok(!h.a.token.includes('.B.'));pass(2,'signed random attempt and server-side answer binding');
  const tamper=h.a.token.slice(0,-1)+(h.a.token.endsWith('a')?'b':'a');await assert.rejects(h.run(user,tamper),err('ATTEMPT_INVALID'));await assert.rejects(h.run(user,'x'),err('ATTEMPT_INVALID'));pass(3,'forged and malformed tokens rejected');
  for(const change of [{user_id:'12'},{school_id:'23'},{grade_name:'الثامن'},{class_id:'34'},{role:'teacher'}])await assert.rejects(h.run({...user,...change}),err('ATTEMPT_SCOPE'));await assert.rejects(h.run(user,h.a.token,question,'45'),err('ATTEMPT_SCOPE'));pass(4,'user, school, class, grade, role and exercise isolation');
  await assert.rejects(h.run(user,h.a.token,correctQuestion),err('ATTEMPT_QUESTION'));assert.equal(h.service.issueAttempt(user,exercise,version,[results[1]]),null);pass(5,'correct answers are not eligible');
  await assert.rejects(h.run(user,h.a.token,'99'),err('ATTEMPT_QUESTION'));pass(6,'question must be part of submitted wrong answers');
  let now=1000;h=harness({store:newStore({now:()=>now,ttlMs:10,maxAttempts:1})});assert.equal(h.store.size(),1);assert.equal(h.issue(),null);now+=10;await assert.rejects(h.run(),err('ATTEMPT_EXPIRED'));assert.equal(h.store.size(),0);assert.ok(h.issue());assert.equal(newStore({maxWrongAnswers:1}).issue(user,exercise,version,[results[0],{...results[0],question_id:'99'}]),null);pass(7,'expiry, capacity, cleanup and bounded wrong-answer storage');
  let currentError=null;h=harness({contextBuilder:async()=>{if(currentError)throw Object.assign(Error('raw test message'),{status:currentError});return structuredClone(ctx);}});await h.run();for(const n of [404,409,403]){currentError=n;await assert.rejects(h.run(),status(n));}pass(8,'revalidate publication, version and scope even on cache hit');
  let reads=0;h=harness({contextBuilder:async(u,i)=>{assert.equal(i.selected_answer,'B');assert.equal(i.exercise_version,version);reads++;return structuredClone(ctx);}});const result=await h.run();assert.equal(result.status,'ok');assert.equal(result.cached,false);assert.equal(result.simulated,true);assert.equal(reads,2);pass(9,'actual analysis, validation, Mock provider and remediation pipeline');
  let content=structuredClone(ctx);h=harness({contextBuilder:async()=>structuredClone(content),cfg:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock',AI_MAX_REQUESTS_PER_USER_DAY:'2'})});const r1=await h.run();for(let i=0;i<8;i++){const r=await h.run();assert.equal(r.cached,true);assert.equal(r.remediation_id,r1.remediation_id);}content.lesson_content+=' شرح جديد.';const r2=await h.run();assert.equal(r2.cached,false);assert.notEqual(r2.remediation_id,r1.remediation_id);content.lesson_content+=' تحديث آخر.';await assert.rejects(h.run(),err('AI_USER_LIMIT'));pass(10,'cache saves quota and is invalidated by changed context');
  let release;const gate=new Promise(ok=>{release=ok;});h=harness({contextBuilder:async()=>{await gate;return structuredClone(ctx);}});const pending=h.run();await assert.rejects(h.run(),err('ATTEMPT_BUSY'));release();assert.equal((await pending).status,'ok');pass(11,'concurrent duplicate requests blocked before first await');
  h=harness();const publicData=await h.run();assert.deepEqual(Object.keys(publicData).sort(),['status','remediation_id','cached','simulated','analysis','learning','remedial_question'].sort());assert.deepEqual(Object.keys(publicData.remedial_question).sort(),['question_text','question_type','options','hint'].sort());assert.ok(!JSON.stringify(publicData).includes('correct_answer'));assert.equal(h.store.resolve(user,exercise,h.a.token,question).cache.get(question).result.privateGrading.correct_answer,'A');publicData.remedial_question.options[0].text='tampered';assert.equal((await h.run()).remedial_question.options[0].text,'المقعرة');pass(12,'private key retained in server memory; explicit immutable-by-copy projection');
  const invalid=structuredClone(fixture);invalid.remedial_question.hint='الإجابة الصحيحة هي المقعرة';h=harness({mockFixture:invalid,cfg:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock',AI_MAX_REQUESTS_PER_USER_DAY:'1'})});await assert.rejects(h.run(),err('AI_OUTPUT'));await assert.rejects(h.run(),err('AI_USER_LIMIT'));let n=0;h=harness({contextBuilder:async()=>({...ctx,lesson_content:++n===1?'First':'Changed'})});await assert.rejects(h.run(),err('ATTEMPT_CHANGED'));pass(13,'invalid output consumes one attempt, no retry, mid-request changes rejected');
  h=harness({cfg:loadAIConfig({AI_ENABLED:'false',AI_PROVIDER:'mock'})});assert.equal(h.a,null);await assert.rejects(h.run(),err('AI_DISABLED'));pass(14,'disabled AI leaves traditional grading available');
  if(!unit){await httpTest();pass(15,'real HTTP, auth, strict body, CSRF, actual scoped SQL, cache and stale-version checks');}
  else console.log('SKIP T15: actual HTTP/MariaDB requires project dependencies and local XAMPP.');
  let readsExternal=0;h=harness({cfg:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'groq',GROQ_API_KEY:'synthetic-only-key'}),contextBuilder:async()=>{readsExternal++;return ctx;}});assert.equal(h.a,null);await assert.rejects(h.run(),err('AI_EXTERNAL_BLOCKED'));assert.equal(readsExternal,0);
  // Default fixture never invents educational content, and is cached safely.
  const defaultMock=createIntegrationService({config,store:newStore(),contextBuilder:async()=>ctx});const a=defaultMock.issueAttempt(user,exercise,version,results);assert.deepEqual(await defaultMock.remediate(user,exercise,{attempt_token:a.token,question_id:question}),{status:'insufficient_context',cached:false,simulated:true});assert.deepEqual(await defaultMock.remediate(user,exercise,{attempt_token:a.token,question_id:question}),{status:'insufficient_context',cached:true,simulated:true});
  const res=response();const badReq={is:()=>true,query:{},params:{exerciseId:exercise},body:{attempt_token:a.token,question_id:question,selected_answer:'A'}};validateRemediation(badReq,res,()=>assert.fail('accepted forged field'));assert.equal(res.statusCode,400);
  try{integration.getIntegrationService=()=>({remediate:async()=>{throw Error('secret-test-string');}});const out=response();await remedialController.remediate({user,studentExerciseId:exercise,body:{}},out);assert.equal(out.statusCode,503);assert.ok(!JSON.stringify(out.body).includes('secret-test-string'));}finally{integration.getIntegrationService=originalGetter;}
  pass(16,'external provider blocked; no invented default Mock content; sanitized failure and strict payload');
  assert.equal(passed,unit?15:16);console.log(`AI INTEGRATION RESULT: ${passed}/${unit?15:16} PASS. ${unit?'Unit only; T15 not run. ':' '}No external API calls.`);
}
run().catch(e=>{console.error('AI integration test failed: '+(e instanceof assert.AssertionError?String(e.stack).split('\n').find(l=>l.includes('ai-integration.test.js')):e.code||e.name));process.exitCode=1;});
