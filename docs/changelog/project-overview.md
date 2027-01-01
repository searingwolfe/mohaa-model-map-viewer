# Project overview

> **1.0.319:** the Python modules became one file, `bin/mohaa_launcher.py` (`mohaa_envcheck.py` stays
> separate). **1.0.336:** that file is now two, so each stays small enough for GitHub to show:
> `bin/mohaa_model_launcher.py` (the Model Viewer and everything shared) and `bin/mohaa_map_launcher.py`
> (the Map Viewer and Map Editor, the map page and the compiler steps); `bin/mohaa_launcher.py` only
> forwards to the first. Where this page names `mohaa_<part>.py`, look in that part's sections; the part's
> names carry a prefix (`view_`, `mapv_`, `bsp_`, ...). The section maps are in [layout.md](layout.md).

MOHAA Model Viewer opens any *Medal of Honor: Allied Assault* model, including emitters,
FX scripts, explosions, animated characters, projectiles, weapons, vehicles and static
props, and shows it the way the game draws it. The goal is in-game parity, not an
approximation: behaviour is taken from the engine source
([OpenMOHAA](https://github.com/openmoh/openmohaa)) and checked frame by frame against
in-game footage. Where the two disagree, the footage wins and the notes say why.

The repository also holds the **MOHAA Map Viewer**, which opens `.bsp` and `.map` files
with the same launcher window, pak handling and embedded pane. This file covers the
Model Viewer and what both share; the Map Viewer has its own notes in
[map-viewer.md](map-viewer.md).

## Repository layout

| Path | Role |
|---|---|
| `MOH Model-Map Viewer (Windows x86-x64).bat` | Windows entry point for both programs. Uses the py launcher's default Python if it's 3.8+ with tkinter, else the newest suitable one on PATH or in the default install folders (Store aliases skipped); if there is none, asks Y/N to run the installer below. Then a menu picks the program (`bin/mohaa_envcheck.py menu`: 1 Map Viewer, 2 Model Viewer, Up / Down and Enter; exit 11 / 12, 10 to quit), skipped when a `.bsp` / `.map` / `.bak` or `.skd` / `.tik` is dropped on it. Then `mohaa_envcheck.py deps bin\libs --embed --log map|model` (Pillow and the embedded-pane packages vendored into `bin\libs`, WebView2 Runtime reported) and `mohaa_envcheck.py start`, which starts the program without a console and lets the window close once it is open; on an error it pauses once at the end. Generated with the `.sh` from one template by `tools/make_launchers.py` (see [hardening-notes.md](hardening-notes.md)). |
| `MOH Model-Map Viewer (Linux - Mac OS).sh` | Linux / macOS entry point for both programs: the same steps and the same menu, vendoring into `bin/libs-linux` (`bin/libs-mac`); reopens itself in a terminal when double-clicked in a Linux file manager. Bash 3.2 compatible (macOS). |
| `bin/mohaa_model_launcher.py`, `bin/mohaa_map_launcher.py` | Both programs, in two files (Model Viewer and shared code; Map Viewer, Map Editor and compiler steps; `bin/mohaa_launcher.py` forwards to the first): the two windows and their editor modes, the model and map page builders, the pak and texture code, the `.bsp` decompiler, the compiler's runner, the Linux pane and the shared hardening helpers. Sections and name prefixes: [layout.md](layout.md) |
| `bin/mohaa_light_seams.py` | Edit map's Light seams: finds where the baked light jumps between two brushes and tries the cuts that even it out |
| `bin/mohaa_anim_solver.js`, `bin/mohaa_map_editor.js`, `bin/mohaa_map_fx.js` | Page code put into the pages that are built |
| `bin/ommap/`, `tools/ommap/`, `tools/build_ommap.py`, `tools/bsp_compare.py` | Edit map's compiler (built from `tools/ommap`) and the `.bsp` comparison tool |
| `bin/mohaa_envcheck.py` | What the RUN files call: dependency checks and installs into the vendored libs folder (`python -m pip install --target`), verified by importing in a fresh process; the embedded-pane checks (WebView2 on Windows, PySide6 6.11.1 and `libxcb-cursor0` on Linux). |
| `bin/libs`, `bin/libs-linux`, `bin/libs-mac` | Vendored Python packages, one folder per OS. Created by the RUN files; git-ignored; never touched by updates. |
| `tests/` | Regression tests and checks to run before shipping (see [development-workflow.md](development-workflow.md)). |
| `bin/python_installer_updater.bat` | Windows setup for both viewers: installs a per-user Python suited to the Windows version and CPU, then the packages into `bin\libs`. Run by the RUN .bat on request (`/fromrun` skips its closing pause and only fills in missing packages), or on its own (refreshes them). |
| `docs/` | Privacy, security and licensing notices, `requirements.txt`, `version.txt` (read by the updater) and these notes. |
| `screenshots/` | Pictures of both viewers and their editors, in folders with their own notes; the README shows a selection. |
| `output/` | Created at runtime beside `bin/`: both programs' configs (with `.bak`) and console logs, `logs/` (rotating program logs), built pages, `previous-versions/` (files replaced by updates), and the embedded pane's WebView2 folder (`webview2/`). Git-ignored. |

## How a model gets built

1. **Paks.** The launcher merges the chosen `.pk3` files into one case-insensitive
   `Vfs` (later paks override earlier ones), then indexes shaders, shader render hints
   and `.tik` files in the background.
2. **Open.** The model is extracted to a temp workspace (`%TEMP%/mohaaview_*`). A `.tik`
   has its `$include`s expanded and is written back so the builder sees the full text; a
   matching `.map` is extracted for the `setsize` box, each skelmodel's `.lod` (its level
   of detail curve) beside it, and the animation the `.tik` names `idle` (the page sizes
   the model by its bounds). The launcher writes a texture
   manifest (`--textures=`), the emitter sprite table (`--emittertex=`) and the animation
   catalogue (`--animcat=`).
3. **Build.** `mohaa_view.py <model> --no-open [...]` runs as a subprocess and writes
   `<stem>_skd_view.html` or `<stem>_tik_view.html` (plus `<stem>.obj`). The page is
   self-contained: textures are `data:` URLs and the model is an inline `DATA` object.
4. **Show.** The launcher loads the page in its WebView2 pane with
   `#embed&theme=...&renderer=...&ang=...` in the URL (read by a boot script in `<head>`), or in the
   default browser without the hash.
5. **On demand.** The page and launcher talk over `chrome.webview.postMessage`:

   | Page sends | Launcher does |
   |---|---|
   | `mohaa-anim <id> <name>` | runs `--animbuild=`, writes `<stem>_view/a<id>.js`, calls `MOHAA_ANIM_LOAD` (or `MOHAA_ANIM_FAIL`) |
   | `mohaa-attach-models` | replies with `MOHAA_ATTACH_MODELS` (the model list for attach-to-bone) |
   | `mohaa-attach <path>` | runs `--attachbuild=`, writes `at<key>.js`, calls `MOHAA_ATTACH_LOAD` / `MOHAA_ATTACH_FAIL` |
   | `mohaa-ang <p,y,r>` | saves the placement angles to the config |
   | `mohaa-renderer <gl\|2d>` | saves the renderer choice (the page's Display > WebGL toggle) and updates View > Viewer renderer |
   | `mohaa-close` | returns the pane to the start page |

   In the other direction the launcher runs page functions: `MOHAA_*` for built sidecars,
   `setTheme`, `setViewerAngles` and `setViewerRenderer`. A page opened in a normal browser
   has no host, so these features hide themselves.

## Caching and versions

- `VIEWER_REV` (mohaa_view.py) is baked into each page as `<!--mohaa-viewer-rev:N-->`.
  `VIEWER_REV_REQUIRED` (mohaa_model_launcher.py) is the oldest rev the launcher will reuse.
  Raise both together whenever the page or its sidecars change in a way a cached copy
  must pick up. History is in [CHANGELOG.md](CHANGELOG.md).
- A cached page is also rebuilt when any of the three `.py` files is newer than it.
- Sidecar folders carry a `.rev` stamp; a mismatch with `VIEWER_REV_REQUIRED` clears the
  cached `a<id>.js` / `at<key>.js` files once.
- `VERSION` (mohaa_model_launcher.py) and `docs/version.txt` must match on each release; the
  update window shows both. The update check itself compares every file with GitHub's
  file list (Git blob SHA-1), so a pushed change reaches users without a version bump.
  Both viewers share the version and update together.

## The renderer in brief

- **Hybrid.** WebGL draws the grid and skinned mesh with a depth buffer; a 2D canvas on
  top draws particles, autosprite billboards, tag/bone nodes, labels and the setsize box.
  The launcher's View > Viewer renderer (or the page's Display > WebGL toggle) switches to
  the 2D renderer; with that selected or WebGL unavailable, `GLR` is null and
  `draw2DScene()` draws everything. Both paths are supported and need testing.
- **Particles.** Emitters are simulated on the CPU following `cg_tempmodels.cpp` /
  `cg_commands.cpp`: 10 Hz physics with interpolation, engine spawn shapes and velocity
  order, fade/scale/roll rules, `T_SWARM`, friction, collision. Volumetric smoke follows
  `cg_volumetricsmoke.cpp` (density ramp and decay, radius growth, wind, repulsion).
- **Sprites.** Sprite types follow `tr_sprite.c` (parallel, parallel_oriented, oriented,
  upright); world-space quads are drawn with perspective-correct strips and near-plane
  clipping. See [sprite-roll-rules.md](sprite-roll-rules.md).
- **Game cvars.** Display > game cvars (or `` ` ``) does some of the game's debugging cvars
  to the model: `sv_showbboxes` (its boxes, and a person's 19 hit spheres on the Bip01
  bones), `r_shownormals`, `r_uselod` (the game's level of detail by distance, per part,
  with a LOD slider and triangle counts) and the particle counts of `cg_showemitters`,
  `cg_showtempmodels` and `vss_showsources`. The build sends what they need: the vertex
  normals, each surface's collapse data and each part's LOD control (`DATA.lods`), the
  frames' radii, and what the game makes of the model as an entity (`DATA.game`: whether
  it is a character or a Sentient, where its setsize came from, its idle bounds).
  `CVAR_DEFAULTS` / `CVAR_ROWS` in the page hold the list. Everything stays inert at its
  default, so a page draws exactly as before until a cvar is set.
- **Shaders.** Resolved in Python into render hints (additive, alphaFunc, animMap,
  nextbundle + tcMod, deformVertexes autosprite/autosprite2/lightglow, distFade, spriteGen,
  spriteScale, rgbGen vertex) that the JS applies. A stage map missing from the paks is
  replaced by the shader's `qer_editorimage` or a same-named texture, with an Output note.

## Documentation layout

* `README.md` lists the features in short, with install, update, privacy and licence.
* `docs/DETAILED_FEATURES.md` holds how each feature works, its keys and limits; a new or changed
  feature is described there in full and in the README in a line or two.
* `docs/changelog/` holds the project notes (this folder).

## Current state

- Version 1.0.395 (the last number counts delivered changes), with both viewers and the Map Editor (Edit map: brushes, patches,
  terrain, Modify, the level script, Compile with the built-in compiler ommap) and
  SIMULATE's ladder climb and ai_ actor poses. `VIEWER_REV` 84; the Map Viewer's `MAP_VIEWER_REV` 160 and
  `INDEX_VERSION` 12. 1.0.010 added the Map Editor and the compiler; 1.0.011 adds the
  ladder climb and the editor's trim, draw-plane and angle tools; 1.0.012 the editor's
  Align, Clip and Texture rework, static props in Save as .bsp, the model viewer's padded
  bone names, wheel spin and beam shaders, and .bsp lumps in the header's order so maps load
  from a .pk3; 1.0.013 water and shorelines as in game, the level script's start (hidden
  entities, fog), Draw brush's new shapes, the .map light preview and the Model Viewer's
  Baked in list; 1.0.223 the Animation Editor's whole-body
  drags, face and movement keys, many more Map Editor brush shapes and terrain tools, AI routes
  worked out on request, and terrain streaks shown (and fixed) as the game draws them, and
  a question before Esc closes a file; 1.0.224 closes the thin gaps the compiler left between
  terrain patches and keeps new terrain within a .bsp cell's height; 1.0.224 also adds the
  program's logo (window icons and the shortcut helpers) for the first official release (see the
  changelog).
  1.0.395 has Light seams' Fix all leave next to nothing: it works out which cuts can give both sides the same light;
  1.0.394 has Clip show a horizontal slice while Ctrl alone is held, as Alt shows a vertical one;
  1.0.393 says in Clip's help what each held key shows before any click, and its slices also show
  on a floor, the top of a crate and a side seen at a low angle;
  1.0.392 finds the places where baked light jumps between two brushes of a flat wall and cuts the
  brushes so it doesn't (Light seams in $world's window), and has Light detail in the Compile window;
  1.0.391 has Same error for brushes and entities too, on the info card as well, and Select all
  brushes for several entities at once;
  1.0.390 no longer bakes a dark strip on a wall beside a detail pillar or beam;
  1.0.389 compiles floor brushes a hair apart without a hole, and draws brush entities turned by
  their "angles" as the game does;
  1.0.388 counts a new change made after a save and an Undo as unsaved;
  1.0.387 adds cubical draw, which makes a shape as tall as it is wide and deep in one drag;
  1.0.386 gives Draw brush's shapes the settings they were missing, which also change the shape just
  made;
  1.0.385 compiles a map that is one small room;
  1.0.384 makes water (and slime and lava) out of a brush with one pick in Surface content;
  1.0.383 gives each of Clip's held keys its own line in the help under the tools;
  1.0.382 adds the Texture tool's Seamless button, which runs one texture on over the selected
  faces that touch;
  1.0.381 draws the Grid twice as far out;
  1.0.380 keeps every brush face's texture where the .map shows it through a compile, a decompile
  and the editor's own writing (decimals no longer cut off, 45 degree sides no longer turned);
  1.0.379 has Backspace, Hide's Undo and Redo, Show all and the squares in Modify and Find work
  alike on entities changed or added in Modify;
  1.0.378 has the eyedropper take a brush face's surface content and flags with its texture, and
  Ctrl+click lay them on the whole brush;
  1.0.377 turns Brush errors into Map errors, which tags what is wrong in the entities Modify can
  change too: duplicates and stacked ones, brush entities and new ones included, missing models,
  unknown classes, triggers with no size, crates with no origin and more;
  1.0.376 adds Select all beside Origin at its middle, a row in Class specs for the point a
  crate, barrel, script_object or rotating door turns about, and what each value of a key like
  debristype or spawnflags does in its tooltip;
  1.0.375 gives a brush entity the Map Editor makes an "origin" at its middle, as EA's maps
  give every one, so a new crate wiggles when shot instead of swinging about the world's 0 0 0,
  and Class specs gives one to those that have none;
  1.0.374 puts Same faces, mirror and (with Slide on) lock slide on one row of the Texture
  tool, the lock keeping a slide left-right or up-down;
  1.0.373 lets go of an entity in Modify when a plain click selects something else, an
  entity changed in Modify included;
  1.0.372 has the Texture tool's Mirror buttons, which mirror a face's texture about its middle;
  1.0.371 turns a brush entity (a func_crate, say) back into the world's brushes, with Classname
  worldspawn or Move into the world, the entity deleted as Modify deletes one;
  1.0.370 has the file boxes start in the nearest folder still there when the one remembered was deleted,
  instead of making it again; 1.0.369 has Brush errors tag stacked entities (two of one class and model on the same spot, the one on top hiding the other) and keeps a Copy still following the mouse out of saves, compiles and the recovery file; 1.0.368 has Brush errors tag only same-plane faces that can be seen to flicker (not a crate's board under its own slats, a bottom just over the floor, or a strip under a unit wide); 1.0.367 adds a 32-bit Windows build of the compiler (bin/ommap/windows-x86) and asks Windows whether it is 32-bit or 64-bit to pick the build, noting the one used at the top of each compile's log; 1.0.366 rebuilds the open map when it is opened again, tags faces of brushes that flicker on one plane (Brush errors), mirrors a whole selection together (Modify has mirror x y z too), lets Resize land flush on what is beside it with Grid off, and adds quick texture clicks up into one change; 1.0.365 has Save your map list the steps when memory runs out (save, open the saved map, carry on); 1.0.364 asks to save the map as a .map (Save your map) when the 3D view is running out of memory, once unsaved work has been restored, and when no recovery copy can be kept; 1.0.363 ends the "Out of Memory" stop after many edits on a big map (each edit had kept the whole map text of its time in memory), opens the view again by itself if its process ever ends, and never replaces a good recovery copy with a smaller one; 1.0.362 has an entity's info card and the Selection panel follow Modify's changes as they are made; 1.0.361 lets Modify take a .bsp's static props with Edit map off too (Alt+E works on them straight away) and puts Edit parameters on an entity card's .map source line; 1.0.360 has Brush errors say which faces of a same-shape brush differ and how (texture, contents, surface flags); 1.0.359 makes a new texture decide what a face stops (a decompiled clip's solid and playerclip go, detail stays) and lets an invisible clip given another keep its material, so a helmet's metalclip becomes a walk-through metal clip with one Apply; 1.0.358 shows only the level script's spawns in threads that run (a call commented out takes them away), reads labels that start with digits, keeps alphashadow brushes solid for AI routes as the compiler does, gives New brushes and New entities keys (Alt+B, Alt+N) and packs the Show buttons into fewer lines; 1.0.357 adds Edit map's Surface flags (a brush's material, no marks, slick, no fall damage) and an "In the game" section on a brush's info card (what it stops once compiled); 1.0.356 adds Show's Brush errors (a tag over brushes that are in the map twice, linked from their info cards) and lets a static prop's collision brush be retextured (a walk-through clip stays in place of the paks' own when the map compiles); 1.0.355 adds Edit map's Merge (touching or overlapping brushes made one), asks before Rebuild throws away unsaved changes, and makes Same kind match a script_model's model; 1.0.354 keeps an exploder's $exploderfire quiet until the exploder goes off and draws mesh sparks as thin streaks along their way; 1.0.353 adds Alt+Shift (across at the height where it started) to moving and placing; 1.0.352 reworks the README (working contents links, a requirements table, feature tables); 1.0.351 makes the Map Viewer's U take only the tilt off the camera (Alt+U levels it all); 1.0.350 gives Modify's Add, Move and Copy and the Editor's Move and Copy one set of held keys (Shift up and down, Ctrl along the normal, Alt same height, Ctrl+Shift one axis, Ctrl+Alt stack), followed live, and drops Alt+drag / Alt+click copies; 1.0.349 has Esc stop a compile, a Recompute vis or the AI paths being worked out, greys out Compile... until its window closes, keeps Selection and Simulate at the top with Edit map on, draws a held copy only under the cursor, and keeps saved .map files from looking like the program's own decompiles; 1.0.348 keeps the cursor read-out in sight while a note shows and has an open Edit parameters follow the selection; 1.0.347 lets Trim stretch a selected wire or pipe patch again (its button was greyed out unless a brush was selected); 1.0.346 makes the leak trail point out a missing floor, sky or outer wall instead of one spot; 1.0.345 colours the help's keys; 1.0.344 lights up Resize's hovered corners and face; 1.0.343 gives Modify's Move the Editor Move keys, Resize corner / edge stretch and remove, and texture lock for turns; 1.0.342 stops the grid size snapping anything while Grid is off; 1.0.341 makes Cut intersects follow the selection order (the brush selected first cuts the others); 1.0.340 lets Clip cut brushes with shallow creases (Make material clips') and adds Alt+click one-click cuts; 1.0.339 adds Clip's Cut intersects (overlapping brushes cut apart, keeping their outside) and dims the tool cursors' pictures; 1.0.338 shows an entity being placed or moved as its model under the cursor, prints Trim origin's moves, refuses Move's Trim with an entity selected and gives each editor tool its own cursor; 1.0.337 gives Show's Origin and Point ents buttons their own keys (Alt+O, Alt+P); 1.0.336 splits the program file in two so GitHub can show it; 1.0.335 says when a compile has begun; 1.0.334 shows progress while a map's models load; 1.0.333 lets Modify's Copy take an entity the level script spawns (the copy is a new entity of the map, as if Add placed it); 1.0.332 fixes Delete and Move into for brush entities made with New (an origin-only script_object leaves the view when deleted; Move into starts on the entity that can't give its brushes away); 1.0.331 makes Make material clips cover the whole model at every accuracy (no part is left out to stay under the count; the radar dish stays filled), keeps brushes from bulging past the mesh, keeps window frames covered and lined windows full size; 1.0.330 makes Make material clips follow a mesh more closely at every accuracy (plates with gaps, window liners, hollow shells cut sheet by sheet); 1.0.329 adds Select all brushes (info card button and Ctrl+click) for brush entities; 1.0.328 adds the accuracy and material drop-downs to Make material clips and keeps window panes and openings free of other brushes; 1.0.327 keeps openings open in Make material clips (shield windows, gaps) and keeps glass panes as their own brushes, and makes sandbags dirt; 1.0.326 makes metal the default material of Make material clips; 1.0.325 tidies Make material clips (no spikes where thin plates meet, small notches keep their own brush) and renames the polygon prism / cylinder shape; 1.0.324 adds the Draw brush "freehand shape" (draw or trace any outline); 1.0.323 makes "Make material clips" shape a convex brush on each part of a model, for script and static models too; 1.0.322 stops a Pillow deprecation warning while a map builds; 1.0.321 makes the test harness pass on Windows; 1.0.320 adds Alt edge and corner shaping for terrain, fits terrain to a selected brush, keeps simulated script objects posed through map edits, and merges the program's Python modules into one file; 1.0.291 makes Entity's New button work and show for world brushes; 1.0.290 adds Entity's New button (the selected brushes become a new script_object); 1.0.289 leaves a model in the pose of its animation when it is deselected; 1.0.288 lets Rotate and Slide move every selected face together; 1.0.287 lays the Dropper's tiling lined up with where it was taken; 1.0.286 makes the Texture tool's Dropper, Rotate and Slide exclusive; 1.0.285 lets an MG42's gunner pass what is hidden or deleted; 1.0.284 stops an MG42's gunner at script-spawned models too; 1.0.283 stops an MG42's gunner at solid model entities too; 1.0.282 draws an MG42's gunner without an aim target and tidies the turret buttons; 1.0.281 starts an MG42 at global/mg42_active.scr's turnspeed, pitchcaps and maxyawoffset; 1.0.280 aims a vehicle turret from its pitch bone and leaves the caps to guns with gunners; 1.0.279 makes turrets added in Modify simulatable too; 1.0.278 adds Simulate for turret guns (aim target, caps, an MG42's gunner); 1.0.277 gives a model with a real skeleton and tag effects (the 88mm flak) the animation player, not the effect player; 1.0.276 adds Simulate for script objects (rotateyup, moveup and the rest about their origin brush); 1.0.275 adds Simulate's animation player for script models, static weapons and props; 1.0.274 stops Resize refusing corner and edge drags that were valid ("that doesn't make a solid"); 1.0.273 lets Ctrl drag an edge either way square to it; 1.0.272 changes Resize's Shift to run along an edge and adds Ctrl+Shift (a whole face, every edge together) and Ctrl on a face (it and the opposite face); 1.0.271 adds Radial draw to Draw brush and moves in entity to its own line; 1.0.270 adds Alt to split an edge in Resize; 1.0.269 fixes "that would turn the brush inside out" on a reshaped brush that keeps two faces on one wall; 1.0.268 puts Draw any axis and Match dimensions on their own line, gives box, prism and pyramid flat-top and pedestal settings, and adds Ctrl (forward and backward) and size-aware crosses to Resize's corner and edge drags; 1.0.267 lets a shape have any number of sides from 3 to 16; 1.0.266 makes the material clips turned boxes that follow the model's parts (a cannon is a barrel box and a body box); 1.0.265 shows Make material clips for new entities and only with Edit map on; 1.0.264 adds Make material clips; 1.0.263 turns the placing box with its angles too; 1.0.262 turns a Modify entity's selection box with its angles; 1.0.261 shows a selected brush's yellow lines when the map has no new brush and keeps outlines from showing through walls at a distance; 1.0.260 darkens the purple outlines; 1.0.259 removes the Editor's Align button and puts the yellow cut lines back exactly on the outline; 1.0.258 redraws a selection's outline so its colours never mix and cyan marks only the stretch shared with another edge; 1.0.257 starts Align on and draws a selected brush's hidden part like an outline being placed; 1.0.256 keeps a selected terrain block's own triangles from showing purple; 1.0.255 fixes Align's label, purple outlines, the All patches button and the brush list; 1.0.254 makes Align live in Resize too; 1.0.253 adds Editor's Align on button (edges that lie on another brush's edge outlined in cyan); 1.0.252 outlines every edge of a selected brush, including those of its hidden (nodraw) faces; 1.0.251 lists an entity's other brushes on a brush's More info card and brings the brush card back when Edit map goes on again; 1.0.250 draws func_beam entities and adds their keys to Editor; 1.0.249 reads the level scripts more faithfully (a gun's later destroyed model is no longer its start, angles_toforward and kin work); 1.0.248 adds Rotate and Slide (free texture drags) to Texture and makes Save .map's re-open rebuild the map; 1.0.247 snaps a resized face onto the grid first; 1.0.246 animates shader fire (fire.tik, also when added in Modify); 1.0.245 runs the emitters in the Map Viewer (waterfalls, sparks and fire play where the map places them, Selection > Emitters off, Simulate plays an effect's animations, hide gem); 1.0.244 keeps the viewer open on Clear unsaved geometry; 1.0.243 lists the selected brushes' and a copy's keys in the grey help; 1.0.242 draws a placed outline purple inside the ground with a yellow line where it cuts it; 1.0.241 makes Move snap the low corner to the grid; 1.0.240 hides Draw brush's help while Match dimensions waits; 1.0.239 adds Shift, Ctrl and Alt to Match dimensions; 1.0.238 puts the editor's grey instructions in bullet lines; 1.0.237 adds Draw brush's Shift, Ctrl and Alt clicks; 1.0.236 adds Draw brush's Match dimensions button; 1.0.234 adds Modify's list of every class and model in the paks, the texture browser's folders and pictures, and the Texture and Terrain multi-select clicks; 1.0.229 makes Join edges work on terrain and draws too-tall terrain as it compiles; 1.0.227 keeps a copy of brushes level with Ctrl or stacks it with Ctrl+Alt, says to turn Edit map on when Delete is pressed on a brush, opens the Windows
  shortcut in a normal window and stops the updater offering the other system's files. 1.0.001 was the hardening pass (see
  [hardening-notes.md](hardening-notes.md)); 1.0.002 makes Modify's list and undo cheap
  with many entities; 1.0.003 adds Simulate on path nodes (a human with a weapon who
  plays a node's animation and runs or walks the AI's routes, opening doors), deleting the
  map's own entities and a spawnflags list in Modify, and Same spawnflags / Same error
  (see the changelog).
- Windows is the main platform (embedded pane); macOS and Linux run the launchers through
  their `.sh` files and open pages in the browser.

## Known issues and open work

- **WebGL is new in practice.** Until rev 66 the WebGL renderer never ran in a WebGL2
  browser (its shaders didn't compile there), so every page drew with the 2D renderer.
  WebGL now matches 2D on synthetic test models (culling, texture orientation, shading),
  but real models have only been checked in 2D. If something differs, compare with
  View > Viewer renderer > 2D canvas.
- **No map data.** Map-placed effects' placement rotation and light grid aren't available,
  so the corona orbit is synthetic (off by default) and volumetric smoke lighting is
  fixed at the engine-neutral 1.0.
- **Bone names ending in a space.** Fifteen models have a bone whose name ends in a space
  (the garands' `m1garand `, the Opel truck's and sdkfz's tags, the colt clip, the hidden
  cabinets' doors, the German shepherd's weapon tags, one of the player's helpers). The
  builder trims names, so the animation's channel (`m1garand  rot`, with both spaces)
  never reaches the bone and it keeps no rotation: the garand stands upright instead of
  lying along X as in game, so its `sv_showbboxes` boxes (which are right) cross it. The
  engine takes a bone's channels from the names stored with the bone in the `.skd`
  (`ofsChannelNames`, registered by `LoadBoneFromBuffer2`, tiki_skel.cpp); matching
  through those, instead of trimming, would fix it. Trimming the channel names instead
  would merge `opel_opening.skd`'s two bones `exhaust ` and `exhaust  `.
- **Idea:** fold the Setsizes toggle and its edit pencil into one Display control.
