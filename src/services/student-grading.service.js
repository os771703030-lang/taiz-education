const { snapshot }=require('../models/student-grading.model');
const { scope, normalizeSnapshot }=require('./student-exercise.service');
const { version, matches }=require('../utils/exercise-version');
function fail(status,message){const e=new Error(message);e.status=status;throw e;}
async function submit(user,id,body){
    const rows=await snapshot(...scope(user),id);
    if(rows===null)return null;
    const content=normalizeSnapshot(rows);
    if(!matches(body.exercise_version,version(content)))fail(409,'تغير محتوى التدريب. أعد تحميل أحدث إصدار قبل التصحيح.');
    const qs=content.questions, answers=new Map(body.answers.map(a=>[a.question_id,a.selected_answer]));
    if(!qs.length||body.answers.length!==qs.length||answers.size!==qs.length||qs.some(q=>!q.options.some(o=>o.id===answers.get(q.question_id))))fail(400,'يجب الإجابة عن جميع أسئلة التدريب بخيارات صالحة.');
    const results=qs.map(q=>{const chosen=answers.get(q.question_id);return {question_id:q.question_id,question_text:q.question_text,selected_answer:chosen,selected_answer_text:q.options.find(o=>o.id===chosen).text,correct_answer:q.correct_answer,correct_answer_text:q.options.find(o=>o.id===q.correct_answer).text,is_correct:chosen===q.correct_answer,explanation:q.explanation,concept:q.concept};});
    const correct=results.filter(r=>r.is_correct).length;
    return {exercise_id:content.exercise_id,lesson_id:content.lesson_id,title:content.title,total_questions:qs.length,correct_count:correct,incorrect_count:qs.length-correct,percentage:Math.round(correct/qs.length*100),results};
}
module.exports={submit};
