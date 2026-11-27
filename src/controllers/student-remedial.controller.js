'use strict';
const integration=require('../services/ai/ai-integration.service');
const {AttemptError}=require('../services/ai/ai-attempt.service');
const {AIError}=require('../utils/ai-error');
async function handle(req,res,action){
  res.set('Cache-Control','private, no-store');
  try{
    const data=await integration.getIntegrationService()[action](req.user,req.studentExerciseId,req.body);
    return res.json({success:true,data});
  }catch(e){
    if(e instanceof AttemptError||e instanceof AIError)return res.status(e.status).json({success:false,code:e.code,message:e.message});
    // Do not log or pass through raw provider/database error text or context.
    const errors={400:'بيانات طلب المعالجة غير صالحة.',403:'المعالجة غير متاحة لهذا الحساب.',404:'التدريب أو السؤال غير متاح.',409:'تغير محتوى التدريب. أعد تحميله وتصحيحه.'};
    if(Object.hasOwn(errors,e?.status))return res.status(e.status).json({success:false,message:errors[e.status]});
    return res.status(503).json({success:false,message:'تعذرت المعالجة الذكية حالياً.'});
  }
}
module.exports={remediate:(req,res)=>handle(req,res,'remediate'),reassess:(req,res)=>handle(req,res,'reassess')};
