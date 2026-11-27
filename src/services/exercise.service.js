const {pool}=require('../config/database');const model=require('../models/exercise.model');const {ExerciseError}=require('../validators/exercise.validator');
const missing=()=>new ExerciseError(404,'الدرس أو التدريب غير متاح.');
const readOnly=()=>new ExerciseError(409,'لا يمكن تعديل تدريب منشور أو تدريب مرتبط بدرس منشور.');
const hasQuestions=()=>new ExerciseError(409,'لا يمكن حذف التدريب قبل إزالة أسئلته.');
async function transaction(fn){const db=await pool.getConnection();try{await db.beginTransaction();const result=await fn(db);await db.commit();return result;}catch(e){try{await db.rollback();}catch{}throw e;}finally{db.release();}}
async function requireLesson(user,id,db=pool,write=false){const l=await model.lesson(user,id,db,write);if(!l)throw missing();if(write&&l.status!=='draft')throw readOnly();return l;}
async function list(user,id){await requireLesson(user,id);return model.list(user,id);}
async function details(user,id){const e=await model.find(user,id);if(!e)throw missing();return e;}
async function create(user,id,data){return transaction(async db=>{await requireLesson(user,id,db,true);return model.insert(db,user,id,data.title);});}
// Always lock the parent lesson first, then the exercise; later question writes must follow this order.
async function writable(user,id,db){const initial=await model.find(user,id,db);if(!initial)throw missing();await requireLesson(user,initial.lesson_id,db,true);const e=await model.find(user,id,db,true);if(!e)throw missing();if(e.status!=='draft'||e.lesson_status!=='draft')throw readOnly();return e;}
async function update(user,id,data){return transaction(async db=>{await writable(user,id,db);return model.update(db,user,id,data.title);});}
async function remove(user,id){return transaction(async db=>{const e=await writable(user,id,db);if(e.questions_count>0)throw hasQuestions();try{if(!await model.remove(db,user,id))throw hasQuestions();}catch(err){if(['ER_ROW_IS_REFERENCED_2','ER_ROW_IS_REFERENCED'].includes(err.code))throw hasQuestions();throw err;}});}
module.exports={list,details,create,update,remove};
