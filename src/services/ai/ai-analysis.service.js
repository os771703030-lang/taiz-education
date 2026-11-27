'use strict';
const {loadAIConfig}=require('../../config/ai.config');
const {AIError}=require('../../utils/ai-error');
const {buildPrompt}=require('./ai-prompt.service');
const {getAIService}=require('./ai-provider.service');
const {assertSafeInput,validateEducationalResponse}=require('./ai-validation.service');
// Only internal callers. The authenticated user and request must come from the
// application, not directly from an untrusted route. Step 7.7 binds attempts.
function defaultContext(user,input){return require('./ai-context.service').buildContext(user,input);}
function defaultGenerate(request){return getAIService().generate(request);}
function insufficientFixture(){return {status:'insufficient_context',analysis:{possible_reason:'',target_concept:''},learning:{explanation:'',example:''},remedial_question:{question_text:'',question_type:'multiple_choice',options:[],correct_answer:'',hint:'',explanation:''}};}
function usageOf(raw){
  if(!raw||!['inputTokens','outputTokens','totalTokens'].every(k=>Number.isSafeInteger(raw[k])&&raw[k]>=0))return null;
  return {inputTokens:raw.inputTokens,outputTokens:raw.outputTokens,totalTokens:raw.totalTokens};
}
function createAnalysisService({contextBuilder=defaultContext,generate=defaultGenerate,config=loadAIConfig(),mockFixture}={}){
  async function analyze(user,input){
    if(!config.enabled)throw new AIError('AI_DISABLED');
    const context=await contextBuilder(user,input);
    const request=buildPrompt(context,user.user_id,{config});
    assertSafeInput(context,{config});
    // Fixtures can only be supplied by an internal test factory, never by input.
    // A default Mock does not invent a personalized diagnosis.
    if(config.provider==='mock')request.mockData=mockFixture===undefined?insufficientFixture():structuredClone(mockFixture);
    const result=await generate(request);
    const bad=()=>{throw new AIError('AI_OUTPUT');};
    if(!result||result.provider!==config.provider||result.simulated!==(config.provider==='mock')||result.model!==(config.provider==='mock'?null:config.model))bad();
    const data=result.data;
    if(!data||!['ok','insufficient_context'].includes(data.status))bad();
    validateEducationalResponse(context,data,{config});
    const metadata={provider:result.provider,model:result.model,simulated:result.simulated,usage:usageOf(result.usage)};
    // Never pass through arbitrary text from an unsuccessful generation.
    if(data.status==='insufficient_context')return {status:data.status,analysis:null,metadata,internalResponse:null};
    const {possible_reason,target_concept}=data.analysis||{};
    if(typeof possible_reason!=='string'||!possible_reason.trim()||typeof target_concept!=='string'||!target_concept.trim())bad();
    // Transport and heuristic checks passed; scientific and human safety review
    // remain necessary. The raw response contains the answer key: INTERNAL ONLY.
    const analysis={possible_reason:possible_reason.trim(),target_concept:target_concept.trim()};
    return {status:'ok',analysis,metadata,internalResponse:data};
  }
  return {analyze};
}
let singleton;
function getAnalysisService(){return singleton??=createAnalysisService();}
module.exports={createAnalysisService,getAnalysisService};
