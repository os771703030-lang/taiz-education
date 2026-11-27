(() => {
 'use strict';
 const $=id=>document.getElementById(id),{request,message}=window.TaizAPI;
 const root=$('teacher-ai-panel');if(!root)return;
 let epoch=0,current=null,pending=false;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn,cls='secondary')=>{const n=el('button',label,'button '+cls);n.type='button';n.addEventListener('click',fn);return n;};
 const select=(options)=>{const n=el('select');for(const [value,text] of options){const o=el('option',text);o.value=value;n.append(o);}return n;};
 function field(label,node){const wrap=el('label',label,'teacher-ai-field');wrap.append(node);return wrap;}
 function reset(){epoch++;current=null;pending=false;root.replaceChildren();root.hidden=true;window.TaizInteractive?.teacherLoading(root,false);}
 function mount(kind,target,lessonId,eligible,onApply){
  reset();if(!target||!eligible)return;
  current={kind,target,lessonId,eligible,onApply};root.hidden=false;
  const run=epoch;const active=()=>run===epoch&&current!==null&&!$('session-content').hidden;
  const ready=()=>active()&&current.eligible();
  const title=el('h2',kind==='lesson'?'مساعد إعداد الدروس الذكي':'مولّد الأسئلة بالذكاء الاصطناعي');
  const intro=el('p','احفظ المسودة أولا. التوليد الحي مخصص لاختبار الفريق البالغ ببيانات تعليمية اصطناعية. راجع الحقائق قبل الحفظ.','small muted');
  const src=select([['lesson','نص الدرس المحفوظ'],['pdf','ملف PDF نصي مرفق بالدرس'],['transcript','نص مفرغ من الفيديو']]);
  const files=select([]),fileField=field('اختر ملف PDF (أول 30 صفحة، حتى 6500 حرف)',files);fileField.hidden=true;
  const transcript=el('textarea');transcript.rows=5;transcript.maxLength=6500;const transField=field('الصق النص المفرغ من الفيديو (ليس رابطا أو ملف فيديو)',transcript);transField.hidden=true;
  const action=select([['generate','إعداد محتوى الدرس'],['simplify','تبسيط الشرح'],['organize','تنظيم المحتوى'],['example','إضافة أمثلة توضيحية'],['review','مراجعة المحتوى وتحسينه']]);
  const count=select([['1','سؤال واحد'],['3','3 أسئلة'],['5','5 أسئلة'],['10','10 أسئلة']]);count.value='3';
  const type=select([['multiple_choice','اختيار من متعدد'],['true_false','صح أو خطأ'],['mixed','متنوعة']]);
  const difficulty=select([['easy','سهل'],['medium','متوسط'],['hard','صعب']]);difficulty.value='medium';
  const instructions=el('textarea');instructions.rows=2;instructions.maxLength=300;instructions.placeholder='اختياري؛ حدد المفاهيم التي تريد التركيز عليها';
  const msg=el('p',undefined,'message');msg.hidden=true;msg.setAttribute('role','status');const preview=el('div',undefined,'teacher-ai-preview');
  let sourceEpoch=0,fileLoading=false;
  async function sourceChanged(){const serial=++sourceEpoch;preview.replaceChildren();message(msg,'');fileField.hidden=src.value!=='pdf';transField.hidden=src.value!=='transcript';files.replaceChildren();if(src.value!=='pdf'){fileLoading=false;return;}fileLoading=true;try{const {data}=await request('/api/teacher/lessons/'+encodeURIComponent(lessonId)+'/files');if(!active()||serial!==sourceEpoch)return;for(const f of data.filter(f=>f.mime_type==='application/pdf')){const o=el('option',f.original_name);o.value=f.file_id;files.append(o);}if(!files.options.length)message(msg,'ارفع PDF نصيا إلى الدرس أولا.');}catch(e){if(active()&&serial===sourceEpoch)message(msg,e.message);}finally{if(active()&&serial===sourceEpoch)fileLoading=false;}}
  src.addEventListener('change',sourceChanged);
  const controls=[src,files,transcript,action,count,type,difficulty,instructions];
  for(const control of controls.slice(1)){control.addEventListener('change',()=>preview.replaceChildren());control.addEventListener('input',()=>preview.replaceChildren());}
  function lock(flag){window.TaizInteractive?.teacherLoading(root,flag);for(const n of controls)n.disabled=flag;generate.disabled=flag;}
  function checkReview(label){const cb=el('input');cb.type='checkbox';return {cb,wrapper:field(label,cb)};}
  function show(data){preview.replaceChildren();if(!data||data.review_required!==true||typeof data.simulated!=='boolean')throw new Error('استجابة غير صالحة.');if(data.status==='insufficient_context'){message(msg,'لا توجد معالجة موثوقة لهذا السياق.');return;}if(data.status!=='ok')throw new Error('استجابة غير صالحة.');
    preview.append(el('p',data.simulated?'محاكاة اختبارية — لا تمثل توليدا حيا.':'توليد حي — مسودة غير معتمدة؛ لا تنشرها قبل المراجعة.','teacher-ai-notice'));
    if(kind==='lesson'){
      if(typeof data.content!=='string'||typeof data.notes!=='string')throw new Error('استجابة غير صالحة.');
      const text=el('textarea');text.rows=9;text.value=data.content;text.maxLength=3500;
      const mode=select([['replace','استبدال النص المحفوظ'],['append','إضافة إلى النص المحفوظ']]);mode.value=action.value==='example'?'append':'replace';
      const {cb,wrapper}=checkReview('راجعت المحتوى علميا وأوافق على إدراجه في المحرر.');text.addEventListener('input',()=>{cb.checked=false;});mode.addEventListener('change',()=>{cb.checked=false;});
      const apply=button('إدراج في محرر الدرس (دون حفظ)',()=>{if(!cb.checked||!ready()||!text.value.trim())return message(msg,'احفظ تغييراتك وراجع المقترح أولا.');if(current.onApply(text.value,mode.value)){preview.replaceChildren();message(msg,'أُدرج المحتوى. راجعه ثم احفظ المسودة بنفسك.',true);}else message(msg,'تعذر الإدراج بسبب تغير حالة المحرر.');},'primary');
      preview.append(field('المحتوى المقترح — قابل للتعديل',text),el('p',data.notes,'small muted'),field('طريقة الإدراج',mode),wrapper,apply);
    }else{
      if(!Array.isArray(data.questions)||!data.questions.length)throw new Error('استجابة غير صالحة.');
      data.questions.forEach((q,i)=>{
        if(typeof q.question_text!=='string'||!Array.isArray(q.options)||typeof q.correct_answer!=='string'||typeof q.explanation!=='string'||typeof q.concept!=='string')throw new Error('استجابة غير صالحة.');
        const card=el('article',undefined,'teacher-ai-question');card.append(el('h3',`${i+1}. ${q.question_text}`));
        for(const o of q.options)card.append(el('p',`${o.id} — ${o.text}${o.id===q.correct_answer?' (الإجابة المقترحة)':''}`));
        card.append(el('p','التفسير: '+q.explanation),el('p','المفهوم: '+q.concept));
        const {cb,wrapper}=checkReview('راجعت السؤال والإجابة والتفسير.');
        const open=button('فتح السؤال للتعديل والحفظ',()=>{if(!cb.checked||!ready())return message(msg,'راجع السؤال وتأكد من جاهزية التدريب.');const ok=current.onApply(q,()=>{if(active()){card.remove();message(msg,'تم حفظ السؤال من المحرر التقليدي.',true);}});if(!ok)message(msg,'أغلق محرر السؤال الحالي أولا.');});
        card.append(wrapper,open);preview.append(card);
      });
    }
    preview.append(button('تجاهل المقترحات',()=>preview.replaceChildren()));if(kind==='questions')window.TaizInteractive?.reviewQuestions(preview);
  }
  const generate=button('توليد مقترح',async()=>{
    if(pending||fileLoading)return;if(!ready()){message(msg,'احفظ المسودة أولا وأغلق أي نافذة تحرير مفتوحة.');return;}
    const source=src.value==='lesson'?{kind:'lesson'}:src.value==='pdf'?{kind:'pdf',file_id:files.value}:{kind:'transcript',text:transcript.value.trim()};
    if((source.kind==='pdf'&&!source.file_id)||(source.kind==='transcript'&&!source.text)){message(msg,'حدد مصدر المحتوى أولا.');return;}
    const data=kind==='lesson'?{action:action.value,source}:{count:Number(count.value),type:type.value,difficulty:difficulty.value,instructions:instructions.value.trim(),source};
    if(kind==='questions'&&data.type==='mixed'&&data.count<2){message(msg,'اختر سؤالين فأكثر للنوع المتنوع.');return;}
    pending=true;lock(true);preview.replaceChildren();message(msg,'جاري تجهيز المقترح...');try{const endpoint='/api/teacher/'+(kind==='lesson'?'lessons':'exercises')+'/'+encodeURIComponent(target)+'/ai/generate';const result=await request(endpoint,{method:'POST',data,timeoutMs:120000});if(!active())return;if(!ready()){message(msg,'تغيرت حالة المحرر؛ تم تجاهل المقترح.');return;}message(msg,'');show(result.data);}catch(e){if(active()){preview.replaceChildren();message(msg,e.message);}}finally{if(active()){pending=false;lock(false);}}
  },'primary');
  root.append(title,intro,field('مصدر المحتوى',src),fileField,transField);
  if(kind==='lesson')root.append(field('المهمة',action));else root.append(field('عدد الأسئلة',count),field('نوع الأسئلة',type),field('الصعوبة',difficulty),field('تعليمات إضافية',instructions));
  root.append(generate,msg,preview);window.TaizInteractive?.decorate(generate);if(kind==='lesson')window.TaizInteractive?.taskCards(action);
 }
 window.addEventListener('pagehide',reset);$('logout')?.addEventListener('click',reset);
 window.TaizTeacherAI={mount,reset,busy:()=>pending};
})();
