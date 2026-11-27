'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {execFile}=require('node:child_process');const {promisify}=require('node:util');
const execute=promisify(execFile);
class PDFTextError extends Error{constructor(code,message,status=400){super(message);this.code=code;this.status=status;}}
const maxText=6500;
let busy=false;
async function extractPDF(file,{root=path.resolve(__dirname,'../../../uploads'),executable=process.env.PDFTOTEXT_PATH||'pdftotext',run=execute}={}){
  if(busy)throw new PDFTextError('PDF_BUSY','استخراج ملف آخر قيد التنفيذ.',429);
  busy=true;
  try{
    const base=await fs.realpath(root),actual=await fs.realpath(file),rel=path.relative(base,actual);
    if(!rel||rel.startsWith('..')||path.isAbsolute(rel)||rel!==path.relative(path.resolve(root),path.resolve(file))||path.extname(actual).toLowerCase()!=='.pdf')throw new PDFTextError('PDF_INVALID','مسار PDF غير صالح.');
    const stat=await fs.stat(actual);if(!stat.isFile()||!stat.size||stat.size>20*1024*1024)throw new PDFTextError('PDF_INVALID','حجم PDF غير مسموح.');
    const fd=await fs.open(actual,'r');try{const b=Buffer.alloc(5);await fd.read(b,0,5,0);if(b.toString()!=='%PDF-')throw new PDFTextError('PDF_INVALID','محتوى PDF غير صالح.');}finally{await fd.close();}
    let result;try{result=await run(executable,['-enc','UTF-8','-nopgbrk','-f','1','-l','30',actual,'-'],{encoding:'utf8',timeout:15000,maxBuffer:128*1024,windowsHide:true,shell:false});}
    catch(e){if(e.code==='ENOENT')throw new PDFTextError('PDF_TOOL_MISSING','ثبّت pdftotext أو اضبط PDFTOTEXT_PATH في الخادم.',503);throw new PDFTextError('PDF_EXTRACT_FAILED','تعذر استخراج نص PDF. تحقق من أنه نصي وغير محمي.');}
    const text=result.stdout.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\f/g,'\n').trim();
    if(!text||!/[\p{L}\p{N}]/u.test(text))throw new PDFTextError('PDF_NO_TEXT','لا يوجد نص قابل للاستخراج في أول 30 صفحة؛ لا يدعم هذا الإصدار OCR.');
    if(text.length>maxText)throw new PDFTextError('PDF_TOO_LONG','النص المستخرج طويل. استخدم ملفا مختصرا أو انسخ المقطع المطلوب.');
    return text;
  }catch(e){if(e instanceof PDFTextError)throw e;throw new PDFTextError('PDF_INVALID','تعذر قراءة الملف التعليمي.');}finally{busy=false;}
}
module.exports={extractPDF,PDFTextError,maxText};
