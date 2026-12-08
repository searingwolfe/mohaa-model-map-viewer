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

New here? [Install it](#how-to-install--uninstall-1), then follow
[Getting Started](#getting-started-1). No game files are included, so you need your own copy
of the game.

# Table of Contents

### [How To Install / Uninstall](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#how-to-install--uninstall-1)<br>
### [Getting Started](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#getting-started-1)<br>
## [MOHAA .tik Model Viewer](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#mohaa-tik-model-viewer)<br><br>[MOHAA .bsp Map Viewer](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#mohaa-bsp-map-viewer)<br><br>[Edit animations (in the Model Viewer)](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#edit-animations-in-the-model-viewer)<br><br>[Edit map (in the Map Viewer)](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#edit-map-in-the-map-viewer)<br><br>
### [Updating](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#updating-1)<br>
### [Where Your Files Go](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#where-your-files-go-1)<br>
### [Privacy & Security](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#privacy--security-1)<br>
### [Licence & Legal](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#licence--legal-1)<br>
### [For Developers](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#for-developers-1)<br>
### [Contact & Credits](https://github.com/searingwolfe/mohaa-model-map-viewer?tab=readme-ov-file#contact--credits-1)

# How To Install / Uninstall

**Requirements** (the same for both viewers):

* **Python 3.8 or newer** (3.11+ recommended), with the `tkinter` GUI module.
* **Pillow 10.3 or newer**: required. MOHAA textures are `.tga` files, and nothing else decodes
  them. Pillow 10.3 is also why Python 3.8 is the minimum.
* A full copy of the game (and/or SH and BT expansions), for its `.pk3` files.
* Optional, Windows 8.1 and newer: allows for an embedded 3D pane instead of a browser tab
  (`pythonnet`, `pywebview==4.4.1`, `tkwebview2` and the Microsoft Edge WebView2 Runtime,
  which ships with Windows 10 and 11).
* Optional, Linux: the same embedded pane, with Qt WebEngine (`PySide6-Essentials==6.11.1`
  and `PySide6-Addons==6.11.1`, about 650 MB once installed, plus the system library
  `libxcb-cursor0`). It needs an X11 desktop or Wayland with XWayland (KDE Plasma and GNOME
  both have it), glibc 2.34 or newer and Python 3.10 to 3.14.
* Without the embedded pane, HTML pages auto-open in your browser. The Map Viewer needs WebGL 2 to work,
  which every current browser has, but the Model Viewer falls back to a 2D renderer without WebGL.

The packages are listed in [`docs/requirements.txt`](docs/requirements.txt). The RUN files
(`.bat` on Windows, `.sh` on Linux and macOS) check for all of these and install what's
missing **into the program's own `bin` folder** (`bin\libs`, `bin/libs-linux` or
`bin/libs-mac`), never into Python itself, so nothing else on your PC is changed and the
program keeps working when other software updates Python's packages.

## Windows

* Download the Windows zip from the latest
[release](https://github.com/searingwolfe/mohaa-model-map-viewer/releases/latest) (Linux and macOS have
their own zip there), or click the green `<> Code` button and choose `Download ZIP` for the newest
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

Once a viewer is open, carry on with [Getting Started](#getting-started-1).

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
   * settings, logs and pages in `output/` (see [Where Your Files Go](#where-your-files-go-1));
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

# MOHAA .tik Model Viewer

A browser-based 3D asset viewer aiming at exact in-game visual parity across every asset
type the engine ships: skeletal models, animations, vehicles, weapons, projectiles,
static props, and the particle emitters and FX effects that existing tools do not handle.

Start it with **`MOH Model-Map Viewer (Windows x86-x64).bat`** and press **2** (or drag a `.skd` /
`.tik` onto it), load your `.pk3` archives, browse the model tree, and open any `.skd` or `.tik`
in a self-contained HTML viewer with animation playback, tag display, texture resolution
through the shader chain, and live particle effects.

## Why this exists

Plenty of tools open MOHAA's static geometry: vehicles, weapons and props load fine in
LightRay3D or Milkshape 3D. None of them show you a *running* asset: the particle
emitters, the FX scripts, the explosions, a skeletal model actually playing its animation
with its effects firing on the right frames. This viewer does, rebuilding each effect from
the `.tik` / `.shader` commands the way the engine would, so what you see on screen is
what the game draws.

## Features

**Loading & browsing**

* **Esc asks before closing** a model: *Are you sure you want to close this file?* with **No**
  chosen. Esc, Enter or **N** keeps it open, **Yes** or **Y** closes it. The question says so
  when the Animation Editor has unsaved changes.
* Open one or more `.pk3` archives and navigate the `models/` tree, or drag a
  loose `.skd` / `.tik` onto the launcher (or onto the RUN `.bat`).
* Loaded paks and preferences are remembered between sessions, with a
  recent-files list, tree search (`Ctrl+F`) and Explorer-style keyboard
  navigation.
* Select several files to build them in one batch, or drag a file out of the
  window to open it in its own browser tab.
* Right-click a file to open a `.tik` in your text editor, or a `.skd` in
  LightRay3D / Milkshape 3D (set them under Options → Change Text Editor /
  Change Legacy Model Viewer).
* Every built model is also exported as a Wavefront `.obj` you can open in other 3D tools.

**Rendering & animation**

* Skeletal `.skd` / `.skb` models with textures resolved through the full
  `.shader` chain, plus `.skc` / `.tik` animation playback: play/pause, loop,
  reset, per-frame scrub and a speed control.
* The animation browser follows the model's own `$include` / `includes{}`
  structure, so you can reach every anim the asset can play. The first 150 are
  built into the page (adjustable in Options); the rest are built the first time
  you pick them.
* **Particle emitters, FX scripts and explosions**, rebuilt from the effect
  commands and fired on their real frames: the part other tools skip.
* **Baked in** (in the Animation section): what an animation carries besides the
  body's own motion, each with what it does: the eyes looking about, blinks, lip sync,
  brows and mouth (the face's blend shapes), the head turning and nodding, the body
  turning and moving (`actor_m3l1_100.skc` has all of them). Set how much of each it
  keeps (0% takes it out, 200% doubles it) and watch the change as it plays, then
  **Save .skc...** writes the animation with those amounts as a new file (every other
  channel as it was). Needs the launcher's embedded pane to save.
* Show or hide individual surfaces, starting from what the `.tik` hides at spawn;
  an animation's own surface commands apply as it plays.
* Hang other models off any bone or tag with **attach-to-bone**, each with its
  own editable scale, offset (in `.tik` units) and angles. Its bone button moves
  it to another bone or tag and keeps those settings.
* WebGL rendering with a real depth buffer, or the 2D-canvas renderer. Switch with View → Viewer
  renderer in the launcher, or Display → WebGL in the viewer. 2D is used automatically when WebGL
  isn't available.

On-demand animations and attach-to-bone need the launcher's embedded pane; a page
opened in a plain browser shows everything already built into it.

**Inspect & tweak**

* Display toggles: Texture, Mesh, Wire, Setsizes, Nodes, Labels, Face Anims,
  Corona orbit, WebGL and, for trees, the long-range Tree Sprite stand-in.
* **Edit a model's `setsize` bounding box live**: a pencil toggle on the setsize
  line turns the two `( x y z )` triples into number fields that redraw the red
  box as you type, then revert to the file's original values when you toggle it
  back off. A model with no `setsize` shows a `( 0 0 0 ) ( 0 0 0 )` placeholder
  you can fill in the same way.
* Copy the `setsize` line, or any attach-to-bone `scale / offset / angles` row,
  as one flat line in MOHAA `.tik` spacing, ready to paste straight into a
  script. Each attach-to-bone row's copy button gives the whole attachment as a
  script `attachmodel` line (model, bone, scale and offset).
* Free-look (WASD fly) and Tag-lock (orbit a clicked tag) cameras; tag/bone nodes
  and labels with a Tags-vs-Bones filter.
* An entity placement-angle (pitch / yaw / roll) dial that snaps to quarter
  turns, with a pencil for typing any angle.
* Light / dark theme and a custom backdrop colour, plus a full keyboard-shortcut
  set (`H` in the viewer, `F1` in the launcher).

**Self-contained by design**

* Each generated page is a single `.html` file: textures embedded as `data:`
  URIs, a restrictive Content-Security-Policy, and no network access at all
  (see [Privacy & Security](#privacy--security-1)).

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

## Why this exists

MOHRadiant, the game's level editor, only opens `.map` sources, and the game's maps, like
most custom maps, ship only as compiled `.bsp` files. This viewer turns any `.bsp` back
into `.map` source and lets you explore the map in a modern 3D view, the way the game
draws it or the way MOHRadiant does, with every entity, trigger, path node and brush one
click away: its targetname, origin, `setsize`, targets and ready-to-paste script lines.

## Features

**Opening maps**

* **Esc asks before closing.** When another Esc would close the map, it asks *Are you sure you
  want to close this file?* with **No** chosen: Esc, Enter or **N** keeps it open, **Yes** or **Y**
  closes it. With unsaved changes you get the unsaved changes question instead.
* **`.bsp` and `.map`.** A compiled `.bsp` is turned back into `.map` source by a
  built-in decompiler: brushes with their texture alignment recovered from what the game
  actually draws, curved patches, terrain (with its cut-away holes), entities and static
  models. The `.map` is saved next to the page; a `.map` of your own next to a `.bsp` is
  never overwritten.
* **`.bak`** (MOHRadiant's previous save) opens like the `.map` or `.bsp` it holds; what it
  writes has `_bak` in its name, so it never replaces the real map's page or decompile.
* Right-click a `.bsp` → **Decompile to .map only**, or decompile and open the `.map` in
  your text editor. A map's `.scr` scripts are in the tree too: double-click one to open
  it in your text editor.
* A page is rebuilt by itself when a loose file it was built from changes: the map
  opened from disk, or its `.scr`, `.dcl`, `.lin` or `.pth`.
* Select several maps, or right-click a folder, to build them in one batch.

**Seeing the map**

* **The whole map, textured:** brushes, curved patches, LOD terrain, placed and static
  models, and every entity, with point entities drawn the way MOHRadiant draws them
  (path nodes coloured by their targetname and spawnflags, facing arrows, stand-in cubes).
* **Lit like the game:**
  * A `.bsp` opens with its own lightmaps, vertex light, baked static-prop light, light-grid
    model colours and sky box (with its moving cloud layers).
  * Its moving surfaces play as in game: water ripples, rolls (`deformVertexes flap`, each
    vertex in its own phase) and flows, shorelines fade up the beach (`alphaGen tCoord`), and
    scrolling, pulsing and animated textures move, so you see what a player sees.
  * Trees and plants move in the wind as in game. The game cvars
    `r_static_shadermultiplier0` to `3` change it: `0` the base, `1` how far they sway, `2`
    the phase and `3` how fast. On maps running the game's weather script they start out
    swaying harder, as in its storm.
  * **Full Brightness** (`B`) switches to MOHRadiant's flat, fully bright look.
  * The sky is drawn behind everything, as in game; **Simple Sky** (`K`) shows MOHRadiant's
    solid, tiled sky brushes instead, and the **Sun flare** (`J`) is drawn the way the game
    draws it.
* **Lights off** (`0`) turns every light off, or just the selected ones, and **Sun
  light** (`-`) takes the sun and sky out of the baked light, so you can see what each
  light gives the map.
* **Light preview** for a `.map` (no baked light yet): turn **Full Brightness** (`B`) off and
  the map goes to its ambient light; then **Turn on** a selected light (or Lights off for
  all of them) and **Sun light** to see what the compiler would bake: each light's colour,
  intensity, reach, spot cone and falloff, with shadows from the world's brushes, worked
  out on the graphics card in a moment (up to 32 lights at a time, the nearest). Change a
  light in Modify and the preview follows, so you can try a light without compiling.
* **Weather** (`Y`): the map's rain and snow, made the way the game makes it in its Rain
  (`func_rain`) brushes, beam limit and all. In a map without any, it falls from the sky instead,
  never indoors. There's every setting in the game cvars (speed, size, slant, density, shader, the
  client's frame rate, Allied Assault 1.11 or OpenMoHAA behaviour) and presets (`cg_weather snow`,
  `rain`, `blizzard` ...). `cg_thunder` adds the lightning flashes of the game's weather script.
* **Decals** (`=`): the map's permanent `.dcl` decals (signs, cracks, numbers), lit as
  the game draws them.
* **Leak trail** (`P`): when a map leaks, the compiler's `.lin` trail is drawn through
  walls from the void to the entity it reaches; the place it gets in is worked out and
  marked (the gap's size and the brushes either side), and its card says how to fix it.
* **Level script entities** (Show → Script ents, `Ctrl+E`): what the map's `.scr` (and the map
  scripts it runs) spawns: waypoints and their `target` paths (set in loops too), script models
  and origins, actors, placed where its lines say, with the threads it runs read for the entity
  they run on (a bipod spawned under each gun).
  * The map's stats line opens the list, with its `setcvar` and `$world` lines.
  * Scripts are found as the game finds them: a loose `main/maps/<map>.scr` before the paks.
  * A trigger the script spawns with a `setsize` is a small marker under Script ents, and **Show →
    Script trigs** draws its volume, see-through like a trigger brush (hidden by the In-game look).
    This also works when the `setsize` comes from fields of the script's own, such as
    `local.t.setsize1 = ( ... )` followed by `local.t setsize local.t.setsize1 local.t.setsize2`.
  * What the script does as the level starts is shown too: the map's entities it hides then are
    hidden, such as m3l1a's `$ocean_wavy` (Shift+H shows them), and a map with no farplane of its
    own takes the fog the script sets (`$world farplane`).
* **Open door** (`O`) opens and closes doors as the game does.
* **Run exploder** sets off an exploder's `#set` as `global/exploder.scr` does: the
  building goes and its chunks fly toward their targets, land and sink away. **Reset
  exploder** puts it back.
* **Simulate**: what it does depends on what you select.
  * **Spline paths** (`info_splinepath`)
    - Select an `info_splinepath` and press **Simulate** to fly a model along its path the way a
      script's `followpath` does: from the path's first node, through each node's origin, angles
      (it banks) and `speed`, at the game's own pace.
    - **Choose...** picks the model (any `.tik` in the loaded paks, with a search box; a box
      with a nose until one is picked).
    - **Reset** stops it, **Follow** rides along behind it (with **Eye view** too, at its own
      angles, banking with it), and **camera zoom** (or the mouse wheel) sets how far behind.
    - Move or edit the nodes in Modify and simulate again to see the change.
  * **Path nodes** (`info_pathnode` / `info_waypoint`)
    - Select an `info_pathnode` (or an `info_waypoint`) instead and the same section stands a
      **Human** (choose any actor model) holding a **Weapon** (any weapon, no grenades) on the
      node, dropped to the floor and facing its angle (yaw 0 when it has none, as in the game),
      idling (**Spawn**).
    - If the node has spawnflags (CORNER_LEFT, CORNER_RIGHT, CRATE, SNIPER, DUCK, or Spearhead's
      and Breakthrough's LOW_WALL_ARC), **Simulate** plays the animation the game plays there
      (wall left / right with its sideways lean, crate, aiming, crouching), so you can see
      whether a wall or crate is in the way and move the node. Flags the game outlines in black,
      such as DUCK + CRATE, still play what the game would play there.
    - **Move** runs or walks him along the node's `target` chain, or to any node, entity or spot
      you click next, routed over the AI's path nodes the way the game routes a soldier (a
      waypoint is walked to in a straight line), and doors open for him as they do for the AI;
      **Trace path** draws his route.
    - **Pause**, **Fly to** and **Follow** (the game's third-person camera) help watch him, and
      **Respawn** puts him back on the node.
    - The human and weapon are built from the paks only when chosen, each animation the first
      time it's needed. Needs the Map Viewer (not a bare browser).
  * **Actors** (`ai_` entities)
    - Select an `ai_` entity and the section is the Model Viewer's animation player: the drill-down
      list of every animation his .tik reaches (its `$include` chain and `includes` groups, with a
      search box), **Play**, **Loop**, **Reset**, the frame slider and the speed in frames per
      second.
    - An actor here means one whose model is a `models/human` .tik: the map's own, one a level
      script spawns, or one added, copied or changed in Modify.
    - Picking an animation builds him unarmed and poses him in it at the entity's own origin (no
      drop to the floor), facing its angle, with the entity's own model hidden meanwhile, so you
      can see him sitting in a chair or lying in a bunk (`sleep_lowerbunk`) without running the
      game.
    - An entity with an `anim` key starts in that animation. The clip plays in place, frame by
      frame, and he goes when the entity is deselected.
    - He has no weapon in hand, and only a .tik straight under models/human can be posed.
  * **Ladders** (`func_ladder`)
    - Select a `func_ladder` and the section climbs it with an unarmed **Human** as the player's
      ladder states do (global/mike_torso.st, with OpenMoHAA's FuncLadder code):
    - **Spawn Bottom** stands him where `ladder_down_getoff` leaves a climber at its foot,
      **Spawn Top** where `ladder_up_getoff` leaves him at the top (facing the ladder), **Spawn
      Middle** puts him on it halfway up (for a ladder whose ends go into the floor or ceiling).
    - **Simulate Up** walks him at the ladder looking up by the **pitch** box (50 degrees by
      default) until he can use it, gets him on (`ladder_up_geton`), climbs a hand at a time
      (`ladder_up_righthand`, `_lefthand`...) and gets him off the top; **Simulate Down** the same
      downwards, looking down by the pitch. The pitch is kept for next time, and the game needs more
      than 35.
    - His body shows the pitch as a player's does: head, spine and pelvis share it, and on the
      ladder only the head turns, by half. Also, a new pitch shows at once on a man standing at
      Spawn Top or Spawn Bottom; after getting off he looks level.
    - He starts up to 64 units behind the spawn, as a player walks up to it: at some ladders'
      tops only a steeper pitch gets him on (mohdm7's trench ladder needs 50, not 45).
    - The clips' own movement carries him, with the player's box against walls, playerclip and
      the floor, the game's tests for climbing on, getting off the top (98 units of room over
      him) and the bottom (the floor within 40 under him), and its snaps to the ladder.
    - As in the game, each clip's last frame holds for one server frame (0.05 s) before the next
      state starts, and each new clip crossblends in over 0.2 s; after getting off he blends
      into his standing idle the same way.
    - Each starts again from the last spawn.
    - When he can't finish (the ladder too short or too long, too close to a wall, something in
      the way, its origin far from it) the climb stops and the yellow note says why, with what
      to change.
    - **Pause**, **Fly to** and **Follow** work as for path nodes. Follow's camera pitches with him,
      as the game's third-person camera does: up behind him when he looks down, down when he looks
      up.
    - **Hide select** (green while on) hides the ladder's red selection highlight and its facing
      arrow so the climb is easier to watch; the ladder stays selected, and deselecting it turns
      Hide select off.
* **Modify** (above Find): add, change, move and delete entities.
  * **Adding and placing**
    - Most of all for AI path nodes: Add, then click on the map where it goes. A new node is
      drawn see-through until saved, its parameters edit as entity-lump text (applied as you
      type).
    - **Move** picks it up again with the mouse. With Add, Move and Copy alike, hold **Shift** to
      lift it off the face it is on along that face's normal, with a yellow line back to the spot,
      as far as the mouse or the camera takes it. Let go of Shift and it follows the surfaces again.
    - **Trim origin** nudges it with W A S D / the arrows by a trim step of 1 to 50 units while the
      camera stays put. White arrows come out of its sides, red the way it just went. A door or
      other brush entity's arrows come from round its brushes, faint where a wall is in front.
  * **Turning**
    - **angles** (under trim step) shows the selected entity's pitch, yaw and roll to type over
      (Enter sets them on every selected entity), with **⟳ Rotate** (a circle facing you: drag
      inside it, Shift tumbles) and **⊕ Axes** (X, Y and Z rings: drag one) to turn them with
      the mouse, each about its own origin, in whole degrees (Ctrl: 15s), one Undo per drag.
    - A path node or other info_ entity (not info_splinepath) turns on its yaw only (pitch and
      roll off, one flat ring), its box staying as it is while its arrow turns.
  * **Routes and saving**
    - **AI routes** show its links as soon as it is placed, worked out the way the game builds
      its `.pth`.
    - **Save as .bsp** writes a copy of the map with the new entities and a new `map_time`, so
      the game rebuilds its paths; it never writes over the original.
    - Both saves are quick saves, not compiles: Save as .bsp changes only entities and path nodes,
      and is off once Edit map has changed a brush, patch or terrain. Save as .map writes the text,
      which Compile... (Edit map) builds into a .bsp. **Save as .map** and **Copy** are there too.
    - Closing the viewer with Esc (or File > Close file), or opening another map, while changes
      aren't saved asks first: Save as .bsp, Save as .map, Discard changes or Cancel. Cancel keeps
      this map open, and the other one opens after a save or a discard.
  * **The map's own entities**
    - Selecting one of the map's own point entities (a broken path node, say) lists it in Modify too
      (every one selected, when several are), to edit, move or trim it the same way, or to
      **Delete** it from the saved copy. It's marked DEL until you save: click its DEL tag, Restore
      or Undo to put it back. A deleted entity isn't hidden, so Show all and its square don't bring
      it back.
    - A `.bsp`'s static props (static_* models) aren't in its entity lump, so Modify takes them
      only with Edit map on (below); without it, Copy, Move, Trim origin or Delete with one in
      the selection says so and does nothing.
  * **Helpers**
    - **Align** (by trim step; click for the next, Shift+click for off) draws white lines out of
      the selected entity's origin to line other things up with: **Straight** along X, Y and Z,
      **Diagonal** at 45 degrees (flat and upright), **By angle** along its own forward, left
      and up. Lines going up are cyan and down yellow (By angle: its own up and down, so a pitch
      or roll shows). They stay after it is deselected (its row stays in the list, tagged ┼ ╳ or
      ∠) until Align is set back to off or the entity is deleted, and are kept for the map in
      the browser's storage. Off for brushes and brush entities.
    - **Spawnflags** ticks the selected entity's spawnflags from its class's list (for a path
      node DUCK, COVER, CORNER_LEFT, CRATE ...).
    - **Make path** sets the selected entity's `target` by clicking the next one (waypoints,
      spline paths, script origins), drawn as a target link.
    - **Grid** (+) draws a see-through 3D grid of MOHRadiant's sizes (1 to 512) that Add and
      Move snap to.
* **Game cvars** (`` ` ``): the game's debugging cvars, working in the page: `r_showtris`,
  `r_farplane`, `ai_showroutes` (from the map's `.pth`, or worked out when it has none: only
  once AI routes or another `ai_show...` cvar is turned on, or a Simulate run needs them, never
  just for selecting a node or editing an entity), `sv_showentnums`, `sv_showbboxes`,
  `g_entinfo`, `r_lightmap` and more. Reset at the top of the list sets them all back.
  * `Alt+I` switches the AI routes between the game's `.pth` and the viewer's own paths, worked out
    here as the game does for a map with no `.pth` (from the map as it is now, the Map Editor's new
    brushes too) and kept in the output folder as `ai_paths/<map>_<key>_viewer.pth.json`, so
    switching is instant the next time the map opens. This is the viewer's own format: the game
    never reads it, and still makes its own `.pth`.
  * `Alt+Shift+I` works the viewer's out again. They are worked out a little at a time with a
    progress line (a big map can take a minute); Esc cancels.
  * While they are in use, the Editor's brush changes rework them by themselves.
* **MOHRadiant-style filters** (`Alt+1` … `Alt+0`, `Ctrl+D / H / M / R / U / P / K`) for
  caulk, clips, triggers, hints, AI nodes, lights, details, terrain, sky and more, with
  **In-game look** and **Editor look** presets, plus setsize boxes, target arrows,
  labels, X-ray, fog and cubic clipping. **New brushes** and **New entities** show or
  hide what the Map Editor and Modify added or changed and haven't saved yet; each look
  keeps your choice for them (set it while the look is on).
* **Terrain streaks, as the game shows them**: terrain on a `clampmap` texture that
  reaches past its picture is drawn with the game's long bars in the **In-game look** (and
  when a page is first opened); the **Editor look** repeats the texture instead.
* **Legend** (`L` in the viewer, `F2` / Help → Legend in the launcher): what every
  colour, marker, path-node border and editor brush (clip, trigger, hint, vis,
  areaportal...) means.

**Moving and finding**

* **Two cameras:** Free-look (the Model Viewer's WASD fly, with `Q` / `E` tilt) and
  **Radiant-look**, which flies with MOHRadiant's own keys and right-drag. `V` switches
  between them.
* **Click anything:** a face, brush, patch, model or entity.
  * `N` or `Ctrl+click` opens its card: every key, origin, angles, targets and targetnames,
    spawnflags, the `setsize` (taken from its brushes for triggers and doors) and ready-to-paste
    script lines.
  * `Alt+click` selects everything of the same kind, `Ctrl+Alt+click` a whole path (a node's
    `target` chain, before and after it), and `Ctrl+Shift+click` shows a face's texture.
  * The Selection panel's **Same spawnflags** selects every entity of that class with the same
    spawnflags (every CRATE node, say), and **Same error** every path node with the same AI path
    problem (no paths, one-way, no angle, 48 paths full ...). Same spawnflags shows only when
    the selected entity has some set (a `light` with LINEAR, a CRATE node), and Same error only
    with path nodes selected.
* **Find** any class, targetname, key or texture (`Ctrl+F`), with `"exact"`, `$targetname`,
  `key: value`, `entity 25`, `( x y z )` and `-term` searches, or browse every class and
  texture the map uses; Shift+click a green (selected) row to deselect just that row.
  It searches what isn't saved yet too: a map entity changed in Modify or Edit map (a
  targetname set in Class specs, say) by its keys as they are now, tagged **edited**
  (**deleted** for one deleted there), and Modify's new entities, tagged **new** (a click
  selects one in Modify and flies to it).
* **The world's keys** (`$world`, the worldspawn: entity 0 in the `.map`, entity number 1022 in
  the game).
  * Hold the mouse over the stats line under the map's name ("decompiled from the .bsp", or
    "$world: N keys" for a `.map`) to see them all, and click it, its row in the class list, or
    Find `world`, `$world` or `entnum: 1022`, for its card: what each key does (`suncolor`,
    `sundiffuse`, `ambientlight`, `farplane`...) and a box to change, add or remove them.
    Nothing is selected for it.
  * The changes go with Save as `.bsp` / `.map` and with Compile. Only the key lines of its block
    change, so its brushes and terrain stay. The lighting keys change the game's look once the map
    is compiled with light.

It uses the same Python and packages as the Model Viewer, and both can be open at once.
Press `H` in the viewer or `F1` in the launcher for every shortcut.

**Planned:** following more of what a level script does as it runs, such as moving and removing the
map's own entities. So far it follows their `hide` / `show` at the start of the level.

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
button beside Help, or `Ctrl+Shift+E`). An Animation Editor panel appears in the open
page straight away (nothing is rebuilt or reloaded), and every model opens with it until
you turn it off (the choice is kept with your settings). Load your `.pk3` archives, open a human `.tik`
or `.skd`, and start an edit from the selected animation, the neutral A-pose or the pose
the model opened in.

Pose the frame shown with one of three tools. The hint under them says what a drag will do, and so
does pointing at a joint.

* **✋ Drag** (the default): drag any joint and it follows the mouse across the screen, whichever way
  the camera faces. Looking from the front it goes left / right and up / down, and from above, left
  / right and forward / back. What moves depends on the joint:
  * the **hips, pelvis or lower spine** move the **whole body**. With **feet: stay
    planted** the feet keep their place and the knees bend: crouch, kneel, lean, sit;
  * a **foot** (or the knee or thigh) moves the foot, and the leg bends to reach it. The
    game itself works the legs out from the feet, so a knee can't be posed on its own;
  * a **hand, the head or any other joint** is pulled to the mouse by bending the bones
    above it: a hand bends the forearm and upper arm, the head bends the neck and spine
    (**pulling a joint bends** sets how many bones above it, or auto);
  * **weapon tags** (tag_weapon_left / right) move.
* **⟳ Rotate**: click a joint to select it, then drag inside the dashed circle round it
  to turn it about the line you're looking along; hold **Shift** to tumble it instead.
  Select **Bip01** (the hips) to turn the whole body: with **feet: move with the body**
  it turns as one piece, for flips, falls, lying down or a hand-stand.
* **⊕ Axes**: exact turns about the bone's own X / Y / Z (rings) or moves along the
  model's X / Y / Z (arrows).

Two modifiers work with Drag and Axes (pointing at a joint with one held says what it will
do):

* **Shift+drag** any joint: the **whole body** moves as one piece, feet and all.
* **Ctrl+drag** a part: it moves **as one piece**, keeping its shape. Grab the **hand**,
  the **head** or the **shoulder** and it is carried along (the bones above it bend) while
  it keeps facing the same way; grab the **elbow** to swing the arm at the shoulder, any
  **finger** joint to turn the whole finger, the **neck** to turn head and neck, a **spine**
  joint to bend the torso at the waist, a **thigh or knee** to swing the leg at the hip, or
  the **pelvis** to move the body with the feet planted.

**Snap to origin** (`O`) moves the body so the hips stand over the origin (X = Y = 0, the
height kept); **… and onto the ground** (`Shift+O`) also stands the feet at their normal
height. With **every key**, all keys move by the same amount: an off-centre animation such
as `ladder_slide` comes back over the origin, and a walk keeps walking.

Every tool works on **this frame** or on **every key** at once (each key from its own
pose: lower or turn a whole animation). Pick a bone from the list as well as in the view;
grey ones are posed by the game from the others. For the selected bone you can type its
turn (degrees about X, Y, Z from its parent; a foot's facing) and its place, **Reset bone**
to the pose the model opened in, or **Copy from other side**. **Mirror pose** swaps left
and right for the whole body. Undo / Redo (`Ctrl+Z` / `Ctrl+Y`) go back 60 steps.
* **Face.** Key any face shape (brows, eyes, mouth, visemes) from 0 to 100 on its own
  timeline: the frames between its keys are filled in, and the body's keys don't touch it.
  Set where the eyes look on the eye pad, **Add blinks** every few seconds, or **Import lip
  sync (.lip)** from a dialogue `.lip` file. A model with face shapes shows them; a body
  whose head is a separate model saves them for the game without showing them.
* **Head turn / nod** between two frames, there and back or turned and held.
* **Movement**: how far the game moves and turns the actor over the animation (the
  `.skc`'s per-frame delta and angleDelta), spread evenly over the frames.
* **Timeline.** Set keys on frames; the frames between keys are filled in from the keys
  either side. Copy and paste a pose or one bone's channels, and set the frame count and
  frames per second.
* **Save .skc...** writes a standard `.skc` animation file (default folder
  `skc` in the Model Viewer's built-pages folder, at first `output/models/skc`), keeps the old file as `.bak`, then reads it back and checks
  every value.
* **Add to game...** gives a saved animation a name and puts it in
  `output/models/mod/zzz_mohaa_custom_anims.pk3`. Copy that pak into the game's `main`
  folder and every human in the game can play the animation by that name. The name must be
  new (no human `.tik` may already use it). Adding the same name again replaces it.

Limits: human (Bip01) animations only, and only files saved in the same session can be
added to the game. Every model page carries the editor, so turning Edit animations off
just hides the panel and the skeleton handles; an edit in progress is still there when you
turn it back on.

# Edit map (in the Map Viewer)

Change a map, or start a new one.

<img src="screenshots/map-editor/edit_drawbrush.jpg" alt="Map Editor: drawing a brush" width="49%"> <img src="screenshots/map-editor/edit_clipbrush.jpg" alt="Map Editor: clipping a brush" width="49%">
<img src="screenshots/map-editor/edit_terrain_newcells.jpg" alt="Map Editor: drawing a new terrain block" width="49%"> <img src="screenshots/map-editor/edit_compile.jpg" alt="Map Editor: the Compile window" width="49%">

More in [`screenshots/map-editor`](screenshots/map-editor).

In the Map Viewer, turn on **View → Edit map** (or the **✎ Edit map** button beside Help,
or `Ctrl+Shift+E`). The open page shows an **Editor** section at the top of the panel
with **Modify** under it straight away (nothing is rebuilt or reloaded), and every map
opens that way until you turn it off (the choice is kept with your settings): everything Modify does (add, move, trim, delete and change entities,
path nodes and their AI routes, unlimited Undo, Save as `.bsp` / `.map`) works the same
way here.

* **New map...** writes a starter
  `.map` where you choose (at first `output/my_maps/`). Use the button in the Editor section,
  or **File → New map...** (`Ctrl+N`), which turns Edit map on. You get a sealed
  512 x 512 x 256 room with
  a concrete floor, stone walls, a plank ceiling, a player start, a deathmatch start and a
  light. The file is read back and every brush is rebuilt from its planes to check it
  closes, then it opens in the editor.
* **Doors, triggers and other brush entities**: click one and it gets a row in Modify,
  so you can change its keys or class, move it (Move, Trim origin, or an exact origin in
  Edit parameters), delete it, and undo. Saved as a `.bsp` it moves the way the game moves
  it (its origin); saved as a `.map` its brushes themselves move, with their textures kept
  in place.
* **Static props** (a `.bsp`'s static_* models: furniture, lamps, crates ...) get a row in Modify
  too, so Move, Trim origin, Yaw / angles and Edit parameters move, turn and scale them. **Save as
  .bsp** writes their new origin, angles and scale into the `.bsp`'s static model lump. Each keeps
  its baked light and the leafs that list it, so a big move can leave it drawn only where it was
  seen from before. Deleting one, a copy of one, another model or other keys need **Save as .map**
  or **Compile...**, and Save as .bsp says so.
* **With only entities, path nodes or static props selected**, the Editor's Resize, Move,
  Clip, Texture and Terrain buttons (and Trim) are off, as Modify's are while brushes are
  selected: Modify moves and turns them. Select a brush, patch or terrain block (or click an
  empty spot) and they come back.
* **Recompute vis** works out `r_showtris` again for the map as you see it, after `hint`, `vis`
  or `vis_leafgroup` brushes (or walls) were added or removed: it compiles bsp and full vis in
  the workspace, with the Compile window's switches, and nothing is saved or written beside your
  map.
  * It works on a `.map` too, which has no vis data until then.
  * It isn't instant (about half a minute for m3l1b on 24 cores; Shift+Esc stops it). The result
    stays until the next Recompute vis, so after more changes, run it again.
  * On a `.bsp` it compiles the decompiled map, so some spots can differ a little from the
    `.bsp` even with no changes: run it once before editing to have something to compare with.
  * The view's farplane cull takes the map's `farplane` key or the `r_farplane` cvar, not one
    the level script sets.
* **Level script**: the "level script" link at the top, then **Edit script here...** (a map
  without a script has "level script: none yet, start one" in the Editor section), opens the
  map's `.scr` (beside the map file; a starting script when there is none) in a box over the
  view. Save writes it (the old one kept as `.bak`) and
  builds the page again, so what the script spawns is redrawn; the camera and Modify's
  unsaved work come back with it. Maps opened from the paks: save a copy first, then open
  the copy.
* **Building in the view.** The Editor section's tools work with the mouse in the 3D view, much as
  MOHRadiant's do in its 2D views. Everything snaps to the grid (the Grid slider, 8 at first), is
  shown as outlines while you drag, and is written on release as one Undo step. Use Modify's Undo
  (Alt+Z), or Ctrl+Z when it is the latest step, hides included. Undo and Redo of a brush change
  select again what was selected when it was made, so you can carry on fixing it:
  * **▭ Draw brush**: drag on a floor, wall or ceiling to draw the outline on it, let go, move
    the mouse to set the height, click to make it (Esc or right-click cancels).
    * **Shape**: single brushes, ready-made groups of brushes or curved patches (listed below).
      The outline you drag is the shape's own (an octagon for an 8-sided prism, a circle for a
      cylinder).
    * It gets the texture in the Texture box (**Browse...** picks one from the map or your paks;
      the list beside it has the tool textures: caulk, hint, vis, skip, clip, playerclip,
      nodraw, trigger, origin and more).
    * **▭ Draw any axis** (beside *in entity*; click for **Draw XY**, **Draw XZ**, **Draw YZ**):
      any axis draws on the surface under the mouse, a slope too (the outline lies on the slope
      and the brush stands square on it); XY always draws flat, XZ and YZ upright (facing y or
      x), through the point clicked, then the mouse sets the depth.
    * Clicking the **shape** button pops the list out beside the panel, like the game cvars
      list, with a **filter box** at its top: type part of a name or a use (*roof*, *stairs*,
      *crater*), click a shape or use Up / Down and Enter (Esc closes). The list starts with the
      last 4 shapes you made (**Recently made**), then these groups:
    - *Basic solids (single brush)*: box, **cylinder / prism**, **chamfered cylinder**,
      **bevelled box** (upright, upright and top, or every edge cut back by *bevel*),
      pyramid / cone, **frustum** (flat top, *top %*), **octahedron / diamond**, **spike /
      tetrahedron** (with a flat top: dragon's teeth), sphere, **capsule / pill**, **twisted /
      tapered prism**.
    - *Hollow and compound solids*: **hollow cylinder / pipe** (end caps), **hollow ring /
      tube**, **torus / donut** made of brushes, **star / gear**.
    - *Ramps and stairs*: **wedge / ramp** (a *low end %* above 0 makes a truncated wedge, a *flat
      top %* a landing), **ramp on 3 sides**, **outer** and **inner corner ramps**, **curved ramp**,
      **sawtooth**, **staircase** (to the floor or as slabs, with a common/clip ramp over the noses;
      *rises along* picks the longer or shorter side and rebuilds a staircase you just made, while it is still selected),
      **curved staircase**, **spiral staircase**, **pyramid stairs**.
    - *Roofs*: **gable**, **hip**, **shed**, **gambrel**, **mansard**, **spire** (with an
      eave), **dormer** (its back cut to a bigger roof's slope, rising toward the drag's
      end), **sawtooth factory roof**.
    - *Walls and openings*: **L**, **T**, **cross** and **U walls**, **n-sided room**
      (floor, ceiling, doorway), **window / door frame**, **porthole wall**, **archway**
      (round, pointed or flat) and **gothic archway**.
    - *Structural and trim*: **pillar** with base and capital, **I-beam**, **buttress**,
      **battlement wall**, **cornice / baseboard**.
    - *Terrain and battlefield*: **mound**, **crater / foxhole rim**, **trench / ditch** and
      a flat **terrain grid** (curved patches).
    - *Curved patches*: cylinder, cone, **funnel**, sphere, dome, pipe bend, **corner bevel**
      (an eighth of a ball, where three bevels meet), **torus**, **barrel vault / tunnel**,
      **bevel / cove**, **end cap** (the half disc, or the wall round it), **S-curve ramp**,
      **spiral strip**, **tarp / cloth / banner**.

    Each piece of a several-brush shape is its own convex brush, as the game needs.

    A shape's settings show under the list when it is picked and change the outline while you
    set its height. Shapes with a way round rise toward where the drag ends, along the longer
    side (the staircase can be set to the shorter one); **Tab** turns them a quarter round while
    you set the height (Shift+Tab back), and the turn stays until you Tab again or change the
    staircase's *rises along*. A shape of several brushes is one Undo step, and its brushes are
    selected after.
  * With brushes selected (Select, Resize, Clip or Move), the **brush** rows appear.
    * **Split** cuts each through the middle of its box, in half across x, y or z, in 4 (x and y, x
      and z, y and z) or in 8, each piece its own brush. A frustum split in half is a three-sided
      ramp, and split in 4 across x and y it's four outer corner ramps.
    * **top − / +** and **base − / +** narrow or widen the top or base by the grid step each side. A
      point opens into a square, and narrowing past nothing leaves a point.
    * **mirror x / y / z** flips it across the middle of its box (z: upside down).
    * A brush entity's common/origin brush is left alone. One Undo step each, the pieces
      selected after.
  * **⇕ Resize**: drag a face of a brush to pull it out or push it in, along its own direction. The
    brush's corners show as white crosses: drag a **corner** or an **edge** to reshape the brush
    freely. It stays a closed, convex brush, and the faces keep their textures. On a patch, drag any
    **control point**. These drag across the floor; hold Shift to drag them up and down. The face
    under the mouse (the one a drag pulls), or the corner or edge a drag would take, is outlined in
    green.
  * **✥ Move**: move, trim and delete brushes.
    * **Dragging**
      - Drag a brush, patch or terrain block across the floor; Shift+drag moves it up and down,
        Alt+drag makes a moved copy, and Shift+click (no drag) adds a brush to the selection or
        takes it out, without going back to Select.
      - Move and Resize go in single units, or in the grid's size with Grid on. Under Region,
        Move and Resize have copies of Modify's **trim step** and Display's **grid** (Grid XY /
        XZ / YZ / all, its size and **Grid +** on / off), Draw brush and Clip the grid ones: the
        same settings, moved either place.
      - Press on a brush that is part of a bigger selection and the whole selection moves (or is
        copied) together; an entity whose every brush is selected takes its `origin` key along.
      - Texture lock keeps the textures in place.
      - **Delete** (the key, or the button beside the selection) deletes the selected brushes,
        patches and terrain blocks; a brush entity whose every brush is selected is deleted as
        Modify deletes it.
    * **Trim** (nudging with the keys)
      - **✥ Trim / ⇕ Trim** (beside Region, with Move or Resize): W A S D / arrows and Space / C
        nudge the selected brushes by Modify's trim step (Resize: push out the face that faces
        that way, Shift+key pulls it in), the way to stretch a brush too thin to grab, like a
        ceiling wire.
      - A selected patch (a pipe or wire, such as `general_industrial/ge_wires_para`) is made
        longer or shorter along itself by the key that points along it: its end goes out, the
        points between follow evenly (a sag stays) and the texture keeps its size; Shift+key
        shortens that end (Shift+A the left one, Shift+D the right).
      - While Trim is on, a grey note above the tool's help lists the keys.
      - Holding a key or tapping it quickly adds the steps up: an outline in the selection
        colour shows where they lead, and the brushes are changed once, just after you stop, so
        a big map doesn't lag behind the keys. Esc or T stops, one Undo for it all.
      - As Modify's trim, white arrows stand out of the selection's sides (Resize: each brush's
        sides that a key pushes) and turn red as a key moves it that way (cyan as Shift pulls
        in); a big side gets a few, tiled from its middle, and they grow with distance so a
        giant brush shows them from far away.
      - The camera keys stay still.
  * **Selecting brushes of a brush entity**: with the editor on, a click picks the one brush
    under the mouse (a door apart from its `common/origin` brush) and Shift+click adds or
    takes away single brushes. Modify still shows the entity's row (its keys, its Move as a
    whole). Selecting every brush of an entity counts as the entity: Copy makes a new one.
  * The Editor's own **Copy · Undo · Redo · Delete** row (under Angles) works on brushes,
    patches, terrain blocks and brush entities; Modify's row works on its entities.
    Undo / Redo are one history for both (every change in the order made). **Alt+Delete**
    deletes only the selected brushes.
  * **Copy (Alt+C)**, with any tool: the selected brushes, patches, terrain blocks and brush
    entities (Shift+click selects more) follow the mouse, their middle under it and their bottom
    on the surface it is over, on the grid, until a click puts them down (hold **Shift** to lift
    them off that face along its normal, a yellow line back to the spot); a drag still turns the
    camera.
    * Hold **Ctrl** (Cmd on a Mac) to keep the copy at the original's height: it slides level
      under the mouse and ignores whatever is in front. Click while holding it to put the copy
      down there.
    * Hold **Ctrl+Alt** to stack: the copy jumps back over the original and the mouse moves it
      only up and down. It snaps when it is close to a whole number of the original's height,
      so it sits flush on top (or underneath). Click while holding both.
    * **Turn** (Alt+Q) turns the copy 90 degrees about its middle so it lies the other way.
      Alt+Shift+Q turns it back. The entities' origins go round with it and their arrows stay. This
      doesn't work with a terrain block.
    * **Yaw** (Alt+R) turns only the copied entities' arrows (angle / angles).
    * **Esc** or Alt+C again takes them away.
    * Brushes go into the entity they came from; a brush entity becomes a new entity, without
      its `targetname` or `target`. One Undo (Alt+Z) takes the whole copy away.
    * Brushes and entities (path nodes, spawns ...) aren't copied at once: with only entities
      selected, Alt+C is Modify's Copy.
  * **✂ Clip**: click the brush, then two points: the cut runs through them straight through the
    brush from the face the first point is on (two points across a cube's top cut it straight
    down).
    * The **2 points** button switches to *through the eye*: along the line as you see it on
      screen, so from an angle it slants.
    * A third point overrides both: the cut passes through all three. A point on another face tilts
      it, e.g. low on the far side for a slope.
    * With Grid on, the points snap to the grid on the face clicked; a dim green cross shows
      where the next one will land.
    * The half that stays is tinted red like the selection, the cutting face is cyan and the
      half cut away a faint outline; **Tab** moves the red to the other half.
    * **Enter** cuts, **Shift+Enter** splits it into two brushes. Cuts make any shape: bevels,
      wedges, stairs, roofs. Ctrl+click picks another brush.
  * **▦ Texture**: a click selects the face it lands on (Shift+click: the whole brush), for
    **Fit** (once across the face), turn ⟲ ⟳, flip, shift, scale up or down, or **Natural**
    (reset).
    * To lay a texture, take one with the eyedropper or **Alt+click** (or choose one with
      **Browse...** or *- tool textures -*, which also puts it on the face selected): the panel
      then shows **Holding** *texture* with its scale, rotate and shift, and each click lays it
      on the face clicked (Shift+click: every face of the brush; patches and terrain patches
      too) until **Let go** or **Esc**.
    * **Ctrl+click** selects without laying.
    * What a click will select or lay is outlined in yellow under the mouse: the face, the whole
      brush while Shift is held, the whole patch, or the terrain patch (512 x 512 units).
  * **Texture box and eyedropper** (with Draw brush, Texture and Terrain, the tools that use a
    texture): the box is the texture new brushes get, the one the Texture tool holds, and
    terrain *paint texture*'s paint.
    * The **eyedropper** (the pipette beside *- tool textures -*, green while it picks) takes
      the texture of the next surface clicked (a brush face, a patch, a terrain patch or a
      `.bsp`'s own surface) into the box; with the Texture tool it is held, with its tiling, to
      lay with each click. The surface it will take from is outlined in yellow under the mouse.
      A drag still turns the camera; **Esc** or the button again cancels.
    * With the Terrain tool the eyedropper is on the **Region** line, and the Texture box has
      **Browse...** only (no *tool textures* or **Apply**).
    * A texture taken from terrain keeps how it lay (scale, rotate, shift, size): *paint
      texture*, *draw a new block*, **Fill gaps** (with *texture from the cells beside* off) and
      Exact values' new terrain lay it the same way, further cells carrying the picture on.
      Choosing a texture with **Browse...** lays it plain again.
    * Selecting a brush, patch or terrain block puts its texture in the box (the face clicked,
      else the brush's most used texture). A face cut with Clip gets the brush's own most used
      texture.
  * **Angles** (above Exact values, with brushes or patches selected): a turn typed in as pitch,
    yaw and roll, then **Turn** at the end of that line.
    * **Yaw** underneath turns the selection 90 degrees of yaw at once (as `Alt+Q`).
    * With the mouse: **⟳ Rotate** draws a circle round the selection facing you (drag inside it
      to turn it about the line you look along, Shift+drag tumbles it), **⊕ Axes** three rings
      for the world's X, Y and Z (drag one to turn about it).
    * Whole degrees, Ctrl for 15s; the angles show the turn as you drag, and letting go makes it
      (one Undo, Esc cancels).
    * They turn about the selection's middle; an entity with all its brushes selected turns its
      origin key too. Terrain blocks don't turn.
  * **Terrain textures** (Texture tool): a click on terrain picks the 512-unit patch under it,
    framed in yellow (Ctrl+click picks without laying a held texture).
    * The **face** and **shift** buttons then work on that patch alone: **⟲** **⟳** turn its
      texture and the two flip buttons mirror it about the patch's middle, so a border or corner
      piece stays in its square; **×2** **÷2** change the *size* number; the arrows move it 8 at
      a time; **Fit** lays it once across the patch; **Natural** is no turn or shift at the
      texture's own size.
    * Shift+click (no texture held) or **All patches** works on every patch of the block.
    * A flipped patch that also has a shift may lie differently once compiled (the built-in
      compiler's fault; the Output says so): a shift of 0 0 matches.
    * **Fix streaks** (after **Natural**, with terrain selected) brings a `clampmap` texture
      back inside its picture on the patch picked, or on every patch of every selected block: by
      the smallest shift, and only where no shift can do it (a patch turned off a right angle)
      by making the *size* bigger too. The turn and flips stay; adjust further with the other
      buttons if it moved too far.
    * **Compile** warns in the Output about any terrain that will still streak.
  * **Tiling** (under Texture, with a brush or terrain block selected): its texture's scale,
    rotate and shift, on the face clicked (else every face) or the terrain patch picked
    (else every patch); **Set**
    lays them. The eyedropper takes a surface's tiling with its texture and gives both to
    the selection, to match a neighbour, also when the selection has that texture already.
    With the Texture tool (or terrain paint), what the eyedropper or an Alt+click took is
    laid with its tiling by each click.
  * **Classname** (under Texture): what the selected brushes are. **Browse...** lists the brush
    entity classes (`func_rotatingdoor`, `script_object`, `trigger_multiple` ...); typing one and
    Enter does the same. Brushes or patches of the world become one new entity of that class, moved
    into it. A door also needs a `common/origin` brush where it turns: draw one with *in entity*
    ticked while the door is selected. A brush entity selected just gets the new class, as a key
    change, so **Save as .bsp** keeps it without compiling. Point entities' classname is in Modify's
    Edit parameters.
  * **Same faces** and **Apply** (Draw brush and Texture tools; Terrain has Same faces only):
    the **Texture** box shows the texture of the face selected.
    * **Same faces** (beside Region) selects, on each selected brush, every face wearing it;
      brushes without one leave the selection.
    * Put another texture in the box (type it, **Browse...** or *- tool textures -*) and
      **Apply** (beside the eyedropper) lays it on everything selected, as one Undo. So
      `common/nodraw` faces become `common/caulk` on many brushes at once.
    * A face given another texture drops the surface flags its old shader had put on it (such as
      nodraw), and keeps its contents (see Surface content).
  * **Surface content** (under Classname, with brushes selected): whether they block vis, which
    is what `r_showtris` culls by.
    * **solid: blocks vis** makes structural walls; **detail** and **detail translucent**
      brushes are as solid to walk into and shoot but hide nothing; **as the texture says**
      clears the setting.
    * It goes on every face of every selected brush (one Undo).
    * The compiler reads a brush's contents from its first face, so when that is a see-through
      or non-solid tool texture (`common/nodraw`) a textured face is moved to the front, and the
      brush's face numbers change.
    * Textures that are see-through themselves (fences, glass) and brush entities block no vis
      whatever is chosen.
    * **Recompute vis** or Compile shows the result; Save as .bsp does not keep it.
  * **Faces**: click a face's name (*face 0*, *face 1*...) on the brush's info card (**N**)
    to select that face alone with the Texture tool; Shift+click adds faces of the same
    brush, or takes one out. With two or more selected (or the whole brush) a **Faces** list
    under Surface content names them; picking one selects it alone. A texture, Tiling and the
    face buttons change every face selected.
  * **Entity [list] Move into** (under Classname, with brushes of an entity selected): the
    selected brushes and patches go into the entity picked in the list, out of the ones
    they are in now, as MOHRadiant's move into entity. Select a door's brush, Shift+click an
    origin brush (a copy of another door's, say), pick the door and **Move into**: the door
    then turns about that origin brush. Picking *the world* takes brushes back out of an
    entity. No entity is left with no brushes, and terrain stays in the world; one Undo.
  * **Class specs** (below Exact values, with one brush entity's brush selected): its
    **targetname** first (the `$name` the level script and other entities' `target` call it by;
    no spaces, a leading `$` is dropped), then every key its class takes from the map, by class
    (a `func_rotatingdoor`: RotatingDoor's `openangle`, then Door's `doortype`, `time`, `wait`,
    `angle`, `alwaysaway`, the sounds...), and under *more* the general ones from ScriptSlave,
    Trigger and Entity.
    * Bold keys are set on the entity; type a value and Enter sets it, empty takes it away (a
      key change, so Save as .bsp keeps it; Undo puts it back), and Open door uses it at once.
      **SH** / **BT** mark keys only Spearhead / Breakthrough have.
    * Under it, **Edit parameters** opens Modify's editor on all of the entity's keys as text,
      and **Delete** deletes the whole entity. Delete is always last in the section, under Class
      specs or, for a world brush, a patch or a terrain block (nothing to edit but its shape),
      under Exact values on its own.
    * A door that opens to one side only usually needs the `angle` its neighbours have
      (Door::SetDir turns its direction from it), and `doortype metal` makes it take 1.5 s
      instead of 1.
    * The same list, with the values set, is in the entity's (and its brushes') More info. Every
      brush class gets it: a trigger's own list is Trigger's (`setthread`, `wait`, `delay`,
      `message`...), a `func_ladder`'s is its `angle`.
  * **func_ladder**: its `angle` is the way a climber looks at it (FuncLadder's
    SetLadderFacing). More info has a Ladder part (which way it faces, its 52-unit reach,
    that its brushes become ladder contents, never drawn), and with Arrows on, while it
    is selected, a facing arrow at its foot shows the way a climber faces it (from where he
    stands to the ladder); the arrow follows a new `angle` at once.
    Giving brushes a class with Classname says what that class still needs (a rotating
    door's origin brush, a ladder's or sliding door's `angle`...).
  * **▲ Terrain**: shape, paint, add and fill terrain.
    * **Cut / fill triangles**
      - The block under the mouse shows its cut-away triangles outlined in yellow, the one under
        the mouse red (a click cuts it) or green (a click fills it back); drag across to do
        many.
      - Each square of terrain is two triangles and the game keeps either one on its own, as the
        original maps do where terrain meets a trench wall.
    * **Raise / lower, flatten, smooth**
      - **Raise / lower** (press and drag up or down), **flatten** and **smooth** shape the
        ground round the spot within the radius chosen; the triangles a press would change are
        outlined in yellow under the mouse (cut-away ones fainter), and while raising they show
        where they will end up, with green lines for how far each vertex moves.
      - For the whole 512 x 512 cell instead, hold **Ctrl** with raise / lower, or **Shift**
        with flatten and smooth.
      - Flatten and smooth add a block to the selection with Ctrl+click, raise / lower with
        Shift+click.
      - With two or more blocks selected, a press on one of them shapes across all of them,
        shared edges moving together, and Ctrl (raise / lower) or Shift (flatten, smooth) takes
        the whole of every selected block.
      - Otherwise only the block under the mouse changes (**Join edges** closes a step left
        against its neighbours).
    * **Paint texture**
      - It gives a terrain patch (512 x 512) the Texture box's texture.
      - In **paint texture**, holding Shift shows every triangle of the 512-unit cell under the
        mouse, the cut-away ones too, and **Shift+click** textures the whole cell and draws all
        of it again (as the Texture tool's Shift+click takes the whole brush); Ctrl+click adds a
        block to the selection there.
      - **Fill holes** does it for every cell of the selected blocks; *reshape them* gives the
        vertices only cut-away triangles touched new heights that carry on the ground round them
        (off, they keep the heights the map already has, which the outline shows).
    * **Draw a new block**
      - The cursor shows the 512-unit cell under the mouse (yellow where there is terrain
        already); drag out whole cells, lined up with the terrain nearest, and hold **Shift**
        while dragging to raise or lower the block.
      - The red triangles show the ground it will make: with *meet the terrain round it* ticked
        it takes the heights of the terrain it touches, its other edges stay at the height
        drawn, and the ground between carries on smoothly from them (off: flat).
      - Cells that are terrain already are left out. Each new cell is a terrain block of its
        own, picked, textured and deleted by itself; one Undo takes back the whole drag.
      - A cell holds 510 units of height in a `.bsp`, so new ground (here and with **Fill
        gaps**) is held within that, without moving any vertex it shares with existing terrain;
        if those alone differ by more, it says so.
      - The Terrain tool reaches terrain behind clip and other brushes.
    * **Texture size**
      - A terrain texture line's fifth number is the texture's **size**: how many units one
        width of it covers at scale 1 (the game's own blocks use the image's width, often 512).
      - The Tiling row shows it as *size*; new blocks take the image's width, and the eyedropper
        copies it with the scale, rotation and shift, the shift moved on to suit the other
        block's origin (terrain texture coordinates start at each block's own corner), so the
        picture runs on across them. Blocks made with earlier versions have 256, half the size.
        To fix one, Alt+click an original block's texture, then click the new cells.
    * **Fill holes in cells**
      - The cell under the mouse is outlined with its holes in green; a click fills every hole
        in it at once, a drag fills every cell with holes whose middle is in the area, and
        **Fill holes** fills the selected blocks.
      - With *reshape to meet the ground round it* (on at first) the ground that was cut away
        gets heights worked out from the drawn ground round it, all the cells together, so they
        meet it and each other without steps; a neighbouring block's edge takes the same
        heights.
      - One Undo step each.
    * **Fill gaps**
      - Beside **Fill holes**, it makes new cells in empty squares: select the cells round some
        gaps and press it, which fills every empty square they close in and every notch one cell
        deep (squares open to the outside stay empty).
      - New cells meet the ground round them exactly at their edges and carry its slopes and curves
        on across, so a slope or bowl comes out true (a hill hidden wholly inside a big gap can't be
        guessed). They take the texture of the cell beside them, lined up across the seam (or the
        Texture box's).
      - Each fill is one Undo step, and the new cells are selected.
  * **Shift+click** adds what is under the mouse to the selection or takes it out with
    **Resize**, **Clip** (before its first point), **Terrain** (Ctrl+click in paint texture, flatten and smooth) and **Move**, as with Select;
    a Shift+drag is still the tool's own. **Esc** lets go of the selection with every tool,
    also straight after using one of the panel's drop-downs or check boxes. What the Editor adds
    or changes counts as a **New brush** until it is saved or compiled: with New brushes off in
    Show it is hidden, and Output says so after each change.
  * With **terrain blocks** selected: **Join edges** makes them meet their neighbours with no
    gaps or steps and keeps their shape; **Fit to neighbours** does the same, then smooths the
    whole inside out again between the edges (this replaces the inside's shape). A `.bsp` can
    hold only 510 units of height in one 512 block, and cuts off anything taller when
    compiled, which opens a step. Both buttons lower such ground, on the neighbouring blocks
    too, and Output says how much moved.
  * Terrain too tall for a `.bsp` is **drawn cut off**, as the compiled map will be, so the
    steps show before you compile. Opening the map, or a change that makes such a block, says
    in Output where they are. The heights in the `.map` are kept until you change them.
  * With a **patch** selected (Select or Resize): **+rows / −rows / +cols / −cols** add or
    remove control points without changing the shape, **Cap ends** closes the open ends
    of a pipe, cylinder or cone, and **Thicken** adds a copy pushed back by the amount
    given, facing the other way, with strips joining their edges (a slab, wall or tube).
  * **Region** (in the Editor section): select something, then Region draws only what lies
    within the margin chosen round it, as MOHRadiant's Region does, so a corner of a big
    map is quick to work in. Click it again to see the whole map.
  * **Exact values** (folded under the tools) still types every number: sizes, corners,
    face planes and textures, patch control points, terrain heights, holes over a range.
* **New and changed geometry stays in sight until it is saved**, as Modify's new entities do: a
  brush, patch or terrain block you add, move or resize is outlined in amber, drawn and
  clickable even when a Show button hides its kind (a caulk cube with Caulk off), and its More
  info card says it is new and not in the map's file yet.
  * Once Save as `.map` or Compile writes it, it is one of the map's own again (and follows the
    Show buttons).
  * **Hide changes** (after **Delete**, with the Terrain tool) takes the amber lines off
    terrain, so its textures can be judged; it holds in every tool until **Show changes** is
    clicked or the page is closed.
* **Changed geometry shows without the baked light.** The view draws the map as a `.map` until it is
  compiled again, and Undo back to the map as opened brings the light back. Save as `.bsp` stays
  greyed after a brush, patch or terrain change (a `.bsp` holds its brushes compiled). The changes
  are kept by Modify's recovery file, and Save as `.map` keeps them to carry on later.
* **Compile...** (on the page, File > Compile map..., or F9) builds a `.bsp` from the map
  **as you see it, changes included**, whether you opened a `.bsp` or a `.map`. Its window
  has what MBuilder offers:
  1. **Full: bsp + vis + light** (for playing), **Quick test: bsp + fast vis + light**,
     **bsp only** (for the viewer only) or **map file only** (the `.map` written, nothing
     compiled). Hold the mouse over each for what it does, roughly how long it takes, and
     how long it took last time. What a choice doesn't use is greyed out (Quick test: the
     vis switches fast vis ignores), and a box with nothing left that applies is hidden:
     bsp only shows BSP (and MAP), map file only MAP alone.
  2. Each step's switches (hold the mouse over one for what it does).
     * **BSP**: verbose, no curves, no detail brushes, no hint brushes, entities only (the
       entities written into the `.bsp` compiled before: seconds, for lights, spawns or triggers
       changed), detail as structural.
     * **VIS**: verbose, passage vis only, merge leafs, vis groups skip the work, ignore the
       farplane, **Vis groups** (on) and **Cap the work per portal** (on).
     * **LIGHT**: verbose, extra detail, no shadows, and **Sun scale**. Ticked, it's 0.82, which
       comes closest to the game's own maps (they were lit darker than MOHTools' light step lights
       them). Unticked or 1 lights as MOHTools does.
     * Each step also has a box for more switches (hold the mouse over it for the compiler's
       others: `-threads`, `-samplesize`, `-point`, `-nogrid`...).
     * **MAP** (scroll right, or on its own with map file only): the world's keys as `"key"
       "value"` lines to change, delete or add (its list adds a key), written into the `.map`
       the `.bsp` is built from; `"sundiffuse" "1"`, say.
  3. Where the `.bsp` goes: a folder you choose (one you will pack into a `.pk3`, say), or
     straight into the game's maps folder for its gametype: `maps` (single player), `maps/dm`
     (deathmatch, team, round based) or `maps/obj` (objective).
     * The `.map` it is built from is written beside it with the same name, so you can open it
       later and carry on.
     * Nothing is written over the map you opened, over a `.map` or a `.bsp` that Compile didn't
       write, without asking (the old one is kept as `.bak`).
     * Compiling to the same folder and name as the `.map` you have open (with changes it
       doesn't have yet) asks what to do.
       - **Yes, and close the map** or **Yes, and re-open the map** write your changes over it
         (the old one kept as `.bak`) and close it or open it again once the compile is done.
       - **No, write as .map.bak** keeps the open `.map` as it is, puts your changes in
         `<name>.map.bak` and builds the `.bsp` from them.
       - **Cancel** does nothing.
     * **Map file only** asks the same over the open `.map`, where nothing is compiled and the
       `.bak` choice just writes your changes there, and **Replace it?** over another `.map` already
       there.
     * Beside the `.bsp` go the files EA's Q3map leaves there too: the `.prt` (portal file, sealed
       maps; the game reads it for `r_showportal`), or the `.lin` leak trail when the map leaks, and
       the `.vis` (the visibility on its own). An old `.prt` or `.lin` is removed first, so a fixed
       leak's trail doesn't stay.
     * The `.dcl`, `.pth` and `.min` are the game's own: its decal editor writes the `.dcl`, it
       rebuilds the `.pth` (AI paths) itself, and the `.min` is its loading-screen info. After a
       compile the game ignores a map's decals until you re-save them in the game, since the map's
       `map_time` changed.
  4. **Start the game with the map when it's done**, as MBuilder does: the game in the folder
     the paks were loaded from (asked for once, if it isn't found there) starts with the command
     line given (developer, cheats, the console and `logfile 2` by default: `qconsole.log`
     written line by line, so a crash doesn't lose its end), the gametype and `+devmap` with the
     map, exactly as a shortcut's target or a command prompt would pass them (`"quotes"` for a
     value with spaces), in the game's own folder.
     * The window shows the program it will start; **Browse...** picks another (or the one it
       couldn't find), kept for next time.
     * Off Windows, `MOHAA.exe` is started through Wine.

  The compile runs in the background (its lines and each step's time in the Output pane),
  then offers to open the new `.bsp`, with its baked light. **Shift+Esc** (in the launcher or
  on the page) or F9 again stops it, after asking: no `.bsp` is written, and the `.map` it
  wrote to build from is put back as it was (removed if it made it; the `.map` you have open
  is kept). A question that comes while the window is minimized (the compile finishing)
  waits until you restore it, its taskbar button flashing.

  **Full vis in minutes, not hours.** On an open map (a beach, a town) full vis has to
  follow every path each portal might see through, which is why MBuilder can sit at 99% all
  night. Two things keep it short here:
  * **Vis groups**: the game's own maps mark areas that never see each other with
    `vis_leafgroup` entities, and the compiler leaves those areas out of what the game draws, as
    EA's does.
    * A `.bsp` keeps only their brushes, so the `.map` made from one (on opening it, Save as
      .map or Compile) has the groups worked back out of that `.bsp`'s vis.
    * From then on the `.map` is the whole map: compiling it never looks at another file, and a
      vis brush or group you delete stays deleted.
    * A group's `target` promises that the groups it names are never seen from it: if your
      changes open a line of sight between them, things there vanish in the game, so take that
      name out of the `target`.
  * **Cap the work per portal** (100,000 steps by default): a portal that has used up its
    steps counts everything its paths might still see as seen, so it can only see more than
    it would have, never less: the game draws a little more (on m3l1b, 12% more than a full
    vis run to the end). On m3l1b (Omaha's bunker) full vis took under 3 minutes on two CPU
    cores, against more than 9 hours in MBuilder without finishing. Untick it to run vis to
    the end, as EA's compiler does.

  The compiler is built in (ommap, from OpenMoHAA's code, made to write `.bsp` files as the
  game's own compiler does, checked against it on the same maps): static props get their
  models' collision brushes from the paks so they are solid in the game, light bakes the
  map's lights and the sun and sky into lightmaps and the light grid, lights the static
  props vertex by vertex, and terrain is compiled with its holes. If the map leaks, the Output pane says so and a red line on the
  page runs from the void to the entity it reached.
* Saving works as in Modify: Save as `.map` and Save as `.bsp` always write a new file,
  never over the map you opened.

Every map page carries the editor, so turning Edit map off just hides the Editor section
(Modify goes back to its place) and stops brushes, patches and terrain being picked for
editing; changes already made stay and still save and undo. A `.bsp` / `.map` dropped on
the RUN file opens with Edit map as you last left it.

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
  compiler builds, and the reverse.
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
* **File → Clear %temp% files** removes the scratch space.
* **File → Clear unsaved geometry** (Map Viewer, under Clear %temp% files) throws away the unsaved
  brush, patch and terrain changes kept for every map, so they aren't offered back.
  * Modify's unsaved entity changes stay, unless they depend on that geometry.
  * Saved files aren't touched.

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
python tests/test_hardening.py      # regression tests for the hardening pass
python tests/check_batch_files.py   # CRLF, no ">" inside quotes, a single pause
python tests/check_privacy_sync.py  # PRIVACY.md = PRIVACY_TEXT = _PRIVACY_SWAPS
python tests/check_init_attrs.py    # MapApp.__init__ keeps up with App.__init__
python tests/test_map_actor.py      # Simulate's actors (set MOHAA_GAMEFOLDER for real-data tests)
python tests/fuzz_parsers.py bin 1  # corrupted-input fuzz of every file parser
python tests/test_skc_write.py      # the .skc writer (also takes .skc / .pk3 files to round-trip)
python tests/test_map_editor.py     # Edit map: New map's room and check, the editor in every page
python tests/anim_solver_parity.py --models <folder holding models/>   # the page's pose solver vs Python's
```

# Contact & Credits

Bugs, questions and suggestions: [open an issue](https://github.com/searingwolfe/mohaa-model-map-viewer/issues).
Security problems: report privately as described in [`SECURITY.md`](docs/SECURITY.md).

Made by **Searingwolfe**.

Engine reference: the [OpenMoHAA](https://github.com/openmoh/openmohaa) project. <br>
Map decompiling approach: wfowler1's [BSP Decompiler](https://developer.valvesoftware.com/wiki/BSP_Decompiler_005) (LibBSP). <br>
Without the game's raw code, matching the original renderer would not have been possible.
