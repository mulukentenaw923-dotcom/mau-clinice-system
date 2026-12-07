const express = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/pharmacyController');
const { authenticate, authorize, asyncHandler, validate } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authenticate, authorize('drug_store', 'dispensary', 'clinic_head', 'admin'));
router.get('/', asyncHandler(controller.list));
router.post('/', authorize('drug_store', 'admin'), [
  body('drugName').isString().trim().isLength({ min: 1, max: 160 }),
  body('category').isString().trim().isLength({ min: 1, max: 120 }),
  body('batchNumber').isString().trim().isLength({ min: 1, max: 120 }),
  body('quantity').isInt({ min: 0 }).toInt(),
  body('unit').isIn(['tablets', 'syrups', 'vials', 'capsules', 'bottles', 'units']),
  body('expiryDate').isISO8601().toDate(),
  body('reorderLevel').optional().isInt({ min: 0 }).toInt(),
  validate
], asyncHandler(controller.create));

module.exports = router;
