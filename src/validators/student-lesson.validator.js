const {isId}=require('./auth.validator');
function reject(res){return res.status(400).json({success:false,message:'معاملات طلب الدرس غير صحيحة.'});}
function validateLessonList(req,res,next){
    const q=req.query;
    if(!q || Object.keys(q).length!==1 || !Object.hasOwn(q,'subject_id') || !isId(q.subject_id))return reject(res);
    req.studentLessonData={subject_id:String(q.subject_id)};
    return next();
}
function validateLessonDetails(req,res,next){
    if(!req.query || Object.keys(req.query).length!==0 || !isId(req.params.lessonId))return reject(res);
    req.studentLessonData={lesson_id:String(req.params.lessonId)};
    return next();
}
module.exports={validateLessonList,validateLessonDetails};
