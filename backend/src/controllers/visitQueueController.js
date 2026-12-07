const { query } = require('../config/db');
const { newId, transaction } = require('../models');
const { HttpError } = require('../middleware/authMiddleware');
const syncOpdVisit = require('../utils/opdSync');

const UNIT_LOCATIONS = {
  exam_room: 'Exam Room',
  emergency_room: 'Emergency Room',
  laboratory: 'Laboratory',
  injection_dressing: 'Injection & Dressing',
  dispensary: 'Dispensary'
};

const VISIT_FIELDS = `
  id AS "_id", student_id AS student, visit_date AS "visitDate",
  visit_type AS "visitType", current_location AS "currentLocation",
  status, created_at AS "createdAt", updated_at AS "updatedAt"
`;

const QUEUE_FIELDS = `
  id AS "_id", visit_id AS visit, student_id AS student, unit, priority,
  queue_number AS "queueNumber", queue_day AS "queueDay", status,
  joined_at AS "joinedAt", served_at AS "servedAt",
  created_at AS "createdAt", updated_at AS "updatedAt"
`;

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function enqueue(client, { visit, student, unit, priority }) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [unit]);
  const day = dayKey();
  const counter = await client.query(
    `INSERT INTO queue_counters (unit, day, sequence)
     VALUES ($1, $2::date, 1)
     ON CONFLICT (unit, day)
     DO UPDATE SET sequence = queue_counters.sequence + 1
     RETURNING sequence`,
    [unit, day]
  );
  const { rows } = await client.query(
    `INSERT INTO queue_entries (id, visit_id, student_id, unit, priority, queue_number, queue_day)
     VALUES ($1, $2, $3, $4, $5, $6, $7::date)
     RETURNING ${QUEUE_FIELDS}`,
    [newId(), visit, student, unit, priority, counter.rows[0].sequence, day]
  );
  return rows[0];
}

async function closeActiveQueues(client, visit, exceptUnit) {
  const params = [visit];
  const unitFilter = exceptUnit ? ' AND unit <> $2' : '';
  if (exceptUnit) params.push(exceptUnit);
  const { rows } = await client.query(
    `UPDATE queue_entries SET status = 'completed', updated_at = NOW()
     WHERE visit_id = $1 AND status IN ('waiting', 'serving')${unitFilter}
     RETURNING ${QUEUE_FIELDS}`,
    params
  );
  return rows;
}

function emitQueueUpdates(io, entries, action) {
  for (const queueItem of entries) {
    io.to(`unit:${queueItem.unit}`).emit('queue:updated', {
      unit: queueItem.unit, action, queueItem
    });
  }
}

async function checkIn(req, res) {
  const { studentId, emergency = false } = req.body;
  if (typeof emergency !== 'boolean') throw new HttpError(400, 'emergency must be a boolean');
  const result = await transaction(async client => {
    const studentResult = await client.query(
      'SELECT id FROM students WHERE student_id = $1',
      [String(studentId).trim()]
    );
    const student = studentResult.rows[0];
    if (!student) throw new HttpError(404, 'Student not found; register the student first');

    const unit = emergency ? 'emergency_room' : 'exam_room';
    const visitResult = await client.query(
      `INSERT INTO visits (id, student_id, visit_type, current_location, status)
       VALUES ($1, $2, $3, $4, 'Waiting') RETURNING ${VISIT_FIELDS}`,
      [newId(), student.id, emergency ? 'Emergency' : 'Normal', UNIT_LOCATIONS[unit]]
    );
    const visit = visitResult.rows[0];
    const queueItem = await enqueue(client, {
      visit: visit._id, student: student.id, unit, priority: emergency ? 1 : 2
    });
    await syncOpdVisit(visit._id, client);
    return { visit, queueItem };
  });
  req.app.get('io').to(`unit:${result.queueItem.unit}`).emit('queue:updated', {
    unit: result.queueItem.unit, action: 'joined', queueItem: result.queueItem
  });
  res.status(201).json(result);
}

async function routeVisit(req, res) {
  const { unit } = req.body;
  const result = await transaction(async client => {
    const visitResult = await client.query(
      `SELECT ${VISIT_FIELDS} FROM visits WHERE id = $1 FOR UPDATE`,
      [req.params.id.toLowerCase()]
    );
    const visit = visitResult.rows[0];
    if (!visit) throw new HttpError(404, 'Visit not found');
    if (['Completed', 'Referred'].includes(visit.status)) {
      throw new HttpError(409, `Cannot route a ${visit.status.toLowerCase()} visit`);
    }
    if (!UNIT_LOCATIONS[unit]) throw new HttpError(400, 'Unsupported destination unit');
    const active = await client.query(
      `SELECT 1 FROM queue_entries WHERE visit_id = $1 AND unit = $2
       AND status IN ('waiting', 'serving')`,
      [visit._id, unit]
    );
    if (active.rowCount) throw new HttpError(409, 'Visit already has an active queue entry for this unit');

    const queueItem = await enqueue(client, {
      visit: visit._id,
      student: visit.student,
      unit,
      priority: visit.visitType === 'Emergency' ? 1 : 2
    });
    const closed = await closeActiveQueues(client, visit._id, unit);
    const updatedResult = await client.query(
      `UPDATE visits SET current_location = $2, status = 'Waiting', updated_at = NOW()
       WHERE id = $1 RETURNING ${VISIT_FIELDS}`,
      [visit._id, UNIT_LOCATIONS[unit]]
    );
    await syncOpdVisit(visit._id, client);
    return { visit: updatedResult.rows[0], queueItem, closed };
  });
  const io = req.app.get('io');
  emitQueueUpdates(io, result.closed, 'completed');
  io.to(`unit:${unit}`).emit('queue:updated', {
    unit, action: 'joined', queueItem: result.queueItem
  });
  res.status(201).json({ visit: result.visit, queueItem: result.queueItem });
}

