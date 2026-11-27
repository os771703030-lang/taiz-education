'use strict';
// Deterministic fixture only. Never describe this as generated educational content.
async function generate(request) {
  return { data: request.mockData ?? { message: 'اختبار اتصال محاكى' },
    usage: null, simulated: true };
}
module.exports = { generate };
