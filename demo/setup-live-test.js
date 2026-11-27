'use strict';
// Creates only synthetic rows in the existing local DB; does not touch real accounts.
const {randomBytes}=require('node:crypto');
const ctx=require('./educational-context.json');
async function main(){
  if(process.argv.length!==3||process.argv[2]!=='--create-synthetic')throw Error('Use --create-synthetic only for local adult developer testing.');
  require('dotenv').config({quiet:true});
  if(process.env.NODE_ENV!=='development'||process.env.DB_NAME!=='taiz_education_mvp'||!['localhost','127.0.0.1','::1'].includes(process.env.DB_HOST))throw Error('Local development database required.');
  const {pool}=require('../src/config/database'),bcrypt=require('bcryptjs');
  let conn;
  try{
    conn=await pool.getConnection();await conn.beginTransaction();
    const exec=(sql,args=[])=>conn.execute(sql,args),insert=async(sql,args)=>{await exec(sql,args);return (await exec('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0][0].id;};
    const suffix=randomBytes(8).toString('hex'),username='live_student_'+suffix,password=randomBytes(16).toString('hex');
    const school=await insert('INSERT INTO schools(name) VALUES(?)',['مدرسة اختبار اصطناعية '+suffix]);
    const cls=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[school,ctx.grade_name,'أ']);
    const subject=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[school,ctx.subject_name]);
    async function account(role,name,login,pwd,classId){const roster=await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[school,classId,name,role]);return insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[school,roster,login,await bcrypt.hash(pwd,12)]);}
    const teacher=await account('teacher','معلم اصطناعي','live_teacher_'+suffix,randomBytes(32).toString('hex'),null);
    const student=await account('student','طالب اصطناعي للاختبار',username,password,cls);
    await exec('INSERT INTO courses(school_id,grade_name,subject_id) VALUES(?,?,?)',[school,ctx.grade_name,subject]);
    const lesson=await insert("INSERT INTO lessons(school_id,grade_name,subject_id,teacher_id,title,unit_name,body,lesson_date,status,published_at) VALUES(?,?,?,?,?,?,?,CURRENT_DATE,'published',NOW())",[school,ctx.grade_name,subject,teacher,ctx.lesson_title,ctx.unit_name,ctx.lesson_content]);
    const exercise=await insert("INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(?,?,?,'published')",[school,lesson,ctx.exercise_title]);
    const question=await insert('INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,sort_order,explanation,concept) VALUES(?,?,?,?,?,?,?,?,?)',[school,exercise,ctx.question_text,ctx.question_type,JSON.stringify(ctx.options),ctx.correct_answer.id,1,ctx.teacher_explanation,ctx.concept]);
    await conn.commit();
    console.log('SYNTHETIC ACCOUNT CREATED. Adult developer only. Keep password private.');
    console.log('Username: '+username);console.log('Password: '+password);
    console.log('Copy this scope line to .env (one line only):');
    console.log('AI_LIVE_TEST_SCOPE='+[school,cls,student,exercise,question,username].join(','));
    console.log('Exercise: http://127.0.0.1:3000/student/exercise.html?exercise_id='+exercise);
    console.log('Synthetic records remain in the database; disable AI_LIVE_TEST_ENABLED after testing.');
  }catch(e){if(conn)await conn.rollback();throw e;}finally{if(conn)conn.release();await pool.end();}
}
if(require.main===module)main().catch(e=>{console.error('Synthetic setup failed:',e.code||'SETUP_FAILED');process.exitCode=1;});
