'use strict';
// No drops, no overwrite, no real-data copying. Run against a local MariaDB server.
const fs=require('node:fs/promises'),path=require('node:path');
const {TEST_DB,localTestingEnabled}=require('../src/services/ai/ai-local-access.service');
async function main(){
 const args=process.argv.slice(2);
 const copy=args.length===1&&args[0]==='--copy-synthetic-existing';
 if(args.length&&!copy)throw Error('Use setup:local with no args, or --copy-synthetic-existing only after verifying ALL source data is synthetic.');
 require('dotenv').config({quiet:true});
 if(!localTestingEnabled())throw Error('Set NODE_ENV=development, DB_NAME='+TEST_DB+', local DB_HOST, AI_ACCESS_MODE=local_testing and AI_TEST_DATA_ONLY=true in .env first.');
 const mysql=require('mysql2/promise');
 const conn=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),user:process.env.DB_USER,password:process.env.DB_PASSWORD,charset:'utf8mb4',multipleStatements:true});
 try{
  const [existing]=await conn.execute('SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME=?',[TEST_DB]);
  if(existing.length)throw Error('Database already exists; no changes made. Use the existing synthetic database, or have an administrator review it.');
  // Optional explicit clone of the original LOCAL database; no external transfer.
  const source='taiz_education_mvp',order=['schools','school_classes','subjects','school_roster','users','courses','lessons','lesson_files','exercises','exercise_questions'];
  const quote=x=>'`'+x+'`';
  if(copy){const [rows]=await conn.execute('SELECT TABLE_NAME,ENGINE FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=?',[source]);if(rows.length!==10||!order.every(t=>rows.some(r=>r.TABLE_NAME===t&&r.ENGINE==='InnoDB')))throw Error('Original schema differs; no database created.');}
  const schema=await fs.readFile(path.join(__dirname,'schema.sql'),'utf8'),seed=await fs.readFile(path.join(__dirname,'seed-demo.sql'),'utf8');
  await conn.query('CREATE DATABASE `'+TEST_DB+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await conn.query('USE `'+TEST_DB+'`');
  await conn.query(schema);
  await conn.beginTransaction();try{
    if(copy){for(const table of order){const t=quote(table);const [from]=await conn.query('SHOW COLUMNS FROM '+quote(source)+'.'+t);const [to]=await conn.query('SHOW COLUMNS FROM '+t);if(JSON.stringify(from.map(r=>r.Field))!==JSON.stringify(to.map(r=>r.Field)))throw Error('Column mismatch: '+table);const cols=to.map(r=>quote(r.Field)).join(',');await conn.query('INSERT INTO '+t+' ('+cols+') SELECT '+cols+' FROM '+quote(source)+'.'+t);}}
    else await conn.query(seed);
    await conn.commit();
  }catch(e){await conn.rollback();throw e;}
  const [tables]=await conn.query('SHOW TABLES');if(tables.length!==10)throw Error('Expected 10 tables.');
  console.log('LOCAL TEST DATABASE READY: '+TEST_DB+(copy?' (local copy of operator-confirmed synthetic records; copy only synthetic lesson attachments into the new project separately).':' (10 tables, synthetic school rosters; register accounts in UI).'));
 }finally{await conn.end();}
}
main().catch(e=>{console.error('SETUP FAILED: '+(e.code||e.message)+'. No existing database is deleted; inspect any partially created test schema before retrying.');process.exitCode=1;});
