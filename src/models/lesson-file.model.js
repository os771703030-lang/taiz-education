const {pool}=require('../config/database');
const columns=`CAST(f.file_id AS CHAR) AS file_id,CAST(f.lesson_id AS CHAR) AS lesson_id,f.original_name,f.mime_type,CAST(f.size_bytes AS CHAR) AS size_bytes`;
const scope='l.school_id=CAST(? AS UNSIGNED) AND l.teacher_id=CAST(? AS UNSIGNED)';
const join='FROM lesson_files f JOIN lessons l ON l.school_id=f.school_id AND l.lesson_id=f.lesson_id';
async function lesson(user,id,db=pool,lock=false){const [r]=await db.execute(`SELECT l.status FROM lessons l WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED)${lock?' FOR UPDATE':''}`,[user.school_id,user.user_id,id]);return r[0]||null;}
async function list(user,id){const [r]=await pool.execute(`SELECT ${columns} ${join} WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED) ORDER BY f.file_id`,[user.school_id,user.user_id,id]);return r;}
async function find(user,id,db=pool,lock=false){const [r]=await db.execute(`SELECT ${columns},f.storage_path,l.status ${join} WHERE ${scope} AND f.file_id=CAST(? AS UNSIGNED)${lock?' FOR UPDATE':''}`,[user.school_id,user.user_id,id]);return r[0]||null;}
async function insert(db,user,id,m,relative){await db.execute(`INSERT INTO lesson_files (school_id,lesson_id,original_name,storage_path,mime_type,size_bytes) VALUES (CAST(? AS UNSIGNED),CAST(? AS UNSIGNED),?,?,?,?)`,[user.school_id,id,m.name,relative,m.mime,m.size]);const [r]=await db.execute('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS file_id');return {file_id:r[0].file_id,lesson_id:id,original_name:m.name,mime_type:m.mime,size_bytes:String(m.size)};}
async function remove(db,user,id){const [r]=await db.execute(`DELETE FROM lesson_files WHERE school_id=CAST(? AS UNSIGNED) AND file_id=CAST(? AS UNSIGNED)`,[user.school_id,id]);if(r.affectedRows!==1)throw new Error('File row disappeared');}
module.exports={lesson,list,find,insert,remove};