async function listQueue(req, res) {
  const { rows } = await query(
    `SELECT q.id AS "_id", q.unit, q.priority,
       q.queue_number AS "queueNumber", q.queue_day AS "queueDay",
       q.status, q.joined_at AS "joinedAt", q.served_at AS "servedAt",
       q.created_at AS "createdAt", q.updated_at AS "updatedAt",
       json_build_object(
         '_id', s.id, 'studentId', s.student_id, 'fullName', s.full_name,
         'department', s.department, 'year', s.year, 'sex', s.sex
       ) AS student,
       json_build_object(
         '_id', v.id, 'visitType', v.visit_type,
         'currentLocation', v.current_location, 'status', v.status
       ) AS visit
     FROM queue_entries q
     JOIN students s ON s.id = q.student_id
     JOIN visits v ON v.id = q.visit_id
     WHERE q.unit = $1 AND q.status IN ('waiting', 'serving') AND q.queue_day = $2::date
     ORDER BY CASE q.status WHEN 'serving' THEN 0 ELSE 1 END, q.priority, q.joined_at`,
    [req.query.unit, dayKey()]
  );
  res.json({ queue: rows });
}

function canAccessQueue(user, unit) {
  return user.role === 'admin' || user.role === 'clinic_head' || user.role === unit;
}

async function next(req, res) {
  const result = await transaction(async client => {
    const targetResult = await client.query(
      `SELECT ${QUEUE_FIELDS} FROM queue_entries WHERE id = $1 FOR UPDATE`,
      [req.params.id.toLowerCase()]
    );
    const target = targetResult.rows[0];
    if (!target) throw new HttpError(404, 'Queue item not found');
    if (target.status !== 'waiting') throw new HttpError(409, 'Only waiting queue items can be called');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [target.unit]);
    const serving = await client.query(
      `SELECT 1 FROM queue_entries WHERE unit = $1 AND status = 'serving'`,
      [target.unit]
    );
    if (serving.rowCount) throw new HttpError(409, 'A patient is already being served in this unit');
    const first = await client.query(
      `SELECT id FROM queue_entries WHERE unit = $1 AND status = 'waiting'
       ORDER BY priority, joined_at, id LIMIT 1`,
      [target.unit]
    );
    if (!first.rows[0] || first.rows[0].id !== target._id) {
      throw new HttpError(409, 'Call the highest-priority waiting patient first');
    }
    const claimedResult = await client.query(
      `UPDATE queue_entries SET status = 'serving', served_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND status = 'waiting' RETURNING ${QUEUE_FIELDS}`,
      [target._id]
    );
    const claimed = claimedResult.rows[0];
    if (!claimed) throw new HttpError(409, 'Queue item is no longer waiting');
    const studentResult = await client.query(
      `SELECT id AS "_id", student_id AS "studentId", full_name AS "fullName"
       FROM students WHERE id = $1`,
      [claimed.student]
    );
    claimed.student = studentResult.rows[0];
    await client.query(
      `UPDATE visits SET status = 'In-Progress', updated_at = NOW()
       WHERE id = $1 AND status = 'Waiting'`,
      [claimed.visit]
    );
    await syncOpdVisit(claimed.visit, client);
    return claimed;
  });
  req.app.get('io').to(`unit:${result.unit}`).emit('queue:updated', {
    unit: result.unit, action: 'serving', queueItem: result
  });
  res.json({ queueItem: result });
}

async function updateQueueStatus(req, res) {
  const { status } = req.body;
  const result = await transaction(async client => {
    const targetResult = await client.query(
      `SELECT ${QUEUE_FIELDS} FROM queue_entries WHERE id = $1 FOR UPDATE`,
      [req.params.id.toLowerCase()]
    );
    const item = targetResult.rows[0];
    if (!item) throw new HttpError(404, 'Queue item not found');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [item.unit]);
    if (status === 'serving') {
      if (item.status !== 'waiting') throw new HttpError(409, 'Only waiting items can start serving');
      const serving = await client.query(
        `SELECT 1 FROM queue_entries WHERE unit = $1 AND status = 'serving'`,
        [item.unit]
      );
      if (serving.rowCount) throw new HttpError(409, 'A patient is already being served in this unit');
      const first = await client.query(
        `SELECT id FROM queue_entries WHERE unit = $1 AND status = 'waiting'
         ORDER BY priority, joined_at, id LIMIT 1`,
        [item.unit]
      );
      if (!first.rows[0] || first.rows[0].id !== item._id) {
        throw new HttpError(409, 'Call the highest-priority waiting patient first');
      }
    } else if (item.status !== 'serving') {
      throw new HttpError(409, 'Only serving items can be completed');
    }

    const updated = await client.query(
      `UPDATE queue_entries SET status = $2,
       served_at = CASE WHEN $2 = 'serving' THEN NOW() ELSE served_at END,
       updated_at = NOW() WHERE id = $1 RETURNING ${QUEUE_FIELDS}`,
      [item._id, status]
    );
    if (status === 'serving') {
      await client.query(
        `UPDATE visits SET status = 'In-Progress', updated_at = NOW() WHERE id = $1`,
        [item.visit]
      );
      await syncOpdVisit(item.visit, client);
    }
    return updated.rows[0];
  });
  req.app.get('io').to(`unit:${result.unit}`).emit('queue:updated', {
    unit: result.unit, action: status, queueItem: result
  });
  res.json({ queueItem: result });
}

module.exports = { checkIn, routeVisit, listQueue, next, updateQueueStatus, canAccessQueue };
