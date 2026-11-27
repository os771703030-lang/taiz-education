function requireRole(...roles) {
    if (!roles.length || roles.some(role => !['student', 'teacher'].includes(role))) {
        throw new Error('requireRole requires valid roles.');
    }
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ success: false, message: 'يجب تسجيل الدخول أولاً.' });
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, message: 'لا تمتلك صلاحية تنفيذ هذه العملية.' });
        }
        return next();
    };
}
module.exports = { requireRole };
