#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
mohaa_harness.py - the one test harness for the MOHAA Model / Map Viewer.

Run from the project folder:   python3 tests/mohaa_harness.py
Needs tkinter. Node.js is used by some tests; Pillow comes from bin/libs*.

Options:
    --skc FILE [FILE ...]   extra .skc / .pk3 files to round-trip through the writer
    --gui                   only the window test, on a private Xvfb (not from a sandbox)
    --parity DIR            also compare the page's pose solver with Python's on the
                            models under DIR/models/
    --seed N                seed for the parser fuzz (default 1)
    --write-privacy         rewrite docs/PRIVACY.md from PRIVACY_TEXT, then stop
    --proof OLD NEW         check that NEW is OLD with code only moved, then stop
    --golden OLDBIN --paks DIR
                            build pages with OLDBIN and with bin/, compare byte for byte

Set MOHAA_GAMEFOLDER to a folder of the game's files to run the real-data tests.

Every test runs against a throwaway copy of the program, so the real output/ folder
is never written. What is simulated is said in each test's docstring.
"""

# ============================================================================
#  MAP OF THIS FILE  (one file, by design; search for the [NN] tag to jump)
#
#   [01]  CONSTANTS                  paths, allowed commands, what a copy leaves out
#   [02]  GUARDS                     audit hook: no real commands, deletes or network
#   [03]  SANDBOX AND PROGRAM        the throwaway copy and the program's modules
#   [04]  GUARD SELF-TESTS           proof that each guard trips
#   [05]  LAYOUT CHECK               maps, banners and section order
#   [06]  MOVE-ONLY PROOF            a restructure changed no code and no page
#   [07]  HARDENING TESTS            files, settings, updater, builds  (hard_)
#   [08]  MAP ACTOR TESTS            Simulate's actors  (actor_)
#   [09]  MAP EDITOR TESTS           Edit map and the compiler  (edit_)
#   [10]  SKC WRITER TESTS           animation files  (skc_)
#   [11]  PARSER FUZZ                corrupted input  (fuzz_)
#   [12]  CONSISTENCY CHECKS         .bat bytes, __init__ twins, privacy text
#   [13]  SOLVER PARITY              page pose solver against Python's  (par_)
#   [14]  GUI SMOKE TEST             --gui: both windows on a private X server
#   [15]  RUNNER AND ENTRY POINT     run order and the final guard check
# ============================================================================

# --- Vendored dependencies (bin/libs on Windows, bin/libs-linux on Linux, bin/libs-mac on macOS)
import os
import sys
_HARNESS_DIR = os.path.dirname(os.path.abspath(__file__))
_LIBS_NAME = "libs" if sys.platform.startswith("win") else ("libs-mac" if sys.platform == "darwin" else "libs-linux")
_libs_dir = os.path.join(os.path.dirname(_HARNESS_DIR), "bin", _LIBS_NAME)
if os.path.isdir(_libs_dir) and _libs_dir not in sys.path:
    sys.path.insert(0, _libs_dir)

from unittest import mock
import argparse
import ast
import atexit
import base64
import collections
import ctypes
import glob
import gzip
import hashlib
import io
import json
import logging
import pathlib
import random
import re
import select
import shutil
import signal
import socket
import stat
import struct
import subprocess
import tempfile
import threading
import types
import builtins
import time
import traceback
import unittest
import zipfile

# ============================================================================
#  [01] CONSTANTS
# ============================================================================

REAL_ROOT = os.path.dirname(_HARNESS_DIR)
REAL_TEMP = tempfile.gettempdir()
# Left out of the throwaway copy: the user's own data, old copies and vendored packages.
COPY_SKIP_TOP = ("output", "current references", "[0]_Previous Versions")
COPY_SKIP_DIRS = ("libs", "libs-linux", "libs-mac")
# Commands that must never start. A stub for each goes first on PATH, for child processes.
TRIPWIRE_COMMANDS = ("systemctl", "schtasks", "pkexec", "sudo", "xdg-open", "notify-send",
                     "wl-paste", "wl-copy", "xclip", "powershell", "explorer")
SESSION_VARS = ("DISPLAY", "WAYLAND_DISPLAY", "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS",
                "XDG_SESSION_TYPE", "SESSION_MANAGER")
LOOPBACK_HOSTS = ("127.0.0.1", "::1", "localhost")
APP_FILE = "mohaa_model_launcher.py"   # the program: the Model Viewer and the shared code
MAP_FILE = "mohaa_map_launcher.py"     # the program's map half, which imports APP_FILE
OLD_APP_FILE = "mohaa_launcher.py"     # the one-file program up to 1.0.335; now forwards to APP_FILE
# GitHub shows a file in the browser only up to 2 MiB (2,097,152 bytes; a bigger one is "too
# big to show"). Every text file of the project stays under FILE_SIZE_LIMIT, which leaves room
# to grow before that.
GITHUB_VIEW_LIMIT = 2 * 1024 * 1024
FILE_SIZE_LIMIT = 1887436              # 1.8 MiB
SIZE_CHECKED_TYPES = (".py", ".js", ".md", ".bat", ".sh", ".json", ".txt", ".html", ".css")
# The parts of the program and the prefix their names carry. Tests reach each part under the
# name it had as a separate module (see PartView).
PARTS = {"mohaa_common": "com", "mohaa_skc_write": "skc", "mohaa_textures": "tex", "mohaa_bsp": "bsp",
         "mohaa_entdefs": "ent", "mohaa_view": "view", "mohaa_map_actor": "actor", "mohaa_map_fx": "mfx",
         "mohaa_map_page": "page", "mohaa_map_view": "mapv", "mohaa_compile": "comp",
         "mohaa_webpane_qt": "wpq", "mohaa_webpane_linux": "wpl", "mohaa_launcher": "",
         "mohaa_map_launcher": "map", "mohaa_map_edit": "edit", "mohaa_anim_edit": "anim"}
# names a part used for another part
PART_ALIASES = {"MC": "mohaa_common", "ML": "mohaa_launcher", "MM": "mohaa_map_launcher", "MB": "mohaa_bsp",
                "MTX": "mohaa_textures", "MA": "mohaa_map_actor", "MFX": "mohaa_map_fx", "ME": "mohaa_entdefs",
                "MCO": "mohaa_compile", "SKW": "mohaa_skc_write", "_SKW": "mohaa_skc_write",
                "MMV": "mohaa_map_view", "MV": "mohaa_view"}
PART_NAMES = {("mohaa_map_launcher", "LOG"): "MAP_LOGGER"}
# the parts that live in MAP_FILE; the rest are in APP_FILE
MAP_PARTS = ("mohaa_map_actor", "mohaa_map_fx", "mohaa_map_page", "mohaa_map_view", "mohaa_compile",
             "mohaa_map_launcher", "mohaa_map_edit")
SHARED_NAMES = ("HERE", "_bin_dir", "_libs_dir", "_LIBS_NAME", "HEADLESS", "HEADLESS_MODES", "WEBPANE")
GOLDEN_MTIME = 1000000000              # fixed time stamp for unpacked golden inputs
DELETE_EVENTS = ("os.remove", "os.rmdir", "os.rename", "shutil.rmtree", "os.truncate")
NO_DIR_FD = (None, -1, -100)

# ============================================================================
#  [02] GUARDS
# ============================================================================

GUARD_HITS = []          # every refused action; the run fails if any is left at the end
_GUARD = {"root": None, "installed": False, "write_allowed": (), "scripts": set(), "modes": set()}


def _inside(path, root):
    """True when path is root or lies under it, links resolved."""
    real = os.path.realpath(os.fsdecode(path))
    return real == root or real.startswith(root + os.sep)


def _refuse(kind, detail):
    """Record a refused action and stop it."""
    GUARD_HITS.append("%s %s" % (kind, detail))
    raise PermissionError("blocked by the harness guard: %s %s" % (kind, detail))


def _write_allowed(real):
    """True for a file named in write_allowed, or the atomic writer's temp file beside it."""
    return any(real == t or (os.path.dirname(real) == os.path.dirname(t) and real.endswith(".tmp")
                             and os.path.basename(real).startswith(".%s." % os.path.basename(t)))
               for t in _GUARD["write_allowed"])


def _delete_guard(event, args):
    """Refuse a removal, rename or truncate outside the sandbox. A path given relative
    to a directory handle belongs to an rmtree already checked with its full path."""
    if event in ("os.remove", "os.rmdir") and len(args) > 1 and args[1] not in NO_DIR_FD:
        return
    if event == "os.rename" and len(args) > 3 and (args[2] not in NO_DIR_FD or args[3] not in NO_DIR_FD):
        return
    for path in (args[:2] if event == "os.rename" else args[:1]):
        if path is None or isinstance(path, int):
            continue
        if _inside(path, _GUARD["root"]) or _write_allowed(os.path.realpath(os.fsdecode(path))):
            continue
        _refuse(event, os.fsdecode(path))


def _first_operand(argv):
    """The first argument that is not an option, or "" if there is none."""
    for a in argv:
        if not a.startswith("-"):
            return a
    return ""


def _split_command_line(line):
    """Split a Windows command line the way Windows itself does. On Windows the audit
    event carries the whole command as one string, not a list."""
    shell32, kernel32 = ctypes.WinDLL("shell32"), ctypes.WinDLL("kernel32")
    shell32.CommandLineToArgvW.restype = ctypes.POINTER(ctypes.c_wchar_p)
    shell32.CommandLineToArgvW.argtypes = (ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_int))
    kernel32.LocalFree.argtypes = (ctypes.c_void_p,)
    count = ctypes.c_int()
    parts = shell32.CommandLineToArgvW(line, ctypes.byref(count))
    if not parts:
        return [line]                  # unreadable: the whole line matches nothing allowed
    try:
        return [parts[i] for i in range(count.value)]
    finally:
        kernel32.LocalFree(parts)


def _popen_argv(executable, command):
    """The argument list of a process about to start, or None when it names one program
    to run and passes another as its first argument."""
    if isinstance(command, (str, bytes)):
        text = os.fsdecode(command)
        argv = _split_command_line(text) if sys.platform == "win32" else [text]
    else:
        argv = [os.fsdecode(a) for a in command]
    if not argv or (executable is not None and os.fsdecode(executable) != argv[0]):
        return None
    return argv


def command_allowed(argv, cwd):
    """True for the only processes a test may start, all working inside the sandbox.
    Named exceptions to "never run a real copy of the program", both command-line
    only (no window, no network) and on temporary files:
      - the program's map build, APP_FILE --build-map (--golden also allows --build-model
        and the old separate builders);
      - the bundled map compiler under bin/ommap.
    Otherwise: Python with -c, node on a sandbox file, git in a sandbox checkout."""
    root = _GUARD["root"]
    exe = os.path.basename(argv[0])
    if sys.platform == "win32" and exe.lower().endswith(".exe"):
        exe = exe[:-4].lower()
    if exe in _GUARD.get("programs", ()):    # only while --gui runs
        return True
    where = os.path.abspath(cwd) if cwd else os.getcwd()

    def local(p):
        return bool(p) and _inside(os.path.join(where, p), root)

    if argv[0] == sys.executable or exe in ("python", "python3"):
        rest = argv[1:]
        while rest and rest[0] in ("-I", "-B", "-u", "-E", "-s"):
            rest = rest[1:]
        if not rest or rest[0] == "-c":
            return bool(rest)
        script = os.path.realpath(os.path.join(where, rest[0]))
        if script == os.path.join(root, "program", "bin", APP_FILE):    # never MAP_FILE or OLD_APP_FILE
            return len(rest) > 1 and rest[1] in _GUARD["modes"]      # never a window
        return script in _GUARD["scripts"]
    if exe == "node":
        return local(_first_operand(argv[1:]))
    if exe == "git":
        target = argv[argv.index("-C") + 1] if "-C" in argv[:-1] else where
        return local(target)
    return os.path.isabs(argv[0]) and _inside(argv[0], os.path.join(root, "program", "bin", "ommap"))


def _guard_hook(event, args):
    """Audit hook: watch process starts, removals, renames and network use."""
    if _GUARD["root"] is None:
        return
    if event in DELETE_EVENTS:
        _delete_guard(event, args)
    elif event == "subprocess.Popen":
        argv = _popen_argv(args[0], args[1])
        if argv is None or not command_allowed(argv, args[2] and os.fsdecode(args[2])):
            _refuse(event, ("%s %s" % (args[0], args[1]))[:160])
    elif event in ("os.system", "os.exec", "os.startfile"):
        _refuse(event, str(args[0])[:160])
    elif event in ("socket.connect", "socket.sendto"):
        address = args[1]
        if isinstance(address, tuple) and address[0] not in LOOPBACK_HOSTS:
            _refuse(event, str(address))
    elif event == "socket.getaddrinfo" and args[0] not in LOOPBACK_HOSTS + (None,):
        _refuse(event, str(args[0]))


def _git_folders(git):
    """The folders Git for Windows needs on PATH. Without its usr/bin a local clone
    crashes."""
    here = os.path.dirname(os.path.abspath(git))
    found, root = [here], os.path.dirname(here)
    while root != os.path.dirname(root):
        if os.path.isdir(os.path.join(root, "usr", "bin")):
            found += [os.path.join(root, "mingw64", "bin"), os.path.join(root, "usr", "bin")]
            break
        root = os.path.dirname(root)
    return found


def install_guards(sandbox):
    """Strip the session, point every per-user folder into the sandbox, put tripwire
    stubs first on PATH and install the audit hook."""
    git = shutil.which("git")            # looked up before PATH is replaced
    node = shutil.which("node")          # the JavaScript tests' (the guard lets it run sandbox scripts only)
    for name in SESSION_VARS:
        os.environ.pop(name, None)
    for name, sub in (("HOME", "home"), ("XDG_CONFIG_HOME", "config"), ("XDG_DATA_HOME", "data"),
                      ("XDG_CACHE_HOME", "cache"), ("XDG_RUNTIME_DIR", "run"), ("TMPDIR", "tmp"),
                      ("PATH", "stubs")):
        path = os.path.join(sandbox, sub)
        os.makedirs(path, mode=0o700, exist_ok=True)
        os.environ[name] = path
    stubs = os.environ["PATH"]
    log = os.path.join(sandbox, "tripwire.log")
    for command in TRIPWIRE_COMMANDS:
        stub = os.path.join(stubs, command)
        with open(stub, "w", encoding="utf-8") as fh:
            fh.write('#!/bin/sh\necho "%s $*" >> "%s"\nexit 3\n' % (command, log))
        os.chmod(stub, 0o755)
    path = [stubs, "/usr/bin", "/bin"]
    if sys.platform == "win32":
        # Windows keeps per-user folders under other names, and git outside /usr/bin
        for name, sub in (("USERPROFILE", "home"), ("APPDATA", "config"), ("LOCALAPPDATA", "data"),
                          ("TEMP", "tmp"), ("TMP", "tmp")):
            os.environ[name] = os.path.join(sandbox, sub)
        if git:
            path += _git_folders(git)
        # Node.js installs outside /usr/bin too: keep its folder, or every JavaScript test skips
        if node:
            path.append(os.path.dirname(os.path.abspath(node)))
    os.environ["PATH"] = os.pathsep.join(path)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    sys.dont_write_bytecode = True
    tempfile.tempdir = os.environ["TMPDIR"]
    _GUARD["root"] = os.path.realpath(sandbox)
    _GUARD["scripts"], _GUARD["modes"] = set(), {"--build-map"}
    if not _GUARD["installed"]:
        sys.addaudithook(_guard_hook)
        _GUARD["installed"] = True


def tripwire_hits():
    """Lines the PATH stubs wrote (each one is a failure)."""
    log = os.path.join(_GUARD["root"], "tripwire.log")
    if not os.path.isfile(log):
        return []
    with open(log, encoding="utf-8") as fh:
        return fh.read().splitlines()


def copy_tree(source, target, skip_top=(), skip_dirs=()):
    """Copy the regular files of a folder. Links, pipes and device nodes are left
    behind (os.lstat), so a stray link can never pull a drive into the copy."""
    count = 0
    for folder, dirs, files in os.walk(source):
        rel = os.path.relpath(folder, source)
        dirs[:] = [d for d in dirs if d != "__pycache__" and not (rel in (".", "bin") and d in skip_dirs)
                   and not (rel == "." and d in skip_top)]
        os.makedirs(os.path.join(target, rel), exist_ok=True)
        for name in files:
            path = os.path.join(folder, name)
            if stat.S_ISREG(os.lstat(path).st_mode):
                shutil.copy2(path, os.path.join(target, rel, name))
                count += 1
    return count


# ============================================================================
#  [03] SANDBOX AND PROGRAM
# ============================================================================

sys.dont_write_bytecode = True
SANDBOX = tempfile.mkdtemp(prefix="mohaa_harness_", dir=REAL_TEMP)
atexit.register(shutil.rmtree, SANDBOX, True)    # removed however the run ends
ROOT = os.path.join(SANDBOX, "program")          # the copy every test works on
BIN = os.path.join(ROOT, "bin")
TESTS_DIR = os.path.join(ROOT, "tests")
copy_tree(REAL_ROOT, ROOT, COPY_SKIP_TOP, COPY_SKIP_DIRS)
install_guards(SANDBOX)
if os.path.isdir(_libs_dir):
    os.environ["PYTHONPATH"] = _libs_dir         # child builds need Pillow too
sys.path.insert(0, BIN)

import mohaa_model_launcher as APP                                        # noqa: E402
import mohaa_map_launcher as APP_MAP                                      # noqa: E402
APP_MODULES = (APP, APP_MAP)
APP_MODULE_NAMES = tuple(m.__name__ for m in APP_MODULES)


class PartView(types.ModuleType):
    """One part of the program under its old module name: view.name reads and writes the
    program's prefixed name, in the file the part now lives in (APP or APP_MAP). Setting a
    name the part does not have raises, so a test can never patch a name that is not there
    and run against the real one. A shared name the map file imported from APP is patched
    in both files, so code in either one sees the stand-in."""

    def __init__(self, module):
        super().__init__(module)
        home = APP_MAP if module in MAP_PARTS else APP
        object.__setattr__(self, "_part", module)
        object.__setattr__(self, "_home", home)
        object.__setattr__(self, "__file__", home.__file__)
        object.__setattr__(self, "_known", {})
        object.__setattr__(self, "_deleted", {})     # name -> the files it was deleted from

    def _real_name(self, name):
        part = object.__getattribute__(self, "_part")
        home = object.__getattribute__(self, "_home")
        known = object.__getattribute__(self, "_known")
        if name in known:
            return known[name]
        prefix = PARTS[part]
        bare = name.lstrip("_")
        tag = (prefix.upper() if bare.isupper() else prefix) + "_"
        candidates = [PART_NAMES[(part, name)]] if (part, name) in PART_NAMES else []
        if prefix:
            candidates += [name[:len(name) - len(bare)] + tag + bare]
            if bare.lower().startswith(prefix + "_"):
                candidates.append(name)
        for real in candidates:
            if any(real in vars(m) for m in APP_MODULES):
                known[name] = real
                return real
        for module in (home,) + tuple(m for m in APP_MODULES if m is not home):
            if name in vars(module) and name not in PART_ALIASES:
                value = vars(module)[name]
                if (not prefix or name in SHARED_NAMES or isinstance(value, types.ModuleType)
                        or getattr(value, "__module__", module.__name__) not in APP_MODULE_NAMES):
                    known[name] = name
                    return name
        return None

    def __getattr__(self, name):
        if name in PART_ALIASES:
            return PART_VIEWS[PART_ALIASES[name]]
        real = self._real_name(name)
        if real is None:
            raise AttributeError("%s has no %s" % (object.__getattribute__(self, "_part"), name))
        home = object.__getattribute__(self, "_home")
        holder = home if real in vars(home) else next((m for m in APP_MODULES if real in vars(m)), home)
        return getattr(holder, real)

    def __setattr__(self, name, value):
        if name.startswith("__"):
            return object.__setattr__(self, name, value)
        real = self._real_name(name)
        if real is None and hasattr(builtins, name):
            real = name                  # standing in for a built-in (--parity replaces round)
        if real is None:
            raise AttributeError("%s has no %s to replace" % (self._part, name))
        holders = [m for m in APP_MODULES if real in vars(m)]
        # a name deleted a moment ago (mock.patch deletes, then sets the original back) goes
        # back into every file that had it
        holders = holders or object.__getattribute__(self, "_deleted").pop(real, None)
        for module in holders or [object.__getattribute__(self, "_home")]:
            setattr(module, real, value)

    def __delattr__(self, name):
        real = self._real_name(name) or name
        holders = [m for m in APP_MODULES if real in vars(m)]
        if not holders:
            raise AttributeError(real)
        for module in holders:
            delattr(module, real)
        object.__getattribute__(self, "_deleted")[real] = holders


def program_source():
    """The text of both program files (APP_FILE, then MAP_FILE), for tests that look for a
    line that may be in either."""
    parts = []
    for name in (APP_FILE, MAP_FILE):
        with open(os.path.join(BIN, name), encoding="utf-8") as fh:
            parts.append(fh.read())
    return "\n".join(parts)


# Each part under its old module name. mohaa_map_launcher is a real file of the program
# again (the program imports it), so that part is reached as MM only, never by import.
PART_VIEWS = {}
for _name in PARTS:
    PART_VIEWS[_name] = PartView(_name)
    if _name not in APP_MODULE_NAMES:
        sys.modules[_name] = PART_VIEWS[_name]

import mohaa_bsp as MB                                                    # noqa: E402
import mohaa_common as MC                                                 # noqa: E402
import mohaa_compile as C                                                 # noqa: E402
import mohaa_launcher as ML                                               # noqa: E402
import mohaa_map_actor as MA                                              # noqa: E402
import mohaa_map_edit as E                                                # noqa: E402
MM = PART_VIEWS["mohaa_map_launcher"]
import mohaa_map_view as MV                                               # noqa: E402
import mohaa_skc_write as W                                               # noqa: E402
import mohaa_textures as MT                                               # noqa: E402
import mohaa_view as V                                                    # noqa: E402

# ============================================================================
#  [04] GUARD SELF-TESTS
# ============================================================================


class GuardTests(unittest.TestCase):
    """Each guard is tripped on purpose; the hits it records are then removed."""

    def setUp(self):
        self.before = len(GUARD_HITS)

    def tearDown(self):
        del GUARD_HITS[self.before:]

    def assert_blocked(self, call, *args):
        """call(*args) must be refused and recorded."""
        with self.assertRaises(PermissionError):
            call(*args)
        self.assertGreater(len(GUARD_HITS), self.before)

    def test_gui_programs_are_refused_outside_gui_runs(self):
        for name in ("Xvfb", "journalctl", "dmesg"):
            self.assertFalse(command_allowed([name], None), name)

    def test_real_command_is_refused(self):
        self.assert_blocked(subprocess.run, ["systemctl", "--user", "is-active", "x"])
        self.assert_blocked(os.system, "true")

    def test_python_outside_the_sandbox_is_refused(self):
        for name in (APP_FILE, MAP_FILE, OLD_APP_FILE):
            self.assert_blocked(subprocess.run, [sys.executable, os.path.join(REAL_ROOT, "bin", name)])

    def test_the_program_itself_is_refused(self):
        for extra in ([], ["--map-viewer"], ["--webpane"], ["model.skd"], ["--build-model", "x.skd"]):
            self.assert_blocked(subprocess.run, [sys.executable, os.path.join(BIN, APP_FILE)] + extra)
        # the map half and the old file name start the same program, so neither may run at all
        for name in (MAP_FILE, OLD_APP_FILE):
            for extra in ([], ["--build-map", "x.bsp"]):
                self.assert_blocked(subprocess.run, [sys.executable, os.path.join(BIN, name)] + extra)

    def test_a_missing_name_cannot_be_patched(self):
        with self.assertRaises(AttributeError):
            MC.no_such_name = 1
        self.assertFalse(hasattr(MB, "run_gui"))        # a launcher name is not a BSP name

    def test_a_program_swapped_in_is_refused(self):
        self.assert_blocked(lambda: subprocess.run([sys.executable, "-c", "pass"],
                                                   executable=os.path.join(REAL_ROOT, "no-such-program")))

    def test_shell_command_is_refused(self):
        self.assert_blocked(lambda: subprocess.run("echo x", shell=True))

    @unittest.skipIf(sys.platform == "win32", "the stubs are shell scripts, which Windows cannot run as commands")
    def test_path_stub_catches_a_child_process(self):
        log = os.path.join(_GUARD["root"], "tripwire.log")
        code = "import subprocess; subprocess.run(['systemctl', 'status'])"
        subprocess.run([sys.executable, "-c", code], check=False)
        self.assertEqual(tripwire_hits(), ["systemctl status"])
        os.remove(log)

    def test_delete_and_rename_outside_the_sandbox_are_refused(self):
        outside = os.path.join(REAL_ROOT, "no-such-file-for-the-guard-test")
        self.assert_blocked(os.remove, outside)
        self.assert_blocked(os.replace, outside, outside + ".moved")

    def test_network_is_refused(self):
        sock = socket.socket()
        try:
            self.assert_blocked(sock.connect, ("192.0.2.1", 9))
        finally:
            sock.close()
        self.assert_blocked(socket.getaddrinfo, "example.invalid", 443)

    def test_session_is_stripped(self):
        self.assertEqual([n for n in SESSION_VARS if n in os.environ], [])
        self.assertTrue(_inside(os.environ["XDG_CONFIG_HOME"], _GUARD["root"]))
        self.assertTrue(_inside(os.environ["XDG_RUNTIME_DIR"], _GUARD["root"]))

    @unittest.skipUnless(hasattr(os, "mkfifo"), "named pipes of this kind are Unix only")
    def test_copy_skips_what_is_not_a_regular_file(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "a"))
            with open(os.path.join(d, "a", "real"), "w", encoding="utf-8") as fh:
                fh.write("x")
            os.mkfifo(os.path.join(d, "a", "pipe"))
            self.assertEqual(copy_tree(os.path.join(d, "a"), os.path.join(d, "b")), 1)
            self.assertEqual(os.listdir(os.path.join(d, "b")), ["real"])


# ============================================================================
#  [05] LAYOUT CHECK
# ============================================================================

# Files that have been restructured, each with the "file -> later name" lookups it is
# allowed to make from inside a function. A new entry needs Jim's go.
LAYOUT_BASELINE = {
    "tests/mohaa_harness.py": (),
    # the map build reaches the compiler below it (they call each other)
    "bin/mohaa_model_launcher.py": (),
    "bin/mohaa_map_launcher.py": ("mapv_build -> comp_restore_leafgroups",),
    "bin/mohaa_envcheck.py": (),
}
LAYOUT_DOC = "docs/changelog/layout.md"
_MAP_LINE = re.compile(r"^#   \[(\d{2,3})\]  (.+?)(?:  +.*)?$")
_BANNER_LINE = re.compile(r"^#  \[(\d{2,3})\] (.+?)\s*$")


def _loads(node):
    """Names read while node itself runs: function and lambda bodies are left out."""
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        parts = node.decorator_list + node.args.defaults + [d for d in node.args.kw_defaults if d]
    elif isinstance(node, ast.Lambda):
        parts = node.args.defaults
    elif isinstance(node, ast.Name):
        return {node.id} if isinstance(node.ctx, ast.Load) else set()
    else:
        parts = list(ast.iter_child_nodes(node))
    found = set()
    for part in parts:
        found |= _loads(part)
    return found


def _bound(statement):
    """Top-level names a module statement creates."""
    if isinstance(statement, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
        return [statement.name]
    if isinstance(statement, (ast.Import, ast.ImportFrom)):
        return [(a.asname or a.name).split(".")[0] for a in statement.names]
    own = {id(n) for c in ast.walk(statement) if isinstance(c, ast.comprehension)
           for n in ast.walk(c.target)}                  # a comprehension's variables stay inside it
    return [n.id for n in ast.walk(statement)
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store) and id(n) not in own]


def layout_problems(source, baseline=()):
    """Return what is wrong with one file's layout, as a list of strings."""
    lines = source.split("\n")
    mapped = [m.groups() for m in (_MAP_LINE.match(x) for x in lines) if m]
    banners = [(i + 1, _BANNER_LINE.match(x).groups()) for i, x in enumerate(lines)
               if i and lines[i - 1].startswith("# ====") and _BANNER_LINE.match(x)]
    problems = []
    if not mapped:
        return ["no section map"]
    if [b[1] for b in banners] != mapped:
        problems.append("map and banners differ: %s / %s" % (mapped, [b[1] for b in banners]))
    if [int(n) for n, _t in mapped] != list(range(1, len(mapped) + 1)):
        problems.append("sections are not numbered 01, 02, ... in order")

    def section_of(line):
        return sum(1 for start, _b in banners if start <= line)

    tree = ast.parse(source)
    first = {}
    for statement in tree.body:
        for name in _bound(statement):
            first.setdefault(name, (statement.lineno, section_of(statement.lineno)))
    seen = set()
    for statement in tree.body:
        for name in sorted(_loads(statement) - seen):
            if name in first and first[name][0] > statement.lineno:
                problems.append("line %d needs %s before it exists" % (statement.lineno, name))
        seen.update(_bound(statement))
    later = set()
    for node in ast.walk(tree):
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        local = {a.arg for a in ast.walk(node) if isinstance(a, ast.arg)}  # lambdas too
        local |= {n.id for n in ast.walk(node) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
        for n in ast.walk(node):
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load) and n.id in first and n.id not in local:
                if first[n.id][1] > section_of(node.lineno):
                    later.add("%s -> %s" % (node.name, n.id))
    problems += ["looks down to a later section: %s" % x for x in sorted(later - set(baseline))]
    problems += ["stale baseline entry: %s" % x for x in sorted(set(baseline) - later)]
    return problems


# Page code (JavaScript in .js files and in Python strings): (file, string name or None) ->
# the heading of its part in the layout page. No dependency-order check: see that page.
SCRIPT_LAYOUT = {
    ("bin/mohaa_map_launcher.py", 'PAGE_HTML_TEMPLATE'): "How the map page script is organised",
    ("bin/mohaa_map_editor.js", None): "How the map editor script is organised",
    ("bin/mohaa_model_launcher.py", 'VIEW_ANIM_EDITOR_JS'): "How the animation editor script is organised",
    ("bin/mohaa_model_launcher.py", '_VIEW_HTML_TEMPLATE'): "How the model page script is organised",
    ("bin/mohaa_map_fx.js", None): "How the map emitter script is organised",
    ("bin/mohaa_anim_solver.js", None): "How the pose solver script is organised",
}
_SCRIPT_MAP = re.compile(r"^//   \[(\d\d)\]  (.+?)(?:  +.*)?$")
_SCRIPT_TAG = re.compile(r"^//  \[(\d\d)\] (.+?)\s*$")
_RULE = re.compile(r"^// ?[-=]{4,}\s*$")
_ONE_LINE = re.compile(r"^// ?[-=]{3,} (.*?)(?: ?[-=]{3,})?\s*$")


def string_constants(source):
    """{name: value} of a module's top-level string assignments."""
    return {t.id: s.value.value for s in ast.parse(source).body
            if isinstance(s, ast.Assign) and isinstance(s.value, ast.Constant) and isinstance(s.value.value, str)
            for t in s.targets if isinstance(t, ast.Name)}


def script_layout_problems(text):
    """What is wrong with one script's section map and banners."""
    lines = text.split("\n")
    mapped = [m.groups() for m in map(_SCRIPT_MAP.match, lines) if m]
    banners = [_SCRIPT_TAG.match(x).groups() for i, x in enumerate(lines)
               if i and lines[i - 1].startswith("// ====") and _SCRIPT_TAG.match(x)]
    if not mapped:
        return ["no section map"]
    problems = [] if banners == mapped else ["map and banners differ: %s / %s" % (mapped, banners)]
    if [int(n) for n, _t in mapped] != list(range(1, len(mapped) + 1)):
        problems.append("sections are not numbered 01, 02, ... in order")
    return problems


def banner_only_problems(old, new):
    """[] when new differs from old only by section banners and map lines. An old
    heading may be removed, and its words put back as a plain comment line."""
    a, b = old.split("\n"), new.split("\n")

    def heading(i):
        """The words of the heading at a[i], or None when a[i] is not a heading."""
        one = _ONE_LINE.match(a[i])
        if one:
            return one.group(1)
        if a[i].startswith("//") and 0 < i < len(a) - 1 and _RULE.match(a[i - 1]) and _RULE.match(a[i + 1]):
            return a[i][2:].strip()
        return None

    words = {heading(i) for i in range(len(a))} - {None}

    def may_add(line):
        return bool(_RULE.match(line) or _SCRIPT_TAG.match(line) or _SCRIPT_MAP.match(line)
                    or line in ("//", "//  MAP OF THIS SCRIPT  (search for the [NN] tag to jump)")
                    or (line.startswith("// ") and line[3:].strip() in words))

    i = j = 0
    while i < len(a) or j < len(b):
        if i < len(a) and j < len(b) and a[i] == b[j]:
            i, j = i + 1, j + 1
        elif j < len(b) and may_add(b[j]):
            j += 1
        elif i < len(a) and (_RULE.match(a[i]) or heading(i) is not None):
            i += 1
        else:
            return ["not a banner change at old line %d / new line %d: %r / %r"
                    % (i + 1, j + 1, a[i][:80] if i < len(a) else None, b[j][:80] if j < len(b) else None)]
    return []


def node_check(source, label):
    """Fail when node cannot parse the script."""
    target = os.path.join(SANDBOX, "check_%s.js" % label)
    with open(target, "w", encoding="utf-8", errors="surrogateescape") as fh:
        fh.write(source)
    run = subprocess.run(["node", "--check", target], capture_output=True, text=True, timeout=120)
    os.remove(target)
    if run.returncode:
        raise AssertionError("%s does not parse: %s" % (label, run.stderr[-600:]))


def page_scripts(html):
    """The inline scripts of a built page (data blocks left out)."""
    return [body for attrs, body in re.findall(r"<script([^>]*)>(.*?)</script>", html, re.S)
            if body.strip() and ("type=" not in attrs or "text/javascript" in attrs)]


class LayoutTests(unittest.TestCase):
    """The layout of every restructured file, and the checker itself."""

    def test_page_scripts_layout(self):
        with open(os.path.join(ROOT, LAYOUT_DOC), encoding="utf-8") as fh:
            doc = fh.read()
        for (rel, name), title in SCRIPT_LAYOUT.items():
            with self.subTest(title):
                with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
                    text = fh.read()
                text = string_constants(text)[name] if name else text
                self.assertEqual(script_layout_problems(text), [])
                part = doc.split("\n## %s\n" % title)
                self.assertEqual(len(part), 2, "no '%s' in %s" % (title, LAYOUT_DOC))
                tags = re.findall(r"\[(\d{2,3})\]", part[1].split("\n## ")[0])
                self.assertEqual(tags, [m.group(1) for m in map(_SCRIPT_MAP.match, text.split("\n")) if m])

    def test_script_files_parse(self):
        if not shutil.which("node"):
            self.skipTest("node is not installed")
        for name in sorted(os.listdir(BIN)):
            if name.endswith(".js"):
                with self.subTest(name):
                    with open(os.path.join(BIN, name), encoding="utf-8") as fh:
                        node_check(fh.read(), name[:-3])

    def test_banner_only_catches_changes(self):
        old = "a=1;\n// ==== things =====\n// an ordinary comment\n// ---- more ----\nb=2;"
        bar = "// " + "=" * 20
        new = "a=1;\n%s\n//  [01] THINGS\n%s\n// things\n// an ordinary comment\n// ---- more ----\nb=2;" % (bar, bar)
        self.assertEqual(banner_only_problems(old, new), [])
        self.assertTrue(banner_only_problems(old, new.replace("b=2;", "b=3;")))
        self.assertTrue(banner_only_problems(old, new.replace("ordinary", "edited")))
        self.assertTrue(banner_only_problems(old, new.replace("a=1;", "a=1;\nc=0;")))
        self.assertTrue(banner_only_problems(old, new.replace("\nb=2;", "")))

    def test_restructured_files(self):
        with open(os.path.join(ROOT, LAYOUT_DOC), encoding="utf-8") as fh:
            doc = fh.read()
        for rel, baseline in LAYOUT_BASELINE.items():
            with self.subTest(rel):
                with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
                    source = fh.read()
                self.assertEqual(layout_problems(source, baseline), [])
                part = doc.split("## How `%s` is organised" % rel)
                self.assertEqual(len(part), 2, "%s has no section in %s" % (rel, LAYOUT_DOC))
                tags = re.findall(r"\[(\d{2,3})\]", part[1].split("\n## ")[0])
                mapped = [m.group(1) for m in map(_MAP_LINE.match, source.split("\n")) if m]
                self.assertEqual(tags, mapped)

    def test_files_fit_github(self):
        """No text file grows past what GitHub's file view shows (see FILE_SIZE_LIMIT)."""
        self.assertLess(FILE_SIZE_LIMIT, GITHUB_VIEW_LIMIT)
        checked = 0
        for folder, dirs, files in os.walk(ROOT):
            rel = os.path.relpath(folder, ROOT)
            top = rel.split(os.sep)[0]
            dirs[:] = [d for d in dirs if not d.startswith((".", "libs", "__pycache__")) and d != "output"]
            if top in ("output",) or "ommap" in rel.split(os.sep):
                continue
            for name in files:
                if name.lower().endswith(SIZE_CHECKED_TYPES):
                    with open(os.path.join(folder, name), "rb") as f:
                        data = f.read()
                    # as Git stores it: a Windows checkout or zip has a CR more on every line, but
                    # GitHub shows the file without them (.bat files are stored with theirs)
                    size = len(data if name.lower().endswith(".bat") else data.replace(b"\r\n", b"\n"))
                    checked += 1
                    with self.subTest(os.path.join(rel, name)):
                        self.assertLessEqual(size, FILE_SIZE_LIMIT,
                                             "%s is %d bytes; split it (GitHub shows at most %d)"
                                             % (name, size, GITHUB_VIEW_LIMIT))
        self.assertGreater(checked, 20)

    def test_checker_catches_faults(self):
        bar = "# " + "=" * 20
        head = "#   [01]  ONE   a\n#   [02]  TWO   b\n"
        one, two = "%s\n#  [01] ONE\n%s\n" % (bar, bar), "%s\n#  [02] TWO\n%s\n" % (bar, bar)
        good = head + one + "A = 1\n" + two + "def f():\n    return A\n"
        self.assertEqual(layout_problems(good), [])
        down = head + one + "def f():\n    return B\n" + two + "B = 1\n"
        self.assertEqual(layout_problems(down), ["looks down to a later section: f -> B"])
        self.assertEqual(layout_problems(down, ("f -> B",)), [])
        self.assertTrue(layout_problems(good, ("f -> B",)))
        early = head + one + "def f(x=B):\n    pass\n" + two + "B = 1\n"
        self.assertTrue(any("before it exists" in p for p in layout_problems(early)))
        self.assertTrue(layout_problems(good.replace("#  [02] TWO", "#  [02] OTHER")))
        inner = head + one + "def f():\n    return lambda B: B\n" + two + "B = 1\n"
        self.assertEqual(layout_problems(inner), [])


# ============================================================================
#  [06] MOVE-ONLY PROOF
# ============================================================================

_VALUES_CODE = """
import json, re, sys, types
sys.path.insert(0, sys.argv[1]); name = sys.argv[2]
module = __import__(name)
out = {}
for key, value in sorted(vars(module).items()):
    if key.startswith("__") or callable(value) or isinstance(value, types.ModuleType):
        continue
    text = repr(sorted(value, key=repr)) if isinstance(value, (set, frozenset)) else repr(value)
    out[key] = re.sub(r" at 0x[0-9a-f]+", "", text)
print(json.dumps(out))
"""


def code_shape(source, strings={}):
    """(definitions by qualified name, other module statements in order). Comments and
    the order of definitions do not show; anything else does."""
    defs, statements = {}, []

    def visit(body, prefix, loose):
        for node in body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                defs.setdefault(prefix + node.name, []).append(ast.dump(node))
            elif isinstance(node, ast.ClassDef):
                own = []
                visit(node.body, prefix + node.name + ".", own)
                head = [ast.dump(x) for x in node.bases + node.keywords + node.decorator_list]
                defs.setdefault(prefix + node.name, []).append(repr((head, own)))
            else:
                if isinstance(node, ast.Assign) and isinstance(node.value, ast.Constant):
                    for target in node.targets:
                        if not prefix and getattr(target, "id", None) in strings:
                            node.value = ast.Constant(strings[target.id])
                loose.append(ast.dump(node))

    visit(ast.parse(source).body, "", statements)
    return defs, statements


def banner_strings(old_source, new_source):
    """{name: old value} of the strings that differ only by banners."""
    old, new = string_constants(old_source), string_constants(new_source)
    return {k: old[k] for k in old if k in new and old[k] != new[k] and not banner_only_problems(old[k], new[k])}


def proof_code(old_source, new_source):
    """What differs in the code between two versions of one file."""
    (old_defs, old_rest), (new_defs, new_rest) = code_shape(old_source), code_shape(new_source, banner_strings(old_source, new_source))
    out = ["removed: " + k for k in sorted(set(old_defs) - set(new_defs))]
    out += ["added: " + k for k in sorted(set(new_defs) - set(old_defs))]
    out += ["changed: " + k for k in sorted(set(old_defs) & set(new_defs)) if old_defs[k] != new_defs[k]]
    if old_rest != new_rest:
        out.append("module-level statements changed or changed order")
    return out


def module_values(path):
    """repr of every plain module-level value of the .py file at path, taken by
    importing it in a child process from the sandbox copy's bin/."""
    name = os.path.splitext(os.path.basename(path))[0]
    target = os.path.join(BIN, name + ".py")
    with open(path, "rb") as fh:
        data = fh.read()
    with open(target, "wb") as fh:
        fh.write(data)
    run = subprocess.run([sys.executable, "-c", _VALUES_CODE, BIN, name], capture_output=True,
                         text=True, encoding="utf-8", env=MC.child_env(), check=True, timeout=300)
    return json.loads(run.stdout.splitlines()[-1])


def run_proof(old_path, new_path):
    """--proof: print every difference; return the exit code."""
    with open(old_path, encoding="utf-8") as fh:
        old = fh.read()
    with open(new_path, encoding="utf-8") as fh:
        new = fh.read()
    if old_path.endswith(".js"):
        problems = banner_only_problems(old, new)
        for p in problems:
            print(p)
        print("banner-only proof: %s" % ("FAILED" if problems else "OK"))
        return 1 if problems else 0
    problems = proof_code(old, new)
    banners_only = set(banner_strings(old, new))
    before, after = module_values(old_path), module_values(new_path)
    problems += ["value differs: " + k for k in sorted(set(before) | set(after))
                 if before.get(k) != after.get(k) and k not in banners_only]
    for p in problems:
        print(p)
    print("move-only proof: %s (%d values compared)" % ("FAILED" if problems else "OK", len(before)))
    return 1 if problems else 0


def stable_bytes(data):
    """A built page with its one clock-dependent value blanked: the "built" time in
    the header of the gzipped data block. The block is unpacked so the rest of it is
    still compared byte for byte."""
    def unpack(match):
        raw = gzip.decompress(base64.b64decode(match.group(0)))
        return re.sub(rb'"built":"[^"]*"', b'"built":""', raw, count=1)

    return re.sub(rb"H4sI[A-Za-z0-9+/]+={0,2}", unpack, data)


def _build_pages(bin_dir, inputs, out):
    """Build one map page and one model page with the scripts in bin_dir; return
    {relative path: sha256} of everything written under out."""
    def program(old_name, mode):
        old = os.path.join(bin_dir, old_name)
        if os.path.isfile(old):                    # the separate modules, up to 1.0.291
            return [old]
        main = os.path.join(bin_dir, APP_FILE)
        return [main if os.path.isfile(main) else os.path.join(bin_dir, OLD_APP_FILE), mode]

    for argv in (program("mohaa_map_view.py", "--build-map") + [inputs["bsp"], "--no-open",
                  "--outdir=" + os.path.join(out, "map"), "--cache=" + os.path.join(out, "cache")]
                 + ["--pak=" + p for p in inputs["paks"]],
                 program("mohaa_view.py", "--build-model") + [inputs["skd"], "--no-open"],
                 program("mohaa_view.py", "--build-model") + [inputs["tik"], "--no-open"]):
        subprocess.run([sys.executable] + argv, env=MC.child_env(), check=True, timeout=900,
                       capture_output=True)
    found = {}
    for base in (os.path.join(out, "map"), os.path.dirname(inputs["skd"]), os.path.dirname(inputs["tik"])):
        for folder, _dirs, files in os.walk(base):
            for name in files:
                path = os.path.join(folder, name)
                with open(path, "rb") as fh:
                    data = fh.read()
                if name.lower().endswith(".html"):
                    data = stable_bytes(data)
                found[os.path.relpath(path, out)] = data
    return found


def run_golden(old_bin, pak_dir):
    """--golden: build with the old scripts twice and the current ones once. Both use
    the same input and output paths, so only the code differs."""
    paks = sorted(os.path.join(pak_dir, n) for n in os.listdir(pak_dir) if n.lower().endswith(".pk3"))
    if not paks:
        print("no .pk3 files in " + pak_dir)
        return 1
    old_copy = os.path.join(SANDBOX, "old", "bin")
    copy_tree(old_bin, old_copy, skip_dirs=COPY_SKIP_DIRS)
    out = os.path.join(SANDBOX, "golden")
    _GUARD["modes"].add("--build-model")
    _GUARD["scripts"].update(os.path.realpath(os.path.join(BIN, n))
                             for n in ("mohaa_view.py", "mohaa_map_view.py", OLD_APP_FILE))
    results = []
    for label, bin_dir, dest in (("old", old_copy, BIN), ("old again", old_copy, BIN), ("new", None, BIN)):
        if label == "old":
            os.rename(dest, dest + ".current")
        if label != "new":
            copy_tree(bin_dir, dest)
        shutil.rmtree(out, ignore_errors=True)
        inputs = _golden_inputs(paks, out)
        results.append(_build_pages(dest, inputs, out))
        print("built (%s): %d files" % (label, len(results[-1])))
        if label != "new":
            shutil.rmtree(dest)
        if label == "old again":
            os.rename(dest + ".current", dest)
    if results[0] != results[1]:
        print("golden pages: NOT REPEATABLE on the old code: %s"
              % sorted(k for k in results[0] if results[0][k] != results[1].get(k)))
        return 1
    differ, banners = [], []
    for k in sorted(set(results[0]) | set(results[2])):
        a, b = results[0].get(k), results[2].get(k)
        if a == b:
            continue
        if k.endswith(".html") and a and b and not banner_only_problems(a.decode("latin-1"), b.decode("latin-1")):
            banners.append(k)
        else:
            differ.append(k)
    if shutil.which("node"):
        for k, data in results[2].items():
            if k.endswith(".html"):
                for number, script in enumerate(page_scripts(data.decode("utf-8", "surrogateescape"))):
                    node_check(script, "%s_%d" % (re.sub(r"\W", "_", k), number))
        print("page scripts parse")
    print("golden pages: %s" % ("DIFFER: %s" % differ if differ else
                                "identical but for banners: %s" % banners if banners else "identical"))
    return 1 if differ else 0


def _golden_inputs(paks, out):
    """Unpack the first multiplayer map, one player model and one animated weapon
    (its .tik with the mesh and clips beside it) from the paks."""
    wanted = {"bsp": None, "skd": None}
    os.makedirs(os.path.join(out, "model"), exist_ok=True)
    for pak in paks:
        with zipfile.ZipFile(pak) as z:
            for entry in z.namelist():
                low = entry.lower()
                kind = ("bsp" if low.startswith("maps/dm/") and low.endswith(".bsp") else
                        "skd" if low == "models/human/allied_pilot/allied_pilot.skd" else None)
                if kind and not wanted[kind]:
                    folder = out if kind == "bsp" else os.path.join(out, "model")
                    wanted[kind] = os.path.join(folder, os.path.basename(entry))
                    with z.open(entry) as src, open(wanted[kind], "wb") as dst:
                        shutil.copyfileobj(src, dst)
                    os.utime(wanted[kind], (GOLDEN_MTIME, GOLDEN_MTIME))  # pages record it
    missing = [k for k, v in wanted.items() if not v]
    if missing:
        raise ValueError("the paks hold no test input for: %s" % ", ".join(missing))
    wanted["tik"] = _golden_tik(paks, os.path.join(out, "tik"))
    wanted["paks"] = paks
    return wanted


def _golden_tik(paks, folder, name="models/weapons/bar.tik"):
    """Unpack one .tik and every file of the folder its `path` line names."""
    os.makedirs(folder, exist_ok=True)
    for pak in paks:
        with zipfile.ZipFile(pak) as z:
            names = {n.lower(): n for n in z.namelist() if not n.endswith("/")}
            if name not in names:
                continue
            path = re.search(r"(?im)^\s*path\s+(\S+)", z.read(names[name]).decode("latin-1"))
            if not path:
                break
            beside = path.group(1).lower().strip("/")
            for low in [name] + sorted(n for n in names if n.rsplit("/", 1)[0] == beside):
                target = os.path.join(folder, os.path.basename(names[low]))  # the pak's spelling
                with open(target, "wb") as dst:
                    dst.write(z.read(names[low]))
                os.utime(target, (GOLDEN_MTIME, GOLDEN_MTIME))
            return os.path.join(folder, os.path.basename(names[name]))
    raise ValueError("the paks hold no test input for: tik")


class ProofTests(unittest.TestCase):
    """The move-only proof accepts a move and rejects a change."""

    def test_stable_bytes_blanks_only_the_build_time(self):
        def page(built, name):
            raw = b'{"built":"%s","name":"%s"}' % (built, name)
            return b"<p>" + base64.b64encode(gzip.compress(raw, mtime=0)) + b"</p>"

        self.assertEqual(stable_bytes(page(b"2026-01-01 10:00", b"a")), stable_bytes(page(b"2026-02-02 11:11", b"a")))
        self.assertNotEqual(stable_bytes(page(b"x", b"a")), stable_bytes(page(b"x", b"b")))

    def test_move_passes_and_change_fails(self):
        old = "import os\nA = 1\ndef f():\n    return A\ndef g():\n    pass\nclass K:\n    x = 1\n    def a(self):\n        pass\n"
        moved = "import os\nA = 1\n# banner\ndef g():\n    pass\ndef f():\n    return A\nclass K:\n    x = 1\n    def a(self):\n        pass\n"
        self.assertEqual(proof_code(old, moved), [])
        self.assertEqual(proof_code(old, moved.replace("return A", "return 2")), ["changed: f"])
        self.assertEqual(proof_code(old, moved.replace("x = 1", "x = 2")), ["changed: K"])
        self.assertEqual(proof_code("A = 1\nB = A\n", "B = A\nA = 1\n"),
                         ["module-level statements changed or changed order"])


# ============================================================================
#  [07] HARDENING TESTS
# ============================================================================


#  Regression tests for the 1.0.001 hardening pass (stdlib unittest; no pytest needed).
#
#  Run from the project folder:   python tests/test_hardening.py
#  Needs tkinter (the launcher modules import it). Pillow is used if bin/libs* has it.
#
#  What is real and what is simulated:
#    * file writes, zips, settings files, .bsp files and child processes are all REAL
#      (temp folders, the real code paths);
#    * three failures are SIMULATED, because they can't be caused on demand: a crash in the
#      middle of a write (os.replace / a read raising), a file that can't be written during
#      an update, and the network (the updater's download is served from a local zip by
#      replacing mohaa_common.http_get). Each such test says so in its docstring.


def hard_bsp_seed(ver=19):
    """A tiny but valid .bsp: one 6-sided brush in worldspawn plus one path node."""
    lumps = [b""] * 29
    lumps[0] = b"common/caulk".ljust(64, b"\0") + struct.pack("<3i", 0, 1, 0) + b"\0" * 64
    lumps[1] = b"".join(struct.pack("<4f", *p) for p in
                        ((1, 0, 0, 64), (-1, 0, 0, 64), (0, 1, 0, 64), (0, -1, 0, 64), (0, 0, 1, 64), (0, 0, -1, 64)))
    lumps[11] = b"".join(struct.pack("<3i", i, 0, 0) for i in range(6))
    lumps[12] = struct.pack("<3i", 0, 6, 0)
    mi = 13 + (1 if ver <= 18 else 0)
    ei = 14 + (1 if ver <= 18 else 0)
    lumps[mi] = struct.pack("<6f4i", -64, -64, -64, 64, 64, 64, 0, 0, 0, 1)
    lumps[ei] = b'{\n"classname" "worldspawn"\n}\n{\n"classname" "info_pathnode"\n"origin" "0 0 0"\n}\n\0'
    hdr = b"2015" + struct.pack("<ii", ver, 0)
    ofs = 12 + 8 * 29
    body = b""
    dirs = b""
    for lump in lumps:
        dirs += struct.pack("<ii", ofs + len(body), len(lump))
        body += lump
        body += b"\0" * ((-len(body)) % 4)
    return hdr + dirs + body


class hard_TempDirCase(unittest.TestCase):
    """Gives each test a fresh temp folder in self.d."""

    def setUp(self):
        self.d = tempfile.mkdtemp(prefix="mohaa_test_")

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def p(self, *parts):
        return os.path.join(self.d, *parts)


class hard_AtomicWrites(hard_TempDirCase):
    def test_write_and_backup(self):
        f = self.p("a.json")
        MC.atomic_write_bytes(f, b"one")
        MC.atomic_write_bytes(f, b"two", backup=True)
        self.assertEqual(open(f, "rb").read(), b"two")
        self.assertEqual(open(f + ".bak", "rb").read(), b"one")
        self.assertEqual([n for n in os.listdir(self.d) if n.endswith(".tmp")], [])

    def test_crash_during_replace_keeps_original(self):
        """SIMULATED crash: os.replace raises; the original must be untouched, no temp left."""
        f = self.p("a.txt")
        MC.atomic_write_bytes(f, b"original")
        with mock.patch.object(MC.os, "replace", side_effect=OSError("simulated crash")):
            with self.assertRaises(OSError):
                MC.atomic_write_bytes(f, b"new data that must not land")
        self.assertEqual(open(f, "rb").read(), b"original")
        self.assertEqual(sorted(os.listdir(self.d)), ["a.txt"])

    def test_stream_short_copy_never_lands(self):
        f = self.p("x.skd")
        with self.assertRaises(OSError):
            MC.atomic_write_stream(f, io.BytesIO(b"12345"), expected_size=10)
        self.assertFalse(os.path.exists(f))
        self.assertEqual(os.listdir(self.d), [])

    def test_text_newlines_match_open_w(self):
        f = self.p("t.txt")
        MC.atomic_write_text(f, "a\nb\n")
        self.assertEqual(open(f, "rb").read(), ("a" + os.linesep + "b" + os.linesep).encode())
        MC.atomic_write_text(f, "a\nb\n", newline="\n")
        self.assertEqual(open(f, "rb").read(), b"a\nb\n")

    def test_json_writes_forward_slashes(self):
        f = self.p("c.json")
        MC.atomic_write_json(f, {"pk3s": ["E:\\Games\\MOHAA\\main\\Pak0.pk3"], "n": 3})
        self.assertIn("E:/Games/MOHAA/main/Pak0.pk3", open(f, encoding="utf-8").read())


class hard_Settings(hard_TempDirCase):
    def test_hand_typed_backslashes_are_repaired(self):
        f = self.p("cfg.json")
        with open(f, "w", encoding="utf-8") as h:     # how a user types it in Notepad
            h.write('{"outdir": "E:\\Files\\new\\maps", "theme": "dark"}')
        cfg, notice = MC.load_settings(f)
        self.assertEqual(cfg["outdir"], "E:/Files/new/maps")
        self.assertIsNotNone(notice)
        self.assertTrue(os.path.isfile(f + ".bak"))
        self.assertEqual(json.load(open(f, encoding="utf-8"))["outdir"], "E:/Files/new/maps")

    def test_control_char_corruption_is_repaired(self):
        f = self.p("cfg.json")
        with open(f, "w", encoding="utf-8") as h:     # parses, but \n and \t become control chars
            h.write('{"outdir": "C:\\new\\tex"}')
        cfg, notice = MC.load_settings(f)
        self.assertEqual(cfg["outdir"], "C:/new/tex")
        self.assertIsNotNone(notice)

    def test_damaged_file_restored_from_bak(self):
        f = self.p("cfg.json")
        MC.atomic_write_json(f, {"pk3s": ["a.pk3"]}, backup=False)
        MC.atomic_write_json(f, {"pk3s": ["a.pk3", "b.pk3"]}, backup=True)
        with open(f, "w", encoding="utf-8") as h:
            h.write('{"pk3s": ["a.pk3", "b.p')        # truncated by a crash
        cfg, notice = MC.load_settings(f)
        self.assertEqual(cfg, {"pk3s": ["a.pk3"]})
        self.assertIn("restored", notice)
        self.assertTrue(any(".corrupt-" in n for n in os.listdir(self.d)))

    def test_damaged_file_without_bak_is_kept_aside(self):
        f = self.p("cfg.json")
        with open(f, "w", encoding="utf-8") as h:
            h.write("\x00\x00garbage")
        cfg, notice = MC.load_settings(f)
        self.assertEqual(cfg, {})
        self.assertIn("damaged", notice)
        self.assertFalse(os.path.exists(f))
        self.assertTrue(any(".corrupt-" in n for n in os.listdir(self.d)))

    def test_missing_file_is_first_run(self):
        self.assertEqual(MC.load_settings(self.p("none.json")), ({}, None))


class hard_Logging(hard_TempDirCase):
    def test_swallowed_logs_traceback_then_counts(self):
        lg = logging.getLogger("mohaa")
        stream = io.StringIO()
        h = logging.StreamHandler(stream)
        h.setLevel(logging.DEBUG)
        lg.addHandler(h)
        old = lg.level
        lg.setLevel(logging.DEBUG)
        try:
            for _ in range(MC.SWALLOW_LOG_LIMIT + 3):
                try:
                    raise ValueError("boom")
                except ValueError:
                    MC.swallowed()
        finally:
            lg.removeHandler(h)
            lg.setLevel(old)
        out = stream.getvalue()
        self.assertEqual(out.count("Traceback"), MC.SWALLOW_LOG_LIMIT)
        self.assertIn("counted, not logged", out)

    def test_swallowed_outside_except_is_a_no_op(self):
        MC.swallowed()


class hard_PillowGuard(unittest.TestCase):
    def setUp(self):
        try:
            self.Image = MC.pil_image()
        except ImportError as e:
            self.skipTest("Pillow not available: %s" % e)

    def test_floor_and_limit(self):
        ok, why = MC.pil_status()
        self.assertTrue(ok, why)
        self.assertEqual(self.Image.MAX_IMAGE_PIXELS, MC.IMAGE_MAX_PIXELS)

    def test_oversized_image_is_refused(self):
        """A 9000 x 9000 image (81 Mpx > the 67 Mpx limit) must raise, not decode."""
        buf = io.BytesIO()
        old = self.Image.MAX_IMAGE_PIXELS
        self.Image.MAX_IMAGE_PIXELS = None              # allow building the test file itself
        try:
            self.Image.new("1", (9000, 9000)).save(buf, "PNG")
        finally:
            self.Image.MAX_IMAGE_PIXELS = old
        buf.seek(0)
        with self.assertRaises((self.Image.DecompressionBombError, self.Image.DecompressionBombWarning)):
            self.Image.open(buf).load()

    def test_old_pillow_is_refused(self):
        saved = dict(MC._pil_state)
        MC._pil_state.clear()
        try:
            import PIL
            with mock.patch.object(PIL, "__version__", "10.2.0"):
                with self.assertRaises(ImportError) as cm:
                    MC.pil_image()
            self.assertIn("older than", str(cm.exception))
        finally:
            MC._pil_state.clear()
            MC._pil_state.update(saved)


class hard_LauncherPieces(hard_TempDirCase):
    @classmethod
    def setUpClass(cls):
        try:
            import tkinter  # noqa: F401
        except ImportError:
            raise unittest.SkipTest("tkinter missing")
        import mohaa_launcher as ML
        cls.ML = ML

    def stub(self):
        """An object with just what App._extract_one / _safe_target use."""
        import queue
        ML = self.ML

        class Stub:
            _EXTRACT_OK = ML.App._EXTRACT_OK
            _WIN_RESERVED = ML.App._WIN_RESERVED
            _safe_target = ML.App._safe_target
            _extract_one = ML.App._extract_one
        s = Stub()
        s._tmp = self.p("ws")
        os.makedirs(s._tmp)
        s._log_q = queue.Queue()
        return s

    def pak(self, entries):
        z = self.p("test.pk3")
        with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
            for n, d in entries.items():
                zf.writestr(n, d)
        return z

    def test_truncated_cache_is_extracted_again(self):
        """Bug 1: a short file left by an earlier crash used to be reused forever."""
        s = self.stub()
        data = os.urandom(50000)
        z = self.pak({"models/a/b.skd": data})
        target = os.path.join(s._tmp, "models", "a", "b.skd")
        os.makedirs(os.path.dirname(target))
        with open(target, "wb") as f:
            f.write(data[:1234])                         # what an interrupted extract left
        with zipfile.ZipFile(z) as zf:
            self.assertEqual(s._extract_one(zf, "models/a/b.skd"), target)
        self.assertEqual(open(target, "rb").read(), data)

    def test_interrupted_extract_leaves_nothing(self):
        """SIMULATED crash mid-extract: the read fails part-way; no file may appear."""
        s = self.stub()
        z = self.pak({"models/a/c.tga": os.urandom(300000)})

        class Dying(io.RawIOBase):
            def __init__(self, inner):
                self.inner, self.n = inner, 0

            def read(self, k=-1):
                self.n += 1
                if self.n > 1:
                    raise OSError("simulated crash")
                return self.inner.read(1000)

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False
        with zipfile.ZipFile(z) as zf:
            real_open = zf.open
            with mock.patch.object(zf, "open", side_effect=lambda n: Dying(real_open(n))):
                with self.assertRaises(OSError):
                    s._extract_one(zf, "models/a/c.tga")
        self.assertFalse(os.path.exists(os.path.join(s._tmp, "models", "a", "c.tga")))

    def test_unsafe_entries_still_refused(self):
        s = self.stub()
        for bad in ("../x.tga", "models/../../x.tga", "C:/x.tga", "models/con.tga", "models/a.exe", "a/b:c.tga"):
            self.assertIsNone(s._safe_target(bad), bad)

    def test_import_has_no_side_effects(self):
        """Importing the program's files (as the Map Viewer's file imports the other) must not
        create output/."""
        root = self.p("inst")
        shutil.copytree(BIN, os.path.join(root, "bin"),
                        ignore=shutil.ignore_patterns("libs*", "__pycache__"))
        code = ("import sys; sys.path.insert(0, %r); import mohaa_map_launcher, mohaa_model_launcher, os; "
                "print(os.path.isdir(%r))" % (os.path.join(root, "bin"), os.path.join(root, "output")))
        r = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.strip(), "False")


class hard_Updater(hard_TempDirCase):
    """The update check and installer, against a fake GitHub.
    SIMULATED: the network (mohaa_common.http_get answers from a dict of files: the ref
    and tree API calls, the raw version file, and the commit zip)."""

    COMMIT = "c" * 40
    HEAD_DATE = "2100-01-01T00:00:00Z"   # when GitHub's commit was made (far ahead: nothing is "newer here")
    FILE_DATES = {}                      # path: when GitHub last committed it (else HEAD_DATE)

    @classmethod
    def setUpClass(cls):
        try:
            import tkinter  # noqa: F401
        except ImportError:
            raise unittest.SkipTest("tkinter missing")
        import mohaa_launcher as ML
        cls.ML = ML

    def make_install(self):
        self.lookups = []
        root = self.p("install")
        for rp, txt in (("bin/mohaa_launcher.py", b"old launcher"), ("bin/mohaa_view.py", b"same view\n"),
                        ("docs/version.txt", b"1.0.000\n"), ("output/keep.json", b"user data"),
                        ("README.md", b"line one\r\nline two\r\n")):     # CRLF checkout of an LF file
            f = os.path.join(root, rp)
            os.makedirs(os.path.dirname(f), exist_ok=True)
            with open(f, "wb") as h:
                h.write(txt)
        return root

    def github(self, extra=None):
        """The files on the fake GitHub (bytes as Git stores them)."""
        files = {"bin/mohaa_launcher.py": b"new launcher", "bin/mohaa_view.py": b"same view\n",
                 "bin/mohaa_common.py": b"new module", "docs/version.txt": b"1.0.001\n",
                 "README.md": b"line one\nline two\n", "output/evil.json": b"must never be written",
                 "bin/libs/evil.py": b"must never be written", "../evil.txt": b"must never be written"}
        files.update(extra or {})
        return files

    def fake_get(self, files, zip_override=None, offline=False):
        ML = self.ML
        sha = self.COMMIT

        def get(url, ua, timeout=None, dest=None, max_bytes=None, attempts=3):
            if offline:
                import urllib.error
                raise urllib.error.URLError("no route to host")
            if url == ML.UPDATE_REF_URL:
                return json.dumps({"object": {"sha": sha}}).encode()
            if url == ML.UPDATE_TREE_FMT.format(sha=sha):
                tree = [{"path": rp, "type": "blob", "mode": "100644", "sha": ML._git_blob_sha(b), "size": len(b)}
                        for rp, b in files.items()]
                tree.append({"path": "bin", "type": "tree", "mode": "040000", "sha": "d" * 40})
                return json.dumps({"sha": sha, "tree": tree, "truncated": False}).encode()
            if url == ML.UPDATE_COMMIT_FMT.format(sha=sha):
                self.lookups.append("head")
                return json.dumps({"sha": sha, "committer": {"date": self.HEAD_DATE}}).encode()
            if url.startswith(ML.UPDATE_API + "/commits?sha=" + sha + "&path="):
                import urllib.parse
                rp = urllib.parse.unquote(url.split("&path=", 1)[1].split("&", 1)[0])
                self.lookups.append(rp)
                return json.dumps([{"commit": {"committer": {"date": self.FILE_DATES.get(rp, self.HEAD_DATE)}}}]).encode()
            if url == ML.UPDATE_RAW_FMT.format(sha=sha, path="docs/version.txt"):
                return files["docs/version.txt"]
            if url == ML.UPDATE_ZIP_FMT.format(sha=sha):
                z = zip_override or self.make_zip(files)
                shutil.copyfile(z, dest)
                return dest
            raise AssertionError("unexpected URL " + url)
        return get

    def make_zip(self, files):
        z = self.p("release.zip")
        with zipfile.ZipFile(z, "w") as zf:
            for rp, b in files.items():
                if ".." not in rp:
                    zf.writestr("mohaa-model-map-viewer-" + self.COMMIT + "/" + rp, b)
        return z

    def env(self, root, get, fail_on=None):
        ML = self.ML
        real_write = MC.atomic_write_bytes

        def maybe_fail(path, data, backup=False):
            if fail_on and path.endswith(fail_on + ".new"):
                raise OSError("simulated write failure")
            return real_write(path, data, backup=backup)
        stack = [mock.patch.object(ML, "_install_root", return_value=root),
                 mock.patch.object(ML, "DATADIR", os.path.join(root, "output")),
                 mock.patch.object(MC, "http_get", side_effect=get),
                 mock.patch.object(MC, "atomic_write_bytes", side_effect=maybe_fail)]
        for s in stack:
            s.start()
        self.addCleanup(lambda: [s.stop() for s in reversed(stack)])

    def check(self, root, files, **kw):
        self.env(root, self.fake_get(files, **kw))
        return self.ML.update_check()

    def install(self, res, paths=None):
        app = self.ML.App.__new__(self.ML.App)
        return app._update_download_and_apply(res, paths)

    def read(self, root, rp):
        with open(os.path.join(root, rp), "rb") as f:
            return f.read()

    def test_check_finds_new_and_changed_files(self):
        root = self.make_install()
        res = self.check(root, self.github())
        self.assertTrue(res["ok"], res)
        got = {f["path"]: f["status"] for f in res["files"]}
        self.assertEqual(got, {"bin/mohaa_common.py": "new", "bin/mohaa_launcher.py": "changed",
                               "docs/version.txt": "changed"})       # README differs only in CRLF
        self.assertEqual(res["version"], "1.0.001")

    def test_offline_check_is_quiet(self):
        root = self.make_install()
        res = self.check(root, self.github(), offline=True)
        self.assertFalse(res["ok"])
        self.assertTrue(res["offline"])

    def test_install_then_up_to_date(self):
        root = self.make_install()
        files = self.github()
        res = self.check(root, files)
        out = self.install(res)
        self.assertTrue(out["ok"], out)
        self.assertEqual(self.read(root, "bin/mohaa_launcher.py"), b"new launcher")
        self.assertEqual(self.read(root, "bin/mohaa_common.py"), b"new module")
        self.assertEqual(self.read(root, "output/keep.json"), b"user data")
        self.assertFalse(os.path.exists(os.path.join(root, "output", "evil.json")))
        self.assertFalse(os.path.exists(os.path.join(root, "bin", "libs")))
        self.assertEqual({rp for rp, _s, _d in out["installed"]},
                         {"bin/mohaa_common.py", "bin/mohaa_launcher.py", "docs/version.txt"})
        bak = os.path.join(root, "output", "previous-versions", "1")
        self.assertEqual(self.read(bak, "bin/mohaa_launcher.py"), b"old launcher")
        log = self.read(os.path.join(root, "output", "previous-versions"), "changelog.txt").decode()
        self.assertTrue(log.startswith("1 - version "), log)
        again = self.ML.update_check()
        self.assertTrue(again["ok"])
        self.assertEqual(again["files"], [])

    def test_local_edit_after_an_update_is_kept(self):
        root = self.make_install()
        files = self.github()
        self.install(self.check(root, files))
        with open(os.path.join(root, "bin", "mohaa_common.py"), "wb") as f:
            f.write(b"my own edit")
        res = self.ML.update_check()
        self.assertEqual(res["files"], [])
        self.assertEqual(res["kept"], ["bin/mohaa_common.py"])

    def _age(self, root, rp, when):
        os.utime(os.path.join(root, rp), (when, when))

    def test_newer_here_than_github_is_not_offered(self):
        """A file that differs from GitHub's, with nothing in the manifest to say which side
        changed it, is kept when it was saved here after GitHub committed its copy (work not
        pushed yet), and offered when GitHub's copy is the newer."""
        import time as _t
        root = self.make_install()
        self.HEAD_DATE = "2026-11-10T12:00:00Z"
        head = self.ML._github_time(self.HEAD_DATE)
        self._age(root, "bin/mohaa_launcher.py", head + 3600)          # saved here after GitHub's commit
        self._age(root, "docs/version.txt", head - 86400)              # older than GitHub's
        res = self.check(root, self.github())
        got = {f["path"]: f["status"] for f in res["files"]}
        self.assertEqual(got, {"bin/mohaa_common.py": "new", "docs/version.txt": "changed"})
        self.assertEqual(res["newer"], ["bin/mohaa_launcher.py"])
        # the launcher needed no per-file lookup (newer than GitHub's newest commit); the
        # version file was looked up once, and the answer is kept for the next check
        self.assertEqual(self.lookups, ["head", "docs/version.txt"])
        self.lookups.clear()
        self.ML.update_check()
        self.assertEqual(self.lookups, ["head"])

    def test_file_older_than_the_head_but_newer_than_its_own_commit(self):
        root = self.make_install()
        self.HEAD_DATE = "2026-11-10T12:00:00Z"
        self.FILE_DATES = {"docs/version.txt": "2026-11-01T00:00:00Z"}
        head = self.ML._github_time(self.HEAD_DATE)
        self._age(root, "docs/version.txt", head - 86400)              # after its own commit, before the head
        self._age(root, "bin/mohaa_launcher.py", head - 86400 * 30)
        res = self.check(root, self.github())
        self.assertEqual(res["newer"], ["docs/version.txt"])
        self.assertIn("bin/mohaa_launcher.py", {f["path"] for f in res["files"]})

    def test_installed_copy_is_updated_whatever_the_times(self):
        """A file still as the updater installed it is offered when GitHub changes it, even
        if GitHub's new commit is dated before the install (committed, pushed later)."""
        root = self.make_install()
        files = self.github()
        self.install(self.check(root, files))
        self.HEAD_DATE = "2000-01-01T00:00:00Z"
        self.env(root, self.fake_get(dict(files, **{"bin/mohaa_common.py": b"newer module"})))
        res = self.ML.update_check()
        self.assertEqual([f["path"] for f in res["files"]], ["bin/mohaa_common.py"])
        self.assertEqual(res["newer"], [])

    def test_unticked_files_are_left_alone(self):
        root = self.make_install()
        res = self.check(root, self.github())
        out = self.install(res, {"bin/mohaa_common.py"})
        self.assertTrue(out["ok"], out)
        self.assertEqual(self.read(root, "bin/mohaa_launcher.py"), b"old launcher")
        self.assertEqual(self.read(root, "bin/mohaa_common.py"), b"new module")

    def test_failed_file_rolls_everything_back(self):
        """SIMULATED: one file can't be written; every file already replaced must come back."""
        root = self.make_install()
        files = self.github()
        self.env(root, self.fake_get(files), fail_on="version.txt")
        res = self.ML.update_check()
        out = self.ML.App.__new__(self.ML.App)._update_download_and_apply(res)
        self.assertFalse(out["ok"])
        self.assertIn("undone", out["error"])
        self.assertEqual(self.read(root, "bin/mohaa_launcher.py"), b"old launcher")
        self.assertEqual(self.read(root, "docs/version.txt"), b"1.0.000\n")
        self.assertFalse(os.path.exists(os.path.join(root, "bin", "mohaa_common.py")))

    def test_damaged_zip_is_refused(self):
        root = self.make_install()
        files = self.github()
        z = self.make_zip(files)
        b = bytearray(open(z, "rb").read())
        i = b.find(b"new launcher")
        b[i:i + 3] = b"XXX"                             # CRC no longer matches
        with open(z, "wb") as f:
            f.write(b)
        res = self.check(root, files, zip_override=z)
        out = self.install(res)
        self.assertFalse(out["ok"])
        self.assertEqual(self.read(root, "bin/mohaa_launcher.py"), b"old launcher")

    def test_download_not_matching_the_list_is_refused(self):
        root = self.make_install()
        files = self.github()
        z = self.make_zip(dict(files, **{"bin/mohaa_common.py": b"something else"}))
        res = self.check(root, files, zip_override=z)
        out = self.install(res)
        self.assertFalse(out["ok"])
        self.assertIn("doesn't match", out["error"])
        self.assertFalse(os.path.exists(os.path.join(root, "bin", "mohaa_common.py")))

    def test_startup_choice_is_shared_and_kept(self):
        """Both programs read one startup choice; saving file fingerprints keeps it."""
        root = self.make_install()
        files = self.github()
        self.env(root, self.fake_get(files))
        ML = self.ML
        self.assertTrue(ML.update_check_at_startup())
        ML._update_manifest_save(startup=False)
        ML.update_check()                                 # writes fingerprints
        self.assertFalse(ML.update_check_at_startup())
        ML._update_manifest_save(startup=True)
        self.assertTrue(ML.update_check_at_startup())

    def test_other_systems_files_are_not_added(self):
        """A one-system download isn't offered the other system's missing files. One that
        is here is still updated, and a Git checkout is offered everything."""
        windows = {"Start.bat": b"bat", "bin/ommap/windows-x86_64/ommap.exe": b"exe"}
        unix = {"Start.sh": b"sh", "bin/ommap/linux-x86_64/ommap": b"elf", "bin/ommap/macos-arm64/ommap": b"mac"}
        files = self.github(dict(windows, **unix))
        for platform, own, other in (("win32", windows, unix), ("linux", unix, windows), ("darwin", unix, windows)):
            with self.subTest(platform=platform), mock.patch.object(self.ML.sys, "platform", platform):
                root = self.make_install()
                shutil.rmtree(os.path.join(root, ".git"), ignore_errors=True)
                got = {f["path"] for f in self.check(root, files)["files"]}
                self.assertTrue(set(own) <= got, got)
                self.assertFalse(set(other) & got, got)
                here = sorted(other)[0]
                full = os.path.join(root, *here.split("/"))
                os.makedirs(os.path.dirname(full), exist_ok=True)
                with open(full, "wb") as f:
                    f.write(b"old copy")
                os.utime(full, (0, 0))
                status = {f["path"]: f["status"] for f in self.ML.update_check()["files"]}
                self.assertEqual(status.get(here), "changed")
                os.remove(full)
                os.mkdir(os.path.join(root, ".git"))
                got = {f["path"] for f in self.ML.update_check()["files"]}
                self.assertTrue(set(other) <= got, got)
                shutil.rmtree(root)

    def test_windows_compiler_builds(self):
        """Each Windows download has one compiler build: the other isn't offered as new, unless
        it is the one this Windows runs best; with neither here, that one is offered."""
        x64, x86 = "bin/ommap/windows-x86_64/ommap.exe", "bin/ommap/windows-x86/ommap.exe"
        files = self.github({x64: b"exe64", x86: b"exe32"})
        for have, arch, want in ((x64, "x86_64", {x64}), (x86, "x86", {x86}),
                                 (x86, "x86_64", {x86, x64}), (x64, "x86", {x64, x86}),
                                 (None, "x86_64", {x64}), (None, "x86", {x86})):
            with self.subTest(have=have, arch=arch), mock.patch.object(self.ML.sys, "platform", "win32"), \
                    mock.patch.object(self.ML, "win_native_arch", lambda: arch):
                root = self.make_install()
                shutil.rmtree(os.path.join(root, ".git"), ignore_errors=True)
                if have:
                    full = os.path.join(root, *have.split("/"))
                    os.makedirs(os.path.dirname(full), exist_ok=True)
                    with open(full, "wb") as f:
                        f.write(b"old copy")
                    os.utime(full, (0, 0))
                got = {f["path"] for f in self.check(root, files)["files"]} & {x64, x86}
                self.assertEqual(got, want)
                shutil.rmtree(root)

    def test_unsafe_paths(self):
        ok = self.ML._update_path_ok
        for rp in ("bin/mohaa_view.py", "README.md", "docs/changelog/CHANGELOG.md"):
            self.assertTrue(ok(rp), rp)
        for rp in ("output/x.json", "bin/libs/PIL/x.py", "../x", "a/./b", "/etc/x", "C:/x", "a\\b",
                   "bin/__pycache__/x.pyc", ".git/config", "", "a//b",
                   ".notes/notes.diff", ".local/x.md", ".editor/settings.local.json"):
            self.assertFalse(ok(rp), rp)


class hard_UpdaterGit(hard_TempDirCase):
    """_update_git_sync against real Git repositories: a bare "origin" standing in for
    GitHub and a clone whose files the updater has just replaced. Skipped without git."""

    @classmethod
    def setUpClass(cls):
        if not shutil.which("git"):
            raise unittest.SkipTest("git missing")
        try:
            import tkinter  # noqa: F401
        except ImportError:
            raise unittest.SkipTest("tkinter missing")
        import mohaa_launcher as ML
        cls.ML = ML

    def git(self, cwd, *a):
        env = dict(os.environ, GIT_AUTHOR_NAME="t", GIT_AUTHOR_EMAIL="t@t", GIT_COMMITTER_NAME="t",
                   GIT_COMMITTER_EMAIL="t@t", GIT_CONFIG_NOSYSTEM="1", HOME=self.d)
        r = subprocess.run(["git", "-C", cwd] + list(a), capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.strip()

    def setup_repos(self):
        """origin with commit A, a clone at A ("here"), then commit B pushed to origin from
        another clone ("laptop"). Returns (here, sha of B)."""
        origin, laptop, here = self.p("origin.git"), self.p("laptop"), self.p("here")
        self.git(self.d, "init", "-q", "--bare", "-b", "main", origin)
        self.git(self.d, "clone", "-q", origin, laptop)
        with open(os.path.join(laptop, "a.txt"), "w") as f: f.write("one\n")
        self.git(laptop, "add", "a.txt"); self.git(laptop, "commit", "-q", "-m", "A")
        self.git(laptop, "push", "-q", "origin", "HEAD:main")
        self.git(self.d, "clone", "-q", origin, here)
        with open(os.path.join(laptop, "a.txt"), "w") as f: f.write("two\n")
        self.git(laptop, "commit", "-q", "-am", "B"); self.git(laptop, "push", "-q", "origin", "HEAD:main")
        return here, self.git(laptop, "rev-parse", "HEAD")

    def test_branch_moves_to_the_installed_commit(self):
        here, b = self.setup_repos()
        with open(os.path.join(here, "a.txt"), "w") as f: f.write("two\n")    # what the updater wrote
        msg = self.ML._update_git_sync(here, b)
        self.assertIn("now points at", msg)
        self.assertEqual(self.git(here, "rev-parse", "HEAD"), b)
        self.assertEqual(self.git(here, "status", "--porcelain"), "")         # nothing to commit, push is clean

    def test_a_file_kept_here_stays_a_local_change(self):
        here, b = self.setup_repos()
        with open(os.path.join(here, "a.txt"), "w") as f: f.write("mine\n")   # unticked: the file here kept
        self.ML._update_git_sync(here, b)
        self.assertEqual(self.git(here, "rev-parse", "HEAD"), b)
        self.assertIn("a.txt", self.git(here, "status", "--porcelain"))
        with open(os.path.join(here, "a.txt")) as f: self.assertEqual(f.read(), "mine\n")

    def test_commits_made_here_leave_the_branch_alone(self):
        here, b = self.setup_repos()
        with open(os.path.join(here, "c.txt"), "w") as f: f.write("local\n")
        self.git(here, "add", "c.txt"); self.git(here, "commit", "-q", "-m", "local")
        head = self.git(here, "rev-parse", "HEAD")
        msg = self.ML._update_git_sync(here, b)
        self.assertIn("git pull", msg)
        self.assertEqual(self.git(here, "rev-parse", "HEAD"), head)

    def test_not_a_checkout(self):
        self.assertIsNone(self.ML._update_git_sync(self.d, "c" * 40))


class hard_ShaderTexMods(unittest.TestCase):
    """Base-stage tcmods the model page animates (scripts/opel.shader)."""
    def test_rotate_coef_and_scroll(self):
        import mohaa_textures as MTX
        props = MTX.parse_shader_props_file(
            "opelhub\n{\n{\nmap a.tga\ntcmod rotate 5 0 -20\n}\n}\n"
            "opeltread\n{\n{\nmap b.tga\ntcmod scroll 0.2 0\n}\n}\n"
            "prop\n{\n{\nclampmap c.tga\ntcmod rotate 5000\n}\n}\n")
        self.assertEqual(props["opelhub"]["texrotate"], -100.0)   # speed * coef (tr_shade_calc.c:1608)
        self.assertEqual(props["opeltread"]["texscroll"], [0.2, 0.0])
        self.assertEqual(props["prop"]["texrotate"], 5000.0)
        self.assertTrue(props["prop"].get("clamp"))

    def test_beam_bundle_and_dot(self):
        import mohaa_textures as MTX
        props = MTX.parse_shader_props_file(
            "opellights\n{\n{\nmap textures/common/airdust.tga\ntcmod scroll 0 0.15\n"
            "nextbundle\nclampmap textures/models/items/beam.tga\nrgbGen dot 0 1.5\nblendfunc add\n}\n}\n"
            "glanternglass\n{\n{\nmap a.tga\nalphagen oneminusdot 0.2 1.2\nblendfunc blend\n}\n}\n"
            "addbundle\n{\n{\nmap a.tga\nnextbundle add\nmap b.tga\n}\n}\n")
        p = props["opellights"]
        self.assertTrue(p["additive"])
        self.assertEqual(p["texscroll"], [0.0, 0.15])          # the base (dust) scroll only
        self.assertEqual(p["bundle"]["map"], "textures/models/items/beam.tga")
        self.assertTrue(p["bundle"].get("clamp"))
        self.assertNotIn("scroll", p["bundle"])
        self.assertEqual(p["rgbdot"], [0.0, 1.5, 0])
        self.assertEqual(props["glanternglass"]["adot"], [0.2, 1.2, 1])
        self.assertEqual(props["addbundle"]["bundle"].get("env"), "add")


class hard_WaterAndScriptStart(unittest.TestCase):
    """m3l1a's water: flap keeps its spread, tCoord alpha, and what the level script hides
    and sets as the level starts."""
    def test_flap_and_tcoord(self):
        import mohaa_map_view as MV
        d = MV._fx_deform("flap t 10 sin 0 10 0 .10 0 10".split())
        self.assertEqual(d[0], 5)                               # along t
        self.assertEqual(d[-3:], [0.0, 10.0, 0.1])              # min, max, 1 / div (the spread)
        self.assertEqual(MV._fx_alpha(["tcoord", "1.8", "-0.01"], ["c"]), ["tc", 1.8, -0.01, 0.0, 1.0])
        self.assertEqual(MV._fx_rgb(["scoord", "0", "1", "0.2", "0.9"], False), ["sc", 0.0, 1.0, 0.2, 0.9])

    def _read(self, text, names):
        import mohaa_map_view as MV
        ents = [{"kvd": {}}] + [{"kvd": {"targetname": n}} for n in names]
        ls = MV.LevelScript(lambda p: (text, "x") if p.endswith("t.scr") else (None, None), ents)
        ls.read("maps/t.scr")
        return ls

    def test_only_threads_that_run(self):
        """A spawn is read only in a label something running names: not one whose only call
        is commented out, nor one named by a built targetname; a trigger's setthread, a label
        run on into, thread ("wave" + n) and a name starting with digits all count."""
        import mohaa_map_view as MV
        text = ("main:\nthread live1\n//thread dead1\n/*\nthread dead2\n*/\nthread 88mm_gun\n"
                "$(\"mg42_\" + 1) hide\nthread (\"wave\" + local.n)\nend\n"
                "live1:\nspawn script_model model a.tik origin \"1 0 0\"\nend\n"
                "dead1:\nspawn script_model model b.tik origin \"2 0 0\"\nend\n"
                "dead2:\nspawn script_model model c.tik origin \"3 0 0\"\nend\n"
                "88mm_gun:\nspawn script_model model d.tik origin \"4 0 0\"\nend\n"
                "trig:\nspawn script_model model e.tik origin \"5 0 0\"\n"
                "runon:\nspawn script_model model f.tik origin \"6 0 0\"\nend\n"
                "mg42_hulls:\nspawn script_model model g.tik origin \"7 0 0\"\nthread dead1\nend\n"
                "wave1:\nspawn script_model model h.tik origin \"8 0 0\"\nend\n")
        ents = [{"kvd": {}}, {"kvd": {"classname": "trigger_multiple", "setthread": "trig"}}]
        ls = MV.LevelScript(lambda p: (text, "x") if p.endswith("t.scr") else (None, None), ents)
        ls.read("maps/t.scr")
        models = sorted(dict(E["kv"]).get("model") for E in ls.ents)
        self.assertEqual(models, ["a.tik", "d.tik", "e.tik", "f.tik", "h.tik"])

    def test_start_hide_and_fog(self):
        ls = self._read(
            "main:\nlevel waittill prespawn\n$world farplane 3500\n$world farplane_color (.62 .62 .61)\n"
            "$world farplane local.x\nthread prep\nlevel waittill spawn\nthread later\nend\n"
            "prep:\n$wavy hide\n$calm show\nwait 2\n$calm hide\nend\n"
            "later:\nwait 1\n$wavy show\nend\n"
            "event:\n$calm hide\nend\n", ["wavy", "calm"])
        self.assertEqual({k: v[0] for k, v in ls.prehide.items()}, {1: 1, 2: 0})
        out = ls.payload(3)
        self.assertEqual([h[0] for h in out["prehide"]], [1])
        self.assertEqual(out["prewld"]["farplane"][0], "3500")     # local.x isn't a value
        self.assertEqual(out["prewld"]["farplane_color"][0], ".62 .62 .61")


class hard_BspSave(hard_TempDirCase):
    def test_save_verifies_then_keeps_bak(self):
        out = self.p("m_mod.bsp")
        node = '{\n"classname" "info_pathnode"\n"origin" "8 8 8"\n}\n'
        MB.write_bsp_entities(hard_bsp_seed(), node, out)
        first = open(out, "rb").read()
        MB.write_bsp_entities(hard_bsp_seed(), node + node, out)
        self.assertEqual(open(out + ".bak", "rb").read(), first)
        self.assertEqual(len(MB.parse_entity_string(MB.bsp_entity_text(open(out, "rb").read()))), 4)

    def test_lumps_stay_in_header_order(self):
        """Inside a .pk3 the game can't seek back to a lump ("CM_LoadLump: Error seeking to
        lump."): a saved .bsp keeps its lumps in the header's order, the new entities in place."""
        out = self.p("m_order.bsp")
        node = '{\n"classname" "info_pathnode"\n"origin" "8 8 8"\n}\n'
        MB.write_bsp_entities(hard_bsp_seed(), node, out)
        d = open(out, "rb").read()
        self.assertTrue(MB.lumps_in_order(d))
        # a shuffled .bsp (entities and planes moved to the end) is put back in order, every lump kept
        src = bytearray(hard_bsp_seed())
        _v, lumps, _le = MB._bsp_header(bytes(src))
        for i in (14, 1):
            o, n = lumps[i]
            while len(src) % 4:
                src.append(0)
            struct.pack_into("<ii", src, 12 + 8 * i, len(src), n)
            src += bytes(src[o:o + n])
        src = bytes(src)
        self.assertFalse(MB.lumps_in_order(src))
        fixed = MB.canonical_layout(src)
        self.assertTrue(MB.lumps_in_order(fixed))
        _v, l1, _le = MB._bsp_header(src)
        _v, l2, _le = MB._bsp_header(fixed)
        for (a, n), (b, m) in zip(l1, l2):
            self.assertEqual(src[a:a + n], fixed[b:b + m])

    def test_failed_check_never_reaches_destination(self):
        """SIMULATED: the read-back check fails; the destination must not be created."""
        out = self.p("bad.bsp")
        with mock.patch.object(MB, "parse_entity_string", side_effect=[[], [], []]):
            with self.assertRaises(MB.BspError):
                MB.write_bsp_entities(hard_bsp_seed(), '{\n"classname" "info_pathnode"\n}\n', out)
        self.assertFalse(os.path.exists(out))
        self.assertEqual(os.listdir(self.d), [])


class hard_ChildBuilds(hard_TempDirCase):
    def test_map_build_end_to_end(self):
        """Build a real page from a synthetic .bsp with the real child process and env."""
        src = self.p("tiny.bsp")
        with open(src, "wb") as f:
            f.write(hard_bsp_seed())
        out = self.p("out")
        r = subprocess.run([sys.executable, os.path.join(BIN, APP_FILE), "--build-map", src,
                            "--outdir=" + out, "--no-open"],
                           capture_output=True, text=True, encoding="utf-8", env=MC.child_env())
        self.assertEqual(r.returncode, 0, r.stdout[-800:] + r.stderr[-800:])
        names = os.listdir(out)
        self.assertTrue(any(n.endswith(".html") for n in names), names)
        self.assertTrue(any(n.endswith(".map") for n in names), names)
        self.assertFalse(any(n.endswith(".tmp") for n in names), names)

    def test_non_ascii_name_builds(self):
        """Bug 5: a file name outside the Windows code page must not crash the build.
        SIMULATED Windows console: the child's stdout is forced to cp1252, which is what a
        Windows child gets when its output is piped. Old behaviour (no PYTHONIOENCODING)
        is run first to show the failure, then the launcher's env (MC.child_env)."""
        src = self.p("карта_地图.bsp")
        with open(src, "wb") as f:
            f.write(hard_bsp_seed())
        cmd = [sys.executable, os.path.join(BIN, APP_FILE), "--build-map", src,
               "--outdir=" + self.p("out2"), "--no-open"]
        old_env = dict(os.environ, PYTHONIOENCODING="cp1252")
        r_old = subprocess.run(cmd, capture_output=True, env=old_env)
        r_new = subprocess.run(cmd, capture_output=True, env=MC.child_env())
        self.assertNotEqual(r_old.returncode, 0, "expected the cp1252 child to fail on this name")
        self.assertEqual(r_new.returncode, 0, r_new.stderr[-800:])


class hard_OneFileProgram(unittest.TestCase):
    """What the single-file program has to get right about starting itself again."""

    def restart(self, window_class, staged=None):
        """SIMULATED: the window and the process start. Returns (command, finisher settings)."""
        window = mock.MagicMock()
        window._launcher_path.return_value = "program.py"
        window._launcher_args.return_value = window_class._launcher_args(None)
        settings = None
        with mock.patch.object(ML.subprocess, "Popen") as popen, mock.patch.object(ML.os, "_exit"), \
                mock.patch.object(ML.logging, "shutdown"):
            ML.App._restart_program(window, staged)
        command = popen.call_args[0][0]
        if staged:
            with open(command[2], encoding="utf-8") as fh:
                settings = json.load(fh)
        return command, settings

    def test_a_map_viewer_restart_asks_for_the_map_viewer(self):
        self.assertEqual(self.restart(MM.MapApp)[0][1:], ["program.py", "--map-viewer"])
        self.assertEqual(self.restart(ML.App)[0][1:], ["program.py"])
        self.assertEqual(self.restart(MM.MapApp, ["x"])[1]["args"], ["--map-viewer"])
        self.assertIn('[cfg["exe"], cfg["launcher"]] + cfg.get("args", [])', ML.UPDATE_FINISHER_SRC)

    def test_the_run_checks_log_beside_the_program(self):
        """mohaa_envcheck.py has its own copy of the logs folder rule."""
        import mohaa_envcheck as EC
        self.assertEqual(EC.logs_dir(), MC.logs_dir())


class hard_AnimEditorPosingAndFace(unittest.TestCase):
    """Animation Editor: undo / redo keys, Shift / Ctrl drags, snap to origin, the
    face track, eye look, blinks, .lip import, head turn and movement fields."""
    @classmethod
    def setUpClass(cls):
        import mohaa_view as V
        cls.V = V
        cls.js = V.editor_js()

    def test_page_code_parses(self):
        """The inlined code (with '</' escaped as on the page) is valid JavaScript."""
        if not shutil.which("node"):
            self.skipTest("node not installed")
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "ed.js")
            with open(f, "w", encoding="utf-8") as h:
                h.write(self.js)
            r = subprocess.run(["node", "--check", f], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[:600])

    def test_hooks_present(self):
        js = self.V.ANIM_EDITOR_JS
        for frag in ("k==='z'&&!e.shiftKey", "k==='y'||(k==='z'&&e.shiftKey)", "snapOrigin(e.shiftKey)",
                     "startDrag(m,e.shiftKey?'body':'part')", "function partOf(h)", "function keepWorldRot(i)",
                     "function applyLegSwing(G)", "fk:cloneFk(doc.fk)", "if(isMorphChan(n)&&(n in out))continue;",
                     "BAKE.amt[curAnim]", "function importLip(", "function headTurn(", "function setMove("):
            self.assertIn(frag, js)

    def test_shortcuts_listed(self):
        keys = {b[0] for col in self.V.VIEWER_KEYS["cols"] for r in col["rows"] for b in r.get("b", [])}
        for k in ("Ctrl+Z", "Ctrl+Y", "Shift+Drag", "Ctrl+Drag", "O", "Shift+O"):
            self.assertIn(k, keys)
        self.assertEqual(self.V.kx_check(self.V.VIEWER_KEYS), [])

    def test_lip_parse_and_face_curve(self):
        """parseLip reads the dialogue .lip layout (CRLF, '$' names); faceInterp draws a
        shape's own keys in straight lines and holds them at the ends."""
        if not shutil.which("node"):
            self.skipTest("node not installed")
        import re
        js = self.V.ANIM_EDITOR_JS
        def fn(name):
            m = re.search(r"\nfunction " + name + r"\(.*?\n(?=function |const |\$\(|//|for\()", js, re.S)
            self.assertIsNotNone(m, name)
            return m.group(0)
        prog = (fn("parseLip") + fn("faceV") + fn("faceInterp") +
                "let doc={frames:[{},{},{},{},{}],fk:{}};\n"
                "const P=parseLip('<Num channels> 2\\r\\n<Num samples> 3\\r\\n<Channel> EYES_up_$\\r\\n0\\r\\n50\\r\\n100\\r\\n"
                "<Channel> EYE_blink\\r\\n0\\r\\n0\\r\\n100\\r\\n');\n"
                "for(const r of doc.frames)r.S=[0,0,0,0];doc.frames[1].S=[40,0,0,0];doc.frames[3].S=[80,0,0,0];doc.fk.S=new Set([1,3]);\n"
                "faceInterp('S');console.log(JSON.stringify([P.samples,P.channels.map(c=>[c.name,c.v]),doc.frames.map(r=>r.S[0])]));")
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "t.js")
            with open(f, "w", encoding="utf-8") as h:
                h.write(prog)
            r = subprocess.run(["node", f], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:600])
        out = json.loads(r.stdout)
        self.assertEqual(out[0], 3)
        self.assertEqual(out[1], [["EYES_up_$", [0, 50, 100]], ["EYE_blink", [0, 0, 100]]])
        self.assertEqual(out[2], [40, 40, 60, 80, 80])


class hard_MapEditorUndoAndCopyTurn(unittest.TestCase):
    """Ctrl+Z for every step, DEL rows restored from their tag, Undo selecting again,
    Alt+R turning a copy that follows the mouse."""
    def test_fragments(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function ctrlUndo()", "if(combo==='ctrl+z'){ctrlUndo();", "o.seq=++ACT_SEQ",
                     "function modRestoreRow(i)", "function modTurn(dy)", "function modUsesAngle(m)", "if(kl==='c'){modCopySel();", "window.__edDrawPlane&&window.__edDrawPlane()", "function ladEye(pos,yaw,pitch)", "function ladViewScan(L,dir)", "function ladViewAdvice(L,dir,P)", "ladder:lf<1&&lf<wf", "function brushCont(ent,bn,faces)", "const c=brushCont(p.ent,p.bn,faces);", "function patchCont(d)", "for(const up of[4,16,32,56,80])", "function modCopyEnts()", "$('bModDup').onclick=()=>modCopyEnts();", "function ctrlRedo()", "function redoHide()", "function modNothingMsg(d)", "combo==='ctrl+y'", "const info=modUsesAngle(x)", "id=\"bModTurn\"", "kl==='q'){modTurn(", "e.target.closest('.mdel')", "function modDelNote()"):
            self.assertIn(frag, page)
        for frag in ("C_NEWBR=1<<26, C_NEWENT=1<<27", "const LOOK_NEW={game:0,edit:0};", "hiddenMask=GAME_LOOK|LOOK_NEW.game",
                     "function modNewHid(m)", "lookNew:LOOK_NEW"):
            self.assertIn(frag, page)
        self.assertIn("!(hiddenMask&C_NEWBR)&&", ed)
        for frag in ("s.esel=[...SEL]", "function edCarryTurn(dy)", "edCarryTurn(e.shiftKey?-90:90)", "function edCarryYaw(dy)", "function edEditRow()", "window.__edDrawPlane=()=>", "on('bEdDel',", "e.key!=='Delete'||!e.altKey", "modTurn=function(dy)", "C.yaw&&/^angle$/i"):
            self.assertIn(frag, ed)

    def test_shortcuts(self):
        import mohaa_map_view as M, mohaa_view as V
        tabs = [v for n, v in vars(APP_MAP).items()                   # the Map Viewer part's tables
                if n.lstrip("_").lower().startswith("mapv_") and isinstance(v, dict) and "cols" in v]
        self.assertTrue(tabs)
        for t in tabs:
            self.assertEqual(V.kx_check(t), [])


class hard_MapSimulateAiActor(unittest.TestCase):
    """SIMULATE on an ai_ actor: the Model Viewer's animation player, posed in place, the
    entity's own model hidden between frames, and actors Modify added."""
    def test_fragments(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        for frag in ('id="simAi"', 'id="aiAnimBtn"', 'id="bAiPlay"', 'id="bAiLoop"', 'id="bAiReset"', 'id="aiScrub"',
                     'id="aiSpeed" min="2" max="60" value="20"', "function aiFocus()", "return{key:'Am'+m.id,hk:'m'+m.id",
                     "function aiTikOk(p)", "function aiSyncHide()", "gl.bindVertexArray(null);",
                     "const aiHidCh=aiSyncHide();", "function aiPlace(f){return f.o.slice();}",
                     "entShown(ei)&&!aiHid(ei)", "if(!modDrawn(i)||aiHidM(m))return;", "if(c.ai)return aiTick(now,c);",
                     "window.MOHAA_SIMACT_CAT=function(k,cat)", "window.MOHAA_SIMACT_CLIP=function(k,i,rec)",
                     "'mohaa-sim-actor-cat\\n'", "'mohaa-sim-actor-clip\\n'", "if(af)aiPanel(af);"):
            self.assertIn(frag, page)
        # posed where he stands: no drop to the floor
        i = page.index("function aiPlace(f)")
        self.assertNotIn("pgDrop", page[i:i + 200])

    def test_launcher(self):
        src = program_source()
        for frag in ('elif m.startswith("mohaa-sim-actor-cat\\n"):', 'elif m.startswith("mohaa-sim-actor-clip\\n"):',
                     "def _sim_actor_cat(self, body):", "def _sim_actor_clip(self, body):",
                     "if not (0 <= i < len(anims)):", 'rec.pop("dl", None)', '"cat": cat, "clips": {}'):
            self.assertIn(frag, src)

    def test_catalog_compact(self):
        import mohaa_map_actor as MA
        cat = {"anims": [{"n": "idle", "s": "models/human/a/idle.skc"}, {"n": "sleep_lowerbunk", "s": "x.skc"}],
               "nodes": [{"n": "all", "a": [0, 1], "k": [1], "c": 2}, {"n": "bunk", "a": [1], "k": [], "c": 1}],
               "root": 0}
        out = MA.catalog_compact(cat)
        self.assertEqual(out["a"], [["idle", "models/human/a/idle.skc"], ["sleep_lowerbunk", "x.skc"]])
        self.assertEqual(out["n"][1], ["bunk", [1], [], 1])
        self.assertEqual(out["r"], 0)
        self.assertEqual(MA.catalog_compact({"anims": [], "nodes": [], "root": 9})["r"], 0)
        flat = MA.catalog_compact({"anims": [{"n": "a"}, {"n": "b"}]})
        self.assertEqual(flat["n"], [["animations", [0, 1], [], 2]])
        self.assertEqual(MA.catalog_compact(None), {"a": [], "n": [["animations", [], [], 0]], "r": 0})


class hard_MapRoutesWorkedOutHere(unittest.TestCase):
    """Alt+I works the AI routes out in the page even where the map has a .pth, Alt+Shift+I
    goes back to the .pth's, and the Map Editor's brush changes rework them."""
    def test_fragments(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function paUsePth(){return pathsOk()&&!PA_OWN;}", "function paRework()", "function paToggle()", "function paCancel()",
                     "function paGeoChanged()", "kl==='i'){if(e.shiftKey)paRework();else paToggle();",
                     "if(paUsePth()){const P=D.paths;return{n:P.n", "if(PA_JOB||PA_GEN||paUsePth())return;",
                     "if(!paUsePth()&&!PA_GEN){", "if(PA_GEN.ms>2500)", "Alt+Shift+I: work the viewer's out again.",
                     "function pgCreateJob(org,flags,prog,done)", "function pgCreateInit(org,flags,only)", "if(paCancel())return;", "function escJobs(){return paCancel()||jobStop();}",
                     "'mohaa-paths-save\\n'", "'mohaa-paths-load\\n'", "window.MOHAA_VIEWER_PATHS=function(d,file)", "if(d.fp!==paFp())",
                     "setTimeout(paLoadAsk,700);"):
            self.assertIn(frag, page)
        self.assertIn("try{paDirty();paGeoChanged();}catch(_e){}", ed)
        src = program_source()
        for frag in ('elif m.startswith("mohaa-paths-save\\n"):', 'elif m.startswith("mohaa-paths-load\\n"):',
                     "def _paths_file(self, info):", '"%s_%s_viewer.pth.json"'):
            self.assertIn(frag, src)
        # Ctrl+I stays the rain filter
        self.assertIn("'ctrl+i':C_RAIN", page)


class hard_MapEditorTerrainCellsAndPicking(unittest.TestCase):
    """Shift+click picking in more Editor tools, Esc after a panel control, filling a
    terrain cell's holes, and new terrain cells in empty squares."""
    def test_fragments(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        self.assertIn("a.blur();e.preventDefault();if(txt)return;}", page)
        for frag in ("function edShiftPick(x,y,e,terr,down)", "else if(e.shiftKey)took=edTerrPick(x,y);", "function edTexToggle(q,whole)", "const edTerrWhole=e=>edCtrl(e);", "took=edShiftPick(x,y,e,false,(a,b,ev)=>edGrabDown(",
                     "/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(a.tagName))a.blur();", "function terrSolve(known,unk,z0,budget)",
                     "function terrFillCell(T,ci,cj,reshape,known)", "function edTerrFillHolesSel()", "function edTerrFillGaps()",
                     "function edTerrFillDown(x,y)", "function edTerrAddCells(spots,z0,what)", "function terrTexLine(c,x,y)",
                     "['fill','fill holes in cells']", "ED.terr==='fill'?edTerrFillDown(x,y)", "on('bEdTHoles',edTerrFillHolesSel);on('bEdTGaps',edTerrFillGaps);",
                     "if(whole){T.pi=q.pi;nf=terrFillCell(", "if(whole&&!ED.drop)for(let j=j0;j<j1;j++)",
                     "function edNewHidNote()", "flash(what);edNewHidNote();}"):
            self.assertIn(frag, ed)

    def test_solver(self):
        """A slope through a gap comes out exact; a bowl within a hundredth."""
        import json, shutil, subprocess, tempfile
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        i = ed.index("function terrSolve("); j = ed.index("{", i); d = 0
        for k in range(j, len(ed)):
            d += {"{": 1, "}": -1}.get(ed[k], 0)
            if d == 0: break
        js = ("const TER_STEP=64;" + ed[i:k + 1] + r"""
const out={};
for(const[name,f]of[['slope',(x,y)=>0.1*x-0.05*y+40],['bowl',(x,y)=>((x-3000)**2+(y-3000)**2)/40000]]){
  const known=new Map(),unk=new Set(),hole=(a,b)=>a>=5&&a<=6&&b>=5&&b<=6;
  for(let cy=0;cy<12;cy++)for(let cx=0;cx<12;cx++){if(hole(cx,cy))continue;
    for(let j=0;j<9;j++)for(let i=0;i<9;i++){const x=cx*512+i*64,y=cy*512+j*64;known.set(x+','+y,f(x,y));}}
  for(let cy=5;cy<=6;cy++)for(let cx=5;cx<=6;cx++)for(let j=0;j<9;j++)for(let i=0;i<9;i++){const x=cx*512+i*64,y=cy*512+j*64;if(!known.has(x+','+y))unk.add(x+','+y);}
  const Z=terrSolve(known,unk,0);let w=0;for(const[k,z]of Z){const[x,y]=k.split(',').map(Number);w=Math.max(w,Math.abs(z-f(x,y)));}
  out[name]=[unk.size,w];}
console.log(JSON.stringify(out));""")
        with tempfile.TemporaryDirectory() as td:
            p = os.path.join(td, "solve.js")
            with open(p, "w", encoding="utf-8") as f: f.write(js)
            out = json.loads(subprocess.run([node, p], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out["slope"][0], 225)
        self.assertLess(out["slope"][1], 0.01)
        self.assertLess(out["bowl"][1], 0.05)


class hard_MapEditorTerrainNewBlock(unittest.TestCase):
    """Draw a new block: lattice-snapped cells, Shift for height, a triangle preview, solved joins."""
    def test_fragments(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edTerrNewDown(x,y,e)", "function edTerrLatAt(p,cells)", "Z=heights(B,40)", "const Z=heights(B,2500)",
                     "EDDRAG.kind==='tnew'&&!e.repeat)EDDRAG.key(true)", "function edTerrCell(org,hs,tl)", "txt+=edTerrCellText(C.T,nb0+n);n++;",
                     "if(ED.tool==='terrain'&&ED.terr!=='new'&&ED.terr!=='paint'&&e.target===glcv)",
                     "function terrSolve(known,unk,z0,budget)", "function edTerrReach(t,C,whole)", "function edTerrReachLines(A,t,reach,lift,sides)", "function edTerrGroup(pi)", "function edDropHtml()", "function edTerrUnstreak(c,pi,pj)", "on('bTxStreak',edTerrFixStreaks);", "function edTerrLayTaken(c,tx,org,base)", "if(!edTerrLayTaken(tl,tex,org,B.org))", "(ED.tool==='terrain'?edDropHtml():'')", "function edTerrShape(group,parts,fn,what)", "if(!many)edSelectHit(h);", "function edTerrTexOp(c,op,pi,pj)", "if(ED.hideTerrNew){", "on('bEdTHideNew',", "function edTerrPreview(", "if(edTerr()){const tp=edTerr(),T=edTerrData(tp)", "function edTerrFillGaps()", "function edTerrAddCells(spots,z0,what)"):
            self.assertIn(frag, ed)


class hard_MapEditorTerrainHolesAndFill(unittest.TestCase):
    """Holes picked through every triangle, whole cells filled together, Join edges reporting."""
    def test_fragments(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edTerrRayAll(x,y,onlyPi)", "function edTerrHolesDown(x,y)", "if(ED.terr==='holes')return edTerrHolesDown(x,y);",
                     "function edTerrFillCellsJoint(cells,reshape,what)", "function edTerrHoleLines(L,t,col,ci,cj)", "onEdge(t,i,j)&&S.has(key(t,i,j))",
                     "['fill','fill holes in cells']", "edges already meet the neighbouring blocks", "id=\"edTfShape\""):
            self.assertIn(frag, ed)
        self.assertNotIn("function edTerrFillDown(x,y){\n  const h=edHit(x,y);const z=h&&h.point", ed)


class hard_MapEditorTerrainTiling(unittest.TestCase):
    """Terrain tilings carry the texture size and the block's origin; new blocks the image's width."""
    def test_fragments(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edTerrTileApply(c,tile,org,tx)", "tw:c.tw||0,org:t.org.slice()", "if(tt)edTerrTileApply(c,dt,T.org,tx);",
                     "for(const c of T.cl){c[0]=tx;edTerrTileApply(c,tile,T.org,tx);}", "edField('edTlW'", "String(edTexSize(tex)[0])"):
            self.assertIn(frag, ed)
        self.assertNotIn("'0.00','256','1','1'", ed)


class hard_MapEditorMoreShapes(unittest.TestCase):
    """Draw brush's added shapes: built from corners as convex hulls, several-brush shapes in
    one step, per-shape settings, Tab to turn."""
    def test_fragments(self):
        import re
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edLoc(mn,mx,ax,opt)", "function edHullB(F,pts,tex)", "function edShapeMore(mn,mx,ax,opt,tex)",
                     "function edAddBrushes(ei,list,what)", "const ED_SP={", "function spv(id)", "function edShapeSelHtml()",
                     "function edShapeOpen()", "edShapeParamsBind(el);", "edAddBrushes(ent,f.brushes,",
                     "e.key==='Tab'&&EDDRAG&&EDDRAG.kind==='draw'&&edTurns()", "return edShapeMore(mn,mx,ax,opt,tex);",
                     "function edShapeAdded(F,tex,net)", "function edShapeRows(q)", "function edShapeRemake()", "['rise','rises along'", "mohaa_recent_shapes", "edShapeUsed(ED.shape)"):
            self.assertIn(frag, ed)
        ids = re.findall(r"^  \['([a-z0-9]+)','", ed[ed.index("const ED_SHAPES=["):ed.index("const ED_SIDED=")], re.M)
        for sh in ("frustum", "bipyramid", "spike", "bevel", "ramp3", "cornerout", "cornerin", "stairs", "spiral", "gable", "hip",
                   "gambrel", "mansard", "arch", "window", "ring", "lwall", "twall", "xwall", "torus", "vault", "bevelp", "trench", "scurve", "tarp",
                   "chamfer", "capsule", "twisted", "pipe", "btorus", "star", "curvramp", "sawtooth", "curvstairs", "pyrstairs",
                   "shed", "spire", "dormer", "sawroof", "uwall", "nroom", "porthole", "garch", "pillar", "ibeam", "buttress",
                   "crenel", "cornice", "mound", "crater", "tgrid", "funnel", "corner3", "endcap", "spiralpatch"):
            self.assertIn(sh, ids)
            self.assertIn("sh==='" + sh + "'", ed)


class hard_MapShowNotesNameWhat(unittest.TestCase):
    """Notes about what a Show button hides are plain lines naming the entity and brush."""
    def test_fragments(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function whoEnts(eis,max)", "function whoPrims(pis,max)", "still=' - but ('+whoEnts(L)+') '+fb", "  flash((step.all?'Undo Show all: '"):
            self.assertIn(frag, page)
        self.assertIn("setTimeout(()=>flash(n+' saved brush'", ed)
        self.assertNotIn("flashWarn(n+' saved brush'", ed)
        self.assertIn("what you just changed ('+whoPrims([...EDNEW])+')", ed)


class hard_MapEditorBrushRows(unittest.TestCase):
    """Split, top / base narrower or wider, and mirror, on every selected brush."""
    def test_fragments(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edSelBrushPis()", "function edBrushRun(fn,what)", "function edCutAxis(faces,k,v)", "function edSplitFaces(faces,axes)",
                     "function edTaperFaces(faces,top,grow)", "function edMirrorFaces(faces,k,m,lock)", "const edCornerSnap=",
                     "if(['select','resize','clip','move'].indexOf(ED.tool)>=0)h+=edBrushToolsHtml();", "edShapeParamsBind(el);edBrushToolsBind();",
                     "!pr.d.faces.every(f=>/(^|\\/)common\\/origin$/i.test(f.tex))"):
            self.assertIn(frag, ed)


hard_CASES = (hard_OneFileProgram, hard_AtomicWrites, hard_Settings, hard_Logging, hard_PillowGuard, hard_LauncherPieces, hard_Updater, hard_UpdaterGit, hard_ShaderTexMods, hard_WaterAndScriptStart, hard_BspSave, hard_ChildBuilds, hard_AnimEditorPosingAndFace, hard_MapEditorUndoAndCopyTurn, hard_MapSimulateAiActor, hard_MapRoutesWorkedOutHere, hard_MapEditorTerrainCellsAndPicking, hard_MapEditorTerrainNewBlock, hard_MapEditorTerrainHolesAndFill, hard_MapEditorTerrainTiling, hard_MapEditorMoreShapes, hard_MapShowNotesNameWhat, hard_MapEditorBrushRows,)


# ============================================================================
#  [08] MAP ACTOR TESTS
# ============================================================================


#  Tests for SIMULATE's actors on path nodes (bin/mohaa_map_actor.py), stdlib unittest.
#
#  Run from the project folder:   python tests/test_map_actor.py
#
#  Two groups:
#    * always run: the flag -> role rules, the weapon-hand commands, the clip-name resolver (against a catalogue made
#      up like the real one), the path checks the launcher applies to the page's requests,
#      and the .tik readers (human / weapon lists);
#    * run only when MOHAA_GAMEFOLDER names a folder of the game's files (models/, anim/ ...:
#      an extracted pak, or the game's main folder): the real catalogue of a human and
#      every weapon group, a human built with its skin weights, and one animation solved
#      against its skeleton, checked against the Model Viewer's own pose. Skipped otherwise.


actor_GAME = os.environ.get("MOHAA_GAMEFOLDER", "")


def actor_fake_names(groups=("rifle", "mp40")):
    """A catalogue's {name: entry} with the clips a weapon group usually has."""
    base = ["stand_alert01", "stand_alert_legs", "wall_alert_left", "wall_left_shoot_intro", "wall_left_shoot",
            "wall_left_shoot_outro", "wall_alert_right", "wall_right_shoot_intro", "wall_right_shoot",
            "wall_right_shoot_outro", "crate_standtocrouch", "crate_alert", "crate_crouchtostand", "crate_shoot",
            "aim", "shoot", "crouch_alert"]
    out = {}
    for g in groups:
        for b in base:
            out["%s_%s" % (g, b)] = {"n": "%s_%s" % (g, b), "s": "models/human/animation/%s_%s.skc" % (g, b)}
    return out


class actor_FlagRoles(unittest.TestCase):
    def role(self, sf):
        return MA.flags_role(sf)[0]

    def test_no_flags_is_idle_only(self):
        self.assertIsNone(self.role(0))
        self.assertIsNone(self.role(1))                    # DONT_LINK alone

    def test_single_flags(self):
        self.assertEqual(self.role(16), "left")
        self.assertEqual(self.role(32), "right")
        self.assertEqual(self.role(128), "crate")
        self.assertEqual(self.role(64), "sniper")
        self.assertEqual(self.role(2), "duck")

    def test_dont_link_does_not_change_the_role(self):
        self.assertEqual(self.role(16 | 1), "left")

    def test_cover_and_concealment_have_no_animation(self):
        for sf in (4, 8):
            role, note = MA.flags_role(sf)
            self.assertIsNone(role)
            self.assertIn("only stands", note)

    def test_black_nodes_keep_the_role_the_game_still_plays(self):
        """IsValidPathnode only colours the node: GetSpecialAttack still picks the corners, then CRATE."""
        self.assertEqual(self.role(2 | 128), "crate")      # DUCK + CRATE: DUCK is ignored
        self.assertEqual(self.role(16 | 32), "left")
        self.assertEqual(self.role(16 | 128), "left")
        self.assertEqual(self.role(32 | 128), "right")
        self.assertEqual(self.role(2 | 16), "left")
        self.assertIn("can't combine", MA.flags_role(2 | 128)[1])

    def test_black_node_still_plays_duck(self):
        self.assertEqual(self.role(2 | 4 | 8), "duck")     # duck + concealment is black

    def test_cover_with_concealment_has_nothing_to_play(self):
        self.assertIsNone(self.role(4 | 8))

    def test_combinations_the_ai_allows(self):
        self.assertEqual(self.role(16 | 4), "left")        # corner + cover
        self.assertEqual(self.role(128 | 4), "crate")      # crate + cover (crate + concealment is refused)
        self.assertEqual(self.role(2 | 4), "duck")         # duck + cover

    def test_matches_the_pages_nodeFlagsBad(self):
        """The page's own copy of IsValidPathnode (nodeFlagsBad) and this one agree on every combination."""
        def page_bad(sf):
            v = sf & 0xfe
            return bool(((v & 2) and (v & ~0x06)) or ((v & 8) and (v & ~0x8a)) or ((v & 16) and (v & ~0x14))
                        or ((v & 32) and (v & ~0x24)) or ((v & 64) and (v & ~0x40)) or ((v & 128) and (v & ~0x84)))
        for sf in range(256):
            note = MA.flags_role(sf)[1]
            self.assertEqual("can't combine" in note, page_bad(sf), sf)


class actor_ClipNames(unittest.TestCase):
    def test_exact_then_01_then_numbered(self):
        names = {"mp40_crate_shoot01": {"n": "a"}, "bar_wall_shoot_left03": {"n": "b"}, "bar_wall_shoot_left02": {"n": "c"},
                 "rifle_crate_shoot": {"n": "d"}, "rifle_crate_shoot01": {"n": "e"}}
        self.assertEqual(MA.resolve_clip(names, "mp40", "crate_shoot")[0], "mp40_crate_shoot01")
        self.assertEqual(MA.resolve_clip(names, "bar", "wall_shoot_left")[0], "bar_wall_shoot_left02")
        self.assertEqual(MA.resolve_clip(names, "rifle", "crate_shoot")[0], "rifle_crate_shoot")
        self.assertEqual(MA.resolve_clip(names, "pistol", "crate_shoot"), (None, None))

    def test_a_numbered_name_is_not_a_longer_name(self):
        self.assertEqual(MA.resolve_clip({"rifle_aim_up": {}}, "rifle", "aim"), (None, None))

    def test_corner_left_plays_the_scripts_order(self):
        steps, why = MA.plan_role(actor_fake_names(), "rifle", "left")
        self.assertEqual(why, "")
        self.assertEqual([s[0] for s in steps], ["rifle_wall_alert_left", "rifle_wall_left_shoot_intro",
                                                 "rifle_wall_left_shoot", "rifle_wall_left_shoot_outro"])

    def test_crate_plays_overattack_scrs_order(self):
        steps, _ = MA.plan_role(actor_fake_names(), "mp40", "crate")
        self.assertEqual([s[0] for s in steps], ["mp40_crate_standtocrouch", "mp40_crate_alert",
                                                 "mp40_crate_crouchtostand", "mp40_crate_shoot",
                                                 "mp40_crate_standtocrouch"])

    def test_idle_has_legs_from_stand_alert_legs(self):
        steps, _ = MA.plan_role(actor_fake_names(), "rifle", "idle")
        self.assertEqual(steps[0][0], "rifle_stand_alert01")
        self.assertEqual(steps[0][2], "stand_alert_legs")

    def test_a_group_without_the_key_clip_cannot_play(self):
        names = actor_fake_names(("bazooka",))
        for k in [k for k in names if "wall" in k or "crate" in k]:
            del names[k]
        steps, why = MA.plan_role(names, "bazooka", "left")
        self.assertEqual(steps, [])
        self.assertIn("bazooka_wall_left_shoot", why)
        self.assertNotEqual(MA.roles_available(names, "bazooka")["left"], "")
        self.assertEqual(MA.roles_available(names, "bazooka")["sniper"], "")

    def test_an_optional_step_may_be_missing(self):
        names = actor_fake_names()
        del names["rifle_wall_left_shoot_intro"]
        steps, why = MA.plan_role(names, "rifle", "left")
        self.assertEqual(why, "")
        self.assertNotIn("rifle_wall_left_shoot_intro", [s[0] for s in steps])

    def test_unknown_role_is_refused(self):
        with self.assertRaises(ValueError):
            MA.plan_role(actor_fake_names(), "rifle", "../x")


class actor_LadderClips(unittest.TestCase):
    """SIMULATE on a func_ladder: the human's ladder clips (the player's aliases' .skc files)."""
    def test_every_climbing_clip_is_needed_the_run_is_not(self):
        names = {n: {"n": n} for n in MA.LADDER_CLIPS}
        steps, why = MA.plan_ladder(names)
        self.assertEqual(why, "")
        self.assertEqual([s[0] for s in steps], list(MA.LADDER_CLIPS))
        del names["unarmed_run_forward"]
        steps, why = MA.plan_ladder(names)
        self.assertEqual(why, "")
        self.assertNotIn("unarmed_run_forward", [s[0] for s in steps])
        del names["ladder_up_getoff"]
        steps, why = MA.plan_ladder(names)
        self.assertEqual(steps, [])
        self.assertIn("ladder_up_getoff", why)


class actor_HandEvents(unittest.TestCase):
    """The weapon changes hands in some clips' server commands (the right corner's)."""

    def test_entry_numbers_and_last(self):
        block = ("entry\tweaponcommand mainhand attachtohand mainhand\n10\tweaponcommand mainhand attachtohand offhand\n"
                 "last\tweaponcommand mainhand attachtohand mainhand\n2\tfire\n")
        self.assertEqual(MA.hand_events(block), [[0, 0], [10, 1], [-1, 0]])

    def test_the_right_corner_holds_the_weapon_in_the_other_hand(self):
        self.assertEqual(MA.hand_events("entry\tweaponcommand mainhand attachtohand offhand\n2\tfire"), [[0, 1]])
        self.assertEqual(MA.hand_events("first weaponcommand mainhand attachtohand offhand"), [[0, 1]])
        self.assertEqual(MA.hand_events("exit\tweaponcommand mainhand attachtohand offhand"), [[-1, 1]])

    def test_other_commands_and_junk_are_ignored(self):
        for b in (None, "", "0 fire", "entry weaponcommand mainhand fire", "bogus weaponcommand mainhand attachtohand offhand",
                  "99999 weaponcommand mainhand attachtohand offhand", "// 3 weaponcommand mainhand attachtohand offhand"):
            self.assertEqual(MA.hand_events(b), [], b)


class actor_Requests(unittest.TestCase):
    def test_check_model_vpath_takes_any_tik_under_models(self):
        self.assertEqual(MA.check_model_vpath(" Models\\StatWeapons\\20mmflak.TIK "), "models/statweapons/20mmflak.tik")
        self.assertEqual(MA.check_model_vpath("models/human/german_x.tik"), "models/human/german_x.tik")
        for bad in ("textures/x.tik", "models/x.skd", "models/../x.tik", "models/a\x00b.tik", "models/" + "a" * 300 + ".tik", 5):
            with self.assertRaises(ValueError, msg=repr(bad)):
                MA.check_model_vpath(bad)

    def test_turret_settings_read_from_a_gun_tik(self):
        import mohaa_map_view as MMV
        txt = "\n".join([
            "init", "{", "\tserver", "\t{", "\t\tclassname VehicleTurretGun", "\t\tturnspeed\t38",
            "\t\tpitchcaps\t\"-30 15 0\"", "\t\t//maxyawoffset 99", "\t\tweapongroup mg42", "\t}", "}"])
        self.assertEqual(MMV._turret_settings(txt), {"turn": 38.0, "pc": [-30.0, 15.0], "wg": "mg42"})
        self.assertEqual(MMV._turret_settings("init\n{\n}\n"), {})

    def test_is_human_vpath_is_a_tik_straight_under_models_human(self):
        self.assertTrue(MA.is_human_vpath("models/human/german_x.tik"))
        self.assertFalse(MA.is_human_vpath("models/human/sub/x.tik"))
        self.assertFalse(MA.is_human_vpath("models/statweapons/20mmflak.tik"))

    def test_check_vpath_accepts_only_a_tik_directly_in_the_folder(self):
        self.assertEqual(MA.check_vpath(" Models\\Human\\German_X.TIK ", MA.HUMAN_DIR), "models/human/german_x.tik")
        for bad in ("models/human/../x.tik", "models/human/animation/x.tik", "models/weapons/mp40.tik",
                    "models/human/x.skd", "models/human/x\n.tik", "", None, 5, "models/human/" + "a" * 300 + ".tik"):
            with self.assertRaises(ValueError, msg=repr(bad)):
                MA.check_vpath(bad, MA.HUMAN_DIR)
        with self.assertRaises(ValueError):
            MA.check_vpath("models/human/x.tik", MA.WEAPON_DIR)

    def test_tik_readers(self):
        self.assertTrue(MA.is_actor_tik("init\n{\n\tserver\n\t{\n\t\tclassname Actor\n\t}\n}"))
        self.assertFalse(MA.is_actor_tik("//classname Actor\nsetup\n{\n}"))
        self.assertFalse(MA.is_actor_tik("classname Weapon"))
        self.assertEqual(MA.weapon_group("classname\tWeapon\nweapongroup rifle //TODO: shotgun group\n"), "rifle")
        self.assertIsNone(MA.weapon_group("weapongroup rifle"))                    # not a Weapon
        self.assertIsNone(MA.weapon_group("classname Weapon\nammotype x"))         # no group (grenade)
        self.assertEqual(MA.weapon_name('classname Weapon\nname "StG 44"\n'), "StG 44")
        with self.assertRaises(ValueError):
            MA.is_actor_tik(b"bytes")

    def test_list_models_reads_only_the_two_folders(self):
        files = {
            "models/human/a.tik": b"classname Actor", "models/human/b.tik": b"setup\n{\n}",
            "models/human/animation/c.tik": b"classname Actor",
            "models/weapons/w.tik": b"classname Weapon\nweapongroup mp40", "models/weapons/g.tik": b"classname Weapon",
            "models/weapons/x.skd": b"weapongroup rifle", "models/other/o.tik": b"classname Actor"}

        class V:
            def names(self):
                return files.keys()

            def read(self, n):
                return files.get(n)
        humans, weapons = MA.list_models(V())
        self.assertEqual(humans, ["models/human/a.tik"])
        self.assertEqual(weapons, [["models/weapons/w.tik", "mp40"]])


@unittest.skipUnless(actor_GAME and os.path.isdir(actor_GAME), "set MOHAA_GAMEFOLDER to a folder of the game's files")
class actor_RealData(unittest.TestCase):
    """Against the game's own files (see the module docstring)."""

    @classmethod
    def setUpClass(cls):
        import mohaa_textures as MTX
        import mohaa_view as MV
        import mohaa_map_view as MMV
        cls.MTX, cls.MV, cls.MMV = MTX, MV, MMV

        class Dir(MTX.Vfs):
            """A Vfs over a folder instead of .pk3 files (the builders only read through it)."""
            def __init__(self, root):
                super().__init__([])
                for dp, _dn, fn in os.walk(root):
                    for f in fn:
                        full = os.path.join(dp, f)
                        self.index[os.path.relpath(full, root).replace("\\", "/").lower()] = (None, full)

            def read(self, p):
                e = self.index.get(self._k(p))
                if not e:
                    return None
                with open(e[1], "rb") as fh:
                    return fh.read()
        cls.vfs = Dir(actor_GAME)
        cls.hum = "models/human/german_wehrmact_soldier.tik"
        if not cls.vfs.exists(cls.hum):
            raise unittest.SkipTest("%s is not in the game folder" % cls.hum)

    def test_lists_and_roles(self):
        humans, weapons = MA.list_models(self.vfs)
        self.assertIn(self.hum, humans)
        groups = {g for _p, g in weapons}
        self.assertTrue({"rifle", "mp40", "pistol"} <= groups)
        self.assertFalse([p for p, _g in weapons if "grenade" in p or "granate" in p or "static_" in p])
        raw = self.vfs.read(self.hum).decode("latin-1")
        names = MA.catalog_names(self.MTX.build_anim_catalog(raw, self.vfs, self.hum))
        for g in ("rifle", "mp40", "pistol", "bar", "thompson", "mp44"):
            self.assertEqual(MA.roles_available(names, g)["left"], "", g)
            self.assertEqual(MA.roles_available(names, g)["crate"], "", g)
        self.assertNotEqual(MA.roles_available(names, "bazooka")["left"], "")

    def test_skin_and_a_solved_clip_match_the_viewers_pose(self):
        """The skin weights reproduce ModelBuilder's own mesh, and a solved clip frame
        skinned from them equals compute_world's pose of the same .skc frame."""
        class T:
            def __init__(self):
                self.entries = []

            def add(self, name, model=False):
                self.entries.append({"n": name, "f": 0})
                return len(self.entries) - 1
        blobs = self.MMV.Blobs()
        mb = self.MMV.ModelBuilder(self.vfs, T(), blobs, say=lambda *a: None)
        mb.skin_wanted = True
        mi = mb.get(self.hum)
        self.assertGreaterEqual(mi, 0, mb.failed)
        m, sk = mb.models[mi], mb.models[mi]["sk"]
        chunks = b"".join(blobs.chunks)

        def blob(i):
            o, n = blobs.table[i]
            return chunks[o:o + n]
        wc = list(blob(sk["wc"]))
        wb = struct.unpack("<%dI" % (len(blob(sk["wb"])) // 4), blob(sk["wb"]))
        self.assertEqual(len(wc), m["nv"])
        self.assertEqual(sum(wc), len(wb))
        self.assertIn(MA.ACTOR_TAG, sk["bn"])
        raw = self.vfs.read(self.hum).decode("latin-1")
        names = MA.catalog_names(self.MTX.build_anim_catalog(raw, self.vfs, self.hum))
        bones = mb.skins[self.hum]["skd"]["bones"]
        steps, why = MA.plan_role(names, "rifle", "crate")
        self.assertEqual(why, "")
        nm, ent, _legs = steps[-1]
        rec = MA.solve_clip(self.vfs, bones, nm, ent, None)
        self.assertEqual(rec["name"], nm)
        self.assertGreater(len(rec["frames"]), 1)
        self.assertIn(MA.ACTOR_TAG_OFF, sk["bn"])
        right = MA.plan_role(names, "rifle", "right")[0]
        shoot = next(s for s in right if s[0] == "rifle_wall_right_shoot")
        self.assertEqual(MA.solve_clip(self.vfs, bones, shoot[0], shoot[1], None)["hand"][0], [0, 1])
        with self.assertRaises(ValueError):
            MA.solve_clip(self.vfs, bones, "nope", {"s": "models/human/animation/none.skc"}, None)


actor_CASES = (actor_FlagRoles, actor_ClipNames, actor_LadderClips, actor_HandEvents, actor_Requests, actor_RealData,)


# ============================================================================
#  [09] MAP EDITOR TESTS
# ============================================================================


#  Tests for the Map Viewer's map editor (Edit map): bin/mohaa_map_edit.py (New map's starter room and
#  its check), the editor's code dormant in every map page and switched in place, page
#  names, and the page's messages. Needs tkinter (the launcher modules import it).
#  Run: python3 tests/test_map_editor.py


class edit_StarterMap(unittest.TestCase):
    def test_checks_out(self):
        ok, why, counts = E.check_map_text(E.starter_map("room"))
        self.assertTrue(ok, why)
        self.assertEqual(counts, {"entities": 4, "brushes": 6})

    def test_textured_faces_face_the_room(self):
        """Every textured (not caulk) face's plane looks into the room and lies on its
        inside: floor up at z 0, ceiling down at the room's height, walls inward."""
        h, top = E.ROOM_HALF, E.ROOM_HEIGHT
        want = {((0, 0, 1), 0), ((0, 0, -1), -top), ((1, 0, 0), -h), ((-1, 0, 0), -h),
                ((0, 1, 0), -h), ((0, -1, 0), -h)}
        got = set()
        for ln in E.starter_map("room").splitlines():
            m = E._FACE_RE.match(ln.strip())
            if m and m.group(10) != E.CAULK:
                v = [float(x) for x in m.groups()[:9]]
                n, d = MB.plane_from_points(v[0:3], v[3:6], v[6:9])
                got.add((tuple(int(round(c)) for c in n), int(round(d))))
        self.assertEqual(got, want)

    def test_title_cannot_break_out_of_its_value(self):
        t = E.starter_map('a"b}{c\nd')
        self.assertIn('"message" "abcd"', t)
        self.assertTrue(E.check_map_text(t)[0])

    def test_bad_text_is_refused(self):
        flat = "{\n{\n( 0 0 0 ) ( 1 0 0 ) ( 2 0 0 ) a 0 0 0 1 1 0 0 0\n}\n}\n"
        self.assertFalse(E.check_map_text(flat)[0])
        self.assertFalse(E.check_map_text("{\n")[0])
        self.assertFalse(E.check_map_text("}\n")[0])
        self.assertFalse(E.check_map_text("{\n{\nnot a face\n}\n}\n")[0])
        # an open brush: a box with one side missing doesn't close
        lines = E.starter_map("room").splitlines()
        i = next(k for k, ln in enumerate(lines) if ln.startswith("( "))
        self.assertFalse(E.check_map_text("\n".join(lines[:i] + lines[i + 1:]))[0])


class edit__PropPaks:
    """Paks holding one model's collision .map: a 16 unit box."""
    def read(self, name):
        return edit__box_map((-8, -8, 0), (8, 8, 16)).encode("latin-1") if name == "models/static/box.map" else None


def edit__box_map(lo, hi, texture="common/woodclip"):
    return "{\n{\n%s\n}\n}\n" % edit__box_faces(lo, hi, texture)


def edit__box_faces(lo, hi, texture):
    (x, y, z), (X, Y, Z) = lo, hi
    faces = (((x, y, z), (x, y, Z), (x, Y, z)), ((X, y, z), (X, Y, z), (X, y, Z)),
             ((x, y, z), (X, y, z), (x, y, Z)), ((x, Y, z), (x, Y, Z), (X, Y, z)),
             ((x, y, z), (x, Y, z), (X, y, z)), ((x, y, Z), (X, y, Z), (x, Y, Z)))
    return "\n".join(" ".join("( %s %s %s )" % p for p in reversed(f)) + " %s 0 0 0 1 1 0 0 0" % texture for f in faces)


class edit_EditorSums(unittest.TestCase):
    """The sums behind Mirror, Resize and the texture buttons, run in Node.js on small maps."""
    # the editor's functions and constants a test needs, cut out of its file by name
    @staticmethod
    def pieces(names):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        out = []
        for n in names:
            m = re.search(r"^(?:function %s\(|const %s=)" % (n, n), ed, re.M)
            if not m: raise AssertionError(n + " isn't in mohaa_map_editor.js")
            rest = ed[m.end():]
            stop = re.search(r"^(?:function|const|let|var|window|//|on\()", rest, re.M)
            out.append(ed[m.start():m.end() + stop.start()])
        return "\n".join(out)

    def run_js(self, names, text, body):
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        js = (core + "\n" + self.pieces(names) + "\nconst MAP=readMap(" + json.dumps(text) + ");"
              "const SC=buildScene(MAP,n=>({i:0,n:n,g:'',f:0,w:64,h:64,cf:0,p:[]}),null);let faceVis=null;const GRID={on:false};"
              "const gridSize=()=>8;\n" + body)
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "sums.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        return json.loads(r.stdout)

    WALL = "general_industrial/concrete_wall1"

    def test_mirror_keeps_textures(self):
        # two boxes mirrored together about one middle: each corner lands across it and shows
        # the part of the picture it showed before; mirrored again they are back
        text = ('{\n"classname" "worldspawn"\n{\n' + edit__box_faces((0, 0, 0), (64, 32, 16), self.WALL).replace(" 0 0 0 1 1 ", " 5 9 30 0.5 0.25 ")
                + '\n}\n{\n' + edit__box_faces((100, 0, 0), (120, 32, 16), self.WALL) + '\n}\n}\n')
        out = self.run_js(("vadd", "vscale", "edFaces", "edTexST", "edFit3", "edTexAxis", "edTurnLock", "edMirrorFaces"), text, """
const all=[];for(const pr of MAP.ents[0].prims){const was=edFaces(pr),now=edMirrorFaces(edFaces(pr),0,120,true);let far=0,tex=0;
  was.forEach((f,i)=>{const a=planeOf(f),b=planeOf(now[i]);
    for(let k=0;k<3;k++){const p=f.p.slice(k*3,k*3+3),q=[120-p[0],p[1],p[2]];far=Math.max(far,Math.abs(vdot(b,q)-b[3]));
      const s=edTexST(f,a,p),t=edTexST(now[i],b,q);tex=Math.max(tex,Math.abs(s[0]-t[0]),Math.abs(s[1]-t[1]));}
    far=Math.max(far,Math.abs(b[0]+a[0]),Math.abs(b[1]-a[1]),Math.abs(b[2]-a[2]));});
  const again=edMirrorFaces(now,0,120,true);let back=0;was.forEach((f,i)=>f.p.forEach((v,k)=>{back=Math.max(back,Math.abs(v-again[i].p[k]));}));
  all.push([far<1e-6,tex<1e-3,back<1e-9]);}
process.stdout.write(JSON.stringify(all));""")
        self.assertEqual(out, [[True, True, True]] * 2)

    def test_clip_help_lists_its_keys(self):
        # at every step of a cut each held key has a help line of its own, starting with the key
        # (that part is shown in the accent colour), and the slices stand as the lines say, never in
        # the plane of the face under the mouse (the top of a crate, a side seen at a low angle)
        text = '{\n"classname" "worldspawn"\n{\n' + edit__box_faces((0, 0, 0), (64, 64, 64), self.WALL) + '\n}\n}\n'
        out = self.run_js(("vadd", "vscale", "ED_CLIP_PICK_TIP", "ED_CLIP_ALT_TIPS", "ED_CLIP_ADD_TIP", "ED_CLIP_ESC_TIP", "ED_CLIP_IX_TIP",
                           "edHelp", "edClipAltPts"), text, """
const ED={tool:'clip',clip:null,clipMode:'face'},snapG=()=>8;let brush=null;const edPrim=()=>brush;
const at=(n,alt)=>{ED.clip={pts:Array(n).fill([0,0,0]),alt:!!alt};return edHelp().split('\\n').slice(1).map(l=>l.slice(2));};
const help=[at(0)];brush={};for(const a of[[0],[1],[2],[3],[3,true]])help.push(at(...a));
// the camera looking along +y, level and then steeply down: which way each slice faces
const cam={pos:[0,-100,0]};let ax;const camAxes=()=>ax;
const way=(m,own)=>{const c=edClipAltPts([0,0,0],m,null,own).pts;return vnorm(vcross(vsub(c[1],c[0]),vsub(c[2],c[0]))).map(v=>Math.abs(Math.round(v)));};
const cuts=[];for(const p of[5,75]){const c=Math.cos(p*Math.PI/180),s=Math.sin(p*Math.PI/180);ax={r:[1,0,0],u:[0,s,c],f:[0,c,-s]};
  cuts.push([way({}),way({shift:true})]);}
// down at 40 degrees on a top, and level at 60 degrees to the side on the face that faces -x
const r=Math.PI/180;ax={r:[1,0,0],u:[0,Math.sin(40*r),Math.cos(40*r)],f:[0,Math.cos(40*r),-Math.sin(40*r)]};
const top=[way({shift:true},[0,0,1,0]),way({},[0,0,1,0]),way({shift:true},[0,0.6,0.8,0])];
ax={r:[Math.cos(30*r),-Math.sin(30*r),0],u:[0,0,1],f:[Math.sin(30*r),Math.cos(30*r),0]};const side=[way({},[-1,0,0,0]),way({},null)];
process.stdout.write(JSON.stringify([help,cuts,top,side]));""")
        steps, cuts, top, side = out
        slices = ["Hold Alt: shows a vertical", "Hold Ctrl (or Alt+Shift): shows a horizontal", "Hold Ctrl+Alt: vertical", "Hold Ctrl+Alt+Shift: horizontal", "Click while holding them: "]
        make = ["Enter: ", "Shift+Enter: ", "Tab: "]
        pick = "Ctrl+click another brush: "
        also = (["Shift+click: "], [pick, "Shift+click: "], [pick, "Esc: "]) + (make + [pick, "Esc: "],) * 3
        for lines, more in zip(steps, also):
            for key in slices + more:
                self.assertEqual(sum(ln.startswith(key) for ln in lines), 1, (key, lines))
            # a Shift+click puts a point down once there is one
            self.assertEqual(any(ln.startswith("Shift+click: ") for ln in lines), "Shift+click: " in more)
        self.assertEqual(cuts, [[[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 1, 0]]])
        self.assertEqual(top, [[0, 1, 0], [1, 0, 0], [0, 0, 1]])
        self.assertEqual(side, [[0, 1, 0], [1, 0, 0]])

    def test_clip_ctrl_alone(self):
        # Ctrl alone asks for the slice Alt+Shift does, over the brush being cut (any brush while none is
        # selected), and for none over another brush, where a Ctrl+click picks that one
        out = self.run_js(("edClipMods", "edClipSliceKeys", "edClipOnOwn"), '{\n"classname" "worldspawn"\n}\n', """
const A={},B={};let sel=A;const edPrim=()=>sel,edPrimOfHit=h=>h&&h.q;
const hit=(pr,kind)=>({point:[0,0,0],q:{pr:pr,kind:kind||0}}),k=s=>edClipMods({altKey:s.includes('a'),ctrlKey:s.includes('c'),shiftKey:s.includes('s')});
const ask=(s,h)=>{const r=edClipSliceKeys(k(s),h);return r?(r.ctrl?'sight ':'')+(r.shift?'H':'V'):'';};
const own=['','c','s','cs','a','as','ca','cas'].map(s=>ask(s,hit(A))),other=['c','a','as'].map(s=>ask(s,hit(B)));
sel=null;const none=[ask('c',hit(B)),ask('c',hit(B,1)),ask('c',null),ask('a',{q:null})];
process.stdout.write(JSON.stringify([own,other,none]));""")
        self.assertEqual(out, [["", "H", "", "", "V", "H", "sight V", "sight H"], ["", "V", "H"], ["H", "", "", ""]])

    RS = ("vadd", "vscale", "vlen3", "RS_PX", "RS_TILT", "edPrOfPi", "edFaces", "edFacesDrawn", "rsStep", "rsRound", "rsReach", "rsFaces", "rsBox", "rsMeet",
          "rsPick", "rsFlushFaces", "rsNear")

    def test_resize_lands_on_neighbours(self):
        # a face pulled toward a wall that isn't on a whole unit lands exactly on it, taking its
        # plane over; from far off, or with nothing near, it goes in steps
        text = ('{\n"classname" "worldspawn"\n{\n' + edit__box_faces((0, 0, 0), (64, 64, 32), self.WALL) + '\n}\n{\n'
                + edit__box_faces((70.176, -60, 0), (90, 160, 128), self.WALL) + '\n}\n{\n'
                + edit__box_faces((70.4, 900, 0), (90, 990, 128), self.WALL) + '\n}\n}\n')
        out = self.run_js(self.RS, text, """
const TURN=new Map(),pr=MAP.ents[0].prims[0],W=[[64,0,0],[64,64,0],[64,64,32],[64,0,32]],L=rsFlushFaces(pr,W,[1,0,0]).sort((a,b)=>a.t-b.t);
const pl=planeOf({p:L[0].p}),S=rsNear(pr,[[64,0,32]]),A=S.along([1,0,0]).map(o=>o.t).sort((a,b)=>a-b);
const steps=[1,12,25,50].map(rsStep);GRID.on=true;const grid=rsStep(50);GRID.on=false;
process.stdout.write(JSON.stringify([L.map(o=>o.t),pl.map(v=>+v.toFixed(4)),A,!!rsPick(L,6.4,20),!!rsPick(L,8,20),!!rsPick(L,6.9,1),steps,grid]));""")
        self.assertEqual(out[0], [6.176, 26])                       # the wall's near and far sides, not the one 800 units off
        self.assertEqual(out[1], [1, 0, 0, 70.176])                 # its plane, facing the pulled face's way
        self.assertEqual(out[2], [6.176, 26])
        self.assertEqual(out[3:6], [True, False, False])
        self.assertEqual(out[6:], [[1, 0.5, 0.25, 0.125], 8])

    def test_copy_is_one_undo(self):
        # Yaw while a copy follows the mouse adds steps of its own: they go when it is put down
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        fn = re.search(r"^function modCopyStep\(P\)\{.*\}$", page, re.M).group(0)
        out = self.run_js((), '{\n"classname" "worldspawn"\n}\n', "const MOD={undo:[1,2,3,4,5]};" + fn + """
const got=[];modCopyStep({copy:false,step:3});got.push(MOD.undo.length);modCopyStep({copy:true,step:3});got.push(MOD.undo.length);
modCopyStep({copy:true,step:3});got.push(MOD.undo.length);process.stdout.write(JSON.stringify(got));""")
        self.assertEqual(out, [5, 3, 3])
        self.assertEqual(page.count("modCopyStep(P)"), 3)            # the function, put down, and Esc

    def test_page_parts(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ('id="bModMirX"', 'id="bModMirY"', 'id="bModMirZ"', "function modMirrorRow(x,k,m){", "function modMirrorOk()"):
            self.assertIn(frag, page)
        # mirror x y z is one mirror of the whole selection; a door's row isn't mirrored twice
        for frag in ("function edBrushMirror(k){", "modTurnEnts=function(){return _modTurnEnts().filter(m=>!brRow(m));};",
                     # quick texture clicks: one edit when they stop, and never lost
                     "const ED_TX_QUIET=600;", "function edTxFlush(){"):
            self.assertIn(frag, ed)
        self.assertGreaterEqual(ed.count("edTxFlush();"), 5)
        tool = ed[ed.index("function edSetTool(t){"):]
        self.assertIn("ED.txAdj=null", tool[:tool.index("\nfunction ")])


class edit_TurnedEntities(edit_EditorSums):
    """A brush entity with "angles" is drawn turned about its origin as the game turns it, its brushes
    can't be reshaped by the text that isn't turned, and the turn can be put into them."""
    test_mirror_keeps_textures = test_clip_help_lists_its_keys = test_clip_ctrl_alone = test_resize_lands_on_neighbours = None
    test_copy_is_one_undo = test_page_parts = None

    @staticmethod
    def spun(angles, p, about):
        """The engine's AngleVectors (qcommon/q_math.c): the axes of pitch, yaw, roll, and a point on them."""
        import math
        (sp, cp), (sy, cy), (sr, cr) = [(math.sin(math.radians(a)), math.cos(math.radians(a))) for a in angles]
        fwd = (cp * cy, cp * sy, -sp)
        right = (-sr * sp * cy + cr * sy, -sr * sp * sy - cr * cy, -sr * cp)
        up = (cr * sp * cy + sr * sy, cr * sp * sy - sr * cy, cr * cp)
        d = [a - b for a, b in zip(p, about)]
        return [about[k] + d[0] * fwd[k] - d[1] * right[k] + d[2] * up[k] for k in range(3)]

    STAND = """
const ENTS=MAP.ents.map((e,ei)=>({hasGeo:e.prims.length>0,box:{origin:e.kvl.origin?parseVec(e.kvl.origin,3):[0,0,0],none:!e.kvl.origin}}));
const MOD={ents:[]},modKv=(m,k)=>{const x=m.kv.find(y=>y[0]===k);return x?x[1]:null;},entName=ei=>MAP.ents[ei].cls,ED={};let TURN=new Map();
"""
    FN = ("vadd", "vscale", "fmt", "turnCalc", "turnPivot", "brTurn", "turnThen", "turnMoved", "edTurnA", "edTurnSay", "edTextPts", "edTurnGuard", "edKeyOutOp")

    def run_js(self, names, text, body):
        """With the page's own functions for turning a point."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        page = "\n".join(re.search(r"^(?:function|const) %s\b.*(?:\n .*)*(?:\n\})?" % n, page, re.M).group(0) for n in ("anglesAxis", "xfP", "m3v", "m3m", "M3I", "m3ang"))
        return super().run_js(names, text, page + "\n" + body)

    def ents(self, *rows):
        return ('{\n"classname" "worldspawn"\n{\n' + edit__box_faces((0, 0, 0), (64, 64, 16), self.WALL) + "\n}\n}\n"
                + "".join("{\n" + "".join('"%s" "%s"\n' % kv for kv in row) + "{\n" + edit__box_faces((10, 20, 30), (50, 40, 46), self.WALL) + "\n}\n}\n" for row in rows))

    def test_turned_as_the_game_turns_it(self):
        text = self.ents([("classname", "script_object"), ("origin", "12 18 30"), ("angles", "30 40 50")],
                         [("classname", "script_object"), ("angles", "0 90 0")],                                   # no origin: about 0 0 0
                         [("classname", "script_object"), ("origin", "12 18 30"), ("angles", "0 360 0")],          # a whole turn is none
                         [("classname", "func_rotatingdoor"), ("origin", "12 18 30"), ("angle", "90")],            # which way it opens, not a turn
                         [("classname", "func_rotatingdoor"), ("origin", "12 18 30"), ("angles", "0 30 0")])
        out = self.run_js(self.FN, text, self.STAND + """
const p=[50,40,46],put=(X,q)=>xfP(X,q);turnCalc();const out={turned:[...TURN.keys()],at:[1,2].map(ei=>put(brTurn(ei),p))};
// Modify's move on top (one with no origin turns about 0 0 0 after its brushes are moved), and a door swung by 60
D={kind:'map'};out.moved=[1,2].map(ei=>put(turnMoved(ei,brTurn(ei),[5,6,7]),p));
out.door=put(turnThen(brTurn(5),{R:m3ang([0,60,0]),o:[12,18,30],t:[0,0,0],yaw:60}),p);
// typed in Modify, and taken away there
MOD.ents=[{ei:3,kv:[['angles','0 45 0']]},{ei:1,kv:[]}];turnCalc();out.modify=[...TURN].map(x=>[x[0],x[1].join(' ')]);
process.stdout.write(JSON.stringify(out));""")
        p, o = (50, 40, 46), (12, 18, 30)
        near = lambda a, b: [self.assertAlmostEqual(x, y, 6) for x, y in zip(a, b)]
        self.assertEqual(out["turned"], [1, 2, 5])
        near(out["at"][0], self.spun((30, 40, 50), p, o)); near(out["at"][1], [-40, 50, 46])
        near(out["moved"][0], [a + b for a, b in zip(self.spun((30, 40, 50), p, o), (5, 6, 7))])
        near(out["moved"][1], self.spun((0, 90, 0), (55, 46, 53), (0, 0, 0)))
        near(out["door"], self.spun((0, 90, 0), p, o))
        self.assertEqual(sorted(out["modify"]), [[2, "0 90 0"], [3, "0 45 0"], [5, "0 30 0"]])

    def test_what_is_refused(self):
        text = self.ents([("classname", "script_object"), ("origin", "12 18 30"), ("angles", "0 90 0")], [("classname", "script_object"), ("origin", "12 18 30")])
        for nl in ("\n", "\r\n"):
            out = self.run_js(self.FN, text.replace("\n", nl), self.STAND + "D={srcText:" + json.dumps(text.replace("\n", nl)) + """};turnCalc();
const pr=ei=>MAP.ents[ei].prims[0],t=ei=>D.srcText.slice(pr(ei).ts,pr(ei).te),op=(ei,ins)=>({at:pr(ei).ts,del:t(ei),ins:ins});
const no=ops=>{try{edTurnGuard(ops);return false;}catch(e){return e.message.includes('Put the turn into its brushes');}};
const end=ei=>MAP.ents[ei].te-1,moved=s=>s.replace(/\\( 50 /g,'( 58 '),k=edKeyOutOp(1,'angles'),out={};
out.refused=[no([op(1,moved(t(1)))]),no([{at:end(1),del:'',ins:t(2)}]),no([op(1,''),{at:end(2),del:'',ins:t(1)}])];
out.fine=[no([op(1,t(1).replace(/general_industrial/g,'common'))]),no([op(1,t(1).replace(/ 0 0 0 1 1 0 0 0/g,' 8 4 90 0.5 1 134217728 0 0'))]),no([op(1,'')]),no([op(2,moved(t(2)))]),no([k])];
const was=D.srcText,cut=was.slice(0,k.at)+was.slice(k.at+k.del.length);out.key=[k.del,/angles/.test(cut),readMap(cut).ents[1].kvl.origin,readMap(cut).ents[1].prims.length,cut.split('\\n').length-was.split('\\n').length,edKeyOutOp(2,'angles')];
process.stdout.write(JSON.stringify(out));""")
            self.assertEqual(out["refused"], [True] * 3)
            self.assertEqual(out["fine"], [False] * 5)
            self.assertEqual(out["key"], [nl + '"angles" "0 90 0"', False, "12 18 30", 1, -1, None])

    def test_faces_where_they_are_drawn(self):
        """What cuts, matches or is snapped to is read where it is drawn, and a texture's middle back in the text."""
        rows = [[("classname", "script_object"), ("origin", "12 18 30"), ("angles", a)] for a in ("30 40 50", "0 0 0")]
        out = self.run_js(self.FN + ("edFacesDrawn", "edTextPt"), self.ents(*rows), self.STAND + """
const edPrOfPi=pi=>MAP.ents[pi].prims[0],edFaces=pr=>pr.d.faces.map(f=>({p:f.p.slice(),tex:f.tex})),doorXf=brTurn;turnCalc();
const p=[50,40,46];process.stdout.write(JSON.stringify({text:[1,2].map(pi=>edFaces(edPrOfPi(pi)).map(f=>f.p)),drawn:[1,2].map(pi=>edFacesDrawn(pi).map(f=>f.p)),
  back:[1,2].map(ei=>edTextPt(ei,TURN.has(ei)?xfP(brTurn(ei),p):p))}));""")
        self.assertEqual(out["drawn"][1], out["text"][1])
        for was, now in zip(out["text"][0], out["drawn"][0]):
            for i in (0, 3, 6):
                for x, y in zip(self.spun((30, 40, 50), was[i:i + 3], (12, 18, 30)), now[i:i + 3]): self.assertAlmostEqual(x, y, 6)
        for q in out["back"]:
            for x, y in zip(q, (50, 40, 46)): self.assertAlmostEqual(x, y, 6)

    def test_yaw_leaves_brush_entities(self):
        """Yaw, the angle boxes and the rings never give a brush entity "angles"; a door's "angle" turns."""
        import shutil, subprocess
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        page, ed = open(P.__file__, encoding="utf-8").read(), open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        fn = lambda n: re.search(r"^function %s\b.*(?:\n .*)*(?:\n\})?" % n, page, re.M).group(0)
        wrap = ed[ed.index("const _modAngRows="):ed.index("const _modMirror=")]
        js = """
let said='';const flash=s=>{said=s;},modHist=()=>{},modChanged=()=>{},modEditClose=()=>{},modIsNode=()=>false,modCls=m=>m.kv[0][1],modName=modCls,parseVec=(s,n)=>s.split(' ').map(Number),
  modKvl=m=>Object.fromEntries(m.kv),modKv=(m,k)=>modKvl(m)[k]??null,modSetKv=(m,k,v)=>{const x=m.kv.find(y=>y[0]===k);if(x)x[1]=v;else m.kv.push([k,v]);},MOD_YAWS=[0,90,180,270];
const row=(b,...kv)=>({b:b,kv:kv}),MOD={edit:-1,sel:0,ents:[]};let modSelEnts=()=>MOD.ents;const brRow=m=>m.b;
""" + "\n".join(fn(n) for n in ("modUsesAngle", "modYawOnly", "modAngRows", "modAngWrite", "modYaw")) + "\n" + wrap + """
const go=(...L)=>{MOD.ents=L;said='';modYaw();modYaw();return[L.map(m=>m.kv.slice(1).map(x=>x.join(' ')).join(', ')),/leaves/.test(said)];};
const C=['classname','script_object'],door=row(true,['classname','func_door'],['angle','90']),out=[go(row(true,C)),go(row(true,C,['angles','0 90 0'])),go(door),go(row(true,C),row(false,['classname','script_model']))];
modAngWrite(door,[20,45,10]);out.push(door.kv[1].join(' '));process.stdout.write(JSON.stringify(out));"""
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "yaw.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[:800])
        out = json.loads(r.stdout)
        self.assertEqual(out, [[[""], True], [["angles 0 90 0"], True], [["angle 270"], False], [["", "angles 0 90 0"], False], "angle 45"])

    def test_page_parts(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edTurnIn(){", "function edTurnOff(){", "h+=edTurnHtml();", "on('bEdTurnIn',edTurnIn);on('bEdTurnOff',edTurnOff);"):
            self.assertIn(frag, ed)
        self.assertEqual(ed.count("edTurnGuard("), 3)                  # the function, one change, and several
        self.assertGreaterEqual(ed.count("edTurnStop(x,y);"), 5)       # Move, Resize, both of Clip, Slide


class edit_BrushDuplicates(unittest.TestCase):
    """Map errors: brushes in the map more than once are found (brushDupGroups, in the page's
    core), tagged in the view, named on their info cards and counted on the Show button."""
    W = "general_industrial/concrete_wall1"

    @classmethod
    def map_text(cls):
        A, B, D = ((0, 0, 0), (64, 64, 64)), ((128, 0, 0), (192, 64, 64)), ((256, 0, 0), (320, 64, 64))
        b = lambda lo, hi, t: "{\n%s\n}\n" % edit__box_faces(lo, hi, t)
        world = (b(*A, cls.W) + b(*A, cls.W)                                   # an exact copy
                 + b(*B, cls.W) + b(*B, "common/metalclip")                    # same corners, other texture
                 + b(*D, cls.W)                                                # copied into a func_group
                 + b((400, 0, 0), (464, 64, 64), cls.W)                        # alone
                 + b((500, 0, 0), (564, 64, 64), cls.W) + b((500, 0, 0), (564.02, 64, 64), cls.W)  # a hair out
                 + b((600, 0, 0), (664, 64, 64), cls.W) + b((600, 0, 0), (664, 64, 65), cls.W)     # a unit taller
                 + b((700, 0, 0), (764, 64, 64), "common/metalclip")                          # the odd one first,
                 + b((700, 0, 0), (764, 64, 64), cls.W) + b((700, 0, 0), (764, 64, 64), cls.W))  # then two copies
        return ('{\n"classname" "worldspawn"\n' + world + '}\n'
                '{\n"classname" "func_group"\n' + b(*D, cls.W) + '}\n'
                '{\n"classname" "func_door"\n' + b(*A, cls.W) + '}\n')

    @staticmethod
    def core_js(text):
        """The page's core with a script that prints each group as [[entity, brush], ...] and its
        brushes' kinds (one kind: exact copies)."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        return (core + "\nconst MAP_=readMap(" + json.dumps(text) + ");"
                # (each texture has a number of its own, as in the page's list)
                "const TEX_=[],texNo_=n=>TEX_.includes(n)?TEX_.indexOf(n):TEX_.push(n)-1;"
                "const SC_=buildScene(MAP_,n=>({i:texNo_(n),n:n,g:'',f:0,w:64,h:64,cf:0,p:[]}),null);"
                "const OUT_=JSON.stringify(brushDupGroups(SC_,MAP_).map(g=>[g.prims.map(pi=>[SC_.prims[pi].ent,SC_.prims[pi].bn]),g.kind]));\n")

    WANT = [[[[0, 0], [0, 1]], [0, 0]], [[[0, 2], [0, 3]], [0, 1]], [[[0, 4], [1, 0]], [0, 0]],
            [[[0, 6], [0, 7]], [0, 0]], [[[0, 10], [0, 11], [0, 12]], [0, 1, 1]]]

    def test_groups(self):
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        with tempfile.TemporaryDirectory() as d:
            js = os.path.join(d, "dup.js")
            with open(js, "w", encoding="utf-8") as f:
                f.write(self.core_js(self.map_text()) + "process.stdout.write(OUT_);")
            out = json.loads(subprocess.run([node, js], capture_output=True, text=True, check=True).stdout)
            # the func_group (entity 1) deleted in Modify: its copy of the world's brush 4 isn't one
            with open(js, "w", encoding="utf-8") as f:
                f.write(self.core_js(self.map_text()) + "process.stdout.write(JSON.stringify(brushDupGroups(SC_,MAP_,ei=>ei===1)"
                        ".map(g=>[g.prims.map(pi=>[SC_.prims[pi].ent,SC_.prims[pi].bn]),g.kind])));")
            gone = json.loads(subprocess.run([node, js], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out, self.WANT)
        self.assertEqual(gone, [g for g in self.WANT if [1, 0] not in g[0]])

    def test_face_differences(self):
        # a brush with the same corners as another but some other faces: which faces, and how
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        A = ((0, 0, 0), (64, 64, 64))
        b = lambda faces: "{\n%s\n}\n" % faces
        whole = edit__box_faces(*A, self.W)
        lines = whole.split("\n")
        lines[3] = lines[3].replace(self.W, "common/caulk")                   # one face retextured
        one = "\n".join(lines)
        flags = whole.split("\n")
        flags[5] = flags[5][:-len("0 0 0")] + "0 32768 0"                      # one face's flags only
        text = ('{\n"classname" "worldspawn"\n' + b(whole) + b(edit__box_faces(*A, "common/metalclip"))
                + b(one) + b("\n".join(flags)) + '}\n')
        js = self.core_js(text) + (
            "const G_=brushDupGroups(SC_,MAP_)[0],P_=G_.prims.map(pi=>SC_.prims[pi]);"
            "process.stdout.write(JSON.stringify([G_.kind,P_.slice(1).map(q=>dupFaceDiff(SC_,MAP_,P_[0],q).map(d=>[d.fa,d.b.tex,d.b.flags]))]));")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "diff.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            out = json.loads(subprocess.run([node, path], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out[0], [0, 1, 2, 3])
        self.assertEqual([len(x) for x in out[1]], [6, 1, 1])
        self.assertEqual(out[1][1], [[3, "common/caulk", 0]])
        self.assertEqual(out[1][2], [[5, self.W, 32768]])

    def test_same_plane(self):
        """Faces of two brushes on one plane, one over the other: found when their textures would
        flicker, left alone when nobody could see it."""
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        O = "general_industrial/wood_crate"
        b = lambda lo, hi, t: "{\n%s\n}\n" % edit__box_faces(lo, hi, t)
        world = (b((0, 0, 0), (64, 64, 16), self.W) + b((32, 32, 8), (96, 96, 16), O)                   # 0, 1: tops level, other texture
                 + b((200, 0, 0), (264, 64, 16), self.W) + b((232, 0, 8), (296, 64, 16), self.W)        # 2, 3: the same texture running on
                 + b((400, 0, 0), (464, 64, 16), self.W) + b((404, 4, 8), (460, 60, 16.5), O)           # 4, 5: half a unit above
                 + b((600, 0, 0), (664, 64, 16), self.W) + b((664, 0, 0), (728, 64, 16), O)             # 6, 7: side by side
                 + b((800, 0, 0), (864, 64, 16), self.W) + b((800, 0, 0), (864, 64, 16), "common/caulk")  # 8, 9: the other isn't drawn
                 + b((1000, 0, 0), (1064, 64, 16), self.W) + b((1016, 16, 8), (1048, 48, 16), O)        # 10, 11: with 12 standing on them
                 + b((1000, 0, 16), (1064, 64, 64), self.W))
        js = self.core_js('{\n"classname" "worldspawn"\n' + world + '}\n') + (
            "const P_=samePlaneFaces(SC_,MAP_,()=>0,null).map(o=>[SC_.prims[o.pa].bn,SC_.prims[o.pb].bn,o.at.map(Math.round),Math.round(o.area)]);"
            "const skip_=samePlaneFaces(SC_,MAP_,()=>0,()=>true).length,off_=samePlaneFaces(SC_,MAP_,()=>TF_OFFSET,null).length;"
            "const gone_=samePlaneFaces(SC_,MAP_,()=>0,null,ei=>ei===0).length;"
            "process.stdout.write(JSON.stringify([P_,skip_,off_,gone_]));")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "plane.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        pairs, skipped, offset, gone = json.loads(r.stdout)
        self.assertEqual(gone, 0)                       # (every brush's entity deleted in Modify)
        # (the caulk brush's faces count here: the page's texture flags tell it isn't drawn)
        self.assertEqual([p for p in pairs if 9 not in p[:2]], [[0, 1, [48, 48, 16], 1024]])
        self.assertEqual((skipped, offset), (0, 0))

    def test_same_plane_hidden(self):
        """A crate's inner board level with its lid and bottom, with slats of the crate lying over
        and under it, is hidden; one with another entity's brush over it isn't (that brush may
        move or break); a bottom just over the floor is hidden; a strip under a unit wide is
        left out."""
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        O = "general_industrial/wood_crate"
        b = lambda lo, hi, t: "{\n%s\n}\n" % edit__box_faces(lo, hi, t)
        ent = lambda cls, brushes: '{\n"classname" "%s"\n%s}\n' % (cls, brushes)
        text = (ent("worldspawn",
                    b((180, -20, -10), (284, 84, -1), self.W)                                     # floor, a unit under crate 2
                    + b((400, 0, 0), (464, 64, 16), self.W) + b((463.5, 0, 8), (500, 64, 16), O))   # half a unit of overlap
                + ent("func_crate", b((0, 0, 0), (64, 64, 16), self.W) + b((16, 16, 0), (48, 48, 16), O)
                      + b((16, 16, 16), (48, 48, 17), O) + b((16, 16, -1), (48, 48, 0), O))       # 1: its own slats
                + ent("func_crate", b((200, 0, 0), (264, 64, 16), self.W) + b((216, 16, 0), (248, 48, 16), O))
                + ent("script_object", b((216, 16, 16), (248, 48, 17), O)))                       # 3: over crate 2
        js = self.core_js(text) + (
            "const P_=samePlaneFaces(SC_,MAP_,()=>0,null).map(o=>[SC_.prims[o.pa].ent,SC_.prims[o.pa].bn,SC_.prims[o.pb].bn,"
            "o.at.map(Math.round),Math.round(o.area)]);process.stdout.write(JSON.stringify(P_));")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "hidden.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        # only crate 2's lid: its bottom is a unit over the floor, crate 1's board is under its slats
        self.assertEqual(json.loads(r.stdout), [[2, 0, 1, [232, 32, 16], 1024]])

    def test_same_plane_page(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        self.assertIn("function samePlaneFaces(sc,map,flags,skip,gone){", core)
        for frag in ("function samePlanes(now)", "function planeCardHtml(pi)", "same plane, flickers: "):
            self.assertIn(frag, page)
        self.assertEqual(MV.TF_OFFSET, 1024)

    def test_stacked_entities(self):
        """Point entities with a model, of one class and model and every other key alike, within a
        unit of each other are stacked (turned alike or not), and so are two with no model (path
        nodes) that are alike in everything; another model, a unit and a half apart, another
        targetname, or one Modify has deleted or moved away is not."""
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        ent = lambda *kv: "{\n" + "".join('"%s" "%s"\n' % (kv[i], kv[i + 1]) for i in range(0, len(kv), 2)) + "}\n"
        box = "static/mg42ammoboxwbelt.tik"
        text = (ent("classname", "worldspawn")
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", box, "origin", "0 0 0", "angles", "0 45 0")        # 1
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", "static//" + box[7:], "origin", "0.5 0 0.9", "angle", "45")  # 2: on 1
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", box, "origin", "100 0 0", "angles", "0 45 0")      # 3
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", box, "origin", "100 0 0", "angles", "0 90 0")      # 4: on 3, turned
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", box, "origin", "201.5 0 0")                        # 5
                + ent("classname", "static_item_mg42ammobox-wbelt", "model", box, "origin", "200 0 0")                          # 6: 1.5 from 5
                + ent("classname", "static_item_crate", "model", "static/crate.tik", "origin", "0 0 0")                         # 7: another model
                + ent("classname", "info_pathnode", "origin", "300 0 0") + ent("classname", "info_pathnode", "origin", "300 0 0")  # 8, 9: no model, alike
                + ent("classname", "script_model", "model", "fx/dummy.tik", "origin", "400 0 0", "targetname", "a")
                + ent("classname", "script_model", "model", "fx/dummy.tik", "origin", "400 0 0", "targetname", "b")      # 10, 11: other names
                + ent("classname", "script_model", "model", "fx/dummy.tik", "origin", "500 0 0", "targetname", "c")
                + ent("classname", "script_model", "model", "fx/dummy.tik", "origin", "500 0 0", "targetname", "c"))     # 12, 13
        js = self.core_js(text) + (
            "const num=s=>String(s||'').split(' ').map(Number);"
            "const L=at=>MAP_.ents.map((e,i)=>{const k=at(i);return i&&k?{k:k,c:e.cls,m:String(k.model||'').replace('//','/'),o:num(k.origin),p:[]}:null;});"
            "const run=at=>{const l=L(at),ix=l.map((x,i)=>i).filter(i=>l[i]);return stackedEnts(SC_,MAP_,ix.map(i=>l[i])).map(g=>[g.at.map(i=>ix[i]),g.kind,g.how]);};"
            "const all=run(i=>MAP_.ents[i].kvl);"
            # Modify: 13 deleted, 4 moved away
            "const mod=run(i=>i===13?null:i===4?Object.assign({},MAP_.ents[4].kvl,{origin:'100 50 0'}):MAP_.ents[i].kvl).map(g=>g[0]);"
            "process.stdout.write(JSON.stringify([all,mod]));")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "stacked.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        self.assertEqual(json.loads(r.stdout), [[[[1, 2], [0, 0], ["", ""]], [[3, 4], [0, 1], ["", "other angles"]],
                                                [[8, 9], [0, 0], ["", ""]], [[12, 13], [0, 0], ["", ""]]], [[1, 2], [8, 9]]])

    @classmethod
    def ents_js(cls, text, setup=""):
        """The page's own entity checks (Map errors) over a map, with Modify and the paks stood in
        for: setup is run first (MOD.ents rows, D.nomdl...). OUT() gives the tags' texts."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        def part(a, z):
            i = page.index(a)
            return page[i:page.index(z, i)]
        return (cls.core_js(text)
                + "let MAP=MAP_,SC=SC_;const M3I=[1,0,0,0,1,0,0,0,1],MOD={ents:[]},MOD_HID=new Set(),SIM={fail:new Map()},window={};"
                  "const D={defs:{static_vase:{t:'models/static/vase.tik'}},bcls:[['func_crate',''],['trigger_multiple','']],nomdl:['models/static/nope.tik']};"
                  "const primsOfEnt=ei=>SC.prims.map((p,pi)=>pi).filter(pi=>SC.prims[pi].ent===ei);"
                  "const cspecClass=c=>null,modKvEdited=m=>m.ei==null||!!m.ed,modNewEnts=()=>MOD.ents.filter(m=>m.ei==null&&!m.held);"
                  "const simKvl=m=>{const k={};for(const[a,v]of m.kv)k[a.toLowerCase()]=v;return k;};\n"
                + part("const GAME_CLASS={};", "// solid as they set themselves up")
                + part("function tikOf(mdl,c){", "\n}\n") + "\n}\n"
                + part("function xfP(X,p){", "function xfN(") + part("function xfN(X,n){", "\n") + "\n"
                + part("function modGone(){", "// The brush checks take a moment")
                + part("let ERRITEMS=", "// Every spot's extra copies")
                + "const OUT=()=>{errStale();return entDups().tags.map(t=>t.lv+t.txt.slice(1));};\n" + setup)

    def run_js(self, js):
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "t.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual((r.returncode, r.stderr[-1800:]), (0, ""), r.stderr[-1800:])
        return json.loads(r.stdout)

    @staticmethod
    def ent(*kv, box=None, tex="general_industrial/concrete_wall1"):
        """An entity of these keys, with one box brush (its low and high corners) or none."""
        return ("{\n" + "".join('"%s" "%s"\n' % (kv[i], kv[i + 1]) for i in range(0, len(kv), 2))
                + ("{\n%s\n}\n" % edit__box_faces(box[0], box[1], tex) if box else "") + "}\n")

    def test_brush_entities_twice(self):
        """Two brush entities of one class with the very same brushes: a duplicate when every key is
        the same, stacked when a texture or a key differs, neither when each has another targetname
        (an exploder and its broken version) or another class. Modify's moves count: a crate moved
        onto another is a duplicate and one moved off it isn't, wherever an open door or Simulate
        has the brushes just now."""
        e = self.ent
        A, B, C, G = ((0, 0, 0), (64, 64, 64)), ((200, 0, 0), (264, 64, 64)), ((400, 0, 0), (464, 64, 64)), ((600, 0, 0), (664, 64, 64))
        text = (e("classname", "worldspawn")
                + e("classname", "func_crate", "origin", "32 32 32", box=A) + e("classname", "func_crate", "origin", "32 32 32", box=A)      # 1, 2
                + e("classname", "func_crate", "origin", "232 32 32", box=B)
                + e("classname", "func_crate", "origin", "232 32 32", box=B, tex="misc/crate")                                              # 3, 4
                + e("classname", "script_object", "targetname", "exploder", box=C) + e("classname", "script_object", "targetname", "explodersmashed", box=C)  # 5, 6
                + e("classname", "func_window", box=C)                                                                                      # 7
                + e("classname", "func_crate", "debristype", "0", "origin", "632 32 32", box=G)
                + e("classname", "func_crate", "debristype", "0", "origin", "632 32 132", box=((600, 0, 100), (664, 64, 164))))             # 8, 9
        out = self.run_js(self.ents_js(text) + (
            "const a=OUT();modGeoMove=m=>m.t||null;"
            # 2 moved off 1, and 9 down onto 8 (its row holds the new origin)
            "MOD.ents=[{ei:2,ed:1,t:[0,0,8],kv:[['classname','func_crate'],['origin','32 32 40']]},"
            "{ei:9,ed:1,t:[0,0,-100],kv:[['classname','func_crate'],['debristype','0'],['origin','632 32 32']]}];const b=OUT();"
            # the brushes posed there too, as the view does it: the same answer
            "const P=primsOfEnt(9)[0],r=SC.prims[P],v0=SC.faceV0[r.f0],v1=SC.faceV0[r.f1-1]+SC.faceVN[r.f1-1],gm={sc:{v0:v0,v1:v1,P:SC.pos.slice(v0*3,v1*3)},faces:[],pl:[]};"
            "for(let f=r.f0;f<r.f1;f++){gm.faces.push(f);gm.pl.push(SC.facePlane[f].slice());}"
            "posedNote({ei:9,gm:gm},{});for(let i=v0;i<v1;i++)SC.pos[i*3+2]+=500;ERRSC.sc=null;const c=OUT();"
            # an exploder's run takes hold of it there and lets go again: it isn't moved twice over
            "const g2=Object.assign({},gm,{sc:{v0:v0,v1:v1,P:SC.pos.slice(v0*3,v1*3)}});posedNote({ei:9,gm:g2},{});posedNote({ei:9,gm:g2},null);ERRSC.sc=null;const c2=OUT();"
            # unmoved again, but still posed (an open door): it isn't on 8
            "MOD.ents=[];const d=OUT();process.stdout.write(JSON.stringify([a,b,c,c2,d]));"))
        crates, tex = "2 duplicate: entities 1, 2", "1 stacked: entities 3, 4 (other textures)"
        self.assertEqual(out, [[crates, tex], [tex, "2 duplicate: entities 8, 9"], [tex, "2 duplicate: entities 8, 9"], [tex, "2 duplicate: entities 8, 9"], [crates, tex]])

    def test_entity_errors(self):
        """What is wrong in one entity by itself, and the entities Modify has added: a copy put down
        on its original is tagged (its targetname is left out of a copy, so that is what differs), one
        still following the mouse or deleted isn't."""
        e = self.ent
        crate = ("classname", "static_item_crate", "model", "static/crate.tik")
        text = (e("classname", "worldspawn")
                + e("classname", "trigger_multiple", "origin", "0 0 0") + e("classname", "trigger_relay", "origin", "0 0 0")      # 1, 2
                + e("classname", "trigger_multiple", "origin", "50 0 0", "targetname", "t")                                       # 3: a script may size it
                + e("classname", "trigger_multiple", "origin", "90 0 0", "setsize", "-8 -8 -8 8 8 8", "target", "nobody")         # 4
                + e("classname", "light", "origin", "100 0 0", "target", "nobody") + e("classname", "light", "origin", "150 0 0", "target", "t")  # 5, 6
                + e("classname", "script_model", "model", "static/nope.tik", "origin", "200 0 0")                                 # 7
                + e("classname", "script_model", "model", "static/crate.tik", "origin", "250 0 0", "scale", "0")                  # 8
                + e("classname", "static_vase", "origin", "300 0 0") + e("classname", "info_plyer_start", "origin", "350 0 0")    # 9, 10
                + e("classname", "func_crate", "origin", "400 0 0")                                                               # 11
                + e(*crate, "origin", "500 0 0", "spawnflags", "1536") + e(*crate, "origin", "500 0 0", "spawnflags", "256")      # 12, 13: easy only, not easy
                + e(*crate, "origin", "600 0 0", "targetname", "box")                                                             # 14
                + e(*crate, "origin", "99999 99999 99999") + e(*crate, "origin", "99999 99999 99999"))                            # 15, 16: parked
        out = self.run_js(self.ents_js(text) + (
            "const a=OUT(),row=(o,x)=>Object.assign({id:7,kv:[['classname','static_item_crate'],['model','static/crate.tik'],['origin',o]]},x||{});"
            "MOD.ents=[row('600 0 0')];const b=OUT(),key=entDups().groups[0].items[1].key;"
            "MOD.ents=[row('600 0 0',{held:1})];const c=OUT();"
            "MOD.ents=[row('600 0 0'),{id:8,ei:14,del:1,kv:[]}];const d=OUT();"
            "MOD.ents=[row('700 0 0'),row('700 0 0',{id:8})];const f=OUT();"
            "process.stdout.write(JSON.stringify([a,b.filter(x=>!a.includes(x)),key,c.length-a.length,d.length-a.length,f.filter(x=>!a.includes(x))]));"))
        own = ["2 entity 1: trigger with no size", "1 entity 4: target missing", "1 entity 5: target missing",
               "2 entity 7: model not in the paks", "2 entity 8: scale 0", '2 entity 9: no "model" key', "1 entity 10: unknown class",
               "2 entity 11: no brushes"]
        self.assertEqual(out[0], own)
        self.assertEqual(out[1:], [["1 stacked: entities 14, new 1 (no targetname)"], "n7", 0, 0, ["2 duplicate: entities new 1, new 2"]])

    @classmethod
    def same_js(cls, text, setup=""):
        """ents_js with the page's own Same error and Select all brushes, and a selection stood in
        for: PICK(keys) selects and gives the buttons, GO() clicks Same error, ALL() Select all
        brushes; each answers with the selection (sorted) and the note shown."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        def part(a, z):
            i = page.index(a)
            return page[i:page.index(z, i)]
        return (cls.ents_js(text)
                + part("let BRDUP=", "\n") + "\n" + part("const ERR_REST=250", "function dupName(pi)")
                + "const SEL=new Set(),HID=new Set(),EL={},$=id=>EL[id]=EL[id]||{style:{}},TEX=[];let lastHit=null,infoMode='sel',FL='',NODE=null;"
                  "Object.assign(MOD,{sel:-1,multi:new Set()});"
                  "const flash=t=>{FL=t;},selectionChanged=()=>{},modRender=()=>{},requestDraw=()=>{},modIsMap=m=>m.ei!=null,modDrawn=()=>true,"
                  "entShown=()=>true,entVisible=ei=>!HID.has('e'+ei),faceShown=f=>!HID.has('p'+SC.facePrim[f]),entName=ei=>'entity '+ei,"
                  "isWorldlike=ei=>!!WORLDLIKE[MAP.ents[ei].cls],selNodeErrors=()=>NODE,pnErrKinds=(A,k)=>A.kinds[k];\n"
                + part("function selectedEnts(){", "let ENTPRIMS=")
                + part("function selectErrs(L,prims){", "function selectEntDupCopies(geo){")
                + part("// What Map errors has found on one brush", "// Ctrl+Shift+click (or middle-click)")
                + "const BTN=()=>{selErrBtns();return ['bSameErr','infoSameErr','infoEntBr'].map(id=>EL[id].style.display==='none'?'':(EL[id].disabled?'grey ':'')+(EL[id].textContent||'all'));},"
                  "NOW=()=>[[...SEL].sort(),FL],PICK=k=>{errStale();SEL.clear();MOD.sel=-1;MOD.multi.clear();for(const x of k)SEL.add(x);return [BTN(),selErrors().names];},"
                  "GO=()=>{selectSameError();return NOW();},ALL=()=>{selectAllEntBrushes();return NOW();};\n" + setup)

    def test_same_error_of_brushes_and_entities(self):
        """Same error picks everything with an error the selected brush or entity has: both sides of a
        flickering place, every copy and look-alike, an entity by its own error or its brush's, and
        the ones only Modify has. What is hidden is left out and counted. The card has the button
        too, but not a card of something else."""
        e, box = self.ent, edit__box_faces
        def b(x, tex="a/one", z=0, h=64): return "{\n%s\n}\n" % box((x, 0, z), (x + 64, 64, z + h), tex)
        crate = ("classname", "static_item_crate", "model", "static/crate.tik")
        text = ('{\n"classname" "worldspawn"\n' + b(0) + b(0) + b(200) + b(200) + b(200, "a/two")               # 0-1 copies; 2-3 copies, 4 their shape
                + b(400) + "{\n%s\n}\n" % box((430, 0, 0), (500, 64, 64), "a/two") + b(600) + "}\n"           # 5-6 one plane, 7 nothing
                + e("classname", "func_crate", "origin", "832 32 32", box=((800, 0, 0), (864, 64, 64)))         # 1
                + e("classname", "func_crate", box=((1000, 0, 0), (1064, 64, 64)))                              # 2
                + e("classname", "script_model", "model", "static/nope.tik", "origin", "0 500 0")               # 3
                + e("classname", "script_model", "model", "static/nope.tik", "origin", "0 600 0")               # 4
                + e(*crate, "origin", "0 700 0", "targetname", "box")                                           # 5
                + e("classname", "info_pathnode", "origin", "0 800 0") + e("classname", "info_pathnode", "origin", "0 900 0"))  # 6, 7
        out = self.run_js(self.same_js(text) + (
            "const R=[];R.push(PICK(['p7']),GO(),PICK(['p0']),GO(),PICK(['p4']),GO(),PICK(['p5','p7']),GO());"
            "HID.add('p6');PICK(['p5']);R.push(GO());HID.clear();"
            # an entity by its own error; another card than the selection's has no button
            "R.push(PICK(['e3']));infoMode='world';R.push(BTN());infoMode='sel';R.push(GO());"
            # a path node with an error and one without, as before
            "NODE={A:{n:2,kinds:[new Map([['ow','one-way paths']]),new Map()]},im:new Map([[6,0],[7,1]]),kinds:new Map()};R.push(PICK(['e7']));"
            "NODE.kinds=NODE.A.kinds[0];R.push(PICK(['e6']),GO());NODE=null;"
            # copies only Modify has, alike but for the targetname: the map's one is stacked with both
            "const row=id=>({id:id,kv:[['classname','static_item_crate'],['model','static/crate.tik'],['origin','0 700 0']]});"
            "MOD.ents=[row(7),row(8)];R.push(PICK(['e5']),GO(),[MOD.sel,MOD.multi.size]);"
            # nothing is picked while something is being moved
            "MOD.placing={};R.push(GO());process.stdout.write(JSON.stringify(R));"))
        same, plane, none = ["Same error", "Same error", ""], "same plane, flickers", "Select a brush, an entity or a path node that has an error first"
        shape = "same shape as another brush"
        self.assertEqual(out, [
            [["", "", ""], []], [["p7"], none],
            [same, ["duplicate brush"]], [["p0", "p1", "p2", "p3"], "4 brushes with: duplicate brush"],
            [same, [shape]], [["p2", "p3", "p4"], "3 brushes with: " + shape],
            [same, [plane]], [["p5", "p6"], "2 brushes with: " + plane],
            [["p5"], "1 brush with: %s (1 more isn't shown)" % plane],
            [same, ["model not in the paks"]], ["Same error", "", ""], [["e3", "e4"], "2 entities with: model not in the paks"],
            [["grey Same error", "", ""], []],
            [same, ["one-way paths"]], [["e6"], "1 path node with: one-way paths"],
            [same, ["stacked entity"]], [["e5"], "3 entities with: stacked entity"], [0, 1],
            [["e5"], "Finish moving or trimming first"]])

    def test_same_error_of_an_entitys_brushes(self):
        """An entity whose brush has an error has the button too, and the brush is what is picked; a
        brush of a copied entity picks the entities. Same errors when there is more than one."""
        e, box = self.ent, edit__box_faces
        def crate(x, *kv): return ('{\n"classname" "func_crate"\n"origin" "%d 32 32"\n' % (x + 32) + "".join('"%s" "%s"\n' % k for k in kv)
                                   + "{\n%s\n}\n{\n%s\n}\n}\n" % (box((x, 0, 0), (x + 64, 64, 64), "a/one"), box((x, 0, 0), (x + 64, 64, 64), "a/one")))
        text = e("classname", "worldspawn") + crate(0) + crate(200) + crate(400, ("scale", "2")) + crate(400, ("scale", "2"))
        out = self.run_js(self.same_js(text) + (
            "process.stdout.write(JSON.stringify([PICK(['e1']),GO(),PICK(['p'+primsOfEnt(3)[0]]),GO()]));"))
        self.assertEqual(out[0], [["Same error", "Same error", ""], ["duplicate brush"]])
        self.assertEqual(out[1], [["p%d" % i for i in range(8)], "8 brushes with: duplicate brush"])
        self.assertEqual(out[2], [["Same errors", "Same errors", ""], ["duplicate entity", "duplicate brush"]])
        self.assertEqual(out[3], [["e3", "e4", "p0", "p1", "p2", "p3"], "4 brushes and 2 entities with: duplicate entity, duplicate brush"])

    def test_select_all_brushes_of_several(self):
        """With several things selected the card has Select all brushes, for every brush entity among
        them or with a brush among them; the rest stays selected. Not with one thing selected (its
        card has its own), with one-brush entities only, or once every brush is."""
        e, box = self.ent, edit__box_faces
        def barrel(x, n): return ('{\n"classname" "func_barrel"\n"origin" "%d 32 32"\n' % (x + 32)
                                  + "".join("{\n%s\n}\n" % box((x, 0, 80 * i), (x + 64, 64, 80 * i + 64), "a/one") for i in range(n)) + "}\n")
        text = (e("classname", "worldspawn", box=((-500, 0, 0), (-400, 64, 64))) + barrel(0, 3) + barrel(200, 2) + barrel(400, 1) + barrel(600, 1)
                + e("classname", "light", "origin", "0 500 0"))
        out = self.run_js(self.same_js(text) + (
            "const R=[];for(const k of[['e1'],['e1','e2'],['p1','p4'],['e3','e4'],['p0','e5'],['e5','p0','e1','e3']])R.push(PICK(k)[0][2]);"
            "R.push(ALL(),BTN()[2]);PICK(['p1','p4']);R.push(ALL());infoMode='errs';R.push(PICK(['e1','e2'])[0][2]);"
            "process.stdout.write(JSON.stringify(R));"))
        self.assertEqual(out[:6], ["", "all", "all", "", "", "all"])
        self.assertEqual(out[6:], [[["e5", "p0", "p1", "p2", "p3", "p6"], "4 brushes of 2 entities selected"], "",
                                   [["p1", "p2", "p3", "p4", "p5"], "5 brushes of 2 entities selected"], ""])

    def test_same_error_buttons_page(self):
        """The two buttons stand before Copy on the card, and are set again with every card, every
        selection and every change in what Map errors has found."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        self.assertLess(page.index('id="infoEntBr"'), page.index('id="infoSameErr"'))
        self.assertLess(page.index('id="infoSameErr"'), page.index('id="infoCopy"'))
        for frag in ("$('bSameErr').onclick=$('infoSameErr').onclick=selectSameError;$('infoEntBr').onclick=selectAllEntBrushes;",
                     "$('infoBody').scrollTop=0;selErrBtns();}", "{ERRSEEN=E;if(SEL.size)selErrBtns();}"):
            self.assertIn(frag, page)
        panel = page[page.index("function updateSelPanel(){"):]
        self.assertIn("  selErrBtns();\n", panel[:panel.index("\n}\n")])

    def test_modify_lets_go_on_plain_click_page(self):
        """A plain click on something else lets go of Modify's focus on a map entity, even a changed
        one (a new func_crate with its debristype), unless it is busy; and the Classname box is
        drawn again when Modify's focus changes what it shows."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("  const curBusy=MOD.sel>=0&&modBusy(MOD.sel);",
                     "  else if(cur&&modIsMap(cur)&&(!SEL.size||(!curBusy&&!selHoldsEnt(cur.ei))))sel=null;",
                     "function selHoldsEnt(ei){"):
            self.assertIn(frag, page)
        self.assertNotIn("  else if(cur&&modIsMap(cur)&&!SEL.size)sel=null;", page)
        for frag in ("function edClsShown(){", "  try{ED._clsKey=edClsShown();}catch(_e){ED._clsKey='';}",
                     "if(EON()&&ED._clsKey!==edClsShown()&&!(el&&el.contains(document.activeElement)))edPanel();"):
            self.assertIn(frag, ed)
        # one function to a name: a second declaration would silently replace the first
        import collections
        names = re.findall(r"^function (\w+)\(", ed, re.M)
        self.assertEqual([n for n, c in collections.Counter(names).items() if c > 1], [])

    def test_new_brush_entity_origin_page(self):
        """A brush entity the editor makes (Classname on the world's brushes, New) gets an "origin"
        key as EA's maps give every one: the game turns a brush entity about its origin, and with
        none that is the world's 0 0 0, so a crate far from it jumped about when shot. A crate,
        barrel, script_object or rotating door with no origin and no origin brush is flagged over
        Class specs with a button that writes one at its middle (Modify's anchor)."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edOriginFor(P,needBrush){", "  if(needBrush&&!ob)return null;",
                     "    if(r.origin){ob=[0,1,2].map(k=>(a[k]+b[k])/2);continue;}",
                     # a rotating door gets one only from an origin brush (its middle isn't its hinge)
                     "    const ne=MAP.nMap,org=WORLDLIKE[cl]?null:edOriginFor(prims,cl==='func_rotatingdoor');",
                     # an origin brush moved or drawn into an entity with a key: the key goes to its middle
                     "function edOriginKeyOp(ei,mid){", "  const obi=ti>0?P.find(pi=>SC.prims[pi].origin):undefined;",
                     "  if(ei>0&&faces.length&&faces.every(f=>/(^|\\/)origin$/i.test(f.tex))){const b=edBounds(faces);kop=edOriginKeyOp(ei,",
                     # the class as Modify has it
                     "!ED_ORIGIN_TURNS[String(edClsOf(ei)).toLowerCase()])return false;",
                     "\"classname\" \"'+cls+'\"\\n'+(org?'\"origin\" \"'+org.map(fmt).join(' ')+'\"\\n':'');",
                     "  const org=edOriginFor(P);",
                     "\"classname\" \"script_object\"'+nl+(org?'\"origin\" \"'+org.map(fmt).join(' ')+'\"'+nl:'');",
                     "function edNoOrigin(ei){", "function edNoOriginAll(){", "function edGiveOrigin(L){",
                     "    const o=brOk(ei)?brInfo(ei).anchor:edOriginFor(primsOfEnt(ei));if(!o)continue;",
                     "    ops.push({at:b+1,del:'',ins:'\\n\"origin\" \"'+o.map(fmt).join(' ')+'\"',sel:null});}",
                     "  h+=edNoOriginHtml();\n  h+=edTurnHtml();\n  h+=edSpecHtml();",
                     "  on('bEdOrg',()=>{const S=edNoOriginSel();", "  on('bEdOrgAll',()=>edGiveOrigin(edNoOriginAll()));"):
            self.assertIn(frag, ed)
        # what the page tells of an entity with no origin: the game's is 0 0 0
        for frag in ("how:how,exact:!!inf.originBrush,none:!inf.originBrush&&!o};",
                     "  if(b.none)sm.push('No \"origin\" key or origin brush: in the game it turns about the world\\'s 0 0 0",
                     "    if(b.none&&X.hasGeo)h+='<div class=\"note\">In the game its origin is 0 0 0"):
            self.assertIn(frag, page)
        self.assertNotIn("how='the middle of its brushes, where the compiler puts its origin';", page)

    def test_origin_row_select_all_values_page(self):
        """Class specs' origin warning works on the selection (one entity or many) with Select all
        beside Origin at its middle; the crate's, barrel's, script_object's or rotating door's
        "origin" is a row of its own (wiggle / turn / hinge origin) that writes the key into the
        text and leaves the brushes where they are; the "more" list's origin (which would move it)
        is left out for them; a one-brush entity's key follows its brush when it is moved; the
        keys that take one of a few values list them in their tooltips; and a class whose event
        says something other than the shared one keeps its own description."""
        import json
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edNoOriginEvery(only){", "function edNoOriginAll(){return edNoOriginEvery(['func_crate','func_barrel']);}",
                     "function edNoOriginSel(){", "  const L=c.ents.filter(edNoOrigin);if(!L.length)return null;",
                     "  h+=edBtn('bEdOrgSel','Select all ('+every.length+')',",
                     "  if(all.some(ei=>!S.fix.includes(ei)))h+=",
                     "function edSelectNoOrigin(){", "  for(const ei of L)for(const pi of primsOfEnt(ei)){const k=edKeyOfPrim(pi);if(k)SEL.add(k);}",
                     "  on('bEdOrgSel',edSelectNoOrigin);",
                     # the selection stays over a change to an entity's keys
                     "function edSelKeep(){return{k:[...SEL],s:ED.sel?{ei:ED.sel.ei,bn:ED.sel.bn}:null};}",
                     # the origin row
                     "const ED_ORIGIN_NAMES={func_crate:'wiggle origin',func_barrel:'wiggle origin',script_object:'turn origin',func_rotatingdoor:'hinge origin'};",
                     "function edOriginRow(ei){", "  const d=edEntDelta(ei),key=parseVec(e.kvl.origin,3);",
                     "  else if(door)how='No key yet, so the game swings it about 0 0 0",
                     "  if(!m){if(e.kvl.origin!=null)throw new Error(",
                     "  const cut=D.srcText.slice(at-2,at)==='\\r\\n'?2:D.srcText[at-1]==='\\n'?1:0;",
                     "function edOriginSet(ei,v,quiet){", "    kv='\"origin\" \"'+a.map((x,k)=>fmt(x-d[k])).join(' ')+'\"';}",
                     "  if(inf&&inf.originBrush)throw new Error('its origin brush sets where it turns",
                     "  const keys=g=>turns?g.keys.filter(k=>k.n.toLowerCase()!=='origin'):g.keys;",
                     "  if(turns)h+=edOriginRow(ei);",
                     "    inp.addEventListener('change',()=>later(inp.value,true));});}",
                     # it waits for the press that took the focus away, and for a view drag to end
                     "      edRun(()=>edOriginSet(ei,v,quiet))();};setTimeout(go,0);};",
                     "      if(EDDRAG){if(n++<600)setTimeout(go,100);",
                     # only Enter takes the focus back to the field
                     "  if(!quiet)try{const inp=document.querySelector('input[data-orgset]');",
                     # a one-brush entity's key moves with its brush
                     "function edSoleKeyOp(ei,o){", "  if(!(ei>0)||isWorldlike(ei)||primsOfEnt(ei).length!==1)return null;",
                     "    if(q.kind===0)edMoveBrush(q.pr,q.ei,o,ED.lock!==false,",
                     "  edMoveBrush(pr,ED.sel.ei,d,$('edLock').checked,",
                     # a one-patch entity's key moves with its patch
                     "        edDoMany([{at:q.pr.ts,del:D.srcText.slice(q.pr.ts,q.pr.te),ins:edPatchNewText(q.pr,P),sel:null},kop],",
                     "      else{edPatchCheck(P);const K=edSelKeep();",
                     # trigger_hurt deals crush with no key, so "all" isn't one of its values
                     "  'TriggerHurt.damagetype':['The kind of damage it does; crush with no key:',CSPEC_MOD.replace('all (any kind: the default), ','')],",
                     # what the values mean
                     "const CSPEC_VALS={", "'CrateObject.debristype':", "'BarrelObject.barreltype':", "'Door.doortype':",
                     "'Trigger.multifaceted':", "'Entity.damage_type':", "const CSPEC_FLAGS={", "const CSPEC_FLAGS_ALL=[[256,'NOT_EASY'",
                     "function cspecValHelp(gc,cls,k,cur){",
                     "  const row=(k,gc)=>{const v=val.get(k.n.toLowerCase()),vh=cspecValHelp(gc,cls,k.n,v),",
                     "cspecValHelp:cspecValHelp,"):
            self.assertIn(frag, ed)
        # the editor's own tooltip quotes are escaped (a raw " in title="..." cut it short)
        self.assertNotIn("edBtn('bEdOrgAll','Every crate and barrel ('+all.length+')','Give", ed)
        # the class's own description, and More info's lists
        for frag in ("    const K=[];for(const[k,sig,v,own]of C.classes[c].k){",
                     "      const d=own||ev.d;",
                     "EA.cspecValHelp(g.c,e.kvl.classname||e.cls,k.n,v)"):
            self.assertIn(frag, page)
        with open(os.path.join(BIN, "data", "class_specs.json"), encoding="utf-8") as f:
            cs = json.load(f)
        own = {k[0]: k[3] for k in cs["classes"]["WindowObject"]["k"] if len(k) > 3}
        self.assertEqual(own.get("debristype"), "Sets the debris type of the Window")
        own = {k[0]: k[3] for k in cs["classes"]["SlidingDoor"]["k"] if len(k) > 3}
        self.assertEqual(own.get("speed"), "Sets the speed of the sliding door.")
        gen = open(os.path.join(ROOT, "tools", "make_class_specs.py"), encoding="utf-8").read()
        self.assertIn('keys.append([k, sig, ver, doc] if doc != rec[sig]["d"] else [k, sig, ver])', gen)

    def test_texture_mirror_page(self):
        """Mirror left-right / up-down on a brush face keeps the picture where it is: it mirrors about
        the face's middle (a scale below 0 alone slides it), the shift stays in its repeat so
        mirroring twice gives the same numbers (not on a clampmap's clamped side), Fit keeps a
        mirror, and the buttons sit before Same faces."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("  else if(op==='fh'||op==='fv'){",
                     "    const a=op==='fh'?0:1,old=f.sc[a]||1;f.sc[a]=-old;",
                     "    let w=null;try{w=edCheck(fs).ws[k];}catch(_e){w=null;}",
                     "size=te&&!te.standin&&!(te.f&TF_MISSING)&&!((te.cm|0)&(a+1))?[te.w,te.h][a]:0;",
                     "      const d=(lo+hi)/old,was=f.sh[a];let v=was+d;",
                     "let r=(((v-base)%size)+size)%size;if(size-r<1e-4)r=0;v=base+r;}",
                     # Fit keeps a mirror
                     "    const sg=f.sc.map(v=>v<0?-1:1);",
                     "    f.sh=[-(sg[0]<0?b:a)/f.sc[0],-(sg[1]<0?dd:cc)/f.sc[1]]",
                     "fh:'mirrored left-right',fv:'mirrored up-down',",
                     "edBtn('bTxFh','↔',", "edBtn('bTxFv','↕',",
                     # Slide's lock, shown only while Slide is on
                     "(ED.txAdj==='slide'?'<span style=\"display:inline-flex;gap:4px;align-items:center;white-space:nowrap\">lock slide '+",
                     "lk('bTxLkH',ED.slideLock==='h','↔',", "lk('bTxLkV',ED.slideLock==='v','↕',",
                     # the lock limits the drag on the face pressed; every face takes that same move
                     "function edSlideDrag(dd,V,n){", "  const u=vcross(n,hold),k=vdot(go,u);",
                     "return Math.abs(m)<1e-6?sh[a]:Math.round((sh[a]-m)*10)/10;",
                     "      const dd=edSlideDrag(vsub(P,P0),V0,n);", "      const dd=edSlideDrag(vsub(P,P0),L.V0,n);",
                     "      for(const t of T){t.f.sh=edSlideShift(t.sh,t.V0,dd);t.f.rot=t.rot;}",
                     "  if(ED.txAdj!=='slide')ED.slideLock=null;",
                     "then fit, turn, mirror, shift or scale its texture below."):
            self.assertIn(frag, ed)
        # off the face row, and before Same faces on the row below
        face_row = ed[ed.index("h+=edRow('face '+edBtn('bTxFit'"):]
        face_row = face_row[:face_row.index("edRow('shift '")]
        self.assertNotIn("bTxFh", face_row)
        # the Texture tool's row: Same faces first, then mirror, then lock slide
        row = ed[ed.index("  if(ED.tool==='texture'){\n    const lk="):]
        row = row[:row.index("lock slide")+400]
        self.assertLess(row.index("edBtn('bEdSame','Same faces',"), row.index("mirror '+"))
        self.assertLess(row.index("mirror '+"), row.index("lock slide '+"))
        self.assertLess(ed.index("edBtn('bTxNat','Natural',"), ed.index("edBtn('bTxFh','↔',"))
        self.assertNotIn("op==='fh')f.sc[0]=-f.sc[0]", ed)

    def test_seamless_page(self):
        """Seamless sits on the face row after x2 and /2, greyed out until two touching faces with the
        same texture are selected, and is one of the texture buttons whose clicks are added up into
        one Undo. The face selected first is the one the others follow."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("edBtn('bTxDn','÷2','Half as big')+edSeamBtn())+",
                     "function edSeamBtn(){const why=edSeamWhy();", "(why?' disabled':'')",
                     "bTxSeam:'seam'};", "seam:'seamless'};",
                     "    if(op==='seam')q.seam=edSeamRun(q,next);",
                     "  if(q.T){if(op==='seam')throw new Error(",
                     # a common/ tool texture is never laid on
                     "if(!w||f.tm||/^common\\//.test(tex))continue;",
                     # whole repeats only where the picture repeats
                     "size:ok?[cm&1?0:te.w||64,cm&2?0:te.h||64]:[0,0]",
                     # the order the faces were selected in is kept
                     "function edFacesOrder(){const S=edFaceSet();return S?[...S]:edFacesPicked();}",
                     "ED.faceOnly&&edPrim()?edFacesOrder():null;", "set=new Set(edFacesOrder());",
                     "q.first={pi:pi,k:q.entire?ED.face:edFacesOrder()[0]};",
                     "if(!_seamWhy||_seamWhy.map!==MAP||_seamWhy.sig!==sig){"):
            self.assertIn(frag, ed)

    def test_brush_entity_back_to_world_page(self):
        """A brush entity's brushes go back into the world (Classname worldspawn, or Move into the
        world with all of them selected): copied where Modify shows them, the entity deleted as
        Modify's Delete does (no renumbering), and Map errors leaves deleted entities out."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("function edEntsToWorld(whole,rest){", "    if(ti===0){whole.push(ei);continue;}",
                     "  if(whole.length)return edEntsToWorld(whole,items.filter(x=>!whole.includes(x.ei)));",
                     "  if(world&&ents.length){edEntsToWorld(ents.filter(ei=>!MOD.ents.some(m=>m.ei===ei&&m.del)),[]);return;}",
                     "  for(const ei of whole)modRowFor(ei).del=true;",
                     "for(const pr of e.prims){if(!pr)continue;if(edIsOriginBrush(pr)){org++;continue;}put(pr,ei,d);}",
                     "  const alone=!worldIn&&ents.length===2&&full.length===1;",
                     "edMoveText(D.srcText.slice(x.pr.ts,x.pr.te),vsub(edEntDelta(x.ei),dt))",
                     "edMoveText(D.srcText.slice(x.pr.ts,x.pr.te),edEntDelta(x.ei))",
                     "L.unshift({c:'worldspawn',",
                     "type its class in Classname above and press Enter",
                     # a moved entity keeps its move when its brushes (so its middle) change
                     "moved.set(m,brDelta(m));", "      if(o===ko(m.orig)){if(a!==o){put(m.kv,a);put(m.orig,a);}continue;}",
                     "      put(m.orig,a);put(m.kv,A.map((v,k)=>fmt(v+d[k])).join(' '));"):
            self.assertIn(frag, ed)
        self.assertNotIn("don\'t go back into the world here", ed)
        for frag in ("function modGone(){", "if(m.del&&m.ei!=null&&MAP.ents[m.ei]&&MAP.ents[m.ei].prims.some(Boolean))S.add(m.ei);",
                     "g=brushDupGroups(errScene(),MAP,ei=>M.gone.has(ei));",
                     "if(SAMEPL.sc===SC&&(SAMEPL.gk===gk||D.gk!==errMod().gk))return SAMEPL;", "(a,b)=>(D.of.has(a)&&D.of.get(a)===D.of.get(b))||twin(SC.prims[a].ent,SC.prims[b].ent),ei=>M.gone.has(ei));"):
            self.assertIn(frag, page)

    def test_stacked_and_held_copies_page(self):
        """Map errors tags stacked entities and their cards link to each other; a Copy still
        following the mouse isn't saved, compiled or kept in the recovery copy; a selected entity
        Modify draws elsewhere leaves no box where it was."""
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        self.assertIn("function stackedEnts(sc,map,L){", core)
        for frag in ("function entDups(){", "&&!l[0].k.targetname)out.push(...l.slice(1));", "function entErrHtml(key){", "function selectEntDupCopies(geo){",
                     "const xd=e.target.closest('[data-selentdups]');if(xd){selectEntDupCopies(xd.getAttribute('data-selentdups')==='1');return;}",
                     "const ms=e.target.closest('[data-modsel]');", "+entErrHtml('e'+ei);", "h+=entErrHtml('n'+m.id);", "h+=entErrHtml('e'+p.ent);",
                     "'stacked: '+(dup.length?'':'entities ')",
                     "function modChanged(paths){if(paths)paDirty();errStale();", "function modRender(){\n  errStale();\n",
                     "function errStale(){ERRMOD.sc=null;ENTDUP.sc=null;}", "why||'not built'));errStale();",
                     "function modNewEnts(){return MOD.ents.filter(m=>!modIsMap(m)&&!modCopyHeld(m));}",
                     "function modEntsText(){return modNewEnts().map(modText).join('\\n')+'\\n';}",
                     "  const add=modNewEnts();\n", "  const nw=modNewEnts().length,ch=",
                     "  const sets=modSets(),nw=modNewEnts();", "  const snap=un?modKeptSnap():null,key=",
                     "if(X.ei===0||!X.box||MOD_HID.has(X.ei))continue;"):
            self.assertIn(frag, page)
        for frag in ("  const add=modNewEnts();", "!modSets().length&&!modNewEnts().length){",
                     "  const snap=un?modKeptSnap():null,br="):
            self.assertIn(frag, ed)
        self.assertNotIn("MOD.ents.filter(m=>!modIsMap(m));\n  if(add.length)", ed)

    def test_map_errors_page(self):
        """The button is Map errors (its id and saved option as they were), its click and tooltip count
        everything found, moved brush entities are checked where Modify has them, and the build tells
        the page which models the paks don't have."""
        import collections
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in (">Map errors</button>", "$('bBrErr').onmouseenter=errTip;", "const L=BRERR?errCounts():[];",
                     "const g=doorGeom(d);posedNote(d,X);", "function errScene(){",
                     '"nomdl": sorted(p for p, why in mb.failed.items() if why == "not found in the paks") if mb else [],',
                     'raise ValueError("not found in the paks")', 'fail("not found in the loaded paks")',
                     "SIM.fail.get(p)==='not found in the loaded paks'"):
            self.assertIn(frag, page)
        self.assertNotIn("Brush errors", page)
        self.assertIn("modGeoMove=function(m){if(!brRow(m)||m.del)return null;const d=brDelta(m);", ed)
        names = re.findall(r"^(?:async )?function (\w+)\(", page, re.M)
        self.assertEqual([n for n, c in collections.Counter(names).items() if c > 1], [])

    def test_page_parts(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        for frag in ("function dupFaceDiff(sc,map,ra,rb){", "const exactly=(a,b)=>{const D=dupFaceDiff(sc,map,a.r,b.r);return!!D&&D.length===0;};",
                     "if(g.tag==null)g.tag=dupTagText(g);", "function dupDiffHtml(pi,pj){",
                     "+other.map(j=>link(j)+' differs '+dupDiffHtml(pi,j)).join('; ')+'. ';"):
            self.assertIn(frag, page)
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        self.assertIn("function dupFaceDiff(", core)
        self.assertIn("function dupLook(", core)
        for frag in ('<button id="bBrErr"', "'Nodraw','#bBrErr',", "drawBrushIssues2D();",
                     "||(BRERR&&!!SC&&(brushDups().groups.length>0||samePlanes().tags.length>0||entDups().tags.length>0));", "if(BRDUP.sc===SC&&BRDUP.gk===gk)return BRDUP;",
                     "if(gi!=null)h+=dupCardHtml(B.groups[gi],pi0);", "if(e.target.closest('[data-seldups]')){selectDupCopies();return;}",
                     "be:BRERR,", "if('be' in o)BRERR=!!o.be;", "for(const L of dupKinds(g))for(const pi of L.slice(1))", "const b=$('bBrErr');b.classList.toggle('on',BRERR);"):
            self.assertIn(frag, page)


class edit_SurfaceFlags(unittest.TestCase):
    """Edit map's Surface flags (a material and ticks on the selected brushes' faces) and the
    info card's "In the game": what the built-in Compile makes of a brush."""

    def test_page_parts(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        for frag in ("function brushCompiled(faces){", "function contStops(c){", "function brushGameLine(faces){",
                     "h+=brushGameHtml(pr.d.faces,p.ent>0&&!isWorldlike(p.ent));",
                     "if(!(surf&SF_MATERIALS))surf|=0x10000;",
                     # the brush record: the first face's contents, every other face's but detail and structural
                     "else cont|=c&~(0x8000000|0x10000000);",
                     "if(te.standin&&!te.pk&&texWaiting(te.n)"):
            self.assertIn(frag, page)
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("h+=edContHtml();\n  h+=edSurfHtml();", "function edSurfApply(whole,fn,what){",
                     "edSurfApply(true,v=>(v&~SF_MATERIAL)|bit,", "sm.onchange=edRun(()=>{if(sm.value==='')return;edSurfMat(+sm.value);});",
                     "cb.onchange=edRun(()=>edSurfTick(t[0],cb.dataset.all!=='1'));",
                     "if(add&&contStops(sh|add).join()!==contStops(sh).join())", "texWaiting=n=>TXL.want.has(n);"):
            self.assertIn(frag.replace("\n", "\n" if "\r\n" not in ed else "\r\n"), ed)
        # every tick is a flag the game reads off a brush side; the material goes on whole brushes
        self.assertIn("[0x20,'no marks',", ed)
        self.assertIn("[2,'slick',", ed)
        self.assertIn("[1,'no fall damage',", ed)
        self.assertNotIn("'ladder','", ed)


class edit_Retexture(unittest.TestCase):
    """A new texture on a face: its contents number keeps only detail and structural (a
    decompiled clip's solid and playerclip go), and an invisible clip given another one
    with no material keeps its material and no marks. The page knows every stock common/
    shader (D.csh) before its picture comes, so this works the first time."""

    def test_page_parts(self):
        import mohaa_map_page as P, mohaa_map_view as MV
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("const SF_NOMARKS=0x20, CONT_BUILD=0x8000000|0x10000000;",
                     "f.cont=((f.cont|0)&(CONT_BUILD|(texContents(texFor(tx)||{})&CONT_LIQ?CONT_LIQ:0)))|0;",
                     "const carry=was.includes('nodraw')&&now.includes('nodraw')&&!newMat?"):
            self.assertIn(frag, ed)
        self.assertIn("const cs=D&&D.csh&&D.csh[k];", open(P.__file__, encoding="utf-8").read())
        self.assertIn('"csh": mapv_common_shaders(shaders),', open(MV.__file__, encoding="utf-8").read())

    def test_common_shader_table(self):
        import mohaa_map_view as MV
        sh = MV.parse_shaders(
            "textures/common/weapon\n{\nsurfaceparm nodamage\nsurfaceparm nodraw\nsurfaceparm noimpact\n"
            "surfaceparm nonsolid\nsurfaceparm weaponclip\n}\n"
            "textures/common/metalclip\n{\nsurfaceparm metal\nsurfaceparm nodraw\nsurfaceparm trans\n"
            "surfaceparm nomarks\n}\n"
            "textures/walls/brick\n{\nsurfaceparm rock\n}\n", {})
        t = MV.common_shaders(sh)
        self.assertEqual(sorted(t), ["textures/common/metalclip", "textures/common/weapon"])
        w = t["textures/common/weapon"]
        self.assertEqual(w["p"], ["nodamage", "nodraw", "noimpact", "nonsolid", "weaponclip"])
        self.assertEqual(w["cf"] & 0x40000, 0x40000)                  # weaponclip
        self.assertEqual(w["sf"] & 0x80, 0x80)                        # nodraw
        self.assertEqual(t["textures/common/metalclip"]["sf"] & 0x8000, 0x8000)   # metal


class edit_Water(unittest.TestCase):
    """Surface content's water, slime and lava: the brush's solid faces lose their textures, since
    a contents number can't take solid away, and plain water gets the numbers EA's has."""

    def run_js(self, body):
        import shutil, subprocess
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        page = open(P.__file__, encoding="utf-8").read().replace("\r\n", "\n")
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read().replace("\r\n", "\n")
        def part(src, a, b): i = src.index(a); return src[i:src.index(b, i)]
        js = "\n".join([
            part(page, "/*CORE-BEGIN*/", "/*CORE-END*/"),
            part(page, "const CLEARS_SOLID=", "\n"), part(page, "const CF_NAMES=", "function bitNames"), part(page, "function bitNames", "\n"),
            part(page, "const SF_MATERIALS=", "function brushGameHtml"),
            # the page's textures: these, and as a stand-in solid until its shader comes any other
            "const T={'common/nodraw':['nodraw','nonsolid','trans','nomarks','noimpact'],'common/caulk':['nodraw'],'walls/brick':['rock'],",
            "'common/metalclip':['metal','nodraw','trans'],'misc_outside/canal_sludge':['trans','water','nolightmap'],'misc_outside/river':['trans','water'],",
            "'common/waterskip':['water','nodraw','noimpact','nonsolid','trans']},CB={water:0x20,trans:0x20000000};",
            "const texKey=n=>n,TEXI=new Map();for(const n in T)TEXI.set(n,{n:n,p:T[n],cf:T[n].reduce((a,x)=>a|(CB[x]||0),0),",
            "sf:T[n].reduce((a,x)=>a|(SF_NAMES.find(s=>s[1]===x)||[0])[0],0)});const texFor=n=>TEXI.get(n)||{n:n};",
            "let box='';const $=()=>({value:box}),D={},edTexName=n=>n,fmt=String;",
            part(ed, "const SF_MATERIAL=", "function edTexPainting"), part(ed, "// ---- Surface content:", "function edContHtml(){"),
            # a box 64 x 64 x 32: four walls, floor, top
            "const box6=(tx,cont,flags)=>[[0,0,0,0,1,0,0,1,1],[64,0,1,64,1,1,64,1,0],[0,0,1,1,0,1,1,0,0],[0,64,0,1,64,0,1,64,1],[0,0,0,1,0,0,1,1,0],[0,0,32,0,1,32,1,1,32]]",
            ".map((p,i)=>({p:p,tex:Array.isArray(tx)?tx[i]:tx,cont:cont|0,flags:flags|0}));",
            "const N='common/nodraw',S='misc_outside/canal_sludge',six=t=>[N,N,N,N,N,t];",
            "const make=(fs,k)=>{edLiqFaces(fs,ED_LIQ[k]);const B=brushCompiled(fs);return[fs.map(f=>f.tex),fs.map(f=>f.cont),fs.map(f=>f.flags),bitNames(B.cont,CF_NAMES).join(' '),edContNow(fs)];};",
            "const out={};", body, "process.stdout.write(JSON.stringify(out));"])
        with tempfile.TemporaryDirectory() as td:
            path = os.path.join(td, "water.js")
            with open(path, "w", encoding="utf-8") as f: f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout)

    def test_a_solid_brush_becomes_water(self):
        N, S, EA = "common/nodraw", "misc_outside/canal_sludge", 0x28000000
        out = self.run_js("""
out.caulk=make(box6('common/caulk'),'water');
out.clip=make(box6('common/metalclip',671416321,32928),'water');
out.half=make(box6(['common/caulk','common/caulk','common/caulk','common/caulk','common/caulk','misc_outside/river']),'water');
box='misc_outside/river';out.box=make(box6('walls/brick'),'water');
box='common/waterskip';out.skip=make(box6('walls/brick'),'water');box='walls/brick';
out.unseen=make(box6(N),'water');
out.slime=make(box6('walls/brick'),'slime');out.lava=make(box6('walls/brick'),'lava');
const s=box6('walls/brick');make(s,'slime');out.back=make(s,'water');""")
        # just as EA's: detail translucent on every face, the water from the top's own texture
        for k, top in (("caulk", S), ("clip", S), ("half", "misc_outside/river"), ("box", "misc_outside/river"), ("skip", S), ("back", S)):
            self.assertEqual(out[k], [[N] * 5 + [top], [EA] * 6, [0] * 6, "water detail translucent", "water"], k)
        # nodraw all round stays unseen, and there the number has to say water
        self.assertEqual(out["unseen"], [[N] * 6, [EA | 0x20] * 6, [0] * 6, "water detail translucent", "water"])
        self.assertEqual(out["slime"][1:], [[EA | 0x10] * 6, [0] * 6, "slime water detail translucent", "slime"])
        self.assertEqual(out["lava"][1:], [[EA | 0x8] * 6, [0] * 6, "lava water detail translucent", "lava"])

    def test_the_list_shows_what_the_game_gets(self):
        out = self.run_js("""
out.ea=edContNow(box6(six(S),671088640));out.tex=edContNow(box6(six(S)));out.num=edContNow(box6(N,671088672));
out.solid=[edContNow(box6(['common/caulk','common/caulk','common/caulk','common/caulk','common/caulk',S])),edContNow(box6('common/caulk',671088672))];
out.wall=edContNow(box6('walls/brick',1));out.detail=edContNow(box6('walls/brick',671088640));
// a new texture: slime stays under another water texture only
const f={tex:S,cont:671088656,flags:0},g=Object.assign({},f);edRetex(f,'misc_outside/river');edRetex(g,'walls/brick');out.retex=[f.cont,g.cont];""")
        self.assertEqual(out, {"ea": "water", "tex": "shader", "num": "water", "solid": ["solidliq", "solidliq"], "wall": "structural",
                               "detail": "detailtrans", "retex": [0x8000010, 0x8000000]})

    def test_the_page_knows_water_textures_and_foliageclip(self):
        import mohaa_map_view as MV
        sh = MV.parse_shaders("textures/misc_outside/pond\n{\nsurfaceparm trans\nsurfaceparm water\n}\n"
                              "textures/walls/brick\n{\nsurfaceparm rock\n}\n"
                              "textures/common/foliageclip\n{\nsurfaceparm nonsolid\nsurfaceparm shootonly\nsurfaceparm trans\n}\n", {})
        t = MV.common_shaders(sh)
        self.assertEqual(sorted(t), ["textures/common/foliageclip", "textures/misc_outside/pond"])
        self.assertEqual(t["textures/misc_outside/pond"]["cf"], 0x20000020)
        self.assertEqual(t["textures/misc_outside/pond"]["g"], "liquid")
        self.assertEqual(t["textures/common/foliageclip"]["cf"], 0x20100000)
        # every compiler build knows foliageclip's surfaceparm, or shots would rustle no leaves
        for d in sorted(os.listdir(os.path.join(BIN, "ommap"))):
            for f in os.listdir(os.path.join(BIN, "ommap", d)):
                with open(os.path.join(BIN, "ommap", d, f), "rb") as fh: self.assertIn(b"shootonly", fh.read(), d)


class edit_HideChanged(unittest.TestCase):
    """Hide, its Undo and Redo, Show all and the squares in Modify and Find are one thing for an
    entity changed or added in Modify: out of sight and its row red, or neither."""

    def test_every_way_to_hide_and_show(self):
        import shutil, subprocess
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        page = open(P.__file__, encoding="utf-8").read().replace("\r\n", "\n")
        def fn(name):
            i = page.index("\nfunction " + name + "(") + 1; j = page.index("{", page.index(")", i)); d = 0
            for k in range(j, len(page)):
                d += {"{": 1, "}": -1}.get(page[k], 0)
                if d == 0: return page[i:k + 1]
        names = ("hideStep showAgain hideReady hidRows hidCount hideSelection unhideAll undoHide redoHide toggleHideEnts "
                 "modHid modDrawn modSeen entSeen modHideSync modToggleHide modBusy modIsSel modSelEnts modEdited").split()
        js = "\n".join([
            "const ENTS=[{},{},{},{}],MAP={ents:[{},{},{},{}]},hidEnt=new Set(),hidPrim=new Set(),SEL=new Set(),HIDE_UNDO=[],HIDE_REDO=[],REDO_KINDS=[];",
            "let _hideRedoing=false,MOD_HID=new Set(),hiddenMask=0,gl=null,lineDirty=false,said='';const C_NEWENT=0;",
            # 1 and 2 changed in Modify, 3 as the map has it; two new entities
            "const kv=(o)=>[['classname','x'],['origin',o]];",
            "const MOD={ents:[{id:1,ei:1,kv:kv('1 0 0'),orig:kv('0 0 0')},{id:2,ei:2,kv:kv('2 0 0'),orig:kv('0 0 0')},{id:3,kv:kv('3 0 0')},{id:4,kv:kv('4 0 0')}],"
            "sel:-1,multi:new Set(),edit:-1,trim:false,placing:null};",
            "const flash=m=>{said=m;},flashWarn=flash,modName=m=>'n'+m.id,entName=ei=>'e'+ei,modIsMap=m=>m.ei!=null,modCopyHeld=()=>false,modNewHid=()=>false,",
            "filterNamesOf=()=>'?',whoEnts=()=>'?',rebuildWorld=()=>{},updateSelPanel=()=>{},rebuildMarkers=()=>{},rebuildModels=()=>{},selectionChanged=()=>{},",
            "entVisible=ei=>!hidEnt.has(ei)&&!MOD_HID.has(ei),modChanged=()=>modHideSync(),$=()=>({textContent:'bad text'}),",
            "modTrim=()=>{MOD.trim=false;},modEditClose=()=>{if(!MOD.bad)MOD.edit=-1;};",
        ] + [fn(n) for n in names] + [
            # for each entity: s seen, h hidden; R its row is red
            "const st=()=>[1,2,3].map(ei=>entSeen(ei)?'s':'h').join('')+' '+MOD.ents.map((m,i)=>(modHid(m)?'R':'-')+(modDrawn(i)?'s':'h')).join(' ')+' '+hidCount(),out={};",
            "modHideSync();out.start=st();",
            "SEL.add('e1');MOD.sel=0;hideSelection();out.hide=st();out.left=[SEL.size,MOD.sel];",
            "undoHide();out.undo=st();redoHide();out.redo=st();",
            "modToggleHide(0);out.square=st();undoHide();out.squareUndo=st();",
            "toggleHideEnts([1],'x');out.find=st();toggleHideEnts([1],'x');out.findHide=st();unhideAll();out.all=st();undoHide();out.allUndo=st();unhideAll();",
            # hidden by its square in Modify, shown by Find's
            "modToggleHide(1);out.modSquare=st();toggleHideEnts([2],'x');out.findShows=st();",
            # rows picked in Modify only (the map's selection doesn't have them), a new one, a brush and a plain entity
            "SEL.clear();SEL.add('p7');SEL.add('e3');MOD.sel=0;MOD.multi=new Set([MOD.ents[1],MOD.ents[2],MOD.ents[3]]);hideSelection();",
            "out.many=st();undoHide();out.manyUndo=st();",
            # being trimmed, edited, edited with text that can't be read, moved
            "MOD.trim=true;MOD.sel=0;hideSelection();out.trim=[MOD.trim,st()];unhideAll();",
            "MOD.trim=true;MOD.sel=0;toggleHideEnts([1],'x');out.trimFind=[MOD.trim,st()];unhideAll();",
            "MOD.sel=0;MOD.edit=0;hideSelection();out.edit=[MOD.edit,st()];unhideAll();",
            "MOD.sel=0;MOD.edit=0;MOD.bad=true;hideSelection();out.bad=[said,st()];MOD.edit=-1;",
            "MOD.sel=0;MOD.placing={move:0};hideSelection();out.move=[said.slice(0,22),st()];",
            "process.stdout.write(JSON.stringify(out));"])
        with tempfile.TemporaryDirectory() as td:
            path = os.path.join(td, "hide.js")
            with open(path, "w", encoding="utf-8") as f: f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        o = json.loads(r.stdout)
        shown, one, two = "sss -s -s -s -s 0", "hss Rh -s -s -s 1", "shs -s Rh -s -s 1"
        for k in ("start", "undo", "square", "find", "all", "findShows", "manyUndo"): self.assertEqual(o[k], shown, k)
        for k in ("hide", "redo", "squareUndo", "findHide", "allUndo"): self.assertEqual(o[k], one, k)
        self.assertEqual(o["left"], [0, -1])
        self.assertEqual(o["modSquare"], two)
        self.assertEqual(o["many"], "hhh Rh Rh Rh Rh 6")
        self.assertEqual(o["trim"], [False, one]); self.assertEqual(o["trimFind"], [False, one]); self.assertEqual(o["edit"], [-1, one])
        self.assertEqual(o["bad"], ["Not hidden: bad text (Edit parameters)", shown])
        self.assertEqual(o["move"], ["Finish moving it first", shown])


class edit_EyedropperContent(unittest.TestCase):
    """The eyedropper takes a brush face's contents and surface flags numbers with its texture.
    The whole brush gets them as they were taken; one face gets only the flags that are its own."""

    def test_page_parts(self):
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("tile=edTileAt(h);surf=edSurfAt(h);", "t=edTileAt(h);s=edSurfAt(h);",   # the button, Alt+click
                     "ED.hold={tx:tx,tile:tile||null,surf:surf||null};",
                     "ED.hold={tx:tx,tile:tile||null};",                    # Browse and tool textures: none held
                     "edTexApplyAll(tx,null,edSurfHeld(tx));", "if(sf)edSurfLay(f,sf,true);",
                     "if(sf)edSurfLay(f,sf,false);", 'id="edHoldSf"'):
            self.assertIn(frag, ed)

    def test_what_a_brush_gets(self):
        import shutil, subprocess, re
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read().replace("\r\n", "\n")
        page = open(P.__file__, encoding="utf-8").read().replace("\r\n", "\n")
        def fn(src, name):
            i = src.index("function " + name + "("); j = src.index("{", i); d = 0
            for k in range(j, len(src)):
                d += {"{": 1, "}": -1}.get(src[k], 0)
                if d == 0: return src[i:k + 1]
        def const(src, name):
            return re.search(r"^const " + name + r"=.*?;[^\n]*$", src, re.S | re.M).group(0)
        js = "\n".join([
            const(page, "SF_NAMES"), const(ed, "SF_MATERIAL"), const(ed, "SF_NOMARKS"), const(ed, "CONT_DETAIL"), const(ed, "CONT_LIQ"),
            const(ed, "SURF_TICKS"), const(page, "SF_MATERIALS"),
            "const CLEARS_SOLID=new Set(['nonsolid','trans']),texWaiting=()=>false,isWorldlike=()=>false;",
            # the shaders as the paks have them: surfaceparms, contents and surface flags
            "const T={'common/weapon':{p:['nodamage','nodraw','noimpact','nonsolid','weaponclip'],cf:0x40000,sf:0x891},"
            "'common/metalclip':{p:['metal','nodraw','nomarks','trans'],cf:0x20000000,sf:0x80a0},"
            "'wall':{p:[],cf:0,sf:0},'crate':{p:['wood'],cf:0,sf:0x4000}},texFor=t=>T[t];",
            fn(page, "texContents"), fn(page, "brushCompiled"),
            fn(ed, "edRetex"), fn(ed, "edSurfLay"), fn(ed, "edBlocksVis"),
            "const D=' +surfaceparm detail'.trim(),mk=(tex,cont,flags,extra)=>[0,1,2,3,4,5].map(()=>({tex,cont,flags,extra:extra||''}));",
            "const lay=(fs,tx,s,ks)=>{for(const k of ks||[0,1,2,3,4,5]){edRetex(fs[k],tx);if(s)edSurfLay(fs[k],s,!ks);}"
            "return[[...new Set(fs.map(f=>[f.tex,f.cont,f.flags,f.extra].join(' ').trim()))],edBlocksVis(0,fs),edBlocksVis(3,fs)];};",
            "const W={cont:671350784,flags:34993},C={cont:134217729,flags:16416},S={cont:1,flags:65536};",
            "process.stdout.write(JSON.stringify({clip:lay(mk('common/metalclip',671416321,32928,D),'common/weapon',W),"
            "again:lay(mk('common/weapon',134217728,32800,D),'common/weapon',W),"
            "plain:lay(mk('common/metalclip',671416321,32928,D),'common/weapon',null),"
            "wall:lay(mk('wall',1,65536),'crate',C),face0:lay(mk('wall',1,65536),'crate',C,[0]),"
            "solid:lay(mk('crate',134217729,16384,D),'wall',S)}));"])
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "drop.js")
            with open(path, "w", encoding="utf-8") as f: f.write(js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-800:])
        out = json.loads(r.stdout)
        same = "common/weapon 671350784 34993 +surfaceparm detail"
        self.assertEqual(out["clip"][0], [same])                       # a metalclip made the brush taken from
        self.assertEqual(out["again"][0], [same])                      # and one that had the texture already
        self.assertEqual(out["plain"][0], ["common/weapon 134217728 32800 +surfaceparm detail"])  # chosen, not taken
        self.assertEqual(out["wall"], [["crate 134217729 16416"], False, False])      # a wall made detail
        self.assertEqual(out["face0"][1:], [True, False])              # one face doesn't: the wall still seals
        self.assertEqual(sorted(out["face0"][0]), ["crate 0 32", "wall 1 65536"])      # (the crate's own wood)
        self.assertEqual(out["solid"][0:2], [["wall 1 65536"], True])  # solid again, the word "detail" gone too


class edit_StaticPropsInModify(unittest.TestCase):
    """A .bsp's static props get a Modify row with Edit map on or off (brush entities only with
    it on); Edit parameters is on an entity's info card too; Modify's Alt keys say why they
    can't take what is selected in the view instead of acting on another row."""

    def test_parts(self):
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        self.assertIn("modTakes=function(ei){return _modTakes(ei)||edStaticOk(ei)||(EON()&&brOk(ei));};", ed)
        for frag in ("'<h4>.map source<span class=\"sp\"></span>'+editParamsBtn(ei)+copyBtn(",
                     "const me=e.target.closest('[data-modedit]');if(me){modEditFromCard(+me.getAttribute('data-modedit'));return;}",
                     "function modWhyNot(L){", "function modEditFromCard(ei){",
                     "if(MOD.sel<0||(fe>0&&!modTakes(fe)&&!(cur&&cur.ei===fe))){if(!modSelRefuse(",
                     "Modify can move, turn and scale it)"):
            self.assertIn(frag, page)
        self.assertNotIn("Modify changes it with Edit map on", page)

    def test_card_follows_modify(self):
        # the info card and the Selection panel are built again when an entity's Modify keys change,
        # a new entity's card too, and when only its errors do (what it was stacked with moved away)
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        for frag in ("function showInfo(mode){\n  showInfoCard(mode);".replace("\n", "\r\n" if "\r\n" in page[:5000] else "\n"),
                     "_cardSig=_cardEnts?cardModSig(_cardEnts):'';", "function cardFollowMod(){",
                     "{_cardErr='n'+cur.id;_cardEnts=[_cardErr];}", "return s+(_cardErr?entErrHtml(_cardErr):'');}",
                     "$('cardModDyn').innerHTML=infoModDyn(i);_cardSig=sig;return;}", "errStale();cardFollowMod();",
                     "const top=$('infoBody').scrollTop;showInfo(infoMode);$('infoBody').scrollTop=top;updateSelPanel();},150);}",
                     "  sfRender();\n  cardFollowMod();".replace("\n", "\r\n" if "\r\n" in page[:5000] else "\n")):
            self.assertIn(frag, page)


class edit_ShowButtons(unittest.TestCase):
    """Show: New brushes and New entities have keys (Alt+B, Alt+N), and SHOW_ORDER places
    every filter, with Alt+1 to Alt+0 first and Script ents beside Script trigs."""

    def test_keys_and_order(self):
        import re as _re
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        self.assertIn("'alt+b':C_NEWBR,'alt+n':C_NEWENT", page)
        self.assertIn("{m:C_NEWBR,l:'New brushes',key:'Alt+B',", page)
        self.assertIn("{m:C_NEWENT,l:'New entities',key:'Alt+N',", page)
        filters = _re.search(r"const FILTERS=\[(.*?)const ENT_PARTS=", page, _re.S)
        self.assertIsNotNone(filters)
        labels = _re.findall(r"\{m:[^,]+,l:'([^']+)'", filters.group(1))
        m = _re.search(r"const SHOW_ORDER=\[(.*?)\];", page, _re.S)
        self.assertIsNotNone(m)
        order = _re.findall(r"'([^']+)'", m.group(1))
        self.assertEqual(sorted(x for x in order if not x.startswith("#")), sorted(labels))
        self.assertEqual(order[:10], ["World", "Entities", "Patches", "Translucent", "Liquids", "Caulk",
                                      "Clips", "Paths", "AI nodes", "Lights"])
        self.assertEqual(order.index("Script trigs"), order.index("Script ents") + 1)
        self.assertNotIn("#bShowAll", order)       # All and None are put last after the list


class edit_ClearsSolid(unittest.TestCase):
    """The page's CLEARS_SOLID (AI routes, Surface content, In the game) is the compiler's list
    of surfaceparms that clear solid: alphashadow leaves a brush solid, as EA's maps have it."""

    def test_same_as_the_compiler(self):
        import re as _re
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        m = _re.search(r"const CLEARS_SOLID=new Set\(\[([^\]]*)\]\)", page)
        self.assertIsNotNone(m)
        page_set = set(_re.findall(r"'(\w+)'", m.group(1)))
        src = open(os.path.join(ROOT, "tools", "ommap", "shaders.c"), encoding="utf-8", errors="replace").read()
        clears = set(_re.findall(r'\{"(\w+)",\s*1,', src))
        # the bot-only ones q3map adds never reach a MOHAA map
        self.assertEqual(page_set, clears - {"donotenter", "botclip"})
        self.assertNotIn("alphashadow", page_set)


class edit_PropCollision(unittest.TestCase):
    """A decompiled map holds its props' collision brushes; compiling mustn't add more."""
    PROP = '{\n"classname" "static_box"\n"model" "static/box.tik"\n"origin" "100 0 0"\n}\n'

    def _map(self, world_brushes, prop=True):
        body = "".join("// brush %d\n{\n%s\n}\n" % (i, b) for i, b in enumerate(world_brushes))
        return '{\n"classname" "worldspawn"\n%s}\n%s' % (body, self.PROP if prop else "")

    def _count(self, text):
        a, b = C._top_blocks(text)[0]
        return len(C._top_blocks(text[a + 1:b]))

    def _prepare(self, text, **kw):
        return C.ea_prepare(text, edit__PropPaks(), log=lambda *_: None, **kw)

    def test_preparing_again_adds_nothing(self):
        wall = edit__box_faces((-64, -64, -16), (64, 64, 0), "common/caulk")
        once = self._prepare(self._map([wall]))
        self.assertEqual(self._count(once), 2)
        self.assertEqual(self._count(self._prepare(once)), 2)

    def test_piled_up_copies_become_one(self):
        copy = edit__box_faces((92, -8, 0), (108, 8, 16.2), "common/woodclip")   # a little off, as decompiled
        self.assertEqual(self._count(self._prepare(self._map([copy] * 8))), 1)

    def test_other_brushes_stay(self):
        other_size = edit__box_faces((92, -8, 0), (108, 8, 32), "common/woodclip")
        elsewhere = edit__box_faces((292, -8, 0), (308, 8, 16), "common/metalclip")
        out = self._prepare(self._map([other_size, elsewhere]))
        self.assertEqual(self._count(out), 3)           # both kept, and the prop's own added
        self.assertIn("collision of static/box.tik", out)

    def test_a_retextured_clip_stands_in_for_the_props(self):
        # the prop's clip retextured (one that stops only bullets): it stays, and the
        # paks' own woodclip isn't added on top of it
        mine = edit__box_faces((92, -8, 0), (108, 8, 16.2), "common/woodclip_nonsolid")
        lines = []
        out = C.ea_prepare(self._map([mine]), edit__PropPaks(), log=lines.append)
        self.assertEqual(self._count(out), 1)
        self.assertIn(mine, out)
        self.assertNotIn("collision of", out)
        self.assertTrue(any("1 collision brushes kept as the map has them" in ln for ln in lines))
        # an unchanged copy beside it (a doubled clip) goes; the retextured one stays alone
        copy = edit__box_faces((92, -8, 0), (108, 8, 16), "common/woodclip")
        out = self._prepare(self._map([copy, mine, copy]))
        self.assertEqual(self._count(out), 1)
        self.assertIn(mine, out)
        # and preparing the result again changes nothing
        self.assertEqual(self._count(self._prepare(out)), 1)

    def test_a_stock_weapon_clip_with_its_own_flags_stands_in(self):
        # common/weapon (stops bullets only) with the face numbers a retexture in Edit map leaves
        # on a decompiled metalclip (detail; metal + nomarks carried over), and with those
        # Surface content's "detail translucent" gives, and those the eyedropper takes from such a
        # brush of a decompiled .bsp: kept as it is, numbers and all
        for nums in ("134217728 32800 0", "671088640 32800 0", "671350784 34993 0"):
            mine = edit__box_faces((92, -8, 0), (108, 8, 16.2), "common/weapon").replace(" 1 1 0 0 0", " 1 1 " + nums)
            copy = edit__box_faces((92, -8, 0), (108, 8, 16), "common/woodclip")
            out = self._prepare(self._map([mine, copy]))
            self.assertEqual(self._count(out), 1)
            self.assertIn(mine, out)
            self.assertEqual(out.count(nums), 6)
            self.assertNotIn("collision of", out)

    def test_a_retextured_brush_stands_in_for_one_prop_brush_only(self):
        # two props on the same spot: one retextured brush replaces one of their clips
        mine = edit__box_faces((92, -8, 0), (108, 8, 16), "common/metalclip_nonsolid")
        out = self._prepare(self._map([mine]) + self.PROP)
        self.assertEqual(self._count(out), 2)
        self.assertEqual(out.count("collision of static/box.tik"), 1)

    def test_a_clip_and_its_woodclip_on_one_spot_are_both_added(self):
        # a prop whose collision has two brushes on one spot (a clip and a woodclip): their
        # decompiled copies are copies, not one standing in for the other
        class Paks:
            def read(self, name):
                if name != "models/static/box.map":
                    return None
                return ("{\n{\n%s\n}\n{\n%s\n}\n}\n" % (edit__box_faces((-8, -8, 0), (8, 8, 16), "common/woodclip"),
                                                       edit__box_faces((-8, -8, 0), (8, 8, 16), "common/clip"))).encode("latin-1")
        wood = edit__box_faces((92, -8, 0), (108, 8, 16), "common/woodclip")
        clip = edit__box_faces((92, -8, 0), (108, 8, 16), "common/clip")
        lines = []
        out = C.ea_prepare(self._map([wood, clip]), Paks(), log=lines.append)
        self.assertEqual(self._count(out), 2)
        self.assertEqual(out.count("collision of static/box.tik"), 1)
        self.assertFalse(any("kept as the map has them" in ln for ln in lines))

    def test_a_scripted_prop_keeps_its_clip(self):
        clip = edit__box_faces((92, -8, 0), (108, 8, 16), "common/woodclip")
        text = (self._map([clip]).replace('"100 0 0"', '"200 0 0"')
                + self.PROP.replace("static_box", "nonstatic_box"))
        out = self._prepare(text)
        self.assertEqual(self._count(out), 2)           # the kept clip and the static prop's
        self.assertIn(clip, out)


class edit__On:
    """Edit map's on/off variable, for a window made without __init__."""
    def __init__(self, v): self.v = v
    def get(self): return self.v
    def set(self, v): self.v = v


def edit__editor(on=True):
    app = E.EditApp.__new__(E.EditApp)
    app._editor_on = edit__On(on)
    return app


class edit_Pages(unittest.TestCase):
    def test_page_names(self):
        # one page whether Edit map is on or off: the editor is in every page, dormant
        self.assertEqual(MV.page_name("mohdm6.bsp"), "mohdm6_bsp_view.html")
        self.assertEqual(MV.page_name("mohdm6.bsp", True), "mohdm6_bsp_view.html")
        for on in (True, False):
            app = edit__editor(on)
            self.assertEqual(app._viewer_html_name("x/obj_team2.map"), "obj_team2_map_view.html")
            self.assertEqual(app._builder_extra_args(), [])
            self.assertEqual(app._editor_hash(), "&edit=1" if on else "")
        # the older editor's pages are still cleared as built files
        self.assertTrue(MM.MapApp._is_built_file("/o/obj_team2_map_edit_view.html"))
        self.assertFalse(MM.MapApp._is_built_file("/o/obj_team2_edit.html"))

    def test_args(self):
        self.assertTrue(MV.parse_args(["m.bsp", "--editor"])[1]["editor"])
        self.assertFalse(MV.parse_args(["m.bsp"])[1]["editor"])

    def _page(self, editor):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "p.html")
            MV.write_html(p, "t", "", {"name": "t"}, None, editor)
            with open(p, encoding="utf-8") as f:
                return f.read()

    def test_every_page_has_the_editor_dormant(self):
        for editor in (False, True):
            page = self._page(editor)
            self.assertNotIn("__EDITOR_JS__", page)
            i, j = page.find("window.MOHAA_EDITOR=true"), page.rfind("\nmain();")
            self.assertTrue(0 < i < j)
            # nothing in the inlined code can close the page's <script> early
            body = page[page.find("try{gridLoad();}catch(_e){}"):j]
            self.assertIsNone(re.search(r"</script", body, re.I))
            # the mode comes from the URL (#edit=1) and setEditorMode, in the page head
            head = page[:page.find("</head>")]
            self.assertIn("window.__EDITON__=", head)
            self.assertIn("window.setEditorMode=", head)

    def test_editor_set_switches_in_place(self):
        app = edit__editor(False)
        app._cfg = {}; app._save_config = lambda: None; app._editor_btn_show = lambda: None
        app._log_line = lambda *a, **k: None
        sent = []
        app._embed_js = sent.append
        app._embed_url = "file:///o/m_bsp_view.html#embed&theme=dark"
        app._load = lambda *a: self.fail("toggling must not rebuild or reload the page")
        app._close_viewer = lambda: self.fail("toggling must not close the page")
        app._editor_set(True)
        self.assertTrue(app._cfg["editor_mode"])
        self.assertEqual(app._embed_url, "file:///o/m_bsp_view.html#embed&theme=dark&edit=1")
        self.assertIn("setEditorMode(true)", sent[-1])
        app._editor_set(False)
        self.assertEqual(app._embed_url, "file:///o/m_bsp_view.html#embed&theme=dark")
        self.assertIn("setEditorMode(false)", sent[-1])

    def test_messages(self):
        app = edit__editor()
        app._page_requests = []
        self.assertTrue(app._page_message("mohaa-edit-new"))
        self.assertEqual(len(app._page_requests), 1)
        self.assertIsNone(app._page_message("mohaa-edit-new extra"))
        self.assertIsNone(app._page_message("mohaa-something-else"))


class edit_LevelScript(unittest.TestCase):
    """Which .scr the page may read and write: only beside the map the launcher has open,
    from disk (not a pak's copy in the workspace), a .bsp or .map."""
    def _app(self, d, opened):
        app = edit__editor()
        app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
        app._last_build = (opened, None, None, None, None)
        return app

    def test_target(self):
        with tempfile.TemporaryDirectory() as d:
            m = os.path.join(d, "x.bsp"); open(m, "wb").close()
            app = self._app(d, m)
            self.assertEqual(app._edit_scr_target({"src": m}), (m, os.path.join(d, "x.scr")))
            other = os.path.join(d, "y.map"); open(other, "w").close()
            self.assertIsNone(app._edit_scr_target({"src": other})[0])        # not the open map
            pak = os.path.join(app._tmp, "z.bsp"); open(pak, "wb").close()
            app._last_build = (pak, None, None, None, None)
            self.assertIsNone(app._edit_scr_target({"src": pak})[0])          # a pak's copy
            bak = os.path.join(d, "x.bak"); open(bak, "wb").close()
            app._last_build = (bak, None, None, None, None)
            self.assertIsNone(app._edit_scr_target({"src": bak})[0])
            self.assertIsNone(app._edit_scr_target({"src": os.path.join(d, "none.bsp")})[0])

    def test_start_script(self):
        s = E.SCR_START.replace("{name}", "50%_map")
        self.assertTrue(s.startswith("// 50%_map.scr") and "main:" in s and s.rstrip().endswith("end"))


class edit_Pane(unittest.TestCase):
    """The Linux pane keeps a page's messages that come before the launcher's handler."""
    def test_early_messages(self):
        try:
            import mohaa_webpane_linux as WL
        except Exception:
            self.skipTest("the Linux pane module can't be loaded here")
        got = []
        ev = WL._Event("pane")
        ev.early += ["a", "b"]
        ev += (lambda s, a: got.append((s, a.TryGetWebMessageAsString())))
        self.assertEqual(got, [("pane", "a"), ("pane", "b")])
        self.assertEqual(ev.early, [])


class edit_BspBrushModel(unittest.TestCase):
    """A changed brush entity written into a .bsp keeps its "model" "*N" (the page's keys
    come from the decompiled .map, which has none). Needs MOHAA_GAMEFOLDER (main/Pak5.pk3)."""
    def test_door_keeps_model(self):
        gf = os.environ.get("MOHAA_GAMEFOLDER", "")
        pk = next((os.path.join(gf, "main", n) for n in ("Pak5.pk3", "pak5.pk3") if gf and os.path.isfile(os.path.join(gf, "main", n))), None)
        if not pk: self.skipTest("set MOHAA_GAMEFOLDER to the game folder")
        import zipfile
        with zipfile.ZipFile(pk) as z:
            n = next((x for x in z.namelist() if x.lower() == "maps/m4l0.bsp"), None)
            if not n: self.skipTest("no maps/m4l0.bsp in Pak5")
            data = z.read(n)
        ents = MB.parse_entity_string(MB.bsp_entity_text(data))
        ei = next(i for i, e in enumerate(ents) if MB._ent_class(e) == "func_rotatingdoor")
        kv = [(k, v) for k, v in ents[ei] if k.lower() != "model"]
        o = [float(x) for x in MB.ent_get(ents[ei], "origin").split()]
        kv = [(k, ("%g %g %g" % (o[0] + 48, o[1], o[2] + 8)) if k.lower() == "origin" else v) for k, v in kv]
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "m.bsp")
            MB.write_bsp_entities(data, "", out, None, replace=[{"ei": ei, "cls": "func_rotatingdoor", "origin": o, "kv": kv}])
            back = MB.parse_entity_string(MB.load(out).entity_text)[ei]
        self.assertEqual(MB.ent_get(back, "model"), MB.ent_get(ents[ei], "model"))
        self.assertEqual(MB.ent_get(back, "origin"), "%g %g %g" % (o[0] + 48, o[1], o[2] + 8))


class edit_TooltipLines(unittest.TestCase):
    """Tooltips a line each: tip_lines (launchers) and its twin tipLines in TIP_JS (both
    viewer pages) put hotkeys and per-setting descriptions on lines of their own, agree, and
    change nothing the second time."""
    CASES = [
        ("Areaportal brushes (Ctrl+P) - click to show / hide", "Areaportal brushes - click to show / hide\nHotkey: Ctrl+P"),
        ("Hide the selection (Backspace). Shift+H shows everything again.", "Hide the selection.\nShift+H shows everything again.\nHotkey: Backspace"),
        ("Click a face to give it the texture in the Texture box (Shift+click: the whole brush); Alt+click takes a texture from the view; Ctrl+click picks a face.",
         "Click a face to give it the texture in the Texture box\nShift+click: the whole brush\nAlt+click takes a texture from the view\nCtrl+click picks a face."),
        ("Simple Sky (K). On: the sky brushes solid. Off: the game's sky box.", "Simple Sky.\nOn: the sky brushes solid.\nOff: the game's sky box.\nHotkey: K"),
        ("Which plane (click for the next): Draw any axis - the surface; Draw XY - flat; Draw XZ - upright",
         "Which plane (click for the next):\nDraw any axis - the surface\nDraw XY - flat\nDraw XZ - upright"),
        ("Undo the last change (3 to undo)\n\nHotkey: Alt+Z", "Undo the last change (3 to undo)\nHotkey: Alt+Z"),
        ("A plain tooltip with nothing to split.", "A plain tooltip with nothing to split."),
    ]

    def test_python(self):
        import mohaa_common as MC
        for src, want in self.CASES:
            got = MC.tip_lines(src)
            self.assertEqual(got, want, src)
            self.assertEqual(MC.tip_lines(got), got, src)

    def test_js_agrees(self):
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        import mohaa_common as MC
        with tempfile.TemporaryDirectory() as d:
            js = os.path.join(d, "t.js")
            with open(js, "w", encoding="utf-8") as f:
                import mohaa_view as MVW
                f.write("global.window={};global.document={body:null,addEventListener(){}};\n" + MVW.TIP_JS +
                        "\nconst T=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));"
                        "process.stdout.write(JSON.stringify(T.map(t=>window.tipLines(t))));")
            src = os.path.join(d, "t.json")
            with open(src, "w", encoding="utf-8") as f: json.dump([c[0] for c in self.CASES], f)
            out = json.loads(subprocess.run([node, js, src], capture_output=True, text=True, check=True).stdout)
        self.assertEqual(out, [MC.tip_lines(c[0]) for c in self.CASES])


class edit_EditToggleKeyboard(unittest.TestCase):
    """Edit map's toggle gives the keyboard back to the page (the click took it to the
    launcher), so the selection carried over takes Alt+C, Trim's keys, Delete at once."""
    def test_focus(self):
        import mohaa_launcher as ML
        app = edit__editor()
        got = []
        class Web:
            def Focus(self): got.append("focus")
        class Pane: web = Web()
        app._webview = Pane()
        app._give_view_keyboard()
        self.assertEqual(got, ["focus"])
        app._webview = None
        app._give_view_keyboard()                 # no page: nothing
        self.assertEqual(got, ["focus"])


class edit_DrawShapes(unittest.TestCase):
    """Draw brush's shapes (mohaa_map_editor.js): every prism, pyramid, wedge and brush sphere
    is a closed brush, each face keeping a polygon, inside the box drawn, on any axis and drawn
    up or down."""
    def test_brushes_close(self):
        import shutil, subprocess, re
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        src = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        def fn(name):
            i = src.index("function " + name + "("); j = src.index("{", i); d = 0
            for k in range(j, len(src)):
                d += {"{": 1, "}": -1}.get(src[k], 0)
                if d == 0: return src[i:k + 1]
        js = ("const vsub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],"
              "vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];\n"
              + "\n".join(fn(n) for n in ("edBoxFaces", "edPolyUV", "edFace3", "edPrismFaces", "edPyramidFaces",
                                          "edWedgeFaces", "edSphereFaces")) +
              "\nconst out={},mn=[0,0,0],mx=[128,96,64];"
              "for(const ax of [0,1,2])for(const up of [1,-1])for(const n of [3,4,8,16]){"
              "out['prism'+n+ax]=edPrismFaces(mn,mx,ax,n,'t');out['pyr'+n+ax+up]=edPyramidFaces(mn,mx,ax,n,up,'t');"
              "out['sph'+n+ax]=edSphereFaces(mn,mx,ax,n,'t',Math.max(2,n/2|0));"
              "for(const k of [0,1])for(const s of [1,-1])out['wedge'+ax+up+k+s]=edWedgeFaces(mn,mx,ax,{up:up,hi:{k:k,s:s}},'t');}"
              "process.stdout.write(JSON.stringify(out));")
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "s.js")
            with open(f, "w", encoding="utf-8") as fh: fh.write(js)
            out = json.loads(subprocess.run([node, f], capture_output=True, text=True, check=True).stdout)
        import mohaa_bsp as MB
        for name, faces in out.items():
            planes = [MB.plane_from_points(x["p"][0:3], x["p"][3:6], x["p"][6:9]) for x in faces]
            wind = MB.brush_windings(planes)
            self.assertTrue(all(w and len(w) >= 3 for w in wind), name)
            pts = [q for w in wind for q in w]
            for k, hi in enumerate((128, 96, 64)):
                self.assertGreaterEqual(min(q[k] for q in pts), -0.6, name)
                self.assertLessEqual(max(q[k] for q in pts), hi + 0.6, name)


class edit_ShapeSettings(unittest.TestCase):
    """Draw brush's settings for each shape: every one changes what is built, the counts and
    sizes come out as typed, and the shape just made is built again as one Undo step."""
    # stands in for the page: a texture box, and what the last message said
    PAGE = """
const $=id=>id==='edTex'?{value:'general_industrial/concrete_wall1'}:null,document={activeElement:null,querySelector:()=>null};
const TEXI=new Map(),texInfo=()=>null;let EDDRAG=null,said='';const flash=t=>{said=t;};
ED.sides=8;ED.sp={};ED.spGot={};
"""

    @staticmethod
    def reach(names, but=()):
        """The editor's functions and constants these ones use, directly or through others.
        but: the ones the test has its own stand-in for."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        body, order = {}, []
        for m in re.finditer(r"^(?:function (\w+)\(|const (\w+)=)", ed, re.M):
            stop = re.search(r"^(?:function|const|let|var|window|//|on\()", ed[m.end():], re.M)
            body.setdefault(m.group(1) or m.group(2), ed[m.start():m.end() + (stop.start() if stop else 0)])
            order.append(m.group(1) or m.group(2))
        seen, todo = set(but), list(names)
        while todo:
            n = todo.pop()
            if n in seen: continue
            seen.add(n)
            todo += [w for w in set(re.findall(r"\w+", body[n])) if w in body and w not in seen]
        return [n for n in order if n in seen and n not in but]

    def run_js(self, names, js, but=()):
        import shutil, subprocess
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        src = open(P.__file__, encoding="utf-8").read()
        core = src[src.index("/*CORE-BEGIN*/"):src.index("/*CORE-END*/")]
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "settings.js")
            with open(path, "w", encoding="utf-8") as f:
                f.write(core + "\n" + edit_EditorSums.pieces(self.reach(names, but)) + "\n" + self.PAGE + js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-1500:])
        return json.loads(r.stdout)

    BUILD = ("edDrawShape", "brushGeom", "edPiecesCheck", "edPiecesText", "edSpSet", "edSpText", "ED_SHAPES", "ED_SIDED")
    MAKE = """
// drawn from one corner of the outline to the other on a floor
const make=(id,sp,sides,box)=>{ED.shape=id;ED.sides=sides||8;ED.sp={};for(const k in sp)edSpSet(k,sp[k]);
  const[a,b]=box||[[0,0,0],[256,224,160]];EDDRAG={kind:'draw',phase:'height',ax:2,c:a[2],s:1,a:a,b:[b[0],b[1],a[2]],depth:b[2]-a[2],mid:a};
  const f=edDrawShape().f;edPiecesCheck(f);return f;};
"""

    def test_every_setting_does_something(self):
        out = self.run_js(self.BUILD, self.MAKE + """
// a few values from a setting's range
const some=d=>d[2]==='c'?[0,1]:d[2]==='s'?d[4].map(o=>o[0]):d[4][1]>1000?[6,24,40]:[d[4][0],Math.min(d[4][1],d[4][0]+2),Math.round(d[4][0]+(d[4][1]-d[4][0])*0.3),Math.round((d[4][0]+d[4][1])/2)];
const text=(id,sp)=>{try{return edPiecesText(make(id,sp),0).text;}catch(_e){return null;}};
const dead=[],none=[];let n=0;
for(const [id]of ED_SHAPES){if(id==='freehand')continue;
  const L=ED_SP[id]||[];if(!L.length&&!ED_SIDED[id])none.push(id);
  if(text(id,{})===null)dead.push(id+' at its first settings');
  for(const d of L){n++;
    // alone, or beside one other setting it needs (a step's thickness shows with slabs only)
    const beside=[{}];for(const o of L)if(o!==d)for(const v of some(o))beside.push({[o[0]]:v});
    if(!beside.some(b=>{const was=text(id,b);return was!==null&&some(d).some(v=>{const t=text(id,Object.assign({},b,{[d[0]]:v}));return t!==null&&t!==was;});}))dead.push(id+' '+d[0]);}}
process.stdout.write(JSON.stringify([dead,none,n]));""")
        self.assertEqual(out[0], [])
        self.assertGreater(out[2], 150)
        # only these have nothing to set beyond the outline and the height
        self.assertEqual(sorted(out[1]), [])

    def test_counts_and_sizes(self):
        """The archway has as many brushes round its curve as typed, and a round wall's opening
        is the radius typed, or what its wall leaves."""
        out = self.run_js(self.BUILD, self.MAKE + """
const count=(id,sp,sides)=>make(id,sp,sides).brushes.length;
const open=(id,sp,sides)=>{let m=1e9;for(const b of make(id,sp,sides,[[-128,-128,0],[128,128,128]]).brushes)for(const v of brushGeom(b).V)m=Math.min(m,Math.hypot(v[0],v[1]));return m;};
const shown=id=>edSpText(ED_SP[ED.shape].find(d=>d[0]===id)),out={};
out.arch=[8,9,16,24].map(n=>count('arch',{seg:n}));out.garch=[8,16].map(n=>count('garch',{seg:n}));
out.three=count('arch',{seg:8,count:3});
out.pipe=[20,40,100].map(r=>open('pipe',{open:r},16));out.ring=open('ring',{open:64},12);
out.wall=open('pipe',{wall:40},16);out.left=shown('open');
make('pipe',{open:100},16,[[-128,-128,0],[128,128,128]]);out.thick=shown('wall');
make('pipe',{open:100,wall:30},16);out.last=[shown('open').auto,shown('wall')];
out.skip=count('ring',{skip:3},8);
out.refused=[];for(const sp of[{open:4000},{wall:4000}]){try{make('pipe',sp,8);out.refused.push('');}catch(e){out.refused.push(e.message);}}
process.stdout.write(JSON.stringify(out));""")
        self.assertEqual(out["arch"], [10, 11, 18, 26])            # and the two sides it stands on
        self.assertEqual(out["garch"][1] - out["garch"][0], 8)
        self.assertEqual(out["three"], 28)                         # three curves and four uprights
        for got, want in zip(out["pipe"] + [out["ring"], out["wall"]], (20, 40, 100, 64, 88)):
            self.assertAlmostEqual(got, want, delta=1)             # corners are on whole units
        self.assertEqual(out["left"], {"v": "88", "auto": True})
        self.assertEqual(out["thick"], {"v": "28", "auto": True})
        self.assertEqual(out["last"], [True, {"v": "30", "auto": False}])      # the wall typed last counts
        self.assertEqual(out["skip"], 5)
        self.assertIn("the opening is as wide as the shape", out["refused"][0])
        self.assertIn("the wall is as thick as the shape", out["refused"][1])

    def test_cubical_draw(self):
        """With cubical draw on, the drag alone makes every shape as tall as it is wide and deep,
        up from a floor and down from a ceiling, and it stays inside that cube."""
        out = self.run_js(self.BUILD + ("edCubeOk", "edCubeStart", "edCubeSpan", "edDrawOpt"), """
const drag=(x,y,o)=>{const c=o&&o.c||0,d=Object.assign({kind:'draw',phase:'rect',ax:2,c:c,s:1,a:[0,0,c],b:[0,0,c],depth:0,mid:[0,0,0]},edCubeStart(),o);
  const q=edCubeSpan(d,x,y);d.b=[q[0],q[1],c];return d;};
const out={bad:[],n:0,off:edCubeStart()};ED.cube=true;
out.without=ED_SHAPES.map(q=>q[0]).filter(id=>{ED.shape=id;return!edCubeOk();});
for(const [id]of ED_SHAPES){ED.shape=id;ED.sp={};if(!edCubeOk())continue;
  for(const o of[{},{c:300,s:-1}])for(const[x,y]of[[128,90],[-40,-128]]){EDDRAG=drag(x,y,o);
    let R;try{R=edDrawShape();edPiecesCheck(R.f);}catch(e){out.bad.push(id+': '+e.message);continue;}
    out.n++;const mn=R.b.mn,mx=R.b.mx,V=[];if(mx.some((v,k)=>v-mn[k]!==128)||(o.s?mx[2]!==300:mn[2]!==0))out.bad.push(id+' is '+mn+' to '+mx);
    for(const L of R.f.faces?[R.f.faces]:R.f.brushes||[])V.push(...brushGeom(L).V);
    for(const P of R.f.patches||(R.f.patch?[R.f.patch]:[]))for(let i=0;i<P.pts.length;i+=5)V.push(P.pts.slice(i,i+3));
    if(V.some(v=>v.some((x,k)=>x<mn[k]-0.6||x>mx[k]+0.6)))out.bad.push(id+' sticks out');}}
// from the middle, the height is the whole width
out.radial=(d=>[edCubeSpan(d,-30,12),d.depth])(drag(0,0,{radial:true}));
// a ramp rises the way dragged the farthest; near the diagonal it stays as it was
ED.shape='wedge';const d=drag(0,0),way=(x,y)=>{const q=edCubeSpan(d,x,y);d.b=[q[0],q[1],0];EDDRAG=d;const h=edDrawOpt().hi;return[h.k,h.s];};
out.way=[way(100,20),way(100,110),way(100,130),way(110,100),way(-150,100),way(-100,-140)];
process.stdout.write(JSON.stringify(out));""")
        self.assertEqual(out["off"], {"cube": False})
        self.assertEqual(out["bad"], [])
        self.assertGreater(out["n"], 240)
        self.assertEqual(sorted(out["without"]), ["freehand", "tgrid"])
        self.assertEqual(out["radial"], [[-30, 30], 60])
        self.assertEqual(out["way"], [[0, 1], [0, 1], [1, 1], [1, 1], [0, -1], [1, -1]])

    def test_the_one_just_made_is_built_again(self):
        """A setting rewrites the text the draw added in place, in the same Undo step (in one of its
        own once that is saved). Once something else was done, or it isn't selected any more, it
        stays as it is and a note says so."""
        own = ("edTextApply", "edDo", "edRebuild", "edAddBrush", "edAddBrushes", "edAddBlock", "edAddPatches", "edShow", "edPanel",
               "edKeyOfPrim", "edShapeUsed", "modChanged", "edShapeParamsSync", "edSlopeW", "edFreeFaces")
        out = self.run_js(("edShapeRemake", "edDrawMake", "edSpSet", "edMark", "edMarkSaved"), """
let _edRmkMs=0,edTrimCache=null,edRotCache=null;const MAP={ents:[{prims:[]}]},MOD={undo:[]},SEL=new Set(),log=[],SC={prims:[]};let lastHit=null,lineDirty=false;
// the draw's and the rebuild's way into the map, noted instead of done
const isWorldlike=()=>true,selectionChanged=()=>{},requestDraw=()=>{},edShow=()=>{},edPanel=()=>{},modChanged=()=>{},edShapeUsed=()=>{},edShapeParamsSync=()=>{};
const put=n=>{SC.prims=Array.from({length:n},(_,k)=>({ent:0,bn:k,kind:0}));MAP.ents[0].prims=SC.prims;};
const edKeyOfPrim=pi=>'p'+pi,edRebuild=()=>{},pieces=t=>t.split('(Map Editor)').length-1;
const edTextApply=(op,back)=>{log.push(back?'out':'in');put(back?0:pieces(op.ins));};
const edDo=(at,del,ins,sel,what)=>{log.push('step');const op={at:at,del:del,ins:ins,what:what};ED.all.push(op);ED.n++;MOD.undo.push(op);put(pieces(ins));};
const edAddBrushes=(e,L,what)=>{const op={at:5,del:'',ins:edPiecesText({brushes:L},0).text,what:what};ED.all.push(op);ED.n++;MOD.undo.push(op);put(L.length);};
const state=()=>[pieces(ED.all[ED.n-1].ins),ED.all.length,ED.n,MOD.undo.length,SEL.size,log.join(' ')],out={};
ED.shape='arch';EDDRAG={kind:'draw',phase:'height',ax:2,c:0,s:1,a:[0,0,0],b:[256,64,0],depth:160,mid:[0,0,0]};edDrawMake();out.made=state();
const set=(k,v)=>{log.length=0;edSpSet(k,v);let why='';try{edShapeRemake();}catch(e){why=e.message;}return state().concat(why);};
out.more=set('seg',16);out.same=set('seg',16);out.hidden=set('pos',50);
said='';ED.shape='pipe';out.other=set('open',40).concat(said);ED.shape='arch';
SEL.delete('p0');out.unpicked=set('seg',20).concat(said);SEL.add('p0');
MOD.undo.push({});out.later=set('seg',22).concat(said);MOD.undo.pop();
out.back=set('seg',12);out.said=said;
// a Save (or Compile) asked for before the shape was built again doesn't hold it: still unsaved
const at=edMark();set('seg',10);edMarkSaved(at);out.asked=ED.saved;edMarkSaved(edMark());out.now=ED.saved;
// saved now: the next change is a step of its own, and the one after it goes into that step
out.step=set('seg',14);out.step.push(ED.all[1].del===ED.all[0].ins);out.into=set('seg',16);
process.stdout.write(JSON.stringify(out));""", own)
        self.assertEqual(out["made"], [10, 1, 1, 1, 10, ""])
        self.assertEqual(out["more"], [18, 1, 1, 1, 18, "out in", ""])
        for k in ("same", "hidden"):
            self.assertEqual(out[k], [18, 1, 1, 1, 18, "", ""], k)
        self.assertEqual(out["other"], [18, 1, 1, 1, 18, "", "", ""])      # no pipe was made: no note
        self.assertEqual(out["unpicked"][:7], [18, 1, 1, 1, 17, "", ""])
        self.assertIn("Set for the next archway: the one you made is not selected any more", out["unpicked"][7])
        self.assertEqual(out["later"][:7], [18, 1, 1, 2, 18, "", ""])      # (the 2: what was done since)
        self.assertIn("once something else was changed", out["later"][7])
        self.assertEqual(out["back"], [14, 1, 1, 1, 14, "out in", ""])
        self.assertEqual(out["said"], "Archway rebuilt: 14 brushes")
        self.assertEqual([out["asked"], out["now"]], [0, 1])
        self.assertEqual(out["step"], [16, 2, 2, 2, 16, "step", "", True])
        self.assertEqual(out["into"], [18, 2, 2, 2, 18, "out in", ""])


class edit_SavedChanges(edit_ShapeSettings):
    """Whether the brush changes are saved, told from what the save holds and not from how many
    there are: Save, Undo and a new change give the same number with something else in it."""
    test_every_setting_does_something = test_counts_and_sizes = test_cubical_draw = None
    test_the_one_just_made_is_built_again = None

    def test_what_the_save_holds(self):
        out = self.run_js(("edSavedNow", "edMark", "edMarkSaved", "edDropUndone"), """
const add=v=>{edDropUndone();ED.all.push({v:v});ED.n++;},undo=()=>{if(ED.n)ED.n--;},redo=()=>{if(ED.n<ED.all.length)ED.n++;};
const now=()=>ED.all.slice(0,ED.n).map(o=>o.v).join(' '),state=()=>[now(),edSavedNow(),ED.saved,(ED.cut||[]).map(o=>o.v).join(' ')],out={};
add('a');add('b');edMarkSaved(edMark());out.saved=state();undo();out.undone=state();redo();out.redone=state();
undo();add('c');out.other=state();undo();out.other_undone=state();undo();add('d');add('e');out.both=state();
edMarkSaved(edMark());out.again=state();
// an Undo and another change while the file is being written
const at=edMark();undo();add('f');edMarkSaved(at);out.late=state();
// any order: saved exactly when the changes are the ones the save holds
let s=11,k=0,text=null,mark=null,held='';const rnd=n=>(s=(s*1103515245+12345)&0x7fffffff)%n;
ED.all=[];ED.n=ED.saved=0;ED.cut=null;out.wrong=[];out.yes=out.no=0;
for(let i=0;i<20000;i++){const w=rnd(97)%9;
  if(w<3)add(++k);else if(w<5)undo();else if(w<6)redo();else if(w<7){mark=edMark();text=now();}else if(mark&&w<8){edMarkSaved(mark);held=text;mark=null;}
  if(ED.n>12){ED.all=[];ED.n=ED.saved=0;ED.cut=null;held='';mark=null;}
  const same=now()===held;out[same?'yes':'no']++;if(edSavedNow()!==same)out.wrong.push([i,now(),held]);}
out.wrong=out.wrong.slice(0,3);process.stdout.write(JSON.stringify(out));""")
        self.assertEqual(out["saved"], ["a b", True, 2, ""])
        self.assertEqual(out["undone"], ["a", False, 2, ""])
        self.assertEqual(out["redone"], ["a b", True, 2, ""])
        self.assertEqual(out["other"], ["a c", False, 1, "b"])
        self.assertEqual(out["other_undone"], ["a", False, 1, "b"])
        self.assertEqual(out["both"], ["d e", False, 0, "a b"])
        self.assertEqual(out["again"], ["d e", True, 2, ""])
        self.assertEqual(out["late"], ["d f", False, 1, "e"])
        self.assertEqual(out["wrong"], [])
        self.assertGreater(min(out["yes"], out["no"]), 1000)

    def test_how_many_and_clear_unsaved(self):
        """The number of unsaved changes counts from the last save, back or forward of it, and Clear
        unsaved geometry brings the map's text back to exactly what the save holds."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        i = ed.index("window.MOHAA_EDIT_CLEAR_GEO=function(){"); clear = ed[i:ed.index("\n};\n", i) + 4]
        out = self.run_js(("edSavedNow", "edMark", "edMarkSaved", "edDropUndone", "edUnsavedN", "edTextApply"), """
const D={srcText:'start.'},window={},MAP={},SEL=new Set();let edTxQ=null,_modBkKey=null;
const MOD={undo:[],redo:[],ents:[],sel:-1,multi:new Set()},selectionChanged=()=>{},modChanged=()=>{},edPanel=()=>{},edCopyBtn=()=>{},modBackupNow=()=>{},edRebuild=()=>{};
const edGoto=n=>{while(ED.n>n)edTextApply(ED.all[--ED.n],true);while(ED.n<n)edTextApply(ED.all[ED.n++],false);};
""" + clear + """
const add=v=>{edDropUndone();const o={at:D.srcText.length,del:'',ins:v+' '};edTextApply(o,false);ED.all.push(o);ED.n++;},save=()=>edMarkSaved(edMark());
const go=d=>edGoto(ED.n+d),now=()=>[D.srcText,edSavedNow()?0:edUnsavedN(),ED.all.length],out={},wipe=()=>{said='';window.MOHAA_EDIT_CLEAR_GEO();return now().concat(said);};
out.untouched=wipe();
add('a');add('b');add('c');out.three=now();save();out.saved=now();out.nothing=wipe();add('d');out.one=now();go(-3);out.back=now();out.cleared=wipe();
add('e');go(-1);out.undone=now();go(1);go(-3);add('f');out.other=now();out.otherCleared=wipe();
go(-1);add('g');add('h');go(-2);out.otherUndone=now();out.otherUndoneCleared=wipe();
// any order of them: the text is the saved one after it, and nothing counts as unsaved
let s=5;const rnd=n=>(s=(s*1103515245+12345)&0x7fffffff)%n;let held=D.srcText;out.bad=0;out.times=0;
for(let i=0;i<4000;i++){const w=rnd(97)%8;if(w<3)add('n'+i);else if(w<5&&ED.n)go(-1);else if(w===5&&ED.n<ED.all.length)go(1);else if(w===6&&rnd(5)===1){save();held=D.srcText;}
  else if(w===7&&rnd(3)===1){out.times++;window.MOHAA_EDIT_CLEAR_GEO();if(D.srcText!==held||!edSavedNow()||edUnsavedN()!==0)out.bad++;}}
process.stdout.write(JSON.stringify(out));""")
        none = "The geometry here is as it was last saved: nothing to clear"
        self.assertEqual(out["untouched"], ["start.", 0, 0, none])
        self.assertEqual(out["three"], ["start.a b c ", 3, 3]); self.assertEqual(out["saved"], ["start.a b c ", 0, 3])
        self.assertEqual(out["nothing"], ["start.a b c ", 0, 3, none])
        self.assertEqual(out["one"], ["start.a b c d ", 1, 4])
        self.assertEqual(out["back"], ["start.a ", 2, 4])
        self.assertEqual(out["cleared"][:3], ["start.a b c ", 0, 3]); self.assertIn("2 saved ones you had undone back in place", out["cleared"][3])
        self.assertEqual(out["undone"], ["start.a b c ", 0, 4])
        self.assertEqual(out["other"], ["start.a f ", 3, 2])             # b and c gone, f new
        self.assertEqual(out["otherCleared"][:3], ["start.a b c ", 0, 3])
        self.assertEqual(out["otherUndone"][:2], ["start.a b ", 1])
        self.assertEqual(out["otherUndoneCleared"][:3], ["start.a b c ", 0, 3])
        self.assertEqual(out["bad"], 0); self.assertGreater(out["times"], 50)

    def test_fragments(self):
        """Every way in and out uses it: a new change, Save, Compile, closing and the recovery copy."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        self.assertEqual(ed.count("ED.all.length=ED.n;"), 1)           # only edDropUndone drops them
        self.assertEqual(ed.count("edDropUndone();"), 2)               # one change, and a copy's several
        self.assertIn("{br:Math.max(1,edUnsavedN())}", ed)             # the number the closing question names
        self.assertNotRegex(ed, r"ED\.n!==ED\.saved|ED\.saved!==ED\.n")
        for frag in ("if(edSavedNow()&&!edTxQ)return u;", "if(kind==='map'&&(ED.n>0||!edSavedNow())&&", "changed=!!u||!edSavedNow();",
                     "if(!edSavedNow())sm.disabled=false;", "at.every((o,k)=>o===ED.all[k])"):
            self.assertIn(frag, ed)


class edit_SpawnflagClasses(unittest.TestCase):
    """Which classes have spawnflags of their own (mohaa_entdefs.sf_capable, from OpenMoHAA's
    code): the game's own classes, header flags, and a .tik's game class from its init."""
    def test_classes(self):
        import mohaa_entdefs as ME
        ed = ME.EntityDefs()
        for c in ("trigger_multiple", "trigger_vehicle", "script_origin", "script_model", "func_door",
                  "func_rotatingdoor", "light", "info_pathnode", "func_crate"):
            self.assertTrue(ed.sf_capable(c), c)
        for c in ("info_player_start", "func_ladder", "info_waypoint", "static_furniture_loveseat", "ai_actor"):
            self.assertFalse(ed.sf_capable(c), c)

    def test_tik_game_class(self):
        import mohaa_entdefs as ME
        ed = ME.EntityDefs()
        ed.add_text("TIKI\ninit\n{\n server\n {\n  classname Health\n }\n}\n/*QUAKED item_health_x (0 0 1) (-8 -8 0) (8 8 16)\n*/\n", "x.tik", "items/x.tik")
        ed.add_text("TIKI\ninit\n{\n server\n {\n  classname Actor\n }\n}\n/*QUAKED ai_x (0 0 1) (-8 -8 0) (8 8 16)\n*/\n", "y.tik", "human/y.tik")
        self.assertEqual(ed.get("item_health_x")["game"], "Health")
        self.assertTrue(ed.sf_capable("item_health_x"))
        self.assertFalse(ed.sf_capable("ai_x"))


class edit_RebuildShown(unittest.TestCase):
    """The details pane's Rebuild rebuilds the map on show: mohdm1 built, mohdm2 built, then
    mohdm1 opened from its saved page (no build, so _last_build still names mohdm2)."""
    def test_cached_pak_map(self):
        app = edit__editor()
        calls = []
        app._viewer_open_busy = lambda: False
        app._close_viewer = lambda: calls.append("close")
        app._open_pk3_model = lambda entry, loose_path=None: calls.append(("pk3", entry, dict(app._run_opts)))
        app._last_build = ("/tmp/x/maps/DM/mohdm2.bsp", None, None, None, "dm")
        app._shown = ("pk3", "maps/DM/mohdm1.bsp")
        app._rebuild_shown()
        self.assertEqual(calls, ["close", ("pk3", "maps/DM/mohdm1.bsp", {"force": True})])

    def test_built_map(self):
        app = edit__editor()
        got = []
        app._viewer_open_busy = lambda: False
        app._close_viewer = lambda: None
        app._load = lambda *a: got.append(a)
        app._log_line = lambda *a, **k: None
        app._last_build = ("/maps/a.bsp", None, None, None, None)
        app._shown = None
        app._rebuild_shown()
        self.assertEqual(got, [("/maps/a.bsp", None, None, None, None)])

    def _open_page(self):
        """An app with a map open in the pane: the page's answers are played by hand."""
        app = edit__editor()
        d = app.__dict__
        d.update(_webview=object(), _embed_url="file:///x#embed", _run_opts={}, _opening_view=False,
                 _reopen_map=None, _last_build=None, _shown=("pk3", "maps/DM/mohdm1.bsp"),
                 _outdir="out", _entry_subdir=lambda entry: "maps")
        d["js"], d["logs"], d["later"], d["calls"] = [], [], [], []
        d["_page_js"] = lambda j: app.js.append(j)
        d["_log_line"] = lambda t, *a, **k: app.logs.append(t)
        d["after"] = lambda ms, fn: app.later.append(fn)
        d["_open_pk3_model"] = lambda entry, loose_path=None: app.calls.append(("pk3", entry, dict(app._run_opts)))
        d["_answer"] = "cancel"
        d["_unsaved_dialog"] = lambda *a, **k: app._answer
        return app

    def _base_close(self):
        """The window's own close (the pane back to its start page), not run here."""
        base = [c for c in E.EditApp.__mro__ if c.__name__ == "map_MapApp"][0].__mro__[1]
        return mock.patch.object(base, "_close_viewer", lambda self: None)

    def test_asks_the_page_first(self):
        # a map open in the pane: Rebuild asks the page (as Esc), and rebuilds once it lets go
        app = self._open_page()
        with self._base_close():
            app._rebuild_shown()
            self.assertTrue(any("closeViewer" in j for j in app.js))
            self.assertEqual(app.calls, [])
            app._close_viewer()                     # the page: nothing unsaved, or saved / discarded
            self.assertEqual(app.calls, [("pk3", "maps/DM/mohdm1.bsp", {"force": True})])
            for fn in app.later: fn()               # the wait runs out after the answer: no second rebuild
            self.assertEqual(len(app.calls), 1)

    def test_cancel_keeps_the_map(self):
        # unsaved changes and Cancel: the map stays open and nothing is rebuilt, then or later
        app = self._open_page()
        with self._base_close():
            app._rebuild_shown()
            self.assertIn("rebuilding", app._close_ask_q())
            app._close_ask({"brushes": 2, "new": 1, "changed": 0, "name": "mohdm1"})
            for fn in app.later: fn()
            app._close_viewer()
            self.assertEqual(app.calls, [])
            self.assertTrue(any("not rebuilt" in t for t in app.logs))

    def test_tree_rebuild_asks_first(self):
        # the tree's right-click Rebuild in viewer: asked the same way, then rebuilt
        app = self._open_page()
        got = []
        base = [c for c in E.EditApp.__mro__ if c.__name__ == "map_MapApp"][0].__mro__[1]
        with self._base_close(), mock.patch.object(base, "_ctx_open",
                lambda self, entry, theme=None, no_open=False, force=False: got.append((entry, force))):
            app._ctx_open("maps/DM/mohdm2.bsp", force=True)
            self.assertEqual(got, [])
            self.assertTrue(any("closeViewer" in j for j in app.js))
            app._close_viewer()
            self.assertEqual(got, [("maps/DM/mohdm2.bsp", True)])
            app._ctx_open("maps/DM/mohdm3.bsp")      # a plain open goes straight on, as before
            self.assertEqual(got[-1], ("maps/DM/mohdm3.bsp", False))

    def test_opening_the_map_on_show(self):
        # the map that is open, opened again (compiled over, say): Rebuild with its questions,
        # not "Loaded existing" with nothing to see
        app = self._open_page()
        page = os.path.abspath(os.path.join("out", "a", "mohdm1_bsp_view.html"))
        app.__dict__.update(_embed_url=pathlib.Path(page).as_uri() + "#edit=1", _auto_open=edit__On(True), _batch_signal=lambda: None)
        with self._base_close():
            self.assertTrue(app._page_on_show(page))
            # another folder's map of the same name is another page
            other = os.path.abspath(os.path.join("out", "b", "mohdm1_bsp_view.html"))
            self.assertFalse(app._open_again(other, None, "mohdm1.bsp"))
            # a Rebuild itself, a build that opens nothing and one for the browser go on as asked
            for o in ({"force": True}, {"no_open": True}, {"external": True}, {"theme": "light"}):
                app._run_opts = dict(o)
                self.assertFalse(app._open_again(page, None, "mohdm1.bsp"), o)
                self.assertEqual(app._run_opts, o)
            app._run_opts = {}
            self.assertEqual(app.js, [])
            self.assertTrue(app._open_again(page, ("pk3", "maps/DM/mohdm1.bsp"), "mohdm1.bsp"))
            self.assertTrue(any("closeViewer" in j for j in app.js))
            self.assertEqual(app.calls, [])                 # nothing before the page has let go
            app._close_viewer()
            self.assertEqual(app.calls, [("pk3", "maps/DM/mohdm1.bsp", {"force": True})])
            app.__dict__["_auto_open"] = edit__On(False)     # "open when built" off: not on its own
            self.assertFalse(app._open_again(page, None, "mohdm1.bsp"))

    def test_changes_saved_in_another_file(self):
        # compiled (or saved) into another file: the page counts its changes as saved, but the
        # file a rebuild reads doesn't have them, so Rebuild asks before they go from the view
        with tempfile.TemporaryDirectory() as d:
            mine, other = os.path.join(d, "a.map"), os.path.join(d, "out", "a.map")
            os.makedirs(os.path.dirname(other))
            for p in (mine, other): open(p, "w").close()
            for answer, rebuilt, opened in (("cancel", False, []), ("build", True, []), ("open", False, [other])):
                app = self._open_page()
                got, asked = [], []
                app.__dict__.update(_shown=None, _last_build=(mine, None, None, None, None), _answer=answer,
                                    _load=lambda p, *a: got.append(p), _path_var=mock.Mock(),
                                    _unsaved_dialog=lambda title, head, body, buttons, **k: asked.append(body) or answer)
                app._rebuild_shown()                         # nothing saved elsewhere: no question here
                self.assertEqual((asked, len(app.js)), ([], 1))
                app._note_saved_in("file:///another-page", other)      # a page no longer on show
                self.assertIsNone(app._saved_in)
                app._note_saved_in(app._embed_url, other)
                app._rebuild_shown()
                self.assertEqual(len(asked), 1)
                self.assertIn(other, asked[0])
                self.assertEqual((len(app.js) == 2, got), (rebuilt, opened), answer)
                # written over the very file it was opened from: a rebuild has them all
                app._saved_in = (app._embed_url, mine, None)
                self.assertTrue(app._rebuild_without(mine))
                self.assertEqual(len(asked), 1)
                # a map out of a pak never has them
                app._rebuild_without("maps/DM/mohdm1.bsp")
                self.assertEqual(len(asked), 2)

    def test_map_file_is_watched(self):
        # a map opened from disk is one of the files its page depends on; one out of a pak isn't
        self.assertTrue(MV.parse_args(["m.bsp", "--loose"])[1]["loose"])
        self.assertFalse(MV.parse_args(["m.bsp"])[1]["loose"])
        self.assertIn("--loose", MV.USAGE)

    def test_another_map_replaces_the_rebuild(self):
        # Rebuild, then another map opened before the page answers: that map opens, no rebuild
        app = self._open_page()
        with self._base_close():
            app._rebuild_shown()
            app._open_file("/maps/b.bsp")
            opened = []
            app.__dict__["_open_file"] = lambda p, _asked=False: opened.append((p, _asked))
            app._close_viewer()
            self.assertEqual(opened, [("/maps/b.bsp", True)])
            self.assertEqual(app.calls, [])

    def test_failed_save_drops_the_rebuild(self):
        # Save as .map chosen, but the page can't make it (mohaa-close-abort): the map stays,
        # and a later Esc closes it instead of rebuilding
        app = self._open_page()
        with self._base_close():
            app._rebuild_shown()
            app._answer = "map"
            app._close_ask({"brushes": 1, "new": 0, "changed": 0, "name": "mohdm1"})
            self.assertTrue(any("modSaveThenClose" in j for j in app.js))
            app._close_abort()
            app._close_viewer()
            self.assertEqual(app.calls, [])


class edit_BspStaticProps(unittest.TestCase):
    """Save as .bsp with a static prop moved in Modify (Edit map on): its record in the static
    model lump gets the new origin, angles and scale in place; the entity lump and every
    other lump stay; deleting one, other keys or another model are refused."""
    @staticmethod
    def _bsp():
        import struct
        lumps = [b""] * 29
        lumps[0] = b"common/caulk".ljust(64, b"\0") + struct.pack("<3i", 0, 1, 0) + b"\0" * 64
        lumps[1] = b"".join(struct.pack("<4f", *p) for p in
                            ((1, 0, 0, 64), (-1, 0, 0, 64), (0, 1, 0, 64), (0, -1, 0, 64), (0, 0, 1, 64), (0, 0, -1, 64)))
        lumps[11] = b"".join(struct.pack("<3i", i, 0, 0) for i in range(6))
        lumps[12] = struct.pack("<3i", 0, 6, 0)
        lumps[13] = struct.pack("<6f4i", -64, -64, -64, 64, 64, 64, 0, 0, 0, 1)
        lumps[14] = b'{\n"classname" "worldspawn"\n}\n\0'
        rec = lambda m, o, a, sc, fv, nv: m.ljust(128, b"\0") + struct.pack("<3f3ffih", *o, *a, sc, fv, nv) + b"\0\0"
        lumps[MB.LUMP_STATICMODELDEF] = rec(b"static/chair.tik", (8, 16, 0), (0, 90, 0), 1, 0, 10) + rec(b"static/table.tik", (40, 0, 0), (0, 0, 0), 1, 30, 12)
        hdr = b"2015" + struct.pack("<ii", 19, 0)
        ofs, body, dirs = 12 + 8 * 29, b"", b""
        for lump in lumps:
            dirs += struct.pack("<ii", ofs + len(body), len(lump))
            body += lump + b"\0" * ((-len(body + lump)) % 4)
        return hdr + dirs + body

    def _set(self, **kw):
        s = {"ei": 2, "cls": "static_table", "origin": [40, 0, 0], "st": 1, "model": "static/table.tik",
             "kv": [["classname", "static_table"], ["model", "static/table.tik"], ["origin", "48 -8 4"], ["angles", "0 45 0"], ["scale", "1.25"]]}
        s.update(kw)
        return s

    def test_moved(self):
        data = self._bsp()
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "m.bsp")
            MB.write_bsp_entities(data, "", out, None, replace=[self._set()])
            b = MB.load(out)
        self.assertEqual(b.static_models[1]["origin"], (48.0, -8.0, 4.0))
        self.assertEqual(b.static_models[1]["angles"], (0.0, 45.0, 0.0))
        self.assertEqual(b.static_models[1]["scale"], 1.25)
        self.assertEqual((b.static_models[1]["firstVertexData"], b.static_models[1]["numVertexData"]), (30, 12))
        self.assertEqual(b.static_models[0], MB.Bsp(data, "a.bsp").static_models[0])

    def test_refused(self):
        data = self._bsp()
        with tempfile.TemporaryDirectory() as d:
            out = os.path.join(d, "m.bsp")
            for bad in (self._set(**{"del": True}),
                        self._set(kv=[["classname", "static_table"], ["targetname", "t"]]),
                        self._set(kv=[["classname", "static_table"], ["model", "static/chair.tik"]]),
                        self._set(origin=[0, 0, 0]),
                        self._set(st=5)):
                with self.assertRaises(MB.BspError):
                    MB.write_bsp_entities(data, "", out, None, replace=[bad])
            self.assertFalse(os.path.exists(out))


class edit_EscAsksFirst(unittest.TestCase):
    """Both viewer pages ask before an Esc closes the file."""
    def test_both_pages_ask(self):
        import mohaa_view as MV
        import mohaa_map_page as MP
        self.assertIn("window.askClose=function(note,yes)", MV.KEYS_JS)
        self.assertIn("closeViewer);\n    break;", MV._HTML_TEMPLATE)
        self.assertIn("askClose('',()=>closeViewer())", MP.HTML_TEMPLATE)


class edit_Brushes(unittest.TestCase):
    """The launcher's side of brush editing: the recovery copy, texture names, the close question."""
    def _app(self, d):
        app = edit__editor()
        app._js = []; app._page_js = app._js.append
        app._modify_backup_path = lambda info: os.path.join(d, "rec", "%s.json" % info.get("map"))
        app._log_line = lambda *a, **k: None
        return app

    def test_backup_keeps_brush_only_work(self):
        with tempfile.TemporaryDirectory() as d:
            app = self._app(d)
            good = {"map": "m", "mt": "1", "ents": [], "brush": {"ops": [{"at": 10, "del": "a", "ins": "b"}]}}
            app._modify_backup(json.dumps(good))
            p = os.path.join(d, "rec", "m.json")
            with open(p) as f: self.assertEqual(json.load(f)["brush"]["ops"][0]["ins"], "b")
            for bad in ({"ops": [{"at": "x", "del": "", "ins": ""}]}, {"ops": []}, {"ops": "no"}, ["x"]):
                info = dict(good, brush=bad)
                app._modify_backup(json.dumps(info))
                self.assertFalse(os.path.isfile(p), bad)     # no entities and no valid brush work

    def test_backup_too_big_keeps_the_last_copy(self):
        # work past a limit never replaces a good copy with less, and the log says so (once)
        with tempfile.TemporaryDirectory() as d:
            app = self._app(d)
            said = []; app._log_line = lambda text, tag="": said.append((tag, text))
            op = {"at": 10, "del": "a", "ins": "b"}
            info = {"map": "m", "mt": "1", "ents": [{"id": 1}], "brush": {"ops": [op, op]}}
            app._modify_backup(json.dumps(info))
            p = os.path.join(d, "rec", "m.json")
            with open(p, "rb") as f: good = f.read()
            app.BRUSH_OPS_MAX = 2
            for _ in range(3):
                app._modify_backup(json.dumps(dict(info, brush={"ops": [op] * 3})))
            app.MODIFY_BACKUP_MAX = 40
            app._modify_backup(json.dumps(info))
            with open(p, "rb") as f: self.assertEqual(f.read(), good)
            self.assertEqual([tag for tag, _ in said], ["err"])
            self.assertIn("Save as .map now", said[0][1])
        # the page's own limit stays below the launcher's, so what it sends is taken
        import re as _re
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        limit = float(_re.search(r"const MOD_BK_MAX=([0-9.e]+);", page).group(1))
        self.assertLess(limit, E.EditApp.MODIFY_BACKUP_MAX)
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for text in (page, ed): self.assertIn("memWatch();if(!modBackupFits(txt))return;", text)
        self.assertIn("if(key===_modBkKey&&last===_bkLast)return;", ed)
        # and none is written over the kept one while the page still asks about restoring it
        for text in (page, ed): self.assertIn("if(!MAP||!MOD||modBackupAsked())return;", text)
        # which also lets no key or click past the question: ahead of every other listener
        guard = page.index("if(!modBackupAsked()||$('askClose'))return;")
        self.assertLess(page.index("window.addEventListener(type,e=>{"), guard)
        self.assertLess(guard, page.index("addEventListener('keydown'"))

    def test_edits_do_not_keep_old_map_texts(self):
        # every step kept for Undo holds strings of its own, never a piece of the map's text
        # (which would keep the whole text of its time in memory: 7 MB an edit on a big map)
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        for frag in ("ED.all.push({at:at,del:ownStr(del),ins:ownStr(ins),sel:sel});",
                     "op.del=ownStr(op.del);op.ins=ownStr(op.ins);ED.all.push(op);",
                     "op=Object.assign({},old,{ins:ownStr(ins)});",
                     # Clear unsaved geometry puts back steps that were in the list before
                     "for(const o of back){edTextApply(o,false);ED.all.push(o);ED.n++;}"):
            self.assertIn(frag, ed)
        self.assertEqual(ed.count("ED.all.push("), 3)        # a new place that adds steps needs ownStr too

    def test_map_reader_memory(self):
        # what the reader hands out (keys, values, texture names) must not hold the text it was
        # read from: 40 texts of 1 MB read, a few strings of each kept, and the memory in use
        import shutil, subprocess
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        core = page[page.index("/*CORE-BEGIN*/"):page.index("/*CORE-END*/")]
        js = core + """
const tex_='general_industrial/a_long_texture_name';
const brush_='{\\n( 0 0 0 ) ( 0 1 0 ) ( 1 0 0 ) '+tex_+' 0 0 0 0.5 0.5 0 0 0 +surfaceparm nodraw\\n}\\n';
const name_='"targetname" "a_name_longer_than_13"\\n';
const held_=[];
for(let i=0;i<40;i++){
  const text=('// '+i+' '.repeat(1<<20)+'\\n{\\n"classname" "worldspawn_long_name"\\n'+name_+brush_+'}\\n').split('').join('');
  const m=readMap(text),f=m.ents[0].prims[0].d.faces[0];
  if(f.tex!==tex_||f.extra!=='+surfaceparm nodraw'||m.ents[0].kvl.targetname!=='a_name_longer_than_13')throw new Error('read wrong');
  held_.push(m.ents[0].kv[0][1],m.ents[0].kv[1][1],f.tex,f.extra,ownStr(text.slice(-60)));}
globalThis.gc();
process.stdout.write(String(Math.round(process.memoryUsage().heapUsed/1048576)));
"""
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "mem.js")
            with open(path, "w", encoding="utf-8") as f: f.write(js)
            out = subprocess.run([node, "--expose-gc", path], capture_output=True, text=True, check=True).stdout
        self.assertLess(int(out), 20, "MB in use after reading 40 MB of maps")

    def test_view_failed_opens_again(self):
        # the page's process ended (out of memory, a crash): the same page in a new pane, with
        # word of the unsaved work; a page that keeps ending is closed, other processes are ignored
        app = self._app("")
        said = []; loads = []
        class Pane:
            def pack_forget(self): pass
            def destroy(self): loads.append("closed")
            def load_url(self, url): loads.append(url)
        def ensure(): app._webview = Pane(); return True
        app._ensure_webview = ensure; app.after = lambda *a: None
        app._log_line = lambda text, tag="": said.append(text)
        def close(): app._webview = None; loads.append("start page")
        app._close_viewer = close
        app._webview = Pane(); app._embed_url = "file:///m.html#embed"
        for kind in ("RenderProcessUnresponsive", "GpuProcessExited", "UtilityProcessExited"):
            app._view_failed(kind, "Unexpected")
        self.assertEqual((said, loads), ([], []))
        app._view_failed("RenderProcessExited", "OutOfMemory")
        self.assertEqual(loads, ["closed", "file:///m.html#embed"])
        self.assertIn("ran out of memory", said[0]); self.assertIn("choose Restore", said[0])
        app._view_failed("BrowserProcessExited", "Crashed")
        app._view_failed("RenderProcessExited", "OutOfMemory")
        self.assertEqual(loads[2:], ["closed", "file:///m.html#embed", "start page"])
        self.assertIn("isn't opened by itself any more", said[-1])
        app._view_failed("RenderProcessExited", "OutOfMemory")         # nothing open: nothing to do
        self.assertEqual(len(said), 3)

    def test_clear_unsaved_geometry(self):
        with tempfile.TemporaryDirectory() as d:
            app = self._app(d)
            app._modify_backup_dir = lambda: d
            app._webview = None; app._page_requests = []
            app._confirm_dialog = lambda *a, **k: True
            op = {"at": 10, "del": "( 0 0 0 )", "ins": "( 8 0 0 )"}
            same = {"ei": 3, "kv": [["a", "1"]], "orig": [["a", "1"]]}
            new = {"ei": None, "kv": [["classname", "info_null"]]}
            changed = {"ei": 4, "kv": [["a", "2"]], "orig": [["a", "1"]]}
            def put(name, text):
                with open(os.path.join(d, name), "w", encoding="utf-8") as f: f.write(text)
            def got(name):
                with open(os.path.join(d, name), encoding="utf-8") as f: return json.load(f)
            put("only.json", json.dumps({"map": "only", "ents": [same], "brush": {"ops": [op]}}))
            put("both.json", json.dumps({"map": "both", "ents": [same, new, changed], "brush": {"ops": [op]}}))
            keyed = dict(op, ins='"classname" "func_group"')
            put("keys.json", json.dumps({"map": "keys", "ents": [new, changed], "brush": {"ops": [keyed]}}))
            kept = {"modify.json": json.dumps({"map": "m", "ents": [changed]}), "bad.json": '{"brush":',
                    "note.txt": '{"brush":{"ops":[1]}}'}
            for k, v in kept.items(): put(k, v)
            self.assertTrue(app._geometry_any())
            app._clear_unsaved_geometry()
            self.assertFalse(os.path.exists(os.path.join(d, "only.json")))
            self.assertEqual(got("both.json")["ents"], [new, changed])
            self.assertNotIn("brush", got("both.json"))
            self.assertEqual(got("keys.json")["ents"], [new])     # the map entity's number may have moved
            for k, v in kept.items():
                with open(os.path.join(d, k), encoding="utf-8") as f: self.assertEqual(f.read(), v, k)
            self.assertEqual(app._geometry_scan(), [])

    def test_texture_names(self):
        app = self._app("")
        app._vfs = None; app._tex_ready = False
        for n in ("../etc/passwd", "textures/a/../../b", "models/x", 'textures/a"b', "textures/" + "x" * 300):
            app._js.clear(); app._edit_tex(n)
            self.assertIn("not a texture name", app._js[-1], n)
        app._js.clear(); app._edit_tex("textures/ok/name")
        self.assertIn("still loading", app._js[-1])

    def test_close_ask_names_brushes(self):
        app = self._app("")
        seen = []
        for choice, want in (("map", "modSaveThenClose('map')"), ("discard", "modDiscardClose()"), ("cancel", None)):
            app._js.clear()
            app._unsaved_dialog = lambda *a, c=choice: (seen.append(a), c)[1]
            app._close_ask({"new": 1, "changed": 0, "brushes": 3, "isBsp": False, "name": "room"})
            if want: self.assertIn(want, app._js[-1])
            else: self.assertEqual(app._js, [])
        self.assertIn("3 geometry changes (brushes, patches, terrain) and 1 new entity", seen[0][1])
        self.assertEqual([c[0] for c in seen[0][3]], ["map", "discard", "cancel"])

    def test_save_ask(self):
        # Save your map: which buttons, what each does, and never two windows at once
        app = self._app("")
        app._webview = object(); app.grab_current = lambda: None
        said = []; app._log_line = lambda text, tag="": said.append(text)
        seen = []; pick = ["map"]
        def dialog(*a, **k):
            seen.append(a + (k,))
            app._save_ask(info)                         # asked again meanwhile: not a second window
            return pick[0]
        app._unsaved_dialog = dialog
        info = {"why": "memory", "text": "It uses 2.5 of 4.0 GB.", "brushes": 2, "new": 1, "changed": 0,
                "isBsp": False, "name": "room"}
        app._save_ask(info)
        self.assertEqual(len(seen), 1)
        self.assertEqual(seen[0][1], "It uses 2.5 of 4.0 GB.")
        self.assertIn("room has 2 geometry changes (brushes, patches, terrain) and 1 new entity not saved", seen[0][2])
        for step in ("1. Click Save as .map", "2. Open the .map you just saved: File > Open File...", "3. Carry on editing there"):
            self.assertIn(step, seen[0][2])
        self.assertEqual([b[0] for b in seen[0][3]], ["map", "cancel"])
        self.assertEqual(seen[0][4], {"focus": "map"})
        self.assertIn('modSave("map")', app._js[-1]); self.assertEqual(app._save_asked, "memory")
        # that save failed: asked again, with the steps still there
        app._save_first = "memory"
        app._save_ask(dict(info, why="failed", text="Not saved: the disk is full."))
        self.assertEqual(seen[-1][1], "Not saved: the disk is full."); self.assertIn("2. Open the .map", seen[-1][2])
        # memory running out with everything saved: only what to open
        pick[0] = "cancel"; app._save_ask(dict(info, brushes=0, new=0))
        self.assertEqual([b[1] for b in seen[-1][3]], ["OK"]); self.assertIn("Everything in room is saved", seen[-1][2])
        # Later: nothing is sent to the page, and the log says it isn't saved
        app._js.clear(); pick[0] = "cancel"; info.update(why="restored", brushes=0, isBsp=True)
        app._save_ask(info)
        self.assertEqual(app._js, []); self.assertIn("not saved yet", said[-1])
        self.assertEqual(seen[-1][1], "Your unsaved work is back."); self.assertNotIn("1. ", seen[-1][2])
        self.assertEqual([b[0] for b in seen[-1][3]], ["map", "bsp", "cancel"])
        # nothing unsaved, an unknown reason, numbers that aren't: no window
        n = len(seen)
        for bad in (dict(info, new=0), dict(info, why="other"), dict(info, new="x"), dict(info, new=float("inf"))):
            app._save_ask(bad)
        self.assertEqual(len(seen), n)
        # another question is up: the page is asked again after it
        later = []; app.after = lambda ms, fn: later.append(fn); app.grab_current = lambda: "w"
        app._save_ask(info); self.assertEqual(len(seen), n)
        later[0](); self.assertIn('saveAsk("restored"', app._js[-1])

    def test_save_ask_places(self):
        # the places that ask, and a refused recovery copy or save asking too
        import mohaa_map_page as P
        page = open(P.__file__, encoding="utf-8").read()
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        self.assertEqual(page.count("saveAsk('restored');};"), 2)       # Restore and Discard of the entities
        self.assertIn("_REC(b);saveAsk('restored');};", ed)              # geometry only
        for frag in ("saveAsk('memory',s+'.');", "saveAsk('copy',s+'.');", "if(!MAP||!MOD||MOD.leaving||modBackupAsked())return false;"):
            self.assertIn(frag, page)
        with tempfile.TemporaryDirectory() as d:
            app = self._app(d)
            app._modify_backup_refused("a test"); app._modify_backup_refused("a test")
            self.assertEqual([("saveAsk('copy'" in j) for j in app._js], [True])
            app._js.clear(); app._cfg = {}; app._tmp = None
            for asked in ("memory", None):                               # only a save from the window asks again
                app._save_asked = asked
                app._modify_save({"kind": "bsp", "isBsp": False, "src": "", "name": "m"})
            self.assertEqual(sum("saveAsk('failed'" in j for j in app._js), 1)
            self.assertIsNone(app._save_asked); self.assertEqual(app._save_first, "memory")

    def test_memory_readings(self):
        # the page is told the lower of two readings in a row of the same page
        import mohaa_map_launcher as ML_
        app = self._app(""); app.after = lambda ms, fn: "job"
        app._webview = object(); app._embed_url = "a"
        old = ML_.view_process_memory
        def look(used):
            app._js.clear(); ML_.view_process_memory = lambda pane: used
            app._view_memory_watch(); return app._js[-1:] and int(app._js[-1].split("memWatch(")[1].split(")")[0])
        try:
            self.assertEqual([look(9), look(7), look(8)], [[], 7, 7])
            app._embed_url = "b"
            self.assertEqual([look(9), look(2), look(0), look(5)], [[], 2, [], []])
            app._webview = None; self.assertEqual(look(9), []); self.assertIsNone(app._view_memory_job)
        finally: ML_.view_process_memory = old

    def test_open_asks_the_page_first(self):
        """Opening another map with one in the pane asks that page (as Esc does) instead of
        navigating away, so the browser's own "Leave site?" never comes up; the new map opens
        when the page lets go, and not at all after Cancel."""
        app = self._app("")
        loaded = []
        class WV:
            def load_url(self, u): loaded.append(u)
        app._webview = WV(); app._embed_url = "file:///o/old_map_view.html#embed"
        app._ensure_webview = lambda: True
        app._set_status = lambda *a: None
        app.after = lambda ms, fn: None
        app._embed_merge_ui = lambda: None
        app._editor_hash = lambda: ""; app._theme = "dark"
        app._open_file("/o/new_bsp_view.html")
        self.assertEqual(loaded, [])
        self.assertIn("closeViewer()", app._js[-1])
        self.assertEqual(app._open_after, "/o/new_bsp_view.html")
        # unsaved: the question names the map waiting; Cancel keeps the old page
        seen = []
        app._unsaved_dialog = lambda *a: (seen.append(a), "cancel")[1]
        app._close_ask({"new": 0, "changed": 0, "brushes": 2, "isBsp": False, "name": "room"})
        self.assertIn("before opening new_bsp_view.html", seen[0][2])
        self.assertIsNone(app._open_after)
        app._open_file("/o/new_bsp_view.html")
        # saved / discarded / nothing unsaved: the page's close opens the new map
        app._close_viewer()
        self.assertEqual(len(loaded), 1)
        # the address this system gives that path (Windows adds the drive letter)
        page = pathlib.Path(os.path.abspath("/o/new_bsp_view.html")).as_uri()
        self.assertTrue(loaded[0].startswith(page + "#embed"))
        self.assertIsNone(app._open_after)


class edit_Compile(unittest.TestCase):
    """The compiler: this system's ommap build compiles New map's room, and a room with its
    floor taken away leaks, with the trail read back."""
    class _Vfs:
        def __init__(self, files): self.files = files
        def names(self): return self.files.keys()
        def exists(self, n): return n in self.files
        def read(self, n): return self.files.get(n)

    def setUp(self):
        import mohaa_compile as MCO
        self.MCO = MCO
        if not MCO.ommap_path():
            self.skipTest("no ommap build for " + MCO.platform_dir())

    def _compile(self, d, text, name="room", extra=None):
        src = os.path.join(d, name + ".map")
        with open(src, "w", newline="\n") as f: f.write(text)
        files = {"scripts/common.shader": b"textures/common/caulk\n{\n\tsurfaceparm nodraw\n}\n",
                 "scripts/../evil.shader": b"x", "models/x.tik": b"x"}
        files.update(extra or {})
        vfs = self._Vfs(files)
        work = os.path.join(d, "ws"); os.makedirs(work)
        return src, self.MCO.compile_map(src, vfs, work, ("bsp",), log=lambda line: None), work

    def test_room(self):
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, E.starter_map("room"))
            self.assertTrue(res["ok"], res.get("why"))
            self.assertIsNone(res["leak"])
            with open(res["bsp"], "rb") as f: b = MB.Bsp(f.read())
            self.assertGreater(len(b.surfaces), 0)
            # only the shader scripts went into the compiler's folder, and none outside it
            self.assertEqual(sorted(os.listdir(os.path.join(work, "ommap_game", "main", "scripts"))), ["common.shader"])

    def test_floors_a_hair_apart(self):
        """Sloped floor brushes in line whose planes are about a hundredth of a unit apart: every one
        keeps its top face. The one lying that little behind its neighbour's plane was taken for
        inside the floor, and there was a hole in the game."""
        wall = lambda lo, hi: "{\n" + edit__box_faces(lo, hi, "general_industrial/concrete_wall1") + "\n}\n"
        height = {2136: "-576", 2152: "-577.333391", 2173: "-579.083392", 2184: "-580"}
        def floor(x, X, y, Y):
            z, Z, side = height[x], height[X], " algiers/floor 0 0 0 0.5 0.5 0 0 0"
            faces = (((x, y, z), (x, y, -584), (x, Y, -584)), ((X, Y, Z), (X, Y, -584), (X, y, -584)), ((X, y, -584), (x, y, -584), (x, y, z)),
                     ((x, Y, z), (x, Y, -584), (X, Y, -584)), ((x, Y, -584), (x, y, -584), (X, y, -584)), ((x, y, z), (x, Y, z), (X, Y, Z)))
            return "{\n" + "\n".join(" ".join("( %s %s %s )" % p for p in f) + side for f in faces) + "\n}\n"
        floors = [(2173, 2184, 5327, 5479), (2136, 2152, 5327, 5479), (2152, 2173, 5327, 5457), (2152, 2173, 5457, 5479)]
        (x, y, z), (X, Y, Z), t = (1900, 5200, -640), (2400, 5600, -300), 16
        text = ('{\n"classname" "worldspawn"\n' + wall((x, y, z - t), (X, Y, z)) + wall((x, y, Z), (X, Y, Z + t))
                + wall((x - t, y, z - t), (x, Y, Z + t)) + wall((X, y, z - t), (X + t, Y, Z + t))
                + wall((x, y - t, z - t), (X, y, Z + t)) + wall((x, Y, z - t), (X, Y + t, Z + t))
                + "".join(floor(*f) for f in floors) + '}\n{\n"classname" "info_player_start"\n"origin" "1950 5250 -600"\n}\n')
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, text)
            self.assertTrue(res["ok"], res.get("why")); self.assertIsNone(res["leak"])
            with open(res["bsp"], "rb") as f: b = MB.Bsp(f.read())
            tops = []
            for s in b.surfaces:
                P = [b.vert(k)[0] for k in range(s["firstVert"], s["firstVert"] + s["numVerts"])]
                if s["vecs"][8] > 0.9 and min(p[2] for p in P) > -600:
                    tops.append((round(min(p[0] for p in P)), round(max(p[0] for p in P)), round(min(p[1] for p in P)), round(max(p[1] for p in P))))
        self.assertEqual(sorted(tops), sorted(floors))

    def test_one_small_room(self):
        """A room inside one of the compiler's 1024-unit blocks is a single cluster with no
        portals. Full vis, passage vis and merged leafs finish, and it sees itself."""
        import struct
        wall = lambda lo, hi: "{\n" + edit__box_faces(lo, hi, "general_industrial/concrete_wall1") + "\n}\n"
        text = ('{\n"classname" "worldspawn"\n' + wall((0, 0, -16), (512, 512, 0)) + wall((0, 0, 256), (512, 512, 272))
                + wall((-16, 0, -16), (0, 512, 272)) + wall((512, 0, -16), (528, 512, 272))
                + wall((0, -16, -16), (512, 0, 272)) + wall((0, 512, -16), (512, 528, 272))
                + '}\n{\n"classname" "info_player_start"\n"origin" "64 64 40"\n}\n')
        for opt in ([], ["-passageOnly"], ["-merge"]):
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "room.map"); log = []
                with open(src, "w", newline="\n") as f: f.write(text)
                os.makedirs(os.path.join(d, "ws"))
                res = self.MCO.compile_map(src, self._Vfs({}), os.path.join(d, "ws"), ("bsp", "vis"), log=log.append, options={"vis": opt})
                self.assertTrue(res["ok"], (opt, res.get("why")))
                self.assertIsNone(res["leak"])
                self.assertTrue(any("0 numportals" in ln for ln in log), "the room has portals: the test shows nothing")
                with open(res["bsp"], "rb") as f: data = f.read()
                # the vis lump: one cluster, eight bytes a row, its own bit set
                lumps = [struct.unpack_from("<ii", data, 12 + 8 * n) for n in range(28)]
                self.assertIn(struct.pack("<iiQ", 1, 8, 1), [data[o:o + n] for o, n in lumps if n == 16], opt)

    def test_light_beside_a_detail_pillar(self):
        """A light point of a wall that lies inside a detail pillar standing against it takes the
        average of the points beside it, as in EA's light step. It was lit from inside the pillar,
        where no light comes, and left a dark strip on the wall next to the pillar. The points
        touching the ceiling beside a thin detail beam aren't dark either."""
        import struct
        wall = lambda lo, hi: "{\n" + edit__box_faces(lo, hi, "general_industrial/concrete_wall1") + "\n}\n"
        detail = lambda lo, hi: wall(lo, hi).replace(" 1 1 0 0 0", " 1 1 134217728 0 0")
        text = ('{\n"classname" "worldspawn"\n"ambientlight" "3 3 3"\n' + wall((0, 0, -16), (512, 512, 0)) + wall((0, 0, 256), (512, 512, 272))
                + wall((-16, 0, -16), (0, 512, 272)) + wall((512, 0, -16), (528, 512, 272))
                + wall((0, -16, -16), (512, 0, 272)) + wall((0, 512, -16), (512, 528, 272))
                + detail((240, 456, 0), (272, 512, 256)) + detail((384, 0, 252), (400, 512, 256))
                + '}\n{\n"classname" "info_player_start"\n"origin" "64 64 40"\n}\n'
                + '{\n"classname" "light"\n"origin" "128 256 128"\n"light" "300"\n}\n'
                + '{\n"classname" "light"\n"origin" "384 256 128"\n"light" "300"\n}\n')
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "room.map")
            with open(src, "w", newline="\n") as f: f.write(text)
            os.makedirs(os.path.join(d, "ws"))
            res = self.MCO.compile_map(src, self._Vfs({}), os.path.join(d, "ws"), ("bsp", "light"), log=lambda line: None)
            self.assertTrue(res["ok"], res.get("why")); self.assertIsNone(res["leak"])
            with open(res["bsp"], "rb") as f: data = f.read()
        lump = lambda n: struct.unpack_from("<ii", data, 12 + 8 * n)
        (so, sl), (lo, _) = lump(3), lump(2)
        light = {}
        for i in range(sl // 108):
            u = struct.unpack_from("<12i12f2if", data, so + i * 108)
            page, x0, y0, w, h = u[7:12]
            at, across, down, normal = u[12:15], u[15:18], u[18:21], u[21:24]
            if normal[1] > -0.9 or at[1] < 500 or w < 8:
                continue                                  # not the wall the pillar stands against
            for a in range(w):
                for b in range(h):
                    p = tuple(round(at[k] + a * across[k] + b * down[k]) for k in range(3))
                    light[p[0], p[2]] = max(data[lo + ((page * 128 + y0 + b) * 128 + x0 + a) * 3:][:3])
        for z in (64, 96, 128, 160, 192):
            beside = [light[x, z + dz] for x in (224, 288) for dz in (-32, 0, 32)]
            self.assertGreater(min(beside), 20)
            self.assertAlmostEqual(light[256, z], sum(beside) / 6, delta=3)
        for x in (384, 400):                             # level with the ceiling, at the beam's sides
            if (x, 256) in light:
                self.assertGreater(light[x, 256], light[x, 224] / 2)

    def test_caulk_not_drawn(self):
        """The room's outer faces are caulk: their sides keep caulk's no-draw flag, but no
        drawn surface uses a shader record carrying it."""
        import struct
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, E.starter_map("room"))
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: data = f.read()
            lump = lambda n: struct.unpack_from("<ii", data, 12 + 8 * n)
            so, sl = lump(0)
            flags = [struct.unpack_from("<i", data, so + i * 140 + 64)[0] for i in range(sl // 140)]
            so, sl = lump(3)
            drawn = {struct.unpack_from("<i", data, so + i * 108)[0] for i in range(sl // 108)}
            so, sl = lump(11)
            sides = {struct.unpack_from("<i", data, so + i * 12 + 4)[0] for i in range(sl // 12)}
            self.assertTrue(drawn)
            self.assertFalse([i for i in drawn if flags[i] & 0x80])
            self.assertTrue([i for i in sides if flags[i] & 0x80])

    def test_room_light(self):
        """bsp then light: lightmaps and the light grid in the game's form."""
        import struct
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "lit.map")
            with open(src, "w", newline="\n") as f: f.write(E.starter_map("lit"))
            work = os.path.join(d, "ws"); os.makedirs(work)
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp", "light"), log=lambda line: None)
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: data = f.read()
            lump = lambda n: struct.unpack_from("<ii", data, 12 + 8 * n)
            self.assertGreater(lump(2)[1], 0)                 # lightmaps
            # texels stored to 127 at most, as the game's are (the ceiling over the light
            # is brighter than that)
            lo, ll = lump(2)
            self.assertEqual(max(data[lo:lo + ll]), 127)
            self.assertEqual(lump(16)[1], 768)                # the grid's palette
            off, ln = lump(17); doff, dln = lump(18)
            self.assertGreater(ln, 0); self.assertGreater(dln, 0)
            self.assertTrue(any(data[doff:doff + dln]))       # some light somewhere
            # the room's light as a light for models, listed by the leaves it reaches
            so, sl = lump(19)
            self.assertEqual(sl, 56)
            self.assertEqual(struct.unpack_from("<f", data, so + 24)[0], 400.0)
            vo, vl = lump(20)
            vis = struct.unpack_from("<%di" % (vl // 4), data, vo)
            self.assertEqual(vis.count(-1), lump(8)[1] // 64)  # one list per leaf
            self.assertIn(0, vis)
            # no static models: no vertex light
            self.assertEqual(lump(24)[1], 0)

    def test_entities_only(self):
        """-onlyents (MBuilder's Entities only): the entities of the .bsp compiled before are
        replaced, every other lump kept; vis skipped; no .bsp before: refused."""
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "ents.map")
            with open(src, "w", newline="\n") as f: f.write(E.starter_map("ents"))
            work = os.path.join(d, "ws"); os.makedirs(work)
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp", "vis"), log=lambda line: None,
                                       options={"bsp": ["-onlyents"]})
            self.assertFalse(res["ok"]); self.assertIn("Entities only", res["why"])
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp",), log=lambda line: None)
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: before = self.MCO._bsp_lumps(f.read())
            with open(src) as f: text = f.read()
            with open(src, "w", newline="\n") as f:
                f.write(text.replace('"classname" "worldspawn"', '"classname" "worldspawn"\n"message" "only ents"', 1))
            logged = []
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp", "vis"), log=logged.append,
                                       options={"bsp": ["-onlyents"]})
            self.assertTrue(res["ok"], res.get("why"))
            self.assertEqual(res["steps"], ["bsp"])
            self.assertTrue(any("entities only keeps" in l for l in logged), logged[-5:])
            with open(res["bsp"], "rb") as f: after = self.MCO._bsp_lumps(f.read())
            self.assertIn(b'"only ents"', after[14])
            self.assertEqual([i for i in range(28) if before[i] != after[i]], [14])

    def test_static_model_light(self):
        """A static model under the room's light, lit as the game lights a model: the
        vertex facing the light takes it, the ones facing away only the light on the whole
        model (here the grid's at its centre, the room having no ambient light), all alike."""
        import struct
        from unittest import mock
        c = (0.0, 0.0, 64.0)
        dirs = [(0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)]
        smv = b"SMV1" + struct.pack("<ii", 1, len(dirs)) + b"".join(
            struct.pack("<6f", c[0] + 8 * x, c[1] + 8 * y, c[2] + 8 * z, x, y, z) for x, y, z in dirs)
        text = E.starter_map("lit") + ('{\n"classname" "static_box"\n"model" "static/box.tik"\n'
                                       '"origin" "0 0 64"\n}\n')
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "lit.map")
            with open(src, "w", newline="\n") as f: f.write(text)
            work = os.path.join(d, "ws"); os.makedirs(work)
            with mock.patch.object(self.MCO, "static_model_vertices", lambda vfs, data, log=None: (smv, 0)):
                res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp", "light"), log=lambda line: None)
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: data = f.read()
            lump = lambda n: struct.unpack_from("<ii", data, 12 + 8 * n)
            vo, vl = lump(24)
            self.assertEqual(vl, 3 * len(dirs))
            v = [sum(data[vo + 3 * i:vo + 3 * i + 3]) for i in range(len(dirs))]
            up, away = v[0], v[1:]
            self.assertEqual(len(set(away)), 1, v)
            self.assertGreater(away[0], 0)
            self.assertGreater(up, away[0] + 30)

    def test_terrain_flags(self):
        """A terrain patch on the room's floor: nodraw and invisible triangles are holes,
        only nodraw and maxdetail ones force the land round them to split (0x8000)."""
        import struct
        rows = []
        for j in range(9):
            for i in range(9):
                a = b = ""
                if (i, j) == (1, 1): a = b = "nodraw"
                if (i, j) == (6, 6): a = "invisible"
                if (i, j) == (3, 6): a = "maxdetail"
                rows.append("   0.000000 ( %s ) ( %s )" % (a, b))
        ter = "\n".join(["// terrain", "{", " terrainDef", " {", "  9 9 0", "  -256 -256 16", "  {",
                         "   0 0 ( textures/common/caulk 0 0 0.00 256 1 1 0 0 0 )", "  }", "  {"]
                        + rows + ["  }", " }", "}"])
        text = E.starter_map("ter").replace("\n}\n// entity 1", "\n" + ter + "\n}\n// entity 1", 1)
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, text, "ter")
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: data = f.read()
            to, tl = struct.unpack_from("<ii", data, 12 + 8 * 22)
            self.assertEqual(tl, 388)                          # the one patch
            var = struct.unpack_from("<126H", data, to + 52)
            deep = [v for t in range(2) for v in var[t * 63 + 31:t * 63 + 63]]
            holes = sum(bool(v & 0x2000) + bool(v & 0x1000) for v in deep)
            self.assertEqual(holes, 3)                         # 2 nodraw, 1 invisible
            self.assertTrue(any(v & 0x8000 for v in var))
            self.assertFalse(any(v & 0x4000 for v in var))

    def test_terrain_texcoords(self):
        """A terrain patch's texture turns and shifts as a floor brush face's does (EA's
        compiler; m4l0's and m3l1b's terrain match the game's .bsp so), and a right-angle
        turn is exact: a corner at -1e-8 sent a clamped texture past its edge in the game."""
        import struct
        rows = ["   0.000000 ( ) ( )"] * 81
        def tc(texline):
            ter = "\n".join(["// terrain", "{", " terrainDef", " {", "  9 9 0", "  -256 -256 16", "  {",
                             "   0 0 ( " + texline + " )", "  }", "  {"] + rows + ["  }", " }", "}"])
            text = E.starter_map("ter").replace("\n}\n// entity 1", "\n" + ter + "\n}\n// entity 1", 1)
            with tempfile.TemporaryDirectory() as d:
                _src, res, _work = self._compile(d, text, "ter")
                self.assertTrue(res["ok"], res.get("why"))
                with open(res["bsp"], "rb") as f: data = f.read()
            to, _tl = struct.unpack_from("<ii", data, 12 + 8 * 22)
            v = struct.unpack_from("<8f", data, to + 4)
            return [(v[0], v[1]), (v[2], v[3]), (v[4], v[5]), (v[6], v[7])]    # [0][0] [0][1] [1][0] [1][1]
        self.assertEqual(tc("common/caulk 0 0 270 512 1 1 0 0 0"), [(0, 0), (-1, 0), (0, -1), (-1, -1)])
        self.assertEqual(tc("common/caulk 0 0 90 512 1 1 0 0 0"), [(0, 0), (1, 0), (0, 1), (1, 1)])
        self.assertEqual(tc("common/caulk 0 256 0 512 1 1 0 0 0"), [(0, .5), (0, -.5), (1, .5), (1, -.5)])
        # the scale is the picture's, not the shift's: EA's Q3map.exe gives these numbers
        for got, want in zip(tc("common/caulk 40 25 0 256 0.75 0.5 0 0 0"), [(0, 0), (0, -4), (8 / 3, 0), (8 / 3, -4)]):
            self.assertAlmostEqual(got[0], want[0] + 40 / 256, places=5); self.assertAlmostEqual(got[1], want[1] + 25 / 256, places=5)

    def test_fence(self):
        """A gate (a fence face, nodraw round it): its brush is a fence to the game, its
        face carries the texture equation the game finds a shot's texel by (in repeats of
        its 64 by 128 image), nodraw is passed through ("ignore"); and the floor's .jpg
        texture is laid out by the .jpg's own size."""
        import struct
        def box(a, b, tex):
            (x0, y0, z0), (x1, y1, z1) = a, b
            pts = [((x0, y0, z0), (x0, y1, z0), (x0, y0, z1)), ((x1, y0, z1), (x1, y1, z0), (x1, y0, z0)),
                   ((x0, y0, z1), (x1, y0, z0), (x0, y0, z0)), ((x0, y1, z0), (x1, y1, z0), (x0, y1, z1)),
                   ((x0, y0, z0), (x1, y0, z0), (x0, y1, z0)), ((x0, y1, z1), (x1, y0, z1), (x0, y0, z1))]
            return "{\n" + "".join("( %d %d %d ) ( %d %d %d ) ( %d %d %d ) %s 0 0 0 1 1 0 0 0\n"
                                   % (p[0] + p[1] + p[2] + (t,)) for p, t in zip(pts, tex)) + "}\n"
        gate = box((-8, -64, 0), (8, 64, 128), ["common/nodraw", "mohcommon/irongate1"] + ["common/nodraw"] * 4)
        text = E.starter_map("gate").replace("\n}\n// entity 1", "\n" + gate + "}\n// entity 1", 1)
        text = text.replace("general_structure/jh_conc512b 0 0 0 0.5 0.5", "general_structure/jh_conc512b 40 0 0 0.5 0.5")
        tga = struct.pack("<BBBHHBHHHHBB", 0, 0, 2, 0, 0, 0, 0, 0, 64, 128, 32, 8) + b"\xff" * (64 * 128 * 4)
        jpg = b"\xff\xd8\xff\xe0\x00\x04\x00\x00\xff\xc0\x00\x11\x08\x02\x00\x02\x00\x03" + b"\x00" * 9 + b"\xff\xd9"
        extra = {"scripts/common.shader": b"textures/common/caulk\n{\n\tsurfaceparm nodraw\n}\n"
                 b"textures/common/nodraw\n{\n\tqer_editorimage textures/common/nodraw.tga\n"
                 b"\tsurfaceparm nodraw\n\tsurfaceparm nonsolid\n\tsurfaceparm trans\n}\n",
                 "scripts/mohcommon.shader": b"textures/mohcommon/irongate1\n{\n\tqer_editorimage "
                 b"textures/mohcommon/irongate_1.tga\n\tsurfaceparm fence\n\tsurfaceparm alphashadow\n"
                 b"\tsurfaceparm playerclip\n\tsurfaceparm nonsolid\n\tcull none\n\t{\n\t\tmap "
                 b"textures/mohcommon/irongate_1.tga\n\t\talphaFunc GE128\n\t}\n}\n",
                 "textures/mohcommon/irongate_1.tga": tga,
                 "textures/general_structure/jh_conc512b.jpg": jpg}
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, text, "gate", extra)
            self.assertTrue(res["ok"], res.get("why"))
            with open(res["bsp"], "rb") as f: data = f.read()
            L = [struct.unpack_from("<ii", data, 12 + i * 8) for i in range(28)]
            o, l = L[0]
            sh = [(data[o + i * 140:o + i * 140 + 64].split(b"\0")[0].decode(),
                   struct.unpack_from("<i", data, o + i * 140 + 68)[0],
                   data[o + i * 140 + 76:o + i * 140 + 140].split(b"\0")[0].decode()) for i in range(l // 140)]
            o, l = L[10]; eqs = [struct.unpack_from("<8f", data, o + i * 32) for i in range(l // 32)]
            o, l = L[11]; sides = [struct.unpack_from("<3i", data, o + i * 12) for i in range(l // 12)]
            o, l = L[12]; brushes = [struct.unpack_from("<3i", data, o + i * 12) for i in range(l // 12)]
            fences = [b for b in brushes if sh[b[2]][1] & 0x2000]
            self.assertEqual(len(fences), 1)                   # the gate, and only it
            fs, ns, _ = fences[0]
            gate_sides = [sides[k] for k in range(fs, fs + ns) if sh[sides[k][1]][0] == "textures/mohcommon/irongate1"]
            self.assertEqual(len(gate_sides), 1)
            self.assertEqual(sh[gate_sides[0][1]][2], "textures/mohcommon/irongate_1.tga")
            e = eqs[gate_sides[0][2]]
            for got, want in zip(e, (0, 1 / 64, 0, 0, 0, 0, -1 / 128, 0)):   # +X face: s along y, t down z
                self.assertAlmostEqual(got, want, places=6)
            self.assertFalse(any(e0 for e0 in eqs[0]))           # equation 0 is the empty one
            for k in range(fs, fs + ns):
                if sh[sides[k][1]][0] == "textures/common/nodraw":
                    self.assertEqual((sh[sides[k][1]][2], sides[k][2]), ("ignore", 0))
            # the floor: 0.5 scale and a 40 shift on a 512-wide .jpg, so its edges (x +-256)
            # are s (+-512 + 40) / 512, .078125 past a whole repeat (ommap shifts coordinates
            # by whole repeats); 64 wide, as when the image went unread, gives .625
            vo, vl = L[4]; so, sl = L[3]
            floor_s = set()
            for i in range(sl // 108):
                t = struct.unpack_from("<12i", data, so + i * 108)
                if sh[t[0]][0] != "textures/general_structure/jh_conc512b":
                    continue
                for k in range(t[4]):
                    p = struct.unpack_from("<5f", data, vo + (t[3] + k) * 44)
                    if abs(abs(p[0]) - 256) < 0.1:
                        floor_s.add(round(p[3] % 1, 6))
            self.assertEqual(floor_s, {0.078125})

    def test_static_model_axis(self):
        """The static models' turn (AngleVectorsLeft): yaw 90 points forward along +y, left
        along -x."""
        fwd, left, up = self.MCO._axis((0.0, 90.0, 0.0))
        for got, want in ((fwd, (0, 1, 0)), (left, (-1, 0, 0)), (up, (0, 0, 1))):
            self.assertTrue(all(abs(a - b) < 1e-6 for a, b in zip(got, want)), (got, want))

    def test_alpha_shadow_images(self):
        """Only the map's alphashadow shaders' .tga images go into the game folder, by the
        lightimage, then the editor image; anything else in the scripts is left alone."""
        class Paks:
            files = {"textures/a/fence.tga": b"T1", "textures/a/edit.tga": b"T2",
                     "textures/a/solid.tga": b"T3"}
            def exists(self, p): return p in self.files
            def read(self, p): return self.files.get(p)
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "scripts"))
            with open(os.path.join(d, "scripts", "a.shader"), "w") as f:
                f.write("// x\ntextures/a/fence\n{\n surfaceparm alphashadow\n q3map_lightimage "
                        "textures/a/fence.tga\n qer_editorimage textures/a/edit.tga\n { map x }\n}\n"
                        "textures/a/solid\n{\n qer_editorimage textures/a/solid.tga\n}\n"
                        "textures/a/unused\n{\n surfaceparm alphashadow\n}\n"
                        "textures/a/bad\n{\n surfaceparm alphashadow\n qer_editorimage ../x.tga\n}\n")
            used = {"textures/a/fence", "textures/a/solid", "textures/a/bad"}
            n = self.MCO.alpha_shadow_images(Paks(), d, used, log=lambda line: None)
            self.assertEqual(n, 1)
            with open(os.path.join(d, "textures", "a", "fence.tga"), "rb") as f:
                self.assertEqual(f.read(), b"T1")
            self.assertFalse(os.path.exists(os.path.join(d, "textures", "a", "solid.tga")))
            self.assertFalse(os.path.exists(os.path.join(os.path.dirname(d), "x.tga")))

    def test_leak(self):
        t = E.starter_map("leaky")
        i = t.index("{", t.index("{") + 1); j = t.index("}", i) + 1
        with tempfile.TemporaryDirectory() as d:
            src, res, _w = self._compile(d, t[:i] + t[j:], "leaky")
            self.assertTrue(res["ok"], res.get("why"))
            self.assertTrue(res["leak"] and all(len(p) == 3 for p in res["leak"]))
            self.assertTrue(os.path.isfile(os.path.join(d, "leaky.lin")))

    def test_side_files(self):
        """What Q3map leaves beside the map: a sealed room gets its .prt and .vis; the same
        map leaking gets a .lin and loses the .prt; sealed again, the stale .lin goes. The
        .vis is the .bsp's visibility lump alone, with Com_BlockChecksum in its header."""
        import struct
        room = E.starter_map("side")
        i = room.index("{", room.index("{") + 1); j = room.index("}", i) + 1
        with tempfile.TemporaryDirectory() as d:
            src, res, work = self._compile(d, room, "side")
            self.assertTrue(res["ok"], res.get("why"))
            have = lambda ext: os.path.isfile(os.path.join(d, "side" + ext))
            self.assertTrue(have(".prt")); self.assertTrue(have(".vis")); self.assertFalse(have(".lin"))
            with open(res["bsp"], "rb") as f: bsp = f.read()
            with open(os.path.join(d, "side.vis"), "rb") as f: vis = f.read()
            self.assertEqual(vis[:4], b"2015")
            self.assertEqual(struct.unpack_from("<i", vis, 4)[0], 19)
            head = bytearray(vis[:236]); ck = struct.unpack_from("<I", head, 8)[0]; struct.pack_into("<I", head, 8, 0)
            self.assertEqual(ck, self.MCO.block_checksum(bytes(head)))
            lumps = [struct.unpack_from("<ii", vis, 12 + 8 * n) for n in range(28)]
            self.assertEqual([n for n in range(28) if lumps[n] != (0, 0)], [15])
            bo, bl = struct.unpack_from("<ii", bsp, 12 + 15 * 8)
            vo, vl = lumps[15]
            self.assertEqual(vis[vo:vo + vl], bsp[bo:bo + bl])
            # the same map, leaking: its .lin, no .prt
            with open(src, "w", newline="\n") as f: f.write(room[:i] + room[j:])
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp",), log=lambda line: None)
            self.assertTrue(res["ok"] and res["leak"])
            self.assertTrue(have(".lin")); self.assertFalse(have(".prt"))
            # sealed again: the old trail goes
            with open(src, "w", newline="\n") as f: f.write(room)
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp",), log=lambda line: None)
            self.assertTrue(res["ok"]); self.assertIsNone(res["leak"])
            self.assertFalse(have(".lin")); self.assertTrue(have(".prt"))

    def test_md4(self):
        """RFC 1320's test strings."""
        md4 = lambda b: self.MCO._md4(b).hex()
        self.assertEqual(md4(b""), "31d6cfe0d16ae931b73c59d7e0c089c0")
        self.assertEqual(md4(b"abc"), "a448017aaf21d8525fc10ae87aa6729d")
        self.assertEqual(md4(b"message digest"), "d9130a8164549fe818874806e1c7014b")
        self.assertEqual(md4(b"1234567890" * 8), "e33b4ddc9c38f2199c3e7b164fcc0536")

    def test_bad_name(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError):
                self.MCO.prepare(self._Vfs({}), d, os.path.join(d, "a b.map"))

    def test_log_names_the_build(self):
        """A compile's log starts by saying which build compiles (64-bit or 32-bit)."""
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "room.map")
            with open(src, "w", newline="\n") as f: f.write(E.starter_map("room"))
            work = os.path.join(d, "ws"); os.makedirs(work)
            lines = []
            res = self.MCO.compile_map(src, self._Vfs({}), work, ("bsp",), log=lines.append)
            self.assertTrue(res["ok"], res.get("why"))
            self.assertEqual(lines[0], "(%s)" % self.MCO.build_note(self.MCO.platform_dir()))
            self.assertRegex(lines[0], r"^\(compiler: (64|32)-bit ")


class edit_CompilerBuilds(unittest.TestCase):
    """Which ommap build compiles: Windows is asked whether it is 64-bit or 32-bit, and its
    own build is used, else one it can also run; each Windows build is what its folder says."""
    def setUp(self):
        import mohaa_compile as MCO
        self.MCO = MCO

    def _dirs(self, arch, build=22631):
        version = lambda: types.SimpleNamespace(build=build)
        with mock.patch.object(self.MCO.sys, "platform", "win32"), \
                mock.patch.object(self.MCO, "windows_arch", lambda: arch), \
                mock.patch.object(self.MCO.sys, "getwindowsversion", version, create=True):
            return self.MCO.platform_dirs()

    def test_windows_builds_by_system(self):
        self.assertEqual(self._dirs("x86_64"), ["windows-x86_64", "windows-x86"])
        self.assertEqual(self._dirs("x86"), ["windows-x86"])
        # Windows 11 on ARM runs 64-bit x86 programs; Windows 10 on ARM only 32-bit ones
        self.assertEqual(self._dirs("arm64"), ["windows-arm64", "windows-x86_64", "windows-x86"])
        self.assertEqual(self._dirs("arm64", build=19045), ["windows-arm64", "windows-x86"])

    def test_falls_back_to_a_build_that_is_there(self):
        """With no 64-bit build in bin/ommap, 64-bit Windows compiles with the 32-bit one,
        and the log says so; with neither, the 64-bit one is named as missing."""
        with tempfile.TemporaryDirectory() as d, \
                mock.patch.object(self.MCO, "OMMAP_DIR", d), \
                mock.patch.object(self.MCO.sys, "platform", "win32"), \
                mock.patch.object(self.MCO, "windows_arch", lambda: "x86_64"):
            self.assertIsNone(self.MCO.ommap_path())
            self.assertEqual(self.MCO.platform_dir(), "windows-x86_64")
            os.makedirs(os.path.join(d, "windows-x86"))
            open(os.path.join(d, "windows-x86", "ommap.exe"), "wb").close()
            self.assertEqual(self.MCO.platform_dir(), "windows-x86")
            self.assertEqual(self.MCO.ommap_path(), os.path.join(d, "windows-x86", "ommap.exe"))
            self.assertEqual(self.MCO.build_note("windows-x86"),
                             "compiler: 32-bit Windows build; bin/ommap has no 64-bit Windows build")
            os.makedirs(os.path.join(d, "windows-x86_64"))
            open(os.path.join(d, "windows-x86_64", "ommap.exe"), "wb").close()
            self.assertEqual(self.MCO.platform_dir(), "windows-x86_64")
            self.assertEqual(self.MCO.build_note("windows-x86_64"), "compiler: 64-bit Windows build")

    def test_windows_is_asked(self):
        if not sys.platform.startswith("win"):
            self.skipTest("Windows only")
        arch = self.MCO.windows_arch()
        self.assertIn(arch, ("x86_64", "arm64", "x86"))
        if sys.maxsize > 2 ** 32:
            self.assertNotEqual(arch, "x86")      # a 64-bit Python only runs on 64-bit Windows

    def test_windows_builds_are_what_their_folders_say(self):
        """bin/ommap/windows-x86_64 holds a 64-bit program, windows-x86 a 32-bit one."""
        for folder, machine, magic in (("windows-x86_64", 0x8664, 0x20B), ("windows-x86", 0x014C, 0x10B)):
            with self.subTest(folder=folder):
                with open(os.path.join(BIN, "ommap", folder, "ommap.exe"), "rb") as f:
                    head = f.read(4096)
                pe = struct.unpack_from("<I", head, 0x3C)[0]
                self.assertEqual(head[pe:pe + 4], b"PE\0\0")
                self.assertEqual(struct.unpack_from("<H", head, pe + 4)[0], machine)
                self.assertEqual(struct.unpack_from("<H", head, pe + 24)[0], magic)


class edit_CompileFlow(unittest.TestCase):
    """Compile from a .bsp's page: the page's text is written beside the .bsp picked as
    <name>.map and compiled there; the page is told its changes are in it; a .map not
    written by Compile is only replaced when the user says so."""
    def setUp(self):
        import mohaa_compile as MCO
        self.MCO = MCO
        if not MCO.ommap_path():
            self.skipTest("no ommap build for " + MCO.platform_dir())

    def _wait(self, app):
        import time
        for _ in range(600):
            if app._page_requests: break
            time.sleep(0.05)
        app._page_requests.pop(0)()

    def test_from_a_bsp_page(self):
        import queue
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "opened", "m3l1b.bsp"); os.makedirs(os.path.dirname(src))
                open(src, "wb").close()
                out = os.path.join(d, "game", "maps"); os.makedirs(out)
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None                   # no window: Tk's attribute lookup stops here
                app._compiling, app._pk3_paths = False, []
                logged, js, answers = [], [], []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({"scripts/common.shader": b"textures/common/caulk\n{\n}\n"}), True
                app._cfg = {}
                app._log_q, app._page_requests, app._webview = queue.Queue(), [], None
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = js.append
                app._unsaved_dialog = lambda title, head, body, buttons: answers.pop(0) if answers else "cancel"
                app._tip = lambda *a: None
                chosen = []
                app._compile_dialog = lambda what, game, world=None: (chosen.append(what), dict(steps="bsp", where="ask", manvis=True,
                                                                                    bsp_v=True, light_extra=True))[1]
                E.filedialog.asksaveasfilename = lambda **k: os.path.join(out, "m3l1b.bsp")
                body = json.dumps({"changed": True, "unsaved": 2, "edN": 3, "modKey": "k", "isBsp": True,
                                   "mapText": E.starter_map("m3l1b")})
                # an m3l1b.map already there that Compile didn't write: asked, and Cancel keeps it
                with open(os.path.join(out, "m3l1b.map"), "w") as f: f.write("mine")
                answers[:] = ["cancel"]
                app._edit_compile(body)
                with open(os.path.join(out, "m3l1b.map")) as f: self.assertEqual(f.read(), "mine")
                self.assertFalse(app._compiling)
                answers[:] = ["yes", "stay"]
                app._edit_compile(body)
                self._wait(app)
                self.assertTrue(os.path.isfile(os.path.join(out, "m3l1b.bsp")), logged)
                with open(os.path.join(out, "m3l1b.map.bak")) as f: self.assertEqual(f.read(), "mine")
                with open(os.path.join(out, "m3l1b.map")) as f: self.assertIn("worldspawn", f.read())
                self.assertTrue(any("edCompiledSaved(3" in j for j in js), js)
                self.assertEqual(app._compile_switches(app._cfg.get("compile_opts") or {"steps": "bsp", "bsp_v": True,
                                 "light_extra": True, "manvis": True, "viscap": False}),
                                 {"bsp": ["-v"], "vis": [], "light": ["-extra", "-sunscale", "0.82"]})
                self.assertIn("as you see it here", chosen[0])
                # the .map it wrote is replaced next time without asking
                answers[:] = ["stay"]
                app._edit_compile(body)
                self._wait(app)
                self.assertEqual(answers, [])
                # a .bsp page that sent no text can't be compiled
                app._edit_compile(json.dumps({"changed": False}))
                self.assertIn("didn't send the map's text", logged[-1])
                # the opened .bsp moved away after a compile: the page's text still compiles
                os.remove(src)
                answers[:] = ["stay"]
                app._edit_compile(body)
                self.assertTrue(app._compiling, logged)
                self.assertTrue(any("isn't there any more" in m for m in logged), logged)
                self._wait(app)
                self.assertTrue(any("Compile: wrote" in m for m in logged[-3:]), logged)
                app._edit_compile(json.dumps({"changed": False}))
                self.assertIn("open the map again", logged[-1])
                # the launcher forgot the map but the page says which it is
                app._last_build = None
                answers[:] = ["stay"]
                app._edit_compile(json.dumps(dict(json.loads(body), src=os.path.join(out, "m3l1b.map"))))
                self._wait(app)
                self.assertTrue(any("Compile: wrote" in m for m in logged[-3:]), logged)
                app._edit_compile(None)
                self.assertEqual(logged[-1], "Compile: open a map first.")
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_over_the_open_map(self):
        """Compiled to the same folder and name as the .map the viewer has open, with text that
        differs from it (the page's changes were "saved" into a .map compiled elsewhere): asked,
        close / re-open write it (the old one kept as .bak) and close or re-open the map once
        compiled; "bak" leaves it as it is and writes the new text as .map.bak, which the .bsp
        is built from; Cancel writes nothing; the same text asks nothing."""
        import queue
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "rev4.map")
                orig = E.starter_map("rev4")
                with open(src, "w", newline="") as f: f.write(orig)
                new = orig.replace('"classname" "worldspawn"', '"classname" "worldspawn"\n"message" "CHANGED"', 1)
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None
                app._compiling, app._pk3_paths = False, []
                logged, js, answers, asked, did = [], [], [], [], []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({}), True
                app._cfg = {}
                app._log_q, app._page_requests, app._webview = queue.Queue(), [], None
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = js.append
                def dlg(title, head, body, buttons):
                    asked.append([b[0] for b in buttons]); return answers.pop(0) if answers else "cancel"
                app._unsaved_dialog = dlg
                app._close_file_ask = lambda: did.append("close")
                app._path_var = type("V", (), {"set": lambda self, v: None})()
                app._load = lambda p: did.append(("load", p))
                app._compile_dialog = lambda what, game, world=None: dict(steps="bsp", where="ask")
                E.filedialog.asksaveasfilename = lambda **k: os.path.join(d, "rev4.bsp")
                body = lambda t: json.dumps({"changed": False, "edN": 3, "modKey": "k", "isBsp": False,
                                             "mapText": t, "src": src})
                def read(p):
                    with open(p) as f: return f.read()
                # Cancel: nothing written, nothing compiled
                answers[:] = ["cancel"]; app._edit_compile(body(new))
                self.assertEqual(asked[-1], ["close", "reopen", "bak", "cancel"])
                self.assertFalse(app._compiling); self.assertEqual(read(src), orig)
                # bak: the open .map as it was, the new text in .map.bak, the .bsp built from it
                answers[:] = ["bak", "stay"]; app._edit_compile(body(new)); self._wait(app)
                self.assertEqual(read(src), orig)
                self.assertIn("CHANGED", read(src + ".bak"))
                with open(os.path.join(d, "rev4.bsp"), "rb") as f: self.assertIn(b"CHANGED", f.read())
                self.assertFalse(any("edCompiledSaved" in j for j in js))     # the page's changes aren't saved
                # re-open: written over (the old kept as .bak), then the .map opened again
                answers[:] = ["reopen"]; app._edit_compile(body(new)); self._wait(app)
                self.assertIn("CHANGED", read(src)); self.assertEqual(read(src + ".bak"), orig)
                self.assertEqual(did[-1], ("load", src))
                # the same text as the file: nothing asked
                n = len(asked); answers[:] = ["stay"]; app._edit_compile(body(new)); self._wait(app)
                self.assertEqual(len(asked), n + 1)                           # only "Compiled"
                # close: written, then the map closed (and the .bsp offered)
                answers[:] = ["close", "stay"]; app._edit_compile(body(new.replace("CHANGED", "AGAIN"))); self._wait(app)
                self.assertIn("AGAIN", read(src)); self.assertEqual(did[-1], "close")
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_stop_puts_back(self):
        """A compile stopped (Shift+Esc) before it finishes writes no .bsp, and the .map it wrote
        beside it is put back: removed when it made it, its old bytes again when it replaced
        one (and the .bak that made); the .map the viewer has open is never touched."""
        import queue
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "open", "room.map"); os.makedirs(os.path.dirname(src))
                text = E.starter_map("room")
                with open(src, "w", newline="") as f: f.write(text)
                out = os.path.join(d, "out"); os.makedirs(out)
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None
                app._compiling, app._pk3_paths = False, []
                logged = []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({}), True
                app._cfg = {}
                app._log_q, app._page_requests, app._webview = queue.Queue(), [], None
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = lambda j: None
                app._unsaved_dialog = lambda *a: "yes"
                app._compile_dialog = lambda what, game, world=None: dict(steps="all", where="ask")
                E.filedialog.asksaveasfilename = lambda **k: os.path.join(out, "room.bsp")
                body = json.dumps({"changed": True, "edN": 1, "modKey": "k", "mapText": text + "// changed\n", "src": src})
                def run():
                    app._edit_compile(body)
                    self.assertTrue(app._compiling)
                    app._edit_compile_stop(ask=False)
                    self._wait(app)
                # made here: removed
                run()
                self.assertEqual(sorted(os.listdir(out)), [])
                self.assertTrue(any("stopped" in m for m in logged), logged)
                # one that was there (Compile didn't write it): its bytes again, no .bak left
                with open(os.path.join(out, "room.map"), "w") as f: f.write("mine")
                run()
                with open(os.path.join(out, "room.map")) as f: self.assertEqual(f.read(), "mine")
                self.assertEqual(sorted(os.listdir(out)), ["room.map"])
                with open(src, newline="") as f: self.assertEqual(f.read(), text)
                app._edit_compile_stop(ask=False)
                self.assertIn("no compile is running", logged[-1])
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_map_only_over_the_open_map(self):
        """"map file only" over the .map the viewer has open: the same question as Compile
        asks (the save window's own replace question is off); "bak" writes the new text as
        .map.bak and leaves the open one; re-open / close write it (the old kept as .bak), then
        open it again or close it; another .map already there: "Replace it?"."""
        import queue
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "m.map"); orig = E.starter_map("m")
                with open(src, "w", newline="") as f: f.write(orig)
                new = orig.replace('"classname" "worldspawn"', '"classname" "worldspawn"\n"message" "NEW"', 1)
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None
                app._compiling, app._pk3_paths = False, []
                logged, asked, answers, did, kw = [], [], [], [], []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({}), True
                app._cfg = {}
                app._log_q, app._page_requests, app._webview = queue.Queue(), [], None
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = lambda j: None
                def dlg(title, head, body, buttons):
                    asked.append([b[1] for b in buttons]); return answers.pop(0) if answers else "cancel"
                app._unsaved_dialog = dlg
                app._close_file_ask = lambda: did.append("close")
                app._path_var = type("V", (), {"set": lambda self, v: None})()
                app._load = lambda p: did.append(("load", p))
                app._compile_dialog = lambda what, game, world=None: dict(steps="map", where="ask")
                def save(**k): kw.append(k); return dest[0]
                E.filedialog.asksaveasfilename = save
                dest = [src]
                def read(p):
                    with open(p) as f: return f.read()
                body = json.dumps({"changed": True, "edN": 1, "modKey": "k", "mapText": new, "src": src})
                answers[:] = ["bak"]; app._edit_compile(body)
                self.assertIs(kw[-1].get("confirmoverwrite"), False)
                self.assertEqual(asked[-1], ["Yes, and close map", "Yes, and re-open map", "No, write as m.map.bak", "Cancel"])
                self.assertEqual(read(src), orig); self.assertIn("NEW", read(src + ".bak"))
                answers[:] = ["reopen"]; app._edit_compile(body)
                self.assertIn("NEW", read(src)); self.assertEqual(read(src + ".bak"), orig); self.assertEqual(did[-1], ("load", src))
                answers[:] = ["close"]; app._edit_compile(json.dumps(dict(json.loads(body), mapText=new + "// 2\n")))
                self.assertIn("// 2", read(src)); self.assertEqual(did[-1], "close")
                # another .map already there
                dest[0] = os.path.join(d, "other.map")
                with open(dest[0], "w") as f: f.write("x")
                answers[:] = ["cancel"]; app._edit_compile(body)
                self.assertEqual(asked[-1], ["Replace it", "Cancel"]); self.assertEqual(read(dest[0]), "x")
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_map_only_with_world_keys(self):
        """"map file only": the .map is written with the MAP box's worldspawn keys (its brushes
        kept), nothing compiled; the MAP box is given the map's own keys."""
        import queue
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "m.map")
                with open(src, "w", newline="") as f: f.write(E.starter_map("m"))
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None
                app._compiling, app._pk3_paths = False, []
                logged, js, got = [], [], []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({}), True
                app._cfg = {}
                app._log_q, app._page_requests, app._webview = queue.Queue(), [], None
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = js.append
                app._unsaved_dialog = lambda *a: "yes"
                def dlg(what, game, world=None):
                    got.append(world)
                    kv = [kv for kv in world if kv[0] != "sundiffuse"] + [("sundiffuse", "1")]
                    return dict(steps="map", where="ask", world=kv)
                app._compile_dialog = dlg
                out = os.path.join(d, "out.map")
                E.filedialog.asksaveasfilename = lambda **k: out
                app._edit_compile(json.dumps({"changed": False}))
                self.assertEqual(app._page_requests, [])            # nothing compiled
                self.assertIn(("classname", "worldspawn"), got[0])
                with open(out) as f: t = f.read()
                self.assertEqual(self.MCO.worldspawn_keys(t)[-1], ("sundiffuse", "1"))
                with open(src) as f: t0 = f.read()
                self.assertEqual(t.count("{"), t0.count("{"))           # every brush kept
                self.assertTrue(any("wrote" in m and "nothing compiled" in m for m in logged), logged)
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_world_keys(self):
        t = '// x\r\n{\r\n"classname" "worldspawn"\r\n"sundiffuse" "3"\r\n// brush 0\r\n{\r\n( 0 0 0 ) a\r\n}\r\n}\r\n'
        self.assertEqual(self.MCO.worldspawn_keys(t), [("classname", "worldspawn"), ("sundiffuse", "3")])
        t2 = self.MCO.set_worldspawn_keys(t, [("classname", "worldspawn"), ("farplane", "2000")])
        self.assertEqual(self.MCO.worldspawn_keys(t2), [("classname", "worldspawn"), ("farplane", "2000")])
        self.assertIn('"farplane" "2000"\r\n// brush 0\r\n{', t2)
        with self.assertRaises(ValueError):
            self.MCO.set_worldspawn_keys(t, [("farplane", "1")])
        self.assertEqual(self.MCO.parse_key_lines('"a" "1"\n\n// c\n"b" ""'), [("a", "1"), ("b", "")])
        for bad in ('"a" 1', '"a" "x{"', '"" "1"'):
            with self.assertRaises(ValueError):
                self.MCO.parse_key_lines(bad)


class edit_TexturesStay(unittest.TestCase):
    """A brush face's texture is where the .map shows it after a compile, after a decompile, and
    after the editor has written the brush again. The numbers are far from the world's middle,
    where a degree or a thousandth of a scale cut off moves a texture by whole pictures."""

    @staticmethod
    def crate(c, h, yaw, lay, places=3):
        """A box turned by yaw about c, its corners written to that many places."""
        import math
        a = math.radians(yaw); X = (math.cos(a), math.sin(a)); Y = (-X[1], X[0]); out = []
        def at(p):
            u, v = p[0] * h[0], p[1] * h[1]
            return [round(x, places) for x in (c[0] + u * X[0] + v * Y[0], c[1] + u * X[1] + v * Y[1], c[2] + p[2] * h[2])]
        for ln in edit__box_faces((-1, -1, -1), (1, 1, 1), "T").splitlines():
            v = [int(x) for x in re.findall(r"-?\d+", ln)[:9]]
            out.append(" ".join("( %s %s %s )" % tuple(at(v[k:k + 3])) for k in (0, 3, 6)) + " test/crate %s 134217728 0 0" % lay)
        return "{\n" + "\n".join(out) + "\n}\n"

    def room(self):
        lo, hi = (3000, -3400, 400), (3800, -2600, 700); walls = []
        for ax in range(3):
            for s in (0, 1):
                a, b = [x - 16 for x in lo], [x + 16 for x in hi]
                if s: a[ax] = hi[ax]
                else: b[ax] = lo[ax]
                walls.append("{\n" + edit__box_faces(a, b, "test/wall") + "\n}\n")
        crates = [self.crate((3415.27, -2796.73, 460), (32, 18, 18), 60, "60.311 126 179.986 0.216518 -0.1875"),
                  self.crate((3200, -2900, 460), (32, 18, 18), 0, "10.75 -20.6 30.6 0.25 0.0078125"),
                  self.crate((3300, -3200, 460), (32, 18, 18), 30, "10.5 20 359.014 0.353553 0.25")]
        # sides at exactly 45 degrees, where the last decimal says which wall the texture is laid along
        crates += [self.crate((3500.3 + 0.137 * k, -3300.7 + 90.013 * k, 460), (20 + k, 18, 18), 45, "16 32 0 0.25 0.25", 3 + k % 4)
                   for k in range(7)]
        return ('{\n"classname" "worldspawn"\n' + "".join(walls + crates) + '}\n{\n"classname" "info_player_start"\n'
                '"origin" "3100 -3300 450"\n}\n{\n"classname" "light"\n"origin" "3100 -3300 600"\n"light" "300"\n}\n')

    def moved(self, text, b, size=512):
        """How many drawn crate polygons the .bsp has, and how far, in texels, the worst lies from
        where the .map's numbers put it (whole pictures don't count: they look the same)."""
        faces = []
        for ln in text.splitlines():
            m = re.match(r"\s*\(\s*(\S+) (\S+) (\S+)\s*\) \(\s*(\S+) (\S+) (\S+)\s*\) \(\s*(\S+) (\S+) (\S+)\s*\) test/crate (\S+) (\S+) (\S+) (\S+) (\S+) ", ln)
            if m:
                v = [float(x) for x in m.groups()]; n, d = MB.plane_from_points(v[0:3], v[3:6], v[6:9])
                faces.append((n, d, MB.quake_texture_vecs(n, (v[9], v[10]), v[11], (v[12], v[13]))))
        seen, worst = 0, 0.0
        for sf in b.surfaces:
            if b.shader_name(sf["shader"]) != "textures/test/crate": continue
            pts = [b.vert(sf["firstVert"] + k) for k in range(sf["numVerts"])]; best = None
            for n, d, vec in faces:
                if max(abs(sum(p[i] * n[i] for i in range(3)) - d) for p, _ in pts) > 0.2: continue
                off = [(sum(p[i] * vec[a][i] for i in range(3)) + vec[a][3] - st[a] * size) / size for p, st in pts for a in (0, 1)]
                e = max(abs(x - round(x)) for x in off) * size
                best = e if best is None else min(best, e)
            self.assertIsNotNone(best); seen += 1; worst = max(worst, best)
        return seen, worst

    def test_compile_and_decompile(self):
        """.map to .bsp to .map to .bsp: every crate face stays within half a texel at each step."""
        import mohaa_compile as MCO
        if not MCO.ommap_path(): self.skipTest("no ommap build for " + MCO.platform_dir())
        jpg = b"\xff\xd8\xff\xe0\x00\x04\x00\x00\xff\xc0\x00\x11\x08\x02\x00\x02\x00\x03" + b"\x00" * 9 + b"\xff\xd9"
        extra = {"textures/test/crate.jpg": jpg, "textures/test/wall.jpg": jpg}
        text = self.room()
        for step in ("compiled", "compiled again"):
            with tempfile.TemporaryDirectory() as d:
                _src, res, _w = edit_Compile._compile(types.SimpleNamespace(_Vfs=edit_Compile._Vfs, MCO=MCO), d, text, "stay", extra)
                self.assertTrue(res["ok"], res.get("why"))
                with open(res["bsp"], "rb") as f: b = MB.Bsp(f.read())
            seen, worst = self.moved(text, b)
            self.assertGreaterEqual(seen, 50, step); self.assertLess(worst, 0.5, step)
            text = MB.decompile(b, tex_size=lambda _name: (512, 512))[0]
            seen, worst = self.moved(text, b)
            self.assertGreaterEqual(seen, 50, step); self.assertLess(worst, 0.5, step + ", then decompiled")

    def test_fit_keeps_the_numbers(self):
        """The decompiler gives back the numbers a face was made with, every decimal they need."""
        n = MB.plane_from_points((4000, 100, 0), (4000, 0, 0), (4000, 0, 64))[0]
        pts = [(4000, y, z) for y in (3000, 3096) for z in (0, 64)]
        for sh, rot, sc in (((229.27, 72), 180, (0.0078125, -0.25)), ((60.311, 126), 179.986, (0.216518, -0.1875)),
                            ((0, 94), 90, (0.5, -0.5)), ((3.5, 0), 0, (1.0004, 1))):
            v = MB.quake_texture_vecs(n, sh, rot, sc)
            st = [[(sum(p[i] * v[a][i] for i in range(3)) + v[a][3]) / 256 for a in (0, 1)] for p in pts]
            gsh, grot, gsc = MB.fit_texdef(n, pts, st, 256, 256); g = MB.quake_texture_vecs(n, gsh, grot, gsc)
            off = [(sum(p[i] * g[a][i] for i in range(3)) + g[a][3]) / 256 - s[a] for p, s in zip(pts, st) for a in (0, 1)]
            # (a shift is as short as the .bsp's 32-bit numbers allow, at most 0.05 off)
            self.assertLess(max(abs(x - round(x)) for x in off) * 256, 0.06, (sh, rot, sc))
            for got, want in zip((grot,) + gsc, (rot,) + sc): self.assertAlmostEqual(got, want, delta=abs(want) * 1e-4 + 1e-3)

    def run_js(self, names, js, page=True):
        import shutil, subprocess
        import mohaa_map_page as P
        node = shutil.which("node")
        if not node: self.skipTest("node not found")
        src = open(P.__file__, encoding="utf-8").read()
        core = src[src.index("/*CORE-BEGIN*/"):src.index("/*CORE-END*/")] if page else ""
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "stay.js")
            with open(path, "w", encoding="utf-8") as f: f.write(core + "\n" + edit_EditorSums.pieces(names) + "\n" + js)
            r = subprocess.run([node, path], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stderr[-1200:])
        return json.loads(r.stdout)

    SEAM = ("vadd", "vscale", "fmt", "edRoundPts", "edPtsText", "edTexAxis", "edSameAxis", "edKeepAxis", "edFaceWritten", "edN6", "edN9",
            "edFaces", "edFaceLine", "edTexST", "edFit3", "edTurnLock", "edTexName", "SEAM_TOL", "SEAM_MIN", "SEAM_STRETCH", "SEAM_OFF",
            "seamAt", "seamMid", "edSeamOn", "edSeamTouch", "edSeamFold", "edSeamLay", "edSeamGap", "edSeamSolve", "edSeamEdges",
            "edSeamPlan", "edSeamFaces", "edSeamSeen")

    def seamless(self, brushes, tries):
        """Seamless on the brushes given ((corners seen from above, z from, z to, texture and numbers)).
        tries: lists of (brush, the way the face looks), in the order they are selected. Each gives
        [meet, slanted, open, stretch, changed, changed again, the worst gaps as the .map reads
        them back, the first face unchanged, each face's numbers, the gaps between pieces of one
        flat wall]."""
        text = '{\n"classname" "worldspawn"\n'
        for pts, z0, z1, tex in brushes:       # corners clockwise seen from above
            L = ["( %s %s %d ) ( %s %s %d ) ( %s %s %d )" % (*a, z0, *b, z0, *b, z1) for a, b in zip(pts, pts[1:] + pts[:1])]
            L += ["( 0 0 %d ) ( 0 64 %d ) ( 64 0 %d )" % (z1, z1, z1), "( 64 0 %d ) ( 0 64 %d ) ( 0 0 %d )" % (z0, z0, z0)]
            text += "{\n" + "".join("%s %s 0 0 0\n" % (p, tex) for p in L) + "}\n"
        return self.run_js(self.SEAM, """
const MAP=readMap(%s),TEXI=new Map([['textures/t/wall',{w:256,h:256,f:0}]]),EDITOR_SEE_THROUGH={clip:1},TURN=new Map(),entPl=(_ei,q)=>q;
const texFor=n=>({g:/clip/.test(n)?'clip':'',f:0,i:0,w:256,h:256,p:[]}),isWorldlike=()=>true,SC=buildScene(MAP,texFor,null);
const P=MAP.ents[0].prims,find=(b,n)=>{const l=vnorm(n),k=edFaces(P[b]).findIndex(f=>vdot(planeOf(f),l)>0.999);if(k<0)throw new Error('no face '+b+' '+n);return k;};
const back=f=>edFaces(readMap('{\\n"classname" "worldspawn"\\n{\\n'+edFaceLine(f)+'\\n}\\n}\\n').ents[0].prims[0])[0],out=[];
for(const T of %s){
  const items=T.map(([b,n])=>({pi:SC.prims.findIndex(r=>r.bn===b),fs:edFaces(P[b]),ks:[find(b,n)]})),F=edSeamFaces(items,null),seen=edSeamSeen(new Set([0]));
  const R=edSeamPlan(F,seen),N=R.out.map(back),again=edSeamPlan(F.map((X,i)=>Object.assign({},X,{f:N[i]})),seen);
  const gap=R.edges.filter(c=>c.see>0).map(c=>edSeamGap(F[c.i],N[c.i],F[c.j],N[c.j],c).map(g=>+g.end.toFixed(3)));
  out.push([R.meet,R.lines,R.open,+(R.stretch*100).toFixed(2),R.moved,again.moved,gap,F.length>0&&R.out[0]===F[0].f,N.map(f=>[f.rot,...f.sc].map(v=>+v.toFixed(4))),
    R.edges.filter(c=>c.turn===0).map(c=>Math.max(...edSeamGap(F[c.i],N[c.i],F[c.j],N[c.j],c).map(g=>+g.end.toFixed(3))))]);}
process.stdout.write(JSON.stringify(out));""" % (json.dumps(text), json.dumps(tries)))

    @staticmethod
    def seam_box(x0, y0, x1, y1): return [(x0, y0), (x0, y1), (x1, y1), (x1, y0)]

    def test_seamless_walls(self):
        """The picture crosses an inside corner, angled walls with walls running on behind them
        (whose hidden edges don't count) and a pillar standing on a wall."""
        W, B = "t/wall 17 31 0 0.75 0.75", self.seam_box
        E, N, S, X = (1, 0, 0), (0, 1, 0), (0, -1, 0), (-1, 0, 0)
        alcove = [(B(0, 296, 164, 312), 0, 160, W), ([(128, 296), (160, 296), (160, 264)], 0, 160, W), (B(160, 120, 168, 296), 0, 160, W),
                  ([(128, 120), (160, 152), (160, 120)], 0, 160, W), (B(0, 112, 160, 120), 0, 160, W), (B(0, 112, 164, 312), -16, 0, W)]
        got = self.seamless(alcove, [[[0, S], [1, (-1, -1, 0)], [2, X], [3, (-1, 1, 0)], [4, N]], [[2, X], [4, N], [0, S], [1, (-1, -1, 0)], [3, (-1, 1, 0)]],
                                     [[0, S], [4, N]], [[0, S]]])
        for r in got[:2]:
            self.assertEqual(r[:6], [4, 0, 0, 0, 4, 0]); self.assertLess(max(max(g) for g in r[6]), 0.01); self.assertTrue(r[7])
        self.assertEqual([r[:3] + r[4:5] for r in got[2:]], [[0, 0, 0, 0]] * 2)          # apart, or alone: nothing to lay
        # a pillar 8 deep and 16 wide on a wall: three edges meet, the fourth is off by the way round it
        pillar = [(B(0, 0, 16, 344), 0, 272, W), (B(-8, 200, 0, 216), 0, 336, "t/wall 3 28 0 0.75 0.75"), (B(-60, 0, -40, 344), 0, 272, "t/wall 0 0 0 0.5 0.5")]
        r = self.seamless(pillar, [[[0, X], [1, S], [1, X], [1, N]]])[0]
        self.assertEqual(r[:6], [3, 0, 1, 0, 3, 0])
        self.assertEqual(sorted(g[0] for g in r[6]), [0, 0, 0, 21.333]); self.assertLess(max(g[1] for g in r[6]), 0.01)

    def test_seamless_rings_and_slopes(self):
        """A closed room's widths are stretched a little so its last corner meets too, a thin pillar's
        aren't; slanted faces going round a bend keep their lines level and meet at every height;
        and a wall gets its texture from the wall beside it, not by way of the floor."""
        W, B = "t/wall 17 9 0 0.75 0.75", self.seam_box
        E, N, S, X = (1, 0, 0), (0, 1, 0), (0, -1, 0), (-1, 0, 0)
        room = [(B(-16, 0, 0, 500), 0, 128, W), (B(0, 500, 300, 516), 0, 128, W), (B(300, 0, 316, 500), 0, 128, W), (B(0, -16, 300, 0), 0, 128, W), (B(0, 0, 300, 500), -16, 0, W)]
        walls = [[0, E], [1, S], [2, X], [3, N]]
        got = self.seamless(room, [walls, walls + [[4, (0, 0, 1)]]])
        # 1600 units round at 0.75 are 8.33 pictures: the 1100 after the first wall take up the rest to make 8
        self.assertEqual(got[0][:6], [4, 0, 0, 5.82, 3, 0]); self.assertLess(max(max(g) for g in got[0][6]), 0.05)
        for r in got: self.assertEqual([n[0] for n in r[8][:4]], [0, 0, 0, 0])
        r = self.seamless([(B(0, 0, 32, 32), 0, 128, W)], [[[0, E], [0, N], [0, X], [0, S]]])[0]
        self.assertEqual(r[:4], [3, 0, 1, 0])
        # a small room with a doorway, 300 units round (too far off a whole number of pictures to
        # stretch): the step that is left is in a corner, never between the pieces of the flat wall
        door = [(B(0, -16, 30, 0), 0, 128, W), (B(60, -16, 90, 0), 0, 128, W), (B(30, -16, 60, 0), 96, 128, W),
                (B(-16, 0, 0, 60), 0, 128, W), (B(0, 60, 90, 76), 0, 128, W), (B(90, 0, 106, 60), 0, 128, W)]
        for first in range(6):
            faces = [[0, N], [1, N], [2, N], [3, E], [4, S], [5, X]]
            r = self.seamless(door, [[faces[first]] + faces[:first] + faces[first + 1:]])[0]
            self.assertEqual([r[:3], r[5], r[9]], [[5, 0, 1], 0, [0, 0]], first)
        # the sloping top of a bunker wall round a bend, from the first leg over the corner piece to the second
        js = self.run_js(self.SEAM, """
const mk=(P,sh,rot,sc)=>{const f={p:[...P[0],...P[1],...P[2]],tex:'t/wall',sh:sh,rot:rot,sc:sc,cont:0,flags:0,val:0,extra:'',tm:null};return{f:f,pl:planeOf(f),P:P,tex:'t/wall',size:[256,256]};};
const F=[mk([[-544,-64,0],[-544,0,48],[0,0,48],[0,-64,0]],[384,68],180,[-2.125,-2.3125]),mk([[0,-64,0],[0,0,48],[64,0,0]],[0,0],45,[2,2]),mk([[0,0,48],[0,992,48],[64,992,0],[64,0,0]],[0,0],0,[0.5,0.5])];
const R=edSeamPlan(F,null),z=F.map((X,i)=>X.P.map(p=>+(edTexST(R.out[i],X.pl,p)[1]-edTexST(F[0].f,F[0].pl,F[0].P[p[2]?1:0])[1]).toFixed(3)));
process.stdout.write(JSON.stringify([F.map(X=>X.pl[2]>0),R.meet,R.lines,R.open,z.map(L=>L.every(v=>Math.abs(v/256-Math.round(v/256))<1e-4)),R.edges.map(c=>+c.gap[0].mid.toFixed(3)+0)]));""")
        self.assertEqual(js, [[True] * 3, 0, 2, 0, [True] * 3, [0, 0]])
        # with the steeper faces under them selected too: the long level bends meet, and the boards
        # still do at every height round the corner, though the corner pieces lean more
        js = self.run_js(self.SEAM, """
const mk=(P,sh,rot,sc)=>{const f={p:[...P[0],...P[1],...P[2]],tex:'t/wall',sh:sh,rot:rot,sc:sc,cont:0,flags:0,val:0,extra:'',tm:null};return{f:f,pl:planeOf(f),P:P,tex:'t/wall',size:[512,512]};};
const F=[mk([[-544,-64,0],[-544,0,48],[0,0,48],[0,-64,0]],[384,68],180,[-2.125,-2.3125]),mk([[0,-64,0],[0,0,48],[64,0,0]],[0,0],45,[2,2]),mk([[0,0,48],[0,992,48],[64,992,0],[64,0,0]],[0,0],0,[0.5,0.5]),
  mk([[-544,-96,-80],[-544,-64,0],[0,-64,0],[0,-96,-80]],[1,2],0,[1,1]),mk([[0,-96,-80],[0,-64,0],[64,0,0],[96,0,-80]],[3,4],0,[1,1]),mk([[96,0,-80],[64,0,0],[64,992,0],[96,992,-80]],[5,6],0,[1,1])];
const R=edSeamPlan(F,null),E=R.edges.map(c=>[c.len>500,Math.abs(c.q[2]-c.p[2])>1,...c.gap.map(g=>g.end<0.01)]);
process.stdout.write(JSON.stringify([E.length,E.every(e=>e[3]),E.filter(e=>e[0]).map(e=>e[2]),E.filter(e=>!e[1]).every(e=>e[2]),R.out.map(f=>f.rot%90)]));""")
        self.assertEqual(js, [7, True, [True, True], True, [0, 45, 0, 0, 0, 0]])

    def test_editor_writes_moves_and_pushes(self):
        """Sides at 45 degrees with 6 decimals, as a decompiled map has them: written again to 3
        places, moved with the texture kept in the Editor and in Modify, and pushed out."""
        text = '{\n"classname" "worldspawn"\n' + "".join(
            self.crate((3500.3 + 7.1371 * k, -3300.7 + 9.0137 * k, 460), (20 + k % 9, 18, 18), 45, "16.25 32 11.5 0.0078125 0.25", 6)
            for k in range(60)) + "}\n"
        out = self.run_js(("fmt", "vadd", "vscale", "edRoundPts", "edPtsText", "edTexAxis", "edSameAxis", "edKeepAxis", "edFaceWritten",
                           "edN6", "edN9", "FACE_RE", "brMoveFace", "edFaces", "edFaceLine", "edLockFace", "edTexST", "edFit3", "edTurnLock",
                           "edShiftFace", "edMoveFaces"), """
const MAP=readMap(%s),read=l=>edFaces(readMap('{\\n"classname" "worldspawn"\\n{\\n'+l+'\\n}\\n}\\n').ents[0].prims[0])[0],d=[8.5,16,-3];
const n={faces:0,again:0,lock:0,modify:0,push:0,cut:0};
// the texels two faces show at b's points (o: how far b was moved from a, its texture with it)
const far=(a,b,o)=>{const A=planeOf(a),B=planeOf(b);let e=0;
  for(let i=0;i<9;i+=3){const q=b.p.slice(i,i+3),x=edTexST(a,A,[q[0]-o[0],q[1]-o[1],q[2]-o[2]]),y=edTexST(b,B,q);
    e=Math.max(e,Math.abs(x[0]-y[0]),Math.abs(x[1]-y[1]));}return e;};
for(const pr of MAP.ents[0].prims)edFaces(pr).forEach((f,k)=>{
  const cp=()=>edFaces(pr)[k],line=edFaceLine(f);n.faces++;
  // (0.3: a point rounded to 3 places is up to 0.0005 off its old plane, 0.07 texels at this scale)
  if(far(f,read(line),[0,0,0])>0.3)n.again++;
  if(far(f,read(edFaceLine(edMoveFaces([cp()],d,true)[0])),d)>0.3)n.lock++;
  const raw=[0,3,6].map(i=>'( '+f.p.slice(i,i+3).join(' ')+' )').join(' ')+' test/crate '+[...f.sh,f.rot,...f.sc].join(' ')+' 0 0 0';
  if(far(f,read(brMoveFace(raw,d)),d)>0.3)n.modify++;
  if(far(f,read(edFaceLine(edShiftFace(cp(),vscale(planeOf(f),8)))),[0,0,0])>0.3)n.push++;
  if(!/ 0\\.0078125 0\\.25 /.test(line))n.cut++;});
process.stdout.write(JSON.stringify(n));""" % json.dumps(text))
        self.assertEqual(out, {"faces": 360, "again": 0, "lock": 0, "modify": 0, "push": 0, "cut": 0})

    def test_corner_pulled(self):
        """One corner of a turned box pulled up: the sides that stay flat keep their textures,
        though their three points are other corners now."""
        text = '{\n"classname" "worldspawn"\n' + "".join(
            self.crate((3500.3 + 7.1371 * k, -3300.7 + 9.0137 * k, 460), (20 + k % 9, 18, 18), 45, "16.25 32 11.5 0.25 0.25", 3 + k % 4)
            for k in range(60)) + "}\n"
        out = self.run_js(("WMAX", "fmt", "vadd", "vscale", "edRoundPts", "edPtsText", "edTexAxis", "edSameAxis", "edKeepAxis", "edFaceWritten",
                           "edN6", "edN9", "edFaces", "edFaceLine", "edTexST", "edFit3", "edTurnLock", "edCheck", "edCloses", "hull3", "vlen3",
                           "brushGeom", "facesFromCorners"), """
const MAP=readMap(%s),read=l=>edFaces(readMap('{\\n"classname" "worldspawn"\\n{\\n'+l+'\\n}\\n}\\n').ents[0].prims[0])[0],n={same:0,moved:0};
for(const pr of MAP.ents[0].prims){const old=edFaces(pr),pl=old.map(planeOf),g=brushGeom(old),i=g.V.findIndex(v=>v[2]>460);
  g.V[i]=[g.V[i][0],g.V[i][1],g.V[i][2]+8];
  for(const f of facesFromCorners(g.V,old)){const w=read(edFaceLine(f)),q=planeOf(w),k=pl.findIndex(p=>vdot(p,q)>0.999999&&Math.abs(p[3]-q[3])<0.02);if(k<0)continue;
    n.same++;for(let c=0;c<9;c+=3){const p=w.p.slice(c,c+3),a=edTexST(old[k],pl[k],p),b=edTexST(w,q,p);
      if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])>0.2){n.moved++;break;}}}}
process.stdout.write(JSON.stringify([n.same,n.moved]));""" % json.dumps(text))
        self.assertGreater(out[0], 200); self.assertEqual(out[1], 0)

    def test_terrain_of_a_tall_picture(self):
        """A terrain line has one size for both ways, whatever its picture's shape, as compiled."""
        out = self.run_js((), "process.stdout.write(JSON.stringify([[64,64],[64,128]].map(([w,h])=>"
                          "terrPatchTC({sh:[40,25],rot:0,sc:[0.75,0.5],tw:256},{w:w,h:h},0,0)).map(T=>[T.s,T.t].map(a=>a.map(v=>+v.toFixed(5))))));")
        want = [[.15625, 2.82292, .15625, 2.82292], [.09766, .09766, -3.90234, -3.90234]]
        self.assertEqual(out, [want, want])

    def test_number_boxes(self):
        """A box left as it is shown stands for its whole number; one typed in, for what was typed."""
        out = self.run_js(("fmt", "WMAX", "num", "edNumField", "edNumPut", "edNumOf"), """
const box={dataset:{}},$=()=>box,edField=(id,v)=>'<input id="'+id+'" value="'+v+'">',out=[edNumField('a',0.216518,48)];
edNumPut(box,0.216518);out.push(box.value,edNumOf('a',-9,9));box.value='0.25';out.push(edNumOf('a',-9,9));
box.dataset={};box.value='0.217';out.push(edNumOf('a',-9,9));process.stdout.write(JSON.stringify(out));""", page=False)
        self.assertEqual(out, ['<input data-full="0.216518" data-as="0.217" id="a" value="0.217">', "0.217", 0.216518, 0.25, 0.217])


class edit_AsEaBuildsIt(unittest.TestCase):
    """What the compile does to the map first, as EA's Q3map does: worldspawn's map_time set
    to the compile's time, and each static prop given its model's collision brushes, turned,
    scaled and moved with it (the planes checked against Q3map.exe's own output)."""
    MASK = (b'{\r\n"classname" "worldspawn"\r\n// brush 0\r\n{\r\n'
            b"( 4 10 0 ) ( -3 10 0 ) ( -3 -9 0 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n"
            b"( -3 -9 13 ) ( -3 10 13 ) ( 4 10 13 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n"
            b"( -3 -9 16 ) ( 4 -9 16 ) ( 4 -9 0 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n"
            b"( 4 -9 16 ) ( 4 10 16 ) ( 4 10 0 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n"
            b"( 4 10 16 ) ( -3 10 16 ) ( -3 10 0 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n"
            b"( -3 10 16 ) ( -3 -9 16 ) ( -3 -9 0 ) common/metalclip 0 0 0.00 1 1 327680 32928 0 +surfaceparm detail \r\n}\r\n}\r\n")

    def setUp(self):
        import mohaa_compile as MCO
        self.MCO = MCO

    def _planes(self, text):
        out = []
        for ln in text.splitlines():
            m = E._FACE_RE.match(ln.strip())
            if m:
                v = [float(x) for x in m.groups()[:9]]
                n, d = MB.plane_from_points(v[0:3], v[3:6], v[6:9])
                out.append(tuple(round(c, 2) for c in n) + (round(d, 2),))
        return out

    def test_stamp_and_collision(self):
        room = E.starter_map("r")
        props = ('\n{\n"classname" "static_item_crate"\n"model" "static//30cal_crate.tik"\n"origin" "100 50 0"\n'
                 '"angles" "10 30 20"\n"scale" "2"\n}\n{\n"classname" "static_none"\n"model" "static/nothing.tik"\n}\n')
        vfs = edit_Compile._Vfs({"models/static/30cal_crate.map": self.MASK})
        lines = []
        out = self.MCO.ea_prepare(room + props, vfs, lines.append, now=0)
        world = out[:out.index("}\n", out.index("collision of"))]
        self.assertRegex(out.splitlines()[3] + out, r'"map_time" "\w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d 19\d\d"')
        self.assertIn("1 given their collision brushes from the paks, 1 without any", lines[-1])
        got = sorted(self._planes(world[world.index("collision of"):]))
        # Q3map.exe's planes for this crate placed so (its brush's six sides)
        want = sorted([(-0.85, -0.49, 0.17, -103.91), (0.85, 0.49, -0.17, 117.91), (0.42, -0.84, -0.34, 17.67),
                       (-0.42, 0.84, 0.34, 20.33), (-0.31, 0.21, -0.93, -20.5), (0.31, -0.21, 0.93, 46.5)])
        self.assertEqual(len(got), 6)
        for g, w in zip(got, want):
            for a, b in zip(g, w):
                self.assertAlmostEqual(a, b, delta=0.02)
        # an existing map_time is replaced, not doubled
        again = self.MCO.ea_prepare(out, vfs, lambda l: None, now=86400 * 400)
        self.assertEqual(again.count('"map_time"'), 1)
        ok, why, _c = E.check_map_text(out)
        self.assertTrue(ok, why)


class edit__NoPaks:
    """Paks with nothing in them."""
    def read(self, name):
        return None

    def names(self):
        return []

    index = {}


class edit_SaveBoxFolders(unittest.TestCase):
    """A file box starting in a folder remembered from before starts, when that folder has
    been deleted since, in the nearest folder above it that is still there, and never makes
    the deleted folders again."""

    def test_nearest_dir(self):
        near = MC.com_nearest_dir
        with tempfile.TemporaryDirectory() as d:
            d = os.path.abspath(d)
            self.assertEqual(near(d), d)
            gone = os.path.join(d, "New folder", "MOHAA old", "main", "maps", "batterytest")
            self.assertEqual(near(gone), d)
            self.assertFalse(os.path.exists(os.path.join(d, "New folder")))
            os.makedirs(os.path.join(d, "New folder", "MOHAA old"))
            self.assertEqual(near(gone), os.path.join(d, "New folder", "MOHAA old"))
        for blank in (None, "", "   ", 5):
            self.assertIsNone(near(blank))
        if sys.platform.startswith("win"):
            free = next((c for c in "ZYXWVUTSRQPONMLKJ" if not os.path.exists(c + ":\\")), None)
            if free:
                self.assertIsNone(near(free + ":\\maps\\batterytest"))   # a drive that isn't there

    def test_compile_save_box(self):
        """Compile's Save box: the deleted folder of the last compile is not made again, and the
        box starts in what is left of it; the remembered folder is kept for when it is back."""
        real_save = E.filedialog.asksaveasfilename
        try:
            with tempfile.TemporaryDirectory() as d:
                src = os.path.join(d, "opened", "m3l1b.map"); os.makedirs(os.path.dirname(src))
                with open(src, "w") as f: f.write(E.starter_map("m3l1b"))
                old = os.path.join(d, "Old_Desktop")
                gone = os.path.join(old, "New folder", "MOHAA old", "main", "maps", "batterytest")
                os.makedirs(old)
                app = E.EditApp.__new__(E.EditApp)
                app.tk = None
                app._compiling, app._pk3_paths = False, []
                logged, asked = [], []
                app._last_build = (src, None, None, None, "")
                app._tmp = os.path.join(d, "ws"); os.makedirs(app._tmp)
                app._vfs, app._tex_ready = edit_Compile._Vfs({}), True
                app._cfg = {"compile_dir": gone}
                app._log_line = lambda m, tag="": logged.append(m)
                app._save_config = lambda: None
                app._page_js = lambda js: None
                app._compile_dialog = lambda what, game, world=None: dict(steps="map", where="ask")
                E.filedialog.asksaveasfilename = lambda **k: (asked.append(k), "")[1]
                for want in (old, os.path.join(old, "New folder")):
                    asked.clear()
                    app._edit_compile(json.dumps({"changed": False}))
                    self.assertEqual(len(asked), 1, logged)
                    self.assertEqual(os.path.normcase(asked[0]["initialdir"]), os.path.normcase(want))
                    self.assertFalse(os.path.exists(os.path.join(want, "MOHAA old")))
                    self.assertEqual(app._cfg["compile_dir"], gone)
                    self.assertIn("Compile: cancelled.", logged[-1])
                    os.makedirs(os.path.join(old, "New folder"), exist_ok=True)
                # nothing remembered: the opened map's folder
                app._cfg = {}
                asked.clear()
                app._edit_compile(json.dumps({"changed": False}))
                self.assertEqual(os.path.normcase(asked[0]["initialdir"]), os.path.normcase(os.path.dirname(src)))
        finally:
            E.filedialog.asksaveasfilename = real_save

    def test_skc_save_box(self):
        """The Model Viewer's .skc Save box: <output folder>/skc, but no deleted output folder
        made again."""
        with tempfile.TemporaryDirectory() as d:
            app = ML.anim_AnimApp.__new__(ML.anim_AnimApp)
            app.tk = None                       # no window: Tk's attribute lookup stops here
            app._outdir = os.path.join(d, "views", "gone")
            self.assertEqual(app._anim_save_start(), d)
            self.assertFalse(os.path.exists(os.path.join(d, "views")))
            app._outdir = d
            self.assertEqual(app._anim_save_start(), os.path.join(d, "skc"))
            self.assertTrue(os.path.isdir(os.path.join(d, "skc")))
            # the program's own output folder is made when it isn't there yet
            own = os.path.join(d, "data")
            # (DATADIR as the method itself reads it, in the module it was written in)
            with mock.patch.dict(ML.anim_AnimApp._anim_save_start.__globals__, {"DATADIR": own}):
                app._outdir = os.path.join(own, app.OUTDIR_NAME)
                self.assertEqual(app._anim_save_start(), os.path.join(own, app.OUTDIR_NAME, "skc"))
                self.assertTrue(os.path.isdir(os.path.join(own, app.OUTDIR_NAME, "skc")))


class edit_LightSeams(unittest.TestCase):
    """Light seams ($world's window): brushes cut exactly, the seams of a small room found and
    cut away with the real compiler, the launcher's answers, and the page's side."""
    # a wall of three brushes, the middle one over a niche, whose light points don't line up
    @staticmethod
    def room():
        walls = [((0, 0, -16), (300, 300, 0)), ((0, 0, 160), (300, 300, 176)), ((-16, 0, 0), (0, 300, 160)),
                 ((300, 0, 0), (316, 300, 160)), ((0, -16, 0), (300, 0, 160)), ((0, 300, 0), (50, 316, 160)),
                 ((50, 300, 100), (140, 316, 160)), ((140, 300, 0), (300, 316, 160)), ((50, 316, 0), (140, 332, 100))]
        return ('{\n"classname" "worldspawn"\n' + "".join("{\n%s\n}\n" % edit__box_faces(lo, hi, "t/wall") for lo, hi in walls)
                + '}\n{\n"classname" "light"\n"origin" "60 260 130"\n"light" "200"\n}\n')

    def setUp(self):
        import mohaa_light_seams as LS
        self.LS = LS

    def test_cut(self):
        """The pieces fill the brush, keep its lines as they are and get caulk where it was cut;
        a cut that misses the brush or leaves less than a unit is not made."""
        LS = self.LS
        text = '{\n"classname" "worldspawn"\n{\n%s\n}\n}\n' % edit__box_faces((0, 0, 0), (96, 32, 64), "t/wall")
        brush = LS.world_brushes(text)[0]
        old = [l for l in brush.text.split("\n") if l.startswith("(")]
        two = LS.cut_brush(brush, 0, 40)
        self.assertEqual([p.bounds() for p in two], [([0, 0, 0], [40, 32, 64]), ([40, 0, 0], [96, 32, 64])])
        for p in two:
            lines = [l for l in p.text.split("\n") if l.startswith("(")]
            new = [l for l in lines if l not in old]
            self.assertEqual((len(lines), len(new)), (6, 1))
            self.assertIn("common/caulk", new[0])
        for at in (0, 96, 120, -5):
            self.assertEqual(LS.cut_brush(brush, 0, at), [brush])

    def test_bad_input(self):
        LS = self.LS
        for text in ("", "nothing", '{\n"classname" "worldspawn"\n{\n( 0 0'):
            with self.assertRaises(LS.SeamError):
                LS.world_brushes(text)
        for data in (b"", b"2015", b"IBSP" + bytes(600), b"2015" + b"\xff" * 600):
            with self.assertRaises(LS.SeamError):
                LS.Light(data)

    def test_planned_cuts(self):
        """Light points lie at multiples of 32 or half a narrow piece's width, so which cuts give
        both pieces one right on the line can be worked out; and both brushes at a seam are
        offered the same places along it."""
        LS = self.LS
        self.assertEqual([LS._lands(56, w) for w in (8, 24, 64, 192)], [True, False, False, False])
        self.assertTrue(LS._lands(-1504, 64))
        for at, way, far in ((56, -1, -136), (-1052, 1, -900), (7, 1, 200)):
            for cuts in LS._ladder(at, way, far, 32, 2):
                line = (at,) + cuts
                for a, b in zip(line, line[1:]):
                    self.assertTrue(LS._lands(a, abs(b - a)) and LS._lands(b, abs(b - a)), (at, cuts))
                self.assertTrue(LS._lands(line[-1], abs(far - line[-1])), (at, cuts))
        text = ('{\n"classname" "worldspawn"\n{\n%s\n}\n{\n%s\n}\n}\n'
                % (edit__box_faces((0, -88, -136), (64, 0, 80), "t/wall"), edit__box_faces((0, 0, 56), (48, 80, 80), "t/wall")))
        a, b = LS.world_brushes(text)
        seam = dict(p=[0, 0, 56], q=[0, 0, 80], n=(-1, 0, 0), ax=[1, 2], reach=([0, 0, 56], [0, 0, 80]), a=a, b=b)
        ways = [LS.ways_for(x, seam, span) for x, span in ((a, {1: (-88, 0), 2: (-136, 80)}), (b, {1: (0, 80), 2: (56, 80)}))]
        for brush, offered in zip((a, b), ways):
            lo, hi = brush.bounds()
            self.assertEqual(sorted(r for r, _c in offered), [r for r, _c in offered])
            for _rank, cuts in offered:
                self.assertTrue(cuts)
                for axis, at, _near in cuts:
                    self.assertIsInstance(at, int)
                    self.assertTrue(lo[axis] < at < hi[axis], (axis, at))
        level = [{tuple(at for axis, at, _n in cuts if axis == 2) for _r, cuts in offered} for offered in ways]
        self.assertIn((56,), level[0])                       # level with the other brush
        self.assertTrue({(61,), (62,), (64,)} <= level[0] & level[1])

    def test_what_hides_a_wall(self):
        """Editors mark nearly every detail brush as see-through. It still hides the wall behind
        it when its textures are on plain solid brushes too; glass doesn't."""
        LS = self.LS
        boxes = (((0, 0, 0), (64, 8, 64), "t/wall", 0), ((0, -8, 0), (64, 0, 32), "t/wall", 0x28000000),
                 ((0, -8, 32), (64, 0, 64), "t/glass", 0x28000000), ((64, -8, 0), (96, 0, 32), "t/wall", 0x28002000),
                 ((64, -8, 32), (96, 0, 64), "common/nodraw", 0))
        faces = [edit__box_faces(lo, hi, tex).replace(" 1 1 0 0 0", " 1 1 %d 0 0" % bits) for lo, hi, tex, bits in boxes]
        brushes = LS.world_brushes('{\n"classname" "worldspawn"\n' + "".join("{\n%s\n}\n" % f for f in faces) + "}\n")
        self.assertEqual([b.contents() for b in brushes], [b[3] for b in boxes])
        index = LS.WallIndex(brushes)
        self.assertEqual([index.hides(b) for b in brushes], [True, True, False, False, False])
        self.assertTrue(index.covered([32, 0, 16], (0, -1, 0)))
        self.assertFalse(index.covered([32, 0, 48], (0, -1, 0)))

    def test_cuts_in_a_strip(self):
        """A long wall can be cut across first and then along the line only in the strip beside it,
        so the rest of the wall stays whole."""
        LS = self.LS
        text = '{\n"classname" "worldspawn"\n{\n%s\n}\n}\n' % edit__box_faces((0, 0, 0), (16, 640, 96), "t/wall")
        brush = LS.world_brushes(text)[0]
        seam = dict(p=[0, 0, 40], q=[0, 0, 72], n=(-1, 0, 0), ax=[1, 2], reach=([0, 0, 40], [0, 0, 72]), a=brush, b=brush)
        halves, strips = LS._Halves(), 0
        for _rank, cuts in LS.ways_for(brush, seam, {1: (0, 640), 2: (0, 96)}):
            if any(axis == 2 and near for axis, _at, near in cuts):
                strips += 1
                boxes = [p.bounds() for p in halves.pieces(brush, cuts)]
                far = max(boxes, key=lambda b: b[1][1])
                self.assertEqual((far[0][2], far[1][2]), (0, 96))
                self.assertGreater(len([b for b in boxes if b[0][1] == 0]), 1)
        self.assertGreater(strips, 5)
        # or only in a slab behind it, which leaves the far side of a thick wall alone
        text = '{\n"classname" "worldspawn"\n{\n%s\n}\n}\n' % edit__box_faces((0, 0, 0), (200, 640, 96), "t/wall")
        brush = LS.world_brushes(text)[0]
        seam.update(a=brush, b=brush)
        ways = LS.ways_for(brush, seam, {1: (0, 640), 2: (0, 96)})[:40]
        slabs = LS.slabs_for(brush, seam, ways)
        self.assertGreater(len(slabs), len(ways))
        for _rank, cuts in slabs:
            pieces = halves.pieces(brush, cuts)
            if pieces:
                behind = [p.bounds() for p in pieces if p.bounds()[1][0] == 200]
                self.assertEqual([(b[0][1:], b[1][1:]) for b in behind], [([0, 0], [640, 96])])
                self.assertGreater(len(pieces), 2)
        self.assertEqual(LS.slabs_for(brush, dict(seam, n=(-0.8, 0.6, 0)), ways), [])

    def test_triangles_told_apart(self):
        """Two triangles that fill one square have the same box, but aren't the same face."""
        one = self.LS._middle([(0, 0, 0), (8, 0, 0), (8, 8, 0)], 0, 1)
        two = self.LS._middle([(0, 0, 0), (8, 8, 0), (0, 8, 0)], 0, 1)
        self.assertEqual((one[0], two[0]), (32, 32))
        self.assertNotEqual(one[1], two[1])
        # a corner more on an edge, as the compiler adds them, changes nothing
        more = self.LS._middle([(0, 0, 0), (4, 0, 0), (8, 0, 0), (8, 8, 0)], 0, 1)
        self.assertEqual(more[0], one[0])
        for x, y in zip(more[1], one[1]):
            self.assertAlmostEqual(x, y)
        # those points, and the one it puts in the middle of some faces, are left out
        square = [(0, 0, 5), (8, 0, 5), (8, 8, 5), (0, 8, 5)]
        for way in (1, -1):
            plain = square[::way]
            for points in (plain, plain[:1] + [(plain[1][0] / 2, plain[1][1] / 2, 5)] + plain[1:], plain + [(4, 3, 5)]):
                got = self.LS._true_corners(points, 0, 1)
                self.assertEqual(len(got), 4)
                at = got.index(plain[0])
                self.assertEqual(got[at:] + got[:at], plain)

    def test_light_may_reach_further_than_shade(self):
        """A wall lit up to x 60 and dark from there on: light may be out of place by up to 24 units,
        a shadow by 8 only, as a dark spot on a bright wall is what shows."""
        LS = self.LS

        class Wall:
            def seen_at(self, _wall, p):
                return (100, 100, 100) if p[0] < 60 else (10, 10, 10)
        face = dict(ax=(0, 1), n=(0, 0, 1), d=0.0, wall="floor")
        true = LS.TrueLight(Wall(), Wall(), None)

        def allowed(x):
            return true.allowed(face, [x, 0, 0])[0]
        self.assertEqual(allowed(0), (100, 100))
        self.assertEqual(allowed(48), (100, 100))       # 12 units beside the shadow: has to be bright
        self.assertEqual(allowed(52), (10, 100))
        self.assertEqual(allowed(80), (10, 100))        # 20 units into it: a bit of light is fine
        self.assertEqual(allowed(100), (10, 10))
        # with nothing but the map's own light to go by, both reach a whole light point's distance
        self.assertEqual(LS.TrueLight(Wall(), None, None).allowed(face, [32, 0, 0])[0], (10, 100))

    def test_harm_held_against_the_cut(self):
        """A light point that changed is put down to the brush with a cut right through it."""
        LS = self.LS
        fixer = LS._Fixer.__new__(LS._Fixer)
        text = '{\n"classname" "worldspawn"\n{\n%s\n}\n}\n' % edit__box_faces((0, 0, 0), (100, 100, 50), "t/wall")
        brush = LS.world_brushes(text)[0]
        cuts = {3: [(0, 40, None)], 4: [(0, 90, None)], 5: [(1, 60, None), (0, 40, (None, 80, None))]}
        fixer.now = {i: LS._Way(frozenset(c), LS._Halves().pieces(brush, c)) for i, c in cuts.items()}
        # a floor at z 0, light points every 20 units along x and y; the one at 40 20 went black
        s = (0, 0, 1, 0, 4, 0, 6, 0, 0, 0, 4, 2) + (0, 0, 0) + (20, 0, 0) + (0, 20, 0) + (0, 0, 1)
        was = dict(s=s, n=(0, 0, 1), px=bytes([90] * 24))
        now = dict(was, px=bytes([90] * 18 + [0] * 3 + [90] * 3))
        boxes = [(4, ([0, 0, 0], [100, 100, 50])), (3, ([0, 0, 0], [100, 100, 50]))]
        self.assertEqual(fixer._cause(now, was, boxes, None), (3, (0, 40, None)))
        # a cut that stops short of the spot had nothing to do with it
        self.assertEqual(fixer._cause(now, was, [(5, boxes[0][1])], None), (5, None))
        self.assertIsNone(fixer._cause(now, was, [(5, ([50, 0, 0], [100, 100, 50]))], None))
        self.assertEqual(fixer._nearest([(4, ([60, 0, 0], [100, 9, 9])), (3, ([0, 0, 0], [30, 9, 9]))], now, was), 3)
        self.assertEqual(fixer._cause(now, was, boxes, 3), (4, None))
        self.assertEqual(fixer._cause(now, was, boxes[:1], None), (4, None))
        self.assertIsNone(fixer._cause(was, was, boxes, None))

    def test_neighbours_follow(self):
        """Three brushes in a row that only match when all are cut: no two of them alone make it
        better, so the third has to follow. Where it can't, all stay as they were."""
        LS = self.LS

        class Row(LS._Fixer):
            def __init__(self, ways):
                self.ways = {i: [LS._Way(frozenset(c), []) for c in cuts] for i, cuts in ways.items()}
                self.now, self.copies = {}, self

            def check(self):
                pass

            def _next_to(self, i):
                return {j for j in (i - 1, i + 1) if j in self.ways}

            def _own(self, way):
                return 0.1 * len(way.cuts)

            def _edge(self, i, way, j, other):
                if bool(way.cuts) != bool(other.cuts):
                    return 5.0
                return 1.5 if {i, j} == {1, 2} and not way.cuts else 0.0
        cut = [(0, 8, None)]
        row = Row({1: [(), cut], 2: [(), cut], 3: [(), cut]})
        row.choose()
        self.assertEqual({i: bool(row._way_now(i).cuts) for i in (1, 2, 3)}, {1: True, 2: True, 3: True})
        self.assertAlmostEqual(row._cost({1, 2, 3}), 0.3)
        row = Row({1: [(), cut], 2: [(), cut], 3: [()]})
        row.choose()
        self.assertEqual({i: bool(row._way_now(i).cuts) for i in (1, 2, 3)}, {1: False, 2: False, 3: False})
        self.assertAlmostEqual(row._cost({1, 2, 3}), 1.5)

    def test_second_go(self):
        """Where a seam is left, Fix all starts again from the cut map. Each brush still comes back
        once, as the map has it, with the pieces of both goes."""
        LS, seen = self.LS, []
        boxes = [((0, 0, 0), (64, 64, 64)), ((64, 0, 0), (128, 64, 64)), ((128, 0, 0), (192, 64, 64))]
        text = '{\n"classname" "worldspawn"\n%s}\n' % "".join("{\n%s\n}\n" % edit__box_faces(lo, hi, "t/wall") for lo, hi in boxes)
        first = LS.world_brushes(text)

        class Copies:
            grid, check, fine = 32, None, None

            def __call__(self, changes):
                seen.append(changes)
                return b""

        class Job(LS._Fixer):
            goes = []

            def __init__(self, text, copies, may_cut):
                self.first, self.line, self.now, self.light = LS.world_brushes(text), "\n", {}, None
                self.copies, self.before = copies, [dict(bad=5.0)]
                self.allowed = [may_cut(b.text) for b in self.first]
                Job.goes.append(self)

            def run(self, say):
                say(0, 1)
                # the first go cuts the middle brush, the second one of its pieces and the last brush
                for i, at in {1: [(1, 96)], 2: [(2, 112), (3, 160)]}[len(Job.goes)]:
                    self.now[i] = LS._Way(frozenset([(0, at, None)]), LS.cut_brush(self.first[i], 0, at))
                self.copies(self._changes(self.now))
                self.seams = [dict(bad=3.0)] if len(Job.goes) == 1 else []
        kept, told = (LS._Fixer, LS.find_seams), []
        LS._Fixer, LS.find_seams = Job, lambda light, index: []
        try:
            got = LS.fix_all(text, Copies(), lambda turn, left: told.append((turn, left)), lambda t: t in text)
        finally:
            LS._Fixer, LS.find_seams = kept
        self.assertEqual(told, [(0, 1), (1, 1)])
        self.assertEqual(Job.goes[1].allowed, [True] * 4)
        self.assertEqual([p.bounds()[0][0] for p in got["pieces"]], [0, 64, 96, 112, 128, 160])
        self.assertEqual((got["brushes"], got["before"], got["after"]), (3, [dict(bad=5.0)], []))
        self.assertEqual([(c["i"], c["old"]) for c in got["cuts"]], [(1, first[1].text), (2, first[2].text)])
        self.assertEqual([len(LS.world_brushes('{\n"classname" "worldspawn"\n' + c["new"] + "\n}\n")) for c in got["cuts"]], [3, 2])
        # the copies are told the same as changes of the map itself
        self.assertEqual(sorted(seen[1]), sorted((c["old"], c["new"]) for c in got["cuts"]))

    def test_quick_copies(self):
        """Copies that light only the changed walls give those exactly the light of a whole
        compile, and leave the walls that stay as they were alone."""
        if not C.ommap_path():
            self.skipTest("no ommap build for " + C.platform_dir())
        LS, text = self.LS, self.room()
        with tempfile.TemporaryDirectory() as d:
            app, _js = self._host(d, text)
            path = os.path.join(d, "seams.map")
            with open(path, "w", encoding="latin-1", newline="") as f:
                f.write(text)
            copies = LS.MapCopies(sys.modules[E.EditApp.__module__], app._vfs, path, text, {}, [], lambda: False, lambda m: None)
            self.assertEqual(copies.grid, 32)
            base = LS.Light(copies([]))
            brushes = LS.world_brushes(text)
            jobs = []
            for axis, at in ((0, 20), (2, 100), (2, 64)):
                pieces = LS.cut_brush(brushes[5], axis, at)
                self.assertEqual(len(pieces), 2)
                jobs.append([(brushes[5].text, "\n".join(p.text for p in pieces))])
            known = {f["raw"]: f for f in base.faces}
            for job, faces in zip(jobs, copies.quick(jobs, known)):
                whole = {f["key"]: f["px"] for f in LS.Light(copies(job)).faces}
                self.assertEqual({f["key"]: f["px"] for f in faces}, whole)
                self.assertTrue([f for f in faces if f["raw"] not in known])
                self.assertTrue([f for f in faces if known.get(f["raw"]) is f])
            # a copy that can't be compiled is left out, and the rest still come
            odd = copies.quick([[("{\nnot there\n}", "")], jobs[0]], known)
            self.assertIsNone(odd[0])
            self.assertEqual({f["key"] for f in odd[1]}, {f["key"] for f in copies.quick(jobs[:1], known)[0]})
            fine = copies.fine()
            # points 7 apart, not 8: brushes end at multiples of 8, where a point can come out black
            self.assertAlmostEqual(max(abs(x) for f in LS.Light(fine).faces for x in f["s"][15:21]), 7, 3)
            self.assertAlmostEqual(max(abs(x) for f in base.faces for x in f["s"][15:21]), 32, 3)
            with self.assertRaises(LS.SeamError):
                copies([("{\nnot there\n}", "")])
            stopped = LS.MapCopies(sys.modules[E.EditApp.__module__], app._vfs, path, text, {}, [], lambda: True, lambda m: None)
            with self.assertRaises(LS.Stopped):
                stopped([])

    def _host(self, d, text, **req):
        """A window without a window: _edit_seams asked, and what it told the page."""
        import queue
        app = E.EditApp.__new__(E.EditApp)
        app.tk = None
        app._compiling, app._cfg, app._page_requests, app._log_q = False, {}, [], queue.Queue()
        app._tmp, app._tex_ready = d, True
        app._vfs = edit_Compile._Vfs({"scripts/common.shader": b"textures/common/caulk\n{\n\tsurfaceparm nodraw\n}\n"})
        js = []
        app._page_js, app._log_line = js.append, lambda m, tag="": None
        app.ask = lambda: app._edit_seams(json.dumps(dict(req, tag="t", mapText=text)))
        app.answer = lambda: json.loads([j for j in js if "MOHAA_SEAMS(" in j][-1][len("try{MOHAA_SEAMS("):-len(")}catch(e){}")])
        return app, js

    def _wait(self, app):
        for _ in range(1200):
            while app._page_requests:
                app._page_requests.pop(0)()
            if not app._compiling:
                return
            time.sleep(0.05)
        self.fail("no answer")

    def test_refused(self):
        with tempfile.TemporaryDirectory() as d:
            for change, why in ((dict(_compiling=True), "already running"), (dict(_tex_ready=False), "still loading")):
                app, _js = self._host(d, self.room())
                vars(app).update(change)
                app.ask()
                self.assertFalse(app.answer()["ok"])
                self.assertIn(why, app.answer()["why"])
            app, _js = self._host(d, "")
            app.ask()
            self.assertIn("map's text", app.answer()["why"])

    def test_found_and_cut_away(self):
        if not C.ommap_path():
            self.skipTest("no ommap build for " + C.platform_dir())
        text = self.room()
        with tempfile.TemporaryDirectory() as d:
            app, js = self._host(d, text, fix=False)
            app.ask()
            self.assertTrue(app._compiling)
            self._wait(app)
            r = app.answer()
            self.assertEqual((r["ok"], r["tag"], r["brushes"]), (True, "t", 9), r["why"])
            self.assertEqual(sorted(sorted((s["a"], s["b"])) for s in r["seams"]), [[5, 6], [6, 7]])
            for s in r["seams"]:
                self.assertGreater(s["jump"], 4)
                self.assertAlmostEqual(s["at"][1], 300, delta=0.2)
            app, js = self._host(d, text, fix=True)
            app.ask(); self._wait(app)
            r = app.answer()
            self.assertEqual((r["ok"], r["before"], r["seams"]), (True, 2, []), r["why"])
            self.assertTrue(any("MOHAA_SEAMS_AT(1,2)" in j for j in js))
            self.assertTrue(r["cuts"] and {c["i"] for c in r["cuts"]} <= {5, 6, 7})
            for c in r["cuts"]:
                self.assertEqual(text.count(c["old"]), 1)
                text = text.replace(c["old"], c["new"])
            self.assertEqual(len(self.LS.world_brushes(text)), r["pieces"])
            # the cut map asked again has none either; and one stopped at once says so
            app, js = self._host(d, text, fix=False)
            app.ask(); self._wait(app)
            self.assertEqual(app.answer()["seams"], [])
            app, js = self._host(d, text, fix=True)
            app.ask(); app._edit_compile_stop(); self._wait(app)
            self.assertEqual((app.answer()["ok"], app.answer()["why"]), (False, "stopped"))

    def test_page_side(self):
        """The page: the world's brushes counted as the launcher counts them, the cuts made as one
        change, a map changed meanwhile left alone, and a brush that isn't what was sent refused."""
        ed = open(os.path.join(BIN, "mohaa_map_editor.js"), encoding="utf-8").read()
        i = ed.index("const LS={tag")
        body = ed[i:ed.index("const LS_SHOWN=", i)]
        js = """
const window={},SEL=new Set(),EL={classList:{contains:()=>true}},$=()=>EL,out=[];let infoMode='world',lastHit=null,lineDirty=false,on=true,sent=null,said='',done=[];
const D={srcText:'{A}[P]{B}{C}',kind:'map',srcFile:'x'},P=(s,k)=>({ts:D.srcText.indexOf(s),te:D.srcText.indexOf(s)+s.length,kind:k,d:{}});
const MAP={ents:[{prims:[P('{A}',0),P('[P]',1),null,P('{B}',0),P('{C}',0)]}]},SC={prims:[0,1,3,4].map(bn=>({ent:0,bn:bn}))},ED={n:0,all:[]},MOD={edit:-1};
const EON=()=>on,flash=t=>{said=t;},post=m=>{sent=JSON.parse(m.split('\\n').slice(1).join('\\n'));return true;},edTxFlush=()=>{},edRemakeFlush=()=>{},modSets=()=>[],modNewEnts=()=>[],
  modMapText=()=>D.srcText,modSaveKey=()=>'k',edMark=()=>ED.all.slice(0,ED.n),lsDraw=()=>{},showInfo=()=>{},selectionChanged=()=>{},requestDraw=()=>{},fvec=v=>v.join(' '),
  edSelectOpBrushes=()=>{},edDoMany=(ops,what)=>{done.push(ops);ED.all.push(...ops);ED.n=ED.all.length;};
""" + body + """
const row=(a,b)=>({a:a,b:b,at:[1,2,3],n:[0,0,1],pair:[10,40],jump:30,bad:5}),ans=o=>window.MOHAA_SEAMS(Object.assign({ok:true,tag:LS.tag,brushes:3,seams:[]},o));
on=false;lsAsk(true);out.push([said,sent]);
lsAsk(false);out.push([sent.fix,sent.own,sent.mapText]);ans({seams:[row(1,2)]});out.push([...SEL].sort(),LS.rows.length,LS.tag);
sent=null;SEL.clear();lsAsk(false);out.push([sent,SEL.size]);                            // nothing changed since: no compile
on=true;lsAsk(true);ans({before:4,pieces:4,cuts:[{i:1,old:'{B}',new:'{b}\\n{b}'}],seams:[]});
out.push(done.length,done[0].map(o=>[o.at,o.del,o.ins]),LS.say);
lsAsk(true);ED.all.push(1);ED.n++;ans({before:1,pieces:4,cuts:[{i:1,old:'{B}',new:'x'}]});out.push(done.length,/changed meanwhile/.test(LS.say));
lsAsk(true);ans({before:1,pieces:4,cuts:[{i:0,old:'{Z}',new:'x'}]});out.push(done.length,/isn't what/.test(LS.say));
lsAsk(true);ans({brushes:9});out.push(/couldn't be matched/.test(LS.say));
lsAsk(true);const was=LS.tag;window.MOHAA_SEAMS({ok:true,tag:'another map',brushes:3,seams:[]});out.push(LS.tag===was);ans({ok:false,why:'stopped'});out.push(LS.say);
process.stdout.write(JSON.stringify(out));"""
        target = os.path.join(SANDBOX, "seams_page.js")
        with open(target, "w", encoding="utf-8") as f:
            f.write(js)
        run = subprocess.run(["node", target], capture_output=True, text=True, timeout=60)
        self.assertEqual(run.returncode, 0, run.stderr[-900:])
        self.assertEqual(json.loads(run.stdout), [
            ["Fix all cuts brushes: turn on Edit map first", None], [False, False, "{A}[P]{B}{C}"], ["p2", "p3"], 1, "",
            [None, 2], 1, [[6, "{B}", "{b}\n{b}"]],
            "4 light seams found, 0 left: 1 brush cut into 2 pieces (Undo takes it all back). Compile with light to see it.",
            1, True, 1, True, True, True, "Light seams: stopped."])


class edit_CompileOptions(unittest.TestCase):
    """The switches Compile passes on, and a .bsp's vis groups written into the .map made
    from it."""
    def setUp(self):
        import mohaa_compile as MCO
        self.MCO = MCO

    def test_switches_checked(self):
        ok = self.MCO.check_options
        self.assertEqual(ok(["-v", "-samplesize", "32", "", "-passageOnly"])[0], ["-v", "-samplesize", "32", "-passageOnly"])
        for bad in (["-gamedir"], ["C:/x"], ["-v;rm"], ["../x"], ["-tmpout"]):
            self.assertIsNone(ok(bad)[0], bad)
        app = E.EditApp.__new__(E.EditApp)
        app.tk = None
        sw = app._compile_switches({"bsp_nocurves": True, "vis_passage": True, "manvis": False,
                                    "light_extra": True, "vis_more": "-level 3"})
        self.assertEqual(sw, {"bsp": ["-nocurves", "-nomanvis"], "vis": ["-passageOnly", "-nomanvis", "-cap",
                                                                       str(E.EditApp.VIS_CAP), "-level", "3"],
                              "light": ["-extra", "-sunscale", "0.82"]})
        # the sun scale: 0.82 by default, as typed, none at 1, the default for a bad one
        sun = lambda v: app._compile_switches({"sunscale": v, "viscap": False})["light"]
        self.assertEqual(sun("1"), [])
        self.assertEqual(sun("0,9"), ["-sunscale", "0.9"])
        self.assertEqual(sun("x"), ["-sunscale", "0.82"])
        self.assertEqual(app._compile_switches({"sunscale": "0.5", "light_sunon": False, "viscap": False})["light"], [])
        # the vis work cap: on by default, its number as typed, the default for a bad one, off when unticked
        cap = lambda o: app._compile_switches(o)["vis"]
        self.assertEqual(cap({"viscap_n": "250,000"}), ["-cap", "250000"])
        self.assertEqual(cap({"viscap_n": "lots"}), ["-cap", str(E.EditApp.VIS_CAP)])
        self.assertEqual(cap({"viscap": False, "viscap_n": "5"}), [])
        self.assertEqual(app._compile_switches({"bsp_nohint": True})["bsp"], ["-nohint"])

    def test_light_detail(self):
        """The game's own 32 passes no switch at all; a finer one, chosen or typed for either
        step, goes to bsp and light alike (the light step stops when they differ)."""
        app = E.EditApp.__new__(E.EditApp)
        app.tk = None
        def got(**o):
            sw = app._compile_switches(dict(o, sunscale="1", viscap=False))
            self.assertEqual(sw["vis"], [])
            return sw["bsp"], sw["light"]
        own, fine, finest = E.EditApp.LIGHT_DETAIL
        self.assertTrue(own.startswith("32"))
        for o in ({}, {"bsp_light": own}, {"bsp_light": "nonsense"}):
            self.assertEqual(got(**o), ([], []), o)
        self.assertEqual(got(bsp_light=fine), (["-samplesize", "16"],) * 2)
        self.assertEqual(got(bsp_light=finest), (["-samplesize", "8"],) * 2)
        self.assertEqual(got(light_more="-samplesize 12"), (["-samplesize", "12"],) * 2)
        self.assertEqual(got(bsp_light=finest, bsp_more="-samplesize 4"), (["-samplesize", "4"],) * 2)

    def _bsp(self, vis_brush, clusters, rows):
        """A tiny .bsp: one world vis brush per entry of vis_brush (its planes), leafs in the
        given clusters listing those brushes, and the vis rows."""
        import struct
        lumps = [b""] * 28
        lumps[0] = (b"textures/common/vis".ljust(64, b"\0") + struct.pack("<ii", 0, 0)).ljust(140, b"\0")
        planes, sides, brushes = [], [], []
        for pl in vis_brush:
            brushes.append(struct.pack("<iii", len(sides), len(pl), 0))
            for n in pl:
                sides.append(struct.pack("<iii", len(planes), 0, 0)); planes.append(struct.pack("<4f", *n))
        lumps[1] = b"".join(planes); lumps[11] = b"".join(sides); lumps[12] = b"".join(brushes)
        lumps[13] = struct.pack("<6f4i", 0, 0, 0, 0, 0, 0, 0, 0, 0, len(brushes))
        leafs, lb = [], []
        for c, b in clusters:
            leafs.append(struct.pack("<16i", c, 0, 0, 0, 0, 0, 0, 0, 0, 0, len(lb), 1, 0, 0, 0, 0)); lb.append(b)
        lumps[8] = b"".join(leafs); lumps[6] = struct.pack("<%di" % len(lb), *lb)
        ncl = len(rows)
        lumps[15] = struct.pack("<ii", ncl, 1) + bytes(rows)
        head = b"2015" + struct.pack("<ii", 19, 0)
        off = 12 + 8 * 28
        table, data = b"", b""
        for l in lumps:
            table += struct.pack("<ii", off + len(data), len(l)); data += l
        return head + table + data

    def test_restore_leafgroups(self):
        box = lambda x0, x1: [(-1, 0, 0, -x0), (1, 0, 0, x1), (0, -1, 0, 0), (0, 1, 0, 64), (0, 0, -1, 0), (0, 0, 1, 64)]
        # clusters 0 and 1 in brush 0, 2 in brush 1; 0 and 1 see each other, nothing sees 2,
        # and 2 sees 0: so group 0 blocks group 1, and group 1 doesn't block group 0
        data = self._bsp([box(0, 64), box(128, 192)], [(0, 0), (1, 0), (2, 1)], [0b011, 0b011, 0b101])
        groups, blocks = self.MCO.bsp_leafgroups(data)
        self.assertEqual([g[1] for g in groups], [{0, 1}, {2}])
        self.assertEqual(blocks, [(0, 1)])
        face = lambda a, b, c: "( %s ) ( %s ) ( %s ) common/vis 0 0 0 0.5 0.5 268435456 1073809808 0" % (a, b, c)
        def brush(x0, x1):
            return "\n".join([face("%d 0 0" % x0, "%d 64 0" % x0, "%d 0 64" % x0), face("%d 0 64" % x1, "%d 64 0" % x1, "%d 0 0" % x1),
                              face("%d 0 64" % x0, "%d 0 0" % x1, "%d 0 0" % x0), face("%d 64 0" % x0, "%d 64 0" % x1, "%d 64 64" % x0),
                              face("%d 0 0" % x0, "%d 0 0" % x1, "%d 64 0" % x0), face("%d 64 64" % x0, "%d 0 64" % x1, "%d 0 64" % x0)])
        text = ('// MOHAA map source rebuilt from t.bsp (.bsp version 19)\n{\n"classname" "worldspawn"\n'
                "// brush 0\n{\n" + brush(0, 64) + "\n}\n// brush 1\n{\n" + brush(128, 192) + "\n}\n}\n")
        out = self.MCO.restore_leafgroups(text, data, lambda l: None)
        self.assertEqual(out.count('"classname" "vis_leafgroup"'), 2)
        self.assertIn('"targetname" "mv1"\n"target" "mv2"', out)
        self.assertNotIn("common/vis", out[:out.index("vis_leafgroup")])
        ok, why, _c = E.check_map_text(out)
        self.assertTrue(ok, why)
        self.assertEqual(self.MCO.restore_leafgroups(out, data, lambda l: None), out)   # once only
        self.assertEqual(self.MCO.loose_vis_brushes(text), 2)
        self.assertEqual(self.MCO.loose_vis_brushes(out), 0)
        # written beside an opened .bsp, every line the page counts stays where it was
        kept = self.MCO.restore_leafgroups(text, data, lambda l: None, keep_lines=True)
        before = kept[:kept.index("// vis_leafgroup")]
        self.assertEqual(before.rstrip().count(chr(10)), text.rstrip().count(chr(10)))
        # a group added by hand doesn't cost the .bsp's own, and keeps its name to itself
        own = text + '{\n"classname" "vis_leafgroup"\n"targetname" "mv1"\n{\n' + brush(256, 320) + "\n}\n}\n"
        both = self.MCO.restore_leafgroups(own, data, lambda l: None)
        self.assertEqual(both.count('"classname" "vis_leafgroup"'), 3)
        self.assertEqual(sorted(re.findall(r'"targetname" "(mv\d+)"', both)), ["mv1", "mv2", "mv3"])
        self.assertIn('"targetname" "mv2"\n"target" "mv3"', both)
        # from the .bsp's file; anything else leaves the text as it was
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "t.bsp")
            with open(p, "wb") as f:
                f.write(data)
            self.assertEqual(self.MCO.keep_vis_groups(text, p, lambda l: None), out)
            self.assertEqual(self.MCO.keep_vis_groups(text, p + ".map", lambda l: None), text)
            with open(p, "wb") as f:
                f.write(b"not a bsp")
            self.assertEqual(self.MCO.keep_vis_groups(text, p, lambda l: None), text)
            # compiling never looks for a .bsp: with one right beside the map, a vis brush
            # that is in no group stays that way
            with open(p, "wb") as f:
                f.write(data)
            copy = os.path.join(d, "t.map")
            with open(copy, "w", encoding="latin-1", newline="") as f:
                f.write(text)
            said = []
            self.MCO.prepare_ea(edit__NoPaks(), copy, said.append)
            with open(copy, encoding="latin-1", newline="") as f:
                self.assertNotIn("vis_leafgroup\"", f.read())
            self.assertTrue(any("in no vis_leafgroup" in line for line in said), said)

    def test_long_leafgroup_target_is_split(self):
        # a group can block hundreds of others; the compiler's map reader takes 1023
        # characters a value, so the names go over target, target2, target3...
        names = ["mv%d" % i for i in range(1, 400)]
        keys = self.MCO._target_keys(names)
        vals = re.findall(r'"(target\d*)" "([^"]*)"', keys)
        self.assertEqual([k for k, _v in vals][:3], ["target", "target2", "target3"])
        self.assertTrue(all(len(v) <= 1000 for _k, v in vals))
        self.assertEqual(" ".join(v for _k, v in vals).split(), names)
        self.assertEqual(self.MCO._target_keys(["mv2"]), '"target" "mv2"\n')
        self.assertEqual(self.MCO._target_keys([]), "")


class edit_TerrainStreaks(unittest.TestCase):
    """Terrain on a clampmap texture that reaches past its picture once the game has moved
    it back by whole repeats."""
    @staticmethod
    def _patch(s0, s1, t0, t1):
        return {"texCoord": [[(s0, t0), (s0, t1)], [(s1, t0), (s1, t1)]]}

    def test_share_past_the_picture(self):
        import mohaa_bsp as MB
        # m3l1b's grass border, shift 504: starts 8 units short of a repeat
        self.assertGreater(MB.terrain_past_picture(self._patch(-0.015625, 0.984375, 0, 1), 3), 0.9)
        self.assertEqual(MB.terrain_past_picture(self._patch(0, 1, 0, 1), 3), 0)
        # whole repeats make no difference, and a picture that repeats that way can't streak
        self.assertEqual(MB.terrain_past_picture(self._patch(-13, -12, -5, -4), 3), 0)
        self.assertEqual(MB.terrain_past_picture(self._patch(-0.015625, 0.984375, 0, 1), 2), 0)

    def test_clampmap_is_read_from_the_picture_stage(self):
        import mohaa_map_view as MMV
        out = {}
        def shader(name, *lines):
            return ["textures/t/" + name, "{", "{"] + list(lines) + ["}", "}"]
        text = (shader("a", "clampmap textures/t/a.tga", "nextbundle", "map $lightmap")
                + shader("b", "clampmapx textures/t/b.tga") + shader("c", "map textures/t/c.tga"))
        MMV.parse_shaders(chr(10).join(text), out)
        self.assertEqual([out["textures/t/" + n].get("clamp") for n in "abc"], [3, 1, 0])


class edit_PickerLists(unittest.TestCase):
    """The texture browser's names from the page, and what Modify's Add list reads from
    the paks."""

    def test_texture_names_from_the_page_are_checked(self):
        ok = E.EditApp._tex_name
        self.assertEqual(ok(" Textures\\Common\\Caulk "), "textures/common/caulk")
        for bad in ("", None, "models/x", "textures/../secret", 'textures/a"b', "textures/a\nb",
                    "textures/a{b", "textures/" + "x" * 300):
            self.assertEqual(ok(bad), "", repr(bad))

    def test_catalog_lists_models_with_a_mesh_and_their_classes(self):
        files = {
            "models/furniture/chair.tik": b"TIKI\nsetup\n{\n skelmodel chair.skd\n}\ninit\n{\n server\n {\n"
                                          b"  classname Animate\n }\n}\n/* classname Ignored */\n",
            "models/human/lines.tik": b"TIKI\nanimations\n{\n idle idle.skc\n}\n",
            "textures/a.tga": b"x",
        }

        class Paks:
            def names(self):
                return files.keys()

            def read(self, name):
                return files.get(name)

        class Defs:
            defs = {"static_chair": {"name": "static_chair", "box": ((-1, -1, -1), (1, 1, 1)),
                                     "tik": "furniture/chair.tik"}}
            class_for_tik = {"furniture/chair.tik": "static_chair"}

        got = MV.pak_catalog(Paks(), Defs())
        self.assertEqual(got["models"], [["furniture/chair.tik", "static_chair", "Animate"]])
        self.assertEqual(got["defs"]["static_chair"]["t"], "furniture/chair.tik")
        self.assertFalse(got["defs"]["static_chair"]["br"])


edit_CASES = (edit_StarterMap, edit_SavedChanges, edit_TurnedEntities, edit_PropCollision, edit_EditorSums, edit_BrushDuplicates, edit_SurfaceFlags, edit_ClearsSolid, edit_ShowButtons, edit_Retexture, edit_EyedropperContent, edit_Water, edit_HideChanged, edit_StaticPropsInModify, edit_Pages, edit_LevelScript, edit_Pane, edit_BspBrushModel, edit_TooltipLines, edit_EditToggleKeyboard, edit_DrawShapes, edit_ShapeSettings, edit_SpawnflagClasses, edit_RebuildShown, edit_BspStaticProps, edit_EscAsksFirst, edit_Brushes, edit_Compile, edit_CompilerBuilds, edit_CompileFlow, edit_SaveBoxFolders, edit_TexturesStay, edit_AsEaBuildsIt, edit_LightSeams, edit_CompileOptions, edit_TerrainStreaks, edit_PickerLists,)


# ============================================================================
#  [10] SKC WRITER TESTS
# ============================================================================


#  Tests for bin/mohaa_skc_write.py.  Run: python3 tests/test_skc_write.py [extra .skc/.pk3 ...]


# OpenMOHAA's own test animations (build/main/models/omtests) - set MOHAA_OMTESTS to their folder
skc_OMTESTS = os.environ.get("MOHAA_OMTESTS", "")


skc_EXTRA = []


def skc_sample_files():
    out = sorted(glob.glob(os.path.join(skc_OMTESTS, "**", "*.skc"), recursive=True)) if skc_OMTESTS else []
    return out


def skc_make_anim():
    names = ["Bip01 pos", "Bip01 rot", "Bip01 Spine rot", "Bip01 Spine1 rot", "VISEME_Bump"]
    frames = []
    for i in range(5):
        t = i / 4.0
        frames.append([[0.0, 0.0, 40.0 + t, 0.0],
                       [0.0, 0.0, 0.0, 1.0],
                       [0.0, 0.2 * t, 0.0, (1 - (0.2 * t) ** 2) ** 0.5],
                       [0.1, 0.0, 0.0, 0.99498744],
                       [t, 0.0, 0.0, 0.0]])
    a = W.new_anim(names, frames, frameTime=0.05)
    a["frames"][2]["delta"] = [3.0, 0.0, 0.0]
    return a


class skc_TestChannelType(unittest.TestCase):
    def test_suffixes(self):
        self.assertEqual(W.channel_type("Bip01 Spine rot"), "rot")
        self.assertEqual(W.channel_type("Bip01 pos"), "pos")
        self.assertEqual(W.channel_type("Bip01 L Thigh rotFK"), "none")
        self.assertEqual(W.channel_type("VISEME_Bump"), "value")
        self.assertEqual(W.channel_type("rot"), "value")      # len < 4 handled like the engine


class skc_TestNewAnim(unittest.TestCase):
    def test_layout_matches_engine_reader(self):
        a = skc_make_anim()
        b = W.write_skc(a)
        nc, nf = 5, 5
        hdr = struct.unpack_from("<4siiif3ffiii", b, 0)
        self.assertEqual(hdr[0], b"SKAN")
        self.assertEqual(hdr[1], 13)
        self.assertEqual(hdr[3], len(b))                       # nBytesUsed = file size
        self.assertEqual(hdr[-3], nc)
        self.assertEqual(hdr[-1], nf)
        self.assertEqual(hdr[-2], 48 + 48 * nf + 16 * nc * nf)  # names right after the data
        for i in range(nf):                                     # ConvertSkelFileToGame's fixed offsets
            base = 96 + 48 * (nf - 1) + 16 * nc * i
            self.assertEqual(struct.unpack_from("<i", b, 48 + 48 * i + 44)[0], base)
            got = struct.unpack_from("<4f", b, base + 16 * 4)  # VISEME_Bump
            self.assertAlmostEqual(got[0], i / 4.0, places=6)
        self.assertEqual(len(b), hdr[-2] + 32 * nc)

    def test_viewer_parser_reads_it(self):
        a = skc_make_anim()
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "new.skc")
            W.save_skc(p, a, backup=False)
            s = V.parse_skc(p)
        self.assertEqual(s["names"], a["names"])
        self.assertEqual(s["numFrames"], 5)
        self.assertAlmostEqual(s["frameTime"], 0.05, places=6)
        self.assertAlmostEqual(s["frames"][4]["Bip01 pos"][2], 41.0, places=5)
        self.assertEqual(list(s["fdelta"][2]), [3.0, 0.0, 0.0])

    def test_rewrite_is_stable(self):
        b = W.write_skc(skc_make_anim())
        self.assertEqual(W.write_skc(W.read_skc_bytes(b)), b)

    def test_rejects_bad_input(self):
        a = skc_make_anim()
        a["names"][1] = "Bip01 pos"
        self.assertRaises(W.SkcError, W.write_skc, a)                    # duplicate channel
        a = skc_make_anim(); a["names"][0] = "x" * 32
        self.assertRaises(W.SkcError, W.write_skc, a)                    # name too long
        a = skc_make_anim(); a["frames"][1]["values"].pop()
        self.assertRaises(W.SkcError, W.write_skc, a)                    # ragged frame
        a = skc_make_anim(); a["frames"][3]["values"][0][1] = float("nan")
        self.assertRaises(W.SkcError, W.write_skc, a)                    # NaN
        a = skc_make_anim(); a["frames"] = []
        self.assertRaises(W.SkcError, W.write_skc, a)                    # engine rejects 0 frames

    def test_duplicates_allowed_only_on_request(self):
        a = skc_make_anim(); a["names"][4] = "Bip01 pos"           # like the shipping dialogue clips
        b = W.write_skc(a, allow_duplicates=True)
        self.assertEqual(W.read_skc_bytes(b)["names"].count("Bip01 pos"), 2)
        self.assertEqual(W.roundtrip_bytes(b, "dup")[0], "identical")

    def test_recompute_totals(self):
        a = skc_make_anim(); a["frames"][4]["delta"] = [1.0, -2.0, 0.5]; a["frames"][1]["angleDelta"] = 4.0
        W.recompute_totals(a)
        self.assertEqual(a["totalDelta"], [4.0, -2.0, 0.5])
        self.assertEqual(a["totalAngleDelta"], 4.0)

    def test_name_limit_31(self):
        a = skc_make_anim(); a["names"][4] = "y" * 31
        self.assertEqual(W.read_skc_bytes(W.write_skc(a))["names"][4], "y" * 31)


class skc_TestPaddedBoneNames(unittest.TestCase):
    """opel.skd's bone "tire_tilt_back_right  " (2 trailing spaces) has channels
    "tire_tilt_back_right   pos/rot"; the viewer strips bone names, so the channels must be
    keyed the same way or the back-right wheel stays at the bind pose."""
    def test_keys(self):
        self.assertEqual(W.chan_key("tire_tilt_back_right   pos"), "tire_tilt_back_right pos")
        self.assertEqual(W.chan_key("Bip01 L Thigh rotFK"), "Bip01 L Thigh rotFK")
        self.assertEqual(W.chan_key("EYE_blink"), "EYE_blink")
        # opel_opening.skc: two exhaust bones whose keys would clash: the second stays exact
        self.assertEqual(W.chan_keys(["exhaust   pos", "exhaust  pos"]), ["exhaust pos", "exhaust  pos"])

    def test_viewer_and_writer(self):
        names = ["tire_tilt_back_right   pos", "tire_tilt_back_right   rot"]
        a = W.new_anim(names, [[[1, 2, 3, 0], [0, 0, 0, 1]]], frameTime=0.05)
        data = W.write_skc(a)
        r = W.read_skc_bytes(data)
        self.assertEqual(r["names"], ["tire_tilt_back_right pos", "tire_tilt_back_right rot"])
        self.assertEqual(W.write_skc(r), data)            # exact spelling kept on rewrite
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, "t.skc"); open(f, "wb").write(data)
            self.assertIn("tire_tilt_back_right pos", V.parse_skc(f)["frames"][0])


class skc_TestBakedIn(unittest.TestCase):
    """The Baked in panel's groups (eye look, blinks, lip sync, brows and mouth, head turn,
    body turn, movement): found by channel name, scaled, taken out."""
    def _anim(self):
        import math
        names = ["Bip01 rot", "Bip01 Head rot", "Bip01 pos", "EYES_left", "EYE_blink", "VISEME_Ox", "BROW_frown"]
        frames = []
        for f in range(5):
            y = math.radians(10 * f); h = math.radians(15 * f)
            frames.append([[0.0, 0.0, math.sin(y / 2), math.cos(y / 2)], [0.0, math.sin(h / 2), 0.0, math.cos(h / 2)],
                           [0.0, 0.0, 90.0, 0.0], [20.0 * f, 0, 0, 0], [50.0, 0, 0, 0], [10.0, 0, 0, 0], [0.0, 0, 0, 0]])
        a = W.new_anim(names, frames)
        for i, fr in enumerate(a["frames"]):
            fr["delta"] = [2.0, 0.0, 0.0]; fr["angleDelta"] = 5.0
        return W.recompute_totals(a)

    def test_groups(self):
        self.assertEqual([W.bake_group(n) for n in ("EYES_up_", "EYES_smile", "EYE_blink", "VISME_Cage_", "JAW_open-open",
                                                    "Bip01 Neck rot", "Bip01 rot", "Bip01 Spine rot", "eyes bone rot")],
                         ["eyes", "face", "blink", "lips", "face", "head", "body", None, None])

    def test_features_and_removal(self):
        import copy
        a = self._anim()
        f = W.baked_features(a)
        self.assertEqual(set(f), {"eyes", "blink", "lips", "head", "body", "move"})   # BROW_frown is 0 throughout
        self.assertAlmostEqual(f["head"]["deg"], 60.0, places=1)
        self.assertAlmostEqual(f["body"]["yaw"], 40.0, places=1)
        self.assertAlmostEqual(f["body"]["turn"], 25.0, places=3)
        self.assertAlmostEqual(f["move"]["dist"], 10.0, places=3)
        b = W.apply_baked(copy.deepcopy(a), {"eyes": 0, "head": 0, "body": 0, "move": 0, "lips": 0.5})
        self.assertEqual(set(W.baked_features(b)), {"blink", "lips"})
        self.assertEqual(b["frames"][3]["values"][5][0], 5.0)
        self.assertEqual(b["totalDelta"], [0.0, 0.0, 0.0])
        self.assertEqual(b["totalAngleDelta"], 0.0)
        # the untouched channels keep their values; the file still round-trips
        self.assertEqual([fr["values"][2] for fr in b["frames"]], [fr["values"][2] for fr in a["frames"]])
        self.assertEqual(W.read_skc_bytes(W.write_skc(b))["names"], a["names"])
        # 100% changes nothing; out of range is refused
        c = W.apply_baked(copy.deepcopy(a), {"head": 1, "eyes": 1})
        self.assertEqual([fr["values"] for fr in c["frames"]], [fr["values"] for fr in a["frames"]])
        with self.assertRaises(ValueError): W.apply_baked(copy.deepcopy(a), {"eyes": 9})


class skc_TestRoundTrip(unittest.TestCase):
    def check(self, name, data):
        st, detail = W.roundtrip_bytes(data, name)
        self.assertIn(st, ("identical", "equivalent"), detail)
        return st

    def test_reader_rejects_other_versions(self):
        b = bytearray(W.write_skc(skc_make_anim()))
        struct.pack_into("<i", b, 4, 14)
        self.assertRaises(W.SkcError, W.read_skc_bytes, bytes(b))

    def test_stale_frame_offsets_kept_or_cleaned(self):
        b = bytearray(W.write_skc(skc_make_anim()))
        struct.pack_into("<i", b, 48 + 44, 0)          # engine ignores this field
        st, _ = W.roundtrip_bytes(bytes(b), "stale")
        self.assertEqual(st, "identical")               # kept as-is when keep_raw
        clean = W.write_skc(W.read_skc_bytes(bytes(b)), keep_raw=False)
        self.assertEqual(struct.unpack_from("<i", clean, 48 + 44)[0], 48 + 48 * 5)

    def test_space_padded_names_preserved(self):
        b = bytearray(W.write_skc(skc_make_anim()))
        ofs = struct.unpack_from("<i", b, 0x28)[0]
        b[ofs + 9: ofs + 32] = b" " * 23                # "Bip01 pos" then spaces, no NUL
        self.assertEqual(W.read_skc_bytes(bytes(b))["names"][0], "Bip01 pos")
        self.assertEqual(self.check("spaces", bytes(b)), "identical")

    def test_sample_files(self):
        files = skc_sample_files()
        if not files:
            self.skipTest("set MOHAA_OMTESTS to OpenMOHAA build/main/models/omtests")
        for p in files:
            with open(p, "rb") as fh:
                data = fh.read()
            self.assertEqual(self.check(p, data), "identical", p)
            with tempfile.TemporaryDirectory() as d:   # viewer sees the same values after a rewrite
                q = os.path.join(d, "rt.skc")
                W.save_skc(q, W.read_skc(p), backup=False)
                a, b = V.parse_skc(p), V.parse_skc(q)
                self.assertEqual(a["frames"], b["frames"])
                self.assertEqual(a["fbounds"], b["fbounds"])

    def test_extra_files(self):
        if not skc_EXTRA:
            self.skipTest("pass real game .skc/.pk3 paths on the command line")
        n = 0
        for name, data in W._iter_sources(skc_EXTRA):
            try:
                W.read_skc_bytes(data, name)
            except W.SkcError:
                continue                                 # proto/other-version files: viewer skips them too
            self.check(name, data); n += 1
            a = W.read_skc_bytes(data, name)
            td = list(a["totalDelta"]); tad = a["totalAngleDelta"]
            W.recompute_totals(a)
            junk = abs(tad) >= 1e5 or any(abs(f["angleDelta"]) >= 1e5 for f in a["frames"])
            if not junk and "/dialogue/" not in name:          # skip exporter junk values
                self.assertAlmostEqual(a["totalAngleDelta"], tad, places=2, msg=name)
            for x, y in zip(a["totalDelta"], td):
                self.assertAlmostEqual(x, y, places=2, msg=name)
        self.assertGreater(n, 0)


skc_CASES = (skc_TestChannelType, skc_TestNewAnim, skc_TestPaddedBoneNames, skc_TestBakedIn, skc_TestRoundTrip,)


# ============================================================================
#  [11] PARSER FUZZ
# ============================================================================


#  Mutation fuzz of the file parsers (.bsp decompiler, .pth, LZ77, .skd/.skb/.skc, .tik,
#  .shader). Builds minimal structurally valid seeds, corrupts them at random, and reports any
#  exception type that ISN'T one the parser declares (BspError, ValueError, struct.error ...)
#  and any case that runs past its time budget. A clean run lists only "ok" / "expected"
#  counts and no samples under "unexpected outcomes".
#
#  Usage (POSIX only: the time budget uses SIGALRM):  python tests/fuzz_parsers.py bin [seed]
#  Limit: the .skd / .skb seeds have no bones or surfaces, so the deeper mesh code is only
#  reached by mutations; real-model fuzzing needs game files, which can't ship here.


def fuzz_time_limit(seconds, error):
    """Raise `error` in this thread if it is still busy after `seconds`. Returns stop(),
    which ends the limit and says whether the time ran out. A call stuck inside C code
    is interrupted only once it returns to Python."""
    thread = ctypes.c_ulong(threading.get_ident())
    lock, state = threading.Lock(), {"live": True, "late": False}

    def expire():
        with lock:
            if state["live"]:
                state["late"] = True
                ctypes.pythonapi.PyThreadState_SetAsyncExc(thread, ctypes.py_object(error))

    timer = threading.Timer(seconds, expire)
    timer.daemon = True
    timer.start()

    def stop():
        with lock:
            state["live"] = False
            ctypes.pythonapi.PyThreadState_SetAsyncExc(thread, None)   # drop one not yet raised
        timer.cancel()
        return state["late"]

    return stop


def fuzz_main(seed=1):
    """Run every fuzz case; return how many unexpected outcomes were seen."""
    sys.setrecursionlimit(5000)


    random.seed(seed)


    class Hang(Exception): pass


    def _alarm(*a): raise Hang()


    alarms = hasattr(signal, "SIGALRM")        # not on Windows: a timer thread stands in
    if alarms:
        signal.signal(signal.SIGALRM, _alarm)


    res=collections.defaultdict(collections.Counter); samples={}


    def run(name, fn, data, expected, budget=3):
        stop = fuzz_time_limit(budget, Hang) if not alarms else None
        if alarms: signal.alarm(budget)
        try: fn(data)
        except Hang: res[name]["HANG"]+=1; samples.setdefault((name,"HANG"),data[:64])
        except expected: res[name]["expected"]+=1
        except MemoryError: res[name]["MemoryError"]+=1
        except Exception as e:
            k=type(e).__name__; res[name][k]+=1
            if (name,k) not in samples: samples[(name,k)]=traceback.format_exc().strip().splitlines()[-3:]
        else: res[name]["ok"]+=1
        finally:
            if alarms: signal.alarm(0)
            elif stop() and not res[name]["HANG"]: res[name]["HANG"]+=1; samples.setdefault((name,"HANG"),data[:64])


    def mutate(b):
        b=bytearray(b)
        for _ in range(random.randint(1,12)):
            r=random.random()
            if r<0.5 and b: i=random.randrange(len(b)); b[i]=random.randrange(256)
            elif r<0.7 and len(b)>8: i=random.randrange(0,len(b)-4); b[i:i+4]=struct.pack("<i",random.choice([-1,0x7fffffff,-0x80000000,random.randrange(-1000,100000)]))
            elif r<0.85: b=b[:random.randrange(len(b)+1)]
            else: b+=os.urandom(random.randrange(64))
        return bytes(b)


    # --- BSP seed: header + small lumps
    def bsp_seed(ver=19):
        lumps=[b""]*29
        lumps[0]=b"common/caulk".ljust(64,b"\0")+struct.pack("<3i",0,1,0)+b"\0"*64
        lumps[1]=struct.pack("<4f",1,0,0,64)+struct.pack("<4f",-1,0,0,64)+struct.pack("<4f",0,1,0,64)+struct.pack("<4f",0,-1,0,64)+struct.pack("<4f",0,0,1,64)+struct.pack("<4f",0,0,-1,64)
        lumps[11]=b"".join(struct.pack("<3i",i,0,0) for i in range(6))
        br=12 if ver>18 else 12
        lumps[12]=struct.pack("<3i",0,6,0)
        mi=13 + (1 if ver<=18 else 0); ei=14+(1 if ver<=18 else 0)
        lumps[mi]=struct.pack("<6f4i",-64,-64,-64,64,64,64,0,0,0,1)
        lumps[ei]=b'{\n"classname" "worldspawn"\n}\n{\n"classname" "info_pathnode"\n"origin" "0 0 0"\n}\n\0'
        hdr=b"2015"+struct.pack("<ii",ver,0); ofs=12+8*29; body=b""; dirs=b""
        for l in lumps: dirs+=struct.pack("<ii",ofs+len(body),len(l)); body+=l; body+=b"\0"*((-len(body))%4)
        return hdr+dirs+body


    def bsp_full(d):
        b=MB.Bsp(d,"f.bsp"); MB.decompile(b); MB.static_model_light(b)


    for ver in (17,19,21):
        s=bsp_seed(ver); run("bsp:seed%d"%ver,bsp_full,s,(MB.BspError,))
        for _ in range(600): run("bsp.decompile",bsp_full,mutate(s),(MB.BspError,struct.error,IndexError))


    ent=bsp_seed()[12+8*29:]


    for _ in range(400): run("parse_entity_string",lambda d:MB.parse_entity_string(d.decode("latin-1")),mutate(ent),(MB.BspError,ValueError))


    for _ in range(400): run("lz77",lambda d:MB._lz77_unpack(d,4096),os.urandom(random.randrange(1,200)),(MB.BspError,ValueError,IndexError))


    for _ in range(400): run("read_path_file",MB.read_path_file,os.urandom(random.randrange(0,300)),(MB.BspError,ValueError,struct.error))


    # write_bsp_entities on a mutated bsp (round trip)
    td=tempfile.mkdtemp()


    for _ in range(150): run("write_bsp_entities",lambda d:MB.write_bsp_entities(d,'{\n"classname" "info_pathnode"\n"origin" "8 8 8"\n}\n',os.path.join(td,"o.bsp")),mutate(bsp_seed()),(MB.BspError,))


    # --- SKD/SKB/SKC via files
    def as_file(fn,suffix):
        def f(d):
            p=os.path.join(td,"x"+suffix); open(p,"wb").write(d); fn(p)
        return f


    skd=b"SKMD"+struct.pack("<i",6)+b"\0"*0x200


    skb=b"SKL "+struct.pack("<i",4)+b"\0"*0x200


    skc=b"SKAN"+struct.pack("<i",13)+b"\0"*0x300


    for seed,nm in ((skd,"skd"),(skb,"skb")):
        for _ in range(500): run("parse_skd:"+nm,as_file(V.parse_skd,".skd"),mutate(seed),(ValueError,struct.error))


    for _ in range(500): run("parse_skc",as_file(V.parse_skc,".skc"),mutate(skc),(ValueError,struct.error))


    # --- text parsers
    tik=b'''TIKI\nsetup\n{\n scale 1.0\n path models/x\n skelmodel x.skd\n surface all shader x\n}\ninit\n{\n server { classname Item }\n client { tagspawn "tag_x" ( spawnrate 10 model fx.spr ) }\n}\nanimations\n{\n idle idle.skc\n {\n  client { first { sound x } }\n }\n}\n$include models/a.tik\n'''


    txtp=[("tik_emitters",V.parse_tik_emitters),("tik_anims",V.parse_tik_animations),("tik_skelmodels",V.parse_tik_skelmodels),
          ("tik_setsize",V.parse_tik_setsize),("tik_static_nodraw",V.parse_tik_static_nodraw),("tik_setup",MT.parse_tik_setup),
          ("shader_file",MT.parse_shader_file),("shader_props",MT.parse_shader_props_file)]


    shader=b"textures/x\n{\n qer_editorimage textures/x.tga\n surfaceparm nonsolid\n {\n map $lightmap\n rgbGen wave sin 0 1 0 1\n tcMod scroll 1 1\n }\n}\n"


    for nm,fn in txtp:
        seed=shader if nm.startswith("shader") else tik
        for _ in range(400): run(nm,lambda d,fn=fn:fn(d.decode("latin-1")),mutate(seed),(ValueError,))


    for k in sorted(res): print(f"{k:24s}", dict(res[k]))


    print("\n--- samples of unexpected outcomes")


    for k,v in samples.items(): print(k, v)
    return len(samples)


# ============================================================================
#  [12] CONSISTENCY CHECKS
# ============================================================================


#  Byte-level checks for every .bat file in the project (hardened coding practices):
#    * CRLF on every line (no lone LF), ASCII only;
#    * no '>' inside a double-quoted string (cmd can still treat it as redirection),
#      unless escaped as ^>;
#    * exactly one 'pause' and no 'timeout' (single pause at the very end).
#  Exit 0 = all pass. Usage: python tests/check_batch_files.py


def bat_quoted_gt(line):
    """Columns of unescaped '>' characters inside double quotes on one line."""
    out, inq, prev = [], False, ""
    for i, ch in enumerate(line):
        if ch == '"':
            inq = not inq
        elif ch == ">" and inq and prev != "^":
            out.append(i)
        prev = ch
    return out


def bat_check(path):
    """Return a list of problems found in one .bat file."""
    b = open(path, "rb").read()
    probs = []
    crlf = b.count(b"\r\n")
    lone = b.count(b"\n") - crlf
    if lone:
        probs.append("%d lone LF line ending(s)" % lone)
    try:
        text = b.decode("ascii")
    except UnicodeDecodeError as e:
        probs.append("non-ASCII byte: %s" % e)
        text = b.decode("latin-1")
    pauses = 0
    for n, line in enumerate(text.split("\r\n"), 1):
        s = line.strip()
        if re.match(r"(?i)rem\b|::", s):
            continue
        if re.match(r"(?i)pause\b", s):
            pauses += 1
        if re.search(r"(?i)\btimeout\b", s):
            probs.append("line %d: timeout" % n)
        for col in bat_quoted_gt(line):
            probs.append("line %d col %d: '>' inside quotes" % (n, col + 1))
    if pauses != 1:
        probs.append("%d pause commands (want exactly 1)" % pauses)
    return probs, crlf


def bat_main():
    """Check every .bat; print a report; return the exit code."""
    bad = 0
    for dp, _dn, fs in os.walk(ROOT):
        if ".git" in dp or "libs" in os.path.basename(dp):
            continue
        for f in sorted(fs):
            if f.lower().endswith(".bat"):
                p = os.path.join(dp, f)
                probs, crlf = bat_check(p)
                print("%-45s %4d CRLF  %s" % (os.path.relpath(p, ROOT), crlf, "OK" if not probs else "FAIL"))
                for x in probs:
                    print("    " + x)
                bad += bool(probs)
    return 1 if bad else 0


#  Check that MapApp.__init__ (mohaa_map_launcher.py) sets every attribute that
#  App.__init__ (mohaa_model_launcher.py) sets. MapApp repeats App's start-up instead of calling it,
#  so an attribute added to one and not the other shows up only as an AttributeError at run
#  time. Exit code 0 = in step, 1 = attributes missing (listed).
#
#  Usage: python tests/check_init_attrs.py


def init_init_attrs(path, cls):
    """Return the set of self.<name> attributes assigned in cls.__init__ in path."""
    with open(path, encoding="utf-8") as f:
        tree = ast.parse(f.read())
    for node in ast.walk(tree):
        if isinstance(node, ast.ClassDef) and node.name == cls:
            for fn in node.body:
                if isinstance(fn, ast.FunctionDef) and fn.name == "__init__":
                    return {x.attr for x in ast.walk(fn)
                            if isinstance(x, ast.Attribute) and isinstance(x.value, ast.Name)
                            and x.value.id == "self" and isinstance(x.ctx, ast.Store)}
    raise SystemExit("class %s.__init__ not found in %s" % (cls, path))


def init_main():
    """Compare the two constructors; print the result; return the exit code."""
    a = init_init_attrs(os.path.join(BIN, APP_FILE), "App")
    b = init_init_attrs(os.path.join(BIN, MAP_FILE), "map_MapApp")
    missing = sorted(a - b)
    if missing:
        print("MapApp.__init__ is missing: " + ", ".join(missing))
        return 1
    print("OK: MapApp.__init__ sets all %d attributes App.__init__ sets" % len(a))
    return 0


#  Check the privacy notice is the same everywhere it appears:
#    * docs/PRIVACY.md's code block must equal PRIVACY_TEXT in bin/mohaa_model_launcher.py;
#    * every left-hand text in _PRIVACY_SWAPS (bin/mohaa_map_launcher.py) must occur in
#      PRIVACY_TEXT, or the Map Viewer silently shows the Model Viewer's wording.
#  --write regenerates the code block in docs/PRIVACY.md from PRIVACY_TEXT.
#  Needs tkinter (the launcher modules import it). Exit 0 = in sync.


priv_MD = os.path.join(ROOT, "docs", "PRIVACY.md")


priv_BLOCK = re.compile(r"```\n(.*?)```", re.S)


def priv_main(argv):
    """Compare (or with --write, regenerate); print the result; return the exit code."""
    text = open(priv_MD, encoding="utf-8").read()
    m = priv_BLOCK.search(text)
    if not m:
        print("no code block in docs/PRIVACY.md")
        return 1
    if "--write" in argv:
        new = text[:m.start(1)] + ML.PRIVACY_TEXT + text[m.end(1):]
        import mohaa_common as MC
        MC.atomic_write_text(priv_MD, new, newline="\n")
        print("docs/PRIVACY.md regenerated from PRIVACY_TEXT")
        text, m = new, priv_BLOCK.search(new)
    bad = 0
    if m.group(1) != ML.PRIVACY_TEXT:
        print("docs/PRIVACY.md differs from PRIVACY_TEXT (run with --write)")
        bad = 1
    missing = [a for a, _b in MM._PRIVACY_SWAPS if a not in ML.PRIVACY_TEXT]
    for a in missing:
        print("_PRIVACY_SWAPS text not found in PRIVACY_TEXT: %r" % a[:70])
    if not bad and not missing:
        print("OK: PRIVACY.md, PRIVACY_TEXT and all %d _PRIVACY_SWAPS agree" % len(MM._PRIVACY_SWAPS))
    return 1 if (bad or missing) else 0


# ============================================================================
#  [13] SOLVER PARITY
# ============================================================================


#  Parity check: bin/mohaa_anim_solver.js against mohaa_view.py's solver.
#
#  Python solves each animation with solve_anim (rounding switched off), dumps rig + raw
#  frames + expected per-frame records to JSONL, then tests/anim_solver_parity.js re-solves
#  them in Node and reports the largest difference.
#
#  Usage:
#    python3 tests/anim_solver_parity.py --models <folder holding models/> [--limit N] [--tol 1e-9]
#      Human clips (models/human/animation/**) are solved on several human rigs; every other
#      folder's .skc are solved on the .skd beside them. Needs `node` on PATH.


par_RIG_KEYS = ("name", "parentIdx", "boneType", "bindOffset", "refIdx", "solvable",
            "bendRatio", "bendMax", "spinRatio", "avWeight", "hoseType")


par_HUMAN_RIGS = [  # player rig, soldier with leg helpers, French Resistance cullpants, officer, merged body+head
    ["human/allied_pilot/allied_pilot.skd"],
    ["human/german_wehrmact_soldier/heerprivate.skd"],
    ["human/french_resistance/resistance.skd"],
    ["human/german_wehrmact_officer/*.skd"],
    ["human/german_wehrmact_soldier/heerprivate.skd", "human/heads/head1.skd"],
]


par_MOVE_RIG = "human/german_wehrmact_soldier/heerprivate.skd ["


par_MOVE_CLIP = "human/animation/walks_runs/rifle_walk_forward.skc"    # movement donor (frame 0, like the viewer)


def par_rig_json(bones):
    return [{k: b.get(k) for k in par_RIG_KEYS if b.get(k) is not None} for b in bones]


def par_load_rig(mroot, parts):
    paths = []
    for p in parts:
        hits = sorted(glob.glob(os.path.join(mroot, "models", p)))
        if not hits:
            return None, None
        paths.append(hits[0])
    skds = [V.parse_skd(p) for p in paths]
    skd = skds[0] if len(skds) == 1 else V.merge_skds(skds)
    return skd, "+".join(os.path.relpath(p, os.path.join(mroot, "models")) for p in paths)


def par_cases(mroot, limit):
    models = os.path.join(mroot, "models")
    human = sorted(glob.glob(os.path.join(models, "human", "animation", "**", "*.skc"), recursive=True))
    if limit:
        human = human[:limit]
    for parts in par_HUMAN_RIGS:
        skd, label = par_load_rig(mroot, parts)
        if skd:
            yield label + " [human clips]", skd, human
    # co-located: each folder's own .skd and .skc (vehicles, weapons, props, ...)
    for d in sorted({os.path.dirname(p) for p in glob.glob(os.path.join(models, "**", "*.skc"), recursive=True)}):
        if os.sep + "animation" in d:
            continue
        skds = sorted(glob.glob(os.path.join(d, "*.skd")))
        if not skds:
            continue
        try:
            skd = V.parse_skd(skds[0])
        except Exception:
            continue
        skcs = sorted(glob.glob(os.path.join(d, "*.skc")))
        yield os.path.relpath(skds[0], models), skd, skcs[:limit] if limit else skcs


def par__run(a):
    """Dump the Python results and have Node re-solve them; return Node's exit code."""
    out = a.keep or os.path.join(tempfile.mkdtemp(), "parity.jsonl")
    n_cases = n_frames = n_skip = 0
    mvp = os.path.join(a.models, "models", par_MOVE_CLIP)
    mv = V.parse_skc(mvp)["frames"][0] if os.path.isfile(mvp) else None
    t0 = time.time()
    with open(out, "w") as fh:
        for label, skd, skcs in par_cases(a.models, a.limit):
            bones = skd["bones"]
            names = {b["name"] for b in bones}
            hi, lc = V.anim_solver_ctx(bones)
            fh.write(json.dumps({"rig": label, "bones": par_rig_json(bones)}) + "\n")
            for p in skcs:
                try:
                    d = V.parse_skc(p)
                except Exception:
                    n_skip += 1
                    continue
                if not ({n.rsplit(" ", 1)[0] for n in d["names"]} & names):
                    continue                     # drives nothing on this rig
                rec = V.solve_anim(bones, {"name": "x", "data": d}, hi, lc)
                exp = [{str(k): v for k, v in fr.items()} for fr in rec["frames"]]
                fh.write(json.dumps({"case": os.path.relpath(p, a.models), "names": d["names"],
                                     "frames": d["frames"], "expect": exp}) + "\n")
                n_cases += 1
                n_frames += len(exp)
                # movement-slot overlay (action over movement): upper-body clips on the soldier rig
                if mv is not None and label.startswith(par_MOVE_RIG) and "Bip01 pos" not in d["names"]:
                    rec = V.solve_anim(bones, {"name": "x", "data": d}, hi, lc, mv)
                    exp = [{str(k): v for k, v in fr.items()} for fr in rec["frames"]]
                    fh.write(json.dumps({"case": os.path.relpath(p, a.models) + " +movement",
                                         "names": d["names"], "frames": d["frames"],
                                         "movement": mv, "expect": exp}) + "\n")
                    n_cases += 1
                    n_frames += len(exp)
    print(f"python: {n_cases} clip/rig cases, {n_frames} frames, {n_skip} unreadable .skc "
          f"skipped, {time.time() - t0:.0f}s")
    if not n_cases:
        print("FAILED: no clips to compare under %s" % a.models)
        return 1
    r = subprocess.run(["node", os.path.join(TESTS_DIR, "anim_solver_parity.js"), out, str(a.tol)])
    if not a.keep:
        os.remove(out)
    return r.returncode


def par_main(models, limit=0, tol=1e-9, keep=None):
    """Run the parity check with solve_anim's rounding switched off for its duration."""
    V.round = lambda x, n=None: x          # compare at full precision
    try:
        return par__run(argparse.Namespace(models=models, limit=limit, tol=tol, keep=keep))
    finally:
        del V.round

# ============================================================================
#  [14] GUI SMOKE TEST
# ============================================================================
# --gui: opens both viewers' windows on a private X server with no GPU, works through
# their menus, themes and dialogs, and closes them. Run it from a normal terminal, not
# from a sandbox. It refuses rather than touching the real desktop or the graphics card.
GPU_DEVICES = ("/dev/nvidia", "/dev/dri/")
GL_ENV = {"__GLX_VENDOR_LIBRARY_NAME": "mesa", "LIBGL_ALWAYS_SOFTWARE": "1", "GALLIUM_DRIVER": "llvmpipe",
          "__EGL_VENDOR_LIBRARY_FILENAMES": "/usr/share/glvnd/egl_vendor.d/50_mesa.json"}

# The window process has no harness around it, so it gets its own audit hook, installed
# before any program code: nothing may be started, nothing outside 127.0.0.1 reached and
# nothing outside the sandbox (argv[3]) removed or renamed.
_GUI_GUARD = r"""
import os, sys
_root = os.path.realpath(sys.argv[3])
refused, breaches = [], []

def _outside(path):
    real = os.path.realpath(os.fsdecode(path))
    return real != _root and not real.startswith(_root + os.sep)

def _refuse(list_, text):
    list_.append(text)
    raise PermissionError("refused in the window test: " + text)

def _hook(event, args):
    if event in ("subprocess.Popen", "os.system", "os.exec", "os.posix_spawn", "os.spawn", "os.startfile"):
        _refuse(refused, "%s %s" % (event, str(args[:2])[:160]))
    elif event in ("socket.connect", "socket.sendto"):
        address = args[1]
        if isinstance(address, tuple) and address[0] not in ("127.0.0.1", "::1", "localhost"):
            _refuse(breaches, "network %s" % (address,))
    elif event == "socket.getaddrinfo" and args[0] not in ("127.0.0.1", "::1", "localhost", None):
        _refuse(breaches, "name lookup %s" % (args[0],))
    elif event in ("os.remove", "os.rmdir", "os.rename", "shutil.rmtree", "os.truncate"):
        if event in ("os.remove", "os.rmdir") and len(args) > 1 and args[1] not in (None, -1, -100):
            return
        if event == "os.rename" and len(args) > 3 and (args[2] not in (None, -1, -100) or args[3] not in (None, -1, -100)):
            return
        for path in (args[:2] if event == "os.rename" else args[:1]):
            if path is not None and not isinstance(path, int) and _outside(path):
                _refuse(breaches, "%s %s" % (event, os.fsdecode(path)))

sys.addaudithook(_hook)
"""

_GUI_CODE = _GUI_GUARD + r"""
import time, tkinter as tk
from tkinter import messagebox
sys.path.insert(0, sys.argv[1]); which = sys.argv[2]
for name in ("HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_RUNTIME_DIR", "TMPDIR"):
    if not os.environ.get(name) or _outside(os.environ[name]):
        sys.exit("REFUSED: %s points outside the sandbox" % name)
errors = []
tk.Tk.report_callback_exception = lambda self, kind, value, tb: errors.append("%s: %s" % (kind.__name__, value))
for name in ("showinfo", "showwarning", "showerror"):
    setattr(messagebox, name, lambda *a, **k: print("message box:", a[:2]))
for name in ("askyesno", "askokcancel", "askyesnocancel", "askretrycancel"):
    setattr(messagebox, name, lambda *a, **k: False)
import webbrowser
webbrowser.open = lambda *a, **k: False
import mohaa_launcher as ML
def patch(module, name, value):
    if not hasattr(module, name):
        raise AttributeError("%s has no %s to replace" % (module.__name__, name))
    setattr(module, name, value)
def no_network(*a, **k):
    raise OSError("no network in tests")
patch(ML, "com_http_get", no_network)
patch(ML, "update_check_at_startup", lambda: False)
patch(ML, "WEBVIEW2", None)        # no embedded pane: its helper is a browser process
if which == "model":
    make = ML.anim_AnimApp
else:
    make = ML.edit_EditApp

def pump(seconds):
    end = time.time() + seconds
    while time.time() < end:
        app.update()
        time.sleep(0.02)

def close_dialogs():
    for child in list(app.winfo_children()):
        if isinstance(child, tk.Toplevel):
            child.destroy()

def step(label, action):
    print("step:", label, flush=True)
    try:
        action()
        pump(0.6)
        close_dialogs()
        pump(0.2)
    except Exception as e:
        errors.append("%s: %s: %s" % (label, type(e).__name__, e))

ML.init_runtime("gui_smoke")
app = make()
pump(2.0)
for name in sorted(n for n in dir(app) if n.startswith("_menu_items_")):
    step(name, getattr(app, name))
step("other theme", app._toggle_theme)
step("first theme", app._toggle_theme)
step("privacy", app._show_privacy)
step("about", app._show_about)
step("keyboard shortcuts", app._show_hotkeys)
if which == "map":
    step("legend", app._show_legend)
step("close", lambda: None)
try:
    app._on_close()
except Exception as e:
    errors.append("close: %s: %s" % (type(e).__name__, e))
for line in refused:
    print("refused to start:", line)
errors += breaches
for line in errors:
    print("ERROR:", line)
print("window test %s: %s" % (which, "FAILED" if errors else "OK"))
sys.exit(1 if errors else 0)
"""


def kernel_gpu_lines():
    """How many NVRM / Xid lines this boot's kernel log holds, or None if unreadable."""
    for argv in (["journalctl", "-k", "-b", "--no-pager", "-q"], ["dmesg"]):
        try:
            run = subprocess.run(argv, capture_output=True, text=True, errors="replace", timeout=60)
        except OSError:
            continue
        if not run.returncode and run.stdout.strip():
            return sum(1 for line in run.stdout.splitlines() if "NVRM" in line or "Xid" in line)
    return None


def gpu_handles(pid):
    """GPU device files the process has open."""
    found = []
    folder = "/proc/%d/fd" % pid
    try:
        names = os.listdir(folder)
    except OSError:
        return found
    for name in names:
        try:
            target = os.readlink(os.path.join(folder, name))
        except OSError:
            continue
        if target.startswith(GPU_DEVICES):
            found.append(target)
    return found


def process_tree(pid):
    """pid and every process below it."""
    found, queue = [], [pid]
    while queue:
        current = queue.pop()
        found.append(current)
        try:
            for task in os.listdir("/proc/%d/task" % current):
                with open("/proc/%d/task/%s/children" % (current, task)) as fh:
                    queue += [int(c) for c in fh.read().split() if int(c) not in found]
        except OSError:
            continue
    return found


def stop_process(process):
    """Stop a process this harness started, by its own handle."""
    process.terminate()
    try:
        process.wait(timeout=30)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=30)


def start_xvfb():
    """Start a private X server; return (process, display number)."""
    read_end, write_end = os.pipe()
    env = dict(os.environ, **GL_ENV)
    server = subprocess.Popen(["Xvfb", "-displayfd", str(write_end), "-extension", "GLX", "-nolisten", "tcp",
                               "-screen", "0", "1600x1000x24"], pass_fds=(write_end,), env=env,
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    os.close(write_end)
    number = b""
    if select.select([read_end], [], [], 30)[0]:
        number = os.read(read_end, 32).strip()
    os.close(read_end)
    if not number.isdigit() or int(number) == 0:
        server.terminate()
        server.wait(timeout=10)
        raise RuntimeError("Xvfb gave no usable display number (%r)" % number)
    return server, int(number)


def gui_main():
    """--gui: return an exit code. Refuses when it cannot check what it must."""
    leaked = [name for name in SESSION_VARS if os.environ.get(name)]
    if leaked:
        print("REFUSED: the desktop session is still visible to the test (%s)" % ", ".join(leaked))
        return 1
    if not os.path.isfile(GL_ENV["__EGL_VENDOR_LIBRARY_FILENAMES"]):
        print("REFUSED: the Mesa EGL vendor file is missing, so the graphics card could be used")
        return 1
    _GUARD["programs"] = ("Xvfb", "journalctl", "dmesg")
    before = kernel_gpu_lines()
    if before is None:
        print("REFUSED: the kernel log can't be read, so a graphics fault could not be noticed")
        return 1
    print("kernel NVRM / Xid lines at the start: %d" % before)
    server, number = start_xvfb()
    failed = []
    try:
        print("private display :%d (Xvfb pid %d)" % (number, server.pid))
        if gpu_handles(server.pid):
            raise RuntimeError("Xvfb opened a GPU device: %s" % gpu_handles(server.pid))
        env = dict(MC.child_env(), DISPLAY=":%d" % number, **GL_ENV)
        for which in ("model", "map"):
            report = os.path.join(SANDBOX, "gui_%s.log" % which)
            with open(report, "w", encoding="utf-8") as out:
                child = subprocess.Popen([sys.executable, "-c", _GUI_CODE, BIN, which, SANDBOX], env=env,
                                         stdout=out, stderr=subprocess.STDOUT)
                handles, end = set(), time.time() + 180
                while child.poll() is None and time.time() < end and not handles:
                    for pid in [server.pid] + process_tree(child.pid):
                        handles.update(gpu_handles(pid))
                    time.sleep(0.05)
                stopped = child.poll() is None
                if stopped:
                    stop_process(child)
            with open(report, encoding="utf-8", errors="replace") as fh:
                print(fh.read().rstrip())
            if handles:
                failed.append("GPU devices were open: %s" % sorted(handles))
                break
            if stopped:
                failed.append("%s window timed out" % which)
            elif child.returncode:
                failed.append("%s window" % which)
    finally:
        stop_process(server)
    logs = os.path.join(ROOT, "output", "logs")
    if os.path.isdir(logs):
        for name in sorted(os.listdir(logs)):
            with open(os.path.join(logs, name), encoding="utf-8", errors="replace") as fh:
                for line in fh:
                    if " ERROR " in line or " CRITICAL " in line or line.startswith("Traceback"):
                        print("log %s: %s" % (name, line.rstrip()[:200]))
    after = kernel_gpu_lines()
    print("kernel NVRM / Xid lines at the end: %s" % after)
    if after != before:
        failed.append("new NVRM / Xid kernel lines")
    hits = GUARD_HITS + tripwire_hits()
    if hits:
        failed.append("guards: %s" % hits[:10])
    print("\n%s" % ("GUI SMOKE FAILED: " + "; ".join(failed) if failed else "GUI SMOKE PASSED"))
    return 1 if failed else 0


class GuiCodeTests(unittest.TestCase):
    """What can be checked about --gui without a display."""

    def test_child_code_compiles(self):
        compile(_GUI_CODE, "gui", "exec")

    def test_child_guard_refuses(self):
        probe = _GUI_GUARD + r"""
import socket, subprocess
for label, call in (("start", lambda: subprocess.run(["true"])),
                    ("network", lambda: socket.socket().connect(("192.0.2.1", 9))),
                    ("delete", lambda: os.remove(os.path.join(os.path.dirname(_root), "not-there")))):
    try:
        call()
        print(label, "ALLOWED")
    except PermissionError:
        print(label, "refused")
    except OSError:
        print(label, "ALLOWED")
"""
        run = subprocess.run([sys.executable, "-c", probe, BIN, "none", SANDBOX],
                             capture_output=True, text=True, timeout=120)
        self.assertEqual(run.stdout.split("\n")[:3], ["start refused", "network refused", "delete refused"],
                         run.stderr)


# ============================================================================
#  [15] RUNNER AND ENTRY POINT
# ============================================================================


def run_tests(args):
    """Every test in order, then the checks, then the final guard check."""
    loader = unittest.TestLoader()
    suite = unittest.TestSuite()
    for case in (GuardTests, LayoutTests, ProofTests, GuiCodeTests) + hard_CASES + actor_CASES + edit_CASES + skc_CASES:
        suite.addTests(loader.loadTestsFromTestCase(case))
    failed = []
    if not unittest.TextTestRunner(verbosity=1).run(suite).wasSuccessful():
        failed.append("unit tests")
    checks = [("parser fuzz", lambda: fuzz_main(args.seed)), ("batch files", bat_main),
              ("__init__ twins", init_main), ("privacy text", lambda: priv_main([]))]
    if args.parity:
        checks.append(("solver parity", lambda: par_main(args.parity)))
    for label, check in checks:
        print("\n== %s" % label)
        if check():
            failed.append(label)
    left = GUARD_HITS + tripwire_hits()
    if left:
        failed.append("guards")
        print("\nGUARD HITS:\n  " + "\n  ".join(left[:20]))
    print("\n%s" % ("FAILED: " + ", ".join(failed) if failed else "ALL PASSED (no guard hits)"))
    return 1 if failed else 0


def write_privacy():
    """--write-privacy: rebuild the notice in the copy, then put that one file back."""
    code = priv_main(["priv", "--write"])
    source = os.path.join(ROOT, "docs", "PRIVACY.md")
    target = os.path.join(REAL_ROOT, "docs", "PRIVACY.md")
    with open(source, "rb") as fh:
        data = fh.read()
    _GUARD["write_allowed"] = (os.path.realpath(target),)
    try:
        MC.atomic_write_bytes(target, data)
    finally:
        _GUARD["write_allowed"] = ()
    return code


def main(argv=None):
    """Parse the options and run what was asked; return the exit code."""
    ap = argparse.ArgumentParser(description="Test harness for the MOHAA Model / Map Viewer.")
    ap.add_argument("--skc", nargs="*", default=[])
    ap.add_argument("--parity")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--write-privacy", action="store_true")
    ap.add_argument("--proof", nargs=2, metavar=("OLD", "NEW"))
    ap.add_argument("--golden", metavar="OLDBIN")
    ap.add_argument("--paks")
    ap.add_argument("--gui", action="store_true")
    args = ap.parse_args(argv)
    skc_EXTRA.extend(os.path.abspath(p) for p in args.skc)
    if args.proof:
        return run_proof(*args.proof)
    if args.golden:
        if not args.paks:
            ap.error("--golden needs --paks")
        return run_golden(os.path.abspath(args.golden), os.path.abspath(args.paks))
    if args.gui:
        return gui_main()
    if args.write_privacy:
        return write_privacy()
    return run_tests(args)


if __name__ == "__main__":
    sys.exit(main())
