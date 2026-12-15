# How the files are organised

Files are listed here once they have been restructured to the layout standard: one section
map at the top, numbered `[NN]` banners, and each section depending only on the ones above.
The harness checks the map, the banners and this page against each other.

## How `tests/mohaa_harness.py` is organised

| Section | What it owns |
|---|---|
| [01] Constants | Paths, allowed commands, what the throwaway copy leaves out |
| [02] Guards | The audit hook (commands, deletes, network), the PATH stubs, `copy_tree` |
| [03] Sandbox and program | Builds the copy, installs the guards, imports the program's modules |
| [04] Guard self-tests | One test per guard, each tripping it on purpose |
| [05] Layout check | Maps, banners, section order, this page |
| [06] Move-only proof | `--proof` (same code, same values) and `--golden` (same pages) |
| [07] Hardening tests | Files, settings, updater, builds (`hard_`) |
| [08] Map actor tests | Simulate's actors (`actor_`) |
| [09] Map editor tests | Edit map and the compiler (`edit_`) |
| [10] SKC writer tests | Animation files (`skc_`) |
| [11] Parser fuzz | Corrupted input (`fuzz_`) |
| [12] Consistency checks | `.bat` bytes, the two `__init__`s, the privacy text |
| [13] Solver parity | The page's pose solver against Python's (`par_`) |
| [14] GUI smoke test | `--gui`: both windows on a private Xvfb with no GPU |
| [15] Runner and entry point | Run order and the final guard check |

- **Core classes:** the guard, layout and proof test classes, and the folded `hard_` / `actor_` / `edit_` / `skc_` tests.
- **Reads:** a copy of the whole program; imports the `bin/` modules from that copy.
- **Read by:** nothing.
- **Known exceptions:** the two named programs a test may start (below).

`tests/anim_solver_parity.js` is the Node half of the solver parity section. `tests/webpane_qt_demo.py` is a
demo to try the Linux pane by hand, not a test.

Every test works on a copy of the program in the system temp folder. The only part of the
real program a test starts as a process is the command-line map builder (`mohaa_map_view.py`)
and the bundled map compiler, both on temporary files.

## How `bin/mohaa_launcher.py` is organised

The whole program. The part before the colon in a title is the part of the program (and the
module it was until 1.0.319); its names carry that part's prefix (`com_`, `view_`, `mapv_`, ...).
The launcher's own names have none. The first argument picks the job: none or a model file
(Model Viewer), `--map-viewer`, `--build-model`, `--build-map`, `--bsp`, `--skc`, `--webpane`.

