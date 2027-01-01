#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
mohaa_light_seams.py - finds where the baked light jumps between two brushes, and cuts it away.

The Map Editor's "Light seams" buttons ($world's window) use this file through
mohaa_map_launcher.py. It has no window and writes no file of the user's.

Why light jumps: the compiler doesn't light every spot of a wall. It works the light out at
points 32 units apart (or half the face's size, on a side shorter than 64), and the game blends
between them. Two brushes that meet in one flat wall are blended each from its own points. When
those points don't lie at the same heights, or one side has one under a beam and the other
doesn't, the two sides come out with different light along the line where they meet.

What helps without another compiler setting: cutting brushes so that both sides have the same
points along the line where they meet. Which cuts give that can be worked out from where the
points lie, but not how each comes out: a cut can also bring a point right up against a beam,
and that point stays black. So for every brush at a seam many cuts are tried on copies of the
map, with the real compiler, and the light is measured. How a brush is lit doesn't depend on how
the one beside it is cut, so each copy tries one cut of every brush at once, and which cuts go
together is worked out from that. The same map lit with much closer points tells what the light
ought to be, so a dark spot a cut brought in isn't taken for a shadow. At the end of each round
the whole map is compiled with the cuts chosen, and what doesn't come out better is put back.
"""
#
#  MAP OF THIS FILE  (search for the [NN] tag to jump)
#
#   [01]  CONSTANTS
#   [02]  VECTORS AND POLYGONS
#   [03]  THE MAP'S BRUSHES           world_brushes, Brush, cut_brush
#   [04]  THE COMPILED LIGHT          Light, read_faces
#   [05]  SEAMS                       find_seams, WallIndex, TrueLight
#   [06]  CUTS TO TRY                 ways_for, slabs_for
#   [07]  FIXING                      survey, fix_all
#   [08]  COMPILING COPIES            MapCopies
#   [09]  THE EDITOR'S REQUEST        run, SeamsJob
import collections
import concurrent.futures
import functools
import itertools
import json
import math
import os
import re
import struct
import sys
import threading

_LIBS_NAME = ("libs" if sys.platform.startswith("win")
              else "libs-mac" if sys.platform == "darwin" else "libs-linux")
_libs_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), _LIBS_NAME)
if os.path.isdir(_libs_dir) and _libs_dir not in sys.path:
    sys.path.insert(0, _libs_dir)

import mohaa_model_launcher as ML                                              # noqa: E402

# =============================================================================
#  [01] CONSTANTS
# =============================================================================
GRID = 32                    # units between light points on a face at least twice that long
FLAT = 0.1                   # how far apart (units) two faces of one wall may lie
SAMPLE_STEP = 4.0            # units between the spots of a seam that are compared
SPOT = 8.0                   # units between the spots of a wall that are compared
SEE_STEP = 5.0               # a jump smaller than this (of 255) isn't seen ...
SEE_PART = 0.06              # ... nor one smaller than this part of the brighter side
DARK = 24.0                  # added to the brighter side for that: in the dark a jump shows less
SEAM_BAD = 1.0               # a seam counts from this on: its length times the part it jumps by
SEAM_SMALL = 0.5             # Fix all also goes at smaller ones, from this on
SEAM_LEAST = 0.15            # what is less isn't added up at all
KEEP_GAIN = 0.25             # cuts stay only when they take away at least this much of that
SPOILED_COSTS = 2.0          # a wall that was fine and gets worse counts this much more than a seam
NEARER_PAYS = 0.05           # one that gets nearer to its true light makes up for this much
PIECE_COST = 0.04            # what one more brush counts, so the way with fewer cuts wins a tie
ROUNDS = 8                   # the most times the places still left are tried again
GOES = 2                     # how often Fix all starts, the second time from the cut map
COPIES = 64                  # the most ways one brush is tried a round
RETRIES = 3                  # the most times a round chooses again after the compile that checks it
SWEEPS = 6                   # the most times the ways of all brushes are gone through to match them
MAX_PIECES = 24              # the most pieces one brush may become
MOST_SPOTS = 24              # the most spots along one side of a face that are compared
WIDTHS = tuple(range(2, 65, 2)) + (96, 128)            # how wide pieces with matching light points may be
SINGLE = (32, 16, 24, 8, 12, 20, 28, 40, 6, 10, 48, 4)     # ... and a piece at the line by a single cut
SLAB = 8                     # how deep a slab behind a wall is when no depth suits the light points
DODGE = (1, 2, 3, 4, 5, 6, 8, 10, 12)                  # cuts this far beside a seam's end
SHADE = 0.25                 # how far a shadow may be off, in light points' distances
FINE = 4                     # how many times closer the light points are that show the true light (fine() takes a unit off too)
NOT_SOLID = 0x401FA000       # fences, clips, triggers and the like: a wall behind them is seen
SEE_THROUGH = 0x20000000     # glass has this, but so has nearly every detail brush an editor made
CELL = 256.0                 # the size of the boxes brushes are looked up by
LIGHTMAP = 128 * 128         # light points on one page of the .bsp
AT_ONCE = 12                 # the most copies compiled side by side

_NUM = r"(-?[0-9.]+(?:[eE][-+]?[0-9]+)?)"
_FACE = re.compile(r"\s*\(\s*" + r"\s*\)\s*\(\s*".join([r"\s+".join([_NUM] * 3)] * 3) + r"\s*\)\s*(\S+)(.*)")


class SeamError(Exception):
    """A map or a compile that light seams can't be worked out for; the text says why."""


class Stopped(Exception):
    """The user stopped it."""


# =============================================================================
#  [02] VECTORS AND POLYGONS
# =============================================================================
def _dot(a, b):
    """The dot product of two points or directions."""
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    """The cross product of two directions."""
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _plane_of(p):
    """(normal, distance) of the plane through a face's three points as a .map writes them,
    pointing out of the brush; None when they are in a line."""
    a, b, c = p
    n = _cross([a[k] - b[k] for k in range(3)], [c[k] - b[k] for k in range(3)])
    size = math.sqrt(_dot(n, n))
    if size < 1e-9:
        return None
    n = tuple(x / size for x in n)
    return n, _dot(n, a)


def _big_square(n, d, size=65536.0):
    """A square much larger than the map, on the plane (n, d)."""
    axis = max(range(3), key=lambda k: abs(n[k]))
    up = (1.0, 0.0, 0.0) if axis == 2 else (0.0, 0.0, 1.0)
    s = _dot(up, n)
    up = [up[k] - s * n[k] for k in range(3)]
    size_up = math.sqrt(_dot(up, up))
    up = [x / size_up * size for x in up]
    side = _cross(up, n)
    o = [n[k] * d for k in range(3)]
    return [[o[k] + a * up[k] + b * side[k] for k in range(3)] for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1))]


def _clip(poly, n, d, slack=0.01):
    """The part of a polygon behind the plane (n, d); empty when none is."""
    out = []
    far = [_dot(n, p) - d for p in poly]
    for i, p in enumerate(poly):
        j = (i + 1) % len(poly)
        a, b = far[i], far[j]
        if a <= slack:
            out.append(p)
        if (a > slack and b < -slack) or (a < -slack and b > slack):
            t = a / (a - b)
            q = poly[j]
            out.append([p[k] + t * (q[k] - p[k]) for k in range(3)])
    return out if len(out) >= 3 else []


def _area(poly):
    """A flat polygon's area."""
    total = [0.0, 0.0, 0.0]
    for i in range(1, len(poly) - 1):
        c = _cross([poly[i][k] - poly[0][k] for k in range(3)], [poly[i + 1][k] - poly[0][k] for k in range(3)])
        total = [total[k] + c[k] for k in range(3)]
    return math.sqrt(_dot(total, total)) / 2


def _box(points):
    """The box round some points: (lowest corner, highest corner)."""
    return [min(p[k] for p in points) for k in range(3)], [max(p[k] for p in points) for k in range(3)]


# =============================================================================
#  [03] THE MAP'S BRUSHES
# =============================================================================
class Brush:
    """One brush of the world as the .map writes it. index: its place among the world's
    brushes; text: its block, braces and all; faces: (normal, distance, texture, the rest of
    the line, the line) each; plain: written the ordinary way, so it can be cut."""

    def __init__(self, index, text):
        self.index, self.text = index, text
        self.faces, self.plain = [], True
        self._polys = self._bounds = None
        for line in text.split("\n"):
            m = _FACE.match(line)
            if not m:
                if "brushDef" in line:
                    self.plain = False
                continue
            v = [float(x) for x in m.groups()[:9]]
            plane = _plane_of((v[:3], v[3:6], v[6:9]))
            if plane is None:
                self.plain = False
                continue
            self.faces.append((plane[0], plane[1], m.group(10).lower(), m.group(11), line.rstrip("\r")))

    def polys(self):
        """Each face's outline, in the order of faces (empty for one that has no part of the
        surface)."""
        if self._polys is None:
            self._polys = []
            for i, (n, d, *_rest) in enumerate(self.faces):
                poly = _big_square(n, d)
                for j, (n2, d2, *_rest2) in enumerate(self.faces):
                    if j != i and poly:
                        poly = _clip(poly, n2, d2)
                self._polys.append(poly if poly and _area(poly) > 0.01 else [])
        return self._polys

    def bounds(self):
        """The brush's box, or None for one that encloses nothing."""
        if self._bounds is None:
            points = [p for poly in self.polys() for p in poly]
            self._bounds = _box(points) if points else ()
        return self._bounds or None

    def contents(self):
        """The brush's content bits, as its faces' lines give them."""
        bits = 0
        for face in self.faces:
            nums = face[3].split()
            try:
                bits |= int(nums[5])
            except (IndexError, ValueError):
                continue                       # a line without them: a plain solid face
        return bits

    def drawn(self):
        """The textures that are seen on it."""
        return {f[2] for f in self.faces if not f[2].startswith("common/")}

    def holds(self, p, slack=0.05):
        """Whether the point p lies inside, more than slack from every side."""
        return all(_dot(f[0], p) < f[1] - slack for f in self.faces)


