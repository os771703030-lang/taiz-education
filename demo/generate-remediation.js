'use strict';
// Adult developer CLI only. No student data, DB access or web endpoint.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {isDeepStrictEqual}=require('node:util');
const {loadAIConfig}=require('../src/config/ai.config');
const {buildPrompt}=require('../src/services/ai/ai-prompt.service');
const {createAIService}=require('../src/services/ai/ai-provider.service');
const {createAnalysisService}=require('../src/services/ai/ai-analysis.service');
const {assertSafeInput,validateEducationalResponse}=require('../src/services/ai/ai-validation.service');
const contextPath=path.join(__dirname,'educational-context.json'),candidatePath=path.join(__dirname,'candidate-remediation.json'),reviewedPath=path.join(__dirname,'reviewed-remediation.json');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const contextHash='2754394deab54caa824ed4eb883d5aa3063f71f3f8e2163aee21e3a682d7bd7a';
function context(){const c=JSON.parse(fs.readFileSync(contextPath,'utf8'));if(digest(c)!==contextHash)throw Error('Synthetic context differs from approved fixture.');return c;}
const reviewPath=path.join(__dirname,'human-review.json');
const rejectedDigests=new Set(['3d22c28a01bab11e4ae8ed7a79b3529f987632e9bafc8675aee29c6e94926bf2','33eec21635386a155516ddc01e491eb1db919782a0a9dc634e52144d5370426b']);
const mockConfig=()=>loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'});
function promptHash(c=context()){return digest(buildPrompt(c,'1',{config:mockConfig()}));}
function readJson(file){if(fs.statSync(file).size>100000)throw Error('Demo file too large.');return JSON.parse(fs.readFileSync(file,'utf8'));}
function writeJson(file,v){const tmp=file+'.'+process.pid+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});fs.renameSync(tmp,file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
async function checkCandidate(c){
  const ctx=context();
  if(!c||c.source!=='groq' || c.model!=='openai/gpt-oss-120b'||c.simulated!==false||c.context_hash!==contextHash||c.prompt_hash!==promptHash(ctx)||c.response?.status!=='ok'||typeof c.generated_at!=='string'||!Number.isFinite(Date.parse(c.generated_at)))throw Error('Candidate missing or incompatible.');
  if(!c.usage||!['inputTokens','outputTokens','totalTokens'].every(k=>Number.isSafeInteger(c.usage[k])&&c.usage[k]>=0))throw Error('Provider usage missing.');
  const cfg=mockConfig(),provider=createAIService({config:cfg,fetchImpl:async()=>{throw Error('Network forbidden');}});
  const result=await createAnalysisService({config:cfg,contextBuilder:async()=>ctx,generate:provider.generate,mockFixture:c.response}).analyze({user_id:'1'},{});
  if(result.status!=='ok'||!isDeepStrictEqual(result.internalResponse,c.response))throw Error('Invalid candidate.');
  return c;
}
function reviewPlan(){const plan=readJson(reviewPath);if(digest(plan)!=='7f8d00a10358f64322b9f92f30ac439f73b72c79b2b497927acb7fb671582f91')throw Error('Reviewed correction plan has changed.');return plan;}
async function buildEditedReview(c){
  const plan=reviewPlan();
  if(digest(c)!==plan.candidate_digest)throw Error('Candidate differs from the reviewed second Groq response. Actual digest: '+digest(c));
  await checkCandidate(c);
  // Validate corrected text separately, never change original response or its provider metadata.
  await checkCandidate({...c,response:plan.response});
  return {status:'approved',review_mode:'human_edited',approved_at:new Date().toISOString(),candidate_digest:digest(c),candidate:c,review_plan_digest:digest(plan),corrected_response_digest:digest(plan.response),corrected_response:plan.response,review_notes:plan.review_notes};
}
async function validateApproved(file){
  if(!file||file.status!=='approved'||typeof file.approved_at!=='string'||!Number.isFinite(Date.parse(file.approved_at))||!file.candidate||file.candidate_digest!==digest(file.candidate))throw Error('No reviewed live candidate. Generate and approve first.');
  await checkCandidate(file.candidate);
  if(file.review_mode==='human_edited'){
    const expected=await buildEditedReview(file.candidate);
    if(!isDeepStrictEqual(file,{...expected,approved_at:file.approved_at}))throw Error('Corrected review differs from approved plan.');
    return {candidate:file.candidate,response:file.corrected_response,review_mode:'human_edited'};
  }
  if(file.review_mode!==undefined||rejectedDigests.has(file.candidate_digest))throw Error('Original candidate rejected; approved human-edited review required.');
  return {candidate:file.candidate,response:file.candidate.response,review_mode:'unmodified_reviewed'};
}
async function readApproved(){return validateApproved(readJson(reviewedPath));}
async function main(){
  require('dotenv').config({path:path.join(__dirname,'..','.env'),quiet:true});
  if(process.env.NODE_ENV!=='development')throw Error('Development only.');
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--generate'){
    const ctx=context();
    const config=loadAIConfig({...process.env,AI_ENABLED:'true',AI_PROVIDER:'groq'});
    const req=buildPrompt(ctx,'1',{config});
    if(digest(req)!==promptHash(ctx))throw Error('Prompt differs from full approved context; check input budget.');
    assertSafeInput(ctx,{config});
    const provider=createAIService({config});
    const result=await createAnalysisService({config,contextBuilder:async()=>ctx,generate:provider.generate}).analyze({user_id:'1'},{});
    if(result.status!=='ok'||!result.metadata.usage)throw Error('No usable live result.');
    const candidate={source:'groq',model:result.metadata.model,simulated:false,generated_at:new Date().toISOString(),context_hash:contextHash,prompt_hash:promptHash(ctx),usage:result.metadata.usage,response:result.internalResponse};
    await checkCandidate(candidate);
    writeJson(candidatePath,candidate);
    console.log('LIVE CANDIDATE SAVED: demo/candidate-remediation.json');console.log('REVIEW DIGEST: '+digest(candidate));console.log('Human review required; no automatic approval.');console.log('USAGE:',JSON.stringify(candidate.usage));
  }else if(args.length===2&&args[0]==='--approve'){
    const c=await checkCandidate(readJson(candidatePath));if(args[1]!==digest(c))throw Error('Candidate digest does not match reviewed content.');
    if(rejectedDigests.has(digest(c)))throw Error('Original candidate rejected; use --approve-edited for the reviewed second response.');
    writeJson(reviewedPath,{status:'approved',approved_at:new Date().toISOString(),candidate_digest:digest(c),candidate:c});console.log('REVIEW APPROVED: demo/reviewed-remediation.json');
  }else if(args.length===1&&args[0]==='--approve-edited'){
    const c=readJson(candidatePath),review=await buildEditedReview(c);
    await validateApproved(review);
    writeJson(reviewedPath,review);
    console.log('HUMAN-EDITED REVIEW APPROVED: demo/reviewed-remediation.json');
    console.log('ORIGINAL CANDIDATE DIGEST: '+review.candidate_digest);
    console.log('CORRECTED RESPONSE DIGEST: '+review.corrected_response_digest);
    console.log('Original candidate file unchanged. No external API calls.');
  }else throw Error('Use --generate, --approve <review digest>, or --approve-edited.');
}
if(require.main===module)main().catch(e=>{console.error('Demo generation/review failed:',e.code|| (e instanceof SyntaxError?'INVALID_JSON': e.message));process.exitCode=1;});
module.exports={context,digest,promptHash,checkCandidate,readApproved,buildEditedReview,validateApproved};
