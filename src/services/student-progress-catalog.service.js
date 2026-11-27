'use strict';
const {pool}=require('../config/database');
const {scope,normalizeSnapshot}=require('./student-exercise.service');
const {version}=require('../utils/exercise-version');
const {createHash}=require('node:crypto');
// Same snapshot projection and question ordering as student-grading.model.js.
// Private question fields are used only to calculate the existing exercise version.
function project(rows){
    const lessons=new Map(), exercises=new Map();
    for(const row of rows){
        let lesson=lessons.get(row.lesson_id);
        if(!lesson){
            lesson={lesson_id:row.lesson_id,title:row.lesson_title,subject_id:row.subject_id,subject_name:row.subject_name,
                lesson_version:createHash('sha256').update(JSON.stringify([row.lesson_id,row.lesson_title,row.publication_version])).digest('hex'),exercises:[]};
            lessons.set(row.lesson_id,lesson);
        }
        if(row.exercise_id!==null){
            if(!exercises.has(row.exercise_id))exercises.set(row.exercise_id,[]);
            exercises.get(row.exercise_id).push(row);
        }
    }
    for(const records of exercises.values()){
        const s=normalizeSnapshot(records);
        lessons.get(s.lesson_id).exercises.push({exercise_id:s.exercise_id,title:s.title,exercise_version:version(s),questions_count:s.questions.length});
    }
    return [...lessons.values()];
}
async function catalog(user,lessonId=null){
    const args=scope(user);
    if(lessonId)args.push(lessonId);
    const [rows]=await pool.execute(`SELECT CAST(l.lesson_id AS CHAR) AS lesson_id,l.title AS lesson_title,
        CAST(l.subject_id AS CHAR) AS subject_id,s.name AS subject_name,
        CAST(l.school_id AS CHAR) AS school_id,l.grade_name,
        DATE_FORMAT(l.published_at,'%Y-%m-%d %H:%i:%s.%f') AS publication_version,
        CAST(e.exercise_id AS CHAR) AS exercise_id,e.title,
        CAST(q.question_id AS CHAR) AS question_id,q.question_type,q.question_text,q.options,q.sort_order,
        q.correct_answer,q.explanation,q.concept
        FROM lessons l JOIN subjects s ON s.school_id=l.school_id AND s.subject_id=l.subject_id
        JOIN courses c ON c.school_id=l.school_id AND c.grade_name=l.grade_name AND c.subject_id=l.subject_id
        LEFT JOIN exercises e ON e.school_id=l.school_id AND e.lesson_id=l.lesson_id AND e.status='published'
        LEFT JOIN exercise_questions q ON q.school_id=e.school_id AND q.exercise_id=e.exercise_id
        WHERE l.school_id=CAST(? AS UNSIGNED) AND l.grade_name=? AND l.status='published'
        ${lessonId?'AND l.lesson_id=CAST(? AS UNSIGNED)':''}
        ORDER BY l.subject_id,l.lesson_date,l.lesson_id,e.exercise_id,q.sort_order,q.question_id`,args);
    return project(rows);
}
module.exports={catalog,project};
