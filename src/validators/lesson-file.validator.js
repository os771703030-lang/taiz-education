const {isId}=require('./auth.validator');
const path=require('node:path');
const fs=require('node:fs/promises');
const MB=1024*1024;
const formats={'.pdf':['application/pdf',20],'.jpg':['image/jpeg',5],'.jpeg':['image/jpeg',5],'.png':['image/png',5],'.webp':['image/webp',5],'.mp4':['video/mp4',100]};
class FileError extends Error{constructor(status,message){super(message);this.status=status;}}
function validateFileId(req,res,next){if(!isId(req.params.fileId))return res.status(400).json({success:false,message:'معرف الملف غير صالح.'});req.fileId=String(req.params.fileId);next();}
function filename(name){
  // Browsers commonly send UTF-8 multipart filenames decoded as Latin-1 by Busboy.
  if([...name].every(c=>c.codePointAt(0)<=255)){const decoded=Buffer.from(name,'latin1').toString('utf8');if(!decoded.includes('\uFFFD'))name=decoded;}
  name=name.split(/[\\/]/).pop().replace(/[\x00-\x1f\x7f]/g,'').trim();
  if(!name||Array.from(name).length>255)throw new FileError(400,'اسم الملف غير صالح أو طويل جداً.');return name;
}
function metadata(file){const name=filename(file.originalname);const ext=path.extname(name).toLowerCase();const format=formats[ext];if(!format||file.mimetype!==format[0])throw new FileError(415,'نوع الملف غير مسموح أو لا يطابق امتداده.');return {name,ext,mime:format[0],limit:format[1]*MB};}
function matches(b,ext){switch(ext){case '.pdf':return b.subarray(0,5).toString()==='%PDF-';case '.jpg':case '.jpeg':return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;case '.png':return b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));case '.webp':return b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';case '.mp4':return b.length>=16&&b.toString('ascii',4,8)==='ftyp'&&b.readUInt32BE(0)>=16;default:return false;}}
async function inspect(file){if(!file)throw new FileError(400,'اختر ملفاً تعليمياً واحداً.');const m=metadata(file);const st=await fs.stat(file.path);if(!st.size||st.size>m.limit)throw new FileError(413,'حجم الملف غير مسموح.');const fd=await fs.open(file.path,'r');try{const b=Buffer.alloc(32);const {bytesRead}=await fd.read(b,0,b.length,0);if(!matches(b.subarray(0,bytesRead),m.ext))throw new FileError(415,'محتوى الملف لا يطابق النوع المسموح.');}finally{await fd.close();}return {...m,size:st.size};}
module.exports={FileError,validateFileId,metadata,inspect,matches};
