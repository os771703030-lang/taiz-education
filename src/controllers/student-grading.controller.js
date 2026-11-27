const service=require('../services/student-grading.service');
const integration=require('../services/ai/ai-integration.service');
async function submit(req,res,next){
    res.set('Cache-Control','private, no-store');
    try{const data=await service.submit(req.user,req.studentExerciseId,req.body);
        if(data===null)return res.status(404).json({success:false,message:'التدريب غير متاح.'});
        // Optional attempt metadata must never break traditional grading.
        if(data.incorrect_count>0){
            try{const attempt=integration.getIntegrationService().issueAttempt(req.user,data.exercise_id,req.body.exercise_version,data.results);if(attempt)data.attempt=attempt;}catch(_){/* grading remains available */}
        }
        return res.json({success:true,data});
    }catch(e){if([400,409].includes(e.status))return res.status(e.status).json({success:false,message:e.message});if(e.status===403)return res.status(403).json({success:false,message:'بيانات المدرسة أو الصف غير متاحة لحسابك.'});return next(e);}
}
module.exports={submit};
