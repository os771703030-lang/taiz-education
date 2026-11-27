const { version } = require('../utils/exercise-version');
const model = require('../models/student-exercise.model');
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
function invalid() { throw new Error('Invalid stored exercise question.'); }
function publicOptions(raw, type) {
    let options;
    try {
        options = typeof raw === 'string' ? JSON.parse(raw) : Buffer.isBuffer(raw) ? JSON.parse(raw.toString('utf8')) : raw;
    } catch (_) { invalid(); }
    if (!Array.isArray(options)) invalid();
    const tf = type === 'true_false';
    if ((!tf && type !== 'multiple_choice') || (tf ? options.length !== 2 : options.length < 2 || options.length > 6)) invalid();
    const ids = new Set();
    const texts = new Set();
    return options.map(option => {
        if (!option || typeof option !== 'object' || Array.isArray(option) ||
            !Object.hasOwn(option, 'id') || !Object.hasOwn(option, 'text') ||
            typeof option.id !== 'string' || typeof option.text !== 'string' || !option.text.trim() ||
            Array.from(option.text).length > 500 || ids.has(option.id)) invalid();
        if (tf ? !((option.id === 'true' && option.text === 'صح') || (option.id === 'false' && option.text === 'خطأ')) : !/^[A-F]$/.test(option.id)) invalid();
        const key = option.text.trim().normalize('NFKC').replace(/\s+/gu, ' ').toLowerCase();
        if (texts.has(key)) invalid();
        ids.add(option.id); texts.add(key);
        // Explicit nested whitelist, even if stored JSON has unexpected properties.
        return { id: option.id, text: option.text };
    });
}
function publicQuestion(row) {
    const order = Number(row.sort_order);
    if (!isId(row.question_id) || typeof row.question_text !== 'string' || !row.question_text.trim() ||
        !Number.isSafeInteger(order) || order < 1) invalid();
    return { question_id: String(row.question_id), question_type: row.question_type,
        question_text: row.question_text, options: publicOptions(row.options, row.question_type), sort_order: order };
}
async function list(user, lessonId) {
    const rows = await model.list(...scope(user), lessonId);
    if (rows === null) return null;
    return rows.map(row => ({ exercise_id: row.exercise_id, lesson_id: row.lesson_id,
        title: row.title, questions_count: Number(row.questions_count) }));
}
// Internal snapshot is never serialized directly by a controller.
function normalizeSnapshot(rows) {
    const first = rows[0];
    const questions = rows.filter(row => row.question_id !== null).map(row => {
        const q = publicQuestion(row);
        if (!q.options.some(o => o.id === row.correct_answer) ||
            (row.explanation !== null && typeof row.explanation !== 'string') ||
            (row.concept !== null && typeof row.concept !== 'string')) invalid();
        return { ...q, correct_answer: row.correct_answer, explanation: row.explanation, concept: row.concept };
    });
    if (new Set(questions.map(q => q.question_id)).size !== questions.length) invalid();
    return { exercise_id: first.exercise_id, lesson_id: first.lesson_id, title: first.title,
        lesson_title: first.lesson_title, school_id: first.school_id, grade_name: first.grade_name,
        publication_version: first.publication_version, questions };
}
async function details(user, exerciseId) {
    const rows = await model.details(...scope(user), exerciseId);
    if (rows === null) return null;
    const snapshot = normalizeSnapshot(rows);
    const questions = snapshot.questions.map(({question_id,question_type,question_text,options,sort_order}) =>
        ({question_id,question_type,question_text,options,sort_order}));
    return { exercise_id: snapshot.exercise_id, lesson_id: snapshot.lesson_id,
        lesson_title: snapshot.lesson_title, title: snapshot.title, exercise_version: version(snapshot),
        questions_count: questions.length, questions };
}
module.exports = { list, details, normalizeSnapshot, scope };
