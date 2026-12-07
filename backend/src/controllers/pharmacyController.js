const Drug = require('../models/Drug');

async function list(req, res) {
  const drugs = await Drug.findAll({ order: [['drugName', 'ASC'], ['expiryDate', 'ASC']] });
  res.json({ drugs });
}

async function create(req, res) {
  const {
    drugName, category, batchNumber, quantity, unit, expiryDate, reorderLevel = 0
  } = req.body;
  const drug = await Drug.create({
    drugName: drugName.trim(),
    category: category.trim(),
    batchNumber: batchNumber.trim(),
    quantity,
    unit,
    expiryDate,
    reorderLevel
  });
  res.status(201).json({ drug });
}

module.exports = { list, create };
