(() => {
  'use strict';
  // No credentials, answer keys, prompts, names or full content are persisted.
  const DB='taiz-local-progress-v1',stores=['lessons','attempts','remedial'];
  const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  const id=v=>typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v)&&BigInt(v)<=18446744073709551615n;
  const count=v=>Number.isSafeInteger(v)&&v>=0;
  const uuid=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
  const time=v=>Number.isSafeInteger(v)&&v>=0;
  const need=ok=>{if(!ok)throw Error('Invalid progress record');};
  let connection=null;
  function open(){
    if(connection)return connection;
    connection=new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB,1);
      let abandoned=false;
      req.onupgradeneeded=()=>{for(const name of stores){const s=req.result.createObjectStore(name,{keyPath:['scope','key']});s.createIndex('scope','scope',{unique:false});}};
      req.onerror=()=>reject(req.error||Error('IndexedDB unavailable'));
      req.onblocked=()=>{abandoned=true;reject(Error('IndexedDB blocked'));};
      req.onsuccess=()=>{const db=req.result;if(abandoned){db.close();return;}db.onversionchange=()=>{db.close();connection=null;};db.onclose=()=>{connection=null;};resolve(db);};
    }).catch(e=>{connection=null;throw e;});
    return connection;
  }
  async function transact(names,mode,work){
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(names,mode);let value;
      tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error||Error('IndexedDB transaction aborted'));
      try{work(tx,v=>{value=v;});}catch(e){try{tx.abort();}catch(_){}reject(e);}
    });
  }
  function validLesson(r){return r&&hex(r.scope)&&id(r.key)&&time(r.opened_at)&&time(r.updated_at)&&(r.manual_version===null||hex(r.manual_version));}
  function validAttempt(r){return r&&hex(r.scope)&&uuid(r.key)&&id(r.lesson_id)&&id(r.exercise_id)&&hex(r.exercise_version)&&count(r.total)&&r.total>0&&count(r.correct)&&count(r.incorrect)&&r.correct+r.incorrect===r.total&&r.percentage===Math.round(r.correct/r.total*100)&&time(r.created_at);}
  function validRemedial(r){return r&&hex(r.scope)&&uuid(r.attempt_id)&&id(r.question_id)&&r.key===r.attempt_id+':'+r.question_id&&typeof r.is_correct==='boolean'&&typeof r.simulated==='boolean'&&time(r.created_at);}
  async function markLesson(scope,lessonId,manualVersion=null){
    need(hex(scope)&&id(lessonId)&&(manualVersion===null||hex(manualVersion)));
    const now=Date.now();
    return transact(['lessons'],'readwrite',tx=>{const s=tx.objectStore('lessons'),r=s.get([scope,lessonId]);r.onsuccess=()=>{const old=validLesson(r.result)?r.result:null;s.put({scope,key:lessonId,opened_at:old?.opened_at??now,updated_at:Math.max(now,old?.updated_at??0),manual_version:manualVersion??old?.manual_version??null});};});
  }
  function attemptRecord(scope,key,training,data,now=Date.now()){
    need(training&&data&&data.lesson_id===training.lesson_id&&data.exercise_id===training.exercise_id);
    const r={scope,key,lesson_id:data.lesson_id,exercise_id:data.exercise_id,exercise_version:training.exercise_version,total:data.total_questions,correct:data.correct_count,incorrect:data.incorrect_count,percentage:data.percentage,created_at:now};need(validAttempt(r));return r;
  }
  async function saveAttempt(r){need(validAttempt(r));const clean={scope:r.scope,key:r.key,lesson_id:r.lesson_id,exercise_id:r.exercise_id,exercise_version:r.exercise_version,total:r.total,correct:r.correct,incorrect:r.incorrect,percentage:r.percentage,created_at:r.created_at};return transact(['attempts'],'readwrite',tx=>{const s=tx.objectStore('attempts'),get=s.get([clean.scope,clean.key]);get.onsuccess=()=>{if(!get.result)s.add(clean);};});}
  async function saveRemedial(scope,attemptId,questionId,d){
    const r={scope,key:attemptId+':'+questionId,attempt_id:attemptId,question_id:questionId,is_correct:d?.is_correct,simulated:d?.simulated,created_at:Date.now()};need(validRemedial(r));
    return transact(['attempts','remedial'],'readwrite',tx=>{const s=tx.objectStore('remedial'),parent=tx.objectStore('attempts').get([scope,attemptId]);parent.onsuccess=()=>{if(!validAttempt(parent.result)||parent.result.incorrect===0){tx.abort();return;}const get=s.get([scope,r.key]);get.onsuccess=()=>{if(!get.result)s.add(r);};};});
  }
  async function read(scope){need(hex(scope));return transact(stores,'readonly',(tx,set)=>{const result={};let remaining=stores.length;for(const name of stores){const r=tx.objectStore(name).index('scope').getAll(scope);r.onsuccess=()=>{const validator={lessons:validLesson,attempts:validAttempt,remedial:validRemedial}[name];result[name]=r.result.filter(x=>x.scope===scope&&validator(x));if(--remaining===0)set(result);};}});}
  function validateCatalog(data){
    need(Array.isArray(data));const lessonIds=new Set(),exerciseIds=new Set();
    for(const l of data){need(l&&id(l.lesson_id)&&!lessonIds.has(l.lesson_id)&&id(l.subject_id)&&typeof l.title==='string'&&typeof l.subject_name==='string'&&hex(l.lesson_version)&&Array.isArray(l.exercises));lessonIds.add(l.lesson_id);for(const e of l.exercises){need(e&&id(e.exercise_id)&&!exerciseIds.has(e.exercise_id)&&typeof e.title==='string'&&hex(e.exercise_version)&&count(e.questions_count));exerciseIds.add(e.exercise_id);}}
    return data;
  }
  function summarize(catalog,records){
    validateCatalog(catalog);const lessonBy=new Map(records.lessons.map(r=>[r.key,r])),attempts=records.attempts.slice().sort((a,b)=>b.created_at-a.created_at||b.key.localeCompare(a.key));
    const completed=new Map(),latest=new Map(),attemptBy=new Map(attempts.map(a=>[a.key,a])),current=new Map();
    for(const a of attempts){const k=a.exercise_id+':'+a.exercise_version;if(!latest.has(k))latest.set(k,a);}
    const subjects=new Map();let totalExercises=0,doneExercises=0,doneLessons=0,scoreSum=0;
    for(const l of catalog){
      const sub=subjects.get(l.subject_id)||{subject_id:l.subject_id,name:l.subject_name,total:0,done:0};sub.total++;subjects.set(l.subject_id,sub);
      const exercises=l.exercises.map(e=>{const a=latest.get(e.exercise_id+':'+e.exercise_version),done=!!(a&&a.lesson_id===l.lesson_id&&a.total===e.questions_count&&e.questions_count>0);current.set(e.exercise_id,{lesson:l,exercise:e});totalExercises++;if(done){doneExercises++;scoreSum+=a.percentage;}return {...e,done};});
      const visited=lessonBy.get(l.lesson_id),done=exercises.length?exercises.every(e=>e.done):visited?.manual_version===l.lesson_version;
      if(done){doneLessons++;sub.done++;}completed.set(l.lesson_id,{done:!!done,opened:!!visited,exercises_done:exercises.filter(e=>e.done).length,exercises_total:exercises.length});
    }
    const remedial=records.remedial.filter(r=>attemptBy.has(r.attempt_id)),remedialBy=new Map();
    for(const r of remedial){const stats=remedialBy.get(r.attempt_id)||{count:0,correct:0};stats.count++;if(r.is_correct)stats.correct++;remedialBy.set(r.attempt_id,stats);}
    const history=attempts.map(a=>{const c=current.get(a.exercise_id),r=remedialBy.get(a.key)||{count:0,correct:0};return {...a,title:c&&c.lesson.lesson_id===a.lesson_id?c.exercise.title:'تدريب غير متاح حالياً',current:!!(c&&c.lesson.lesson_id===a.lesson_id&&c.exercise.exercise_version===a.exercise_version&&c.exercise.questions_count===a.total),remedial_count:r.count,remedial_correct:r.correct};});
    let last=0;for(const r of records.lessons)last=Math.max(last,r.updated_at);for(const r of attempts)last=Math.max(last,r.created_at);for(const r of remedial)last=Math.max(last,r.created_at);
    return {lessons_total:catalog.length,lessons_done:doneLessons,lessons_opened:catalog.filter(l=>lessonBy.has(l.lesson_id)).length,exercises_total:totalExercises,exercises_done:doneExercises,average:doneExercises?Math.round(scoreSum/doneExercises):null,attempts_count:attempts.length,remedial_count:remedial.length,remedial_correct:remedial.filter(r=>r.is_correct).length,remedial_simulated:remedial.filter(r=>r.simulated).length,last,subjects:[...subjects.values()],completed,history};
  }
  window.TaizProgressStore={markLesson,attemptRecord,saveAttempt,saveRemedial,read,validateCatalog,summarize};
})();
