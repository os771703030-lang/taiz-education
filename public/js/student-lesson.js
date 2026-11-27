(() => {
  'use strict';
  const {request}=window.TaizAPI, $=id=>document.getElementById(id);
  const session=$('session-content'), sidebar=$('student-sidebar'), menu=$('menu-toggle'), nav=$('student-nav');
  const region=$('lesson-region'),content=$('lesson-content'),status=$('lesson-status'),refresh=$('refresh-lesson'),retry=$('retry-lesson');
  const params=new URLSearchParams(location.search), lessonId=params.get('lesson_id');
  const isId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  const valid=params.size===1&&isId(lessonId);
  const tabs=['content','files','exercises'];
  const studentFiles=window.TaizStudentFiles, studentExercises=window.TaizStudentExercises;
  let generation=0,loading=false;
  const fmt=n=>{if(!Number.isSafeInteger(n)||n<0)throw new Error('بيانات الإحصائيات غير صالحة.');return n.toLocaleString('ar');};
  function setMenu(open){sidebar.classList.toggle('menu-open',open);menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setMenu(!sidebar.classList.contains('menu-open')));
  nav.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('menu-open')){setMenu(false);menu.focus();}});
  function selectTab(name,focus=false){
    for(const key of tabs){const active=key===name,tab=$('tab-'+key);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;$('panel-'+key).hidden=!active;}
    if(name==='files'&&!content.hidden&&!session.hidden)studentFiles.open();else studentFiles.closePreview();
    if(name==='exercises'&&!content.hidden&&!session.hidden)studentExercises.open();
    if(focus)$('tab-'+name).focus();
  }
  for(const [index,key] of tabs.entries()){
    const tab=$('tab-'+key);tab.addEventListener('click',()=>selectTab(key));
    tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowLeft')next=(index+1)%tabs.length;else if(e.key==='ArrowRight')next=(index+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();selectTab(tabs[next],true);});
  }
  $('go-files').addEventListener('click',()=>selectTab('files',true));
  function linkTo(el,id,label){el.textContent=label;el.removeAttribute('href');el.setAttribute('aria-disabled',String(!id));el.tabIndex=id?0:-1;if(id)el.href='/student/lesson.html?'+new URLSearchParams({lesson_id:id});}
  function resetNav(){linkTo($('previous-lesson'),null,'الدرس السابق');linkTo($('next-lesson'),null,'الدرس التالي');$('lesson-position').textContent='';$('retry-navigation').hidden=true;}
  function clear(){
    content.hidden=true;window.TaizProgress?.resetLesson();studentFiles.reset();studentExercises.reset();retry.hidden=true;resetNav();selectTab('content');
    for(const id of ['lesson-heading','lesson-breadcrumb','lesson-teacher','lesson-date','lesson-body','body-empty','file-note','exercise-note'])$(id).textContent='';
    $('file-count').textContent=$('exercise-count').textContent='—';$('tab-files').textContent='الملفات';$('tab-exercises').textContent='التدريبات';$('body-empty').hidden=$('go-files').hidden=true;
    $('back-course').href='/student/#courses-heading';$('back-course').textContent='العودة إلى مقرراتي';document.title='الدرس | منصة تعز التعليمية';
  }
  function busy(value){loading=value;refresh.disabled=value||!valid;retry.disabled=value;region.setAttribute('aria-busy',String(value));}
  function render(data){
    if(!data||data.lesson_id!==lessonId||!isId(data.subject_id)||!['title','subject_name','grade_name','teacher_name','lesson_date'].every(k=>typeof data[k]==='string')||!(data.body===null||typeof data.body==='string')||!(data.unit_name===null||typeof data.unit_name==='string'))throw new Error('استجابة الدرس غير مكتملة.');
    const files=fmt(data.files_count),exercises=fmt(data.exercises_count),hasBody=Boolean(data.body?.trim());
    $('lesson-heading').textContent=data.title;$('lesson-breadcrumb').textContent=[data.subject_name,'الصف '+data.grade_name,data.unit_name||'دروس أخرى'].join(' / ');
    $('lesson-teacher').textContent='المعلم: '+data.teacher_name;$('lesson-date').textContent='تاريخ الدرس: '+data.lesson_date;
    $('lesson-body').textContent=hasBody?data.body:'';$('body-empty').hidden=hasBody;$('body-empty').textContent=data.files_count?'هذا الدرس يعتمد على الملفات التعليمية. انتقل إلى تبويب الملفات.':'لا يوجد شرح نصي متاح حالياً.';
    $('go-files').hidden=!data.files_count;
    $('tab-files').textContent='الملفات ('+files+')';$('tab-exercises').textContent='التدريبات ('+exercises+')';$('file-count').textContent=files;$('exercise-count').textContent=exercises;
    studentFiles.bind(lessonId,data.files_count);
    studentExercises.bind(lessonId,data.exercises_count);
    $('back-course').href='/student/course.html?'+new URLSearchParams({subject_id:data.subject_id});$('back-course').textContent='العودة إلى مقرر '+data.subject_name;
    document.title=data.title+' | منصة تعز التعليمية';
  }
  function renderNavigation(groups){
    if(!Array.isArray(groups))throw new Error('استجابة ترتيب الدروس غير صالحة.');
    const ordered=[],seen=new Set();
    for(const group of groups){if(!group||!Array.isArray(group.lessons))throw new Error('بيانات الوحدات غير صالحة.');for(const l of group.lessons){if(!l||!isId(l.lesson_id)||seen.has(l.lesson_id)||typeof l.title!=='string')throw new Error('بيانات ترتيب الدروس غير صالحة.');seen.add(l.lesson_id);ordered.push(l);}}
    const index=ordered.findIndex(l=>l.lesson_id===lessonId);
    if(index===-1){const e=new Error('هذا الدرس غير متاح حالياً.');e.status=404;throw e;}
    const previous=ordered[index-1],next=ordered[index+1];
    linkTo($('previous-lesson'),previous?.lesson_id,previous?'السابق: '+previous.title:'الدرس السابق');linkTo($('next-lesson'),next?.lesson_id,next?'التالي: '+next.title:'الدرس التالي');
    $('lesson-position').textContent='الدرس '+fmt(index+1)+' من '+fmt(ordered.length);
  }
  async function load(){
    if(session.hidden||loading)return;
    const run=++generation;clear();
    if(!valid){status.textContent='معرف الدرس غير صالح. عد إلى مقرراتك واختر درساً متاحاً.';busy(false);return;}
    busy(true);status.textContent='جاري تحميل الدرس...';
    try{
      const {data}=await request('/api/student/lessons/'+encodeURIComponent(lessonId));
      if(run!==generation||session.hidden)return;
      render(data);content.hidden=false;window.TaizProgress?.openLesson(data);status.textContent='';$('lesson-position').textContent='جاري تحميل ترتيب الدروس...';
      try{
        const result=await request('/api/student/lessons?'+new URLSearchParams({subject_id:data.subject_id}));
        if(run!==generation||session.hidden)return;
        renderNavigation(result.data);
      }catch(error){
        if(run!==generation||session.hidden)return;
        if([401,403,404].includes(error.status))throw error;
        resetNav();$('lesson-position').textContent='تعذر تحميل ترتيب الدروس. يمكنك متابعة قراءة الدرس.';$('retry-navigation').hidden=false;
      }
    }catch(error){
      if(run!==generation||session.hidden)return;
      clear();if(error.status===401||error.status===403){location.replace('/auth/student-login.html');return;}
      status.textContent=error.status===404?'هذا الدرس غير متاح حالياً. ربما أُلغي نشره أو أنه لا ينتمي إلى مقرراتك.':error.message;retry.hidden=false;
    }finally{if(run===generation)busy(false);}
  }
  refresh.addEventListener('click',load);retry.addEventListener('click',load);$('retry-navigation').addEventListener('click',load);
  new MutationObserver(()=>{if(session.hidden){generation++;busy(false);clear();setMenu(false);}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  if(!session.hidden)load();
})();
