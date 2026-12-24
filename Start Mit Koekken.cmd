@echo off
setlocal
cd /d "%~dp0"
set "BK_NODE=node"
if exist "%~dp0runtime\node.exe" set "BK_NODE=%~dp0runtime\node.exe"
if not exist "%~dp0runtime\node.exe" if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "BK_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
"%BK_NODE%" -e "if(parseInt(process.versions.node)<24)process.exit(1)" 2>nul
if errorlevel 1 (
  echo Installer Node.js 24 fra https://nodejs.org/ og aabn filen igen.
  pause
  exit /b 1
)
"%BK_NODE%" server/windows.mjs
if errorlevel 1 pause

