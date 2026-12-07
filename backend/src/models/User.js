const { DataTypes, Op } = require('sequelize');
const { sequelize, newId } = require('../config/db');

const ROLES = [
  'card_room',
  'exam_room',
  'emergency_room',
  'laboratory',
  'injection_dressing',
  'dispensary',
  'drug_store',
  'clinic_head',
  'admin'
];

const User = sequelize.define('User', {
  id: { type: DataTypes.STRING(24), primaryKey: true, defaultValue: newId },
  username: { type: DataTypes.STRING(40), allowNull: false, unique: true },
  email: { type: DataTypes.STRING(254), allowNull: false, unique: true },
  passwordHash: { type: DataTypes.TEXT, allowNull: false, field: 'password_hash' },
  role: { type: DataTypes.STRING(32), allowNull: false, validate: { isIn: [ROLES] } },
  fullName: { type: DataTypes.STRING(120), allowNull: false, field: 'full_name' },
  department: { type: DataTypes.STRING(120), allowNull: false },
  isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: 'is_active' }
}, {
  tableName: 'users',
  underscored: true,
  defaultScope: { attributes: { exclude: ['passwordHash'] } },
  indexes: [{ fields: ['role', 'is_active'] }]
});

User.prototype.toJSON = function toJSON() {
  const values = { ...this.get({ plain: true }), _id: this.id };
  delete values.id;
  delete values.passwordHash;
  return values;
};

Object.defineProperty(User.prototype, '_id', {
  get() {
    return this.id;
  }
});

User.findById = function findById(id, options = {}) {
  return User.findByPk(id, options);
};

User.findForLogin = function findForLogin(identifier) {
  return User.unscoped().findOne({
    where: {
      [Op.or]: [
        { email: identifier.toLowerCase() },
        { username: identifier.toLowerCase() }
      ]
    }
  });
};

User.findPending = function findPending() {
  return User.findAll({
    where: { isActive: false },
    order: [['createdAt', 'ASC']]
  });
};

module.exports = User;
module.exports.ROLES = ROLES;
