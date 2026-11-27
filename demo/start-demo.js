'use strict';
// Isolated development server: clone table DEFINITIONS only into a new disposable schema.
const {randomBytes}=require('node:crypto'),{isDeepStrictEqual}=require('node:util'),path=require('node:path');
const {context,readApproved}=require('./generate-remediation');
const {loadAIConfig}=require('../src/config/ai.config');
const {AttemptError}=require('../src/services/ai/ai-attempt.service');
const tables=['schools','school_classes','subjects','school_roster','users','courses','lessons','lesson_files','exercises','exercise_questions'];
function scopedService(inner,ids){
  const allowed=(u,e)=>u?.role==='student'&&u.user_id===ids.student&&u.school_id===ids.school&&u.class_id===ids.classId&&u.grade_name==='التاسع'&&e===ids.exercise;
  const guard=(u,e,b)=>{if(!allowed(u,e)||b?.question_id!==ids.question)throw new AttemptError('ATTEMPT_SCOPE');};
  return {issueAttempt(u,e,v,r){return allowed(u,e)?inner.issueAttempt(u,e,v,r):null;},remediate(u,e,b){guard(u,e,b);return inner.remediate(u,e,b);},reassess(u,e,b){guard(u,e,b);return inner.reassess(u,e,b);}};
}
function checkedContext(actual,expected=context()){if(!isDeepStrictEqual(actual,expected))throw new AttemptError('ATTEMPT_CHANGED');return actual;}
async function startDemo({fixture,port=3000}={}){
  // `fixture` is an internal testing argument only; CLI always uses readApproved().
  const ctx=context(),reviewed=fixture===undefined?await readApproved():null,response=fixture??reviewed.response;
  require('dotenv').config({path:path.join(__dirname,'..','.env'),quiet:true});
  if(process.env.NODE_ENV!=='development'||!['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST)||!['taiz_education_mvp','taiz_education_ai_test'].includes(process.env.DB_NAME))throw Error('Expected local development database taiz_education_mvp.');
  if(require.cache[require.resolve('../src/config/database')]||require.cache[require.resolve('../src/app')])throw Error('Demo requires a fresh process.');
  const mysql=require('mysql2/promise'),bcrypt=require('bcryptjs');
  const db='taiz_demo_'+randomBytes(8).toString('hex'),quote=s=>'`'+s+'`';
  const admin=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,charset:'utf8mb4'});
  let created=false,pool,server,closed=false;
  async function close(){if(closed)return;closed=true;try{if(server){server.closeAllConnections?.();await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));}}finally{try{if(pool)await pool.end();}finally{try{if(created){await admin.query('DROP DATABASE '+quote(db));console.log('DEMO CLEANUP OK: '+db);}}finally{await admin.end();}}}}
  try{
    await admin.query('CREATE DATABASE '+quote(db)+' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');created=true;
    console.log('ISOLATED DEMO DATABASE: '+db);
    await admin.query('USE '+quote(db));
    for(const t of tables){
      const [rows]=await admin.query('SHOW CREATE TABLE '+quote(process.env.DB_NAME)+'.'+quote(t));
      const sql=rows[0]?.['Create Table'];
      // Only unqualified references to the approved table set; never copy data.
      if(typeof sql!=='string'||!sql.startsWith('CREATE TABLE '+quote(t)+' (')||/REFERENCES\s+`[^`]+`\s*\./i.test(sql)||!/ENGINE=InnoDB\b/i.test(sql))throw Error('Unexpected source schema for '+t);
      for(const m of sql.matchAll(/REFERENCES\s+`([^`]+)`/gi))if(!tables.includes(m[1]))throw Error('Unexpected foreign key.');
      await admin.query(sql.replace(/\sAUTO_INCREMENT=\d+/gi,''));
    }
    // Isolate credentials and DB within this child process, never modify .env.
    process.env.DB_NAME=db;process.env.AI_ENABLED='true';process.env.AI_PROVIDER='mock';process.env.GROQ_API_KEY='';process.env.JWT_SECRET=randomBytes(32).toString('hex');process.env.JWT_EXPIRES_IN='24h';
    ({pool}=require('../src/config/database'));
    const conn=await pool.getConnection();let ids,password,peerPassword;
    try{
      await conn.beginTransaction();
      const exec=(s,a=[])=>conn.execute(s,a),insert=async(s,a)=>{await exec(s,a);return (await exec('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0][0].id;};
      const school=await insert('INSERT INTO schools(name) VALUES(?)',['مدرسة العرض الاصطناعية']);
      const classId=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[school,ctx.grade_name,'أ']);
      const subject=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[school,ctx.subject_name]);
      async function account(role,username,name,cls,pwd){const roster=await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[school,cls,name,role]);return insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[school,roster,username,await bcrypt.hash(pwd,12)]);}
      password=randomBytes(12).toString('hex');peerPassword=randomBytes(12).toString('hex');
      const teacher=await account('teacher','demo_teacher','معلم اصطناعي',null,randomBytes(24).toString('hex'));
      const student=await account('student','demo_student','طالب اصطناعي',classId,password);
      const peer=await account('student','demo_peer','حساب اختبار اصطناعي',classId,peerPassword);
      await exec('INSERT INTO courses(school_id,grade_name,subject_id) VALUES(?,?,?)',[school,ctx.grade_name,subject]);
      const lesson=await insert("INSERT INTO lessons(school_id,grade_name,subject_id,teacher_id,title,unit_name,body,lesson_date,status,published_at) VALUES(?,?,?,?,?,?,?,CURRENT_DATE,'published',NOW())",[school,ctx.grade_name,subject,teacher,ctx.lesson_title,ctx.unit_name,ctx.lesson_content]);
      const exercise=await insert("INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(?,?,?,'published')",[school,lesson,ctx.exercise_title]);
      const question=await insert('INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,sort_order,explanation,concept) VALUES(?,?,?,?,?,?,?,?,?)',[school,exercise,ctx.question_text,ctx.question_type,JSON.stringify(ctx.options),ctx.correct_answer.id,1,ctx.teacher_explanation,ctx.concept]);
      ids={school,classId,subject,teacher,student,peer,lesson,exercise,question};await conn.commit();
    }catch(e){await conn.rollback();throw e;}finally{conn.release();}
    const integration=require('../src/services/ai/ai-integration.service'),contextService=require('../src/services/ai/ai-context.service');
    const config=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'});
    const inner=integration.createIntegrationService({config,mockFixture:response,contextBuilder:async(u,b)=>checkedContext(await contextService.buildContext(u,b),ctx)});
    const service=scopedService(inner,ids);integration.getIntegrationService=()=>service;
    const app=require('../src/app');
    server=await new Promise((ok,fail)=>{const s=app.listen(port,'127.0.0.1',()=>ok(s));s.once('error',fail);});
    return {base:'http://127.0.0.1:'+server.address().port,ids,password,peerPassword,db,pool,close,reviewMode:reviewed?.review_mode??'offline_fixture'};
  }catch(e){await close();throw e;}
}
async function main(){
  if(process.argv.length!==2)throw Error('No command-line fixture accepted.');
  const d=await startDemo();
  console.log(d.reviewMode==='human_edited'?'REPLAY OF PREGENERATED GROQ CONTENT WITH HUMAN-APPROVED CORRECTIONS; NOT LIVE AI.':'REPLAY OF HUMAN-APPROVED PREGENERATED GROQ RESPONSE; NOT LIVE AI.');
  console.log('Local login: '+d.base+'/auth/student-login.html');console.log('Synthetic username: demo_student');console.log('Temporary password: '+d.password);console.log('Exercise: '+d.base+'/student/exercise.html?exercise_id='+d.ids.exercise);console.log('Press Ctrl+C to remove isolated demo database.');
  let stopping=false;async function stop(){if(stopping)return;stopping=true;try{await d.close();}catch(e){console.error('Demo cleanup failed; isolated database:',d.db);process.exitCode=1;}}
  process.once('SIGINT',stop);process.once('SIGTERM',stop);
}
if(require.main===module)main().catch(e=>{console.error('Demo startup failed:',e.code||e.message);process.exitCode=1;});
module.exports={startDemo,scopedService,checkedContext};
