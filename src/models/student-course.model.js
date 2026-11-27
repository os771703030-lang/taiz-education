const { pool } = require('../config/database');

// Only courses with at least one published lesson are visible. LEFT JOIN keeps
// lessons without published exercises; DISTINCT prevents join multiplication.
const selection = `SELECT CAST(c.subject_id AS CHAR) AS subject_id,
    s.name AS subject_name, c.grade_name,
    COUNT(DISTINCT l.lesson_id) AS lessons_count,
    COUNT(DISTINCT e.exercise_id) AS exercises_count
    FROM courses c
    INNER JOIN subjects s ON s.school_id = c.school_id AND s.subject_id = c.subject_id
    INNER JOIN lessons l ON l.school_id = c.school_id AND l.grade_name = c.grade_name
        AND l.subject_id = c.subject_id AND l.status = 'published'
    LEFT JOIN exercises e ON e.school_id = l.school_id AND e.lesson_id = l.lesson_id
        AND e.status = 'published'
    WHERE c.school_id = CAST(? AS UNSIGNED) AND c.grade_name = ?`;
const grouping = ' GROUP BY c.subject_id, s.name, c.grade_name';
function normalize(row) {
    return { ...row, lessons_count: Number(row.lessons_count), exercises_count: Number(row.exercises_count) };
}
async function listCourses(schoolId, gradeName) {
    const [rows] = await pool.execute(selection + grouping + ' ORDER BY s.name, c.subject_id', [schoolId, gradeName]);
    return rows.map(normalize);
}
async function getDetails(schoolId, gradeName, subjectId) {
    const [rows] = await pool.execute(selection + ' AND c.subject_id = CAST(? AS UNSIGNED)' + grouping,
        [schoolId, gradeName, subjectId]);
    return rows.length ? normalize(rows[0]) : null;
}
async function getSchoolName(schoolId) {
    const [rows] = await pool.execute('SELECT name FROM schools WHERE school_id = CAST(? AS UNSIGNED) LIMIT 1', [schoolId]);
    return rows[0]?.name ?? null;
}
module.exports = { listCourses, getDetails, getSchoolName };
