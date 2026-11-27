(() => {
  'use strict';
  const $=id=>document.getElementById(id),{request}=window.TaizAPI;
  const session=$('session-content'),region=$('exercise-region'),content=$('training-content'),status=$('training-status'),retry=$('retry-training');
  const sidebar=$('student-sidebar'),menu=$('menu-toggle'),nav=$('student-nav');
  const params=new URLSearchParams(location.search),exerciseId=params.get('exercise_id');
  const isId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  const valid=params.size===1&&isId(exerciseId),fmt=n=>n.toLocaleString('ar');
  let generation=0,loading=false,training=null,questions=[],answers=new Map(),current=0,view='quiz',prepared=null,leaving=false,submitting=false,stale=false,graded=false;
  const results=window.TaizStudentResults;
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function button(text,cls,fn){const e=el('button',cls,text);e.type='button';e.addEventListener('click',fn);return e;}
  function setMenu(open){sidebar.classList.toggle('menu-open',open);menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setMenu(!sidebar.classList.contains('menu-open')));
  nav.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('menu-open')){setMenu(false);menu.focus();}});
  const leaveMessage='لديك إجابات لم تُرسل للتصحيح. قد تفقد اختياراتك إذا غادرت الصفحة. هل تريد المغادرة؟';
  function beforeUnload(e){if(!leaving&&!graded&&answers.size){e.preventDefault();e.returnValue='';}}
  function syncGuard(){if(answers.size&&!graded)window.addEventListener('beforeunload',beforeUnload);else window.removeEventListener('beforeunload',beforeUnload);}
  // Capture before shared logout handler and ordinary page navigation.
  document.addEventListener('click',e=>{
    const target=e.target.closest('a[href],#logout');if(!target||graded||!answers.size)return;
    if(!window.confirm(leaveMessage)){e.preventDefault();e.stopImmediatePropagation();return;}
    if(target.id!=='logout'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&e.button===0){leaving=true;setTimeout(()=>{leaving=false;},1000);}
  },true);
  function reset(){window.TaizProgress?.resetGrade();if($('local-save-status')){$('local-save-status').hidden=true;$('local-save-status').textContent='';}training=null;questions=[];answers.clear();prepared=null;current=0;view='quiz';leaving=false;submitting=false;stale=false;graded=false;results.reset();$('submit-status').hidden=true;$('reload-training').hidden=true;$('restart-status').hidden=true;$('restart-training').disabled=false;$('return-quiz').disabled=false;$('prepare-answers').textContent='إرسال الإجابات للتصحيح';syncGuard();content.hidden=true;retry.hidden=true;
    for(const id of ['question-numbers','option-list','review-list'])$(id).replaceChildren();
    $('back-lesson').href='/student/#courses-heading';$('back-lesson').textContent='العودة إلى مقرراتي';document.title='التدريب | منصة تعز التعليمية';}
  function validate(data){
    if(!data||data.exercise_id!==exerciseId||typeof data.exercise_version!=='string'||!/^[a-f0-9]{64}$/.test(data.exercise_version)||!isId(data.lesson_id)||typeof data.title!=='string'||typeof data.lesson_title!=='string'||!Array.isArray(data.questions)||data.questions_count!==data.questions.length)throw new Error('بيانات التدريب غير صالحة.');
    const seen=new Set();return data.questions.map(q=>{
      if(!q||!isId(q.question_id)||seen.has(q.question_id)||typeof q.question_text!=='string'||!q.question_text.trim()||!['multiple_choice','true_false'].includes(q.question_type)||!Number.isSafeInteger(q.sort_order)||q.sort_order<1||!Array.isArray(q.options))throw new Error('بيانات الأسئلة غير صالحة.');
      seen.add(q.question_id);const tf=q.question_type==='true_false',ids=new Set();if(tf?q.options.length!==2:q.options.length<2||q.options.length>6)throw new Error('خيارات الإجابة غير صالحة.');
      const options=q.options.map(o=>{if(!o||typeof o.id!=='string'||typeof o.text!=='string'||!o.text.trim()||ids.has(o.id)||(tf?!['true','false'].includes(o.id):!/^[A-F]$/.test(o.id)))throw new Error('خيارات الإجابة غير صالحة.');ids.add(o.id);return{id:o.id,text:o.text};});
      return{question_id:q.question_id,question_type:q.question_type,question_text:q.question_text,options,sort_order:q.sort_order};
    });
  }
  function show(name,focus=false){view=name;for(const v of ['quiz','review','results'])$(v+'-view').hidden=v!==name;$('training-progress-panel').hidden=name==='results';renderProgress();if(name==='quiz')renderQuestion(focus);else if(name==='review')renderReview(focus);else if(focus)$('results-title').focus();}
  function go(index){if(submitting||loading||graded||index<0||index>=questions.length)return;current=index;prepared=null;show('quiz',true);}
  function renderProgress(){
    const n=questions.length,done=answers.size;$('training-progress').max=n||1;$('training-progress').value=done;$('training-percent').textContent=fmt(n?Math.round(done/n*100):0)+'%';$('training-count').textContent='تمت الإجابة عن '+fmt(done)+' من '+fmt(n)+' أسئلة';
    const numbers=$('question-numbers');
    // Keep existing buttons so selecting a radio never destroys keyboard focus.
    if(numbers.children.length!==n){numbers.replaceChildren();questions.forEach((q,i)=>numbers.append(button('', 'question-number',()=>go(i))));}
    questions.forEach((q,i)=>{const b=numbers.children[i],answered=answers.has(q.question_id);b.textContent=fmt(i+1)+(answered?' ✓':'');b.classList.toggle('answered',answered);b.setAttribute('aria-current',String(view==='quiz'&&i===current));b.setAttribute('aria-label','السؤال '+fmt(i+1)+(answered?'، تمت الإجابة':'، لم تتم الإجابة'));});
  }
  function updateChoice(){const q=questions[current],selected=answers.has(q.question_id);$('choice-status').textContent=selected?'تم تسجيل اختيارك مؤقتاً.':'لم يتم اختيار إجابة بعد.';$('clear-choice').hidden=!selected;renderProgress();syncGuard();}
  function renderQuestion(focus){
    const q=questions[current];if(!q)return;$('question-position').textContent='السؤال '+fmt(current+1)+' من '+fmt(questions.length);$('question-type').textContent=q.question_type==='true_false'?'صح وخطأ':'اختيار من متعدد';$('question-text').textContent=q.question_text;
    const opts=$('option-list');opts.replaceChildren();q.options.forEach(o=>{const label=el('label','training-option'),radio=el('input');radio.type='radio';radio.name='selected-answer';radio.value=o.id;radio.checked=answers.get(q.question_id)===o.id;radio.addEventListener('change',()=>{if(radio.checked){answers.set(q.question_id,o.id);prepared=null;updateChoice();}});label.append(radio,el('span','',o.text));opts.append(label);});
    $('prev-question').disabled=current===0;$('next-question').textContent=current===questions.length-1?'مراجعة الإجابات':'التالي';updateChoice();if(focus)$('question-text').focus();
  }
  function buildPayload(){if(!questions.length||questions.some(q=>!q.options.some(o=>o.id===answers.get(q.question_id))))return null;return{exercise_version:training.exercise_version,answers:questions.map(q=>({question_id:q.question_id,selected_answer:answers.get(q.question_id)}))};}
  function renderReview(focus){const list=$('review-list');list.replaceChildren();questions.forEach((q,i)=>{const item=el('article','review-item'),choice=q.options.find(o=>o.id===answers.get(q.question_id));item.append(el('h3','', 'السؤال '+fmt(i+1)+(choice?' ✓':'')),el('p','',q.question_text),el('p','muted small',choice?'اختيارك: '+choice.text:'لم تتم الإجابة عن السؤال.'),button('مراجعة السؤال','button secondary',()=>go(i)));list.append(item);});const remaining=questions.length-answers.size;$('review-note').textContent=remaining?'تبقى '+fmt(remaining)+' أسئلة دون إجابة.':'جميع الأسئلة مجاب عنها. يمكنك مراجعتها قبل إرسال الإجابات.';$('prepare-answers').disabled=submitting||stale||!buildPayload();if(focus)$('review-title').focus();}
  $('clear-choice').addEventListener('click',()=>{answers.delete(questions[current].question_id);prepared=null;renderQuestion(true);});
  $('prev-question').addEventListener('click',()=>go(current-1));$('next-question').addEventListener('click',()=>current===questions.length-1?show('review',true):go(current+1));$('review-answers').addEventListener('click',()=>show('review',true));$('return-quiz').addEventListener('click',()=>show('quiz',true));
  function submissionStatus(message){$('submit-status').textContent=message;$('submit-status').hidden=!message;}
  function busy(on){submitting=on;$('prepare-answers').disabled=on||stale||!buildPayload();$('prepare-answers').textContent=on?'جاري التصحيح...':'إرسال الإجابات للتصحيح';$('return-quiz').disabled=on;for(const b of $('question-numbers').children)b.disabled=on;for(const b of $('review-list').querySelectorAll('button'))b.disabled=on;}
  $('prepare-answers').addEventListener('click',async()=>{
    if(submitting||loading||stale||graded)return;prepared=buildPayload();if(!prepared)return;
    const run=generation;busy(true);submissionStatus('');
    try{const {data}=await request('/api/student/exercises/'+encodeURIComponent(exerciseId)+'/submit',{method:'POST',data:prepared});if(run!==generation||session.hidden)return;
      results.validate(data,training,questions,prepared);const localAttempt=window.TaizProgress?.recordGrade(training,data);results.show(data,localAttempt);graded=true;syncGuard();show('results',true);
    }catch(error){if(run!==generation||session.hidden)return;
      if([401,403].includes(error.status)){reset();location.replace('/auth/student-login.html');return;}
      if(error.status===409||error.status===404){stale=true;$('reload-training').hidden=false;submissionStatus(error.status===409?'تغير محتوى التدريب. حمّل أحدث إصدار للبدء مجدداً.':'لم يعد التدريب متاحاً للتصحيح. يمكنك محاولة تحميله مجدداً.');}
      else submissionStatus(error.message+' احتفظنا بإجاباتك؛ يمكنك إعادة المحاولة.');
    }finally{if(run===generation&&!session.hidden)busy(false);}
  });
  $('reload-training').addEventListener('click',()=>{if(!loading&&!submitting&&window.confirm('سيتم حذف اختياراتك عند نجاح تحميل أحدث إصدار. هل تريد المتابعة؟'))load(true);});
  $('restart-training').addEventListener('click',()=>{if(!loading&&!submitting)load(true);});
  async function load(preserve=false){
    if(session.hidden||loading||submitting)return;const run=++generation;
    if(!preserve)reset();if(!valid){status.textContent='معرف التدريب غير صالح. اختر تدريباً من مقرراتك.';return;}
    loading=true;region.setAttribute('aria-busy','true');retry.disabled=true;$('restart-training').disabled=true;$('reload-training').disabled=true;$('return-quiz').disabled=true;
    status.textContent='جاري تحميل التدريب...';
    try{const {data}=await request('/api/student/exercises/'+encodeURIComponent(exerciseId));if(run!==generation||session.hidden)return;const nextQuestions=validate(data);reset();questions=nextQuestions;training=data;
      $('back-lesson').href='/student/lesson.html?'+new URLSearchParams({lesson_id:data.lesson_id});$('back-lesson').textContent='العودة إلى درس '+data.lesson_title;$('result-back').href=$('back-lesson').href;
      if(!questions.length){status.textContent='لا توجد أسئلة متاحة في هذا التدريب. يمكنك العودة إلى الدرس.';return;}
      $('training-lesson').textContent=data.lesson_title;$('training-title').textContent=data.title;document.title=data.title+' | منصة تعز التعليمية';content.hidden=false;status.textContent='';show('quiz',preserve);
    }catch(error){if(run!==generation||session.hidden)return;
      if([401,403].includes(error.status)){reset();location.replace('/auth/student-login.html');return;}
      if(error.status===404){reset();status.textContent='هذا التدريب غير متاح حالياً. ربما أُلغي نشره أو لم يعد متاحاً لحسابك.';retry.hidden=false;return;}
      if(preserve&&training){status.textContent='';if(graded){$('restart-status').textContent=error.message;$('restart-status').hidden=false;}else submissionStatus(error.message);}
      else{reset();status.textContent=error.message;retry.hidden=false;}
    }finally{if(run===generation){loading=false;retry.disabled=false;$('restart-training').disabled=false;$('reload-training').disabled=false;$('return-quiz').disabled=false;region.setAttribute('aria-busy','false');}}
  }
  retry.addEventListener('click',()=>load());
  new MutationObserver(()=>{if(session.hidden){generation++;loading=false;region.setAttribute('aria-busy','false');reset();setMenu(false);}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  if(!session.hidden)load();
})();