| Section | What it owns |
|---|---|
| [01] | COMMON: CONSTANTS |
| [02] | COMMON: INSTALL AND DATA FOLDERS |
| [03] | COMMON: LOGGING |
| [04] | COMMON: ATOMIC WRITES |
| [05] | COMMON: SETTINGS FILES |
| [06] | COMMON: WINDOW ICON |
| [07] | COMMON: PILLOW |
| [08] | COMMON: NETWORK |
| [09] | COMMON: CHILD PROCESSES |
| [10] | COMMON: TOOLTIP LINES |
| [11] | SKC WRITER: FORMAT AND CHANNEL NAMES |
| [12] | SKC WRITER: READING AND WRITING |
| [13] | SKC WRITER: BAKED-IN FEATURES |
| [14] | SKC WRITER: ROUND-TRIP CHECK |
| [15] | TEXTURES: PAK FILE SYSTEM |
| [16] | TEXTURES: SHADER PARSING |
| [17] | TEXTURES: SHADER RENDER PROPERTIES |
| [18] | TEXTURES: TIK PARSING |
| [19] | TEXTURES: TEXTURE LOADING |
| [20] | TEXTURES: TEXTURE MANIFEST |
| [21] | TEXTURES: ANIMATION CATALOG |
| [22] | BSP: FILE FORMAT |
| [23] | BSP: BSP CONTAINER |
| [24] | BSP: ENTITY TEXT |
| [25] | BSP: BRUSH GEOMETRY |
| [26] | BSP: TEXTURE PROJECTION |
| [27] | BSP: TERRAIN |
| [28] | BSP: DECOMPILER |
| [29] | BSP: LIGHTING |
| [30] | BSP: CURVED PATCHES |
| [31] | BSP: PATH FILES |
| [32] | BSP: WRITING ENTITIES BACK |
| [33] | BSP: COMMAND LINE |
| [34] | ENTITY DEFS: READING DEFINITIONS |
| [35] | ENTITY DEFS: CLASS KINDS |
| [36] | ENTITY DEFS: BUILT-IN TABLE |
| [37] | ENTITY DEFS: DEFINITION LOOKUP |
| [38] | MODEL PAGE: FILE BYTES |
| [39] | MODEL PAGE: VECTOR AND QUATERNION MATHS |
| [40] | MODEL PAGE: HELPER BONES AND REST POSE |
| [41] | MODEL PAGE: SKD AND SKB MESHES |
| [42] | MODEL PAGE: SKC ANIMATION FILES |
| [43] | MODEL PAGE: POSING AND IK |
| [44] | MODEL PAGE: TIK EFFECTS AND SETUP |
| [45] | MODEL PAGE: TIK SKELMODELS |
| [46] | MODEL PAGE: TIK ANIMATIONS |
| [47] | MODEL PAGE: OBJ EXPORT |
| [48] | MODEL PAGE: ANIMATION EDITOR PAGE |
| [49] | MODEL PAGE: ANIMATIONS AND PAYLOAD |
| [50] | MODEL PAGE: KEYS AND SHARED PAGE CODE |
| [51] | MODEL PAGE: PAGE TEMPLATE |
| [52] | MODEL PAGE: BUILD |
| [53] | MAP ACTORS: CONSTANTS |
| [54] | MAP ACTORS: LADDER CLIMB |
| [55] | MAP ACTORS: MODEL LISTS |
| [56] | MAP ACTORS: FLAGS AND ROLES |
| [57] | MAP ACTORS: CLIPS |
| [58] | MAP ACTORS: SKIN AND BASE POSE |
| [59] | MAP EFFECTS: CONSTANTS |
| [60] | MAP EFFECTS: SPRITE RESOLVER |
| [61] | MAP EFFECTS: MODEL EFFECTS |
| [62] | MAP PAGE CODE: ALL |
| [63] | MAP PAGE: CONSTANTS, LOG AND PILLOW CHECK |
| [64] | MAP PAGE: SHADERS |
| [65] | MAP PAGE: LEGEND |
| [66] | MAP PAGE: KEYBOARD SHORTCUTS |
| [67] | MAP PAGE: LEGEND PICTURES |
| [68] | MAP PAGE: IMAGES |
| [69] | MAP PAGE: PAK INDEXES |
| [70] | MAP PAGE: MAP TEXTURES |
| [71] | MAP PAGE: PAGE DATA BLOCK |
| [72] | MAP PAGE: MAP TEXT SCAN |
| [73] | MAP PAGE: PLACED MODELS |
| [74] | MAP PAGE: SKY AND CLOUDS |
| [75] | MAP PAGE: MOVING SURFACES |
| [76] | MAP PAGE: SUN FLARE |
| [77] | MAP PAGE: GAME LIGHTING |
| [78] | MAP PAGE: VISIBILITY, LIGHT GRID AND WEATHER |
| [79] | MAP PAGE: PATHS, DECALS AND LEAKS |
| [80] | MAP PAGE: LEVEL SCRIPTS |
| [81] | MAP PAGE: HTML |
| [82] | MAP PAGE: BUILD |
| [83] | MAP PAGE: COMMAND LINE |
| [84] | COMPILE: SETUP AND OMMAP |
| [85] | COMPILE: STATIC PROP COLLISION |
| [86] | COMPILE: VIS GROUPS |
| [87] | COMPILE: WORLDSPAWN KEYS |
| [88] | COMPILE: MAP PREPARATION |
| [89] | COMPILE: RUNNING OMMAP |
| [90] | COMPILE: LIGHT STEP INPUTS |
| [91] | COMPILE: FILES BESIDE THE BSP |
| [92] | COMPILE: TERRAIN STREAKS |
| [93] | COMPILE: COMPILING A MAP |
| [94] | QT PANE: MESSAGES OUT |
| [95] | QT PANE: X11 WINDOWS |
| [96] | QT PANE: PAGE BRIDGE |
| [97] | QT PANE: THE PANE |
| [98] | QT PANE: ENTRY POINT |
| [99] | LINUX PANE: CONSTANTS |
| [100] | LINUX PANE: AVAILABILITY |
| [101] | LINUX PANE: WEBVIEW2 STAND-INS |
| [102] | LINUX PANE: THE PANE |
| [103] | LAUNCHER: SETUP AND PANE SUPPORT |
| [104] | LAUNCHER: THEMES AND FONTS |
| [105] | LAUNCHER: PRIVACY NOTICE |
| [106] | LAUNCHER: PATHS AND SHARED PIECES |
| [107] | LAUNCHER: VERSION AND UPDATER |
| [108] | LAUNCHER: PLATFORM HELPERS |
| [109] | LAUNCHER: MENUS AND TOOLTIPS |
| [110] | LAUNCHER: KEYBOARD SHORTCUTS |
| [111] | LAUNCHER: MODEL VIEWER WINDOW |
| [112] | LAUNCHER: ENTRY POINT |
| [113] | MAP LAUNCHER: CONSTANTS |
| [114] | MAP LAUNCHER: KEYS AND PRIVACY TEXT |
| [115] | MAP LAUNCHER: MAP VIEWER WINDOW |
| [116] | MAP LAUNCHER: ENTRY POINT |
| [117] | MAP EDIT: CONSTANTS |
| [118] | MAP EDIT: STARTER ROOM |
| [119] | MAP EDIT: MAP TEXT CHECK |
| [120] | MAP EDIT: MAP EDITOR WINDOW |
| [121] | ANIM EDIT: CONSTANTS |
| [122] | ANIM EDIT: ANIMATION EDITOR WINDOW |
| [123] | ENTRY POINT |

