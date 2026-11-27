const {pool}=require('../config/database');
const columns=`CAST(f.file_id AS CHAR) AS file_id, CAST(f.lesson_id AS CHAR) AS lesson_id,
 f.original_name, f.mime_type, CAST(f.size_bytes AS CHAR) AS size_bytes`;
const scope=`l.school_id=CAST(? AS UNSIGNED) AND l.grade_name=? AND l.status='published'`;
async function list(user,id){
  const [rows]=await pool.execute(`SELECT ${columns} FROM lessons l
    LEFT JOIN lesson_files f ON f.school_id=l.school_id AND f.lesson_id=l.lesson_id
    WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED) ORDER BY f.file_id`,[user.school_id,user.grade_name,id]);
  return rows.length?rows.filter(r=>r.file_id!==null):null;
}
async function find(user,id){
  const [rows]=await pool.execute(`SELECT ${columns}, f.storage_path FROM lesson_files f
    JOIN lessons l ON l.school_id=f.school_id AND l.lesson_id=f.lesson_id
    WHERE ${scope} AND f.file_id=CAST(? AS UNSIGNED)`,[user.school_id,user.grade_name,id]);
  return rows[0]||null;
}
module.exports={list,find};
