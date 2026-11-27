'use strict';
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto');
const {isId}=require('../../validators/auth.validator');
const id=v=>typeof v==='string'&&isId(v);
const tokenPattern=/^[a-f0-9]{64}\.[a-f0-9]{64}$/;
const versionPattern=/^[a-f0-9]{64}$/;
const choicePattern=/^(?:[A-F]|true|false)$/;
class AttemptError extends Error {
  constructor(code){
    const errors={ATTEMPT_INVALID:[400,'رمز المحاولة غير صالح.'],ATTEMPT_SCOPE:[403,'المحاولة غير متاحة لهذا الحساب أو التدريب.'],ATTEMPT_EXPIRED:[410,'انتهت صلاحية المحاولة. أعد التصحيح.'],ATTEMPT_QUESTION:[400,'لا يمكن معالجة هذا السؤال ضمن المحاولة.'],ATTEMPT_BUSY:[429,'المعالجة قيد التنفيذ. حاول لاحقاً.'],ATTEMPT_CHANGED:[409,'تغير السياق التعليمي. أعد تحميل التدريب وتصحيحه.'],REMEDIATION_INVALID:[400,'بيانات الإجابة العلاجية غير صالحة.'],REMEDIATION_CHANGED:[409,'المعالجة غير متاحة أو تغيرت. أعد التدريب.'],REMEDIATION_FINAL:[409,'تم تثبيت إجابة هذا التدريب العلاجي.'],AI_EXTERNAL_BLOCKED:[503,'المعالجة الخارجية غير متاحة في الإصدار التجريبي.']};
    const safe=Object.hasOwn(errors,code)?code:'ATTEMPT_INVALID';
    super(errors[safe][1]);this.name='AttemptError';this.code=safe;this.status=errors[safe][0];
  }
}
function createAttemptStore({secret=require('../../config/auth.config').jwtSecret,now=Date.now,ttlMs=30*60*1000,maxAttempts=1000,maxWrongAnswers=200}={}){
  const key=createHmac('sha256',Buffer.from(secret,'hex')).update('taiz:ai-attempt:v1').digest();
  const records=new Map();
  const sign=attemptId=>createHmac('sha256',key).update(attemptId).digest('hex');
  const validUser=u=>u?.role==='student'&&id(u.user_id)&&id(u.school_id)&&id(u.class_id)&&typeof u.grade_name==='string'&&!!u.grade_name.trim();
  function purge(){const t=now();for(const [key,r] of records)if(r.expires_at<=t)records.delete(key);}
  function issue(user,exerciseId,exerciseVersion,results){
    purge();
    if(!validUser(user)||!id(exerciseId)||typeof exerciseVersion!=='string'||!versionPattern.test(exerciseVersion)||!Array.isArray(results))return null;
    const wrong=results.filter(r=>r?.is_correct===false);
    if(!wrong.length||wrong.length>maxWrongAnswers||records.size>=maxAttempts)return null;
    const answers=new Map();
    for(const r of wrong){if(!id(r.question_id)||typeof r.selected_answer!=='string'||!choicePattern.test(r.selected_answer)||answers.has(r.question_id))return null;answers.set(r.question_id,r.selected_answer);}
    let attemptId;do{attemptId=randomBytes(32).toString('hex');}while(records.has(attemptId));
    const created_at=now(),expires_at=created_at+ttlMs;
    records.set(attemptId,{attempt_id:attemptId,user_id:user.user_id,school_id:user.school_id,class_id:user.class_id,grade_name:user.grade_name,exercise_id:exerciseId,exercise_version:exerciseVersion,wrong_answers:answers,created_at,expires_at,cache:new Map(),busy:new Set()});
    return {token:attemptId+'.'+sign(attemptId),expires_at:new Date(expires_at).toISOString()};
  }
  function assertActive(record){if(record.expires_at<=now()||records.get(record.attempt_id)!==record){records.delete(record.attempt_id);throw new AttemptError('ATTEMPT_EXPIRED');}}
  function resolve(user,exerciseId,token,questionId){
    if(typeof token!=='string'||!tokenPattern.test(token)||!id(exerciseId)||!id(questionId))throw new AttemptError('ATTEMPT_INVALID');
    const [attemptId,signature]=token.split('.');
    if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(attemptId),'hex')))throw new AttemptError('ATTEMPT_INVALID');
    purge();const record=records.get(attemptId);
    if(!record)throw new AttemptError('ATTEMPT_EXPIRED');
    if(!validUser(user)||record.user_id!==user.user_id||record.school_id!==user.school_id||record.class_id!==user.class_id||record.grade_name!==user.grade_name||record.exercise_id!==exerciseId)throw new AttemptError('ATTEMPT_SCOPE');
    if(!record.wrong_answers.has(questionId))throw new AttemptError('ATTEMPT_QUESTION');
    return record; // Internal only; never serialize this record.
  }
  // Called under the same per-question reservation as generation, without await.
  function finalize(record,questionId,entry,selected){
    assertActive(record);
    if(record.cache.get(questionId)!==entry||entry.result.status!=='ok')throw new AttemptError('REMEDIATION_CHANGED');
    const q=entry.result.publicData.remedial_question,g=entry.result.privateGrading;
    if(!q.options.some(o=>o.id===selected))throw new AttemptError('REMEDIATION_INVALID');
    if(entry.reassessment){
      if(entry.reassessment.selected_answer!==selected)throw new AttemptError('REMEDIATION_FINAL');
    }else{
      entry.reassessment=Object.freeze({remediation_id:entry.remediation_id,selected_answer:selected,correct_answer:g.correct_answer,is_correct:selected===g.correct_answer,explanation:g.explanation,simulated:entry.result.metadata.simulated,graded_at:new Date(now()).toISOString()});
    }
    const {graded_at,...publicGrade}=entry.reassessment;
    return publicGrade; // fresh copy; timestamp remains server-side
  }
  return {issue,resolve,assertActive,finalize,size(){purge();return records.size;}};
}
module.exports={AttemptError,createAttemptStore,tokenPattern};
