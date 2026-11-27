// database.js loads .env before the application routes are loaded.
const jwtSecret = process.env.JWT_SECRET;
const jwtExpiresIn = process.env.JWT_EXPIRES_IN;
if (typeof jwtSecret !== 'string' || !/^[a-fA-F0-9]{64,}$/.test(jwtSecret)) {
    throw new Error('JWT_SECRET must be a random hexadecimal key of at least 32 bytes.');
}
if (jwtExpiresIn !== '24h') {
    throw new Error('JWT_EXPIRES_IN must be 24h for the approved MVP configuration.');
}
const cookieName = 'taiz_token';
const cookieOptions = Object.freeze({
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/'
});
const cookieMaxAge = 24 * 60 * 60 * 1000;
module.exports = { jwtSecret, jwtExpiresIn, cookieName, cookieOptions, cookieMaxAge };
