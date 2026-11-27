const service = require('../services/course.service');
function list(method) {
    return async (req, res, next) => {
        try { return res.json({ success: true, data: await service[method](req.user) }); }
        catch (error) { return next(error); }
    };
}
async function details(req, res, next) {
    try {
        const data = await service.details(req.user, req.courseData);
        if (!data) return res.status(404).json({ success: false, message: 'المقرر غير متاح.' });
        return res.json({ success: true, data });
    } catch (error) { return next(error); }
}
async function addCourse(req, res, next) {
    try {
        const result = await service.addCourse(req.user, req.courseData);
        if (!result) return res.status(400).json({ success: false, message: 'الصف أو المادة غير متاحين في مدرستك.' });
        return res.status(result.created ? 201 : 200).json({ success: true, created: result.created, data: result.course });
    } catch (error) { return next(error); }
}
module.exports = { listGrades: list('listGrades'), listSubjects: list('listSubjects'), listCourses: list('listCourses'), details, addCourse };
