# Changelog

Revision history and notable fixes for the viewer, launcher and installer. The source
comments describe current behaviour only; the history behind it lives here. Entries are in
ascending order, so add new ones at the end of their section.

## Documentation (September 2026)

- Comments and docstrings across `bin/*.py` and the `.bat` files were rewritten to describe
  current behaviour, with OpenMOHAA source references kept. Revision notes and fix history
  were moved into this file. No code changed in that pass.
- Project notes added under `docs/changelog/` (overview, workflow, engine notes, emitter
  command reference, sprite-roll rules).
- README, SECURITY and THIRD_PARTY_NOTICES brought in line with the code: Python 3.8 is
  the minimum (Pillow 10.3 needs it), the Clear commands are in the File menu, a Contact
  section replaces the missing contact address, and tkwebview2 is listed as MIT.
- Privacy notice (`docs/PRIVACY.md` and `PRIVACY_TEXT` in mohaa_launcher.py): now lists the
  recent-files list among the stored settings, points to File (not Options) for the Clear
  commands, and sends questions to GitHub issues.
- `tcmod rotate` comments cite `RB_CalcRotateTexCoords` (renderergl1 `tr_shade_calc.c:1599-1631`)
  instead of renderergl2's `RB_CalcRotateTexMatrix`.

## Documentation (October 2026)

- README split for the two programs: a shared introduction and table of contents, then
  How To Install / Uninstall, MOHAA .tik Model Viewer and MOHAA .bsp Map Viewer, then the shared
  sections (Updating, Where Your Files Go, Privacy & Security, Licence & Legal, For
  Developers, Contact & Credits). Map Viewer screenshots in `screenshots/map1-4.jpg`.
- The Map Viewer's comments and docstrings were reviewed the way the Model Viewer's were
  in September: current behaviour only, OpenMOHAA references kept. Unused code removed:
  `terrain_square_tris` (mohaa_bsp.py), `_fmtv` (mohaa_map_view.py), `spawnflag_names`
  (mohaa_entdefs.py), and a duplicate `twosided` test in the cull check.
- SECURITY lists the Map Viewer's attack surfaces (`.bsp` and `.map` parsing, decompiled
  files, the map page); THIRD_PARTY_NOTICES notes the q3map and OpenMOHAA `/*QUAKED*/`
  derivations and that a decompiled map stays its author's work; requirements.txt,
  project-overview, development-workflow (Map Viewer checks, values that change together,
  two more batch-file pitfalls), engine-notes (the WebView2 folder) and map-viewer.md
  (damaged files, planned work) cover both programs.
- Privacy notice (`docs/PRIVACY.md`, `PRIVACY_TEXT`), dated 15 October 2026: it now lists
  four stored things, adding the embedded pane's `webview2` folder and the display choices
  pages keep in browser storage. The Map Viewer's wording is in `_PRIVACY_SWAPS`
  (mohaa_map_launcher.py), which rewraps the paragraphs it changes; two of its lines had
  run wider than the rest.
- Privacy notice (`docs/PRIVACY.md`, `PRIVACY_TEXT`), dated 28 October 2026: the pages also
  keep the game cvars that are set among their display choices in browser storage, in both
  viewers' wording (`_PRIVACY_SWAPS`). SECURITY adds `.lod` files to the model files it
  bounds.

## Viewer page revisions (VIEWER_REV)

- rev 2: backdrop colour picker.
- rev 3: dead-GL-canvas backdrop fix.
- rev 4: GL `tcmod rotate` propeller spin; embed-hash boot (in-launcher layout and theme applied before first paint).
- rev 5: the same propeller spin in the 2D fallback path.
- rev 6: 2D propeller clamp (no corner tiling) and no flat shading (a transparent disc, not a square).
- rev 7: `DEFORM_LIGHTGLOW` coronas render as camera-facing billboards (autosprite), with an opt-in toward-eye push and synthetic placement orbit ("Corona orbit" toggle, `view.tilt`).
- rev 8: the LightGlow toward-eye push became always-on (pins the glow ~4u in front so it grows as the camera nears); size cap lifted for lightglow; the "Corona orbit" toggle gates only the placement swing.
- rev 9: the LightGlow pin is divided by the tik `load_scale` (`DATA.setsizeScale`), so a scale>1 corona no longer freezes on zoom.
- rev 10: corona orbit reworked: distance-gated (game units), zero beyond ~50u, logarithmic growth, capped near the origin; the orbit is a pure perpendicular swing that doesn't change glow size (tuning: `ORBIT_START` / `ORBIT_CAP` / `ORBIT_MAX` in `lightGlowCenter`).
- rev 11: corona scaling reverted to real-object perspective (no toward-eye pull): the glow grows by radius*focal/dist and reaches max size only at closest approach.
- rev 37: security hardening. The model payload and title are escaped for inline-`<script>` embedding (a .pk3 string containing `</script>` used to break out of the block), and the page carries a CSP pinning every source to self/file/data/blob with `connect-src 'none'`.
- rev 62: two new editors. (a) A model whose .tik declares no `setsize` (and has no sibling .map) shows a dimmed placeholder `setsize ( 0 0 0 ) ( 0 0 0 )` whose pencil creates the box and enables the Display > Setsizes toggle. (b) The placement-angle dial gained a pencil, so pitch/yaw/roll accept any value, not just the four quarter-turn detents.
- rev 63: attached models are textured like the model they hang off. The launcher resolves an attachment's surfaces against its own .tik (it had been passing a .tik path where a .skd path was needed, so muzflash.tik picked up an unrelated sibling's `material1`), and the `at<key>.js` sidecar carries the shader's render hints (additive, cull none, autosprite, animmap frames, alphaFunc). A muzzle flash now draws as an additive two-sided sprite instead of an opaque card.
- rev 64: attach-to-bone offsets are in engine world units (what a .tik or script `attachmodel` line carries) instead of the viewer's unscaled model units; calibrated in-game against 15cmcannon and 20mmflak (see `ATT_OFS`).
- rev 65: attached models are assembled and posed like the main build: `--attachpart` passes the head/hands/hat skelmodels a player .tik lists beside its body, merged onto one skeleton, and the bind pose is reported with its bone coverage so an unposed skeleton is flagged.
- rev 66: the WebGL renderer actually runs. Its shaders were GLSL ES 1.00 with `dFdx`, which a WebGL2 context rejects, so every page in a modern browser or WebView2 had silently fallen back to the 2D renderer; they're now compiled as GLSL ES 3.00 on WebGL2. WebGL also culled the wrong faces (it kept the ones the engine and the 2D path drop); it now culls `GL_FRONT` like `GL_Cull` (`tr_backend.c:137-175`). A Display > WebGL toggle switches between the renderers, remembered per browser, with WebGL the default. Also removed: the unused start-anim emitter schedule (`fxcmds` / `FXC`, never emitted since the schedule was retired) and a size clamp that never applied; the Corona orbit tooltip no longer mentions the toward-eye growth removed in rev 11.
- rev 67: the launcher can choose the renderer. The page reads `#renderer=gl|2d` from its boot hash (ahead of the browser's saved choice), exposes `setViewerRenderer()` so View > Viewer renderer switches the open page, and reports its own Display > WebGL toggle to the launcher (`mohaa-renderer gl|2d`) so both stay in sync.
- rev 68: attach-to-bone models draw in WebGL. The WebGL pass listed only the host's own surfaces (`DATA.surfRanges`) instead of the live list that includes attachments (`LSR`), so attachments showed only in 2D. Its index and UV buffers now follow attachments too (32-bit indices once the combined model passes 65535 vertices, re-cut whenever the surface list changes). Attached surfaces also get a vertex range, which fixes attached autosprite surfaces (a muzzle flash): WebGL threw an error on every frame and 2D never drew them. Attachments now also hide particles behind them in the 2D renderer.
- rev 69: translucent bases (`blendFunc blend`, e.g. barbed wire) are flagged `blend`. WebGL draws them after the opaque surfaces without depth writes, as the engine does for a blended stage (`tr_shader.c:1149-1153`), and the 2D renderer no longer darkens their see-through part into a grey box.
- rev 70: the keyboard shortcuts window (`H`) is a keyboard map, shared with the Map Viewer: a keyboard and mouse with every key the viewer uses coloured by kind (camera, playback, display, tag list, window, pop-up lists). Hovering a key, or pressing it, lists everything it does with every modifier and in which view; Shift / Ctrl / Alt (clicked or held) show their layer; Free-look / Tag-lock / Pop-up list switch the view (the page's camera mode is shown first); a search box and the category chips narrow it down; the list underneath has one column per section, each scrolling on its own, with a line between rows; hovering a row rings its keys and clicking a key finds its rows. One table, `VIEWER_KEYS`, feeds it and the launcher's `F1` window; the window itself is `KEYS_JS` / `KEYS_CSS`, built on first open. While it is open, keys are looked up instead of acting on the model (R used to reset the camera behind it, W to fly). Esc with it open closes only the window; it used to close the viewer too (in the launcher, back to the start page).
- rev 71: the game's debugging cvars, as in the Map Viewer: a **game cvars** list under Display, below backdrop (or `` ` ``, the game's console key), with the Map Viewer's list, console and foot. A click on a row sets it (again: back to its default); `name value` then Enter in the filter box sets a cvar and a name alone tells its value. The cvars set are named beside the button and kept for this browser.
  - `sv_showbboxes` draws what `Entity::DrawBoundingBox` (`entity.cpp`) draws for the model, within 1000 units of the player (here the camera; `findradius` measures to the linked box's centre): 1 a yellow box turned with the model, its uprights blue (`G_DebugRotatedBBox`), 2 the magenta box the server links it with (the turned box's bounds, a unit bigger, `SV_LinkEntity`), 3 and 4 the yellow box, 7 a cyan box of the .tik's own bounds, 8 the yellow box and a small cyan one on the origin. The box is the entity's size as the game sets it: the .tik's `setsize` (or the one being edited with the pencil), else the bounds of its `idle` animation times its scale (`Entity::setModel`, `TIKI_CalculateBounds`); a player model gets the box a player gives itself (standing, pmove). A `.map`'s box is never the game's. 7 shows the idle animation's bounds (the union of its frames, the last `idle` loaded winning, `TIKI_InitTiki`), not bounds that follow the animation playing.
  - `sv_showbboxes 9` draws the 19 hit-location spheres (`cm_trace_lbd.cpp`) as circles facing the camera, 24 segments each (`G_DebugCircle`): blue on each location's Bip01 tag at its offset along the tag's axes, purple for the second sphere off the same tag. They follow the animation and the placement angles. 10 to 27 show one location (value - 10; 28 shows nothing, so the left foot only shows with 9), and a missing tag ends the loop as in game. Only a Sentient gets them (classname Actor and the like, or a player model); anything else solid gets a plain yellow box, not turned. Negative values are the player's own and draw only on a player model.
  - `r_shownormals 1` draws a white line 2 units long along each drawn vertex's normal, over everything (`DrawNormals`, `tr_shade.c`), turned by the vertex's first weight's bone (`SkelVertGetNormal`). The build now reads the normals stored in the `.skd` / `.skb` (`DATA.normals`, base64 bytes).
  - `r_uselod 1` draws the model at the game's level of detail for its distance from the player: `R_CalcLod` (radius x 100 / fov over the distance; radius 92 for a `ischaracter` .tik, else the playing frame's radius times load_scale), `GetLodCutoff` with `r_lodscale` (1.1) and `r_lodcap` (1), and `RB_SkelMesh`'s render count, collapse map and dropped triangles, per part (`tr_model.cpp`). Each part's curve is its `.lod` file, or the default curve built from `lodIndex` (`GetLODFile`, `TIKI_CalcLodConsts`, `tiki_skel.cpp`). `cg_fov` (80) sets the field of view it measures with, at 4:3 (fov_x = cg_fov). A **LOD** slider under the list's button moves the model away without moving the camera, with the triangles drawn of the total beside it. The viewer starts with `r_uselod 0` and draws every triangle (the game's default is 1); with 0 the LOD code does nothing at all. The build reads each surface's collapse map and index (`lc`, `li`) and each part's LOD control (`DATA.lods`); animations carry their frames' radii (`rad`).
  - `cg_showemitters 1`, `cg_showtempmodels 1` and `vss_showsources 2` print the game's lines (`0:emitter:N tempmodels emitted`, `TC:N`, `VSS Sources In Use: N`) in a console box over the stage, each frame the effect clock runs; `vss_showsources` 1 and 2 ring each volumetric smoke source at its radius, where the game draws `VSSSource.spr`.
  - The list's foot says what was drawn and why not: the box and where it came from, how many hit locations, the camera out of range, a missing tag, the triangles drawn per part with the part's cutoff and curve.
  - `HOST_T` / `HOST_SR` hold the host's triangles as drawn; `attRebuild` appends attachments to them, through `attLive`, which the level of detail also runs. An attachment's texture records are made once, not on every rebuild.
  - The shortcut lists (`H`, and `F1` in the launcher) have `` ` ``.
- rev 72: an AI's box. `sv_showbboxes` boxes a model of class Actor as a standing player, ( -15 -15 0 ) ( 15 15 94 ), whatever its `setsize`: `Actor::EventStart` (`actor.cpp`) calls `setSize(MINS, MAXS)` as the AI starts, after its spawn args and its .tik have set theirs (`SpawnArgs::Spawn` runs the pending events before `EV_Entity_Start`; a map posts the args at -7 and the start at -1), and `MINS` / `MAXS` are the player's standing box (`bg_pmove.cpp`, from `MINS_X`...`MAXS_Z` in `bg_public.h`). The dog gets it too. The list's foot names it, and says the setsize being edited with the pencil doesn't change an AI's or a player's box; it no longer says that an AI's box can differ in game.
- rev 73: attach-to-bone slots. The bone is a picker like the model beside it: it opens the tags & bones list for that slot, current node highlighted and scrolled into view, and a pick moves the attachment to the new node with its model, scale, offset and angles kept (Enter with nothing typed keeps the node). A copy button after the angles puts the slot on the clipboard as a script line, `local.entity attachmodel <model> "<tag>" <scale> "entity_targetname" 1 -1 -1 -1 -1 ( x y z )`, in the argument order of `EV_AttachModel` (`entity.cpp:379-395`, `Entity::AttachModelEvent` :4294-4386) with the model path written as `CanonicalTikiName` resolves it (`g_utils.cpp:1524-1535`); its tooltip shows the line. attachmodel has no angles argument, so the angles are not in it. If the Clipboard API is refused it falls back to a copy command, and if that fails too the line is shown under the animation list to copy by hand. The `building...` note has a line of its own under the model picker, since the first line no longer wraps.
- rev 74: stopping the camera, as in the Map Viewer. `X` stops it (the CAMERA panel's Free-look lines have `X stop camera` under `R reset camera`, and the shortcut lists, `H` and `F1` in the launcher, have it under Both cameras). It also stops by itself when the page loses the keyboard or the window (`blur`, or the tab hidden), each frame while the page doesn't have the focus, and in the launcher's pane on any click on the launcher, since a key or mouse button let go outside the page never reaches it and the camera kept flying or turning. A drag ends when its button turns out to have been let go outside the page (the next mouse move comes with that button up). Opening the shortcuts window stops it too. `stopCamera()` clears the keys held and ends the drag.
- rev 75: the camera stays stopped. An auto-repeat of a key the camera has let go of (`e.repeat`) no longer takes the key up again; only a new press does. When the camera was stopped with the key still held (X, a click on the launcher, the page losing the keyboard), the repeats still arriving started it again, and the key's release then went to the launcher, so it flew on. A held key is kept by its lower-case letter (`heldKey`), so a key let go with Shift down (key-up `W` for a `w` pressed before Shift) is let go. `releaseCameraKeys()` lets go of the keys only, and a drag goes on; the launcher calls it when the keyboard went elsewhere (see Launcher). X shows "Camera stopped" in the accent colour beside `H hotkeys` for a moment, as the Map Viewer does (`flash`; `#hint` holds two chips). Pages draw pixel for pixel as before.
- rev 76: a right-click that opens the browser's own menu stops the camera (a `contextmenu` the page doesn't cancel). The page cancels none, so that is any right-click on it. The menu takes the keyboard while it is open, so a key let go then never reached the page and the camera flew on; in the launcher's pane only the key watch (rev 75) let go of it, once the key came up. In the pane the menu is Edge's (Back, Refresh, Inspect...), which tkwebview2 turns on. Pages draw pixel for pixel as before.
- rev 77: a Reset button in the game cvars list's head, at its right, after the "N set" / "all at default" count: it sets every cvar that is set back to its default (`resetCvars`), so the count beside the game cvars button reads "none set" again. Greyed while none is set.
- rev 78: every popup list closes when the window changes size (maximize, restore, a drag of its edge): the surfaces list, which was moved back beside its button, and the game cvars list, which was left where it was (far from its button once the window grew), now close like the animations and attach-to-bone lists.
- rev 79: an attached model is sized by its own .tik's setup `scale` over the host's, as the game multiplies each entity's verts by its own load_scale. Before, it was drawn at its raw size in the host's unscaled space, so a player (`scale 0.52`, from models/player/base/include.txt) on the jeep (`scale 1.33`) was 2.6 times too big. A rifle (0.52) in a player's hand (0.52) is unchanged. The launcher reads the attached .tik's scale (`$include`s too) and passes it as `--attachscale`; the attachment's record carries it as `ls`, and its cache key changed (`attach2|`) so old attachments are rebuilt.
- rev 80: Up / Down move the free-look camera forward and back level with the ground (the view's forward with its height taken out), where W / S follow the view. The keyboard window says so.

## Launcher cache floor (VIEWER_REV_REQUIRED)

VIEWER_REV_REQUIRED is raised to the live VIEWER_REV whenever cached pages or sidecars must be rebuilt.

- rev 3: dead-GL-canvas backdrop fix.
- rev 4: embed-hash boot (in-launcher layout and theme applied before first paint).
- rev 35: Display-panel placement-angle dial (pitch/yaw/roll) replaces the smoke-light slider; the page must read the `#ang=` boot hash.
- rev 36: drawn tick marks on that dial plus a `( pitch yaw roll )` readout.
- rev 37: pages built before the inline-`<script>` escaping and CSP hardening must be rebuilt.
- rev 58: load-time `surface <n> +nodraw` from the tik's `init{server{}}` / `setup{}` blocks; the surfaces `<select>` became a popup that stays open across toggles. Older cached DATA has no `tikNodraw` key.
- rev 59: sidecar animations carry their own `fx.surf` (frame commands the catalogue always had but the sidecar builder discarded). Older sidecars have no fx.
- rev 60: the attach-to-bone `<select>` became a searchable popup.
- rev 62: the setsize line and the placement-angle readout gained pencil editors (`#angEdit`).
- rev 63: `at<key>.js` attachment sidecars. Older ones hold a texture resolved the wrong way (the texture pass was given a .tik path where the tik index wants a .skd path) and carry no shader render hints. `_build_attach` serves existing sidecars straight from disk, so bumping this constant (which gates `_stamp_anim_cache`) is the only thing that clears them.
- rev 64: attachment offsets changed units to engine world units (what a .tik/script `attachmodel` line carries) instead of the viewer's unscaled model units.
- rev 65: attachment sidecars again: a multi-part model (player/human) cached before this holds only its body mesh, and a rigged one holds an unposed, folded skeleton.
- rev 66: pages built before the WebGL fixes never use WebGL and have no renderer toggle.
- rev 67: pages built before this ignore the launcher's renderer setting.
- rev 68: pages built before this don't draw attachments in WebGL.
- rev 69: pages and attachment sidecars built before this draw barbwire_long_pulse with a black background and the pulse_map models untextured.
- rev 70: pages built before this have the old shortcut table, and Esc there closes the viewer along with it.
- rev 71: pages built before this have no game cvars list, and animation sidecars built before this carry no frame radii, which `r_uselod` measures a playing animation by.
- rev 72: pages built before this box an AI by its setsize instead of the box it gives itself as it starts.
- rev 73: pages built before this show an attachment's bone as plain text (no picker) and have no copy button.
- rev 74: pages built before this have no `stopCamera()` for the launcher to call, and no X.
- rev 75: pages built before this have no `releaseCameraKeys()` for the launcher to call, a key's auto-repeats start the camera again after it stopped, and X shows no message.
- rev 76: pages built before this keep flying while a right-click's browser menu is open.
- rev 77: pages built before this have no Reset button in the game cvars list.
- rev 78: pages built before this leave the surfaces and game cvars lists open when the window changes size.
- rev 79: pages built before this draw an attached model at its raw size, without its own or the host's .tik `scale`.
- rev 80: pages built before this move along the view with Up / Down.

## Launcher (mohaa_launcher.py)

- rev 62: saved placement angles are no longer snapped to the four quarter turns; the dial pencil editor accepts any angle and the typed value is kept.
- The self-contained `--app=` standalone-window mode was removed; drag-out and "Open in browser" always use the default browser.
- Pak extraction goes through `_safe_target()`. The old `os.path.join(tmp, *name.split("/"))` let a crafted entry name (`models/x/../../../Startup/pwn.bat`, or a bare `C:` component) write outside the temp workspace.
- The default text editor is seeded as an absolute path, and a config holding a bare command name (`notepad.exe`, `open`, `xdg-open`) is resolved against the system folders and rewritten. A fresh install used to fail with "The saved text editor program is not a valid file" on the first .tik open.
- A cache hit fills the model-details panel from the opened HTML; it used to keep showing the previous model's details.
- An open requested before the pak texture index finishes is queued and fired when the index is ready, so an untextured page is never built and cached.
- Clearing built models also resets the path bar and the remembered build, so Open Viewer can't point at a deleted page.
- Stale `.skb` skelmodel references fall back to the shipped `.skd` twin (flaregun, papers_o, wirecutters), as the engine does.
- `.spr` models given as a full path (`textures/effects/bang.spr` in explosion_tank) resolve to their shader; only basenames under `textures/sprites/` used to work.
- Emitter sprites that can't be built are reported in red in the Output pane instead of silently falling back to a white blob.
- The shader's `spriteScale` is shipped for every spritegen sprite, not just volumetric smoke (muzsprite / `*_spriteflash` were oversized).
- `deformVertexes lightglow` is shipped as a flag, so an `oriented` + lightglow sprite (fire_ring) renders camera-facing instead of as a flat quad that vanished edge-on.
- Attachment rest poses come from `build_anim_catalog` (which follows `$include` and `$path` scopes). The old `idle <file>.skc` regex couldn't find a player model's idle, so attached player models folded in on themselves.
- On-demand animation builds pass one `--animbuild=` with comma-separated ids; passing the flag twice made the second replace the first.
- The keyboard-shortcut window shows launcher and viewer keys side by side, so it fits on a 768px-high screen.
- Updates download the release tag for the version the check reported (`v<version>`), so the files installed are exactly that version; if the tag doesn't exist, the `main` branch zip is used as before.
- View > Viewer renderer (WebGL, the default, or 2D canvas) sets the renderer for every page and switches the open one; it follows the page's own Display > WebGL toggle too.
- The Theme submenu was removed from Options; View > Toggle Dark / Light (Ctrl+T) covers it.
- Pak entries over 192 MB are skipped when extracting to the workspace or reading a `.map`, as they already were for reads through the pak index.
- New yellow Output lines (`note`) for problems that were worked around, such as a missing shader map replaced by a texture found elsewhere in the paks.
- The embedded pane's WebView2 keeps its browser files in `output/webview2` (the `WEBVIEW2_USER_DATA_FOLDER` environment variable, set before the pane is created). tkwebview2 names no folder, so WebView2 created `pythonw.exe.WebView2` beside Python, which fails where Python is installed read-only (`C:\Program Files`) and left the pane blank. A `pythonw.exe.WebView2` folder left beside Python by older versions can be deleted. This applies to both viewers.
- Help > Keyboard shortcuts (`F1`) is a keyboard map (`KeyMapWindow`), the same as the viewer pages' `H` window: a keyboard and mouse with every shortcut coloured by kind, the details of a key on hover (or when you press it), Shift / Ctrl / Alt layers, the views of a table (Free-look, Tag-lock...), a search box and category chips, and the list underneath in columns that each scroll on their own, with a line between rows. Tabs switch between the 3D viewer's keys and the launcher's own (`KEYS_LAUNCHER`); it opens on the viewer's while a page is in the pane, else on the launcher's, or on the tab last picked. Keys pressed in it are looked up and never run (F5 used to reload the paks behind it); Esc or F1 closes it. With old popup windows on it uses the system's colours. It replaces the two side-by-side lists (`HOTKEYS_LAUNCHER`, `HOTKEYS_VIEWER`, `_fill_hotkeys`).
- The keyboard-shortcut window (`F1`) keeps one size on both of its tabs, in both viewers. Switching from the 3D viewer's keys (three columns) to the launcher's (two) left the third column's settings in the grid, so the empty column kept its share of the width and the window grew to about one and a half times as wide. The settings are cleared on each switch, the columns sit between fixed gaps, and each keeps its scrollbar's room while the scrollbar is hidden. The window is as wide as the widest title or category row any tab has, so neither tab changes its size.
- `.lod` files are extracted with the model: they were refused as unsafe entries (an Output line `(skipped unsafe pak entry: ....lod)` on every open of a folder that has one). A `.tik`'s skelmodel and each part it assembles get their own `.lod` beside the `.skd`, where `GetLODFile` reads it.
- A `.tik` open also extracts the animation the `.tik` names `idle` (the last one, as `TIKI_InitTiki` takes it), which characters reach only through `$include`: the page sizes the model by its bounds and measures its level of detail by its radius.
- A click anywhere on the launcher (not on the pane) stops the embedded viewer's camera (`_stop_view_camera`, calling the page's `stopCamera()`), now in the Model Viewer too: it moved from `MapApp` into `App`, which both launchers bind it in.
- The launcher stops the embedded viewer's camera however it takes over (`_watch_camera_stop`, run by `App` and `MapApp`). A right-click on the launcher while W was held left the camera flying after W was let go, in both viewers.
  - A click with any mouse button on a launcher widget stops it (`<ButtonPress-1>` to `-3`, `_stop_view_camera`).
  - A key pressed or let go while the launcher has the keyboard makes the page let go of its keys (`<KeyPress>`, `<KeyRelease>`, `_release_view_keys` calling the page's `releaseCameraKeys()`); a drag or a fly-to in the page goes on. The launcher's own shortcuts still work: Tk runs the most specific binding of the `all` tag, so F1 runs F1's.
  - On Windows the keyboard itself is read every 100 ms while a viewer is open (`GetAsyncKeyState` through `KEY_IS_DOWN`, over the camera keys `CAMERA_VKS`). When the last camera key comes up, wherever its key-up went, the page lets go of its keys (`_poll_camera_keys`). Only that change acts, so a key held in the page is never let go of early.

- The Model Viewer and the Map Viewer share their loaded paks through one list,
  `mohaa_paks.json` beside their settings (`PAKS_SHARED`, `read_shared_paks`,
  `write_shared_paks`).
  - Each program writes the list whenever it adds, removes or clears paks
    (`_paks_changed`).
  - Each starts with that list (its own `pk3s` when there is none yet) if "Remember
    loaded paks" is on.
  - When its window gets the focus, it takes up a list the other changed meanwhile
    (`_paks_watch`, `_paks_follow`), with a line in its output.
- **Updates are found by file, not by version number.** The check used to read only
  `docs/version.txt`, so files pushed without a version bump never reached anyone ("up to
  date" with new files on GitHub). Now (`update_check`):
  - It reads the `main` branch's newest commit, that commit's full file list from the
    tree API (each file's Git blob SHA-1 and size) and its version file, and compares
    every program file in the folder with it: **new** (missing here), **changed**, or
    **removed** (an `UPDATE_RETIRED` file GitHub no longer has). A CRLF checkout of an LF
    file counts as the same (`_blob_matches`).
  - `output/update_manifest.json` keeps each file's fingerprint as last installed or seen
    matching; a file that differs while GitHub still has the recorded copy was changed
    here, so it is listed as kept, not offered.
  - It runs in the background as soon as either program starts (Help > Check for updates
    at startup, on by default, one choice for both programs kept in the manifest). The
    window opens only when something differs; up to date is one dim Output line; offline
    or any failure is the log file only.
  - The two programs update as one: either one's check covers every file in the folder
    (the other viewer's included), the window is titled "MOHAA Model / Map Viewer"
    (`UPDATE_PROGRAM_NAME`; it said "MOHAA Model Viewer" in both), and the Output pane
    says to restart the other viewer if it is open.
  - The window shows both versions and the commit, and lists the files in a scrolling
    box, every file ticked (click one to keep your copy), with Download / Cancel; Close
    when up to date or when the check failed.
  - Download takes the zip of exactly the checked commit and installs only the ticked
    files, each verified against its SHA-1 before anything is written (the old updater
    wrote every file of the zip); backup, staged files and rollback work as before. The
    Output pane lists the full path of every file added, updated or removed, the backup
    folder and what to do next (`_update_report`).
  - Paths from GitHub are refused unless relative and outside `output/`,
    any top-level folder whose name starts with a dot, and any `libs*`, `.git` or
    `__pycache__` folder at any depth (`_update_path_ok`); the old updater skipped those
    folder names only at the top level.
  - The version file is fetched while the file list downloads, and the startup check
    starts 0.3 s after the window opens, so its window comes up as soon as GitHub answers.
  - Privacy notice (both programs, `docs/PRIVACY.md`), README (Updating, Where Your Files
    Go, Privacy) and SECURITY updated for the startup check and the manifest.
- **Old popup windows: ticks over the labels** (Windows, on a scaled display such as a
  laptop's 125% / 150%). Tk reserved no room for a native menu's check / radio mark, so
  the tick covered each label's first letters. On Windows those entries now draw their
  own mark (`_fill_native`, `_native_marks`: a tick or a dot image sized to the menu's
  font, a blank one when off, Tk's indicator off) and the menu's other entries get the
  blank image, so every label starts after the mark.

## Notable fixes (mohaa_view.py)

### Skeleton and animation

- Removed the ankle-ring vertex Z-negate workaround; the ankle helper's skinning frame is now built up-limb in `_solve_helper_world` (flipped 180 degrees about the calf's local Y), which made the negate unnecessary (and harmful on top of the fix).
- `mat_to_localquat` added: baking IK-solved frames with plain `mat_to_quat` stored the transpose of the intended rotation, which twisted/stretched the legs in the JS viewer while isolated renders looked correct.
- Leg IK is a port of `skelBone_IKshoulder` / `IKelbow` / `IKwrist`: thigh and calf share one bend-plane frame, which removed the shin twist/pinch of the earlier shortest-arc swing.
- Leg IK now runs on demand during bone resolution (engine order) instead of after a full FK pass, fixing leg-garment spikes on animations that take their legs from a movement-slot donor.
- SKD morph blocks (`skeletorMorph_t`) are now read instead of skipped; they drive facial blend shapes.
- Rotation-only animation channels (4 numbers) take their translation from the base pose, as the engine's movement slot does. Sidecars cached before this hold only 7-number entries.
- Humanoid rigs (`Bip01 Spine` + `Bip01 Pelvis`) rest on the allied_pilot A-pose template rather than whatever shared idle `.skc` was found first, which had left assembled player models with disconnected limbs.
- The default animation is initialised through `selectAnim` at boot. grenexp_base and similar models used to boot on the bind-pose sentinel, so their effect ran once and Play couldn't restart it.
- `--animbuild=` accumulates ids. It used to assign, so when the launcher appended a facial sibling the body animation was dropped ("build wrote no animation file").
- The attachment build reports how much of the skeleton its bind pose covers, so an unposed attachment is flagged instead of looking like broken geometry.

### .tik parsing

- TikiScript comment stripping removes `//` lines before `/* */` blocks; the old order let banner lines swallow whole animations{} blocks (fx_oceanspray, fx_leaves_blowing).
- `tagemitter` accepts a tag argument, quoted or not. The old regex skipped every tagemitter with a tag, so breath_emitter / breath_steam_emitter showed nothing.
- Comments are stripped before looking for `skelmodel`, so `// Set path to set skelmodel from` is no longer read as a directive (every player/scientist .tik failed with "skelmodel 'from' not found").
- `case` blocks are evaluated like `TIKI_LoadSetupCase`: only the matching branch's skelmodels load. The old flat regex stacked every head mesh of a head .tik at the origin.
- Emitter `avelocity` / `angles` accept `crandom` / `random` / `range` per component; previously `avelocity crandom ...` failed to parse and debris never rotated.
- Effect anchors hidden by `hide` or `surface all +nodraw` are hidden like `rendereffects +dontdraw` ones (fx_cannonsmoke, fx_lowsmoke and fx_nebelwerfer showed a stray model at the origin).
- Retired the load-time emitter schedule built from the `start` anim (e.g. adamspark's emitters pulsed in bursts instead of streaming like the idle in-game entity); emitteron/off windows now apply only when the anim is played.

### Particles and sprites

- Emitter colour is converted to a byte with the engine's wrap (mod 256) instead of being clamped, so adam-hallfire2's `color 4.5 0.2 0` is a dim brown and its x2/x3 emitters near-white; the old clamp gave solid red blobs.
- Spawn shapes are built in MOHAA space. T_CIRCLE rings (higgins, barracks `test`, explosion_tank) used to come out vertical and above the origin.
- `radius` defaults to 0 like the engine; the old fallback of 12 spread water_splash2 out.
- `offset` and `offsetalongaxis` both apply; the old `offset||offsetalongaxis` dropped fireandsmoke's scatter.
- `radialvelocity` replaces the forward velocity and `randvel` adds on top; it used to override `randvel`.
- With no `angles`, a tempmodel inherits the tag/entity axis. All three angles used to be randomised, which sent the mg42 / jeep_30cal muzzle-flash card off in a random direction every shot.
- `spawnrate` is exact: no `max(2, count/life)` floor (`spawnrate 1` flashes fired ~7x too often) and a 300/s ceiling instead of 120/s (blowtorch_cutter's spark fountain).
- One-shot volumetric bursts use SpawnVSSSource's `count x life` puff count (capped by `VSS_BURST_CAP`) instead of a single puff.
- Volumetric `life` only scales the spawn count; puffs fade by density decay. tanksmoke's `life 40` cloud now fades in ~1.5 s as in-game instead of lasting 40 s.
- Without shader info, only an over-bright colour makes a particle additive. An `alpha > 0.45` rule used to turn dark smoke into white orbs.
- `T_SWARM` runs on a fixed tick. It was tied to the browser frame rate (2.5 re-rolls/s at 60 fps against ~5-6.5/s in-game).
- Friction compounds per 10 Hz physics step (`pow(base, dt*10)`). The old per-frame linear form blew up negative friction (electrical_fire's sparks became full-screen bars).
- `scalerate` grows the base scale multiplicatively, and the grown size is no longer clamped to `scalemax` (mortar/mine dirt sprites froze tiny; electric_arc's lightning2 ballooned).
- `fadedelay` is in seconds, not a fraction of life. The old formula made any `fadedelay >= 1` particle invisible from birth (gren_exp rings, bombdirt, dirtplumes, dustclouds).
- animmap sprites are timed from each particle's spawn; `bang.spr` used to start mid-animation.
- No per-sprite screen cap (the old 0.55 x view cap made electric_panelmelt's corona stall before dying).
- Sprite size is texture-proportional (`SPR_K`), replacing the fixed `SPR_UNIT` base and, before it, pure pixel sizing (scale .0625 sprites were ~16x too small). VSS puffs are `texpx x (radius/5) x spritescale` (~64u at radius 10, was ~20u).
- Upright and oriented sprite quads use perspective-correct strips with near-plane clipping and adaptive subdivision. A single affine smeared tall quads (mortar_dirthit) and fixed strip counts flickered.
- Sprites whose shader has no `spritegen` never roll (SPRITE_PARALLEL); electric_panelmelt's coronas used to spin. This also replaced a counter-rotating tcMod special case for explosed.
- Debris chunks multiply the flat shade into the texel instead of painting a black facet over it (black squares around bh_foliage_leaf cards).
- Pending textures skip a frame instead of drawing the fallback, removing first-play white flashes (bh_wood_piece, bh_carpet_* puffs).
- The ground grid sits at the lower of the old radius heuristic and the bind-pose mesh floor, so characters' boots no longer sink into it.

### Viewer UI

- The unused `sprite` Display button was removed; it never gated particles, only autosprite surfaces, which now always billboard.
- The setsize line lives outside `#stats`, so an animation streaming in can't wipe an open editor, and the pencil always switches the Setsizes box on.
- The Texture toggle follows the live surface list, so an attachment with its own texture can be shown on an untextured host (rev 63).
- The effect clock can start after load, so an attached muzzle flash animates on a static model (rev 63).
- Attachments bind on the path the launcher names. The old tik-to-skd name guess never matched static_airtank (submodels/AIRTANK.skd), so it never appeared.
- User surface hides are tracked separately from the .tik's spawn state and the animation's commands, so Reset and animation changes keep them.
- The pop-up lists capture keys while open (the global hotkeys would otherwise toggle Display buttons while typing a filter), and clicks inside a list no longer close it.
- The surfaces panel initialises after the bindings it reads; calling it earlier threw inside a try/catch and left an empty menu.
- A failed animation build shows the `.skc` path, not just the animation name.
- Pages are opened with `Path.as_uri()`; the old `"file://"+path` broke on Windows drive letters and on paths with `#`, `%` or non-ASCII characters.
- Typing a value into an attachment's boxes and then clicking one of its buttons works on the first click. Committing the value rebuilt the attachment rows, which replaced the button between its mousedown and mouseup, so the click was lost (x and the model picker needed a second click); a commit now only re-poses the model (rev 73).

## Textures and shaders (mohaa_textures.py)

- Additive sprites use premultiply compensation (`_gl1_lut`) instead of their native alpha or flattened alpha. Native alpha under-lit sparks (~0.5x size) and flattening punched opaque black squares into the backdrop (corona boxes).
- The `.shader` block scanner is linear-time (explicit `pos` matching). Slicing the remaining text per block was O(n^2) and the name pattern could backtrack.
- The animation cache id tries `md5(usedforsecurity=False)` and falls back to plain md5, then blake2s, so FIPS-mode systems don't lose the animation catalogue.
- A pulse shader's base stage keeps its alpha when it blends (bplane_pulse / bspindle_pulse were encoded as opaque JPEGs, so barbwire_long_pulse drew a black background) and carries its cull, alphaFunc and distFade hints like the plain shader. distFade near/range are per shader, so the last `alphaGen distFade` in the block applies to every stage that uses it.
- A shader map missing from the paks falls back to the shader's `qer_editorimage`, then to a texture of the same file name elsewhere in the paks, and the Output pane says so (red for the miss, yellow for the stand-in). The pulse_map1-4 shaders (mapfrance, mapcarentan, mapstlo, mapstrehaia) point at `textures/models/items/`, but their textures ship in `textures/models/maps/`; in-game they are untextured. A pulse surface with a missing base used to be reported as textured.

## Windows scripts (.bat)

Changes to `python_installer_updater.bat` unless noted.

- The user's PATH is no longer hand-edited. The old script read the user PATH with `[Environment]::GetEnvironmentVariable` (which expands `%VAR%` references) and wrote the expanded text back, permanently flattening `REG_EXPAND_SZ` entries such as `%USERPROFILE%\...` with no backup. It also stripped any entry ending in `\PythonNN`, including unrelated toolchains. Python's own installer now sets PATH (`PrependPath=1`).
- Every `if <cond> cmd1 & cmd2` is parenthesised. `&` is a command separator, so `if X endlocal & exit /b 1` ran the `exit` unconditionally; this made the old `:compare_versions` always report "older" and re-download Python on every run.
- Paths are passed to PowerShell as arguments instead of being pasted into single-quoted strings. A path containing an apostrophe (`C:\Users\O'Brien\...`) used to end the string early and have the rest parsed as code.
- The download is pinned to TLS 1.2 and the installer's Authenticode signature is verified before it runs.
- The Python version is chosen for the running Windows release (3.8.10 on Windows 7, 3.11.9 on Windows 8/8.1, the latest release on Windows 10/11); Python 3.9+ refuses to install on Windows 7, so the old "always fetch latest" failed there.
- CPU architecture is detected (x64 / ARM64 / x86) instead of assuming amd64, and Pillow is version-checked (>= 10.3) rather than merely imported.
- Microsoft Store execution aliases are no longer deleted (a system-wide change outside the program's remit); the interpreter search skips them instead.
- An existing Python install must be 3.8 or newer (Pillow 10.3 needs it; 3.7 used to pass and then fail to get Pillow), and the closing message names the current RUN .bat.
- The RUN .bat no longer sets an unused `PYSCRIPT` variable.
- Fixed the installer closing the moment it opened. Its Windows-version probe passed PowerShell a string with `\"` inside a `FOR /F` command; cmd has no `\"` escape, so the `)` in `$($v.Major)` ended the command list and cmd exited with a syntax error. The probe now reads `[Environment]::OSVersion.Version.ToString()`, with every parenthesis inside the quotes.
- The RUN .bat checks everything before starting the launcher: it uses the py launcher's default Python if that is 3.8+ with tkinter, otherwise the newest suitable one on PATH or in the default install folders (so a Python installed moments ago is found without a new window), and if there is none it explains why (none, too old, or no tkinter) and asks Y to run the installer or N to close. It then installs Pillow and the embedded-pane packages if missing (the latter only on Windows 8.1+), reports a missing WebView2 Runtime, and starts the launcher with the `pythonw.exe` beside the chosen Python, so the launcher always runs on the interpreter that has the packages. Also fixed: its Pillow message echoed `(>=10.3)` unescaped, which redirected the text into a file named `=10.3)`.
- The installer accepts `/fromrun`, which skips its closing pause and PATH note when the RUN .bat calls it.
- The installer serves both viewers (both RUN .bat files call it the same way) and looks for Python where the RUN .bat files do: the py launcher's default first, then PATH, then the per-user and all-users install folders (`%ProgramFiles%\Python3*` is new).
- Its Microsoft Store alias check never matched: `echo !CAND! | find` runs on a pipe, where delayed expansion is off, so `find` saw the literal text `!CAND!`; it now pipes `%~1`. It also read each version through `for /f`, which hands the command to `cmd /c` and mangles a quoted path containing `(`, `)` or `&`; Python is now run directly and its output read back with `set /p`.
- After installing, it finds the new Python with the same search, so per-user folders with a `-32` or `-arm64` suffix are found too (it only tried `Python3XY`), and it reports the installer's exit code when that isn't 0.
- Python is installed with `InstallLauncherAllUsers=0`. The py launcher's all-users default needs administrator rights, so the otherwise per-user quiet install could stop at a UAC prompt.
- Messages say "models and maps" and the closing note names both RUN .bat files.

## Map Viewer (October 2026)

- First version of the MOHAA Map Viewer: `RUN -- Medal of Honor Map Viewer.bat` and
  `bin/mohaa_map_launcher.py`, `mohaa_map_view.py`, `mohaa_map_page.py`, `mohaa_bsp.py`,
  `mohaa_entdefs.py`. It opens `.bsp` files (turned back into `.map` source by its own
  decompiler) and `.map` files in a WebGL2 viewer with Free-look and Radiant-look cameras,
  info cards for any clicked face or entity, same-kind selection, find, and MOHRadiant's
  filters. Details in [map-viewer.md](map-viewer.md).
- `MAP_VIEWER_REV` 1, `MAP_VIEWER_REV_REQUIRED` 1, `INDEX_VERSION` 2.
- The Model Viewer's files are unchanged: the map launcher subclasses `mohaa_launcher.App`.
- Map Viewer page rev 2 (`MAP_VIEWER_REV` 2, `MAP_VIEWER_REV_REQUIRED` 2,
  `INDEX_VERSION` 4):
  - The game's own lighting. A `.bsp` now opens lit the way the game lights it: the
    compiled polygons with their lightmaps (brightened like `R_ColorShiftLightingBytes`
    with `r_mapOverBrightBits 1`), vertex light where the engine uses it, patches and
    terrain with their lightmap pages, static props with their baked vertex light, other
    models with the light grid at their origin, and the sky box (`skyParms` far box)
    behind the sky brushes. Show > **Full Brightness** (B), off by default, switches back
    to MOHRadiant's look. A `.map` has no compiled light, so the button is disabled there.
    Water, slime and lava keep their editor picture at Full Brightness (as MOHRadiant
    shows them) but are drawn with the shader's own picture, solid unless the shader
    blends, with the game's lighting.
  - See-through editor brushes (hint, clip, trigger, nodraw...) are drawn one-sided as
    MOHRadiant draws them: looking through a hint brush no longer shows the letters of
    its far side. With the camera inside such a brush, its inner sides are drawn instead.
  - Caulk is pushed half a unit back in depth, so it no longer sparkles along the corner
    where a wall meets the caulked end of the next brush.
  - With Fog on, everything past the fog's far end is the fog colour.
  - A brush entity whose faces are all filtered out (a trigger with Triggers off) loses
    its label, setsize box and target links too.
  - The FOV slider runs from 60 to 150 (was 30 to 120).
  - A shader's picture is the last opaque stage it draws (the stage that covers the
    surface), not its first stage: frenchfloor_wood1 showed `poster4` from its
    environment-map stage. The cached shader index is rebuilt for this.
  - The decompiler finds a face's draw surface through a spatial index instead of a scan
    of every surface on the plane, so large maps decompile much faster. The output is the
    same apart from rare ties between two equally good surfaces.
- Map Viewer page rev 3 (`MAP_VIEWER_REV` 3, `MAP_VIEWER_REV_REQUIRED` 3,
  `INDEX_VERSION` 5):
  - With the game's lighting, a surface's picture is drawn the way its shader stage
    draws it in game: the stage's `tcMod scale` (`RB_CalcScaleTexCoords`; the Omaha sea
    was one stretched tile, it now repeats 16 x 22 times as in game), its `alphaGen`
    (`const`, the `sCoord` / `tCoord` fades of `RB_CalcAlphaFromTexCoords` that make the
    shoreline see-through toward the beach, vertex alpha), and `depthWrite` on a blended
    stage (the surf hides what is under it).
  - See-through surfaces are drawn in layers: the game's own (water, glass, glows), then
    the models', then the editor's volumes (triggers, clips, hints, nodraw). Water used
    to be drawn after the triggers and painted over every trigger face above it.
  - The picture a shader shows: a stage that multiplies its texture by the lightmap
    (`map X` / `nextBundle` / `map $lightmap`) is the surface's own texture, then the
    stage drawing the `qer_editorimage` (unless it is a glow added on top), then the last
    solid stage; reflection stages (`tcGen environment`) count only when nothing else is
    left. Snow shaders that draw a sparkle layer first now show their snow, and
    cathedral walls, bookcases and broken windows no longer show their gold or sky
    reflection map. `clampmapx` / `clampmapy` stages are read too.
- Map Viewer page rev 4 (`MAP_VIEWER_REV` 4, `MAP_VIEWER_REV_REQUIRED` 4): lines are
  hidden behind walls. X-ray used to draw every setsize box, target link and facing
  arrow through walls, and the link arrowheads were painted over the 3D view, so a wall
  in front of a group of path nodes showed a web of lines and triangles. Now only the
  selection's own outline, box, links and arrow show through walls (with X-ray on), and
  the arrowheads are drawn in 3D, camera-facing, hidden by walls like their lines.
  Labels still show through walls.
- Map Viewer page rev 5 (`MAP_VIEWER_REV` 5, `MAP_VIEWER_REV_REQUIRED` 5): point-entity
  boxes are coloured the way MOHRadiant's camera colours them (read from its brush
  drawing in `mohradiant.exe`):
  - `info_pathnode` looks as it does in MOHRadiant, which has no definition for the
    class ("Not found in source.") and draws its stand-in: a dark green 16-unit cube on
    the origin. The viewer drew the magenta 32 x 32 x 32 box from entdefs' navigate.cpp.
    A node with a `"targetname"` is pink (MOHRadiant turns an `info_path...` class's
    colour inside out when it has one; `"target"` and `"$targetname"` don't count), and
    a `"_color"` key paints the box flat (the cyan friendlynodes).
  - A path node with AI flags gets MOHRadiant's thick outline by its spawnflags, first
    match: COVER green, CORNER_LEFT yellow, CORNER_RIGHT yellow-green, SNIPER red, CRATE
    dark red, CONCEALMENT blue, DUCK cyan; black for flags that don't go together
    (`IsValidPathnode` in navigate.cpp, whose `ai_editmode` node colours are the same).
    A node's info card says which colours it has and why.
  - Box sides are shaded as MOHRadiant shades them (`SetShadeForPlane`: 0.6 facing x,
    0.8 facing y, 1.0 up and down), and any other point entity with a `"_color"` key
    (`info_waypoint`, `script_origin`...) is drawn flat in that colour.
- Map Viewer page rev 6 (`MAP_VIEWER_REV` 6, `MAP_VIEWER_REV_REQUIRED` 6):
  - Every point entity whose class is defined in the game code (code/*.cpp in
    entdefs.pk3) is drawn as MOHRadiant draws it, as its "Not found in source." stand-in:
    a dark green 16-unit cube on the origin. Player starts were tall 32 x 32 x 96 boxes;
    script origins, spline paths, grenade hints and waypoints change the same way.
    Classes defined in a .tik keep their definition's colour and box.
  - Facing arrows are MOHRadiant's (`Brush_DrawFacingAngle`): white, 4 pixels wide, from
    the middle of the box out to 2.5 times its half-width, with a head that opens up and
    down. They were thin lines in the entity's colour from the floor.
  - A legend: `L` in the viewer (or the new "L legend" chip next to "H hotkeys", or the
    Legend button in the info card of a node), and Help > Legend (`F2`) in the launcher.
    It lists the path-node box and border colours, the entity markers, and every editor
    surface (caulk, the clips, trigger, hint, vis, skip, areaportal, origin, nodraw,
    ladder, sky, liquids...) with its picture and what it does in game. Both read one
    table, `LEGEND` in mohaa_map_view.py; the page carries its editor pictures.
  - The viewer's theme key moved from `L` to `T`.
- Map Viewer page rev 7 (`MAP_VIEWER_REV` 7, `MAP_VIEWER_REV_REQUIRED` 7): hovering a
  model or a marker outlines its box in the accent colour, as hovering a brush outlines
  its edges; until now only a click showed an entity's (red) box. Selecting what is
  under the mouse takes its hover outline away. The legend lists the hover outline too.
- Map Viewer page rev 8 (`MAP_VIEWER_REV` 8, `MAP_VIEWER_REV_REQUIRED` 8): the sky.
  - The game's sky is drawn behind everything, as `RB_StageIteratorSky` draws it
    (`qglDepthRange(1, 1)` in `tr_sky.c`), so whatever is behind a sky brush shows
    through it, as in game. It used to be painted on the sky brush and hide what was
    behind. The sky box now also shows with Full Brightness on and on `.map` pages; it
    used to need the game's lighting.
  - Simple Sky (`K`, a new button beside Full Brightness, off by default) draws sky
    brushes as MOHRadiant does: solid, with the shader's picture tiled. Editor look turns
    it on, In-game look off; it is remembered with the other options.
  - The Sky filter has a key, `Ctrl+K`, and shows or hides sky brushes completely.
  - Where only the game's sky is under the mouse, a click (or the hover outline) goes to
    the nearest sky brush.
  - Sky shaders use their editor picture (`qer_editorimage`, else the image named after
    the shader, such as `textures/sky/africanight.jpg`) instead of their first stage's
    picture. Africanight's is a dark additive cloud layer, so its sky brushes looked
    black.
  - The decompiler writes `0 0 0 1 1` on sky faces, as EA's sources do. A sky polygon's
    texture coordinates are laid out on their own, not projected from the face, so the
    fitted alignment was meaningless (`19 58 180 172.624994 -59.500001`).
  - The legend's Sky row and the launcher's shortcut list (`F1`) list `Ctrl+K` and `K`.
- Map Viewer page rev 9 (`MAP_VIEWER_REV` 9, `MAP_VIEWER_REV_REQUIRED` 9):
  - Editor look also turns Full Brightness on (MOHRadiant is always full bright), and
    In-game look turns it off (the game's own lighting), as they already did Simple Sky.
  - Ctrl+Alt+click selects the whole path through an entity: everything its `"target"`
    chain leads to and everything whose target leads to it, so a path node in the middle
    of a chain selects the whole chain (forks and loops included; Shift adds the path to
    the selection). The Links section of an entity's info card offers the same as a link.
  - Ctrl+Shift+click shows the clicked face's texture, as middle-click does (in Radiant,
    Ctrl+Shift+click selects a single face). Middle-click didn't work on Windows,
    although it does in Chromium tests. A likely cause is the mouse moving a few pixels
    as the wheel is pressed, which turned the click into a middle-drag, so a middle
    click now has 10 pixels of slack instead of 4. Ctrl+Shift+click on a model or
    marker, which has no face, says so instead of showing "Nothing selected".
  - The Radiant-look camera hints show `Shift` fast and `Ctrl` grid step, like Free-look's
    `Shift` fast; both hint blocks were regrouped so no line wraps in the middle.
  - The shortcut list (`H`), the launcher's (`F1`) and the Radiant-look button's tooltip
    list the new clicks and `Shift`.
- Map Viewer page rev 10 (`MAP_VIEWER_REV` 10, `MAP_VIEWER_REV_REQUIRED` 10): looking
  around follows the camera tilt (Q / E), as the Model Viewer's free-look does. Mouse
  look, the arrow keys, A / Z and the Radiant-look right-drag turn used to change yaw and
  pitch as if the camera weren't tilted, so dragging down on a tilted screen looked off to
  the side (at 90 degrees of tilt, entirely sideways). The movement is now rotated by the
  roll first (`lookBy`). Space / C rise along the tilted screen's up instead of straight
  up; A / D already strafed along its right. The camera hints in the panel list one key
  per row, with End and a spacer row (laid out by hand in mohaa_map_page.py).
- Damaged files and cleanup (October 2026, no page rev change; all 54 retail maps
  decompile byte for byte as before):
  - The `.bsp` size check counts the 29 lump entries that are always read.
  - A brush with more sides than q3map writes (300, `MAX_BUILD_SIDES`) is skipped as
    damaged.
  - A face spanning more cells of the decompiler's spatial index than there are filled
    cells (a huge sky face, or an unclosed brush in a damaged file) walks the filled cells
    instead of every empty one in its bounds.
  - NaN or infinite numbers in a damaged `.bsp` (planes, vertices, texture fits, static
    model origins) are skipped or written as 0; they used to crash the decompiler. A file
    that still breaks the reader stops with "looks damaged" (exit code 5) instead of a
    traceback, and `mohaa_bsp.py` on its own does the same (exit code 3). Checked with
    randomly corrupted copies of retail maps.
  - `image_dims` returns None for a damaged image header instead of raising.
  - The page refuses a `terrainDef` past 257 x 257 points and a patch over the engine's
    129-point grid limit (`MAX_GRID_SIZE`, `cm_patch.c`), so a crafted `.map` can't make
    it allocate without bound. Like other broken primitives, they're listed as warnings.
  - `.dcl` files (binary decal data) are listed as map data instead of opening in the
    text editor, where they showed as garbage.
  - `mohaa_map_view.py` prints its usage when run without arguments.
- Map Viewer page rev 11 (`MAP_VIEWER_REV` 11, `MAP_VIEWER_REV_REQUIRED` 11,
  `INDEX_VERSION` 6): trees no longer draw their long-range stand-in. MOHAA's tree models
  carry a flat card of the whole tree (`deformVertexes autoSprite2` with `alphaGen
  oneMinusDistFade`) that the game fades in only far away, as the tree's own leaf cards
  fade out (`alphaGen distFade`). The page draws the whole tree at any distance, so the
  card was drawn on top of it, turned to face the camera on every axis (a top-down view
  showed side-on trunks). Model surfaces with such a shader are now left out of the page
  (19 shaders, used by 12 tree and palm models in the retail paks); the build log counts
  them. The shader index records the pairing (`lod`), hence the new `INDEX_VERSION`.
- Map Viewer page rev 12 (`MAP_VIEWER_REV` 12, `MAP_VIEWER_REV_REQUIRED` 12):
  - The flat tree pictures some maps stand beside their trees
    (`textures/misc_outside/commontreeshadow`: `nodraw`, `alphashadow`, `nonsolid`) are
    shadow casters: world brushes the map compiler uses to give a tree its shadow, never
    drawn in game. Their texture is nodraw but in no editor group, so they were filed as
    ordinary (detail) world brushes: they stayed in the In-game look, and no Show button
    hid them. They aren't part of the trees, so hiding the trees left them too. A nodraw
    texture outside the other editor groups now counts as Nodraw, so the Nodraw button
    and the In-game look hide them (m4l1, m4l2, m5l1b and mohdm1 use them). The legend
    has a row for them.
  - Show > **Simple models** (`M`, beside Simple Sky, off by default, remembered) draws
    each tree that has a sprite version as that sprite alone, as the game draws trees far
    away. It replaces the Static models filter, which did what Models already does
    (static props still hide with Models and Entities); a saved setting that hid only
    static models is cleared on load. The sprite (the long-range card left out since rev
    11) is back in the page, marked `TF_LOD`, and is drawn the way `deformVertexes
    autoSprite2` draws it (`Autosprite2Deform` in `tr_shade_calc.c`): each quad turns about
    its long axis to face the camera, so the tree stays upright. It is lit like the rest
    of its static prop, can be clicked, and hides with its tree (Models, Entities, Hide).
    Models with no sprite version (bushes, props) don't change.
  - A selected model's red tint follows what is drawn of it: alpha-tested leaves and the
    sprite are tinted, not their whole cards.
  - The build log counts the models with a sprite version instead of the sprites left out.
- Map Viewer page rev 13 (`MAP_VIEWER_REV` 13, `MAP_VIEWER_REV_REQUIRED` 13,
  `INDEX_VERSION` 7): the sky's cloud layers. A sky shader's stages are drawn over its far
  box as `R_BuildCloudData` draws them, so the clouds of `textures/sky/africanight` (m1l1,
  m1l2a/b, m6l3b, mohdm7) drift across the night sky as in game. Texture coordinates
  come from each pixel's direction met with a sphere 4096 units in radius whose top is
  the `skyParms` cloud height above the eye (`R_InitSkyTexCoords`); each stage keeps its
  blendFunc, alphaFunc, rgbGen, alphaGen (including `skyAlpha`) and tcMods (`scroll`,
  `scale`, `rotate`, `transform`, `stretch`, `offset`, `wavetrans` / `wavetrant`), worked
  out each frame. No new button: Simple Sky and Fog turn them off with the game's sky.
  Moving clouds redraw the view up to 30 times a second while some sky is in view; an
  occlusion query on the sky tells when none is, and the redrawing then stops until the
  view changes. A sky without clouds uses the same program as before, so it costs nothing
  extra. The shader index keeps the cloud height and stages, hence the new
  `INDEX_VERSION`, and the build log counts the cloud layers.
- Map Viewer page rev 14 (`MAP_VIEWER_REV` 14, `MAP_VIEWER_REV_REQUIRED` 14):
  - The legend lists the editor surfaces it was missing: `common/rain`, the volume of a
    `func_rain` entity (8 retail maps), and `common/caulksky`, sky with no sky box (15
    maps; the game clears it to the fog colour, `RB_BeginDrawingView` in
    `tr_backend.c`, or leaves the last frame there on a map without fog). It also has
    rows for the setsize boxes (`4`) and for the flat grey of a texture the paks don't
    have. A check of every texture in the 54 retail maps and the sample `.map` sources
    found no other editor surface missing; `common/black` and `switchflat` are drawn
    textures.
  - Both legends (`L` and Help > Legend, `F2`) show one column per section (AI path
    nodes, entities, brushes and editor surfaces), each scrolling on its own under its
    title. The page's legend is 640 px tall (at most 86% of the view; a narrow window
    stacks the columns). The launcher's opens 640 px tall at most, never taller than the
    launcher window, and can be resized; the mouse wheel scrolls the column under the
    pointer, and a column's scroll bar shows only while it has more than fits.
  - A **Same path** button beside Same kind selects the whole path through the selected
    entity, as Ctrl+Alt+click does. It shows when the entity's `"target"` leads
    somewhere or something targets it (for several selected entities, the one last
    clicked).
  - The shortcut lists (`H`, and `F1` in the launcher) name the Same kind and Same path
    buttons.
- Map Viewer page rev 15 (`MAP_VIEWER_REV` 15, `MAP_VIEWER_REV_REQUIRED` 15): blocks the
  page can't read.
  - Spearhead's `t1l1` and `t1l1_sml` showed "1 unreadable block(s) skipped". The block is
    the one brush of entity 1072 (`script_object`, `$targetname` `tracer_1`): its shader in
    the `.bsp` is `textures/(0`, a texture name q3map took from EA's map source. The
    decompiler writes it back as it is; the page's tokenizer split it into `(` and `0` and
    gave up on the brush. A texture name is now one word, as q3map and MOHRadiant read it
    (`GetToken` stops only at white space), so the brush loads (drawn flat grey: no such
    texture). Every other map checked reads exactly as before: the 54 retail Allied
    Assault maps, the other 34 Spearhead maps and the 17 sample `.map` sources.
  - The red line now says which blocks: it opens a card listing each skipped block with
    its entity (linked, unless it is part of the world), the brush, patch or terrain
    block, its line in the `.map` (the decompiled one for a `.bsp`), the reason and the
    line itself. In the launcher's pane the page also sends the list to the Output
    console, in red.
  - After a block it can't read, the reader carries on past the `}` that closes that
    block. It used to stop at the first `}` it met, which inside a patch or terrain block
    is the inner one: the entity then ended early, and everything after it was read as
    new entities (a test copy of m1l1 with a damaged patch listed 616 errors and 613
    entities too many; now the patch is one error and the entity count is right).
  - Messages say what was found instead of a text offset (`expected "(" but found "0"`).
- Map Viewer page rev 16 (`MAP_VIEWER_REV` 16, `MAP_VIEWER_REV_REQUIRED` 16):
  - `X` stops the camera, and the Camera panel lists it. The camera also stops when the
    page loses the keyboard or the window, while the page doesn't have the focus, when a
    drag's mouse button was let go outside the page, and on any click on the launcher
    while the map is in its pane. A key or button let go outside the page never reached
    it, so the camera kept moving (or turning with the mouse) until the next click in it.
  - Show buttons of their own for Rain (`Ctrl+I`, `common/rain`, hidden at first, also in
    the Editor look) and Foliage clips (`Ctrl+G`, `common/foliageclip`, apart from
    Clips); Nodraw has a key, `Ctrl+O`. The In-game look hides both new groups. Saved
    options from before start with Rain hidden. The legend shows the keys.
  - The Entities button stays on (dashed) while only some of its kinds are hidden by their
    own buttons (AI nodes, Lights, Models, Paths, Point ents), and its tooltip names them;
    it used to look off. Details was never one of them.
  - `Ctrl+Z` (and an Undo button beside Show all) undoes the last Hide or Show all, one
    step at a time.
  - Open beside Copy on an info card's `.map source`: the `.map` in the Text Editor at
    that line (in the launcher's pane), or as text in a new tab (in a browser).
  - The map's stats count real entities (an entity number in game, against MOHAA's 1024),
    simple ones and static props; so do the launcher's map details and the build log
    (`entity_kind` in mohaa_entdefs.py, from OpenMoHAA's class tree). Static props of a
    `.bsp` are now found by the decompiler's static-model index, not the `static_` prefix,
    which some lack (24 in Spearhead's t2l4), so they also lose their labels as other
    static props do.
  - Find / Classes: clicking a class row anywhere opens its list (it took the arrow), and
    hidden entities show red, a partly hidden class yellow with its hidden count.
  - Shortcut lists (`H`, launcher `F1`): `X`, `Ctrl+Z`, `Ctrl+O / I / G`.
  - The launcher shows the builder's `!` lines in red as warnings; they used to end the
    build's status as an error.
- Map Viewer page rev 17 (`MAP_VIEWER_REV` 17, `MAP_VIEWER_REV_REQUIRED` 17): the
  keyboard shortcuts.
  - The shortcut windows (`H` in the viewer, Help > Keyboard shortcuts `F1` in the
    launcher) are a keyboard map, as in Adobe Audition: a keyboard and a mouse with every
    key the viewer uses coloured by kind (camera, selecting, show / hide, display,
    window), with its short name on the key. Hovering a key, or pressing it, lists
    everything it does with every modifier and in which camera; Shift, Ctrl and Alt
    (clicked, or held) show their layer of the keyboard, and Free-look / Radiant-look
    switch the camera keys (the viewer opens on the camera in use). A search box and the
    category chips narrow it down. The list underneath has three columns that each scroll
    on their own, with a line between rows; hovering a row rings its keys (in their
    layer), and clicking a key finds its rows. While the window is open, keys are looked
    up instead of acting on the map; Esc, H or `?` closes it. Both windows read one table,
    `MAP_VIEWER_KEYS` in mohaa_map_view.py; the page's window is the Model Viewer's
    (`KEYS_JS` / `KEYS_CSS` in mohaa_view.py), the launcher's is `KeyMapWindow`.
  - The All, In-game look and Editor look buttons have keys, shown on them: `Ctrl+A`,
    `G` and `Shift+G`. `Ctrl+A` in the Find box still selects its text.
  - The Editor look tooltip says it hides rain too (it has since rev 16).
- Map Viewer page rev 18 (`MAP_VIEWER_REV` 18, `MAP_VIEWER_REV_REQUIRED` 18): the game's
  debugging cvars.
  - A **game cvars** list under Display, below backdrop (or `` ` ``, the game's console
    key): `r_showtris 1 / 2 / 3`, `cm_noAreas 1` and `ai_showroutes 1`, with number boxes
    for `ai_showroutes_distance` (1000) and `ai_fallheight` (96); each row's tooltip says
    what it does. A click on a row sets it, a second click puts it back to the game's
    default. The filter box doubles as the console: `r_showtris 2` then Enter sets a cvar,
    and a name alone answers as the game does (`"ai_fallheight" is:"96" default:"96"`).
    The list's foot shows the camera's cluster and area in the game's BSP tree, what is
    drawn from there, and where the path file came from. The cvars that are set are named
    beside the button and remembered with the other options. A row the page can't do is
    greyed out with the reason: r_showtris needs a `.bsp` (a `.map` has no PVS yet), and
    ai_showroutes needs the map's `.pth`.
  - `r_showtris` outlines every triangle the game draws from where the camera is
    (`DrawTris` in `tr_shade.c`; in game it also needs `developer 1`). At 1 the outlines
    are hidden behind walls. At 2 they show through walls, with an axis cross at the
    origin of the world and of each brush entity and model drawn (red up, green along y,
    blue a diagonal: the engine's own slip). At 3 only the crosses are drawn. What gets
    outlined follows the renderer:
    - the camera's leaf and cluster (`R_PointInLeaf`), that cluster's row of the vis lump
      and the areas joined to the camera's (`R_MarkLeaves`);
    - the farplane (worldspawn `farplane` and `farplane_cull`);
    - faces turned away from the camera dropped, with 8 units of slack (`R_CullSurface`);
    - curved patches with only the rows and columns their distance allows
      (`r_lodCurveError` 250, on the grid `R_SubdividePatchToGrid` makes with
      `r_subdivisions` 3);
    - terrain blocks and static props listed by the kept leafs;
    - the brush entities and models the server sends (`sv_snapshot.c`): a cluster their
      box touches in the PVS, and their area joined to the camera's.

    Step out of a bunker and the rest of the map comes in at once, as in game.
  - `cm_noAreas 1` counts every area portal as open. Without it, the level is as it
    starts: every door shut except those that start open (`func_door`,
    `func_rotatingdoor` and `script_door` with spawnflags 1). So the rooms behind a shut
    door aren't drawn even when they are in the PVS.
  - `ai_showroutes 1` draws the connections the AI can walk between path nodes, as
    `DrawAllConnections` in `navigate.cpp` draws them, for the nodes within
    `ai_showroutes_distance` of the camera:
    - a green line 36 units up for a connection both ways;
    - a red arrowhead 16 units along a one-way connection (the way back drops further
      than `ai_fallheight`);
    - a red X on a node with no connections;
    - a blue circle on a DONT_LINK node.

    The connections come from the map's `.pth` (`maps/<map>.pth` in the paks, else the
    file beside the map), read as the game reads it (`navigate.cpp`, `archive.cpp`, and
    the LZ77 packing of `lz77.cpp`); Allied Assault and Spearhead files both work. Node i
    is the map's i-th `info_pathnode`. The list warns when the counts differ: the `.pth`
    was made for another version of the map, and the game rebuilds it.
  - A path node's info card has an **AI paths** section: the node's number in the `.pth`,
    the point where the game dropped it to the floor, and the nodes it connects to (both
    ways, one way to, one way from), each a link with its drop.
  - The legend has rows for the ai_showroutes lines and the r_showtris outlines and
    crosses. The shortcut lists (`H`, and `F1` in the launcher) have `` ` ``.
  - The Free-look camera hints say `mouse wheel = move`, and the blank row under the
    camera hints is gone.
  - The cvars' lines are cut at the near plane in the vertex shader when one end is
    behind the camera. The headless test renderer (SwiftShader) dropped such lines
    entirely, so walls lost their outlines up close.
  - The build adds what these need to the page:
    - `vis_payload`: the BSP tree, the leafs, the vis lump and the lines of every surface
      the game draws, using `Bsp.vis_tree()` and the patch tessellation
      `subdivide_patch` in mohaa_bsp.py;
    - `paths_payload`: the path file, using `read_path_file` in mohaa_bsp.py.

    m5l1a's page grows by about 0.6 MB.
- Map Viewer page rev 19 (`MAP_VIEWER_REV` 19, `MAP_VIEWER_REV_REQUIRED` 19):
  - The decompiler gives a ladder's and a rotating door's origin brush the shape EA's own
    map sources give it, and MOHRadiant shows: a thin column from the bottom of the entity
    up through its origin and as far again above it. A `func_ladder`'s is 4 units across
    and marks the line the player climbs (`FuncLadder` puts the player 16 units in front
    of it); a `func_rotatingdoor`'s is 8 across and marks the hinge. They were 16-unit
    cubes. Every ladder now gets its column, even one whose origin is the centre of its
    brushes, where no origin brush was written before. The column is centred on the
    origin, so the map compiles back to the same origin. In the 54 retail maps only these
    origin brushes change (275 reshaped, 4 added). Of the 58 columns in EA's sources
    (mohdm6, mohdm7, obj_team2, obj_team4), 56 come back exactly; the other two are a unit
    taller, because their centre was on a half unit.
  - The game cvars list says when a map has no AI path nodes at all, instead of saying its
    path file is missing.
- Map Viewer page rev 20 (`MAP_VIEWER_REV` 20, `MAP_VIEWER_REV_REQUIRED` 20): the Find
  lists and the Selection panel.
  - Double-clicking a class in Find > Classes leaves its list of entities open and flies to
    the class. The first click rebuilds the list, so the browser could count the second
    click as a new single click: that closed the list again, and the fly-to never came.
    A second click on the same class or texture row within half a second now counts as the
    double-click.
  - Shift+click a coloured square in the Find lists to hide that entity, or every entity of
    that class; Shift+click it again to show them. It goes on the Hide stack, so Ctrl+Z
    undoes it. Entities that a Show button hides stay hidden, and the message names the
    button.
  - Each tab's counts and hints sit above a line, with the list in a section of its own
    under it. The Classes tab gives the counts and two hints on separate lines, and
    Results now shows how many were found.
  - **Same targetname** (after Same kind and Same path, or `$`, that is Shift+4) selects
    every entity with the selected entity's targetname: the group a script reaches as
    `$name`. It shows when another entity shares the name. The shortcut lists (`H`, and
    `F1` in the launcher) have `$` and the Shift+click on a square.
- Map Viewer page rev 21 (`MAP_VIEWER_REV` 21, `MAP_VIEWER_REV_REQUIRED` 21): doors open
  and close as in game.
  - **Open door** (in Selection, after Same targetname, or `O`) opens the selected
    `func_rotatingdoor` or `func_door` the way the use key does (`Door::DoorUse`,
    `doors.cpp`). While the door is open or opening the button reads **Close door**; with
    several doors selected it reads Open doors / Close doors.
  - A rotating door swings `openangle` degrees (90) about its origin. With `alwaysaway` 1
    (the default) it swings away from the camera, inwards or outwards depending on the side
    you stand; with `alwaysaway` 0 it always swings the same way, the side its box lies
    toward (`RotatingDoor::DoOpen`). No spawnflag picks this: OPEN_DIRECTION (2) only
    counts for a door opened with nobody opening it. A `func_door` slides along `angle`
    (-1 up, -2 down) by its size that way less `lip` (8) (`SlidingDoor::Setup`).
  - A door moves at an even speed from wherever it is (`Mover::MoveTo`). A whole move takes
    `time` seconds, or `doortype` wood 1 s / metal 1.5 s, whichever of those keys comes
    last (wood unless set); a `func_door`'s `speed` (units a second) overrides both, and on
    a `func_rotatingdoor` `speed` is the rate itself (1 / time).
  - Once open it closes by itself `wait` seconds later (3 unless set), as `Door::OpenEnd`
    does; it stays open with TOGGLE (32) or with `wait` -1 or 0. Closing a door that is
    still opening sends it back from where it is, and opening a closing door sends it back
    the way it went.
  - Doors of one class whose boxes touch open and close as one, led by the first of them
    in the .map (`Door::LinkDoors`), so both leaves of a double door swing away from the
    camera. DOOR_DONT_LINK (4) keeps a door from leading others.
  - Everything of the door moves with it: its faces and the game's lit polygons, the
    selection and hover outlines, its setsize box, label and target links. It can be
    clicked where it is, and Fly to goes to it there.
  - `r_showtris` follows the door: its lines move and turn with it, its axis cross turns,
    the server links it where it is, and its area portal is open from the moment it starts
    to open until it is shut again (`gi.AdjustAreaPortalState`, counted as
    `CM_AdjustAreaPortalState` counts them), so the rooms behind it are drawn while it is
    open. A door that starts open (spawnflags 1) opens its portal only if it leads its
    group, as `LinkDoors` does it, and stays where the .map has it until it is closed.
  - A door's info card has a **Door** section: how it opens, how long that takes, when it
    closes, what opens it in game (the use key, AUTO_OPEN, TARGETED, or being shot), the
    doors linked to it and the areas its portal joins.
  - A `script_door` moves only when its map script tells it to, so its button is greyed out
    with the reason.
  - The info card's Script lines no longer give a door the angles of its `angle` key, which
    sets the way it opens, not its angles (`Door::SetDir`).
  - The shortcut lists (`H`, and `F1` in the launcher) have `O`.
- Map Viewer page rev 22 (`MAP_VIEWER_REV` 22, `MAP_VIEWER_REV_REQUIRED` 22,
  `INDEX_VERSION` 8): the rest of the game's debugging cvars that the page can show, in
  groups (What the renderer draws, Lighting, Entities, AI paths, The game the entities
  spawn for). Each row's tooltip says what it does, and a row the map can't use is greyed
  out with the reason. A cvar can take a number box (`r_farplane`) or a colour
  (`r_farplane_color 1 .5 0`, three words in the console).
  - `r_lockpvs 1` keeps the leafs the renderer marked from where the camera was
    (`R_MarkLeaves` stops), so flying out with `r_showtris 2` shows the whole of what the
    game draws from that spot; the entities still follow the camera, as the server sends
    them from where the player is. `r_novis 1` ignores the vis data and the doors (every
    leaf is kept). The server's marks and the renderer's are kept apart for this.
  - `r_showsky 1` draws the parts of the sky box the game draws from here in front of
    everything: the sky polygons in view, projected onto the six sides of a box round the
    eye and rounded out to quarters of a side (`ClipSkyPolygon`, `tr_sky.c`). In game the
    walls are drawn after the sky and still cover it, unless the sky has a solid cloud
    layer. The build sends the sky surfaces (`sk`).
  - `r_farplane N` fogs and culls at N units instead of the map's farplane, in
    `r_farplane_color` (.5 .5 .5), culling what `r_farplane_nocull` says (0 the BSP nodes
    and models past it, 1 nothing, -1 the models only); `r_farplane_nofog 1` drops the fog
    (the map's or r_farplane's) and keeps the culling.
  - `r_lightmap 1` shows lightmapped surfaces with their lightmap in place of their
    texture: the game draws a surface's stages only as far as its lightmap stage, and a
    stage joined with the texture replaces the colour (`CollapseMultitexture` emulated per
    shader, `lmr` in the shader index). `r_lightmap 2` colours the lightmaps by how bright
    their raw bytes are, as the game makes them when the map loads (`tr_bsp.c`); the
    brightest value is under the list. The lightmaps are now sent raw (`raw`, `shift`) and
    brightened in the page as `R_ColorShiftLightingBytes` does, byte for byte as before.
  - `r_light_showgrid 1` puts a small square on each light grid point within 256 units of
    the camera, in the colour the grid gives there (`R_GetLightingGridValueFast`). The build
    sends the light grid.
  - `r_showstaticbboxes 1` draws a magenta box round each static model the game draws from
    here: its .tik's bounds times its scale, turned with it. The build sends each model's
    .tik bounds (`tb`, from its idle animation's frame bounds).
  - `sv_showentnums 1` writes each entity's number (the one script errors give) in yellow
    over it, within 1000 units of the player: the world 1022, then every map entity from
    `sv_maxclients` up in the order the game spawns them. Path nodes, player starts and
    other simple entities have none; `g_gametype`, `skill` and `developer` decide which
    entities spawn (spawnflags 256 / 512 / 1024 / 2048 / 8192).
  - `sv_showbboxes 1`, `2`, `3`, `4`, `7` and `8` draw `Entity::DrawBoundingBox`'s boxes
    within 1000 units: 1 solid entities turned with them (yellow, blue uprights), 2 the
    box the server links a solid entity with (magenta), 3 entities with a .tik, 4 every
    entity, 7 a model's .tik bounds (cyan), 8 the box and a small cyan box on the origin.
    9 to 27 (a person's hit spheres) are in the Model Viewer.
  - `g_entinfo 1` to `4` tell about the entity you look at (within 1024 units and 18
    degrees; an AI within `g_entinfo_max` and 25): its number, radnum, targetname and
    health over it, a door's state, an AI's think state. 1 adds an AI's green leash circle
    round its home and its mindist (red) and maxdist (blue) circles, 2 its hearing (red)
    and sight (blue) circles, 3 the text alone, 4 the text of every AI whatever the
    direction. The radii come from the AI's keys or the game's defaults, fixed up as
    `Actor::FixAIParameters` does. An info card says the entity number and radnum.
  - `sv_showcameras 1` draws the cameras (a wire stand-in: `func_camera.tik` isn't in the
    game's files) and their spline paths in yellow; `g_showflypath 1` the paths a
    `script_object` can fly along: a cyan box on each `info_splinepath` and a green line to
    the next. The curves follow `CreatePath` and the B-spline's clamped or looped ends.
  - `cg_rain_drawcoverage 1` draws a red rectangle at the bottom of each `func_rain`, cut
    to `rain_min_dist` round the player (the map script's, else 512): where its drops
    land. The build reads the script's value (`rain`).
  - `ai_shownodenums 1` writes each path node's number in yellow over it, within
    `ai_showroutes_distance`. `ai_shownode N` shows up to N path nodes the game finds for
    where you stand: the nodes of your 256-unit cell within 94 units of your height that a
    player-sized box can reach (traced against the world's brushes, bevels included), nearest
    first, else the nearest, each a 31 x 31 x 36 box in its type's colour with a line
    toward its yaw; a red circle when there is none. `ai_showallnode 1` shows every node at
    your height. The feet are lifted out of solid ground first.
  - `g_nodecheck 1` says whether the build the map's `.pth` was saved from failed the node
    check (the file's `failed` flag, sent as `fail`) and lists nodes with 48 connections
    or more.
  - The foot of the list adds the lock, the sky blocks, the farplane and fog, the brightest
    lightmap value, the light grid, the rain distance, the entities that spawn and their
    numbers, and what ai_shownode found.
  - World text (entity and node numbers, g_entinfo) is drawn camera-facing and depth
    tested from a canvas atlas; the cvars' lines have their own depth-tested pass.
- Map Viewer page rev 23 (`MAP_VIEWER_REV` 23, `MAP_VIEWER_REV_REQUIRED` 23): an AI's box.
  An entity of class Actor gets a standing player's box, ( -15 -15 0 ) ( 15 15 94 ),
  whatever its `setsize` key or its .tik's setsize: `Actor::EventStart` calls
  `setSize(MINS, MAXS)` as it starts, after its spawn args (posted at -7, the start at
  -1). `sv_showbboxes`, `sv_showentnums` (the number sits on the box's top) and
  `g_entinfo` (its text, circles and leash line) all use it, and the `sv_showbboxes 1`
  tooltip says how each entity is sized. On m4l3 that is all 98 AI, none of whose .tik
  setsizes is that box.
- Map Viewer page rev 24 (`MAP_VIEWER_REV` 24, `MAP_VIEWER_REV_REQUIRED` 24):
  `r_shownormals 1` in the game cvars list (What the renderer draws). A white line 2 units
  long along the normal of each point the game draws from where the camera is, over
  everything, on the points r_showtris uses (`DrawNormals` runs on every batch drawn, as
  `DrawTris`). A face takes its plane (`lightmapVecs[2]`, as `ParseFace` copies it), a
  triangle soup its vertex normals, a patch its grid's normals at the rows and columns
  kept (`MakeMeshNormals`, ported as `grid_normals` in mohaa_bsp.py), and a model each
  vertex's normal turned by its first weight's bone (`SkelVertGetNormal` /
  `pStaticNormal`); an entity's lines are 2 world units, a static prop's 2 of its own
  units, stretched by its scale. Terrain has none (`tr_terrain.c` never fills them in).
  The tooltip says that in game a face or patch fills its normals in only when its shader
  uses them or a dynamic light is in the scene, and otherwise shows stale ones; the page
  always draws each surface's own. The build sends a normal for every point of the
  surfaces (`vn`), each face's and soup's run of points (`si` 5 and 6) and each model's
  vertex normals (`n`): the m4l3 page grows by 1.6%. The lines are built the first time
  the cvar is on, from where the doors are then, and a moving door turns its normals. The
  foot counts the lines by kind; the legend has a Vertex normals row. Defaults are pixel
  for pixel as rev 23.
- Map Viewer page rev 25 (`MAP_VIEWER_REV` 25, `MAP_VIEWER_REV_REQUIRED` 25): an
  `angles: pitch yaw roll` box and a **Copy ang** button under `go to: x y z` / Copy pos in
  CAMERA. Enter turns the camera, where it stands, to the angles typed or pasted, as the
  game takes them (`AngleVectors`: looking down is a positive pitch); Copy ang copies its
  own as `( pitch yaw roll )` for a script. The page's roll turns the other way to the
  game's, so both swap its sign (`camAngles`, `turnTo`); `flyTo` can now turn the roll
  too (the angles box uses it).
  Both boxes read numbers like `.5` and `1e3` (`vecNums`). `ai_showroutes_distance`
  starts at 8200 (the game's default, 1000, is in its tooltip and the console's answer,
  `CVAR_GAMEDEF`), so the routes and node numbers show from far away. Defaults are pixel
  for pixel as rev 24.
- Map Viewer page rev 26 (`MAP_VIEWER_REV` 26, `MAP_VIEWER_REV_REQUIRED` 26): the camera
  stays stopped. An auto-repeat of a key the camera has let go of no longer takes the key
  up again (Shift and Ctrl too); only a new press does. When the camera was stopped with
  the key still held (X, a click on the launcher), its repeats started it again and its
  release went to the launcher. `releaseCameraKeys()` lets go of the keys only (a drag,
  Radiant-look's flight and a fly-to go on), for the launcher to call when the keyboard
  went elsewhere (`_watch_camera_stop`, in the Launcher section). Defaults are pixel for
  pixel as rev 25.
- Map Viewer page rev 27 (`MAP_VIEWER_REV` 27, `MAP_VIEWER_REV_REQUIRED` 27): camera keys.
  - Q tilts the view to the left (the head to the left shoulder: the horizon's right end
    drops on screen) and E to the right, as in the Model Viewer; they were the wrong way
    round. A positive `cam.roll` turns `camAxes`' right axis up, so Q adds to it. The
    angles box (Copy ang) gives a tilt to the left as a negative roll, as the game takes
    it (`AngleVectors`).
  - `U` levels the view (no pitch, no tilt), in place of `End`, in both cameras, the
    CAMERA lines and the shortcut lists. End's own job in a browser is to scroll what has
    the focus to its end, so with the focus in the side panel the panel jumped to its
    bottom. End is the browser's again.
  - A right-click that opens the browser's own menu stops the camera, as in the Model
    Viewer's rev 76: anywhere but the 3D view, whose right button flies and looks (its
    `contextmenu` is cancelled, so it opens no menu).
  - Defaults are pixel for pixel as rev 26.
- Map Viewer page rev 28 (`MAP_VIEWER_REV` 28, `MAP_VIEWER_REV_REQUIRED` 28): the Show and
  Find sections.
  - In-game look and Editor look are a row of two wide buttons at the bottom of Show, under
    All, like the cameras' Free-look and Radiant-look. Each is on while the Show buttons,
    the light and the sky are still as it set them (`GAME_LOOK`, `EDIT_LOOK`). A look's
    name never breaks across lines: where the panel is too narrow for the name and its
    key, the key goes under it, and both buttons stay the same height.
  - Find has a fourth tab, **Entities**: "N real entities with entnums", the entities the
    game numbers (`gameEnts`, following the game cvars' g_gametype, skill, developer and
    sv_maxclients), in that order. Each row is the targetname, else `entity` and its
    number, with the number on the right when the name doesn't give it; a click selects
    the entity and flies there, and Shift+click its square hides it. The world (1022) and
    the entities that remove themselves as they spawn (misc_model, func_remove) aren't
    listed.
  - Textures: a click selects every brush and entity shown that uses the texture
    (`texUse`), models included. Only brush faces were looked at, so a texture only models
    use selected nothing: `armchairposh` on mohdm1, on its nine armchairs, gave "0 brushes /
    entities". Shift+click a texture's square hides all of them, as Hide does (again: shows
    them; Ctrl+Z undoes it), as the Textures hints say. A texture row is green while
    everything shown that uses it is selected, red when all of it is hidden, yellow with
    the hidden count when some is, like a class row.
  - The lists show the selection however it is made. Enter in the search box selected its
    results but left them uncoloured; `selectionChanged` now draws the lists again a frame
    later (`listSoon`). A class row is green while every one of its shown entities is
    selected.
  - The Results and Textures hints are split into lines, and Free-look's `U level camera`
    line sits under `Shift fast camera` (the author's own edits to rev 27).
  - Defaults are pixel for pixel as rev 27.
- Map Viewer page rev 29 (`MAP_VIEWER_REV` 29, `MAP_VIEWER_REV_REQUIRED` 29): keys written
  with `$` or `#` in front, read as the game reads them.
  - A spawn key that starts with `$` or `#` goes to the class's setter of that name when it
    has one (`SpawnArgs::SpawnInternal`, g_spawn.cpp; `#` as a whole number), so
    `"$targetname" "mg42guy"` names an entity just as `"targetname"` does. The retail maps
    use `$targetname` some 3600 times in 39 maps, and the page read only `targetname`. On
    m1l1, 101 of the 167 numbered entities showed as `entity N` in the Entities tab
    (entity number 33 is `$mg42guy`), and so did path nodes such as .map entity 136
    (`$enemyspawnerdestination`). The labels, links, Same targetname, Same path and the
    info card's name and Links missed them too.
  - Without a setter of that name a `$` or `#` key only sets a script variable (`#set` is
    `self.set`, `$type` is `self.type`), so it stays a key of its own, shown as written.
    Of the prefixed keys in the retail maps only `$targetname`, `#leash`, `#health`,
    `#turnspeed` and `#breathsteam` reach a setter.
  - Which form wins: an entity's keys are posted for one moment and the event queue runs
    them last to first (`Listener::PostEventInternal` puts each in front of the ones
    posted before it), so the first written of `name`, `$name` and `#name` wins. On m4l0
    that is `$targetname "hallway2"` over the editor's `targetname "t177"`. A plain
    `model` is due before the other keys (`EV_PRIORITY_SPAWNARG`), so a `$model` outlasts
    it. An actor's plain keys are posted after its `$` and `#` ones (`EV_SPAWNACTOR`), so
    there the plain key wins (m4l3's two `ai_german_elite_sentry`).
  - The setters' names (`SETTER_KEYS`, from the game's `EV_SETTER` events) are in
    mohaa_bsp.py and come with the page (`D.sk`). `spawnKeys` applies them to every
    entity's keys once the .map is read, and the build reads entities the same way
    (`MB.kv_dict`). `gameKey` (g_entinfo, the spline paths) now reads that view. It had let
    the last of `name` and `$name` win, and took `$loop` for `loop`, which has no setter.
  - MOHRadiant's look stays MOHRadiant's: a path node turns pink only for a `targetname`
    written as such (`edKey`), since the editor reads `$targetname` as any other key; on
    m1l1, 98 nodes named only that way stay green. The decompiler still reads the keys the
    map compiler wrote, as written (`ent_get`), and its .map files are byte for byte as
    before.
  - Defaults are pixel for pixel as rev 28.
- Map Viewer page rev 30 (`MAP_VIEWER_REV` 30, `MAP_VIEWER_REV_REQUIRED` 30): the sun flare.
  - Show has a fourth switch, **Sun flare** (J), on at first. In-game look turns it on and
    Editor look turns it off; each look counts it as one of the things it set, on a map
    that has a flare. It is kept with the other display choices (`sf`; options saved
    before it start with it on).
  - The page draws the game's lens flare the way `renderergl1/tr_sun_flare.cpp` does
    (`drawSunFlare`). It shows only while the view faces within the flare's `dot_min` of
    the sun. The sun counts as seen when a line from the camera toward it first meets a sky
    face (`SunCheckRay`). The flare's brightness follows the angle to the sun, and the
    screen whitens by that brightness to the 4th power times `fullscale`.
  - Once the sun goes out of sight, the glare fades over `fullfade` ms (600 for "sun"),
    and so does the flare while the view still faces the sun. Each flare is a square of
    ±`size` screen units, stretched with the window, on the sun's place on the screen. The
    glare, the flare and `RB_DrawSun` being compiled out are in engine-notes.
  - The page only draws when something changes, so a fade starts when the sun was in
    view in the last frame drawn, however long ago that was. While a fade runs the view
    keeps redrawing.
  - The line toward the sun (`sunTrace`) meets the world's solid brushes as
    `CM_TraceThroughBrush` does, a sky face being one with `SURF_SKY` or a sky shader. It
    also meets solid patches and the terrain, by their drawn triangles. Brush entities,
    models, static props and fences let it through, as the game's trace does, and the
    Show buttons don't change it. It is traced again only when the camera moves.
  - In a .bsp, `Bsp.sun_leafs` reads which leafs list the sun from the sphere-light vis
    lump (`LUMP_SPHERELIGHTVIS`, 20) and the page gets them as `D.vis.sun`. As in game,
    the page looks for the sun only from those leafs, from a leaf outside the map, or from
    anywhere when the map has no vis or no leaf lists the sun.
  - The build reads the worldspawn's sun keys from the entity lump as the renderer does
    (`world_sun`), then the flare's section of `global/lensflaredefs.txt`
    (`lens_flare_def`). The flare's picture is the first stage of its shader, kept as PNG
    so its glow has no JPEG blocks (`_flare_picture`). All of it goes to the page as
    `D.sun`.
  - On a map without a flare the button is greyed out and its tooltip says why (J says the
    same). The reason is one of: no sun, `"sunflarename" "none"`, no direction, no such
    flare, or no paks.
  - 17 retail Allied Assault maps have a flare: m2l2a-c, m2l3, m3l2, m3l3, m4l0, m5l2a,
    m5l2b, m5l3, m6l3b-d, mohdm1, mohdm3, mohdm6 and obj_team2. Most others name
    `sunflarename none`. m6l3c and m6l3d have no sky face to see it through.
  - The build log has a `sun flare:` line.
  - The legend's Sky entry says the sun is seen through the sky faces.
  - With Sun flare off the page is pixel for pixel as rev 29. With it on, only views
    facing a map's sun change.
- Map Viewer page rev 31 (`MAP_VIEWER_REV` 31, `MAP_VIEWER_REV_REQUIRED` 31): turning the
  map's lights off.
  - Display has **Lights off** (`0`), off at first: every light entity off, as if it had
    never been in the map. Pressed again, every light comes back on. While only some
    are off, the button has a dashed border and its tooltip counts them.
  - Selection has **Turn off** and **Turn on** after Clear, shown when the selection holds
    a light entity (a class starting with `light`, as the compiler takes them). Turn off is
    greyed out when they are all off, Turn on when none is.
  - What changes is the light the game draws with: the lightmaps (polygons, patches,
    terrain, brush entities), vertex-lit polygons, the static props' baked vertex light
    and the light grid colour of models lit by it. Coronas, flares and bright textures
    stay as they are.
  - Nothing is kept: every page opens with all lights on.
  - The compiler doesn't store which light gave which part of a texel's light, so the
    page works it out on the graphics card (`ltWeigh`), from what the compiler did with
    each light (engine-notes, Baked light):
    - each light's share at each lightmap texel and probe, with q3map's formula, behind
      a distance cube of the drawn opaque surfaces and the solid brushes, plus a small
      share without shadows within its reach;
    - on a map with sky faces, the sun's and the sky's (`ltSun`, from a distance map
      toward each of 17 directions).
  - The texel's new value keeps the ambient floor and scales the rest by the share
    still on: `min(V, A) + max(V - A, 0) x (lights on + sun) / (all lights + sun)`. With
    every light off on a map without sky, only the floor is left.
  - No more is taken out than the lights turned off could have given there: at most
    twice their light without shadows (`LT.kap`), read from their share without shadows
    in the OFF sum. Without that cap, shaded open ground and eaves far from any light
    (lit by the sky in ways the page doesn't trace) went black with the lights off: on
    mohdm1, light 108 off darkened 857 texels 512-1224 units away by more than 16 levels
    (49 with the cap), and all lights off left hard black patches in its sunny
    courtyards. Rooms still go black (mohdm1's rooms 4-5 out of 255 on average).
  - The weights are summed in half floats at a sixteenth of their size, so a texel next
    to several strong lights can't overflow (m1l2b's largest sum is 14384 before
    scaling). The share is kept within 0-1.
  - Probes are the props' vertices, the vertex-lit polygons' vertices and one per
    grid-lit model at its origin. The relit lightmaps (`LT.lmOut`) and probes (`LT.pOut`)
    replace the baked ones while a light is off. The models read theirs at their slot
    (`aISlot` in the model shader), the vertex-lit polygons at theirs (`aVP`).
  - The first time takes a while; a progress line counts the lights. In a software
    renderer (SwiftShader) mohdm1's 156 lights and its sun took about 22 s, and m4l3's
    313 lights about 60 s; a graphics card is many times faster. After that each light
    turned off or on is one light's work.
  - Greyed out, with the reason in the tooltip (`0` says the same):
    - on a `.map` page, which has no baked light (the map compiler bakes it into the
      `.bsp`);
    - on a `.bsp` without lightmaps;
    - on a map without light entities;
    - where the graphics driver can't draw into float textures (`EXT_color_buffer_float`).
  - The build also sends each patch's control-point normals (`pn` in the lighting
    payload), so a patch is lit from its front, as the compiler lights it.
  - Checked on m6l3d (no sky: the rooms go black), mohdm1 (the courtyards stay sunlit,
    the houses go dark) and m4l3 (the moonlight stays).
  - With no light turned off the page is pixel for pixel as rev 30 (mohdm1 with the sun
    flare, m4l3, m6l3d, m4l0.map). Turning every light back on gives the same picture
    again. The decompiled .map files are byte for byte as before.
- Map Viewer page rev 32 (`MAP_VIEWER_REV` 32, `MAP_VIEWER_REV_REQUIRED` 32): Lights off on
  a graphics card.
  - On an RTX 3080 Ti in the launcher (WebView2, ANGLE on Direct3D 11), the first Lights
    off or Turn off on mohdm3 reset the graphics driver. The screen went black for several
    seconds, and the page then reported the reset.
  - It doesn't happen here: SwiftShader and Mesa's llvmpipe (ANGLE's OpenGL backend) both
    finish mohdm3's 94 lights and its sun in about 0.4 s. A reset on that card means a
    shader that never finishes rather than too much work.
  - The relight pass had the only loop in any of the page's shaders: the dilation's ring
    loop, whose condition was read inside it (`r<=2&&n==0.0`), with `continue`. It was also
    the only draw without vertex attributes (`gl_VertexID`).
  - What changed in the shaders and passes:
    - The dilation reads its 24 neighbours with loops of fixed length: a table of
      offsets, the ring beside the texel summed apart from the one two texels out, and a
      0/1 weight instead of `continue`.
    - The full-screen passes take their triangle from a buffer (`LT.vQ`).
    - The shadow maps are read with `texelFetch`, so the sun pass sets `uSz`.
    - Depth writes are on before the depth clears.
  - The work goes a few steps at a time (`LT.batch`, 4). The next batch starts only after
    a fence says the graphics card has finished the last, and each batch ends with a
    `flush` (`ltRun`). The relight is two steps, pages then probes.
  - Step notes: the names of the steps the card is working on go into the browser's
    storage (`mohaa-map-lights-step`, with the page's title), all of a batch's, since the
    card runs them together. The note is dropped 1.2 s after the result is drawn.
    - The driver-reset message names those steps.
    - On the next load of the same map, the Lights off tooltip says so and the first
      press only warns. A second press within 6 s runs it one step at a time.
  - The relit pages and probes are byte for byte as rev 31 on mohdm1, all lights off and
    light 108 off, in SwiftShader and llvmpipe. With no light turned off the page is pixel
    for pixel as rev 30.
- Map Viewer page rev 33 (`MAP_VIEWER_REV` 33, `MAP_VIEWER_REV_REQUIRED` 33): Sun light.
  - Display has **Sun light** (`-`), on at first, after Lights off. Off takes the sun's and
    the sky's light (the `ltSun` share: `suncolor` toward `sundirection`, and
    `sundiffuse` x `sundiffusecolor` from 16 sky directions) out of the baked light.
  - In the relight (`uSunOn` 0), the share left is the lights still on over all lights and
    the sun, and a texel nothing traced explains is taken out (it was the sky's).
  - The light left is no more than twice what the lights still on could give there
    without shadows: `uCap` x (TOT - OFF), the bound Lights off uses the other way round.
    Without it, shaded open ground near a light's reach would keep its sky light.
  - With every light off too, only the ambient floor is left (`ltDark`).
  - It works with Lights off and Turn off / Turn on in any order. The first time costs
    what the first Lights off does; after that it is one relight. Nothing is kept: a page
    opens with the sun on.
  - Greyed out, with the reason as the tooltip (`-` says the same):
    - where Lights off is (a `.map` page, no lightmaps, no light entities, no float
      targets);
    - on a map without sky faces or a sun colour (m6l3c, m6l3d).
  - The keys table has a `-` row.
  - Fix: whether the map has sky came from `LIT.sky`. That list holds only the sky polygons
    shown, so it was empty when the panel was built. With the Sky filter (`Ctrl+K`) hiding
    the sky before the first Lights off, the sun's share was left out. The page now looks
    at the `.bsp`'s polygons themselves (`ltHasSky`).
  - Checked on mohdm1 (open ground goes dark, the rooms keep their lamps) and m4l3 (the
    moonlight goes and the lamps' pools stay).
  - Lights off alone is byte for byte as rev 32. With the sun and every light back on, the
    page is as it opened; with nothing turned off, pixel for pixel as rev 30.
- Map Viewer page rev 34 (`MAP_VIEWER_REV` 34, `MAP_VIEWER_REV_REQUIRED` 34):
  - The game cvars list starts with its own group, "Render distance: farplane fog and
    culling" (`r_farplane`, `r_farplane_color`, `r_farplane_nocull`, `r_farplane_nofog`),
    above What the renderer draws.
  - The camera line at the bottom of the view adds `roll` after pitch while the camera
    is tilted (Q / E, or angles typed with a roll), the game's way round as Copy ang
    gives it.
- Map Viewer page rev 35 (`MAP_VIEWER_REV` 35, `MAP_VIEWER_REV_REQUIRED` 35): actors stand
  in their idle pose.
  - A placed model is posed at frame 0 of its `idle` animation. `parse_tik_animations`
    read only the first animations{} section of the `.tik` with its `$include`s spliced
    in, but every section counts (TIKI_ParseFile), and a character's idle is in
    new_generic_human.tik's.
  - Where an include came first with an animations section of its own (the dialogue
    .tiks, as in german_waffenss_shutze.tik), no idle was found. The model then had no
    animation and was drawn in its bind pose: lying flat and half under the floor. That
    happened to m4l1's Waffen-SS actors.
  - Where new_generic_human.tik came first, its first section (the balcony scene) gave
    the first animation in place of idle (m4l1's gestapo officers stood in
    death_balcony_intro's first frame).
  - The map builder now reads every section (`every=True`); the Model Viewer's own uses
    of the parser are unchanged.
- Map Viewer page rev 36 (`MAP_VIEWER_REV` 36, `MAP_VIEWER_REV_REQUIRED` 36): decals,
  the leak trail and `.bak` files.
  - **Decals** (Display, `=`): the map's permanent decals from `maps/<stem>.dcl`
    (`read_dcl`, `dcl_payload`; tr_marks_permanent.c's format, versions 1 and 2), drawn
    as fans with their shader times the lit colour the file keeps (white with Full
    Brightness), blended, polygon-offset, no depth writes. Checked on m2l1 (22 decals:
    the barracks' letters and numbers, the eagle poster, cracks).
  - **Leak** (Display, `P`): the compiler's leak trail from `<stem>.lin` (`leak_payload`),
    drawn through walls with the hole and the entity marked. Turning it on opens a card
    with the hole, the entity (selectable), every point with Go / Copy, what to fix, and
    a note when the `.lin` is older than the `.map` beside it. Checked on
    NormandyBridge_V1.
  - **.bak** opens like a `.bsp` or `.map` (by its first bytes). Its page is
    `<stem>_bak_view.html` and a `.bsp` backup's decompile `<stem>_bak.map`. The
    launcher takes `.bak` in Browse, drag-and-drop, the command line and the tree, and
    File -> Clear built maps knows its pages. The tree's tooltip on a `.pth`, `.dcl` or
    `.lin` says the viewer shows it with its map.
  - Display buttons that are greyed out no longer show as on.
  - Keys table: `=` and `P` rows.
- Map Viewer page rev 37 (`MAP_VIEWER_REV` 37, `MAP_VIEWER_REV_REQUIRED` 37): the level
  script's entities.
  - The build reads the map's `.scr` and the map scripts it runs (`LevelScript`,
    `script_payload`): `spawn` lines and the lines that give the same entity its origin,
    angles, targetname, target, model, scale or setsize, plus `setcvar` and `$world`
    lines. Scripts are found as the game finds them: a loose `main/maps/<map>.scr` before
    the paks, the file beside the one opened first.
  - The page adds the entities it could place after the map's own (`scriptEnts`), so
    waypoints and their `target` paths, script models, origins and actors are drawn,
    labelled, linked and selectable. Show -> Script ents (`Ctrl+E`) hides them. Their info
    card shows the script lines that placed them; the stats line opens a Level script
    card with the files, the placed and unplaced spawns, the setcvars and the `$world`
    lines.
  - They have no entity number, aren't counted with the map's entities, and aren't `.pth`
    nodes or static props (`pnEnts`, `isStaticProp`, `entityKinds`, `gameEnts`,
    `dlStaticBoxes` skip them).
  - Launcher: a page is rebuilt instead of reused when a loose file it was built from
    changed, appeared or went (`deps` in the page's summary: the map opened from disk,
    its `.scr`, `.dcl`, `.lin`, `.pth`, and the loose scripts read). Before, editing a
    loose `.map` and opening it again showed the old page.
  - Keys table: `Ctrl+E`.
  - `RUN -- Medal of Honor Map Viewer.bat` opens a `.bak` dropped on it (rev 36 missed it).
- Docs: the README's Map Viewer section brought up to date (lighting, Lights off, Sun
  light, decals, leak trail, `.bak`, level script, doors, game cvars); `doors-notes.md`
  and `game-cvars-candidates.md` added to these notes.
- Map Viewer page rev 38 (`MAP_VIEWER_REV` 38, `MAP_VIEWER_REV_REQUIRED` 38): the level
  script is walked, not just read line by line.
  - `LevelScript` reads the script as a tree (blocks, `for`, `while`, `if` / `else`,
    `switch`) and runs it once with what it can work out: loops with a known condition run
    turn by turn with their counter set (up to 4096 turns), `if` takes its known branch or
    both, and a variable the branches or an uncounted loop leave different is unknown.
  - `$( expression )` names an entity, `NULL` and `!= NULL` work, and so do comparisons,
    `&&` / `||` / `!`, `* / %`, `++`, `--` and `+=`. Conditions with a call in them
    (`getcvar(x)`) are unknown: before, `getcvar` read as a word and counted as true.
  - So `$("fhe" + local.q).target = $("fhe" + (local.q + 1))` in a `for` loop gives each
    waypoint its target, and the waypoint chains of a remastered m3l1b are linked.
  - A line setting the `target` of one of the map's own entities is applied in the page
    (`mods`), with a "Changed by the level script" section on its card and a list in the
    script card.
  - `setcvar` and `$world` lines run in a loop are listed once.
  - The map's title (its worldspawn message) is under the stats, above the level script's
    line, which now reads "N entities placed, R real placed, M not, K setcvar".
- Map Viewer page rev 39 (`MAP_VIEWER_REV` 39, `MAP_VIEWER_REV_REQUIRED` 39): the level
  script's threads run with their `self` and parameters.
  - Each script is split at its labels. `thread`, `waitthread`, `exec file.scr::label`
    (with an entity in front or not) read the label then, with that entity as `self` and
    the arguments in its parameters (`NIL` where none is given). A thread run for each
    MG42 gun (`bipod local.exists local.origin local.angles:`, `self.origin + ( -1.4 0 1 )`)
    now puts a bipod under each gun.
  - `self`, `self.<prop>`, `local.x.<prop>` for an entity passed in, and `<ent>.origin +=`
    are followed. Labels nothing runs by name are still read once on their own.
  - Guards: no recursion, 24 calls deep at most; a `while` that waits runs once; a
    `thread` / `exec`'s changes to `level.` variables don't reach its caller (m6l3a's
    respawn loop ran 4096 times through its death thread); one line spawns at most 1024;
    identical spawns of one line are drawn once. All 54 retail map scripts read in 0.9 s.
- Map Viewer page rev 40 (`MAP_VIEWER_REV` 40, `MAP_VIEWER_REV_REQUIRED` 40): weather.
  - **Weather** (Display, `Y`; `cg_rain`): rain and snow in the map's `func_rain` boxes the
    client has, made as `CG_Rain` makes them each client frame (`com_maxfps`, 85): drops
    per box from its area and the density, cut to `rain_min_dist` round the viewer, the
    game's random numbers, beams that fall to the bottom of the box (through roofs, as in
    game), drawn as streaks or, for the snow shaders, camera-facing flakes, additive.
    All drops share MAX_BEAMS (4096), so slow snow from high boxes clumps and gaps as in
    game. 1.11 (drops from the top of the box) or 2.0 / OpenMoHAA (anywhere in its height,
    10 s at most) with `com_target_game`.
  - Game cvars, Weather group: `cg_rain`, `cg_weather` (weather.scr's presets, or `map`),
    `cg_rain_density`, `_speed`, `_speed_vary`, `_slant`, `_length`, `_width`,
    `_min_dist`, `_shader`, `_numshaders`, `vss_wind_x` / `_y`, `com_maxfps`,
    `com_target_game`, `cg_rain_wholemap` (viewer only: the whole map one rain box) and
    `cg_rain_drawcoverage` (moved here; it now uses `cg_rain_min_dist`). The list's foot
    counts the beams falling and the drops not started for want of a beam.
  - Their defaults are the map's: the build reads `level.rain_*` and `setcvar "cg_rain_*"`
    from its script (m6l1a's snow, m6l2a's), and global/weather.scr's middle setting for
    m5l1a / m5l1b. The pictures of textures/rain and textures/snow0 to snow11 and their
    `rgbGen constant` come with every page (`weather_payload`).
  - Keys table: `Y`.
- Map Viewer page rev 41 (`MAP_VIEWER_REV` 41, `MAP_VIEWER_REV_REQUIRED` 41,
  `INDEX_VERSION` 9): thunder and moving leaves.
  - `cg_thunder` (game cvars, under `cg_rain`; not a game cvar): global/weather.scr's
    lightning at its own timings, without sound. A flash clears the screen without the sky
    (`r_fastsky 1`) to the farplane colour 0.9 0.9 0.9 (or 0.5 0.5 1 without a farplane)
    and shows the `$weatherF` windows, which are hidden between flashes. The time between
    strikes is the map script's `level.thundertime`, else 6 on weather.scr maps, else 20.
  - Models move by their shader's `deformVertexes wave` / `flap` (the trees' leaves), with
    the vertex normals and a per-instance static flag; static models' waves are scaled by
    `r_static_shadermultiplier0` .. `3` (new rows in the Weather group, default 1; 1.8 for
    multiplier 1 on weather.scr maps, its `(raindensity + 1.5) / 2.5` at the middle storm).
    The build reads each shader's first wave or flap deform (`_deform`).
  - LevelScript also keeps `level.thundertime`.
- Map Viewer page rev 42 (`MAP_VIEWER_REV` 42, `MAP_VIEWER_REV_REQUIRED` 42): Shift+click a
  green (selected) row in the Find, Classes, Textures or Entities list to deselect that
  entity, every entity of the class, or everything using the texture (`deselectRow`), with
  a "Shift-click any green text to deselect it" hint under each tab's counts. Shift+click
  an entity row that isn't green adds it to the selection instead of replacing it.
- Map Viewer page rev 43 (`MAP_VIEWER_REV` 43, `MAP_VIEWER_REV_REQUIRED` 43): the Find
  section's Entities tab starts with the client slots, `entity 0` to `sv_maxclients - 1`,
  greyed out and not clickable. Entity 0's tooltip is "reserved for $player, or $player[1]
  in multiplayer", each other slot's "reserved for $player[N] in multiplayer".
- Map Viewer page rev 44 (`MAP_VIEWER_REV` 44, `MAP_VIEWER_REV_REQUIRED` 44): the
  `cg_weather` and `cg_rain_shader` tooltips start their list of choices on a new line.
- Map Viewer page rev 45 (`MAP_VIEWER_REV` 45, `MAP_VIEWER_REV_REQUIRED` 45): each weather
  beam keeps the shader, length and width it started with (`WX.sh` is now a number in
  `WX.shTab`, with `WX.len` / `WX.wid`), as CG_CreateBeam stores them. Before, changing
  cg_weather redrew the drops already falling with the new settings: map snow's
  snow0..snow11 drops became white squares (their shader number pointed past the new list)
  and snow_original's flakes grew at once to blizzard's width.
- Map Viewer page rev 46 (`MAP_VIEWER_REV` 46, `MAP_VIEWER_REV_REQUIRED` 46): a Reset
  button at the right of the game cvars list's head, after the "N set" / "all at default"
  count, sets every cvar that is set back to its default (`resetCvars`; cg_weather first,
  whose `map` puts the cg_rain_ cvars back to the map's own). Greyed while none is set.
- Map Viewer page rev 47 (`MAP_VIEWER_REV` 47, `MAP_VIEWER_REV_REQUIRED` 47): the
  mouse-over's green outline and the selection's outline are drawn after the lines
  (`drawOutlines`), so with Wire on the hovered brush's edges turn green instead of staying
  under Wire's white edges.
- Map Viewer page rev 48 (`MAP_VIEWER_REV` 48, `MAP_VIEWER_REV_REQUIRED` 48): the game cvars
  list closes when the window changes size (maximize, restore...); it used to stay where it
  was, far from its button once the window grew.
- Map Viewer page rev 49 (`MAP_VIEWER_REV` 49, `MAP_VIEWER_REV_REQUIRED` 49): exploders.
  Run exploder and Reset exploder (Selection) appear with an exploder, explodersmashed,
  exploderchunk, exploderfire or explodertrigger selected. Run plays global/exploder.scr's
  "explode" for its #set: the $exploder hides after its #pause, the smashed brushes turn
  solid, and the chunks are thrown toward their targets. A chunk moves as a mover for 0.2 s,
  then bounces with physics_on (G_Physics_Toss, a box trace through the solid world,
  func_ entities and the set's brushes), spins, sinks after its first touch (moveitout)
  and hides 10 s after its spin stops. Reset puts the set back and shows its chunks
  (Hide's too). Nothing is hidden at the start. There are no emitters or sounds.
  - `doorPose` is now `entPose`, shared with the chunks; `doorXf` and `movObj` give a
    flying chunk's place to the boxes, labels and r_showtris.
  - The info card has an Exploder section.
- Map Viewer page rev 50 (`MAP_VIEWER_REV` 50, `MAP_VIEWER_REV_REQUIRED` 50): the search
  box takes `"exact value"`, `$targetname`, `key: value` (`*` for any letters; `texture:`,
  `entity:`, `entnum:`, `origin:`), `key:` alone, `entity 25`, `( x y z )` for an origin,
  and `-` before any term to leave out what it matches (`findTerms`). Results show an
  entity's targetname before its class. Every Results row has a tooltip with the whole row
  (targetname, class, entity number, origin, and whether it is hidden), where it used to
  say only "hidden".
- Map Viewer page rev 51 (`MAP_VIEWER_REV` 51, `MAP_VIEWER_REV_REQUIRED` 51): weather from
  the sky. With no func_rain in the map, or all of them hidden with Hide, the drops start
  under the highest sky brush over their spot and stop at the first solid thing below
  (`wxSkyMode`, `wxCol`). Indoors and in tunnels nothing falls. The Weather button, the
  cvar rows and the list's foot say so.
- Map Viewer page rev 52 (`MAP_VIEWER_REV` 52, `MAP_VIEWER_REV_REQUIRED` 52): drawing
  speed.
  - **One draw a frame.** The frame loop draws, and `requestDraw` only asks it to. Before,
    looking with the mouse while moving with the keys drew twice a frame, as did the
    clouds' timer and the hover outline.
  - **View culling.** World faces and the game's polygons are sorted by 1024-unit cell
    within each texture's run, and parts outside the view, past the far plane (fog,
    r_farplane, cubic clip) or outside the cubic clip are skipped. Model instances are
    culled by their bounding spheres.
  - **Overlay and text.** The overlay canvas is cleared only when used, and the camera
    line and the game cvars list's foot are updated about 8 times a second while moving.
  - On m5l1a a frame sends about 3.6 times fewer triangles (14 times fewer with Cubic clip
    2048), with the same picture.
- Map Viewer page rev 53 (`MAP_VIEWER_REV` 53, `MAP_VIEWER_REV_REQUIRED` 53): on a map
  whose own settings make no weather (no density from its script), `cg_weather` and the
  `cg_rain_*` cvars start at the "rain" preset instead of "map", so turning Weather on
  makes rain (from the sky on maps without func_rain). The cg_weather tooltip says so.
- Map Viewer page rev 54 (`MAP_VIEWER_REV` 54, `MAP_VIEWER_REV_REQUIRED` 54): the level
  script reader handles `break` and `continue`.
  - **The bug:** they were read as plain statements, so every counted loop ran to its end.
    A path walk `for (local.n = 1; local.n <= 1025; ...)` that breaks on its last node ran
    1025 turns on each call, and a big script used up its 400,000 statements on that
    before reaching its spawns ("stopped after 400000 statements").
  - **How they work now:** in a `switch` a `break` ends only the case, and a `break`
    under an undecidable `if` stops the loop with its counter unknown.
  - **Repeated labels:** a label run 8 times without spawning anything new or setting a
    target, cvar or `$world` line is skipped from then on (`LABEL_IDLE`): actors' AI
    threads run for every actor.
  - **Result:** m3l1b's remaster script now places 4228 entities in 1.6 s, up from 130
    in 14 s when it stopped; m3l1a's goes from 240 to 253. The retail maps' placements
    are unchanged.
- Map Viewer page rev 55 (`MAP_VIEWER_REV` 55, `MAP_VIEWER_REV_REQUIRED` 55): an **AI
  routes** button in Show turns `ai_showroutes` on and off, and follows the cvar when it
  is set in the list; it is greyed on a map with no `.pth`. In Free-look, Up / Down move
  forward and back level with the ground (yaw only), where W / S follow the view's pitch;
  Radiant-look's arrows stay MOHRadiant's. The keyboard window says so.
- Map Viewer page rev 56 (`MAP_VIEWER_REV` 56, `MAP_VIEWER_REV_REQUIRED` 56): a **Modify**
  section under Find adds entities (Add, Edit parameters, Trim origin with a trim step
  slider, To view, Fly to, Delete) and saves the map with them (Save as .bsp through the
  launcher, Save as .map, Copy).
  - **AI paths in the page.** OpenMoHAA's path building (`CreatePaths`, `CheckMove`,
    `MmoveSingle`, capsule brush traces and the terrain's collision code) is ported, so a
    new `info_pathnode`'s links show in AI routes as soon as it is placed. Worked out again
    for whole maps, it gives 98 to 100 % of the links in eight retail `.pth` files.
  - **No `.pth`:** a map with path nodes but no `.pth` gets its routes worked out by the
    page, and the AI routes button is no longer greyed for it.
  - **Build data:** the decompiler keeps each brush's own contents where they differ from
    its first face's (`bsp.bcont`), the level script reader keeps the `solid` /
    `notsolid` lines before `level waittill prespawn` (`scr.presolid`), and the page
    records the file it was built from (`srcFile`).
  - **Launcher:** a `mohaa-modify-save` message; `mohaa_bsp.write_bsp_entities` writes
    the `.bsp` (new entity lump at the end, new
    `map_time`, other lumps checked byte for byte, at most 4096 path nodes).
- Map Viewer page rev 57 (`MAP_VIEWER_REV` 57, `MAP_VIEWER_REV_REQUIRED` 57): Modify's Add
  places by a click, as the path-editor branch's Place node did: after Add, a click on the
  map puts the entity there (a path node 16 units up), with an outline following the
  cursor until then; Esc or Add again cancels. Edit parameters moves by its title bar
  (its place is remembered), and its Done / Revert buttons sit at its bottom right.
- Map Viewer page rev 58 (`MAP_VIEWER_REV` 58, `MAP_VIEWER_REV_REQUIRED` 58): Modify gets
  **Move** (the selected new entity follows the mouse until a click puts it down; Move and
  Trim origin grey each other out). New entities are drawn as the map's own markers of
  the same keys (a path node the 16-unit dark green stand-in), see-through. Edit
  parameters' Revert is replaced by Undo and Redo (from when it opened, greyed when
  there is nothing to undo or redo; Ctrl+Z / Ctrl+Y), with Done the bottom-right button.
- Map Viewer page rev 59 (`MAP_VIEWER_REV` 59, `MAP_VIEWER_REV_REQUIRED` 59): a new path
  node's spawnflags outline shows while it is selected or edited (thick, as the map's
  nodes; the selection is a yellow box round it), so it changes as "spawnflags" is typed.
  The Modify section moved above Find, and the AI routes button to the end of the Show
  group buttons, after Origin and Point ents.
- Map Viewer page rev 60 (`MAP_VIEWER_REV` 60, `MAP_VIEWER_REV_REQUIRED` 60): selecting one
  of the map's point entities gives it a Modify row (hollow square, "#N map", "#N changed"
  once edited; new ones say "new"), so its parameters, Move and Trim origin work as for
  new entities, Restore puts it back, and a changed path node's AI routes are worked out
  again both ways. Save as .bsp writes the changed entities into the entity lump (found by
  number, checked by class and old origin; `mohaa_bsp.write_bsp_entities(replace=)`),
  Save as .map writes their blocks again. Modify's entities are drawn with the markers'
  own shader, see-through, so the spawnflags outline is the single bold one the map's
  nodes have.
- Map Viewer page rev 61 (`MAP_VIEWER_REV` 61, `MAP_VIEWER_REV_REQUIRED` 61): Modify's class
  drop-down is a searchable list, as the Model Viewer's attach-to-bone list (filter box,
  counts in the map, arrows / Enter / Esc). Checked: changing a node's classname in Edit
  parameters takes its AI routes away when the box closes, and back when changed back.
- Map Viewer page rev 62 (`MAP_VIEWER_REV` 62, `MAP_VIEWER_REV_REQUIRED` 62; `INDEX_VERSION`
  10): Simple Sky turns the sun flare off. A page opens at the player start every time (it
  no longer goes back to where the camera was left; the launcher's privacy text says so).
  Entities drawn only by camera-facing sprites (`static_fx_fire`) are in the pick pass, so
  they can be hovered and clicked. Built-in definitions for `info_grenadehint`,
  `info_splinepath`, `ai_actor` and `func_window`, the classes whose definitions are only
  in MOHRadiant's entdefs.pk3 (colour, box and spawnflags from it).
- Map Viewer page rev 63 (`MAP_VIEWER_REV` 63, `MAP_VIEWER_REV_REQUIRED` 63): the first
  Lights off or Sun light, which works out every light's share of the baked light, prints a
  line in the launcher's Output as it starts and another with the time when it is ready
  (a `mohaa-log` message: tag and text). The map launcher's Re-open / Browser / .map
  buttons are packed at the bottom of the details pane before its list, so they show in
  the default window size.
- Map Viewer page rev 64 (`MAP_VIEWER_REV` 64, `MAP_VIEWER_REV_REQUIRED` 64): Modify's rows
  work like the Find lists: Shift+click the selected (green) name deselects it,
  Shift+click a row's square hides / shows that entity (in red while hidden; a hidden map
  entity's own marker stays hidden too, and its row stays in the list).
- Map Viewer page rev 65 (`MAP_VIEWER_REV` 65, `MAP_VIEWER_REV_REQUIRED` 65): a new entity
  selected in the 3D view deselects with Shift+click (Ctrl+click opens its card) and with
  Esc, which clears Modify's selection before it closes the map. Ctrl+Z undoes Modify's
  hide / show. N (More info) on a new entity opens its own card: not saved, no entity
  number yet, its origin, box and spawnflag names, for a path node the node number the
  saved map will give it and its links both ways, the class description, and its
  parameters in an editable box applied as typed.
- Map Viewer page rev 66 (`MAP_VIEWER_REV` 66, `MAP_VIEWER_REV_REQUIRED` 66): a new entity
  of a class that faces a way (most of the map's own of that class have an angle; with
  none in the map, player starts, actors, turrets and vehicles) is placed with an
  `"angle"`, the camera's yaw to 45 degrees, and Modify's entities draw the same white
  facing arrows (Arrows, 5) and target links with arrowheads (Links, 7) as the map's own,
  both ways, in place of the thin lines before. **Make path** (after Trim origin): click
  another entity to set the selected one's `"target"` to it; it keeps its targetname or
  gets the next free `t<N>` (a map entity given one becomes a changed row; brush entities
  and static props can't be). The clicked one is selected after, so Make path again goes
  on along the path. Esc cancels.
- Map Viewer page rev 67 (`MAP_VIEWER_REV` 67, `MAP_VIEWER_REV_REQUIRED` 67): **Grid** (+, in
  Display under the backdrop) with a grid-size slider of MOHRadiant's sizes, 1 to 512
  ({ and } step it), and a grid colour beside the backdrop's (Default resets both). The grid
  is a see-through 3D lattice a grid size apart, about a dozen cells round Modify's moving
  or selected entity (else a point ahead of the camera), fading out from there, fainter
  still where it goes behind or into the map, lines through multiples of 64 (or of 8 grid
  sizes) and through ( 0 0 0 ) brighter, with its coordinates written along the three lines
  through its centre. While it is on, Add and Move snap to its nearest corner (moved up a
  grid size rather than leave the box in the floor). Its on / off, size and colour are
  remembered.
- Map Viewer page rev 68 (`MAP_VIEWER_REV` 68, `MAP_VIEWER_REV_REQUIRED` 68): the leak trail
  says where the void gets in. The brushes that seal a map for the compiler (the world's
  structural, solid, not see-through brushes; not detail, patches, terrain, clips or
  water) are tested along the trail from its start with rays 26 ways: the last place the
  void is still in a straight line, before the trail is shut in, is where it gets in, and
  from there toward the void the place the way out passes closest to those brushes is
  the gap. It is marked with a light blue circle ("leak: gets in here, fix this", with
  the gap's width when small) and the card is in sections: Found (start, gets in,
  reaches), Where it gets in (the gap's width along each axis and between which
  coordinates, which way the void is, the brushes either side with Select them, how far
  along the trail the void stays in sight, anything the game collides with there that
  doesn't seal), Recommended fix (a hairline crack: snap to the grid or overlap; a small
  gap; a missing wall, floor or sky; caulk behind terrain and patches; the entity itself
  out in the void: move it in), Reading the trail (why it zigzags: the compiler's BSP
  cells; the entity at the end is only the first the void reaches) and the points. A
  click on a trail point or circle in the view opens the card at that point (the entity's
  selects it too), and the stats under the map's name have a "leak trail: the map isn't
  sealed" line that opens it. BSunrise3-3: a 0.39-unit crack along x between two caulk
  floor slabs (x 318 and 318.39), open to the void below.
- Map Viewer page rev 69 (`MAP_VIEWER_REV` 69, `MAP_VIEWER_REV_REQUIRED` 69): the leak gap,
  checked on eight custom maps that leak. From where the trail gets in, looking toward the
  void: the first thing in the way that the game collides with but the compiler doesn't
  take as a seal (terrain, a patch, a detail, clip or see-through brush, a brush entity)
  is where the void comes through, named on the card with Select it, and the fix is caulk
  under or behind it; else the opening is the last place along that way still between
  sealing brushes (within 1024 units across), its gap measured at its narrowest within 64
  units of it, and gaps under 1024 units are listed. A crack under 2 units or with sides
  at fractions of a unit is called a hairline crack off the grid. A `.bsp` with vis data
  didn't leak when compiled: its card says the `.lin` is left over from an earlier
  compile. The sealing brushes were checked on sealed maps (obj_team2, mohdm7, m1l1,
  m3l1a, m5l1a, m6l3e, Tirtagen-Kechtat: no player start or path node of 1,270 sees the
  void). BSunrise3-3a: a 1.33-unit crack (x 3444 to 3445.33) open below;
  NormandyBridge_V1 and abydos: in under terrain with no caulk beneath; pleviathan: an
  8-unit slit (z 192 to 200) at the map's -x edge; SiDvFinal: an 8-unit gap along x (1680
  to 1688) open below; V2revamped: an opening toward +y; Tirtagen-Kechtat (both of its
  paks): a `.lin` left over beside a `.bsp` with vis.
- Map Viewer page rev 70 (`MAP_VIEWER_REV` 70, `MAP_VIEWER_REV_REQUIRED` 70): the game's
  limits. The stats' "real" tooltip gives the entity limit on its own paragraph:
  maxentities 1024, the world and "none" keep two, the client slots come first (1 in
  single player, sv_maxclients in multiplayer), past that `Level::AllocEdict: no free
  edicts`; with this map's count (its real entities and the real ones its level script
  spawns) of 1021 with one player (and of 990 with 32 for a dm/obj map). The "simple"
  tooltip gives MAX_PATHNODES (4096, `navigate.h`; "Exceeded MAX_PATHNODES!") with the
  map's path node count; the other simple entities have no fixed limit. Modify counts its
  new entities and changed classes in: Add and placing a new one are refused past 1021
  real entities or 4096 path nodes, with a warning near them, and its status line gives
  both counts, yellow when close, red when past (a classname changed in Edit parameters
  can get there).
- Map Viewer page rev 71 (`MAP_VIEWER_REV` 71, `MAP_VIEWER_REV_REQUIRED` 71): Modify's path
  problems, as the game meets them (`paIssues`). For its new and changed path nodes: 48
  paths to check (`NUM_PATHSPERNODE`; "^~^~^ 48 paths per node at (...) exceeded", linked
  no further, and g_nodecheck 1 stops the level), a full 256-unit cell (`PATHMAP_NODES`
  128; "^~^~^ PathSearch::AddToGrid: Node overflow at ( x, y )"), no path at all (nothing
  it can walk to within 384 units, or only drops past ai_fallheight), and nodes cut off
  from the map's others (an AI sent across gets "^~^~^ Path not found", g_patherror 1 by
  default); also the map's own nodes the new ones crowd past 48. Each shows as an orange
  tag over the node in the view, a line on its card and in the launcher's Output, a
  flash when it first appears, and a count in Modify's status (yellow, the lines in its
  tooltip). They follow ai_fallheight as it is changed, as the game's routes do.
- Map Viewer page rev 72 (`MAP_VIEWER_REV` 72, `MAP_VIEWER_REV_REQUIRED` 72): Selection's
  **Eye view** (after Same kind), for an entity with angles, a target to look at, or a
  player start: the camera flies to where it sees from and looks the way its angles say
  (pitch, yaw and roll), else at its target, else (a player start) yaw 0. Player starts:
  82 units above the start (DEFAULT_VIEWHEIGHT, `bg_public.h`). Path nodes, waypoints,
  vehicle points and actors: dropped to the floor (as droptofloor) and 82 above it.
  Spline paths, cameras and everything else: exactly at the origin.
- Map Viewer page rev 73 (`MAP_VIEWER_REV` 73, `MAP_VIEWER_REV_REQUIRED` 73): no more mention of
  the separate `.bsp` entity script, whose work `mohaa_bsp.write_bsp_entities` does: Save as
  .bsp outside the launcher says to open the map there.
- Map Viewer page rev 74 (`MAP_VIEWER_REV` 74, `MAP_VIEWER_REV_REQUIRED` 74): the grid is
  drawn only in front of the map's surfaces (the fainter pass through floors and walls is
  gone), centred, when Modify has nothing selected or moving, on the first surface the
  camera looks at (a trace straight ahead) instead of a point in the air, and its numbers
  behind a floor or a wall aren't written.
- Map Viewer page rev 75 (`MAP_VIEWER_REV` 75, `MAP_VIEWER_REV_REQUIRED` 75): **Ctrl+C** over
  the 3D view copies the point under the cursor as `( x y z )` (the face's exact point, or
  a marker's origin; not the camera's place), unless text is picked out on the page. In
  the keyboard shortcuts window.
- Map Viewer page rev 76 (`MAP_VIEWER_REV` 76, `MAP_VIEWER_REV_REQUIRED` 76): Make path only
  takes an entity that has a targetname (a click on one without is refused, with why; the
  selected one needs none); it no longer gives the clicked one a new `t<N>`.
- Map Viewer page rev 77 (`MAP_VIEWER_REV` 77, `MAP_VIEWER_REV_REQUIRED` 77): **Grid** (+)
  moves into Display's buttons after Decals, and the button left of the grid-size slider
  picks its planes, in turn: **Grid XY** (one flat plane, the default), **Grid XZ** and
  **Grid YZ** (one upright plane), **Grid all** (the 3D lattice as before). A single plane
  is laid on the grid line nearest the point, on the camera's side of the surface, reaches
  8 to 24 cells each way, and only its two axes are numbered. The choice is remembered.
- Map Viewer page rev 78 (`MAP_VIEWER_REV` 78, `MAP_VIEWER_REV_REQUIRED` 78): the copy notes
  say what was copied, with the value: "Camera's origin ( ... ) copied to the clipboard"
  (Copy pos), "Camera's angles ( ... )" (Copy ang), "Mouse cursor's origin ( ... )"
  (Ctrl+C over the 3D view).
- Map Viewer page rev 79 (`MAP_VIEWER_REV` 79, `MAP_VIEWER_REV_REQUIRED` 79): the level script
  card has an **Open .scr** button between Copy and X, and each row of its Files list an
  **Open** button. In the launcher a script on disk opens in the text editor (Options ->
  Open with); one in a pak is extracted first, as the tree's Open does
  (`mohaa-open-scr` message, `MapApp._open_scr`). In a browser the button copies the
  script's path instead.
- Both launchers: the details pane at the bottom right is one scrolling column (title,
  stats, the Re-open (now Rebuild) / Browser / .map buttons, then the tag list) with a scrollbar that is
  always there, so nothing is cut off at the default size. The buttons sit above the list
  and are compact; the pane starts 300 px wide (`INFO_PANE_WIDTH`). The mouse wheel scrolls
  it anywhere over the pane (`make_info_pane`, shared by both programs).
- Map Viewer page rev 80 (`MAP_VIEWER_REV` 80, `MAP_VIEWER_REV_REQUIRED` 80): a model
  entity's box (selection, hover, the setsize-box lines) turns with its angles where the
  game turns it. In MOHAA, unlike Quake 3, `CM_TransformedBoxTrace` rotates even a
  `setsize` box by the entity's angles once `EF_LINKANGLES` is set, which ScriptSlave
  (script_model and the rest), Vehicle and VehicleCollisionEntity do and `rotatedbbox`
  sets or clears. So a script_model barbwire turned 45 degrees with `setsize ( -47 -140 0 )
  ( 47 350 1000 )` now gets its box along the wire, not along X / Y. A model with no setsize
  is boxed by its own bounds turned with it, so a turned higgins boat's box fits the boat
  instead of the X / Y box around it. Classes the game doesn't turn (Actor, Animate...)
  keep an unturned box, and the info card says so. `absmin` / `absmax`, Fly to and the
  area / PVS links use the turned box's world bounds. The level script's `rotatedbbox`
  lines are read (`_SCR_PROPS`).
- Both launchers' details pane: **Re-open** is now **Rebuild**. Re-open loaded the same
  page into the pane again, which looked like nothing happened; Rebuild builds what the
  pane shows again, ignoring the saved HTML, as right-click > Rebuild does
  (`App._rebuild_shown`: the last build with the one-shot `force` option, the open page
  closed first so the new one really loads). The buttons have icons drawn with Pillow (a
  hammer, a globe for **Browser**, a page for the file button; `button_icon`, drawn
  rather than typed since Tk on older Pythons can't show symbols past the Basic
  Multilingual Plane). The Model Viewer gets a **.tik** button, as the Map Viewer's **.map**:
  it opens the model's .tik in the Text Editor. The buttons are a little tighter
  (`Info.Tool.TButton`), never narrower than their text (a cut "Re-open" before), and
  wrap onto a second row when the pane is too narrow for one; the stats line wraps to
  the pane's width.
- Both launchers: the bottom row (Output | details) starts 130 px tall instead of 210
  (`BOTTOM_ROW_HEIGHT`), and its sash drags down to 26 px (`BOTTOM_ROW_MIN`, was 130),
  where only the "Output" label and the details' title show, side by side. Saved sash
  positions now carry a layout number (`PANES_LAYOUT` 2): a bottom-row height saved by
  an earlier version is dropped once, so the new default shows; later drags are kept.
- Both launchers: **Browse...** opens the file picked, as File > Open File... (Ctrl+Shift+O)
  does; Open Viewer stays for a path typed into the bar. Only a picked file opens: Cancel
  no longer re-runs the path already in the bar (`_browse` returns the pick, "" on
  Cancel), and a file of the wrong kind (All files) gets the usual "File must be..." line.
- Map Viewer page rev 81 (`MAP_VIEWER_REV` 81, `MAP_VIEWER_REV_REQUIRED` 81): an entity
  added in Modify is let go of when a click in the view picks something else, a brush, a
  static prop or the sky, as a map entity is. It stayed selected (see-through, its
  buttons live) because the Modify list keeps its own selection when the click picks
  something it doesn't take. Shift+click (adding to the selection), Ctrl+Shift+click
  (reading a face) and an entity being edited, trimmed or moved keep it.
- Map Viewer page rev 82 (`MAP_VIEWER_REV` 82, `MAP_VIEWER_REV_REQUIRED` 82): labels
  behind walls show only half as far. In sight they keep their range (2048 units named,
  700 unnamed); past 1024 / 350 a label needs a clear sight line from the camera to its
  spot through the world's shown, solid, opaque brushes (detail included; clip,
  see-through, patches, terrain and brush entities don't hide labels). The brushes sit
  in a box tree (`lblOccluders`) and each sight line is kept until the camera moves, so
  a crowded room costs about 2 ms when the camera moves (m3l1b's bunker: 135 labels past
  half range, 4 of them in sight).
- Map Viewer page rev 83 (`MAP_VIEWER_REV` 83, `MAP_VIEWER_REV_REQUIRED` 83): a path
  node's label names its highest spawnflag: `info_pathnode [COVER]`, `[CORNER_LEFT]`,
  `[CORNER_RIGHT]`, `[SNIPER]`, `[CRATE]`, `[CONCEALMENT]`, `[DUCK]` (`nodeFlagTag`).
  Only one, so COVER + CORNER_RIGHT reads `[CORNER_RIGHT]` (a corner node is a cover node
  anyway) and the label stays short. Its outline was the only sign of its kind before.
- Map Viewer page rev 84 (`MAP_VIEWER_REV` 84, `MAP_VIEWER_REV_REQUIRED` 84): named
  labels behind walls reach 512 units (was 1024; unnamed stay 350), and every label fades
  out over the last 40% of its own range to nothing at its end, in sight (2048 / 700) or
  behind a wall alike. Before, a label stayed at least 40% opaque and one behind a wall
  vanished at once at its limit. The sight check starts at 60% of the wall range so
  the fade is smooth.
- Map Viewer page rev 85 (`MAP_VIEWER_REV` 85, `MAP_VIEWER_REV_REQUIRED` 85): brush
  entities without a targetname are labelled (func_rotatingdoor, func_ladder, trigger_*
  and the rest), at the unnamed range, 700 in sight and 350 behind a wall. Before, only
  named ones (or the selection) were. The label sits at the middle of the entity's box,
  moving with a door that opens, not on its origin (a door's hinge, often in the wall).
  func_group and detail stay unlabelled, being part of the world.
- Map Viewer page rev 86 (`MAP_VIEWER_REV` 86, `MAP_VIEWER_REV_REQUIRED` 86): while
  ai_showroutes draws the AI routes, every path node with a mark gets a tag saying what
  it means, the map's own nodes as well as Modify's new ones: "⚠ no paths" (orange; the
  red X, no connection the AI can take), "⚠ N one-way" (red; the red arrowheads, ways
  the AI can go but not come back, a climb past ai_fallheight), "DONT_LINK" (blue; the
  blue circle, a node its spawnflag keeps unlinked on purpose). Before, only Modify's new
  and changed nodes had tags. A map node's tag sits just under its class label; within
  ai_showroutes_distance, past 350 units only when in sight, as the labels. The tags
  come from the pass that draws the marks (`buildRoutes`), so they always agree.
- Map Viewer page rev 87 (`MAP_VIEWER_REV` 87, `MAP_VIEWER_REV_REQUIRED` 87): the blue
  circle's tag tells its two causes apart. With the node's own DONT_LINK spawnflag it
  reads "⊘ DONT_LINK" (blue, on purpose). Without it the game set the flag itself while
  loading: dropped to the floor, the node lands on the very spot of an earlier one
  (`^~^~^ Duplicate node at (...) not linked`, `PathSearch::LoadNodes`), so it reads
  "⚠ duplicate of entity N $name: not linked" (orange), naming the node the game keeps
  (`nodeDupOf`, `nodeName`). The routes that seem to end at the circle are that earlier
  node's. m1l1 has one: entities 111 and 705 are both `$friendlynode` at
  ( -5824 768 448 ). A new node put on another's spot in Modify gets the same tag.

- Map Viewer page rev 88 (`MAP_VIEWER_REV` 88, `MAP_VIEWER_REV_REQUIRED` 88): triggers
  the level script spawns get their volumes. The reader kept only the keys it knows, so a
  setsize given through fields of the script's own (`local.minefield.setsize1 = ( 0 -430
  -500 )`, `.setsize2`, then `local.minefield setsize local.minefield.setsize1
  local.minefield.setsize2`) wasn't worked out and the trigger was a small cube; now any
  `<entity>.<field> = value` is kept (`LevelScript.fields`, `+=` too) and read back by
  later lines. A new **Show → Script trigs** button (`C_SCRTRIG`, on by default, off in the
  In-game look) draws each such trigger's setsize as a see-through box in the trigger
  green with its edges (`drawScriptTrigs`); under Script ents the trigger stays a small
  marker of its class's size (`markerBoxOf`), and selecting it outlines the whole volume.
  Tested with m3l1b's 11 respawned `$minefield` triggers.
- Map Viewer page rev 106 (`MAP_VIEWER_REV` 106, `MAP_VIEWER_REV_REQUIRED` 106): Modify's
  work can't be lost to a reload. A session's work was lost with no question asked: the
  log shows the page starting over (its AI paths worked out again) with no build, which is
  the pane reloading itself, most likely a browser key (F5, Ctrl+R while a text box had
  the focus, Alt+Left / Right). Now:
  - the launcher turns the pane's browser keys off (`AreBrowserAcceleratorKeysEnabled`;
    copy, cut, paste and select-all still work), and the page blocks F5, Ctrl+R and
    Alt+Left / Right / Home itself, text boxes included;
  - leaving or reloading the page with unsaved work asks first (`beforeunload`), also
    when the launcher opens another map or closes the viewer;
  - a moment after each change the work is copied to the launcher, which keeps it in
    `output/modify_recovery/<map>_<hash>.json` (per map and map_time; `MapApp._modify_backup`),
    or, in a browser, to local storage; when the map opens again with such a copy the page
    offers it back (Restore / Discard; `modRecoverAsk`, `MOHAA_MODIFY_RECOVERY`,
    `mohaa-modify-recovery`). A save or Discard changes clears it.
  The privacy notice names the folder.
- Map Viewer page rev 105 (`MAP_VIEWER_REV` 105, `MAP_VIEWER_REV_REQUIRED` 105): a new AI
  error tag, **no angle: CORNER_RIGHT** (or CORNER_LEFT, CRATE, LOW_WALL_ARC), on a path
  node with one of the spawnflags whose special attack faces the node's way but with no
  "angle" or "angles" key, so it faces yaw 0 (east) whatever the wall
  (`PathNode::GetSpecialAttack` measures the enemy's angle from the node's yaw and
  actor_cover.cpp turns the man to it; `nodeNoAngle`). For the map's nodes, Modify's
  changed ones and its new ones, with AI errors on. Retail m3l1b has three (two corners
  and a crate). The other flags don't use the node's facing (COVER, CONCEALMENT, DUCK,
  SNIPER).
- Map Viewer page rev 104 (`MAP_VIEWER_REV` 104, `MAP_VIEWER_REV_REQUIRED` 104): putting
  down an entity Modify places (Add / Alt+A, Copy / Alt+C, Move) makes it the selection
  everywhere: a new one lets go of the map's selected brushes and entities, as a click on
  it does, and More info (N), when open, turns to it (`modPlacedSel`). Before, the card
  stayed on what was selected before, so editing parameters there changed that entity.
- Map Viewer page rev 103 (`MAP_VIEWER_REV` 103, `MAP_VIEWER_REV_REQUIRED` 103): turning AI
  routes on says in Output where its paths come from: "from maps/m3l1b.pth (Pak5.pk3), 258
  nodes", "worked out here (no .pth for this map)", plus Modify's new nodes (`routesFrom`).
  A .pth made for another version of the map is no longer used: the game keeps a .pth only
  when the map_time stored in it is the .bsp's worldspawn "map_time" and builds the paths
  again otherwise (`PathSearch::ArchiveLoadNodes`), which is what happens to a copy Save
  as .bsp wrote (it bumps map_time) given the map's own name, so the paks' .pth was
  being drawn for it. Now the page works the paths out instead (`pathsStale`) and says
  why, with both times; the build's Output says it too (`paths_payload`, `map_time`). A
  .map, which has no map_time yet, keeps using the .pth.
- Map Viewer page rev 102 (`MAP_VIEWER_REV` 102, `MAP_VIEWER_REV_REQUIRED` 102): a .bsp
  saved with a broken Modify entity, and the viewer's misreading of it. Edit parameters
  took a quote left open as running on into the next lines (`"([^"]*)"` matched across
  them), so a slip like a lone `"` line turned the rest of the text, braces included, into
  keys and values of one entity; Save as .bsp wrote it as it was. The game reads it the
  same way (`COM_ParseExt`'s quoted strings run across lines; `SpawnArgs::Parse`), so the
  map loads, but that entity gets junk keys and the node written after the slip is lost.
  The viewer's decompiler then wrote the multi-line value into the .map as it was, the
  .map read back with one entity more than the lump, and every entity after it was one
  place out: static props showed their neighbour's model (a chair where the radar is) and
  the level script's entities lost theirs. Now: Edit parameters reads one `"key" "value"`
  pair per line and refuses a quote not closed on its line, a key without a value on its
  line, and a { or } inside a key or value, naming the line (`modParse`); Save as .bsp
  refuses an added entity with a line break, quote or brace in a key or value, or an empty
  key (`write_bsp_entities`, as it already did for changed ones); and the decompiler
  writes such a key or value on one line with braces taken out (`_map_safe`), with an
  Output line naming the entity, so the .map always has the lump's entities, one for one.
- Map Viewer page rev 101 (`MAP_VIEWER_REV` 101, `MAP_VIEWER_REV_REQUIRED` 101): Modify's
  entities get labels (Labels, 6), as the map's do: class, a path node's flag tag
  (`[COVER]`, `[CORNER_RIGHT]`, ...) and `$targetname`, with the same distances, fading,
  sight checks and no-overlap rule, and the selection colour when selected. A small
  filled tab in front tells them apart: **NEW** (amber) on an added entity, **EDIT** (blue)
  on one of the map's that Modify has changed (Modify draws that one instead of the
  map's marker, so it had lost its label too). `$targetname` / `#spawnflags` keys count as
  the game reads them (`simKvl`). A new node's AI tag now sits under its label, as a map
  node's does, instead of 40 units over its spot.
- Map Viewer page rev 100 (`MAP_VIEWER_REV` 100, `MAP_VIEWER_REV_REQUIRED` 100): a new
  **AI errors** button in SHOW, after AI routes (no hotkey), shows or hides the path-node
  tags that report a problem: "no paths", "N one-way", "own group of N" and "in the wall",
  for the map's nodes and Modify's. It turns on when AI routes is turned on and off when
  AI routes is turned off (whichever way: the button, `I`, the cvar list), and can be
  turned off while AI routes stays on (`AIERR`, `AIERR_KINDS`; followed in `setCvar`). Tags
  that aren't errors (DONT_LINK, a duplicate node, 48 paths full, cell full) are always
  shown. A group of new nodes not yet joined to the map's no longer tags every node with
  "own group of N" unless AI errors is on.
- Map Viewer page rev 99 (`MAP_VIEWER_REV` 99, `MAP_VIEWER_REV_REQUIRED` 99): Esc can no
  longer close the viewer and lose Modify's work without asking. When the last Esc would
  close it while Modify has new entities or changed map entities that no Save as wrote
  (`modUnsaved`, against what the last successful save wrote, `MOD.savedKey`), the page
  sends `mohaa-close-ask` and the launcher shows a choice (`MapApp._close_ask`,
  `_unsaved_dialog`; dark / light, or the system's look with "Use old popup windows"):
  **Save as .bsp** (greyed out when the map came from a .map), **Save as .map**, **Discard
  changes**, **Cancel** (also Esc and the window's X; it has the focus, so Enter can't
  throw anything away). Saving closes the viewer once the file is written
  (`modSaveThenClose`); cancelling the file box or a failed save leaves it open
  (the launcher calls `modSaveCancelled` when the box is cancelled). In a
  browser the page asks with the browser's own confirm box.
- Map Viewer page rev 98 (`MAP_VIEWER_REV` 98, `MAP_VIEWER_REV_REQUIRED` 98): Modify.
  The class list leaves out classnames that are model paths (`human/dday_ranger_private`,
  `human//german_wehrmact_grenadier`: the game spawns those as the .tik's own class), so it
  lists classes only (`modClassOk`). An added entity whose class or "model" key names a
  model is drawn with it (`modTik`, `modModelR`, `modModelsInst`): the map's own mesh when
  the map places that model, else one the launcher builds from the paks as Simulate's
  (`mohaa-sim-build`), its box only outlined meanwhile; before, every added entity was its
  class's box. A path node in a group of its own (joined to Modify's other nodes but not to
  the map's) is no longer a problem: "own group of N", blue, in the node's card in the
  note colour, and left out of the problem count and the Output lines. It used to read
  "cut off: Path not found", which only happens when someone is sent across. New check,
  not one the game makes: **in the wall**, a path node where a man standing on it (the
  actor's 30-by-94 capsule, lifted one 18-unit step) starts inside the map, with how far
  and which way clears it (`nodeWall`), for Modify's nodes in their issues and for the
  map's own in their card and, with AI routes on, as a tag. **Alt+A** is Add. In free-look,
  **Ctrl+W** / **Ctrl+S** move forward and back level with the ground, as Up / Down do
  (plain W / S still go along the view line). Modify's list is under its buttons, newest
  first. Shift+click on added entities (in the view or the list) selects several
  (`MOD.multi`); **Copy** (Alt+C) copies the selection, the map's own selected entities too,
  without targetname or target, and the copies follow the mouse together, spaced as they
  were, until a click puts them down (Esc takes them away); **Move** and **Trim origin** take
  the whole selection, and **Delete** removes it. **Undo** (Alt+Z) and **Redo** (Alt+Y or
  Alt+Shift+Z) step through every change to Modify's entities back to none added
  (`modHist`, `modUndoGo`; a whole Trim origin is one step). The Save row's Copy is now
  **Copy text**.
  Every note the status line flashes (green, at the bottom of the view: "No .pth for this
  map: its AI paths were worked out here", "Placed ...", "Undone ...") is also a line in the
  launcher's Output pane (`hostLog`, tag `ok`); the same note again within 2 s only once.
- Map Viewer page rev 97 (`MAP_VIEWER_REV` 97, `MAP_VIEWER_REV_REQUIRED` 97): a script
  trigger's volume (Script trigs) can be clicked: its sides go into the pick pass with the
  entity's pick id (`pickScriptTrigs`), so a click on one selects the whole trigger, as a
  click on a trigger brush does, and the mouse-over outlines it. While selected it is
  tinted with the selection's colour instead of a brighter green. With Script trigs off it
  can't be clicked. Before, a click went through it to the terrain.
- Map Viewer page rev 96 (`MAP_VIEWER_REV` 96, `MAP_VIEWER_REV_REQUIRED` 96): Simulate's
  controls. **Simulate** and **Reset** moved from SELECTION to the top of the SIMULATE
  section. Follow with the camera is split into **Follow** and **Eye view**: Follow alone
  rides behind the model as before but much lower (just above it rather than high over
  it); Eye view alone puts the camera on the path's first node at its angles when the
  simulation starts and leaves it there; both ride behind the model along its own facing
  at its exact angles, turning, climbing and banking with it. A **camera zoom** slider
  (24 to 4096 units behind, log scale) sets how far back the camera follows, and the mouse
  wheel changes it while the camera follows (Shift for bigger steps). Speed reads 0.25x
  and 0.5x instead of the fractions.
- Map Viewer page rev 95 (`MAP_VIEWER_REV` 95, `MAP_VIEWER_REV_REQUIRED` 95): **Simulate**,
  phase 1. With an `info_splinepath` selected (one of the map's, or one Modify added),
  SELECTION gets **Simulate** and **Reset** and a new SIMULATE section (between SELECTION and
  CAMERA) shows the path, its length in game time and what ends it. Simulate flies a model
  along it as a script's `followpath` does: the path starts at its first node (the selected
  node's chain followed back), each next node is the first entity its `target` names
  (`G_FindTarget`; a target that isn't an `info_splinepath` ends it), and each server frame
  (0.05 s) the model goes where `BSpline::EvalClamp` puts it for `splineTime`, which starts
  at -2 and moves on by 0.05 times the blended node `speed` until it passes the number of
  nodes less 2 (`ScriptSlave::FollowingPath`, fgame/scriptslave.cpp, fgame/bspline.cpp).
  Origins, angles (pitch, yaw and roll, so it banks) and speeds come from the nodes as
  Modify has them, so a node can be moved or retimed and the path flown again. The frames
  are worked out when it starts and drawn between, as the game's client does; the curve is
  drawn while the section shows (faintly through walls), with each node's facing. Simulate
  greys out while it flies and Reset stops it; at the end it resets by itself. **Choose...**
  opens a model picker with a search box: the models the map places, and (in the Map
  Viewer) every `models/**.tik` in the loaded paks, which the launcher builds as the map
  build builds a map's models (`mohaa-sim-models`, `mohaa-sim-build`; the path is checked
  against the paks) and hands back as page data (`MOHAA_SIMMODEL`). Until it arrives, or if
  it can't be drawn, a box with a nose flies instead. The model is lit by the light grid
  where it is, has no emitters, and is drawn but can't be clicked. Speed (1/4x to 4x) and
  **Follow with the camera** (behind and above it; moving the camera stops it) are in the
  section; the picked model is remembered (`mohaaMapViewerSimModel`, added to the Map
  Viewer's privacy wording among the display choices). Checked on m3l2's
  `$bomberpath` with the Stuka, against a Python copy of `EvalClamp`.
- Map Viewer page rev 94 (`MAP_VIEWER_REV` 94, `MAP_VIEWER_REV_REQUIRED` 94): Modify gets
  hotkeys for its selected entity, **Alt+M** Move, **Alt+T** Trim origin, **Alt+E** Edit
  parameters (every plain letter already has a job), each button's tooltip naming its own
  on a line of its own (Delete's: the Delete key). **Eye view** replaces To view (Move does
  its job better now): the camera where the entity sees from, by the map's entities' Eye
  view rules (`eyeViewFrom`, shared with `eyeView`), facing yaw 0 when it has neither
  angles nor a target. A click on the selected (green) row in Modify's list, so the second
  click of a double-click, does **Fly to**; a double-click no longer opens Edit parameters
  (Alt+E does). The keyboard list (H, F1) has the Alt keys.
- Map Viewer page rev 93 (`MAP_VIEWER_REV` 93, `MAP_VIEWER_REV_REQUIRED` 93): the keys the
  map's things take work on entities added in Modify too: **Backspace** hides the selected
  one (as its square in the list does; Ctrl+Z shows it again) and lets go of it, beside
  hiding the map's selection as before; **Delete** removes it, as Modify's Delete button
  does, and selects nothing after (so a second press can't take the next one). Delete
  leaves the map's own entities alone and says so. The keyboard list (H, F1) has both.
- Map Viewer page rev 92 (`MAP_VIEWER_REV` 92, `MAP_VIEWER_REV_REQUIRED` 92): a plain click on
  an entity added in Modify selects only it: the map's selected brushes and entities are let
  go, as a plain click on anything does. Before, they stayed selected beside it (only the
  other way round was fixed, rev 81). Shift+click still adds it and keeps them.
- Map Viewer page rev 90-91 (`MAP_VIEWER_REV` 91, `MAP_VIEWER_REV_REQUIRED` 91): hotkeys for
  the two Show buttons that had none. **I** turns AI routes (ai_showroutes) on and off,
  as its button does (on a map with no paths it says why); **Ctrl+B** (trigger boxes) shows
  or hides Script trigs. Shift now counts in a Ctrl or Alt combination (it used to be
  ignored there, so Ctrl+Shift+X was Ctrl+X); on its own it is still part of the key
  (Shift+G, `$`). The buttons, the keyboard list (H, F1) and the docs show them.
- Both launchers: closing one maximized no longer drops its bottom row to its least
  height when it opens again. The layout saved the sashes' places in the window (the
  bottom row's sash 683 pixels down in a maximized window), and the window opens at its
  normal size, where that is past the bottom. Now it saves the sizes of the panes that
  don't stretch, the bottom row's height (`bottomH`) and the details pane's width
  (`infoW`), measured back from the window's far edge however big it opens, and whether
  the window was maximized (`zoomed`), which it is again on the next start. The tree's
  width is kept as before. A layout saved before (`PANES_LAYOUT` 3) keeps the tree and
  gives the defaults for the rest.
- Map Viewer page rev 89 (`MAP_VIEWER_REV` 89, `MAP_VIEWER_REV_REQUIRED` 89): Show's **All**
  (`Ctrl+A`) sits on the line of AI routes, at the end of the Show buttons and in their
  style, instead of on a row of its own.
- The two launchers are renamed **`MOH Model-Map Viewer (Windows x86-x64).bat`** and
  **`MOH Model-Map Viewer (Linux - Mac OS).sh`** (they were `RUN -- Medal of Honor Viewer`
  `.bat` / `.sh` for a while, as the entry below says); the README, the privacy notice,
  `docs/requirements.txt`, the installer's messages and the docs name them so, and the
  updater retires the earlier pair too (`UPDATE_RETIRED`). Added `.gitattributes`: the
  `.bat` files are stored byte for byte (CRLF) and the `.sh` files with LF, whatever Git's
  line-ending setting on the machine, so a download from GitHub runs as written.
- One launcher per system for both programs: **`RUN -- Medal of Honor Viewer.bat`**
  (Windows) and **`RUN -- Medal of Honor Viewer.sh`** (Linux and macOS) replace the four
  `RUN -- Medal of Honor Model/Map Viewer .bat/.sh`. They open with a short title and a
  menu: **1** Map Viewer, **2** Model Viewer, or Up / Down and Enter (1 is selected at
  first); Q or Esc quits. The menu is `bin/mohaa_envcheck.py menu` (exit 11 / 12, 10 to
  quit), so it works alike on every system: `msvcrt` keys on Windows, the terminal in
  cbreak mode elsewhere (restored however it ends), reverse video for the selection where
  the console takes ANSI codes (Windows 10+ switched on with
  `ENABLE_VIRTUAL_TERMINAL_PROCESSING`), else one updated "Selected:" line; with no
  keyboard (input piped in) a plain prompt. A `.bsp` / `.map` / `.bak` or `.skd` / `.tik`
  dropped on the launcher (or passed to the `.sh`) skips the menu and opens in its
  program. Python is found first, since both need it, with one message for both. The
  `.sh` reopens itself in a terminal when double-clicked in a Linux file manager (in
  Terminal on macOS) and is bash 3.2 compatible (macOS's bash; no `${a,,}`). Both are
  generated by `tools/make_launchers.py`, which also removes the old four from the
  project; the in-app updater backs up and removes them too, once an update is in place
  (`UPDATE_RETIRED`). The privacy notice names the new `.bat` (one fewer
  `_PRIVACY_SWAPS`), and the README, `docs/requirements.txt` and the installer's
  messages follow.

## 1.0.001 hardening pass (November 2026)

A review against publicly hardened, standard coding practices (fail loud, atomic writes, vendored
dependencies, batch-file discipline) found seven bugs and a set of rule gaps; all are
fixed here. Page output is unchanged, so `VIEWER_REV` / `MAP_VIEWER_REV` stay at 80 / 78.
Design decisions and what was deliberately left out: [hardening-notes.md](hardening-notes.md).

Bugs fixed:

- **Half-extracted pak files were reused forever.** `_extract_one` wrote straight to the
  final path and treated any file larger than 0 bytes as cached, so an extract cut short
  by a crash or a kill left a short `.skd` / `.tga` / `.skc` that every later run reused.
  Extraction now streams to a temp file, must match the entry's declared size, and moves
  into place atomically; a cached copy is reused only when its size matches the entry.
- **Settings could be wiped without a word.** Both launchers wrote their JSON settings
  straight over the live file and ignored every error; a damaged file (half-written, or
  hand-edited with `C:\...` paths) loaded as `{}` and the next save replaced it with
  defaults, losing the pak list. Settings are now written atomically with a `.bak`; on load
  a damaged file is repaired (backslash paths), restored from the `.bak`, or kept aside as
  `.corrupt-<date>`, and the Output pane says which.
- **The updater could leave a mixed-version install and report success.** Files were copied
  over the program in place, a file that failed to copy was skipped silently, there was no
  backup, and a missing release tag quietly installed whatever was on `main`. Now: retried
  HTTPS download with a size cap, every zip CRC tested, the downloaded `docs/version.txt`
  must equal the version offered, the replaced files are first copied to
  `output/previous-versions/<n>/` (with `changelog.txt`), each new file is verified before
  it moves into place, and any failure restores the files already replaced. The locked-file
  swap after a restart is a small Python helper instead of a generated `.bat` (which lost
  non-ASCII paths and only ran on Windows); a restart that can't start now says so instead
  of closing the window.
- **Errors in the window vanished.** Under `pythonw` there is no stderr, and nothing
  installed `report_callback_exception`, so an exception in any button, menu, key or timer
  callback left no trace, and a crash at start-up looked like nothing happening (exit code
  0). Callback errors are now logged with their traceback and shown in red; a start-up
  failure shows a message box, is logged, and exits with code 1.
- **Model builds could crash on non-ASCII file names (Windows).** The Map launcher ran its
  builds with `PYTHONIOENCODING=utf-8`; the Model launcher's three build calls didn't, so a
  child printing a name outside the Windows code page raised `UnicodeEncodeError`. Every
  child build now uses `mohaa_common.child_env()` (UTF-8 output, vendored libs on
  `PYTHONPATH`) and decodes as UTF-8.
- **Two attachment builds at once could swap settings.** Overlapping attach-to-bone builds
  shared `self._attach_*` and one `_attach` folder, so one model's parts, idle animation or
  scale could end up in the other's build. Attachment builds now run one at a time.
- **Save as .bsp checked its file after putting it in place.** A copy that failed the
  read-back check was already sitting under the chosen name. The check now runs on the temp
  file, and only a verified copy replaces the destination (an earlier copy is kept as
  `.bak`).
- **The embedded pane fell back to the browser** ("'EdgeChrome' object has no attribute
  'web_view'"). tkwebview2 3.5.0 needs pywebview 4.4.1's `EdgeChrome.web_view` (pywebview 5
  renamed it), but installing tkwebview2 let pip put the newest pywebview over the pinned
  one in `bin/libs`, and the check only read the version in the metadata, where a stale
  `pywebview-4.4.1.dist-info` could sit beside newer code. `mohaa_envcheck.py` now treats
  "==" as an exact pin (another version, or a second version's `.dist-info`, is replaced
  and the stale metadata deleted), checks the installed pywebview code itself for
  `self.web_view`, and installs tkwebview2 with `--no-deps`. The next launch repairs a
  folder that has the wrong pywebview.
- **Every package could keep an old install record.** pip `--target` leaves an older
  version's `.dist-info` beside the new one on any upgrade, not only pywebview's, and the
  version reader could pick the old one and reinstall on every launch. It now reads the
  newest, reinstalls a package that has more than one, and after each pip run deletes the
  extra records of every package (dependencies pip re-resolved, like pythonnet, included).
- **`except ...: MC.swallowed(); pass`.** The `pass` after the call did nothing; 167 of them
  are gone from the five modules that had them (no change in behaviour).
- **The RUN window stayed open beside the program, and its text was lost when it closed.**
  It now closes by itself once the program's window is open (`mohaa_envcheck.py start`
  runs the launcher with `pythonw.exe` and waits for its ready signal; a program that stops
  first leaves the window open with what it printed, and one pause). Its text, pip's output
  included, is saved in `output/logs/run_map.log` / `run_model.log` and shown at the top of
  the Output pane. The Output pane also prints "saved <path>" whenever the program saves a
  file (settings, pak lists, Save as .bsp / .map...; not temp files, caches or logs), and
  the RUN window prints "wrote <package> into <libs>" after each install.

Rule gaps closed:

- New `bin/mohaa_common.py`, imported by every script: rotating logs in `output/logs/`
  (one per program part), `swallowed()` to log a deliberately handled exception (first five
  tracebacks per call site, then a count), crash hooks for the main thread and worker
  threads, atomic writes (temp file, fsync, read-back SHA-256, `os.replace`, optional
  `.bak`), damage-tolerant settings, the Pillow floor, HTTP with retries and backoff, and
  the child-process environment.
- Every broad `except` that doesn't re-raise (about 380 handlers, mostly
  `except Exception: pass`) now calls `MC.swallowed()` first, so its traceback reaches the
  log; behaviour is otherwise unchanged. A pak that fails to open, and a failed
  `mohaa_textures` import, are logged as warnings / errors instead of being skipped silently.
- Every file the programs write goes through the atomic writers (pages, `.obj`, sidecar
  `.js`, decompiled `.map`, caches, manifests, catalogues, settings, the shared pak list).
- Pillow 10.3 is enforced at run time on every platform (`mohaa_common.pil_image()`), not
  only by the Windows installer, and images over 8192 x 8192 pixels are refused.
- Vendored packages: a per-OS libs folder beside the scripts (`bin/libs`, `bin/libs-linux`,
  `bin/libs-mac`) is put first on `sys.path` by every script. The RUN files install into it
  with `python -m pip install --target`, through the new `bin/mohaa_envcheck.py`, which
  verifies each package by importing it in a fresh process (and reinstalls one that no
  longer imports, e.g. after a Python update).
- Importing `mohaa_launcher` no longer creates `output/`, sets environment variables or
  copies files; that moved to `init_runtime()`. `globals().update(...)` for the theme was
  replaced by an explicit `set_palette()`. The silent `hasattr(MTX, "build_shader_props")`
  fallback is gone.
- Options menu: **Open log folder** and **Reset settings...** (both viewers). The console
  log keeps the previous launch's copy (`.prev`).
- Child builds (`mohaa_view.py`, `mohaa_map_view.py`, `mohaa_bsp.py`) log their command line,
  exit code and any crash to their own log; `mohaa_bsp.py`'s command line prints errors to
  stderr.
- Privacy notice dated 4 November 2026 (`PRIVACY_TEXT`, `docs/PRIVACY.md`): six stored
  things, adding the program logs and the previous-versions folder, the settings `.bak`, and
  the `.sh` scripts. `docs/PRIVACY.md` had drifted from the program's text (it carried a
  map-grid phrase the program didn't show); it is now generated from `PRIVACY_TEXT`, and the
  grid moved into the Map Viewer's own wording, where it belongs (`mohaaMapViewerGrid`).
- `tests/`: `test_hardening.py` (27 regression tests), `check_batch_files.py`,
  `check_privacy_sync.py`, `check_init_attrs.py`, `fuzz_parsers.py`.

Windows scripts (.bat) and new Linux / macOS scripts (.sh):

- `RUN -- Medal of Honor Map Viewer.bat` and `python_installer_updater.bat` were LF-only;
  all three `.bat` files are now CRLF, byte-checked by `tests/check_batch_files.py`.
- One `pause`, at the very end, in every `.bat` (there were three or five, plus a
  `timeout /t 3`); every failure sets `EXIT_CODE` and jumps to `:end`. The RUN files run the
  launcher with `python.exe` and wait, so the window shows how it finished, instead of
  starting `pythonw.exe` and closing.
- Package checks and installs moved from batch into `mohaa_envcheck.py` (no more
  `"Pillow>=10.3.0"` or `v>=(10,3)` inside quoted batch strings); packages go into `bin\libs`
  instead of Python's own folders or `--user`.
- Scratch files are unique per run (`%RANDOM%`), so two launchers started together can't
  read each other's answer.
- `python_installer_updater.bat`: TLS 1.2 is added to PowerShell's protocols instead of
  being the only one allowed, the Python download is tried three times with a growing wait,
  and the packages go into `bin\libs` (refreshed with `--upgrade` when run on its own).
- New `RUN -- Medal of Honor Model Viewer.sh` / `... Map Viewer.sh` for Linux and macOS:
  find Python 3.8+ with tkinter, vendor Pillow into `bin/libs-linux` (`bin/libs-mac`), start
  the launcher, pause once when run in a terminal. `--target` works where pip refuses
  system-wide installs (Ubuntu / Kubuntu 23.04+, PEP 668).
- All four RUN files are generated from one template, so the Model and Map twins can't
  drift apart.

## 1.0.002 Modify performance (November 2026)

Adding or changing many entities in the Map Viewer's Modify section made the page lag. The
entities were never kept in HTML (`MOD.ents` is a JS array; the list is only a view of it);
the cost was in redrawing everything on every change. Only `bin/mohaa_map_page.py` changed.
`MAP_VIEWER_REV` / `MAP_VIEWER_REV_REQUIRED` go to 107, so cached map pages rebuild.

- **List drawn by window.** `modRender` used to rebuild every row with `innerHTML` on every
  change, each row carrying the entity's whole text in its tooltip. The list is now a
  scrolling box (22 px rows, newest first) that draws only the rows in view; its tooltip is
  built on mouse-over. A newly selected row is scrolled into view.
- **Heavy checks deferred.** `modLimits`, `paIssues` and the status line moved out of
  `modRender` into `modStatNow`, run at most once per animation frame.
- **`modEdited` without strings.** It compared two `JSON.stringify` results on every call
  (it is called for each entity from the list, the links and the hide sync); it now compares
  the key/value pairs directly, with the same answer.
- **Undo / Redo as JSON, uncapped.** Each step is kept as a compact JSON string instead of a
  deep copy of every entity, and the old 1000-step limit (`MOD_UNDO_MAX`) is gone: no step is
  ever dropped. `modRestore` takes a string or an object.
- **Backup stringifies once.** `modBackupNow` built the entities' JSON twice per backup; the
  string made for the change check is reused in the file's text. The file is unchanged.

Known limits: the undo steps are held in the page's memory as strings (smaller than before,
not on disk), so a very long session still grows them; the launcher's recovery file holds
the current state only, not the undo history. Checked with a JS engine on 3000 entities
(rows drawn, tooltip on hover, scroll window, selection scroll, 3000 undo steps round-trip,
`modEdited` cases) and the repo's tests; not yet timed in a real browser or WebView2.

## 1.0.003 Simulate on path nodes (November 2026)

The Map Viewer's SIMULATE section now also shows for an `info_pathnode` (a map's own or one
Modify placed). It stands a human with a weapon on the node and plays the animation the game
plays there, so a wall, a crate that is too high or a node too near a wall shows in the
animation itself. `MAP_VIEWER_REV` / `MAP_VIEWER_REV_REQUIRED` go to 108; the version to
1.0.003. The spline Simulate is unchanged.

- **The panel.** A **Human** drop-down (every `models/human/*.tik` whose own text says
  `classname Actor`) and a **Weapon** drop-down (`models/weapons/*.tik` with `classname
  Weapon` and a `weapongroup`, which leaves the grenades and `static_kar98` out; the group
  is shown in brackets), then **Spawn**, **Simulate**, **Reset** and **Remove**. The
  choices are remembered in the browser. **Spawn** (**Respawn** once he is there) stands
  him on the node, dropped to the floor (`pgDrop`, droptofloor) and facing the node's
  yaw, idling (`<weapongroup>_stand_alert01` over `<weapongroup>_stand_alert_legs`, as
  stand.scr). Changing a drop-down with him there builds the new one. Selecting anything
  else removes him; moving the node in Modify moves him.
- **What Simulate plays**, by the node's spawnflags, in the order the game's scripts play
  them (`PathNode::GetSpecialAttack` tests CORNER_LEFT, CORNER_RIGHT, then CRATE):
  CORNER_LEFT `_wall_alert_left`, `_wall_left_shoot_intro`, `_wall_left_shoot`,
  `_wall_left_shoot_outro` (cornerleft.scr); CORNER_RIGHT the same with `right`; CRATE
  `_crate_standtocrouch`, `_crate_alert`, `_crate_crouchtostand`, `_crate_shoot`,
  `_crate_standtocrouch` (overattack.scr); SNIPER `_aim` then `_shoot` over the alert
  legs; DUCK `_crouch_alert`. A name the group lacks falls back to `name01`, then the
  lowest `nameNN` (mp40 and bar have `crate_shoot01`). No flags, DONT_LINK, COVER or
  CONCEALMENT: he only stands there and Simulate is greyed out with the reason. A flag
  combination the AI refuses (`IsValidPathnode`, the page's `nodeFlagsBad`) has no
  animation either. A group with no clips for a role (bazooka has none for the walls or
  the crate) greys it out with the missing clip's name. A corner or crate node with no
  `angle` says it faces east. Each clip plays at its own frame rate, a short one held to
  0.35 s, and the last frame stays until **Reset**. Nothing stops him going through a
  wall: that is what it shows.
- **Built on demand.** The human and weapon are built by the launcher only when chosen
  (`mohaa-sim-actor`: `ModelBuilder` with `skin_wanted`, which records each drawn vertex's
  bone weights in the order the mesh is written, plus the skeleton's names, parents and
  base pose, as `build_payload` makes them). The animation of the node's role is built when
  **Simulate** is first pressed (`mohaa-sim-actor-anim`), solved in-process against the
  skeleton the mesh came from with the Model Viewer's `solve_anim`, and kept: **Reset** then
  **Simulate** replays it without a rebuild. Clip records go to the page as JSON
  (`MOHAA_SIMACT_ANIM`), the actor as a packet (`MOHAA_SIMACTOR`); the launcher keeps the
  last four actors' skeletons.
- **Posing.** The page does what the Model Viewer's does (`worldFromPose`, `skin`, ported
  as `actWorld`, `actSkin` with the conjugating quaternion kept), without the entity-angle
  root and the Y-up swap, and uploads the skinned vertices with `bufferSubData` each
  frame. The weapon is a rigid instance on `tag_weapon_right` (`Weapon::attachToTag_main`),
  placed as the Model Viewer's attachmodel is (its `ATT_BASE_ANG` is the identity). Some
  clips move it to `tag_weapon_left` (`Weapon::attachToTag_offhand`) with their server
  commands, `weaponcommand mainhand attachtohand offhand`: the right-corner clips hold it
  there from their first frame, and a few switch mid-clip. The launcher reads these from the
  catalogue entry (`hand_events`) into each clip's `hand`; the page carries the hand from one
  clip to the next, and starts every role with the weapon in the main hand.
- **New file `bin/mohaa_map_actor.py`**: the model lists, the flag to role rules, the clip
  resolver, the solver call and the skin recorder, apart from Tk so they can be tested. It
  is in the RUN files' file lists (`tools/make_launchers.py`, both launchers regenerated).
- **Hardening.** The page's requests are checked in the launcher: keys match `[A-Za-z0-9_-]`
  (64 at most), the model paths must be a `.tik` directly in `models/human/` or
  `models/weapons/` without `..`, roles come from a fixed set (never a clip name), a clip
  over 600 frames is refused, and every failure goes to the Output pane and back to the
  page (`MOHAA_SIMACT_FAIL`), which shows it in the panel.
- **Tests.** `tests/test_map_actor.py` (20: flag rules checked against the page's
  `nodeFlagsBad` for all 256 flag values, clip-name fallbacks, request checks, list
  filters; with `MOHAA_GAMEFOLDER` set, the real catalogue of a human against every weapon
  group and a solved clip). Checked by hand with a JS engine: the page's skin of the base
  pose equals `ModelBuilder`'s own mesh (0.000 difference), and an animated frame equals
  `compute_world`'s pose of the same `.skc` frame (0.002 at most), for three humans and
  roles; the panel's whole flow (spawn, build reply, simulate, clip reply, finish, reset,
  remove) was driven with stubbed GL and DOM, and the launcher's workers against the real
  paks' data.

Checked numerically for the weapon's placement: for the rifle, MP40, Thompson, BAR and MP44 in
every clip of the left, right and crate roles, the barrel (`tag_barrel`) points along the
line to the supporting hand (cosine 0.91 to 0.99) when the hand events are applied. Without
them the right-corner clips had the rifle pointing back through him, which is how the hand
events were found. The exception is `_wall_alert_right`, which has no hand command and keeps
the weapon in the main hand as the scripts do (cornerright.scr sets nothing before it); the
barrel then lies away from the other hand in that clip, as it does in the game's data.

Known limits: not looked at in a real browser or WebView2 (no display here), so the
weapon's look in the hand should be confirmed by eye. The gear a human gets for a `case weapon "..."` in his `.tik`
(helmet, belts) is not applied: the case values don't match the weapon names, so he is
built with the `.tik`'s first branch, as map-placed actors are. Clips are played one after
another without the game's blend between them. He doesn't take part in the pick pass or
the collision of Simulate's spline model: clicks go through him.

## 1.0.003, continued: actors that move, Modify deletes, path node errors (November 2026)

Work done after the Simulate entry above and before 1.0.003 was released, so the version
stays 1.0.003 and `MAP_VIEWER_REV` / `MAP_VIEWER_REV_REQUIRED` stay at 108 (a public 1.0.001
install has page rev 106, so its cached pages are rebuilt anyway; a page built during
development is rebuilt because its scripts are newer).

**Simulate's actor**

- **New controls.** Reset and Remove are gone. The section now has the Human and Weapon
  drop-downs, then **Spawn** (**Respawn** once he is there: back on the node, idling),
  **Pause** / **Resume** (freezes him mid-animation; every clock moves on by the pause),
  **Fly to** (the camera 120 units from his chest, keeping its heading), **Follow**, then
  **Simulate**, **Move** and **Trace path**. Deselecting the node takes him away.
- **Follow** is the game's third-person camera (`CG_OffsetThirdPersonView`): the eye at his
  head (82 up) plus `cg_cameraheight` 18, back `cg_cameradist` 120 along the view, 2 down
  (`cg_cameraverticaldisplacement`), a 10-unit box traced from his head so a wall keeps it
  out, and the pitch raised 2 degrees at a time while that leaves it under 40 units from
  his head. Moving the camera by hand turns it off.
- **Move** (a menu): **Run path** / **Walk path** follow the node's `"target"` chain (its
  target, that one's target, and so on; Modify's entities first, then the map's), **Run
  to** / **Walk to** go to whatever is clicked next: a node, any entity, or a spot (Esc
  cancels). Each leg is reached as the game sends a man to a goal
  (`Actor::MoveToPatrolCurrentNode`): an `info_waypoint` is walked to in a straight line
  (`SetDest`); anything else is routed by `PathSearch::FindPath` (the nearest path node he
  can see, else the nearest; the nearest the goal can see; an A* over the paths in use,
  leaving out drops past `ai_fallheight`). When that finds nothing the panel says "Path not
  found" and he stays put, as in game. The clips are `<weapongroup>_run_forward` and
  `_walk_forward` (new `run` and `walk` roles), and his pace is the clip's own movement
  (250 / 100 units a second for a clip that carries none). Once he has moved, Run path /
  Walk path wait for Respawn: from where he stands they would send him back through walls.
- **Steering as the server does it** (`actSimRoute`, from actor.cpp, actorpath.cpp,
  g_mmove.cpp), planned in 50 ms frames before he starts: `ActorPath::UpdatePos` aims him at
  a look-ahead point along the path (`PathLookAhead`: a swept area that grows 1024 a frame
  to 256², while a 30 x 30 x 60 box trace to it is clear), so he rounds corners;
  `FaceMotion` / `UpdateAngles` turn him toward his velocity (or his last 375-500 ms of
  movement) at 360 degrees a second; a path ends within 16 units of its end. Walls and steps
  (`MmoveSingle`) aren't tested, so nothing stops him in a wall.
- **Doors open for him** as for an AI in game (`Door::SpawnTriggerField`, `FieldTouched`,
  `TryOpen`, `DoorFire`, doors.cpp): each door group's bounds grown by 60 units in x and y
  and 8 in z are a trigger field (none for a door with `health`, TARGETED, or one that
  answers only players, NOT_MONSTERS); walking into it opens the door. Doors are solid to
  him, he is held to the door's `speed` * 64 units a second while it opens, and his
  look-ahead is cut short (`ForceShortLookahead`). The walk is planned on copies of the doors
  (`actDoorSim`; `doorsAdvance` takes a set of its own and draws nothing for a copy) and the
  door events are then played on the map's doors at their time (`actDoorFire`). A door that
  never opens for him stops him there, with a message naming it.
- **Trace path** draws his path as `PathSearch::ShowNodes` does for `ai_showpath`: start to
  end in blue, the part still to go in red (32 units up), and a yellow line to his next
  point. It turns on and off with AI routes and can be turned off on its own.
- **The clip moves him.** `parse_skc` (mohaa_view.py) now returns each frame's movement
  delta (`skelAnimFileFrame_t.delta`, `fdelta`), and `solve_clip` sends the running sum
  (`dl`). The corner clips step him about 28 units to the side to lean out and back again,
  so the clearance a CORNER node needs shows in the animation.
- **More nodes and roles.** He can stand on an `info_waypoint` (no animation; he can run or
  walk from it). LOW_WALL_ARC (256, Spearhead and Breakthrough only) plays the new
  `highwall` role (aim, then shoot, standing; anim/highwall.scr) or `lowwall` with DUCK
  (crouching; anim/lowwall.scr), and the panel gives the node's `low_wall_arc`. A CORNER,
  CRATE or LOW_WALL_ARC node with no angle faces its target, else the way the camera faced
  when he spawned. With several nodes selected that form one unbroken `target` chain, the
  first of them along the chain is the one he uses; any other multiple selection shows no
  Simulate (the spline Simulate needs a single selection too).

**Modify**

- **Deleting the map's own entities.** Delete on one of the map's point entities flags it
  DEL (its row reads `#N DEL` in red, its label DEL) instead of doing nothing: it is drawn
  nowhere, a path node among them loses its links, Save as .bsp leaves it out of the entity
  lump (`write_bsp_entities` takes `del` entries; the worldspawn can't be deleted) and Save as
  .map drops its block. Copy leaves it out. The button then reads **Restore**, which (like
  Undo) puts it back. The Delete key does the same for Modify's selected rows; what has no
  row (a brush entity, a static prop) can't be deleted.
- **Spawnflags** (a new button): a list of the selected entity's spawnflag bits, each with
  its value and name (the class's own from the QUAKED headers, then the editor's `!Easy`,
  `!Medium` ... that every class has; for a path node DONT_LINK to CRATE and LOW_WALL_ARC).
  A click sets or clears a bit, Clear takes them all off; each change is one Undo step.
  Hotkey Alt+S (again, or Esc, closes it), listed in the keyboard map with Alt+M / T / E.
- **Yaw** (Modify, after Trim origin; Alt+R): each press turns the selected entities to the
  next of 0, 90, 180 and 270 degrees, as `"angle"` on an `info_` class and `"angles" "0 yaw 0"`
  on anything else (taking out the other key); one Undo step a press.
- **X-ray off hides labels behind walls.** With X-ray (9) off, entity labels and the AI path
  tags show only where the camera can see their spot (`lblSeen`), at any distance and for
  selected entities too; with it on they show through walls within 512 / 350 units as before.
  The button's tooltip says so.
- **Why an entity can't be modified.** Selecting a `.bsp`'s static model (`static_*`,
  from the static model lump, not the entity lump) or a brush entity now says so in yellow
  in Modify, as an entity the level script spawns already did; the static model's info card
  adds that it isn't in the `.bsp`'s entity lump and can't be modified here.
- **Pinched pants cuffs on MOHAA Reborn's allied_pilot** (Model Viewer, and the Map Viewer's
  actors). The ankle helper was always posed as the retail rigs' `HOSEROTBOTH`, the calf's
  frame flipped 180 degrees about its Y. `parse_skd` now reads each HoseRot bone's variant
  (`hoseType`, as `LoadBoneFromBuffer2` does), and an ankle helper that is plain `HOSEROT` (or
  `HOSEROTPARENT`) is posed by the HoseRot port instead. Only `zzzzzzzz_Reborn_pak8.pk3`'s
  `allied_pilot.skd` has such ankles among the paks checked (Pak0, pak6, pak7 and the
  `zzz` paks: 48 retail ankle helpers, all BOTH), so every other model draws as before.
- **Changes on the info card.** A map entity changed in Modify gets a "Changed in Modify
  (not saved yet)" section on its info card (N): each changed key with the map's value
  struck through and the new one (spawnflags named), or DEL for a deleted one, before the
  map's own keys (`modChangesHtml`, `sfNamesOf`).
- **48-path relinking.** A map node that already has its 48 paths may have been cut short;
  when a node within 640 units of it is added, moved or deleted, it is linked again in the
  game's order, as the game would on the next build.
- An entity with a model gets thin white axes at its origin, turned with its angles, in
  place of the facing arrow, so its new origin can be placed exactly.
- Selecting an entity the level script spawns says that it can only be changed in the
  script (with its file and line).

**Selection and AI paths**

- **Same spawnflags** selects every shown entity of the same class with the same
  spawnflags (every CRATE node, say). **Same error** selects every path node with any of the
  selected nodes' errors: no paths, one-way, duplicate, no angle, in the wall, 48 paths
  full, and Modify's own. Hide and Clear moved up beside Fly to.
- **The 48-path limit on the map's own nodes** (`paOver`): worked out from the paths in use
  by going through each full node's candidates in the game's order. A node that had more to
  link gets a "48 paths: full" tag (always shown, like Modify's own) and a card line with
  the game's `^~^~^ 48 paths per node at (...) exceeded`; one with exactly 48 gets an
  information line. Paths worked out for a map with no `.pth` report how many nodes hit it.
- **Links on terrain.** A move from a node on a terrain grid line (x or y a multiple of 64
  from the terrain's corner) started stuck in the capsule trace, though the game walks it.
  It is now tried again 1 unit up (`pgCheckMove`): on m3l1b this finds 65 of the 93 links
  the game's `.pth` has that were missed, and adds none.

**Build and launcher**

- A `.pth` beside the map on disk now comes before the one in the paks, since the game reads
  loose files before any `.pk3`: the `.pth` the game wrote when it built a map's paths beats
  a stock one made for another version of the map.
- A model the level script spawns is shown and counted as the editor class of its `.tik`
  (its QUAKED header; a German soldier is `ai_german_wehrmact_soldier`), as a map entity with
  that model is, else `script_model`, instead of a class named after the model's path
  (`LevelScript` takes `tik_class`). In game it is spawned as the class the `.tik`'s init
  `classname` names (`SpawnArgs::getClassDef`: `Actor` for a human).
- Legend: the path node rows say where each kind of node belongs (with the 28-unit lean of
  the CORNER clips, and DUCK or CRATE heights), and DONT_LINK, DUCK and LOW_WALL_ARC have
  rows of their own. The CRATE description in mohaa_entdefs.py says not to add DUCK (the AI
  refuses the combination).
- Build lines starting with `!` show in the launcher's Output in yellow, as notes: the build
  carries on and they aren't errors.
- The RUN files' menu takes Space as Enter.
- **Map Viewer sliders saved in the settings.** Camera speed, FOV, cubic clip distance, grid
  size, Modify's trim step and Simulate's camera zoom are kept in
  `mohaa_map_viewer_config.json` (`sliders`) and come back the next time a map opens; until
  now speed, FOV, clip and grid were only in the page's local storage, which the embedded
  pane (private mode) forgets when the launcher closes, and trim step and camera zoom
  weren't kept at all. The page posts them (`mohaa-sliders`) a moment after a slider
  moves and asks for them when it opens (`mohaa-sliders-get`); the launcher keeps only the
  six known keys, as numbers. In a plain browser they stay in local storage.
- **Launcher tooltips stay inside the window** (both programs): `_tip_window` narrows a
  tooltip's wrap to fit the launcher window and then moves it so every edge is at least
  8 px inside (the top-right buttons' tooltips used to run off the right edge). The drop
  shadow is added after the move. A tooltip pushed up by the bottom edge can cover the
  widget it belongs to.
- `tests/test_map_actor.py`: 23 tests (2 need `MOHAA_GAMEFOLDER`).

Known limits: the walk doesn't test walls, steps or falls (only doors stop him), a door
closing on him (`DoorBlocked`) isn't simulated, and the run and walk clips play without the
game's blending between them. Checked with the repository's tests and `node --check`; the
look of the walk and the doors should be confirmed by eye in the launcher.

## Documentation (November 2026)

- Code comments reviewed again for the Map Viewer's newest parts: notes that described
  how the code used to be ("the old note stands", "actSimRoute replaced it") now say what
  it does. Unused code removed from mohaa_map_page.py: `actAlong`, `actTurn`, `ACT_TURN`,
  `actReset` and `actRemove` (left over from the Reset and Remove buttons). The unused
  spawnflag constants in mohaa_map_actor.py had the wrong values for DUCK, COVER,
  CONCEALMENT and SNIPER; they now match the game (1 to 128, and LOW_WALL_ARC 256).
- Python files use LF line endings throughout, as the repository stores them (some had
  been saved with CRLF). The `.bat` files stay CRLF.
- `.gitignore` leaves out local editor settings folders.
- Privacy notice dated 12 November 2026 (`PRIVACY_TEXT`, `docs/PRIVACY.md`): the Map
  Viewer's display choices now include Simulate's human and weapon (`_PRIVACY_SWAPS`).
- SECURITY lists the requests a map page sends its launcher, and how each is checked.
- README, map-viewer.md, doors-notes.md, engine-notes.md, game-cvars-candidates.md,
  project-overview.md and development-workflow.md describe the changes above.

## Animation Editor (November 2026)

- A third program, the Animation Editor, started from the RUN launcher's menu (3; exit code
  13 from `mohaa_envcheck.py menu`). It is the Model Viewer's window
  (`bin/mohaa_anim_launcher.py`, `AnimApp(mohaa_launcher.App)`) with its own title, settings
  (`mohaa_anim_editor_config.json`), console log (`output_console_anim.log`) and output folder
  (`output/animations`). It has no file kind of its own: a .skd / .tik dropped on the RUN
  launcher still opens in the Model Viewer. `tools/make_launchers.py` gained the `anim`
  program and regenerated both RUN launchers.
- `mohaa_launcher.App` reads its identity from class attributes (`RUNTIME_NAME`,
  `WINDOW_TITLE`, `CONFIG_PATH`, `CONSOLE_LOG`, `OUTDIR_NAME`) and has two hooks for a
  subclass: `_builder_extra_args()` (added to model and on-demand animation builds) and
  `_page_message(m)` (page messages the shared handler doesn't know). The Model Viewer's
  values are unchanged.
- `mohaa_view.py --editor` writes `<stem>_<kind>_anim_view.html`: the payload gains `editor`
  (`rig`, the opening pose's raw channels as `base`, and `apose` on Bip01 rigs) and every
  animation record its raw channels (`raw`, plus `mv` for a movement slot). The page inlines
  `bin/mohaa_anim_solver.js` and a temporary "Animation Editor" panel: start an edit from the
  selected animation, the A-pose or the opening pose; the edit is re-solved in the page and
  plays as an ordinary animation, and starting from an animation checks the page's solve
  against the built frames. Without `--editor` the page and sidecars are byte-for-byte
  unchanged, so `VIEWER_REV` stays 80.
- New: `bin/mohaa_skc_write.py` (lossless SKAN v13 reader / writer; 3,203 of 3,217 shipping
  .skc rewrite byte-identical, the rest are v11 / v12 prototypes the engine rejects) and
  `bin/mohaa_anim_solver.js` (the Python pose solver ported for the page). Tests:
  `tests/test_skc_write.py`, `tests/anim_solver_parity.py` (+ `.js`: every shipping clip,
  JS against Python, largest difference 7e-13).
- Editor: bone selection. While an animation is being edited the page draws the skeleton
  (Skeleton button) and a click on a joint (press and release without moving; a drag
  still moves the camera) selects its bone; the panel's bone list (tree order, with a
  filter) does the same. Only bones the engine reads channels for can be selected:
  ROTATION, POSROT and the IK foot. A thigh or calf selects its foot (the legs are IK);
  HoseRot / AvRot helpers and ZERO bones are shown but not selectable. The panel names the
  selected bone's type and whether this animation keys its channels. The overlay wraps the
  page's `draw()` from the editor script, so Model Viewer pages are unchanged.
- Editor: handles on the selected bone. Rotate: three rings in the bone's own X / Y / Z
  planes. Move (Bip01, POSROT tags and the IK feet): three arrows along the model's X / Y /
  Z. An ordinary bone's turn is written to its local "rot" (and "rotFK" when the animation
  has one); the foot's "rot" and "pos" are model-space, as the engine's IK reads them, so
  moving a foot re-solves the leg and moving Bip01 leaves planted feet in place. "Applies
  to" this frame, or every frame as the same offset from each frame's own pose. A bone the
  animation doesn't key gets its channels in every frame, from the pose shown; a foot also
  gets "pos" on its POSROT ancestors that lack one (Bip01 on an upper-body clip), since the
  solver places a POSROT bone with no position at its bind offset and the IK target is
  absolute. Undo / Redo buttons (60 steps). A handle takes the press before the camera
  does; quaternions keep the sign nearest their previous value.
- Editor: timeline. Keys are whole frames; the frames between keys are in-betweens, made
  from the keys either side (rotations by the solver's quat_slerp, positions and values in a
  straight line; before the first and after the last key they hold it). A clip starts with
  every frame a key, a pose as one key. A strip shows the frames and keys (click or drag to
  go to a frame); ◀ key / Set key / Delete key / key ▶, Copy pose / Paste pose / Paste bone,
  and the frame count and fps (the .skc frame time; the viewer's speed slider follows it;
  added frames hold the last key, removed frames drop their keys). A handle edit on an
  in-between makes it a key and refills the frames around it; "every frame" edits the keys.
  Undo covers keys, frame count and fps.
- Editor: Save .skc. The page sends `mohaa-anim-save` + JSON: every channel's four floats per
  frame, each frame's bounds (the box of the skeleton's joints, which is what the shipping
  .skc hold, not the mesh's) with `RadiusFromBounds` (q_math.c; it matches all 8,223
  shipping frames checked), and the frame's movement and turn. An edited clip keeps its own
  movement, turn and header flags (TAF_DELTADRIVEN on the movement clips); a new animation
  has zeros. For each leg whose foot is an IK target, "rotFK" is refreshed to the IK-solved
  leg in the frames that changed; untouched frames keep theirs. The Animation Editor asks
  where to save (default `<output folder>/skc`), writes with `mohaa_skc_write.save_skc`
  (atomic, keeps a .bak), sums the totals (`recompute_totals`), reads the file back with
  the writer's reader and `parse_skc` and compares every value, then reports to the Output
  pane and the page. An unedited clip saves with every channel value, delta and flag
  identical (misc/salute_idle, walks_runs/rifle_walk_forward). `parse_skc` also returns the
  header flags and each frame's angleDelta (`flags`, `fang`); editor pages carry them with
  the per-frame deltas.
- Editor: Add to game. After a save, "Add to game..." asks the Animation Editor for a name
  (`[A-Za-z0-9_]`, 47 at most: the engine's alias is `char[48]`) that no human .tik in the
  loaded paks already reaches (all 54 are read: some, like the den_actor dialogue, declare
  names of their own), then writes `<output folder>/mod/zzz_mohaa_custom_anims.pk3`: the
  .skc under `models/human/animation/custom/`, a `custom_anims.tik` with one animations{}
  block listing every custom animation (a registry, `custom_anims.json`, and copies of the
  files live beside the pak), and the game's own `models/human/new_generic_human.tik`,
  byte for byte, with one `$include` of it added (every human .tik includes that file;
  later paks override earlier ones, hence `zzz_`). New paths, so no `newanim/` copy can
  shadow them. Re-adding a name replaces it. The pak is then read back through
  mohaa_textures' Vfs: every human .tik's animation catalogue must list the name once,
  pointing at its .skc, and the .skc must load. Human (Bip01) animations only; the pak is
  never written into the game folder. Only files saved in this session can be added.
- SECURITY.md: a row for the editor page's requests (save and Add to game) and their
  limits. Privacy notice: the Animation Editor shows it under its own name with its own
  files (`_PRIVACY_SWAPS` in mohaa_anim_launcher.py); tests/check_privacy_sync.py checks
  those swaps too.

## Embedded 3D pane on Linux (November 2026)

- On Linux the launchers embed their pages too, with Qt WebEngine instead of WebView2.
  `bin/mohaa_webpane_qt.py` is a helper process that shows the page and puts its X11 window
  inside the launcher's pane (under Wayland both run on XWayland: the helper sets
  `QT_QPA_PLATFORM=xcb`). Qt's `QWindow.setParent` on a foreign window doesn't hold, because
  WebEngine recreates the view's native window when it switches to GPU drawing, so the
  helper re-parents it with libX11's `XReparentWindow` whenever it isn't inside. A click in
  the view gives it the keyboard (`XSetInputFocus`), and the helper reports it so a later
  click on a launcher widget takes the keyboard back. The page's
  `window.chrome.webview.postMessage` is a stand-in injected into every page and carried by
  QWebChannel; messages posted before the channel is up are queued. The profile is off the
  record.
- `bin/mohaa_webpane_linux.py`: `QtPane`, the launcher's Tk frame for the helper, with the
  WebView2 calls the launchers use under the same names, so the Model Viewer, Map Viewer
  and Animation Editor share their pane code unchanged: `load_url`, `core.ExecuteScriptAsync`,
  `core.AddScriptToExecuteOnDocumentCreatedAsync`, `core.WebMessageReceived +=`,
  `core.Settings.AreBrowserAcceleratorKeysEnabled = False` (no Reload / Back / Forward),
  `web.AllowExternalDrop = False`, `web.Dispose()`. `core` stays None until the helper is up,
  like WebView2's start-up. Page messages are handled on the Tk thread. If the helper stops,
  the reason (with the fix for a missing `libxcb-cursor0`) goes to the Output pane and the
  page opens in the browser (`App._embed_failed`).
- `mohaa_launcher.py`: `WEBVIEW_DOTNET` (True only with tkwebview2) now decides the .NET STA
  thread and the `os._exit` at the end, in all three launchers, instead of `WEBVIEW2 is not
  None`. `WEBVIEW_HINT` is the empty pane's "to enable" line for the platform: on Linux it
  points at the RUN file instead of the Windows-only packages (it used to suggest
  `pip install pythonnet pywebview==4.4.1 tkwebview2`, which can't work there), and the
  Windows one now says `python -m pip`. The Embed option drops "(needs tkwebview2)" on Linux.
- `mohaa_envcheck.py deps --embed` on Linux installs `PySide6-Essentials==6.11.1` and
  `PySide6-Addons==6.11.1` into `bin/libs-linux` (6.12 has no Qt WebEngine for Python),
  checks the system first (glibc 2.34+, Python 3.10 to 3.14, x86_64 / aarch64) and warns
  when `libxcb-cursor0` or an X11 display is missing. The `.sh` RUN file passes `--embed`;
  on macOS it says there is no embedded pane.
- Checked under Xvfb with the real Animation Editor: the helper starts, the page loads in
  the pane and posts to the launcher, the pane follows the window's size, the viewer's Esc
  closes it and stops the helper, a click moves the keyboard between the page and a
  launcher box, and a killed helper falls back to the browser. Not yet checked on a real
  KDE Plasma (Wayland) desktop.
- Animation Editor clean-up: the "temporary section" note is gone from the panel and the
  source. A failure in one of the editor's drawing hooks (the skeleton overlay, the
  timeline strip) is now said once, in the console and on the editor's status line, instead
  of being swallowed every frame. The launcher logs the error when mohaa_textures can't be
  imported.
- `tests/webpane_qt_demo.py`: a stand-alone Tk window to try the Linux pane by hand.
- README: the macOS and Linux install starts with three one-time steps: the Tk package,
  `libxcb-cursor0` (Linux, for the pane; with the Fedora and Arch package names) and
  `chmod +x` on the RUN file. Tried on Kubuntu: the pane works in the launcher.

## Map Editor (November 2026)

- The fourth program, started from the RUN file's menu (**4**, exit code 14): the Map
  Viewer's window (`bin/mohaa_map_edit_launcher.py`, `EditApp(MapApp)`) with its own title,
  settings (`mohaa_map_editor_config.json`), console log (`output_console_edit.log`), logs
  (`mohaa_map_edit_launcher.log`) and output folders (`maps_edit`, `maps_edit_standalone`).
  A `.bsp` / `.map` / `.bak` dropped on the RUN file still opens in the Map Viewer.
- `mohaa_map_view.py --editor` names the page `<stem>_<kind>_edit_view.html` and inlines
  `bin/mohaa_map_editor.js` at the `__EDITOR_JS__` token in the page template, just before
  `main()` runs. Without `--editor` the token is empty: Map Viewer pages of mohdm6, m4l0 and
  a hand-written `.map` built before and after came out the same byte for byte apart from
  the time stamp every build has in its page data, so `MAP_VIEWER_REV` stays 108. A build
  asked for `--editor` without the editor's file stops with exit code 6.
- The editor's page: an **Editor** section at the top of the panel with **Modify** moved
  under it, a line naming the map being edited and where Save as writes, and **New map...**
  (greyed out in a browser, which can't write the file).
- **New map...** (File menu, Ctrl+N, the page's button through `mohaa-edit-new`): a starter
  `.map` written where the user chooses (`output/my_maps/` at first): six 16-unit slabs round
  a 512 x 512 x 256 room, textured on the inside with textures the retail maps use and caulk
  outside, a `info_player_start`, a `info_player_deathmatch` and a `light`. Each face's
  three points are ordered so q3map's `MapPlaneFromPoints` gives the outward plane. The file
  is written atomically (`.bak` of a file it replaces), read back, and checked
  (`check_map_text`): braces balance, and every brush rebuilt from its planes closes inside
  the world (no side missing, nothing past `MAX_WORLD_COORD`).
- `mohaa_map_launcher.py`: `MapApp` now has the class attributes `App` has
  (`RUNTIME_NAME`, `WINDOW_TITLE`, `CONFIG_PATH`, `CONSOLE_LOG`, `OUTDIR_NAME`) plus
  `STANDALONE_NAME`, read in `__init__`, the config load / save, the title label, About,
  `_standalone_dir` and `_unsafe_to_wipe`, so the editor only overrides them. Its builder
  command adds `_builder_extra_args()`, a page message it doesn't know goes to
  `_page_message()` (as in the Model Viewer's launcher), and Clear built maps also takes the
  editor's `_edit_view.html` pages. The Map Viewer behaves as before.
- `tests/test_map_editor.py` (the starter room, its check refusing broken text and an
  open brush, page names, the editor's code only in editor pages); `check_privacy_sync.py`
  also checks the editor's privacy wording against the Map Viewer's notice.
- Checked under Xvfb: the three launchers start with their own title, settings and output
  folder; New map writes, checks and builds the room. The editor pages of mohdm6 and the
  room load in headless Chrome without a console error, and the room reads back as 6
  brushes and 4 entities. The `.sh` RUN file run end to end (menu 4, packages, the Map
  Editor's window), and in the Linux pane the page's New map button reaches the launcher,
  which writes the room and shows its page in the pane. Not yet checked on Windows.

## Map Editor: brush entities and the level script (November 2026)

- **Brush entities in Modify** (editor pages only, `bin/mohaa_map_editor.js`): selecting a
  door, trigger, ladder or other brush entity gives it a Modify row, so Edit parameters,
  Move, Trim origin, Delete / Restore and Undo work on it as a whole. Its place is its
  `origin`, as in the game (`SV_SetBrushModel`: the model at origin + its bounds); one with
  no origin key gets an anchor at the middle of its brushes. Its faces are drawn where the
  row puts them (the door code's `entPose`, the row's offset added to `doorXf`); DEL hides
  them. Save as `.bsp` writes the origin the game needs; Save as `.map` moves its brushes
  and patch points, keeping each face's texture where it was (texture lock: the shift
  changed by the move along the face's texture axes, `texVecs`). Copy refuses brush
  entities. The page's functions are wrapped by reassignment, so Map Viewer pages stay the
  same byte for byte.
- `mohaa_bsp.write_bsp_entities`: a changed entity keeps its `"model" "*N"` when the new
  keys have no model. The page reads a `.bsp`'s entities from its decompiled `.map`, which
  holds a brush entity's brushes instead of that key, so without this a saved door would
  have lost its brush model. The Map Viewer's Modify never sends brush entities, so it was
  not affected.
- **Level script...** in the Editor section: the map's `.scr` (beside the map file, or a
  starting script) in a box over the view, saved by the launcher (`mohaa-edit-scr-load`,
  `-save`: only beside the open map from disk, a `.bsp` or `.map`; 4 MB, single-byte text,
  no NUL; atomic with `.bak`, the file's own line endings, read back). The page is then
  built again and reopened (`mohaa-edit-scr-reload`), its camera handed back once the new
  page is ready (`mohaa-edit-ready`, `MOHAA_EDIT_CAM`) and Modify's unsaved work offered
  back by its recovery file.
- `bin/mohaa_webpane_linux.py`: messages a page posts before the launcher has added its
  handler are kept (200 at most) and given to the first handler, instead of being dropped.
  A page that loads quickly could otherwise lose its first messages (Modify's recovery
  question, the map's load-time notes).
- Checked: on m4l0 and mohdm6 a `func_rotatingdoor` and `trigger_use`s moved by
  ( 48 0 8 ) are drawn, saved and read back moved, the saved `.bsp` puts them exactly there
  in the Map Viewer and keeps their brush models; on a hand-made `.map` a moved door's
  texture coordinates are unchanged to the texel; the level script's launcher side (new and
  existing CRLF files, `.bak`, the refusals, the reload and camera) under Xvfb and its page
  side in headless Chrome. Not checked: a moved door in the game, Windows.
- Docs: map-viewer.md's known limits said new Modify entities are drawn as boxes without
  light; they are drawn with their model, lit by the light grid, when they have one.

## Map Editor: brushes (November 2026)

- **Brushes** in the Editor section (`bin/mohaa_map_editor.js`): select a brush in the view
  and change it by typed values: a new box of a given size on the surface ahead, a box's
  corners, move / copy by x y z, delete, clip on an axis value or a plane through three
  points, each face's plane (three points), texture, shift, rotation and scale, push a face
  along its normal, one texture on every face. Texture lock (on at first) keeps the faces'
  pictures in place as a brush moves, for Quake-style and `brushDef` faces.
- Each change is a checked edit of the map's text (the faces must close into a solid,
  corners inside 65536, numbers only), after which the scene is rebuilt from the text
  (0.1 to 0.4 s on the retail maps); a refused value changes nothing. Brush changes join
  Modify's Undo / Redo, its unsaved count and its recovery file.
- A texture browser: the map's textures and every texture in the loaded paks, filtered by
  what is typed. The launcher sends the list (`mohaa-edit-texlist`) and loads a texture the
  page doesn't hold yet from the paks (`mohaa-edit-tex`, on a worker thread; names must
  start `textures/`, with no `..` or control characters).
- Saving: Save as `.map` writes the brush changes with Modify's; Save as `.bsp` is refused
  once a brush changed (a `.bsp` holds its brushes compiled). The close question names the
  brush changes (`_close_ask` in the editor), and the recovery file keeps brush-only work,
  its changes checked by the launcher before it is written (`_modify_backup`). After the
  first brush change the page stops drawing the baked light.
- `mohaa_map_launcher.py`: Modify's `.map` save message also counts brush changes when the
  request carries them (only editor pages send them).
- Checked in headless Chrome on the starter room, a hand-made `.map` with a door and a
  trigger, and m4l0 (every operation, the refusals, Undo back to the exact text, recovery,
  the save and close requests), the launcher side under Xvfb (2,772 textures listed, a
  texture loaded and refused names, brush-only recovery, a `.map` written with three brush
  changes). Not checked: Windows, a changed map compiled and played in the game.

## Map Editor: patches and terrain (November 2026)

- **Patches** (editor pages, `bin/mohaa_map_editor.js`): a new flat patch, wall, cylinder
  or arch of a typed size; with one selected, each control point's x y z s t typed (or
  picked by clicking near it), the patch / a point / a row / a column moved by x y z, a
  copy, Turn 90, Flip, Delete, and its texture with s t kept, natural or fit. The panel
  says which way it faces (rows crossed with columns, as the normals in the game's `.bsp`
  files show), and the view draws its control net with the chosen point marked.
- **Terrain**: a new flat block of 512-unit patches on the 64-unit grid; with one selected,
  heights set or raised over a range of vertices, a smooth / cone / flat raise round a
  vertex within a distance, Smooth, holes cut and filled over a range of squares, the
  texture lines' texture, shift, rotation and scale, Move / Copy (64-unit steps) and
  Delete. Refused: off the 64-unit grid, past -8192 to 8192, heights past 32000; a patch
  spanning more than 510 in height is said (a `.bsp` holds 510 at most).
- Only what changed is written: a patch's changed points (its header and other points keep
  their text), a terrain block's changed heights, flags and texture lines (flags such as
  `maxdetail` kept). Every change is now written in the file's own line endings (CRLF in
  EA's sources), brushes included.
- Messages that counted brush changes now count geometry changes (brushes, patches,
  terrain): the close question, Modify's `.map` save message, the recovery question.
- Checked in headless Chrome on the starter room, EA's `mohdm6.map` and `m4l0.map` and
  m4l0's decompiled `.map`: every operation, the refusals, Undo back to the exact text,
  changes that differ from the file only where made, and a saved `.map` with new patches and
  terrain built again by the builder. Not checked: Windows, the game.

## Map Editor: the compiler, first part (November 2026)

- **ommap** (`tools/ommap`, from OpenMoHAA's `code/tools/ommap` at commit a2f3401, GPL):
  made to build again on Linux, Windows and macOS, with MoHAA's surfaceparms, the terrain
  record at the game's 388 bytes (`vec2_t` was three floats), MOHRadiant's `detail` groups
  taken into the world, `static_*` entities written as static models (and the static model
  index lump written from the right array), a missing shader file a warning, and
  `-gamedir`. The changes are listed in `tools/ommap/README.md`.
- `tools/build_ommap.py` builds it with the system's C compiler, or for every system with
  Zig's (`python -m pip install ziglang`); builds for Linux x86_64 / arm64, Windows x86_64
  and macOS x86_64 / arm64 are in `bin/ommap/`.
- **Compile map...** (File menu, F9, or the page's Compile button): the open `.map` through
  bsp (+ vis), with the paks' shader scripts in a game folder in the workspace
  (`bin/mohaa_compile.py`); the `.bsp` written beside the map (atomic, `.bak`, read back)
  and offered to open; a leak said, its trail written as `<name>.lin` and drawn on the page.
- `tools/bsp_compare.py`: two `.bsp` files compared lump by lump.
- Checked: EA's `mohdm6.map` compiled and compared with the game's `mohdm6.bsp` (bounds,
  models, entities and static models match; the same geometry drawn), the starter room
  compiled and a leaking copy's trail read (tests), the launcher's compile run under Xvfb,
  the page's button and trail in headless Chrome. Not done yet: light (it runs but leaves
  the lightmaps nearly black), terrain, EA's surface materials and collision bevels.
  Not checked: Windows and macOS builds run (built only), a compiled map in the game.

## Map Editor: the compiler, second part (November 2026)

- **Light** (`tools/ommap/mohlight.c`, `light.c`): the light step now runs for MoHAA. The
  world's `ambientlight`, `suncolor`, `sundiffuse` / `sundiffusecolor` and `sundirection`,
  light from the sky, spotlights, lightmaps for terrain, and the game's light grid
  (32-unit cells, a 255-colour palette, run-length coded columns). Fixed: a crash in the
  light tracer on 64-bit systems (a pointer cut to an `int`). Threads on Linux and macOS.
- **Terrain** (`tools/ommap/mohterrain.c`): `terrainDef` blocks compiled into the terrain
  lump (heights, holes, texture coordinates, neighbours, the level-of-detail tree) and
  the per-leaf terrain index lump.
- **Surface materials**: every brush side's shader record carries the surface types of
  all its brush's sides (stone when none is named) and the flags MOHRadiant writes on the
  face; draw surfaces share their side's record, so no-draw faces such as caulk stay
  undrawn.
- `info_splinepath` entities no longer count as inside the map for the leak test (m4l0's
  camera paths made it leak).
- **Compile map...** offers bsp + vis + light, bsp + fast vis + light, or bsp only; light
  runs after a leak (vis doesn't); F9 during a compile offers to stop it. The step output
  pipe is closed after each step.
- Checked against EA's `mohdm6.map` / `m4l0.map` and the game's `.bsp` files: the light
  grid's cells match (colours 15 apart on average on mohdm6, 10 on m4l0); lightmaps a
  little brighter than EA's; mohdm6's 6 terrain patches match in flags, heights, texture
  coordinates and neighbours; 104 of EA's 297 shader records matched exactly; the two
  mohdm6 maps look alike in the Map Viewer from the same camera. Tests: the room compiled
  with light (lightmaps, grid lumps) and with no drawn surface on a no-draw record. The
  launcher's compile run under Xvfb. Not done yet: sphere lights, `lightdef`s, static model
  light, terrain shadows, EA's terrain variance and patch dropping, materials between
  touching brushes, the extra collision sides. Not checked: Windows and macOS builds run
  (built only), a compiled map in the game.

## Map Editor: the compiler, third part (November 2026)

- **Lights for models**: the light step writes the game's sphere lights (every light
  entity but NO_ENTITIES ones) and, for each leaf, the lights that can reach it, the sun
  first where the leaf sees sky. The game lights players, weapons and other models from
  these; until now a compiled map had none.
- **Static props lit per vertex**: before the light step the launcher writes the static
  models' vertices (`<name>.smv`, from the Map Viewer's model code, split out of
  `ModelBuilder._build` as `_posed` / `_pack`, with `engine_vertices`), and ommap lights
  each vertex. Without it the game drew them unlit (full white).
- **Spotlights**: a light with `angles` or `radius` is a spotlight, as in the game's maps
  (it was `spawnflags 2`, which is NO_ENTITIES).
- **Hint and clip brushes** are open space, not solid: MoHAA's shaders for them have no
  `trans`, so the tree filled them in (a light inside a hint brush sat in solid).
- **Terrain** that no open leaf reaches is left out (m4l0: 241 patches).
- Checked against the game's mohdm6 and m4l0 (details in `tools/ommap/README.md`): the
  sphere lights equal EA's field for field; the leaf lists agree where it matters; static
  prop light has EA's layout, colours 27 apart on average on mohdm6; light grid and
  lightmaps as before. Found that EA's released sources are older than the shipped maps
  (hundreds of clip brushes missing), which explains most of the brush, side and shader
  differences. Terrain shadows were tried and left out: EA's own grids and lightmaps fit
  better without them. Map Viewer pages are unchanged by the model code split (compared
  apart from their output folder). Not checked: Windows and macOS builds run, a compiled
  map in the game.

## Map Editor: the compiler, fourth part (November 2026)

- **Light through foliage, fences and tree lines**: before the light step the launcher
  copies the `.tga` images of the map's `alphashadow` shaders from the paks into the
  compiler's game folder (`alpha_shadow_images` in `mohaa_compile.py`). ommap can't read
  the paks, and without an image it took the whole surface as solid: m4l0's tree lines
  were stopping the sun.
- **Light tracer**: a trace ending in solid had its hit point replaced by the trace's far
  end, so the sun test could miss the sky brush it reached (`light_trace.c`).
- **Static props**: lit by three quarters plus a quarter of their facing (was half and
  half), which gives EA's overall brightness on both maps.
- **Terrain holes in the level-of-detail data** as EA writes them: bits for fully holed
  children on every node, and the forced split on every node with a hole under it or
  reaching a hole's corner (`TerrainHoleFlags` in `mohterrain.c`).
- Checked against the game's mohdm6 and m4l0: m4l0's light grid now 6 apart on average
  (was 10), its lightmaps level with EA's surface by surface (were 9% darker), its static
  props mean 52 against EA's 60 (was 39); mohdm6's props 185 against 192 (was 180),
  the rest of its light unchanged. Terrain hole bits match EA's node for node on mohdm6 (98% on m4l0), split bits
  93% / 96%. Still different: terrain variance values (a third match), prop shading
  vertex by vertex. Not checked: Windows and macOS builds run, a compiled map in the
  game.

## Map Editor: the compiler, fifth part (November 2026)

- **Terrain detail as EA writes it**: a node's variance is how far its triangle's apex
  sits from the mean of its long edge's ends, the largest in its subtree (was the
  midpoint's error); `invisible` cuts a hole as `nodraw` does but forces no split;
  `maxdetail` triangles are kept at full detail; the forced splits follow the rule worked
  out from the game's maps (each `nodraw` hole, each `maxdetail` triangle, each triangle
  sharing an edge with a `nodraw` hole and the one across that one's long edge, then the
  node across each split node's long edge, in its patch or the one beside it on the
  512-unit grid), in `TerrainHoleFlags` (`mohterrain.c`).
- **Terrain in the leaves**: every world leaf, solid ones too, lists each patch one of
  whose smallest triangles' boxes its box meets, as EA's do; a patch cut away entirely is
  kept when a leaf lists it (`EmitLeafTerrain`, `writebsp.c`).
- **Lightmaps laid out and lit as EA's**: a texel every 32 units (was 16), or half a
  surface's width along an axis where that is less (`lightmaps.c`); texels stored rescaled
  by colour at 127, as the game doubles them on loading (`LightmapToBytes`); lights light
  surfaces 1.25 times as brightly as q3map's formula (`surfaceLightScale`). mohdm6's
  lightmaps, 8% darker than EA's surface by surface, are now level with them.
- **Static props reaching into brushes** are lit from the first clear point within 16
  units on the way to each light: ceiling lamps' bulbs were dark.
- **Light-step faults**: the patch-shadow setting of the grid's, the props' and
  vertex-lit surfaces' traces was never set, so the gcc and clang builds lit maps
  differently (now the same `.bsp` from every build); an alphashadow texel lookup could
  read outside its image, which crashed the clang builds on m4l0 (`light_trace.c`).
- Checked against the game's mohdm6 and m4l0: terrain holes and variance node for node
  (wherever the released source's heights are the shipped map's), forced splits 99.5% /
  99.3%, the leaves' patch lists by EA's rule on EA's own files exactly; lightmaps the same
  size as EA's on 94% / 98% of flat faces, level with EA's (median 1.00 on both), 7 / 8
  apart a channel texel by texel; light grid 15 / 6 apart; static props 22 / 26 apart a
  vertex (mohdm6 was 28). Still different: fences and grates (no side equations or
  fence-mask names yet, so the game takes them as solid to shots), the props' shading
  across each model, the last 0.5 to 0.7% of the forced splits. m4l0 keeps 731 patches
  against EA's 591 because the shipped map's terrain was trimmed after its source was
  released. Not checked: Windows and macOS builds run, a compiled map in the game.

## Map Editor: the compiler, sixth part (November 2026)

- **Fences and grates**: the shader records name their fence masks as EA's do (the
  shader's editor image, `ignore` for `nodraw`, `nomask` for terrain); fence sides get
  their texture coordinates as side equations (lump 10), which the game uses to let a
  shot through a fence's see-through pixels; a brush's collision record holds all its
  sides' contents (without it, a gate with `nodraw` round its face wasn't a fence to the
  game at all); bevel sides take the brush's first shader instead of none (a shot that
  met a gate's bevel stopped dead). `FenceMaskName`, `EmitSideEquation` (`writebsp.c`),
  the bevels in `map.c`.
- **Textures laid out by their images' real sizes**: ommap took every image it couldn't
  read as 64 by 64, and it can't read the paks, so most textures were stretched or
  squeezed. The compile launcher copies each used shader's image into the compiler's
  folder before the bsp step (`texture_images`, `map_shaders` in `mohaa_compile.py`),
  and ommap reads a `.jpg`'s size from its header (`JpegSize`, `shaders.c`).
- Checked against the game's mohdm6: the fence brushes' sides, shaders, masks and all
  82 side equations as EA's; texture coordinates EA's at 97% of vertices (was 9%), 93%
  on m4l0. Light unchanged on both maps. Test for a gate's fence data and a `.jpg`
  texture's layout. Not checked: shooting through a compiled fence in the game.

## Map Editor: the compiler, seventh part (November 2026)

- **Static props shaded as the game shades a model**: each light's strength is taken at
  the model's centre (the mean of its vertices) and each vertex takes it by how far it
  faces the light (v.n / |v|^2 from the vertex, times the distance from the centre), as
  the game's own model lighting does (`renderergl1/tr_sphere_shade.cpp`); the sun by the
  vertex's facing alone; and the whole model gets the world's ambient light and the light
  grid at its centre. Scales as the game's maps fit: lights 2, sun and ambient 2.6, grid
  0.234. It was three quarters of every light from any side plus a quarter by facing,
  which flattened the shading (a sandbag's top and sides came out alike) and left a
  lamp's outside dark when its light sat inside it. `MohVertexLight`, `MohStaticModelBase`,
  `MohGridLight` (`light.c`), `MohStaticModelLight` (`mohlight.c`).
- Checked against the game's mohdm6 and m4l0: lit on EA's own mohdm6, the props are 12.6
  apart a vertex on average (was 22.4), the mean 195 against EA's 192; compiled from the
  released sources, 18 on mohdm6 (was 22; the shipped map moved some lamps) and 21 on
  m4l0 (was 26), 11 on m4l0 leaving its trees out (was 23). Nothing else in the `.bsp`
  changes (every other lump the same as before). Test for a prop under a light. Still
  different: trees and bushes (30 apart on m4l0; EA's leaves are brighter, in the shade
  most of all). Not
  checked: a compiled map in the game.

## Map Viewer: moving surfaces (November 2026)

- **Water and other moving surfaces play as in game.** A shader that moves in game
  (`deformVertexes`, a moving tcMod, an `animMap`, a wave on its rgbGen or alphaGen) used
  to show one still picture. The build now packs its stages (`fx_payload`, `fx_stage`,
  `_fx_deform`, `_fx_rgb`, `_fx_alpha`, `_fx_tcmods`, `_fx_tcgen` in mohaa_map_view.py;
  `_parse_stage` keeps each texture bundle's tcMods, tcGen and animMap, the `nextBundle`
  mode and the depthFunc), and the page draws the `.bsp`'s polygons that use it one pass
  per stage with the game's lighting on (`FX`, `fxDraw`, `fxMods`, `fxNormals`, `VS_FX`,
  `FS_FX` in mohaa_map_page.py), redrawing up to 30 times a second while one is in view
  (`fxTick`). Retail Allied Assault maps with one: m1l2b, m1l3c, m2l2a-c, m3l1a/b, m3l2,
  m4l0-m4l3, m5l1b, m5l2b, m6l1a, m6l2a/b, m6l3a/c, mohdm3/4/6, obj_team3/4. Checked by
  rendering m2l2b, m3l1a, m4l0, m4l3 and m6l3c in a headless browser: the frames change
  over time where the moving surfaces are.
- `MAP_VIEWER_REV` / `MAP_VIEWER_REV_REQUIRED` go to 109 and `INDEX_VERSION` to 11 (the
  cached shader index now keeps the stages), so cached map pages and indexes rebuild.

## Editors folded into the viewers (November 2026)

- **Two programs again.** The Animation Editor and the Map Editor are no longer programs 3
  and 4 behind the RUN menu: they are modes of the Model Viewer and the Map Viewer.
  **View → Edit animations** / **View → Edit map** (or the **✎** button beside Help, or
  `Ctrl+Shift+E`) turns the mode on or off and builds the open file again in that mode;
  the choice is kept in the viewer's settings (`editor_mode`). `App._editor_set`,
  `_editor_button`, `_menu_items_editor` (mohaa_launcher.py) appear when the running class
  sets `EDITOR_LABEL`; the Model Viewer runs `AnimApp` (`bin/mohaa_anim_edit.py`, was
  `mohaa_anim_launcher.py`) and the Map Viewer `EditApp` (`bin/mohaa_map_edit.py`, was
  `mohaa_map_edit_launcher.py`), whose builder flag, page names and cached-page check
  apply only while the mode is on. The editors' own settings, console logs and output
  folders are gone: they use their viewer's (editor pages are `_anim_view.html` /
  `_edit_view.html` beside the viewer's). An update removes the two old launcher scripts.
  New map (Ctrl+N) and Compile map (F9) are always in the Map Viewer's File menu; New map
  turns Edit map on. `Ctrl+Shift+E` because `Ctrl+E` is the Map Viewer page's Script ents.
- **Save as .map after a geometry change alone.** Removing terrain (or any brush or patch
  change with no entity changed) left Modify's Save as `.map` greyed, since Modify's
  render counted entities only. `edSaveButtons` (mohaa_map_editor.js) now lights it for
  any brush, patch or terrain change and keeps Save as `.bsp` greyed with a tooltip
  saying why; undoing every change greys both again. Checked in headless Chrome on an
  m3l1a editor page.
- **Compiled maps crashing the game a second after spawning**: not found yet. The
  compiler's output was checked against OpenMoHAA's loaders and the light grid lookup
  (every read in range) on the starter room and m4l0; what was checked and what still
  differs from EA's output is in [map-editor.md](map-editor.md) (Known limits). A bsp-only
  compile (no lightmaps, no light grid) is now labelled in the dialog and the Output pane
  as for the viewer only.
- Docs: README, map-editor.md, project-overview.md, development-workflow.md, SECURITY.md,
  PRIVACY.md and tools/ommap/README.md describe the modes; the RUN menu (1 Map Viewer,
  2 Model Viewer) and `tools/make_launchers.py` are back to two programs, with the editors'
  files in their viewer's lists.

## Edit map / Edit animations switch in place (November 2026)

- **No rebuild when the editor is turned on or off.** Turning View → Edit map or Edit
  animations on or off used to close the page and build the file again as a separate
  editor page (`_edit_view.html` / `_anim_view.html`). Every page now carries its editor,
  dormant: mohaa_map_view.py always inlines mohaa_map_editor.js, and mohaa_view.py always
  includes the rig, the raw `.skc` channels and the animation editor (`EDITOR` is on;
  `--editor` is accepted and changes nothing, `--no-editor` leaves it out). The page head
  reads `#edit=1` from its URL into `window.__EDITON__` and defines `setEditorMode(on)`,
  which runs the editors' hooks (`__EDITHOOKS__`). `App._editor_set` runs it in the open
  page and keeps the flag in the URL used for a reload (`_editor_hash`); nothing is closed,
  rebuilt or reloaded. One page name for both modes, so `_builder_extra_args` and the
  editors' `_viewer_html_name` are gone; `_html_current` checks every page against the
  editor's own files.
- Map page, mode off (`EON()` in mohaa_map_editor.js): the Editor section is hidden and
  Modify goes back to its own place (`edMode`, `MODHOME`), the title loses "Map Editor -",
  `modTakes` takes no new brush entity, `edPickSync` selects nothing and `edMarks` draws
  only the leak trail. Rows and brush / patch / terrain changes already made stay, and
  still save, undo and go into the recovery file. Model page, mode off: the Animation
  Editor panel, skeleton overlay, joint picking and handles are off; an edit in progress
  is kept for when it is turned on again.
- Checked in headless Chrome on m3l1a (a brush entity taken only with the mode on, a
  terrain removal keeping Save as `.map` lit after the mode is turned off, the section and
  Modify's place both ways) and allied_pilot (the panel both ways, the edit kept).
- `MAP_VIEWER_REV` 110 and `VIEWER_REV` 81, so cached pages rebuild once with the editor in
  them. A model page is about 30% larger (the editor and each animation's raw channels).

## Edit animations: posing tools (November 2026)

- **Drag tool** (the default): any joint follows the mouse in the plane facing the camera
  (`screenDelta`, `camAxes`, from project()'s own turns). What it moves (`dragKind`): the
  hips, pelvis or lower spine move the body (Bip01's "pos"; with the feet planted both
  feet become IK targets where they are, so the knees bend); a foot (or its knee / thigh)
  moves the foot's IK target; tags move; any other joint is pulled to the mouse by
  turning the bones above it (`applyReach`, cyclic coordinate descent over `reachChain`:
  2 bones for hands and fingers, 4 for the head and neck, or as set).
- **Rotate tool**: drag inside the circle round the selected joint to turn it about the
  view line; Shift tumbles it about the screen's up and side lines. Bip01 with **feet:
  move with the body** turns the whole body with the feet's targets carried round
  (`applyTurn`): flips, lying down, hand-stands.
- **Axes** keeps the rings and arrows. All three tools work on this frame or every key,
  and share one undo step per drag (`beginEdit` / `endEdit`: the whole change re-applied
  to the snapshot taken at the press).
- Typed values for the selected bone (turn in degrees about X, Y, Z from its parent, a
  foot's facing; its place), **Reset bone** (the pose the model opened in), **Copy from
  other side** and **Mirror pose** (left and right swapped across the model's middle; each
  bone's axis correction taken from the symmetric A-pose, `mirrorCorr`).
- Plain-language hints: under the tools, and beside a joint the mouse is over.
- **The "solver check: DIFFERS" message is fixed at its cause.** The page's pose solver
  (mohaa_anim_solver.js) lacked the ankle helper's HoseRot variants that mohaa_view.py
  has (`hoseType` 0 / 1, as MOHAA Reborn's allied_pilot.skd uses): it flipped the ankle
  cuff as on a retail rig, 1.1 off on bar_wall_left_shoot. Ported, `hoseType` added to
  the rig the page gets (`EDITOR_RIG_KEYS`) and to tests/anim_solver_parity.py; 203
  clip / rig cases including the Reborn pilot match to 1e-13. If the check ever differs
  again, the panel says so in plain words (only the preview is affected, never the saved
  file) and the Output pane logs the bone, dimmed.
- `VIEWER_REV` 82.

## Edit map: building in the view (November 2026)

- **Tools in the Editor section**, used with the mouse in the 3D view (mohaa_map_editor.js,
  `EDTOOLS`, `edToolHtml`, the capture-phase mouse and key handlers): Select, **Draw
  brush**, **Resize**, **Move**, **Clip** and **Terrain**. Each drag is drawn as outlines
  (`ED.prev`, added to `edMarks`) and written once on release, one Undo step, on the grid
  size (`gridSize()`, 8 at first).
- **Draw brush** (`edDrawDown`): an outline dragged on the plane of the surface under the
  mouse (its main axis: floor, wall or ceiling), then a height set by the mouse along that
  axis (`rayLineT`), then a click. Shapes: box, 3- to 16-sided prism (`edPrismFaces`,
  corners on whole units), cylinder and pipe (curved patches, upright).
- **Resize** (`edResizeDown`): a brush face dragged along its normal; checked as it moves
  (`edCheck`), red when it would turn the brush inside out.
- **Move** (`edMoveDown`): a brush, patch or terrain block slid over the floor, Shift up
  and down, Alt a moved copy; terrain in 64-unit steps.
- **Clip** (`edClipDown`, `edClipDo`): two points and the eye make the cutting plane, so the
  cut follows the line drawn on screen whatever depth each click lands at; a third point
  tilts it. Enter cuts, Shift+Enter splits into two brushes (one text change), Tab flips.
- **Terrain** (`edTerrDown`): single triangles cut or filled by click or drag (the second
  "( nodraw )" group of a vertex is the square's other triangle, `terrainTris`; ommap and
  the game already took them one by one, only the panel did whole squares); raise / lower
  by dragging, flatten, smooth, within a radius with a smooth edge. The terrain under the
  mouse is found behind clip and other editor brushes too (`edTerrHit`).
- The panel: tools and their options first, a one-line summary of what is selected with
  Delete, and every typed value folded under **Exact values**.
- Checked in headless Chrome on the starter room (a box drawn 64 x 128 x 64, its top
  pulled to 128, moved 64, clipped; an 8-sided prism drawn and split in two) and m3l1a (one
  triangle cut, ground raised).

## Edit map: building in the view, second part (November 2026)

- **Corners and edges** (Resize, `edGrabAt`, `edGrabDown`, `pointDrag`): a brush's corners
  (white crosses, `edCornerMarks`) and edges are dragged on the axis plane most square to
  the view (Shift: up and down), on the grid. The brush is rebuilt as the convex hull of its
  corners (`hull3`, `facesFromCorners`), each new face taking the texture of the old face
  that faced most the same way. A patch's control points drag the same way.
- **Texture tool** (`edPaintDown`, `edFaceTex`): click paints a face (Shift: the whole
  brush; patches and terrain patches too), Alt+click picks the texture under the mouse,
  Ctrl+click selects a face for Fit, turn, flip, shift, scale and Natural. A list of tool
  textures beside the Texture box (`TEXPRESETS`: caulk, hint, vis, skip, clip, playerclip,
  monster clip, nodraw, trigger, origin, areaportal, ladder, caulksky, weapon clip).
- **Curved shapes**: cone (`edPatchCone`) and pipe bend (`edPatchElbow`, a quarter torus)
  join the cylinder; all three can be drawn on a floor, wall or ceiling (built standing on
  z, then turned by a cyclic swap of axes so they still face outward).
- **Patches**: +rows / −rows / +cols / −cols (`edPatchGrow`: de Casteljau halving keeps the
  shape; removing merges two spans back), **Cap ends** (`edPatchCap`: a disc patch on each
  closed edge, facing away from the patch), **Thicken** (`edPatchThicken`: a copy pushed back
  along each control point's normal, rows reversed so it faces the other way, plus strips
  on every edge that isn't a seam or a point; `edAddPatches` writes them as one Undo step).
- **Region** (`edRegionSet`, `edInRegion`, wrapping `faceShown` and `entShown`): only what
  lies within the margin round the selection is drawn.
- **Terrain**: **paint texture** (a terrain patch's texture line, reached behind brushes),
  **draw a new block** (`edTerrNewDown`, `edTerrNewText`: whole 512-unit patches on the
  64-unit grid, optionally fitted to the ground round it), and for a selected block in any
  tool **Join edges** / **Fit to neighbours** (`terrHeightsMap`, `terrFit`: edge heights
  from the neighbouring blocks' shared vertices, the inside blended as a Coons patch).
- **Map Viewer: Hints (`Ctrl+H`)** now covers vis brushes too (`C_HINT|C_VIS`), so hint,
  skip and vis brushes show in the In-game look without switching to the Editor look.
- Checked in headless Chrome on the starter room (a corner raised 32 to give a 7-faced
  brush, hint painted, a texture picked, a face fitted, a pipe bend given two more rows and
  a control point raised 40, a cone drawn on a wall, a new terrain block, a cylinder capped,
  a flat patch thickened into a slab of 6 patches, a cylinder into a tube) and m3l1a (244
  hint and vis faces shown by Ctrl+H in the In-game look, a block's 17 shared edge
  vertices raised 40 and joined back, a terrain patch painted through a brush, Region round
  one block drawing 12 of 2,683 faces).

## Edit map: Compile builds what you see (November 2026)

- **Compile... works on any open map, changes included** (`edCompileAsk`, `_edit_compile`):
  the page sends its text (a `.bsp`'s decompiled `.map` with every edit in it), the user picks
  the steps and where the `.bsp` goes, the text is written beside it as `<name>.map` (kept,
  to open and carry on later) and compiled there. It used to refuse a `.bsp` ("a .bsp is
  already compiled") and compile only a `.map` as saved. A `.map` there that Compile didn't
  write, the opened map, and the opened `.bsp` are replaced only when the user says so
  (kept as `.bak`). The page counts its changes saved once they are in the compiled `.map`
  (`edCompiledSaved`). F9 and the menu ask the page for its text the same way.
- The Editor section's note says how Compile works now, and that baked light comes back
  once the map is compiled.
- **The compiler builds as EA's does**, checked by compiling the same `.map` with EA's own
  `Q3map.exe` (run under Wine as a reference only, never shipped):
  - each static prop gets its model's collision brushes from the paks
    (`models/<model>.map`, turned, scaled and moved with it), so props are solid in the
    game, and worldspawn's `map_time` is set to the compile's time, so the game never pairs
    the new `.bsp` with an old `.pth` (`ea_prepare`, on the map's copy);
  - no edge bevels (`noEdgeBevels`, tools/ommap/map.c): brush sides now match EA's count
    exactly (decompiled m3l1a: 28,285 against 63,923 before);
  - the Windows build leaves out the editor's pak headers, so it builds from
    `tools/ommap` alone; all five programs in `bin/ommap` rebuilt.
- Tests: `CompileFlow` (the launcher's flow from a `.bsp`'s page, with the `.map` questions)
  and `AsEaBuildsIt` (the map_time stamp, and a prop's collision planes against EA's).

## Updater: files newer here than GitHub's (November 2026)

- **A file saved here after GitHub last committed it isn't offered as an update**
  (`update_check`, `_update_newer_here`). The manifest already kept a file changed here after
  an update; one changed before any check saw it matching (work not pushed yet) was offered,
  older than the copy here. Now, for a differing file the manifest can't place, the file's
  time here is compared with GitHub's: the newest commit's date first (`/git/commits`, one
  request), then for a file older than that the newest commit touching it (`/commits?path=`,
  at most 30 a check, each answer kept in the manifest by the file's blob SHA, `dates`). A
  file still as the updater installed it is offered whatever the dates, so a commit made
  before an install and pushed after it still reaches it. The update window, the Output pane
  and the log say which files were left so.
- Privacy notice dated 18 November 2026 (`PRIVACY_TEXT`, `docs/PRIVACY.md`): the update record
  also keeps when GitHub last committed a differing file, and the check reads commit dates.
- Tests: `Updater` (newer than GitHub's newest commit, newer than the file's own commit only,
  an installed copy offered whatever the dates, the lookups cached).


## Map Editor: full vis in minutes, MBuilder's options (November 2026)

- **Why vis ran all night**: a decompiled map has lost its `vis_leafgroup` entities (the
  compile consumes them; a `.bsp` keeps only their `common/vis` brushes), and full vis of an
  open map follows every path each portal might see through. MBuilder sat at 99% for over
  9 hours on a decompiled m3l1b.
- **Vis groups put back** (`restore_leafgroups`, `bsp_leafgroups`, `find_origin_bsp` in
  mohaa_compile.py): Compile turns the map's loose vis brushes back into groups on its copy
  of the map, each targeting the groups it never sees in the original `.bsp`'s vis (m3l1b:
  115 groups, 3,493 blocks). The decompiled `.map` itself is left as it was.
- **ommap reads them as EA's compiler does** (`map.c`, `prtfile.c`, `vis.c`, `visflow.c`):
  the bsp step writes the groups' clusters and blocks to `<map>.lgv`; vis leaves blocked
  clusters out of each row, and also out of the work with worldspawn's `vis_derived` (or
  `-derived`); worldspawn's `farplane` (when `farplane_cull` is 0) or `-farplane N` skips
  portals further apart. `-nomanvis`, `-noderived`, `-nofarplane` turn these off.
- **A cap on the vis work** (`-cap N`, ommap): past N flow steps for a portal, everything
  its paths might still see counts as seen, so a capped portal sees more than it would
  have, never less. Compile passes 100,000 (Cap the work per portal, on by default):
  m3l1b's full vis took 2 min 51 s on two cores; 10,000 took 32 s. Without the cap it
  hadn't finished after 22 minutes. Against a full vis of the same tree run to the end, the
  capped one sees 12% more and every pair the full one sees both ways.
- **MBuilder's switches in the Compile window**: bsp verbose, no curves, no detail, no hint
  (`-nohint`, new in ommap: hint and vis brushes don't split the map), entities only
  (`-onlyents`: the entities written into the `.bsp` compiled before, vis skipped; ommap
  now leaves the static props out of them), detail as structural;
  vis verbose, passage only, merge, groups skip the work, ignore the farplane, vis groups,
  the cap; light verbose, extra, no shadows; and more switches for each step. The `.bsp` can
  go straight into the game's maps folder for its gametype (`maps`, `maps/dm`, `maps/obj`),
  and the game can be started with it after (its command line, `g_gametype` and `+devmap`),
  as MBuilder does. Each step's time is in the Output pane, and vis's progress shows as it
  comes (`_printf` flushes).
- A hint brush splits the map by its hint sides only, not its skip sides, as EA's compiler
  does (`facebsp.c`). A Windows machine with more than 32 CPUs no longer runs the compiler
  on one thread.
- Tests: `CompileOptions` (the switches, the cap's number, groups put back from a small
  `.bsp`, twice the same), `Compile.test_entities_only` (only the entity lump changes; no
  `.bsp` before: refused) and `CompileFlow`'s switches.
- The game started after a compile gets `+set logfile 2` by default: the engine then flushes
  `qconsole.log` after every line (`com_logfile`, qcommon/common.c), so a crash keeps the
  log's last lines; with the usual buffered log they are lost.

## Map Editor: the in-game crash, door textures, theme key (November 2026)

- **Wires, bars and grates were vertex lit** (`lightmaps.c`): q3map's `SURF_POINTLIGHT` is
  0x800, which is MoHAA's `SURF_NONSOLID`, so every nonsolid surface got lightmap -3, which
  EA's compiler never writes. The game spammed "Vertex color specified for shader
  'textures/general_industrial/ge_wires_para', but vertex colors are not valid for this
  model" and crashed on m3l1b a moment after the player looked into the room past the
  bunker door. Those surfaces now get lightmaps: m3l1b's faces and patches are lit the way
  the game's own `.bsp` has them.
- **Doors, crates and other brush entities had shifted textures** (`map.c`,
  `AdjustBrushesForOrigin`): their textures now stay where the editor shows them, as in
  EA's compiler (m3l1b: 91% of their vertices at the game's own texture position, from 2%).
- **Ctrl+T is the theme everywhere**: in either viewer's page, Ctrl+T (and the page's
  theme button) switches the whole launcher's theme, page included, instead of only the
  page's panel; in a plain browser it switches the page. The page's own `T` (Map Viewer)
  and `L` (Model Viewer) theme keys are gone. The Map Viewer's Triggers filter moved from
  Ctrl+T to **Ctrl+U** (`FILTER_KEYS`, the Show button, the legend and the keyboard map).
- **The Compile window's three step choices have tooltips**: what each does and roughly how
  long it takes, plus how long the last compile of that kind took here (`compile_last` in
  the settings).
- **The real freeze: terrain** (`mohterrain.c`). The game didn't crash, it stopped
  responding ("not responding") as soon as terrain came into view: looking down the room
  past the bunker door, or flying out with noclip. A terrain patch's two big triangles take
  one diagonal or the other (`TERPATCH_NEIGHBOR`), and neighbours must alternate for the
  renderer's splits to meet across patch edges. ommap alternated them only inside each
  `terrainDef`, and a decompiled map has one `terrainDef` a patch, so every patch had the
  same diagonal and the splits went round in circles. They now alternate across the whole
  map from its first patch: m3l1b's 426 patches get exactly the game's own flags.
- The "Compiled" question says it opens the `.bsp` here in the Map Viewer (not the game);
  its button is still **Open the .bsp**.
- **Terrain level-of-detail words** (`mohterrain.c`, `mohaa_bsp.py`, `mohaa_compile.py`;
  first thought to be the cause of the colour bars below, which it wasn't). EA's `terrainDef` vertices can carry `nodetail`,
  `important` and `trivial` (and `invisible`, a hole that splits nothing); the decompiled map
  had none of them, so far terrain dropped to big triangles that the game's texture
  coordinates smear. ommap now reads the words as EA's compiler does (a leaf all `nodetail`
  and not `nodraw` never splits, 0x4000, passed up and down the tree; `important` doubles
  a leaf's variance, `trivial` halves it), the decompiler writes them from the `.bsp`'s
  variance tree, and a compile of a decompiled map that lacks them puts them back from its
  original `.bsp` (`restore_terrain_detail`, said in the Output pane). m3l1b recompiled:
  8,970 never-split nodes (the game's own `.bsp` has 8,968) and the same variances. The
  page and the editor take `invisible` as a hole like `nodraw`.
- **A long vis group stopped the bsp step** ("Token too large", m2l1): a group can block
  hundreds of others, more than the 1,023 characters a `.map` value holds. The restored
  groups now spread their names over `target`, `target2`, `target3`... and ommap joins them.
  Test: `CompileOptions.test_long_leafgroup_target_is_split`.
- **Lighting, measured, not changed**: recompiled lightmaps against the game's own (mean,
  ours / game's): m3l1a 1.01, m5l1a 1.04, mohdm6 1.08, m3l1b 1.09 (its terrain 1.37, its
  sunlit floors 1.27). m3l1b and m3l1a have the same sky settings (`sundiffuse 3`), and
  m3l1a matches, so no general rule for the sky light came out of it yet.
- **The real cause of the long colour bars on terrain** (`mohterrain.c`): the texture
  coordinates. A terrain patch's texture now turns and shifts as a floor brush face's does
  (s = x, t = -y, turned, then shifted), as EA's compiler does it; ommap turned it the other
  way and shifted t the other way. Worse, `cos(270)` came out as -4e-8, putting a corner's t
  at -1e-8: the game takes `floor()` of a patch's lowest coordinate
  (`R_PreTessellateTerrain`, renderergl1 `tr_terrain.c`), so the whole patch moved one
  repeat over, past the edge of a `clampmap` texture (m3l1b's grass borders and corners),
  which then smeared its last row of pixels into bars. Right angles now turn exactly.
  m3l1b recompiled: 425 of its 426 patches get the game's texture coordinates exactly
  (from 282); the last differs only by one whole repeat, from EA's own float noise. m4l0
  from EA's source: 580 of 591 (from 557), the rest whole repeats. The Map Viewer already
  drew terrain this way, which is why the page looked right and the game didn't. Test:
  `Compile.test_terrain_texcoords`.

## Map Editor: the world's keys, Compile's map-only choice (November 2026)

- **The world's keys in the Map Viewer** (`mohaa_map_page.py`): the stats line under the
  map's name ("decompiled from the .bsp (v19)", or "$world: N keys") lists the worldspawn's
  keys in its tooltip and opens the world's card when clicked; so do its row in the class
  list and Find (`world`, `$world`, `entnum: 1022`, the world's ENTITYNUM_WORLD). The card
  (`infoWorld`) describes each key (OpenMoHAA `fgame/worldspawn.cpp` and the compiler's own
  keys), shows what changed, and edits them as `"key" "value"` lines; nothing is selected.
  The edits (`WED`) go with Save as `.bsp` (the entity lump's worldspawn: `_find_entity`
  takes entity 0 for a worldspawn change), Save as `.map` and Compile (`worldMapText`:
  only the block's key lines are written again, its brushes, patches and terrain stay).
  The fog follows `farplane` / `farplane_color` as they are typed.
- **Compile window** (`mohaa_map_edit.py`):
  - a fourth choice, **map file only**: the `.map` (the page's changes and the MAP box's
    keys) written where chosen or in the game's maps folder, nothing compiled
    (`_edit_save_map_only`); "bsp only (a look in the viewer)" is now "bsp only (for
    viewer only)" so the four fit on one line;
  - what a choice doesn't use is greyed out (Quick test: passage vis, vis groups skip the
    work, the farplane and the cap, which fast vis ignores), and a box with nothing that
    applies is hidden (bsp only: VIS and LIGHT; map file only: BSP, VIS and LIGHT);
  - a **MAP** box beside LIGHT (the row scrolls sideways): the worldspawn's keys as
    `"key" "value"` lines, with a list that adds a key and a tooltip saying what each does;
    checked before the window closes (`parse_key_lines`) and written into the `.map`
    (`set_worldspawn_keys` in `mohaa_compile.py`);
  - the three "more switches" boxes have tooltips listing the compiler's other switches for
    that step;
  - the game's program is shown under "Start the game", with **Browse...** to pick it (kept
    as `game_exe`); with Start the game ticked and no program found, Compile asks for it
    first (`_game_program_ask`). The command line is split as a shell would (`shlex`), so a
    quoted value with spaces stays one word; each word goes to the game as its own
    argument, in its own folder, as a shortcut's target gives them.
- Tests: `CompileFlow.test_map_only_with_world_keys`, `CompileFlow.test_world_keys`.
- **Light step: `-sunscale N` and `-skyscale N`** (`light.c`): the sun's and the sky's
  baked light scaled without changing the map's keys (the game's own sun for models keeps
  `suncolor`). m3l1b recompiled with `"sundiffuse" "1"` matched the game's brightness but
  its sunlit ground was about 10% bright and its shading flatter; a fit of the game's own
  terrain lightmaps against our sun and sky gives 0.77 x the sun and the sky at
  `sundiffuse 1`. Relit with `-sunscale 0.77`: 93% of m3l1b's terrain texels within 5 of
  the game's (8% before), mean difference 2.9 (from 8.9). Listed in the Compile window's
  LIGHT "more switches" tooltip. Measured on m3l1b only (the other maps measured are cut
  off at the lightmaps' limit outdoors), so it isn't the default.

## Light: EA's own rules, found with EA's light step (November 2026)

- EA's `Q3map.exe` and `MOHlight.exe` now run here (Wine needed `/run/user/0`; MOHlight
  with `-threads 1`, as its pak reader isn't thread safe), so the light step was checked
  against them directly on test maps (a 4096-unit sky box with a floor, and a pillar), and
  four rules found (`mohlight.c`, `light.c`):
  - **A one-character key value is ignored**: MOHlight reads a worldspawn light key only
    when its value is longer than one character. `"sundiffuse" "3"` (m3l1b, m3l1a, m2l1)
    lights as the default 1; `"3.0"` lights as 3. This is why m3l1b looked right with
    `"sundiffuse" "1"`: its "3" never did anything in EA's tools.
  - **`sunlight` is the sun's colour** when it is there (read after `suncolor`, into the
    same place). mohdm1 (`"sunlight" "255 243 171"`, `"suncolor" "65 60 45"`): its
    lightmaps went from half the game's to within 10%.
  - **The sky is EA's**: its 92 directions, (1 + cos) / 2 each, every other one counted
    twice, 2.3 / 92 x sundiffuse x the colour each (an open floor 1.07 x the colour, not 1).
  - **No sky light (`sundiffuse` 0 or less, or the new `-nodiffusesun`): the sun x 1.3.**
  On the test maps our lightmaps are EA's to the byte (sun at four angles, sky, sundiffuse
  0.0 / 0.5 / 3.0 / "3", sunlight); on m3l1b within 1% of MOHlight's. Left: EA lets a little
  more sky past a tall object right beside a surface.
- **The game's own maps aren't what MOHTools gives** for their keys: MOHlight on the
  decompiled m3l1b is 8% brighter than the game's `.bsp`, on m2l1 32% (Pak5's lightmaps were
  baked by another version or with other settings). The Compile window's LIGHT box now has
  **Sun scale** (`-sunscale`), 0.77 by default, which brings ours closest to the game's
  maps: m3l1b 88% of the terrain texels within 5 of the game's (15% at 1), m2l1's sunlit
  floors 108 against the game's 101 (113 at 1). 1 lights as MOHTools does.
- Tests: `CompileOptions.test_switches_checked` (the sun scale's switch).
- The Compile window's **Sun scale** has a tick box like the other switches (ticked by
  default; unticked, no `-sunscale`).

## Map Editor: new brushes stay selectable (November 2026)

- **A new brush couldn't be clicked again once deselected** when its kind was hidden by a
  Show button (a caulk cube with Caulk off: its faces weren't drawn, so they weren't in the
  pick pass either), and a drawn box vanished as soon as it was made. A brush, patch or
  terrain block whose text an edit since the last save wrote (added, moved, resized) is
  now "new" (`EDNEW`, `edNewCalc` in `mohaa_map_editor.js`): drawn and clickable whatever
  the Show buttons hide (only Hide hides it), outlined in amber (`edNewLines`), and its More
  info card starts with a note that it is new and not in the map's file or a `.bsp` yet.
  Saving (Save as .map, Compile, or discarding on close) makes it the map's own again
  (`edNewSync`). Checked in the page: a caulk cube with its category hidden stays drawn
  (6 of 6 faces), the view's pick at its centre returns it, and after a save it follows
  the filter again.

## 1.0.010 (November 2026)

- Released as v1.0.010: everything in the November 2026 sections above (the Map Editor,
  the built-in compiler ommap and its EA light rules, the world's keys, the Compile
  window). `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say
  1.0.010; the updater finds it by the tag `v1.0.010`.
- The EDITOR section's note (`edNote`) is a short list instead of one paragraph: what
  Compile..., Save as .map / .bsp do, that nothing is written over the map without asking,
  and how brush entities move.
- The launcher's choice windows (Compiled, Replace..., unsaved changes) wrap their text at
  520 pixels (`DIALOG_WRAP`, `_unsaved_dialog`) instead of one window-wide line; the Compiled
  question is two short paragraphs.
- **Sun scale 0.82 by default** (was 0.77): the game's own m3l1b against compiles at every
  scale from 0.70 to 1, terrain texel by texel. 0.82 has the least difference (mean 2.6 of
  255, 91% within 5) and no overall bias; 0.77 left the ground about 2 levels dark (what
  showed as slightly heavier shading on the terrain in the game), 1 about 8 bright.


## Map Editor: compiling again, the eyedropper (November 2026)

- Compile... no longer stops with "open a map first" when the file the page was opened
  from is gone (moved, renamed or deleted after the first compile). `_edit_compile` takes
  the map from the launcher's last open, else from the page's own `srcFile`; when that file
  isn't there any more, a page that sent its text still compiles (the log says the file is
  missing; a `.bsp` page's vis groups are not read back from it), and one that sent no
  text says to open the map again, naming the path. F9 only needs a page or a last open
  to ask the page.
- The compile log leaves out the compiler's blank lines (hundreds of them on a big map).
- An eyedropper button (a pipette) beside the EDITOR section's *- tool textures -* list
  (`edDrop`, `edTexAt`, `edDropTake` in `mohaa_map_editor.js`): click it, then click any
  surface in the view and its texture goes into the Texture box, whatever tool is on. A
  brush face, patch or terrain patch gives the map's texture; any other surface the page
  draws gives its shader (without `textures/`); a model or entity says to click a surface
  and keeps the eyedropper on. A drag still turns the camera, the cursor is a pipette while
  it is on, and Esc, the button again or another tool turns it off. The Texture tool's
  Alt+click uses the same lookup (`edTexAt`), so it now also reads a `.bsp`'s own surfaces
  and keeps a terrain pick inside the block.
- The Texture box follows the selection (`edSelTex` in `edPickSync`): a newly selected
  brush, patch or terrain block, or another face of the selected brush, puts its texture
  in the box: the face, patch or terrain patch clicked, else the picked face, else the most
  used texture (a real one before a `common/` tool texture). A texture chosen with
  Browse..., *- tool textures -* or the eyedropper goes on the selection too
  (`edTexApplySel`): every face of a brush, a patch, every patch of a terrain block, as one
  Undo. While the Texture tool or terrain paint is on (`edTexPainting`), the box is the
  paint: it neither follows the selection nor repaints the selected brush. Checked in the
  page: three clicked brushes each put their face's texture in the box, Browse... and the
  tool-texture list retextured the selected brush, and with the Texture tool on Browse...
  left it alone.
- **Copy (Alt+C) takes brushes**: with Edit map on and brushes, patches, terrain blocks or
  brush entities selected, Modify's Copy button and Alt+C start the editor's copy
  (`edCopySet`, `edCarryStart`, `edCarryPlace` in `mohaa_map_editor.js`) instead of saying
  that only point entities are copied. The copies follow the mouse as Modify's do (middle
  under it, bottom on the surface, on the grid; terrain on 64-unit steps; a drag still
  turns the camera) until a click puts them down; Esc, Alt+C again or another tool takes
  them away. Brushes, patches and terrain go into the entity each came from; a brush
  entity is written as a new entity after the map's last, without `targetname` or
  `target`, its `origin` moved with it. Everything goes in as one change (`edDoMany`: one
  rebuild, one Undo / Redo). A selection with both brushes and entities isn't copied (the
  log says to leave one kind out); entities alone still get Modify's Copy. The button
  shows `Copy (N)` for brushes too (`edCopyBtn`).
- An entity added to the map's text sits after the static props on a `.bsp`'s page:
  `isStaticProp` doesn't count it as one, and the level script's entities after it keep
  their models (`scriptEnts` moves `D.modelOf` and the entity light along). A rebuild
  clears the selection before anything reads it, so an Undo that takes an added entity
  away leaves nothing selected past the map's end.
- Exact values no longer has its own texture box and Browse... for the picked face: the
  Texture box above does it (it follows the face clicked, and the Texture tool paints one
  face). The face's texture is shown as text; Set face keeps it.
- **Classname** row under the Texture box (`edClsHtml`, `edClsApply`, `edClsOpen` in
  `mohaa_map_editor.js`): the selection's class, and Browse... with the brush entity
  classes (the definitions' brush classes, sent as `bcls` by `brush_classes` in
  `mohaa_map_view.py`, and the map's own brush entities' classes, with how many). Typing a
  class and Enter does the same. Brushes and patches of the world (or a func_group) become
  one new entity of that class after the map's last, their text moved into it (one Undo);
  a brush entity gets the class through its Modify row (a key change, so Save as .bsp keeps
  it without compiling). `worldspawn` isn't given to a brush entity, terrain stays in the
  world, and point entities selected too are left to Modify's Edit parameters. Checked in
  the page: a world brush became `func_rotatingdoor` entity 537 (Undo put it back), a
  `trigger_use` became `trigger_multiple` in its Modify row, and a selection with a path
  node too was refused.
- **A brush entity's brushes one by one** (editor on): `keyOfHit` gives the brush under
  the mouse (`p` key) for a brush entity too, so a door and its `common/origin` brush are
  picked, Shift+clicked and deselected separately; `selFocusEnt` still hands Modify the
  entity whose brushes are selected (its row: keys, Edit parameters, Move as a whole).
  `edCopySet` counts an entity whose every brush is selected as that entity (Copy makes a
  new one) and some of its brushes as brushes (copied into it); Modify's focus row is not
  counted on its own. Classname with a brush entity's brush selected renames the entity.
  Edits select by `edKeyOfPrim`.
- **Move moves the selection**: pressing on a brush that is part of a selection of more
  (`edMoveSelDown`) drags all of it, brushes, patches, terrain and whole entities (their
  `origin` key with them); Alt+drag drops a copy of all of it; one Undo. Checked in the
  page: a two-brush func_rotatingdoor moved 32 -16 0 together and stayed selected.
- **Resize hover**: with Resize on, the face under the mouse is outlined in green (C_GOOD),
  or the corner / edge a drag would take (`edResizeHover`).
- A rebuild forgets the hover's last hit, so an Undo that takes an added entity away no
  longer trips over it.
- **Fixed: the map going black after Classname turned a brush into an entity.** The view
  culls faces by boxes made once per face (`CULL.fk` / `CULL.fb`, `cullPrepFaces`), kept
  until the face count changes. Moving a world brush into a new entity keeps the count but
  reorders the faces, so the boxes belonged to other faces and terrain and walls were culled
  (seen on m3l1b: the picks there found the sky). `edRebuild` now drops the boxes with
  every edit, which also keeps a moved or resized brush from being culled by its old box.
- **Resize hover in place of the red**: the selection's red outline (and the mouse-over's)
  is drawn after every other line, so it covered the green one. While the green shows, the
  edges under it are left out of those outlines (`edRzOutlines`: the face's plane, or the
  edge a drag would take, on that brush only) and put back when the mouse moves off
  (`edRzRestore`). Checked in the page: hovering a face of the selected brush took its 8
  edges (16 indices) out of the red, 48 to 32, and moving away put them back.
- **Entity / Move into** row under Classname (`edJoinHtml`, `edJoin` in
  `mohaa_map_editor.js`): with brushes of an entity selected, a list of their entities and
  the world (the first entity selected chosen) and Move into, which moves the selected
  brushes and patches into that entity's block, out of their own, as one change (one
  Undo). For a door built from a brush: a copied origin brush (which Copy puts into the
  door it came from) is moved into the new door, which then turns about it. An entity is
  never left with no brushes (the log says to delete it in Modify instead), and terrain
  stays in the world. Checked in the page: a brush of one door moved into another (1 + 2
  brushes became 2 + 1), the last brush of a door was refused, one went back to the world,
  and two Undos put it all back.
- Move into's tooltip ends with a note to select the brushes of both entities (a door and
  an origin brush) so both are in its list.
- **Class specs** (`edSpecHtml`, `edSpecSet` in `mohaa_map_editor.js`; `cspecGroups`,
  `cspecInfo` in `mohaa_map_page.py`): `tools/make_class_specs.py` reads OpenMoHAA's
  `code/fgame` (every `Event` definition and `CLASS_DECLARATION` response table) into
  `bin/data/class_specs.json`, which the build puts in each page (`cspec`). A map's key is
  sent to the entity as the event of that name (`SpawnArgs::Spawn`, g_spawn.cpp), so a
  class's keys are the normal and setter events of it and its parents that take no entity
  arguments; events without a value only where they set something (lock, alwaysaway). Keys
  are marked SH / BT from OpenMoHAA's "Added in 2.0 / 2.30" comments and, for the rest, by
  Allied Assault's own `dumpallclasses` listing (238 more that Allied Assault doesn't
  have). With one brush entity selected, the EDITOR section lists its class's keys (its own
  classes open, the general ones under *more*), set ones in bold; Enter sets a key in its
  Modify row, empty removes it. Doors read their Modify row's keys (`doorNew` wrapper), so
  Open door shows a new `doortype` or `angle` at once. More info for the entity and for
  its brushes has a Class specs table of the same keys with their values. Checked in the
  page: a func_rotatingdoor listed 15 keys (openangle, doortype, angle, alwaysaway, time,
  wait, the sounds...), `doortype metal` made it take 1.5 s, `angle 270` turned its
  direction, and emptying `angle` took the key away. A page is built again when the JSON
  changes (`_html_current`).
- **func_ladder and the other brush classes** get what doors got:
  - Class specs leave out the events only the game code sends (`EV_CODEONLY`, and names
    starting with `_`: `_ladder_setup`, `_cratesetup`...), so a `func_ladder` lists its
    `angle`, a `func_crate` its `debristype`, a `func_barrel` its `barreltype`; a
    trigger's own list is Trigger's keys (`setthread`, `wait`, `delay`, `message`...).
  - A Ladder part in More info (`ladderInfo`, for the entity and its brushes): its `angle`
    as the way a climber looks at it (FuncLadder::SetLadderFacing in OpenMoHAA misc.cpp),
    the 52-unit reach and the places CanUseLadder / PositionOnLadder put a climber, and
    that LadderSetup makes its brushes ladder contents, never drawn. It reads the Modify
    row's keys, so a new `angle` shows at once.
  - With Arrows on, a ladder's facing arrow from the middle of its brushes (`ladderYaw`).
  - Classname tells what the class still needs (`edClsHint`): a rotating door's origin
    brush, a sliding door's `angle` and `lip`, a ladder's `angle`, a trigger's thread...
  Checked in the page on mohdm6's ladder: Class specs showed `angle` 90, More info said
  it faces +y, setting 180 turned it at once, and a trigger_use listed Trigger's 14 keys.
- **None** beside All under the Show buttons (`hideAllGroups`, `Ctrl+Shift+A`): every
  group hidden but the map's own surfaces (`NONE_KEEP`: World, Patches, Translucent,
  Liquids, Details, Terrain), so nothing with a label or marker stays. The button shows no key so it fits on All's row; its
  tooltip and the hotkeys list (H) give Ctrl+Shift+A.
- Turning Edit map off with a brush entity's brush selected selects the entity, as a
  click does with the editor off (`edSelWhole` in `edMode`): the SELECTION section shows
  the entity (origin, setsize, Open door) at once instead of "brush 0 of entity N" until
  it is clicked again.
- **Fixed: a brush entity made here not moving when one of its brushes is moved.** Its
  Modify row (made when its brush is selected) holds the middle of its brushes as its
  origin; moving one brush moved that middle, so the row's old origin drew the entity
  shifted back by the difference: the log said the brush moved, the outline was in the new
  place, the brush stayed. A door from the map has an "origin" key, so its middle doesn't
  move and it never showed. `edRebuild` now gives a row that Modify itself hasn't moved
  the new middle. Checked in the page: a func_rotatingdoor with an origin brush moved
  into it, its door brush moved 32 along x, the row's origin followed (210 to 226) and the
  door is drawn with no offset.
- **Shift+click with Move on** (`edMoveDown`): a Shift+click without dragging adds the
  brush to the selection or takes it out, as with Select; Shift+drag still moves up and
  down.
- **Delete** (`edDeleteSel`): the Delete key with the editor on (or the Delete beside the
  selection) deletes the selected brushes, patches and terrain blocks in one change, as
  Modify's Delete does an entity; a brush entity whose every brush is selected is flagged
  DEL in Modify, so no entity is left without brushes. A selection with entities too says
  to leave one kind out. One Undo puts it all back.
- While Modify places an added or copied entity (or trims one), the editor's tools leave
  the click to it, so a Move or Resize no longer grabs the brush under the copy.
- **Trim** beside Region with Move or Resize (`edTrim`, `edTrimKey`): as Modify's Trim
  origin, W A S D / arrows along the world axis nearest the view, Space / C up and down,
  by Modify's trim step. Move moves the selected brushes (an entity with all its brushes
  takes its origin key along, `edMoveOps`); Resize pushes out the face of each selected
  brush that faces that way, Shift+key pulls it in, for brushes too thin to grab a side of
  (ceiling wires). Esc or T stops; the whole trim is one Undo.
- Move and Resize go in single units unless Grid is on (then the grid's size); Draw keeps
  the grid size (`snapG`).
- **Tiling** row under Classname (`edTileHtml`, `edTileSet`): the selected brush's face (the
  one clicked, else every face) or terrain block's scale, rotate and shift; Set lays them.
  The eyedropper takes the tiling of the face or terrain patch it takes a texture from
  (`edTileAt`) and gives both to the selection.
- **Grid**: its plane is put on the surface drawn in the middle of the view (a pick read
  after the frame once the camera rests, `gridPickSoon`) when that is nearer than the
  player-collision trace, so floors the collision lacks (not solid to players) still get
  it instead of a plane past them under the map; an edit also rebuilds the collision the
  trace uses (it was kept from before the edit).
- **Exact values tidied**: every row is a label, then its boxes each with its own small
  name (x y z, i j, from / to, s t, scale, rotate, shift), then its buttons; New box, New
  patch and New terrain under a New heading; the brush's Min / Max, Move by, Clip at, its
  faces and the picked face's points, shift, rotate and scale; the patch's Point,
  Position, Tex pos, Move by and Texture; the terrain's Vertex, Heights, Hill, Squares,
  Texture (scale, rotate, shift, as Tiling) and Move by.
- The eyedropper's tiling with the Texture tool and terrain paint: the eyedropper (or an
  Alt+click) loads the surface's texture and tiling (`ED.dropTile`), and each click or
  Shift+click lays the texture with that tiling, so a face that already has the texture is
  re-tiled to match too (before, a click on it only picked it and its tiling stayed, and
  painting never carried the tiling). Browse or a tool texture puts a texture alone back.
- The eyedropper turns the Texture tool on once it has taken a texture (after giving it
  and its tiling to the selection), since laying it is what it is for; terrain paint stays
  on if that was the tool.
- Legend: hint says what a hint brush can and can't do (it only cuts where the vis pass
  looks; walls do the hiding, so open ground stays seen), and vis says it is
  `surfaceparm hint` too, used by EA's maps as whole boxes over open areas.
- Trim arrows on the selected brushes (`edDrawTrim`, drawn after Modify's): with Move, white
  arrows out of the six sides of the box round the selection; with Resize, out of each
  selected brush's sides that have a face a key pushes. The one the last key went turns red
  for a moment (cyan for Shift pulling a face in). A side wider than 512 units gets up to 7
  x 7 of them tiled from its middle (`edTrimSpots`), and each is drawn bigger the farther it
  is from the camera, so a giant vis box shows a few dozen from far away. The camera keys'
  key-ups are kept from the page while trimming too, so the camera can't take them.
- ⇕ Trim stretches patches (`edPatchTrimText`, `edPatchAxes`): of a selected patch's two
  spans (its control net's first line of points to its last, each way), the longer one
  pointing the key's way by more than a third has its end moved out along the span by the
  trim step (Shift: in), the lines between by their share, so a straight pipe or wire
  (ge_wires_para) gets longer or shorter as it is, a sagging one keeps its sag, and its
  texture coordinates are spread to keep the texture's size. Its arrows show the ends' ways.
  Resize's note on a patch says so.
- While ✥ / ⇕ Trim is on, a grey note above the tool's help (`edTrimHelp`) lists its keys:
  W / S, A / D (or the arrows), Space / C, by Modify's trim step, and with Resize that
  Shift+key pulls the side in (Shift+A shortens a wire's left end, Shift+D its right).
- The Trim note puts each key and each rule on its own line.
- Modify's Trim origin draws its arrows for a brush entity too (a `script_object` door such
  as m3l1b's `$door_bunker_exit`, with Edit map on): the map draws its brushes, so the row
  had been left out of drawModify, arrows and all. The arrows now come out of the box's
  middle (a brush entity's origin can be at its hinge), grow with distance, and are drawn
  faint where a wall or floor is in front of them (`drawTrimArrows`; the editor's Trim
  arrows too), so ones inside a door frame or under the floor still show.
- Fixed: trimming or moving a brush entity in Modify that isn't a door threw in
  rebuildLines (`doorCorners` of nothing: the row's offset gave it a transform but no box);
  the editor's `movObj` now gives such an entity its box.
- **Draw any axis / XY / XZ / YZ** (`ED.dplane`, beside *in entity*): which plane a new
  brush's outline is drawn on. Any axis follows the surface under the mouse, and now a
  sloped face too (`edDrawSlope`: the outline in the face's own frame, on the grid there,
  the depth along its normal; the shape is built square and turned onto the slope,
  `edDrawShape`); before, a slope was treated as the nearest flat or upright face. XY, XZ
  and YZ draw on that plane through the point clicked (depth out of the surface clicked, or
  toward the camera).
- **Angles** row above Exact values (`edAngHtml`): pitch / yaw / roll and **Turn** turn the
  selected brushes and patches about their middle (`edRotApply`: face points and control
  points turned, to 1/1000 of a unit; an entity with all its brushes selected turns its
  origin key too); **⟳ Rotate** draws a circle round the selection facing the camera (drag
  inside: turn about the view line, Shift: tumble) and **⊕ Axes** the world's X / Y / Z
  rings (drag one: turn about it), as the Model Viewer's Rotate and Axes; whole degrees,
  Ctrl 15s; the angles show the turn while dragging, letting go makes it (one Undo, Esc
  cancels). Terrain blocks are left out.
- Fixed: rewriting a brush (any editor change to it) rounded its texture numbers to 3
  places, so a scale such as 0.109375 became 0.109 and the texture slid; they keep 6 now.
- **Modify's angles** row under trim step (`modAngSync`, `modAngSet`): the selected entity's
  pitch / yaw / roll to type over (Enter or leaving a box sets them on every selected
  entity, one Undo), **⟳ Rotate** and **⊕ Axes** to turn them with the mouse (each about its
  own origin; one Undo per drag, Esc cancels). An info_ entity but info_splinepath turns
  on its yaw only: pitch and roll off, and both tools give one flat Z ring. Written as
  Yaw writes them: "angle" for an info_ entity with no pitch or roll, else "angles".
  Brush entity rows are left out (Edit map's Angles turns brushes).
- The turn gizmo is now the page's (`gzStart`, `gzDraw`, `gzRingHit`, the m3* turn maths),
  shared by Edit map's Angles and Modify's; turning one on turns the other off.
- Save as .bsp / Save as .map tooltips: quick saves, not compiles; .bsp only entities and
  path nodes (off after brush changes), .map the text that Compile... builds.
- Edit map's panel, under Region: copies of Modify's trim step (Move, Resize) and
  Display's grid plane, size and Grid + (Move, Resize, Draw brush, Clip), kept in step
  with the originals both ways (`ctlCopiesHook`).
- Fixed: opening another map while Modify's or Edit map's changes were unsaved navigated
  the pane straight away, so the browser's own "Leave site?" box came up instead of the
  launcher's question, and after its Cancel no other map would open. Now the launcher
  asks the open page first (`_open_file` runs its `closeViewer`, as Esc does): with
  nothing unsaved it lets go and the new map opens; with changes it is the launcher's Save
  as .bsp / Save as .map / Discard changes / Cancel, naming the map waiting ("Save them
  before opening obj_team2.bsp?"); the new map opens once the save or discard is done, and
  not after Cancel (or a failed or cancelled save). A page that doesn't answer in 2.5 s
  is replaced anyway. File > Close file asks the same way (it closed the page outright).
- Tooltips: the trim step sliders (Modify's and Edit map's copy) and Trim buttons say each
  key press moves the selected brushes, or Modify's entity or node, one trim step; the
  grid controls (Display's and Edit map's copies) say that while Grid is on the selected
  brushes (Move, Resize) and Modify's entity or node (Add, Move) snap to the grid shown.
- **SIMULATE on a func_ladder** (`ladFocus`, `ladGeom`, `ladSim`, `ladPanel`): an unarmed
  human (any in the paks) climbs the selected ladder as a player does: Spawn up / down /
  middle (where ladder_up_getoff / ladder_down_getoff leave a climber, or holding on halfway
  up), Pause, Fly to, Follow, Simulate Up / Down (from the last spawn). Each frame (40 a
  second) follows the player's ladder states in global/mike_torso.st and the code they run
  (OpenMoHAA player.cpp, player_conditionals.cpp, misc.cpp): USE_LADDER's AT_LADDER sight
  line and FuncLadder::CanUseLadder, PositionOnLadder, the clips' frame deltas through
  AnimMove (scaled by the model's scale: the climber ends where the game leaves him, e.g.
  mohdm6's ladder at 417 15 32 and 417 73 224), tweakladderpos, CAN_CLIMB_UP / DOWN,
  CAN_GET_OFF_LADDER_TOP / BOTTOM, ensureoverladder and ensureforwardoffladder, then the fall
  to the floor. A climb that can't finish stops with the reason and a recommendation in
  yellow. The player's collision (`PG_MODE` 'player': MASK_PLAYERSOLID, playerclip in,
  monsterclip out, doors closed) is built beside the AI's.
- The launcher builds a human with no weapon when the page asks for one (`w` ""), with its
  unarmed_stand_alert idle, and the ladder clips as the role "ladder" (`plan_ladder`).
- The ladder climber's idle (standing at a spawn, or after a climb) gets its legs:
  unarmed_stand_alert moves only the upper body (an "(action)" clip), so the legs come
  from unarmed_stand_alert_legs, as an armed man's idle takes <weapongroup>_stand_alert_legs;
  without them his legs kept the skeleton's base pose and he looked to stand on one foot.
  (The humans have no unarmed_stand_idle.)
- SIMULATE's ladder row: Spawn Bottom first, then Spawn Top and Spawn Middle (were Spawn up / down / middle).
- Ladder climb timing: a clip's last frame no longer cuts straight to the next pose. As
  Animate::PostAnimate / PreAnimate do, the done event (ANIMDONE_TORSO) reaches the state
  machine one server frame later (0.05 s at sv_fps 20), so the last frame holds that long;
  every clip change then crossblends over the tiki's default blendtime of 0.2 s
  (tiki_parse.cpp), and after `ladder_down_getoff` / `ladder_up_getoff` he blends into his
  standing idle instead of snapping to it. Clip lengths are unchanged and match
  TIKI_Anim_Time: (frames - 1) x frame time, because the ladder .skc headers don't set
  TAF_DELTADRIVEN (ladder_down_getoff 16 frames at 37.5 fps, 0.4 s; ladder_up_getoff 51
  frames at 60 fps, 0.83 s). End positions are unchanged.
- SIMULATE's ladder row has **Hide select** next to Follow: while on (green) the selected
  ladder's highlight (its tint, outline and box lines, `selHidden`) isn't drawn, so its red
  doesn't cover the climber; the ladder stays selected. Any other selection turns it off.
- A ladder's facing arrow shows only while the ladder is selected, at its foot (2 units over
  the bottom of its brushes) instead of halfway up, pointing from where a climber stands to
  the ladder; Hide select hides it with the rest of the highlight.
- SIMULATE's ladder row has a **pitch** box above Simulate Up / Down: how far he looks up
  or down while walking to the ladder, 0 to 89 degrees, 50 by default (was a fixed 45),
  kept in the browser's storage (`mohaaMapViewerLadPitch`) as it's typed. Under 36 up or 35
  down he can't get on (USE_LADDER's LOOKING_UP "35" / !LOOKING_UP "-35",
  Player::CondLookingUp: pitch < -35, or >= 35), and the climb stops saying so.
- Simulate starts him up to 64 units behind the spawn (`LAD_BACK`, as far as his box goes
  with floor under him), and AT_LADDER is checked a unit apart along each step of the walk
  instead of once a frame. Going down from a ladder's top, the spots where his view meets
  the ladder and he is within 52 of its origin can be only a few units deep, behind where
  Spawn Top stands him: mohdm7's trench ladder ( -3419 2104 144 ) now gets him on looking
  50 down and not 45, as in the game; its other ladder ( 1682 -1151 -132, its top 3 units
  over the floor) needs 58 or more. mohdm6's climbs end where they did.

## 1.0.011 (November 2026)

- Released as v1.0.011: everything since 1.0.010 (the section above: the dropper, trim
  arrows and patch trim, draw planes and slopes, the Angles row and its gizmos, SIMULATE's
  ladder climb), and the updater's Git sync below. `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and
  `docs/version.txt` say 1.0.011; the updater finds it by the tag `v1.0.011`.
- The ladder climber's body shows the pitch (`actCtrl`), as PmoveAdjustAngleSettings
  (bg_pmove.cpp) sets the player's bone controllers from his view pitch: on the ground the
  head gets 37% of it, the pelvis 30% (down) or -10% of 63% (up), and the rest goes to
  Bip01 Spine2 and Spine1 (70/30 down, 60/40 up); on the ladder (PM_CLIMBWALL) only the head,
  by half, the view held to 73 down and 80 up. Each turns in the model's axes about its bone
  with the bones under it (skelBone_Rotation::GetDirtyTransform, RotateBy). A man standing at
  Spawn Top / Bottom (or where a climb failed before he got on) takes a new pitch from the
  box at once (`ladPitchShow`); Spawn Middle holds the ladder unturned; after getting off he
  looks level. Checked on the real model: at 50 down the head's forward axis turns 50
  degrees from its resting angle, at 89 straight down.
- Compile leaves the files EA's Q3map leaves beside the map (checked in the decompiled
  Q3map.exe; MBuilder only runs Q3map and MOHlight, and MOHlight only rewrites the .bsp):
  the `.prt` portal file of a sealed map, the `.lin` of a leaking one (Q3map deletes the old
  `.prt` and `.lin` before every build, so a fixed leak's trail no longer stays beside the
  map), and the `.vis`: a BSP-format file (ident "2015", version 19) with only the
  visibility lump, its header's checksum Com_BlockChecksum (MD4, written here as `_md4`:
  hashlib has none with OpenSSL 3). Nothing reads the `.vis` (Q3map's loader for it is never
  called; the game doesn't). The `.dcl`, `.pth` and `.min` are the game's (its decal editor,
  PathSearch, the loading screen), not a compiler's. Tested: `test_side_files`, `test_md4`.
- Trim (Move / Resize) with a key held: each repeat ran a whole edit and rebuild on its own,
  and the page doesn't draw until every waiting repeat is done, so a held key looked stuck
  and then jumped many steps at once. The repeats are now counted (`edTrimHeld`) and done
  together once a frame as a single step of that many trim steps (`edTrimFlush`; when the
  whole count can't be done, as a face pulled through its brush, as many as can be), so the
  brush or wire grows while the key is held. On m3l1b (a rebuild of about 0.4 s headless),
  a press and 15 waiting repeats now take two rebuilds instead of sixteen, and end 16 steps
  longer with one Undo.
- Edit map: path nodes and the other point entities stopped being drawn after the first
  brush edit (a Trim step, an Undo or Redo), their labels and arrows still showing. The
  editor's rebuild made the entities again (buildEntities: new ENTS) but kept the markers'
  old buffers, so none of the new ENTS had marker vertices and none were drawn; their pick
  ids (NF + 1 + entity) were stale too, and each model's list of the entities drawn with it
  kept the old numbers. `entDrawRebuild` makes the markers' buffers and the models' lists
  again after every rebuild. Checked on m3l1b: all 2,787 markers drawn after two Trim steps,
  Alt+Z and Alt+Y.
- Edit map's Trim goes off on Undo / Redo (Alt+Z / Alt+Y, which take the selection away) and
  when a key is pressed with nothing selected (the key then goes to the camera), instead of
  holding the camera's keys until Esc.
- The AI paths of a map without a `.pth` for its version (any `.map`) are worked out only when
  asked: AI routes (`ai_showroutes`, I), `ai_shownode`, `ai_shownodenums`, `ai_showallnode`,
  or a Simulate run along them (`paWanted`, `PA(true)`). Selecting a path node (the
  selection's Same error button), its More info and Modify's notes (after a door was
  edited, say) called PA() and started the work; they now use the paths only when they are
  there. More info says to turn AI routes on to see a node's paths.
- Follow's camera takes the climber's look pitch (`actCamCalc`), as CG_OffsetThirdPersonView
  backs the camera off along the whole view angles: 120 back from 18 over his head along a
  view 50 down puts it up behind him, looking down. On the ladder the pitch is held to 73
  down and 80 up, as the view is. It was always level.
- Modify draws a new light (`light`, `light_*`) as the map draws its lights: the 8-unit
  diamond of initMarkers' marker 2, the lower half darker, in its `_color` (buildEntities'
  rule; pale yellow without one), see-through until saved, and the one being placed as a
  diamond outline under the cursor. They were cubes.
- Compile over the `.map` the viewer has open: after a compile into another folder (which
  wrote the changes into the .map there and counted them saved), compiling into the open
  map's own folder sent no text, so that .map wasn't written and the .bsp was built from it
  as it was on disk, without the changes. The page now always sends its text
  (`edCompileAsk`), and the launcher compares it with the file. When it differs it asks:
  Yes, and close the map / Yes, and re-open the map (written over, the old one kept as
  .bak; closed as Esc closes it, or opened again, once the compile is done; left open if the
  compile fails), No, write the new .map as .map.bak (the open .map as it is, the .bsp
  built from a copy of the new text: `compile_map(..., out_base=)`), or Cancel. The same
  text asks nothing. "Map file only" writes nothing when the text is the file's already.
  Tested: `test_over_the_open_map`.
- Shift+Esc stops a running compile (`_edit_compile_stop`; in the launcher, and on the page,
  which posts `mohaa-edit-compile-stop`; F9 again does the same), after asking. The
  compiler is killed, or stopped before its next step when none is running (`compile_map(...,
  stop=)`), and what the compile wrote beside the map before the compiler ran is put back
  (`_edit_compile_undo`): the .map it builds from removed when it made it, its old bytes when
  it replaced one, and the .bak that made; the .map the viewer has open is never touched. The
  .bsp and its side files are only written when a compile finishes. Tested:
  `test_stop_puts_back`.
- A question asked while the launcher is minimized (Compiled: open the .bsp?, at the end of
  a compile) waits until the window is restored, its taskbar button flashing
  (`_wait_restored`, FlashWindowEx). The modal window was minimized with the launcher and
  its grab kept the launcher from being restored, so it looked hung until killed.
- Edit map's Class specs starts with the brush entity's **targetname** (`edTnRow`: Enter
  sets it in its Modify row, empty takes it away; no spaces, a leading `$` dropped), and
  under it a row with **Edit parameters** (Modify's text editor on all its keys,
  `modEditOpen` on its row) and **Delete** (moved there from the selection's line for a
  whole brush entity). Class specs is drawn again when Modify's editor closes, so it shows
  what was typed there.
- Modify's angles row: a path node's or other yaw-only info_ entity's pitch and roll boxes
  are greyed out and empty (they were disabled but looked the same, holding 0), with a
  tooltip saying why; with nothing selected all three are greyed.
- A map entity renamed or re-keyed in its Modify row (Class specs, Edit parameters) shows the
  new keys at once (`entKvlNow`): its label in the view (with the EDIT badge, as Modify's own
  entities have), the selection's line, Find's lists and More info. A brush entity's label
  came from the map's keys as loaded, since the map, not Modify, draws its brushes.
- Find searches the keys as they stand: a map entity with a Modify row is matched on the
  row's keys (`FIND_ROWS`; a targetname set in Edit map's Class specs is found by
  `$name`), tagged "edited" ("deleted" for one deleted in Modify), and Modify's new
  entities are found too, tagged "new" (`{m: i}` results; a click selects it in Modify and
  flies to it). Find used the map's keys as loaded, and only the map's entities.
- Compile's "map file only" asks over the .map the viewer has open what Compile asks there
  (Yes, and close the map / Yes, and re-open the map / No, write as <name>.map.bak / Cancel;
  nothing is compiled), and "Replace it?" over another .map already there. The save
  window's own "already exists, replace it?" is off for it (`confirmoverwrite=False`), so
  the question is asked once, in the launcher's words. The questions' third button is
  shorter: "No, write as <name>.map.bak". Tested: `test_map_only_over_the_open_map`.
- Edit map's Delete is last in the section for every selection (`edEntBtns`): under Class
  specs beside Edit parameters for a brush entity, else alone under Exact values (a world
  brush, a patch, a terrain block, some of an entity's brushes). It no longer sits on the
  selection's line.
- Edit map: a brush entity copied (Copy) into a map opened from a .bsp lost its brushes in the
  saved / compiled .map once it got a Modify row (a targetname typed in Class specs, say):
  only its keys were written, so the game had the entity but nothing to draw or collide
  with. `brOk` took only the entities before the .bsp's first static model for brush
  entities, and Copy adds the new one at the end of the map, after them; its row was
  written as a point entity's. Now any entity with brushes counts, and a row that isn't a
  brush entity's keeps whatever brushes its block has (`edKeysKeepBrushes`), so a save never
  drops them. Checked headless on a copy of m3l1b.bsp: $door_floor_hatch1 copied, put
  down and named keeps both its brushes (the hatch and its origin brush) in the text
  Compile writes.
- The updater keeps a Git clone in step (`_update_git_sync`): after installing a commit in a
  folder with `.git`, it runs `git fetch origin` and, when the branch has nothing GitHub
  lacks (`git merge-base --is-ancestor HEAD <commit>`), `git reset --mixed <commit>`, so
  the branch points at what was installed and the files stay as they are. Before, a clone
  updated through the program kept its old branch, its next commit wasn't based on
  GitHub's, and the push was rejected until `git fetch` + `git reset --soft origin/main`.
  With local commits, no Git on PATH or no network, the Output pane says what to run
  instead. Tested against real repositories (`UpdaterGit` in tests/test_hardening.py).

## Map Viewer: retextured faces lit, Undo back to the baked light (November 2026)

- A `.bsp` compiled from a `.map` edited in Edit map (or MOHRadiant) showed some
  retextured faces only with Full Brightness on: with the game's lighting they weren't
  drawn at all, though the game draws them. A face that was nodraw (caulk) and was given a
  real texture keeps the face's surface flags in the `.map` line (`... 67760 0`, which
  holds `SURF_NODRAW` 0x80), the compiler carries them into the `.bsp`'s shader lump, and
  `lit_payload` (and the `r_showtris` pass) left out every draw surface whose lump flags
  say nodraw. The game doesn't: `ParseFace` (renderergl1/tr_bsp.c) tests the
  `shader_t` that `R_FindShader` made from the shader script, so such a face is drawn;
  only `ParseMesh` tests the lump's flags, for patches. Now the builder does the same
  (`_surface_nodraw`): faces and triangle soups are nodraw only when their shader says
  `surfaceparm nodraw`, patches by the lump. A copy of `m3l1b.bsp`: 6773 lit polygons
  before, 6822 after, which is every planar surface in it (49 faces were missing, such as
  the bunker wall `blasted/dday_bunker_wall1crkdsml` at x -1472).
- Edit map: an edit dropped the `.bsp`'s baked light for good (`LIT=null`), so undoing
  back to the map as opened kept it at full brightness. The light is now kept
  (`ED.litSave`), with the text it belongs to (`ED.text0`, taken before the first edit),
  and `edRebuild` puts it back when the text is that text again: the same faces in the
  same order, so the polygons, tied to them by number, fit. Full Brightness's button
  follows (`syncButtons`). The note says so: "Undo back to the .bsp brings it back".
  Tested headless on a copy of `m3l1b.bsp`: a retexture drops the light, Undo brings it
  back (101 lit draw runs), Redo drops it, Undo restores it again.
- The launcher's check for a stale cached page now includes `mohaa_map_editor.js`: a change
  to Edit map's page code alone didn't rebuild a page built before it.
- Edit map: the Eyedropper and the Texture tool (and terrain *paint texture*) outline in
  yellow what the next click takes or paints, under the mouse: the brush face, every face
  of the brush while Shift is held (Texture tool), the whole patch, the terrain patch
  (512 x 512 units, along the ground), or a `.bsp`'s own surface (Eyedropper). The
  selection's red outline steps aside where the yellow runs (`edTexHover`, the same cut
  as Resize's face hover, `edRzOutlines`); it comes back when the mouse leaves the view or
  the tool goes off. It is redrawn after each click (the map is built again), on Shift and
  on a tool change. A terrain pixel along the block's outline sometimes had no exact
  point (the pick and the ray disagree by a pixel), so a click there failed to paint; the
  ray is now tried on the terrain and through the pixel's corners (`edHitT`). Tested
  headless on `m3l1b.map`: a brush face (4 edges), Shift (24), a patch, a terrain block.
- Edit map: Undo after a Copy (Alt+C) left a `.bsp`'s view at full brightness. The text the
  `.bsp` was compiled from (`ED.text0`) was only recorded by single edits (`edDo`), not by
  the ones made as one (`edDoMany`: Copy, Turn, Delete, Join, Classname ...), so after one
  of those first there was nothing to compare with; worse, a texture change after it
  recorded the already changed text. It is now recorded by the first change of any kind
  (`edTextApply`). Tested headless on `m3l1b.bsp`: copy a clip brush (light off), Alt+Z
  (light back), Alt+Y (off), Alt+Z (back).
- Modify: Copy (Alt+C) of a selection mixing a `.bsp`'s static props (static_corona_util,
  static_lamp_lightbulb-caged ...) with a point entity copied the point entity alone, and
  static props alone gave "Select what to copy first". Static props of a `.bsp` aren't in
  its entity lump, so Modify can't take them (`modTakes`); the rest of the selection was
  taken without a word. Copy, Move, Trim origin and Delete now stop and say which can't be
  taken and why (`modSelRefuse`: static props of a .bsp, script-spawned entities, brush
  entities with Edit map off). On a `.map` page static props copy as before. Tested
  headless on `m3l1b.bsp` and `m3l1b.map`.
- Edit map: a `.bsp`'s static props can be moved, turned and scaled. They come from the
  static model lump, not the entity lump, so Modify didn't take them (`modTakes`) and the
  card said they couldn't be modified. With Edit map on they now get a Modify row
  (`edStaticOk`): Move, Trim origin, Yaw / angles, Edit parameters, Copy and Delete. Save
  as `.map` and Compile... write them as the `.map`'s entities. Save as `.bsp` sends each
  one's record number (`modSets`: `st`, `model`) and `write_bsp_entities` writes its origin,
  angles and scale into that record in place (`_static_records`; checked against the
  record's model and origin, every other lump checked byte for byte). It refuses a deleted
  static prop, other keys, another model (the record's baked vertex light is its model's,
  read one colour per vertex: `tr_model.cpp`) and new static props (they'd be entity-lump
  entities); the page says so first (`modBspStaticBad`). The card's note says to turn Edit
  map on. Tests: `BspStaticProps` (a moved record; the refusals). Tested headless on
  mohdm1: static_furniture_loveseat moved by Trim origin, written to a `.bsp` and read back
  at its new origin.
- Edit map: with only entities, path nodes or static props selected, the Editor's Resize,
  Move, Clip, Texture and Terrain buttons and Trim are off (Select and Draw brush stay), with
  a line saying Modify moves and turns them (`edEntOnly`; refreshed when Modify's selection
  changes).
- Modify: **Align** button by the trim step (Align off / Straight / Diagonal / By angle;
  Shift+click: off). White lines 8192 units each way out of the selected entities' origins:
  along X, Y and Z; at 45 degrees in the XY, XZ and YZ planes; or along the entity's own
  forward (yellow), left and up from its angles (`anglesAxis`). Kept per entity in `ALIGN`
  (keyed by entity number, or a new entity's row id), so they stay after deselecting: the
  row is kept (`modSyncSel`) and made again after an Undo (`alignRows`), tagged in the list,
  and the lines follow the row's origin as it moves. Not drawn for deleted or hidden rows;
  off for brush entities. Saved per map (name and map_time) in localStorage. Tested headless
  on `m3l1b.map`: 6, 12 and 6 lines, kept after deselecting, Shift+click clears.
- Modify: Align's lines showed only after the camera moved; the button now redraws the
  view at once (`alignCycle`: `requestDraw`).
- Modify: Align's lines going up are cyan and going down yellow, in every mode (Straight: one
  each; Diagonal: the four upright diagonals each way; By angle: the entity's own up and down
  vectors, so a pitch or roll shows), the rest white. By angle had coloured its forward line.
- Modify: with several map entities selected in the view, only the one clicked last got a row
  in Modify's list; the others showed only once changed. Every selected entity Modify can
  take now gets a row and is part of Modify's selection (the one clicked last its focus, the
  others `MOD.multi`), and leaves the list again when deselected unless changed
  (`modSyncSel`). With no focus (Find's select-all) the same, when every selected entity can
  be taken and no brushes are selected. `modMultiPrune` checks against a Set. Tested
  headless: three added one by one, one taken out, all cleared; 2133 path nodes in 0.1 s.
- Map launcher: the details pane's **Rebuild** rebuilt the map built last, not the one on
  show. A pak map opened from its saved page (no build) left `_last_build` naming the map
  built before it (mohdm1 built, mohdm2 built, mohdm1 opened from its page: Rebuild built
  mohdm2), and with nothing built since the program started it said "Nothing has been built
  yet to rebuild". The saved-page open now records the map (`_shown`) and Rebuild extracts
  and builds that one (`MapApp._rebuild_shown`). Tests: `RebuildShown`.
- Edit map: turning it on or off with something selected left Modify as it was until the
  next click: a static prop kept the note that it can't be modified (or, turned off, kept
  its row and buttons). `edMode` now runs `modSyncSel`, and a focus Modify can't take no
  longer keeps an unchanged row (a changed one stays, so its change can still be saved).
  The side panel scrolls back to its top on each toggle. Tested headless on mohdm1: the
  loveseat's note, row and Move button follow Edit map on, off, on.
- Selection panel: **Same spawnflags** is hidden, not greyed, for a class without spawnflags
  of its own (static props, actors, script_origin ...: `sfCapable`, from the class's QUAKED
  header; path nodes and any entity with spawnflags set keep it), and **Same error** is shown
  only with path nodes selected (the only errors it selects by). Checked headless across
  every class in m3l1b.
- Same spawnflags: which classes have spawnflags now comes from OpenMoHAA's game code, not
  only the definitions' flag names. `mohaa_entdefs.SPAWNFLAG_CPP` / `SPAWNFLAG_CLASSES`:
  every class whose C++ class or a base of it (CLASS_DECLARATION) reads spawnflags in
  code/fgame (Trigger's respondto and TRIGGER_DAMAGE, ScriptSlave's NOT_SOLID / ALWAYS_DRAW,
  Door, Item, Vehicle, Camera, TurretGun ...; not the !Easy ... and DETAIL bits every
  entity has), 104 C++ classes and 87 class names. A .tik class counts through its init's
  "classname" (stored as `game`: Health for the health items, TurretGun for the turrets;
  Actor, Animate and Object don't). `sf_capable` adds the classes whose /*QUAKED*/ header
  names flags (light, info_pathnode, func_objective ...); the page gets it as `D.defs[cls].sf`.
  So script_origin, trigger_vehicle and the turrets show it (greyed while none are set);
  actors, animate_ and interactobject_ models, info_player_start, func_ladder and static
  props don't. The index cache is `mapindex_v2_*` (definitions carry `game`). Checked
  against OpenMoHAA's 96 QUAKED headers (the built-in table matches; info_player_deathmatch's
  "initial" flag is in g_client.cpp's #if 0 block, a Quake 3 leftover; playerstart.cpp's has none). Tests: `SpawnflagClasses`.
- Edit map's toggle: the click left the keyboard with the launcher, so the selection carried
  over (a brush selected with Edit map off) took no keys (Alt+C copy, Trim's keys, Delete)
  until the view was clicked again, which looked like it had to be selected again. The
  toggle now gives the keyboard back to the page (`_give_view_keyboard`: the WebView2
  control's Focus, 60 ms after, on the Tk thread). The selection itself already carried
  over both ways (checked headless: a world brush and a trigger selected with Edit map off,
  then Alt+C with it on, on m3l1b's .map and .bsp and on mohdm1). Test: `EditToggleKeyboard`.
- Modify's Add, Move and Copy, and Edit map's Copy (Alt+C): hold **Shift** while placing to
  lift what is being placed off the face under the cursor, along that face's normal (a brush
  face's plane, else the triangle the point is on, facing the camera; straight up for an
  entity), instead of only along the surfaces. The spot on the face stays (a small yellow
  cross), a yellow line joins it to the entity, and the distance follows the mouse: where its
  ray passes closest to the normal's line (`rayLineAt`), or, with the face seen head-on (the
  line under 24 pixels per 64 units on screen), how far the mouse goes up the screen. Never
  into the face; grid steps with the grid on, else whole units; worked out again each frame,
  so moving the camera moves it too (`MODX`, `extPoint`, `hitNormal`; the editor's
  `ED.cx`). Letting go of Shift puts it back on the surfaces; a click places it out there.
  Tested headless on m3l1b: a light lifted 20 units off a wall and placed; a brush copy the
  same. Edit map's Move tool keeps Shift+drag for up and down.
- Tooltips, a line each, in both viewers and both launchers: a hotkey in brackets goes to a
  `Hotkey: ...` line at the end ("Areaportal brushes (Ctrl+P) - click to show / hide" ->
  two lines); a clause that starts with a key (Shift+click, Alt+click, Ctrl+..., Esc, Enter,
  Tab, Shift:, Ctrl:) starts its own line, a bracketed one too (after its sentence when it
  sits mid-sentence); "On: ... Off: ..." a line each; a list of settings after "(click for
  the next):" or written "Name: what; Name: what; ..." a line per setting; an existing
  "Hotkey:" line moves up under the text. Done as the page sets each title (TIP_JS in
  mohaa_view.py, added to KEYS_JS so the model and map pages both carry it; a
  MutationObserver formats every title as it is set, memoised), and in the launchers'
  Tooltip (`tip_lines` in mohaa_common.py, the same rules; a test runs both on the same
  cases). Written as lines by hand: Grid XY / XZ / YZ / all (Display's and the Editor's),
  the Editor's Draw plane, the Rotate / Axes buttons (Modify's and the Editor's) and the
  model viewer's animation browser. Checked headless: all 296 map-page and 138 model-page
  tooltips come out formatted in the page, none changed by a second pass.
- Class specs: a light's keys ("light" and the rest) showed SH, as if Allied Assault couldn't
  use them. The tag compares the game modules' own key lists, but a light is read by the map
  compiler as it bakes the lighting (the game never spawns it), in every game. Classes only
  the compiler reads (`CSPEC_COMPILER`: light) get no SH / BT tags, and their card says so.

## Model Viewer: bones whose names end in spaces (November 2026)

- The Opel truck's back-right wheel (every opeltruck model, the static ones too) sat at its
  bind pose, in the middle of the truck. Its bone is named `tire_tilt_back_right  ` (two
  trailing spaces) in opel.skd, and the engine names a bone's channels from its exact name,
  so the .skc holds `tire_tilt_back_right   pos` / `rot`. The viewer strips bone names, so it
  looked up `tire_tilt_back_right pos`, found nothing, and left the wheel and everything under
  it (its tag "spew tire back right", Box03, the wheel mesh) unanimated. The truck's `exhaust `
  bone had the same fault. Channel names are now keyed like the stripped bone names
  (`chan_key` / `chan_keys` in mohaa_skc_write.py, used by mohaa_view.parse_skc and
  read_skc_bytes): the spaces before " pos" / " rot" / " rotFK" become one. A name whose key
  another channel already has keeps its exact spelling, as in opel_opening.skc, where two
  exhaust bones (`exhaust  ` and `exhaust `) would otherwise clash.
- The same fix applies to the other shipping models whose animated bones end in spaces (Pak0
  .skc files with such channels in brackets): the Colt clip (1), the dog's weapon tags (28), the
  hidden cabinets' doors (4), the sdkfz exits (8), the dead Tiger's door (3) and the M1
  Garand's root bone `m1garand ` (155, the garand's own animations).
- Saving in the Animation Editor writes the game's spelling back: each such bone carries its
  exact name (`rawName` in the page's rig), and savePayload names its channels from it, so the
  saved .skc still drives that bone in the game. Rewriting an unedited .skc stays
  byte-for-byte, and the editor's read-back check compares keyed names.

## Model Viewer: the Opel truck's wheels turn at the game's speed (November 2026)

- The wheel hubs (`opelhub`: `tcmod rotate 5 0 -20`) turned at 5 deg/s: only the first number
  was read. MOHAA's `tcmod rotate <speed> [start [coef]]` turns the texture by
  -speed*coef*shaderTime - start (ParseTexMod "rotate" and RB_CalcRotateTexCoords,
  tr_shade_calc.c:1599-1631), so the hubs turn at 100 deg/s, as in the game. `_tcmod_rotate`
  in mohaa_textures.py reads all three numbers for the base stage and the nextbundle stages.
  The propeller discs (`tcmod rotate 5000`) are unchanged.
- The tyre tread (`opeltread`: `tcmod scroll 0.2 0`) didn't move: the model page had no base-stage
  scroll. It is now exported as `texscroll` and added to the texcoords each frame
  (RB_CalcScrollTexCoords, tr_shade_calc.c:1558-1577), in the WebGL renderer (uTexScr) and the 2D
  one. A stage with a nextbundle doesn't get it, since the engine scrolls only its base bundle.
- A rotating `map` (the hubs) keeps the repeat fill and the shading; only a rotating clampmap
  (the propeller discs) is drawn clamped and unshaded.

## Model Viewer: searchlight and headlight beams as in the game (November 2026)

- The beams (`beam` on models/miscobj/searchlight, `opellights` on the Opel trucks) drew as
  solid white cones. Their stage is airdust times the beam's black-to-white fade
  (`nextbundle`, tr_shader.c ParseStage "nextBundle": GL_MODULATE, or GL_ADD for
  `nextbundle add`), added to the scene, but the page drew only the airdust, which is nearly
  white. Model surfaces now carry the stage's second texture (`mt` in the texture manifest:
  its own clamp, `tcmod scroll / rotate / scale`, and env) and the WebGL renderer multiplies
  or adds the two per pixel, each texture with its own texcoords. So the dust drifts through a
  beam that stays put (`tcmod scroll 0 0.3` / `0 0.15` on the dust). The 2D renderer, one texture
  per triangle, draws the two multiplied at time zero (`bake`), with the brightness as alpha so
  that on its transparent canvas the dark end adds nothing instead of darkening the background.
- `rgbGen dot` / `oneMinusDot` and `alphaGen dot` / `oneMinusDot` (RB_CalcRGBFromDot and
  friends, tr_shade_calc.c:1019-1100): the colour or alpha is min + (max-min)*(N.V)^2 (1 - that
  for oneMinusDot), clamped to 1, with smooth vertex normals from the live mesh and the
  camera's eye. The Opel's beams (`rgbGen dot 0 1.5`) fade as they turn edge-on; the lantern
  glass (`alphaGen oneMinusDot 0.2 1.2`) is clear face-on. Both renderers.
- Additive surfaces were never back-face culled. The engine culls by the shader's `cull`, not
  by blend, so a one-sided beam cone added its far side on top and came out twice as bright.
  They now cull like any other surface unless the shader says `cull none` (16 shipping model
  shaders are one-sided and additive; the rest are two-sided or sprites).
- `opellightflare` (scripts/opel.shader) is not drawn because nothing uses it: no Opel surface,
  .tik or map names that shader, so the game doesn't draw it either.

## Map Editor: Clip on the grid, its sides in two colours; Texture selects a face (November 2026)

- Clip: with Grid on, a point snaps to the grid across the face clicked and stays on that
  face (its own axis is worked out from the face's plane, so a face off the grid, a brush top
  at z 30, doesn't push the point above or into it). With Grid off it goes in whole units
  (it had always used the grid's size). A dim green cross under the mouse shows where the next
  point will land, and with one point down the line the cut would follow.
- Clip: the part kept is outlined in yellow and the part cut away in red, and the brush's own
  red selection outline is hidden while the cut is shown. Before, the kept part was drawn in the
  selection's red over the selection's red, and the other part in half-white, so Tab's swap was
  hard to see. Esc, a cut or another tool brings the outline back.
- Texture tool: a click selects the face it lands on, not the whole brush (the page's
  rebuildSelection asks `selFaceOf` which face of a brush to show), and Shift+click takes the
  whole brush. What is highlighted is what the click, the face buttons and the eyedropper change.
  Ctrl+click still selects a face without changing its texture.
- Eyedropper: with the Texture tool, what it takes goes on the face selected there (or on the
  whole brush after a Shift+click), and on nothing that a click in the tool didn't pick. Its
  button stays green while the Texture box holds the texture it took (typing or choosing
  another lets it go).

## Map Editor: Clip shows the half that stays as the selection; cuts square to the face (November 2026)

- Clip's halves were outlined yellow and red over the brush's red selection tint, and new
  brushes are outlined yellow too, so which half Tab picked was still unclear (and the edge
  the halves share came out orange). Now the half that stays is tinted and outlined like the
  selection, the cutting face is cyan, and the half cut away is a faint white outline. The
  brush's own selection tint is hidden while a cut is shown (`selFaceOf` returns -2 for it), so
  Tab moves the red from one half to the other. The page draws the editor's tinted faces with
  `EDFILL` / drawEdFill (the line program, as the level script's trigger boxes).
- A cut through two points stood through the eye: along the line as seen on the screen, so
  across a cube's top from an angle it slanted down through the cube. It now stands square to
  the face the first point was clicked on (straight down from a top face), and the
  **2 points** button switches back to *through the eye* (kept in the browser's storage). A
  third point still overrides both: the cut passes through all three. The panel and tooltip
  say so.

## Map Editor: the eyedropper takes, the Texture tool holds (November 2026)

- The eyedropper's button stayed green after Esc or a second click (it showed "holding" too,
  while the Texture box kept the texture taken), and what it took kept being laid by every
  later click with nothing to show it or stop it. The button is now green only while it picks
  (while the cursor is the pipette). Taking only puts the texture in the Texture box (it no
  longer goes on the selection or switches tools); with the Texture tool, the texture and its
  tiling are held (`ED.hold`), and the panel shows **Holding** *texture* with its scale,
  rotate and shift and a **Let go** button. Each click lays it until Let go, Esc or another
  tool. Without one held, a Texture tool click only selects (the face, or the brush with
  Shift). Alt+click, Browse and tool textures hold what they take too.
- The Texture box, Browse, tool textures and the eyedropper show only with Draw brush,
  Texture and Terrain, the tools that use a texture. A face Clip cuts gets the brush's own most
  used texture (it had the Texture box's).

## .bsp lumps in the header's order, so a map loads from a .pk3 (November 2026)

- A .bsp compiled here (m3l1b) loaded as a loose file in main/maps but not from the mod's .pk3:
  "CM_LoadLump: Error seeking to lump." The game reads a .bsp one lump at a time, seeking to
  each, and its readers (the collision map, the renderer, the navigation) go through the lumps
  in the header's order. Inside a .pk3 the original game can only seek forward through a
  compressed file, so a lump lying before the one read last can't be reached. ommap writes its
  lumps in q3map's order (the entities in the middle, the lightmaps after the draw surfaces),
  and Save as .bsp put the new entity lump at the end of the file; the game's own compiler
  writes them in the header's order, which only ever reads forward.
- Compile now lays the lumps out in the header's order before it writes the .bsp
  (`mohaa_bsp.canonical_layout`, every lump's bytes unchanged; the log says so), and Save as
  .bsp writes its entity lump in place the same way. The header (its checksum, the game's map
  checksum) and the map_time are unchanged, and the .vis holds only the visibility lump's bytes.
  The game keeps a .pth only while the .bsp isn't newer than it (PathSearch::ArchiveLoadNodes),
  so a .bsp rewritten by hand wants its .pth written after it.

## 1.0.012 (November 2026)

- Released as v1.0.012: everything since 1.0.011 (the sections above). In the Map Editor:
  the face hover for the eyedropper and the Texture tool, Undo back to the baked light,
  static props that move and save into a .bsp's static model lump, Modify's Align and its
  list of every selected entity, Shift lifting a placed object off the face, tooltips on lines,
  Clip on the grid with the half that stays shown as the selection and cuts square to the face,
  the Texture tool selecting a face and holding what the eyedropper takes. In the Model Viewer:
  bones whose names end in spaces animate again (the Opel truck's wheel), the wheel hubs and
  treads turn at the game's speed, and the searchlight and headlight beams draw as in the game
  (nextbundle, rgbGen / alphaGen dot, additive culling). Compile and Save as .bsp lay the lumps
  out in the header's order, so a map loads from a .pk3. `VERSION` (`mohaa_launcher.py`,
  `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.012; the updater finds it by the tag
  `v1.0.012`.

## The repository is now searingwolfe/mohaa-model-map-viewer (November 2026)

- Renamed from mohaa-model-viewer (the name moh-modelviewer was already another project's,
  and the program is a model and map viewer). The updater's `GITHUB_REPO`, the launchers'
  "download it again" lines (and `tools/make_launchers.py`, which writes them), the README's
  links and its extracted-folder name, and the privacy notice (`docs/PRIVACY.md` and
  `PRIVACY_TEXT`) use the new name. GitHub redirects the old address, so copies that still
  look there keep finding updates.

## Water and shorelines as in the game (November 2026)

- `deformVertexes flap` moves each vertex with its own phase, (x + y + z) / div as
  `RB_CalcFlapVertexes` works it out (`deformVertexes wave` already did): the ocean's horizon now rolls in
  traveling kinks at the patch's grid points instead of tilting as one plane. Map water, map
  static models (leaves) and the Model Viewer all do it.
- `rgbGen` / `alphaGen sCoord` and `tCoord` (`RB_CalcRGBFromTexCoords`,
  `RB_CalcAlphaFromTexCoords`): min + (max - min) x the vertex's own s or t, held between the
  caps. `deepbluesea_shoreline` (m3l1a, m3l1b) fades from the ocean to the sand instead of
  drawing as an opaque strip.
- The level script's start: `$x hide` / `$x show` on the map's entities, run from the script's
  top (main falls through into its first label, its threads and waitthreads) before anything
  in that thread waits, are followed. m3l1a hides `$ocean_wavy` in level_prep (it lies over
  `$ocean_calm` and shows only once the player is in the water), so the two oceans no longer
  cut through each other. The build log and the script line say what is hidden; Shift+H or
  the entity's square in the Find list shows it. `remove` isn't followed (scripts remove their
  own markers and triggers, which the viewer keeps).
- Fog: a map with no farplane of its own takes the `$world farplane` / `farplane_color` the
  script sets as the level starts (m3l1a 3500, m3l1b 6900), and the fog starts at farplane x
  0.18 (`RE_RenderScene`'s farplane_bias) instead of 0.25. Fog stays off until the Fog
  button (8) turns it on; the looks leave it alone.

## Maps and models of the same name from different folders get their own page (November 2026)

- A map opened from disk was built into `output/maps_standalone/<stem>_bsp_view.html`, so
  a second `m3l1b.bsp` from another folder found the first one's page and opened it (its
  check only looked at the files the first was built from). Each is now built into a folder
  of its own, `maps_standalone/<folder name>_<8 hex of the folder's path>/`, page and
  decompiled `.map` together (`App._standalone_out`, shared by both launchers). The Model
  Viewer does the same in `output/standalone/` for a `.tik` / `.skd` opened from disk,
  going by the folder it was opened from even though the pak pipeline builds from a copy in
  the workspace (`App._note_loose`). Pages already in the standalone folders are rebuilt
  there once; Clear built maps / models removes the old ones.

## Esc lets go of a whole path at once (November 2026)

- With a path selected (Same path, Ctrl+Alt+click), Modify's entry followed the selection to
  one of its entities, so each Esc let go of only that one and the next took its place. Esc
  now clears the whole selection when Modify's entry is one of several map entities selected,
  as it already did for several path nodes picked by hand (`escape`).

## Same spawnflags only when there are some (November 2026)

- The Selection panel's Same spawnflags button showed, greyed out, for any entity whose
  class could have spawnflags (a `light`: LINEAR, NO_ENTITIES, ENTITY_TRACE) even when it had
  none set. It now shows only when the selected entity has some. The page's `sfCapable` and
  the class definitions' `sf` field it read are gone; `mohaa_entdefs.sf_capable` stays.

## Draw brush: more shapes, drawn as themselves; a light preview for .map files (November 2026)

- Draw brush's outline is the shape's own while you drag (an octagon for an 8-sided prism, a
  pyramid's base and its edges to the middle, a circle for a cylinder, cone, sphere or dome,
  a quarter circle for a pipe bend), not a box (`edOutline2D`, `edPolyUV`).
- New shapes: brush pyramids / cones (3 to 16 sides, the point at the far end of the depth),
  wedges / ramps (rising toward where the drag ends, along the outline's longer side) and
  brush spheres (3 to 16 sides, half as many bands); curved-patch spheres and domes (also
  in the Patch panel). A cone or dome drawn downward hangs (`edPyramidFaces`,
  `edWedgeFaces`, `edSphereFaces`, `edPatchShape` sphere / dome). Clip still works on
  brushes only: a patch (a pipe, a bend) is a curved surface, not a brush, as in MOHRadiant.
- Light preview: on a `.map` (or a `.bsp` whose baked light the editor dropped), Full
  Brightness off lights the map as the compiler would instead of greying the button out: the
  worldspawn's ambient light, plus the lights turned on (Selection: Turn on / Turn off;
  Display: Lights off for all; none at first) and the sun (Display: Sun light). Each light
  uses FS_LTW's formula (photons / distance squared x angle, spot cones, linear falloff),
  shadowed through a distance cube of the world's solid faces drawn the first time it is
  on and again when it moves or the brushes change; the sun through a map toward it. Up to
  32 lights at a time, the nearest the camera; Modify's unsaved keys and new lights count
  (`PV`, `pvFrame`, `pvLight` in FS_MAIN). No bounced or sky light: Compile... for the game's.
- Clip on a patch (a pipe, a pipe bend, any curved surface) or a terrain block selects it and
  says in yellow that it can't be clipped, instead of doing nothing (`edClipDown`,
  `flashWarn`, which also sends the note to the Output pane as a warning).

## Model Viewer: Baked in (November 2026)

- The Animation section's **Baked in** list shows what a clip carries besides the body's
  own motion, by channel name: eye look (EYES_left / right / up / down), blinks (EYE_blink),
  lip sync (VISEME_*), brows and mouth (BROW_, MOUTH_, JAW_, LIPS_, the other EYES_), the
  head turning and nodding (Bip01 Head and Neck rot, from frame 1), the body turning
  (Bip01's yaw from frame 1 and the frames' angleDelta) and moving (the frames' delta),
  each with a summary. Each takes an amount, 0 to 200%: blend weights scaled, the head
  turned that share of the way from its frame-1 pose, Bip01 keeping that share of its yaw
  (its lean kept), angleDelta and delta scaled. The preview re-poses the frames through the
  editor's solver; **Save .skc...** (`mohaa-anim-bake`) reads the clip's own .skc from the
  paks, changes those channels (`mohaa_skc_write.baked_features` / `apply_baked`), writes
  it where the Save dialog says, keeps the old file as .bak and reads it back. Bounds and
  radius are kept. An edit started from the clip (Edit animations) starts from the changed
  pose.

## 1.0.013 (November 2026)

- Released as v1.0.013: everything since 1.0.012 (the sections above). In the Map Viewer:
  the sea rolls and the shoreline fades as in game, the level script's start-of-level
  `hide` / `$world` fog are followed, maps (and models) of the same name from different
  folders get their own page, Esc lets go of a whole path, Same spawnflags shows only when
  there are some. In the Map Editor: Draw brush draws each shape's own outline and adds
  pyramids, wedges, brush spheres and patch spheres and domes; Clip says why it can't cut a
  patch; a `.map` gets a light preview with Full Brightness off. In the Model Viewer: the
  Baked in list (eye look, blinks, lip sync, face, head and body turn, movement) with
  Save .skc. `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say
  1.0.013; the updater finds it by the tag `v1.0.013`.

## Animation Editor: undo keys, whole-body and part drags, snap to origin, face and movement (November 2026)

- **Ctrl+Z / Ctrl+Y** (and Ctrl+Shift+Z) undo and redo the editor's changes, as the Undo /
  Redo buttons, while Edit animations is on and nothing is being typed in a field.
- **Shift+drag** any joint moves the whole body as one piece: Bip01 with the feet, the
  joint grabbed following the mouse (Drag and Axes tools; in Rotate, Shift still tumbles).
- **Ctrl+drag** moves one part as one piece, by the joint grabbed: the hand, the head or the
  arm at the shoulder are carried by bending the bones above them while they keep their own
  turn; the elbow swings the arm at the shoulder, any finger joint turns the whole finger
  at its base, the neck turns head and neck, a spine joint bends the torso at the waist, a
  thigh or knee swings the leg (its foot target) about the hip, the pelvis moves the body
  with the feet planted. The hover hint says which, with Shift or Ctrl held.
- **Snap to origin** (O) moves the body (feet with it) so the hips stand on the origin's
  vertical line, X = Y = 0, keeping their height; **… and onto the ground** (Shift+O) also
  puts the lowest foot at its height in the opening pose. With "every key" every key moves
  by the same amount, so off-centre clips such as ladder_slide come back over the origin
  and a walking clip keeps walking.
- **Face**: a face shape (morph target) is keyed on its own timeline, 0 to 100, the frames
  between its keys in straight lines; the body's keys never touch it. Eye look pad (keys
  EYES_left / right / up / down), **Add blinks** (EYE_blink every few seconds, gaps varied),
  **Import lip sync (.lip)** (the dialogue tools' text file; its samples are spread over the
  frames), Delete face key, Clear shape. New shapes are spelt as the model's morph targets,
  else as the stock heads' (models/human/heads). The preview plays them on a model with
  face shapes; a body without them (its head is a separate model) says so and still saves
  them.
- **Head turn / nod**: Bip01 Head turned on top of its pose between two frames, there and
  back or turned and held to the end; each frame touched becomes a key.
- **Movement**: the actor's total move (X ahead, Y left, Z up) and turn over the clip, spread
  evenly into the frames' delta and angleDelta on Set movement.
- A clip changed in the **Baked in** list and then edited starts with its face amounts in
  the face channels too, so the edit's Save .skc keeps them (before, only the head, body
  and movement amounts carried over).
- Shortcuts window: the editor's keys and drags are listed. `VIEWER_REV` 83 (pages rebuild).

## Map Editor: deleted isn't hidden, Ctrl+Z for every step, Undo selects again, turn a copy (November 2026)

- A map entity deleted in Modify (DEL), for example with the Delete key while its brushes
  are selected, isn't a hidden one: Shift+click its square, Show all and Shift+H now say so
  and what brings it back, instead of seeming to do nothing. **Click the DEL tag** in
  Modify's list to restore it (one Undo step).
- **Ctrl+Z** undoes the latest step of any kind: a Hide / Show all, or a change Modify's
  Undo (Alt+Z) takes back (entities, brushes, copies, deletes), whichever came last. Each
  step is numbered as it is made (`ACT_SEQ`).
- **Undo / Redo of a brush change selects again** what was selected when the step was
  made (the snapshot keeps the view's selection; the same text gives the same brush
  numbers), so a change undone can be redone by hand without selecting each brush again.
- **Alt+R while a copy follows the mouse** (Alt+C) turns the copy 90 degrees about its
  middle, Alt+Shift+R the other way, before it is put down: brushes and patches as Turn
  turns them, the copied entities' origins with them and their `angle` / `angles` yaw.
  (Alt+Y stays Modify's Redo.) Terrain blocks don't turn.
- Show all also shows Modify rows hidden with their square (one Undo step with the rest).
- Shortcuts window: Modify's Delete row lit the wrong key cap (`Delete` for `Del`).
  `MAP_VIEWER_REV` 111.

## Show buttons: New brushes and New entities (November 2026)

- Two Show buttons: **New brushes** (brushes, patches and terrain blocks added or changed in
  the Map Editor and not saved yet, `EDNEW`) and **New entities** (Modify's added and
  changed entities, `modNewHid`). Shown (as before), new brushes are drawn whatever the
  other buttons hide; hidden, they aren't drawn or clickable (a changed one leaves a gap),
  and Modify's new and changed entities aren't drawn unless one is being moved or edited
  (a changed map entity is hidden, not shown as it was).
- The **In-game look** and the **Editor look** each keep their own choice for the two
  (`LOOK_NEW`, saved with the options): click New brushes / New entities while a look is
  on and that look keeps it; both shown at first. `C_NEWBR` / `C_NEWENT` are filter bits
  no face or marker carries. `MAP_VIEWER_REV` 112.

## Modify: Turn (Alt+Q) apart from Yaw (November 2026)

- **Turn** (a button before Copy, Alt+Q; Alt+Shift+Q or Shift+click the other way) turns
  what is selected 90 degrees about its middle, so it lies the other way (a ladder long
  along Y becomes long along X): with Edit map on, the selected brushes and patches (as
  Edit map's Turn by yaw 90, a brush entity's origin with them) and the point entities
  selected with them, moved round the same middle in the same Undo step; else several
  selected entities, moved round the middle of their origins; a copy following the mouse
  (Edit map's or Modify's) before it is put down. Arrows (`angle` / `angles`) don't change.
- **Yaw** (Alt+R) turns only arrows: on a copy following the mouse it now turns the copied
  entities' `angle` / `angles` 90 degrees and leaves the brushes (the earlier Alt+R on a
  copy, which turned both, is Turn now). The Yaw button reaches a copy too.
- Shortcuts window: Alt+Q / Alt+Shift+Q. `MAP_VIEWER_REV` 113.

## Yaw keeps a func_ladder's "angle" (November 2026)

- Modify's Yaw (Alt+R) and Angles wrote `"angles" "0 yaw 0"` on anything that isn't an
  `info_` class, taking `"angle"` out. A func_ladder faces (its arrow, the way a climber
  looks) by `"angle"`, so its arrow went away after a Yaw. Now an `info_` class, a
  func_ladder, and any entity that has `"angle"` and no `"angles"` keep `"angle"`
  (`modUsesAngle`); the ladder's arrow and info card read `"angles"`' yaw too when that is
  all it has (so one already changed shows again). `MAP_VIEWER_REV` 114.

## Undo / Redo say what the other one still has; Ctrl+Y redoes (November 2026)

- With nothing in Modify's history, Alt+Z / Alt+Y say so and how many Hide / Show steps
  Ctrl+Z / Ctrl+Y still have; Ctrl+Z with nothing at all says so; the Undo hide button with
  no hide left says how many changes Alt+Z still has. The notes go to the Output pane
  (green), as the status line's do.
- **Ctrl+Y** (Ctrl+Shift+Z) redoes what was undone last, a Hide / Show (a new `HIDE_REDO`,
  cleared by the next hide) or a change (as Alt+Y), in the order they were undone
  (`REDO_KINDS`). Shortcuts window: Ctrl+Y. `MAP_VIEWER_REV` 115.

## The Editor's own Copy, Undo, Redo and Delete; Alt+Delete (November 2026)

- Edit map's panel has its own **Copy · Undo · Redo · Delete** row under Angles (above
  Exact values), for brushes, patches, terrain blocks and brush entities. Modify's Copy
  now copies only its entities (a brush entity selected there says to use the Editor's
  Copy, which takes its brushes too) and no longer stands in for the brush copy; the
  Delete beside a brush entity's Edit parameters moved into the row. Undo / Redo are the
  one history both share (each change in the order made). Alt+C still copies whichever is
  selected.
- **Alt+Delete** deletes the selected brushes, patches and terrain blocks only, never
  Modify's rows. Shortcuts window: Alt+Delete. `MAP_VIEWER_REV` 116.

## Simulate: a brush is as solid as all its sides together (November 2026)

- The page's collision (Simulate's ladder climber and walker, the AI paths' traces, the
  thrown exploder chunks) took a brush's contents from its first face, so a brush with
  `common/nodraw` (nonsolid) sides first and a solid face on top, such as m3l1b's trench
  floors (brush 4501 under the bunker ladder, 4486 at its top), was let through: Spawn
  Bottom put the man on the caulk 112 units under the floor, Spawn Top a little under the
  top floor, and Simulate Down then climbed a ladder the game won't let him get on. The
  game's collision takes a brush's contents from its record, which EA's compiler and ours
  (`writebsp.c`) make all its sides' contents together; `brushCont` now does the same
  (from the .bsp: the brush's own record where kept, else its faces'; in a .map: each
  side's shader, as the compiler reads them, only "detail" from the face's flags).
  Patches likewise (`patchCont`).
- Spawn Bottom / Spawn Top start 4 units over the ladder's bottom / top (higher while his
  box would start inside something), then drop him to the floor. `MAP_VIEWER_REV` 117.

## Simulate: getting on a ladder is about where he looks (November 2026)

- Checked against OpenMoHAA: AT_LADDER (Player::CondLadder) traces his view line from 12
  units behind his eyes to 128 ahead with MASK_LADDER, and it must meet the func_ladder
  itself, one of its brushes, nearer than the world (SV_ClipMoveToEntities keeps an entity
  only when it is nearer, so a ladder face flush with the floor loses to the floor). Its
  brushes may be `common/trigger` or `common/ladder`: both are solid to that mask (the
  entity itself is CONTENTS_LADDER, LadderSetup); its `common/origin` brush is taken out by
  the compiler. Then CanUseLadder: within 52 of its origin, facing it, and the spot 26 past
  it (top) or 29 out (bottom) clear.
- **His eyes as the game has them** (`ladEye`, CG_OffsetFirstPersonView, sent as the eye
  offset m_vViewPos uses): not straight over his feet at 82, but turned about a lower pivot
  by 0.4 of his pitch, so looking 70 down they are 15 units ahead and 78 up, kept 6 units off
  walls. The ladder's own epsilon and the world-wins tie are used too.
- **Where he can get on**: the ladder's lines in SIMULATE say at which pitches and how far
  from its origin a player can get on at the bottom (looking up) and the top (looking down),
  every spot in its 52-unit reach and every pitch from 36 to 88 (`ladViewScan`). When a
  climb fails because the ladder isn't in his view, the yellow advice gives the pitch that
  works from most spots (and the range), or, when none does, how much to raise the ladder's
  top (searched in 2-unit steps), or to add a flat trigger brush on the floor behind its top
  (as mohdm2's and mohdm7's ladders have), or to move it out from the wall. Checked on
  mohdm2 (three ladders, top flush with the floor), mohdm7 (one 3 units over its floor,
  one with a flat brush at its top) and m3l1b. `MAP_VIEWER_REV` 118.

## Grid: on the floor, and on Draw brush's outline (November 2026)

- The grid's plane was the grid line nearest its focus point on the camera's side, and the
  focus stops 2 units short of the surface looked at, so on a floor that lies on a grid line
  (m3l1b's -304 with grid 8) the grid was drawn one line higher (-296). Draw brush's outline
  lies on the floor itself, so seen in perspective it drifted off the grid's lines, more the
  bigger it got (the brush, made on the floor, was on the grid). The plane now stays on a
  surface that is on a grid line (within 2.5 units), and while Draw brush's outline is drawn
  the grid lies on the outline's own plane (`window.__edDrawPlane`). `MAP_VIEWER_REV` 119.

## Alt+C copies brushes again; a saved brush a Show button hides says so (November 2026)

- Alt+C clicked Modify's Copy button, which (since the Editor got its own) copies only
  Modify's entities, so with brushes selected it said to select something. It now copies
  whichever is selected, brushes or entities (`modCopySel`), as before.
- A brush added or changed in the Map Editor is drawn whatever the Show buttons hide while it
  is new; once saved or compiled it is drawn as its kind, so a func_ladder's `common/trigger`
  brush in the In-game look (Triggers off) went from view, and Ctrl+Z on its Hide seemed to do
  nothing. Now Undo Hide says when what it showed is still hidden by a Show button (and
  which), and a save or compile that leaves saved brushes hidden that way says so too.
  `MAP_VIEWER_REV` 120.

## Simulate: an ai_ actor in any of his animations (November 2026)

- Selecting one `ai_` entity whose model is a `models/human` .tik (the map's own, one a
  level script spawns, or one added, copied or changed in Modify) shows the Model Viewer's
  animation player in SIMULATE: the drill-down list of every animation his .tik reaches
  (categories, search, Back and the keyboard keys), **Play** / **Pause**, **Loop**
  (remembered), **Reset**, the frame slider and the speed (2 to 60 frames a second, 20 by
  default). The list button reads like "jumpup_lowerbunk (17f)", with the .skc path under it.
- Picking an animation builds him unarmed (`mohaa-sim-actor`), asks for his catalogue
  (`mohaa-sim-actor-cat`, `MA.catalog_compact`) and for each animation the first time it is
  picked (`mohaa-sim-actor-clip`, solved as the path node's actor is and kept per actor).
  He is posed at the entity's own origin, with no drop to the floor (mappers put actors on
  the ground already, and the scripted bunk and chair animations are made relative to that
  origin), facing its angle. The clip plays in place (its own movement is dropped), whole
  frames with no blending, as the Model Viewer plays them. An entity with an `anim` key
  starts in that animation. While he is posed, the entity's own model is not drawn; he goes
  when the entity is deselected.
- Fixed while testing: hiding the entity's own model rebuilt the model and selection buffers
  in the middle of the draw, with the map's vertex array still bound, and the whole map went
  blank. It now runs from the frame loop before the draw (`aiSyncHide`), with no vertex array
  bound. An earlier drop to the floor put $bunker_lower_private 12 units over his bunk
  (m3l1b); it was taken out. Actors added in Modify were not offered the section at first.
- Limits: he has no weapon in hand; clicking him selects what is behind him; a .tik in a
  subfolder under models/human can't be posed (as for the path node's actor).
  `MAP_VIEWER_REV` 121.

## AI routes worked out here on request: Alt+I and Alt+Shift+I (November 2026)

- **Alt+I** works the AI paths out in the page as the game does for a map with no `.pth`
  (PathSearch::CreatePaths), even where the map has one, from the map as it is now: the Map
  Editor's new and changed brushes, and Modify's nodes. It turns AI routes on, and pressed
  again works them out again. **Alt+Shift+I** goes back to the `.pth`'s routes (on a map
  without one it does what Alt+I does). Ctrl+I stays the rain filter.
- While the routes in use were worked out here (Alt+I, or a map with no `.pth`), a Map
  Editor change to the geometry works them out again 800 ms later (once for a run of
  changes) when the last time took under 2.5 seconds and something shows them; a slower map
  says in Output that Alt+I reworks them, and its status lines say the routes are from before
  the latest brush change. The `.pth`'s routes don't follow the Editor: the game makes new
  ones only once the recompiled `.bsp`'s map_time no longer matches its `.pth`.
- The AI routes button's tooltip, the shortcut list, Output's "AI routes on" line, the path
  node cards and the status lines say which routes are in use. `MAP_VIEWER_REV` 122.

## Map Editor: Shift+click in more tools, Esc after the panel, filling terrain cells (November 2026)

- Shift+click adds to the selection or takes out with Resize, Clip (before its first point)
  and Terrain, as with Select and Move; a Shift+drag is still the tool's own.
- Esc didn't let go of the selection with the Terrain tool (or another one) after its
  drop-down had been used: a click a tool takes kept the focus on the drop-down, and Esc
  there only left it. The click now takes the focus off it, and Esc in a drop-down, check
  box or button does what it does in the view.
- Terrain *paint texture*: *fill the cell's holes too* draws the whole 512-unit cell inside
  the yellow outline again when it is clicked; **Fill holes** does it for the selected
  blocks; *reshape them* gives the vertices only cut-away triangles touched heights that
  carry on the ground round them.
- Terrain *fill empty cells*: drag out an area to give every empty cell in it new terrain,
  or **Fill gaps** for the empty squares the selected cells close in and the notches one
  cell deep. New cells sit on the 512 lattice of the cells round them, meet their edges
  exactly, carry their slopes and curves on across, and take a neighbour's texture lined up
  across the seam. One Undo step each.
- `MAP_VIEWER_REV` 123.

## Map Editor: Shift+click fills a terrain cell; a note when New brushes hides a change (November 2026)

- Terrain *paint texture*: holding Shift shows every triangle of the cell under the mouse, the
  cut-away ones too, and Shift+click textures the whole cell and fills its holes, as the
  Texture tool's Shift+click takes the whole brush (the *fill the cell's holes too* check box
  is gone). Ctrl+click adds a block to the selection there; the other Terrain modes keep
  Shift+click for that.
- Filling a cell looked as if it wiped the whole cell away: a changed block counts as a New
  brush until it is saved or compiled, and New brushes was off in Show, so it was hidden.
  Checked on m3l1a's cell at 1856 5888 (86 of 128 triangles cut away): filled, it is drawn
  whole with New brushes on and hidden with it off. Output now says so after any Editor
  change made while New brushes is off.
- `MAP_VIEWER_REV` 124.

## Map Editor: 25 more Draw brush shapes, with settings (November 2026)

- Draw brush's shape list is grouped (Solids, Ramps, Roofs, Walls and openings, Curved
  patches) and has frustum, octahedron / diamond, spike / tetrahedron, bevelled box, a wedge
  with a low end and a landing, a ramp on 3 sides, outer and inner corner ramps, staircase
  (with a clip ramp), spiral staircase, gable, hip, gambrel and mansard roofs, archway (round,
  pointed or flat), window / door frame, hollow ring, L, T and cross walls, and the patches
  torus, barrel vault, bevel / cove, trench (U or V), S-curve ramp and tarp.
- Each shape's settings show under the list and change the outline while its height is set;
  Tab turns a shape with a way round a quarter round (Shift+Tab back). Shapes of several
  brushes are one Undo step, all selected after.
- Every brush is the convex hull of its corners, so none can come out broken; settings that
  can't make the shape say why.
- `MAP_VIEWER_REV` 125.

## Output: notes about what a Show button hides say which entity, and aren't red (November 2026)

- "N saved brushes are drawn as their kind now..." (after a save or compile), Undo Hide's
  "but the ... button hides its kind" and the New brushes note were printed as warnings (red)
  though they only say why something isn't drawn; they are ordinary (green) lines now. They,
  and a Shift+click on a list square that leaves things hidden, name what they mean:
  "entity 412 script_object $door_bunker_exit, brush 0", "the world's brush 1931" (up to four,
  then "and N more"; `whoEnts`, `whoPrims`).
- `MAP_VIEWER_REV` 126.

## Map Editor: split, widen / narrow and mirror selected brushes (November 2026)

- With brushes selected in Select, Resize, Clip or Move, new rows: **Split** in half across x,
  y or z, in 4 (two axes) or in 8, through the middle of each brush's box (a frustum in half is
  a three-sided ramp, in 4 four outer corner ramps); **top** and **base − / +** narrow or widen
  the top or base by the grid step each side (a point opens into a square); **mirror x / y / z**.
  They work on every selected brush at once, one Undo step, with the pieces selected after.
- `MAP_VIEWER_REV` 127.

## AI routes: the viewer's own paths kept, Alt+I switches, Esc cancels (November 2026)

- The viewer's AI paths were worked out in one go on the page's thread: 50 seconds on m3l1b,
  the page frozen meanwhile, and each Alt+I started it again. They are now worked out a little
  at a time with a progress line (Working out the AI paths: 45 %), Esc cancels, and Alt+I while
  they are being worked out only says so.
- They are kept in the output folder (`ai_paths/<map>_<key>_viewer.pth.json`, the viewer's own
  format; the game never reads it and still makes its own `.pth`) and read back when the map
  opens again, while its nodes and geometry are the same.
- **Alt+I** now switches between the game's `.pth` and the viewer's paths (instantly once they
  are kept); **Alt+Shift+I** works the viewer's out again. A map with no `.pth` for its version
  uses the kept ones at once.
- `MAP_VIEWER_REV` 128.

## Terrain: draw a new block with a preview, Shift for height, smooth joins (November 2026)

- The cursor in *draw a new block* (and *fill empty cells*) is the 512-unit cell under the
  mouse, not the raise brush's circle; the drag snaps to the 512 lattice of the terrain
  nearest, so the new block's edges lie on its neighbours' and meet them vertex for vertex.
- While dragging, red triangles show the ground the block will make; Shift+drag (or holding
  Shift) raises or lowers it.
- *meet the terrain round it* now joins smoothly: vertices on other terrain take its heights,
  the free edges the drawn height, and the inside carries on between them (the solver Fill
  gaps uses) instead of a flat plane blended at the edges. Cells already terrain are cut away
  in the new block instead of lying over it.
- `MAP_VIEWER_REV` 129.

## Terrain: holes you can see and click, filling whole cells, Join edges that says what it did (November 2026)

- *cut / fill triangles* couldn't fill a hole: the click found only drawn triangles. It now
  finds cut-away ones too, outlines the block's holes in yellow while the mouse is over it,
  and shows the triangle under the mouse red (to cut) or green (to fill).
- *fill empty cells* is now *fill holes in cells*: a click fills every hole of the cell under
  the mouse, a drag every cell with holes in the area, Fill holes the selected blocks. With
  *reshape to meet the ground round it* (on at first) the cut-away ground is reshaped from the
  drawn ground round it, all the cells together, and neighbouring blocks' edges follow, so
  there are no steps or seams. Fill gaps (new cells in empty squares) stays in its row.
- Join edges and Fit to neighbours work on every selected block and say how many vertices
  moved, or that the edges already meet (as a compiled map's usually do, which is why they
  seemed to do nothing).
- `MAP_VIEWER_REV` 130.

## Terrain textures: the size number, and the eyedropper's shift across blocks (November 2026)

- New terrain blocks wrote 256 as their texture line's size (the fifth number) where the
  game's own blocks have the image's width (512 on m3l1a's beach), so their textures came out
  half as big, and the eyedropper couldn't put that right: it copied scale, rotation and shift
  but not the size. New blocks now take the image's width, the eyedropper copies the size too,
  and the Tiling row has a *size* field.
- Terrain texture coordinates start at each block's own corner: the eyedropper's shift is now
  moved on by the step between the blocks' origins, so a copied texture runs on across them.
- `MAP_VIEWER_REV` 131.

## Compile: decompiled maps no longer grow every time (MAX_MAP_BRUSHSIDES) (December 2026)

- A compiled .bsp keeps the static props' collision brushes in the world. Decompiling it
  wrote them into the .map, and compiling that added them again, so each round left one
  more copy until the compile stopped with `MAX_MAP_BRUSHSIDES`.
- The compiler now takes any copy of a prop's collision out of its working copy of the map
  before adding the brushes fresh, which also cleans maps that already have piles of them.
  Only the collision of `static_*` props in the map is replaced: other clip brushes stay,
  such as those of a prop made scripted (`nonstatic_*`). A static prop you move or delete in
  a decompiled map leaves its old clip brushes behind, to delete in the editor.
  Your .map file isn't changed.

## Map Editor: Recompute vis, and vis groups kept in the .map (December 2026)

- **Recompute vis** (in place of the Level script... button) compiles bsp and full vis of
  the map as the page shows it, in the workspace, and updates `r_showtris` to match, so
  hint, vis and `vis_leafgroup` brushes can be tried without saving or a full compile. A
  `.map` page gets `r_showtris` this way. The level script editor opens from the "level
  script" link's card.
- A `.map` made from a `.bsp` (on opening it, Save as .map, Compile) now holds the `.bsp`'s
  `vis_leafgroup` entities.
- Compiling no longer looks for an original `.bsp` to bring vis groups or terrain detail
  back: the `.map` is compiled as it stands, so what you delete stays deleted. A `.map`
  decompiled by an earlier version has loose vis brushes (and may lack the terrain's
  `nodetail` words); decompile its `.bsp` again, or the compile treats the vis brushes as
  hints.
- Adding a `vis_leafgroup` of your own no longer loses the ones from the `.bsp`.
- `MAP_VIEWER_REV` 132, and older cached pages are built again.

## Map Editor: surface content, and picking faces (December 2026)

- A **Surface content** list under Classname turns the selected brushes solid (they block
  vis), detail or detail translucent. A see-through first face such as `common/nodraw` is
  swapped behind a textured one, as the compiler goes by the first.
- The face names on a brush's info card select that face (Shift+click: several of one
  brush). A **Faces** list shows when more than one is selected, and a texture, Tiling and
  the face buttons work on all of them.
- The Editor numbers faces from 0, as the info card does.
- The Texture box follows the face selected. **Same faces** selects every face with that
  texture on the selected brushes, and **Apply** puts the box's texture on everything
  selected.
- Fixed: a face given a new texture kept the old shader's surface flags, so a wall texture
  laid on a `common/nodraw` face stayed undrawn after compiling.
- `MAP_VIEWER_REV` 135.
- Fixed: a texture the map didn't use yet, put on from *- tool textures -*, **Apply**, a
  typed name or a new brush, stayed a plain stand-in ("not in the paks", no picture) until
  the map was reopened. Only **Browse...** fetched it. The selection also stays as it was
  when the picture arrives.
- `MAP_VIEWER_REV` 136.
- Fixed: **Move into** refused to take the last brushes out of a `detail` or `func_group`
  entity ("would have no brushes left"), so a brush alone in one, such as an areaportal,
  couldn't be put back in the world. The empty group is dropped when compiled.
- `MAP_VIEWER_REV` 137.
- Fixed: the compiler's vis step crashed (code 3221225477) on some maps, such as an m3l1b
  with more `vis_leafgroup` or "solid: blocks vis" brushes. Its passage stage read past the
  end of a portal's points. `ommap` is rebuilt with the fix for Windows, Linux and macOS.
- A compile whose vis step still crashes says in a second red line to give vis `-nopassage`.
- Angles: **Turn** now sits on the same line as pitch, yaw and roll, and a new **Yaw** button
  in its old place turns the selection 90 degrees of yaw (as `Alt+Q`).
- Tiling: **shift** now starts the second line, with its two boxes and **Set**.
- Trim (Move / Resize): held or quickly tapped keys no longer rebuild the map as they go. The
  steps add up under an outline in the selection colour and are made as one edit just after the keys are let go
  (`edTrimPress`, `edTrimFlush`).
- Draw brush has 30 more shapes (chamfered cylinder, capsule, twisted prism, hollow pipe,
  brush torus, star / gear, curved ramp and staircase, sawtooth, pyramid stairs, shed, spire,
  dormer and factory roofs, U walls, room, porthole and gothic archway, pillar, I-beam,
  buttress, battlement, cornice, mound, crater, terrain grid, funnel, corner bevel, end cap,
  spiral strip), built by `edShapeAdded`; **tarp** can hang upright as a banner. The list is
  regrouped into eight groups, with the last 4 shapes made at its top (kept in the page's
  local storage). The **shape** button pops it out beside the panel with a filter box at
  its top, as the game cvars list (`edShapeOpen`).
- The staircase shape has a **rises along** setting: the longer side of the outline (as
  before) or the shorter side, for wide stairs only a few steps up. Changing it rebuilds
  the staircase just made while it is still selected (`edStairsRemake`), as one Undo step.
- Terrain raise / lower, flatten and smooth outline the triangles a press would change in
  yellow in place of the circle (`edTerrReach`, `edTerrReachLines`); the raise drag's
  height lines are green. The whole 512 cell: Ctrl with raise / lower, Shift with flatten
  and smooth, which now pick blocks with Ctrl+click.
- Fixed: the Texture tool's **face** and **shift** buttons did nothing on terrain. A click
  now picks one 512 patch (framed in yellow) and the buttons and Tiling work on it, or on
  every patch of the block with none picked (`edTerrTexOp`, `edTerrFaceTex`). Turns and
  flips keep the patch's middle in place and write exact right angles, so clamped border
  and corner textures don't smear in the game.
- Known: `ommap` divides a terrain texture's shift by its scale; mohdm7's shipped terrain
  (scale 0.75) shows EA's compiler does not. It shows on flipped or rescaled patches that
  also have a shift. The buttons warn about it.
- **Hide changes** / **Show changes**, after **Delete** with the Terrain tool, takes the
  amber outline off new and changed terrain and brings it back.
- Fixed: *draw a new block* made one big terrain block of the whole drag, so hovering or
  clicking any new cell took all of them. Each cell is now its own 9 x 9 block (cells that
  are terrain already are simply left out), still one Undo step, with nothing selected
  afterwards.
- Terrain raise / lower, flatten and smooth carry across the selected blocks when two or
  more are selected and the press is on one of them: shared vertices move together, the
  selection stays, and it is one Undo step. The whole-cell key then takes all of every
  selected block (`edTerrGroup`, `edTerrShape`).
- Terrain tool: *tool textures* and **Apply** are gone from under the Texture box, and the
  eyedropper sits on the **Region** line. Draw brush and Texture keep all three.
- Fixed: a new terrain block ignored how the eyedropper's terrain texture lay (rotate, shift,
  scale, size) and laid it plain. It now copies it, also after changing the Terrain mode.
- A terrain shift carried to another spot is now written as 0 when it falls a hair short of a
  whole repeat.
- **Terrain streaks shown as in the game**: the In-game look draws terrain on a `clampmap`
  texture clamped, after moving each patch's texture coordinates back by whole repeats as
  `R_PreTessellateTerrain` does, so the long colour bars appear in the viewer (m3l1b's grass
  borders). The Editor look repeats it. Map page revision 138, index format 12.
- **Fix streaks** button (Texture tool, after Natural, with terrain selected).
- **Compile** warns about terrain patches in the new `.bsp` that will streak in the game.

## Both viewers: Esc asks before closing the file (December 2026)

- When an Esc would close the file, the page asks *Are you sure you want to close this
  file?* with **No** chosen: Esc again, Enter, N or a click outside keeps it open; **Yes**
  or Y closes it (`askClose`, in `KEYS_JS`).
- The Map Viewer with unsaved changes asks only its own question about them. The Model
  Viewer's question adds a line when the Animation Editor has unsaved changes.
- File > Close file and opening another file are as before.
- `VIEWER_REV` 84, `MAP_VIEWER_REV` 139 (pages rebuild).

## Map Viewer: File > Clear unsaved geometry (December 2026)

- Removes the unsaved brush, patch and terrain changes kept in `modify_recovery` for every
  map (Clear built maps leaves them). Modify's unsaved entity changes stay; changes to map
  entities are dropped only where a geometry change wrote entity keys, which could have
  renumbered them. The open map closes first. Greyed out, *(empty)*, when there are none.

## 1.0.223 (December 2026)

- Released as v1.0.223: everything since 1.0.013 (the sections above). From this release the
  last number is the two viewers' page revisions added together: `VIEWER_REV` 84 +
  `MAP_VIEWER_REV` 139 = 223.
- Both viewers: Esc asks before it closes a file.
- Map Viewer: **File → Clear unsaved geometry**.
- Model Viewer: the Animation Editor gets undo keys, whole-body and part drags, snap to
  origin, and face, head and movement keys.
- Map Editor: 55 more Draw brush shapes with settings in a pop-out list; split, widen /
  narrow and mirror; surface content and face picking; Recompute vis; its own Copy, Undo,
  Redo and Delete.
- Terrain: drawing new cells, cutting and filling holes, joining and shaping across several
  blocks, texture turning, flipping and copying, and **Fix streaks** for textures the game
  smears into long bars, which the In-game look now shows.
- Map Viewer: AI routes worked out on request, an `ai_` actor in any of his animations, grid
  on the floor, and New brushes / New entities filters.
- Compiler: decompiled maps no longer grow with every compile, a vis crash is fixed, and
  terrain that will streak is listed in the Output.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.223;
  the updater finds it by the tag `v1.0.223`.

## Compiler: thin gaps between terrain patches (December 2026)

- Fixed: the game showed thin openings between neighbouring terrain patches that the Map
  Viewer didn't. A `.bsp` patch stores heights in 2-unit steps above its own base, and the
  base was the patch's lowest point as it came, odd or even. Beside an even one, an odd
  base rounded the shared edge 1 unit apart. Bases are now always even, as in EA's maps.
  ommap's programs are rebuilt for all five systems; compile a map again to fix it.

## Map Editor: new terrain stays within a cell's height limit (December 2026)

- A `.bsp` terrain cell holds 510 units of height. **draw a new block** and **Fill gaps** now
  hold new ground within 508 of itself, cell by cell. Vertices shared with existing terrain
  never move; where the existing edges alone differ by more, the cell is still reported.
- `MAP_VIEWER_REV` 140 (pages rebuild).

## 1.0.224 (December 2026)

- Version 1.0.224: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 140.
- Compiler: fixed thin gaps between terrain patches in the game (compile a map again).
- Map Editor: **draw a new block** and **Fill gaps** keep new terrain within the height a
  `.bsp` cell can hold.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.224;
  the updater finds it by the tag `v1.0.224`.
- First official release: the program's logo is in `assets/logos` (Windows `.ico`, macOS
  `.icns`, Linux `.png` sizes) and both viewers' windows use it.
- `Create Shortcut (Windows).bat` / `Create Shortcut (Linux - Mac OS).sh` make a shortcut with
  the logo (`.lnk`, `.desktop` or `.app`), through `mohaa_envcheck.py shortcut`.
- Map Viewer: SIMULATE works on path nodes the game draws black (for example DUCK + CRATE). The game only colours them; the AI still plays the special attack first (corners, then CRATE), so DUCK + CRATE plays as CRATE.
- Map Viewer: SIMULATE on a path node with no angle (CORNER_LEFT, CORNER_RIGHT, CRATE) now plays facing yaw 0, as the game does, instead of the camera's yaw when he spawned. The NO_ANGLE error and the missing arrow stay.
- Map Viewer: the Editor look (Shift+G) shows areaportals and keeps hints (with vis brushes) and rain hidden, so the Hints button no longer reads on with nothing drawn (seen on obj_team1).
- Map Viewer: a map now opens with Hints off (hint and vis brushes, no more dashed half-on button) and Areaportals on. Settings saved earlier are moved to this once.

## Windows shortcut opens in a normal window (December 2026)

- Fixed: the shortcut made by `Create Shortcut (Windows).bat` started the launcher minimized,
  hiding its menu behind a taskbar button. Run that file again to replace an older shortcut.

## Updater leaves out the other system's files (December 2026)

- Fixed: a Windows download was offered the Linux / Mac OS launchers and compiler builds as new
  files, and the reverse. Missing files of the other system are no longer offered (a Git clone
  still gets everything).

## 1.0.227 (December 2026)

- Version 1.0.227: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 143 (pages rebuild).
- Map Editor: hold **Ctrl** while a copy of brushes follows the mouse to keep it at the
  original's height, or **Ctrl+Alt** to keep it over the original and move it only up and
  down, snapping flush on top.
- Map Viewer: Copy on a brush with Edit map off words its message like Delete's.
- Map Viewer: Delete on a brush with Edit map off now says to turn Edit map on, instead of asking
  for a Modify row. On a brush entity it says why it can't be deleted.
- The Windows shortcut opens the launcher in a normal window, and the updater no longer offers
  the other system's files (both above).
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.227;
  the updater finds it by the tag `v1.0.227`.

## 1.0.229 (December 2026)

- Version 1.0.229: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 145 (pages rebuild).
- Map Editor, fixed: **Join edges** / **Fit to neighbours** with both sides of a step selected
  swapped the two heights instead of joining them.
- Map Editor, fixed: neither button looked at the 510 units of height a `.bsp` block can hold, so
  edges that met in the editor opened into steps when compiled. Both now lower such ground, on
  the neighbouring blocks too.
- Map Viewer: terrain too tall for a `.bsp` is drawn cut off, as it compiles, and Output says
  where, so the steps can be seen and fixed before compiling.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.229;
  the updater finds it by the tag `v1.0.229`.

## 1.0.234 (December 2026)

- Version 1.0.234: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 150 (pages rebuild).
- Map Editor, Texture tool: **Ctrl+click** now takes the whole brush (was Shift+click).
  **Shift+click** adds or takes out a face, on any brush, and **Ctrl+Shift+click** a whole brush.
  Ctrl+click no longer means "select without laying"; Shift+click does that.
- Map Editor, Terrain tool: **Shift** only selects blocks in every mode but *draw a new block*,
  and **Ctrl** takes the whole cell (flatten, smooth and paint texture used Shift for it).
- The face buttons and Tiling now work on faces selected across several brushes, and change every
  face of a brush taken whole (they changed only the face clicked).
- Terrain previews replace the red selection outline where they overlap, so the triangle under
  the mouse shows on a selected block. Cut / fill triangles and fill holes preview in yellow.
- Map Viewer, Modify: the class button beside **Add** now offers every class and model in the
  paks, in folders with a search: **All classnames** (this map's, and the game's classes with the
  models that spawn as each) and **All models**. The launcher sends the list when it is first
  opened (`mohaa-catalog`, `mohaa_map_view.pak_catalog`).
- Map Viewer, Modify: a new entity of a class that comes with a model (a `static_` prop, say) now
  gets its `model` key. Before, the compiler left such a prop as an entity without a model.
- Map Viewer, Modify, fixed: sprite surfaces of an added entity (the flames of a fire, a corona)
  were not drawn.
- Copying an entity in Modify puts its classname (and model) on the Add button, so another of the
  same is one click away.
- Modify's **Turn** is greyed out until two or more entities are selected (or brushes with Edit map
  on, or a copy is following the mouse), says so in its tooltip, and now turns the arrows
  (`angle` / `angles`) of the entities it swings round their middle.
- Documentation: the README now lists the features in short, and `docs/DETAILED_FEATURES.md` holds
  the full descriptions that were in it.
- Map Editor, **Browse...** textures: two folders (this map's, all of the paks'), then folder by
  folder, with pictures for the paks' textures too. Loose weather textures (rain, snow, drip,
  notexture) are listed in a weather folder and window ones (and central_europe_winter, a
  window) in a window folder.
- Map Viewer, Modify: an added model that is only a speck (an explosion's 0.2-unit dummy mesh)
  now shows its class's box and can be clicked, instead of being invisible.
- Modify's Add list has four choices (All classnames, All models, and this map's classnames and
  models), listing this map's first, and the button says *Search for a classname / model* until
  one is chosen (Add then asks for a choice). The Texture box says *Search for a texture* while
  empty.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.234;
  the updater finds it by the tag `v1.0.234`.

## 1.0.238 (December 2026)

- Version 1.0.238: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 154 (pages rebuild).
- Map Editor, Draw brush: a **Match dimensions** button beside Draw any axis. With brushes selected,
  press it (green), then click another brush or any entity (a script-spawned trigger too): the
  selected brushes become boxes of its size, turned the way it is, and stay where they are. A brush
  gives its size along its own faces, an entity the outer box the game sees for it (a path node its
  small cube). The one clicked is not changed. One Undo; Esc cancels. While it waits, grey
  instructions show under the buttons.
- Map Editor, Draw brush: **Shift+click** only selects brushes (adds or takes out), nothing is
  drawn. With Draw any axis, **Ctrl** draws the first plane square to the face clicked, standing
  up it, **Alt** square to it along its level line, and **Ctrl+Alt** flat.
- Map Editor: the grey tool instructions under the buttons (Select, Draw brush, Resize, Texture,
  Move, Clip, Terrain) list their keys as bullet lines instead of one long paragraph.
- Map Editor: **Trim** (Move and Resize) and **Match dimensions** are greyed out until a brush is
  selected.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.238;
  the updater finds it by the tag `v1.0.238`.

## 1.0.244 (December 2026)

- Version 1.0.244: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 160 (pages rebuild).
- Map Editor, Match dimensions: a plain click still gives the selected brushes the model's size and
  angles as a box. **Shift+click** copies the model brush's exact (clipped) shape, **Ctrl+click** also
  takes its Z position and **Alt+click** its X and Y position, by the middle of its bounds (the
  centre its info card gives). Holding two or three combines them; Ctrl+Alt+Shift makes an exact
  copy right over it. The grey instructions list the keys; Draw brush's own help is hidden while
  Match dimensions waits, since nothing can be drawn then.
- Map Editor, Move: with the grid on, the low corner of what is moved lands on the grid, so a brush
  drawn off the grid is brought onto it by the first move and stays on it (it used to keep its
  offset and only move in whole grid steps). Terrain still moves in 64s.
- Map Editor: the outline of a brush being moved, copied or drawn is red where it is in the air,
  **purple where it is inside the ground, a wall or another brush**, and a **yellow line** marks
  where its sides cut those surfaces, so it can be lined up with terrain cell edges and walls.
  The yellow lines are worked out from the map's own faces (the brushes selected are left out).
- Map Editor: the grey help under the tool buttons lists what can be done with the brushes
  selected (copy, delete, turn, undo, select by texture, let go) in the Select tool, and the keys
  of a copy that follows the mouse (Ctrl, Ctrl+Alt, Shift, turns, Esc) in any tool.
- File > Clear unsaved geometry no longer closes the open map viewer: the page goes back to its
  last saved geometry and forgets the changes after it (`MOHAA_EDIT_CLEAR_GEO` in the editor),
  Undo history included, while the other kept copies are cleared as before.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.244;
  the updater finds it by the tag `v1.0.244`.

## 1.0.245 (December 2026)

- Version 1.0.245: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 161 (pages rebuild).
- Map Viewer: emitters now run. A model's .tik effects (waterfalls, sparks, electrical fire, smoke) are baked
  into the model's packet (`mohaa_map_fx.py`) and played near the camera by `mohaa_map_fx.js`, which uses the
  Model Viewer's spawn, motion and fade rules with one state per placed model and its own WebGL billboard pass.
- SIMULATE on a selected model with effects has the animation menu, Play, Loop, Reset, a frame slider and speed,
  plus **hide gem** beside the speed. Effect models that wait for the level (dust falling from a ceiling) play
  when their `start` animation is chosen and played.
- Selection: **Emitters off** after Reset exploder (green when on, map-wide until turned off). An exploder's
  `$exploderfire` plays its model's `start` for 3 s as `global/model.scr` does, unless Emitters off is on.
- Show > Simple models stops every emitter and draws the models still.
- Known limits: debris meshes are flat cards, volumetric smoke has no moving grain, tags use the model's origin,
  no fog or baked light on particles.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.245;
  the updater finds it by the tag `v1.0.245`.

## 1.0.246 (December 2026)

- Version 1.0.246: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 162 (pages rebuild).
- Map Viewer: a model whose camera-facing surfaces use an animMap shader (models/static/fire.tik and its three flame layers, with their phase offsets) now plays its animation in the map and when added in Modify, as `spawn` does in game; Show > Simple models draws it still again. Simulate shows it with a note that it animates by itself.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.246;
  the updater finds it by the tag `v1.0.246`.

## 1.0.247 (December 2026)

- Version 1.0.247: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 163 (pages rebuild).
- Map Editor, Resize: with Grid on, the face being pulled snaps onto the grid first (as Move does for a brush) and then moves in grid steps, so a face drawn off the grid is brought onto it by its first pull. Only that face moves; slanted faces keep snapping the pull itself.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.247;
  the updater finds it by the tag `v1.0.247`.

## 1.0.248 (December 2026)

- Version 1.0.248: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 164 (pages rebuild).
- Map Editor, Texture: two new toggle buttons on the shift line, **Rotate** (↻) and **Slide** (✥), one on at a time and green while on. With one on, a left-drag on a brush face turns the face's texture about the middle of the face by any angle (Rotate) or slides it by any amount (Slide, a tenth of a unit at a time), following the mouse and shown on the card as it goes; the release is one Undo, and Esc or a right click puts it back. **Natural** moved to the Region line; on a terrain block **Fix streaks** moved to the All patches line.
- Save .map / Compile over the open map: "Yes, and close map" and "Yes, and re-open map" (renamed). Re-open now closes the open map, builds the file just written from scratch (the page built earlier was being reused) and opens it.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.248;
  the updater finds it by the tag `v1.0.248`.

## 1.0.249 (December 2026)

- Version 1.0.249: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 165 (pages rebuild).
- Level scripts: a model put on an entity after its thread has waited (m3l1b's `local.weapon.model = ...20mmflak_d.tik`, set once the bomb is planted) is a later change, not the start, so the 20mm flak starts alive. A wreck spawned at the origin of an entity the script removes first (the flak 88's `flak88_d`) is no longer drawn on top of the gun. `angles_toforward`, `angles_toleft` and `angles_toup` are understood, so spawns placed with them (m3l1b's MG42 bipods) get their origin.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.249;
  the updater finds it by the tag `v1.0.249`.

## 1.0.250 (December 2026)

- Version 1.0.250: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 166 (pages rebuild).
- func_beam: the Map Viewer draws every beam (the map's, Modify's, and a level script's, whose `endpoint`, `color`, `alpha`, `numsegments` and offsets are now read) from its origin to its endpoint or target, additive like the game's `beamshader`, `scale` wide and cut into `numsegments` pieces (jagged with `maxoffset`). A colour of 0 0 0 adds nothing, as in the game.
- Editor: a selected func_beam (the map's, or one Modify added) gets a "func_beam: the beam" section with all its keys (endpoint, target, color, alpha, endalpha, scale, numsegments, offsets, overlap, life, delay, shader, damage, sphere keys, angles), its START_ON / PERSIST / WAVE / NOISE flags and an Endpoint = origin button. A beam added in Modify starts with numsegments 1, alpha 0.4, scale 1, color 0 0 0, spawnflags 1 and its endpoint at its origin; moving it takes an endpoint that is still its origin along.
- Save .map and Compile: a yellow note when the .map holds func_beam entities (a save made while one exists crashes original Allied Assault on load). The Output pane's "warn" lines are now yellow.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.250;
  the updater finds it by the tag `v1.0.250`.

## 1.0.251 (December 2026)

- Version 1.0.251: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 167 (pages rebuild).
- More info (N): turning Edit map off and on again brings back the brush's card (the brush that was selected is selected again, as long as nothing else was picked in between), not the entity's.
- More info on a brush of a brush entity lists all the entity's brushes (an origin brush is marked); each is a green link that selects it.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.251;
  the updater finds it by the tag `v1.0.251`.

## 1.0.252 (December 2026)

- Version 1.0.252: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 168 (pages rebuild).
- A selected (or hovered) brush is outlined along all its edges: the edges of its faces that aren't drawn (nodraw, caulk and the like) were left out, so a brush whose corner faces were nodraw lost the lines running behind walls. Those faces still get no fill.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.252;
  the updater finds it by the tag `v1.0.252`.

## 1.0.253 (December 2026)

- Version 1.0.253: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 169 (pages rebuild).
- Editor: an **Align on** / **Align off** button on the brush row beside Split (Select, Resize, Clip and Move). With it on, the edges of the selected brushes that lie on the same line as an edge of another brush (and overlap it) are outlined in cyan instead of red, so two brushes can be set edge to edge; while a brush is dragged with Move its live outline does the same. The button is never green; it only changes its text.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.253;
  the updater finds it by the tag `v1.0.253`.

## 1.0.254 (December 2026)

- Version 1.0.254: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 170 (pages rebuild).
- Editor, Align: the cyan edges are live in Resize as well as Move (the pulled face's brush outline turns cyan where it lies on another brush's edge). Brush edges are kept in a grid of cells, so a drag step looks at only the edges near the outline and stays smooth on a large map.
- The updater skips any top-level folder whose name starts with a dot (it no longer names particular folders), and `.gitignore` lists only what the program's own files need.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.254;
  the updater finds it by the tag `v1.0.254`.

## 1.0.255 (December 2026)

- Version 1.0.255: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 171 (pages rebuild).
- A func_beam added in Modify starts white (color 1 1 1) instead of black.
- Editor, Texture with a terrain block selected: the **All patches** button is always there (greyed while every patch is already being worked on), not only after a patch is clicked.
- Outlines behind the world: a selected brush's edges behind walls, terrain and other brushes are purple in the editor; the purple copy is no longer drawn for a hover outline (a texture face, a terrain cell), only for an outline being put down (Move, Copy, Draw, Resize).
- More info on a brush of a brush entity lists the entity's brushes as bullets.
- Align's button now says what it is: **Align on** when the cyan edges are on, **Align off** when off (it was the other way round).
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.255;
  the updater finds it by the tag `v1.0.255`.

## 1.0.256 (December 2026)

- Version 1.0.256: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 172 (pages rebuild).
- The purple part of a selection's outline (the edges behind walls, terrain and other brushes) is drawn a hair nearer the camera, so the edges that lie in a surface itself (every triangle of a selected terrain block) no longer show purple over their red; only the triangles really under something are purple.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.256;
  the updater finds it by the tag `v1.0.256`.

## 1.0.257 (December 2026)

- Version 1.0.257: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 173 (pages rebuild).
- Align starts on (cyan edges working) for Move and Resize.
- A selected brush in the editor is outlined like one being placed: purple where it is inside the world, a yellow line where its sides cut the surfaces, red elsewhere, at any camera distance (no depth offset for brushes; terrain and patches keep the earlier purple pass).
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.257;
  the updater finds it by the tag `v1.0.257`.

## 1.0.258 (December 2026)

- Version 1.0.258: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 174 (pages rebuild).
- A selection's outline is drawn as one set of lines in two passes (hidden: purple in the editor; shown: red, or cyan), with the same lines and the same tiny nudge toward the camera, so no point gets two colours and edges lying in a surface read as shown.
- Align cuts an edge where it shares a stretch with another brush's edge: only that stretch is cyan, the rest stays red; touching at a corner counts for nothing. Align is off outside the editor, and the live outline of Move and Resize is cut the same way.
- The selection's yellow lines (where a brush cuts the world) remain; the purple of a selected brush is no longer a separate set of lines.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.258;
  the updater finds it by the tag `v1.0.258`.

## 1.0.259 (December 2026)

- Version 1.0.259: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 175 (pages rebuild).
- The Editor's **Align on/off** button (cyan edges on another brush's edge) is gone from Move and Resize; the yellow lines where a brush cuts the world do that job.
- The yellow cut lines sit exactly on the outline again (they were drawn 0.6 units toward the camera); they are kept from being lost in a surface by a depth offset instead, and a selection's yellow is drawn over its red.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.259;
  the updater finds it by the tag `v1.0.259`.

## 1.0.260 (December 2026)

- Version 1.0.260: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 176 (pages rebuild).
- The purple of the editor's outlines (the part hidden behind the world) is a darker, deeper violet.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.260;
  the updater finds it by the tag `v1.0.260`.

## 1.0.261 (December 2026)

- Version 1.0.261: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 177 (pages rebuild).
- A selected brush's yellow lines (where it cuts the world) now show on a map with no new brush too; they only appeared once a brush had been added.
- The small nudge that keeps an outline from being lost in a surface now moves each point along its own line of sight, a tiny fraction of the way to the camera, instead of shifting depth: the outline stays where it is on screen, and no longer shows through walls or fades its purple at a distance. The placing outline's red, purple and X-ray passes share the same nudge, so their colours don't overlap.
- The selection's yellow also shows while the mouse is over a face (Texture, Resize), and the purple of a selected brush no longer depends on the X-ray button in the editor.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.261;
  the updater finds it by the tag `v1.0.261`.

## 1.0.262 (December 2026)

- Version 1.0.262: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 178 (pages rebuild).
- Modify: the selection box of an entity with a model (a copy, a new one, or a map entity changed in Modify) turns with its angles, as a map entity's does, and follows Angles, Rotate and Axes at once instead of after a save. A model's own size always turns; a setsize box turns only where the game turns it (script_model and the other slave classes, vehicles, or `rotatedbbox`). Clicking it picks the turned box.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.262;
  the updater finds it by the tag `v1.0.262`.

## 1.0.263 (December 2026)

- Version 1.0.263: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 179 (pages rebuild).
- Modify: the purple box that follows the mouse while a copy or a move is put down turns with the entity's angles, like its selection box.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.263;
  the updater finds it by the tag `v1.0.263`.

## 1.0.264 (December 2026)

- Version 1.0.264: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 180 (pages rebuild).
- **Make material clips**: a button in the Editor (above Copy, Undo, Redo and Delete) and in Modify, shown when the selection has an entity with a model. It adds a few solid clip brushes round each such entity's model to the world: the model is cut into a grid, the cells its surfaces touch and enclose are solid, each takes the material of the surfaces in it, and the cells are split along their longest side until each part is mostly full of one material, each part being one box (a few for a small prop, up to about twelve for a vehicle; bigger cells when there would be more). The boxes are turned like the entity and written with six faces each. The material comes from the surface's shader surfaceparm when it has one, else from words in its texture or the model's name (wood, sand, metal, glass...), so check the result; a surface of unknown material gets `common/clip` (it stops players, not shots). One Undo step; the new brushes are selected; clip brushes already near the entity are mentioned. A `script_model` with a .tik stays solid as its own box (the clips don't change that), and a static prop has no collision in game at all.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.264;
  the updater finds it by the tag `v1.0.264`.

## 1.0.265 (December 2026)

- Version 1.0.265: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 181 (pages rebuild).
- Make material clips: Modify's button shows only while Edit map is on, and the Editor's button also shows for an entity added in Modify (selected in Modify's list) with a model.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.265;
  the updater finds it by the tag `v1.0.265`.

## 1.0.266 (December 2026)

- Version 1.0.266: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 182 (pages rebuild).
- Make material clips: the model's surface is split into parts, each fitted with a box turned to the part's own direction (a gun barrel, a truck hood or a wheel arch gets a box along it, not a world-axis block). Splitting stops when a box is mostly full or the budget is reached (2 to 9 boxes by model size), so a cannon is a barrel box and a body box.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.266;
  the updater finds it by the tag `v1.0.266`.

## 1.0.267 (December 2026)

- Version 1.0.267: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 183 (pages rebuild).
- Editor, Draw brush: the Sides list of the shapes with N sides now offers every number from 3 to 16 (11, 13, 14 and 15 were missing).
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.267;
  the updater finds it by the tag `v1.0.267`.

## 1.0.268 (December 2026)

- Version 1.0.268: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 184 (pages rebuild).
- Draw brush: Draw any axis and Match dimensions are on a line of their own under the shape for every shape (the n-sides shapes had them pushed round the Sides list).
- Draw brush: pyramid / cone has **vertical base %** (a straight-sided pedestal under the slope) and **flat top %**; frustum has vertical base % too; box and cylinder / prism have flat top % and vertical base % (a tapered column). The brush is built as one convex brush from those outlines.
- Resize, corners and edges: the white crosses are sized by their distance from the camera (the same on screen within limits) and never more than a fifth of the shortest edge at that corner, so tiny brushes have tiny crosses; a corner is picked within a smaller reach where its edges are short on screen, so the edges of a small brush can be picked; **Ctrl+drag** moves a corner or patch point forward and backward (the way the view looks, level) and an edge across itself (level, perpendicular to the edge); Shift is still up and down.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.268;
  the updater finds it by the tag `v1.0.268`.

## 1.0.269 (December 2026)

- Version 1.0.269: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 185 (pages rebuild).
- Resize: a brush reshaped by dragging corners can end with two faces on one wall (their planes differ a hair, far from the origin). Both were counted as walls, so pulling or pushing one of a pair gave "that would turn the brush inside out". A second face lying on an earlier one's plane is now ignored when the brush is checked, and a face pull moves such twin faces together.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.269;
  the updater finds it by the tag `v1.0.269`.

## 1.0.270 (December 2026)

- Version 1.0.270: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 186 (pages rebuild).
- Resize: hold **Alt** over a brush's edge to outline the one edge under the mouse in green (a cross in its middle); Alt+drag splits it there and drags the new corner at once (Shift up / down and Ctrl across work as for any corner). A brush is the solid through its corners, so the new corner changes nothing until it is moved; only the faces the move needs are added. The gray help text lists the keys.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.270;
  the updater finds it by the tag `v1.0.270`.

## 1.0.271 (December 2026)

- Version 1.0.271: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 187 (pages rebuild).
- Draw brush: "in entity" is on a line of its own under the shape for every shape, with a new **radial draw** check box beside it (for the shapes that have no direction of their own; not ramps, stairs, roofs, walls and the like). With it on, the point pressed is the middle and the outline grows out from it on all sides, a square (a circle for the round shapes) as far out as the mouse is; on a flat or sloped surface alike.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.271;
  the updater finds it by the tag `v1.0.271`.

## 1.0.272 (December 2026)

- Version 1.0.272: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 188 (pages rebuild).
- Resize, corners, edges and patch points: **Shift** now drags along the edge (an edge slides along itself; a corner runs along the one of its edges that lies most across the screen; a patch point along its row), the partner of **Ctrl**, which drags across it. Up and down moved to **Alt+Shift**.
- Resize: **Ctrl+Shift** on a face, or on a corner or edge of it (the face most facing the camera), grows or shrinks the whole face in its own plane, every edge moving out or in by the same distance, so an octagon stays an octagon; the mouse moving away from the face's middle grows it. The face is outlined in green while the keys are held.
- Resize: **Ctrl+drag a face** pulls it and the opposite face together, so the brush grows or shrinks from its middle.
- Resize's help lists the new keys.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.272;
  the updater finds it by the tag `v1.0.272`.

## 1.0.273 (December 2026)

- Version 1.0.273: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 189 (pages rebuild).
- Resize: **Ctrl** on an edge moves it either way square to itself, not only level across it. For a level edge the mouse going up or down takes it up or down, and going across takes it forward or back; the way the mouse first goes (past a few pixels) picks, and holds for the rest of the drag. A corner or patch point still goes forward / backward.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.273;
  the updater finds it by the tag `v1.0.273`.

## 1.0.274 (December 2026)

- Version 1.0.274: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 190 (pages rebuild).
- Resize, corners and edges: a drag that made a perfectly good brush was often refused with "that doesn't make a solid", on a brush with slanted faces (a long prism with tilted ends, for one) and for some distances but not others. Moving a corner or edge leaves the faces round it not quite flat, so the brush is the hull of its corners and its triangles lie a hair off each other's plane. The brush check drops a face whose middle is within 0.02 of an earlier plane that nearly agrees with it, which left a hole when two such triangles fell on either side of that limit. Triangles whose corners are all within 0.15 of the biggest one's plane are now one face (a corner can end up at most that far off its dragged place; 0.06 at most in the test brush), so no two planes are left in the gap. Of 760 corner and edge moves on that brush, 2 are refused (an end edge pushed 12 units through the brush), against about a third before.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.274;
  the updater finds it by the tag `v1.0.274`.

## 1.0.275 (December 2026)

- Version 1.0.275: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 191 (pages rebuild).
- Map Viewer: **Simulate** on any entity drawn with a model that names animations of its own (a `script_model`, a static weapon such as the 20mm flak with its `00degrees`, `30degrees` and `60degrees`, a prop, one a level script spawns, or one added or changed in Modify) is the same animation player an `ai_` actor has: the drill-down list of every animation its .tik reaches, Play, Loop, Reset, the frame slider and the speed. The model is posed at the entity's own origin, angles and scale with its own model hidden meanwhile, and goes back when the entity is deselected. A model with effects keeps the effect player (which already runs for the models a level script spawns, such as `models/fx/hallfire2.tik`).
- The model builder writes `an` (how many `.skc` files the .tik lists) into each model, so the section shows only for a model that has animations; the launcher builds any .tik under `models/` for it, without a weapon (`check_model_vpath`).
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.275;
  the updater finds it by the tag `v1.0.275`.

## 1.0.276 (December 2026)

- Version 1.0.276: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 192 (pages rebuild).
- Map Viewer: **Simulate** on a `script_object` (also `script_door` and the other script slave brush entities; `func_door` and `func_rotatingdoor` keep Open door). Pick one of the game's ScriptSlave commands (`rotatexup`, `rotateyup`, `rotatezdown`, `rotateyupto`, `rotateto`, `moveup`, `movenorth`, `moveforward`, `moveoffset`, `moveto`, the spins `rotatex`, `rotatey`, `rotatez` ...), type its amount, a time and a speed, and Play: the entity turns about the middle of its origin brush (the pivot a script's rotation swings it round) or moves, in the time given (else distance over speed, at least one server frame), from where it is now. Reset puts it back. `$door_bunker_exit` opens with `rotateyup 90` and closes with `rotateydown 90`. The panel shows the script lines for the command to copy into a `.scr`.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.276;
  the updater finds it by the tag `v1.0.276`.

## 1.0.277 (December 2026)

- Version 1.0.277: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 193 (pages rebuild).
- Map Viewer: Simulate on a model that has tag effects and a real skeleton (the 88mm flak, the MG42, a weapon) now shows the animation player, so `fire` moves its barrel, instead of the effect player, which only ran its emitters and moved nothing. The tag effects are left out of that player. A one-bone effect model (an emitter's dummy, such as `fx_mortar_dirt` or `hallfire2`) keeps the effect player, and every model's continuous emitters keep running in the map. The model builder records each model's bone count (`nb`) for the choice.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.277;
  the updater finds it by the tag `v1.0.277`.

## 1.0.278 (December 2026)

- Version 1.0.278: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 194 (pages rebuild).
- Map Viewer: **Simulate** on a turret gun (`TurretGun` and `VehicleTurretGun`: the MG42, the 88mm flak, a jeep's 30 cal, a tank's turret) has a Turret part below the player. **Set aim target** (`setaimtarget`) takes the next click on any entity, one the map has or one Modify added, and the turret turns to it and aims, at `turnspeed` and `pitchspeed` degrees a second, within `pitchcaps` and `maxyawoffset` either side of `yawcenter`, as `AI_DoTargetNone` does. The target is read every frame, so moving it in Modify drags the turret round; **$player (camera)** aims it at the camera; **Clear aim target** stops it. The values start from the gun's `.tik` and the entity's keys and can be changed in the panel, which also shows the keys to give the entity. A vehicle turret pitches its `pitch` bone; the turret keeps tracking while the target is selected.
- **Attach gunner** (an MG42) stands a man behind it as the game's machine gunner holds it, crouching or reaching up with the gun's pitch, and he follows the gun while the place it puts him is free. When a wall or another entity stops him the panel says what, and the gun turns on without him: lower `maxyawoffset` or the pitch caps, or move the gun. **Fire** plays his shooting animation. He goes when the gun is deselected, unless its aim target is selected.
- The model builder writes the turret settings of a gun's `.tik` (`tur`) into the model.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.278;
  the updater finds it by the tag `v1.0.278`.

## 1.0.279 (December 2026)

- Version 1.0.279: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 195 (pages rebuild).
- Map Viewer: a turret gun added or copied in Modify gets the same Turret part in Simulate as the map's and the level script's: aim target, `turnspeed`, the caps, the gunner. Moving the turret in Modify moves the gun and its gunner with it.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.279;
  the updater finds it by the tag `v1.0.279`.

## 1.0.280 (December 2026)

- Version 1.0.280: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 196 (pages rebuild).
- Map Viewer: a vehicle turret (the 88mm flak) aims from its pitch bone, the barrel's pivot, instead of the entity's origin on the ground, so it points at the camera instead of above it.
- Pitch speed, pitchcaps, maxyawoffset and yawcenter belong to a gun that takes a gunner (the MG42): the panel shows them only for it, and the flak and other vehicle turrets only have `turnspeed` (38 for the flak, from its `.tik`; 160 if a vehicle turret's `.tik` gives none) and turn with no caps. The panel says when maxyawoffset 180 means the gun can turn all the way round.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.280;
  the updater finds it by the tag `v1.0.280`.

## 1.0.281 (December 2026)

- Version 1.0.281: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 197 (pages rebuild).
- Map Viewer: Simulate on an MG42 starts from the defaults `global/mg42_active.scr` gives the gun when the map's entity doesn't set them: `turnspeed 45`, `pitchcaps -15 15 0` and `maxyawoffset 45` (pitch speed is not set there: 180). Before, it started from the game code's own 180, -45 to 45 and 180, which let the gun turn all the way round.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.281;
  the updater finds it by the tag `v1.0.281`.

## 1.0.282 (December 2026)

- Version 1.0.282: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 198 (pages rebuild).
- Map Viewer: an MG42's gunner is drawn even when the gun has no aim target yet (he was drawn only with the gun's own pose on screen), and Attach gunner no longer asks for an aim target first.
- Turret panel: Clear aim target is now just Clear (its tooltip still says `clearaimtarget`); the model list takes a line of its own, and Attach gunner, Fire and Reset turret share the line below it.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.282;
  the updater finds it by the tag `v1.0.282`.

## 1.0.283 (December 2026)

- Version 1.0.283: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 199 (pages rebuild).
- Map Viewer: an MG42's gunner is also stopped by solid entities that have a model rather than brushes (the box their setsize or `.tik` gives, turned with their angles), as the game's trace stops him; before only brushes, patches and terrain did. When one is in his way he stays where he was and the panel names it.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.283;
  the updater finds it by the tag `v1.0.283`.

## 1.0.284 (December 2026)

- Version 1.0.284: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 200 (pages rebuild).
- Map Viewer: an MG42's gunner is also stopped by the `script_model` entities the level script spawns (the sandbags of `models/static/sandbag_link_main.tik`, for one), by the box their `.tik` gives, unless the script makes them notsolid.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.284;
  the updater finds it by the tag `v1.0.284`.

## 1.0.285 (December 2026)

- Version 1.0.285: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 201 (pages rebuild).
- Map Viewer: an MG42's gunner follows what is hidden or removed as it happens. Hide (Backspace) a brush, patch or entity, or Delete one (a brush in the editor, an entity in Modify), and he can pass where it was; Undo or Show brings it back as a wall. Hidden terrain still blocks him.
- The gunner now stays while the gun's simulation does (until Remove gunner or Reset turret), so the sandbag in his way can be selected and hidden without sending him away; selecting another turret gives it its own gunner.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.285;
  the updater finds it by the tag `v1.0.285`.

## 1.0.286 (December 2026)

- Version 1.0.286: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 202 (pages rebuild).
- Map Editor: the Texture tool's Dropper, Rotate and Slide are never on together. With Rotate or Slide on, a click or drag on a face adjusted its texture and never laid the texture the Dropper held, so the copy came out turned or slid. Taking a texture (the Dropper, Alt+click, Browse, tool textures) now switches Rotate and Slide off; turning Rotate or Slide on puts the Dropper away and lets go of the held texture.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.286;
  the updater finds it by the tag `v1.0.286`.

## 1.0.287 (December 2026)

- Version 1.0.287: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 203 (pages rebuild).
- Map Editor: the Dropper's texture now lies on a face as it did where it was taken. The same shift, scale and rotate on a brush somewhere else put a different part of the picture on it (the map draws a texture from world coordinates), so a copy of a brush didn't match. The held tiling's shift is moved by the difference between the two faces' middles, in whole turns of the picture, for faces facing the same way; scale and rotate stay as taken. The Texture panel's "line up with where it was taken" box (on) turns it off, for the very same numbers, which carry a picture on across faces side by side.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.287;
  the updater finds it by the tag `v1.0.287`.

## 1.0.288 (December 2026)

- Version 1.0.288: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 204 (pages rebuild).
- Map Editor: Rotate and Slide work on every selected face at once. Press on one of several selected faces (on one brush, or on several) and drag: Slide moves each face's picture by the same distance in the world, Rotate turns each by the same angle about the middle of the pressed face, so faces side by side stay lined up. It is one Undo step and the selection stays. Pressing a face that isn't selected still moves just that face.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.288;
  the updater finds it by the tag `v1.0.288`.

## 1.0.289 (December 2026)

- Version 1.0.289: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 205 (pages rebuild).
- Map Viewer, Simulate: a model entity (a script model, a prop, a gun) posed in one of its animations now stays in that pose when it is deselected, instead of going back to its own model. The 20mmflak's 30degrees and 60degrees stay up once they have played. Several can stand at once, each in its own animation; a click on one selects its entity. A clip still playing at the deselect runs on to its last frame and stays there. Select the entity again and Reset (which says so in its tooltip) puts the entity's own model back. Actors are unchanged: they still go when their entity is deselected.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.289;
  the updater finds it by the tag `v1.0.289`.

## 1.0.290 (December 2026)

- Version 1.0.290: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 206 (pages rebuild).
- Map Editor: a **New** button beside Entity's Move into makes the selected brushes (and patches) a new `script_object` entity of their own, taken out of the entities they are in now. A copied origin brush no longer has to join the entity it was copied from: make it its own entity, give it a targetname, then Move the model's clip brushes into it. One Undo; terrain stays in the world, and an entity can't be left without a brush.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.290;
  the updater finds it by the tag `v1.0.290`.

## 1.0.291 (December 2026)

- Version 1.0.291: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 207 (pages rebuild).
- Map Editor: Entity's **New** button did nothing, because the editor's own header already has a button with the same id. It has its own now. With only the world's brushes selected, the Entity row shows (the world) with New, so a brush in the world can be made a `script_object` of its own directly; it used to vanish there.
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.291;
  the updater finds it by the tag `v1.0.291`.

## 0.292 (December 2026)

- Version 0.292. The program is not version one yet, so numbering is now 0.N and counts
  delivered changes. Page revisions are unchanged (`VIEWER_REV` 84, `MAP_VIEWER_REV` 207).
- The test and check scripts in `tests/` are one file, `tests/mohaa_harness.py`. It runs every
  test against a throwaway copy of the program behind guards that refuse real commands,
  deletes outside the copy and network use, and adds a layout check, `--proof` and `--golden`.
- New `docs/changelog/layout.md`: how restructured files are organised.
- Removed 17 old screenshots that nothing linked to.

## 0.293 (December 2026)

- Version 0.293. `bin/mohaa_common.py` has a section map and numbered banners, the first file
  restructured (see [layout.md](layout.md)). Code moved only: the one change of position is
  `_pil_state`, now with the Pillow functions. Page revisions are unchanged.

## 0.294 (December 2026)

- Version 0.294. `bin/mohaa_map_actor.py` has a section map and numbered banners. Comments
  and banners only; no code changed.

## 0.295 (December 2026)

- Version 0.295. `bin/mohaa_textures.py` has a section map and numbered banners. Comments
  and banners only; no code changed.

## 0.296 (December 2026)

- Version 0.296. `bin/mohaa_bsp.py` has a section map and numbered banners. One function,
  `_map_safe`, moved up into the decompiler section that uses it; no code changed. Also one comment
  line restored in `mohaa_textures.py`.

## 0.297 (December 2026)

- Version 0.297. `bin/mohaa_compile.py` has a section map and numbered banners. The terrain-streak
  report and `_duration` moved above the compile function that calls them; no code changed.

## 0.298 (December 2026)

- Version 0.298. `bin/mohaa_envcheck.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.299 (December 2026)

- Version 0.299. `bin/mohaa_map_fx.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.300 (December 2026)

- Version 0.300. `bin/mohaa_map_view.py` has a section map and numbered banners. `_have_pil` moved
  into the first section and `_moves` (with its two tuples) into Shaders, where they are used; no code
  changed.

## 0.301 (December 2026)

- Version 0.301. `bin/mohaa_map_launcher.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.302 (December 2026)

- Version 0.302. `bin/mohaa_map_edit.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.303 (December 2026)

- Version 0.303. `bin/mohaa_anim_edit.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.304 (December 2026)

- Version 0.304. `bin/mohaa_webpane_linux.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.305 (December 2026)

- Version 0.305. `bin/mohaa_webpane_qt.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.306 (December 2026)

- Version 0.306. `bin/mohaa_launcher.py` has a section map and numbered banners. `init_runtime` moved to the
  Platform helpers section; no code changed. The harness's layout check now counts lambda
  arguments as local.

## 0.307 (December 2026)

- Version 0.307. `bin/mohaa_view.py` has a section map and numbered banners. The small vector helpers and
  `_brace_block` moved up to where they are first used; no code changed.

## 0.308 (December 2026)

- Version 0.308. Two comments corrected: the launcher no longer says updates download a release tag,
  and a comment naming a removed test file now names the harness.

## 0.309 (December 2026)

- Version 0.309. `bin/mohaa_entdefs.py` has a section map and numbered banners. `EntityDefs` moved
  below the built-in table it reads; no code changed.

## 0.310 (December 2026)

- Version 0.310. `bin/mohaa_skc_write.py` has a section map and numbered banners. Comments and
  banners only; no code changed.

## 0.311 (December 2026)

- Version 0.311. Comment and section-title corrections after the restructure. `--golden` now also
  builds an animated `.tik` page.

## 0.312 (December 2026)

- Version 0.312. `bin/mohaa_anim_solver.js` has a section map and numbered banners; its headings no longer cite
  line numbers. The harness gained the banner-only check for page code and `node --check`. Comment lines only, so the page
  revision numbers are unchanged.

## 0.313 (December 2026)

- Version 0.313. `bin/mohaa_map_fx.js` has a section map and numbered banners. Comment lines only, so the page
  revision numbers are unchanged.

## 0.314 (December 2026)

- Version 0.314. The two page scripts inside `bin/mohaa_view.py` have section maps and numbered banners. Comment lines only, so the page
  revision numbers are unchanged.

## 0.315 (December 2026)

- Version 0.315. `bin/mohaa_map_editor.js` has a section map and numbered banners. Comment lines only, so the page
  revision numbers are unchanged.

## 0.316 (December 2026)

- Version 0.316. The page script inside `bin/mohaa_map_page.py` has a section map and numbered banners. Comment lines only, so the page
  revision numbers are unchanged.

## 0.317 (December 2026)

- Version 0.317. The four scripts in `tools/` have a section map and numbered banners; two comments
  naming the old parity script now name the harness. No code changed.

## 0.318 (December 2026)

- Version 0.318. The harness has a `--gui` window test (private Xvfb, no GPU; not yet run). Three
  comments naming removed test files now name the harness. A `--parity` run that finds no clips now fails.

## 0.319 (December 2026)

- Version 0.319. The 17 program modules in `bin/` are now one file, `bin/mohaa_launcher.py`; only
  `mohaa_envcheck.py` stays separate. The JavaScript files, `data/` and `ommap` are unchanged. Names carry a
  prefix for the part they came from. Page and pane helper jobs are this file run again with `--build-model`,
  `--build-map` or `--webpane`; the Map Viewer is `--map-viewer`. Both RUN files are regenerated. Built pages
  are byte-identical to 0.318's.

## 1.0.320 (December 2026)

- Version 1.0.320: `VIEWER_REV` 84 + `MAP_VIEWER_REV` 210 (map pages rebuild).
- Numbering is 1.0.N again, with N counting delivered changes. The sections headed 0.292 to 0.319
  above are 1.0.292 to 1.0.319 in that count.
- Edit map, Terrain: holding Alt works on one triangle instead of the whole brush circle. On a
  cell's outer edge, raise / lower, flatten and smooth move just that edge; near a single point,
  just that point, which snaps to even heights.
- Edit map, Terrain: with a brush and terrain selected, Join edges and Fit to neighbours bend the
  terrain's edges to meet the brush's nearest edge. Shift+click adds brushes to the selection.
- Map Viewer, Simulate: a `script_object` turned or moved now stays there through map edits (Move
  into, New, a texture or brush change, Undo), which rebuild the scene and used to put it back. A
  move still under way lands where it was going; a spin goes on. Reset still puts it home.
- Edit map: Undo of an edit that added an entity (New) no longer stops part way with "Brushes not
  undone: Cannot read properties of undefined".
- `VERSION` (`mohaa_launcher.py`, `mohaa_envcheck.py`) and `docs/version.txt` say 1.0.320;
  the updater finds it by the tag `v1.0.320`.

## 1.0.321 (December 2026)

- Version 1.0.321. The test harness passes on Windows; the program itself is unchanged, and so
  are the page revisions. Its guard now reads Windows command lines (it was refusing the allowed
  ones too) and refuses a program swapped in with `executable=`. The fuzz's time limit works without
  `SIGALRM`, and Git for Windows is found, so the git updater tests run.
- Skipped on Windows: the named-pipe test and the test of the shell-script stubs, so a child
  process is not watched there as it is on Linux.

## 1.0.322 (December 2026)

- Version 1.0.322. Building a map no longer prints Pillow's `DeprecationWarning` for
  `Image.getdata`, which Pillow 14 removes. Older Pillow versions still work. Page revisions are
  unchanged.

## 1.0.323 (December 2026)

- Version 1.0.323. **Make material clips** is rewritten to follow a model much more closely. Each
  separate part of the mesh now gets the convex brush that wraps it (round parts become polygon
  prisms, slanted plates slanted brushes) instead of a few boxes. Parts with much empty room in
  their wrapping are cut into several, hollow hulls such as a boat are walled so their inside
  stays open, and the most for one model is 90 brushes.
- The button now also works on static props and on models the level script spawns, not only on
  entities placed in the map.
- Page revision: map page 211.

## 1.0.324 (December 2026)

- Version 1.0.324. **Draw brush** has a new shape, **freehand shape**, under box in the list: click
  the corners of any outline, or trace it with the button held (a corner is made where the line
  turns; Shift, Ctrl or Alt make one by hand), close it, then set its depth. Outlines with inward
  corners are made of several brushes.
- Page revision: map page 212.

## 1.0.325 (December 2026)

- Version 1.0.325. **Make material clips**: a brush made for a thin or slanted part (the 15cm
  cannon's side plates) no longer ends in a long triangle sticking out past the model; corners
  that stand out from the shape are trimmed back. A small notch is no longer folded into the big
  brush beside it, so repeated parts (the four legs of the 88mm flak base) come out the same.
- Draw brush: the shape "cylinder / prism (n sides)" is now called "polygon prism / cylinder (n sides)".
- Page revision: map page 213.

## 1.0.326 (December 2026)

- Version 1.0.326. **Make material clips**: a part whose material cannot be told from its shader or name (for example miscobj/radar.tik) now gets metalclip instead of the plain clip, so every brush has a material.
- Page revision: map page 214.

## 1.0.327 (December 2026)

- Version 1.0.327. **Make material clips**: a part with an opening in it (the windows in the 15cm
  cannon's front, the gap in the 88mm flak's shield) is now cut into several brushes around the
  opening instead of one brush that walls it off. Round holes (a wheel's hub) are left as they were.
- Glass panes (vehicle side windows) are kept apart from the body, so each pane is a brush of its
  own that can be made into glass, and a pane is no longer swallowed by the metal round it.
- Sandbags now get dirtclip instead of sandclip.
- Page revision: map page 215.

## 1.0.328 (December 2026)

- Version 1.0.328. **Make material clips** has two drop-downs beside each button (Editor and Modify
  share them). **Accuracy**: 100% down to 0%. 90% is what the button always made (up to 90 brushes);
  95% allows several hundred; 100% makes a thin brush for every triangle of the mesh, nothing joined
  and no limit (a vehicle can give thousands); lower values give fewer, bigger brushes, and 0% is one
  box round the whole model. **Material**: "auto metal" (the surface's own material, metal when it says
  nothing, glass for window panes, dirt for sandbags), "all metal", plain "clip", or any one material
  (glass, dirt, snow, sand, wood, stone and the rest) for every brush.
- Openings are kept open: a window or gap is looked for in a part before anything is wrapped, big
  windows count before a part's outline, and a chunky part's corners are no longer mistaken for
  openings (the 15cm cannon's upper sides). Each window pane's room is cut out of the body round it,
  and a brush joined from others is never allowed to fill a window or opening; when there are too
  many brushes the smallest piece is left out instead.
- Page revision: map page 216.

## 1.0.329 (December 2026)

- Version 1.0.329. **Select all brushes** for a brush entity such as a script_object: a button next to
  "All brushes of this entity" in a brush's info card, a button on the entity's own info card
  (also reachable from the Find list), and **Ctrl+click** on the entity in the view. Every brush,
  patch and terrain block of the entity is selected so they can be moved, copied or moved into
  another entity together. Shift on the button adds to the selection. The Select tool's grey help
  mentions the Ctrl+click.
- Page revision: map page 217.

## 1.0.330 (December 2026)

- Version 1.0.330. **Make material clips** follows the mesh more closely, and keeps doing so at lower
  accuracy (the openings and sheet cutting now work from 30% up; they were only on from 60%).
  - A tilted plate with a gap (the Flak 88 gun shield) is cut along the model's own level and
    vertical directions, so the gap comes out wide open and the brushes line up with the mesh
    instead of leaving a sliver across it. A gap open at one edge now counts on a tilted plate too.
  - A hollow part (a gun shield, a truck body) is looked at wall by wall: a window in one wall is cut
    out of that wall, not through the whole depth of the part, which had left weird jagged brushes
    in the 15cm cannon's upper back corners. The thin rim of a plate joins the plate, so a plate and
    its rim are one slab, not a slab and slivers.
  - A window's liner (four thin walls round the hole) is no longer wrapped over the window: seen end
    on, it is a ring with a hole, and the hole stays open.
- Page revision: map page 218.

## 1.0.331 (December 2026)

- Version 1.0.331. **Make material clips** covers the whole model at every accuracy.
  - No part of the model is left out any more to stay within the brush count. When there are too
    many brushes, the joining that fills the least of the model's openings is made instead, so a
    big curved part such as the radar station's dish stays fully covered from 95% down to 0% (it
    had large uncovered areas from 80% down).
  - An "opening" that another part of the model already fills (a deck laid inside its frame) no
    longer counts as one, so it no longer stops brushes from joining.
  - At a low accuracy only the bigger openings are kept open.
  - A part cut round its openings keeps all of its surface: the thin bits along an opening's edge
    go to the brush beside them, so no sliver of the mesh is left without a brush (the tiny gaps
    in the radar dish and on the 15cm cannon's front corners). The cuts are put on the part's own
    edges where one is near, and a window liner's thin walls stay with the strip they belong to.
  - Small pieces cut from a big part are no longer dropped as "bolts", and a piece is only taken
    as buried in a bigger brush when it stands out of it by less than half a unit.
  - A brush whose planes would not close no longer falls back to a box turned with the part, which
    could stand several units out past the mesh (a plate at the 20mm flak's upper back, which at
    95% filled the air behind the handwheels); a slightly simpler set of planes that still closes
    round the part, or the smaller of the two boxes round it, is used instead.
  - The room kept clear round a window pane is squared to the pane's own sides. A pane made of two
    triangles turned it toward the diagonal, and the window's frame was cut away with it (the jeep's
    windshield frame had no brush along its top and sides).
  - A window liner's thin walls get their thickness on the side away from the window, and a stub
    of the liner wall meeting them at a corner no longer pulls a wall's brush into the window, so a
    lined window is no longer narrowed by its liner's brushes (the 15cm cannon's two front windows
    now come out the same size, 14.4 by 16 units, as in the model).
- Page revision: map page 220.

## 1.0.332 (December 2026)

- Version 1.0.332. Map Editor fixes for brush entities made with **New** and **Move into**.
  - **Delete** on a brush entity that holds nothing but its origin brush (a `script_object` box
    made with New) now takes it from the view at once. Before, it was only flagged DEL in Modify:
    the box stayed drawn and could be clicked and deleted again and again until the map was saved
    and rebuilt. Deleting it again now says it is already deleted.
  - **Move into** starts its list on the entity that can't give its brushes away: with a few of
    one entity's brushes and another entity's only brush (an origin brush) selected, the brushes
    now go into the origin brush's entity, whatever was selected first. Before, the list started
    on the entity selected first, which would have emptied the other one and stopped with "would
    have no brushes left". The list names each entity with its targetname, a pick in it stays
    while the same brushes are selected, and that message now says which entity to pick.
  - Saving drops the Map Editor's heading line ("// entity N (Map Editor: ...)") together with a
    deleted entity's block, so no stray heading is left in the .map.
- Page revision: map page 221.

## 1.0.333 (December 2026)

- Version 1.0.333. Modify's **Copy** (and Alt+C) now takes entities the level script spawns.
  - Select one the viewer placed from the script (an actor such as `$naxos_radar_soldier_1`, a
    `script_model`, a trigger) and Copy it: the copy follows the mouse like any other and, once
    put down, is a new entity of the map, listed in Modify exactly as if its classname and model
    had been picked and placed with Add. It is saved into the .map or .bsp like one.
  - The copy keeps the keys the script gives the entity where it spawns it (classname, model,
    angles, scale, setsize, spawnflags and the like), without its targetname or target. What the
    script's threads do to it later (a weapon, health, behaviour) isn't part of the copy.
  - The script's own entity is left as it is. Move, Trim origin and Delete still can't take one.
  - A script entity whose place the viewer couldn't work out isn't drawn, so it can't be copied.
- Page revision: map page 222.

## 1.0.334 (December 2026)

- Version 1.0.334. Building a map page now shows progress while its models load, the slowest
  step on a large map with its level script (about 20 seconds for m3l1b), which used to print
  nothing until it was done.
  - A line first says how many different models will load for how many entities, then every
    couple of seconds how many are done, the percentage, and which model is loading next.
  - Once a quarter of them are done, the line also gives about how many seconds are left. (The
    first few, usually characters, take far longer than the props after them, so an earlier
    guess would be far too long.)

## 1.0.335 (December 2026)

- Version 1.0.335. Compile prints "Compile: compiling has begun (bsp + vis + light) ..." as soon as
  the work starts. Getting the compiler's files ready comes before the first "---- bsp ----" line
  and used to print nothing for a while.

## 1.0.336 (December 2026)

- Version 1.0.336. The program file `bin/mohaa_launcher.py` (3.1 MB, too big for GitHub to show)
  is now two files, each under GitHub's 2 MiB limit for showing a file:
  - `bin/mohaa_model_launcher.py`: the Model Viewer and Animation Editor, and everything both
    programs share (settings, logging, pak files, textures, `.bsp` reading, entity definitions,
    the launcher window and the updater). It runs every job, as `mohaa_launcher.py` did.
  - `bin/mohaa_map_launcher.py`: the Map Viewer and Map Editor, the map page and its builder, map
    actors and effects, and the compiler steps. It imports the other file; the other file loads it
    only when a map job starts. The theme's colours and fonts change while the program runs, so the
    map file reads them from the other file every time instead of keeping a copy.
  - `bin/mohaa_launcher.py` stays as a few lines that pass their arguments on to
    `mohaa_model_launcher.py`. Every earlier version's updater checks for it before updating and
    restarts the program through it, so an update from 1.0.335 or older works as before.
  - The launchers start `mohaa_map_launcher.py` for the Map Viewer and `mohaa_model_launcher.py` for
    the Model Viewer. Nothing else changes: the built map and model pages are byte for byte the same.
- Tests: the harness reaches each part in the file it now lives in, and a new check fails any text
  file of the project over 1.8 MiB, so none grows past what GitHub shows again.

## 1.0.337 (December 2026)

- Version 1.0.337. The Map Viewer's Show panel gives its last two buttons without a key their own:
  **Alt+O** shows or hides **Origin** (the `common/origin` brushes, the pivot of doors and movers)
  and **Alt+P** shows or hides **Point ents** (player starts, script origins, `info_*` ...). Both
  are listed in the viewer's keyboard shortcuts (H) and on the buttons themselves.

## 1.0.338 (December 2026)

- Version 1.0.338. Modify and the Map Editor:
  - **Add, Move and Copy** draw the entity under the cursor as its model (lit by the map's light
    grid there, inside a thin white outline of its box) instead of a big see-through box, so it is
    easy to see where it will stand. An entity without a model, or one whose model is still
    loading, still follows as a box. A group being moved or copied shows every model. Move carries
    the model: only its box outline stays where it was; Copy leaves the original in place.
  - **Trim origin** says what it does, as Edit map's Trim does for brushes: each press prints
    "Trim origin: move x y z so far", and once the presses stop, "Trim origin: moved x y z: <entity>
    is now at ( x y z )" (or how many entities moved), in the status line and the Output console.
  - **Move's Trim** no longer turns on with an entity in the selection along with brushes. It says,
    in the status line, that Trim only works with just brushes, patches or terrain blocks selected,
    and that Modify's Trim origin (Alt+T) moves entities. The keys stay the camera's.
  - **Tool cursors**: every Map Editor tool but Select shows a crosshair with its button's picture
    at the lower right (Draw brush, Resize, Move, Clip, Texture, Terrain), so the cursor tells which
    tool is on. With Edit map off the view's cursor is the ordinary arrow again (it used to stay a
    crosshair when the editor was turned off with a tool other than Select on).

## 1.0.339 (December 2026)

- Version 1.0.339. Map Editor:
  - **Clip → Cut intersects** (beside the *2 points* button, on with 2 or more brushes selected)
    cuts the selected brushes apart where they overlap, in one Undo. Each overlapping pair is cut
    by one plane, so both stay one convex brush and meet where the cut runs. The plane is the one
    that keeps the pair's outside exactly as it was: a brush poking into another is cut back to the
    other's face (the other is left as it was), and two boxes overlapping at a corner along two
    axes are both cut on a slant across the overlap, each becoming a seven-sided brush. Where no
    single plane can keep the outside (a corner overlapping on all three axes, a beam pushed right
    through a box), the smaller brush is split into the pieces of it outside the other, as
    MOHRadiant's CSG Subtract does, and the message says how many it became. A brush wholly inside
    another, brushes that only touch, patches and terrain blocks are left alone.
  - The tool cursors' pictures are drawn in a dimmer grey and the crosshair brighter and a little
    bolder, so the crosshair stands out.

## 1.0.340 (December 2026)

- Version 1.0.340. Map Editor, Clip:
  - Clip no longer refuses cuts through brushes whose faces meet at very shallow creases, such as
    the brushes Make material clips builds ("the cut misses the brush: move a point" for a cut that
    plainly crossed it). The check that a brush's faces close into a solid works out each face's
    polygon with the view's 0.01-unit leeway; along a crease of a few degrees that leeway let a face
    run a little past the crease, enough for a sound half to look open. A brush that fails it is now
    worked out again exactly before it is refused. Every editor tool that checks a brush (Clip, Cut
    intersects, Split, Resize...) gains from it.
  - **Alt+click** makes a whole cut in one click, through the point clicked and right through the
    brush, shown while Alt is held: **Alt** on the world's x, y or z plane that looks most upright on
    the screen (a vertical slice as you see it), **Alt+Shift** the flattest one (a level slice),
    **Ctrl+Alt** exactly along the line of sight, upright on the screen (**Ctrl+Alt+Shift** flat).
    With no brush selected, the brush clicked is selected and cut.

## 1.0.341 (December 2026)

- Version 1.0.341. Map Editor, Clip:
  - **Cut intersects** follows the order the brushes were selected in. The brush selected first
    keeps its shape and cuts through the others: each brush selected after it loses the part
    inside it. A big brush selected first cuts back a small one poking into it; a small brush
    selected first cuts a notch out of a big one. A brush that can't keep its new shape as one
    brush becomes the few pieces of it outside (the biggest taken off first); one wholly inside
    is deleted, unless it is the last brush of a brush entity. With three or more, each is cut by
    every brush selected before it. The brushes that cut stay first in the selection. This
    replaces 1.0.339's cut of each pair by one shared plane.
  - Clip's help keeps its Ctrl+click, Alt+click and Cut intersects lines after the first point
    of a cut is placed (they used to disappear).

## 1.0.342 (December 2026)

- Version 1.0.342. Map Editor: with Grid off, the grid size no longer snaps anything. A copy being
  placed, a brush dragged with the Select tool, a brush being drawn and the editor's other
  placing all went in steps of the grid size even with Grid off (only Move and Resize kept to
  whole units). The New brush and New patch buttons put the new one on an 8-unit
  step with Grid off; they now use whole units too. Now everything goes in whole units until Grid is turned on (+), and only then
  snaps to its size. A traced Draw brush outline is still straightened where it wobbles less
  than 8 units off a side.

## 1.0.343 (December 2026)

- Version 1.0.343. Map Editor and Modify:
  - **Turning brushes keeps their textures** (Alt+Q, Yaw, Turn, Rotate, Axes, and a copy turned
    with Alt+Q). A turned face used to keep its old shift, rotate and scale, which MOHAA lays along
    the world axes the face points along, so a door face turned 90 degrees showed another part of
    its picture. With texture lock on, each face's shift, rotate and scale (or brush-primitive
    matrix) are now worked out again so every point shows what it showed before: exactly for any
    turn about the face's own line, as near as the format allows for a slant.
  - **Modify's Add, Move and Copy** take the Map Editor's Move keys: hold **Shift** to go straight
    up and down, hold **Ctrl** to lift off the face along its normal (what Shift did before), and
    with Move, **Alt+click** puts a copy down and leaves the original. The help under Modify's
    buttons is grey and lists these keys (and Make path's and Trim origin's) while they are on.
  - Modify's buttons run Edit parameters, Trim origin, Turn, Yaw; then Make path, Eye view, Fly to,
    Spawnflags; then Move, Copy, Undo, Redo, Delete.
  - **Editor Move**: **Ctrl+drag** moves a brush or patch along the normal of the face pressed on.
  - **Resize**: **Ctrl+Shift** on a corner makes every edge meeting it longer or shorter alike; on
    an edge, makes the edge longer or shorter at both ends; on a face, grows or shrinks the whole
    face as before. **Ctrl+Alt+click** removes a corner (cut off flat) or an edge (its corners join
    at its middle). The hover outline shows what each would take (red for removing).
  - Move's and Resize's help says "Whole units" with Grid off instead of "Grid 1".

## 1.0.344 (December 2026)

- Version 1.0.344. Map Editor, Resize: what the mouse is over shows more plainly.
  - A corner it would take (or both corners of an edge) has its white cross turned green, or red
    when Ctrl+Alt would remove it. Only the green lines showed before, under the white crosses.
  - The face it would pull (or grow and shrink with Ctrl+Shift) is filled green instead of the
    selection's red, as well as outlined.

## 1.0.345 (December 2026)

- Version 1.0.345. The help under the Editor's tools and Modify's buttons (and Trim's and Match dimensions') shows
  each bullet's keys or button in the accent colour, green in the dark theme: "• Ctrl+Shift+click:"
  stands out and what it does follows in grey. Trim's key lines are bullets too. The Editor's
  notes name Compile..., Save as .map and Save as .bsp in the same colour.

## 1.0.346 (December 2026)

- Version 1.0.346. Map Viewer, leak trail: a map with a whole side left open now says so.
  - When the void is in a straight line below, above or beside a long stretch of the trail inside
    the map (1024 units or more), the missing part is a floor, sky or outer wall, not a crack.
    Open space under terrain with no caulk floor beneath it is the usual case: terrain doesn't
    seal. The view tags it "no floor under this area, close the whole area" and draws a dashed
    outline round the part the trail runs along, instead of marking one spot to fix.
  - Its card gives how much of the trail sees the void that way, the area, where the floor (or
    sky or wall) would be, and the fix: close the whole area with structural caulk (or sky), and
    overlap the outer walls rather than stop short of them or pass below them, which leaves a
    thin gap all along where they meet.
  - Small gaps are reported as before ("3-unit gap" and the brushes either side).

## 1.0.347 (December 2026)

- Version 1.0.347. Map Editor, Trim: a selected wire or pipe patch can be stretched again.
  - The Trim button in Move and Resize was greyed out unless a brush was selected, so with
    only a patch (such as `general_industrial/ge_wires_para`) selected it couldn't be turned on,
    although Trim knows how to make a patch longer, shorter, wider or narrower. It now turns on
    for whatever it works on: brushes and patches in Resize, and terrain blocks too in Move.
    Match dimensions still needs a brush.

## 1.0.348 (December 2026)

- Version 1.0.348. Map Viewer and Map Editor: two everyday annoyances.
  - **Status line**: a note ("Brush moved -16 -2 0", Trim's steps, a warning) has its own place
    beside what is under the mouse instead of taking that place for a moment, so the cursor's
    brush, texture and coordinates stay in sight during Trim, Move and the rest.
  - **Edit parameters** left open follows the selection: select another entity (in the view, the
    list, or one just placed) and the box keeps what was typed for the one it showed and shows
    the new one, leaving the keyboard with the 3D view. While its text has a mistake it stays on
    that entity and says what is wrong.

## 1.0.349 (December 2026)

- Version 1.0.349. Map Viewer and Map Editor: five fixes.
  - **Copy, then Yaw (Alt+R)**: turning a copy before it is put down no longer looks like the
    original turning too. A copy that hasn't been put down yet is only drawn under the cursor,
    not also on top of the original. One without a model (a path node, a player start) shows
    its facing arrow there, so the turn can be seen.
  - **Compile...**: clicking it several times opened the Compile window again after each close.
    The button now greys out ("Compile window open...") from the click until the window has
    closed, and the launcher takes one request at a time. Compile or F9 during a Recompute vis
    no longer stops the vis.
  - **Esc stops what is still working**:
    - The AI paths being worked out stop first, as before, now also with Alt still held after
      Alt+I or Alt+Shift+I.
    - A Recompute vis stops at once (it writes nothing beside the map).
    - A compile asks first, and pressing Esc again while it asks doesn't stack more questions.
    - On the page, Esc first lets go of whatever else it is for (placing, a card, the
      selection), then stops the vis or compile.
    - In the launcher's window and its Output pane, Esc stops them too. Shift+Esc still works.
  - **Edit map on**: the Editor and Modify sections now sit under Selection and Simulate, so
    those two stay at the top of the panel instead of being pushed out of sight. Simulate also
    stays for a door, ladder, script_object or turret whose brushes a click selects.
  - **Saved .map files**: a .map saved from a decompiled .bsp (Save as .map, Compile, Save .map)
    no longer starts with the decompiler's marker line, so a later decompile and Clear built
    maps treat it as your own and never replace or remove it.

## 1.0.350 (December 2026)

- Version 1.0.350. Map Editor and Modify: one set of held keys for moving and placing.
  - The Editor's **Move**, the Editor's **Copy** (Alt+C) and Modify's **Add**, **Move** and
    **Copy** now take the same keys, read as they go down and up during the drag or the
    placing. Each change carries on from where the thing is, so it never jumps:
    - **Shift**: straight up and down; X and Y stay.
    - **Ctrl**: along the normal of the face under the mouse, out from it or in.
    - **Alt**: across only, keeping its height and passing over the surfaces.
    - **Ctrl+Shift**: across along one axis only, X or Y.
    - **Ctrl+Alt**: stack it back over where it started, up or down. Near a whole number of its
      own heights it snaps there, so it sits flush on top or underneath. (Add has nothing to
      stack on: there it goes up and down.)
  - Modify gains Alt, Ctrl+Shift and Ctrl+Alt; the Editor's Move gains Ctrl+Shift and Ctrl+Alt,
    and its keys now work when pressed in the middle of a drag.
  - The Editor's Copy had Ctrl for the same height and Shift for the face's normal. Those two
    now match Move: Alt keeps the height and Ctrl goes along the normal. Ctrl+Alt still stacks.
  - Alt+drag in the Editor's Move and Alt+click in Modify's Move no longer make a copy:
    Copy (Alt+C) does that.
  - The help under both panels lists the keys in the same words.

## 1.0.351 (December 2026)

- Version 1.0.351. Map Viewer camera: **U** takes only the tilt (roll, from Q and E) off the view
  and keeps where it looks up or down. **Alt+U** levels the view completely, as U did before.

## 1.0.352 (December 2026)

- Version 1.0.352. README reworked.
  - The table of contents is a plain list of links within the page, so its links (and the
    "Install it" and "Getting Started" links) work in every view of the README, not only on the
    repository's front page. Every heading is now unique, so no link needs a numbered anchor.
  - The requirements are a table: what, what it's for, and whether it's required.
    `docs/requirements.txt` is now described as the same list for installing by hand.
  - The feature lists of both viewers, Edit animations and Edit map are tables, with a Key column
    where keys matter and the keys shown as key caps.

## 1.0.353 (December 2026)

- Version 1.0.353. Moving and placing: **Alt+Shift** moves across only, at the height where it
  started, in the Editor's Move and Copy and Modify's Move and Copy (Add has no original, so
  there it works as Alt). **Alt** now reads "across only, keeping its current height". Alt+Shift
  used to count as Shift.

## 1.0.354 (December 2026)

- Version 1.0.354. Map Viewer exploders: an `$exploderfire` (such as m6l3a's
  `emitters/adamspark.tik` sparks) is quiet until its exploder goes off, as in game, where
  global/exploder.scr gives it `fx/dummy.tik` as the level starts. Its emitters used to run
  all the time.
  - **Run exploder** plays its model's `start` animation for 3 seconds, as global/model.scr
    does, unless **Emitters off** is on.
  - Simulate's **Play** plays it the same way, and it goes quiet again 3 seconds later.
- Map Viewer emitters: mesh particles (sparks, splinters) are drawn as thin streaks along the
  way they fly, as the Model Viewer draws them. They were fat bars lying across their path:
  the picture's long side ran sideways, and the width grew with the stretched length.

## 1.0.355 (December 2026)

- Version 1.0.355. Map Viewer:
  - **Rebuild** (the map details) and the file tree's **Rebuild in viewer** ask first when the
    open map has unsaved changes, as Esc does: Save as .bsp, Save as .map, Discard changes or
    Cancel. They used to close the map and lose them.
  - A save chosen in that question that can't be made (a .bsp with brush changes, say) now
    drops what was waiting: the map stays open, and the next Esc closes it instead of opening
    the other map or rebuilding.
  - The Editor's **Compile...** keeps its name while it is greyed out (its window open), so it
    stays on the line with New map and Recompute vis.
  - **Same kind** (and Alt+click) on an entity with a model of its own, such as a level
    script's `script_model`, selects the ones with the same model, not every entity of that
    class.
- Edit map: a **Merge** button beside Split. It makes the selected brushes one brush where
  together they fill one shape with no dent or gap (boxes side by side, a brush inside another
  or poking out flush).
  - When they can't all be one, those that can are merged, so as few brushes as possible are
    left; brushes that together make an L or a cross stay as they are.
  - Faces keep their textures. Only brushes of one entity with the same contents (solid,
    detail, clip, water...) are merged. One Undo.
  - It is greyed out until 2 or more brushes are selected and two of them touch or overlap.
  - The row now always reads "brush", so Merge fits beside Split.

## 1.0.356 (December 2026)

- Version 1.0.356. Map Viewer: **Brush errors**, a button in SHOW beside AI errors (on until
  turned off), tags each brush that is in the map more than once, as AI errors tags path nodes.
  - A brush counts when another of the same entity has its very corners (the world's
    func_groups count as the world). Red, **duplicate**: the copies' textures and contents are
    the same too. Amber, **same shape**: they differ.
  - The copies hide each other, and a doubled clip stays solid whichever copy is changed.
  - A tag shows near the camera, where one of the brushes is drawn. The button's tooltip and
    click count them for the whole map.
  - A duplicate brush's info card names its copies, each a link that selects it. **Select
    every extra copy** selects every exact copy of a world brush but the first of each, for
    Delete.
- Compile: a static prop's collision brush that the map holds retextured (the very same
  corners, other textures) is kept, and the prop's own brush from the paks isn't added on top
  of it. A helmet's metal clip can so be made one that stops bullets but lets players and
  actors walk through. Unchanged copies are still taken out and added fresh. A deleted
  collision brush still comes back, as with EA's compiler.

## 1.0.357 (December 2026)

- Version 1.0.357. Edit map: **Surface flags**, under Surface content, with brushes selected.
  - A **material** list: paper, wood, metal, rock and the rest, what bullets, footsteps and
    grenades sound and look like on the brush. *as the texture says* names the texture's own
    (rock when it has none). It goes on every face, as the compiler gives the whole brush
    the material of all its faces.
  - Ticks for **no marks**, **slick** and **no fall damage**, on the faces selected with the
    Texture tool, else every face. A flag the texture already gives shows ticked and greyed:
    a face's number adds to the texture's and can't take it away.
  - A texture that has a material of its own and a second one on the faces is warned about:
    the brush then matches none of the game's sounds.
  - A line under it says what the brush stops in the game and its material. When the faces'
    contents number makes it stop more than its texture does (a decompiled clip retextured
    still carries solid and playerclip), a note says so and how to take it off.
  - One Undo. A new texture still drops the flags the old one gave, so set them after it.
- Map Viewer: a brush's info card has an **In the game** section: what the brush stops
  (players, actors, bullets, vehicles), its material, contents and surface flags, as the
  built-in Compile makes them from its textures and face numbers.
- So stock `common/weapon` (stops bullets only) with the metal flag makes a walk-through clip
  that still rings like metal, with no extra shader: a helmet's clip retextured to it, with
  Surface content *as the texture says*, then *detail translucent*, and the metal material,
  compiles to weaponclip, detail and translucent with metal on every side, in place of the
  prop's own clip.

## 1.0.358 (December 2026)

- Version 1.0.358. Map Viewer, level script entities (Script ents): a thread's spawns are
  shown only when something that runs starts it. That is the script's start (and a label it
  runs on into when there's no `end` between them), a `thread`, `waitthread`, `exec`, `goto`
  or `setthread` in a thread that runs, a key of the map's own entities (a trigger's
  `setthread`), or a global script calling back into the level script (`level.script::alarmer`,
  `level.script::("flagthread" + n)`). A thread whose only call is commented out (`//` or
  `/* */`), or is called only from threads that never run, no longer shows what it spawns:
  m3l1a's extra Higgins hulls once `thread mg42_spawn_solid_ground` is commented out, and in
  the retail maps a few leftovers (m5l1a no longer shows m5l1b's tank and soldiers, which only
  m5l1b runs). A thread's parameters still come from its calls, as before.
- Labels and names that start with digits (`88mm_weapon_dead:`, `thread 88mm_weapon_dead`)
  are read as the game's script reader reads them, as one name. Before, such a label's lines
  were taken for part of the label above it.
- AI routes, Surface content and a brush's In the game: a texture whose only see-through
  surfaceparm is `alphashadow` (common/sunblock, some window and grate textures) leaves the
  brush solid, as the compiler makes it (EA's training.bsp has its sunblock brushes solid).
  Before, the AI routes of a `.map` let actors walk through such brushes.
- Show: **New brushes** has a key, `Alt+B`, and **New entities** `Alt+N` (`Ctrl+B` is Script
  trigs, and a browser keeps `Ctrl+N` for a new window).
- Show's buttons are packed into fewer lines: World to Lights (`Alt+1` to `Alt+0`) where they
  were, All and None still last, Script ents beside Script trigs, New brushes beside New
  entities, AI routes and AI errors before All.

## 1.0.359 (December 2026)

- Version 1.0.359. Edit map: a face given a new texture takes what it stops and what it is
  from the new texture. The contents number written on the face keeps only *detail* and
  *structural*; the rest (solid, the clips, water...) goes, as the old texture's surface
  flags already did. A decompiled map writes the old texture's compiled contents on every
  face, so a helmet's metalclip made `common/weapon` used to keep blocking players and actors
  until Surface content was set again.
- An invisible clip given another invisible clip with no material of its own (`metalclip` to
  `common/weapon`) keeps its material and *no marks*, so it still sounds the same when shot.
- The page knows every stock `common/` shader's surfaceparms from the build, so a common
  texture the map doesn't use yet is worked out right at once, before its picture comes from
  the paks.
- So a static prop's clip that should stop bullets only: select it, **Texture** tool,
  `common/weapon`, **Apply**, then **Compile**. Its faces become `134217728 32800` (detail;
  metal and no marks), it compiles to weaponclip and detail with metal on every side, and the
  compile keeps it in place of the prop's own clip.

## 1.0.360 (December 2026)

- Version 1.0.360. Brush errors: a brush with the very corners of another but not the same
  look (amber, *same shape*) now says how it differs. Its tag says on how many faces its
  texture is another ("same shape: brushes 4, 5 (other texture on 1 face)", "other texture
  on every face"), or "same textures, other contents or flags" when only the face numbers
  differ, as with most decompiled copies. Each is measured against the group's first exact
  copy, or against its first brush when nothing in the group is copied exactly. A group can
  hold both: "duplicate: brushes 0, 1 · same shape: 2 (other texture on every face), 3 (other
  texture on 1 face)".
- The info card names each of those faces and what differs: "brush 5 differs on face 3
  (X there, Y here)". Faces that differ the same way are listed together, and a texture,
  contents and surface flags are each named. Each face number is a link that selects that face
  of this brush (with Edit map on, alone in the Texture tool, ready for a new texture).
- Brushes whose faces are cut another way (as many corners, other faces) say so.
- Which brushes are grouped, and which count as exact copies, is unchanged.
- Tests: on Windows the harness keeps Node.js's folder on the PATH it sets up (as it keeps
  Git's), so the JavaScript tests run there when Node.js is installed instead of skipping.

## 1.0.361 (December 2026)

- Version 1.0.361. Modify takes a `.bsp`'s static props with Edit map off too. Before, a
  static prop got a Modify row only with Edit map on, so Alt+E (Edit parameters) on one said
  "Select an entity in Modify first"; once it had been changed with Edit map on, its row
  stayed and Alt+E worked with Edit map off after all. Move, Trim origin, Yaw, Edit
  parameters, Copy and Delete now work on them either way. Save as .bsp still writes only
  their place, turn and scale, and says so for anything else. Brush entities still need Edit
  map on: their brushes are the editor's.
- **Edit parameters** on an entity's info card (**N**), on its `.map source` line before Copy
  and Open: it selects the entity and opens Modify's box on it (again closes it). Greyed, with
  the reason in its tooltip, on one Modify can't take (a brush entity with Edit map off).
- Modify's Alt keys (Alt+M Move, Alt+T Trim origin, Alt+R Yaw, Alt+E Edit parameters, Alt+S
  Spawnflags) say why they can't take a map entity selected in the view, such as a brush
  entity with Edit map off. Before, they acted on whatever row Modify had selected last,
  which could be another entity.

## 1.0.362 (December 2026)

- Version 1.0.362. An entity's info card (**N**) and the Selection panel follow Modify's
  changes as they are made. A targetname typed in Edit parameters, a trimmed origin, a new
  yaw, an Undo or a Redo shows on them a moment later (title, **Changed in Modify (not saved
  yet)**, the script lines), with the box still open and the keyboard still in it. Before,
  they showed the change only once the entity was selected again. The card stays scrolled
  where it was.

## 1.0.363 (December 2026)

- Version 1.0.363. Fixed the map page stopping with "This page is having a problem. Error
  code: Out of Memory" after a long editing session on a big map. Every brush, patch, terrain
  or texture change is kept for Undo as the piece of map text it replaced, and the browser
  kept that piece as a view into the whole text it was cut from, so each change held on to a
  full copy of the map: about 7 MB each on a 7 MB map, and the 4 GB a page may use was gone
  after some 580 changes. Modify's rows did the same with their keys and values. Both now keep
  strings of their own, and the memory in use stays level however many changes are made.
- If the 3D view's process ever ends (out of memory, a crash, a graphics driver fault), the
  program says so in the Output pane and opens the view again by itself, with the unsaved
  Modify and Edit map work offered back. After two such stops in five minutes it leaves the
  view closed until you open it.
- The recovery file holds up to 64 MB and 500,000 geometry changes (before, 8 MB and 20,000).
  Work past a limit keeps the last copy, with a warning to save as `.map`; before, the copy
  just stopped being updated, and past 20,000 changes its geometry was dropped.
- While changes are made one after another, the recovery file is written at least every 4
  seconds (before, only after a pause), and a change made right after an Undo always reaches it.
- Closing the map while it still asks whether to restore the entities no longer replaces the
  recovery file with one that holds only the geometry.
- While the page asks about restoring unsaved work, keys and clicks reach only the question.
  Before, Delete still deleted the selected brush behind it, and the restored changes were then
  put in the wrong place in the map's text.
- The map page warns when its memory use passes 60% of what the browser allows.

## 1.0.364 (December 2026)

- Version 1.0.364. **Save your map**: a window with **Save as .map** and **Later** comes up by
  itself when unsaved Modify or Edit map work could be lost:
  - when the 3D view uses 60% of the memory the browser allows it, and again at every further
    10% (before, only a line that went away after a few seconds);
  - once your work has been restored after the view stopped or the program was closed;
  - when the recovery copy can't be kept (too big, or the disk can't take it);
  - again, saying why, when a save chosen in it couldn't be made, such as under a name that is
    already taken.
  Save as .map writes a new file, as Modify's button does: the map you opened stays as it is.
- The program measures the memory of the view's process itself, every 15 seconds. The browser's
  own figure, used before, can be many minutes old.

## 1.0.365 (December 2026)

- Version 1.0.365. When memory runs out, **Save your map** lists what to do: save as a `.map`,
  open the `.map` just saved (**File > Open File...**, Ctrl+Shift+O), and carry on there with
  fresh memory. It says what **Later** does, that the map you opened stays as it is, and that
  only Undo starts afresh. Once saved, the status line and the Output pane name the file to open.
- With nothing unsaved, a window says to open your latest `.map` again to free the memory.
- A map opened after one that had filled the memory is no longer told that memory is running
  out: the program waits for two readings in a row, as the last map's memory takes a few
  seconds to be let go.

## 1.0.366 (December 2026)

- Version 1.0.366. **Opening the map that is already open** builds it again, as **Rebuild** does, and
  asks about unsaved changes first. Before, after compiling a map and choosing Not now, opening
  it again only said "Loaded existing" and nothing changed. A map file on disk that has changed
  since its page was built is now built again when it is opened, whatever changed it.
- **Rebuild** also asks when your changes were compiled or saved into another file, which the map
  you opened doesn't have: open that file, build without them, or Cancel. Before, they went from
  the view without a word.
- **Brush errors** also tags places where faces of two or more brushes lie on the same plane, one over
  the other, so their textures flicker in the game. The info card names the faces, links to the
  brushes and says how to end it. Places nobody can see, faces that aren't drawn and textures made
  to lie on others are left out.
- **mirror x / y / z** flips several selected brushes together about the middle of the selection, not
  each about its own. Patches, whole brush entities (with their origins) and the point entities
  selected with them go too, in one Undo step, and textures stay in place with texture lock on.
- **Modify** has **mirror x / y / z** under angles, for entities, or for brushes and entities together.
- **Copy** in Modify: turning the copies (Yaw, or typed angles) while they follow the mouse no longer
  leaves a second copy on top of the originals after Undo or Esc.
- **Texture**: quick clicks on Fit, turn, flip, x2, /2, shift and Natural show at once and are made as
  one change, one Undo step, when you stop. On a big map each click took about half a second.
- **Resize** with Grid off lands exactly on the brush beside the face, corner, edge or patch point you
  pull, slanted walls included, and shows which one it is flush with. The steps get finer as you
  move closer (1, 1/2, 1/4, 1/8 of a unit). With Grid on nothing changes.
- Leaving the **Texture** tool turns off its **Rotate** and **Slide** buttons.

## 1.0.367 (December 2026)

- Version 1.0.367. **The compiler on 32-bit Windows.** There is now a 32-bit Windows build of the
  built-in compiler, `bin/ommap/windows-x86/ommap.exe`, beside the 64-bit one. Before, 32-bit Windows
  had no compiler it could run.
- **Compile** asks Windows whether it is 64-bit or 32-bit and uses that build: 64-bit Windows the
  64-bit one, 32-bit Windows the 32-bit one, Windows on ARM its own when there is one, then the
  64-bit one (Windows 11) or the 32-bit one. Windows itself is asked, so a 32-bit Python on 64-bit
  Windows still gets the 64-bit compiler. Only this is read, and nothing leaves the computer.
- Each compile's log starts with the build it uses, e.g. `(compiler: 64-bit Windows build)`, and says
  so when this system's own build is missing and another is used.
- Both Windows builds compile a map alike: from the same `.bsp`, vis and light give the same bytes,
  and the bsp step's lumps all match except the lightmap coordinates of a few hundred vertices
  that ommap leaves unset, which already vary from one run to the next with either build. The
  64-bit compiler itself is unchanged.
- `tools/build_ommap.py --target windows-x86` builds the 32-bit one (with SSE2 maths, as the 64-bit
  builds use); `--target all` builds it too.

## 1.0.368 (December 2026)

- Version 1.0.368. **Brush errors** tags only faces on one plane that can be seen to flicker. It no
  longer tags a crate's inner boards, level with its lid and bottom, when the crate's own slats
  lie over and under them (most of m3l1b's tags were these func_crates), faces with a solid world
  brush less than 2 units in front of them (a crate's bottom just over the floor), or overlaps
  under a unit wide. Two brushes overlapping on a visible face are still tagged.
- A brush of another entity lying over such a place doesn't count as hiding it, as that entity
  may move or break.

## 1.0.369 (December 2026)

- Version 1.0.369. **Brush errors** tags **stacked entities**: entities with a model (static
  props, script_models and the like) of one class and model, every other key alike, whose
  origins are within a unit of each other (red when they are turned the same way, amber when
  not). The one on top hides the other, which shows like a ghost once one of them is moved,
  turned or mirrored, and can be clicked, being an entity of its own. Entities with no model, or
  with another targetname, #set or other key, are left out: the stock maps stack path nodes,
  waypoints, script_origins and lights on purpose. The info card names the others on the spot,
  each a link that selects it, and **Select every extra copy** selects all but the first on each
  spot (not ones with a targetname, which the level script may use), for Modify's Delete. The
  tags follow Modify's changes as they are made.
- A **Copy** that is still following the mouse is no longer written by Save as .map, Save as
  .bsp, Compile..., Copy text or the recovery file. Its copies stand on the originals until a
  click puts them down, so a save, a compile or a restore after a stop could leave every copied
  entity doubled on its own spot. The Save buttons stay greyed while only such a copy is there.
- A selected entity that Modify has moved, turned or mirrored no longer leaves its selection box
  behind where it was.
- The release page has two Windows downloads, 64-bit and 32-bit, each with its own build of the
  compiler. The updater keeps the build an install came with and doesn't offer the other one,
  unless it is the build that Windows runs best (a 32-bit download on 64-bit Windows is offered
  the faster 64-bit build). It asks Windows the same way the compiler does (`win_native_arch`).

## 1.0.370 (December 2026)

- Version 1.0.370. **Compile**'s Save box no longer makes the folder you compiled to last time
  again after you have deleted it (and every folder above it that was deleted too). It starts in
  the nearest folder above it that is still there instead. The folder is still remembered, so
  one on a drive that was only unplugged is used again once the drive is back.
- The other file boxes that start in a folder used before do the same: Modify's **Save as .map**
  / **Save as .bsp**, the Model Viewer's animation **Save as .skc** (its `skc` folder is made only
  inside an output folder that is there), and the boxes for choosing a program or the output folder.

## 1.0.371 (December 2026)

- Version 1.0.371. A brush entity, a `func_crate` say, can be turned back into plain brushes of
  the world: **Classname** `worldspawn` (first in **Browse...** when a brush entity is selected),
  or **Move into** *the world* with all of its brushes selected (the list now starts on *the
  world* then). The brushes stay where you see them, Modify's moves included, and the entity is
  deleted with its keys, as Modify's Delete deletes one, so no other entity is renumbered. One
  Undo puts it all back.
- The message says when a brush that blocked no vis in its entity is solid in the world, and
  that **Surface content** detail keeps it from blocking vis.
- The **Entity the world** row says how to make plain brushes a crate, door or trigger: type
  the class in **Classname** and press Enter.
- **Move into** and **New** keep a brush where Modify has moved its entity (it went back to
  where the map had it before).
- Moving a brush into a brush entity that Modify has moved (or out of it) no longer shifts the
  entity's other brushes. Its middle changes with its brushes, and Modify's move was counted
  again from the new middle.
- **Brush errors** leaves out entities deleted in Modify (a deleted crate's brush no longer tags
  the brush that replaced it).

## 1.0.372 (December 2026)

- Version 1.0.372. The Texture tool's flip buttons are now **Mirror ↔** and **Mirror ↕**, on the
  row with **Same faces** (before it), and on a brush face they mirror the texture about the
  middle of the face. Writing that reads backwards (one side of a crate, say) then reads the right
  way with the same part of the picture showing. Before, the picture slid across the face,
  because only the scale's sign changed.
  - Left-right is the picture's own, whatever its turn.
  - Mirroring twice gives the same numbers back.
  - On a clampmap texture the face stays on its picture.
  - Terrain patches mirrored about their middle already.
- **Fit** on a brush face keeps a mirror. It made every scale positive before, so a face that
  read the right way through a scale below 0 (as on EA's crates) came out backwards.

## 1.0.373 (December 2026)

- Version 1.0.373. A plain click on something else (a brush of the world, say) lets go of the
  entity Modify had selected, even one changed in Modify, such as a brush just made a
  `func_crate` with its `debristype` set. Before, a changed one stayed selected in Modify. The
  Editor's **Classname** box then counted it and showed "(several)", and Modify's buttons
  still acted on it. Shift+click keeps it, as before.
- When Esc (or anything else) lets go of an entity in Modify, the **Classname** box shows what is
  still selected straight away.

## 1.0.374 (December 2026)

- Version 1.0.374. The Texture tool's row under Region is now **Same faces**, then **mirror ↔ ↕**.
- While **Slide** is on, the same row has **lock slide ↔ ↕**: a drag then moves the texture
  left-right only, or up-down only, along the picture's own width or height on the face pressed,
  as the shift arrows move it. Its other shift stays exactly as it was.
  - Every other face the drag moves (Same faces, Shift+click) takes the same move, so faces side
    by side stay lined up.
  - A slide no longer rounds a shift it doesn't change.
  - Pressing one lock takes the other off; pressing it again slides freely.
  - Turning Slide off takes the lock off.

## 1.0.375 (December 2026)

- Version 1.0.375. A brush entity the Map Editor makes (**Classname** on the world's brushes, or
  **New**) gets an `"origin"` key at the middle of its brushes, or of its origin brush when it
  has one, as EA's maps give every brush entity.
  - The game turns a brush entity about its origin, and with no origin key or origin brush that
    is the world's 0 0 0: the compiler leaves its brushes where they are.
  - A `func_crate` made from a brush jumped up and down when shot, where the map's own crates
    only wiggle. Each bullet tips a crate a few degrees, and turned about 0 0 0 a crate 2000 units
    away swings about 175 units.
- A `func_crate`, `func_barrel`, `script_object` or `func_rotatingdoor` with no origin and no
  origin brush has a warning over its **Class specs**.
  - **Origin at its middle** writes one into the map. One change, so Undo puts it back.
  - **Every crate and barrel (n)** gives one to all of them in the map at once.
  - A door needs an origin brush at its hinge instead, and its warning says so.
  - A crate Modify has moved keeps its place.
  - Compile to see it in the game.
- A `func_rotatingdoor` made with Classname gets an origin key only from an origin brush
  selected with it.
- An origin brush moved or drawn into an entity that has an origin key moves the key to its middle,
  the point the compiler takes.
- More info's origin line and SIMULATE's turn card say so for an entity with no origin, where they
  said the compiler puts its origin at the middle of its brushes.

## 1.0.376 (December 2026)

- Version 1.0.376. **Select all (n)** sits beside **Origin at its middle** on the warning over
  Class specs. It selects every `func_crate`, `func_barrel`, `script_object` and
  `func_rotatingdoor` in the map with no origin key and no origin brush.
  - With several selected the warning counts them, and **Origin at their middles (n)** gives each
    one, leaving rotating doors out (a door needs its hinge). One change, so Undo puts them all back.
  - The selection stays after it, and after Origin at its middle.
  - **Every crate and barrel (n)** shows only when it would do more than the selection.
  - The buttons' tooltips stopped at the first quote mark; they show whole now.
- Class specs has a row for the point a crate, barrel, script_object or rotating door turns
  about: **wiggle origin**, **turn origin** or **hinge origin**, under the class's own keys.
  - It shows the origin key, the middle of its brushes when there is none (Enter gives it that
    one), or, greyed, its origin brush's middle (the brush wins over any key).
  - A value typed and Enter writes the key into the map; empty takes it away. The brushes stay
    where they are: the compiler builds the model round the key, so only the point moves. The
    field stays selected for the next value.
  - A bullet tilts a crate a few degrees about that point. Raised, its bottom swings sideways
    more; at its base it rocks on the floor; set to one side it bobs up and down. A door at its
    middle would spin like a revolving door, so its row asks for the hinge point.
  - On a crate Modify has moved, the value is where it is drawn, and Save as .map writes it there.
  - Clicking away from the field sets it too. A drag in the view started that way is let go
    first, so the map's text is never changed under it.
  - The `origin` under *more* (which moves the entity) is left out for these classes.
- Keys that take one of a few values list them in their tooltips: `debristype` (crate and
  window), `barreltype`, `doortype`, `angle`, `multifaceted`, `damage_type` / `damagetype`, a
  `func_useanim`'s `camera`, `trigger_music`'s moods, and `spawnflags` (the class's own bits, the
  ones every class has, and which are on). More info's Class specs table lists them for the
  class's own keys. They come from OpenMoHAA's game code and the game's own debris models.
- A key's description is its own class's. A window's `debristype` said "of the crate", a sliding
  door's `speed` "the camera speed" and a falling rock's `wait` a door's text.
  `tools/make_class_specs.py` keeps a class's own text where it differs (81 keys).
- Moving the only brush (or patch) of a brush entity that has an origin key moves the key with
  it, as moving all of an entity's brushes already did, so the point it turns about stays on it.
- New and Move into counted a Modify move twice when they worked out a new origin from the
  brushes of an entity Modify had moved.

## 1.0.377 (December 2026)

- Version 1.0.377. **Brush errors** in SHOW is now **Map errors**: it tags what is wrong in the
  entities Modify can change too, not only in brushes. Red is an error, amber likely one.
- Entities on one spot, new ones added in Modify and not saved yet included ("new 1"):
  - **duplicate** (red): the same class, model, angles, scale and every other key. Lights and path
    nodes, which have no model, count too now.
  - **stacked** (amber): the same class and model but turned another way or with another key, which
    the tag names ("other angles", "no targetname").
  - Brush entities (crates, doors, triggers, script_objects) are checked as well: two with the very
    same brushes used to go untagged.
  - Two that each have another targetname, target or #set, or whose spawnflags keep them out of the
    same game, are left alone.
- What is wrong in one entity by itself: a model that isn't in the loaded paks, a scale of 0, a class
  the game doesn't have, no "model" key where the class needs one, a trigger with no size, a brush
  class with no brushes, a crate, barrel, script_object or rotating door with no origin, and a
  spotlight or plain trigger whose target is missing.
- A brush entity moved in Modify is checked where it is now, by every check: a crate moved onto
  another is tagged and one moved away isn't. An open door or an object Simulate moves changes
  nothing.
- The info card says what is wrong and why it matters, names the keys two stacked entities differ
  in, links to the others (new ones too) and lists which of an entity's brushes have errors.
  **Select every extra copy** takes brush entities and new entities as well.
- An open info card keeps up: a new entity's card (its origin, box and parameters too) follows Trim
  origin, Yaw, Undo and Redo as a map entity's does, and a card's errors go when the entity it was
  stacked with is moved away.
- Clicking the button said no entities were stacked when stacked entities were all there was. It
  counts everything now, and so does its tooltip, as things are at that moment.
- Tags that would lie over one another go one above the other.
- The harness's file size check measures each file as Git stores it, so it no longer fails on a
  Windows checkout or zip, whose line endings are longer.

## 1.0.378 (December 2026)

- Version 1.0.378. Map Editor: the **eyedropper** (and Alt+click) takes a brush face's **surface
  content** and **surface flags** with its texture and tiling, and **Ctrl+click** lays them on the
  whole brush. One helmet's `common/weapon` clip (weaponclip detail translucent, metal, no marks)
  taken and laid on another helmet's `metalclip` gives the very same brush. Before, only *detail*,
  *metal* and *no marks* were left on it.
  - The panel names what is held, with a box, *its surface content too*, to lay the texture and
    tiling only.
  - It works on a brush that has the texture already, so one pasted before this can be put right
    with another Ctrl+click.
  - **Apply** does the same for every whole brush selected: select them, take the texture, Apply.
  - A click on one face lays only the flags that belong to a face (no marks, slick, no fall
    damage). Detail, what the brush stops and its material are the whole brush's.
  - Laid on a wall that blocks vis, a detail brush's content makes the wall detail; the message
    says so, since an outer wall would leak.

## 1.0.379 (December 2026)

- Version 1.0.379. **Backspace** (and the Hide button) hides an entity that was changed in
  Modify. It said *1 hidden*, but only the map's own copy was: the changed one stayed in sight,
  its name still green in Modify. Now it goes, with its label and box, and its name turns red.
  - Undo, Redo, Show all and `Shift+H` work on it, and so does Shift+click on its square, in
    Modify or in Find, whichever way it was hidden.
  - Several rows picked in Modify with Shift+click hide together, new entities too, and one
    `Ctrl+Z` brings them all back. Only the first new one was hidden before.
  - With Trim origin or Edit parameters on it, that ends first and what was typed is kept. One
    that is following the mouse has to be put down first.
  - Find's squares and counts show a changed entity as shown or hidden the way it is in the view.
    They always had it red, as if hidden.

## 1.0.380 (December 2026)

- Version 1.0.380. **Textures stay where the .map shows them.** A few brush faces, scattered over
  a map, came out of a compile slid or turned, and some moved again when the `.bsp` was decompiled
  or their brush was edited. On m3l1b 1,026 of 7,562 drawn faces were off by half a texel or more,
  54 of them by 2 to 640 texels; compiled again, 8 are, by 2.2 at most, on small turned crate
  boards. **Compile a map again** to get this; its `.map` needs no changes.
  - The compiler read a face's shift and rotate as whole numbers, so a rotate of 179.986 became
    179. A texture is turned about the middle of the world, so far from it that moves it by whole
    pictures. It reads the decimals now, as EA's compiler does.
  - On a side at exactly 45 degrees two walls are equally near, and a texture is laid along one of
    them. The compiler, the view, the decompiler and the editor could each choose the other. They
    all choose from the face's own three points now, in the same way.
  - The decompiler rounded a scale such as 0.0078125 to 0.007813 and left the shift as it was. It
    writes as many decimals as the face needs, works the shift out last, and where two brushes'
    boards overlap in one plane reads each face's own polygon. m3l1b decompiled, compiled and
    decompiled again no longer drifts.
  - The editor rounded a brush's points to 3 places whenever it wrote it, which turned the texture
    on 751 of m3l1b's 35,675 faces if their brush was changed in any way. It keeps the decimals
    such a side needs. Move, Copy, Resize, Push out, a dragged corner or edge and Match, in the
    Editor and in Modify, keep it too.
  - The scale, rotate and shift boxes show 3 places but keep the rest: **Set** after changing one
    of them no longer cuts the others short.
  - A terrain patch with a scale other than 1 and a shift compiles as the view draws it, so the
    note about it is gone. One whose picture isn't square is drawn as it compiles: the view had
    stretched it by the picture's shape, which the compilers (EA's too) don't.

## 1.0.381 (December 2026)

- Version 1.0.381. **Grid** reaches twice as far at every size and in every mode, fading out over
  the longer way. At size 1 it had 24 units each way and had all but faded at the sides of a
  selected AI node's box; it has 48 now. The coordinates along it keep their spacing, so there
  are twice as many.

## 1.0.382 (December 2026)

- Version 1.0.382. The Texture tool has a **Seamless** button after **×2** and **÷2**. Select two
  or more faces with the same texture that touch, press it, and the texture runs on from one to
  the next as if it were one sheet folded round the corners. No more shifting every wall of a room
  by hand.
  - The face you select first keeps its texture. The others follow it, one after another, and take
    over its scale, turn and mirroring.
  - It handles inside and outside corners, walls at an angle, floors and ramps, a pillar against a
    wall, and a wall that runs on behind the next one. Edges buried in other brushes, which nobody
    can see, don't count.
  - All the way round a closed room the picture seldom comes out even. The widths are stretched to
    close it when 15% or less is enough; otherwise one corner keeps a step, and the note at the
    bottom says so. Selecting another face first moves the step elsewhere. It is never put between
    the pieces of one flat wall, over a doorway for example.
  - The front of a pillar doesn't touch the wall behind it, so select its narrow side face as well.
    Faces that aren't selected stay as they are.
  - Slanted faces going round a bend, such as the top of a bunker, keep their boards level. The
    boards meet at every height, and the grain between them shifts a little.
  - The button is greyed out when fewer than two of the faces selected touch, when their textures
    differ, and for `common/` tool textures. Its tooltip says why.
  - It counts as one of the texture buttons, so its clicks and theirs together are one Undo.
    Pressing it again changes nothing.

## 1.0.383 (December 2026)

- Version 1.0.383. The help under the Map Editor's **✂ Clip** tool lists every key it takes, each on
  a line of its own. The one-click cuts with **Alt+Shift** and **Ctrl+Alt** were hidden in the
  grey text of the Alt+click line, and a few keys weren't there at all. The keys themselves work
  as before:
  - **Alt+click**: a vertical slice as you see it. **Alt+Shift+click**: a horizontal one.
  - **Ctrl+Alt+click** and **Ctrl+Alt+Shift+click**: the same two, exactly along your line of
    sight.
  - Holding the keys shows the cut before you click.
  - **Ctrl+click** picks a different brush, **Shift+click** (before the first point) adds one to the
    selection or takes it out, and **Esc** starts over.
  - The lines stay while a cut is being placed. After a one-click cut they had been left out.

## 1.0.384 (December 2026)

- Version 1.0.384. **Water** in the Map Editor: select a brush and choose **water** in **Surface
  content**. After a Compile, players wade in it and are slowed, and shots splash.
  - Make the brush fill the pool from its floor to the surface. Its solid faces become
    `common/nodraw` and the top gets a water texture: the one in the Texture box, or
    `misc_outside/canal_sludge`. It is one Undo, and any other water texture can go on the top
    afterwards.
  - A brush with a water texture and nodraw sides was water already, but the list said *detail
    translucent*. It says water now, with the texture that makes it so.
  - A water texture on a brush with caulk or wall sides made water nobody could get into. The list
    shows that as *(solid water)*, and choosing water puts it right.
  - **slime** and **lava** are in the list too. Slime all but stops a player, lava is like
    water, and AI can't see through either. Neither hurts by itself.
  - Water can be a `script_object` that the level script moves, for a room that floods.
- Compile: a new `common/foliageclip` brush, which rustles leaves when shot, lost the
  setting that makes it work. It keeps it now, and the tool textures have it.

## 1.0.385 (December 2026)

- Version 1.0.385. A map that is **one small room** compiles. Vis stopped with *ommap's vis step
  stopped with code 3221225620* when the whole map was a single vis area, as a room inside one
  1024-unit block of the grid is. Fast vis and larger maps weren't affected.
- The compiler is rebuilt for all six systems. Other maps come out the same, so none has to be
  compiled again.

## 1.0.386 (December 2026)

- Version 1.0.386. **Draw brush**'s shapes in the Map Editor have the settings they were missing
  (all but freehand, which you draw point by point), and a setting now also changes **the shape
  you just made**, for as long as it stays selected.
  Before, the settings were only for the next shape (but for one of the staircase's), so changing
  them after drawing seemed to do nothing.
  - It is built again in place and stays one Undo step (after a Save or Compile the change is a step
    of its own). A setting that can't make the shape says why, and the shape stays as it was.
  - Once the shape isn't selected any more, or something else was changed, a note says that the
    setting is for the next one.
  - The settings sit right under the **shape** button. Up / Down in a field, or the arrows beside it,
    make it bigger or smaller, with Shift by 10.
  - **Archway**: *arch brushes* is how many brushes the curve is made of (it was called *pieces*),
    up to 64. Also arch height, several openings side by side, and where one stands.
  - **Hollow cylinder / pipe** and **ring**: *opening radius* beside *wall*: set either one and the
    other follows. Also cap thickness, and sides left out for a curved wall.
  - **n-sided room**: inner radius, floor thickness, and several doorways of any width and height.
  - **Torus**, both the brush and the patch one: tube width and opening radius.
  - **Stairs**: step height, landing and step thickness. The spiral and curved ones climb left or
    right, take clip ramps, and curved stairs and ramps go any angle round, more than a turn too.
  - **Roofs**: ridge position, upright eave, and a gable made of two slabs. **Walls**: a second
    thickness, and where they meet. **Porthole**: the hole's radius and place.
  - Cylinder, cone, sphere, dome, pipe bend, gable, inner corner ramp, diamond and brush sphere had
    no settings but the number of sides, if that. They have caps, top width, bend, facing, ridge, low end, bands and more.
  - Up to 32 sides, from 16.
  - A shape drawn with its first settings comes out as before.
- While you set a shape's height, moving the mouse over the side panel no longer changes it.
- A change made while a Save as .map is still being written no longer counts as saved with it.

## 1.0.387 (December 2026)

- Version 1.0.387. **Draw brush** has a **cubical draw** check box beside *radial draw*. With it on, a
  shape is as tall as it is wide and deep: the outline stays square, the height follows it while
  you drag, and letting go makes the shape. There is no height to set after.
  - It works for every shape but freehand and the flat terrain grid, on floors, walls, ceilings and
    slopes. With *radial draw* on too, the shape grows out from the point you press.
  - Ramps, stairs and roofs rise the way you drag the farthest. **Tab** turns them while you drag.
  - A pipe bend drawn this way is a little narrower than it is tall, so it stays inside the cube. The
    torus patch keeps its tube round and the tarp hangs only as far as its sag, so both are lower.
- Drawing on a slope: when a shape can't be made at that size, the note at the bottom says why, as it
  does on a flat surface.

## 1.0.388 (December 2026)

- Version 1.0.388. **Save as .map**, **Undo** and then a new brush, patch or terrain change: the new
  change was taken for the saved one, so closing the map didn't ask about it, no recovery copy of it
  was kept, and *Save as .map* did nothing. It now counts as unsaved like any other change.
  - The same after a Compile, and when the Undo comes while the file is still being written.
- **File > Clear unsaved geometry** then brings back the saved change that was undone, so the map is
  the saved one again.
- With every change undone after a save, *Save as .map* can be clicked, and the question on closing
  says how many changes aren't saved.

## 1.0.389 (December 2026)

- Version 1.0.389. The compiler left holes in floors made of brushes in line with each other: the top
  of a brush lying about a hundredth of a unit behind its neighbour's was thrown away as if it were
  inside the floor. It was invisible in the game and in the `.bsp`, and there again with *Full
  Brightness*. All six compiler builds have the fix; compile a map with such a hole again.
- A brush entity with an `"angles"` key is drawn as the game has it: turned about its origin, on top
  of the way its brushes lie. Before, the `.map` and `.bsp` views showed it unturned, so a script_object
  whose brushes had been turned by hand and which also had the key looked right here and wrong in the
  game.
  - Selecting one shows a note over **Class specs** with two buttons. **Take the angles away** leaves
    the brushes as the map has them, for brushes that were turned already. **Put the turn into its
    brushes** keeps it as it is drawn and takes the key away. Undo puts either back.
  - Move, Resize, Clip, Trim, Rotate and Copy ask for one of those first. Textures, contents, keys,
    Delete and Modify's own Move work as before.
  - *Cut intersects*, *Match dimensions* and Resize's snapping go by the turned place when such an
    entity is what cuts, is matched or is snapped to.
  - Modify's **Yaw** (Alt+R), angle boxes and rings no longer give a brush entity the key. They did
    without turning a brush on the screen, so after a **Turn** as well the game turned it twice. A
    door's `angle`, the way it opens, can still be turned with them.
  - Doors, Simulate, exploders, paths and Map errors all start from the turned place.
- **Save as .map** with nothing changed since the last save writes another copy, to give it a second
  name. It did nothing and said nothing.
- The question on closing counts the changes since the last save, not since the map was opened.
- **File > Clear unsaved geometry** also works when all that came after the save was an Undo, and says
  so when there is nothing to clear.

## 1.0.390 (December 2026)

- Version 1.0.390. The compiler's light step left a dark strip on a wall beside a detail pillar, beam or
  other detail brush standing against it. Light is baked at points up to 32 units apart, and a point
  inside the detail brush was lit from in there, came out almost black and was blended into the wall
  beside it. Such a point now takes the average of the points round it, as points in structural
  brushes always did.
  - This is how EA's own light step does it. Lit from the same `.bsp` (m3l1b without its patches), the
    points this changes away from a face's edges were 24 off EA's `MOHlight.exe`, and are 6 off now.
    The light in eleven of the game's own maps follows the same rule.
  - Clips, fences, triggers, see-through brushes and hints don't count as solid here, as in EA's.
  - About 1% of m3l1b's light points change and 0.2% of m3l1a's. The light grid and static props are lit as
    before.
  - All six compiler builds have it. Compile a map again, with light, to see it.
- A wall can still be darker beside a detail pillar when the room behind the pillar is darker: the point
  then takes the average of both sides. Splitting the wall at the pillar's edge evens it out.

## 1.0.391 (December 2026)

- Version 1.0.391. **Same error** in the Selection section works for brushes and entities too, not only
  path nodes: with one selected that Map errors has something on (duplicate, same shape, same plane,
  stacked, no origin, model not in the paks and the rest), it selects everything shown with the same
  error. With several errors in the selection it says **Same errors** and takes any of them.
  - The same button stands beside **Copy** at the top of the info card, for one thing or many.
  - A brush's error selects brushes, also when the entity it belongs to is what is selected; an
    entity's own error selects entities, the ones added in Modify too.
  - What is hidden is left out and counted in the note.
  - The button comes and goes by itself when a change in Modify makes or mends an error.
- **Select all brushes** beside Copy on the info card with two or more things selected: every brush of
  every brush entity among them, several explosive barrels say. Only the card of a single one had it.

## 1.0.392 (December 2026)

- Version 1.0.392, page revision 273. **Light seams** in the `$world` window (click the line under the map's
  name): places where two brushes meet in one flat wall and still show different light, because the compiler
  works light out at points 32 units apart on each brush by itself.
  - **Select all** finds them and selects the brushes. A copy of the map as it is shown is compiled (bsp and
    light only); a `.bsp` without changes is looked at as it is. The list has the strongest first, and a click
    on one selects its two brushes and flies there.
  - **Fix all** (Edit map on) cuts the brushes so the light runs on. Several ways of cutting are tried at each
    place on copies of the map, compiled and measured, and only what helps is made: textures stay, the cuts
    get caulk, one Undo takes them all back. A cut that would leave a dark spot beside the seam counts as worse.
  - On two big maps it left 8 of 27 and 21 of 57, the weak ones and those where every cut makes a dark strip.
  - Nothing is saved, the compiler and its settings stay as they are, and Esc stops it.
  - The code is in a new file, `bin/mohaa_light_seams.py`; the RUN files check that it is there.
- **Light detail** in the Compile window's BSP box: 32 units between light points, as in the game's own maps and
  as before, or 16 or 8 for sharper light, fewer seams and a bigger `.bsp`. Nothing is passed to the compiler
  at 32.
  - `-samplesize` typed for bsp or light alone is passed to both now. The light step stopped with a "Mesh
    lightmap miscount" when only one had it.
  - The tooltips said the compiler's own value is 16; it is 32.

## 1.0.393 (January 2027)

- Version 1.0.393, page revision 274. Clip's help under the tools says what each held key shows: **Hold Alt** a
  vertical slice under the mouse, **Hold Alt+Shift** a horizontal one, with Ctrl as well exactly along the line of
  sight, all before any click. It had listed them as clicks ("in one click"), though a click only puts the slice
  down and Enter cuts. The Clip button's tooltip says the same.
- Alt+Shift showed nothing over a floor or the top of a crate, and Alt nothing over a side seen at a low angle:
  the slice lay exactly in the face under the mouse, where it cuts nothing off. It takes the next best direction
  there, so Alt+Shift cuts straight down from left to right, and Alt across that side.

## 1.0.394 (January 2027)

- Version 1.0.394, page revision 275. With Clip, holding **Ctrl** alone shows a horizontal slice under the mouse, as
  Alt alone shows a vertical one. A click puts it down, Enter cuts. Alt+Shift does the same as before.
  - It shows over the brush being cut (with none selected, over any brush). Ctrl+click on another brush still
    picks that one; on the brush already picked it used to do nothing but clear the points.
- A slice could stay on the screen after its key was let go while the mouse was moving, until it moved again.

## 1.0.395 (January 2027)

- Version 1.0.395, page revision 276. **Light seams**' **Fix all** finishes the job where it used to leave a
  third of the seams. On remastered versions of m3l1a and m3l1b, 25 and 58 seams came down to none, and so did the 10
  and 31 still there after the old Fix all.
  - It works out which cuts can give both sides of a seam the same light, where it used to try seven fixed ways of
    cutting, and tries up to 64 of them a round on copies of the map. Both brushes can be cut alike beside the seam,
    or only in a strip or a thin slab behind the wall, which leaves a long ceiling or pillar whole.
  - What a cut does to the walls beside it is measured against the same map lit with much closer points, so a cut that
    would leave a dark spot there isn't made.
  - When a seam is left at the end, it starts once more from the cut map by itself.
  - The copies only light what changed, so more can be tried in less time.
- **Select all** finds seams it used to miss, on small triangles and mitred corners of door frames and archways, and
  no longer lists some that are hidden behind a detail brush.
