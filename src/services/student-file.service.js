const fs=require('node:fs/promises');
const path=require('node:path');
const model=require('../models/student-file.model');
const {isId}=require('../validators/auth.validator');
const {FileError}=require('../validators/lesson-file.validator');
const root=path.resolve(__dirname,'../../uploads');
const formats={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',mp4:'video/mp4'};
const missing=()=>new FileError(404,'الدرس أو الملف غير متاح.');
function scope(user){if(!user||user.role!=='student'||!isId(user.school_id)||!isId(user.class_id)||typeof user.grade_name!=='string'||!user.grade_name.trim())throw new FileError(403,'بيانات المدرسة أو الصف غير متاحة لحسابك.');}
function metadata(row){
  const size=Number(row.size_bytes);
  if(!isId(row.file_id)||!isId(row.lesson_id)||typeof row.original_name!=='string'||!Object.values(formats).includes(row.mime_type)||!Number.isSafeInteger(size)||size<=0)throw missing();
  return {file_id:String(row.file_id),lesson_id:String(row.lesson_id),original_name:row.original_name,mime_type:row.mime_type,size_bytes:size};
}
async function list(user,id){scope(user);const rows=await model.list(user,id);if(rows===null)throw missing();return rows.map(metadata);}
async function access(user,id){
  scope(user);const row=await model.find(user,id);if(!row)throw missing();const data=metadata(row);
  const prefix=`lessons/school-${user.school_id}/lesson-${data.lesson_id}/`;
  if(typeof row.storage_path!=='string'||!row.storage_path.startsWith(prefix))throw missing();
  const name=row.storage_path.slice(prefix.length);
  const match=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png|webp|mp4)$/.exec(name);
  if(!match||formats[match[1]]!==data.mime_type)throw missing();
  try{
    const canonicalRoot=await fs.realpath(root);
    const expected=path.join(canonicalRoot,...row.storage_path.split('/'));
    const file=await fs.realpath(expected);
    // Reject symlink redirection, including redirection to a different lesson.
    if(path.relative(expected,file)!=='')throw missing();
    const st=await fs.stat(file);if(!st.isFile()||st.size!==data.size_bytes)throw missing();
    return {row:data,file};
  }catch(e){if(['ENOENT','ENOTDIR','ELOOP'].includes(e.code))throw missing();throw e;}
}
module.exports={list,access};
