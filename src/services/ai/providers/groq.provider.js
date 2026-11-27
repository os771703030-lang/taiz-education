'use strict';
const { AIError } = require('../../../utils/ai-error');
const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_RESPONSE_BYTES = 262144;
async function readJSON(response) {
  if (!response.body || typeof response.body.getReader !== 'function') throw new AIError('AI_OUTPUT');
  const reader = response.body.getReader();
  const chunks = []; let length = 0;
  try {
    while (true) {
      const { done,value } = await reader.read(); if (done) break;
      length += value.byteLength;
      if (length > MAX_RESPONSE_BYTES) { await reader.cancel(); throw new AIError('AI_OUTPUT'); }
      chunks.push(Buffer.from(value));
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new AIError('AI_OUTPUT'); }
  } finally { reader.releaseLock(); }
}
function normalizeUsage(raw) {
  if (!raw || !['prompt_tokens','completion_tokens','total_tokens'].every(k => Number.isSafeInteger(raw[k]) && raw[k]>=0)) return null;
  return { inputTokens:raw.prompt_tokens, outputTokens:raw.completion_tokens, totalTokens:raw.total_tokens };
}
function createGroqProvider(config, fetchImpl = globalThis.fetch) {
  return { async generate(request, signal) {
    const body = {
      model: config.model,
      messages: [{role:'system',content:request.systemPrompt},{role:'user',content:request.prompt}],
      max_completion_tokens: config.maxOutputTokens,
      reasoning_effort: 'low', stream: false,
      response_format: {type:'json_schema',json_schema:{name:request.schemaName,strict:true,schema:request.schema}}
    };
    const response = await fetchImpl(ENDPOINT,{method:'POST',redirect:'error',signal,
      headers:{'Content-Type':'application/json',Authorization:`Bearer ${config.apiKey}`},body:JSON.stringify(body)});
    if (!response.ok) {
      if (response.body) await response.body.cancel().catch(()=>{});
      throw new AIError(response.status===401||response.status===403?'AI_AUTH':response.status===429?'AI_RATE_LIMIT':'AI_PROVIDER');
    }
    const envelope = await readJSON(response);
    const choice = envelope?.choices?.[0];
    if (choice?.finish_reason !== 'stop' || choice.message?.refusal || typeof choice.message?.content !== 'string') throw new AIError('AI_OUTPUT');
    let data;
    try { data = JSON.parse(choice.message.content); } catch { throw new AIError('AI_OUTPUT'); }
    return {data,usage:normalizeUsage(envelope.usage),simulated:false};
  }};
}
module.exports = {createGroqProvider};
