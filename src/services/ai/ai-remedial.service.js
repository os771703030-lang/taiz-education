'use strict';
const {AIError}=require('../../utils/ai-error');
const {getAnalysisService}=require('./ai-analysis.service');
const ids=['A','B','C','D'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const bad=()=>{throw new AIError('AI_OUTPUT');};
function text(v){if(typeof v!=='string'||!v.trim())bad();return v.trim();}
function metadataOf(m){
  if(!object(m)||!['mock','groq'].includes(m.provider)||m.simulated!==(m.provider==='mock')||m.model!==(m.simulated?null:'openai/gpt-oss-120b'))bad();
  let usage=null;
  if(object(m.usage)&&['inputTokens','outputTokens','totalTokens'].every(k=>Number.isSafeInteger(m.usage[k])&&m.usage[k]>=0)){
    usage={inputTokens:m.usage.inputTokens,outputTokens:m.usage.outputTokens,totalTokens:m.usage.totalTokens};
  }
  return {provider:m.provider,model:m.model,simulated:m.simulated,usage};
}
// Internal result only. Controllers must project publicData explicitly, never
// serialize this envelope. Attempt binding and storage are later steps.
function extractRemedial(result){
  if(!object(result)||!['ok','insufficient_context'].includes(result.status))bad();
  const metadata=metadataOf(result.metadata);
  if(result.status==='insufficient_context')return {status:result.status,publicData:null,privateGrading:null,metadata};
  const raw=result.internalResponse;
  if(!object(raw)||raw.status!=='ok'||!object(result.analysis)||!object(raw.analysis)||!object(raw.learning)||!object(raw.remedial_question))bad();
  const analysis={possible_reason:text(result.analysis.possible_reason),target_concept:text(result.analysis.target_concept)};
  if(analysis.possible_reason!==text(raw.analysis.possible_reason)||analysis.target_concept!==text(raw.analysis.target_concept))bad();
  const learning={explanation:text(raw.learning.explanation),example:text(raw.learning.example)};
  const q=raw.remedial_question;
  if(q.question_type!=='multiple_choice'||!Array.isArray(q.options)||q.options.length!==4)bad();
  const options=q.options.map(o=>{if(!object(o)||!ids.includes(o.id))bad();return {id:o.id,text:text(o.text)};});
  const normalize=s=>s.normalize('NFKC').replace(/\s+/gu,' ').trim().toLowerCase();
  if(new Set(options.map(o=>o.id)).size!==4||new Set(options.map(o=>normalize(o.text))).size!==4||!options.every(o=>normalize(o.text)))bad();
  if(!options.some(o=>o.id===q.correct_answer))bad();
  const remedial_question={question_text:text(q.question_text),question_type:'multiple_choice',options,hint:text(q.hint)};
  const privateGrading={correct_answer:q.correct_answer,explanation:text(q.explanation)};
  // These structural checks cannot prove that the answer is scientifically true
  // or that public free text does not reveal it. Step 7.6 checks quality/safety.
  return {status:'ok',publicData:{analysis,learning,remedial_question},privateGrading,metadata};
}
function defaultAnalyze(user,input){return getAnalysisService().analyze(user,input);}
function createRemedialService({analyze=defaultAnalyze}={}){
  async function remediate(user,input){return extractRemedial(await analyze(user,input));}
  return {remediate};
}
let singleton;
function getRemedialService(){return singleton??=createRemedialService();}
module.exports={extractRemedial,createRemedialService,getRemedialService};
