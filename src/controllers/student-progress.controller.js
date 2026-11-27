'use strict';
const {catalog}=require('../services/student-progress-catalog.service');
const {isId}=require('../validators/auth.validator');
async function getCatalog(req,res,next){
    const keys=Object.keys(req.query),id=req.query.lesson_id;
    if(keys.length&&(keys.length!==1||keys[0]!=='lesson_id'||!isId(id)))return res.status(400).json({success:false,message:'معاملات التقدم غير صحيحة.'});
    try{
        const data=await catalog(req.user,id||null);
        if(id&&!data.length)return res.status(404).json({success:false,message:'الدرس غير متاح.'});
        return res.json({success:true,data});
    }catch(e){if(e.status===403)return res.status(403).json({success:false,message:'بيانات الصف غير متاحة.'});return next(e);}
}
module.exports={getCatalog};
