const express = require('express');
const { body, param } = require('express-validator');
const controller = require('../controllers/visitsController');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validation');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);
router.post('/check-in', authorize('card_room', 'admin'), [
  body('studentId').isString().trim().isLength({ min: 1, max: 32 }).bail(),
  body('emergency').optional({ values: 'undefined' }).isBoolean().toBoolean(),
  validate
], asyncHandler(controller.checkIn));
router.put('/:id/route', authorize('exam_room', 'emergency_room', 'injection_dressing', 'clinic_head', 'admin'), [
  param('id').isMongoId(),
  body('unit').isIn(['exam_room', 'emergency_room', 'laboratory', 'injection_dressing', 'dispensary', 'referral']).bail(),
  body('destinationFacility')
    .if(body('unit').equals('referral'))
    .isString().trim().isLength({ min: 2, max: 200 }),
  body('reason')
    .if(body('unit').equals('referral'))
    .isString().trim().isLength({ min: 2, max: 4000 }),
  validate
], asyncHandler(controller.routeVisit));

module.exports = router;
