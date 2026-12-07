const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const bcrypt = require('bcryptjs');
const { closeDatabase, connectDatabase } = require('../config/db');
const { initializeSchema, User } = require('../models');

async function seedAdmin(password = process.env.SEED_PASSWORD) {
  if (!password || password.length < 12) {
    throw new Error('SEED_PASSWORD must be set to at least 12 characters');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await User.findOrCreate({
    where: { username: 'mau_admin' },
    defaults: {
      email: 'admin@clinic.mau.local',
      passwordHash,
      role: 'admin',
      fullName: 'System Administrator',
      department: 'Administration'
    }
  });
}

if (require.main === module) {
  Promise.resolve()
    .then(connectDatabase)
    .then(initializeSchema)
    .then(seedAdmin)
    .then(() => console.log('Administrator account is ready.'))
    .catch(error => {
      console.error('Admin seeding failed:', error);
      process.exitCode = 1;
    })
    .finally(closeDatabase);
}

module.exports = seedAdmin;
