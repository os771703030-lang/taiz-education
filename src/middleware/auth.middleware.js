const jwt = require('jsonwebtoken');
const { jwtSecret, cookieName } = require('../config/auth.config');
const userModel = require('../models/user.model');
const {progressScope}=require('../utils/progress-scope');

function validId(value) {
    return typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value) &&
        BigInt(value) <= 18446744073709551615n;
}

function unauthorized(res) {
    return res.status(401).json({ success: false, message: 'يجب تسجيل الدخول أولاً.' });
}

async function authenticate(req, res, next) {
    res.set('Cache-Control', 'no-store');
    const token = req.cookies && req.cookies[cookieName];
    if (typeof token !== 'string' || !token) return unauthorized(res);
    let claims;
    try {
        claims = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
        if (!claims || !validId(claims.user_id) || !validId(claims.school_id) ||
            !['student', 'teacher'].includes(claims.role) ||
            !Number.isInteger(claims.exp) || !Number.isInteger(claims.iat)) {
            return unauthorized(res);
        }
    } catch (error) {
        return unauthorized(res);
    }
    try {
        const account = await userModel.findById(claims.user_id);
        if (!account) return unauthorized(res);
        if (account.status !== 'active') {
            return res.status(403).json({ success: false, message: 'الحساب غير متاح.' });
        }
        // A changed school or role invalidates old credentials; current DB values are authoritative.
        if (String(account.user_id) !== claims.user_id ||
            String(account.school_id) !== claims.school_id || account.role !== claims.role ||
            !['student', 'teacher'].includes(account.role)) return unauthorized(res);
        req.user = {
            user_id: String(account.user_id), school_id: String(account.school_id),
            username: account.username, full_name: account.full_name, role: account.role,
            class_id: account.class_id == null ? null : String(account.class_id),
            grade_name: account.grade_name, section_name: account.section_name
        };
        const scope=progressScope(req.user,account);
        if(scope)res.set('X-Taiz-Progress-Scope',scope);
        const expected=req.get('X-Taiz-Progress-Scope');
        if(expected!==undefined&&expected!==scope){
            return res.status(409).json({success:false,code:'SESSION_CHANGED',message:'تغير الحساب. أعد فتح الصفحة.'});
        }
        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = { authenticate };
