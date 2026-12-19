# Local setup

This guide gets OpsPulse running on your machine. You need **Node.js 20 or newer** (built and tested with Node 22) and **npm**.

## 1. Choose a MongoDB

### Option A: MongoDB Atlas (no install)
1. Create a free account and an M0 cluster at <https://www.mongodb.com/atlas>.
2. Database Access: create a database user with a password (avoid special characters, or URL-encode them).
3. Network Access: add your current IP address (or `0.0.0.0/0` for a throwaway demo only).
4. Connect, Drivers: copy the `mongodb+srv://...` string and add the database name `/opspulse` before the `?`.

### Option B: Local MongoDB
- **Docker:** `docker compose up -d` (uses `docker-compose.yml`, exposes `mongodb://127.0.0.1:27017`).
- **Native install:** install MongoDB Community Server and start `mongod`.

Standalone MongoDB works. OpsPulse uses transactions where the deployment supports them (Atlas, replica sets) and otherwise falls back to the same writes without a transaction.

## 2. Configure environment

```bash
cp .env.example server/.env
```

Edit `server/.env`:
- `MONGODB_URI`: your Atlas string or `mongodb://127.0.0.1:27017/opspulse`.
- `JWT_SECRET`: optional in development, mandatory (32+ characters) in production.
- Leave `SEED_PASSWORD` empty to use the development-only demo password shown in the README.

The client needs no configuration locally: Vite proxies `/api` to `http://localhost:5000`.

## 3. Install dependencies

```bash
npm run install:all
```
(or run `npm install` inside `server/` and `client/`).

## 4. Seed demo data (optional but recommended)

```bash
npm run seed
```
Safe to run repeatedly. Creates 4 demo users, 5 services, 8 sample incidents with alerts, checks and audit entries, all labelled as sample data. The command prints the demo password (development only).

## 5. Run

Two terminals:
```bash
npm run dev:server   # API on http://localhost:5000
npm run dev:client   # UI on  http://localhost:5173
```
Open <http://localhost:5173> and sign in with a demo account (see README). Try the automation: open **Payment API** in the service registry, choose outcome **Down**, press **Run check**. An alert and a SEV-1 incident appear. Run it again and no duplicate is created.

## 6. Test and build

```bash
npm test             # server tests (see below)
npm run typecheck    # TypeScript, both packages
npm run lint
npm run build        # server (tsc) and client (vite)
```

The server tests use `mongodb-memory-server`, which downloads a MongoDB binary on first run (needs internet; roughly 100 to 200 MB, cached afterwards). No real database is touched. If you already have `mongod` installed and downloads are blocked, point to it:

```bash
MONGOMS_SYSTEM_BINARY=/path/to/mongod npm test
```

## Troubleshooting
- **"Cannot reach the server"** in the UI: the API is not running or `PORT` differs from the proxy target (`VITE_PROXY_TARGET`).
- **Atlas connection timeout:** your IP is not on the Atlas Network Access list.
- **Server exits on start in production:** `JWT_SECRET` is missing or too short (by design).
- **Tests hang on first run:** the MongoDB binary is still downloading.
