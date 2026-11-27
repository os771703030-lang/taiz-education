const multer=require('multer');
const path=require('node:path');
const fs=require('node:fs');
const {randomUUID}=require('node:crypto');
const {metadata,FileError}=require('../validators/lesson-file.validator');
const root=path.resolve(__dirname,'../../uploads');
const staging=path.join(root,'.staging');
const upload=multer({storage:multer.diskStorage({destination(req,file,cb){fs.mkdir(staging,{recursive:true},err=>cb(err,staging));},filename(req,file,cb){cb(null,randomUUID()+'.tmp');}}),limits:{fileSize:100*1024*1024,files:1,fields:0,parts:2,fieldNameSize:32},fileFilter(req,file,cb){try{metadata(file);cb(null,true);}catch(e){cb(e);}}}).single('file');
function receiveFile(req,res,next){if(!req.is('multipart/form-data'))return res.status(415).json({success:false,message:'يجب إرسال ملف عبر multipart/form-data.'});upload(req,res,error=>{if(!error)return next();if(error instanceof FileError)return res.status(error.status).json({success:false,message:error.message});if(error instanceof multer.MulterError)return res.status(error.code==='LIMIT_FILE_SIZE'?413:400).json({success:false,message:'تجاوز حجم الملف أو عدد الأجزاء المسموح.'});if(error.code)return next(error);return res.status(400).json({success:false,message:'طلب رفع الملف غير صالح.'});});}
module.exports={receiveFile,root,staging};
