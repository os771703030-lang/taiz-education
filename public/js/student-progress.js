(() => {
  'use strict';
  const store=window.TaizProgressStore,api=window.TaizAPI,$=id=>document.getElementById(id);
  const scope=()=>api.getProgressScope();
  const current=s=>!!s&&scope()===s&&!$('session-content').hidden;
  let gradeEpoch=0;
  const notice=(s,msg,epoch=gradeEpoch)=>{const e=$('local-save-status');if(e&&epoch===gradeEpoch&&scope()===s&&!$('session-content').hidden){e.textContent=msg;e.hidden=false;}};
  function newKey(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');}
  function recordGrade(training,data){
    const s=scope(),epoch=++gradeEpoch;if(!current(s)){notice(s,'تعذر تحديد نطاق الحساب لحفظ النتيجة.');return null;}
    try{
      const key=newKey(),record=store.attemptRecord(s,key,training,data);
      notice(s,'جاري حفظ النتيجة على هذا الجهاز...');
      const saved=store.saveAttempt(record).then(()=>{notice(s,'تم حفظ نتيجة التدريب محلياً.',epoch);return true;},()=>{notice(s,'تعذر حفظ النتيجة محلياً. نتيجة التصحيح الحالية ما زالت متاحة.',epoch);return false;});
      return {scope:s,key,saved,epoch};
    }catch(_){notice(s,'تعذر حفظ النتيجة محلياً.');return null;}
  }
  function recordRemedial(handle,q,d){
    if(!handle||!current(handle.scope))return;
    const s=handle.scope;notice(s,'جاري حفظ نتيجة التدريب العلاجي...',handle.epoch);
    handle.saved.then(async ok=>{if(!ok)throw Error('Original attempt not saved');await store.saveRemedial(s,handle.key,q,d);notice(s,'تم حفظ نتيجة التدريب العلاجي محلياً.',handle.epoch);}).catch(()=>notice(s,'تعذر حفظ نتيجة التدريب العلاجي محلياً.',handle.epoch));
  }
  let lessonEpoch=0;
  function resetLesson(){lessonEpoch++;const panel=$('local-lesson-progress');if(panel){panel.hidden=true;$('mark-lesson-done').hidden=true;$('mark-lesson-done').disabled=true;$('local-lesson-status').textContent='';}}
  async function openLesson(data){
    const s=scope(),run=++lessonEpoch,panel=$('local-lesson-progress'),button=$('mark-lesson-done'),status=$('local-lesson-status');
    if(!panel)return;panel.hidden=false;button.hidden=true;button.disabled=true;button.onclick=null;status.textContent='جاري استرجاع التقدم المحلي...';
    const active=()=>run===lessonEpoch&&current(s)&&!$('lesson-content').hidden;
    if(!current(s)){status.textContent='التقدم المحلي غير متاح في هذه الجلسة.';return;}
    try{
      await store.markLesson(s,data.lesson_id);
      const {data:catalog}=await api.request('/api/student/progress/catalog?'+new URLSearchParams({lesson_id:data.lesson_id}));
      if(!active())return;store.validateCatalog(catalog);if(catalog.length!==1||catalog[0].lesson_id!==data.lesson_id)throw Error('Invalid catalog');
      const l=catalog[0],records=await store.read(s);if(!active())return;
      const item=store.summarize(catalog,records).completed.get(data.lesson_id);
      status.textContent=item.done?'✓ الدرس منجز على هذا الجهاز.':item.exercises_total?'التدريبات المنجزة: '+item.exercises_done+' من '+item.exercises_total+' — أكمل جميع التدريبات المنشورة.':'تم تسجيل فتح الدرس. يمكنك تحديده كمنجز بعد المراجعة.';
      if(!item.exercises_total&&!item.done){button.hidden=false;button.disabled=false;button.onclick=async()=>{
        if(!active())return;button.disabled=true;
        try{const {data:fresh}=await api.request('/api/student/progress/catalog?'+new URLSearchParams({lesson_id:data.lesson_id}));if(!active())return;store.validateCatalog(fresh);if(fresh.length!==1||fresh[0].lesson_id!==data.lesson_id||fresh[0].exercises.length||fresh[0].lesson_version!==l.lesson_version){status.textContent='تغير الدرس أو تدريباته. حدّث الصفحة أولاً.';button.hidden=true;return;}
          await store.markLesson(s,data.lesson_id,l.lesson_version);if(active()){status.textContent='✓ الدرس منجز على هذا الجهاز.';button.hidden=true;}
        }catch(_){if(active()){status.textContent='تعذر حفظ إنجاز الدرس. أعد المحاولة.';button.disabled=false;}}
      };}
    }catch(_){if(active())status.textContent='تعذر استرجاع أو حفظ تقدم الدرس. يمكنك متابعة التعلم وتحديث الدرس لاحقاً.';}
  }
  window.TaizProgress={recordGrade,recordRemedial,openLesson,resetLesson,resetGrade:()=>{gradeEpoch++;}};
})();
