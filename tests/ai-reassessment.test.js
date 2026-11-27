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
const remedialController=require('../src/controllers/student-remedial.controller');
const {validateReassessment}=require('../src/validators/student-remedial.validator');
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
let passed=0;function pass(n,label){passed++;console.log(`PASS REASSESSMENT T${String(n).padStart(2,'0')}: ${label}`);}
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
    const s=await insert('INSERT INTO schools(name) VALUES(?)',['TAIZ-TEST-79-'+suffix]);
    const cls=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[s,'التاسع','أ']);
    const cls2=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[s,'الثامن','أ']);
    const sub=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[s,'العلوم']);
    async function account(role,n,classId){const roster=await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[s,classId,'Fixture '+n,role]);const id=await insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[s,roster,'test79_'+suffix+'_'+n,'!temporary-no-login']);return {id,cookie:cookieName+'='+jwt.sign({user_id:id,school_id:s,role},jwtSecret,{algorithm:'HS256',expiresIn:'5m'})};}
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
    const submission={...request,remediation_id:first.json.data.remediation_id,selected_answer:'A'};
    const submitRoute=route+'/remediate/submit';
    await req(submitRoute,null,submission,401);await req(submitRoute,teacher,submission,403);await req(submitRoute,peer,submission,403);await req(submitRoute,otherGrade,submission,403);
    await req(submitRoute,student,{...submission,correct_answer:'A'},400);await req(submitRoute,student,{...submission,selected_answer:'E'},400);await req(submitRoute,student,submission,403,'https://invalid.example');
    await req(submitRoute,student,{...submission,remediation_id:'f'.repeat(64)},409);
    const graded=await req(submitRoute,student,submission);assert.equal(graded.json.data.is_correct,true);assert.equal(graded.json.data.correct_answer,'A');assert.match(graded.headers.get('cache-control'),/no-store/);
    assert.deepEqual((await req(submitRoute,student,submission)).json,graded.json);await req(submitRoute,student,{...submission,selected_answer:'B'},409);
    const again=await req(route+'/remediate',student,request);assert.equal(again.json.data.remediation_id,submission.remediation_id);assert.ok(!JSON.stringify(again.json).includes('correct_answer'));
    await exec('UPDATE lessons SET body=? WHERE lesson_id=?',['العدسات تغير اتجاه الأشعة المتوازية.',lesson]);await req(submitRoute,student,submission,409);
    const changed=await req(route+'/remediate',student,request);assert.notEqual(changed.json.data.remediation_id,submission.remediation_id);
    await exec("UPDATE exercises SET status='draft' WHERE exercise_id=?",[ex]);await req(submitRoute,student,{...submission,remediation_id:changed.json.data.remediation_id},404);
    await exec("UPDATE exercises SET status='published' WHERE exercise_id=?",[ex]);
    const renewed=await req(route+'/remediate',student,request);
    await exec('UPDATE exercise_questions SET explanation=? WHERE question_id=?',['تم تحديث تفسير السؤال.',q]);await req(submitRoute,student,{...submission,remediation_id:renewed.json.data.remediation_id},409);
  }finally{
    integration.getIntegrationService=originalGetter;pool.execute=original;
    try{if(server)await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));}finally{try{if(tx){await conn.rollback();console.log('ROLLBACK: temporary integration test rows discarded.');}}finally{if(conn)conn.release();await pool.end();}}
  }
}

