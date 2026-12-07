const { DataTypes } = require('sequelize');
const { sequelize, newId } = require('../config/db');
const Visit = require('./Visit');

const OpdRegister = sequelize.define('OpdRegister', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  visitId: { type: DataTypes.STRING(24), allowNull: false, unique: true, field: 'visit_id' },
  studentId: { type: DataTypes.STRING(24), allowNull: false, field: 'student_id' },
  visitDate: { type: DataTypes.DATE, allowNull: false, field: 'visit_date' },
  visitType: { type: DataTypes.STRING(16), allowNull: false, field: 'visit_type' },
  currentLocation: { type: DataTypes.STRING(32), allowNull: false, field: 'current_location' },
  status: { type: DataTypes.STRING(16), allowNull: false }
}, {
  tableName: 'opd_register',
  underscored: true,
  indexes: [{ fields: [{ name: 'visit_date', order: 'DESC' }] }]
});

OpdRegister.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id };
  delete values.id;
  return values;
};

OpdRegister.syncVisit = async function syncVisit(visitId, executor) {
  const transaction = executor && executor.transaction;
  const visit = await Visit.findByPk(visitId, { transaction });
  if (!visit) return;

  const values = {
    visitId: visit.id,
    studentId: visit.studentId,
    visitDate: visit.visitDate,
    visitType: visit.visitType,
    currentLocation: visit.currentLocation,
    status: visit.status
  };
  const existing = await OpdRegister.findOne({
    where: { visitId },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined
  });
  if (existing) {
    await existing.update(values, { transaction });
  } else {
    await OpdRegister.create({ id: newId(), ...values }, { transaction });
  }
};

module.exports = OpdRegister;
