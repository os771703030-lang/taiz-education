const {pool}=require('../config/database');
const cols=`CAST(q.question_id AS CHAR) AS question_id,CAST(q.exercise_id AS CHAR) AS exercise_id,q.question_text,q.question_type,q.options,q.correct_answer,q.sort_order,q.explanation,q.concept`;
const join=`FROM exercise_questions q JOIN exercises e ON e.school_id=q.school_id AND e.exercise_id=q.exercise_id JOIN lessons l ON l.school_id=e.school_id AND l.lesson_id=e.lesson_id`;
const scope='l.school_id=CAST(? AS UNSIGNED) AND l.teacher_id=CAST(? AS UNSIGNED)';
const args=u=>[u.school_id,u.user_id];
function row(r){if(!r)return null;return {...r,options:typeof r.options==='string'?JSON.parse(r.options):Buffer.isBuffer(r.options)?JSON.parse(r.options.toString('utf8')):r.options,sort_order:Number(r.sort_order)};}
async function list(user,id,db=pool,lock=false){const [r]=await db.execute(`SELECT ${cols} ${join} WHERE ${scope} AND q.exercise_id=CAST(? AS UNSIGNED) ORDER BY q.sort_order,q.question_id${lock?' FOR UPDATE':''}`,[...args(user),id]);return r.map(row);}
async function find(user,id,db=pool,lock=false){const [r]=await db.execute(`SELECT ${cols} ${join} WHERE ${scope} AND q.question_id=CAST(? AS UNSIGNED)${lock?' FOR UPDATE':''}`,[...args(user),id]);return row(r[0]);}
const values=d=>[d.question_text,d.question_type,JSON.stringify(d.options),d.correct_answer,d.explanation,d.concept];
async function insert(db,user,exerciseId,d,order){await db.execute(`INSERT INTO exercise_questions(school_id,exercise_id,question_text,question_type,options,correct_answer,explanation,concept,sort_order) VALUES(CAST(? AS UNSIGNED),CAST(? AS UNSIGNED),?,?,?,?,?,?,?)`,[user.school_id,exerciseId,...values(d),order]);const [r]=await db.execute('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');return find(user,r[0].id,db);}
async function update(db,user,id,d){await db.execute(`UPDATE exercise_questions SET question_text=?,question_type=?,options=?,correct_answer=?,explanation=?,concept=? WHERE school_id=CAST(? AS UNSIGNED) AND question_id=CAST(? AS UNSIGNED)`,[...values(d),user.school_id,id]);return find(user,id,db);}
async function remove(db,user,id){await db.execute('DELETE FROM exercise_questions WHERE school_id=CAST(? AS UNSIGNED) AND question_id=CAST(? AS UNSIGNED)',[user.school_id,id]);}
async function reorder(db,user,exerciseId,ids){for(let i=0;i<ids.length;i++)await db.execute('UPDATE exercise_questions SET sort_order=? WHERE school_id=CAST(? AS UNSIGNED) AND exercise_id=CAST(? AS UNSIGNED) AND question_id=CAST(? AS UNSIGNED)',[i+1,user.school_id,exerciseId,ids[i]]);}
module.exports={list,find,insert,update,remove,reorder};