const ui=require('./ai-student-ui.test');
const payload=(h,r,selected='A')=>({attempt_token:h.a.token,question_id:question,remediation_id:r.remediation_id,selected_answer:selected});
const submit=(h,r,selected='A',u=user)=>h.service.reassess(u,exercise,payload(h,r,selected));
const expected=(r,selected='A')=>({remediation_id:r.remediation_id,selected_answer:selected,correct_answer:'A',is_correct:selected==='A',explanation:fixture.remedial_question.explanation,simulated:true});
async function run(){
 let h=harness(),r=await h.run();assert.deepEqual(await submit(h,r),expected(r));pass(1,'correct remedial answer graded on server');
 h=harness();r=await h.run();assert.deepEqual(await submit(h,r,'B'),expected(r,'B'));pass(2,'wrong answer and explanation returned');
 for(const bad of ['E','true',1,null,''])await assert.rejects(h.service.reassess(user,exercise,payload(h,r,bad)),err('REMEDIATION_INVALID'));
 const res=response(),req={is:()=>true,query:{},params:{exerciseId:exercise},body:{...payload(h,r),correct_answer:'A'}};validateReassessment(req,res,()=>assert.fail());assert.equal(res.statusCode,400);pass(3,'invalid answers and extra fields rejected');
 await assert.rejects(h.service.reassess(user,exercise,{...payload(h,r),remediation_id:'f'.repeat(64)}),err('REMEDIATION_CHANGED'));assert.deepEqual(await submit(h,r,'B'),expected(r,'B'));pass(4,'forged remediation ID rejected without changing valid grade');
 for(const change of [{user_id:'12'},{school_id:'23'},{class_id:'34'},{grade_name:'الثامن'},{role:'teacher'}])await assert.rejects(submit(h,r,'B',{...user,...change}),err('ATTEMPT_SCOPE'));
 await assert.rejects(h.service.reassess(user,'45',payload(h,r,'B')),err('ATTEMPT_SCOPE'));await assert.rejects(h.service.reassess(user,exercise,{...payload(h,r),question_id:correctQuestion}),err('ATTEMPT_QUESTION'));pass(5,'user, school, class, grade, role, exercise and question isolation');
 let now=1000;h=harness({store:newStore({now:()=>now,ttlMs:10})});r=await h.run();now+=10;await assert.rejects(submit(h,r),err('ATTEMPT_EXPIRED'));pass(6,'expired attempt rejected');
 for(const n of [404,409,403]){let invalid=false;h=harness({contextBuilder:async()=>{if(invalid)throw Object.assign(Error('test'),{status:n});return ctx;}});r=await h.run();await submit(h,r);invalid=true;await assert.rejects(submit(h,r),status(n));}
 let changed=false;h=harness({contextBuilder:async()=>({...ctx,lesson_content:changed?'محتوى جديد':ctx.lesson_content})});r=await h.run();await submit(h,r);changed=true;await assert.rejects(submit(h,r),err('ATTEMPT_CHANGED'));pass(7,'publication, version, scope and changed context rechecked on replay');
 h=harness();r=await h.run();const first=await submit(h,r);first.explanation='tampered';assert.deepEqual(await submit(h,r),expected(r));let unavailable=false;const replay=harness({contextBuilder:async()=>{if(unavailable)throw Error('temporary SQL outage');return ctx;}}),rr=await replay.run();await submit(replay,rr);unavailable=true;await assert.rejects(submit(replay,rr));await assert.rejects(replay.run());unavailable=false;assert.deepEqual(await submit(replay,rr),expected(rr));pass(8,'same answer returns immutable saved grade including after transient failure');
 await assert.rejects(submit(h,r,'B'),err('REMEDIATION_FINAL'));assert.deepEqual(await submit(h,r),expected(r));pass(9,'different answer rejected after finalization');
 let block=false,release;const gate=new Promise(ok=>release=ok);h=harness({contextBuilder:async()=>{if(block)await gate;return ctx;}});r=await h.run();block=true;const pending=submit(h,r);await assert.rejects(submit(h,r,'B'),err('ATTEMPT_BUSY'));await assert.rejects(h.run(),err('ATTEMPT_BUSY'));release();await pending;pass(10,'one lock shared by generation and grading');
 h=harness();r=await h.run();assert.ok(!JSON.stringify(r).includes('correct_answer'));await submit(h,r);assert.ok(!JSON.stringify(await h.run()).includes('correct_answer'));pass(11,'generation projection never exposes grading key');
 h=harness({cfg:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock',AI_MAX_REQUESTS_PER_USER_DAY:'1'})});r=await h.run();for(let i=0;i<5;i++)assert.deepEqual(await submit(h,r),expected(r));assert.equal((await h.run()).cached,true);pass(12,'reassessment and replay work after generation quota consumed');
 const original=structuredClone(results);h=harness();r=await h.run();await submit(h,r);assert.deepEqual(results,original);assert.equal(h.store.resolve(user,exercise,h.a.token,question).wrong_answers.get(question),'B');pass(13,'original grading remains unchanged');
 let b=ui.harness();b.show();b.click('ساعدني');await ui.tick();let radio=b.$('result-list').all('input')[0];radio.checked=true;radio.fire('change');let finish;b.transport(()=>new Promise(resolve=>finish=resolve));const button=b.find('تحقق من إجابتي');button.click();button.click();assert.equal(b.requests.length,2);assert.ok(b.$('result-list').all('input').every(n=>n.disabled));assert.deepEqual(JSON.parse(b.requests[1].init.body),{attempt_token:ui.token,question_id:'5',remediation_id:ui.rid,selected_answer:'A'});assert.equal(b.requests[1].url,'/api/student/exercises/44/remediate/submit');finish(ui.fail(503,'AI_PROVIDER'));await ui.tick();assert.ok(b.find('إعادة إرسال الإجابة نفسها'));assert.ok(b.$('result-list').all('input').every(n=>n.disabled));
 const grade={remediation_id:ui.rid,selected_answer:'A',correct_answer:'B',is_correct:false,explanation:'تفسير علاجي',simulated:true};b.transport(async()=>ui.success(grade));b.click('إعادة إرسال');await ui.tick();assert.ok(b.text().includes(grade.explanation));assert.ok(b.text().includes('تحتاج إلى مراجعة'));assert.ok(b.text().includes(ui.wrong.explanation));assert.equal(b.requests.length,3);b.click('العودة إلى نتيجة');b.transport(async()=>ui.success(ui.good));b.click('ساعدني');await ui.tick();assert.ok(b.text().includes(grade.explanation));pass(14,'UI submit, duplicate prevention, frozen choice, retry, saved result and re-open');
 if(!unit){await httpTest();pass(15,'actual HTTP/SQL, auth, CSRF, grade, replay, changed context and stale publication');}else console.log('SKIP T15: real HTTP/MariaDB not available in unit mode.');
 for(const action of [b=>b.show(),b=>b.expire(),b=>b.$('logout').click(),b=>b.sessionHide(),b=>b.pagehide()]){b=ui.harness();b.show();b.click('ساعدني');await ui.tick();radio=b.$('result-list').all('input')[0];radio.checked=true;radio.fire('change');let end;b.transport(()=>new Promise(ok=>end=ok));b.click('تحقق من إجابتي');action(b);end(ui.success(grade));await ui.tick();assert.ok(!b.text().includes(grade.explanation));}
 h=harness({cfg:loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'groq',GROQ_API_KEY:'synthetic-only-key'})});await assert.rejects(h.service.reassess(user,exercise,{}),err('AI_EXTERNAL_BLOCKED'));h=harness({cfg:loadAIConfig({AI_ENABLED:'false',AI_PROVIDER:'mock'})});await assert.rejects(h.service.reassess(user,exercise,{}),err('AI_DISABLED'));pass(16,'stale UI responses ignored; disabled and external provider blocked');
 assert.equal(passed,unit?15:16);console.log(`AI REASSESSMENT RESULT: ${passed}/${unit?15:16} PASS. ${unit?'Unit only; T15 not run. ':''}No external API calls.`);
}
run().catch(e=>{console.error('Reassessment test failed:',e instanceof assert.AssertionError?e.stack:e.code||e.name);process.exitCode=1;});
