(() => {
  'use strict';
  const api=window.TaizAPI,store=window.TaizProgressStore,$=id=>document.getElementById(id),session=$('session-content'),content=$('progress-content'),status=$('progress-status'),refresh=$('refresh-progress'),sidebar=$('student-sidebar'),menu=$('menu-toggle');
  let epoch=0,loading=false,summary=null,page=0,displayScope=null;const pageSize=20,fmt=n=>n.toLocaleString('ar'),date=n=>new Date(n).toLocaleString('ar');
  function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
  function setMenu(open){sidebar.classList.toggle('menu-open',open);menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setMenu(!sidebar.classList.contains('menu-open')));
  $('student-nav').addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'){setMenu(false);menu.focus();}});
  function clear(){summary=null;displayScope=null;page=0;content.hidden=true;$('progress-subjects').replaceChildren();$('progress-history').replaceChildren();$('history-range').textContent='';for(const id of ['p-lessons','p-opened','p-exercises','p-average','p-attempts','p-remedial','p-simulated','p-last'])$(id).textContent='';}
  function renderHistory(){
    const list=$('progress-history');list.replaceChildren();if(!summary||session.hidden||displayScope!==api.getProgressScope())return;
    const h=summary.history,start=page*pageSize,end=Math.min(start+pageSize,h.length);
    $('history-range').textContent=h.length?fmt(start+1)+'–'+fmt(end)+' من '+fmt(h.length):'0';
    $('history-prev').disabled=page===0;$('history-next').disabled=end>=h.length;
    if(!h.length){list.append(el('p','لا توجد محاولات محفوظة بعد. أكمل تدريباً لتظهر نتيجته هنا.','muted'));return;}
    for(const a of h.slice(start,end)){
      const node=el('article',undefined,'progress-history-item');node.append(el('h3',a.title),el('p',date(a.created_at),'muted small'),el('p','النتيجة الأصلية: '+fmt(a.percentage)+'% — صحيح '+fmt(a.correct)+'، خطأ '+fmt(a.incorrect)+' من '+fmt(a.total)));
      if(!a.current)node.append(el('p','محاولة تاريخية (الإصدار السابق أو محتوى غير متاح)','progress-stale small'));
      if(a.remedial_count)node.append(el('p','التدريبات العلاجية الناجحة: '+fmt(a.remedial_correct)+' / '+fmt(a.remedial_count),'progress-good small'));
      list.append(node);
    }
  }
  function render(catalog,s){
    $('p-lessons').textContent=fmt(s.lessons_done)+' / '+fmt(s.lessons_total);$('p-opened').textContent=fmt(s.lessons_opened);$('p-exercises').textContent=fmt(s.exercises_done)+' / '+fmt(s.exercises_total);$('p-average').textContent=s.average===null?'—':fmt(s.average)+'%';$('p-attempts').textContent=fmt(s.attempts_count);$('p-remedial').textContent=fmt(s.remedial_correct)+' / '+fmt(s.remedial_count);$('p-simulated').textContent=s.remedial_simulated?'منها '+fmt(s.remedial_simulated)+' نتيجة محاكية':'';$('p-last').textContent=s.last?'آخر نشاط محفوظ: '+date(s.last):'لا يوجد نشاط محفوظ على هذا الجهاز بعد.';
    const subjects=$('progress-subjects');subjects.replaceChildren();if(!s.subjects.length)subjects.append(el('p','لا توجد دروس منشورة متاحة حالياً.','muted'));
    for(const sub of s.subjects){const article=el('article',undefined,'progress-subject'),p=el('progress');p.max=sub.total||1;p.value=sub.done;p.setAttribute('aria-label','إنجاز '+sub.name);article.append(el('h3',sub.name),el('p',fmt(sub.done)+' من '+fmt(sub.total)+' درس — '+fmt(Math.round(sub.done/sub.total*100))+'%','muted small'),p);
      const details=el('details');details.append(el('summary','عرض الدروس'));for(const l of catalog.filter(x=>x.subject_id===sub.subject_id)){const item=s.completed.get(l.lesson_id),row=el('div',undefined,'progress-lesson'),a=el('a',l.title);a.href='/student/lesson.html?'+new URLSearchParams({lesson_id:l.lesson_id});row.append(a,el('span',item.done?'✓ منجز':item.exercises_total?'التدريبات '+fmt(item.exercises_done)+'/'+fmt(item.exercises_total):item.opened?'تم فتحه':'لم يبدأ',item.done?'progress-good small':'muted small'));details.append(row);}article.append(details);subjects.append(article);}
    renderHistory();content.hidden=false;
  }
  async function load(){
    if(session.hidden||loading)return;const run=++epoch,s=api.getProgressScope();clear();if(!s){status.textContent='لا يمكن تحديد نطاق الحساب. أعد تسجيل الدخول.';return;}
    loading=true;refresh.disabled=true;status.textContent='جاري استرجاع التقدم المحلي والمحتوى المنشور...';const active=()=>run===epoch&&!session.hidden&&api.getProgressScope()===s;
    try{const {data}=await api.request('/api/student/progress/catalog');if(!active())return;store.validateCatalog(data);const records=await store.read(s);if(!active())return;summary=store.summarize(data,records);displayScope=s;render(data,summary);status.textContent='';}
    catch(e){if(!active())return;clear();if([401,403].includes(e.status)){location.replace('/auth/student-login.html');return;}status.textContent='تعذر استرجاع التقدم. تأكد من الاتصال ومن سماح المتصفح بالتخزين المحلي ثم أعد المحاولة.';}
    finally{if(run===epoch){loading=false;refresh.disabled=false;}}
  }
  $('history-prev').addEventListener('click',()=>{if(page>0){page--;renderHistory();}});$('history-next').addEventListener('click',()=>{if(summary&&(page+1)*pageSize<summary.history.length){page++;renderHistory();}});refresh.addEventListener('click',load);
  new MutationObserver(()=>{if(session.hidden){epoch++;loading=false;refresh.disabled=false;clear();setMenu(false);status.textContent='';}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  if(!session.hidden)load();
})();
