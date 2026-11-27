const {isId}=require('./auth.validator');
class QuestionError extends Error {constructor(status,message){super(message);this.status=status;}}
const bad=message=>{throw new QuestionError(400,message);};
const fields=['question_text','question_type','options','correct_answer','explanation','concept'];
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function text(v,max,label,optional=false){if(optional&&(v===null||v===undefined))return null;if(typeof v!=='string')bad(label+' غير صالح.');const s=v.trim();if(!s){if(optional)return null;bad(label+' مطلوب.');}if(Array.from(s).length>max)bad(label+' يتجاوز الحد المسموح.');return s;}
function normalize(data){
 const question_text=text(data.question_text,2000,'نص السؤال');const question_type=data.question_type;
 if(!['multiple_choice','true_false'].includes(question_type))bad('نوع السؤال غير صالح.');
 let options;
 if(question_type==='true_false'){
  options=[{id:'true',text:'صح'},{id:'false',text:'خطأ'}];
  if(data.options!==undefined&&(!Array.isArray(data.options)||data.options.length!==2||!options.every(o=>data.options.some(x=>plain(x)&&Object.keys(x).length===2&&x.id===o.id&&x.text===o.text))))bad('خيارات الصح والخطأ ثابتة.');
 }else{
  if(!Array.isArray(data.options)||data.options.length<2||data.options.length>6)bad('يجب إدخال خيارين إلى ستة خيارات.');
  const ids=new Set(),texts=new Set();options=data.options.map(o=>{
   if(!plain(o)||Object.keys(o).length!==2||!Object.hasOwn(o,'id')||!Object.hasOwn(o,'text')||typeof o.id!=='string'||!/^[A-F]$/.test(o.id)||ids.has(o.id))bad('معرفات الخيارات غير صالحة أو مكررة.');
   const s=text(o.text,500,'نص الخيار'),key=s.normalize('NFKC').replace(/\s+/gu,' ').toLowerCase();if(texts.has(key))bad('لا يسمح بتكرار الخيارات.');ids.add(o.id);texts.add(key);return {id:o.id,text:s};
  });
 }
 if(typeof data.correct_answer!=='string'||!options.some(o=>o.id===data.correct_answer))bad('حدد إجابة صحيحة من الخيارات.');
 return {question_text,question_type,options,correct_answer:data.correct_answer,explanation:text(data.explanation,3000,'تفسير الإجابة',true),concept:text(data.concept,200,'المفهوم التعليمي',true)};
}
function wrap(fn){return (req,res,next)=>{try{fn(req);next();}catch(e){if(e instanceof QuestionError)return res.status(e.status).json({success:false,message:e.message});next(e);}};}
const validateQuestionId=wrap(req=>{if(!isId(req.params.questionId))bad('معرف السؤال غير صالح.');req.questionId=String(req.params.questionId);});
function body(req){const b=req.body;if(!plain(b)||!Object.keys(b).length||Object.keys(b).some(k=>!fields.includes(k)))bad('حقول السؤال غير صالحة.');return b;}
const validateQuestionCreate=wrap(req=>{req.questionData=normalize(body(req));});
const validateQuestionUpdate=wrap(req=>{req.questionData=body(req);});
const validateQuestionOrder=wrap(req=>{const b=req.body;if(!plain(b)||Object.keys(b).length!==1||!Array.isArray(b.question_ids)||!b.question_ids.every(isId))bad('قائمة معرفات الأسئلة غير صالحة.');const ids=b.question_ids.map(String);if(new Set(ids).size!==ids.length)bad('لا يسمح بتكرار معرفات الأسئلة.');req.questionIds=ids;});
module.exports={QuestionError,normalize,validateQuestionId,validateQuestionCreate,validateQuestionUpdate,validateQuestionOrder};
