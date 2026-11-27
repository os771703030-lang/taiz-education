(() => {
  'use strict';
  const {request,message} = window.TaizAPI;
  const $ = id => document.getElementById(id);
  const form = $('register-form'), school = $('school'), grade = $('grade'), section = $('section'), submit = $('submit'), feedback = $('form-message'), status = $('school-status');
  let classes = [], revision = 0, busy = false, schoolsLoading = false;
  const role = () => document.body.dataset.authRole;
  const student = role() === 'student';
  const add = (select, value, label) => select.add(new Option(label, value));
  const reset = (select, label) => { select.replaceChildren(new Option(label, '')); select.disabled = true; };
  function refresh() { submit.disabled = busy || schoolsLoading || !school.value || (role() === 'student' && !section.value); }
  function fillSections() {
    reset(section,'اختر الشعبة');
    const items = classes.filter(c => c.grade_name === grade.value);
    for (const c of items) add(section,String(c.class_id),c.section_name);
    section.disabled = items.length === 0;
    if (items.length === 1) section.value = String(items[0].class_id);
    refresh();
  }
  async function loadClasses() {
    const ticket = ++revision; classes = [];
    if (student) { reset(grade,'اختر الصف'); reset(section,'اختر الشعبة'); }
    status.textContent = ''; refresh();
    if (!student || !school.value) return;
    status.textContent = 'جاري تحميل الصفوف والشعب...';
    try {
      const result = await request('/api/schools/'+encodeURIComponent(school.value)+'/classes');
      if(ticket !== revision) return;
      classes = result.data;
      for (const g of new Set(classes.map(c=>c.grade_name))) add(grade,g,g);
      grade.disabled = classes.length === 0;
      status.textContent = classes.length ? '' : 'لا توجد صفوف مسجلة لهذه المدرسة بعد.';
      if (grade.options.length === 2) { grade.selectedIndex=1; fillSections(); }
    } catch(error) { if(ticket === revision) status.textContent = error.message + ' أعد اختيار المدرسة للمحاولة.'; }
    finally { if(ticket === revision) refresh(); }
  }
  async function loadSchools() {
    ++revision; schoolsLoading = true; reset(school,'جاري تحميل المدارس...'); $('retry-schools').hidden=true; refresh();
    try {
      const result = await request('/api/schools'); reset(school,'اختر المدرسة');
      for (const s of result.data) add(school,String(s.school_id),s.name);
      school.disabled = result.data.length===0;
      status.textContent = result.data.length ? '' : 'لا توجد مدارس مسجلة حالياً. يلزم إضافة بيانات مدرسية تجريبية أولاً.';
      $('retry-schools').hidden = result.data.length !== 0;
    } catch(error) { reset(school,'تعذر تحميل المدارس'); status.textContent=error.message; $('retry-schools').hidden=false; }
    finally { schoolsLoading=false; refresh(); }
  }
  school.addEventListener('change',loadClasses); if(student){grade.addEventListener('change',fillSections); section.addEventListener('change',refresh);} $('retry-schools').addEventListener('click',loadSchools);
  form.addEventListener('submit',async event=>{
    event.preventDefault(); if(busy || submit.disabled) return;
    message(feedback,''); const b = Object.fromEntries(new FormData(form));
    if (b.password!==b.confirm_password) { message(feedback,'تأكيد كلمة المرور غير مطابق.'); return; }
    if(new TextEncoder().encode(b.password).length>72) {message(feedback,'كلمة المرور يجب ألا تتجاوز 72 بايت.');return;}
    const data={role:role(),school_id:school.value,full_name:b.full_name,username:b.username,password:b.password,confirm_password:b.confirm_password,phone:b.phone.trim()||null,email:b.email.trim()||null};
    if(role()==='student') data.class_id=section.value;
    busy=true;refresh();
    try { await request('/api/auth/register',{method:'POST',data}); location.replace('/auth/'+role()+'-login.html?registered=1'); }
    catch(error) {message(feedback,[error.message,...(error.details||[]).map(x=>x.message)].join('\n'));}
    finally {busy=false;refresh();}
  });
  loadSchools();
})();
