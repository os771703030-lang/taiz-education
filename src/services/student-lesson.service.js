const model = require('../models/student-lesson.model');
const { isId } = require('../validators/auth.validator');
function scope(user) {
    if (!user || user.role!=='student' || !isId(user.school_id) || !isId(user.class_id) ||
        typeof user.grade_name!=='string' || !user.grade_name.trim()) {
        const error = new Error('Student school or grade unavailable.');
        error.status=403; throw error;
    }
    return [user.school_id,user.grade_name];
}
const unitName = value => typeof value==='string' && value.trim() ? value.trim() : null;
function groupLessons(rows) {
    // SQL has already sorted by date and numeric ID. Map insertion order gives
    // the earliest lesson order for named units without another sort.
    const named = new Map();
    const other = {unit_name:null,lessons:[]};
    for (const {unit_name,...lesson} of rows) {
        const name=unitName(unit_name);
        if (name===null) {other.lessons.push(lesson);continue;}
        if (!named.has(name)) named.set(name,{unit_name:name,lessons:[]});
        named.get(name).lessons.push(lesson);
    }
    const data=[...named.values()];
    if (other.lessons.length) data.push(other);
    return {data,summary:{units_count:data.length,lessons_count:rows.length}};
}
async function list(user,subjectId) {
    const rows=await model.list(...scope(user),subjectId);
    return rows===null ? null : groupLessons(rows);
}
async function details(user,lessonId) {
    const row=await model.details(...scope(user),lessonId);
    return row ? {...row,unit_name:unitName(row.unit_name)} : null;
}
module.exports={list,details};
