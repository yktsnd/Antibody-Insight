@echo off
setlocal
echo Antibody Insight - Local Web
echo Keep this window open. Save a snapshot before closing. Press Ctrl+C to stop.
set "TAP_PYTHON=%LOCALAPPDATA%\AntibodyInsight\tap2\env\Scripts\python.exe"
if exist "%TAP_PYTHON%" (
  "%TAP_PYTHON%" -I -B "%~dp0tools\tap2_web.py" %*
) else (
  where py >nul 2>&1
  if errorlevel 1 (
    python -I -B "%~dp0tools\tap2_web.py" %*
  ) else (
    py -3 -I -B "%~dp0tools\tap2_web.py" %*
  )
)
if errorlevel 1 (
  echo See docs\tap2-local.md for the local server requirements.
  pause
)
