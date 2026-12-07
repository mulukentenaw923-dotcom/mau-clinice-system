const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, param } = require('express-validator');
const controller = require('../controllers/authController');
const { authenticate, authorize, asyncHandler, validate } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many login attempts; try again later' } }
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many account requests; try again later' } }
});
const staffRoles = ROLES.filter(role => role !== 'admin');

router.post('/register', registrationLimiter, [
  body('username').isString().trim().isLength({ min: 3, max: 40 }).withMessage('username must be 3-40 characters'),
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 12, max: 128 }),
  body('role').isIn(staffRoles),
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }),
  body('department').isString().trim().isLength({ min: 2, max: 120 }),
  validate
], asyncHandler(controller.register));
router.post('/login', loginLimiter, [
  body('identifier').isString().trim().notEmpty(),
  body('password').isString().isLength({ min: 1, max: 128 }),
  validate
], asyncHandler(controller.login));
router.get('/me', authenticate, asyncHandler(controller.me));
router.get('/pending', authenticate, authorize('admin'), asyncHandler(controller.pendingUsers));
router.patch('/:id/approve', authenticate, authorize('admin'), [
  param('id').isMongoId(),
  validate
], asyncHandler(controller.approveUser));

module.exports = router;
