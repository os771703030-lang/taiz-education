'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const projectRequire=require('node:module').createRequire(path.resolve('package.json'));
const {loadAIConfig}=projectRequire('./src/config/ai.config');
const {createAIService}=projectRequire('./src/services/ai/ai-provider.service');
const {createUsageController}=projectRequire('./src/services/ai/ai-usage.service');
const schema={type:'object',properties:{message:{type:'string'}},required:['message'],additionalProperties:false};
const request={userId:'synthetic-adult-test',systemPrompt:'Return JSON matching the schema. This is an adult developer connectivity test.',prompt:'أعد رسالة قصيرة بالعربية تؤكد نجاح الاختبار التقني فقط.',schemaName:'connection_test',schema};
const env={AI_ENABLED:'true',AI_PROVIDER:'groq',GROQ_API_KEY:'synthetic-key',AI_TIMEOUT_MS:'1000'};
const cfg=(overrides={})=>loadAIConfig({...env,...overrides});
const response=(data={message:'اتصال تجريبي'},finish='stop')=>new Response(JSON.stringify({choices:[{finish_reason:finish,message:{content:JSON.stringify(data),reasoning:'not returned'}}],usage:{prompt_tokens:20,completion_tokens:10,total_tokens:30}}),{status:200});
const code=(c)=>e=>e.code===c;
let passed=0;
function pass(label){console.log(`PASS AI ${++passed}/13: ${label}`);}
async function offline(){
  const defaults=loadAIConfig({}); assert.equal(defaults.enabled,false);assert.equal(defaults.provider,'mock');assert.equal(defaults.maxPerUser,5);assert.equal(defaults.maxPerDay,50);assert.equal(defaults.maxOutputTokens,1200);
  for(const invalid of [{AI_ENABLED:'yes'},{AI_PROVIDER:'other'},{AI_TIMEOUT_MS:'0'},{AI_MAX_REQUESTS_PER_DAY:'1.5'},{AI_MAX_CONCURRENT_REQUESTS:'NaN'},{AI_ENABLED:'true',AI_PROVIDER:'groq'},{GROQ_MODEL:'wrong'}])assert.throws(()=>loadAIConfig(invalid),code('AI_CONFIG'));
  assert.ok(!JSON.stringify(cfg()).includes('synthetic-key'));pass('strict configuration and secret redaction');
  let calls=0;const forbidden=async()=>{calls++;throw Error('network forbidden');};
  const disabled=createAIService({config:loadAIConfig({}),fetchImpl:forbidden});await assert.rejects(disabled.generate(request),code('AI_DISABLED'));assert.equal(calls,0);assert.equal(disabled.usageSnapshot().total,0);pass('disabled service performs no request');
  const m=createAIService({config:cfg({AI_PROVIDER:'mock'}),fetchImpl:forbidden});const simulated=await m.generate(request);assert.equal(simulated.simulated,true);assert.equal(simulated.provider,'mock');assert.equal(calls,0);assert.equal(simulated.usage,null);pass('mock is explicit and completely offline');
  await assert.rejects(m.generate({...request,systemPrompt:''}),code('AI_INPUT'));await assert.rejects(m.generate({...request,schema:{type:'object',properties:{},required:[],additionalProperties:true}}),code('AI_INPUT'));await assert.rejects(m.generate({...request,prompt:'x'.repeat(13000)}),code('AI_INPUT'));await assert.rejects(m.generate({...request,userId:'bad id'}),code('AI_INPUT'));assert.equal(m.usageSnapshot().total,1);pass('invalid prompts, schema, ID and input size rejected before quota');
  let sent;const g=createAIService({config:cfg(),fetchImpl:async(url,options)=>{sent={url,options};return response();}});const actual=await g.generate(request);const body=JSON.parse(sent.options.body);assert.equal(sent.url,'https://api.groq.com/openai/v1/chat/completions');assert.equal(sent.options.headers.Authorization,'Bearer synthetic-key');assert.equal(sent.options.redirect,'error');assert.equal(body.model,'openai/gpt-oss-120b');assert.equal(body.max_completion_tokens,1200);assert.equal(body.response_format.json_schema.strict,true);assert.equal(body.stream,false);assert.equal(body.reasoning_effort,'low');assert.ok(!sent.options.body.includes(request.userId));assert.ok(!sent.options.body.includes('synthetic-key'));assert.equal(actual.simulated,false);assert.deepEqual(actual.usage,{inputTokens:20,outputTokens:10,totalTokens:30});assert.ok(!JSON.stringify(actual).includes('not returned'));pass('Groq request, strict structured output, usage and privacy');
  const per=createAIService({config:cfg({AI_PROVIDER:'mock',AI_MAX_REQUESTS_PER_USER_DAY:'2',AI_MAX_REQUESTS_PER_DAY:'5'})});await per.generate(request);await per.generate(request);await assert.rejects(per.generate(request),code('AI_USER_LIMIT'));await per.generate({...request,userId:'other'});assert.equal(per.usageSnapshot().total,3);pass('per-user daily quota');
  const global=createAIService({config:cfg({AI_PROVIDER:'mock',AI_MAX_REQUESTS_PER_DAY:'2'})});await global.generate(request);await global.generate({...request,userId:'other'});await assert.rejects(global.generate({...request,userId:'third'}),code('AI_DAILY_LIMIT'));pass('global daily quota');
  let current=Date.parse('2026-11-27T23:59:59Z');const usage=createUsageController(cfg({AI_MAX_REQUESTS_PER_DAY:'1'}),()=>current);const release=usage.reserve('a');current+=2000;assert.equal(usage.snapshot().total,0);assert.equal(usage.snapshot().active,1);assert.throws(()=>usage.reserve('a'),code('AI_BUSY'));release();release();usage.reserve('a')();assert.equal(usage.snapshot().active,0);pass('UTC reset and active reservation across midnight');
  let resolve;const pending=new Promise(r=>resolve=r);const concurrent=createAIService({config:cfg(),fetchImpl:()=>pending});const first=concurrent.generate(request);await assert.rejects(concurrent.generate({...request,userId:'other'}),code('AI_BUSY'));resolve(response());await first;assert.equal(concurrent.usageSnapshot().active,0);assert.equal(concurrent.usageSnapshot().total,1);pass('concurrent request protection');
  let aborted=false;const timeout=createAIService({config:cfg({AI_TIMEOUT_MS:'100'}),fetchImpl:(_u,o)=>new Promise((_r,reject)=>o.signal.addEventListener('abort',()=>{aborted=true;reject(Error('aborted'));},{once:true}))});await assert.rejects(timeout.generate(request),code('AI_TIMEOUT'));assert.ok(aborted);assert.equal(timeout.usageSnapshot().active,0);assert.equal(timeout.usageSnapshot().total,1);pass('timeout abort, no retry and reservation released');
  for(const [status,expected] of [[401,'AI_AUTH'],[403,'AI_AUTH'],[429,'AI_RATE_LIMIT'],[500,'AI_PROVIDER']]){let n=0;const s=createAIService({config:cfg(),fetchImpl:async()=>{n++;return new Response('SECRET raw provider error',{status});}});await assert.rejects(s.generate(request),e=>e.code===expected&&!e.message.includes('SECRET'));assert.equal(n,1);assert.equal(s.usageSnapshot().active,0);assert.equal(s.usageSnapshot().total,1);}
  const network=createAIService({config:cfg(),fetchImpl:async()=>{throw Error('SECRET');}});await assert.rejects(network.generate(request),e=>e.code==='AI_PROVIDER'&&!e.message.includes('SECRET'));pass('HTTP and network error sanitization; no automatic retries');
  for(const factory of [()=>response({message:12}),()=>response({message:'ok',extra:1}),()=>response({message:'ok'},'length'),()=>new Response('not JSON'),()=>new Response('x'.repeat(270000)),()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:'not JSON'}}]}))]){const s=createAIService({config:cfg(),fetchImpl:async()=>factory()});await assert.rejects(s.generate(request),code('AI_OUTPUT'));assert.equal(s.usageSnapshot().active,0);}
  await assert.rejects(m.generate({...request,mockData:{message:3}}),code('AI_OUTPUT'));pass('malformed, truncated, oversized and schema-invalid outputs fail closed');
  let attempts=0;const retry=createAIService({config:cfg(),fetchImpl:async()=>{if(++attempts===1)throw Error('network');return response();}});await assert.rejects(retry.generate(request),code('AI_PROVIDER'));await retry.generate(request);assert.equal(attempts,2);assert.equal(retry.usageSnapshot().total,2);assert.equal(retry.usageSnapshot().active,0);pass('explicit retry after failure, with attempted requests counted');
  assert.equal(passed,13);console.log('AI OFFLINE RESULT: 13/13 PASS. No network calls or API credits used.');
}
async function live(){
  projectRequire('dotenv').config({path:path.resolve('.env'),quiet:true});
  const config=loadAIConfig();if(!config.enabled||config.provider!=='groq')throw Error('Set AI_ENABLED=true and AI_PROVIDER=groq in .env for the optional live test.');
  if(process.env.NODE_ENV!=='development')throw Error('Live test is restricted to development mode.');
  const service=createAIService({config});const result=await service.generate(request);
  assert.equal(result.simulated,false);assert.ok(result.data.message.trim());
  // No prompt, raw provider response, credentials or account information in logs.
  console.log('LIVE GROQ RESULT: PASS (one synthetic adult developer request).');console.log('MODEL: '+result.model);console.log('USAGE: '+JSON.stringify(result.usage));console.log('Connectivity and schema only; not an educational-quality or child-safety test.');
}
(async()=>{if(process.argv[2]==='--live')await live();else if(process.argv.length===2)await offline();else throw Error('Use no arguments for offline tests or --live for a single optional external call.');})().catch(e=>{console.error('AI test failed: '+(e.code||e.message));process.exitCode=1;});
