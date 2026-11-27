'use strict';
// Run from the project root. This file can remain in the extracted test package.
const path = require('node:path');
const projectRequire = require('node:module').createRequire(path.resolve('package.json'));
async function regression() {
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const pathUtil = require('node:path');
const testFiles=[];const testDirs=new Set();
const jwt = projectRequire('jsonwebtoken');
const {pool} = projectRequire('./src/config/database');
const {jwtSecret,cookieName} = projectRequire('./src/config/auth.config');
const app = projectRequire('./src/app');
const suffix = crypto.randomBytes(8).toString('hex');
const tables=['schools','school_classes','subjects','school_roster','users','courses','lessons','exercises','lesson_files','exercise_questions'];
let conn, server, transaction=false, passed=0;
const originalExecute=pool.execute;
function pass(label){console.log(`PASS ${++passed}/37: ${label}`);}
async function run(){
  try {
    assert.equal(process.env.NODE_ENV,'development','Tests require development mode.');
    assert.ok(['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST),'Local database required.');
    conn=await pool.getConnection();
    const exec=(sql,args=[])=>conn.execute(sql,args);
    const rows=async(sql,args=[])=>(await exec(sql,args))[0];
    assert.ok(['taiz_education_mvp','taiz_education_ai_test'].includes((await rows('SELECT DATABASE() AS db'))[0].db));
    const engines=await rows(`SELECT ENGINE AS engine FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${tables.map(()=>'?').join(',')})`,tables);
    assert.equal(engines.length,tables.length);assert.ok(engines.every(t=>t.engine==='InnoDB'));
    await conn.beginTransaction();transaction=true;
    // Route SQL and authentication read the same uncommitted fixtures in this test process only.
    pool.execute=(sql,args)=>conn.execute(sql,args);
    async function insert(sql,args){await exec(sql,args);return (await rows('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id;}
    async function school(n){
      const name=`TAIZ-TEST-69-${suffix}-${n}`;
      const id=await insert('INSERT INTO schools(name) VALUES(?)',[name]);
      const classes={};for(const [key,grade,section] of [['a','Grade 9','A'],['b','Grade 9','B'],['c','Grade 8','A']])classes[key]=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[id,grade,section]);
      const subjects={};for(const name of ['Science','Math','Empty','DraftOnly','OtherGrade'])subjects[name]=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[id,name]);
      return {id,name,classes,subjects};
    }
    async function account(s,role,n,cls=null){
      const roster=await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[s.id,cls,`Fixture ${n}`,role]);
      const id=await insert('INSERT INTO users(school_id,roster_id,username,password_hash) VALUES(?,?,?,?)',[s.id,roster,`test69_${suffix}_${n}`,'!temporary-no-login']);
      return {id,cookie:cookieName+'='+jwt.sign({user_id:id,school_id:s.id,role},jwtSecret,{algorithm:'HS256',expiresIn:'5m'})};
    }
    async function course(s,grade,subject){await exec('INSERT INTO courses(school_id,grade_name,subject_id) VALUES(?,?,?)',[s.id,grade,subject]);}
    async function lesson(s,t,grade,subject,title,status){return insert('INSERT INTO lessons(school_id,grade_name,subject_id,teacher_id,title,body,lesson_date,status,published_at) VALUES(?,?,?,?,?,?,CURRENT_DATE,?,IF(?=\'published\',NOW(),NULL))',[s.id,grade,subject,t.id,title,'Fixture content',status,status]);}
    async function exercise(s,l,title,status){return insert('INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(?,?,?,?)',[s.id,l,title,status]);}
    const a=await school(1),b=await school(2);
    const t=await account(a,'teacher',1),peer=await account(a,'teacher',2),other=await account(b,'teacher',3),sa=await account(a,'student',4,a.classes.a),sb=await account(a,'student',5,a.classes.b),sc=await account(a,'student',6,a.classes.c),sd=await account(b,'student',7,b.classes.a);
    server=await new Promise((resolve,reject)=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));s.once('error',reject);});
    const base='http://127.0.0.1:'+server.address().port;
    const prefix='/api/student', list=prefix+'/courses', detail=id=>list+'/details?'+new URLSearchParams({subject_id:id});
    async function req(path,who,expected=200){const r=await fetch(base+path,{headers:who?{Cookie:who.cookie}:{},signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,expected,`${path}: HTTP ${r.status} expected ${expected}`);if(path.startsWith(prefix))assert.equal(data.success,expected===200);return data;}
    for(const path of [list,detail(a.subjects.Science)]){await req(path,null,401);await req(path,t,403);}
    pass('authentication and student-only authorization');
    for(const path of [list+'/details',detail('0'),detail('18446744073709551616'),detail('1 OR 1=1'),detail(a.subjects.Science)+'&subject_id=1',detail(a.subjects.Science)+'&school_id='+b.id,list+'?grade_name=Grade+8',list+'?school_id='+b.id])await req(path,sa,400);
    pass('strict subject ID validation and rejected scope overrides');
    const empty=await req(list,sa);assert.deepEqual(empty.data,[]);assert.deepEqual(empty.summary,{courses_count:0,lessons_count:0,exercises_count:0});assert.equal(empty.school_name,a.name);
    for(const name of ['Science','Math','Empty','DraftOnly'])await course(a,'Grade 9',a.subjects[name]);
    await course(a,'Grade 8',a.subjects.OtherGrade);await course(b,'Grade 9',b.subjects.Science);
    const l1=await lesson(a,t,'Grade 9',a.subjects.Science,'One','published');
    const l2=await lesson(a,peer,'Grade 9',a.subjects.Science,'Two','published');
    const l3=await lesson(a,t,'Grade 9',a.subjects.Science,'Draft','draft');
    const m=await lesson(a,t,'Grade 9',a.subjects.Math,'Math','published');
    const d=await lesson(a,t,'Grade 9',a.subjects.DraftOnly,'Draft only','draft');
    await lesson(a,t,'Grade 8',a.subjects.OtherGrade,'Other grade','published');
    await lesson(b,other,'Grade 9',b.subjects.Science,'Other school','published');
    assert.equal((await req(list,sa)).data.length,2);await req(detail(a.subjects.Empty),sa,404);await req(detail(a.subjects.DraftOnly),sa,404);
    pass('empty state, only published courses, multiple teachers');
    await exercise(a,l1,'One','published');await exercise(a,l1,'Two','published');await exercise(a,l1,'Draft exercise','draft');await exercise(a,l2,'Three','published');await exercise(a,l3,'Published under draft lesson','published');await exercise(a,d,'Draft lesson exercise','draft');
    const science={subject_id:a.subjects.Science,subject_name:'Science',grade_name:'Grade 9',lessons_count:2,exercises_count:3};
    const math={subject_id:a.subjects.Math,subject_name:'Math',grade_name:'Grade 9',lessons_count:1,exercises_count:0};
    const result=await req(list,sa);assert.deepEqual(result.data,[math,science]);assert.deepEqual(result.summary,{courses_count:2,lessons_count:3,exercises_count:3});assert.equal(result.school_name,a.name);assert.deepEqual((await req(detail(a.subjects.Science),sa)).data,science);assert.deepEqual((await req(detail(a.subjects.Math),sa)).data,math);
    pass('distinct counts, published exercises only, zero-exercise lesson and details');
    assert.deepEqual((await req(list,sb)).data,result.data);assert.deepEqual((await req(detail(a.subjects.Science),sb)).data,science);
    assert.deepEqual((await req(list,sc)).data.map(x=>x.subject_id),[a.subjects.OtherGrade]);await req(detail(a.subjects.Science),sc,404);await req(detail(a.subjects.OtherGrade),sa,404);
    pass('same-grade sections share content; other grade isolated');
    assert.deepEqual((await req(list,sd)).data.map(x=>x.subject_id),[b.subjects.Science]);assert.equal((await req(list,sd)).school_name,b.name);await req(detail(b.subjects.Science),sa,404);await req(detail(a.subjects.Science),sd,404);
    pass('cross-school isolation in list and details');
    // Test visibility after the same state changes produced by publication services.
    await exec("UPDATE lessons SET status='draft',published_at=NULL WHERE school_id=? AND lesson_id=?",[a.id,m]);await req(detail(a.subjects.Math),sa,404);assert.deepEqual((await req(list,sa)).summary,{courses_count:1,lessons_count:2,exercises_count:3});
    await exec("UPDATE lessons SET status='published',published_at=NOW() WHERE school_id=? AND lesson_id=?",[a.id,m]);assert.deepEqual((await req(list,sa)).data,result.data);
    pass('last published lesson removed and restored in course list');
    const teacher=await req('/api/teacher/courses',t);assert.equal(teacher.success,true);assert.ok(teacher.data.some(x=>x.subject_id===a.subjects.Science));await req('/api/teacher/courses',sa,403);
    const health=await req('/api/health',null);assert.equal(health.database,'connected');
    pass('existing teacher routes and health remain functional');

    const lessonList=id=>prefix+'/lessons?'+new URLSearchParams({subject_id:id});
    const lessonDetails=id=>prefix+'/lessons/'+encodeURIComponent(id);
    for(const path of [lessonList(a.subjects.Science),lessonDetails(l1)]){await req(path,null,401);await req(path,t,403);}
    for(const path of [prefix+'/lessons',lessonList('0'),lessonList('18446744073709551616'),lessonList('1 OR 1=1'),lessonList(a.subjects.Science)+'&subject_id=1',lessonList(a.subjects.Science)+'&school_id='+b.id,lessonList(a.subjects.Science)+'&grade_name=Grade+8',lessonDetails('0'),lessonDetails('18446744073709551616'),lessonDetails('1 OR 1=1'),lessonDetails(l1)+'?school_id='+b.id])await req(path,sa,400);
    pass('lesson endpoint authentication, ID validation and scope overrides');
    // Existing course with no published lessons: empty result; unknown/out-of-scope: 404.
    for(const id of [a.subjects.Empty,a.subjects.DraftOnly])assert.deepEqual(await req(lessonList(id),sa),{success:true,data:[],summary:{units_count:0,lessons_count:0}});
    await req(lessonList(b.subjects.Science),sa,404);await req(lessonList(a.subjects.OtherGrade),sa,404);
    await req(lessonDetails(l3),sa,404);await req(lessonDetails(d),sa,404);
    pass('empty scoped courses, unknown courses and draft exclusion');
    await exec("UPDATE lessons SET unit_name='Light',lesson_date='2026-01-03' WHERE lesson_id=?",[l1]);
    await exec("UPDATE lessons SET unit_name='Electricity',lesson_date='2026-01-02' WHERE lesson_id=?",[l2]);
    const extra1=await lesson(a,t,'Grade 9',a.subjects.Science,'Light early','published');
    const extra2=await lesson(a,peer,'Grade 9',a.subjects.Science,'Light tie','published');
    const extra3=await lesson(a,t,'Grade 9',a.subjects.Science,'No unit','published');
    const extra4=await lesson(a,t,'Grade 9',a.subjects.Science,'Blank unit','published');
    const extra5=await lesson(a,t,'Grade 9',a.subjects.Science,'Third unit','published');
    await exec("UPDATE lessons SET unit_name=' Light ',lesson_date='2026-01-01' WHERE lesson_id=?",[extra1]);
    await exec("UPDATE lessons SET unit_name='Light',lesson_date='2026-01-03' WHERE lesson_id=?",[extra2]);
    await exec("UPDATE lessons SET unit_name=NULL,lesson_date='2025-12-01' WHERE lesson_id=?",[extra3]);
    await exec("UPDATE lessons SET unit_name='   ',lesson_date='2025-12-02' WHERE lesson_id=?",[extra4]);
    await exec("UPDATE lessons SET unit_name='Sound',lesson_date='2026-01-04' WHERE lesson_id=?",[extra5]);
    const grouped=await req(lessonList(a.subjects.Science),sa);
    assert.deepEqual(grouped.summary,{units_count:4,lessons_count:7});
    assert.deepEqual(grouped.data.map(x=>x.unit_name),['Light','Electricity','Sound',null]);
    assert.deepEqual(grouped.data.map(x=>x.lessons.map(y=>y.lesson_id)),[[extra1,l1,extra2],[l2],[extra5],[extra3,extra4]]);
    assert.deepEqual(grouped.data[0].lessons.map(x=>x.teacher_name),['Fixture 1','Fixture 1','Fixture 2']);
    pass('unit grouping, chronological order, ID tie-break and other lessons last');
    for(const n of [1,2])await exec('INSERT INTO lesson_files(school_id,lesson_id,original_name,storage_path,mime_type,size_bytes) VALUES(?,?,?,?,?,?)',[a.id,l1,`test${n}.pdf`,`test67/${suffix}/${n}.pdf`,'application/pdf',100]);
    const refreshed=await req(lessonList(a.subjects.Science),sa);
    const listed=refreshed.data[0].lessons.find(x=>x.lesson_id===l1);
    assert.deepEqual(listed,{lesson_id:l1,title:'One',lesson_date:'2026-01-03',teacher_name:'Fixture 1',files_count:2,exercises_count:2});
    const full=(await req(lessonDetails(l1),sa)).data;
    assert.deepEqual(full,{...listed,unit_name:'Light',subject_id:a.subjects.Science,subject_name:'Science',grade_name:'Grade 9',body:'Fixture content'});
    assert.equal((await req(lessonDetails(extra3),sa)).data.unit_name,null);
    assert.equal((await req(lessonDetails(l2),sa)).data.teacher_name,'Fixture 2');
    assert.equal((await req(lessonDetails(extra4),sa)).data.exercises_count,0);
    pass('explicit response fields, text only in details, teacher and independent counts');
    assert.deepEqual(await req(lessonList(a.subjects.Science),sb),refreshed);
    assert.deepEqual((await req(lessonDetails(l1),sb)).data,full);
    await req(lessonDetails(l1),sc,404);await req(lessonDetails(l1),sd,404);
    const foreign=(await req(lessonList(b.subjects.Science),sd)).data[0].lessons[0].lesson_id;
    const otherGrade=(await req(lessonList(a.subjects.OtherGrade),sc)).data[0].lessons[0].lesson_id;
    await req(lessonDetails(foreign),sa,404);await req(lessonDetails(otherGrade),sa,404);
    pass('same-grade sections, cross-grade and cross-school direct ID isolation');
    await exec("UPDATE lessons SET status='draft',published_at=NULL WHERE lesson_id=?",[l1]);
    await req(lessonDetails(l1),sa,404);
    assert.equal((await req(lessonList(a.subjects.Science),sa)).summary.lessons_count,6);
    await exec("UPDATE lessons SET status='published',published_at=NOW() WHERE lesson_id=?",[l1]);
    assert.deepEqual(await req(lessonList(a.subjects.Science),sa),refreshed);
    assert.deepEqual((await req(lessonDetails(l1),sa)).data,full);
    pass('unpublish and republish immediately change student visibility');
    for(const [path,markers] of [
      ['/student/', ['id="session-content"','/js/student.js']],
      ['/student/course.html?subject_id='+a.subjects.Science, ['id="units-list"','id="stat-units"','id="lessons-empty"','/js/student-course.js']],
      ['/js/student-course.js', ['/api/student/lessons?','/api/student/courses/details?','createDocumentFragment','textContent','student/lesson.html?']],
      ['/css/student.css', ['.student-unit','.student-lesson-card','@media(max-width:520px)']],
      ['/teacher/', ['data-role="teacher"','/js/teacher.js']]
    ]){
      const response=await fetch(base+path,{signal:AbortSignal.timeout(15000)});assert.equal(response.status,200,path);
      const html=await response.text();for(const marker of markers)assert.ok(html.includes(marker),`${path}: missing ${marker}`);
      assert.ok(response.headers.get('content-security-policy'),path+' missing CSP');
    }
    pass('course UI, accordion assets and existing student and teacher pages');
    for(const [path,markers] of [
      ['/student/lesson.html?lesson_id='+l1, ['id="session-content"','id="lesson-body"','id="tab-content"','id="tab-files"','id="tab-exercises"','id="previous-lesson"','id="next-lesson"','/js/student-lesson.js','/js/session.js','/css/student-lesson.css']],
      ['/js/student-lesson.js',['/api/student/lessons/','/api/student/lessons?','textContent','renderNavigation','MutationObserver']],
      ['/css/student-lesson.css',['white-space:pre-wrap','lesson-tabs','lesson-nav-links','@media(max-width:420px)']]
    ]){
      const response=await fetch(base+path,{signal:AbortSignal.timeout(15000)});assert.equal(response.status,200,path);
      const html=await response.text();for(const marker of markers)assert.ok(html.includes(marker),`${path}: missing ${marker}`);
      assert.ok(response.headers.get('content-security-policy'),path+' missing CSP');
    }
    pass('lesson UI, tabs, navigation, responsive assets and CSP');

    const fileList=id=>prefix+'/lessons/'+id+'/files';
    const fileView=id=>prefix+'/files/'+id+'/view';
    const fileDownload=id=>prefix+'/files/'+id+'/download';
    for(const url of [fileList(l1),fileView('1'),fileDownload('1')]){await req(url,null,401);await req(url,t,403);await req(url+'?school_id='+b.id,sa,400);}
    for(const id of ['0','18446744073709551616','1%20OR%201'])for(const fn of [fileList,fileView,fileDownload])await req(fn(id),sa,400);
    pass('file authentication, IDs and scope validation');
    assert.deepEqual(await req(fileList(extra5),sa),{success:true,data:[]});
    await req(fileList(l3),sa,404);await req(fileList(foreign),sa,404);await req(fileList(otherGrade),sa,404);
    const fixtures=[];
    async function makeFile(s,l,ext,mime,bytes,name,write=true,relativeOverride=null){
      const relative=relativeOverride||`lessons/school-${s.id}/lesson-${l}/${crypto.randomUUID()}.${ext}`;
      if(write){const root=pathUtil.resolve('uploads');const absolute=pathUtil.join(root,...relative.split('/'));const dir=pathUtil.dirname(absolute);await fs.mkdir(dir,{recursive:true});await fs.writeFile(absolute,bytes,{flag:'wx'});testFiles.push(absolute);testDirs.add(dir);testDirs.add(pathUtil.dirname(dir));}
      const id=await insert('INSERT INTO lesson_files(school_id,lesson_id,original_name,storage_path,mime_type,size_bytes) VALUES(?,?,?,?,?,?)',[s.id,l,name,relative,mime,bytes.length]);
      return {id,bytes,name,mime,relative};
    }
    const pdf=await makeFile(a,extra5,'pdf','application/pdf',Buffer.from('%PDF-1.4\nFixture bytes for transport testing\n%%EOF\n'),'\u0634\u0631\u062d.pdf');
    const png=await makeFile(a,extra5,'png','image/png',Buffer.from('89504e470d0a1a0a0000000d49484452','hex'),'image.png');
    const mp4=await makeFile(a,extra5,'mp4','video/mp4',Buffer.from('000000186674797069736f6d0000000069736f6d6d703432','hex'),'video.mp4');
    fixtures.push(pdf,png,mp4);
    const expected=fixtures.map(f=>({file_id:f.id,lesson_id:extra5,original_name:f.name,mime_type:f.mime,size_bytes:f.bytes.length}));
    assert.deepEqual((await req(fileList(extra5),sa)).data,expected);
    assert.deepEqual((await req(fileList(extra5),sb)).data,expected);
    pass('file metadata only, empty state and same-grade access');
    async function binary(url,who,expectedStatus=200,headers={}){const res=await fetch(base+url,{headers:{Cookie:who.cookie,...headers},signal:AbortSignal.timeout(15000)});assert.equal(res.status,expectedStatus,url);return {res,bytes:Buffer.from(await res.arrayBuffer())};}
    for(const f of fixtures){
      const view=await binary(fileView(f.id),sa);assert.deepEqual(view.bytes,f.bytes);assert.equal(view.res.headers.get('content-type'),f.mime);assert.match(view.res.headers.get('content-disposition'),/^inline;/);assert.match(view.res.headers.get('cache-control'),/no-store/);assert.equal(view.res.headers.get('x-content-type-options'),'nosniff');
      const down=await binary(fileDownload(f.id),sb);assert.deepEqual(down.bytes,f.bytes);assert.match(down.res.headers.get('content-disposition'),/^attachment;/);assert.ok(down.res.headers.get('content-disposition').includes(encodeURIComponent(f.name)));
    }
    pass('inline, attachment, original Arabic filename and byte integrity');
    const range=await binary(fileView(mp4.id),sa,206,{Range:'bytes=4-11'});assert.deepEqual(range.bytes,mp4.bytes.subarray(4,12));assert.equal(range.res.headers.get('content-range'),`bytes 4-11/${mp4.bytes.length}`);assert.equal(range.res.headers.get('accept-ranges'),'bytes');
    await binary(fileView(mp4.id),sa,416,{Range:'bytes=9999-10000'});
    pass('HTTP Range partial response and unsatisfiable range');
    for(const who of [sc,sd])for(const f of fixtures){await req(fileView(f.id),who,404);await req(fileDownload(f.id),who,404);}
    const missing=await makeFile(a,extra5,'pdf','application/pdf',pdf.bytes,'missing.pdf',false);
    const unsafe=await makeFile(a,extra5,'pdf','application/pdf',pdf.bytes,'unsafe.pdf',false,'../../.env');
    const wrongSize=await makeFile(a,extra5,'pdf','application/pdf',pdf.bytes,'wrong-size.pdf');await exec('UPDATE lesson_files SET size_bytes=size_bytes+1 WHERE file_id=?',[wrongSize.id]);
    for(const f of [missing,unsafe,wrongSize]){await req(fileView(f.id),sa,404);await req(fileDownload(f.id),sa,404);}
    assert.equal((await fetch(base+'/uploads/'+pdf.relative)).status,404);
    await exec("UPDATE lessons SET status='draft',published_at=NULL WHERE lesson_id=?",[extra5]);await req(fileList(extra5),sa,404);await req(fileView(pdf.id),sa,404);await req(fileDownload(pdf.id),sa,404);
    await exec("UPDATE lessons SET status='published',published_at=NOW() WHERE lesson_id=?",[extra5]);await binary(fileView(pdf.id),sa);
    pass('school and grade isolation, missing and unsafe paths, unpublish, protected storage');
    for(const [url,markers] of [['/student/lesson.html',['id="student-file-dialog"','id="student-file-list"','/js/student-files.js']],['/js/student-files.js',['/api/student/files/','/files','preload','showModal','textContent','closePreview']],['/css/student-lesson.css',['student-file-dialog','zoom-200','student-file-card']]]){
      const res=await fetch(base+url);assert.equal(res.status,200);const text=await res.text();for(const marker of markers)assert.ok(text.includes(marker),url+': '+marker);assert.ok(res.headers.get('content-security-policy'));
    }
    pass('file UI assets, preview and lazy-loading wiring');

    const exerciseList=id=>prefix+'/lessons/'+id+'/exercises';
    const exerciseDetails=id=>prefix+'/exercises/'+id;
    for(const url of [exerciseList(l1),exerciseDetails('1')]){
      await req(url,null,401);await req(url,t,403);
      for(const query of ['?school_id='+b.id,'?grade_name=Grade+8','?include_answers=true'])await req(url+query,sa,400);
    }
    for(const id of ['0','18446744073709551616','1%20OR%201'])for(const fn of [exerciseList,exerciseDetails])await req(fn(id),sa,400);
    pass('exercise authentication, strict IDs and rejected scope overrides');
    assert.deepEqual(await req(exerciseList(extra4),sa),{success:true,data:[]});
    await req(exerciseList(l3),sa,404);await req(exerciseList(foreign),sa,404);await req(exerciseList(otherGrade),sa,404);
    const e1=await exercise(a,extra1,'First exercise','published');
    const draftE=await exercise(a,extra1,'Draft exercise','draft');
    const e2=await exercise(a,extra1,'Second exercise','published');
    const draftParentE=await exercise(a,l3,'Published under draft','published');
    const foreignE=await exercise(b,foreign,'Foreign exercise','published');
    const gradeE=await exercise(a,otherGrade,'Other grade exercise','published');
    async function question(s,e,text,type,options,correct,order){return insert('INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,sort_order,explanation,concept) VALUES(?,?,?,?,?,?,?,?,?)',[s.id,e,text,type,JSON.stringify(options),correct,order,'private explanation','private concept']);}
    const opts=[{id:'B',text:'Option B'},{id:'A',text:'Option A'}];
    const tf=[{id:'true',text:'\u0635\u062d'},{id:'false',text:'\u062e\u0637\u0623'}];
    const q2=await question(a,e1,'Second question','multiple_choice',opts,'A',2);
    const q1=await question(a,e1,'First question','true_false',tf,'false',1);
    const q3=await question(a,e1,'Third question','multiple_choice',[{id:'A',text:'A'},{id:'B',text:'B',correct_answer:'B',explanation:'private nested explanation',concept:'private nested concept'}],'B',2);
    await question(a,e2,'Separate question','multiple_choice',opts,'B',1);
    await question(a,draftE,'Draft question','true_false',tf,'true',1);
    const expectedExercises=[{exercise_id:e1,lesson_id:extra1,title:'First exercise',questions_count:3},{exercise_id:e2,lesson_id:extra1,title:'Second exercise',questions_count:1}];
    assert.deepEqual((await req(exerciseList(extra1),sa)).data,expectedExercises);
    assert.deepEqual((await req(exerciseList(extra1),sb)).data,expectedExercises);
    pass('published exercise list, independent counts, empty state and numeric order');
    const expectedDetails={exercise_id:e1,lesson_id:extra1,lesson_title:'Light early',title:'First exercise',questions_count:3,questions:[
      {question_id:q1,question_type:'true_false',question_text:'First question',options:tf,sort_order:1},
      {question_id:q2,question_type:'multiple_choice',question_text:'Second question',options:opts,sort_order:2},
      {question_id:q3,question_type:'multiple_choice',question_text:'Third question',options:[{id:'A',text:'A'},{id:'B',text:'B'}],sort_order:2}
    ]};
    async function checkDetails(who){const {exercise_version,...actual}=(await req(exerciseDetails(e1),who)).data;assert.match(exercise_version,/^[a-f0-9]{64}$/);assert.deepEqual(actual,expectedDetails);return exercise_version;}
    assert.equal(await checkDetails(sa),await checkDetails(sb));
    const second=(await req(exerciseDetails(e2),sa)).data;assert.equal(second.questions_count,1);assert.equal(second.questions[0].question_text,'Separate question');
    const cache=await fetch(base+exerciseDetails(e1),{headers:{Cookie:sa.cookie}});assert.match(cache.headers.get('cache-control'),/no-store/);await cache.text();
    // Stage 8: use the same authenticated fixtures and transaction. No progress writes to SQL.
    const catalogUrl=prefix+'/progress/catalog', scopedCatalog=catalogUrl+'?lesson_id='+extra1;
    await req(catalogUrl,null,401);await req(catalogUrl,t,403);
    await req(catalogUrl+'?school_id='+b.id,sa,400);await req(catalogUrl+'?lesson_id=0',sa,400);
    await req(scopedCatalog,sc,404);await req(scopedCatalog,sd,404);await req(catalogUrl+'?lesson_id='+l3,sa,404);
    const cat=(await req(scopedCatalog,sa)).data;assert.equal(cat.length,1);assert.equal(cat[0].lesson_id,extra1);
    assert.deepEqual(cat[0].exercises.map(({exercise_id,questions_count})=>({exercise_id,questions_count})),expectedExercises.map(({exercise_id,questions_count})=>({exercise_id,questions_count})));
    assert.equal(cat[0].exercises[0].exercise_version,await checkDetails(sa));
    assert.ok(!JSON.stringify(cat).match(/correct_answer|question_text|private explanation|private nested|options/));
    assert.deepEqual((await req(catalogUrl+'?lesson_id='+extra4,sa)).data[0].exercises,[]);
    const meA=await fetch(base+'/api/auth/me',{headers:{Cookie:sa.cookie}}),meB=await fetch(base+'/api/auth/me',{headers:{Cookie:sb.cookie}});
    const partition=meA.headers.get('x-taiz-progress-scope');assert.match(partition,/^[a-f0-9]{64}$/);assert.notEqual(partition,meB.headers.get('x-taiz-progress-scope'));await meA.text();await meB.text();
    const sameScope=await fetch(base+scopedCatalog,{headers:{Cookie:sa.cookie,'X-Taiz-Progress-Scope':partition}});assert.equal(sameScope.status,200);assert.equal(sameScope.headers.get('x-taiz-progress-scope'),partition);await sameScope.text();
    const changedScope=await fetch(base+scopedCatalog,{headers:{Cookie:sb.cookie,'X-Taiz-Progress-Scope':partition}});assert.equal(changedScope.status,409);assert.equal((await changedScope.json()).code,'SESSION_CHANGED');
    pass('both question types, explicit public fields, progress catalog/version and account partition authorization');
    for(const id of [draftE,draftParentE,foreignE,gradeE])await req(exerciseDetails(id),sa,404);
    for(const who of [sc,sd]){await req(exerciseList(extra1),who,404);await req(exerciseDetails(e1),who,404);}
    assert.equal((await req(exerciseDetails(foreignE),sd)).data.exercise_id,foreignE);assert.equal((await req(exerciseDetails(gradeE),sc)).data.exercise_id,gradeE);
    pass('same-grade sections, cross-school and cross-grade isolation, draft protection');
    await exec("UPDATE exercises SET status='draft' WHERE exercise_id=?",[e1]);await req(exerciseDetails(e1),sa,404);assert.deepEqual((await req(exerciseList(extra1),sa)).data,[expectedExercises[1]]);
    await exec("UPDATE exercises SET status='published' WHERE exercise_id=?",[e1]);
    await exec("UPDATE lessons SET status='draft',published_at=NULL WHERE lesson_id=?",[extra1]);await req(exerciseList(extra1),sa,404);await req(exerciseDetails(e1),sa,404);await req(exerciseDetails(e2),sa,404);
    await exec("UPDATE lessons SET status='published',published_at=NOW() WHERE lesson_id=?",[extra1]);await checkDetails(sa);
    pass('exercise and lesson unpublish and republish visibility');
    const brokenE=await exercise(a,extra1,'Broken stored question','published');
    await question(a,brokenE,'Broken','multiple_choice',['A','B'],'A',1);
    const brokenResponse=await fetch(base+exerciseDetails(brokenE),{headers:{Cookie:sa.cookie},signal:AbortSignal.timeout(15000)});assert.equal(brokenResponse.status,500);assert.deepEqual(await brokenResponse.json(),{error:'Internal server error'});
    const emptyE=await exercise(a,extra1,'Empty stored exercise','published');const emptyDetails=(await req(exerciseDetails(emptyE),sa)).data;assert.equal(emptyDetails.questions_count,0);assert.deepEqual(emptyDetails.questions,[]);
    pass('malformed stored options fail closed; empty stored exercise handled safely');

    for(const [url,markers] of [['/student/lesson.html',['id="student-exercise-list"','id="refresh-exercises"','/js/student-exercises.js']],['/js/student-exercises.js',['/api/student/lessons/','/exercises','/student/exercise.html?','textContent','TaizStudentExercises']],['/js/student-lesson.js',['studentExercises.open()','studentExercises.bind','studentExercises.reset']],['/css/student-lesson.css',['student-exercise-card','student-exercise-list']]]){
      const res=await fetch(base+url);assert.equal(res.status,200);const text=await res.text();for(const marker of markers)assert.ok(text.includes(marker),url+': '+marker);assert.ok(res.headers.get('content-security-policy'));
    }
    pass('lesson exercise list, lazy loading and existing file tab wiring');
    for(const [url,markers] of [['/student/exercise.html?exercise_id='+e1,['id="session-content"','id="question-numbers"','id="question-options"','id="review-list"','id="prepare-answers"','id="results-view"','/js/student-exercise.js','/js/session.js','/css/student-exercise.css']],['/js/student-exercise.js',['/api/student/exercises/','new Map()','buildPayload','selected_answer','beforeunload','MutationObserver','textContent']],['/css/student-exercise.css',['training-option','question-number','review-item','@media']]]){
      const res=await fetch(base+url);assert.equal(res.status,200);const text=await res.text();for(const marker of markers)assert.ok(text.includes(marker),url+': '+marker);assert.ok(res.headers.get('content-security-policy'));
    }
    pass('exercise UI, review, memory-only payload and responsive assets');

    const submitUrl=id=>exerciseDetails(id)+'/submit';
    const fullVersion=await checkDetails(sa);
    const choices=[{question_id:q1,selected_answer:'false'},{question_id:q2,selected_answer:'A'},{question_id:q3,selected_answer:'A'}];
    const payload={exercise_version:fullVersion,answers:choices};
    async function post(id,who,body,expected=200,query='',origin='http://localhost:3000'){
      const headers={'Content-Type':'application/json','Origin':origin};if(who)headers.Cookie=who.cookie;
      const r=await fetch(base+submitUrl(id)+query,{method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));assert.equal(data.success,expected===200);return {data:data.data,headers:r.headers};
    }
    const mixed=await post(e1,sa,payload);assert.match(mixed.headers.get('cache-control'),/no-store/);assert.equal(mixed.data.total_questions,3);assert.equal(mixed.data.correct_count,2);assert.equal(mixed.data.incorrect_count,1);assert.equal(mixed.data.percentage,67);
    assert.deepEqual(mixed.data.results.map(r=>[r.question_id,r.is_correct,r.correct_answer,r.selected_answer]),[[q1,true,'false','false'],[q2,true,'A','A'],[q3,false,'B','A']]);
    assert.equal(mixed.data.results[2].explanation,'private explanation');assert.equal(mixed.data.results[2].concept,'private concept');assert.equal(mixed.data.results[2].correct_answer_text,'B');assert.equal(mixed.data.results[0].selected_answer_text,tf[1].text);
    pass('server grading of both types, rounding, explanation and concept');
    const allCorrect={...payload,answers:choices.map((x,i)=>({...x,selected_answer:['false','A','B'][i]}))};const allWrong={...payload,answers:choices.map((x,i)=>({...x,selected_answer:['true','B','A'][i]}))};
    assert.equal((await post(e1,sb,allCorrect)).data.percentage,100);assert.equal((await post(e1,sa,allWrong)).data.percentage,0);assert.deepEqual((await post(e1,sa,payload)).data,mixed.data);
    pass('all correct, all wrong, same-grade access and repeatable stateless grading');
    for(const bad of [{...payload,percentage:100},{...payload,exercise_version:'bad'},{...payload,answers:[]},{...payload,answers:choices.slice(1)},{...payload,answers:[choices[0],choices[0],choices[2]]},{...payload,answers:[{...choices[0],question_id:'18446744073709551616'},...choices.slice(1)]},{...payload,answers:[{...choices[0],selected_answer:'A'},...choices.slice(1)]},{...payload,answers:[{...choices[0],selected_answer:true},...choices.slice(1)]},{...payload,answers:[{...choices[0],score:1},...choices.slice(1)]},{...payload,answers:[{...choices[0],question_id:'18446744073709551615'},...choices.slice(1)]}])await post(e1,sa,bad,400);
    await post('0',sa,payload,400);await post(e1,sa,payload,400,'?school_id='+a.id);
    pass('strict payload, full question membership and option validation');
    await post(e1,null,payload,401);await post(e1,t,payload,403);await post(e1,sa,payload,403,'','https://untrusted.example');for(const who of [sc,sd])await post(e1,who,payload,404);for(const id of [draftE,draftParentE,foreignE,gradeE])await post(id,sa,payload,404);
    await exec("UPDATE exercises SET status='draft' WHERE exercise_id=?",[e1]);await post(e1,sa,payload,404);await exec("UPDATE exercises SET status='published' WHERE exercise_id=?",[e1]);
    await exec("UPDATE lessons SET status='draft',published_at=NULL WHERE lesson_id=?",[extra1]);await post(e1,sa,payload,404);await exec("UPDATE lessons SET status='published',published_at=DATE_ADD(NOW(),INTERVAL 2 SECOND) WHERE lesson_id=?",[extra1]);await post(e1,sa,payload,409);
    pass('grading authorization, CSRF, publication protection and publication version');
    let currentVersion=await checkDetails(sa);assert.notEqual(currentVersion,fullVersion);await post(e1,sa,{...payload,exercise_version:'0'.repeat(64)},409);
    await exec('UPDATE exercise_questions SET correct_answer=? WHERE question_id=?',['B',q2]);await post(e1,sa,{...payload,exercise_version:currentVersion},409);let nextVersion=(await req(exerciseDetails(e1),sa)).data.exercise_version;assert.notEqual(nextVersion,currentVersion);
    await exec('UPDATE exercise_questions SET explanation=NULL,concept=NULL WHERE question_id=?',[q2]);await post(e1,sa,{...payload,exercise_version:nextVersion},409);currentVersion=(await req(exerciseDetails(e1),sa)).data.exercise_version;
    const currentResult=(await post(e1,sa,{...payload,exercise_version:currentVersion})).data;assert.equal(currentResult.correct_count,1);assert.equal(currentResult.results[1].explanation,null);assert.equal(currentResult.results[1].concept,null);
    await exec('UPDATE exercise_questions SET question_text=? WHERE question_id=?',['Changed question',q2]);await post(e1,sa,{...payload,exercise_version:currentVersion},409);
    pass('keyed version changes on private answer, explanation and public question changes');
    // The parent lesson was republished in group 34, invalidating the earlier empty snapshot.
    await post(emptyE,sa,{exercise_version:emptyDetails.exercise_version,answers:[choices[0]]},409);
    const freshEmpty=(await req(exerciseDetails(emptyE),sa)).data;
    assert.equal(freshEmpty.questions_count,0);assert.deepEqual(freshEmpty.questions,[]);
    assert.notEqual(freshEmpty.exercise_version,emptyDetails.exercise_version);
    await post(emptyE,sa,{exercise_version:freshEmpty.exercise_version,answers:[choices[0]]},400);
    const brokenPost=await fetch(base+submitUrl(brokenE),{method:'POST',headers:{Cookie:sa.cookie,Origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify(payload)});assert.equal(brokenPost.status,500);assert.deepEqual(await brokenPost.json(),{error:'Internal server error'});
    pass('empty and malformed stored training fail closed');
    for(const [url,markers] of [['/student/exercise.html?exercise_id='+e1,['id="results-view"','id="result-filter"','id="reload-training"','/js/student-results.js']],['/js/student-exercise.js',['/submit','exercise_version','results.validate','error.status===409','busy(true)']],['/js/student-results.js',['textContent','correct_answer_text','selected_answer_text','result-filter']],['/css/student-exercise.css',['result-chart','result-wrong','teacher-explanation']]]){const res=await fetch(base+url);assert.equal(res.status,200);const text=await res.text();for(const marker of markers)assert.ok(text.includes(marker),url+': '+marker);assert.ok(res.headers.get('content-security-policy'));}
    pass('grading UI assets, filter, retry and version reload wiring');






  } finally {
    try {if(server)await new Promise(resolve=>server.close(resolve));
      for(const file of testFiles)await fs.unlink(file);
      for(const dir of [...testDirs].sort((a,b)=>b.length-a.length)){try{await fs.rmdir(dir);}catch(e){if(!['ENOENT','ENOTEMPTY','EEXIST'].includes(e.code))throw e;}}
      console.log('CLEANUP OK: temporary attachment files removed.');
    }
    finally {pool.execute=originalExecute;try {if(conn){try{if(transaction){await conn.rollback();console.log('ROLLBACK: temporary test rows discarded.');}}finally{conn.release();}}}finally{await pool.end();}}
  }
  console.log('AUTO RESULT: 37/37 PASS.');
}
await run();
}

async function integration() {
  const assert=require('node:assert/strict');
  const fs=require('node:fs/promises');
  const crypto=require('node:crypto');
  const {pool}=projectRequire('./src/config/database');
  const app=projectRequire('./src/app');
  const suffix=crypto.randomBytes(8).toString('hex');
  const prefix='TAIZ-TEST-610-'+suffix+'-';
  const schools=[];
  const uploads=path.resolve('uploads');
  const tableOrder=['exercise_questions','exercises','lesson_files','lessons','courses','users','school_roster','subjects','school_classes','schools'];
  let server, base, count=0, demoBefore, demoAfter;
  const pass=label=>console.log(`PASS T${String(++count).padStart(2,'0')}: ${label}`);
  const rows=async(sql,args=[])=>(await pool.execute(sql,args))[0];
  async function insert(sql,args){const c=await pool.getConnection();try{await c.execute(sql,args);return (await c.execute('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0][0].id;}finally{c.release();}}
  async function req(url,{cookie,method='GET',body,form,expect=200,headers={}}={}){
    const h={...headers};if(cookie)h.Cookie=cookie;
    if(!['GET','HEAD'].includes(method)&&!Object.hasOwn(h,'Origin'))h.Origin='http://localhost:3000';
    if(body!==undefined)h['Content-Type']='application/json';
    const r=await fetch(base+url,{method,headers:h,body:form??(body===undefined?undefined:JSON.stringify(body)),signal:AbortSignal.timeout(60000)});
    const buffer=Buffer.from(await r.arrayBuffer());
    const json=r.headers.get('content-type')?.includes('application/json')?JSON.parse(buffer.toString()):null;
    assert.equal(r.status,expect,`${method} ${url}: expected ${expect}, got ${r.status}: ${json?.message??json?.error??''}`);
    if(json&&r.ok&&url.startsWith('/api/')&&!url.startsWith('/api/health'))assert.equal(json.success,true);
    return {data:json?.data,json,buffer,headers:r.headers};
  }
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGMUjItkYGBgYmBgYGBgAAAJQgDMEmXyygAAAABJRU5ErkJggg==','base64');
  // A minimal valid one-page PDF with proper byte offsets and xref.
  function pdfFixture(){let text='%PDF-1.4\n';const offsets=[0];const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>','<< /Length 0 >>\nstream\nendstream'];objs.forEach((o,i)=>{offsets.push(Buffer.byteLength(text));text+=`${i+1} 0 obj\n${o}\nendobj\n`;});const xref=Buffer.byteLength(text);text+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;return Buffer.from(text);}
  const pdf=pdfFixture();
  function fileForm(name,mime,buffer){const f=new FormData();f.append('file',new Blob([buffer],{type:mime}),name);return f;}
  async function absent(p){try{await fs.lstat(p);return false;}catch(e){if(e.code==='ENOENT')return true;throw e;}}
  async function school(n){
    const name=prefix+n;const id=await insert('INSERT INTO schools(name) VALUES(?)',[name]);
    const s={name,id,ownedDir:false};schools.push(s);console.log(`FIXTURE: ${name} (school_id=${id})`);
    const dir=path.join(uploads,'lessons','school-'+id);
    assert.ok(await absent(dir),'Fixture upload directory already exists; refusing to use it.');s.ownedDir=true;
    s.classes={};for(const [key,grade,section] of [['a','التاسع','أ'],['b','التاسع','ب'],['c','الثامن','أ']])s.classes[key]=await insert('INSERT INTO school_classes(school_id,grade_name,section_name) VALUES(?,?,?)',[id,grade,section]);
    s.sub=await insert('INSERT INTO subjects(school_id,name) VALUES(?,?)',[id,'العلوم']);return s;
  }
  async function account(s,role,n,cls=null){
    const full_name=`Fixture ${suffix} ${n}`,username=`test610_${suffix}_${n}`,password='Tz!'+crypto.randomBytes(15).toString('hex');
    await insert('INSERT INTO school_roster(school_id,class_id,full_name,role) VALUES(?,?,?,?)',[s.id,cls,full_name,role]);
    await req('/api/auth/register',{method:'POST',expect:201,body:{school_id:s.id,role,full_name,username,password,confirm_password:password,...(cls?{class_id:cls}:{})}});
    const login=await req('/api/auth/login',{method:'POST',body:{username,password}});assert.equal(login.json.user.role,role);assert.equal(login.json.user.school_id,s.id);
    const set=login.headers.get('set-cookie');assert.match(set,/HttpOnly/i);const cookie=set.split(';')[0];
    assert.equal((await req('/api/auth/me',{cookie})).json.user.user_id,login.json.user.user_id);return cookie;
  }
  // Fingerprint only existing demo records and attachment bytes; never mutate them.
  async function demoSnapshot(){
    const l=await rows('SELECT * FROM lessons WHERE lesson_id=15');assert.equal(l.length,1,'Demo lesson 15 is missing; verify the original demo, do not recreate it automatically.');
    const id=l[0].school_id;const f=await rows('SELECT * FROM lesson_files WHERE school_id=? AND lesson_id=15 ORDER BY file_id',[id]);
    const e=await rows('SELECT * FROM exercises WHERE school_id=? AND lesson_id=15 ORDER BY exercise_id',[id]);
    const q=await rows('SELECT q.* FROM exercise_questions q JOIN exercises e ON e.school_id=q.school_id AND e.exercise_id=q.exercise_id WHERE e.school_id=? AND e.lesson_id=15 ORDER BY q.question_id',[id]);
    const hashes=[];for(const item of f){const rel=item.storage_path;assert.match(rel,new RegExp('^lessons/school-'+String(id)+'/lesson-15/[0-9a-f-]{36}\\.(pdf|jpg|jpeg|png|webp|mp4)$'));const full=path.join(uploads,...rel.split('/'));const real=await fs.realpath(full);assert.equal(path.relative(await fs.realpath(uploads),real).split(path.sep).join('/'),rel);hashes.push(crypto.createHash('sha256').update(await fs.readFile(full)).digest('hex'));}
    assert.equal(l[0].status,'published');assert.equal(f.length,2);assert.equal(e.length,2);assert.equal(q.length,6);
    assert.ok(e.every(x=>x.status==='published'));
    return crypto.createHash('sha256').update(JSON.stringify({l,f,e,q,hashes})).digest('hex');
  }
  async function cleanup(s){
    assert.match(s.id,/^[1-9]\d*$/);assert.ok(s.name.startsWith(prefix));
    const c=await pool.getConnection();try{await c.beginTransaction();const [found]=await c.execute('SELECT name FROM schools WHERE school_id=? FOR UPDATE',[s.id]);assert.equal(found[0]?.name,s.name,'Refusing to clean a non-test school');
      if(s.ownedDir){const dir=path.join(uploads,'lessons','school-'+s.id);if(!await absent(dir)){const real=await fs.realpath(dir);assert.equal(path.relative(await fs.realpath(uploads),real),path.join('lessons','school-'+s.id));assert.ok((await fs.lstat(dir)).isDirectory());await fs.rm(dir,{recursive:true,force:true});}}
      for(const table of tableOrder)await c.execute(`DELETE FROM ${table} WHERE school_id=?`,[s.id]);await c.commit();
    }catch(e){await c.rollback();throw e;}finally{c.release();}
    assert.equal((await rows('SELECT school_id FROM schools WHERE school_id=?',[s.id])).length,0);
    for(const table of tableOrder.slice(0,-1))assert.equal((await rows(`SELECT COUNT(*) AS n FROM ${table} WHERE school_id=?`,[s.id]))[0].n*1,0);
    if(s.ownedDir)assert.ok(await absent(path.join(uploads,'lessons','school-'+s.id)));
    console.log('CLEANUP OK: '+s.name);
  }
  try {
    assert.equal(process.env.NODE_ENV,'development');assert.ok(['taiz_education_mvp','taiz_education_ai_test'].includes(process.env.DB_NAME));assert.ok(['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST));assert.ok(['taiz_education_mvp','taiz_education_ai_test'].includes((await rows('SELECT DATABASE() AS db'))[0].db));
    const engines=await rows(`SELECT ENGINE AS engine FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${tableOrder.map(()=>'?').join(',')})`,tableOrder);assert.equal(engines.length,10);assert.ok(engines.every(x=>x.engine==='InnoDB'));
    demoBefore=await demoSnapshot();console.log('DEMO PRECHECK: lesson 15, 2 files, 2 exercises, 6 questions.');
    server=await new Promise((ok,fail)=>{const s=app.listen(0,'127.0.0.1',()=>ok(s));s.once('error',fail);});base='http://127.0.0.1:'+server.address().port;
    const a=await school(1),b=await school(2);
    const t=await account(a,'teacher',1),peer=await account(a,'teacher',2),other=await account(b,'teacher',3),sa=await account(a,'student',4,a.classes.a),sb=await account(a,'student',5,a.classes.b),sc=await account(a,'student',6,a.classes.c),sd=await account(b,'student',7,b.classes.a);
    await req('/api/auth/me',{expect:401});pass('real registration, login, cookie and session for seven accounts');
    const T='/api/teacher',S='/api/student',scope={grade_name:'التاسع',subject_id:a.sub};
    const post= (url,cookie,body={},expect=200)=>req(url,{cookie,method:'POST',body,expect});
    const patch=(url,cookie,body,expect=200)=>req(url,{cookie,method:'PATCH',body,expect});
    await post(T+'/courses',t,scope,201);await post(T+'/courses',peer,scope);await post(T+'/courses',t,{...scope,subject_id:b.sub},400);
    const l=(await post(T+'/lessons',t,{...scope,title:'Integration optics',unit_name:'Light',lesson_date:new Date().toISOString().slice(0,10)},201)).data;
    const lp=T+'/lessons/'+l.lesson_id,sl=S+'/lessons/'+l.lesson_id;assert.equal(l.status,'draft');await post(lp+'/publish',t,{},409);await patch(lp,t,{body:'Convex lenses converge parallel rays in air.'});
    assert.equal((await req(lp,{cookie:t})).data.body,'Convex lenses converge parallel rays in air.');await req(sl,{cookie:sa,expect:404});pass('teacher course, draft, edit, readiness and student draft exclusion');
    const f1=(await req(lp+'/files',{cookie:t,method:'POST',form:fileForm('fixture.png','image/png',png),expect:201})).data;
    const f2=(await req(lp+'/files',{cookie:t,method:'POST',form:fileForm('شرح.pdf','application/pdf',pdf),expect:201})).data;
    await req(lp+'/files',{cookie:t,method:'POST',form:fileForm('bad.png','image/png',Buffer.from('bad')),expect:415});
    for(const [f,buf] of [[f1,png],[f2,pdf]]){assert.deepEqual((await req(T+'/files/'+f.file_id+'/view',{cookie:t})).buffer,buf);await req(S+'/files/'+f.file_id+'/view',{cookie:sa,expect:404});}
    pass('actual PNG and PDF uploads, teacher preview, invalid signature and draft protection');
    const e=(await post(lp+'/exercises',t,{title:'Optics quiz'},201)).data;const ex=T+'/exercises/'+e.exercise_id,se=S+'/exercises/'+e.exercise_id;
    await post(lp+'/publish',t,{},409);
    const mc=(text,answer='A')=>({question_text:text,question_type:'multiple_choice',options:[{id:'A',text:'Convex'},{id:'B',text:'Concave'}],correct_answer:answer,explanation:'Teacher explanation',concept:'Optics'});
    const specs=[mc('Which lens converges parallel rays?'),{question_text:'A concave lens diverges rays.',question_type:'true_false',correct_answer:'true',explanation:'Divergence explanation',concept:'Divergence'},mc('Which lens diverges parallel rays?','B'),{question_text:'A concave lens converges parallel rays.',question_type:'true_false',correct_answer:'false'}];
    const qs=[];for(const spec of specs)qs.push((await post(ex+'/questions',t,spec,201)).data.question_id);
    await post(ex+'/questions',t,{...mc('Invalid'),correct_answer:'Z'},400);await patch(ex+'/questions/reorder',t,{question_ids:[qs[1],qs[0],qs[2],qs[3]]});
    assert.deepEqual((await req(ex+'/questions',{cookie:t})).data.map(q=>q.question_id),[qs[1],qs[0],qs[2],qs[3]]);pass('teacher creates both types, answer validation and question reorder');
    assert.equal((await req(lp+'/readiness',{cookie:t})).data.ready,true);assert.equal((await post(lp+'/publish',t)).data.status,'published');
    const courses=(await req(S+'/courses',{cookie:sa})).data;assert.equal(courses.length,1);assert.equal(courses[0].subject_id,a.sub);assert.equal(courses[0].lessons_count,1);assert.equal(courses[0].exercises_count,1);
    const units=(await req(S+'/lessons?'+new URLSearchParams({subject_id:a.sub}),{cookie:sa})).data;assert.equal(units[0].unit_name,'Light');assert.equal(units[0].lessons[0].lesson_id,l.lesson_id);
    const lesson=(await req(sl,{cookie:sa})).data;assert.equal(lesson.body,'Convex lenses converge parallel rays in air.');assert.equal(lesson.files_count,2);assert.equal(lesson.exercises_count,1);
    const listed=(await req(sl+'/files',{cookie:sa})).data;assert.equal(listed.length,2);assert.ok(listed.every(f=>!Object.hasOwn(f,'storage_path')));
    for(const [f,buf] of [[f1,png],[f2,pdf]]){const fp=S+'/files/'+f.file_id;const view=await req(fp+'/view',{cookie:sa});assert.deepEqual(view.buffer,buf);assert.match(view.headers.get('content-disposition'),/^inline/);const dl=await req(fp+'/download',{cookie:sa});assert.deepEqual(dl.buffer,buf);assert.match(dl.headers.get('content-disposition'),/^attachment/);if(f===f2)assert.ok(dl.headers.get('content-disposition').includes(encodeURIComponent('شرح.pdf')));const part=await req(fp+'/view',{cookie:sa,headers:{Range:'bytes=0-7'},expect:206});assert.deepEqual(part.buffer,buf.subarray(0,8));}
    await patch(lp,t,{body:'Forbidden edit'},409);pass('actual publication, student course and lesson, attachment integrity and Range');
    const exercises=(await req(sl+'/exercises',{cookie:sa})).data;assert.equal(exercises.length,1);assert.equal(exercises[0].questions_count,4);assert.equal(exercises[0].exercise_id,e.exercise_id);
    const training=(await req(se,{cookie:sa})).data;assert.equal(training.questions_count,4);assert.match(training.exercise_version,/^[a-f0-9]{64}$/);assert.deepEqual(training.questions.map(q=>q.question_id),[qs[1],qs[0],qs[2],qs[3]]);
    for(const q of training.questions){assert.deepEqual(Object.keys(q).sort(),['options','question_id','question_text','question_type','sort_order'].sort());for(const option of q.options)assert.deepEqual(Object.keys(option).sort(),['id','text']);}
    const correctById=new Map(qs.map((id,i)=>[id,specs[i].correct_answer]));
    function payload(n,snapshot=training){return {exercise_version:snapshot.exercise_version,answers:snapshot.questions.map((q,i)=>({question_id:q.question_id,selected_answer:i<n?correctById.get(q.question_id):q.options.find(o=>o.id!==correctById.get(q.question_id)).id}))};}
    const full=payload(4);for(const bad of [{...full,answers:full.answers.slice(1)},{...full,answers:[full.answers[0],full.answers[0],...full.answers.slice(2)]},{...full,percentage:100},{...full,answers:[{...full.answers[0],selected_answer:'Z'},...full.answers.slice(1)]}])await post(se+'/submit',sa,bad,400);
    pass('student exercise list, safe question projection, answer membership and validation');
    for(let n=0;n<=4;n++){const r=(await post(se+'/submit',sa,payload(n))).data;assert.equal(r.correct_count,n);assert.equal(r.incorrect_count,4-n);assert.equal(r.total_questions,4);assert.equal(r.percentage,n*25);assert.deepEqual(r.results.map(q=>q.is_correct),[0,1,2,3].map(i=>i<n));assert.equal(r.results[0].explanation,'Divergence explanation');assert.equal(r.results[0].concept,'Divergence');assert.equal(r.results[3].explanation,null);assert.deepEqual(r.results.map(q=>q.question_id),training.questions.map(q=>q.question_id));}
    pass('actual grading 0/25/50/75/100 percent, explanations, order and results');
    assert.equal((await post(se+'/submit',sb,full)).data.percentage,100);
    for(const who of [sc,sd]){assert.deepEqual((await req(S+'/courses',{cookie:who})).data,[]);for(const url of [sl,sl+'/files',sl+'/exercises',S+'/files/'+f1.file_id+'/view',S+'/files/'+f2.file_id+'/download',se])await req(url,{cookie:who,expect:404});await post(se+'/submit',who,full,404);}
    for(const who of [peer,other]){await req(lp,{cookie:who,expect:404});await patch(lp,who,{title:'Forbidden'},404);await post(lp+'/unpublish',who,{},404);}
    await req(se,{expect:401});await req(se,{cookie:t,expect:403});await req(lp,{cookie:sa,expect:403});await req(se+'/submit',{cookie:sa,method:'POST',body:full,headers:{Origin:'https://invalid.example'},expect:403});
    pass('same grade other section, cross-grade and cross-school, teacher ownership, role and CSRF');
    await post(lp+'/unpublish',t);await req(sl,{cookie:sa,expect:404});await req(S+'/files/'+f1.file_id+'/view',{cookie:sa,expect:404});await post(se+'/submit',sa,full,404);
    await patch(T+'/questions/'+qs[0],t,{question_text:'Which lens converges parallel rays after refraction?'});await post(lp+'/publish',t);await post(se+'/submit',sa,full,409);
    const fresh=(await req(se,{cookie:sa})).data;assert.notEqual(fresh.exercise_version,training.exercise_version);assert.equal((await post(se+'/submit',sa,payload(4,fresh))).data.percentage,100);pass('real unpublish, teacher edit, republish, stale-version rejection and fresh grading');
    assert.equal((await req('/api/health')).json.database,'connected');
    for(const [url,marker] of [['/teacher/','teacher.js'],['/teacher/lesson-editor.html','lesson-publication.js'],['/student/','student.js'],['/student/course.html','student-course.js'],['/student/lesson.html','student-files.js'],['/student/exercise.html','student-results.js']]){const r=await req(url);assert.ok(r.buffer.toString().includes(marker),url);assert.ok(r.headers.get('content-security-policy'));}
    const logout=await post('/api/auth/logout',sa);assert.match(logout.headers.get('set-cookie'),/taiz_token=;/);await req('/api/auth/me',{expect:401});
  } finally {
    const errors=[];
    if(server)try{await new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));}catch(e){errors.push(e);}
    for(const s of schools)try{await cleanup(s);}catch(e){errors.push(e);console.error('CLEANUP FAILED: '+s.name+' (school_id='+s.id+')');}
    if(demoBefore)try{demoAfter=await demoSnapshot();assert.equal(demoAfter,demoBefore,'Demo snapshot changed during tests.');console.log('DEMO UNCHANGED: lesson 15 and attachment bytes.');}catch(e){errors.push(e);}
    try{await pool.end();}catch(e){errors.push(e);}
    if(errors.length)throw new AggregateError(errors,'Cleanup/demo verification failed; inspect reported fixture IDs and errors.');
  }
  assert.ok(demoBefore&&demoAfter===demoBefore);pass('HTTP assets, health, logout, fixture cleanup and unchanged demo');
  assert.equal(count,10);console.log('INTEGRATION RESULT: 10/10 PASS.');
}

(async()=>{if(process.argv[2]==='--regression')await regression();else if(process.argv[2]==='--integration')await integration();else throw new Error('Use --regression or --integration from the project root.');})().catch(e=>{console.error('STEP 6.10 test failed:',e.message);if(e instanceof AggregateError)for(const x of e.errors)console.error(x.message);process.exitCode=1;});
