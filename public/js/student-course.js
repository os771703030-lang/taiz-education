(() => {
  'use strict';
  const {request}=window.TaizAPI, $=id=>document.getElementById(id);
  const session=$('session-content'), sidebar=$('student-sidebar'), menu=$('menu-toggle'), nav=$('student-nav');
  const region=$('course-region'), content=$('course-content'), status=$('course-status'), refresh=$('refresh-course'), retry=$('retry-course');
  let generation=0, loading=false;
  function setMenu(open){sidebar.classList.toggle('menu-open',open);menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setMenu(!sidebar.classList.contains('menu-open')));
  nav.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('menu-open')){setMenu(false);menu.focus();}});
  const params=new URLSearchParams(location.search), subject=params.get('subject_id');
  const valid=params.size===1&&typeof subject==='string'&&/^[1-9]\d{0,19}$/.test(subject)&&BigInt(subject)<=18446744073709551615n;
  const fmt=n=>{if(!Number.isSafeInteger(n)||n<0)throw new Error('بيانات الإحصائيات غير صالحة.');return n.toLocaleString('ar');};
  function clear(){content.hidden=true;retry.hidden=true;$('course-heading').textContent='';$('course-grade').textContent='';$('stat-units').textContent=$('stat-lessons').textContent=$('stat-exercises').textContent='—';$('units-list').replaceChildren();$('lessons-empty').hidden=true;document.title='المقرر الدراسي | منصة تعز التعليمية';}
  function busy(value){loading=value;refresh.disabled=value||!valid;retry.disabled=value;region.setAttribute('aria-busy',String(value));}
  const isId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  function element(tag,text,cls){const el=document.createElement(tag);if(text!==null)el.textContent=text;if(cls)el.className=cls;return el;}
  function renderUnits(groups,summary){
    if(!Array.isArray(groups)||!summary||summary.units_count!==groups.length)throw new Error('استجابة الدروس غير مكتملة.');
    const frag=document.createDocumentFragment(),seen=new Set();
    groups.forEach((group,i)=>{
      if(!group||!(group.unit_name===null||typeof group.unit_name==='string')||!Array.isArray(group.lessons)||!group.lessons.length)throw new Error('بيانات الوحدة غير صالحة.');
      const details=element('details',null,'student-unit');details.open=i===0;
      const heading=element('summary',group.unit_name||'دروس أخرى');heading.append(element('span','عدد الدروس: '+fmt(group.lessons.length),'student-unit-count'));details.append(heading);
      const list=element('ul',null,'student-unit-list');
      for(const lesson of group.lessons){
        if(!lesson||!isId(lesson.lesson_id)||seen.has(lesson.lesson_id)||typeof lesson.title!=='string'||typeof lesson.teacher_name!=='string'||typeof lesson.lesson_date!=='string')throw new Error('بيانات الدرس غير صالحة.');
        seen.add(lesson.lesson_id);
        const li=element('li',null,'student-lesson-card'), info=element('div',null);
        info.append(element('h3',lesson.title),element('p','المعلم: '+lesson.teacher_name+' · '+lesson.lesson_date,'muted small'),element('p','الملفات: '+fmt(lesson.files_count)+' · التدريبات: '+fmt(lesson.exercises_count),'muted small'));
        const link=element('a','فتح الدرس','button secondary');link.href='/student/lesson.html?'+new URLSearchParams({lesson_id:lesson.lesson_id});link.setAttribute('aria-label','فتح الدرس: '+lesson.title);li.append(info,link);list.append(li);
      }
      details.append(list);frag.append(details);
    });
    if(seen.size!==summary.lessons_count)throw new Error('إحصائيات الدروس غير متطابقة.');
    $('units-list').replaceChildren(frag);$('lessons-empty').hidden=groups.length!==0;$('stat-units').textContent=fmt(summary.units_count);
  }
  async function load(){
    if(session.hidden||loading)return;
    const run=++generation;clear();
    if(!valid){status.textContent='معرف المقرر غير صالح. عد إلى مقرراتك واختر أحد المقررات المتاحة.';busy(false);return;}
    busy(true);status.textContent='جاري تحميل المقرر...';
    try{
      const query=new URLSearchParams({subject_id:subject});
      const [{data},lessonList]=await Promise.all([request('/api/student/courses/details?'+query),request('/api/student/lessons?'+query)]);
      if(run!==generation||session.hidden)return;
      if(!data||data.subject_id!==subject||typeof data.subject_name!=='string'||typeof data.grade_name!=='string')throw new Error('استجابة المقرر غير مكتملة.');
      const lessons=fmt(lessonList.summary?.lessons_count),exercises=fmt(data.exercises_count);
      renderUnits(lessonList.data,lessonList.summary);
      $('course-heading').textContent='مقرر '+data.subject_name;$('course-grade').textContent='الصف '+data.grade_name;
      $('stat-lessons').textContent=lessons;$('stat-exercises').textContent=exercises;
      document.title=data.subject_name+' | منصة تعز التعليمية';content.hidden=false;status.textContent='';
    }catch(error){
      if(run!==generation||session.hidden)return;
      clear();if(error.status===401||error.status===403){location.replace('/auth/student-login.html');return;}
      status.textContent=error.status===404?'المقرر غير متاح حالياً. ربما أُلغي نشر آخر درس فيه. يمكنك تحديث الصفحة أو العودة إلى مقرراتك.':error.message;
      retry.hidden=false;
    }finally{if(run===generation)busy(false);}
  }
  refresh.addEventListener('click',load);retry.addEventListener('click',load);
  new MutationObserver(()=>{if(session.hidden){generation++;busy(false);clear();setMenu(false);}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  if(!session.hidden)load();
})();
