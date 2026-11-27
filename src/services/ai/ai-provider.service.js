'use strict';
const { loadAIConfig } = require('../../config/ai.config');
const { AIError } = require('../../utils/ai-error');
const { createUsageController } = require('./ai-usage.service');
const mock = require('./providers/mock.provider');
const { createGroqProvider } = require('./providers/groq.provider');
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
// Basic transport-level validation for the supported strict JSON schema subset.
// Educational/semantic validation belongs to Step 7.6.
function validateSchema(schema, depth=0) {
  if (!object(schema) || depth>10) throw new AIError('AI_INPUT');
  const type=schema.type;
  const allowed = {object:['type','properties','required','additionalProperties'],array:['type','items'],string:['type','enum'],boolean:['type'],integer:['type'],number:['type']};
  if (!Object.hasOwn(allowed,type) || Object.keys(schema).some(k=>!allowed[type].includes(k))) throw new AIError('AI_INPUT');
  if (type==='object') {
    if (!object(schema.properties) || schema.additionalProperties!==false || !Array.isArray(schema.required)) throw new AIError('AI_INPUT');
    const keys=Object.keys(schema.properties);
    if (keys.length===0 || keys.length>50 || keys.length!==schema.required.length || new Set(schema.required).size!==keys.length || !keys.every(k=>schema.required.includes(k))) throw new AIError('AI_INPUT');
    for(const child of Object.values(schema.properties)) validateSchema(child,depth+1);
  } else if (type==='array') validateSchema(schema.items,depth+1);
  else if (schema.enum!==undefined && (!Array.isArray(schema.enum)||!schema.enum.length||!schema.enum.every(v=>typeof v==='string'))) throw new AIError('AI_INPUT');
}
function matches(value,schema) {
  switch(schema.type) {
    case 'object': return object(value)&&Object.keys(value).length===schema.required.length&&schema.required.every(k=>Object.hasOwn(value,k)&&matches(value[k],schema.properties[k]));
    case 'array': return Array.isArray(value)&&value.every(v=>matches(v,schema.items));
    case 'string': return typeof value==='string'&&(!schema.enum||schema.enum.includes(value));
    case 'boolean': return typeof value==='boolean';
    case 'integer': return Number.isSafeInteger(value);
    case 'number': return typeof value==='number'&&Number.isFinite(value);
    default: return false;
  }
}
function createAIService({config=loadAIConfig(),fetchImpl=globalThis.fetch,now=Date.now,usage=createUsageController(config,now)}={}) {
  const provider=config.provider==='mock'?mock:createGroqProvider(config,fetchImpl);
  async function generate(request) {
    if (!config.enabled) throw new AIError('AI_DISABLED');
    if (!object(request) || typeof request.systemPrompt!=='string' || typeof request.prompt!=='string'|| !request.systemPrompt.trim()||!request.prompt.trim()||typeof request.schemaName!=='string'|| !/^[A-Za-z0-9_-]{1,64}$/.test(request.schemaName)) throw new AIError('AI_INPUT');
    validateSchema(request.schema);
    if (request.schema.type!=='object'||request.systemPrompt.length+request.prompt.length+JSON.stringify(request.schema).length>config.maxInputChars) throw new AIError('AI_INPUT');
    const release=usage.reserve(request.userId);
    const controller=new AbortController(); let timer;
    try {
      const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(new AIError('AI_TIMEOUT'));controller.abort();},config.timeoutMs);});
      const result=await Promise.race([provider.generate(request,controller.signal),deadline]);
      if (!matches(result.data,request.schema)) throw new AIError('AI_OUTPUT');
      return {provider:config.provider,model:config.provider==='mock'?null:config.model,...result};
    } catch(error) { if (error instanceof AIError) throw error; throw new AIError('AI_PROVIDER'); }
    finally { clearTimeout(timer); release(); }
  }
  return {generate,usageSnapshot:usage.snapshot};
}
let singleton,runtimeUsage;
function getRuntimeUsage(){return runtimeUsage??=createUsageController(loadAIConfig());}
function getAIService() { return singleton ??= createAIService({usage:getRuntimeUsage()}); }
module.exports = {createAIService,getAIService,getRuntimeUsage};
