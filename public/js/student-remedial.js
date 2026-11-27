(() => {
  'use strict';
  const $=id=>document.getElementById(id), session=$('session-content');
  const {request}=window.TaizAPI;
  const id=v=>typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v)&&BigInt(v)<=18446744073709551615n;
  const tokenPattern=/^[a-f0-9]{64}\.[a-f0-9]{64}$/;
  let attempt=null, epoch=0, timer=null, terminal='', eligible=new Set(), states=new Map(), mounts=new Map();
  function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
  function btn(text,cls,fn){const b=el('button','button '+cls,text);b.type='button';b.addEventListener('click',fn);return b;}
  function reset(){epoch++;clearTimeout(timer);timer=null;attempt=null;terminal='';eligible.clear();states.clear();for(const node of mounts.values()){window.TaizInteractive?.closeRemedial(node);node.remove();}mounts.clear();}
  function detach(){for(const node of mounts.values())window.TaizInteractive?.closeRemedial(node);mounts.clear();}
  function invalidate(message){epoch++;clearTimeout(timer);timer=null;attempt=null;terminal=message;states.clear();for(const q of mounts.keys())draw(q);}
  const expired='انتهت صلاحية المحاولة. أعد التدريب للحصول على محاولة جديدة.';
  function active(){return attempt&&Date.now()<attempt.expires&&!session.hidden;}
  function begin(data,localAttempt){
    reset();const a=data?.attempt;
    if(!a||typeof a.token!=='string'||!tokenPattern.test(a.token)||typeof a.expires_at!=='string'||!id(data.exercise_id))return;
    const expires=Date.parse(a.expires_at);if(!Number.isFinite(expires))return;
    eligible=new Set(data.results.filter(r=>r.is_correct===false&&id(r.question_id)).map(r=>r.question_id));
    if(!eligible.size)return;
    if(expires<=Date.now()){terminal=expired;return;}
    // Server enforces expiry; local timer is only a usability aid.
    attempt={token:a.token,expires,exercise:data.exercise_id,localAttempt};
    timer=setTimeout(()=>invalidate(expired),Math.min(expires-Date.now(),2147483647));
  }
  function mount(parent,q){if(!eligible.has(q))return;const node=el('section','remedial-panel');node.setAttribute('aria-label','المعالجة التعليمية');parent.append(node);mounts.set(q,node);draw(q);}
  function state(q){if(!states.has(q))states.set(q,{phase:'idle',data:null,hint:false,choice:'',message:'',grading:false,lockedChoice:'',grade:null,gradeMessage:'',gradeId:null});return states.get(q);}
  function field(v,max){if(typeof v!=='string'||!v.trim()||Array.from(v.trim()).length>max)throw Error('invalid');return v;}
  function keys(obj,allowed){if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).length!==allowed.length||!allowed.every(k=>Object.hasOwn(obj,k)))throw Error('invalid');}
  function validate(d){
    // Whitelist projection; reject unexpected fields (including grading keys).
    if(d?.status==='insufficient_context'){keys(d,['status','cached','simulated']);if(typeof d.simulated!=='boolean'||typeof d.cached!=='boolean')throw Error('invalid');return {status:d.status};}
    keys(d,['status','remediation_id','cached','simulated','analysis','learning','remedial_question']);
    if(d.status!=='ok'||typeof d.simulated!=='boolean'||typeof d.cached!=='boolean'||typeof d.remediation_id!=='string'||!/^[a-f0-9]{64}$/.test(d.remediation_id))throw Error('invalid');
    keys(d.analysis,['possible_reason','target_concept']);keys(d.learning,['explanation','example']);
    const q=d.remedial_question;keys(q,['question_text','question_type','options','hint']);
    if(q.question_type!=='multiple_choice'||!Array.isArray(q.options)||q.options.length!==4)throw Error('invalid');
    const ids=new Set(),texts=new Set();const options=q.options.map(o=>{keys(o,['id','text']);if(typeof o.id!=='string'||!/^[A-D]$/.test(o.id)||ids.has(o.id))throw Error('invalid');const text=field(o.text,200),norm=text.trim().normalize('NFKC').replace(/\s+/g,' ');if(texts.has(norm))throw Error('invalid');ids.add(o.id);texts.add(norm);return {id:o.id,text};});
    return {status:'ok',remediation_id:d.remediation_id,simulated:d.simulated,analysis:{possible_reason:field(d.analysis.possible_reason,500),target_concept:field(d.analysis.target_concept,200)},learning:{explanation:field(d.learning.explanation,1500),example:field(d.learning.example,800)},remedial_question:{question_text:field(q.question_text,500),options,hint:field(q.hint,300)}};
  }
  function block(node,title,text){node.append(el('h4','',title),el('p','remedial-text',text));}
  function draw(q){const node=mounts.get(q);if(!node)return;if(window.TaizInteractive)return window.TaizInteractive.remedial(node,attempt&&!terminal?state(q):null,target=>drawContent(q,target),terminal);drawContent(q,node);}
  function drawContent(q,node){node.replaceChildren();node.setAttribute('aria-busy','false');
    if(terminal){node.append(el('p','remedial-notice',terminal));return;}
    if(!attempt)return;
    const s=state(q);node.setAttribute('aria-busy',String(s.phase==='loading'||s.grading));
    if(s.phase==='loading'){const b=btn('جاري المعالجة...','primary',()=>{});b.disabled=true;const msg=el('p','muted small','جاري تجهيز الشرح والتدريب.');msg.setAttribute('role','status');node.append(b,msg);return;}
    if(s.phase==='ready'){
      const d=s.data;node.append(el('p','remedial-demo',d.simulated?'معالجة تعليمية محاكية – محتوى تجريبي':'معالجة حية من Groq – اختبار للبالغين فقط، المحتوى غير مراجع وقد يحتوي على أخطاء'));
      node.append(btn('العودة إلى نتيجة التدريب','secondary',()=>{if(s.grading)return;s.phase='idle';s.data=null;s.hint=false;draw(q);mounts.get(q)?.querySelector('button')?.focus();}));
      block(node,'سبب الخطأ المحتمل',d.analysis.possible_reason);block(node,'المفهوم المستهدف',d.analysis.target_concept);block(node,'الشرح المبسط',d.learning.explanation);block(node,'مثال توضيحي',d.learning.example);
      const quiz=el('fieldset','remedial-quiz');quiz.append(el('legend','','التدريب العلاجي'),el('p','remedial-text',d.remedial_question.question_text));
      for(const o of d.remedial_question.options){const label=el('label','training-option'),radio=el('input');radio.type='radio';radio.name='remedial-'+q;radio.value=o.id;radio.checked=s.choice===o.id;radio.disabled=!!s.lockedChoice||s.grading||!!s.grade;radio.addEventListener('change',()=>{if(radio.checked&&!s.lockedChoice&&!s.grading&&!s.grade){s.choice=o.id;grade.disabled=false;}});label.append(radio,el('span','',o.text));if(s.grade&&o.id===s.grade.correct_answer)label.append(el('span','', ' – الإجابة الصحيحة'));if(s.grade&&o.id===s.grade.selected_answer)label.append(el('span','', ' – اختيارك'));quiz.append(label);}
      node.append(quiz);
      const hintText=el('p','remedial-hint',d.remedial_question.hint);hintText.hidden=!s.hint;hintText.setAttribute('role','status');
      const hintButton=btn(s.hint?'إخفاء التلميح':'إظهار تلميح','secondary',()=>{s.hint=!s.hint;hintText.hidden=!s.hint;hintButton.textContent=s.hint?'إخفاء التلميح':'إظهار تلميح';hintButton.setAttribute('aria-expanded',String(s.hint));});hintButton.setAttribute('aria-expanded',String(s.hint));node.append(hintButton,hintText);
      const grade=btn(s.grading?'جاري التصحيح...':s.lockedChoice?'إعادة إرسال الإجابة نفسها':'تحقق من إجابتي','primary',()=>submitGrade(q));grade.disabled=!s.choice||s.grading||!!s.grade;
      if(s.grade){const msg=el('p','remedial-demo',s.grade.is_correct?'أحسنت! إجابة صحيحة.':'تحتاج إلى مراجعة إضافية.');msg.setAttribute('role','status');node.append(msg);block(node,'تفسير الإجابة',s.grade.explanation);}
      else{node.append(grade);if(s.gradeMessage){const msg=el('p','remedial-notice',s.gradeMessage);msg.setAttribute('role','status');node.append(msg);}}
      node.append(el('p','muted small','لا تتغير نتيجة التدريب الأصلي.'));return;
    }
    if(s.message){const msg=el('p','remedial-notice',s.message);msg.setAttribute('role','status');node.append(msg);}
    if(s.phase==='unavailable')return;
    node.append(btn(s.phase==='error'?'إعادة طلب المعالجة':'ساعدني على فهم خطئي','primary',()=>load(q)));
  }
  async function load(q){
    if(!eligible.has(q)||!attempt)return;if(!active()){invalidate(expired);return;}
    const s=state(q);if(s.phase==='loading'||s.phase==='ready'||s.phase==='unavailable')return;
    const run=epoch,a=attempt;s.phase='loading';s.message='';s.data=null;draw(q);
    const current=()=>run===epoch&&a===attempt&&!session.hidden;
    try{
      const {data}=await request('/api/student/exercises/'+encodeURIComponent(a.exercise)+'/remediate',{method:'POST',data:{attempt_token:a.token,question_id:q},timeoutMs:75000});
      if(!current())return;if(!active()){invalidate(expired);return;}
      let d;try{d=validate(data);}catch{throw Object.assign(Error('invalid'),{code:'AI_OUTPUT'});}
      if(d.status==='insufficient_context'){s.phase='unavailable';s.message='لم نتمكن من تجهيز معالجة موثوقة لهذا السؤال. يمكنك مراجعة تفسير المعلم.';}
      else{if(s.gradeId!==d.remediation_id){s.gradeId=d.remediation_id;s.grade=null;s.lockedChoice='';s.choice='';s.gradeMessage='';}s.phase='ready';s.data=d;s.hint=false;}
    }catch(e){if(!current())return;if(!active()){invalidate(expired);return;}
      if(e.status===410||e.code==='ATTEMPT_EXPIRED'){invalidate(expired);return;}
      if(e.status===409||e.status===404){invalidate('تغير التدريب أو لم يعد متاحاً. أعد تحميل التدريب وتصحيحه.');return;}
      if(e.status===401||e.status===403||e.code==='ATTEMPT_INVALID'){invalidate('المعالجة غير متاحة لهذه المحاولة. تحقق من تسجيل الدخول وأعد التدريب.');return;}
      s.phase='error';s.message=e.status===429?'المكون الذكي مشغول أو بلغ حد الاستخدام. يمكنك مراجعة تفسير المعلم والمحاولة لاحقاً.':(e.status===504||e.code==='CLIENT_TIMEOUT')?'انتهت مهلة المعالجة. يمكنك مراجعة تفسير المعلم والمحاولة لاحقاً.':e.code==='AI_OUTPUT'?'لم نتمكن من تجهيز معالجة موثوقة. يمكنك مراجعة تفسير المعلم.':'تعذرت المعالجة الذكية حالياً. يمكنك مراجعة تفسير المعلم والمحاولة لاحقاً.';
      if(['AI_DISABLED','AI_EXTERNAL_BLOCKED','ATTEMPT_QUESTION'].includes(e.code))s.phase='unavailable';
    }
    if(current()){draw(q);if(s.phase==='ready'&&!window.TaizInteractive)mounts.get(q)?.querySelector('button')?.focus();}
  }
  async function submitGrade(q){
    if(!attempt||!active()){if(attempt)invalidate(expired);return;}
    const s=state(q);if(s.phase!=='ready'||s.grading||s.grade||!s.choice)return;
    const a=attempt,run=epoch,rid=s.data.remediation_id,selected=s.lockedChoice||s.choice;
    if(!s.data.remedial_question.options.some(o=>o.id===selected))return;
    s.lockedChoice=selected;s.grading=true;s.gradeMessage='';draw(q);
    const current=()=>run===epoch&&a===attempt&&!session.hidden&&states.get(q)===s&&s.data?.remediation_id===rid;
    try{
      const {data:d}=await request('/api/student/exercises/'+encodeURIComponent(a.exercise)+'/remediate/submit',{method:'POST',data:{attempt_token:a.token,question_id:q,remediation_id:rid,selected_answer:selected}});
      if(!current())return;if(!active()){invalidate(expired);return;}
      keys(d,['remediation_id','selected_answer','correct_answer','is_correct','explanation','simulated']);
      if(d.remediation_id!==rid||d.selected_answer!==selected||d.simulated!==s.data.simulated||!s.data.remedial_question.options.some(o=>o.id===d.correct_answer)||d.is_correct!==(selected===d.correct_answer))throw Error('invalid');
      s.grade={selected_answer:selected,correct_answer:d.correct_answer,is_correct:d.is_correct,explanation:field(d.explanation,800)};
      window.TaizProgress?.recordRemedial(a.localAttempt,q,d);
    }catch(e){if(!current())return;if(!active()){invalidate(expired);return;}
      if(e.status===410||e.code==='ATTEMPT_EXPIRED'){invalidate(expired);return;}
      if([400,401,403,404,409].includes(e.status)||['AI_DISABLED','AI_EXTERNAL_BLOCKED'].includes(e.code)){invalidate('تعذر تصحيح هذه المحاولة. أعد تحميل التدريب وتصحيحه.');return;}
      s.gradeMessage='تعذر استرجاع نتيجة التصحيح. يمكنك إعادة إرسال الإجابة نفسها دون تغييرها.';
    }finally{if(current()){s.grading=false;draw(q);}}
  }
  // Discard immediately when the learner restarts or initiates logout/navigation.
  // A failed restart leaves the traditional result visible but requires a new attempt.
  for(const name of ['restart-training','logout'])$(name).addEventListener('click',()=>invalidate('أعد التدريب للحصول على محاولة جديدة.'),true);
  window.addEventListener('pagehide',reset);
  new MutationObserver(()=>{if(session.hidden)reset();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  window.TaizStudentRemedial={begin,mount,detach,reset};
})();
