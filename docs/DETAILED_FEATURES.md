# Detailed Features

Everything the two viewers and their editors do, how each part works and the limits it has.
The [README](../README.md) lists the features in short.

* [Model Viewer](#model-viewer)
* [Map Viewer](#map-viewer)
* [Edit animations (in the Model Viewer)](#edit-animations)
* [Edit map (in the Map Viewer)](#edit-map)

## Model Viewer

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
  (see [Privacy & Security](../README.md#privacy--security-1)).

## Map Viewer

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
  When a whole floor, sky or outer wall is missing (the void is straight below, above or
  beside a long stretch of the trail, as under terrain with no caulk floor beneath it), the
  view says so ("no floor under this area") and outlines that area with a dashed line, and
  the card says to close the whole area and overlap the outer walls rather than stop short.
* **Level script entities** (Show → Script ents, `Ctrl+E`): what the map's `.scr` (and the map
  scripts it runs) spawns: waypoints and their `target` paths (set in loops too), script models
  and origins, actors, placed where its lines say, with the threads it runs read for the entity
  they run on (a bipod spawned under each gun).
  * Only threads that run count: one started by the script's start, by a thread that runs, by
    a trigger's `setthread` in the map or by a global script. A thread whose call is commented
    out (`//` or `/* */`) shows nothing.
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
  - Its `$exploderfire` effects (fire, sparks, smoke) are quiet until it goes off, as in game;
    then they play for 3 seconds, unless **Emitters off** is on.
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
    - He has no weapon in hand.
  * **Turrets** (`TurretGun`, `VehicleTurretGun`: the MG42, the 88mm flak, a jeep's 30 cal, a tank's turret)
    - Select one (the map's, one a level script spawns, or one added or copied in Modify) and a
      Turret part appears below the player. **Set aim target** (the game's
      `setaimtarget`): click a `script_origin` or any other entity, one the map has or one Modify
      added. The turret turns to it and aims at its centre. Move that entity in Modify and the turret
      follows as it moves. **$player (camera)** aims it at the camera, so moving the camera moves
      the gun. **Clear** (`clearaimtarget`) stops it where it is. The turret keeps
      tracking when you select the target to move it; **Reset turret** puts it back.
    - **turnspeed** (degrees a second) is every turret's, from its `.tik` or a map key (the 88mm flak's
      says 38). A gun that takes a gunner (the MG42) also has **pitchspeed** (180), **pitchcaps**
      (up, then down), **maxyawoffset** (0 to 180 each side: 180 is no limit, so the gun can turn
      all the way round) and **yawcenter** (the middle of that arc, the yaw it was placed at). The
      MG42's `.tik` sets none of them; the maps run it with `global/mg42_active.scr`, which gives
      it `turnspeed 45`, `pitchcaps -15 15 0` and `maxyawoffset 45` unless the map sets its own, so
      those are the starting values here (the code's own, 180, -45 to 45 and 180, apply to a gun
      that script doesn't run). They can be changed here.
      The Keys line is what to put on the entity. The vehicle turrets (the flak, a jeep's 30 cal, a
      tank's turret) only turn, with no caps.
    - A gun turns as one model; a `VehicleTurretGun` (the flak, tank turrets) turns by yaw and
      pitches its `pitch` bone, aiming from that bone (the barrel's pivot) rather than the entity's
      origin. Its animations keep playing as it turns.
    - **Attach gunner** (an MG42): a man stands behind the gun as the game's machine gunner holds it
      (39 units back, facing its yaw, crouching or reaching up with the gun's pitch) and follows it as
      it turns, only while the place the gun puts him is free. When a wall, a sandbag or another
      entity stops him, he stays where he was while the gun turns on, and the panel says what stopped
      him (the gun has turned further than he can follow: move the gun, or lower `maxyawoffset` or the
      pitch caps). Solid model entities (the map's, and the script's own `script_model`s) stop him by
      their `.tik` box too. **Fire** plays his shooting animation. He stays until Remove gunner or Reset
      turret, so what blocks him can be selected and hidden (Backspace) or deleted: he follows that
      at once and can pass where it was (hidden terrain still blocks him).
  * **Script objects** (`script_object`, `script_door`, and other script slave brush entities)
    - Select one and the section gives it the game's ScriptSlave commands, the ones a level script
      uses: **rotatexup / rotatexdown**, **rotateyup / rotateydown** and **rotatezup / rotatezdown**
      (X is pitch, Y yaw, Z roll), the **...upto / ...downto** forms that go to an angle, **rotateto**
      (pitch yaw roll), **moveup**, **movedown**, **movenorth**, **movesouth**, **moveeast**,
      **movewest**, **moveforward**, **movebackward**, **moveleft**, **moveright**, **moveoffset**,
      **moveto**, and the spins **rotatex / rotatey / rotatez** (degrees a second).
    - Type the amount (degrees or units; x y z for the ones that take three), a **time** in seconds
      and a **speed**, then **Play**. The entity turns about the middle of its origin brush, which is
      the pivot a script's rotation swings it round. **Reset** puts it back where the `.map` has it.
    - Like the game, each command orders a move from where the entity is now, so Play again carries
      on from there: `rotateyup 90` opens `$door_bunker_exit`, `rotateydown 90` closes it. The move
      takes the time given, else the distance over the speed (100 by default), and never less than
      one server frame (0.05 s), so a turn with no time is instant. A spin goes on until Reset. The object stays where it was simulated when
      deselected, and through map edits and Undo, until Reset.
    - The panel shows the script lines for the command (`$door_bunker_exit rotateyup 90`,
      `time 1`, `waitmove`) to copy into a `.scr`.
    - `func_door` and `func_rotatingdoor` keep **Open door** instead.
  * **Models** (script models, static weapons and props)
    - Select any entity drawn with a model that names animations of its own (a `script_model`, a
      `statweapons` gun, a prop, one a level script spawns, or one added, copied or changed in
      Modify) and the section is the same animation player. The 20mm flak's `00degrees`,
      `30degrees` and `60degrees` raise and lower its barrel.
    - The model is posed at the entity's own origin, angles and scale, as the map draws it, with the
      entity's own model hidden meanwhile. A model (not an actor) stays in its pose when the entity is deselected,
      so the 20mmflak's 30degrees and 60degrees stay up; select it again and Reset puts its own model back.
    - A one-bone effect model (an emitter's dummy: `fx_mortar_dirt`, `hallfire2`) keeps the effect
      player below instead. A model with a real skeleton and tag effects (the 88mm flak, the MG42,
      a weapon) gets this player, so its `fire` moves the barrel; its tag effects are left out here,
      though its continuous emitters keep running in the map as before.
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
    - The button beside **Add** chooses what it places, any class or model in your paks. It says
      *Search for a classname / model* until you choose one.
    - Then click **Add**, and click on the map where it goes. Until you click, it follows the
      cursor drawn as its model (as it will look there, inside the white outline of its box); an
      entity without a model, or one whose model is still loading, follows as a see-through box.
      A new entity is drawn see-through until saved, and its parameters edit as entity-lump text
      (applied as you type).
  * **Choosing what to add**
    - The list has four choices: **Classnames in this map**, **Models in this map**, **All
      classnames** and **All models**. Open the folders (**← Back** returns), or type to search the
      folder you are in and everything under it.
    - Open it again and it is in the folder you last used.
    - **All classnames**: the game's classes from A to Z, `info_pathnode` under **PathNode**. A
      class with models opens to them, in their `models/` folders. **static_model (static
      props)** holds every static prop.
    - **All models**: the `models/` folder of every pak.
    - **Classnames in this map** and **Models in this map**: only what the map already uses.
    - Effects such as explosions have no shape of their own, so they show as a plain box you can
      click.
    - A model is added with the class its `.tik` names for it, or as a `script_model` when it
      names none. Its `model` key is written either way.
    - Effects and emitters that only appear once the game animates them show as a white gem. Ones
      with a shape of their own, such as a fire, show one still frame.
    - A static prop appears in the game after **Compile...** or **Save as .map**. **Save as .bsp**
      can't add one.
    - Greyed classes can't be added here. Most are brush entities: draw a brush and give it the
      class with the Map Editor's **Classname**.
    - The paks' lists need the Map Viewer window. A page opened in a browser offers only what the
      map has.
  * **Moving**
    - **Move** picks it up again with the mouse: its model goes with the cursor, as Add's does,
      and only the white outline of its box stays where it was until you click.
      With Add, Move and Copy alike, the held keys are the same as the Map Editor's Move and
      Copy (see **Keys held while moving or placing** under Edit map):
      - **Shift** takes it straight up or down from where it is;
      - **Ctrl** takes it from where it is along the normal of the face under the mouse, out or
        back in (no face there: straight up and down);
      - **Alt** keeps its current height and moves it only across, passing over the surfaces;
      - **Alt+Shift** does the same at the height where it started: the original's height for
        Move and Copy (Add has no original, so there it works as Alt);
      - **Ctrl+Shift** does the same along one axis only;
      - **Ctrl+Alt** stacks it: back over where it started, up or down, flush at whole numbers of
        its own height (Add has nothing to stack on, so there it goes up and down as Shift);
      - a yellow line runs back to where the held key took over, and it goes as far as the mouse
        or the camera takes it, in whole units or grid steps. Let go and it follows the surfaces
        again. Changing keys carries on from where it is, so it never jumps.
      - Copy makes copies (no targetname or target); Alt+click no longer copies while moving.
      - While Add, Move, Copy, Make path or Trim origin is on, grey lines under the buttons list
        what a click does and the keys that change it.
    - The buttons run **Edit parameters · Trim origin · Turn · Yaw**, then **Make path · Eye view ·
      Fly to · Spawnflags**, then **Move · Copy · Undo · Redo · Delete**.
    - **Edit parameters** is also on an entity's info card (**N**), on its `.map source` line
      beside Copy and Open: it selects the entity and opens the box on it (greyed, with the
      reason, on one Modify can't take).
    - The entity's info card (**N**) and the Selection panel follow as you type: a new
      targetname, a trimmed origin or an Undo shows on them at once, under **Changed in Modify
      (not saved yet)**, without selecting the entity again.
    - **Edit parameters** left open follows the selection: select another entity and the box
      keeps what you typed for the one it showed and shows the new one (the keyboard stays with
      the 3D view). While its text has a mistake it stays, says what is wrong, and moves on the
      next selection once fixed or closed.
    - **Trim origin** nudges it with W A S D / the arrows by a trim step of 1 to 50 units while the
      camera stays put. White arrows come out of its sides, red the way it just went. A door or
      other brush entity's arrows come from round its brushes, faint where a wall is in front.
      Each press shows how far the presses in a row have moved it ("Trim origin: move -1 0 0 so
      far"), and once you stop, one line says where it ended up ("Trim origin: moved -3 0 0:
      ... is now at ( x y z )"), in the status line and the Output console alike. These notes
      have their own place in the status line, beside what is under the mouse, so the cursor's
      brush, texture and coordinates stay in sight while a note shows.
  * **Turning**
    - **angles** (under trim step) shows the selected entity's pitch, yaw and roll to type over
      (Enter sets them on every selected entity), with **⟳ Rotate** (a circle facing you: drag
      inside it, Shift tumbles) and **⊕ Axes** (X, Y and Z rings: drag one) to turn them with
      the mouse, each about its own origin, in whole degrees (Ctrl: 15s), one Undo per drag.
    - A path node or other info_ entity (not info_splinepath) turns on its yaw only (pitch and
      roll off, one flat ring), its box staying as it is while its arrow turns.
    - **mirror x / y / z** (under angles) flips everything selected together, about the middle of
      the selection: the entities change sides and turn to face the mirrored way, and with Edit
      map on the brushes and patches selected go with them. One entity alone turns where it
      stands. z turns things upside down. A model itself can't be turned inside out, so a
      lopsided one keeps its shape. One Undo step.
  * **Routes and saving**
    - **AI routes** show its links as soon as it is placed, worked out the way the game builds
      its `.pth`.
    - **Save as .bsp** writes a copy of the map with the new entities and a new `map_time`, so
      the game rebuilds its paths; it never writes over the original.
    - Both saves are quick saves, not compiles: Save as .bsp changes only entities and path nodes,
      and is off once Edit map has changed a brush, patch or terrain. Save as .map writes the text,
      which Compile... (Edit map) builds into a .bsp. **Save as .map** and **Copy** are there too.
    - Closing the viewer with Esc (or File > Close file), opening another map, or a **Rebuild**
      (the map details', or the file tree's Rebuild in viewer), while changes aren't saved asks first: Save as .bsp, Save as .map, Discard
      changes or Cancel. Cancel keeps this map open, and the other one opens (or the map is
      rebuilt) after a save or a discard.
    - Opening the map that is already open (after compiling it and choosing **Not now**, say) is a
      **Rebuild**, with the same question first. A map file on disk that has changed since its page
      was built is built again whenever it is opened.
    - When your changes were compiled or saved into another file, the map you opened doesn't have
      them. Rebuild, or opening it again, then asks: **Open that file**, **Build without them** or
      Cancel.
  * **The map's own entities**
    - Selecting one of the map's own point entities (a broken path node, say) lists it in Modify too
      (every one selected, when several are), to edit, move or trim it the same way, or to
      **Delete** it from the saved copy. It's marked DEL until you save: click its DEL tag, Restore
      or Undo to put it back. A deleted entity isn't hidden, so Show all and its square don't bring
      it back.
    - **Backspace** hides what is selected, changed and new entities too, and their names turn red in
      the list. Ctrl+Z, Show all (Shift+H) or Shift+click on the square before the name shows them
      again.
    - A plain click on something else (a brush of the world, say) lets go of it in Modify, as it does
      in the view, even once it has been changed (its row stays in the list). Shift+click keeps it,
      and so does editing, trimming or moving it.
    - A `.bsp`'s static props (static_* models) aren't in its entity lump, but Modify takes them
      too, with Edit map on or off (see Static props below). Brush entities need Edit map on;
      without it, Copy, Move, Trim origin, Delete or an Alt key with one selected says so and
      does nothing.
    - An entity the level script spawns can be copied: select it and **Copy** (Alt+C). The copy is
      a new entity of the map, the same as picking its classname and model and placing it with
      Add, with the keys the script gives it where it spawns it (not its targetname or target, and
      not what its threads do to it later). Move, Trim origin and Delete leave script entities alone.
    - A Copy is only part of the map once a click puts it down: until then Save, Compile..., Copy
      text and the recovery file leave it out (its copies stand on the originals until then).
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
      Move snap to. It is drawn round the selected entity, else where the camera looks, and
      fades out 48 units away at size 1, 384 at size 8 (half that for **Grid all**).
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
  labels, X-ray, fog and cubic clipping. **New brushes** (`Alt+B`) and **New entities** (`Alt+N`) show or
  hide what the Map Editor and Modify added or changed and haven't saved yet; each look
  keeps your choice for them (set it while the look is on).
* **Map errors** (SHOW, beside Nodraw; on until turned off; called Brush errors before 1.0.377): a
  tag over what is wrong in the map's brushes and in the entities Modify can change. Red is an
  error, amber likely one. The tags follow every edit and Modify change, and brush entities are
  checked where Modify has moved them. Click the button for a count of everything found in the
  map; its tooltip has it too.
  Brushes: a tag over each one that is in the map more than once, the very same corners in the
  same entity (the world's func_groups count as the world). Red, **duplicate**: the copies have the same textures and contents too.
  Amber, **same shape**: one has other textures, contents or surface flags, on every face or
  only one. The tag says on how many faces the texture is another ("other texture on 1
  face", "on every face") or that only the contents or flags differ, and its info card names
  the faces and what differs on each ("face 3 (X there, Y here)"), each face number a link
  that selects it. The copies hide each other, and a
  doubled clip stays solid whichever copy is changed. Tags show near the camera where one of the
  brushes is drawn (a doubled clip's with Clips on), and the button's tooltip and click count
  them for the whole map. A duplicate brush's info card names its copies, each a link that
  selects it, and **Select every extra copy** selects every exact copy of a world brush but the
  first of each, ready for Delete (Edit map).
  - Red, **same plane, flickers**: faces of two or more brushes lie on the very same plane, facing
    the same way, one over the other with different textures (or the same one laid
    differently). The game draws both at the same depth, so they flicker through each other. The
    info card names the faces and brushes, each a link, and says how to end it: move or resize
    one, or give the face not meant to be seen common/caulk.
  - Left out: places nobody can see (a world brush stands on them or less than 2 units in front
    of them, or a brush of the same entity does, such as a crate's slats over its lid), strips
    under a unit wide, faces that aren't drawn (caulk, clips, triggers...), and textures made to
    lie on others (`polygonOffset`). A brush of another entity doesn't hide them: it may move or
    break.
  - Entities: the map's own point entities, a .bsp's static props, brush entities (crates, doors,
    triggers...) and the ones added in Modify, not saved yet ("new 1" in a tag). Left out: deleted
    ones, a Copy still following the mouse, and what the level script spawns.
  - Red, **duplicate**: the same entity twice or more on one spot (origins within a unit, or the very
    same brushes): one class and model, the same angles, scale and every other key. The one on top
    hides the other, which shows like a ghost once one of them is moved, and can be clicked, being
    an entity of its own. Two lights on one spot are both baked, and of two path nodes the game links
    only one.
  - Amber, **stacked**: one class and model (or the same brushes) on one spot, but turned another way
    or with another key, named in the tag: "stacked: entities 3, 4 (other angles)". A copy of an
    entity with a targetname says "no targetname", as Copy leaves it out.
  - Not tagged, as the game's own maps do them on purpose: two that each have another targetname,
    target or #set (an exploder and its broken version), two whose spawnflags never put them in one
    game (easy only and not easy), different classes on the same brushes, entities parked far outside
    the map, and lights, path nodes, waypoints and script_origins that differ in any other key.
  - The info card names the others on the spot and in which keys they differ, each a link that selects
    it, and **Select every extra copy** selects all but the first of the exact copies on every spot
    (brush entities or point entities, not ones with a targetname), ready for Delete.
  - An entity by itself: **model not in the paks**; **scale** of 0 or less; **no "model" key** on a
    class the game only finds through its model's .tik (it would spawn as an unseen Object);
    **unknown class**; **trigger with no size** (no brushes, no setsize and no targetname to set it
    off by); **no brushes** on a brush class such as func_crate; **no origin** on a crate, barrel,
    script_object or rotating door (the game turns it about 0 0 0; Class specs gives it one); and
    **target missing** on a spotlight (it is baked as a plain light) or on a trigger with no
    setthread. The info card says what the game or the compiler makes of it.
* **In the game** on a brush's info card (**N**): what it stops once compiled (players, actors,
  bullets, vehicles), its material, contents and surface flags, from its textures and face
  numbers as the built-in Compile reads them. Each face's own numbers and its shader's
  surfaceparms are listed under it.
* **Terrain streaks, as the game shows them**: terrain on a `clampmap` texture that
  reaches past its picture is drawn with the game's long bars in the **In-game look** (and
  when a page is first opened); the **Editor look** repeats the texture instead.
* **Legend** (`L` in the viewer, `F2` / Help → Legend in the launcher): what every
  colour, marker, path-node border and editor brush (clip, trigger, hint, vis,
  areaportal...) means.

**Moving and finding**

* **Two cameras:** Free-look (the Model Viewer's WASD fly, with `Q` / `E` tilt) and
  **Radiant-look**, which flies with MOHRadiant's own keys and right-drag. `V` switches
  between them. `U` takes the tilt off (where you look up or down stays), and `Alt+U`
  levels the view completely.
* **Click anything:** a face, brush, patch, model or entity.
  * `N` or `Ctrl+click` opens its card: every key, origin, angles, targets and targetnames,
    spawnflags, the `setsize` (taken from its brushes for triggers and doors) and ready-to-paste
    script lines.
  * `Alt+click` (or the Selection panel's **Same kind**) selects everything of the same kind: the
    same class, and for one with a model of its own (a `script_model`, a level script's spawned
    model) the same model too. `Ctrl+Alt+click` selects a whole path (a node's
    `target` chain, before and after it), and `Ctrl+Shift+click` shows a face's texture.
  * The Selection panel's **Same spawnflags** selects every entity of that class with the same
    spawnflags (every CRATE node, say). It shows only when the selected entity has some set (a
    `light` with LINEAR, a CRATE node).
  * **Same error**, there and beside **Copy** on the info card, selects everything with an error the
    selection has: what **Map errors** finds in brushes and entities (duplicate, same shape, same
    plane, stacked, no origin ...) and the AI path problems of path nodes (no paths, one-way, no
    angle, 48 paths full ...). It shows when something selected has an error, one thing or many,
    and says **Same errors** when there is more than one kind; its tooltip names them. An error of
    a brush selects brushes, an entity's own error selects entities. What is hidden is left out,
    and the note says how many. For duplicates it takes every copy: use **Select every extra copy**
    on the card to keep one of each.
  * **Select all brushes**, beside Copy on the info card with two or more things selected, selects
    every brush of every brush entity among them (or with a brush among them), such as several
    explosive barrels at once. The card of a single one has the button in its text.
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
  * The card also has **Light seams**, with **Select all** and **Fix all** (see
    [Edit map](#edit-map)).

It uses the same Python and packages as the Model Viewer, and both can be open at once.
Press `H` in the viewer or `F1` in the launcher for every shortcut.

**Planned:** following more of what a level script does as it runs, such as moving and removing the
map's own entities. So far it follows their `hide` / `show` at the start of the level.

## Edit animations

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

## Edit map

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
  too, with Edit map on or off, so Move, Trim origin, Yaw / angles and Edit parameters move, turn and scale them. **Save as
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
  * It isn't instant (about half a minute for m3l1b on 24 cores; Esc stops it, without asking). The result
    stays until the next Recompute vis, so after more changes, run it again.
  * On a `.bsp` it compiles the decompiled map, so some spots can differ a little from the
    `.bsp` even with no changes: run it once before editing to have something to compare with.
* **Light seams**, in the `$world` window (click the line under the map's name, "decompiled from the
  .bsp", or Find `$world`), is for places where two brushes meet in one flat wall and still show
  different light. The compiler works light out at points 32 units apart on each brush by itself and
  blends between them, so two brushes whose points don't line up come out different along the line
  where they meet.
  * **Select all** finds them all, on world brushes with the same texture on both sides, and selects
    those brushes. It compiles a copy of the map as you see it (bsp and light, about 15 seconds for
    m3l1b); a `.bsp` without changes is looked at as it is, at once. It works with Edit map off too.
  * The list under it has the strongest first, with the light on either side (0 to 255). A click on
    one selects its two brushes and flies there.
  * **Fix all** (Edit map on) cuts the brushes so the light runs on. It works out which cuts can give both
    sides the same light, tries many of them on copies of the map, compiled and measured, and keeps only
    what helps, round after round until nothing is left to gain. A cut that would leave a dark spot
    beside the seam counts as worse. A map like m3l1b takes two to four minutes on 24 cores. The cuts
    get caulk inside, everything seen keeps its texture, and one Undo takes them all back.
  * Now and then a weak one is left, where no cut helps. It stays in the list.
  * Neither button saves anything or changes the compiler's settings, and Esc stops both. To see the
    result, compile the map with light.
  * Brushes of doors, crates and other entities, patches and terrain are left alone.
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
  select again what was selected when it was made, so you can carry on fixing it. Each tool but
  Select has its own cursor in the view: a crosshair with the tool's button picture at its lower
  right (▭ ⇕ ✥ ✂ ▦ and a hill for Terrain), in a dimmer grey than the bright crosshair, so
  you can tell which one is on:
  * **▭ Draw brush**: drag on a floor, wall or ceiling to draw the outline on it, let go, move
    the mouse to set the height, click to make it (Esc or right-click cancels).
    * **Shape**: single brushes, ready-made groups of brushes or curved patches (listed below).
      The outline you drag is the shape's own (an octagon for an 8-sided prism, a circle for a
      cylinder).
    * **Freehand shape** draws any outline, then takes its depth like the other shapes.
      - Click each corner, or hold the button and trace: a corner is made where the line turns,
        and tapping Shift, Ctrl or Alt while tracing makes one where the mouse is. The two ways
        mix in one outline.
      - Close it by clicking the first corner (it turns green), double-clicking or pressing
        Enter. Backspace takes back a corner; Esc or right-click cancels.
      - Corners land on the grid (set it smaller for finer outlines) and sides may not cross.
      - A brush can't have an inward corner, so such an outline (an L, a star) is made of
        several brushes, as few as the cutting finds.
      - It draws on floors, walls, ceilings and slopes; Ctrl / Alt at the first corner turn the
        drawing plane, as for a box.
    * Two check boxes under the shape change how the drag works, and can be used together:
      - **radial draw**: the point you press is the middle, and the shape grows out from it all round
        (not for ramps, stairs, roofs, walls and others that point one way).
      - **cubical draw**: the shape is as wide, as deep and as tall as each other. The outline stays
        square, the height follows it while you drag, and the shape is made when you let go, with no
        height to set.
        Ramps, stairs and roofs rise the way you drag the farthest, and **Tab** turns them while you
        drag. It isn't there for the freehand shape and the flat terrain grid. The torus patch keeps
        its tube round and the tarp hangs only as far as its sag, so those two come out lower.
    * It gets the texture in the Texture box. **Browse...** picks one:
      - **Textures in this map** or **All textures**, then folder by folder as under `textures/`.
        The loose weather textures (rain, snow, drip, notexture) are in a *weather* folder and
        the window ones in a *window* folder.
      - A folder holding textures shows one of them on it; one holding only folders is a plain
        folder.
      - Type to search the folder you are in and everything under it. **← Back** returns.
      - Open it again and it is in the folder you last used.
    * The box says *Search for a texture* until one is chosen.
    * The list beside **Browse...** has the tool textures: caulk, hint, vis, skip, clip, playerclip,
      nodraw, trigger, origin and more.
    * **▭ Draw any axis** (beside *in entity*; click for **Draw XY**, **Draw XZ**, **Draw YZ**):
      any axis draws on the surface under the mouse, a slope too (the outline lies on the slope
      and the brush stands square on it); XY always draws flat, XZ and YZ upright (facing y or
      x), through the point clicked, then the mouse sets the depth.
      * With Draw any axis, hold keys while pressing on a face to turn the first plane off it,
        through the point clicked: **Ctrl** square to the face, standing up it; **Alt** square to
        it along its level line; **Ctrl+Alt** flat, level with the world. Without them the
        outline lies parallel to the face.
      * **Shift+click** only selects: it adds a brush to the selection or takes it out, and
        nothing is drawn.
    * **⧉ Match dimensions** (beside Draw any axis): with brushes selected, press it (it goes
      green), then click another brush or any entity, a script-spawned trigger too.
      * The selected brushes become boxes of that size, turned the way it is, each staying
        centred where it was, and keep their textures by the way each face now faces.
      * A brush gives its size along its own faces (the angles show in the Output); an entity
        gives the outer box the game sees for it, turned with its angles where the game turns
        it, and a path node its small cube.
      * **Shift+click** copies the model brush's exact shape (a clipped brush stays clipped)
        instead of a box; **Ctrl+click** also takes its Z position and **Alt+click** its X and Y
        position, by the middle of its bounds (the centre its info card gives). Hold two or
        three to combine them: Ctrl+Alt+Shift makes an exact copy right over it.
      * The one clicked is only read, never changed. One Undo; Esc or the button again
        cancels. Grey instructions show under the buttons meanwhile, and the button is
        greyed out until a brush is selected. **Trim** is greyed out until something it works
        on is selected: a brush or patch in Resize, a brush, patch or terrain block in Move.
    * Clicking the **shape** button pops the list out beside the panel, like the game cvars
      list, with a **filter box** at its top: type part of a name or a use (*roof*, *stairs*,
      *crater*), click a shape or use Up / Down and Enter (Esc closes). The list starts with the
      last 4 shapes you made (**Recently made**), then these groups:
    - *Basic solids (single brush)*: box, **freehand shape** (below), **polygon prism / cylinder**, **chamfered cylinder**,
      **bevelled box** (upright, upright and top, or every edge cut back by *bevel*),
      pyramid / cone, **frustum** (flat top, *top %*), **octahedron / diamond**, **spike /
      tetrahedron** (with a flat top: dragon's teeth), sphere, **capsule / pill**, **twisted /
      tapered prism**.
    - *Hollow and compound solids*: **hollow cylinder / pipe** (end caps), **hollow ring /
      tube**, **torus / donut** made of brushes, **star / gear**.
    - *Ramps and stairs*: **wedge / ramp** (a *low end %* above 0 makes a truncated wedge, a *flat
      top %* a landing), **ramp on 3 sides**, **outer** and **inner corner ramps**, **curved ramp**,
      **sawtooth**, **staircase** (to the floor or as slabs, with a common/clip ramp over the noses;
      *rises along* picks the longer or shorter side),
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

    A shape's **settings** show right under the **shape** button.
      - They change the outline while you set the height, and also the shape you just made, for as
        long as it stays selected and nothing else was changed since. It is built again in place and
        stays one Undo step (after a Save or Compile the change is a step of its own). Otherwise
        they are for the next shape, and a note at the bottom says so.
      - Type a number, or press Up / Down in the field (or the little arrows beside it), with Shift by
        10. Enter applies it at once. A setting that can't make the shape says why, and the shape
        stays as it was.
      - A dimmed number is worked out from another setting. **wall** and **opening radius** are two
        ways to give one measure: set either and the other shows what follows from it. **steps**
        and **step height** go together the same way.
      - *Round walls* (pipe, ring, n-sided room, brush torus): sides, wall or tube width, opening
        radius. The pipe and ring can leave sides out for a curved wall, and the pipe has end caps
        of their own thickness. The room has one or more doorways with their width and height.
      - *Archways*: **arch brushes** (how many the curve is made of, up to 64), opening, sides,
        arch height and sill, several openings side by side, or one anywhere along the wall. Window
        and door frames have the last two as well, and the porthole its radius and place.
      - *Stairs*: steps or step height, landing, step thickness, clip ramp. Curved and spiral ones
        climb to the left or right, and curved stairs and ramps go any angle round, more than
        a full turn too.
      - *Roofs*: where the ridge stands, an upright eave, and a gable of two slabs with or without its
        end walls.
      - *Walls*: a second thickness for L, T, cross and U walls, and where T and cross walls meet.
      - *Curved patches*: end caps and top width for the cylinder, base caps for the cone and dome,
        opening and tube width for the torus, bend and width for the pipe bend, and whether they
        face outward or inward.
      - A shape of one brush can have at most 256 faces, as the compiler has a limit.

    Shapes with a way round rise toward where the drag ends, along the longer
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
    * **mirror x / y / z** flips the selection across its middle (z: upside down): several brushes
      and patches, whole brush entities and the point entities selected with them all go together,
      as one piece. With **texture lock** on, the textures stay where they were on each face.
    * Every face's texture compiles where the view shows it, and changing one thing on a brush
      leaves the textures on its other faces alone, sides at 45 degrees included.
    * **Merge** (beside Split, on with 2 or more brushes of one entity selected, two of them
      touching or overlapping) makes them one brush where together they fill one shape with no
      dent or gap: boxes side by side, a brush inside another or poking out flush.
      - When they can't all be one, those that can are merged, so as few brushes as possible
        are left. Brushes that together make an L or a cross stay as they are.
      - Faces keep their textures. Only brushes with the same contents (solid, detail, clip,
        water...) are merged.
    * A brush entity's common/origin brush is left alone. One Undo step each, the pieces
      selected after.
  * **⇕ Resize**: drag a face of a brush to pull it out or push it in, along its own direction. The
    brush's corners show as white crosses: drag a **corner** or an **edge** to reshape the brush
    freely. It stays a closed, convex brush, and the faces keep their textures. On a patch, drag any
    **control point**. With **Grid** off, a face, corner, edge or point pulled close to a neighbouring
    brush lands exactly on it, however odd its place (a wall at 70.176, or a slanted one): the
    face it is flush with is outlined in green and named in the status line. The steps get
    finer as you move closer: 1 unit, then 1/2, 1/4 and 1/8. With Grid on, the grid step is
    kept to. The face under the mouse (the one a drag pulls) is outlined in green and,
    on a selected brush, filled green instead of red; the corner or edge a drag would take is
    outlined in green, its corners' white crosses turning green too (red when Ctrl+Alt would
    remove them). The keys held while you drag choose the way:
    - **Shift**: along the edge (left / right). An edge slides along itself, a corner runs along the
      one of its edges that lies most across the screen, and a patch point runs along its row.
    - **Ctrl**: across the edge, either way square to it: for a level edge, forward / backward (level
      with the world) or up / down. Which one is picked by the way the mouse first goes (up or down
      takes the edge up or down; across takes it forward or back) and kept for the rest of the drag.
      A corner or patch point goes forward / backward.
    - **Alt+Shift**: up and down.
    - **Alt**: split an edge. The new corner starts in its middle and is dragged at once.
    - **Ctrl+Shift** on a face: the whole face grows or shrinks in its own plane, every edge moving
      out or in by the same distance (an octagon stays an octagon). Press on the face away from
      its corners and edges. Moving the mouse away from the face's middle grows it, toward the
      middle shrinks it, and the faces beside it tilt to meet it.
    - **Ctrl+Shift** on a corner: every edge meeting it gets longer (or shorter) by about the same
      amount. The corner moves along the one line that stretches its edges alike (a pyramid's tip
      goes straight up or down); the other corners stay.
    - **Ctrl+Shift** on an edge: the edge gets longer or shorter, both its ends sliding along its
      line by the same amount, its middle staying put.
    - **Ctrl+Alt+click** a corner to remove it: the brush becomes the solid through the other
      corners (the corner is cut off flat). On an edge, its two corners join into one at its
      middle, so the faces beside it close up over it. It shows in red while hovering and as the
      new outline while the button is down; letting go makes it, a right-click keeps it.
    - **Ctrl** on a face: it and the opposite face move together, so the brush grows or shrinks
      from its middle.
  * **✥ Move**: move, trim and delete brushes.
    * **Dragging**
      - Drag a brush, patch or terrain block across at its height. Shift+click (no drag) adds a
        brush to the selection or takes it out, without going back to Select.
      - **Keys held while moving or placing** (read as they go down and up, here and in Copy and
        Modify's Add, Move and Copy; each change carries on from where it is, so nothing jumps):
        - **Shift**: straight up and down, X and Y stay.
        - **Ctrl**: along the normal of the face pressed on (out from that face or into it: a
          brush pressed on its side slides sideways, on a slanted face along the slant's normal).
        - **Alt**: across, keeping its current height (a plain Move drag does this too; Copy and
          Modify put things on the surface under the mouse without it).
        - **Alt+Shift**: across, back at the height where it started, so a brush lifted or
          lowered on the way returns to its own height while it keeps going across.
        - **Ctrl+Shift**: across along one axis only, X or Y, whichever the mouse goes along more.
        - **Ctrl+Alt**: stack, back over where it started, up or down; near a whole number of its
          own heights it snaps there, so it sits flush on top or underneath.
        - Terrain moves only across, in 64s (Ctrl+Shift keeps it to one axis).
      - A copy is made with Copy (Alt+C); Alt+drag no longer copies.
      - The outline of a brush being moved, copied or drawn is red where it is in the air and
        purple where it is inside the ground, a wall or another brush, with a yellow line where
        its sides cut those surfaces, so it can be lined up with terrain cell edges.
      - **Make material clips** (Editor and Modify, with an entity that has a model selected: one
        placed in the map, a static prop or one the level script spawns) adds solid brushes shaped
        on the model, of the material its surfaces have (woodclip, metalclip, glassclip...), turned
        like the entity. Each separate part of the mesh gets the convex brush that wraps it, so a
        wheel or drum comes out as a polygon prism and a slanted shield slanted; a part that leaves
        much empty room inside its wrapping (an L, a bent rod) is cut into several, a hollow hull
        such as a boat is walled so its inside stays open, and parts that fit one brush together
        are joined. A crate lid is one brush, a chair about ten, a Flak 88 gun, truck or boat some dozens;
        90 is the most for one model. Bolts and other tiny bits are left out. The material is the
        shader's surfaceparm, else a guess from the texture or model name, so look at what came
        out and delete any brush that is more detail than you want. One Undo; the new brushes are
        selected. A script_model stays solid as its own box; a static prop has only the collision brushes the paks keep for its model (if any), added when the map compiles.
        Two drop-downs beside the button (Editor and Modify share them): **accuracy**, 0% to 100%
        (90% is the default: up to 90 brushes; lower is fewer and bigger, 0% one box round the
        model; 95% allows several hundred; 100% is a thin brush for every triangle of the mesh with
        nothing joined and no limit, thousands for a vehicle) and **material** ("auto metal" is the
        surface's own, metal when it says nothing, glass for window panes and dirt for sandbags;
        "all metal"; plain "clip"; or any one material for every brush). Windows and other openings
        through a part (a gun shield's, a door's) are cut out, a window pane is a brush of its own
        with nothing reaching into it (at the lowest accuracies, with only a few brushes, a joined
        brush may), and a brush is not joined over an opening while the count allows. No part is ever left out to stay under the count: at a low accuracy the smaller
        openings are filled instead (only the bigger ones are kept open), so a big curved part
        such as a radar dish is always covered.
      - A selected brush is outlined the same way: red where it shows, purple where the world is in
        front of it (at any camera distance), and the yellow line where its sides cut the world,
        drawn over the red. The colours never mix: each point of an outline is hidden or shown.
      - Move, Resize, Draw brush, Clip and copies being placed go in whole units, or in the
        grid's size with Grid on: the size alone changes nothing while Grid is off. With Grid on,
        Move lands the low corner of what it moves on the grid, so a brush drawn off the grid
        is brought onto it by the first move and stays on it. Under Region,
        Move and Resize have copies of Modify's **trim step** and Display's **grid** (Grid XY /
        XZ / YZ / all, its size and **Grid +** on / off), Draw brush and Clip the grid ones: the
        same settings, moved either place. (A traced Draw brush outline is still straightened
        where it wobbles less than 8 units off a side with Grid off.)
      - Press on a brush that is part of a bigger selection and the whole selection moves (or is
        copied) together; an entity whose every brush is selected takes its `origin` key along.
      - Texture lock keeps the textures in place.
      - **Delete** (the key, or the button beside the selection) deletes the selected brushes,
        patches and terrain blocks; a brush entity whose every brush is selected is deleted as
        Modify deletes it (flagged DEL): its brushes go from the view at once, even when all it
        holds is its origin brush, and Undo or the DEL tag brings them back. Saving leaves it out
        of the file, with the Map Editor's heading line over it.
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
      - Move's Trim takes only brushes, patches and terrain blocks: with an entity selected
        too, it doesn't start and says so (take the entity out of the selection, or use
        Modify's **Trim origin**, Alt+T, for entities).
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
    on the surface it is over, on the grid, until a click puts them down; a drag still turns the
    camera. The held keys are Move's (Ctrl is Cmd on a Mac):
    * **Alt** keeps the copy at the height it has (the original's, while Alt is still down from
      Alt+C): it slides level under the mouse and ignores whatever is in front. **Ctrl+Shift**
      keeps it to one axis as well, and **Alt+Shift** keeps it at the original's height
      wherever it has been taken.
    * **Ctrl+Alt** stacks: the copy jumps back over the original and the mouse moves it only up
      and down. It snaps when it is close to a whole number of the original's height, so it sits
      flush on top (or underneath). Click while holding both.
    * **Shift** takes it straight up and down from where it is, **Ctrl** from where it is along
      the normal of the face under the mouse, out or back in, a yellow line back to the spot.
    * Before 1.0.350 Ctrl kept the height and Shift went along the normal; they now match Move.
    * **Turn** (Alt+Q) turns the copy 90 degrees about its middle so it lies the other way.
    * Modify's own **Turn** swings two or more selected entities 90 degrees about their common middle,
      their arrows (`angle` / `angles`) turning with them. It is greyed out until two or more are selected
      (one entity has nothing to swing round: use **Yaw**).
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
      wedges, stairs, roofs. Ctrl+click on another brush picks that one, Esc takes the points away to start
      over. Before the first point, Shift+click adds a brush to the selection or takes it out.
    * **Hold Alt or Ctrl** to see a slice right through the brush at the point under the mouse, before any
      click and without finding points on its faces. A click puts the slice down; then Enter,
      Shift+Enter and Tab work as for any cut. With no brush selected, the brush under the mouse is
      the one shown cut, and the click selects it. The help under the tools lists each of these keys.
      - **Alt**: on the world's own x, y or z plane that looks most upright on the screen: a
        clean vertical slice as you look at it.
      - **Ctrl** (or **Alt+Shift**): the same, the plane that looks flattest: a horizontal slice as you
        look at it. That is a level cut, or, looking steeply down, one straight down that runs
        from left to right on the screen.
      - **Ctrl+Alt**: exactly along your line of sight, upright on the screen
        (**Ctrl+Alt+Shift**: flat on the screen).
      - These slices never lie in the face under the mouse, which would cut nothing off. On a
        floor or the top of a crate Ctrl cuts straight down, from left to right; on a side seen
        at a low angle Alt cuts across that side.
      - Ctrl alone shows its slice only over the brush being cut. Over any other brush there is
        none, and a Ctrl+click picks that brush instead.
    * Brushes with many faces meeting at very shallow creases (the Make material clips brushes, for
      one) cut anywhere: a cut is checked again exactly before it is refused.
    * **Cut intersects** (beside the 2 points button, on with 2 or more brushes selected) lets
      the brush selected first cut through the others, one Undo for all of them. Select in that
      order: the Select tool, click the brush that cuts, then Shift+click the ones it cuts, then
      pick Clip.
      - The first brush keeps its shape. Every brush selected after it loses the part of it
        that lies inside the first. Select a big brush first and a small one poking into it is
        cut back to its face; select the small one first and it cuts a notch out of the big one.
      - A brush that can't stay one brush once cut (a notch, an L, a hole right through) becomes
        the few pieces of it that lie outside, as MOHRadiant's CSG Subtract does. The biggest
        piece is taken off first, which keeps the pieces few and large.
      - A brush wholly inside the first is deleted. It is kept, and the message says so, when it
        is the last brush of a brush entity (delete the entity in Modify instead).
      - With three or more, each brush is cut by every brush selected before it, so nothing
        overlaps afterwards. A selected brush entity counts as one: its brushes cut together
        and don't cut each other.
      - The brushes that cut stay first in the selection, so pressing the button again works the
        same way. The new faces get the texture Clip gives a cut face. Pairs that only touch,
        patches, terrain blocks and origin brushes are left alone.
  * **▦ Texture**: a click selects the face it lands on (Ctrl+click: the whole brush), for
    **Fit** (once across the face), turn ⟲ ⟳, mirror, shift, scale up or down, or **Natural**
    (reset). Quick clicks show at once and are made as one change, one Undo step, when you stop.
    * **Seamless** (after **×2** and **÷2**) runs one texture on over the selected faces that touch,
      as if it were one sheet folded round the corners.
      - Click the face that already looks right, Shift+click the ones that should follow it, and
        press the button. The first face stays as it is; the others take over its scale, turn and
        mirroring.
      - It needs two or more faces with the same texture that touch along an edge, and is greyed
        out otherwise and for `common/` tool textures.
      - The front of a pillar or a thicker piece of wall doesn't touch the wall behind it. Select
        its narrow side face too, and the texture goes round by way of that.
      - All the way round a closed room the widths are stretched by up to 15% so the last corner
        meets too. When that isn't enough, one corner keeps a step, and the note at the bottom
        says so; select another face first to move it elsewhere. Door and window reveals a few units
        deep often keep one. Pieces of one flat wall always meet.
      - Slanted faces round a bend keep their boards level and meeting. The grain between the
        boards shifts a little there. Select the faces below them too if those should follow.
    * **mirror ↔ ↕** (after **Same faces**, on its row) mirror the texture left-right or
      up-down about the middle of the face, so it shows the same part of the picture the other
      way round. Use them on writing that reads backwards, such as one side of a crate.
      - Left-right is the picture's own, whatever its turn; up-down is the same as left-right plus a half turn.
      - A face is flat, so these two are all there are (no x, y, z as for brushes).
      - They work on every face selected. Ctrl+click or Same faces picks the faces that already
        read right as well, and those would come out backwards, so click only the backwards
        face. (With plain positive scales the texture reads backwards on a brush's -x, +y and
        bottom faces.)
      - Mirroring twice gives the same numbers back.
      - **Fit** keeps a mirror (and a face that reads right through a scale below 0, as on EA's
        crates, keeps reading right).
    * **Rotate** and **Slide** (one at a time) turn or slide a face's texture by any amount with
      a drag on the face. With several faces selected (Shift+click, or Same faces), a drag that
      starts on one of them moves all of them: Slide by the same distance, Rotate by the same
      angle about the middle of the face pressed, as one Undo step. They go off when you leave
      the Texture tool.
      - **lock slide ↔ / ↕** (on the Same faces row while Slide is on) keeps a slide to the
        picture's left-right or up-down on the face pressed, as the ← → or ↑ ↓ shift buttons move
        it; its other shift stays exactly as it was. Every other face the drag moves takes the same
        move, so faces side by side stay lined up (on a box, lock up-down on a side moves the
        sides and leaves the top alone).
      - The directions are the picture's own: on a texture turned 90 degrees, ↔ runs up and down
        the wall.
      - One lock at a time; press it again to slide freely. Turning Slide off takes the lock off.
    * To lay a texture, take one with the eyedropper or **Alt+click** (or choose one with
      **Browse...** or *- tool textures -*, which also puts it on the face selected): the panel
      then shows **Holding** *texture* with its scale, rotate and shift, and each click lays it
      on the face clicked (Ctrl+click: every face of the brush; patches and terrain patches
      too) until **Let go** or **Esc**. A brush's **surface content** and **surface flags** come
      along: see the eyedropper below.
    * **Selecting several**
      - **Shift+click** adds the face to the selection or takes it out, on the same brush or
        another one.
      - **Ctrl+Shift+click** adds or takes out a whole brush.
      - A patch or terrain block is always taken whole.
      - Neither click lays a held texture. The face buttons and Tiling change every face
        selected. A chosen texture also goes on any patches and terrain blocks selected.
    * What a click will select or lay is outlined in yellow under the mouse: the face, the whole
      brush while Ctrl is held, the whole patch, or the terrain patch (512 x 512 units).
  * **Texture box and eyedropper** (with Draw brush, Texture and Terrain, the tools that use a
    texture): the box is the texture new brushes get, the one the Texture tool holds, and
    terrain *paint texture*'s paint.
    * The **eyedropper** (the pipette beside *- tool textures -*, green while it picks) takes
      the texture of the next surface clicked (a brush face, a patch, a terrain patch or a
      `.bsp`'s own surface) into the box; with the Texture tool it is held, with its tiling, to
      lay with each click. The surface it will take from is outlined in yellow under the mouse.
      A drag still turns the camera; **Esc** or the button again cancels. The held tiling is laid
      so the picture sits on a face as it did where it was taken (a copy of a brush looks the
      same): the shift moves by the difference between the two faces' middles, for faces facing
      the same way. The panel's *line up with where it was taken* box turns that off, for the very
      same numbers (faces side by side then carry one picture across). The eyedropper, Rotate and
      Slide are never on together.
    * From a brush face it takes the **surface content** and **surface flags** too, and so does
      Alt+click. The panel names them (*weaponclip detail translucent · metal*, say).
      - **Ctrl+click** lays them on the whole brush, just as they were taken. So one helmet's
        `common/weapon` clip, taken and Ctrl+clicked onto another's `metalclip`, makes the two
        clips alike in one step. It works on a brush that has the texture already, too.
      - For several brushes at once: select them, take the texture, then **Apply** (one Undo).
        Selecting a brush puts its own texture in the box, so take the texture last.
      - A click on **one face** lays only *no marks*, *slick* and *no fall damage*. Detail, what
        the brush stops and its material belong to the whole brush, and one face with others could
        turn a wall into detail.
      - A detail brush's content on a wall that blocks vis makes the wall detail, and an outer wall
        would then leak. The message says so when it happens; **Surface content** *solid* sets it
        back.
      - Untick *its surface content too* in the panel to lay the texture and tiling only, as
        before: the brush stays detail or solid as it was.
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
    * With **texture lock** on, each turned face's texture turns with it: its shift, rotate and
      scale are worked out again so every point of the face shows the same part of the picture as
      before (exactly for turns about the face's own line, such as every Alt+Q; as near as the
      .map's texture format allows for a slant). Copies turned with Alt+Q keep theirs too.
    * With the mouse: **⟳ Rotate** draws a circle round the selection facing you (drag inside it
      to turn it about the line you look along, Shift+drag tumbles it), **⊕ Axes** three rings
      for the world's X, Y and Z (drag one to turn about it).
    * Whole degrees, Ctrl for 15s; the angles show the turn as you drag, and letting go makes it
      (one Undo, Esc cancels).
    * They turn about the selection's middle; an entity with all its brushes selected turns its
      origin key too. Terrain blocks don't turn.
  * **Terrain textures** (Texture tool): a click on terrain picks the 512-unit patch under it,
    framed in yellow.
    * The **face** and **shift** buttons then work on that patch alone: **⟲** **⟳** turn its
      texture and the two Mirror buttons mirror it about the patch's middle, so a border or corner
      piece stays in its square; **×2** **÷2** change the *size* number; the arrows move it 8 at
      a time; **Fit** lays it once across the patch; **Natural** is no turn or shift at the
      texture's own size.
    * Ctrl+click (no texture held) or **All patches** works on every patch of the block.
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
    - A plain brush made a crate: select it, type `func_crate` and press Enter, then set its
      `debristype` in Class specs. Several brushes selected become **one** entity, so make
      separate crates one at a time.
    - The new entity gets an `"origin"` key at the middle of its brushes (of its origin brush,
      when one is selected too), as EA's maps give every brush entity, and so does one made with
      **New**. The game turns a brush entity about its origin: a crate wiggles there when shot.
      With no origin it turns about the world's 0 0 0, so a crate far from there jumps about.
    - A `func_rotatingdoor` gets one only from an origin brush, since its middle isn't its hinge.
    - An origin brush moved (**Move into**) or drawn (*in entity*) into an entity that has an
      origin key moves the key to the origin brush's middle, which the compiler uses.
    - **worldspawn** (first in Browse... when a brush entity is selected) does the opposite: the
      entity's brushes go back into the world, where you see them, and the entity is deleted with
      its keys, as Modify's Delete deletes one. Undo puts it all back (its DEL tag in Modify brings
      back the entity only, and its brushes stay in the world too). An
      origin brush goes with the entity, since the compiler takes none in the world. A brush
      entity's brushes block no vis; in the world a solid one does, so set **Surface content** to
      detail to keep it that way.
  * **Same faces** and **Apply** (Draw brush and Texture tools; Terrain has Same faces only):
    the **Texture** box shows the texture of the face selected.
    * **Same faces** (beside Region) selects, on each selected brush, every face wearing it;
      brushes without one leave the selection.
    * Put another texture in the box (type it, **Browse...** or *- tool textures -*) and
      **Apply** (beside the eyedropper) lays it on everything selected, as one Undo. So
      `common/nodraw` faces become `common/caulk` on many brushes at once.
    * A face given another texture this way drops the surface flags its old shader had put on it
      (such as nodraw), and of its contents keeps only *detail* and *structural*. A texture the
      eyedropper took brings its own (see the eyedropper above).
  * **Surface content** (under Classname, with brushes selected): whether they block vis, which
    is what `r_showtris` culls by, or are water.
    * **solid: blocks vis** makes structural walls; **detail** and **detail translucent**
      brushes are as solid to walk into and shoot but hide nothing; **as the texture says**
      clears the setting.
    * It goes on every face of every selected brush (one Undo).
    * The compiler reads a brush's contents from its first face, so when that is a see-through
      or non-solid tool texture (`common/nodraw`) a textured face is moved to the front, and the
      brush's face numbers change.
    * Textures that are see-through themselves (fences, glass) and brush entities block no vis
      whatever is chosen.
    * **water** makes the selected brushes water that works in the game: players wade in it and are
      slowed, and shots splash.
      * Draw a brush that fills the pool from its floor to the surface, then choose water. Compile
        puts it in the game.
      * Water can't be solid, and a setting can't take a texture's solid away. So faces with a
        solid texture become `common/nodraw`, and the top gets the water texture in the Texture
        box, else `misc_outside/canal_sludge`. A water texture already on a face stays. Put any
        other water texture on the top afterwards (in *Browse...* they are mostly in
        `misc_outside`: river, pond, deepbluesea...). `canal_sludge` is a thin green film, hard to
        see in a dark place.
      * A brush of nothing but `common/nodraw` becomes water nobody sees, for a surface drawn some
        other way.
      * The list says *water* for a brush whose texture makes it water, as in the game's own maps.
        *(solid water)* means a solid face, such as caulk, keeps everybody out: choose water.
      * A player keeps 80% of his speed 30 units deep and a third of it 120 deep. Up to 16 units
        deep, steps sound like a puddle.
      * It has no current of its own. A `trigger_push` in the same place carries players along.
      * To change it back, Undo, or put a solid texture on every face.
    * **slime** and **lava** are water with one more setting, which none of the game's own maps
      use. Slime leaves a player a tenth of his speed, lava is like water, and AI can't see
      through either. Neither hurts or tints the view: add a `trigger_hurt` for that.
    * Water can move, for a room that floods: make the brush a `script_object` (Classname) and move
      it from the level script. Leave it solid there (it doesn't push players). With `notsolid` it
      is no longer water.
      * Draw it inside the room, where the water should end up, and let the script lower it under
        the floor when the map starts. Drawn under the floor, the map leaks.
    * **Recompute vis** or Compile shows the result; Save as .bsp does not keep it.
  * **Surface flags** (under Surface content): what a shot, a footstep or a slide finds on the
    selected brushes.
    * A **material** list (paper to carpet; *as the texture says* names the texture's own, rock
      when it has none) goes on every face of each brush, as the compiler gives a brush the
      material of all its faces. A texture with a material of its own and a second one on the
      faces is warned about: the brush then matches none of the game's sounds.
    * **no marks**, **slick** and **no fall damage** go on the faces selected with the Texture
      tool, else on every face. One the texture gives already shows ticked and greyed: a face's
      number adds to the texture's flags and can't take one away.
    * A line says what the brush stops in the game and its material, with a note when the
      contents number makes it stop more than its texture (a decompiled clip given another
      texture keeps its old one's solid and playerclip: *as the texture says* takes them off).
    * Set them after a new texture: a new texture drops the flags and contents the old one
      gave (only *detail* and *structural* stay), except that an invisible clip given another
      with no material of its own keeps its material and *no marks*. One Undo.
    * A walk-through clip that still rings like metal: select a metal clip, **Texture** tool,
      `common/weapon`, **Apply**. It stops bullets only and keeps its metal. On a static
      prop's clip (a helmet's), the compile keeps it in place of the prop's own.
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
    entity; with every brush of an entity selected, the world takes them all and the entity is
    deleted, as Classname worldspawn does. The list starts on the entity that can't give its brushes away (every one of its
    brushes selected, an origin brush's own entity say), else on the one selected first, and on
    *the world* when one entity's brushes alone are selected; each
    entity is named with its targetname, and a pick stays while the same brushes are selected.
    No other entity is left with no brushes, and terrain stays in the world; one Undo.
    Brushes keep the place Modify has moved their entity to.
    **New**, beside it, makes the selected brushes a new `script_object` entity of their own (taken out of
    the ones they are in now), so a copied origin brush can belong to its own entity, not the one it was
    copied from; give it a targetname, then Move the model's clip brushes into it.
  * **func_beam** (one beam selected: the map's, or one added in Modify): a *func_beam: the beam*
    section with all its keys (`endpoint`, `target`, `color`, `alpha`, `endalpha`, `scale`,
    `numsegments`, `minoffset`, `maxoffset`, `overlap`, `life`, `delay`, `shader`, `damage`, the
    sphere keys, `angles`) and its START_ON / PERSIST / WAVE / NOISE flags. The beam is drawn
    from its origin to its endpoint (or its target) the way the game's additive `beamshader`
    does (a colour of 0 0 0 shows nothing). A new beam starts with
    numsegments 1, alpha 0.4, scale 1, color 1 1 1 and its endpoint at its origin. Level-script
    beams are drawn too (read only). Save .map and Compile print a yellow note when the map
    holds a func_beam: in original Allied Assault a save made while one exists crashes on load.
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
    * **"angles" turn it** (a note over Class specs): the game turns a brush entity by its `angles`
      (pitch yaw roll) about its origin when the level loads, on top of the way its brushes lie in the
      map. It is drawn like that here, in a `.map` and in a `.bsp`.
      - **Take the angles away** drops the key, and the brushes stand as the map has them. This is the
        one for an entity whose brushes were turned already: the key would turn them once more.
      - **Put the turn into its brushes** turns the brushes themselves and drops the key, so it looks
        the same and can be moved and reshaped. A script that reads or adds to its angles then finds
        0 0 0.
      - Until then Move, Resize, Clip, Trim, Rotate, Copy, Slide and Seamless leave it alone and say
        why. Textures, contents, keys, Delete and Modify's Move work.
      - Modify's **Yaw**, angle boxes and rings leave a brush entity alone, so they can't add the key.
        **Turn** (Alt+Q) turns one with its brushes.
      - `angle` is another key: the way a door opens or a ladder faces. It isn't drawn as a turn, and
        Yaw and the yaw box do change it.
      - Compile to see it in the game.
    * **No "origin"** (a warning over Class specs): a `func_crate`, `func_barrel`,
      `script_object` or `func_rotatingdoor` with no origin key and no origin brush, such as a
      crate made before 1.0.375. The game turns it about the world's 0 0 0, far from itself.
      - **Origin at its middle** writes the key into the map (Undo puts it back). With several
        selected it is **Origin at their middles (n)**, rotating doors left out.
      - **Select all (n)**, beside it, selects every entity in the map with the warning.
      - **Every crate and barrel (n)** does all of them in the map at once (shown when that is
        more than the selection).
      - A door needs an origin brush at its hinge instead (Move one into it), or the hinge point
        typed in its **hinge origin**.
      - Compile to see it in the game.
    * **wiggle origin** (a crate or barrel), **turn origin** (a script_object) or **hinge origin**
      (a rotating door), under the class's own keys: the point the game turns it about, as x y z
      where it is drawn.
      - It shows the origin key (bold), the middle of its brushes when there is none (Enter gives
        it that one; a door's is left empty), or, greyed, its origin brush's middle, which wins
        over any key.
      - Enter writes the key into the map, empty takes it away, and clicking away from the
        field sets it too (after a drag in the view ends). Its brushes stay where they are: only
        the point moves. After Enter the field stays selected for the next value.
      - A bullet tilts a crate a few degrees about that point. At its middle it wobbles in place,
        at its base it rocks on the floor, raised its bottom swings sideways more, and set to one
        side it bobs up and down. A door at its middle would spin like a revolving door.
      - The `origin` under *more* (which moves the entity, as Modify's Move does) is left out for
        these classes.
    * Keys that take one of a few values list them in their tooltips: `debristype`,
      `barreltype`, `doortype`, `angle`, `multifaceted`, `damage_type`, a `func_useanim`'s
      `camera`, `trigger_music`'s moods, and `spawnflags` (the class's own bits, the ones every
      class has, and which are on). More info's Class specs table lists them too for the class's
      own keys (`debristype`, `doortype`...). Each key's description is its own class's.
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
      - For the whole 512 x 512 cell instead, hold **Ctrl**.
      - Hold **Alt** for less: near a corner point, that point alone (marked with a small
        diamond); on the outline of a cell, that 64-unit edge; else the one triangle under the
        mouse. Blocks that share those points move with them. Raising a single point stops at
        even heights, which a `.bsp` holds exactly, and Output shows the height.
      - With two or more blocks selected, a press on one of them shapes across all of them,
        shared edges moving together, and Ctrl takes the whole of every selected block.
      - Otherwise only the block under the mouse changes (**Join edges** closes a step left
        against its neighbours).
    * **Paint texture**
      - It gives a terrain patch (512 x 512) the Texture box's texture.
      - Holding **Ctrl** shows every triangle of the 512-unit cell under the mouse, the cut-away
        ones too, and **Ctrl+click** textures the whole cell and draws all of it again.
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
      - The cell under the mouse and its holes are outlined in yellow. A click fills every hole
        in it at once, and a drag fills every cell with holes whose middle is in the area.
      - The **Fill holes** button fills every hole in all the selected blocks at once.
      - With *reshape to meet the ground round it* (on at first) the ground that was cut away
        gets heights worked out from the drawn ground round it, all the cells together, so they
        meet it and each other without steps; a neighbouring block's edge takes the same
        heights.
      - One Undo step each.
    * **Fill gaps**
      - This adds new terrain where there is none, unlike filling holes. Select the cells round
        some gaps and press it: it fills every empty square they close in and every notch one
        cell deep (squares open to the outside stay empty).
      - New cells meet the ground round them exactly at their edges and carry its slopes and curves
        on across, so a slope or bowl comes out true (a hill hidden wholly inside a big gap can't be
        guessed). They take the texture of the cell beside them, lined up across the seam (or the
        Texture box's).
      - Each fill is one Undo step, and the new cells are selected.
  * **Shift+click** adds what is under the mouse to the selection or takes it out with
    **Select**, **Resize**, **Clip** (before its first point), **Move**, **Texture** and
    **Terrain**.
    - In **Terrain**, Shift only selects: terrain blocks, or a brush to join terrain to (on a
      `common/` tool face the terrain behind is picked instead). No shaping, painting, cutting or
      filling happens while it is held. *Draw a new block* is the exception, where Shift raises the block.
    - In **Resize** and **Move**, a Shift+drag is still the tool's own. **Esc** lets go of the selection with every tool,
    also straight after using one of the panel's drop-downs or check boxes. What the Editor adds
    or changes counts as a **New brush** until it is saved or compiled: with New brushes off in
    Show it is hidden, and Output says so after each change.
  * **Terrain to a brush**: select the brush as well as the terrain (Shift+click both) and
    **Join edges** or **Fit to neighbours** bends the terrain edge that runs along the brush to
    the height of its top edge (within 32 units across; slopes included).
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
  are kept by Modify's recovery file, and Save as `.map` keeps them to carry on later. The
  recovery file is written a moment after each change, and at least every 4 seconds while
  you keep changing things.
* **If the 3D view ever stops** (out of memory, a graphics driver fault), the program opens it
  again by itself, says why in the Output pane, and offers the unsaved work back: choose
  **Restore**. Work too big for one recovery file (over about 60 MB, or 500,000 changes) keeps
  the last copy made.
* **Save your map** is a window that comes up by itself when unsaved work could be lost, with
  **Save as .map** (a new file: the map you opened stays as it is) and **Later**. It asks when
  the 3D view uses 60% of the memory the browser allows it, and again at every further 10%
  (it lists the steps: save, open the saved `.map` with **File → Open File...**, carry on there
  with fresh memory; with nothing unsaved it only says to open your map again);
  once your work has been restored after a stop; when a recovery copy can't be kept; and again,
  saying why, when a save chosen in it couldn't be made.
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
       changed), detail as structural, and **Light detail**: the units between the points light is
       worked out at. It starts at 32, as in the game's own maps, and nothing is passed to the
       compiler then. 16 and 8 give sharper shadows and far fewer light seams, and a bigger `.bsp`
       (m3l1b: 11 and 15 MB instead of 10). It is passed to bsp and light both (`-samplesize`),
       also when typed in one of the boxes for more switches.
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
     * The Save box starts in the folder you compiled to last time. If you have deleted that
       folder since, it starts in the nearest folder above it that is still there, and the
       deleted one isn't made again.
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
  then offers to open the new `.bsp`, with its baked light. **Esc** or **Shift+Esc** (in the launcher
  or on the page) or F9 again stops it, after asking: no `.bsp` is written, and the `.map` it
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
  models' collision brushes from the paks so they are solid in the game (a prop's collision
  brush retextured in the map, for one that stops bullets but not feet, is kept in place of the
  paks' own), light bakes the
  map's lights and the sun and sky into lightmaps and the light grid, lights the static
  props vertex by vertex, and terrain is compiled with its holes. If the map leaks, the Output pane says so and a red line on the
  page runs from the void to the entity it reached.
* Saving works as in Modify: Save as `.map` and Save as `.bsp` always write a new file,
  never over the map you opened.

Every map page carries the editor, so turning Edit map off just hides the Editor section
(Modify goes back to its place) and stops brushes, patches and terrain being picked for
editing; changes already made stay and still save and undo. A `.bsp` / `.map` dropped on
the RUN file opens with Edit map as you last left it.
