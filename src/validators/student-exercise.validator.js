const { isId } = require('./auth.validator');
function validate(param) {
    return (req, res, next) => {
        if (!req.query || Object.keys(req.query).length !== 0 || !isId(req.params[param])) {
            return res.status(400).json({ success: false, message: 'معاملات طلب التدريب غير صحيحة.' });
        }
        req.studentExerciseId = String(req.params[param]);
        return next();
    };
}
module.exports = { validateLessonExercises: validate('lessonId'), validateExerciseDetails: validate('exerciseId') };
