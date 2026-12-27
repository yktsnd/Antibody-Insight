@echo off
setlocal
set "TAP_PYTHON=%LOCALAPPDATA%\AntibodyInsight\tap2\env\Scripts\python.exe"
if not exist "%TAP_PYTHON%" (
  echo Set up the optional TAP runtime first. See docs\tap2-local.md.
  pause
  exit /b 1
)
echo Antibody Insight - TAP 2.0.1 Local Web
echo Keep this window open. Save results before closing. Press Ctrl+C to stop.
"%TAP_PYTHON%" -I -B "%~dp0tools\tap2_web.py" %*
if errorlevel 1 pause
