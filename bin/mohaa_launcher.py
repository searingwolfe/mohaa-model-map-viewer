#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
mohaa_launcher.py - starts the program under its old file name.

Up to version 1.0.335 the whole program was this one file. It is now two, each small
enough for GitHub to show:
    mohaa_model_launcher.py   the Model Viewer, and the code both programs share
    mohaa_map_launcher.py     the Map Viewer and Map Editor

This file stays because older copies of the program still look for it: their updater
checks that GitHub has bin/mohaa_launcher.py before it updates anything, and after an
update it restarts the program through it. It takes the same arguments as before
(--map-viewer for the Map Viewer, --build-map and the other jobs) and passes them on to
mohaa_model_launcher.main.
"""

import sys
import os
_LIBS_NAME = ("libs" if sys.platform.startswith("win")
              else "libs-mac" if sys.platform == "darwin" else "libs-linux")
_libs_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), _LIBS_NAME)
if os.path.isdir(_libs_dir) and _libs_dir not in sys.path:
    sys.path.insert(0, _libs_dir)


def main(argv):
    """Run the program with argv (as sys.argv) through mohaa_model_launcher.main, which
    sits in the same folder; return its exit code."""
    here = os.path.dirname(os.path.abspath(__file__))
    if here not in sys.path:
        sys.path.insert(0, here)
    import mohaa_model_launcher
    return mohaa_model_launcher.main(list(argv))


if __name__ == "__main__":
    sys.exit(main(sys.argv))
