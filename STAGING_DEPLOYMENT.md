# CAMPORA — Staging Deployment & Rollback Guide

> **Scope:** Staging only. Never point staging services at the production Neon database branch.

---

## 1. Isolated Staging Database (Neon)

1. In the Neon Console, create a dedicated **`staging`** branch from your project (or a separate staging database).
2. Copy the **staging** connection string (`?sslmode=require`).
3. Verify migrations on the staging branch before starting the app:
   ```bash
   cd backend
   # Set DATABASE_URL in your shell to the STAGING branch URL
   alembic upgrade head
   alembic current   # must show: 9fe19cfc2681 (head)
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
   - Configure `DATABASE_URL` (staging), `SECRET_KEY`, and `CORS_ORIGINS`.
   - Confirm `GET https://<render-staging>/api/health` returns `{"status":"ok","db_connected":true,...}`.
3. **Vercel (Frontend):**
   - Import the GitHub repo with **Root Directory** = `frontend`.
   - Framework Preset: `Vite` (`npm run build`, output `dist`).
   - Set `VITE_API_BASE_URL` to the Render staging HTTPS URL.
   - `frontend/vercel.json` handles SPA client-side routes (`/hod-portal`, `/alerts`, `/students/:id`, etc.).

---

## 4. Rollback Procedure

- **Frontend (Vercel):** In Vercel Dashboard → Deployments → select the previous healthy deployment → **Promote to Production / Instant Rollback**.
- **Backend (Render):** In Render Dashboard → Deploys → select the previous healthy commit → **Rollback to this deploy**.
- **Database (Neon):** If a migration needs reversal on staging:
  ```bash
  cd backend
  alembic downgrade -1
  ```
  Or restore the Neon `staging` branch to a pre-deploy point-in-time snapshot in the Neon Console (zero impact on production branch).
