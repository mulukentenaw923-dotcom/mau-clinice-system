const crypto = require('crypto');
const { Sequelize } = require('sequelize');

const databaseUrl = new URL(process.env.DATABASE_URL);
const sslMode = databaseUrl.searchParams.get('sslmode');
const sslEnabled = process.env.DATABASE_SSL === 'true' ||
  process.env.DB_SSL === 'true' ||
  ['allow', 'prefer', 'require', 'verify-ca', 'verify-full'].includes(sslMode);
databaseUrl.searchParams.delete('sslmode');

const sequelize = new Sequelize(databaseUrl.toString(), {
  dialect: 'postgres',
  logging: false,
  dialectOptions: sslEnabled
    ? { ssl: { require: true, rejectUnauthorized: true } }
    : {},
  pool: {
    max: Number(process.env.DB_POOL_MAX) || 10,
    idle: 30000,
    acquire: 5000
  }
});

async function query(sql, bind = [], transaction) {
  const result = await sequelize.query(sql, { bind, transaction });
  if (
    Array.isArray(result) &&
    result.length === 2 &&
    (Array.isArray(result[0]) || result[0] === undefined) &&
    Number.isInteger(result[1])
  ) {
    return { rows: result[0] || [], rowCount: result[1] };
  }
  const rows = Array.isArray(result) ? result : [];
  return {
    rows,
    rowCount: rows.length
  };
}

async function connectDatabase() {
  await sequelize.authenticate();
  console.log('Connected to PostgreSQL');
}

async function closeDatabase() {
  await sequelize.close();
}

function newId() {
  return crypto.randomBytes(12).toString('hex');
}

module.exports = { sequelize, query, newId, connectDatabase, closeDatabase };
