const { query } = require('../config/db');
const { HttpError } = require('../middleware/authMiddleware');

function dateRange(req) {
  let from;
  let to;
  if (req.query.from) {
    from = new Date(req.query.from);
    if (Number.isNaN(from.getTime())) throw new HttpError(400, 'from must be a valid date');
    from.setUTCHours(0, 0, 0, 0);
  }
  if (req.query.to) {
    to = new Date(req.query.to);
    if (Number.isNaN(to.getTime())) throw new HttpError(400, 'to must be a valid date');
    to.setUTCHours(23, 59, 59, 999);
  }
  if (from && to && from > to) throw new HttpError(400, 'from must not be after to');
  return { from, to };
}

function whereDate(column, range) {
  const clauses = [];
  const params = [];
  if (range.from) {
    params.push(range.from);
    clauses.push(`${column} >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    clauses.push(`${column} <= $${params.length}`);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

async function opdRegister(req, res) {
  const filter = whereDate('o.visit_date', dateRange(req));
  const { rows } = await query(
    `SELECT v.id AS "_id", v.visit_date AS "visitDate",
       v.visit_type AS "visitType", v.current_location AS "currentLocation", v.status,
       v.created_at AS "createdAt", v.updated_at AS "updatedAt",
       json_build_object(
         '_id', s.id, 'studentId', s.student_id,
         'medicalRecordNumber', s.medical_record_number,
         'fullName', s.full_name, 'department', s.department,
         'year', s.year, 'sex', s.sex, 'age', s.age
       ) AS student
     FROM opd_register o
     JOIN visits v ON v.id = o.visit_id
     JOIN students s ON s.id = o.student_id
     ${filter.sql}
     ORDER BY o.visit_date DESC`,
    filter.params
  );
  res.json({ visits: rows });
}

async function analytics(req, res) {
  const range = dateRange(req);
  const visitFilter = whereDate('visit_date', range);
  const queueFilter = whereDate('v.visit_date', range);
  const metricsFilter = queueFilter.sql
    ? `${queueFilter.sql} AND q.served_at IS NOT NULL`
    : 'WHERE q.served_at IS NOT NULL';
  const { rows: totalsRows } = await query(
    `SELECT status, COUNT(*)::integer AS count FROM visits ${visitFilter.sql} GROUP BY status`,
    visitFilter.params
  );
  const [waitMetrics, workload] = await Promise.all([
    query(
      `SELECT AVG(EXTRACT(EPOCH FROM (q.served_at - q.joined_at)) * 1000) AS "averageWaitMs"
       FROM queue_entries q JOIN visits v ON v.id = q.visit_id
       ${metricsFilter}`,
      queueFilter.params
    ),
    query(
      `SELECT q.unit AS "_id", COUNT(*)::integer AS total,
         COUNT(*) FILTER (WHERE q.status = 'waiting')::integer AS waiting,
         COUNT(*) FILTER (WHERE q.status = 'completed')::integer AS completed
       FROM queue_entries q JOIN visits v ON v.id = q.visit_id
       ${queueFilter.sql}
       GROUP BY q.unit ORDER BY q.unit`,
      queueFilter.params
    )
  ]);
  const totals = { total: 0, waiting: 0, in_progress: 0, completed: 0, referred: 0 };
  for (const row of totalsRows) {
    const key = row.status.toLowerCase().replace('-', '_');
    totals[key] = row.count;
    totals.total += row.count;
  }
  const averageWaitMs = waitMetrics.rows[0].averageWaitMs;
  res.json({
    metrics: {
      ...totals,
      averageWaitingTimeMinutes: averageWaitMs
        ? Math.round(Number(averageWaitMs) / 60000 * 100) / 100
        : 0,
      unitWorkload: workload.rows
    }
  });
}

module.exports = { opdRegister, analytics };
