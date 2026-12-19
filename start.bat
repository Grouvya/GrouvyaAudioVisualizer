@echo off
cd /d "%~dp0"
if exist "node_modules\.bin\electron.cmd" (
  start "" "node_modules\.bin\electron.cmd" .
) else (
  echo Electron not found, launching in browser...
  start "" "http://127.0.0.1:3847"
  node server.js
)
