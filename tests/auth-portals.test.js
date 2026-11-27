'use strict';
const assert=require('node:assert/strict');
const Module=require('node:module');
const originalLoad=Module._load;
let account=null, comparisons=0, signed=0;
// Stub only dependencies of the real auth service. No database, JWT or bcrypt operations.
Module._load=function(name,parent,isMain){
 if(parent?.filename.endsWith('/services/auth.service.js') || parent?.filename.endsWith('\\services\\auth.service.js')){
  if(name==='bcryptjs')return {compare:async(p,h)=>{comparisons++;return p==='ValidTestPassword'&&h==='fixture';}};
  if(name==='jsonwebtoken')return {sign:()=>{signed++;return 'mock-token';}};
  if(name==='../config/auth.config')return {jwtSecret:'test-only',jwtExpiresIn:'24h'};
  if(name==='../models/user.model')return {findByUsername:async()=>account};
  if(['../models/school.model','../models/roster.model'].includes(name))return {};
 }
 return originalLoad.call(this,name,parent,isMain);
};
let login;try{({login}=require('../src/services/auth.service'));}finally{Module._load=originalLoad;}
(async()=>{
 for(const role of ['student','teacher']){
  account={user_id:'1',school_id:'2',username:'test',full_name:'synthetic',role,status:'active',password_hash:'fixture'};
  const credentials={username:'test',password:'ValidTestPassword'};
  assert.equal((await login({...credentials,role})).profile.role,role);
  const n=signed;assert.equal(await login({...credentials,role:role==='student'?'teacher':'student'}),null);assert.equal(signed,n);
  assert.equal((await login(credentials)).profile.role,role); // Legacy API clients.
  assert.equal(await login({...credentials,password:'wrong',role}),null);
  assert.equal(await login({...credentials,role:'invalid'}),null);
  console.log('PASS role portal service: '+role);
 }
 assert.equal(comparisons,10);assert.equal(signed,4);
})().catch(e=>{console.error(e);process.exitCode=1;});