def world_brushes(text):
    """The world's brushes: the blocks with faces in the map's first entity, in order. Curved
    patches and terrain are left out. SeamError when the text has no world."""
    if not isinstance(text, str) or not text.strip():
        raise SeamError("the map has no text")
    out = []
    depth, start, pos, end = 0, 0, 0, len(text)
    while pos < end:
        stop = text.find("\n", pos)
        stop = end if stop < 0 else stop
        line = text[pos:stop].strip()
        if line[:1] == "{" and not line.startswith("{ "):
            depth += 1
            if depth == 2:
                start = pos + text[pos:stop].index("{")
        elif line[:1] == "}":
            depth -= 1
            if depth == 1:
                block = text[start:pos + text[pos:stop].index("}") + 1]
                brush = Brush(len(out), block)
                if len(brush.faces) >= 4 and "patchDef" not in block and "terrainDef" not in block:
                    brush.start = start
                    out.append(brush)
            elif depth <= 0:
                return out
        elif depth == 2 and line and ("Def" in line or line[0] == "(") and "{" in line:
            raise SeamError("the map's text isn't laid out one brace a line")
        pos = stop + 1
    if depth:
        raise SeamError("the map's text ends inside an entity")
    raise SeamError("the map has no world")


def _inner_face(brush, axis, at, side):
    """The .map line of the new face a cut leaves: caulk on the plane where axis = at, facing
    up the axis (side 1) or down it (-1), solid or detail as the brush is."""
    lo, hi = brush.bounds()
    u, v = [k for k in range(3) if k != axis]
    a0, a1, b0, b1 = math.floor(lo[u]), math.ceil(hi[u]), math.floor(lo[v]), math.ceil(hi[v])
    points = []
    for a, b in ((a0, b1), (a0, b0), (a1, b0)):
        p = [0, 0, 0]
        p[axis], p[u], p[v] = at, a, b
        points.append(p)
    if _plane_of(points)[0][axis] * side < 0:
        points.reverse()
    nums = brush.faces[0][3].split()
    tail = "0 0 0"
    if len(nums) >= 8 and (nums[5] != "0" or nums[6] != "0"):
        tail = " ".join([nums[5], "65696", "0"] + nums[8:])
    return " ".join("( %d %d %d )" % tuple(p) for p in points) + " common/caulk 0 0 0 0.5 0.5 " + tail


def cut_brush(brush, axis, at):
    """The two halves of a brush cut where axis = at (a whole number), each with the faces it
    keeps and caulk on the cut; [brush] when the cut misses it or can't be made."""
    box = brush.bounds()
    if not brush.plain or box is None or not box[0][axis] + 0.5 < at < box[1][axis] - 0.5:
        return [brush]
    halves = []
    for side in (1, -1):                       # the half below the cut has a face looking up
        line = _inner_face(brush, axis, at, side)
        n = tuple(float(side) if k == axis else 0.0 for k in range(3))
        inner = _big_square(n, side * at)
        kept = []
        for f, poly in zip(brush.faces, brush.polys()):
            inner = inner and _clip(inner, f[0], f[1])
            poly = poly and _clip(poly, n, side * at)
            if poly and _area(poly) > 0.01:
                kept.append((f[4], poly))
        if not inner or len(kept) < 3:
            return [brush]
        kept.append((line, inner))
        half = Brush(brush.index, "\n".join(["{"] + [text for text, _poly in kept] + ["}"]))
        if len(half.faces) != len(kept):
            return [brush]
        half._polys = [poly for _text, poly in kept]
        halves.append(half)
    return halves


# =============================================================================
#  [04] THE COMPILED LIGHT
# =============================================================================
def _lump(data, i):
    """The part i of a compiled .bsp."""
    start, size = struct.unpack_from("<2i", data, 12 + 8 * i)
    if start < 0 or size < 0 or start + size > len(data):
        raise SeamError("the compiled .bsp is cut short")
    return data[start:start + size]


def _true_corners(points, u, v):
    """The corners of a flat face, in the order the .bsp has them. The compiler adds points along
    an edge where the corner of another face touches it, which would break one seam up into
    several, and now and then one in the middle: a side of a brush is always convex, so what
    lies on or inside the outline of the rest goes. u, v: the two axes to look along."""
    def turn(a, b, c):
        return (b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u])

    def half(row):
        out = []
        for p in row:
            while len(out) > 1 and turn(out[-2], out[-1], p) <= 0.05 * math.hypot(p[u] - out[-2][u], p[v] - out[-2][v]):
                out.pop()
            out.append(p)
        return out[:-1]
    row = sorted(set(points), key=lambda p: (p[u], p[v]))
    out = half(row) + half(row[::-1])
    if len(out) < 3:
        return points
    area = sum(a[u] * b[v] - b[u] * a[v] for a, b in zip(points, points[1:] + points[:1]))
    return out if area > 0 else out[::-1]


def _middle(corners, u, v):
    """(the size, the middle) of an outline seen along the axis that is neither u nor v. Two
    triangles that make up a square have one box, but not one middle."""
    size = x = y = 0.0
    a = corners[0]
    for b, c in zip(corners[1:], corners[2:]):
        part = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v])
        size += part
        x += part * (a[u] + b[u] + c[u]) / 3
        y += part * (a[v] + b[v] + c[v]) / 3
    return abs(size) / 2, (x / size, y / size) if size else (a[u], a[v])