- **Reads:** `ommap/`, `data/`, the three `.js` files.
- **Read by:** `mohaa_envcheck.py` starts it; `tools/bsp_compare.py` imports it.
- **Known exceptions:** `mapv_build` calls `comp_restore_leafgroups` in a later section (the map
  build and the compiler call each other).

## How `bin/mohaa_envcheck.py` is organised

Dependency checks, installs, the start menu and shortcuts for the RUN launchers.

| Section | What it owns |
|---|---|
| [01] Constants | the version, packages and their minimums, timeouts |
| [02] Output and run log | printing, the run_NAME.log file |
| [03] Installed packages | what is in the libs folder and whether it imports |
| [04] Installing | pip, and making a package current |
| [05] Embedded pane checks | whether the 3D pane can work here |
| [06] Deps command | the deps command |
| [07] Start command | starting the program and waiting for its window |
| [08] Menu | the launcher's choice of program |
| [09] Shortcuts | making shortcuts on each system |
| [10] Command line | main |

- **Core classes:** none; plain functions.
- **Reads:** `mohaa_common` (optional, may be `None`).
- **Read by:** nothing.
- **Known exceptions:** none.

## How the pose solver script is organised

The page's port of the Python solver in `mohaa_view.py`.

| Section | What it owns |
|---|---|
| [01] Basic maths | quaternions, matrices, vectors |
| [02] Helper bones | the leg helper bones |
| [03] Local transforms | each bone relative to its parent |
| [04] Leg ik | solving the legs |
| [05] World pose | bones in model space |
| [06] Solve one frame | per-animation context and one solved frame |

