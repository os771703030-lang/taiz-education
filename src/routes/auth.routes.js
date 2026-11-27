const express = require('express');
const { rateLimit } = require('express-rate-limit');
const auth = require('../controllers/auth.controller');
const { requireRegistrationBody, registerRules, validateRegistration, requireLoginBody, loginRules, validateLogin } = require('../validators/auth.validator');
const { authenticate } = require('../middleware/auth.middleware');
const router = express.Router();

// Initial local MVP limit; revisit for shared networks and production proxies.
const registrationLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'محاولات تسجيل كثيرة. يرجى المحاولة لاحقاً.' }
});

router.post('/register', registrationLimiter, requireRegistrationBody, registerRules, validateRegistration, auth.register);
// Count failed requests only, using a separate limiter from registration.
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'محاولات دخول كثيرة. يرجى المحاولة لاحقاً.' }
});
router.post('/login', loginLimiter, requireLoginBody, loginRules, validateLogin, auth.login);
router.post('/logout', auth.logout);
router.get('/me', authenticate, auth.me);
module.exports = router;
