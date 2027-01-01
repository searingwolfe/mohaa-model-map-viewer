# MOH:AA Model Viewer & Map Viewer

A free, open-source toolkit for modding, mapping or simply exploring
*Medal of Honor: Allied Assault* (2002).

The game keeps its maps, models and textures packed inside `.pk3` files. These tools open
them and show them the way the game does, so you can walk through a level, watch a soldier
play his animations, look up the names and values your scripts need, and make changes of
your own.

It's one download holding two viewers, each with a built-in editor. Both read the game's own
`.pk3` files, share one Python setup and launcher style, and build self-contained HTML pages
that open in the launcher's embedded 3D pane or in any browser.

* **MOHAA Model Viewer** opens any `.skd` / `.tik` with its animations, tags, shaders and
  live particle effects, aiming at exact in-game parity: the running asset that LightRay3D
  and Milkshape 3D can't show.
* **MOHAA Map Viewer**, the `.bsp` viewer, opens any compiled `.bsp`, turns it back into
  `.map` source and shows the whole map textured and lit like the game, or opens a `.map`
  (or MOHRadiant's `.bak` backup) directly: a modern stand-in for MOHRadiant.

<img src="screenshots/model-viewer/model_character.jpg" alt="Model Viewer: a soldier mid-animation with its tags and bones" width="49%"> <img src="screenshots/map-viewer/look-and-lighting/map_ingame.jpg" alt="Map Viewer: Omaha Beach in the In-game look" width="49%">

New here? [Install it](#how-to-install--uninstall), then follow
[Getting Started](#getting-started). No game files are included, so you need your own copy
of the game.

This page lists what the programs do. How each feature works, with its keys, limits and the
reasoning behind it, is in [`docs/DETAILED_FEATURES.md`](docs/DETAILED_FEATURES.md).

# Table of Contents

* [How To Install / Uninstall](#how-to-install--uninstall):
  [Windows](#windows) · [macOS and Linux](#macos-and-linux) ·
  [Shortcut with the logo](#shortcut-with-the-logo-optional) · [Uninstall](#uninstall)
* [Getting Started](#getting-started)
* [MOHAA .tik Model Viewer](#mohaa-tik-model-viewer): [features](#model-viewer-features) ·
  [screenshots](#model-viewer-screenshots)
* [MOHAA .bsp Map Viewer](#mohaa-bsp-map-viewer): [features](#map-viewer-features) ·
  [screenshots](#map-viewer-screenshots)
* [Edit animations (in the Model Viewer)](#edit-animations-in-the-model-viewer)
* [Edit map (in the Map Viewer)](#edit-map-in-the-map-viewer)
* [Updating](#updating)
* [Where Your Files Go](#where-your-files-go)
* [Privacy & Security](#privacy--security)
* [Licence & Legal](#licence--legal)
* [For Developers](#for-developers)
* [Contact & Credits](#contact--credits)

# How To Install / Uninstall

**Requirements** (the same for both viewers):

| What | Needed for | Required? |
|---|---|---|
| **Python 3.8 or newer** (3.11+ recommended) with `tkinter` | running the programs | required |
| **Pillow 10.3 or newer** | textures: MOHAA's are `.tga` files, which nothing else decodes | required |
| Your own copy of the game (and/or the SH and BT expansions) | its `.pk3` files | required |
| `pythonnet`, `pywebview 4.4.1`, `tkwebview2` and the Microsoft Edge WebView2 Runtime | the embedded 3D pane on Windows 8.1 and newer (the Runtime ships with Windows 10 and 11) | optional |
| `PySide6-Essentials 6.11.1`, `PySide6-Addons 6.11.1` and the system library `libxcb-cursor0` | the embedded 3D pane on Linux: about 650 MB, glibc 2.34+, Python 3.10 to 3.14, X11, or Wayland with XWayland (KDE Plasma and GNOME have it) | optional |
| A browser with WebGL 2 | pages without the embedded pane: the Map Viewer needs it, the Model Viewer falls back to a 2D renderer | without the pane |

* Pillow 10.3 is also why Python 3.8 is the minimum.
* Without the embedded pane, pages open in your browser by themselves.
* You don't install the packages yourself. The RUN files (`.bat` on Windows, `.sh` on Linux and
  macOS) check for all of them and install what's missing **into the program's own `bin`
  folder** (`bin\libs`, `bin/libs-linux` or `bin/libs-mac`), never into Python itself. Nothing
  else on your PC changes, and the program keeps working when other software updates Python's
  packages.
* To install them by hand, [`docs/requirements.txt`](docs/requirements.txt) has the same list
  in the format `python -m pip install -r` reads.

## Windows

* Download a Windows zip from the latest
[release](https://github.com/searingwolfe/mohaa-model-map-viewer/releases/latest): the 64-bit one, or
the 32-bit one for 32-bit Windows (Settings > System > About says which you have). Linux and macOS
have their own zip there. Or click the green `<> Code` button and choose `Download ZIP` for the newest
files. <br>
Extract the folder anywhere on your PC.

* Start any of the programs with **`MOH Model-Map Viewer (Windows x86-x64).bat`**. A menu asks which one:
  press **1** for the **Map Viewer** (`.bsp` / `.map` / `.bak`) or **2** for the **Model
  Viewer** (`.skd` / `.tik`), or move with Up / Down
  and press Enter or Space (the Map Viewer is selected at first); Q or Esc quits. Drag a file onto the `.bat` to skip the menu and
  open it straight away in the program for its kind.

  Before opening the program, it:
  1. looks for **Python 3.8 or newer with tkinter**. If there isn't one, it asks whether
     to install it now: **Y** runs `bin\python_installer_updater.bat` (below), **N** stops
     so you can install Python yourself from
     [python.org](https://www.python.org/downloads/) (tick "tcl/tk" in the installer);
  2. shows the menu (unless a file was dropped on it);
  3. installs **Pillow** into `bin\libs` if it's missing or older than 10.3 (required for
     textures), and checks that it really loads;
  4. installs the **embedded 3D pane** packages into `bin\libs` if they're missing
     (optional; on Windows 8.1 and newer);
  5. tells you if the Microsoft Edge WebView2 Runtime is missing, in which case pages
     open in your browser.

  The `.bat` window then starts the program:

  * It closes by itself as soon as the program's window is open.
  * Everything it printed (the Python it found, the package checks, pip's output) is saved in
    `output\logs\run_map.log` / `run_model.log` and shown at the top of the program's Output
    pane.
  * If the program can't start, the window stays open, shows what went wrong and waits for a key
    press. The full record is in `output\logs\`.
  * The Output pane also says each time the program saves a file ("saved <path>").

* **`bin\python_installer_updater.bat`** installs a Python that suits your Windows
version and CPU (Windows 7 → 3.8, Windows 8/8.1 → 3.11, Windows 10/11 → latest) for
your user account only, so it normally needs no administrator rights. It verifies the
installer's Authenticode signature before running it, then installs the packages into
`bin\libs`. The RUN `.bat` offers to run it for you, and you can also run it on its
own to refresh the packages to their newest versions. <br>
It deliberately **does not modify your `PATH`**: Python's own installer handles that,
and hand-editing the registry `PATH` is how environments often get broken.

* If Windows blocks a `.bat` (SmartScreen or Smart App Control): <br>
Right-click the `.bat` file → Properties → General tab → Security: [✓] Unblock → OK.

## macOS and Linux

Do these once, before the first start. Run the commands from a terminal opened in the
program's folder (the one holding the `.sh` file).

**1. Python's Tk toolkit** (often a separate package):

```sh
sudo apt install python3-tk python3-pip   # Debian / Ubuntu / Kubuntu / Mint
sudo dnf install python3-tkinter          # Fedora / RHEL
sudo pacman -S tk                         # Arch
brew install python-tk                    # macOS (or use the python.org installer, which bundles Tk)
```

**2. Linux only: the library the embedded 3D pane needs.** pip can't install it, so
without it the pane can't start and pages open in your browser instead (the RUN file
warns when it's missing):

```sh
sudo apt install libxcb-cursor0           # Debian / Ubuntu / Kubuntu / Mint
sudo dnf install xcb-util-cursor          # Fedora / RHEL
sudo pacman -S xcb-util-cursor            # Arch
```

**3. Make the RUN file executable.** A downloaded zip doesn't keep the permission, and
the file won't start without it:

```sh
chmod +x "MOH Model-Map Viewer (Linux - Mac OS).sh"
```

Then start either program with **`MOH Model-Map Viewer (Linux - Mac OS).sh`**, from a terminal
(Konsole, GNOME Terminal, macOS Terminal ...) or a Linux file manager. It opens a terminal for
itself if it has none. The same menu asks which one: **1** Map Viewer, **2** Model Viewer, or Up /
Down and Enter (or Space). Give it a file to skip the menu:

```sh
./"MOH Model-Map Viewer (Linux - Mac OS).sh"                     # the menu
./"MOH Model-Map Viewer (Linux - Mac OS).sh" maps/obj_team2.bsp  # straight into the Map Viewer
./"MOH Model-Map Viewer (Linux - Mac OS).sh" models/dog.tik      # straight into the Model Viewer
```

Once a viewer is open, carry on with [Getting Started](#getting-started).

Like the `.bat`, it finds Python 3.8+ with tkinter and installs Pillow into
`bin/libs-linux` (`bin/libs-mac` on macOS) with `python -m pip install --target`. That
works on distributions that refuse system-wide `pip` installs (Ubuntu and Kubuntu 23.04
and newer), and it avoids Ubuntu 24.04's packaged Pillow 10.2, which is below the 10.3
security floor. If the `.sh` file won't start, check step 3 above. On macOS, Finder opens a double-clicked
`.sh` in a text editor, so start it from Terminal.

On Linux it also installs the **embedded 3D pane** (Qt WebEngine, PySide6 6.11.1) into
`bin/libs-linux` (about 650 MB, downloaded once). It also needs the system library from
step 2 above.

The pane runs in its own process, inside the program's window. On Wayland (Kubuntu's
default) both the program and the pane use XWayland. If the pane can't start, the Output
pane says why and the page opens in your default browser instead. If the pane stays
blank, start the program with `QT_QUICK_BACKEND=software` set, which draws the pane
without the GPU. On macOS there is no embedded pane: pages open in your default browser,
with the same viewer and the same output.

## Shortcut with the logo (optional)

The `.bat` and `.sh` files can't carry an icon themselves, so a small helper makes a shortcut
that does. Run it once after the first start (Python is set up by then):

* **Windows:** `Create Shortcut (Windows).bat` makes `MOH Model-Map Viewer.lnk` in the program
  folder and on your Desktop. Pin it to the taskbar or Start menu if you like.
* **Linux:** `Create Shortcut (Linux - Mac OS).sh` makes `MOH Model-Map Viewer.desktop` in the
  program folder, on your Desktop and in your applications menu.
* **macOS:** the same `.sh` makes `MOH Model-Map Viewer.app` in the program folder; drag it to
  the Dock. Don't move the `.app` out of the program folder.

The logos themselves are in `assets/logos`, and both viewers' windows use them.

## Uninstall

1. Close both programs. Each deletes its temporary workspace as it closes.
   * If a crash left any behind, **File → Clear %temp% files** removes them.
2. Delete the program folder. Everything the programs keep is inside it:
   * settings, logs and pages in `output/` (see [Where Your Files Go](#where-your-files-go));
   * the Python packages in `bin/libs*`.

Python itself stays installed. Remove it from Windows Settings → Apps if nothing else needs it.

# Getting Started

## 1. Start a viewer

Run the file for your system and pick **1** (Map Viewer) or **2** (Model Viewer):

* **Windows:** `MOH Model-Map Viewer (Windows x86-x64).bat`
* **Linux / macOS:** `MOH Model-Map Viewer (Linux - Mac OS).sh`

The first start takes longer, while missing packages are installed.

## 2. Add the game's `.pk3` files

* Choose **File → Add .pk3 pak(s)...** (`Ctrl+O`).
* Go to your game's `main` folder and select **all** the `.pk3` files, `Pak0.pk3` and up.
  Models, maps, scripts and textures are spread across them.
* For the expansions, add the paks in `mainta` (Spearhead) or `maintt` (Breakthrough) too.
  Mod paks work the same way, and later paks override earlier ones.

You only do this once. The list is remembered and shared by both viewers.

## 3. Open your first map

* In the Map Viewer, open `maps` → `dm` in the file tree and double-click `mohdm1.bsp`.
* Drag to look around and fly with `W` `A` `S` `D`, `Space` (up) and `C` (down). `Shift`
  moves faster.
* Click a wall, door or model to see what it is, and double-click to fly to it.
* `R` takes you back to the player start.

## 4. Open your first model

* In the Model Viewer, open `models` → `human` in the file tree and double-click
  `allied_pilot.tik`.
* Pick an animation from the list to watch it play. `P` plays and pauses.
* Drag to circle the model and use the mouse wheel to zoom. `V` switches to the Free-look
  camera, to fly around it, and back.

## 5. Next steps

* Press `H` in a viewer, or `F1` in the launcher, for every keyboard shortcut.
* **File → Open File...** opens a loose `.bsp`, `.map`, `.skd` or `.tik` from your disk.
* To change things, see [Edit map](#edit-map-in-the-map-viewer) and
  [Edit animations](#edit-animations-in-the-model-viewer).
* For how every feature works, see the [detailed features](docs/DETAILED_FEATURES.md).

# MOHAA .tik Model Viewer

A browser-based 3D asset viewer aiming at exact in-game visual parity across every asset
type the engine ships: skeletal models, animations, vehicles, weapons, projectiles,
static props, and the particle emitters and FX effects that existing tools do not handle.

Start it with **`MOH Model-Map Viewer (Windows x86-x64).bat`** and press **2** (or drag a `.skd` /
`.tik` onto it), load your `.pk3` archives, browse the model tree, and open any `.skd` or `.tik`
in a self-contained HTML viewer with animation playback, tag display, texture resolution
through the shader chain, and live particle effects.

## Why the Model Viewer exists

Plenty of tools open MOHAA's static geometry: vehicles, weapons and props load fine in
LightRay3D or Milkshape 3D. None of them show you a *running* asset: the particle
emitters, the FX scripts, the explosions, a skeletal model actually playing its animation
with its effects firing on the right frames. This viewer does, rebuilding each effect from
the `.tik` / `.shader` commands the way the engine would, so what you see on screen is
what the game draws.

## Model Viewer features

**Loading & browsing**

| Feature | What it does |
|---|---|
| **Paks and models** | Open `.pk3` archives and browse the `models/` tree, or drag a `.skd` / `.tik` onto the launcher. |
| **Remembered setup** | Paks and preferences are kept, with recent files, tree search (`Ctrl+F`) and batch builds. |
| **Right-click a file** | Opens it in your text editor or legacy model viewer. |
| **`.obj` export** | Every built model is also saved as a Wavefront `.obj`. |
| **Esc** | Asks before closing a model. |

**Rendering & animation**

| Feature | What it does |
|---|---|
| **Skeletal models** | `.skd` / `.skb`, with textures resolved through the full `.shader` chain. |
| **Animation playback** | `.skc` / `.tik`: play, loop, reset, per-frame scrub and speed. |
| **Animation browser** | Follows the model's own `$include` structure, so every animation it can play is reachable. |
| **Effects** | Particle emitters, FX scripts and explosions, rebuilt from the effect commands and fired on their real frames. |
| **Baked in** | Adjust what an animation carries besides the body's motion (eyes, blinks, lip sync, head, movement) and save it as a new `.skc`. |
| **Surfaces and attach-to-bone** | Show or hide surfaces, and hang other models off any bone or tag. |
| **Renderer** | WebGL, with a 2D fallback. |

On-demand animations and attach-to-bone need the launcher's embedded pane.

**Inspect & tweak**

| Feature | What it does |
|---|---|
| **Display toggles** | Texture, mesh, wire, setsizes, nodes, labels and more. |
| **Setsize** | Edit a model's `setsize` box live, and copy it or an attachment as a ready-to-paste script line. |
| **Cameras** | Free-look and Tag-lock, and a placement-angle dial. |
| **Look and keys** | Light and dark theme, a custom backdrop and a full keyboard-shortcut set (`H` in the viewer, `F1` in the launcher). |
| **Self-contained pages** | Each page is a single `.html` file with no network access (see [Privacy & Security](#privacy--security)). |

Every feature in full: [Model Viewer in the detailed features](docs/DETAILED_FEATURES.md#model-viewer).

## Model Viewer screenshots

<img src="screenshots/model-viewer/model_vehicle.jpg" alt="Model Viewer: the Opel truck with its headlight beams" width="49%"> <img src="screenshots/model-viewer/model_emitter.jpg" alt="Model Viewer: a mortar hit in water, a particle effect" width="49%">
<img src="screenshots/model-viewer/model_bakedin.jpg" alt="Model Viewer: the parts baked into an animation, each adjustable" width="49%"> <img src="screenshots/model-viewer/model_keyboard_shortcuts.jpg" alt="Model Viewer: the program window with its keyboard shortcuts" width="49%">

More in [`screenshots/model-viewer`](screenshots/model-viewer).

# MOHAA .bsp Map Viewer

**MOHAA Map Viewer** opens the game's maps. A compiled `.bsp` is decompiled back into
`.map` source and shown whole: textured, lit like the game, every entity one click away.
A `.map` source opens directly. It's a modern stand-in for MOHRadiant: viewing changes
nothing, and [Edit map](#edit-map-in-the-map-viewer) never writes over a map without asking.

Start it with **`MOH Model-Map Viewer (Windows x86-x64).bat`** and press **1** (or drag a `.bsp` /
`.map` / `.bak` onto it), add your `.pk3` paks, and open any map from the `maps/` tree (`dm`, `obj`, the
single-player levels), or a loose `.bsp` / `.map` / `.bak` from disk with File → `Open File...`.

## Why the Map Viewer exists

MOHRadiant, the game's level editor, only opens `.map` sources, and the game's maps, like
most custom maps, ship only as compiled `.bsp` files. This viewer turns any `.bsp` back
into `.map` source and lets you explore the map in a modern 3D view, the way the game
draws it or the way MOHRadiant does, with every entity, trigger, path node and brush one
click away: its targetname, origin, `setsize`, targets and ready-to-paste script lines.

## Map Viewer features

**Opening maps**

| Feature | What it does |
|---|---|
| **Decompile a `.bsp`** | The built-in decompiler turns it back into `.map` source: brushes, patches, terrain, entities and static models. |
| **Open a `.map`** | Directly, and MOHRadiant's `.bak` backup too. |
| **Right-click, double-click** | Right-click a `.bsp` to decompile it only; double-click a map's `.scr` to edit it. |
| **Rebuilds** | Pages rebuild themselves when a file they were built from changes, and several maps can be built in one batch. |
| **Esc** | Asks before closing a map. |

**Seeing the map**

| Feature | Key | What it does |
|---|---|---|
| **The whole map, textured** | | Brushes, patches, LOD terrain, models and every entity, drawn the way MOHRadiant draws them. |
| **Lit like the game** | | Lightmaps, vertex light, the light grid, the sky box and its clouds. |
| **Moving surfaces** | | Water, flows, shorelines, scrolling and animated textures, and trees in the wind, as in game. |
| **Looks** | <kbd>B</kbd> <kbd>K</kbd> <kbd>J</kbd> | Full Brightness, Simple Sky and the Sun flare. |
| **Lights off, Sun light** | <kbd>0</kbd> <kbd>-</kbd> | What each light gives the map. |
| **Light preview** | | For a `.map`: the lighting the compiler would bake, without compiling. |
| **Weather** | <kbd>Y</kbd> | The game's rain and snow, with its cvars and presets. |
| **Decals, leak trail** | <kbd>=</kbd> <kbd>P</kbd> | The map's decals, and a trail marking where a map leaks. |
| **Map errors** | | A tag over each brush that is in the map more than once and each place where two brushes' textures flicker on one plane, and over the entities Modify can change: the same one twice or stacked on one spot, a model the paks don't have, a class the game doesn't know, a trigger with no size and more. The info card says what is wrong and links to the others, and **Same error** selects everything with it. |
| **Level script entities** | <kbd>Ctrl</kbd>+<kbd>E</kbd> | What the map's `.scr` spawns, hides and sets at the start. |
| **Doors and exploders** | <kbd>O</kbd> | Open door, Run exploder and Reset exploder. |
| **Game cvars** | <kbd>`</kbd> | `r_showtris`, `ai_showroutes`, `sv_showbboxes` and more, working in the page. |
| **Filters** | | MOHRadiant-style, with In-game look and Editor look presets, setsize boxes, target arrows, labels and X-ray. |
| **Legend** | <kbd>L</kbd> | What every colour, marker and editor brush means. |

**Simulate** acts on what you select:

| Selected | What it does |
|---|---|
| **Spline paths** | Fly a model along an `info_splinepath`. |
| **Path nodes** | Stand an armed human on the node, play its spawnflag animations and walk him over the AI's routes. |
| **Actors** | Play any animation of an `ai_` entity's model. |
| **Turrets** | Aim an MG42, the 88mm flak, a jeep's 30 cal or a tank turret at an entity or the camera with `setaimtarget`, `turnspeed` and the caps. A gunner behind an MG42 shows where a wall stops him following it. |
| **Script objects** | Move and turn a `script_object` about its origin brush with the game's `rotateyup`, `moveup` and the rest, with a time, to open and close doors such as `$door_bunker_exit`. |
| **Models** | Play any animation of a script model, a static weapon or prop, or one a level script spawns (the 20mm flak's 0, 30 and 60 degrees). |
| **Ladders** | An unarmed human climbs a `func_ladder` as a player does. |

**Modify** adds, changes, moves and deletes entities:

| Feature | What it does |
|---|---|
| **Add** | Any class or model from your paks, in folders with a search. It follows the cursor as its model until you click. |
| **Change** | Move, Trim origin, angles, mirror, Align, Spawnflags, Make path and Grid. |
| **AI routes** | Worked out the way the game builds its `.pth`. |
| **Undo and save** | Unlimited Undo, **Save as .bsp** and **Save as .map**. |

**Moving and finding**

| Feature | Key | What it does |
|---|---|---|
| **Two cameras** | <kbd>V</kbd> | Free-look and **Radiant-look**. |
| **Click anything** | <kbd>N</kbd>, <kbd>Ctrl</kbd>+click | Its card with every key, origin, target and ready-to-paste script lines. |
| **Select alike** | <kbd>Alt</kbd>+click | Everything of the same kind (a `script_model`: the same model too); `Ctrl+Alt+click` takes a whole path. |
| **Find** | <kbd>Ctrl</kbd>+<kbd>F</kbd> | Any class, targetname, key or texture, with exact, `$targetname`, `key: value` and `-term` searches. |
| **The world's keys** | `$world` | See them and change them. |

Press `H` in the viewer or `F1` in the launcher for every shortcut.

**Planned:** following more of what a level script does as it runs, such as moving and removing the map's own entities.

Every feature in full: [Map Viewer in the detailed features](docs/DETAILED_FEATURES.md#map-viewer).

## Map Viewer screenshots

<img src="screenshots/map-viewer/moving-surfaces-and-effects/map_water.jpg" alt="Map Viewer: moving water on Omaha Beach" width="49%"> <img src="screenshots/map-viewer/entities-paths-and-ai/map_pathnodes.jpg" alt="Map Viewer: AI path nodes coloured by their spawnflags" width="49%">
<img src="screenshots/map-viewer/moving-surfaces-and-effects/map_exploder.jpg" alt="Map Viewer: an exploder going off" width="49%"> <img src="screenshots/map-viewer/entities-paths-and-ai/map_simulate_pathnode.jpg" alt="Map Viewer: Simulate, a soldier firing round a corner" width="49%">
<img src="screenshots/map-viewer/finding-and-display/map_cvars.jpg" alt="Map Viewer: the game cvars panel" width="49%"> <img src="screenshots/map-viewer/finding-and-display/map_keyboard_shortcuts.jpg" alt="Map Viewer: the program window with its keyboard shortcuts" width="49%">

More in [`screenshots/map-viewer`](screenshots/map-viewer): lighting, effects, info cards, level scripts and the Legend.

# Edit animations (in the Model Viewer)

Make new animations for the game's human characters, or change the ones they have, and
add them to the game.

<img src="screenshots/model-viewer/model_animedit_pose.jpg" alt="The Animation Editor posing a soldier on its timeline" width="99%">

In the Model Viewer, turn on **View → Edit animations** (or the **✎ Edit animations**
button beside Help, or `Ctrl+Shift+E`). The Animation Editor panel appears in the open page
straight away, and every model opens with it until you turn it off. Open a human `.tik` or
`.skd`, and start an edit from the selected animation, the neutral A-pose or the pose the
model opened in.

| Feature | What it does |
|---|---|
| **Posing tools** | **✋ Drag** pulls a joint with the mouse, **⟳ Rotate** turns it about the line you look along, and **⊕ Axes** gives exact turns and moves. |
| **Whole body, one part** | `Shift+drag` moves the whole body, and `Ctrl+drag` moves a part as one piece. |
| **Snap to origin** | `O`, or `Shift+O` for onto the ground too: brings an off-centre animation back. |
| **This frame or every key** | Every tool works on either. |
| **Bones** | A bone list, typed turns and places, **Reset bone**, **Copy from other side**, **Mirror pose** and 60 steps of Undo. |
| **Face** | Key brows, eyes, mouth and visemes, add blinks, or import a `.lip` file. |
| **Head turn / nod, Movement** | How far the game moves and turns the actor. |
| **Timeline** | Keys, copy and paste, frame count and frames per second. |
| **Save .skc...** | Writes a standard `.skc` (the old file kept as `.bak`) and checks every value. |
| **Add to game...** | Names the animation and puts it in a `.pk3` for the game's `main` folder. |

Limits: human (Bip01) animations only, and only files saved in the same session can be added
to the game.

Every feature in full: [Edit animations in the detailed features](docs/DETAILED_FEATURES.md#edit-animations).

# Edit map (in the Map Viewer)

Change a map, or start a new one.

<img src="screenshots/map-editor/edit_drawbrush.jpg" alt="Map Editor: drawing a brush" width="49%"> <img src="screenshots/map-editor/edit_clipbrush.jpg" alt="Map Editor: clipping a brush" width="49%">
<img src="screenshots/map-editor/edit_terrain_newcells.jpg" alt="Map Editor: drawing a new terrain block" width="49%"> <img src="screenshots/map-editor/edit_compile.jpg" alt="Map Editor: the Compile window" width="49%">

More in [`screenshots/map-editor`](screenshots/map-editor).

In the Map Viewer, turn on **View → Edit map** (or the **✎ Edit map** button beside Help,
or `Ctrl+Shift+E`). The open page shows an **Editor** section at the top of the panel
with **Modify** under it straight away, and every map opens that way until you turn it off.
Everything Modify does works here too.

**The map**

| Feature | Key | What it does |
|---|---|---|
| **New map...** | <kbd>Ctrl</kbd>+<kbd>N</kbd> | Writes a starter `.map`: a sealed 512 x 512 x 256 room with a player start, a deathmatch start and a light. |
| **Brush entities, static props** | | Doors and triggers get a row in Modify, to change, move and delete them (a `.bsp`'s static props get one with Edit map off too). |
| **Recompute vis** | | Works out `r_showtris` again after `hint` or `vis` brushes change. |
| **Light seams** | | In the `$world` window (click the line under the map's name): **Select all** finds every place where the baked light jumps between two brushes of one flat wall, **Fix all** cuts the brushes so it runs on. |
| **Level script** | | Edit the map's `.scr` in a box over the view, and the page rebuilds. |
| **Unsaved changes** | | New and changed geometry stays outlined in amber until it is saved. |
| **Save as .map, Save as .bsp** | | Always write a new file, never over the map you opened. |

**Building in the view**

The tools work with the mouse in the 3D view, snap to the grid and write each change as one
Undo step. Each tool's cursor carries its button's picture, so you can tell which one is on.

| Tool | What it does |
|---|---|
| **▭ Draw brush** | Drag an outline (or draw any freehand shape), set the height and click.<br>• About 70 shapes in a searchable list: solids, ramps and stairs, roofs, walls, trim, terrain and curved patches.<br>• The shapes have settings of their own, such as how many brushes an arch has or how wide a pipe's opening is. They also change the shape you just made, while it is still selected.<br>• **cubical draw** makes a shape as tall as it is wide and deep in one drag, with no height to set.<br>• **Draw any axis** draws on a slope or an upright surface; hold `Ctrl`, `Alt` or `Ctrl+Alt` to turn the first plane off the face.<br>• `Shift+click` selects brushes without drawing. |
| **Match dimensions** | Makes the selected brushes the size and angles of another brush or entity, a script-spawned trigger too.<br>• `Shift` also copies its exact clipped shape, `Ctrl` its Z position, `Alt` its X and Y position. |
| **Textures** | **Browse...** picks one from this map or all of your paks, folder by folder, with a search.<br>• A list of tool textures: caulk, hint, vis, skip, clip, playerclip, nodraw, trigger, origin and more. |
| **Brush rows** | **Split**, **Merge**, **top / base** and **mirror** (the whole selection together).<br>• **Merge** makes touching or overlapping brushes one brush where together they fill one shape with no dent or gap. |
| **⇕ Resize** | Drag a face, corner, edge or patch control point.<br>• With **Grid** off it lands flush on the brush beside it, and the steps get finer as you move closer. |
| **✥ Move** | Drag, and nudge with **Trim**. |
| **Copy** (`Alt+C`) | The selection follows the mouse until a click puts it down.<br>• **Turn** (`Alt+Q`) and **Yaw** (`Alt+R`); a turned brush keeps its textures in place (texture lock). |
| **✂ Clip** | Cut a brush through two or three points, or hold `Alt` to see a vertical slice right through it under the mouse, `Ctrl` a horizontal one: click puts it down, `Enter` cuts.<br>• **Cut intersects**: the brush selected first cuts through the others it overlaps. They lose the part inside it, split into pieces where one brush can't keep the shape, deleted when wholly inside. |
| **▦ Texture** | Select faces, then fit, turn, mirror, shift or scale their texture, or lay a held one.<br>• **Seamless** runs one texture on across the selected faces that touch, round corners too.<br>• The **eyedropper** takes a surface's texture and tiling, and a brush's surface content and flags.<br>• **Same faces** and **Apply** retexture many brushes at once.<br>• `Shift+click` selects several faces, and `Ctrl` takes the whole brush. |
| **Angles** | Turn the selection by typing, or with **⟳ Rotate** and **⊕ Axes**. |
| **Classname** | Make brushes into a crate, door, trigger or other brush entity, and back into the world (`worldspawn`), and **Move into** another entity. |
| **Surface content** | Whether brushes block vis, or are **water** players wade in (also slime and lava). |
| **Surface flags** | A brush's material (what bullets and footsteps sound like), and no marks, slick or no fall damage. |
| **Class specs** | Every key a brush entity's class takes, including `func_ladder`, with what each value of keys like `debristype` and `spawnflags` does, and the point a crate or door turns about. |
| **▲ Terrain** | Cut and fill triangles, raise, flatten, smooth, paint, draw new blocks, fill holes and fill gaps.<br>• **Join edges** and **Fit to neighbours** close steps between blocks. |
| **Patches** | Add or remove rows and columns, **Cap ends** and **Thicken**. |
| **Region, Exact values** | **Region** limits the view to a margin round the selection, and **Exact values** types every number. |

**Keys held while moving or placing**, the same for the Editor's Move and Copy and Modify's
Add, Move and Copy:

| Hold | It moves |
|---|---|
| <kbd>Shift</kbd> | Straight up and down |
| <kbd>Ctrl</kbd> | Along the face's normal |
| <kbd>Alt</kbd> | Across, keeping its current height |
| <kbd>Alt</kbd>+<kbd>Shift</kbd> | Across, keeping the height where it started |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd> | Along one axis only |
| <kbd>Ctrl</kbd>+<kbd>Alt</kbd> | Stacked over where it started, flush by its own height |

**Compile...** (`F9`) builds a `.bsp` from the map as you see it, with the built-in compiler (on
Windows, its 64-bit or 32-bit build, whichever your Windows is):

| Feature | What it does |
|---|---|
| **Modes** | Full, quick test, bsp only or map file only, with each step's switches. |
| **Where it goes** | Into a folder you choose or the game's `maps` folder, and it can start the game with the map. |
| **Stopping** | `Esc` stops it, after asking. |
| **One window** | The button greys out until its window closes, so extra clicks don't open it again. |
| **Vis** | Full vis takes minutes, not hours, with vis groups and a cap on the work per portal. |
| **Light detail** | 32 units between light points as in the game's own maps, or 16 or 8 for sharper light and a bigger `.bsp`. |

Every map page carries the editor, so turning Edit map off just hides the Editor section.

Every feature in full: [Edit map in the detailed features](docs/DETAILED_FEATURES.md#edit-map).

# Updating

Each time a launcher starts, it compares the program's files with the ones in this repository.
It compares their contents (the fingerprint GitHub lists for each file), not just the version
number, so both new and changed files are found.

**Checking**

* If something differs, a window lists each file as **new**, **changed** or **removed**.
  * Every file starts ticked. Click one to untick it and keep your copy.
  * **Download** installs the ticked files. **Cancel** leaves everything as it is.
* If nothing differs, the Output pane says so. Offline, nothing is shown at all.
* **Help → Check for updates...** runs the same check at any time, with a **Close** button when
  you're up to date.
* **Help → Check for updates at startup** turns the startup check off for both programs.

**What gets updated**

* Both viewers together, since they share the folder.
* Only your system's files: a Windows download isn't offered the Linux / macOS launchers and
  compiler builds, and the reverse. A Windows download keeps the compiler build it came with
  (64-bit or 32-bit), and is offered the other only when that is the one your Windows runs best.
* Your settings and built pages in `output/` and the packages in `bin/libs*` are left alone.

**After installing**

* The Output pane lists every file added, updated or removed, and where the old copies are.
* **Restart now** loads the new files. A file that was in use finishes installing on a restart,
  which happens by itself.

**Your own changes are kept**

* A file you changed after an update isn't overwritten. `output/update_manifest.json` records
  each file as it was installed, which tells your change apart from one on GitHub.
* If that record can't tell, the dates are compared: a file saved after GitHub's last change to
  it counts as yours and isn't offered. The update window and the Output pane say how many,
  and the log names them.

**Safety and going back**

* Nothing changes until the download is checked: it must be undamaged, and every file must
  match GitHub's fingerprint.
* Every file about to be replaced or removed is first copied to
  `output/previous-versions/<n>/`, one numbered folder per update, listed in
  `output/previous-versions/changelog.txt`.
* Files the new version no longer has, such as the old separate launchers for each viewer, are
  removed (after that copy).
* If a file can't be written, the files already replaced are put back and you're told what failed.
* To go back a version, copy a numbered folder's contents over the program folder.

**In a Git clone**

* The update also moves your branch to the commit it installed (`git fetch origin`, then
  `git reset --mixed`), leaving the files on disk as they are. `git status` then shows only
  your own changes, and a later `git push` needs no pull first.
* It does this only when your clone has no commits that GitHub lacks. Otherwise, or without
  Git on `PATH`, the Output pane says what to run instead.

# Where Your Files Go

| | Model Viewer | Map Viewer |
|---|---|---|
| Settings | `output/mohaa_viewer_config.json` | `output/mohaa_map_viewer_config.json` |
| Console log | `output/output_console.log` | `output/output_console_map.log` |
| Built pages | `output/models/`, mirroring the pak's folders; files opened from disk go to `output/standalone/`, a folder for each folder they came from | `output/maps/`, with each decompiled `.map` beside its page; files opened from disk go to `output/maps_standalone/`, a folder for each folder they came from |
| Scratch space | a `mohaaview_*` folder in your system temp folder | a `mohaamap_*` folder in your system temp folder |
| Program logs | `output/logs/mohaa_launcher.log` and `mohaa_view.log` (page builds) | `output/logs/mohaa_map_launcher.log` and `mohaa_map_view.log` (page builds) |
| Settings backups | `mohaa_viewer_config.json.bak` beside the settings | `mohaa_map_viewer_config.json.bak` beside the settings |
| Unsaved Modify work | | `output/modify_recovery/<map>_<hash>.json`, offered back when the map opens again; cleared by a save, Discard changes, or (the geometry part) **File → Clear unsaved geometry** |
| Previous versions | `output/previous-versions/<n>/` (written by an update, shared) | (same) |
| Update record | `output/update_manifest.json` (each program file's GitHub fingerprint as installed, and the check-at-startup choice; shared) | (same) |
| Python packages | `bin/libs` (Windows), `bin/libs-linux` (Linux), `bin/libs-mac` (macOS), shared | (same) |

**Folders**

* `output/` is the folder next to `bin/`. In a flat / portable install, it's in the scripts'
  own folder.
* The built-pages folder can be changed under **Options**.
* On Windows, the embedded pane also keeps its browser files in `output/webview2/`.
* Edit animations and Edit map use their viewer's settings, logs and folders. What they add
  (saved `.skc` files, the mod pak, New map's `output/my_maps/`) is covered in their sections
  above.

**Logs**

* They record what each part did, with times, including every error and its technical details.
* Each is capped at 2 MB, with five older copies kept.
* The console log keeps the previous launch's copy, with `.prev` in its name.
* **Options → Open log folder** shows them. Please attach the relevant one when you report a
  bug.

**Settings**

* Each save keeps the previous file as `.bak`.
* A damaged settings file (or one hand-edited with `C:\...` paths, which JSON can't hold) is
  repaired, restored from the `.bak`, or set aside as `.corrupt-<date>`. The Output pane says
  which.
* **Options → Reset settings...** forgets every saved choice, including the shared pak list,
  keeps `.bak` copies and restarts the program.

**Clearing things out**

* **File → Clear built models** / **Clear built maps** removes the built pages. Neither one forgets
  unsaved work.
  * Clear built maps deletes only the pages and `.map` files the Map Viewer wrote.
  * A decompile never replaces a `.map` of your own: it's saved as `<name>_decompiled.map`.
  * A `.map` you save from a decompiled `.bsp` counts as your own, so a later decompile or Clear
    built maps leaves it alone.
* **File → Clear %temp% files** removes the scratch space.
* **File → Clear unsaved geometry** (Map Viewer, under Clear %temp% files) throws away the unsaved
  brush, patch and terrain changes kept for every map, so they aren't offered back.
  * Modify's unsaved entity changes stay, unless they depend on that geometry.
  * Saved files aren't touched.
  * An open map viewer stays open and goes back to its last saved geometry.

# Privacy & Security

**Neither program collects or sends anything.** No telemetry, no analytics, no crash
reporting. Everything happens on your machine.

**When the network is used**

* **Checking for updates:** at startup and from **Help → Check for updates...**, the programs
  read this repository's file list and version file from GitHub. They send nothing but the
  program's name and version.
  * **Help → Check for updates at startup** turns the startup check off.
  * Newer files are downloaded only when you click **Download**.
* **Setting up:** the RUN files install missing Python packages from pypi.org into `bin/libs*`.
* **Installing Python (Windows):** if you say yes to the offer, it's downloaded from
  python.org.

The full notice is in [`PRIVACY.md`](docs/PRIVACY.md), or under **Help → Privacy & Legal** in
either program.

**Opening other people's files**

`.pk3` files are ordinary ZIP archives. Treat downloaded ones, like downloaded maps, as
untrusted. Both programs are hardened for this:

* archive paths are confined to their workspace;
* model and `.bsp` headers are bounds-checked;
* parsers are protected against decompression and expansion bombs, oversized images included;
* Pillow older than the 10.3 security floor is refused;
* generated pages escape text from game files and carry a restrictive Content-Security-Policy.

**Reporting a problem**

Found a hole? See [`SECURITY.md`](docs/SECURITY.md). **Please report privately, not in a
public issue**, and don't attach copyrighted game files.

# Licence & Legal

Released under the **GNU General Public License v2**; see [`LICENSE`](LICENSE).

Engine behaviour is verified against [OpenMoHAA](https://github.com/openmoh/openmohaa),
which is GPLv2. [`THIRD_PARTY_NOTICES.md`](docs/THIRD_PARTY_NOTICES.md) explains that
relationship and lists every dependency's licence.

*Medal of Honor* and *Medal of Honor: Allied Assault* are trademarks of their
respective owners. This is an unofficial, non-commercial fan project. It is
**not affiliated with, authorised, sponsored or endorsed by Electronic Arts Inc.**
or any other rights holder. Those names are used only to identify the game whose
file formats these tools read.

**No game assets are distributed with this project**, and none may be committed
to it. You must supply your own copy of the game. Do not redistribute extracted
game content. A decompiled map still belongs to whoever made it: don't publish one
without its author's permission.

# For Developers

Project notes live in [`docs/changelog/`](docs/changelog/README.md): the
[changelog](docs/changelog/CHANGELOG.md), an
[architecture overview](docs/changelog/project-overview.md) with known issues,
the [development workflow](docs/changelog/development-workflow.md),
[engine notes](docs/changelog/engine-notes.md), a reference of every
[emitter command](docs/changelog/emitter-commands.md) the Model Viewer supports, and
the [Map Viewer notes](docs/changelog/map-viewer.md): the decompiler, the page, the
game's lighting, the cameras and known limits, with notes on
[doors](docs/changelog/doors-notes.md),
[visibility and culling](docs/changelog/vis-and-culling.md) and the
[game cvars](docs/changelog/game-cvars-candidates.md). The source code cites the exact
OpenMoHAA files and lines it follows. How the code is hardened (logging, atomic writes,
settings recovery, the vendored packages, the updater) and the decisions behind it are in
[hardening notes](docs/changelog/hardening-notes.md).

Checks to run before shipping, from the project folder (they need tkinter):

```sh
python tests/mohaa_harness.py                        # every test and check (set MOHAA_GAMEFOLDER for the real-data tests)
python tests/mohaa_harness.py --skc <files>          # also round-trip these .skc / .pk3 files through the writer
python tests/mohaa_harness.py --parity <folder>      # also compare the page's pose solver with Python's (folder holds models/)
python tests/mohaa_harness.py --gui                  # open both windows on a private Xvfb (Linux, not from a sandbox)
```

# Contact & Credits

Bugs, questions and suggestions: [open an issue](https://github.com/searingwolfe/mohaa-model-map-viewer/issues).
Security problems: report privately as described in [`SECURITY.md`](docs/SECURITY.md).

Made by **Searingwolfe**.

Engine reference: the [OpenMoHAA](https://github.com/openmoh/openmohaa) project. <br>
Map decompiling approach: wfowler1's [BSP Decompiler](https://developer.valvesoftware.com/wiki/BSP_Decompiler_005) (LibBSP). <br>
Without the game's raw code, matching the original renderer would not have been possible.
