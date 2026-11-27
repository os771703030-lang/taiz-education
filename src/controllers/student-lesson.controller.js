const service=require('../services/student-lesson.service');
function handleError(error,res,next){
    if(error.status===403)return res.status(403).json({success:false,message:'بيانات المدرسة أو الصف غير متاحة لحسابك.'});
    return next(error);
}
async function list(req,res,next){
    try{
        res.set('Cache-Control','no-store');
        const result=await service.list(req.user,req.studentLessonData.subject_id);
        if(!result)return res.status(404).json({success:false,message:'المقرر غير متاح.'});
        return res.json({success:true,...result});
    }catch(error){return handleError(error,res,next);}
}
async function details(req,res,next){
    try{
        res.set('Cache-Control','no-store');
        const data=await service.details(req.user,req.studentLessonData.lesson_id);
        if(!data)return res.status(404).json({success:false,message:'الدرس غير متاح.'});
        return res.json({success:true,data});
    }catch(error){return handleError(error,res,next);}
}
module.exports={list,details};
