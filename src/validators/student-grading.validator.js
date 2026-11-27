const { isId } = require('./auth.validator');
const shape = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value,k));
function validateSubmission(req,res,next) {
    res.set('Cache-Control','private, no-store');
    const b=req.body, seen=new Set();
    if (!req.is('application/json') || Object.keys(req.query).length || !isId(req.params.exerciseId) ||
        !shape(b,['exercise_version','answers']) || typeof b.exercise_version !== 'string' || !/^[a-f0-9]{64}$/.test(b.exercise_version) ||
        !Array.isArray(b.answers) || !b.answers.length || !b.answers.every(a=>{
            if (!shape(a,['question_id','selected_answer']) || typeof a.question_id !== 'string' || !isId(a.question_id) || seen.has(a.question_id) || typeof a.selected_answer !== 'string' || !/^(?:[A-F]|true|false)$/.test(a.selected_answer)) return false;
            seen.add(a.question_id);return true;
        })) return res.status(400).json({success:false,message:'بيانات إرسال الإجابات غير صحيحة.'});
    req.studentExerciseId=String(req.params.exerciseId);return next();
}
module.exports={validateSubmission};
