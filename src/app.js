const express = require('express');
const path = require('node:path');
const cookieParser = require('cookie-parser');
const { pool } = require('./config/database');
const schoolRoutes = require('./routes/school.routes');
const authRoutes = require('./routes/auth.routes');
const teacherRoutes = require('./routes/teacher.routes');
const studentRoutes = require('./routes/student.routes');

const { applySecurity } = require('./middleware/security.middleware');

const app = express();
applySecurity(app);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// Readiness check: query the database, not just the HTTP server.
app.get('/api/health', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
        await pool.query('SELECT 1');
        res.status(200).json({ status: 'ok', server: 'up', database: 'connected' });
    } catch (error) {
        console.error('Health check failed:', error.message);
        res.status(503).json({ status: 'unavailable', server: 'up', database: 'unavailable' });
    }
});

app.use('/api/schools', schoolRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/teacher', teacherRoutes);
app.use('/api/student', studentRoutes);

// Only public/ is served; uploads/ and .env are not exposed.
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
});

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status : 500;
    if (status === 500) console.error('Application error:', error.message);
    res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Invalid request' });
});

module.exports = app;
