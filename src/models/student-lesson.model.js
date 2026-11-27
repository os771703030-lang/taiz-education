const { pool } = require('../config/database');

// Explicit projection: never return private file paths, answers or account details.
const columns = `CAST(l.lesson_id AS CHAR) AS lesson_id, l.title, l.unit_name,
    DATE_FORMAT(l.lesson_date,'%Y-%m-%d') AS lesson_date, r.full_name AS teacher_name,
    (SELECT COUNT(*) FROM lesson_files f WHERE f.school_id=l.school_id AND f.lesson_id=l.lesson_id) AS files_count,
    (SELECT COUNT(*) FROM exercises e WHERE e.school_id=l.school_id AND e.lesson_id=l.lesson_id AND e.status='published') AS exercises_count`;
const teachers = `LEFT JOIN users u ON u.school_id=l.school_id AND u.user_id=l.teacher_id
    LEFT JOIN school_roster r ON r.school_id=u.school_id AND r.roster_id=u.roster_id AND r.role='teacher'`;
const counts = row => ({ ...row, files_count:Number(row.files_count), exercises_count:Number(row.exercises_count) });
async function list(schoolId, gradeName, subjectId) {
    // A scoped course with no published lessons returns one NULL lesson row.
    // A nonexistent or out-of-scope course returns no rows at all.
    const [rows] = await pool.execute(`SELECT ${columns}
        FROM courses c
        LEFT JOIN lessons l ON l.school_id=c.school_id AND l.grade_name=c.grade_name
            AND l.subject_id=c.subject_id AND l.status='published'
        ${teachers}
        WHERE c.school_id=CAST(? AS UNSIGNED) AND c.grade_name=? AND c.subject_id=CAST(? AS UNSIGNED)
        ORDER BY l.lesson_date ASC,l.lesson_id ASC`, [schoolId,gradeName,subjectId]);
    if (!rows.length) return null;
    return rows.filter(row=>row.lesson_id!==null).map(counts);
}
async function details(schoolId, gradeName, lessonId) {
    const [rows] = await pool.execute(`SELECT ${columns}, CAST(l.subject_id AS CHAR) AS subject_id,
        s.name AS subject_name,l.grade_name,l.body
        FROM lessons l
        INNER JOIN courses c ON c.school_id=l.school_id AND c.grade_name=l.grade_name AND c.subject_id=l.subject_id
        INNER JOIN subjects s ON s.school_id=c.school_id AND s.subject_id=c.subject_id
        ${teachers}
        WHERE l.school_id=CAST(? AS UNSIGNED) AND l.grade_name=? AND l.status='published'
        AND l.lesson_id=CAST(? AS UNSIGNED)`, [schoolId,gradeName,lessonId]);
    return rows.length ? counts(rows[0]) : null;
}
module.exports = { list, details };
