const {isId}=require('./auth.validator');
class ExerciseError extends Error{constructor(status,message){super(message);this.status=status;}}
function invalid(res,message){return res.status(400).json({success:false,message});}
function validateExerciseId(req,res,next){if(!isId(req.params.exerciseId))return invalid(res,'معرف التدريب غير صالح.');req.exerciseId=String(req.params.exerciseId);next();}
function validateExerciseBody(req,res,next){const b=req.body;if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==1||!Object.hasOwn(b,'title')||typeof b.title!=='string'||!b.title.trim()||Array.from(b.title.trim()).length>200)return invalid(res,'عنوان التدريب مطلوب ولا يتجاوز 200 حرف، ولا يسمح بإرسال حقول أخرى.');req.exerciseData={title:b.title.trim()};next();}
module.exports={ExerciseError,validateExerciseId,validateExerciseBody};
