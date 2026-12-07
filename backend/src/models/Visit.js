const { DataTypes } = require('sequelize');
const { sequelize, newId } = require('../config/db');

const Visit = sequelize.define('Visit', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  studentId: { type: DataTypes.STRING(24), allowNull: false, field: 'student_id' },
  visitDate: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'visit_date' },
  visitType: { type: DataTypes.STRING(16), allowNull: false, validate: { isIn: [['Normal', 'Emergency']] }, field: 'visit_type' },
  currentLocation: {
    type: DataTypes.STRING(32),
    allowNull: false,
    validate: { isIn: [['Card Room', 'Exam Room', 'Emergency Room', 'Laboratory', 'Injection & Dressing', 'Dispensary', 'Completed']] },
    field: 'current_location'
  },
  status: {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'Waiting',
    validate: { isIn: [['Waiting', 'In-Progress', 'Completed', 'Referred']] }
  }
}, {
  tableName: 'visits',
  underscored: true,
  indexes: [
    { fields: ['student_id', { name: 'visit_date', order: 'DESC' }] },
    { fields: ['status', { name: 'visit_date', order: 'DESC' }] }
  ]
});

Visit.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id, student: this.studentId };
  delete values.id;
  delete values.studentId;
  return values;
};

module.exports = Visit;
