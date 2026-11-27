(() => {
  'use strict';
  const {request,message}=window.TaizAPI,$=id=>document.getElementById(id),session=$('session-content');
  const params=new URLSearchParams(location.search);let id=params.get('lesson_id'),grade=params.get('grade_name'),subject=params.get('subject_id'),saving=false,ready=false,draft=true,generation=0,dirty=false;
  const idValid=v=>typeof v==='string'&&/^[1-9]\d{0,19}$/.test(v);
  const fields=['lesson-title','unit-name','lesson-date','lesson-body'];
  const query=()=>new URLSearchParams({grade_name:grade||'',subject_id:subject||''});
  const endpoint=()=>'/api/teacher/lessons/'+encodeURIComponent(id);
  const dateToday=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  function lock(){for(const name of fields)$(name).readOnly=saving||!draft;$('save-lesson').disabled=!ready||saving||!draft;$('save-lesson').textContent=saving?'جاري الحفظ...':'حفظ كمسودة';}
  function count(){$('title-count').textContent=Array.from($('lesson-title').value).length+' / 200';}
  function setCourse(data){grade=data.grade_name;subject=String(data.subject_id);$('back-course').href='/teacher/course.html?'+query();}
  function fill(data){setCourse(data);id=String(data.lesson_id);draft=data.status==='draft';$('editor-heading').textContent=draft?'تعديل الدرس':'عرض الدرس المنشور';$('lesson-state').className='lesson-state '+(draft?'draft':'published');$('lesson-state').textContent=draft?'مسودة':'منشور';$('lesson-title').value=data.title;$('unit-name').value=data.unit_name||'';$('lesson-date').value=data.lesson_date;$('lesson-body').value=data.body||'';$('files-count').textContent='('+data.files_count+')';$('exercises-count').textContent='('+data.exercises_count+')';$('preview-lesson').href='/teacher/lesson-preview.html?'+new URLSearchParams({lesson_id:id});$('preview-lesson').hidden=false;dirty=false;count();window.TaizLessonFiles.bind(id,draft);window.TaizLessonExercises.bind(id,draft);window.TaizLessonPublication.bind(id,()=>dirty||saving||!ready||!!window.TaizTeacherAI?.busy());window.TaizTeacherAI?.mount('lesson',draft?id:null,id,()=>ready&&draft&&!saving&&!dirty&&!session.hidden,(text,mode)=>{if(!ready||!draft||saving||dirty||session.hidden)return false;const body=$('lesson-body');body.value=mode==='append'?(body.value+'\n\n'+text).trim():text;body.dispatchEvent(new Event('input',{bubbles:true}));return true;});}
  function fail(error){if(error.status===401||error.status===403){location.replace('/auth/teacher-login.html');return true;}return false;}
  async function load(){const run=++generation;ready=false;lock();$('editor-content').hidden=true;$('editor-status').hidden=false;$('retry-editor').hidden=true;$('editor-status').textContent='جاري تحميل البيانات...';
    try{
      if(id!==null){if(!idValid(id))throw new Error('معرف الدرس غير صالح.');const {data}=await request(endpoint());if(run!==generation||session.hidden)return;fill(data);}
      else{window.TaizTeacherAI?.reset();if(!grade||!idValid(subject))throw new Error('لم يتم تحديد مقرر صالح.');$('lesson-date').value=dateToday();}
      const {data:course}=await request('/api/teacher/courses/details?'+query());if(run!==generation||session.hidden)return;
      setCourse(course);$('course-label').textContent=course.subject_name+' – الصف '+course.grade_name;ready=true;lock();$('editor-status').hidden=true;$('editor-content').hidden=false;
    }catch(error){if(run!==generation||session.hidden)return;if(fail(error))return;$('editor-status').textContent=error.message;$('retry-editor').hidden=false;}
  }
  for(const name of fields)$(name).addEventListener('input',()=>{dirty=true;count();});
  $('lesson-form').addEventListener('submit',async event=>{
    event.preventDefault();if(!ready||saving||!draft||session.hidden)return;
    const title=$('lesson-title').value.trim(),unit=$('unit-name').value.trim(),body=$('lesson-body').value,date=$('lesson-date').value;
    if(!title||Array.from(title).length>200||Array.from(unit).length>150||!date){message($('editor-message'),'يرجى إدخال عنوان وتاريخ صالحين والتحقق من طول الحقول.');return;}
    const payload={title,unit_name:unit||null,body:body.trim()?body:null,lesson_date:date};const creating=id===null;
    if(creating)Object.assign(payload,{grade_name:grade,subject_id:subject});
    saving=true;lock();message($('editor-message'),'');
    try{const {data}=await request(creating?'/api/teacher/lessons':endpoint(),{method:creating?'POST':'PATCH',data:payload});
      if(session.hidden)return;fill(data);if(creating)history.replaceState(null,'','/teacher/lesson-editor.html?'+new URLSearchParams({lesson_id:id}));message($('editor-message'),creating?'تم حفظ المسودة. يمكنك متابعة إعداد الدرس هنا.':'تم حفظ تعديلات الدرس.',true);
    }catch(error){if(fail(error))return;message($('editor-message'),error.message+(creating&&!error.status?' تحقق من قائمة الدروس قبل إعادة المحاولة لتجنب تكرار الدرس.':''));}
    finally{saving=false;lock();}
  });
  // Avoid accidentally abandoning unsaved edits; browser supplies the confirmation text.
  window.addEventListener('beforeunload',e=>{if(dirty||saving||window.TaizLessonFiles.busy()||window.TaizLessonExercises.busy()||window.TaizLessonPublication.busy()){e.preventDefault();e.returnValue='';}});
  $('retry-editor').addEventListener('click',load);new MutationObserver(()=>{if(session.hidden){generation++;ready=false;lock();window.TaizTeacherAI?.reset();window.TaizLessonFiles.reset();window.TaizLessonExercises.reset();window.TaizLessonPublication.reset();}else load();}).observe(session,{attributes:true,attributeFilter:['hidden']});if(!session.hidden)load();
})();
