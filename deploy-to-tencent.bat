@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "BASH="
if exist "%ProgramFiles%\Git\bin\bash.exe" set "BASH=%ProgramFiles%\Git\bin\bash.exe"
if not defined BASH if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "BASH=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined BASH if exist "%LocalAppData%\Programs\Git\bin\bash.exe" set "BASH=%LocalAppData%\Programs\Git\bin\bash.exe"
if not defined BASH (
  where bash >nul 2>&1 && set "BASH=bash"
)
if not defined BASH (
  echo [x] Git Bash not found. Please install Git for Windows: https://git-scm.com/download/win
  pause
  exit /b 1
)
"%BASH%" deploy/deploy-to-tencent.sh %*
if errorlevel 1 (
  echo.
  echo [x] Deploy failed, see the output above.
  pause
  exit /b 1
)
echo.
pause
