'use strict';
const {isDeepStrictEqual}=require('node:util');
const {AttemptError}=require('./ai-attempt.service');
const {localTestingEnabled}=require('./ai-local-access.service');
// Exact local opt-in; no general student access. Only synthetic content can leave the server.
function createLiveScope(env=process.env){
  if(localTestingEnabled(env))return {general:true,allows:u=>u?.role==='student',check(u){if(u?.role!=='student')throw new AttemptError('AI_EXTERNAL_BLOCKED');},checkContext:ctx=>ctx};
  // Legacy exact-scope demo only; never fall back from explicit general mode.
  if(env.AI_ACCESS_MODE)return null;
  const parts=String(env.AI_LIVE_TEST_SCOPE||'').split(',');
  const validId=v=>/^[1-9]\d{0,19}$/.test(v)&&BigInt(v)<=18446744073709551615n;
  if(env.AI_LIVE_TEST_ENABLED!=='true'||env.NODE_ENV!=='development'||env.DB_NAME!=='taiz_education_mvp'||!['localhost','127.0.0.1','::1'].includes(env.DB_HOST)||parts.length!==6||!parts.slice(0,5).every(validId)||!/^live_student_[a-f0-9]{16}$/.test(parts[5]))return null;
  const [school,cls,student,exercise,question,username]=parts;
  const expected=structuredClone(require('../../../demo/educational-context.json'));
  const allows=(u,e)=>u?.role==='student'&&u.user_id===student&&u.school_id===school&&u.class_id===cls&&u.username===username&&u.grade_name===expected.grade_name&&e===exercise;
  function check(u,e,q){if(!allows(u,e)||q!==question)throw new AttemptError('AI_EXTERNAL_BLOCKED');}
  function checkContext(ctx){if(!isDeepStrictEqual(ctx,expected))throw new AttemptError('ATTEMPT_CHANGED');return structuredClone(expected);}
  return {allows,check,checkContext,question,selected:expected.selected_answer.id};
}
module.exports={createLiveScope};
