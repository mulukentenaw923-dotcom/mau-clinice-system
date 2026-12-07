const express = require('express');
const { body, param, query } = require('express-validator');
const controller = require('../controllers/visitQueueController');
const { query: databaseQuery } = require('../config/db');
const { authenticate, authorize, asyncHandler, validate, HttpError } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authenticate);
router.post('/check-in', authorize('card_room', 'admin'), [
  body('studentId').isString().trim().isLength({ min: 1, max: 32 }),
  body('emergency').optional({ values: 'undefined' }).isBoolean().toBoolean(),
  validate
], asyncHandler(controller.checkIn));
router.put('/:id/route', authorize('exam_room', 'emergency_room', 'injection_dressing', 'clinic_head', 'admin'), [
  param('id').isMongoId(),
  body('unit').isIn(['exam_room', 'emergency_room', 'laboratory', 'injection_dressing', 'dispensary']),
  validate
], asyncHandler(controller.routeVisit));

const queueRouter = express.Router();
queueRouter.use(authenticate);
queueRouter.get('/', [
  query('unit').isIn(['exam_room', 'emergency_room', 'laboratory', 'injection_dressing', 'dispensary']),
  validate
], (req, res, next) => {
  if (!controller.canAccessQueue(req.user, req.query.unit)) {
    return next(new HttpError(403, 'You do not have access to this unit queue'));
  }
  return next();
}, asyncHandler(controller.listQueue));

const authorizeQueueItem = asyncHandler(async (req, res, next) => {
  const { rows } = await databaseQuery('SELECT unit FROM queue_entries WHERE id = $1', [req.params.id.toLowerCase()]);
  if (!rows[0]) throw new HttpError(404, 'Queue item not found');
  if (!controller.canAccessQueue(req.user, rows[0].unit)) {
    throw new HttpError(403, 'You do not have access to this unit queue');
  }
  next();
});
queueRouter.put('/:id/next', [
  param('id').isMongoId(),
  validate
], authorizeQueueItem, asyncHandler(controller.next));
queueRouter.put('/:id/status', [
  param('id').isMongoId(),
  body('status').isIn(['serving', 'completed']),
  validate
], authorizeQueueItem, asyncHandler(controller.updateQueueStatus));

router.queueRouter = queueRouter;
module.exports = router;
