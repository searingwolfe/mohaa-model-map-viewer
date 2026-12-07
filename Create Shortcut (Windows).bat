@echo off
REM ============================================================================
REM  Create Shortcut (Windows).bat
REM  Makes a "MOH Model-Map Viewer" shortcut with the program's logo, in this
REM  folder and on your Desktop, so you can pin it to the taskbar or Start menu.
REM  Run the main MOH Model-Map Viewer .bat once first, so Python is set up.
REM  The work is done by bin\mohaa_envcheck.py shortcut; this file only starts it.
REM ============================================================================
setlocal DisableDelayedExpansion
title MOHAA Viewer - create shortcut
set "EXIT_CODE=0"
set "BIN=%~dp0bin"
if not exist "%BIN%\mohaa_envcheck.py" (
    echo [ERROR] mohaa_envcheck.py was not found in the bin folder next to this file.
    set "EXIT_CODE=1"
    goto end
)
where py 1>nul 2>nul
if not errorlevel 1 (
    py -3 "%BIN%\mohaa_envcheck.py" shortcut --desktop
    set "EXIT_CODE=%errorlevel%"
    goto end
)
where python 1>nul 2>nul
if errorlevel 1 (
    echo [ERROR] Python was not found. Run the main MOH Model-Map Viewer .bat first.
    set "EXIT_CODE=1"
    goto end
)
python "%BIN%\mohaa_envcheck.py" shortcut --desktop
set "EXIT_CODE=%errorlevel%"
:end
echo.
pause
exit /b %EXIT_CODE%
