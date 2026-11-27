const service=require('../services/lesson.service');
function handle(fn){return async(req,res,next)=>{
    try {return await fn(req,res);}
    catch(error){
        if(error instanceof service.LessonError) return res.status(error.status).json({success:false,message:error.message});
        return next(error);
    }
};}
module.exports={
    list:handle(async(req,res)=>res.json({success:true,data:await service.list(req.user,req.lessonData)})),
    details:handle(async(req,res)=>res.json({success:true,data:await service.details(req.user,req.lessonId)})),
    create:handle(async(req,res)=>res.status(201).json({success:true,data:await service.create(req.user,req.lessonData)})),
    update:handle(async(req,res)=>res.json({success:true,data:await service.update(req.user,req.lessonId,req.lessonData)})),
    remove:handle(async(req,res)=>{await service.remove(req.user,req.lessonId);return res.json({success:true,message:'تم حذف مسودة الدرس.'});})
};
