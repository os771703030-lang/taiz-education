const model = require('../models/course.model');

function listGrades(user) { return model.listGrades(user.school_id); }
function listSubjects(user) { return model.listSubjects(user.school_id); }
function listCourses(user) { return model.listMyCourses(user.school_id, user.user_id); }
function details(user, data) {
    return model.getDetails(user.school_id, user.user_id, data.grade_name, data.subject_id);
}
async function addCourse(user, data) {
    const grade = await model.findGrade(user.school_id, data.grade_name);
    const subject = await model.findSubject(user.school_id, data.subject_id);
    if (!grade || !subject) return null;
    const created = await model.createOrReuse(user.school_id, grade.grade_name, subject.subject_id);
    const course = await details(user, {grade_name: grade.grade_name, subject_id: subject.subject_id});
    if (!course) throw new Error('Course unavailable after creation.');
    return { created, course };
}
module.exports = { listGrades, listSubjects, listCourses, details, addCourse };
