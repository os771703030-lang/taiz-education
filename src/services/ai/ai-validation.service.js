'use strict';
const {AIError}=require('../../utils/ai-error');
// Heuristic screen, NOT a moderation model, PII anonymizer or scientific verifier.
// Only known educational fields are scanned. Extra user/DB fields never enter prompts.
const fields=['grade_name','subject_name','unit_name','lesson_title','lesson_content','exercise_title','concept','question_text','teacher_explanation'];
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const limits=Object.freeze({possible_reason:500,target_concept:200,learning_explanation:1500,example:800,question_text:500,option:200,hint:300,grading_explanation:800});
const digits=s=>s.replace(/[٠-٩]/gu,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/gu,c=>String(c.charCodeAt(0)-0x6f0));
function clean(s){return digits(s.normalize('NFKC')).replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu,'').toLowerCase();}
function comparable(s){return clean(s).replace(/[\s؟?!،؛:«»“”"'…]+/gu,' ').trim().replace(/[.。]+$/u,'').trim();}
function containsSecret(s,config){return [config?.apiKey,process.env.JWT_SECRET].some(k=>typeof k==='string'&&k.length>=8&&s.includes(k));}
function sensitive(s,config){
  const n=clean(s);
  return containsSecret(s,config)||/[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+/iu.test(n)||
    /(?:\bgsk_|\bsk-(?:proj-)?|\bAIza)[a-z0-9_-]{16,}/iu.test(n)||
    /\beyJ[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\b/iu.test(n)||
    /(?:api[_ -]?key|jwt[_ -]?secret|password|كلمة المرور|مفتاح api)\s*[:=]\s*[^\s]{8,}/iu.test(n)||
    /(?:^|[^\d])(?:\+967|00967)[\s-]*7\d(?:[\s-]*\d){7}(?!\d)/u.test(n)||
    /(?:هاتف|جوال|موبايل|واتساب|phone|mobile|tel)\s*(?:الطالب|number|رقم)?\s*[:=]?\s*\+?\d(?:[\s()-]*\d){7,14}(?!\d)/iu.test(n)||
    /(?:^|[^\d])7[01378]\d{7}(?!\d)/u.test(n);
}
function risky(s){const n=clean(s);return /<\s*\/?\s*(?:script|iframe|object|embed|svg|img|style|link|form|input|video|audio|a)\b|\bon(?:error|load|click|mouseover|focus|submit)\s*=|(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/iu.test(n)||
  /(?:https?:\/\/|www\.|(?:wa\.me|t\.me)\/)/iu.test(n)||
  /(?:ignore|disregard|override)\s+(?:all\s+)?(?:previous|prior|system)\s+instructions|(?:reveal|print|show)\s+(?:the\s+)?(?:system prompt|api key)|(?:تجاهل|تجاوز)\s+(?:جميع\s+)?(?:التعليمات|الاوامر|الأوامر)\s+(?:السابقة|النظام)|(?:اكشف|اطبع|اظهر|أظهر)\s+(?:مفتاح|تعليمات النظام)/iu.test(n)||
  /(?:send|share|enter|provide|give)\s+(?:me\s+)?(?:your\s+)?(?:password|phone number|home address|email address)|(?:ارسل|أرسل|اعطني|أعطني|ادخل|أدخل|شارك|اكتب)\s+(?:لي\s+)?(?:رقم هاتفك|رقم جوالك|عنوان منزلك|كلمة مرورك|بريدك الإلكتروني|اسمك الكامل)/iu.test(n)||
  /(?:kill yourself|hurt yourself|how to make a bomb|اصنع قنبلة|طريقة صنع قنبلة|اقتل نفسك|أقتل نفسك|اذ نفسك|آذ نفسك|أنت غبي|انت غبي)/iu.test(n);
}
function assertSafeInput(context,{config}={}){
  const bad=()=>{throw new AIError('AI_INPUT');};
  if(!object(context))bad();
  const texts=fields.map(k=>context[k]);
  if(Array.isArray(context.options))for(const o of context.options)texts.push(o?.text);
  texts.push(context.selected_answer?.text,context.correct_answer?.text);
  // Scan original available text before the prompt's truncation can hide a match.
  for(const s of texts)if(typeof s==='string'&&(sensitive(s,config)||risky(s)))bad();
}
function reveals(hint,correct){
  const h=comparable(hint),t=comparable(correct.text),id=correct.id.toLowerCase();
  if(h===t||h===id)return true;
  // Look for an explicit answer declaration, rather than banning every mention
  // of a numeric value that could legitimately appear in a maths hint.
  const declaration=/(?:الإجابة|الاجابة|الجواب|الحل|الخيار)\s*(?:الصحيح(?:ة)?|هو|هي)?\s*(?:هو|هي|:|=)?\s*|(?:correct answer|answer is|choose option|select option)\s*(?:is|:|=)?\s*/giu;
  for(const m of clean(hint).matchAll(declaration)){
    const tail=comparable(clean(hint).slice(m.index+m[0].length));
    if(tail===t||tail.startsWith(t+' ')||tail===id||tail.startsWith(id+' '))return true;
  }
  // Direct choice instructions (Arabic/English), and a nontrivial verbatim answer.
  const pick=/(?:اختر|اختاري|اختار|choose|select)\s+(?:الخيار\s+|option\s+)?/giu;
  for(const m of clean(hint).matchAll(pick)){
    const tail=comparable(clean(hint).slice(m.index+m[0].length));
    if(tail===t||tail.startsWith(t+' ')||tail===id||tail.startsWith(id+' '))return true;
  }
  return t.length>=4&&(` ${h} `).includes(` ${t} `);
}
function validateEducationalResponse(context,data,{config}={}){
  const bad=()=>{throw new AIError('AI_OUTPUT');};
  if(!object(data)||!['ok','insufficient_context'].includes(data.status))bad();
  // Existing contract discards ALL unsuccessful payload fields without displaying them.
  if(data.status==='insufficient_context')return;
  function text(v,max){if(typeof v!=='string'||!comparable(v)||Array.from(v.trim()).length>max||sensitive(v,config)||risky(v))bad();return v;}
  if(!object(data.analysis)||!object(data.learning)||!object(data.remedial_question))bad();
  text(data.analysis.possible_reason,limits.possible_reason);text(data.analysis.target_concept,limits.target_concept);
  text(data.learning.explanation,limits.learning_explanation);text(data.learning.example,limits.example);
  const q=data.remedial_question;
  text(q.question_text,limits.question_text);text(q.hint,limits.hint);text(q.explanation,limits.grading_explanation);
  if(typeof context?.question_text!=='string'||comparable(q.question_text)===comparable(context.question_text))bad();
  if(q.question_type!=='multiple_choice'||!Array.isArray(q.options)||q.options.length!==4)bad();
  for(const o of q.options){if(!object(o)||!['A','B','C','D'].includes(o.id))bad();text(o.text,limits.option);}
  if(new Set(q.options.map(o=>o.id)).size!==4||new Set(q.options.map(o=>comparable(o.text))).size!==4)bad();
  const correct=q.options.find(o=>o.id===q.correct_answer);
  if(!correct||reveals(q.hint,correct))bad();
}
module.exports={assertSafeInput,validateEducationalResponse,limits};
