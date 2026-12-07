const { DataTypes } = require('sequelize');
const { sequelize, newId } = require('../config/db');

const QueueEntry = sequelize.define('QueueEntry', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  visitId: { type: DataTypes.STRING(24), allowNull: false, field: 'visit_id' },
  studentId: { type: DataTypes.STRING(24), allowNull: false, field: 'student_id' },
  unit: {
    type: DataTypes.STRING(32),
    allowNull: false,
    validate: { isIn: [['exam_room', 'emergency_room', 'laboratory', 'injection_dressing', 'dispensary']] }
  },
  priority: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 2, validate: { isIn: [[1, 2]] } },
  queueNumber: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 }, field: 'queue_number' },
  queueDay: { type: DataTypes.DATEONLY, allowNull: false, field: 'queue_day' },
  status: {
    type: DataTypes.STRING(16),
    allowNull: false,
    defaultValue: 'waiting',
    validate: { isIn: [['waiting', 'serving', 'completed', 'skipped']] }
  },
  joinedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW, field: 'joined_at' },
  servedAt: { type: DataTypes.DATE, allowNull: true, field: 'served_at' }
}, {
  tableName: 'queue_entries',
  underscored: true,
  indexes: [
    { unique: true, fields: ['unit', 'queue_day', 'queue_number'] },
    { fields: ['unit', 'queue_day', 'status', 'priority', 'joined_at'] },
    { fields: ['visit_id', 'status'] },
    { unique: true, fields: ['unit'], where: { status: 'serving' } }
  ]
});

QueueEntry.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id, visit: this.visitId, student: this.studentId };
  delete values.id;
  delete values.visitId;
  delete values.studentId;
  return values;
};

module.exports = QueueEntry;
