const { DataTypes } = require('sequelize');
const { sequelize, newId } = require('../config/db');

const Drug = sequelize.define('Drug', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  drugName: { type: DataTypes.STRING(160), allowNull: false, field: 'drug_name' },
  category: { type: DataTypes.STRING(120), allowNull: false },
  batchNumber: { type: DataTypes.STRING(120), allowNull: false, field: 'batch_number' },
  quantity: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0 } },
  unit: {
    type: DataTypes.STRING(16),
    allowNull: false,
    validate: { isIn: [['tablets', 'syrups', 'vials', 'capsules', 'bottles', 'units']] }
  },
  expiryDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'expiry_date' },
  reorderLevel: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, validate: { min: 0 }, field: 'reorder_level' }
}, {
  tableName: 'drugs',
  underscored: true,
  indexes: [
    { unique: true, fields: ['drug_name', 'batch_number'] },
    { fields: ['expiry_date'] },
    { fields: ['quantity', 'reorder_level'] }
  ]
});

Drug.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id };
  delete values.id;
  return values;
};

module.exports = Drug;
