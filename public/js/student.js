(() => {
  'use strict';
  const {request}=window.TaizAPI, $=id=>document.getElementById(id);
  const session=$('session-content'), sidebar=$('student-sidebar'), menu=$('menu-toggle'), nav=$('student-nav');
  const list=$('courses-list'), region=$('courses-region'), status=$('courses-status'), refresh=$('refresh-courses'), retry=$('retry-courses');
  let generation=0, loading=false;
  function setMenu(open){sidebar.classList.toggle('menu-open',open);menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setMenu(!sidebar.classList.contains('menu-open')));
  nav.addEventListener('click',e=>{if(e.target.closest('a'))setMenu(false);});
  sidebar.addEventListener('keydown',e=>{if(e.key==='Escape'&&sidebar.classList.contains('menu-open')){setMenu(false);menu.focus();}});
  function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
  const validId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  const count=n=>{if(!Number.isSafeInteger(n)||n<0)throw new Error('بيانات الإحصائيات غير صالحة.');return n;};
  const fmt=n=>count(n).toLocaleString('ar');
  function card(c){
    if(!validId(c.subject_id)||typeof c.subject_name!=='string'||typeof c.grade_name!=='string')throw new Error('بيانات المقرر غير صالحة.');
    const article=node('article',undefined,'student-course-card'), head=node('div',undefined,'course-card-heading');
    const symbol=node('span','▤','student-subject-symbol');symbol.setAttribute('aria-hidden','true');
    const titles=node('div');titles.append(node('h3',c.subject_name),node('p','الصف '+c.grade_name,'muted small'));head.append(symbol,titles);
    const stats=node('div',undefined,'student-card-stats');stats.append(node('span','الدروس: '+fmt(c.lessons_count)),node('span','التدريبات: '+fmt(c.exercises_count)));
    const link=node('a','فتح المقرر','button primary');link.href='/student/course.html?'+new URLSearchParams({subject_id:c.subject_id});link.setAttribute('aria-label','فتح مقرر '+c.subject_name);
    article.append(head,stats,link);return article;
  }
  function clear(){list.replaceChildren();$('empty-courses').hidden=true;retry.hidden=true;$('school-name').textContent='';for(const id of ['stat-courses','stat-lessons','stat-exercises'])$(id).textContent='—';}
  function busy(value){loading=value;refresh.disabled=value;retry.disabled=value;region.setAttribute('aria-busy',String(value));}
  async function load(){
    if(session.hidden||loading)return;
    const run=++generation;clear();busy(true);status.textContent='جاري تحميل المقررات...';
    try{
      const {data,summary,school_name}=await request('/api/student/courses');
      if(run!==generation||session.hidden)return;
      if(!Array.isArray(data)||!summary||typeof school_name!=='string')throw new Error('استجابة المقررات غير مكتملة.');
      const cards=data.map(card), totals=[fmt(summary.courses_count),fmt(summary.lessons_count),fmt(summary.exercises_count)];
      $('school-name').textContent=school_name;
      ['stat-courses','stat-lessons','stat-exercises'].forEach((id,i)=>$(id).textContent=totals[i]);
      list.append(...cards);$('empty-courses').hidden=data.length!==0;status.textContent='';
    }catch(error){
      if(run!==generation||session.hidden)return;
      clear();if(error.status===401){location.replace('/auth/student-login.html');return;}
      status.textContent=error.message;retry.hidden=false;
    }finally{if(run===generation)busy(false);}
  }
  refresh.addEventListener('click',load);retry.addEventListener('click',load);
  new MutationObserver(()=>{if(session.hidden){generation++;busy(false);clear();setMenu(false);}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});
  if(!session.hidden)load();
})();
