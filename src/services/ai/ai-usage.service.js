'use strict';
const { AIError } = require('../../utils/ai-error');
// Single Node process, UTC day; reservations count attempted calls (including failures).
function createUsageController(config, now = Date.now) {
  let day = '', total = 0, active = 0;
  const users = new Map();
  function rotate() {
    const next = new Date(now()).toISOString().slice(0,10);
    if (next !== day) { day = next; total = 0; users.clear(); }
  }
  function reserve(userId) {
    rotate();
    if (typeof userId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) throw new AIError('AI_INPUT');
    if ((users.get(userId) || 0) >= config.maxPerUser) throw new AIError('AI_USER_LIMIT');
    if (total >= config.maxPerDay) throw new AIError('AI_DAILY_LIMIT');
    if (active >= config.maxConcurrent) throw new AIError('AI_BUSY');
    total++; active++; users.set(userId,(users.get(userId)||0)+1);
    let released = false;
    return () => { if (!released) { released = true; active--; } };
  }
  function snapshot() { rotate(); return {day,total,active}; }
  return { reserve,snapshot };
}
module.exports = { createUsageController };
