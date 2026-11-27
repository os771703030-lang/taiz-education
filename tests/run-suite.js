'use strict';
const {spawnSync}=require('node:child_process');const path=require('node:path');
const root=path.resolve(__dirname,'..');
const integration=process.argv[2]==='--integration';
if(process.argv.length>(integration?3:2))throw Error('Use npm test or npm run test:integration');
const env={...process.env,AI_ENABLED:'false',AI_PROVIDER:'mock',GROQ_API_KEY:'',AI_ACCESS_MODE:'',AI_LIVE_TEST_ENABLED:'false',AI_TEACHER_TEST_ENABLED:'false'};
if(integration){require('dotenv').config({quiet:true});if(process.env.DB_NAME!=='taiz_education_ai_test'||process.env.NODE_ENV!=='development'||process.env.AI_TEST_DATA_ONLY!=='true'||!['127.0.0.1','localhost','::1'].includes(process.env.DB_HOST))throw Error('Integration suite requires the dedicated local synthetic database.');Object.assign(env,{DB_NAME:process.env.DB_NAME,DB_HOST:process.env.DB_HOST,DB_PORT:process.env.DB_PORT,DB_USER:process.env.DB_USER,DB_PASSWORD:process.env.DB_PASSWORD||'',NODE_ENV:'development',JWT_SECRET:process.env.JWT_SECRET,JWT_EXPIRES_IN:'24h'});}
else Object.assign(env,{JWT_SECRET:'ab'.repeat(32),JWT_EXPIRES_IN:'24h',NODE_ENV:'development',DB_HOST:'127.0.0.1',DB_NAME:'taiz_education_ai_test'});
const unitTests=[['ai-provider'],['ai-context-prompt','--unit'],['ai-analysis'],['ai-remedial'],['ai-validation'],['ai-integration','--unit'],['ai-student-ui'],['ai-reassessment','--unit'],['ai-end-to-end','--unit'],['ai-human-review'],['ai-live-integration'],['ai-teacher','--unit'],['ai-general-local'],['student-progress'],['modern-ui'],['auth-portals']];
const dbTests=[['auth.integration'],['teacher.integration'],['student-teacher.integration','--regression'],['ai-context-prompt'],['ai-integration'],['ai-reassessment'],['ai-end-to-end'],['ai-teacher']];
const tasks=(integration?dbTests:unitTests).map(([name,arg])=>[name.includes('.integration')?name+'.test.js':name+'.test.js',...(arg?[arg]:[])]);
let passed=0;for(const [file,...args] of tasks){console.log('\n=== '+file+' '+args.join(' ')+' ===');const r=spawnSync(process.execPath,[path.join(__dirname,file),...args],{cwd:root,env,stdio:'inherit',timeout:180000});if(r.status!==0){console.error('FAILED: '+file);process.exitCode=1;}else passed++;}
console.log('SUITE RESULT: '+passed+'/'+tasks.length+' test files passed. No live Groq requests.');
