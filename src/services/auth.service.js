const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret, jwtExpiresIn } = require('../config/auth.config');
const school = require('../models/school.model');
const roster = require('../models/roster.model');
const user = require('../models/user.model');

function registrationError(status, message) {
    const error = new Error(message);
    error.registrationStatus = status;
    return error;
}
const identityError = () => registrationError(400, 'تعذر التحقق من البيانات. يرجى مراجعة إدارة المدرسة.');

async function register(data) {
    if (!(await school.schoolExists(data.school_id))) throw identityError();
    if (data.role === 'student' && !(await school.classExists(data.school_id, data.class_id))) {
        throw identityError();
    }
    const matches = await roster.findMatches(data);
    if (matches.length !== 1) throw identityError();
    const rosterId = matches[0].roster_id;
    if (await user.hasRosterAccount(data.school_id, rosterId)) {
        throw registrationError(409, 'يوجد حساب سابق مرتبط بهذه البيانات.');
    }
    if (await user.usernameExists(data.username)) {
        throw registrationError(409, 'اسم المستخدم مستخدم سابقاً. اختر اسماً آخر.');
    }
    const password_hash = await bcrypt.hash(data.password, 12);
    try {
        await user.createUser({
            school_id: data.school_id, roster_id: rosterId,
            username: data.username, password_hash, phone: data.phone, email: data.email
        });
    } catch (error) {
        // The database's UNIQUE constraints remain authoritative under concurrency.
        if (error.code === 'ER_DUP_ENTRY') {
            throw registrationError(409, 'تعذر إنشاء الحساب بسبب تعارض البيانات.');
        }
        if (error.code === 'ER_NO_REFERENCED_ROW_2') throw identityError();
        throw error;
    }
}

// A fixed dummy hash keeps the unknown-user path computationally comparable.
// It is not a real account credential.
const dummyHash = '$2y$12$Gvl3v.VeWaUsicScDCcsv.NWjvZIWlzVuUcdS60Wj3Y0BHQ4SXD6O';

async function login({ username, password, role }) {
    const account = await user.findByUsername(username);
    const matches = await bcrypt.compare(password, account ? account.password_hash : dummyHash);
    if (!account || !matches || account.status !== 'active' ||
        !['student', 'teacher'].includes(account.role) || (role !== undefined && account.role !== role)) {
        return null;
    }
    const profile = {
        user_id: String(account.user_id), school_id: String(account.school_id),
        username: account.username, full_name: account.full_name, role: account.role,
        class_id: account.class_id == null ? null : String(account.class_id),
        grade_name: account.grade_name, section_name: account.section_name
    };
    const token = jwt.sign({ user_id: profile.user_id, school_id: profile.school_id, role: profile.role },
        jwtSecret, { algorithm: 'HS256', expiresIn: jwtExpiresIn });
    return { token, profile };
}

module.exports = { register, login };
