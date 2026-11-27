const { isId } = require('./auth.validator');
function reject(res) { return res.status(400).json({ success: false, message: 'معاملات طلب المقرر غير صحيحة.' }); }
function validateListQuery(req, res, next) {
    if (!req.query || Object.keys(req.query).length !== 0) return reject(res);
    return next();
}
function validateDetailsQuery(req, res, next) {
    const q = req.query;
    if (!q || Object.keys(q).length !== 1 || !Object.hasOwn(q, 'subject_id') || !isId(q.subject_id)) return reject(res);
    req.studentCourseData = { subject_id: String(q.subject_id) };
    return next();
}
module.exports = { validateListQuery, validateDetailsQuery };
