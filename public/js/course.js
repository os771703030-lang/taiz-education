(() => {
  'use strict';
  const {request,message}=window.TaizAPI, $=id=>document.getElementById(id), session=$('session-content');
  let generation=0, selected=null, deleting=false;
  const idValid=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id);
  const query=new URLSearchParams(location.search), grade=query.get('grade_name'), subject=query.get('subject_id');
  const courseQuery=new URLSearchParams({grade_name:grade||'',subject_id:subject||''});
  const link=(page,id)=>'/teacher/'+page+'?'+new URLSearchParams({lesson_id:id});
  function node(tag,text,cls){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;}
  function render(lessons){
    const list=$('lessons-list');list.replaceChildren();$('empty-lessons').hidden=lessons.length!==0;
    $('stat-lessons').textContent=lessons.length;$('stat-published').textContent=lessons.filter(l=>l.status==='published').length;$('stat-drafts').textContent=lessons.filter(l=>l.status==='draft').length;
    $('stat-exercises').textContent=lessons.reduce((n,l)=>n+Number(l.exercises_count||0),0);
    for(const lesson of lessons){
      const card=node('article',undefined,'panel lesson-card'),head=node('div',undefined,'lesson-card-head');
      head.append(node('h3',lesson.title),node('span',lesson.status==='published'?'منشور':'مسودة','lesson-state '+(lesson.status==='published'?'published':'draft')));card.append(head);
      if(lesson.unit_name)card.append(node('p',lesson.unit_name,'muted'));
      card.append(node('p','تاريخ الدرس: '+lesson.lesson_date,'small muted'),node('p',`${lesson.files_count} ملفات · ${lesson.exercises_count} تدريبات`,'small muted'));
      const actions=node('div',undefined,'lesson-actions');
      const preview=node('a','معاينة','button secondary');preview.href=link('lesson-preview.html',lesson.lesson_id);actions.append(preview);
      if(lesson.status==='draft'){
        const edit=node('a','تعديل','button secondary');edit.href=link('lesson-editor.html',lesson.lesson_id);actions.append(edit);
        const del=node('button','حذف','button danger');del.type='button';del.disabled=Number(lesson.files_count)>0||Number(lesson.exercises_count)>0;
        if(del.disabled)del.title='أزل الملفات والتدريبات المرتبطة بالدرس أولاً.';
        del.addEventListener('click',()=>{selected=lesson;$('delete-question').textContent='هل أنت متأكد من حذف درس «'+lesson.title+'»؟';message($('delete-message'),'');$('delete-dialog').showModal();});actions.append(del);
      }
      card.append(actions);list.append(card);
    }
  }
  async function load(){
    const run=++generation, status=$('course-status');$('course-content').hidden=true;$('retry-course').hidden=true;status.hidden=false;status.textContent='جاري تحميل المقرر والدروس...';
    if(!grade||!idValid(subject)){status.textContent='لم يتم تحديد مقرر صالح. عد إلى مقرراتي واختر المقرر.';return;}
    try{
      const [course,lessons]=await Promise.all([request('/api/teacher/courses/details?'+courseQuery),request('/api/teacher/lessons?'+courseQuery)]);
      if(run!==generation||session.hidden)return;
      $('course-title').textContent=course.data.subject_name+' – الصف '+course.data.grade_name;
      $('new-lesson').href='/teacher/lesson-editor.html?'+courseQuery;
      render(lessons.data);status.hidden=true;$('course-content').hidden=false;
    }catch(error){if(run!==generation||session.hidden)return;if(error.status===401||error.status===403){location.replace('/auth/teacher-login.html');return;}status.textContent=error.message;$('retry-course').hidden=false;}
  }
  const dialog=$('delete-dialog');$('cancel-delete').addEventListener('click',()=>{if(!deleting)dialog.close();});dialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault();});dialog.addEventListener('close',()=>{selected=null;});
  $('confirm-delete').addEventListener('click',async()=>{
    if(deleting||!selected)return;deleting=true;$('confirm-delete').disabled=true;$('cancel-delete').disabled=true;message($('delete-message'),'');
    try{await request('/api/teacher/lessons/'+encodeURIComponent(selected.lesson_id),{method:'DELETE'});dialog.close();message($('list-message'),'تم حذف مسودة الدرس.',true);await load();}
    catch(error){if(error.status===401||error.status===403){location.replace('/auth/teacher-login.html');return;}message($('delete-message'),error.message);}
    finally{deleting=false;$('confirm-delete').disabled=false;$('cancel-delete').disabled=false;}
  });
  $('retry-course').addEventListener('click',load);new MutationObserver(()=>{if(session.hidden){generation++;if(dialog.open&&!deleting)dialog.close();}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});if(!session.hidden)load();
})();
