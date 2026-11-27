const {isId}=require('./auth.validator');
function validate(param){return (req,res,next)=>{
  if(!req.query||Object.keys(req.query).length!==0||!isId(req.params[param]))return res.status(400).json({success:false,message:'معاملات طلب الملف غير صحيحة.'});
  req.studentFileId=String(req.params[param]);return next();
};}
module.exports={validateLessonFiles:validate('lessonId'),validateStudentFile:validate('fileId')};