- **Known exceptions:** no dependency-order check (see the notes).

## How the map emitter script is organised

Runs the placed models' effects in the map page. It reads the page's globals.

| Section | What it owns |
|---|---|
| [01] Small helpers | shared by the rest |
| [02] Placement | local effect space to the map |
| [03] Instances | one placed model's effects |
| [04] Frame commands | animation frame commands |
| [05] Spawning | new particles |
| [06] Stepping | moving and ageing particles |
| [07] Which models run | choosing the models near the camera |
| [08] Frame loop | one tick |
| [09] Drawing | particles on screen |
| [10] Shader sprites | flame layers and camera-facing shader surfaces |
| [11] Page hooks | how the page calls in |
| [12] Simulate animations | the selected model's animations |
| [13] Emitters off and exploders | the Selection button and exploder fire |
| [14] Func beam | beams from origin to endpoint |

- **Known exceptions:** no dependency-order check (see the notes).

## How the model page script is organised

The main script inside `_HTML_TEMPLATE`. The styles and markup above it are one block.

| Section | What it owns |
|---|---|
| [01] Setup and model data | the side panel tab, the data, the pose maths |
| [02] Placement, morphs and deforms | entity angles, face shapes, flag flap |
| [03] Particle emitters | emitter simulation, on/off state, per-animation effects |
| [04] Animated bundles and smoke | scrolling detail passes, volumetric puffs |
| [05] Sprite drawing rules | occlusion, light glow, distance fade |
| [06] Canvas scene | the renderer used without WebGL |
| [07] Game cvars | the list and what each cvar draws |
| [08] Setsize and animation menu | the box editor, the animation catalogue |
| [09] Attachmodels | attached parts and their offsets |
| [10] Surfaces | hiding and showing surfaces |
| [11] Baked in | what a clip carries besides the body |
| [12] Attach to bone | the bone picker |
| [13] Keys and help | shortcuts and the help overlay |
| [14] WebGL renderer | the main renderer |

- **Known exceptions:** no dependency-order check (see the notes).

## How the animation editor script is organised

`ANIM_EDITOR_JS`, inlined after the pose solver.

| Section | What it owns |
|---|---|
| [01] Setup and panel | which bones can be keyed, the panel |
| [02] Selection and overlay | picking joints, the skeleton overlay |
| [03] Posing tools | what a drag does |
| [04] Writing and applying | channels and edits |
| [05] Mouse and typed values | input, reset, mirror |
| [06] Timeline | keys, in-betweens, whole-body drags |
| [07] Face, head and movement | the other tracks of a clip |
| [08] Save | building the .skc content for the launcher |
| [09] The edit itself | the edit's life |

- **Known exceptions:** no dependency-order check (see the notes).

## How the map editor script is organised

Edit map's page code. It reads the map page's globals and reassigns some of its functions.

| Section | What it owns |
|---|---|
| [01] Setup | the editor's state and hooks |
| [02] Brush entities in modify | brush entities as whole units |
| [03] Level script | editing the map's .scr |
| [04] Brushes | brush text, changes, tools and operations |
| [05] Patches and terrain | their editing and picking |
| [06] Editing in the view | draw, resize, move, clip, terrain |
| [07] Corners, edges and more | corners, textures, region, terrain blocks |
| [08] The panel | the editor's side panel |

- **Known exceptions:** no dependency-order check (see the notes).

## How the map page script is organised

The main script inside `HTML_TEMPLATE`. The styles and markup above it are one block.

