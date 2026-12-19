@echo off
cd /d "%~dp0server"
title xianpu-server
echo Starting xianpu backend on http://127.0.0.1:3000 ...
call npm start
pause
