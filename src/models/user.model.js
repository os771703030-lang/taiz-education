const { pool } = require('../config/database');

async function hasRosterAccount(schoolId, rosterId) {
    const [rows] = await pool.execute(
        'SELECT 1 FROM users WHERE school_id = ? AND roster_id = ? LIMIT 1',
        [schoolId, rosterId]
    );
    return rows.length > 0;
}

async function usernameExists(username) {
    const [rows] = await pool.execute(
        'SELECT 1 FROM users WHERE username = ? LIMIT 1', [username]
    );
    return rows.length > 0;
}

async function createUser({ school_id, roster_id, username, password_hash, email, phone }) {
    await pool.execute(
        `INSERT INTO users (school_id, roster_id, username, password_hash, email, phone)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [school_id, roster_id, username, password_hash, email, phone]
    );
}

async function findByUsername(username) {
    const [rows] = await pool.execute(
        `SELECT CAST(u.user_id AS CHAR) AS user_id,
                CAST(u.school_id AS CHAR) AS school_id,
                u.username, u.password_hash, u.status,
                r.full_name, r.role, CAST(r.class_id AS CHAR) AS class_id,
                c.grade_name, c.section_name
         FROM users u
         INNER JOIN school_roster r
            ON r.school_id = u.school_id AND r.roster_id = u.roster_id
         LEFT JOIN school_classes c
            ON c.school_id = r.school_id AND c.class_id = r.class_id
         WHERE u.username = ? LIMIT 1`, [username]
    );
    return rows[0] || null;
}

async function findById(userId) {
    const [rows] = await pool.execute(
        `SELECT CAST(u.user_id AS CHAR) AS user_id,
                CAST(u.school_id AS CHAR) AS school_id,
                u.username, u.status, CAST(u.roster_id AS CHAR) AS roster_id,
                DATE_FORMAT(u.created_at,'%Y-%m-%d %H:%i:%s') AS account_created_at,
                r.full_name, r.role, CAST(r.class_id AS CHAR) AS class_id,
                c.grade_name, c.section_name
         FROM users u
         INNER JOIN school_roster r
            ON r.school_id = u.school_id AND r.roster_id = u.roster_id
         LEFT JOIN school_classes c
            ON c.school_id = r.school_id AND c.class_id = r.class_id
         WHERE u.user_id = ? LIMIT 1`, [userId]
    );
    return rows[0] || null;
}

module.exports = { hasRosterAccount, usernameExists, createUser, findByUsername, findById };
