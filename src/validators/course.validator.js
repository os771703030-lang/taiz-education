const { isId } = require('./auth.validator');

function validate(source) {
    return (req, res, next) => {
        const input = req[source];
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
            return res.status(400).json({ success: false, message: 'بيانات المقرر غير صحيحة.' });
        }
        const grade = typeof input.grade_name === 'string' ? input.grade_name.trim() : '';
        if (!grade || Array.from(grade).length > 80 || !isId(input.subject_id)) {
            return res.status(400).json({ success: false, message: 'يرجى اختيار صف ومادة صالحين.' });
        }
        // Only these two fields are accepted as course parameters. Identity comes from req.user.
        req.courseData = { grade_name: grade, subject_id: String(input.subject_id) };
        return next();
    };
}
module.exports = { validateCourseBody: validate('body'), validateCourseQuery: validate('query') };
