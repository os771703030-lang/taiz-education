const {pool}=require('../config/database');
const scope='l.school_id=CAST(? AS UNSIGNED) AND l.teacher_id=CAST(? AS UNSIGNED)';
const columns=`CAST(e.exercise_id AS CHAR) AS exercise_id, CAST(e.lesson_id AS CHAR) AS lesson_id, e.title,e.status,l.status AS lesson_status,l.title AS lesson_title,l.grade_name,CAST(l.subject_id AS CHAR) AS subject_id,(SELECT COUNT(*) FROM exercise_questions q WHERE q.school_id=e.school_id AND q.exercise_id=e.exercise_id) AS questions_count`;
const join='FROM exercises e JOIN lessons l ON l.school_id=e.school_id AND l.lesson_id=e.lesson_id';
function normalize(row){if(!row)return null;return {...row,questions_count:Number(row.questions_count)};}
async function lesson(user,id,db=pool,lock=false){const [rows]=await db.execute(`SELECT l.status FROM lessons l WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED)${lock?' FOR UPDATE':''}`,[user.school_id,user.user_id,id]);return rows[0]||null;}
async function list(user,id,db=pool){const [rows]=await db.execute(`SELECT ${columns} ${join} WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED) ORDER BY e.exercise_id`,[user.school_id,user.user_id,id]);return rows.map(normalize);}
async function find(user,id,db=pool,lock=false){const [rows]=await db.execute(`SELECT ${columns} ${join} WHERE ${scope} AND e.exercise_id=CAST(? AS UNSIGNED)${lock?' FOR UPDATE':''}`,[user.school_id,user.user_id,id]);return normalize(rows[0]);}
async function insert(db,user,lessonId,title){await db.execute(`INSERT INTO exercises(school_id,lesson_id,title,status) VALUES(CAST(? AS UNSIGNED),CAST(? AS UNSIGNED),?,'draft')`,[user.school_id,lessonId,title]);const [rows]=await db.execute('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');return find(user,rows[0].id,db);}
async function update(db,user,id,title){await db.execute(`UPDATE exercises SET title=? WHERE school_id=CAST(? AS UNSIGNED) AND exercise_id=CAST(? AS UNSIGNED) AND status='draft'`,[title,user.school_id,id]);return find(user,id,db);}
async function remove(db,user,id){const [r]=await db.execute(`DELETE FROM exercises WHERE school_id=CAST(? AS UNSIGNED) AND exercise_id=CAST(? AS UNSIGNED) AND status='draft' AND NOT EXISTS (SELECT 1 FROM exercise_questions q WHERE q.school_id=exercises.school_id AND q.exercise_id=exercises.exercise_id)`,[user.school_id,id]);return r.affectedRows===1;}
module.exports={lesson,list,find,insert,update,remove};
