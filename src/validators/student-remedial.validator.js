'use strict';
const {isId}=require('./auth.validator');
const {tokenPattern}=require('../services/ai/ai-attempt.service');
function validateRemediation(req,res,next){
  res.set('Cache-Control','private, no-store');
  const b=req.body;
  if(!req.is('application/json')||Object.keys(req.query).length||!isId(req.params.exerciseId)||!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==2||!Object.hasOwn(b,'attempt_token')||!Object.hasOwn(b,'question_id')||typeof b.attempt_token!=='string'||!tokenPattern.test(b.attempt_token)||typeof b.question_id!=='string'||!isId(b.question_id))return res.status(400).json({success:false,message:'بيانات طلب المعالجة غير صحيحة.'});
  req.studentExerciseId=String(req.params.exerciseId);return next();
}
function validateReassessment(req,res,next){
  res.set('Cache-Control','private, no-store');
  const b=req.body,fields=['attempt_token','question_id','remediation_id','selected_answer'];
  if(!req.is('application/json')||Object.keys(req.query).length||!isId(req.params.exerciseId)||!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==4||!fields.every(k=>Object.hasOwn(b,k))||typeof b.attempt_token!=='string'||!tokenPattern.test(b.attempt_token)||typeof b.question_id!=='string'||!isId(b.question_id)||typeof b.remediation_id!=='string'||! /^[a-f0-9]{64}$/.test(b.remediation_id)||typeof b.selected_answer!=='string'||! /^[A-D]$/.test(b.selected_answer))return res.status(400).json({success:false,message:'بيانات الإجابة العلاجية غير صحيحة.'});
  req.studentExerciseId=String(req.params.exerciseId);return next();
}
module.exports={validateRemediation,validateReassessment};
