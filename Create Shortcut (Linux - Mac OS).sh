#!/usr/bin/env bash
# ==============================================================================
#  Create Shortcut (Linux - Mac OS).sh
#  Linux: makes a "MOH Model-Map Viewer.desktop" file with the program's logo in this
#  folder, on your Desktop and in your applications menu.
#  macOS: makes "MOH Model-Map Viewer.app" in this folder (drag it to the Dock).
#  Run the main MOH Model-Map Viewer .sh once first, so Python is set up.
#  The work is done by bin/mohaa_envcheck.py shortcut; this file only starts it.
# ==============================================================================
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PY="$(command -v python3 || command -v python || true)"
rc=1
if [ -z "$PY" ]; then
    echo "[ERROR] Python was not found. Run the main MOH Model-Map Viewer .sh first." >&2
elif [ ! -f "$HERE/bin/mohaa_envcheck.py" ]; then
    echo "[ERROR] mohaa_envcheck.py was not found in $HERE/bin." >&2
else
    "$PY" "$HERE/bin/mohaa_envcheck.py" shortcut --desktop
    rc=$?
fi
echo
if [ -t 0 ]; then read -r -p "Press Enter to exit..." _; fi
exit "$rc"
