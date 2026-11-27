const { createHmac, timingSafeEqual } = require('node:crypto');
const { jwtSecret } = require('../config/auth.config');
// Domain separation: never use the JWT signing key directly as the content MAC key.
const key = createHmac('sha256', Buffer.from(jwtSecret, 'hex')).update('taiz:exercise-version:v1').digest();
function version(snapshot) { return createHmac('sha256', key).update(JSON.stringify(snapshot)).digest('hex'); }
function matches(a,b) { return typeof a==='string' && typeof b==='string' && /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) && timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex')); }
module.exports = { version, matches };
