'use strict';
const {createHash,randomBytes}=require('node:crypto');
const {loadAIConfig}=require('../../config/ai.config');
const {AIError}=require('../../utils/ai-error');
const {createAttemptStore,AttemptError}=require('./ai-attempt.service');
const {createAIService,getRuntimeUsage}=require('./ai-provider.service');
const {createAnalysisService}=require('./ai-analysis.service');
const {createRemedialService}=require('./ai-remedial.service');
const {assertSafeInput}=require('./ai-validation.service');
function defaultContext(user,input){return require('./ai-context.service').buildContext(user,input);}
function fingerprint(context){return createHash('sha256').update(JSON.stringify(context)).digest('hex');}
// Mock remains the default. Live mode requires explicit local synthetic scope.
const {createLiveScope}=require('./ai-live-scope.service');
function createIntegrationService({config=loadAIConfig(),store=createAttemptStore(),contextBuilder=defaultContext,mockFixture,env=process.env,fetchImpl=globalThis.fetch,usage}={}){
  const live=config.enabled&&config.provider==='groq'?createLiveScope(env):null;
  const allowed=config.enabled&&(config.provider==='mock'||!!live);
  const provider=allowed?createAIService({config,usage,fetchImpl:live?fetchImpl:async()=>{throw new AIError('AI_PROVIDER');}}):null;
  function issueAttempt(user,exerciseId,exerciseVersion,results){
    if(!allowed)return null;
    if(live&&!live.general&&(!live.allows(user,exerciseId)||!Array.isArray(results)||results.length!==1||results[0]?.question_id!==live.question||results[0]?.selected_answer!==live.selected||results[0]?.is_correct!==false))return null;
    return store.issue(user,exerciseId,exerciseVersion,results);
  }
  function publicResult(entry,cached){
    const r=entry.result;
    if(r.status==='insufficient_context')return {status:r.status,cached,simulated:r.metadata.simulated};
    // Explicit projection. Never spread the full internal result or grading key.
    const p=r.publicData,q=p.remedial_question;
    return {status:'ok',remediation_id:entry.remediation_id,cached,simulated:r.metadata.simulated,
      analysis:{possible_reason:p.analysis.possible_reason,target_concept:p.analysis.target_concept},
      learning:{explanation:p.learning.explanation,example:p.learning.example},
      remedial_question:{question_text:q.question_text,question_type:q.question_type,options:q.options.map(o=>({id:o.id,text:o.text})),hint:q.hint}};
  }
  async function remediate(user,exerciseId,{attempt_token,question_id}){
    if(!config.enabled)throw new AIError('AI_DISABLED');
    if(!allowed)throw new AttemptError('AI_EXTERNAL_BLOCKED');
    if(live)live.check(user,exerciseId,question_id);
    const record=store.resolve(user,exerciseId,attempt_token,question_id);
    if(record.busy.has(question_id))throw new AttemptError('ATTEMPT_BUSY');
    record.busy.add(question_id); // synchronous reservation, before the first await
    const input={exercise_id:record.exercise_id,question_id,selected_answer:record.wrong_answers.get(question_id),exercise_version:record.exercise_version};
    async function readCurrent(){const ctx=await contextBuilder(user,input);store.assertActive(record);assertSafeInput(ctx,{config});return live?live.checkContext(ctx):ctx;}
    try{
      const ctx=await readCurrent(),hash=fingerprint(ctx),prior=record.cache.get(question_id);
      if(prior?.fingerprint===hash)return publicResult(prior,true);
      record.cache.delete(question_id);
      const analysis=createAnalysisService({config,contextBuilder:async()=>ctx,generate:provider.generate,mockFixture});
      const result=await createRemedialService({analyze:analysis.analyze}).remediate(user,input);
      // Check publication, version and context again before publishing/caching.
      if(fingerprint(await readCurrent())!==hash)throw new AttemptError('ATTEMPT_CHANGED');
      if(result.metadata.simulated!==(config.provider==='mock')||result.metadata.provider!==config.provider)throw new AIError('AI_OUTPUT');
      const entry={fingerprint:hash,result,remediation_id:result.status==='ok'?randomBytes(32).toString('hex'):null};
      record.cache.set(question_id,entry);
      return publicResult(entry,false);
    }catch(error){
      // Never serve a failed revalidation. Preserve a finalized grade only on
      // transient failures so a later valid replay can still recover it.
      if(!record.cache.get(question_id)?.reassessment||[400,403,404,409,410].includes(error?.status))record.cache.delete(question_id);
      throw error;
    }finally{record.busy.delete(question_id);}
  }
  async function reassess(user,exerciseId,body){
    if(!config.enabled)throw new AIError('AI_DISABLED');
    if(!allowed)throw new AttemptError('AI_EXTERNAL_BLOCKED');
    const {attempt_token,question_id,remediation_id,selected_answer}=body||{};
    if(!body||Object.keys(body).length!==4||typeof remediation_id!=='string'||! /^[a-f0-9]{64}$/.test(remediation_id)||typeof selected_answer!=='string'||! /^[A-D]$/.test(selected_answer))throw new AttemptError('REMEDIATION_INVALID');
    if(live)live.check(user,exerciseId,question_id);
    const record=store.resolve(user,exerciseId,attempt_token,question_id);
    if(record.busy.has(question_id))throw new AttemptError('ATTEMPT_BUSY');
    record.busy.add(question_id);
    try{
      const entry=record.cache.get(question_id);
      if(!entry||entry.remediation_id!==remediation_id||entry.result.status!=='ok')throw new AttemptError('REMEDIATION_CHANGED');
      const input={exercise_id:record.exercise_id,question_id,selected_answer:record.wrong_answers.get(question_id),exercise_version:record.exercise_version};
      // Revalidate even when replaying an already graded answer. No provider call.
      try{
        const ctx=await contextBuilder(user,input);store.assertActive(record);assertSafeInput(ctx,{config});
        if(fingerprint(live?live.checkContext(ctx):ctx)!==entry.fingerprint)throw new AttemptError('ATTEMPT_CHANGED');
      }catch(e){if([400,403,404,409,410].includes(e?.status))record.cache.delete(question_id);throw e;}
      return store.finalize(record,question_id,entry,selected_answer);
    }finally{record.busy.delete(question_id);}
  }
  return {issueAttempt,remediate,reassess};
}
let singleton;
function getIntegrationService(){return singleton??=createIntegrationService({usage:getRuntimeUsage()});}
module.exports={createIntegrationService,getIntegrationService};
