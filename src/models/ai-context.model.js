'use strict';
const {pool}=require('../config/database');
// Same grading snapshot fields, order and publication scope as Step 6.9.
// Include lesson/subject context in the same statement to avoid mixed snapshots.
async function snapshot(schoolId, gradeName, exerciseId) {
  const [rows]=await pool.execute(`SELECT CAST(e.exercise_id AS CHAR) AS exercise_id,
    CAST(e.lesson_id AS CHAR) AS lesson_id,e.title,l.title AS lesson_title,
    CAST(l.school_id AS CHAR) AS school_id,l.grade_name,
    DATE_FORMAT(l.published_at,'%Y-%m-%d %H:%i:%s.%f') AS publication_version,
    CAST(q.question_id AS CHAR) AS question_id,q.question_type,q.question_text,q.options,q.sort_order,
    q.correct_answer,q.explanation,q.concept,
    s.name AS subject_name,l.unit_name,LEFT(l.body,50000) AS lesson_content,
    CHAR_LENGTH(l.body)>50000 AS lesson_content_truncated
    FROM exercises e JOIN lessons l ON l.school_id=e.school_id AND l.lesson_id=e.lesson_id
    JOIN subjects s ON s.school_id=l.school_id AND s.subject_id=l.subject_id
    LEFT JOIN exercise_questions q ON q.school_id=e.school_id AND q.exercise_id=e.exercise_id
    WHERE l.school_id=CAST(? AS UNSIGNED) AND l.grade_name=? AND l.status='published'
      AND e.status='published' AND e.exercise_id=CAST(? AS UNSIGNED)
    ORDER BY q.sort_order ASC,q.question_id ASC`,[schoolId,gradeName,exerciseId]);
  return rows.length?rows:null;
}
module.exports={snapshot};
