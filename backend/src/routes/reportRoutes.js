const express = require('express');
const { query } = require('express-validator');
const controller = require('../controllers/reportController');
const { authenticate, authorize, asyncHandler, validate } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authenticate, authorize('clinic_head', 'admin'));
const dateValidation = [
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  validate
];
router.get('/opd-register', dateValidation, asyncHandler(controller.opdRegister));
router.get('/analytics', dateValidation, asyncHandler(controller.analytics));

module.exports = router;
