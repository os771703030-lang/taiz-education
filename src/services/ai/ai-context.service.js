'use strict';
const model=require('../../models/ai-context.model');
const {scope,normalizeSnapshot}=require('../student-exercise.service');
const {version,matches}=require('../../utils/exercise-version');
const {isId}=require('../../validators/auth.validator');
const {AIError}=require('../../utils/ai-error');
const keys=['exercise_id','question_id','selected_answer','exercise_version'];
function fail(status,message){const e=new Error(message);e.status=status;throw e;}
function validate(input){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==keys.length||!keys.every(k=>Object.hasOwn(input,k))||
    !['exercise_id','question_id'].every(k=>typeof input[k]==='string'&&isId(input[k]))||
    typeof input.selected_answer!=='string'||!/^(?:[A-F]|true|false)$/.test(input.selected_answer)||
    typeof input.exercise_version!=='string'||!/^[a-f0-9]{64}$/.test(input.exercise_version))throw new AIError('AI_INPUT');
}
function text(value,required=false){
  if(value===null&&!required)return null;
  if(typeof value!=='string'||(required&&!value.trim()))throw new Error('Invalid stored educational context.');
  return value.trim()?value:null;
}
// Internal only: user must come from authentication. A wrong option is not proof
// of an actual attempt; the signed attempt binding is reserved for Step 7.7.
async function buildContext(user,input){
  const [schoolId,gradeName]=scope(user);
  if(!isId(user.user_id))fail(403,'Student identity unavailable.');
  validate(input);
  const rows=await model.snapshot(schoolId,gradeName,input.exercise_id);
  if(!rows)fail(404,'التدريب غير متاح.');
  const content=normalizeSnapshot(rows);
  if(!matches(input.exercise_version,version(content)))fail(409,'تغير محتوى التدريب. أعد تحميل أحدث إصدار.');
  const q=content.questions.find(q=>q.question_id===input.question_id);
  if(!q)fail(404,'السؤال غير متاح في هذا التدريب.');
  const chosen=q.options.find(o=>o.id===input.selected_answer);
  if(!chosen||chosen.id===q.correct_answer)throw new AIError('AI_INPUT');
  const first=rows[0];
  // No identifiers or authentication data in educational context.
  return {grade_name:text(content.grade_name,true),subject_name:text(first.subject_name,true),unit_name:text(first.unit_name),
    lesson_title:text(content.lesson_title,true),lesson_content:text(first.lesson_content),
    lesson_content_truncated:Number(first.lesson_content_truncated)===1,
    exercise_title:text(content.title,true),concept:text(q.concept),question_text:q.question_text,
    question_type:q.question_type,options:q.options.map(({id,text})=>({id,text})),
    selected_answer:{id:chosen.id,text:chosen.text},correct_answer:{id:q.correct_answer,text:q.options.find(o=>o.id===q.correct_answer).text},
    teacher_explanation:text(q.explanation)};
}
module.exports={buildContext};
