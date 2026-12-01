# CAMPORA — Staging Deployment & Rollback Guide

> **Scope:** Staging only. Never point staging services at the production Neon database branch.

---

## 1. Isolated Staging Database (Neon)

1. In the Neon Console, create a dedicated **`campora-staging`** branch/database from your project.
2. Copy the **staging** connection string (`?sslmode=require`).
3. Verify migrations on the **staging** database only (never run against production without explicit approval):
   ```bash
   cd backend
   # Set DATABASE_URL in your shell to the STAGING branch URL
   alembic upgrade head
   alembic current   # must show: 3b7d9f1a2c4e (head)
   ```
4. If the staging branch starts empty, seed initial demo accounts/records:
   ```bash
   python seed.py
   ```

---

## 2. Environment Variable Checklist

### Backend (Render — `campora-backend-staging`)
| Variable | Value / Notes |
|---|---|
| `DATABASE_URL` | Neon **staging** branch URL (`postgresql+psycopg2://...?sslmode=require`) |
| `SECRET_KEY` | Random 32+ char secret (different from local/prod) |
| `CORS_ORIGINS` | Exact Vercel staging HTTPS origin, e.g. `https://campora-staging.vercel.app` |
| `VAPID_PUBLIC_KEY` | Generated base64url VAPID public key (exposed via `/api/push/vapid-public-key`) |
| `VAPID_PRIVATE_KEY` | Generated base64url/PEM VAPID private key (**secret — `sync: false`, never commit**) |
| `VAPID_CLAIMS_SUB` | Contact URI for VAPID claims (default `mailto:alerts@campora.local`) |
| `ALERT_ESCALATION_MINUTES` | Minutes before unacknowledged HIGH-risk alerts (`score >= 0.65`) escalate to department HOD (default `30`) |
| `NOTIFICATION_MAX_ATTEMPTS` | Maximum outbox delivery attempts before marking permanently failed (default `5`) |
| `NOTIFICATION_RETRY_BASE_SECONDS` | Base seconds for exponential backoff (`base * 2^(attempt-1)`, default `60`) |
| `CRON_SECRET` | Strong random secret protecting `POST /api/internal/escalate` (`sync: false`) |

> **Threshold vs Escalation Timing:** The ML model classifies **HIGH** risk at `risk_score >= 0.65` (`HIGH_MIN = 0.65`). All newly generated HIGH-risk alerts notify the responsible teacher immediately; if unacknowledged after `ALERT_ESCALATION_MINUTES` (default `30`), the backend scheduler escalates the alert once to the authorized department HOD.

### Frontend (Vercel — `frontend/` root directory)
| Variable | Value / Notes |
|---|---|
| `VITE_API_BASE_URL` | Exact Render staging HTTPS URL, e.g. `https://campora-backend-staging.onrender.com` |

---

## 3. Staging Deployment Steps

1. Push the repository to GitHub (`.gitignore` excludes `.env`, `backend/backups/`, `*.sql`, `*.dump`, `frontend/dist/`).
2. **Render (Backend):**
   - Connect the GitHub repo as a Web Service (or Blueprint via `render.yaml`).
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `cd backend && alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Health Check Path: `/api/health`
   - Configure `DATABASE_URL` (staging), `SECRET_KEY`, `CORS_ORIGINS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_CLAIMS_SUB`, and `ALERT_ESCALATION_MINUTES`.
   - Confirm `GET https://<render-staging>/api/health` returns `{"status":"ok","db_connected":true,...}`.
3. **Vercel (Frontend):**
   - Import the GitHub repo with **Root Directory** = `frontend`.
   - Framework Preset: `Vite` (`npm run build`, output `dist`).
   - Set `VITE_API_BASE_URL` to the Render staging HTTPS URL.
   - `frontend/vercel.json` handles SPA client-side routes (`/hod-portal`, `/alerts`, `/students/:id`, etc.).
4. **External Scheduler (Recommended on Free Tier):**
   - Because Render free-tier web services sleep after ~15 minutes of inactivity, configure an external HTTP scheduler (e.g., GitHub Actions scheduled workflow or cron-job.org) every 5–10 minutes to call:
     ```bash
     curl -X POST https://<render-staging>/api/internal/escalate \
       -H "X-Cron-Secret: <CRON_SECRET>"
     ```
   - This wakes the service if asleep and runs the exact same atomic escalation and outbox retry logic.

---

## 4. Rollback Procedure

- **Frontend (Vercel):** In Vercel Dashboard → Deployments → select the previous healthy deployment → **Promote to Production / Instant Rollback**.
- **Backend (Render):** In Render Dashboard → Deploys → select the previous healthy commit → **Rollback to this deploy**.
- **Database (Neon):** If a migration needs reversal on staging:
  ```bash
  cd backend
  alembic downgrade -1
  ```
  Or restore the Neon `campora-staging` branch to a pre-deploy point-in-time snapshot in the Neon Console (zero impact on production branch).
