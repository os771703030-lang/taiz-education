const { pool } = require('../config/database');

async function listGrades(schoolId) {
    const [rows] = await pool.execute(
        'SELECT DISTINCT grade_name FROM school_classes WHERE school_id = CAST(? AS UNSIGNED) ORDER BY grade_name',
        [schoolId]);
    return rows;
}
async function listSubjects(schoolId) {
    const [rows] = await pool.execute(
        'SELECT CAST(subject_id AS CHAR) AS subject_id, name AS subject_name FROM subjects WHERE school_id = CAST(? AS UNSIGNED) ORDER BY name, subject_id',
        [schoolId]);
    return rows;
}
async function findGrade(schoolId, gradeName) {
    const [rows] = await pool.execute(
        'SELECT grade_name FROM school_classes WHERE school_id = CAST(? AS UNSIGNED) AND grade_name = ? ORDER BY class_id LIMIT 1',
        [schoolId, gradeName]);
    return rows[0] || null;
}
async function findSubject(schoolId, subjectId) {
    const [rows] = await pool.execute(
        'SELECT CAST(subject_id AS CHAR) AS subject_id FROM subjects WHERE school_id = CAST(? AS UNSIGNED) AND subject_id = CAST(? AS UNSIGNED) LIMIT 1',
        [schoolId, subjectId]);
    return rows[0] || null;
}
// The shared course key is unique. A simultaneous duplicate is a successful reuse.
async function createOrReuse(schoolId, gradeName, subjectId) {
    try {
        await pool.execute(
            'INSERT INTO courses (school_id, grade_name, subject_id) VALUES (CAST(? AS UNSIGNED), ?, CAST(? AS UNSIGNED))',
            [schoolId, gradeName, subjectId]);
        return true;
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') return false;
        throw error;
    }
}
const selection = `SELECT c.grade_name, CAST(c.subject_id AS CHAR) AS subject_id,
    s.name AS subject_name, COUNT(DISTINCT l.lesson_id) AS lessons_count,
    COUNT(DISTINCT e.exercise_id) AS exercises_count
    FROM courses c
    INNER JOIN subjects s ON s.school_id = c.school_id AND s.subject_id = c.subject_id`;
const lessonJoin = `lessons l ON l.school_id = c.school_id AND l.grade_name = c.grade_name
    AND l.subject_id = c.subject_id AND l.teacher_id = CAST(? AS UNSIGNED)
    LEFT JOIN exercises e ON e.school_id = l.school_id AND e.lesson_id = l.lesson_id`;
const grouping = ' GROUP BY c.grade_name, c.subject_id, s.name';
const normalizeCounts = row => ({...row, lessons_count: Number(row.lessons_count), exercises_count: Number(row.exercises_count)});
async function listMyCourses(schoolId, teacherId) {
    const [rows] = await pool.execute(`${selection} INNER JOIN ${lessonJoin}
        WHERE c.school_id = CAST(? AS UNSIGNED) ${grouping} ORDER BY c.grade_name, s.name, c.subject_id`,
        [teacherId, schoolId]);
    return rows.map(normalizeCounts);
}
async function getDetails(schoolId, teacherId, gradeName, subjectId) {
    const [rows] = await pool.execute(`${selection} LEFT JOIN ${lessonJoin}
        WHERE c.school_id = CAST(? AS UNSIGNED) AND c.grade_name = ? AND c.subject_id = CAST(? AS UNSIGNED) ${grouping}`,
        [teacherId, schoolId, gradeName, subjectId]);
    return rows.length ? normalizeCounts(rows[0]) : null;
}
module.exports = { listGrades, listSubjects, findGrade, findSubject, createOrReuse, listMyCourses, getDetails };
