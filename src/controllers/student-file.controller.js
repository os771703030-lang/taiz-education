const service=require('../services/student-file.service');
const {FileError}=require('../validators/lesson-file.validator');
function handle(fn){return async(req,res,next)=>{try{res.set('Cache-Control','private, no-store');await fn(req,res,next);}catch(e){if(e instanceof FileError&&!res.headersSent)return res.status(e.status).json({success:false,message:e.message});return next(e);}};}
function send(download){return handle(async(req,res,next)=>{
  const {row,file}=await service.access(req.user,req.studentFileId);
  const encoded=encodeURIComponent(row.original_name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16));
  res.set({'Content-Type':row.mime_type,'Content-Disposition':`${download?'attachment':'inline'}; filename="file"; filename*=UTF-8''${encoded}`,'X-Content-Type-Options':'nosniff'});
  res.sendFile(file,{acceptRanges:true,cacheControl:false,dotfiles:'deny'},e=>{
    if(!e)return;if(res.headersSent)return next(e);
    res.removeHeader('Content-Disposition');res.removeHeader('Content-Type');
    if(e.code==='ENOENT'||e.status===404)return res.status(404).json({success:false,message:'الملف غير متاح.'});
    return next(e);
  });
});}
module.exports={list:handle(async(req,res)=>res.json({success:true,data:await service.list(req.user,req.studentFileId)})),view:send(false),download:send(true)};
