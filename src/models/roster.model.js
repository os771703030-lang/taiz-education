const { pool } = require('../config/database');

async function findMatches({ school_id, class_id, role, full_name }) {
    // LIMIT 2 is enough to distinguish no match, one match, and ambiguity.
    // Match the name exactly after collapsing whitespace; do not guess identity.
    const [rows] = await pool.execute(
        `SELECT CAST(roster_id AS CHAR) AS roster_id
         FROM school_roster
         WHERE school_id = ? AND role = ? AND class_id <=> ?
           AND BINARY TRIM(REGEXP_REPLACE(full_name, '[[:space:]]+', ' ')) = BINARY ?
         LIMIT 2`,
        [school_id, role, role === 'student' ? class_id : null, full_name]
    );
    return rows;
}

module.exports = { findMatches };
