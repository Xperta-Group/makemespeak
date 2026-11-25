@echo off
rem Arranca a API e o frontend do MakeMeSpeak e abre a app no navegador.
rem Para parar: fecha as duas janelas que se abrem (ou Ctrl+C em cada uma).

cd /d "%~dp0"

if not exist "backend\.venv\Scripts\activate.bat" (
  echo Falta o ambiente Python em backend\.venv. Segue a seccao "Como correr" do README.
  pause
  exit /b 1
)
if not exist "frontend\node_modules" (
  echo A instalar as dependencias do frontend pela primeira vez...
  pushd frontend
  call npm install
  popd
)

echo A arrancar a base de dados (PostgreSQL no Docker)...
docker compose up -d db
if errorlevel 1 (
  echo Nao foi possivel arrancar o PostgreSQL. Abre o Docker Desktop e tenta de novo.
  pause
  exit /b 1
)

start "MakeMeSpeak - API" cmd /k "cd backend && call .venv\Scripts\activate.bat && uvicorn app.main:app --reload --host 0.0.0.0"
start "MakeMeSpeak - App" cmd /k "cd frontend && npm start"

echo A arrancar... a app abre no navegador assim que estiver pronta (pode demorar ate 1 minuto).
powershell -NoProfile -Command "for($i=0;$i -lt 120;$i++){try{Invoke-WebRequest -UseBasicParsing http://localhost:4200 -TimeoutSec 2 | Out-Null; exit 0}catch{Start-Sleep 1}}; exit 1"
if errorlevel 1 (
  echo A app nao arrancou. Ve a janela "MakeMeSpeak - App" para saber o erro.
  pause
  exit /b 1
)
start "" http://localhost:4200
