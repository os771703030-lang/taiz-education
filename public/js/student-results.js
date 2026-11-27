(() => {
  'use strict';
  const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ar');
  let result=null;
  const remedial=window.TaizStudentRemedial;
  function el(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
  function validate(data,training,questions,payload){
    const fail=()=>{throw new Error('استجابة التصحيح غير صالحة. حاول مجدداً.');};
    if(!data||data.exercise_id!==training.exercise_id||data.lesson_id!==training.lesson_id||data.title!==training.title||data.total_questions!==questions.length||!Array.isArray(data.results)||data.results.length!==questions.length)fail();
    const answers=new Map(payload.answers.map(a=>[a.question_id,a.selected_answer]));
    for(let i=0;i<questions.length;i++){
      const q=questions[i],r=data.results[i],chosen=answers.get(q.question_id);
      if(!r||r.question_id!==q.question_id||r.question_text!==q.question_text||r.selected_answer!==chosen||!q.options.some(o=>o.id===chosen&&o.text===r.selected_answer_text)||!q.options.some(o=>o.id===r.correct_answer&&o.text===r.correct_answer_text)||r.is_correct!==(chosen===r.correct_answer)||!(r.explanation===null||typeof r.explanation==='string')||!(r.concept===null||typeof r.concept==='string'))fail();
    }
    const correct=data.results.filter(r=>r.is_correct).length;
    if(data.correct_count!==correct||data.incorrect_count!==questions.length-correct||data.percentage!==Math.round(correct/questions.length*100))fail();
    return data;
  }
  function render(){
    const list=$('result-list');remedial.detach();list.replaceChildren();if(!result)return;
    const filter=$('result-filter').value;
    result.results.forEach((r,i)=>{
      if(filter==='wrong'&&r.is_correct||filter==='correct'&&!r.is_correct)return;
      const item=el('article','result-item '+(r.is_correct?'result-correct':'result-wrong'));
      item.append(el('h3','', 'السؤال '+fmt(i+1)+' — '+(r.is_correct?'✓ صحيحة':'✕ خاطئة')),el('p','result-text',r.question_text),el('p','result-choice '+(r.is_correct?'good':'bad'),'إجابتك: '+r.selected_answer_text),el('p','result-choice good','الإجابة الصحيحة: '+r.correct_answer_text));
      if(r.explanation&&r.explanation.trim()){const explain=el('div','teacher-explanation');explain.append(el('strong','','تفسير المعلم'),el('p','result-text',r.explanation));item.append(explain);}else item.append(el('p','muted small','لم يضف المعلم تفسيراً لهذا السؤال.'));
      if(!r.is_correct)remedial.mount(item,r.question_id);
      list.append(item);
    });
    if(!list.children.length)list.append(el('p','muted','لا توجد إجابات ضمن هذا التصنيف.'));
  }
  function show(data,localAttempt){const {attempt,...traditional}=data;result=traditional;remedial.begin(data,localAttempt);$('result-filter').value='all';$('result-percent').textContent=fmt(data.percentage)+'%';$('result-ring').setAttribute('stroke-dasharray',`${data.correct_count/data.total_questions*100} 100`);$('result-ring').parentElement.setAttribute('aria-label','النتيجة '+fmt(data.percentage)+' بالمئة');$('result-total').textContent=fmt(data.total_questions);$('result-correct').textContent=fmt(data.correct_count);$('result-incorrect').textContent=fmt(data.incorrect_count);render();}
  function reset(){remedial.reset();result=null;$('result-list').replaceChildren();$('result-filter').value='all';for(const id of ['result-percent','result-total','result-correct','result-incorrect'])$(id).textContent='';$('result-ring').setAttribute('stroke-dasharray','0 100');}
  $('result-filter').addEventListener('change',render);
  window.TaizStudentResults={validate,show,reset};
})();
