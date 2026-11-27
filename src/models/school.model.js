const { pool } = require('../config/database');

async function listSchools() {
    const [rows] = await pool.execute(
        'SELECT CAST(school_id AS CHAR) AS school_id, name FROM schools ORDER BY name, school_id'
    );
    return rows;
}

async function schoolExists(schoolId) {
    const [rows] = await pool.execute(
        'SELECT 1 FROM schools WHERE school_id = ? LIMIT 1', [schoolId]
    );
    return rows.length === 1;
}

async function listClasses(schoolId) {
    const [rows] = await pool.execute(
        `SELECT CAST(class_id AS CHAR) AS class_id, grade_name, section_name
         FROM school_classes WHERE school_id = ? ORDER BY grade_name, section_name, class_id`,
        [schoolId]
    );
    return rows;
}

async function classExists(schoolId, classId) {
    const [rows] = await pool.execute(
        'SELECT 1 FROM school_classes WHERE school_id = ? AND class_id = ? LIMIT 1',
        [schoolId, classId]
    );
    return rows.length === 1;
}

module.exports = { listSchools, schoolExists, listClasses, classExists };
