'use strict';
const {randomBytes}=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');
const fixed=require('./teacher-ai-context.json');
// Single-page synthetic text PDF, standard Helvetica and ASCII text. No external library.
function pdfBytes(){const words=fixed.pdf_text.split(' '),lines=[];let line='';for(const word of words){if((line+' '+word).length>72){lines.push(line);line=word;}else line=(line+' '+word).trim();}if(line)lines.push(line);const stream='BT /F1 12 Tf 15 TL 50 750 Td '+lines.map((l,i)=>(i?'T* ':'')+'('+l.replace(/[()\\]/g,'\\$&')+') Tj').join('\n')+' ET\n';const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`];let out='%PDF-1.4\n',offsets=[0];objs.forEach((x,i)=>{offsets.push(Buffer.byteLength(out));out+=`${i+1} 0 obj\n${x}\nendobj\n`;});const xref=Buffer.byteLength(out);out+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;return Buffer.from(out);}
async function fixtureFile(name,bytes){const p=path.join(__dirname,name);try{await fs.writeFile(p,bytes,{flag:'wx'});}catch(e){if(e.code!=='EEXIST'||!(await fs.readFile(p)).equals(Buffer.from(bytes)))throw Error('Existing fixture differs; preserve or rename it first: '+name);}}
async function main(){
 if(process.argv.length!==3||process.argv[2]!=='--create-synthetic')throw Error('Use --create-synthetic for adult local testing only.');
 require('dotenv').config({quiet:true});if(process.env.NODE_ENV!=='development'||process.env.DB_NAME!=='taiz_education_mvp'||!['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST))throw Error('Local development DB required.');
 await fixtureFile('teacher-ai-source.pdf',pdfBytes());await fixtureFile('teacher-ai-transcript.txt',Buffer.from(fixed.transcript+'\n','utf8'));
 const {pool}=require('../src/config/database'),bcrypt=require('bcryptjs');let conn;
 try{conn=await pool.getConnection();await conn.beginTransaction();const exec=(s,a=[])=>conn.execute(s,a),insert=async(s,a)=>{await exec(s,a);return (await exec('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0][0].id;};
 const suffix=randomBytes(8).toString('hex'),username='ai_teacher_'+suffix,password=randomBytes(16).toString('hex');
 const school=await insert('INSERT INTO schools(name) VALUES(?)',['مدرسة اختبار المعلم الاصطناعية '+suffix]);
 await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[school,fixed.grade_name,'أ']);const subject=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[school,fixed.subject_name]);
 const roster=await insert("INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,NULL,?,'teacher')",[school,'معلم اصطناعي للاختبار']);const teacher=await insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[school,roster,username,await bcrypt.hash(password,12)]);
 await exec('INSERT INTO courses(school_id,grade_name,subject_id) VALUES(?,?,?)',[school,fixed.grade_name,subject]);
 const lesson=await insert("INSERT INTO lessons(school_id,grade_name,subject_id,teacher_id,title,unit_name,body,lesson_date,status,published_at) VALUES(?,?,?,?,?,?,?,CURRENT_DATE,'draft',NULL)",[school,fixed.grade_name,subject,teacher,fixed.lesson_title,fixed.unit_name,fixed.lesson_content]);
 const exercise=await insert("INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(?,?,?,'draft')",[school,lesson,fixed.exercise_title]);await conn.commit();
 console.log('SYNTHETIC TEACHER CREATED. Adult developer only.');console.log('Username: '+username);console.log('Password: '+password);console.log('AI_TEACHER_TEST_SCOPE='+[school,teacher,lesson,exercise,username].join(','));console.log('Lesson: http://127.0.0.1:3000/teacher/lesson-editor.html?lesson_id='+lesson);console.log('Exercise: http://127.0.0.1:3000/teacher/exercise-editor.html?exercise_id='+exercise);console.log('PDF upload: demo/teacher-ai-source.pdf; transcript: demo/teacher-ai-transcript.txt');
 }catch(e){if(conn)await conn.rollback();throw e;}finally{if(conn)conn.release();await pool.end();}
}
if(require.main===module)main().catch(e=>{console.error('Teacher setup failed:',e.code||'SETUP_FAILED');process.exitCode=1;});
module.exports={pdfBytes};
