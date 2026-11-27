const service = require('../services/student-exercise.service');
function handle(fn, message) {
    return async (req, res, next) => {
        try {
            res.set('Cache-Control', 'private, no-store');
            const data = await fn(req.user, req.studentExerciseId);
            if (data === null) return res.status(404).json({ success: false, message });
            return res.json({ success: true, data });
        } catch (error) {
            if (error.status === 403) return res.status(403).json({ success: false, message: 'بيانات المدرسة أو الصف غير متاحة لحسابك.' });
            return next(error);
        }
    };
}
module.exports = {
    list: handle(service.list, 'الدرس غير متاح.'),
    details: handle(service.details, 'التدريب غير متاح.')
};
