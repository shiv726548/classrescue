# ClassRescue

**ClassRescue** helps a college timetable coordinator handle sudden teacher absences and room/lab outages without creating clashes.

## Problem

When a faculty member goes on leave or a lab goes down mid-day, coordinators scramble across WhatsApp groups and spreadsheets to find free substitutes and rooms without double-booking teachers, rooms, or classes—or accidentally putting a lab session into a lecture room.

## Architecture: AI reads, code decides

```
Coordinator message (<= 300 chars)
        │
        ▼
[app/parser.py]  Gemini (google-genai, 8s timeout) OR offline regex parser
        │  strict Pydantic JSON (names validated against seed data; never picks substitutes)
        ▼
[app/scheduler.py]  Pure-Python backtracking solver
        │  1) Most classes fixed
        │  2) Fewest changes to earlier fixes
        │  3) Fewest time moves
        │  4) Lightest teacher load today
        ▼
[validate()]  Independent clash, lab-rule & unavailability checker
        │
        ▼
Preview returned to UI  ──(coordinator clicks Apply)──▶  Session store updated + WhatsApp notice
```

- **AI never edits the timetable or chooses a substitute.** If Gemini is unconfigured, times out (8s), fails, or runs out of quota, a rule-based regex parser takes over automatically and shows an `offline parser` badge.
- **Disruptions accumulate** on top of the updated timetable, re-checking earlier fixes and reporting any that broke and were repaired.
- **Unresolved classes** clearly explain why every candidate teacher/room in the same and later slots was rejected, and mark the notice as `"to be confirmed by coordinator"`.

## Seed Data

| Time | Class | Subject | Faculty | Room |
|---|---|---|---|---|
| 10-11 | SY-A | DSA | Patil | 301 |
| 11-12 | SY-A | DBMS Lab | Kulkarni | Lab 2 |
| 11-12 | SY-B | DSA | Patil | 302 |
| 12-1 | SY-B | Maths | Joshi | 302 |

Extra availability: **Joshi** 10-12, **Deshmukh** 11-1, **Kulkarni** 12-1, **Room 303** 10-1, **Lab 1** 12-1.

## Security Measures

- **Refuses to start** if `ACCESS_CODE` or `SECRET_KEY` is missing.
- **User accounts & Argon2**: Email/password signup requires the coordinator invite code (`ACCESS_CODE`), stores users in SQLite locally (`classrescue.db`) or Postgres via `DATABASE_URL` on Render, and hashes passwords with **Argon2** (`argon2-cffi`). Passwords and keys are never logged.
- **Access code backup login**: `ACCESS_CODE` verified with `hmac.compare_digest` (also used as the invite code for account creation).
- **Signed session cookie** (`HttpOnly`, `SameSite=Strict`, HMAC-SHA256 signed with `SECRET_KEY`). `Secure` is always enabled on non-localhost hosts; it can only be disabled on `localhost` / `127.0.0.1` / `::1` via `COOKIE_SECURE=false`.
- **Auth gate**: Every `/api/*` data endpoint requires a valid signed cookie matching an active server-side session (`/api/login`, `/api/signup`, `/api/logout`, and `/health` are the only open endpoints).
- **Server-side in-memory session store** with LRU session cap, undo stack cap, history cap, and preview cap (single worker).
- **Preview-before-apply**: `/api/apply` accepts only a `preview_id` and rejects stale or already-used previews (`409 Conflict`).
- **Rate limiting** on `/api/login` (10 req/min/IP), `/api/signup` (10 req/min/IP), and `/api/message` (30 req/min/client).
- **Strict input validation**: Pydantic `extra="forbid"` rejects unknown fields; messages capped at 300 chars.
- **Prompt safety**: user messages are wrapped in `<untrusted_message>...</untrusted_message>` and treated strictly as data. `GEMINI_API_KEY` stays server-side only and is never logged.
- **HTTP hardening**: same-origin only (no CORS), CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `/docs` `/redoc` `/openapi.json` disabled, clean JSON 500 handler (no stack traces), zero `dangerouslySetInnerHTML`.

## Run Locally (Without Docker)

1. Configure environment variables:
   ```bash
   cp .env.example .env
   # Set ACCESS_CODE and a long random SECRET_KEY
   # Keep COOKIE_SECURE=false for localhost HTTP
   ```
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Build the React frontend:
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```
4. Start FastAPI serving both `/api` and the built UI on port 8000 (single worker):
   ```bash
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
   ```
5. Open `http://localhost:8000`.

## Run Tests

```bash
pytest -v
```

## Run with Docker

```bash
cp .env.example .env
# Edit .env with strong ACCESS_CODE and SECRET_KEY
docker compose up --build
```

Or build directly:

```bash
docker build -t classrescue .
docker run --rm -p 8000:8000 --env-file .env classrescue
```

## Deploy Notes

- Run **one worker** (`--workers 1`) because session state is stored in memory.
- Set `COOKIE_SECURE=true` in production behind HTTPS (non-localhost hosts enforce `Secure` automatically regardless).
- Use a strong random `SECRET_KEY` (32+ bytes) and rotate `ACCESS_CODE` as needed.
- Container runs as non-root `appuser` and listens on `0.0.0.0:${PORT:-8000}`.

## The 4 Demo Messages (Run in Sequence)

1. `Patil sir is on leave after 11`
   → **SY-B DSA** (11-12) reassigned to **Deshmukh** (lightest load). SY-A DSA (10-11) unchanged.
2. `Lab 2 PCs are down today`
   → **SY-A DBMS Lab** moves to **12-1** in **Lab 1** with **Kulkarni**. Fix 1 stays.
3. `Deshmukh sir is also absent`
   → No time given (assumed whole day). Fix 1 is broken and **repaired with Joshi**. Fix 2 stays.
4. `Joshi sir won't be coming`
   → No time given (assumed whole day). **SY-B DSA (11-12)** and **SY-B Maths (12-1)** become **UNRESOLVED** with full rejection reasons; WhatsApp notice says `"to be confirmed by coordinator"`.

## Limitations

- Single-instance, in-memory state (no database; restarting the server resets active sessions).
- Hardcoded single-day seed timetable for SY-A and SY-B (no multi-day/CSV import).
- In-memory rate limiter resets on restart.
- Gemini free-tier / missing-key mode falls back to the offline regex parser, which handles common phrasings but not arbitrary slang.
