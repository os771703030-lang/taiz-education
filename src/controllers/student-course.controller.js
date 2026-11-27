const service = require('../services/student-course.service');
function handleError(error, res, next) {
    if (error.status === 403) return res.status(403).json({ success: false, message: 'بيانات المدرسة أو الصف غير متاحة لحسابك.' });
    return next(error);
}
async function listCourses(req, res, next) {
    try { return res.json({ success: true, ...await service.listCourses(req.user) }); }
    catch (error) { return handleError(error, res, next); }
}
async function details(req, res, next) {
    try {
        const data = await service.details(req.user, req.studentCourseData.subject_id);
        if (!data) return res.status(404).json({ success: false, message: 'المقرر غير متاح.' });
        return res.json({ success: true, data });
    } catch (error) { return handleError(error, res, next); }
}
module.exports = { listCourses, details };
