const { pool, testConnection } = require('./config/database');
const app = require('./app');

// Bind to the local computer during development.
const host = process.env.NODE_ENV === 'production'
    ? '0.0.0.0'
    : '127.0.0.1';
const port = Number(process.env.PORT);

async function start() {
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Invalid PORT in .env.');
    }

    if (!(await testConnection())) {
        throw new Error('Server startup cancelled: database unavailable.');
    }

    const server = app.listen(port, host);
    server.once('listening', () => {
        console.log(`Taiz Education server running at http://${host}:${port}`);
        console.log(`Health check: http://${host}:${port}/api/health`);
        if(process.env.AI_ENABLED==='true'&&process.env.AI_PROVIDER==='groq'){
            const {localTestingEnabled}=require('./services/ai/ai-local-access.service');
            if(localTestingEnabled())console.log('AI: general local synthetic testing; adult operators only.');
            else console.log('AI: general live access unavailable (check dedicated test DB and local testing settings). Legacy exact scopes require explicit legacy settings.');
        }
    });
    server.once('error', async (error) => {
        console.error('Server error:', error.message);
        try { await pool.end(); } catch (closeError) {
            console.error('Database pool close failed:', closeError.message);
        }
        process.exitCode = 1;
    });
}

start().catch(async (error) => {
    console.error(error.message);
    try { await pool.end(); } catch (closeError) {
        console.error('Database pool close failed:', closeError.message);
    }
    process.exitCode = 1;
});
