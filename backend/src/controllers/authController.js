const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { HttpError } = require('../middleware/authMiddleware');

function publicProfile(user) {
  return {
    id: user._id,
    username: user.username,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
    department: user.department
  };
}

async function register(req, res) {
  const { username, email, password, role, fullName, department } = req.body;
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({
    username: username.toLowerCase(),
    email: email.toLowerCase(),
    passwordHash,
    role,
    fullName,
    department,
    isActive: false
  });
  res.status(202).json({
    message: 'Account request received. A System Admin must verify your role before you can sign in.',
    user: publicProfile(user)
  });
}

async function pendingUsers(req, res) {
  const users = await User.findPending();
  res.json({ users: users.map(publicProfile) });
}

async function approveUser(req, res) {
  const user = await User.findById(req.params.id.toLowerCase());
  if (!user) throw new HttpError(404, 'Account request not found');
  if (user.isActive) throw new HttpError(409, 'Account is already active');
  await user.update({ isActive: true });
  res.json({ user: publicProfile(user) });
}

async function login(req, res) {
  const { identifier, password } = req.body;
  if (!identifier || typeof password !== 'string') {
    throw new HttpError(400, 'identifier and password are required');
  }

  const user = await User.findForLogin(identifier);
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, 'Invalid credentials');
  }
  if (!user.isActive) {
    throw new HttpError(403, 'Account is awaiting System Admin role verification');
  }
  const token = jwt.sign(
    { sub: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: 'mau-tulu-awuliya-clinic' }
  );
  res.json({ token, user: publicProfile(user) });
}

function me(req, res) {
  res.json({ user: publicProfile(req.user) });
}

module.exports = { register, pendingUsers, approveUser, login, me };
