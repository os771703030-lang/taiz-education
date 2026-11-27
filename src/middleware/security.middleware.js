const helmet = require('helmet');

const production = process.env.NODE_ENV === 'production';
// No production origin has been approved yet. Fail closed for unsafe requests in production.
const allowedOrigins = new Set(production ? [
    process.env.RENDER_EXTERNAL_URL
].filter(Boolean) : [
    'http://localhost:3000',
    'http://127.0.0.1:3000'
]);
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

// Quick Tunnel preserves the original Host by default. Do not trust X-Forwarded-Host.
// A different trycloudflare.com site must never be accepted as this site's origin.
function quickTunnelOrigin(req) {
    if (process.env.NODE_ENV !== 'development' ||
        process.env.DB_NAME !== 'taiz_education_ai_test' ||
        !['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST)) return null;
    const host = String(req.get('Host') || '').toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/.test(host)) return null;
    return `https://${host}`;
}

function verifyRequestOrigin(req, res, next) {
    if (safeMethods.has(req.method)) return next();
    const origin = req.get('Origin');
    const referer = req.get('Referer');
    const tunnelOrigin = quickTunnelOrigin(req);
    const isAllowed = value => tunnelOrigin ? value === tunnelOrigin : allowedOrigins.has(value);
    let trusted = false;
    // If Origin is present, never fall back to Referer when Origin is invalid.
    if (origin !== undefined) {
        trusted = isAllowed(origin);
    } else if (referer) {
        try { trusted = isAllowed(new URL(referer).origin); }
        catch (error) { trusted = false; }
    }
    if (!trusted) {
        return res.status(403).json({ success: false, message: 'مصدر الطلب غير مسموح به.' });
    }
    return next();
}

function applySecurity(app) {
    app.disable('x-powered-by');
    // Keep local HTTP usable; enable Helmet's HTTPS-oriented defaults in production.
    app.use(helmet(production ? {} : {
        strictTransportSecurity: false,
        contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } }
    }));
    app.use(verifyRequestOrigin);
}
module.exports = { applySecurity, verifyRequestOrigin, quickTunnelOrigin };
