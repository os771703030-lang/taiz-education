const { pool } = require('../config/database');

const scope = `l.school_id=CAST(? AS UNSIGNED) AND l.grade_name=? AND l.status='published'`;
const exerciseColumns = `CAST(e.exercise_id AS CHAR) AS exercise_id,
    CAST(e.lesson_id AS CHAR) AS lesson_id,e.title`;

async function list(schoolId, gradeName, lessonId) {
    // LEFT JOIN distinguishes an accessible lesson with no exercises from an inaccessible lesson.
    const [rows] = await pool.execute(`SELECT ${exerciseColumns},
        (SELECT COUNT(*) FROM exercise_questions q WHERE q.school_id=e.school_id AND q.exercise_id=e.exercise_id) AS questions_count
        FROM lessons l LEFT JOIN exercises e ON e.school_id=l.school_id AND e.lesson_id=l.lesson_id AND e.status='published'
        WHERE ${scope} AND l.lesson_id=CAST(? AS UNSIGNED)
        ORDER BY e.exercise_id ASC`, [schoolId, gradeName, lessonId]);
    return rows.length ? rows.filter(row => row.exercise_id !== null) : null;
}

// Internal snapshot includes private grading fields for the keyed version only.
const { snapshot: details } = require('./student-grading.model');
module.exports = { list, details };
