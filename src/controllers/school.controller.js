const school = require('../models/school.model');
const { isId } = require('../validators/auth.validator');

async function listSchools(req, res, next) {
    try {
        return res.json({ success: true, data: await school.listSchools() });
    } catch (error) { return next(error); }
}

async function listClasses(req, res, next) {
    try {
        const schoolId = req.params.schoolId;
        if (!isId(schoolId)) {
            return res.status(400).json({ success: false, message: 'معرف المدرسة غير صالح.' });
        }
        if (!(await school.schoolExists(schoolId))) {
            return res.status(404).json({ success: false, message: 'المدرسة غير موجودة.' });
        }
        return res.json({ success: true, data: await school.listClasses(schoolId) });
    } catch (error) { return next(error); }
}

module.exports = { listSchools, listClasses };
