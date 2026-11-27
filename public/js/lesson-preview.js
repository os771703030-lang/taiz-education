(() => {
  'use strict';
  const {request}=window.TaizAPI,$=id=>document.getElementById(id),session=$('session-content');let generation=0;
  const id=new URLSearchParams(location.search).get('lesson_id');
  async function load(){const run=++generation;$('preview-content').hidden=true;$('preview-status').hidden=false;$('retry-preview').hidden=true;$('preview-status').textContent='جاري تحميل الدرس...';
    try{if(!id||!/^[1-9]\d{0,19}$/.test(id))throw new Error('معرف الدرس غير صالح.');
      const {data:lesson}=await request('/api/teacher/lessons/'+encodeURIComponent(id));if(run!==generation||session.hidden)return;
      const query=new URLSearchParams({grade_name:lesson.grade_name,subject_id:lesson.subject_id});const {data:course}=await request('/api/teacher/courses/details?'+query);if(run!==generation||session.hidden)return;
      $('back-course').href='/teacher/course.html?'+query;$('course-label').textContent=course.subject_name+' – الصف '+course.grade_name;
      $('lesson-title').textContent=lesson.title;$('unit-name').textContent=lesson.unit_name||'';$('lesson-date').textContent=lesson.lesson_date;
      const draft=lesson.status==='draft';$('lesson-state').textContent=draft?'مسودة':'منشور';$('lesson-state').className='lesson-state '+(draft?'draft':'published');
      $('lesson-body').textContent=lesson.body||'لا يوجد محتوى نصي لهذا الدرس.';
      window.TaizLessonFiles.bind(id,false);
      window.TaizLessonExercises.bind(id,false);window.TaizLessonPublication.bind(id);
      $('edit-lesson').href='/teacher/lesson-editor.html?'+new URLSearchParams({lesson_id:id});$('edit-lesson').hidden=false;$('preview-status').hidden=true;$('preview-content').hidden=false;
    }catch(error){if(run!==generation||session.hidden)return;if(error.status===401||error.status===403){location.replace('/auth/teacher-login.html');return;}$('preview-status').textContent=error.message;$('retry-preview').hidden=false;}
  }
  $('retry-preview').addEventListener('click',load);new MutationObserver(()=>{if(session.hidden){generation++;window.TaizLessonFiles.reset();window.TaizLessonExercises.reset();window.TaizLessonPublication.reset();}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});if(!session.hidden)load();
})();
