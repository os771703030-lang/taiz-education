const authService = require('../services/auth.service');
const { cookieName, cookieOptions, cookieMaxAge } = require('../config/auth.config');
const { quickTunnelOrigin } = require('../middleware/security.middleware');
const requestCookieOptions = req => ({ ...cookieOptions, secure: cookieOptions.secure || Boolean(quickTunnelOrigin(req)) });

async function register(req, res) {
    try {
        await authService.register(req.registrationData);
        return res.status(201).json({ success: true, message: 'تم إنشاء الحساب بنجاح.' });
    } catch (error) {
        if (error.registrationStatus === 400 || error.registrationStatus === 409) {
            return res.status(error.registrationStatus).json({ success: false, message: error.message });
        }
        // Never log credentials, request bodies, or database error SQL.
        console.error('Registration failed:', error.code || 'INTERNAL_ERROR');
        return res.status(500).json({ success: false, message: 'حدث خطأ داخلي. يرجى المحاولة لاحقاً.' });
    }
}

async function login(req, res) {
    res.set('Cache-Control', 'no-store');
    try {
        const result = await authService.login(req.loginData);
        if (!result) {
            return res.status(401).json({ success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب غير متاح.' });
        }
        res.cookie(cookieName, result.token, { ...requestCookieOptions(req), maxAge: cookieMaxAge });
        return res.status(200).json({ success: true, message: 'تم تسجيل الدخول بنجاح.', user: result.profile });
    } catch (error) {
        console.error('Login failed:', error.code || 'INTERNAL_ERROR');
        return res.status(500).json({ success: false, message: 'حدث خطأ داخلي. يرجى المحاولة لاحقاً.' });
    }
}

function logout(req, res) {
    res.set('Cache-Control', 'no-store');
    res.clearCookie(cookieName, requestCookieOptions(req));
    return res.status(200).json({ success: true, message: 'تم تسجيل الخروج بنجاح.' });
}

function me(req, res) {
    res.set('Cache-Control', 'no-store');
    return res.status(200).json({ success: true, user: req.user });
}

module.exports = { register, login, logout, me };