def read_faces(data, unlit=False, known=None):
    """The world's flat lit faces of a compiled .bsp: dicts with v (corners), lo and hi (their
    box), n (normal), d (distance), sh (texture), wall (_wall_of), ax (the two axes its light
    points are laid along), s (the .bsp's own numbers), record (where in the .bsp those are) and
    key (what it is: another compile's face with the same key is the same face, with its light
    points at the same spots). unlit: the .bsp hasn't been through the light step yet. known:
    faces read before by their raw (the bytes that say what a face is), light and all; one that
    is among them is taken as it is."""
    if len(data) < 12 + 28 * 8 or data[:4] != b"2015":
        raise SeamError("the compiled .bsp can't be read")
    shaders, lit, surfaces, verts, models = (_lump(data, i) for i in (0, 2, 3, 4, 13))
    start = struct.unpack_from("<i", data, 12 + 8 * 3)[0]
    names = [shaders[i:i + 64].split(b"\0")[0].decode("latin-1").lower() for i in range(0, len(shaders) - 139, 140)]
    try:
        first, count = struct.unpack_from("<2i", models, 24)
        out = []
        for i in range(max(0, first), min(first + count, len(surfaces) // 108)):
            s = struct.unpack_from("<12i12f", surfaces, i * 108)
            if s[2] != 1 or s[7] < 0 or s[10] < 2 or s[11] < 2 or not unlit and (s[7] + 1) * LIGHTMAP * 3 > len(lit):
                continue
            sh = names[s[0]] if 0 <= s[0] < len(names) else ""
            raw = (sh, surfaces[i * 108 + 40:i * 108 + 96], b"".join([verts[at:at + 12] for at in range(s[3] * 44, (s[3] + s[4]) * 44, 44)]))
            if known and raw in known:
                out.append(known[raw])
                continue
            n = s[21:24]
            axis = max(range(3), key=lambda k: abs(n[k]))
            corners = [struct.unpack_from("<3f", verts, (s[3] + k) * 44) for k in range(s[4])]
            lo, hi = _box(corners)
            u, v = (k for k in range(3) if k != axis)
            corners = _true_corners(corners, u, v)
            f = dict(v=corners, n=n, d=_dot(n, corners[0]), ax=[u, v], lo=lo, hi=hi,
                     sh=sh[9:] if sh.startswith("textures/") else sh, s=s, raw=raw, record=start + i * 108)
            f["wall"] = _wall_of(f)
            size, middle = _middle(corners, u, v)
            f["full"] = size > 0.9999 * (hi[u] - lo[u]) * (hi[v] - lo[v])
            f["key"] = (f["sh"], tuple(round(x, 1) + 0.0 for x in (*lo, *hi, *n, *s[12:21], *middle)), s[10:12])
            out.append(f)
    except (struct.error, IndexError, ValueError) as e:
        raise SeamError("the compiled .bsp can't be read") from e
    return out


def _take_light(faces, data):
    """Give each face its own light points out of a lit .bsp: px, r g b each, row by row."""
    lit = _lump(data, 2)
    for f in faces:
        s = f["s"]
        row = (s[7] * 128 + s[9]) * 128 + s[8]
        f["px"] = b"".join(lit[(row + j * 128) * 3:(row + j * 128 + s[10]) * 3] for j in range(s[11]))
        if len(f["px"]) != s[10] * s[11] * 3:
            raise SeamError("the compiled .bsp is cut short")


def only_these(data, faces):
    """An unlit .bsp (after the compiler's first step) in which only these faces ask for light:
    the rest is marked as the compiler marks a face that gets none, and the terrain, which
    throws no shadow on walls, is left out. Lighting that takes a moment instead of seconds, and
    the faces get exactly the light they get in the whole map."""
    out = bytearray(data)
    start, size = struct.unpack_from("<2i", data, 12 + 8 * 3)
    wanted = {f["record"] for f in faces}
    for at in range(start, start + size - 107, 108):
        if at not in wanted and struct.unpack_from("<i", data, at + 28)[0] >= 0:
            struct.pack_into("<i", out, at + 28, -1)
    struct.pack_into("<i", out, 12 + 8 * 22 + 4, 0)
    return bytes(out)


def light_at(face, p):
    """The light (r, g, b) the game shows on a face at the point p: the four light points round
    it, blended."""
    s, (u, v), px = face["s"], face["ax"], face["px"]
    wide = s[10]
    x = (p[u] - s[12 + u]) / s[15 + u]
    y = (p[v] - s[12 + v]) / s[18 + v]
    i = max(0, min(int(math.floor(x)), wide - 2))
    j = max(0, min(int(math.floor(y)), s[11] - 2))
    x, y = x - i, y - j
    at = (j * wide + i) * 3
    below = at + wide * 3
    a, b, c, d = (1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y
    return [px[at + k] * a + px[at + 3 + k] * b + px[below + k] * c + px[below + 3 + k] * d for k in (0, 1, 2)]


class Light:
    """The world's flat lit faces of a compiled .bsp, each with its light."""

    def __init__(self, data):
        self.faces = read_faces(data)
        _take_light(self.faces, data)
        self._walls, self._spots = None, {}

    def walls(self):
        """The faces by the wall they are part of."""
        if self._walls is None:
            self._walls = collections.defaultdict(list)
            for f in self.faces:
                self._walls[f["wall"]].append(f)
        return self._walls

    def seen_at(self, wall, p):
        """The light at the spot p of a wall, whichever face it is on; None where there is no
        lit face. Kept, as the same spots are asked for again and again."""
        key = (wall, tuple(round(c, 1) for c in p))
        if key not in self._spots:
            face = next((f for f in self.walls().get(wall, ()) if _inside(f, p)), None)
            self._spots[key] = None if face is None else light_at(face, p)
        return self._spots[key]


def _wall_of(f):
    """What faces of one wall share: the normal, the distance and the texture."""
    return tuple(round(x, 2) + 0.0 for x in f["n"]), round(f["d"]), f["sh"]


def _inside(f, p):
    """Whether a spot of a face's plane lies on the face."""
    lo, hi = f["lo"], f["hi"]
    if (p[0] < lo[0] - 0.5 or p[0] > hi[0] + 0.5 or p[1] < lo[1] - 0.5 or p[1] > hi[1] + 0.5
            or p[2] < lo[2] - 0.5 or p[2] > hi[2] + 0.5):
        return False
    u, v = f["ax"]
    if f["full"]:                             # as most faces do, it fills its box
        return lo[u] <= p[u] <= hi[u] and lo[v] <= p[v] <= hi[v]
    c, n = f["v"], f["n"]
    return all(_dot(_cross([b[k] - a[k] for k in range(3)], n), [p[k] - a[k] for k in range(3)]) >= 0
               for a, b in zip(c, c[1:] + c[:1]))


def _part(x, y):
    """The part of the brighter of two lights (r, g, b) they differ by; 0 when it isn't seen."""
    a, b, c = abs(x[0] - y[0]), abs(x[1] - y[1]), abs(x[2] - y[2])
    k = 0 if a >= b and a >= c else 1 if b >= c else 2
    jump, top = abs(x[k] - y[k]), max(x[k], y[k]) + DARK
    return 0.0 if jump < SEE_STEP or jump < SEE_PART * top else jump / top


# =============================================================================
#  [05] SEAMS
# =============================================================================
class WallIndex:
    """The brushes looked up by where they are: which face of which brush lies at a spot of a
    wall, and whether a spot is inside something solid."""

    def __init__(self, brushes):
        self.cells = collections.defaultdict(list)
        self.wide = []                          # brushes over very many cells (floors, sky)
        self.opaque = set()                     # textures on brushes that aren't marked as see-through
        self._hides = {}
        for b in brushes:
            if not b.contents() & (NOT_SOLID | SEE_THROUGH):
                self.opaque |= b.drawn()
        for b in brushes:
            box = b.bounds()
            if box is None:
                continue
            span = [range(int(box[0][k] // CELL), int(box[1][k] // CELL) + 1) for k in range(3)]
            if len(span[0]) * len(span[1]) * len(span[2]) > 200:
                self.wide.append(b)
                continue
            for x in span[0]:
                for y in span[1]:
                    for z in span[2]:
                        self.cells[x, y, z].append(b)

    def _near(self, p):
        """The brushes whose box may hold p."""
        return self.cells.get(tuple(int(x // CELL) for x in p), []) + self.wide

    def owner(self, p, n, d, sh):
        """The brush that has p on its face with this plane (n, d) and texture, or None."""
        back = [p[k] - n[k] * 0.5 for k in range(3)]
        for b in self._near(back):
            for f in b.faces:
                if f[2] == sh and abs(f[1] - d) < 0.3 and _dot(f[0], n) > 0.999:
                    if all(g is f or _dot(g[0], p) < g[1] + 0.05 for g in b.faces):
                        return b
        return None

    def hides(self, b):
        """Whether a brush hides what is behind it: solid, and drawn. One marked as see-through
        does too when its textures are all found on brushes without that mark."""
        if id(b) not in self._hides:
            bits, drawn = b.contents(), b.drawn()
            self._hides[id(b)] = bool(drawn) and not bits & NOT_SOLID and (not bits & SEE_THROUGH or drawn <= self.opaque)
        return self._hides[id(b)]

    def covered(self, p, n):
        """Whether the wall at p can't be seen, with a solid brush right in front of it."""
        front = [p[k] + n[k] for k in range(3)]
        return any(b.holds(front) and self.hides(b) for b in self._near(front))


def _shared_edges(a, b):
    """The lines two faces of one wall meet along: (start, end) each."""
    for i, p in enumerate(a["v"]):
        q = a["v"][(i + 1) % len(a["v"])]
        e = [q[k] - p[k] for k in range(3)]
        size = math.sqrt(_dot(e, e))
        if size < 2:
            continue
        e = [x / size for x in e]
        for j, r in enumerate(b["v"]):
            s = b["v"][(j + 1) % len(b["v"])]
            ends = []
            for z in (r, s):
                h = [z[k] - p[k] for k in range(3)]
                t = _dot(h, e)
                if _dot(h, h) - t * t > FLAT * FLAT:
                    break
                ends.append(t)
            if len(ends) < 2 or ends[1] >= ends[0]:
                continue                       # the other face runs along it the other way round
            lo, hi = max(0.0, ends[1]), min(size, ends[0])
            if hi - lo >= 2:
                yield [p[k] + e[k] * lo for k in range(3)], [p[k] + e[k] * hi for k in range(3)]


def _touch(a, b, room=0.2):
    """Whether the boxes of two faces touch."""
    p, q, r, s = a["lo"], a["hi"], b["lo"], b["hi"]
    return (p[0] <= s[0] + room and r[0] <= q[0] + room and p[1] <= s[1] + room and r[1] <= q[1] + room
            and p[2] <= s[2] + room and r[2] <= q[2] + room)


def _measure(a, b, p, q, index):
    """How much the light jumps along the line from p to q between the faces a and b: a dict
    (bad: seen length times the part it jumps by; max: the largest jump; at: where; reach: the
    first and the last spot with a jump). With an index only where both sides can be seen."""
    e = [q[k] - p[k] for k in range(3)]
    size = math.sqrt(_dot(e, e))
    e = [x / size for x in e]
    aside = _cross(e, a["n"])
    n = max(3, int(size // SAMPLE_STEP) + 1)
    each, bad, most, at, pair, reach = size / n, 0.0, 0.0, p, (0, 0), []
    for i in range(n):
        t = 0.5 + (size - 1) * i / (n - 1)
        w = [p[k] + e[k] * t for k in range(3)]
        x, y = light_at(a, w), light_at(b, w)
        part = _part(x, y)
        if not part or (index and any(index.covered([w[k] + side * aside[k] for k in range(3)], a["n"]) for side in (1, -1))):
            continue
        bad += each * part
        reach.append(w)
        k = max(range(3), key=lambda c: abs(x[c] - y[c]))
        jump = abs(x[k] - y[k])
        if jump > most:
            most, at, pair = jump, w, (x[k], y[k])
    return dict(bad=bad, max=most, at=at, pair=pair, reach=(reach[0], reach[-1]) if reach else (p, q))


def _weight(bad):
    """What a seam counts when cuts are compared: as it is when it can be seen, and less and less
    below that, so a strong seam isn't kept to save a few that are hardly there."""
    return bad if bad >= SEAM_BAD else bad * bad


def _jump(a, b, index):
    """What the light's jumps count along all lines two faces of one wall meet at."""
    out = 0.0
    for p, q in _shared_edges(a, b):
        if _measure(a, b, p, q, None)["bad"] > SEAM_LEAST:
            out += _weight(_measure(a, b, p, q, index)["bad"])
    return out


def find_seams(light, index, least=SEAM_BAD):
    """The seams with a jump that is seen: dicts with p and q (the line's ends), n (the wall's
    normal), ax (the wall's two axes), a and b (the brushes on either side), bad, max, at, pair
    and reach (_measure's). Only where both sides have the same texture; another texture is a
    border anyway."""
    out = []
    for faces in light.walls().values():
        faces = sorted(faces, key=lambda f: f["lo"][f["ax"][0]])
        for i, a in enumerate(faces):
            u, v = a["ax"]
            for b in faces[i + 1:]:
                if b["lo"][u] > a["hi"][u] + FLAT:
                    break
                if b["lo"][v] > a["hi"][v] + FLAT or a["lo"][v] > b["hi"][v] + FLAT or abs(a["d"] - b["d"]) > 0.3:
                    continue
                for p, q in _shared_edges(a, b):
                    m = _measure(a, b, p, q, None)
                    if m["bad"] < least:
                        continue
                    m = _measure(a, b, p, q, index)
                    if m["bad"] < least:
                        continue
                    e = [q[k] - p[k] for k in range(3)]
                    inward = _cross(e, a["n"])            # from the line into the face a
                    size = math.sqrt(_dot(inward, inward))
                    middle = [(p[k] + q[k]) / 2 for k in range(3)]
                    for w in (m["at"], middle):           # (at the very end of a mitred corner there may be no wall beside it)
                        who = [index.owner([w[k] + s * inward[k] / size for k in range(3)], a["n"], a["d"], a["sh"])
                               for s in (1, -1)]
                        if None not in who:
                            break
                    else:
                        continue
                    out.append(dict(m, p=p, q=q, n=a["n"], a=who[0], b=who[1], ax=a["ax"]))
    out.sort(key=lambda s: -s["bad"])
    return out


def _spots(lo, hi):
    """Where a face reaching from lo to hi is looked at: SPOT apart, farther on a very long one.
    At the same places whichever piece of a wall it is, so what was there before is only looked
    up once; a narrow one gets its own."""
    size = hi - lo
    if size < 2 * SPOT:
        n = 1 if size < 2 else 2 if size <= SPOT else 3
        return [lo + size * (i + 0.5) / n for i in range(n)]
    step = SPOT * math.ceil(size / SPOT / MOST_SPOTS)
    return [(i + 0.5) * step for i in range(math.ceil(lo / step - 0.5), math.floor(hi / step - 0.5) + 1)]


class TrueLight:
    """What the light on a wall ought to be, to tell a shadow that belongs there from a dark spot
    a cut brought in (a light point that happens to lie against a beam stays black, say). was: the
    map's own light, before any cut; fine: the same map lit with many more light points, or None
    when that couldn't be had; the map's own light within a light point's distance counts then."""

    def __init__(self, was, fine, index, grid=GRID):
        self.was, self.fine, self.index = was, fine or was, index
        # a wall this much out of true looks natural: its light is blended between points a grid
        # apart. Light that reaches a bit far is hardly seen, a dark spot on a bright wall is, so
        # a shadow may only be off by less.
        self.around = [grid * x / 4 for x in ((-3, -2, -1, 0, 1, 2, 3) if fine else (-4, -2, 0, 2, 4))]
        self.shade = grid * SHADE if fine else grid
        self._range, self._told, self._covered = {}, {}, {}

    def allowed(self, f, p):
        """The darkest and the brightest light near the spot p of a face's wall."""
        (u, v), n, d = f["ax"], f["n"], f["d"]
        axis = 3 - u - v
        a, b = round(p[u] / 4) * 4, round(p[v] / 4) * 4
        key = (f["wall"], a, b)
        if key not in self._range:
            seen, close = [], []
            for x in self.around:
                for y in self.around:
                    q = [0.0] * 3
                    q[u], q[v] = a + x, b + y
                    q[axis] = (d - n[u] * q[u] - n[v] * q[v]) / n[axis]
                    got = self.fine.seen_at(f["wall"], q)
                    if got:
                        seen.append(got)
                        if max(abs(x), abs(y)) <= self.shade:
                            close.append(got)
            self._range[key] = [(min(c[k] for c in close or seen), max(c[k] for c in seen)) for k in range(3)] if seen else None
        return self._range[key]

    def _off(self, light, allowed):
        """How far a light is from what is allowed."""
        return _part(light, [min(max(light[k], allowed[k][0]), allowed[k][1]) for k in range(3)])

    def _hidden(self, p, n):
        """WallIndex.covered, to a unit."""
        key = (round(p[0]), round(p[1]), round(p[2]), n)
        if key not in self._covered:
            self._covered[key] = self.index.covered(p, n)
        return self._covered[key]

    def worse(self, f):
        """(how much further from the true light than before the cuts a face is, how much nearer),
        in the seams' measure."""
        told = self._told.get(id(f))
        if told is not None:
            return told[0]
        (u, v), n, lo, hi = f["ax"], f["n"], f["lo"], f["hi"]
        axis, worse, nearer = 3 - u - v, 0.0, 0.0
        across, up = _spots(lo[u], hi[u]), _spots(lo[v], hi[v])
        room = (hi[u] - lo[u]) * (hi[v] - lo[v]) / (len(across) * len(up)) / GRID
        for x in across:
            for y in up:
                p = [0.0] * 3
                p[u], p[v] = x, y
                p[axis] = (f["d"] - n[u] * p[u] - n[v] * p[v]) / n[axis]
                if not _inside(f, p):
                    continue
                new, old = light_at(f, p), self.was.seen_at(f["wall"], p)
                if old is None or not _part(new, old):
                    continue
                allowed = self.allowed(f, p)
                if allowed is None:
                    continue
                more = self._off(new, allowed) - self._off(old, allowed)
                if more and not self._hidden(p, n):
                    if more > 0:
                        worse += room * more
                    else:
                        nearer -= room * more
        self._told[id(f)] = ((worse, nearer), f)          # (the face too, so its id stays its own)
        return worse, nearer


# =============================================================================
#  [06] CUTS TO TRY
# =============================================================================
# The rule behind all of these: along the line where two pieces meet, each side blends between
# its own light points. Both sides show the same light when they have the same distance between
# points along the line, and each either has points right on the line or the same distance
# between points across it too. The points of a piece lie at the multiples of that distance
# (the grid, or half the piece's width where that is less), so which cuts give that can be
# worked out. Which of them also keeps points away from spots in the dark is only known once
# they are lit, so many are tried.

def _lands(at, width, grid=GRID):
    """Whether a piece this wide has light points right at its edge, at."""
    step = min(grid, width / 2)
    return step >= 1 and abs(at / step - round(at / step)) < 1e-6


@functools.lru_cache(maxsize=65536)
def _ladder(at, way, far, grid, most):
    """Cuts from the edge at towards far (way: 1 up, -1 down) so that every piece has light
    points on both its edges, the last one at its near edge: tuples of places, the fewest and
    widest pieces first. An empty one stands for a face that needs no cut."""
    out = []

    def go(here, cuts):
        rest = abs(far - here)
        if _lands(here, rest, grid):
            out.append(cuts)
        if len(cuts) < most:
            for w in WIDTHS:
                if w < rest - 3 and _lands(here, w, grid) and _lands(here + way * w, w, grid):
                    go(here + way * w, cuts + (here + way * w,))
    go(at, ())
    return tuple(sorted(set(out), key=lambda c: (len(c), -min([abs(y - x) for x, y in zip((at,) + c, c)] + [99]))))


@functools.lru_cache(maxsize=65536)
def _splits(a, b, grid):
    """Cuts between a and b so that every piece has light points on both its edges: the simplest."""
    out = []

    def go(here, cuts):
        if cuts and _lands(here, b - here, grid) and _lands(b, b - here, grid):
            out.append(cuts)
        if len(cuts) < 3:
            for w in WIDTHS:
                if here + w < b - 1 and _lands(here, w, grid) and _lands(here + w, w, grid):
                    go(here + w, cuts + (here + w,))
    go(a, ())
    return tuple(sorted(set(out), key=lambda c: (len(c), -min(y - x for x, y in zip((a,) + c, c + (b,))))))[:5]


def _along(span, box, grid):
    """Ways to cut a face reaching over span along the line, which reaches over box: [(rank,
    places)], the simplest with the lowest rank. Inside the box both brushes are offered the
    same places with the same rank, so that they can be cut alike."""
    a, b = (int(round(x)) for x in box)
    ends = [(at, way, far) for at, way, far in ((a, -1, span[0]), (b, 1, span[1])) if (far - at) * way > 1]

    def outward(bridge):
        """Cuts at the box's ends where the face goes on, and on to a place both pieces have a
        light point at."""
        out = ()
        for at, way, far in ends:
            steps = _ladder(at, way, far, grid, 2) if bridge else ()
            out += (at,) + (steps[min(bridge, len(steps)) - 1] if steps else ())
        return out
    inside = [()] + list(_splits(a, b, grid))[:3]
    inside += [c for k in DODGE if b - a > k + 1 for c in ((a + k,), (b - k,))]
    out = [(0.0, ())]
    for n, cuts in enumerate(inside):
        rank = n if n < 4 else 2 + 0.5 * (n - 3)
        for more, places in ((0.2, outward(1)), (0.4, ()), (0.5, outward(0)), (1.2, outward(2))):
            if cuts + places:
                out.append((rank + more, tuple(sorted(set(cuts + places)))))
    return out


def _across(span, line, grid):
    """Ways to cut a face reaching over span across the line at line: as _along. Pieces with a
    light point right on the line, and single cuts of many widths."""
    c = int(round(line))
    out = [(0.0, ())]
    through = (c,) if span[0] < c - 0.5 and span[1] > c + 0.5 else ()      # one brush on both sides
    for way, far in ((-1, span[0]), (1, span[1])):
        if (far - c) * way < 3:
            continue
        first = {}
        for cuts in _ladder(c, way, far, grid, 3):
            first.setdefault(cuts[:1], cuts)               # the simplest for each width of the first piece
        for n, cuts in enumerate(sorted(first.values(), key=len)[:8]):
            out.append((0.6 + 0.6 * n, tuple(sorted(through + cuts))))
        for n, w in enumerate(SINGLE):
            if w < abs(far - c) - 1:
                out.append((1.4 + 0.5 * n, tuple(sorted(through + (c + way * w,)))))
    return out


def ways_for(brush, seam, span, grid=GRID):
    """Ways to cut a brush at a seam: [(rank, cuts)], a cut (axis, at, near); near is None for a
    cut through the whole brush, or a place along each axis (None: anywhere) that a piece must
    reach to be cut. span: how far the brush's face at the seam reaches, {axis: (from, to)}."""
    ax = seam["ax"]
    box = {k: sorted((seam["p"][k], seam["q"][k])) for k in ax}
    run = [k for k in ax if box[k][1] - box[k][0] > 1]
    boxes = [(0.0, box)]
    reach = {k: sorted((seam["reach"][0][k], seam["reach"][1][k])) for k in ax}
    if any(reach[k][1] - reach[k][0] < 0.6 * (box[k][1] - box[k][0]) - grid for k in run):
        # the light jumps only along a part of a long line: cutting that part is enough
        boxes.append((0.5, {k: (max(box[k][0], math.floor((reach[k][0] - 4) / grid) * grid),
                                min(box[k][1], math.ceil((reach[k][1] + 4) / grid) * grid)) for k in ax}))
    out = {}

    def offer(rank, cuts):
        if cuts and rank < out.get(cuts, 1e9):
            out[cuts] = rank

    def only(axis, place, cuts):
        """Cuts, (axis, at) each, only through the pieces that reach a place along an axis."""
        return tuple((k, at, tuple(place if j == axis else None for j in range(3))) for k, at in cuts)
    for more, part in boxes:
        if len(run) == 2:                                  # a slanted line: alike along both axes
            u, v = run
            for r, x in _along(span[u], part[u], grid):
                for s, y in _along(span[v], part[v], grid):
                    offer(more + r + s, tuple((u, at, None) for at in x) + tuple((v, at, None) for at in y))
                    if x and y:                            # or one of the two only beside the line
                        offer(more + r + s + 0.3, tuple((u, at, None) for at in x) + only(u, sum(part[u]) / 2, [(v, at) for at in y]))
                        offer(more + r + s + 0.3, tuple((v, at, None) for at in y) + only(v, sum(part[v]) / 2, [(u, at) for at in x]))
            continue
        t = run[0] if run else ax[0]
        e = ax[1] if t == ax[0] else ax[0]
        line = (part[e][0] + part[e][1]) / 2
        for r, x in _along(span[t], part[t], grid):
            for s, y in _across(span[e], line, grid):
                first = tuple((t, at, None) for at in x)
                offer(more + r + s, first + tuple((e, at, None) for at in y))
                if x and y:
                    offer(more + r + s + 0.3, first + only(t, sum(part[t]) / 2, [(e, at) for at in y]))
                    # or the other way round: the cuts along the line only in the strips beside it
                    strips = [line + way for way in (-1, 1) if any((at - line) * way > 1 for at in y)]
                    offer(more + r + s + 0.4, tuple((e, at, None) for at in y)
                          + tuple(cut for side in strips for cut in only(e, side, [(t, at) for at in x])))
    return sorted(((rank, cuts) for cuts, rank in out.items()), key=lambda c: (c[0], len(c[1]), repr(c[1])))


def slabs_for(brush, seam, ways, grid=GRID):
    """The same ways, but with the cuts only in a slab behind the wall, for a brush whose other
    sides would suffer: a long ceiling whose narrow end is the wall, say."""
    k = max(range(3), key=lambda k: abs(seam["n"][k]))
    if abs(seam["n"][k]) < 0.999:
        return []
    way, face, (lo, hi) = -1 if seam["n"][k] > 0 else 1, int(round(seam["p"][k])), brush.bounds()
    far = lo[k] if way < 0 else hi[k]
    deep = sorted(abs(cuts[0] - face) for cuts in _ladder(face, way, far, grid, 1) if cuts)[:2]
    deep += [SLAB] if SLAB not in deep and abs(far - face) > SLAB + 1 else []
    out = []
    for rank, cuts in ways:
        for n, d in enumerate(deep):
            inside = tuple((axis, at, tuple(face + way * d / 2 if j == k else x for j, x in enumerate(near or (None,) * 3)))
                           for axis, at, near in cuts)
            out.append((rank + 0.5 * n, ((k, face + way * d, None),) + inside))
    return sorted(out, key=lambda c: (c[0], len(c[1]), repr(c[1])))


class _Halves:
    """Cuts brushes and remembers the halves: the ways to cut one brush share many cuts."""

    def __init__(self):
        self.known = {}

    def cut(self, piece, axis, at):
        """cut_brush, each cut of a piece made only once."""
        key = (id(piece), axis, at)
        if key not in self.known:
            self.known[key] = (cut_brush(piece, axis, at), piece)
        return self.known[key][0]

    def pieces(self, brush, cuts):
        """A brush after its cuts, or None when that makes too many pieces. The cuts through the
        whole brush go first, those through the fewest pieces last."""
        out = [brush]
        for axis, at, near in sorted(cuts, key=lambda c: (sum(x is not None for x in c[2] or ()), c[:2], repr(c[2]))):
            done = []
            for piece in out:
                lo, hi = piece.bounds()
                if near and not all(x is None or lo[k] - 0.6 <= x <= hi[k] + 0.6 for k, x in enumerate(near)):
                    done.append(piece)
                else:
                    done += self.cut(piece, axis, at)
            if len(done) > MAX_PIECES:
                return None
            out = done
        return out


# =============================================================================
#  [07] FIXING
# =============================================================================
# Both jobs below get copies from the launcher (MapCopies in [08]): copies(changes) is the
# compiled .bsp, as bytes, of the map with these changes; copies.quick(list of changes, known)
# gives the faces of several changed maps at once, lighting only those not in known (by raw),
# and None for a map that couldn't be compiled;
# copies.fine() is the map lit with many more light points, or None; copies.grid is the distance
# between light points. Changes are [(a brush's text, the text it is replaced by)], so the
# launcher can prepare the map once; [] is the map as it is. All of them may raise to stop.

def survey(text, copies):
    """(the world's brushes, its light seams) of a map."""
    brushes = world_brushes(text)
    return brushes, find_seams(Light(copies([])), WallIndex(brushes))


class _Way:
    """One way a brush may be cut. cuts: a set of (axis, at, near), empty for the whole brush;
    pieces: what it becomes; faces: their lit faces, once they have been lit; own: what it
    costs by itself, apart from the lines where it meets other brushes; harm: what it did to
    walls of brushes that weren't cut."""
    __slots__ = ("cuts", "pieces", "faces", "own", "beside", "harm")

    def __init__(self, cuts, pieces, faces=None, harm=0.0):
        self.cuts, self.pieces, self.faces, self.own, self.beside, self.harm = cuts, pieces, faces, None, {}, harm


class _Fixer:
    """The work of fix_all. What makes it quick: how a brush is lit doesn't depend on how the
    brushes beside it are cut. So each compiled copy tries one way at every brush that has a
    seam, all at once, and which ways go together is worked out here, without compiling them."""

    def __init__(self, text, copies, may_cut):
        self.copies, self.may_cut, self.grid = copies, may_cut, copies.grid
        self.line = "\r\n" if "\r\n" in text[:20000] else "\n"
        self.first = world_brushes(text)
        self.index = WallIndex(self.first)              # (cutting doesn't change what is solid)
        self.light = Light(copies([]))
        self.seams = find_seams(self.light, self.index, SEAM_LEAST)
        self.before = [s for s in self.seams if s["bad"] >= SEAM_BAD]
        self.halves, self.jumps, self.may = _Halves(), {}, {}
        self.now = {}                                   # the way each cut brush is cut at present
        self.harm = {}                                  # {(a brush, a cut): what it does to the walls beside it}

    def prepare(self):
        """What is needed before the first cut: the true light, and whose face is whose."""
        base = self.light
        fine = self.copies.fine()
        self.true = TrueLight(base, Light(fine) if fine else None, self.index, self.grid)
        self.base_keys = {f["key"]: f for f in base.faces}
        self.light_walls = base.walls()
        self.known = {}                                 # every face lit so far, by its key ...
        self.raw = {f["raw"]: f for f in base.faces}    # ... and by its raw
        self.whole = collections.defaultdict(list)      # a brush's faces while it isn't cut
        self.owner = {}
        for f in base.faces:
            f = self.known.setdefault(f["key"], f)
            i = self._owner(f)
            if i is not None:
                self.whole[i].append(f)
        self.ways = {}                                  # the ways known to cut a brush
        self.beside = {}

    def _owner(self, f):
        """The place in the world of the brush a face belongs to, or None."""
        if f["key"] not in self.owner:
            v = f["v"]
            b = self.index.owner([sum(c[k] for c in v) / len(v) for k in range(3)], f["n"], f["d"], f["sh"])
            self.owner[f["key"]] = b.index if b else None
        return self.owner[f["key"]]

    def written(self, pieces):
        """A brush's pieces as the map's text gets them."""
        return "\n".join(p.text for p in pieces).replace("\r", "").replace("\n", self.line)

    def _changes(self, ways):
        """{brush: its way} as changes of the map's text."""
        return [(self.first[i].text, self.written(w.pieces)) for i, w in ways.items() if len(w.pieces) > 1]

    def _all_ways(self, i):
        """The ways known for a brush, the whole brush first."""
        if i not in self.ways:
            self.ways[i] = [_Way(frozenset(), [self.first[i]], self.whole.get(i, []))]
        return self.ways[i]

    def _way_now(self, i):
        return self.now.get(i) or self._all_ways(i)[0]

    def _next_to(self, i):
        """The brushes that share a wall with a brush and touch it there."""
        if i not in self.beside:
            out = set()
            for f in self.whole.get(i, []):
                for g in self.light_walls.get(f["wall"], ()):
                    if g is not f and _touch(f, g):
                        out.add(self._owner(g))
            self.beside[i] = out - {i, None}
        return self.beside[i]

    # ---- trying ways ----
    def light_new_ways(self, seams):
        """Work out new ways to cut the brushes at these seams and have them lit, each copy
        trying one way of every brush."""
        lists = collections.defaultdict(list)
        for s in seams:
            for brush in {s["a"].index: s["a"], s["b"].index: s["b"]}.values():
                i = brush.index
                if i not in self.may:
                    self.may[i] = brush.plain and self.may_cut(brush.text)
                span = self._span(i, s) if self.may[i] else None
                if span:
                    offers = [ways_for(brush, s, span, self.grid)]
                    if len(self._all_ways(i)) > 1:       # the plain ways didn't do: cuts that leave more of it alone
                        offers.append(slabs_for(brush, s, offers[0], self.grid))
                    has = self._way_now(i).cuts
                    for offered in offers:
                        if has:                          # on top of the cuts it has, or instead of them
                            offered = sorted([(r, tuple(has | set(c))) for r, c in offered]
                                             + [(r + 0.5, c) for r, c in offered], key=lambda c: c[0])
                        lists[i].append(offered)
        new = {}
        for i, offers in lists.items():
            tried = {w.cuts for w in self._all_ways(i)}
            shapes = {self._shape(w.pieces) for w in self._all_ways(i)}
            new[i] = []
            for cuts in (c for row in itertools.zip_longest(*offers) for c in row if c):
                cuts = frozenset(cuts[1])
                if cuts in tried:
                    continue
                tried.add(cuts)
                pieces = self.halves.pieces(self.first[i], cuts)
                if pieces is None or len(pieces) < 2 or self._shape(pieces) in shapes:
                    continue
                shapes.add(self._shape(pieces))
                new[i].append(_Way(cuts, pieces, harm=sum(self.harm.get((i, cut), 0.0) for cut in cuts)))
                if len(new[i]) == COPIES:
                    break
            self.copies.check()
        rows = [{i: w for i, w in zip(new, row) if w} for row in itertools.zip_longest(*new.values())]
        for ways, faces in zip(rows, self.copies.quick([self._changes(r) for r in rows], self.raw)):
            if faces is not None:
                self._take(ways, faces)
        return len(rows)

    @staticmethod
    def _shape(pieces):
        return frozenset(tuple(round(x, 2) for p in piece.bounds() for x in p) for piece in pieces)

    def _span(self, i, seam):
        """How far a brush's face at a seam reaches, {axis: (from, to)}; None when it has none."""
        d = _dot(seam["n"], seam["p"])
        lines = [f for f in self.whole.get(i, []) if _dot(f["n"], seam["n"]) > 0.999 and abs(f["d"] - d) < 0.3
                 and all(f["lo"][k] - 0.5 <= (seam["p"][k] + seam["q"][k]) / 2 <= f["hi"][k] + 0.5 for k in range(3))]
        return {k: (lines[0]["lo"][k], lines[0]["hi"][k]) for k in seam["ax"]} if lines else None

    def _take(self, ways, faces):
        """Sort a lit copy's faces to the ways it tried. A wall nobody cut may have another shape
        beside a cut, and other light with it: what that spoils counts against the nearest way."""
        keys, new, beside = set(), collections.defaultdict(list), []
        for f in faces:
            keys.add(f["key"])
            if f["key"] not in self.base_keys:
                f = self.raw.setdefault(f["raw"], self.known.setdefault(f["key"], f))
                i = self._owner(f)
                if i in ways:
                    new[i].append(f)
                else:
                    beside.append(f)
        boxes = [(i, self.first[i].bounds()) for i in ways]
        for f in beside:
            cost = SPOILED_COSTS * self.true.worse(f)[0]
            if cost > 0.05:
                ways[self._nearest(boxes, f, f)].harm += cost
        for i, way in ways.items():
            way.faces = [f for f in self.whole.get(i, []) if f["key"] in keys] + new[i]
            self._all_ways(i).append(way)

    # ---- choosing ----
    def _jump(self, f, g):
        """The light's jump between two faces, worked out once."""
        key = (id(f), id(g)) if id(f) < id(g) else (id(g), id(f))
        if key not in self.jumps:
            self.jumps[key] = _jump(f, g, self.index)
        return self.jumps[key]

    def _own(self, way):
        """What a way costs by itself: jumps between its own pieces, walls that got worse, and a
        little for every piece."""
        if way.own is None:
            walls = collections.defaultdict(list)
            for f in way.faces:
                walls[f["wall"]].append(f)
            way.own = PIECE_COST * (len(way.pieces) - 1) + way.harm
            for faces in walls.values():
                way.own += sum(self._jump(f, g) for n, f in enumerate(faces) for g in faces[n + 1:] if _touch(f, g))
            if way.cuts:
                for f in way.faces:
                    worse, nearer = self.true.worse(f)
                    way.own += SPOILED_COSTS * worse - NEARER_PAYS * nearer
        return way.own

    def _edge(self, i, way, j, other):
        """The jumps where two brushes, cut these ways, meet."""
        mine, theirs = self._faces_at(i, way, j), self._faces_at(j, other, i)
        return sum(self._jump(f, g) for f in mine for g in theirs if f["wall"] == g["wall"] and _touch(f, g))

    def _faces_at(self, i, way, j):
        """The faces of a way that touch the brush j on a wall both have."""
        if j not in way.beside:
            there = self.whole.get(j, [])
            way.beside[j] = [f for f in way.faces if any(f["wall"] == g["wall"] and _touch(f, g) for g in there)]
        return way.beside[j]

    def choose(self, only=None):
        """Pick the ways that together leave the least. only: the brushes to pick ways for, the
        rest stays; None for all."""
        movable = {i for i, ways in self.ways.items() if len(ways) > 1 and (only is None or i in only)}
        pairs = self._settle(movable)
        for i, j in pairs:
            if self._edge(i, self._way_now(i), j, self._way_now(j)) >= SEAM_BAD:
                self._loosen(i, j, movable)

    def _settle(self, movable):
        """Two brushes that meet are picked as a pair, as they have to match, pair after pair
        until nothing gets better. The pairs."""
        pairs = sorted({tuple(sorted((i, j))) for i in movable for j in self._next_to(i) & movable})
        alone = sorted(movable - {i for p in pairs for i in p})
        for _sweep in range(SWEEPS):
            better = False
            for i in alone:
                self.copies.check()
                best = self._ranked(i)[0]
                if best[2] is not self._way_now(i):
                    self.now[i] = best[2]
            for i, j in pairs:
                self.copies.check()
                left, right = self._ranked(i, {j}), self._ranked(j, {i})
                a, b = self._way_now(i), self._way_now(j)
                least = next(c for c, _n, w in left if w is a) + next(c for c, _n, w in right if w is b) + self._edge(i, a, j, b) - 0.01
                found = self._best_pair(i, left, j, right, least)
                if found:
                    self.now[i], self.now[j] = found
                    better = True
            if not better:
                break
        return pairs

    def _ranked(self, i, but=frozenset()):
        """Every way of a brush, the best first, with what it costs where the brushes beside it
        stay as they are: (cost, number, way). but: those that don't count."""
        beside = [(j, self._way_now(j)) for j in self._next_to(i) if j not in but]
        return sorted(((self._own(way) + sum(self._edge(i, way, j, other) for j, other in beside), n, way)
                       for n, way in enumerate(self.ways[i])), key=lambda w: w[:2])

    def _best_pair(self, i, left, j, right, least):
        """The two ways, of all those ranked for two brushes that meet, that cost less than
        least, and the least of all; None when there are none."""
        found = None
        for x, _n, way in left:
            if x + right[0][0] >= least:
                break
            for y, _m, other in right:
                if x + y >= least:
                    break
                cost = x + y + self._edge(i, way, j, other)
                if cost < least:
                    least, found = cost, (way, other)
        return found

    def _loosen(self, i, j, movable):
        """Where two brushes stay stuck because each is tied to its other neighbours: cut them as
        suits the two alone, let the neighbours follow, and keep that when it comes out better."""
        near = (self._next_to(i) | self._next_to(j)) & movable - {i, j}
        if not near:
            return
        zone, was = near | {i, j}, dict(self.now)
        before = self._cost(zone)
        found = self._best_pair(i, self._ranked(i, movable), j, self._ranked(j, movable), math.inf)
        if found:
            self.now[i], self.now[j] = found
            self._settle(near)
            self._settle(zone)
        if self._cost(zone) > before - 0.01:
            self.now = was

    def _cost(self, zone):
        """What some brushes cost as they are cut now, with all the lines they meet others at."""
        cost = sum(self._own(self._way_now(i)) for i in zone)
        for i, j in {tuple(sorted((i, j))) for i in zone for j in self._next_to(i)}:
            cost += self._edge(i, self._way_now(i), j, self._way_now(j))
        return cost

    # ---- checking ----
    def _groups(self, changed):
        """The changed brushes in groups that touch."""
        todo, out = set(changed), []
        while todo:
            group, edge = set(), [todo.pop()]
            while edge:
                i = edge.pop()
                group.add(i)
                near = self._next_to(i) & todo
                todo -= near
                edge += near
            out.append(group)
        return out

    def _left(self, groups, light, seams):
        """How bad the map is at each group of brushes: the seams there, and what got worse."""
        where = {i: n for n, group in enumerate(groups) for i in group}
        out = [0.0] * len(groups)
        for s in seams:
            for n in {where.get(s["a"].index), where.get(s["b"].index)} - {None}:
                out[n] += _weight(s["bad"])
        boxes = [(n, self.first[i].bounds()) for n, group in enumerate(groups) for i in group]
        for f in light.faces:
            old = self.base_keys.get(f["key"])
            if old is not None and old["px"] == f["px"]:
                continue
            n = where.get(self._owner(f))
            if n is None:                                # a face nobody cut, beside a cut: the nearest group's
                n = self._nearest(boxes, f, old or f)
            out[n] += SPOILED_COSTS * self.true.worse(f)[0]
        return out

    def _learn(self, light, changed):
        """Correct what was worked out by what a compile of the whole map shows. Now and then a
        brush does depend on the cuts beside it: a light point that lay inside a pillar, say, and
        now lies right on the cut through it, stays black. That is held against the cut, in every
        way that has it. (whether anything was new, the brushes whose cuts do such harm)."""
        walls, new = light.walls(), False
        lit, mine = {f["key"]: f for f in light.faces}, {}
        boxes, harm = [(i, self.first[i].bounds()) for i in changed], collections.Counter()
        for i in changed:
            for n, f in enumerate(self.now[i].faces):
                mine[f["key"]] = (i, n, f)
        for key, f in lit.items():
            i, n, was = mine.get(key) or (None, None, self.base_keys.get(key))
            if was is None:                              # a wall that got another shape (see _take)
                i = self._owner(f)
                cost = SPOILED_COSTS * self.true.worse(f)[0]
                if cost > 0.05:
                    harm[i if any(i == j for j, _box in boxes) else self._nearest(boxes, f, f), None] += cost
                continue
            if was["px"] == f["px"]:
                continue
            cause = self._cause(f, was, boxes, i)
            if cause is None and i is not None:          # not a cut beside it: then this is how it is
                way = self.now[i]
                way.faces[n], way.own, new = f, None, True
                way.beside.clear()
                continue
            more = SPOILED_COSTS * (self.true.worse(f)[0] - self.true.worse(was)[0])
            more += sum(self._jump(f, g) - _jump(was, g, self.index) for g in walls[f["wall"]] if g is not f and _touch(f, g))
            harm[cause or (self._nearest(boxes, f, was), None)] += more
        blamed = {i for (i, _cut), cost in harm.items() if cost > 0.05}
        for (i, cut), cost in harm.items():
            more = cost - (self.now[i].harm if cut is None else self.harm.get((i, cut), 0.0))
            if more > 0.05:
                new = True
                for way in [self.now[i]] if cut is None else [w for w in self._all_ways(i) if cut in w.cuts]:
                    way.harm, way.own = way.harm + more, None
                if cut is not None:
                    self.harm[i, cut] = cost
        return new, blamed

    @staticmethod
    def _spots_changed(f, was):
        """Where the light points of a face are that came out another way than they were, a unit
        off the wall as the compiler has them."""
        s, n, out = f["s"], f["n"], []
        for at in range(0, len(f["px"]), 3):
            if any(abs(f["px"][at + k] - was["px"][at + k]) >= SEE_STEP for k in (0, 1, 2)):
                x, y = at // 3 % s[10], at // 3 // s[10]
                out.append([s[12 + k] + x * s[15 + k] + y * s[18 + k] + n[k] for k in range(3)])
        return out

    def _cause(self, f, was, boxes, own):
        """What made light points of a face come out another way than they were: (a brush, its cut
        that goes through one of them), or (a brush that one of them lies in, None), or None when
        it is neither; own: the brush of the face, which it can't be."""
        room = max(abs(x) for x in f["s"][15:21]) / 16 + 0.2   # (the compiler moves a point that much to get it into the open)
        inside = None
        for p in self._spots_changed(f, was):
            for i, box in boxes:
                if i == own or not self._reaches(box, p, room):
                    continue
                inside = inside or (i, None)
                there = [b for b in (piece.bounds() for piece in self.now[i].pieces) if self._reaches(b, p, room)]
                for cut in sorted(self.now[i].cuts, key=repr):
                    axis, at = cut[:2]
                    if abs(p[axis] - at) <= room and any(abs(b[side][axis] - at) < 0.1 for b in there for side in (0, 1)):
                        return i, cut
        return inside

    @staticmethod
    def _reaches(box, p, room):
        """Whether a spot lies in a box, or that near to it."""
        return all(box[0][k] - room <= p[k] <= box[1][k] + room for k in range(3))

    def _nearest(self, boxes, f, was):
        """Which of some boxes, [(name, (lowest, highest))], is the nearest to where a face's
        light changed."""
        spots = self._spots_changed(f, was) or [f["lo"], f["hi"]]
        return min(boxes, key=lambda b: sum(max(b[1][0][k] - p[k], 0, p[k] - b[1][1][k]) ** 2 for p in spots for k in range(3)))[0]

    def check(self, was):
        """Compile the map with the ways chosen, whole and with all its light. Where that comes
        out no better than it was (was: the ways then), choose again knowing what the compile
        showed, and in the end put the brushes there back. Whether anything was kept."""
        for turn in itertools.count():
            changed = [i for i in self.now if self.now[i] is not (was.get(i) or self.ways[i][0])]
            if not changed:
                return False
            light = Light(self.copies(self._changes(self.now)))
            seams = find_seams(light, self.index, SEAM_LEAST)
            groups = self._groups(changed)
            then, now = self._left(groups, self.light, self.seams), self._left(groups, light, seams)
            new, blamed = self._learn(light, [i for i in self.now if self.now[i].cuts])
            bad = [group for group, a, b in zip(groups, then, now) if b > a - KEEP_GAIN]
            if not bad:
                self.light, self.seams = light, seams
                return True
            if new and turn < RETRIES:
                self.choose(set().union(*bad))
                continue
            back = set()
            for group in bad:                            # first only the cuts to blame, or the brushes that got worse
                each = [{i} for i in group]
                lost = zip(each, self._left(each, self.light, self.seams), self._left(each, light, seams))
                back |= group & blamed or set().union(*[one for one, a, b in lost if b > a]) or group
            for i in back:
                if i in was:
                    self.now[i] = was[i]
                else:
                    del self.now[i]

    def run(self, say):
        """Round after round at the seams still left, until they are gone or nothing helps."""
        self.prepare()
        idle = 0
        for turn in range(ROUNDS):
            left = sum(s["bad"] >= SEAM_BAD for s in self.seams)
            say(turn, left)
            if not left or not self.light_new_ways([s for s in self.seams if s["bad"] >= SEAM_SMALL]):
                break
            was = dict(self.now)
            self.choose()
            idle = 0 if self.check(was) else idle + 1
            if idle == 2:
                break


class _AfterCuts:
    """Copies of a map in which some brushes are cut already, for a second go: what it changes is
    told in the cut map's text and passed on as changes of the map itself. cuts: [(a brush's
    text, the text of its pieces)]."""

    def __init__(self, copies, cuts):
        self.copies, self.cuts, self.grid = copies, cuts, copies.grid
        self.check, self.fine = copies.check, copies.fine

    def _all(self, changes):
        """Changes of the cut map with the cuts it has."""
        mine, rest = [list(c) for c in self.cuts], []
        for old, new in changes:
            for c in mine:
                if old in c[1]:
                    c[1] = c[1].replace(old, new, 1)
                    break
            else:
                rest.append((old, new))
        return [tuple(c) for c in mine] + rest

    def __call__(self, changes):
        return self.copies(self._all(changes))

    def quick(self, maps, known):
        """MapCopies.quick for the cut map."""
        return self.copies.quick([self._all(changes) for changes in maps], known)


def fix_all(text, copies, say=lambda turn, left: None, may_cut=lambda brush_text: True):
    """Cut the map's brushes until the light seams are gone or no way of cutting helps.
    say(turn, seams left) tells how far it is; may_cut(a brush's text) says whether that brush
    may be cut at all.

    Returns a dict: brushes (how many the world has), before and after (the seams), pieces (the
    cut world's brushes, in order) and cuts, [{i: the brush's place in the world, old: its text,
    new: its pieces' text}]. A cut is only in it when the last compile showed that it helps."""
    job = whole = _Fixer(text, copies, may_cut)
    parts, turns = [[b] for b in whole.first], itertools.count()    # what each brush of the map is by now
    for again in range(GOES):
        if job.before:
            job.run(lambda _turn, left: say(next(turns), left))
        cut = {i: w.pieces for i, w in job.now.items() if len(w.pieces) > 1}
        number, was, parts = itertools.count(), parts, []
        for pieces in was:
            parts.append([q for p, i in zip(pieces, number) for q in cut.get(i, [p])])
        if again == GOES - 1 or not cut or not any(s["bad"] >= SEAM_BAD for s in job.seams):
            break
        # one is left: pieces can be cut further than the whole brush could at once
        cuts = [(b.text, whole.written(p)) for b, p in zip(whole.first, parts) if len(p) > 1]
        out, end = [], 0
        for b, p in zip(whole.first, parts):
            at = text.index(b.text, end)
            out += [text[end:at], whole.written(p) if len(p) > 1 else b.text]
            end = at + len(b.text)
        job = _Fixer("".join(out) + text[end:], _AfterCuts(copies, cuts),
                     lambda piece: may_cut(piece) or any(piece in new for _old, new in cuts))
    pieces = [p for some in parts for p in some]
    return dict(brushes=len(whole.first), before=whole.before, after=find_seams(job.light, WallIndex(pieces)), pieces=pieces,
                cuts=[dict(i=i, old=b.text, new=whole.written(p)) for i, (b, p) in enumerate(zip(whole.first, parts)) if len(p) > 1])


# =============================================================================
#  [08] COMPILING COPIES
# =============================================================================
class MapCopies:
    """Compiles copies of one map in a folder of the launcher's workspace, for fix_all and
    survey (see [07]): only the bsp and light steps, without the light grid and vertex light,
    which the walls' light doesn't depend on (nor on vis). comp: mohaa_map_launcher, whose comp_
    functions do the work; path: the map's copy in the workspace; options: the Compile window's
    switches ({"bsp": [...], "light": [...]}); procs: a list the running compilers are put in,
    for the launcher to stop them; stopped: a function saying whether it did."""

    def __init__(self, comp, vfs, path, text, options, procs, stopped, log):
        self.comp, self.vfs, self.procs, self.stopped, self.log = comp, vfs, procs, stopped, log
        self.exe = comp.comp_ommap_path()
        self.words, self.grid = {}, GRID
        for step, more in (("bsp", []), ("light", ["-nogrid", "-novertex"])):
            words, why = comp.comp_check_options(options.get(step))
            if why:
                raise SeamError(why)
            if "-samplesize" in words[:-1]:
                size = words[words.index("-samplesize") + 1]
                self.grid = max(1, min(GRID, int(size))) if size.isdigit() else GRID
            self.words[step] = [w for w in words if w not in more and w != "-onlyents"] + more
        self.gamedir, self.copy = comp.comp_prepare(vfs, os.path.join(os.path.dirname(path), "work"), path)
        comp.comp_prepare_ea(vfs, self.copy, log)          # the props' collision, as a compile adds it
        with open(self.copy, "r", encoding="latin-1", newline="") as f:
            self.base = f.read()
        comp.comp_texture_images(vfs, self.gamedir, comp.comp_map_shaders(self.base), log)
        self.shadows, self.places = False, {}

    def check(self):
        """Stopped when the launcher stopped the job."""
        if self.stopped():
            raise Stopped()

    def may_cut(self, brush_text):
        """Whether a brush is in the prepared copy as the map has it. One that isn't is a
        copy of a prop's collision, which a compile makes anew."""
        return brush_text in self.base

    def _step(self, step, path, more=()):
        """Run one step of the compiler on a copy; Stopped or SeamError when it doesn't end well."""
        self.check()
        said = []
        code = self.comp.comp_run_step(self.exe, step, self.gamedir, path, said.append, self.procs, self.words[step] + list(more))
        self.check()
        if code:
            for line in said[-6:]:
                self.log(line)
            raise SeamError("the compiler's %s step stopped with code %d" % (step, code))

    def _changed(self, changes):
        """The prepared map with its changes."""
        spots = []
        for old, new in changes:
            if old not in self.places:
                self.places[old] = self.base.find(old)
            at = self.places[old]
            while at >= 0 and any(at == s[0] for s in spots):        # one of several exact copies
                at = self.base.find(old, at + 1)
            if at < 0:
                raise SeamError("a brush to cut isn't in the prepared map")
            spots.append((at, at + len(old), new))
        out, end = [], 0
        for start, stop, new in sorted(spots):
            out += [self.base[end:start], new]
            end = stop
        return "".join(out + [self.base[end:]])

    def _first_step(self, changes, name, more=()):
        """Write a copy and run the compiler's first step on it; the path of the .bsp."""
        stem = "%s_%s" % (os.path.splitext(self.copy)[0], name)
        with open(stem + ".map", "w", encoding="latin-1", errors="replace", newline="") as f:
            f.write(self._changed(changes))
        self._step("bsp", stem + ".map", more)
        return stem + ".bsp"

    def __call__(self, changes, more=()):
        """The map with these changes, compiled and lit whole: the .bsp's bytes."""
        path = self._first_step(changes, "whole", more)
        if not self.shadows:
            # the pictures of fences and leaves, whose holes let light through: the same for all
            # copies, so the first compile, which runs alone, gets them for the rest
            with open(path, "rb") as f:
                used = self.comp.comp_bsp_shaders(f.read())
            self.comp.comp_alpha_shadow_images(self.vfs, self.gamedir, used, self.log)
            self.shadows = True
        self._step("light", path[:-4] + ".map", more)
        with open(path, "rb") as f:
            return f.read()

    def fine(self):
        """The map as it is with light points over FINE times as close: its .bsp's bytes, or None
        when the compiler has no room for that many. At odd places: brushes end at multiples of 4
        and 8, and a point right at the edge of one can come out black, which is the very thing
        this is to tell from a shadow."""
        size = ["-samplesize", str(max(1, self.grid // FINE - 1))]
        try:
            return self([], size)
        except SeamError as e:
            self.log("no finer light to compare with (%s)" % e)
            return None

    def _quick(self, job):
        """One changed map, (its number, its changes, the faces known): its faces, those not
        known lit in this copy."""
        number, changes, known = job
        path = self._first_step(changes, str(number))
        with open(path, "rb") as f:
            data = f.read()
        faces = read_faces(data, True, known)
        new = [f for f in faces if "px" not in f]
        if new:
            with open(path, "wb") as f:
                f.write(only_these(data, new))
            self._step("light", path[:-4] + ".map")
            with open(path, "rb") as f:
                _take_light(new, f.read())
        return faces

    def quick(self, maps, known):
        """The faces of each changed map (see [07]), several compiled side by side."""
        def one(job):
            try:
                return self._quick(job)
            except (SeamError, OSError) as e:
                self.log("copy %d: %s" % (job[0], e))
                return None
        jobs = [(n, changes, known) for n, changes in enumerate(maps)]
        side = max(1, min(AT_ONCE, (os.cpu_count() or 1) // 2))
        with concurrent.futures.ThreadPoolExecutor(side) as pool:
            out = list(pool.map(one, jobs))
        # one that failed gets a second go by itself, with all of the memory
        return [one(job) if faces is None else faces for job, faces in zip(jobs, out)]


# =============================================================================
#  [09] THE EDITOR'S REQUEST
# =============================================================================
def _rows(seams, brushes):
    """The seams as the page gets them: plain numbers, the brushes by their place in the world."""
    place = {id(b): i for i, b in enumerate(brushes)}
    return [dict(a=place[id(s["a"])], b=place[id(s["b"])], at=[round(x, 1) for x in s["at"]], n=[round(x, 4) for x in s["n"]],
                 pair=[round(x) for x in s["pair"]], jump=round(s["max"]), bad=round(s["bad"], 1)) for s in seams]


def run(fix, text, copies, own_bsp=None, say=lambda turn, left: None):
    """What the page asked for: its light seams found (fix False) or cut away (True), as a dict
    for its answer. copies: a function making the MapCopies, only called when a compile is
    needed. own_bsp: the bytes of the .bsp the map was opened from, when nothing in it has
    changed; its own light is looked at then."""
    if not fix:
        brushes, seams = survey(text, (lambda changes: own_bsp) if own_bsp else copies())
        return dict(brushes=len(brushes), seams=_rows(seams, brushes))
    maker = copies()
    got = fix_all(text, maker, say, maker.may_cut)
    return dict(brushes=got["brushes"], before=len(got["before"]), cuts=got["cuts"], pieces=len(got["pieces"]),
                seams=_rows(got["after"], got["pieces"]))


class SeamsJob:
    """The part of the Map Editor's window (edit_EditApp in mohaa_map_launcher.py) that answers
    the page's Light seams buttons."""

    def _edit_seams(self, body):
        """The page's Light seams ($world's window): find where the baked light jumps between
        two brushes, or work out the cuts that take it away (mohaa_light_seams.py, on copies
        compiled in the workspace). The page makes the cuts, so Undo takes them back."""
        try: req = json.loads(body)
        except ValueError: ML.com_swallowed(); req = None
        req = req if isinstance(req, dict) else {}
        comp = sys.modules[type(self).__module__]          # the launcher's file, with its comp_ functions
        tag, text, fix = str(req.get("tag") or "")[:1000], req.get("mapText"), req.get("fix") is True
        def tell(ok, why="", **kw):
            if why:
                self._log_line("Light seams: " + why, "ok" if ok else "err")
            self._page_js("try{MOHAA_SEAMS(%s)}catch(e){}" % json.dumps(dict(kw, ok=ok, tag=tag, why=why)))
        if getattr(self, "_compiling", False):
            tell(False, "a compile is already running (Esc stops it)"); return
        if not isinstance(text, str) or not text.strip():
            tell(False, "the page didn't send the map's text"); return
        if self._vfs is None or not self._tex_ready or not self._tmp:
            tell(False, "the paks are still loading; try again in a moment"); return
        if not comp.comp_ommap_path():
            tell(False, f"there is no ommap build for this system ({comp.comp_platform_dir()}) in bin/ommap"); return
        src, own = str(req.get("src") or ""), None
        path = os.path.join(self._tmp, "seams", "seams.map")
        try:
            if req.get("own") is True and not fix and src.lower().endswith(".bsp") and os.path.isfile(src):
                with open(src, "rb") as f: own = f.read()        # its own light, as the page draws it
            os.makedirs(os.path.dirname(path), exist_ok=True)
            ML.com_atomic_write_text(path, text, encoding="latin-1", errors="replace", newline="")
        except OSError as e:
            ML.com_swallowed(); tell(False, f"couldn't write the working copy: {e}"); return
        self._compile_running("seams")
        self._compile_undo, self._compile_stopped = [], False
        procs, vfs = [], self._vfs
        self._compile_procs = procs
        switches, stopped = self._compile_switches(dict(self._cfg.get("compile_opts") or {})), lambda: self._compile_stopped
        self._log_line("Light seams: " + ("trying cuts on copies of the map (Esc stops it)" if fix else "looking"), "ok")
        log = lambda line: line.strip() and self._log_q.put(("dim", "  " + line))
        def say(turn, left):
            log(f"round {turn + 1}: {left} left")
            self._page_requests.append(lambda: self._page_js(f"try{{MOHAA_SEAMS_AT({turn + 1},{left})}}catch(e){{}}"))
        def done(res):
            self._compile_running(None)
            stop, self._compile_stopped = self._compile_stopped, False
            tell(False, "stopped") if stop else tell(**res)
        def work_fn():
            try:
                res = dict(run(fix, text, lambda: MapCopies(comp, vfs, path, text, switches,
                                                                        procs, stopped, log), own, say), ok=True)
            except Exception as e:
                if not isinstance(e, Stopped): ML.com_swallowed()
                res = dict(ok=False, why=str(e) or type(e).__name__)
            self._page_requests.append(lambda: done(res))
        threading.Thread(target=work_fn, daemon=True).start()
