'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {context,digest,buildEditedReview,validateApproved,checkCandidate}=require('../demo/generate-remediation');
const {createIntegrationService}=require('../src/services/ai/ai-integration.service');
const {createAttemptStore}=require('../src/services/ai/ai-attempt.service');
const {loadAIConfig}=require('../src/config/ai.config');
async function main(){
  const filename=path.join(__dirname,'../demo/candidate-remediation.json');
  const bytes=fs.readFileSync(filename),c=JSON.parse(bytes.toString('utf8'));
  const original=structuredClone(c);const native=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Network forbidden');};
  try{
    await checkCandidate(c);const reviewed=await buildEditedReview(c);assert.deepEqual(c,original);assert.notEqual(digest(reviewed.corrected_response),digest(c.response));assert.deepEqual(reviewed.candidate,c);assert.deepEqual(fs.readFileSync(filename),bytes);
    console.log('PASS REVIEW T01: exact original candidate preserved; separately validated correction');
    await assert.rejects(buildEditedReview({...c,generated_at:'2026-11-27T10:00:00.000Z'}));
    await assert.rejects(validateApproved({status:'approved',approved_at:reviewed.approved_at,candidate_digest:digest(c),candidate:c}));
    const changed=structuredClone(reviewed);changed.corrected_response.learning.example='نص مختلف';changed.corrected_response_digest=digest(changed.corrected_response);await assert.rejects(validateApproved(changed));
    const changedSource=structuredClone(reviewed);changedSource.candidate.usage.inputTokens++;changedSource.candidate_digest=digest(changedSource.candidate);await assert.rejects(validateApproved(changedSource));
    console.log('PASS REVIEW T02: rejected original, wrong candidate and changed correction blocked');
    const ready=await validateApproved(reviewed);assert.equal(ready.review_mode,'human_edited');assert.deepEqual(ready.response,reviewed.corrected_response);assert.deepEqual(ready.candidate,original);assert.notDeepEqual(ready.response,ready.candidate.response);
    console.log('PASS REVIEW T03: provenance and corrected replay remain separate');
    const ctx=context(),cfg=loadAIConfig({AI_ENABLED:'true',AI_PROVIDER:'mock'}),u={role:'student',user_id:'1',school_id:'2',class_id:'3',grade_name:ctx.grade_name};
    const svc=createIntegrationService({config:cfg,store:createAttemptStore({secret:'ab'.repeat(32)}),contextBuilder:async()=>ctx,mockFixture:ready.response});
    const a=svc.issueAttempt(u,'4','a'.repeat(64),[{question_id:'5',is_correct:false,selected_answer:ctx.selected_answer.id}]);
    const b={attempt_token:a.token,question_id:'5'},r=await svc.remediate(u,'4',b);assert.equal(r.status,'ok');assert.equal(r.simulated,true);assert.deepEqual(r.learning,ready.response.learning);assert.equal(r.remedial_question.question_text,ready.response.remedial_question.question_text);assert.ok(!JSON.stringify(r).includes('correct_answer'));
    const g=await svc.reassess(u,'4',{...b,remediation_id:r.remediation_id,selected_answer:'B'});assert.equal(g.is_correct,true);assert.equal(g.explanation,ready.response.remedial_question.explanation);assert.deepEqual(fs.readFileSync(filename),bytes);
    console.log('PASS REVIEW T04: corrected response replay, protected key and server reassessment without network');
    console.log('HUMAN REVIEW RESULT: 4/4 PASS. No external API calls.');
  }finally{globalThis.fetch=native;}
}
main().catch(e=>{console.error('HUMAN REVIEW TEST FAILED:',e.code||e.message);process.exitCode=1;});
