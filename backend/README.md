# MAU Tulu Awuliya Clinic API

Sequelize/PostgreSQL-backed REST API and authenticated Socket.IO events for student records, visit check-in and routing, queues, pharmacy stock, and OPD reports.

## Requirements and setup

- Node.js 20+
- PostgreSQL 13 or later

```powershell
Set-Location backend
Copy-Item .env.example .env
npm install
npm run seed
npm run dev
```

Set a unique random `JWT_SECRET` of at least 32 characters, a PostgreSQL `DATABASE_URL`, a unique `SEED_PASSWORD` of at least 12 characters, and the frontend origin(s) in `CORS_ORIGIN` (comma-separated). `DATABASE_SSL` defaults to `false` for local PostgreSQL; set it to `true` for remote databases with a verifiable TLS certificate. The API creates missing tables and indexes on startup unless `DB_AUTO_MIGRATE=false`.

The seed command creates the `mau_admin` account with email `admin@clinic.mau.local`; its password is `SEED_PASSWORD`. Staff can request accounts through `POST /api/auth/register`; requests remain inactive until an administrator reviews them with `GET /api/auth/pending` and approves them with `PATCH /api/auth/:id/approve`.

## REST endpoints

All endpoints other than `POST /api/auth/login`, `POST /api/auth/register`, and `GET /health` require `Authorization: Bearer <JWT>` as specified by their role access.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public; creates an inactive staff account request |
| POST | `/api/auth/login` | Public; accepts `identifier` (username or email) and `password` |
| GET | `/api/auth/me` | Authenticated staff |
| GET | `/api/auth/pending` | admin |
| PATCH | `/api/auth/:id/approve` | admin |
| GET | `/api/students/search?q=...` | Care team search |
| POST | `/api/students` | card room/admin |
| GET | `/api/students/:id` | Care team; `id` can be record ID or student ID |
| POST | `/api/visits/check-in` | card room/admin; body: `studentId`, optional boolean `emergency` |
| PUT | `/api/visits/:id/route` | Exam/emergency/injection staff, clinic head, admin |
| GET | `/api/queue?unit=...` | Unit staff, clinic head, admin |
| PUT | `/api/queue/:id/next`, `/api/queue/:id/status` | Queue's unit staff, clinic head, admin |
| GET, POST | `/api/pharmacy` | Drug store, dispensary, clinic head, admin; create is drug store/admin only |
| GET | `/api/reports/opd-register`, `/api/reports/analytics` | Clinic head/admin |

Visit routing accepts `{ "unit": "exam_room|emergency_room|laboratory|injection_dressing|dispensary" }`. Queue list entries are sorted with serving items first, then emergency priority, then arrival time.

Supported Socket.IO events use the same JWT in `auth.token`. Unit staff join only their own queue room; clinic head and admin join all. Queue updates emit `queue:updated`.

## Operational notes

- `GET /health` is a liveness check; production deployments should add a database readiness check at the platform level.
- Use a least-privilege PostgreSQL role for the API. For production, provision schema changes through a reviewed database migration and set `DB_AUTO_MIGRATE=false`; Sequelize startup sync only creates missing tables and indexes and does not migrate existing columns.
- Patient health data is returned only to authenticated roles authorized for care/reporting. Deploy behind TLS and restrict database/network access; configure backups and retention to meet applicable health-data requirements.
- The legacy clinical, laboratory, referral, and prescription modules are not included in this reduced backend layout.
