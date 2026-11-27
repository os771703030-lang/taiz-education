'use strict';
const {loadAIConfig}=require('../../config/ai.config');
const {AIError}=require('../../utils/ai-error');
const {SYSTEM_PROMPT}=require('./prompts/remedial.prompt');
const {createRemedialSchema}=require('./schemas/remedial.schema');
const {isId}=require('../../validators/auth.validator');
function buildPrompt(context,userId,{config=loadAIConfig()}={}){
  const bad=()=>{throw new AIError('AI_INPUT');};
  if(!context||typeof context!=='object'||Array.isArray(context)||!isId(userId)||!Number.isSafeInteger(config.maxInputChars))bad();
  function required(v){if(typeof v!=='string'||!v.trim())bad();return v;}
  function optional(v){if(v===null)return null;return required(v);}
  function option(o){if(!o||typeof o!=='object'||!['A','B','C','D','E','F','true','false'].includes(o.id))bad();return {id:o.id,text:required(o.text)};}
  if(!Array.isArray(context.options)||context.options.length<2||context.options.length>6||!['multiple_choice','true_false'].includes(context.question_type)||typeof context.lesson_content_truncated!=='boolean')bad();
  const options=context.options.map(option),selected=option(context.selected_answer),correct=option(context.correct_answer);
  if(selected.id===correct.id||new Set(options.map(o=>o.id)).size!==options.length||![selected,correct].every(a=>options.some(o=>o.id===a.id&&o.text===a.text)))bad();
  // Whitelist again at outbound boundary. No spreading of untrusted objects.
  const data={grade_name:required(context.grade_name),subject_name:required(context.subject_name),unit_name:optional(context.unit_name),
    lesson_title:required(context.lesson_title),lesson_content:optional(context.lesson_content),lesson_content_truncated:context.lesson_content_truncated,
    exercise_title:required(context.exercise_title),concept:optional(context.concept),question_text:required(context.question_text),
    question_type:context.question_type,options,selected_answer:selected,correct_answer:correct,teacher_explanation:optional(context.teacher_explanation)};
  const schema=createRemedialSchema(), overhead=SYSTEM_PROMPT.length+JSON.stringify(schema).length;
  let prompt=JSON.stringify(data);
  // Same UTF-16 length accounting as the existing provider manager.
  if(overhead+prompt.length>config.maxInputChars&&data.lesson_content!==null){
    const chars=Array.from(data.lesson_content);data.lesson_content_truncated=true;
    data.lesson_content=null;prompt=JSON.stringify(data);
    if(overhead+prompt.length>config.maxInputChars)bad();
    let low=1,high=chars.length,best=prompt;
    while(low<=high){const mid=Math.floor((low+high)/2);data.lesson_content=chars.slice(0,mid).join('');const candidate=JSON.stringify(data);
      if(overhead+candidate.length<=config.maxInputChars){best=candidate;low=mid+1;}else high=mid-1;
    }
    prompt=best;
  }
  if(overhead+prompt.length>config.maxInputChars)bad();
  return {userId:String(userId),systemPrompt:SYSTEM_PROMPT,prompt,schemaName:'remedial_learning_v1',schema};
}
module.exports={buildPrompt};
