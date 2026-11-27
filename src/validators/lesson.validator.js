const { isId } = require('./auth.validator');
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const length = s => Array.from(s).length;
const contentFields = ['title', 'unit_name', 'body', 'lesson_date'];
function invalid(res, message) { return res.status(400).json({ success: false, message }); }
function validDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number(v.slice(0,4)) < 1000) return false;
    const d = new Date(v + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === v;
}
function course(input) {
    const grade = typeof input.grade_name === 'string' ? input.grade_name.trim() : '';
    if (!grade || length(grade) > 80 || !isId(input.subject_id)) return null;
    return { grade_name: grade, subject_id: String(input.subject_id) };
}
function validateLessonQuery(req, res, next) {
    const data = course(req.query);
    if (!data) return invalid(res, 'يرجى اختيار صف ومادة صالحين.');
    req.lessonData = data;
    return next();
}
function validateLessonId(req, res, next) {
    if (!isId(req.params.lessonId)) return invalid(res, 'معرف الدرس غير صالح.');
    req.lessonId = String(req.params.lessonId);
    return next();
}
function validateBody(create) {
    return (req,res,next) => {
        const input = req.body;
        const allowed = create ? [...contentFields, 'grade_name', 'subject_id'] : contentFields;
        if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length || Object.keys(input).some(k => !allowed.includes(k))) {
            return invalid(res, 'بيانات الدرس غير صحيحة أو تحتوي حقولاً غير مسموح بها.');
        }
        const data = create ? course(input) : {};
        if (!data) return invalid(res, 'يرجى اختيار صف ومادة صالحين.');
        if (create || own(input,'title')) {
            if (typeof input.title !== 'string' || !input.title.trim() || length(input.title.trim()) > 200) return invalid(res, 'عنوان الدرس مطلوب ولا يتجاوز 200 حرف.');
            data.title = input.title.trim();
        }
        if (create || own(input,'lesson_date')) {
            if (!validDate(input.lesson_date)) return invalid(res, 'تاريخ الدرس غير صالح.');
            data.lesson_date = input.lesson_date;
        }
        for (const field of ['unit_name','body']) {
            if (!create && !own(input,field)) continue;
            const value = own(input,field) ? input[field] : null;
            if (value !== null && typeof value !== 'string') return invalid(res, 'المحتوى واسم الوحدة يجب أن يكونا نصاً.');
            const normalized = value === null || !value.trim() ? null : (field === 'unit_name' ? value.trim() : value);
            if (normalized !== null && field === 'unit_name' && length(normalized)>150) return invalid(res, 'اسم الوحدة لا يتجاوز 150 حرفاً.');
            if (normalized !== null && field === 'body' && Buffer.byteLength(normalized,'utf8')>16777215) return invalid(res, 'المحتوى النصي طويل جداً.');
            data[field] = normalized;
        }
        req.lessonData = data;
        return next();
    };
}
module.exports = { validateLessonQuery, validateLessonId, validateLessonCreate: validateBody(true), validateLessonUpdate: validateBody(false) };
