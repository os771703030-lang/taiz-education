const express = require('express');
const school = require('../controllers/school.controller');
const router = express.Router();
router.get('/', school.listSchools);
router.get('/:schoolId/classes', school.listClasses);
module.exports = router;
