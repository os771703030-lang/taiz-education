'use strict';
const { AIError } = require('../utils/ai-error');
const MODEL = 'openai/gpt-oss-120b';
function loadAIConfig(env = process.env) {
  const fail = () => { throw new AIError('AI_CONFIG'); };
  function number(key, fallback, min, max) {
    const value = env[key] ?? String(fallback);
    if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) fail();
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < min || n > max) fail();
    return n;
  }
  const enabledRaw = env.AI_ENABLED ?? 'false';
  if (!['true','false'].includes(enabledRaw)) fail();
  const provider = env.AI_PROVIDER ?? 'mock';
  if (!['mock','groq'].includes(provider)) fail();
  const model = env.GROQ_MODEL ?? MODEL;
  if (model !== MODEL) fail();
  const key = env.GROQ_API_KEY ?? '';
  if (typeof key !== 'string' || /\s/.test(key) || key.length > 512) fail();
  if (enabledRaw === 'true' && provider === 'groq' && !key) fail();
  const config = {
    enabled: enabledRaw === 'true', provider, model,
    timeoutMs: number('AI_TIMEOUT_MS',60000,100,180000),
    maxOutputTokens: number('AI_MAX_OUTPUT_TOKENS',1200,128,8192),
    maxInputChars: number('AI_MAX_INPUT_CHARS',12000,100,50000),
    maxPerUser: number('AI_MAX_REQUESTS_PER_USER_DAY',5,1,1000),
    maxPerDay: number('AI_MAX_REQUESTS_PER_DAY',50,1,10000),
    maxConcurrent: number('AI_MAX_CONCURRENT_REQUESTS',1,1,10)
  };
  // Avoid accidentally including the credential in JSON serialization or ordinary logs.
  Object.defineProperty(config,'apiKey',{value:key,enumerable:false});
  return Object.freeze(config);
}
module.exports = { loadAIConfig };
