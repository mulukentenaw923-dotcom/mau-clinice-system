const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { connectDatabase, closeDatabase } = require('./config/db');
const { initializeSchema } = require('./models');
const User = require('./models/User');
const visitRoutes = require('./routes/visitRoutes');

const routeModules = [
  ['/api/auth', './routes/authRoutes'],
  ['/api/students', './routes/studentRoutes'],
  ['/api/pharmacy', './routes/pharmacyRoutes'],
  ['/api/reports', './routes/reportRoutes']
];

function allowedOrigins() {
  return (process.env.CORS_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
}

function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.status = 404;
  next(error);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  let status = error.status || 500;
  let message = status === 500 ? 'Internal server error' : error.message;
  const databaseCode = error.original && error.original.code
    ? error.original.code
    : error.parent && error.parent.code
      ? error.parent.code
      : error.code;
  if (error.name === 'SequelizeUniqueConstraintError' || databaseCode === '23505') {
    status = 409;
    message = 'A record with the supplied unique value already exists';
  } else if (
    error.name === 'SequelizeValidationError' ||
    error.name === 'SequelizeForeignKeyConstraintError' ||
    ['23502', '23503', '23514', '22P02'].includes(databaseCode)
  ) {
    status = 400;
    message = 'The supplied data is invalid';
  }
  if (status >= 500) console.error(error);
  res.status(status).json({
    error: { message, ...(process.env.NODE_ENV === 'development' && status >= 500 ? { detail: error.message } : {}) }
  });
}

function createApp() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters');
  }
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  const origins = allowedOrigins();
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin is not allowed by CORS'));
    },
    credentials: true
  }));
  app.use(express.json({ limit: '1mb' }));
  morgan.token('safe-url', req => req.path);
  app.use(morgan(':method :safe-url :status :response-time ms'));
  app.get('/health', (req, res) => res.json({ status: 'ok' }));

  for (const [route, modulePath] of routeModules) {
    app.use(route, require(modulePath));
  }
  app.use('/api/visits', visitRoutes);
  app.use('/api/queue', visitRoutes.queueRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

function configureRealtime(io) {
  const roleRooms = {
    exam_room: 'unit:exam_room',
    emergency_room: 'unit:emergency_room',
    laboratory: 'unit:laboratory',
    injection_dressing: 'unit:injection_dressing',
    dispensary: 'unit:dispensary'
  };
  io.use(async (socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication required'));

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'mau-tulu-awuliya-clinic' });
    } catch {
      return next(new Error('Invalid or expired authentication token'));
    }

    let user;
    try {
      user = await User.findById(payload.sub);
    } catch (error) {
      console.error('Unable to load Socket.IO user:', error);
      return next(new Error('Authentication service unavailable'));
    }
    if (!user || !user.isActive) return next(new Error('Authentication required'));
    socket.data.user = user;
    return next();
  });
  io.on('connection', socket => {
    const user = socket.data.user;
    if (user.role === 'admin' || user.role === 'clinic_head') {
      socket.join(Object.values(roleRooms));
    } else if (roleRooms[user.role]) {
      socket.join(roleRooms[user.role]);
    }
  });
}

async function start() {
  const app = createApp();
  await connectDatabase();
  let server;
  let io;
  let port;
  try {
    if (process.env.DB_AUTO_MIGRATE !== 'false') await initializeSchema();
    server = http.createServer(app);
    io = new Server(server, { cors: { origin: allowedOrigins(), credentials: true } });
    configureRealtime(io);
    app.set('io', io);

    port = Number(process.env.PORT) || 5000;
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, resolve);
    });
  } catch (error) {
    try {
      if (io) await new Promise(resolve => io.close(resolve));
      await closeDatabase();
    } catch (cleanupError) {
      console.error('Unable to clean up after startup failure:', cleanupError);
    }
    throw error;
  }
  console.log(`Clinic API listening on port ${port}`);

  let shuttingDown = false;
  const shutdown = async signal => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; closing server`);
    await new Promise(resolve => io.close(resolve));
    await closeDatabase();
  };
  process.once('SIGINT', () => shutdown('SIGINT').catch(error => {
    console.error('Unable to shut down cleanly:', error);
    process.exitCode = 1;
  }));
  process.once('SIGTERM', () => shutdown('SIGTERM').catch(error => {
    console.error('Unable to shut down cleanly:', error);
    process.exitCode = 1;
  }));
}

if (require.main === module) {
  start().catch(error => {
    console.error('Unable to start Clinic API:', error);
    process.exitCode = 1;
  });
}

module.exports = { createApp, start };
