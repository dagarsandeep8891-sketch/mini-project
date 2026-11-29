@echo off
REM One-command start for Windows
cd /d %~dp0
pip install -r requirements.txt
if not exist frontend\dist (cd frontend && call npm install && call npm run build && cd ..)
cd backend
if not exist ml\model.joblib python -m ml.train
python seed.py
echo Open http://localhost:8000
python -m uvicorn app.main:app --port 8000
