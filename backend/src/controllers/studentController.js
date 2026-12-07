const crypto = require('crypto');
const { Op } = require('sequelize');
const Student = require('../models/Student');
const { HttpError } = require('../middleware/authMiddleware');

function medicalRecordNumber() {
  return `MAU-${new Date().getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

async function create(req, res) {
  const {
    studentId, fullName, department, year, sex, age,
    phone = '', knownAllergies = []
  } = req.body;
  const student = await Student.create({
    studentId: studentId.trim(),
    fullName: fullName.trim(),
    department: department.trim(),
    year,
    sex,
    age,
    phone: phone.trim(),
    knownAllergies,
    medicalRecordNumber: medicalRecordNumber()
  });
  res.status(201).json({ student });
}

async function search(req, res) {
  const q = req.query.q.trim();
  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  const students = await Student.findAll({
    where: {
      [Op.or]: [
        { studentId: { [Op.iLike]: pattern } },
        { fullName: { [Op.iLike]: pattern } }
      ]
    },
    order: [['fullName', 'ASC']],
    limit: 25
  });
  res.json({ students });
}

async function getById(req, res) {
  const isId = /^[0-9a-f]{24}$/i.test(req.params.id);
  const student = isId
    ? await Student.findById(req.params.id.toLowerCase())
    : await Student.findByStudentId(req.params.id);
  if (!student) throw new HttpError(404, 'Student not found');
  res.json({ student });
}

module.exports = { create, search, getById };
