const model=require('../models/lesson.model');
class LessonError extends Error {
    constructor(status,message){super(message);this.status=status;}
}
const missing=()=>new LessonError(404,'الدرس غير متاح.');
const conflict=()=>new LessonError(409,'لا يمكن تعديل أو حذف درس غير مسودة.');
async function list(user,data){
    if (!await model.courseExists(user,data)) throw new LessonError(404,'المقرر غير متاح.');
    return model.list(user,data);
}
async function details(user,id){
    const lesson=await model.details(user,id);
    if (!lesson) throw missing();
    return lesson;
}
async function create(user,data){
    const id=await model.create(user,data);
    if (!id) throw new LessonError(404,'المقرر غير متاح.');
    return details(user,id);
}
async function update(user,id,data){
    const lesson=await details(user,id);
    if (lesson.status!=='draft') throw conflict();
    const changed=await model.update(user,id,data);
    const current=await details(user,id);
    if (!changed && current.status!=='draft') throw conflict();
    return current;
}
async function remove(user,id){
    const lesson=await details(user,id);
    if (lesson.status!=='draft') throw conflict();
    if (lesson.files_count || lesson.exercises_count) throw new LessonError(409,'أزل الملفات والتدريبات المرتبطة بالدرس أولاً.');
    if (!await model.remove(user,id)) {
        const current=await details(user,id);
        if (current.status!=='draft') throw conflict();
        throw new LessonError(409,'تعذر حذف الدرس لوجود ارتباطات أو تغييرات متزامنة.');
    }
}
module.exports={LessonError,list,details,create,update,remove};
