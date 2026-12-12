@echo off
cd /d "%~dp0"
echo Starting FFC Backend (FastAPI on port 8000)...
start "FFC Backend API (8000)" cmd /k "backend\venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000"
echo Starting FFC Frontend (Next.js on port 3000)...
start "FFC Frontend UI (3000)" cmd /k "cd /d frontend && npm run dev"
timeout /t 4 >nul
start "" "http://localhost:3000"
