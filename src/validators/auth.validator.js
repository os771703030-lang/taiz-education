const { body, validationResult } = require('express-validator');

const messages = {
    role: 'اختر طالباً أو معلماً.',
    school_id: 'معرف المدرسة غير صالح.',
    class_id: 'اختر صفاً وشعبة صالحين للطالب، ولا تحدد صفاً للمعلم.',
    full_name: 'أدخل الاسم الكامل (حتى 200 حرف).',
    username: 'اسم المستخدم يجب أن يكون من 4 إلى 100 حرف.',
    password: 'كلمة المرور يجب ألا تقل عن 8 أحرف وألا تتجاوز 72 بايت.',
    confirm_password: 'تأكيد كلمة المرور غير مطابق.',
    phone: 'رقم الهاتف يجب ألا يتجاوز 32 حرفاً.',
    email: 'البريد الإلكتروني غير صالح.'
};

function isId(value) {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) return false;
    if (typeof value !== 'number' && typeof value !== 'string') return false;
    const s = String(value);
    return /^[1-9][0-9]{0,19}$/.test(s) && BigInt(s) <= 18446744073709551615n;
}
const length = s => Array.from(s).length;
const normalizeName = s => s.trim().replace(/\s+/gu, ' ');
const blank = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const textBetween = (v, min, max, normalize = s => s.trim()) =>
    typeof v === 'string' && length(normalize(v)) >= min && length(normalize(v)) <= max;

const registerRules = [
    body('role').custom(v => v === 'student' || v === 'teacher').withMessage(messages.role),
    body('school_id').custom(isId).withMessage(messages.school_id),
    body('class_id').custom((v, { req }) => req.body.role === 'student' ? isId(v) : blank(v)).withMessage(messages.class_id),
    body('full_name').custom(v => textBetween(v, 1, 200, normalizeName)).withMessage(messages.full_name),
    body('username').custom(v => textBetween(v, 4, 100)).withMessage(messages.username),
    body('password').custom(v => typeof v === 'string' && length(v) >= 8 && Buffer.byteLength(v, 'utf8') <= 72).withMessage(messages.password),
    body('confirm_password').custom((v, { req }) => typeof v === 'string' && v === req.body.password).withMessage(messages.confirm_password),
    body('phone').custom(v => blank(v) || textBetween(v, 1, 32)).withMessage(messages.phone),
    body('email').custom(v => blank(v) || textBetween(v, 1, 254)).withMessage(messages.email)
        .bail().if(v => !blank(v)).trim().isEmail().withMessage(messages.email)
];

function requireRegistrationBody(req, res, next) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ success: false, message: 'بيانات التسجيل غير صحيحة.' });
    }
    next();
}

function validateRegistration(req, res, next) {
    const result = validationResult(req);
    if (!result.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'يرجى مراجعة بيانات التسجيل.',
            errors: result.array({ onlyFirstError: true }).map(e => ({ field: e.path, message: e.msg }))
        });
    }
    const b = req.body;
    req.registrationData = {
        role: b.role,
        school_id: String(b.school_id),
        class_id: b.role === 'student' ? String(b.class_id) : null,
        full_name: normalizeName(b.full_name),
        username: b.username.trim(),
        password: b.password,
        phone: blank(b.phone) ? null : b.phone.trim(),
        email: blank(b.email) ? null : b.email.trim()
    };
    next();
}

const loginRules = [
    body('role').optional().custom(v => v === 'student' || v === 'teacher').withMessage(messages.role),
    body('username').custom(v => textBetween(v, 4, 100)).withMessage(messages.username),
    body('password').custom(v => typeof v === 'string' && length(v) >= 8 && Buffer.byteLength(v, 'utf8') <= 72).withMessage(messages.password)
];

function requireLoginBody(req, res, next) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ success: false, message: 'بيانات الدخول غير صحيحة.' });
    }
    next();
}

function validateLogin(req, res, next) {
    if (!validationResult(req).isEmpty()) {
        return res.status(400).json({ success: false, message: 'بيانات الدخول غير صحيحة.' });
    }
    req.loginData = { username: req.body.username.trim(), password: req.body.password, role: req.body.role };
    next();
}

module.exports = { isId, requireRegistrationBody, registerRules, validateRegistration,
    requireLoginBody, loginRules, validateLogin };
