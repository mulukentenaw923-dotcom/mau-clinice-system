const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/studentController');
const { authenticate, authorize, asyncHandler, validate } = require('../middleware/authMiddleware');

const router = express.Router();
const careRoles = ['card_room', 'exam_room', 'emergency_room', 'laboratory', 'injection_dressing', 'dispensary', 'clinic_head', 'admin'];

router.use(authenticate);
router.get('/search', authorize(...careRoles), [
  query('q').isString().trim().isLength({ min: 1, max: 120 }),
  validate
], asyncHandler(controller.search));
router.post('/', authorize('card_room', 'admin'), [
  body('studentId').isString().trim().isLength({ min: 1, max: 32 }),
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }),
  body('department').isString().trim().isLength({ min: 1, max: 120 }),
  body('year').isInt({ min: 1, max: 12 }).toInt(),
  body('sex').isIn(['Male', 'Female', 'Other']),
  body('age').isInt({ min: 1, max: 120 }).toInt(),
  body('phone').optional().isString().trim().isLength({ max: 32 }),
  body('knownAllergies').optional().isArray({ max: 100 }),
  body('knownAllergies.*').optional().isString().trim().isLength({ max: 200 }),
  validate
], asyncHandler(controller.create));
router.get('/:id', authorize(...careRoles), [
  param('id').isString().trim().isLength({ min: 1, max: 40 }),
  validate
], asyncHandler(controller.getById));

module.exports = router;
