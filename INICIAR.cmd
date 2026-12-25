@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js 24 ou 26 em https://nodejs.org/ e tente novamente.
  pause
  exit /b 1
)
if not exist ".env" (
  echo Crie uma copia de .env.example com o nome .env e preencha DADA_PASSWORD.
  pause
  exit /b 1
)
echo Deixe esta janela aberta enquanto estiver usando o chat local.
echo Para encerrar, pressione Ctrl+C.
node --env-file=.env server.js --abrir
if errorlevel 1 pause
