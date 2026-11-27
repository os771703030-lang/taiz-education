'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const express = require('express');
const cookieParser = require('cookie-parser');
const {pool} = require('../src/config/database');
const app = require('../src/app');
const {authenticate} = require('../src/middleware/auth.middleware');
const {requireRole} = require('../src/middleware/role.middleware');
const {jwtSecret} = require('../src/config/auth.config');
const origin = 'http://localhost:3000';
const schoolName = i => `مدرسة شراع التجريبية ${i} (MVP)`;
const studentName = (i,j) => `طالب تجريبي ${i}-${j}`;
const teacherName = (i,j) => `معلم تجريبي ${i}-${j}`;
const grades = ['الثامن','التاسع'];
const sections = ['أ','ب'];
const runId = crypto.randomBytes(8).toString('hex');
const password = 'Demo-' + crypto.randomBytes(12).toString('hex');
const cleanup = [];
let passed = 0;
function pass(s) { passed++; console.log(`PASS ${passed}/16: ${s}`); }
async function rows(db, sql, args=[]) { return (await db.execute(sql,args))[0]; }
async function exactlyOne(db, sql, args, label) {
    const result = await rows(db,sql,args);
    assert.equal(result.length,1,`Expected one fixture: ${label}`);
    return result[0];
}
async function seed() {
    const connection = await pool.getConnection();
    let inTransaction = false;
    try {
        assert.equal(process.env.NODE_ENV,'development','Only development mode may seed fixtures.');
        const [db] = await rows(connection,'SELECT DATABASE() AS db');
        assert.ok(['taiz_education_mvp','taiz_education_ai_test'].includes(db.db),'Wrong database: refusing to seed.');
        const tables = await rows(connection,`SELECT TABLE_NAME AS name, ENGINE AS engine FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('schools','school_classes','subjects','school_roster','users')`);
        assert.equal(tables.length,5,'Required tables missing.');
        assert.ok(tables.every(t=>t.engine==='InnoDB'),'Expected transactional InnoDB tables.');
        await connection.beginTransaction(); inTransaction = true;
        for (const i of [1,2]) {
            const found = await rows(connection,'SELECT school_id FROM schools WHERE name=?',[schoolName(i)]);
            assert.ok(found.length<=1,`Ambiguous demo school ${i}; no rows committed.`);
        }
        const sql = fs.readFileSync(path.join(__dirname,'../database/seed-demo.sql'),'utf8');
        // The packaged fixture consists only of simple INSERT and SET statements.
        for(const statement of sql.replace(/^\s*--.*$/gm,'').split(';').map(s=>s.trim()).filter(Boolean)) {
            await connection.query(statement);
        }
        const schools=[];
        for(const i of [1,2]) {
            const {id}=await exactlyOne(connection,'SELECT CAST(school_id AS CHAR) AS id FROM schools WHERE name=?',[schoolName(i)],`school ${i}`);
            const school={id,students:[],teachers:[]};
            for(const grade of grades) for(const section of sections) {
                const {id:classId}=await exactlyOne(connection,'SELECT CAST(class_id AS CHAR) AS id FROM school_classes WHERE school_id=? AND grade_name=? AND section_name=?',[id,grade,section],`class ${i} ${grade} ${section}`);
                const name=studentName(i,school.students.length+1);
                const roster=await exactlyOne(connection,'SELECT CAST(roster_id AS CHAR) AS id FROM school_roster WHERE school_id=? AND class_id=? AND role=\'student\' AND full_name=?',[id,classId,name],name);
                school.students.push({role:'student',school_id:id,class_id:classId,full_name:name,roster_id:roster.id});
            }
            for(const subject of ['العلوم','الرياضيات']) await exactlyOne(connection,'SELECT subject_id FROM subjects WHERE school_id=? AND name=?',[id,subject],`subject ${i} ${subject}`);
            for(const j of [1,2]) {
                const name=teacherName(i,j);
                const roster=await exactlyOne(connection,'SELECT CAST(roster_id AS CHAR) AS id FROM school_roster WHERE school_id=? AND class_id IS NULL AND role=\'teacher\' AND full_name=?',[id,name],name);
                school.teachers.push({role:'teacher',school_id:id,full_name:name,roster_id:roster.id});
            }
            schools.push(school);
        }
        await connection.commit(); inTransaction=false;
        console.log('SEED OK: 2 demo schools, 8 classes, 4 subjects, 12 roster entries (26 expected fixtures; existing matching rows reused).');
        return schools;
    } catch(e) { if(inTransaction) await connection.rollback(); throw e; }
    finally { connection.release(); }
}
async function unused(fixtures,n) {
    const free=[];
    for(const f of fixtures) {
        if(!(await rows(pool,'SELECT 1 FROM users WHERE school_id=? AND roster_id=?',[f.school_id,f.roster_id])).length) free.push(f);
    }
    assert.ok(free.length>=n,'Not enough unused demo roster entries. Existing accounts were not changed.');
    return free.slice(0,n);
}
function start(app) { return new Promise((resolve,reject)=>{ const s=app.listen(0,'127.0.0.1',()=>resolve(s));s.once('error',reject); }); }
function close(s) { return new Promise(resolve=>s.close(resolve)); }
function client(server) {
    const base='http://127.0.0.1:'+server.address().port;
    return async (url,{method='GET',body,cookie,expected=200,source=origin}={})=>{
        const headers={};
        if(source) headers.Origin=source;
        if(body!==undefined) headers['Content-Type']='application/json';
        if(cookie) headers.Cookie=cookie;
        const r=await fetch(base+url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
        const data=await r.json();
        assert.equal(r.status,expected,`${method} ${url}: expected ${expected}, got ${r.status}`);
        if(expected<400) assert.notEqual(data.success,false,`${url}: success=false`);
        return {data,header:r.headers.get('set-cookie')};
    };
}
function payload(f,username) {
    const {roster_id,...fields}=f;
    return {...fields,username,password,confirm_password:password,phone:null,email:null};
}
function remember(f,username) { cleanup.push({school_id:f.school_id,roster_id:f.roster_id,username}); }
async function run() {
    let server,probeServer;
    try {
        const schools=await seed();
        const [a,b]=schools;
        const [student,other]=await unused(a.students,2);
        const [teacher]=await unused(b.teachers,1);
        const stuName=`test49_s_${runId}`, teaName=`test49_t_${runId}`;
        assert.equal((await rows(pool,'SELECT 1 FROM users WHERE username IN (?,?)',[stuName,teaName])).length,0,'Temporary username collision; no accounts changed.');
        server=await start(app); const req=client(server);
        assert.equal((await req('/api/health')).data.database,'connected');
        const list=(await req('/api/schools')).data.data;
        for(const s of schools) {
            assert.ok(list.some(x=>x.school_id===s.id));
            const classes=(await req(`/api/schools/${s.id}/classes`)).data.data;
            for(const f of s.students) assert.ok(classes.some(x=>x.class_id===f.class_id));
        }
        console.log('PRECHECK OK: health, demo schools and classes.');
        const reg=(body,expected=201)=>req('/api/auth/register',{method:'POST',body,expected});
        const login=(username,pw=password,expected=200)=>req('/api/auth/login',{method:'POST',body:{username,password:pw},expected});
        remember(student,stuName); await reg(payload(student,stuName)); pass('student registration via real API');
        remember(teacher,teaName); await reg(payload(teacher,teaName)); pass('teacher registration via real API');
        await reg({...payload(other,`test49_x_${runId}`),full_name:`Missing-${runId}`},400);pass('unknown roster name rejected');
        await reg(payload(student,`test49_d_${runId}`),409);pass('duplicate roster account rejected');
        await reg(payload(other,stuName),409);pass('duplicate username rejected');
        await reg({...payload(other,`test49_p_${runId}`),confirm_password:'Different123'},400);pass('password mismatch rejected');
        const dbUser=await exactlyOne(pool,'SELECT email,phone,password_hash FROM users WHERE school_id=? AND roster_id=? AND username=?',[student.school_id,student.roster_id,stuName],'created student account');
        assert.equal(dbUser.email,null);assert.equal(dbUser.phone,null);pass('optional phone and email omitted');
        const sLogin=await login(stuName);assert.equal(sLogin.data.user.role,'student');assert.ok(sLogin.header);assert.match(sLogin.header,/HttpOnly/i);assert.match(sLogin.header,/SameSite=Lax/i);assert.match(sLogin.header,/Max-Age=86400/i);assert.ok(!('token' in sLogin.data));
        const sCookie=sLogin.header.split(';')[0];
        const claims=jwt.verify(sCookie.slice(sCookie.indexOf('=')+1),jwtSecret,{algorithms:['HS256']});assert.equal(claims.exp-claims.iat,86400);pass('student login, JWT 24h and HttpOnly cookie');
        const tLogin=await login(teaName);assert.equal(tLogin.data.user.role,'teacher');assert.ok(tLogin.header);const tCookie=tLogin.header.split(';')[0];pass('teacher login');
        await login(stuName,'WrongPassword123',401);pass('wrong password rejected');
        // Role-specific portal authentication must reject correct credentials in the wrong portal.
        for(const [username,role] of [[stuName,'student'],[teaName,'teacher']]) {
            const ok=await req('/api/auth/login',{method:'POST',body:{username,password,role},expected:200});assert.equal(ok.data.user.role,role);
            const wrong=await req('/api/auth/login',{method:'POST',body:{username,password,role:role==='student'?'teacher':'student'},expected:401});assert.ok(!wrong.header);
        }
        await req('/api/auth/login',{method:'POST',body:{username:stuName,password,role:'invalid'},expected:400});
        console.log('EXTRA PASS: role-specific login and wrong portal rejection.');
        await req('/api/auth/me',{expected:401});pass('protected API without authentication rejected');
        // This ephemeral app tests the real middleware without creating a production route.
        const probe=express();probe.use(cookieParser());probe.get('/teacher-only',authenticate,requireRole('teacher'),(q,r)=>r.json({success:true}));
        probeServer=await start(probe);const probeReq=client(probeServer);
        await probeReq('/teacher-only',{cookie:sCookie,expected:403});await probeReq('/teacher-only',{cookie:tCookie});pass('actual role middleware rejects student and allows teacher (test-only route)');
        const sMe=(await req('/api/auth/me',{cookie:sCookie})).data.user;
        const tMe=(await req('/api/auth/me',{cookie:tCookie})).data.user;
        assert.equal(sMe.school_id,a.id);assert.equal(sMe.class_id,student.class_id);assert.equal(tMe.school_id,b.id);assert.equal(tMe.class_id,null);assert.ok(!('password_hash' in sMe));pass('account school and class verified with real DB');
        await reg({...payload(other,`test49_c_${runId}`),class_id:b.students[0].class_id},400);pass('cross-school class registration rejected');
        assert.match(dbUser.password_hash,/^\$2[aby]\$12\$/);assert.notEqual(dbUser.password_hash,password);assert.ok(await bcrypt.compare(password,dbUser.password_hash));pass('bcrypt hash verified with cost 12');
        const logout=await req('/api/auth/logout',{method:'POST',cookie:sCookie});assert.match(logout.header||'',/taiz_token=;/);assert.match(logout.header,/Expires=Thu, 01 Jan 1970/i);pass('logout clears browser cookie');
        assert.equal(passed,16);
        // Extra regressions, not included in the original 18-count checklist.
        await req('/api/auth/logout',{method:'POST',cookie:tCookie,source:'https://untrusted.invalid',expected:403});
        await req('/api/auth/logout',{method:'POST',cookie:tCookie,source:null,expected:403});
        await req('/api/auth/me',{cookie:'taiz_token=invalid',expected:401});
        const fresh=await login(stuName);const freshCookie=fresh.header.split(';')[0];
        await req('/api/auth/me',{cookie:freshCookie});await req('/api/auth/me',{cookie:freshCookie});
        console.log('EXTRA PASS: CSRF, invalid JWT, repeated authenticated requests.');
    } finally {
        try {
            if(probeServer) await close(probeServer);
            if(server) await close(server);
            for(const f of cleanup) await pool.execute('DELETE FROM users WHERE school_id=? AND roster_id=? AND username=?',[f.school_id,f.roster_id,f.username]);
            if(cleanup.length) console.log('CLEANUP: removed only temporary integration-test accounts; demo fixtures retained.');
        } finally { await pool.end(); }
    }
}
run().then(()=>console.log('AUTO RESULT: 16/16 PASS. Browser role redirect and refresh require manual verification (2 remaining).\nSTEP 4.9 automated checks completed successfully.')).catch(e=>{console.error('STEP 4.9 FAILED:',e.message);process.exitCode=1;});
