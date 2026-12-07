const { DataTypes } = require('sequelize');
const { sequelize, newId } = require('../config/db');

const Student = sequelize.define('Student', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  studentId: { type: DataTypes.STRING(32), allowNull: false, unique: true, field: 'student_id' },
  fullName: { type: DataTypes.STRING(120), allowNull: false, field: 'full_name' },
  department: { type: DataTypes.STRING(120), allowNull: false },
  year: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 12 } },
  sex: { type: DataTypes.STRING(8), allowNull: false, validate: { isIn: [['Male', 'Female', 'Other']] } },
  age: { type: DataTypes.SMALLINT, allowNull: false, validate: { min: 1, max: 120 } },
  phone: { type: DataTypes.STRING(32), allowNull: false, defaultValue: '' },
  knownAllergies: { type: DataTypes.ARRAY(DataTypes.TEXT), allowNull: false, defaultValue: [], field: 'known_allergies' },
  medicalRecordNumber: { type: DataTypes.STRING(32), allowNull: false, unique: true, field: 'medical_record_number' }
}, {
  tableName: 'students',
  underscored: true,
  indexes: [{ fields: ['full_name'] }]
});

Student.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id };
  delete values.id;
  return values;
};

Student.findByStudentId = function findByStudentId(studentId, options = {}) {
  return Student.findOne({ where: { studentId }, ...options });
};

Student.findById = function findById(id, options = {}) {
  return Student.findByPk(id, options);
};

module.exports = Student;