| Section | What it owns |
|---|---|
| [01] Map reader and geometry | the .map reader, no page or WebGL code |
| [02] The page | page elements, theme, grid, windows |
| [03] Page data | the gzipped data block |
| [04] Shared state | state everything below uses |
| [05] Entities | anchors, boxes, markers |
| [06] WebGL | buffers and drawing groups |
| [07] Game lighting | Full Brightness off |
| [08] Camera | the camera |
| [09] Drawing | a frame: surfaces, effects, weather, light, lines |
| [10] The game's own view | r_showtris |
| [11] Normals | r_shownormals |
| [12] AI routes | ai_showroutes |
| [13] Doors | Open door |
| [14] Exploders | Run exploder |
| [15] Game cvars | what each cvar draws |
| [16] Game cvars list | the list under Display |
| [17] Picking | what is under the mouse |
| [18] Selection | the selected things |
| [19] Camera movement | flying and walking |
| [20] Mouse | mouse input |
| [21] Keyboard | key input |
| [22] Side panel | the panel and its lists |
| [23] More info card | the card for one thing |
| [24] Legend | the legend window |
| [25] Modify | new entities, AI paths, saving |
| [26] Simulate spline path | a model flying a spline path |
| [27] Simulate on a path node | actors, turrets, scripts, ladders |
| [28] Start up | loading the data and starting |

- **Known exceptions:** no dependency-order check (see the notes).

## How `tools/bsp_compare.py` is organised

Compares two .bsp files lump by lump.

| Section | What it owns |
|---|---|
| [01] Format | lump and surface type names |
| [02] Summary and compare | reading and comparing |
| [03] Command line | main |

- **Core classes:** none; plain functions.
- **Reads:** no other module.
- **Read by:** nothing; run by hand.
- **Known exceptions:** none.

## How `tools/build_ommap.py` is organised

Builds the map compiler from tools/ommap.

| Section | What it owns |
|---|---|
| [01] Paths and targets | sources, outputs, flags |
| [02] Building | compiling one target |
| [03] Command line | main |

- **Core classes:** none; plain functions.
- **Reads:** no other module.
- **Read by:** nothing; run by hand.
- **Known exceptions:** none.

## How `tools/make_class_specs.py` is organised

Generates bin/data/class_specs.json from the game's sources.

| Section | What it owns |
|---|---|
| [01] Paths and patterns | output file, tokenizer |
| [02] Reading the sources | events and classes |
| [03] Choosing keys | which keys a class takes |
| [04] Command line | main |

- **Core classes:** none; plain functions.
- **Reads:** no other module.
- **Read by:** nothing; run by hand.
- **Known exceptions:** none.

## How `tools/make_launchers.py` is organised

Writes the RUN launchers.

| Section | What it owns |
|---|---|
| [01] What goes in | programs and their files |
| [02] Windows template | the .bat text |
| [03] Unix template | the .sh text |
| [04] Writing the files | filling and writing |

- **Core classes:** none; plain functions.
- **Reads:** no other module.
- **Read by:** nothing; run by hand.
- **Known exceptions:** none.

## Notes from the restructure

- Vendored `libs*` folders are only the ones directly under `bin/`. `tools/ommap/libs` is compiler
  source the build needs (`#include "libs/pakstuff.h"`), so copies and snapshots must include it.
- A map page records its build time inside the compressed data block and the times of the files it
  was built from. `--golden` blanks the first and pins the second.
- Python's atomic writer uses a random `.<name>.*.tmp` beside the target, which any guard must allow for.
- Until the modules are merged, the path hook for `bin/` and the sibling imports (`import mohaa_common
  as MC`, and `mohaa_map_actor`'s optional `mohaa_view`) count as preamble. Moving them would change the
  order of module statements, and the merge removes them. These files open with a comment header rather
  than a docstring, because adding a docstring is a code change.
- 1.0.300 is the one restructure where `--proof` reports a change of module statement order: two literal
  tuples (`_FX_MOVING_TCMODS`, `_FX_DEFORMS`) moved into Shaders with `_moves`. Checked separately that
  nothing else moved; all 85 values matched and the golden pages are identical.
- Page code has its map and banners in `//` comments and no dependency-order check: nothing was moved,
  because `const`, `let` and top-level statements run in order, and `mohaa_map_editor.js` reassigns some
  of the map page's functions.
