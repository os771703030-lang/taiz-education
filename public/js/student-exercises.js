(() => {
  'use strict';
  const $=id=>document.getElementById(id), {request}=window.TaizAPI;
  const list=$('student-exercise-list'),note=$('exercise-note'),retry=$('retry-exercises'),refresh=$('refresh-exercises');
  const isId=id=>typeof id==='string'&&/^[1-9]\d{0,19}$/.test(id)&&BigInt(id)<=18446744073709551615n;
  let lessonId=null,generation=0,loading=false,loaded=false;
  function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
  function card(item,index){
    const article=el('article','student-exercise-card');article.append(el('p','muted small','التدريب '+(index+1).toLocaleString('ar')),el('h3','',item.title),el('p','muted','عدد الأسئلة: '+item.questions_count.toLocaleString('ar')));
    if(item.questions_count){const a=el('a','button primary','ابدأ التدريب');a.href='/student/exercise.html?'+new URLSearchParams({exercise_id:item.exercise_id});article.append(a);}
    else article.append(el('p','muted small','لا توجد أسئلة متاحة في هذا التدريب.'));
    return article;
  }
  function reset(){generation++;lessonId=null;loading=loaded=false;list.replaceChildren();list.setAttribute('aria-busy','false');note.textContent='';retry.hidden=true;refresh.disabled=false;}
  function bind(id,count){reset();lessonId=id;note.textContent=count?'افتح تبويب التدريبات لاسترجاع القائمة.':'لا توجد تدريبات منشورة بحسب بيانات الدرس.';}
  async function load(){
    if(!lessonId||loading||$('session-content').hidden||$('panel-exercises').hidden)return;
    const run=++generation,id=lessonId;loading=true;loaded=false;refresh.disabled=true;retry.hidden=true;list.replaceChildren();list.setAttribute('aria-busy','true');note.textContent='جاري استرجاع التدريبات...';
    try{
      const {data}=await request('/api/student/lessons/'+encodeURIComponent(id)+'/exercises');
      if(run!==generation||$('session-content').hidden)return;
      const seen=new Set();if(!Array.isArray(data))throw new Error('بيانات التدريبات غير صالحة.');
      for(const item of data){if(!item||!isId(item.exercise_id)||seen.has(item.exercise_id)||item.lesson_id!==id||typeof item.title!=='string'||!Number.isSafeInteger(item.questions_count)||item.questions_count<0)throw new Error('بيانات التدريبات غير صالحة.');seen.add(item.exercise_id);}
      const fragment=document.createDocumentFragment();data.forEach((item,i)=>fragment.append(card(item,i)));list.replaceChildren(fragment);
      const count=data.length.toLocaleString('ar');$('exercise-count').textContent='('+count+')';$('tab-exercises').textContent='التدريبات ('+count+')';note.textContent=data.length?'اختر تدريباً للبدء.':'لا توجد تدريبات منشورة لهذا الدرس.';loaded=true;
    }catch(error){if(run!==generation||$('session-content').hidden)return;if([401,403].includes(error.status)){location.replace('/auth/student-login.html');return;}note.textContent=error.status===404?'هذا الدرس أو تدريباته غير متاحة حالياً.':error.message;retry.hidden=false;}
    finally{if(run===generation){loading=false;refresh.disabled=false;list.setAttribute('aria-busy','false');}}
  }
  refresh.addEventListener('click',load);retry.addEventListener('click',load);
  window.TaizStudentExercises={bind,reset,open:()=>{if(!loaded)load();}};
})();
