const { pool } = require('../config/database');
const scope = 'l.school_id = CAST(? AS UNSIGNED) AND l.teacher_id = CAST(? AS UNSIGNED)';
const identity = `l.lesson_id = CAST(? AS UNSIGNED) AND ${scope}`;
const select = `SELECT CAST(l.lesson_id AS CHAR) AS lesson_id, CAST(l.school_id AS CHAR) AS school_id,
    l.grade_name, CAST(l.subject_id AS CHAR) AS subject_id, CAST(l.teacher_id AS CHAR) AS teacher_id,
    l.title, l.unit_name, DATE_FORMAT(l.lesson_date,'%Y-%m-%d') AS lesson_date, l.status,
    DATE_FORMAT(l.published_at,'%Y-%m-%d %H:%i:%s') AS published_at,
    DATE_FORMAT(l.created_at,'%Y-%m-%d %H:%i:%s') AS created_at,
    (SELECT COUNT(*) FROM lesson_files f WHERE f.school_id=l.school_id AND f.lesson_id=l.lesson_id) AS files_count,
    (SELECT COUNT(*) FROM exercises e WHERE e.school_id=l.school_id AND e.lesson_id=l.lesson_id) AS exercises_count`;
const counts = row => ({...row, files_count:Number(row.files_count), exercises_count:Number(row.exercises_count)});
const args = (user,id) => [id,user.school_id,user.user_id];
async function courseExists(user,data) {
    const [rows] = await pool.execute(`SELECT 1 FROM courses c WHERE c.school_id=CAST(? AS UNSIGNED)
      AND c.grade_name=? AND c.subject_id=CAST(? AS UNSIGNED)
      AND EXISTS (SELECT 1 FROM school_classes sc WHERE sc.school_id=c.school_id AND sc.grade_name=c.grade_name)`,
    [user.school_id,data.grade_name,data.subject_id]);
    return rows.length>0;
}
async function list(user,data) {
    const [rows] = await pool.execute(`${select} FROM lessons l WHERE ${scope}
      AND l.grade_name=? AND l.subject_id=CAST(? AS UNSIGNED) ORDER BY l.lesson_date DESC,l.lesson_id DESC`,
    [user.school_id,user.user_id,data.grade_name,data.subject_id]);
    return rows.map(counts);
}
async function details(user,id) {
    const [rows] = await pool.execute(`${select}, l.body FROM lessons l WHERE ${identity}`,args(user,id));
    return rows.length ? counts(rows[0]) : null;
}
async function create(user,data) {
    const conn=await pool.getConnection();
    try {
        // INSERT SELECT uses the canonical course key; no client-supplied identity or state.
        const [result]=await conn.execute(`INSERT INTO lessons (school_id,grade_name,subject_id,teacher_id,title,unit_name,body,lesson_date,status,published_at)
            SELECT c.school_id,c.grade_name,c.subject_id,CAST(? AS UNSIGNED),?,?,?,?,'draft',NULL
            FROM courses c WHERE c.school_id=CAST(? AS UNSIGNED) AND c.grade_name=? AND c.subject_id=CAST(? AS UNSIGNED)
            AND EXISTS (SELECT 1 FROM school_classes sc WHERE sc.school_id=c.school_id AND sc.grade_name=c.grade_name)`,
        [user.user_id,data.title,data.unit_name,data.body,data.lesson_date,user.school_id,data.grade_name,data.subject_id]);
        if (!result.affectedRows) return null;
        const [rows]=await conn.execute('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS lesson_id');
        return rows[0].lesson_id;
    } finally { conn.release(); }
}
async function update(user,id,data) {
    const fields=['title','unit_name','body','lesson_date'].filter(k=>Object.prototype.hasOwnProperty.call(data,k));
    // Names are fixed by the whitelist, values are bound parameters.
    const [result]=await pool.execute(`UPDATE lessons l SET ${fields.map(k=>`${k}=?`).join(', ')} WHERE ${identity} AND l.status='draft'`,
        [...fields.map(k=>data[k]),...args(user,id)]);
    return result.affectedRows>0;
}
async function remove(user,id) {
    try {
        const [result]=await pool.execute(`DELETE l FROM lessons l WHERE ${identity} AND l.status='draft'
            AND NOT EXISTS (SELECT 1 FROM lesson_files f WHERE f.school_id=l.school_id AND f.lesson_id=l.lesson_id)
            AND NOT EXISTS (SELECT 1 FROM exercises e WHERE e.school_id=l.school_id AND e.lesson_id=l.lesson_id)`,args(user,id));
        return result.affectedRows>0;
    } catch(error) {
        // A concurrent dependent insert can be rejected by the foreign key; never cascade.
        if (error.code==='ER_ROW_IS_REFERENCED_2' || error.code==='ER_ROW_IS_REFERENCED') return false;
        throw error;
    }
}
module.exports={courseExists,list,details,create,update,remove};
