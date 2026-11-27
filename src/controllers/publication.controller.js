const service=require('../services/publication.service');const {PublicationError}=require('../validators/publication.validator');
function handle(fn){return async(req,res,next)=>{res.set('Cache-Control','no-store');try{res.json({success:true,data:await fn(req.user,req.lessonId)});}catch(e){if(e instanceof PublicationError)return res.status(e.status).json({success:false,message:e.message,...(e.data?{data:e.data,errors:e.data.issues}:{})});next(e);}};}
module.exports={readiness:handle(service.readiness),publish:handle(service.publish),unpublish:handle(service.unpublish)};
