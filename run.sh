#!/usr/bin/env bash
# One-command start (Linux / macOS / Git-Bash). Builds the UI once, seeds demo data, starts the server.
set -e
cd "$(dirname "$0")"
pip install -r requirements.txt
[ -d frontend/dist ] || (cd frontend && npm install && npm run build)
cd backend
[ -f ml/model.joblib ] || python -m ml.train
python seed.py
echo "Open http://localhost:8000"
python -m uvicorn app.main:app --port 8000
