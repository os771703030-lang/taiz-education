const model = require('../models/student-course.model');
const { isId } = require('../validators/auth.validator');
function scope(user) {
    if (!user || user.role !== 'student' || !isId(user.school_id) || !isId(user.class_id) ||
        typeof user.grade_name !== 'string' || !user.grade_name.trim()) {
        const error = new Error('Student school or grade unavailable.');
        error.status = 403;
        throw error;
    }
    return [user.school_id, user.grade_name];
}
async function listCourses(user) {
    const [schoolId, gradeName] = scope(user);
    const data = await model.listCourses(schoolId, gradeName);
    const school_name = await model.getSchoolName(schoolId);
    if (school_name === null) { const error = new Error('School unavailable.'); error.status = 403; throw error; }
    const summary = data.reduce((totals, course) => ({
        courses_count: totals.courses_count + 1,
        lessons_count: totals.lessons_count + course.lessons_count,
        exercises_count: totals.exercises_count + course.exercises_count
    }), { courses_count: 0, lessons_count: 0, exercises_count: 0 });
    return { data, summary, school_name };
}
function details(user, subjectId) { return model.getDetails(...scope(user), subjectId); }
module.exports = { listCourses, details };
