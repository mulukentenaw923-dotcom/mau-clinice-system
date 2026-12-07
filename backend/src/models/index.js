const { DataTypes } = require('sequelize');
const { sequelize, query, newId } = require('../config/db');
const User = require('./User');
const Student = require('./Student');
const Visit = require('./Visit');
const QueueEntry = require('./QueueEntry');
const OpdRegister = require('./OpdRegister');
const Drug = require('./Drug');

const QueueCounter = sequelize.define('QueueCounter', {
  unit: { type: DataTypes.STRING(32), primaryKey: true },
  day: { type: DataTypes.DATEONLY, primaryKey: true },
  sequence: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
  tableName: 'queue_counters',
  timestamps: false,
  underscored: true
});

Student.hasMany(Visit, { foreignKey: 'studentId', as: 'visits' });
Visit.belongsTo(Student, { foreignKey: 'studentId', as: 'student' });
Visit.hasMany(QueueEntry, { foreignKey: 'visitId', as: 'queueEntries' });
QueueEntry.belongsTo(Visit, { foreignKey: 'visitId', as: 'visit' });
Student.hasMany(QueueEntry, { foreignKey: 'studentId', as: 'queueEntries' });
QueueEntry.belongsTo(Student, { foreignKey: 'studentId', as: 'student' });
Visit.hasOne(OpdRegister, { foreignKey: 'visitId', as: 'opdRegister' });
OpdRegister.belongsTo(Visit, { foreignKey: 'visitId', as: 'visit' });
Student.hasMany(OpdRegister, { foreignKey: 'studentId', as: 'opdEntries' });
OpdRegister.belongsTo(Student, { foreignKey: 'studentId', as: 'student' });

async function initializeSchema() {
  await sequelize.sync();
}

async function transaction(callback) {
  return sequelize.transaction(async transactionHandle => callback({
    transaction: transactionHandle,
    query: (sql, bind = []) => query(sql, bind, transactionHandle)
  }));
}

module.exports = {
  sequelize,
  query,
  initializeSchema,
  newId,
  transaction,
  User,
  Student,
  Visit,
  QueueEntry,
  QueueCounter,
  OpdRegister,
  Drug
};
