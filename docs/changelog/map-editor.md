# Map Editor

The map editor changes a map or starts a new one. It is a mode of the Map Viewer, not a
program of its own: **View → Edit map** (the **✎ Edit map** button beside Help,
`Ctrl+Shift+E`) turns it on or off, the choice is kept in the Map Viewer's settings
(`editor_mode`), and the open page switches in place: every map page carries the editor's
code, dormant, and `setEditorMode(on)` (run in the page by `App._editor_set`; `#edit=1`
in the URL a page is opened with) shows or hides the Editor section, moves Modify under
it or back, and turns the editor's picking and marks on or off. Nothing is rebuilt or
reloaded. The Model Viewer's **Edit animations** works the same way. With it off the
window is the Map Viewer exactly, but for changes already made, which stay and save. (It began as a fourth program behind the RUN
menu with its own settings, logs and folders; those were folded into the Map Viewer.)

## Files

| Path | Role |
|---|---|
| `bin/mohaa_map_edit.py` | The editor mode. `EditApp` subclasses `mohaa_map_launcher.MapApp` and is the class the Map Viewer runs (`mohaa_map_launcher.py`'s `__main__`). `EDITOR_LABEL` gives the window its View → Edit map item and button (`App._editor_set`, `_editor_hash`); a cached page is reused only when it is newer than the editor's own files too (`_html_current`). Always: the File menu (New map..., which turns the mode on, and Compile map...), the level script's reading and saving (`_edit_scr_*`), the texture browser's list and pictures (`_edit_texlist`, `_edit_tex`), the recovery file and close question with brush changes (`_modify_backup`, `_close_ask`) and its page messages (`_page_message`). |
| `bin/mohaa_map_editor.js` | The editor's page code. `mohaa_map_view.py` inlines it in every page at the `__EDITOR_JS__` token, at the end of the page script just before `main()` runs; it reads the page's globals and wraps some of Modify's functions (`modTakes`, `modDrawn`, `modBox`, `modPlaceAt`, `doorXf`, `modSets`, `modMapText`... reassigned, each calling the page's own), which is how brush entities join Modify. Its brush, patch and terrain section edits the map's text and rebuilds the scene from it. Dormant until the page's mode is on (`EON()`, `edMode`, registered in `__EDITHOOKS__`): off, `modTakes` takes no new brush entity, `edPickSync` selects nothing and `edMarks` draws only the leak trail; the rows and edits already made keep working. |
| `bin/mohaa_light_seams.py` | Light seams: finds where baked light jumps between two brushes and tries the cuts that even it out. |
| `bin/mohaa_compile.py` | Compiling: the game folder for ommap, its steps, the `.bsp` and `.lin` written beside the map. |
| `bin/ommap/<system>/ommap` | The compiler, built from `tools/ommap` by `tools/build_ommap.py`. |
| `tests/mohaa_harness.py`, map editor section | New map's room and its check, page names, the editor's code (dormant) in every page, the toggle switching the open page without a rebuild, page messages, which `.scr` the page may write, the Linux pane's early messages, the launcher's side of brush editing (the recovery copy of brush-only work and its check, texture names refused, the close question), and (with `MOHAA_GAMEFOLDER`) a door written into m4l0's `.bsp` keeping its brush model. |

| | Edit map |
|---|---|
| Settings, logs | the Map Viewer's (`editor_mode` in its settings) |
| Built pages | the Map Viewer's own (`<stem>_<kind>_view.html`); one page for both modes |
| New maps | where the user chooses; the file box starts in `output/my_maps/` |
| Unsaved Modify work | `output/modify_recovery/`, the same file in both modes, brush changes included; **File → Clear unsaved geometry** removes the brush changes of every map |

## The page

- Save as `.map` lights up for brush, patch or terrain changes alone, not only for
  entities (`edSaveButtons`, after Modify's own render); Save as `.bsp` stays greyed and
  its tooltip says why.
- An **Editor** section at the top of the panel (New map..., Recompute vis, Compile...), with
  **Modify** moved up under it. Its line names the map being edited and says that Save as
  writes a new file, never over it.
- Everything else is the Map Viewer's page. Modify's adding, moving, trimming, deleting,
  spawnflags, path making, AI routes, unlimited Undo, recovery and Save as `.bsp` / `.map`
  are described in [map-viewer.md](map-viewer.md) (Modify).

## Brush entities

Selecting one of the map's brush entities (a door, a trigger, a ladder, a `script_object`
...: not the world, a `func_group` or detail, a static prop or what the level script
spawns) gives it a Modify row, as a point entity gets one in the Map Viewer, so Edit
parameters, Move, Trim origin, Delete (DEL) / Restore, Undo and the exact origin in Edit
parameters work on it as a whole. Copy takes point entities only.

- **Its place is its origin.** In the game a brush entity's model is drawn and collides at
  its origin plus the model's bounds (`SV_SetBrushModel`; `Entity::setModel` for a `*N`
  model). The compiler writes an origin for one with an origin brush (a door's hinge);
  in the retail maps every brush entity has one. One without (a hand-made `.map`) is 0 0 0:
  its row gets an origin at the middle of its brushes (its anchor), so moving it works as
  for any entity.
- **Drawn where it is now.** Its faces are moved as an open door's are (`entPose`, with the
  row's offset added to `doorXf`), so it is picked, selected and labelled where it now is;
  DEL hides its faces. Modify draws no box of its own for it.
- **Saved as the file holds it.** Save as `.bsp`: the entity's keys with origin = the
  origin it had plus the offset (or the offset alone when it had none, left out when it
  is 0); `write_bsp_entities` keeps its `"model" "*N"`, which the decompiled `.map` the
  page reads doesn't carry. Save as `.map`: its brushes and patch control points moved by
  the offset, with each face's texture shift changed so the picture stays where it was
  (texture lock, from `QuakeTextureVecs`); the origin key only where the map had one. A
  brush entity holding a terrain block isn't moved (Save says so).
- Checked on m4l0 and mohdm6: a `func_rotatingdoor` and `trigger_use`s moved 48 units and
  up 8 come back from the saved `.bsp` at exactly that place in the Map Viewer, keeping
  their brush models; on a hand-made `.map`, a moved door's faces give the same texture
  coordinates at the moved corners as before, to the texel.

## The level script

**Edit script here...** on the Level script card (the "level script" link at the top; a map
without a script has a "start one" link in the Editor section) opens the map's `.scr` in a box over the view
(the file beside the map: `maps/dm/mohdm6.bsp` -> `maps/dm/mohdm6.scr`; when there is none,
a starting script with `main:`, `level waittill prespawn`, `level waittill spawn` and
`end`). Tab types a tab, Ctrl+S saves, Esc closes (asking first when there are changes).

- The launcher reads and writes it (`mohaa-edit-scr-load`, `mohaa-edit-scr-save`): only
  for the map it has open, from disk, a `.bsp` or `.map` (a map from the paks is a copy in
  the workspace: save it with Save as and open the copy). Up to 4 MB, single-byte text
  (the game reads scripts so), no NUL. Written atomically with the old file kept as `.bak`,
  in the line endings it had (`\n` for a new file), read back and compared.
- Then the page is built again (`mohaa-edit-scr-reload`: the page is closed and opened,
  as Rebuild does, since the map's `.scr` is one of the files it is built from), so what
  the script spawns is redrawn. Modify's unsaved work is kept by its recovery file and
  offered back; the camera goes with the reload request and is handed back when the new
  page says it is ready (`mohaa-edit-ready`, `MOHAA_EDIT_CAM`).

## Tools in the view

The Editor section's tools (`EDTOOLS`, `edToolHtml`) work with the mouse in the 3D view;
each drag is drawn as outlines (`ED.prev` in `edMarks`), snapped to the grid and written
on release as one text change (one Undo step).

| Tool | What it does | Code |
|---|---|---|
| Select | picks brushes, patches, terrain blocks, entities | the page's own picking |
| ▭ Draw brush | outline on the surface under the mouse (the shape's own, `edOutline2D`), then height, then click. Brushes: box, 3- to 16-sided prism, pyramid / cone, wedge, sphere; patches: cylinder, cone, sphere, dome, pipe bend, and (`edShapeMore`) frustum, diamond, spike, bevelled box, wedge with low end and landing, 3-sided and corner ramps, staircases, spiral staircases, gable / hip / gambrel / mansard roofs, archways, window frames, rings, L / T / cross walls, torus, vault, bevel / cove, trench, S-curve, tarp (curved ones built on z and turned to the face drawn on; a cone or dome drawn downward hangs) | `edDrawDown`, `edShapeMore`, `edLoc`, `edHullB`, `edAddBrushes`, `edShapeFaces`, `edPrismFaces`, `edPyramidFaces`, `edWedgeFaces`, `edSphereFaces`, `edPatchShape`, `edPatchCone`, `edPatchElbow`, `edDrawMake` |
| ⇕ Resize | a face along its normal; a corner or edge anywhere (convex hull of the corners, textures from the nearest-facing old face), with Shift along the edge, Ctrl across it, Ctrl+Shift the whole face's edges together; Ctrl on a face pulls it with the opposite one; a patch control point | `edResizeDown`, `edGrabAt`, `edGrabDown`, `edAlongDir`, `edScaleTarget`, `edScaleFaceDown`, `pointDrag`, `hull3`, `facesFromCorners`, `edCornerMarks` |
| ✥ Move | a brush, patch or terrain block; Shift up and down; Alt a copy | `edMoveDown` |
| ✂ Clip | two points and the eye make the plane (a third tilts it); Enter, Shift+Enter split, Tab flips; Alt (with Shift, Ctrl) cuts in one click, its help lines are `ED_CLIP_ALT_TIPS`, a key each | `edClipDown`, `edClipFace`, `edClipDo`, `edClipAltPts` |
| ▦ Texture | click selects a face (and lays a held texture), Ctrl the whole brush, Shift adds or takes out a face (Ctrl+Shift a brush), Alt picks; Fit / turn / mirror / shift / scale / Seamless / Natural | `edPaintDown`, `edTexToggle`, `edFaceTex`, `edSeamPlan`, `edMultiFaces`, `TEXPRESETS` |
| ▲ Terrain | triangles cut / filled, raise, flatten, smooth, paint a patch's texture (and fill its holes), draw a new block, fill empty cells | `edTerrHit`, `edTerrDown`, `edPaintDown(..., true)`, `edTerrNewDown`, `edTerrNewText`, `terrFillCell`, `edTerrFillHolesSel`, `edTerrFillDown`, `edTerrFillGaps`, `edTerrAddCells` |

Shift+click (no drag) adds to the selection or takes out with Resize, Clip (before its
first point) as with Move (`edShiftPick`, the tool's own press on a Shift+drag). In Terrain
Shift only picks blocks (`edTerrPick`), in every mode but Draw a new block, and Ctrl takes the
whole cell. A terrain preview leaves out the selection's outline where it runs along it
(`edTerrOutlines`), or the red lines, drawn last, would cover it.
A click a tool takes calls `preventDefault`, which kept the focus on a panel drop-down or
check box, so Esc only left it. A change while New brushes is off in Show hides what was
changed (it is a new brush until saved or compiled): `edNewHidNote` says so after `edDo` /
`edDoMany`. Before that, filling a cell's holes looked as if it wiped the cell away; the click now takes the focus off it, and Esc in a
drop-down, check box or button also does what it does in the view (`typing()` stays for
text boxes).

**Terrain cells.** A cell is one 512-unit patch (a decompiled map has one 9 x 9 terrainDef
per cell). `terrVerts` gives every block's vertex heights by "x,y" and which ones a drawn
triangle touches. `terrSolve(known, unknown, z0)` works out heights for unknown vertices:
a first guess weighted by distance from the known ones within 768 units, then relaxed to
the average of their neighbours (SOR, a soap film that meets every known edge exactly),
then bent to a thin plate (13-point biharmonic stencil, over-relaxed 1.8, where the whole
stencil is in the field; the average elsewhere), at most about 2.5 seconds; a bend that runs
past the known heights falls back to the soap film. Checked on synthetic fields: a slope is
exact, a bowl through a 2 x 2 gap within 0.01, a hill within 2; a hill wholly inside a 7 x 7
gap can't be recovered (its top leaves no trace at the edges).
- Ctrl+click in paint texture clears `nodraw` / `invisible` from the clicked cell's
  triangles as well as painting it (Ctrl while hovering draws every triangle of the cell,
  `edTexHover`). **Fill holes** does every cell of the selected blocks
  in one `edDoMany`. *reshape them* (`ED.tpShape`) solves the vertices that only hole
  triangles touched and no other block shares.
- **Draw a new block** (`edTerrNewDown`): the cells under the drag on the 512 lattice of the
  nearest cell (`edTerrLatAt`; the 64 grid where none is within 1536), Shift (or Shift held
  down) moving the block up and down by the mouse's travel in units at its middle (8-unit
  steps). With *meet the terrain round it*, vertices on other blocks' take their heights, the
  block's other edge vertices its drawn height, and the inside is solved by `terrSolve`
  (40 ms for the preview, worked out again a moment after the mouse stops; the full budget
  when made); cells already terrain (`terrTaken`) are cut away (`nodraw`) in the new block and
  shown yellow. The preview draws every triangle (`terrainTris`) of the cells to be made. The
  cursor in draw and fill modes is the cell under the mouse; the brush circle shows only for
  raise, flatten and smooth.
- **Terrain tilings** (`edTileAt`, `edSelTile`) carry the line's size (`tw`, the 5th number)
  and the block's origin; `edTerrTileApply` writes them, moving the shift on by the step
  between the origins through `texVecs` (checked over 48 offsets, rotations and scales: the
  texture coordinates agree to 1e-7 of a width). New blocks write the image's width
  (`edTexSize`), not 256; the Tiling row's *size* field sets it.
- **Holes under the mouse.** The view's picking meets drawn triangles only, so `edTerrRayAll`
  casts the mouse ray at every triangle of every block from its heights (a block's box first,
  `edTerrBB`, `edRayBox`, `edRayTri`), cut away or not. Cut / fill triangles uses it
  (`edTerrHolesDown`: a press on a drawn triangle cuts, on a cut one fills, and the drag
  takes more of the same kind) and outlines the block's holes while hovering (`edTerrHoleLines`).
- **Fill holes in cells** (`ED.terr` `fill`): a click (`edTerrFillDown`) fills the cell under
  the mouse, a drag every cell with holes whose middle is in the area, **Fill holes** the
  selected blocks; all through `edTerrFillCellsJoint`: the vertices no drawn triangle touches
  (anywhere in the map) are solved together from the drawn ones (`terrSolve`), so filled cells
  meet each other and the ground round them, and a neighbouring block's edge copies of those
  vertices take the same heights (not a block lying over the cells). Checked on m3l1b's cells
  at -3776 5568 and -3776 6080 (52 and 51 cut-away triangles): filled, Join edges finds all 50
  shared vertices meeting.
- **Join edges / Fit to neighbours** (`edTerrFitSel`) work on every selected block: edge
  vertices take the average of the other blocks' vertices at the same spot; Fit then solves
  the inside from the edges. Each says how many vertices moved, or that the edges already meet.
- **Height limit** (`terrKeepSpan`): both of the above hold each new cell within `TER_SPAN`
  (508: a `.bsp` cell has 510 above an even base up to 2 under its lowest point). Only vertices
  not shared with existing terrain move; a cell whose existing edges differ by more is left
  and reported. The other terrain tools only report it.
- **Fill gaps** (in the fill mode's row)
  (`edTerrFillGaps`) floods the empty squares of the selection's box (grown by one) from its
  border, fills those not reached, then any with ground on three sides or two opposite ones
  until none is left; terrain that isn't selected counts as ground and is never covered.
  `edTerrAddCells` solves their vertices against every block's, writes a 9 x 9 terrainDef per
  cell (its base the lowest height; a span past 510 is reported) into the world in one
  `edDo`, and selects them. The texture line is a neighbouring cell's with its shift moved on
  by the step between the two blocks' origins through `texVecs` (`terrTexLine`), so the
  picture runs on across the seam; *texture from the cells beside* off uses the Texture box's.

**Brush rows** (`edBrushToolsHtml`, with brushes selected in Select, Resize, Clip or Move):
`edBrushRun` applies a function from a brush's faces to its pieces to every selected brush
(`edSelBrushPis`: brush entities' brushes too, never a common/origin brush), replaces each
brush's text in one `edDoMany`, and selects the pieces by where their text now lies. **Split**
(`edSplitFaces`, `edCutAxis`) adds a face on the plane through the middle of the box (whole
units) facing each way, with the cut texture Clip uses (`edCutTex`), and drops the faces the
cut leaves unused (`edPrune`). **top / base − +** (`edTaperFaces`) moves the corners at the
highest (lowest) z toward or away from their middle by the grid step and rebuilds the brush
from its corners (`facesFromCorners`, textures from the nearest-facing old face); **mirror**
(`edMirrorFaces`) does the same with the corners reflected. Corners read back from faces are
snapped (`edCornerSnap`).

**More shapes** (`edShapeMore`). Each is built in a frame (`edLoc`): a along the outline's
rising side (the longer one, toward the drag's end; `ED.drot`, turned by Tab while the height
is set), b across, h up from the base. A brush is the convex hull of corners given in that
frame (`edHullB` through `facesFromCorners`, corners on whole units), so it is always a sound
convex brush; shapes that can't be one convex brush (inner corner ramp, stairs, spiral,
archway, window frame, ring, L / T / cross walls) are lists of them (`{brushes}`), written in
one `edDo` by `edAddBrushes` and selected; several patches (`{patches}`, a cylinder with its
caps) go through `edAddPatches`. Curved ones are control nets in the frame, turned
round when the frame is mirrored so they face the way they should (`edPatchFacing`). Settings
per shape are `ED_SP` (number, number that may be empty, select or check box, with a test for
when it applies; `spv`), shown under the shape button (`edShapeParamsHtml`) and kept per shape in
`ED.sp`. `ED_PAIR` names two settings for one measure (wall and opening radius, steps and step
height): the second counts while it has a number, typing in one lets go of the other, and the
field left empty shows what the shape came out with (`spGot`). Settings that can't make the shape say
why (a gambrel whose lower slope isn't the steeper, an arch that doesn't fit under the wall's
top: its sides drop first). The list is grouped with `<optgroup>`s (`edShapeSelHtml`).
A setting also changes the shape just made (`edShapeRemake`): `edDrawMake` keeps its drag in
`ED.lastMade`, and while that draw is the last edit and still selected (`edMadeLive`) the shape
is built again and the text of that same edit replaced, so it stays one Undo step (once saved, an
edit of its own). The number of edits (`ED.n`) stays the same then, so a Save or Compile remembers
the edits it was asked with, not how many (`edMark`, `edMarkSaved`; see **What counts as saved**). Typing waits for a rest (`edRemakeSoon`, longer on a map that is slow to rebuild), and
a press anywhere else applies it first (`edRemakeFlush`).
**Cubical draw** (`ED.cube`, `edCubeStart`) stays in the drag's first phase: `edCubeSpan` squares the
outline and sets the depth with every move, `edDrawPrev` shows the whole shape, and letting go
calls `edDrawMake` at once. A square has no longer side, so the way dragged the farthest
(`d.way`, which takes a 1.25 times lead to change) stands in for it in `edDrawOpt`.
Every shape was built in both directions, flat and upright, upright the other way and with each
setting at its limits, and checked with `edCheck` / `edPatchCheck`.

With a terrain block selected: **Join edges** and **Fit to neighbours** (`terrHeightsMap`,
`terrFit`, `edTerrFitSel`). With a patch selected (Select or Resize): **+rows / −rows /
+cols / −cols** (`edPatchGrow`, `edPatchRows`), **Cap ends** (`edPatchCap`), **Thicken**
(`edPatchThicken`, `edAddPatches`). **Region** (`edRegionSet`, margin `edRegM`) wraps the
page's `faceShown` and `entShown` to draw only what lies near the selection.

## Brushes

The **Brushes** part of the Editor section changes the map's brushes by exact values.
Click a brush in the view to select it (a face of it is selected too); the panel shows
its brush number, its entity (the world or a brush entity), its faces and, for any brush,
its bounds.

- **New box** x y z, **Add**: a box that size on the surface straight ahead of the camera,
  on the grid, with the **Texture** above on every face; with *in entity* ticked it goes
  into the selected brush entity instead of the world.
- **min / max**, **Set**: a box's corners as coordinates (only a box: six faces, each on
  an axis). **by** x y z with **Move**, **-** (the other way) and **Copy** (a copy moved
  by that much); **Delete** (an entity's last brush can't be deleted: delete the entity
  in Modify). *texture lock* (on at first) keeps each face's picture where it is on the
  wall as the brush moves: the shift is changed by the move along the face's texture
  axes (`texVecs` for Quake-style faces, the brush primitives matrix for `brushDef`
  faces).
- **Clip** on x = , y = or z = a value, keeping below or above, or on a plane through
  three points (the part behind the plane is kept, as a `.map` face's points describe
  it). The new face gets the texture above. A clip that would leave nothing, or cut
  nothing off, is refused.
- **Faces**: click one in the view or the list. Its plane's three points can be typed
  (**Set face**), its texture chosen, and for a Quake-style face its shift, rotation and
  scale; **Push out** moves it along its normal (below 0: in). **Texture on all faces**
  puts the texture above on the whole brush.
- **Browse...** opens the texture browser on two folders, **Textures in this map** and
  **All textures** (images under `textures/` in the loaded paks and the shaders named
  there), then folder by folder. Search covers the folder you are in. Tiles in view ask the
  launcher for their pictures in batches (`mohaa-edit-thumbs`, at most 48 names, each
  checked by `EditApp._tex_name`); `mohaa_map_view.texture_thumbs` makes them through the
  texture cache. A texture the page doesn't hold yet is asked of the launcher
  (`mohaa-edit-tex`), which loads it from the paks as a build would and sends it back;
  the faces using it are drawn with it.

How it works: every change is a text change to the map's `.map` text (the decompiled one
for a `.bsp`), checked before it is made (the faces must close into a solid, each corner
inside 65536, every number a number; a bad value leaves the map as it was and says why)
and then the page's scene is rebuilt from the text (about 0.1 to 0.4 s on the retail
maps). Faces are written in the line format they had, so a `brushDef` face keeps its
matrix and a Quake-style face its five numbers. The changes join Modify's Undo / Redo,
its recovery file and its unsaved count:

- Save as `.map` writes the changed brushes with Modify's entities; Save as `.bsp` is
  refused once a brush has changed (a `.bsp` holds its brushes compiled: compile the
  `.map`). The close question names the brush changes and offers Save as `.map`.
- After the first brush change the baked lighting is turned off (the lightmaps belong to
  the compiled faces) and the page says so.

Checked on the starter room and a hand-made `.map` with a door and a trigger (every
operation, the refusals, Undo of nine changes giving back the text exactly, recovery,
the save and close requests), and on m4l0 (a brush of the world and a door's brush
changed, the door's Modify offset kept through the rebuild, the `.bsp` save refused, the
`.map` saved with both, Undo back to the original text). The texture browser listed
2,772 textures from the test paks.

## Patches and terrain

The same part of the Editor section (now **Brushes, patches and terrain**) changes a
selected patch or terrain block the same way: typed values, a checked edit of the map's
text, the scene built again, Modify's Undo / Redo, recovery and unsaved count. Only what
changes is written again: a patch's changed control points (the others, its header with
`subdivisions` and its texture keep their text), a terrain block's changed heights, flags
and texture lines (its vertex flags such as `maxdetail` and `invisible` are kept), in the
file's own line endings.

**Patches.** *New patch* makes one on the surface straight ahead, on the grid, with the
texture above: flat (a floor, 3 x 3 points), a wall along x or y, a cylinder (9 x 3, four
quarter circles), or an arch along x or y (5 x 3), sized by x y z. With a patch selected:

- **Point row / column** (or click near one: the nearest control point is taken); its
  x y z and texture s t set exactly (**Set point**).
- **by** x y z with **Move** for the patch, the point, its row or its column, and **Copy**
  (the whole patch). **Turn 90** round the middle of its points, **Flip** (it faces the
  other way), **Delete**.
- **Set texture** with the texture above: s t kept, *natural* (texels at the scale given,
  along the control net, as a brush face at that scale) or *fit* (once across each way).
- The panel says which way it faces: rows (the `.map`'s outer lists) crossed with columns,
  as the normals q3map wrote in the game's `.bsp` files (1,114 of 1,116 patch squares in
  m4l0 and mohdm6). The game draws a patch from that side only unless its shader has
  `cull none`; the view here draws both sides.
- The view shows the selected patch's control net and points, the chosen point larger.
- A patch has an odd number of points each way. **+rows**, **+cols** and their opposites
  add or remove two at a time. The editor accepts up to 129, but the compiler takes no more
  than 32 (`MAX_PATCH_SIZE` in `tools/ommap/qbsp.h`), so 31 is the most that compiles.

**Terrain.** *New terrain* makes a flat block of 1 to 32 512-unit patches each way, on the
64-unit grid where you look. A terrainDef is W x H vertices 64 units apart (8 per patch, so
9, 17, 25 ...), an origin, one texture line per patch corner and a height with two flag
groups per vertex (the two triangles of the square it starts; `nodraw` cuts a hole), as
in EA's own sources. With a block selected:

- **Vertex** i j (or click the terrain: the nearest vertex); its place and height shown
  and marked in the view.
- **vertices** i j **to** i j: set every height to, or raise it by, a value; **Smooth**
  (each the average of it and its four neighbours, once).
- **raise** an amount **within** a distance of the vertex: smooth (cosine), cone or flat;
  below 0 lowers.
- **squares** i j **to** i j: **Cut hole** (`nodraw` on both triangles) or **Fill**.
- **Texture above** with shift, rotate and scale on every texture line.
- **by** x y z: **Move**, **Copy** (x and y in 64-unit steps), **Delete**.
- Refused: x or y off the 64-unit grid, a block past -8192 to 8192 on x or y (a `.bsp`
  stores each patch's place in one signed byte of 64-unit steps), a height past 32000.
  Said, not refused: a 512-unit patch whose heights span more than 510, since a `.bsp`
  holds each patch's heights as bytes times 2 above a base (EA's m4l0 source has such
  patches). The compiler warns about each one and cuts it off at that height. **draw a new
  block** and **Fill gaps** keep new ground within 508 (`terrKeepSpan`).
- The compiler's base is the even number at or just under the patch's lowest point. With an
  odd base beside an even one, shared edge points round 1 unit apart and the game shows thin
  gaps, which the viewer (drawing from the `.map`) never does.

**Streaks on clamped textures.** The game moves each 512-unit patch's texture coordinates
back by whole repeats until the lowest s and t are between 0 and 1
(`R_PreTessellateTerrain` in `tr_terrain.c`). On a `clampmap` shader, whatever then lies past
1 repeats the picture's edge pixels as long bars. A corner a hair under a whole number moves
the patch almost a whole repeat past the picture, so right angles are turned exactly. A patch
turned off a right angle spans more than one repeat, so it needs a bigger size or a shader
that uses `map`. The **In-game look** draws the bars, the compile reports them
(`report_terrain_streaks`) and **Fix streaks** changes the texture lines (`edTerrUnstreak`).
Brush faces are not drawn clamped.

Checked in headless Chrome on the starter room (every operation above, the refusals, which
way new patches face, Undo of 21 changes back to the exact text, the saved `.map` built
again by the Map Viewer's builder with its 3 patches and 2 terrain blocks), on EA's own
`mohdm6.map` and `m4l0.map` sources (CRLF; the 233 x 249 terrain block of m4l0 changed in
0.4 s; each change differs from the file only in what was changed) and on m4l0's decompiled
`.map`.

## Models

A new entity whose class or `model` key names a `.tik` is drawn with that model, as in
the Map Viewer's Modify: the map's own mesh when the map places that model, else one the
launcher builds from the paks (`mohaa-sim-build`, as Simulate's).

## New map

File > New map... (Ctrl+N), or the page's button (`mohaa-edit-new`, a message with no
content: the launcher opens its own file box). It writes a starter `.map`:

- worldspawn with six 16-unit slabs round a 512 x 512 x 256 room, the floor's top at z 0.
  The face of each slab toward the room carries a texture the retail maps use
  (`general_structure/jh_conc512b` floor, `mohtest/stonewall1grim` walls,
  `general_structure/plank_flat` ceiling); its other faces are `common/caulk`;
- `info_player_start` at ( 0 0 16 ) facing 90, `info_player_deathmatch` at ( -128 0 16 ),
  and a `light` of 400 at ( 0 0 224 ).

Each face is written as three points, in the decompiler's line format
(`( x y z ) ( x y z ) ( x y z ) texture 0 0 0 0.5 0.5 0 0 0`), ordered so q3map's
`MapPlaneFromPoints` (normal = cross(p0 - p1, p2 - p1)) gives the outward plane. The name
must be letters, digits, `_`, `.` or `-` (the game finds a map by its file name). The text
is checked before it is written and again after it is read back (`check_map_text`):
braces balance, each brush is rebuilt from its planes (`mohaa_bsp.brush_windings`), and
it must close: a face on every plane, every corner inside `MAX_WORLD_COORD`, and the faces'
area-weighted normals adding up to nothing (a missing side leaves a hole). Then the map
opens in the editor.

## Compiling

A changed `.bsp` entity lump is saved by Modify without compiling. Geometry (brushes,
patches, terrain) only reaches the game through a map compiler, which turns the `.map`
into a `.bsp`. The editor has its own: `ommap`, from OpenMoHAA's `code/tools/ommap` (GPL,
id Software's q3map with MoHAA's lumps added), made to build again and changed for MoHAA
(the list is in `tools/ommap/README.md`). `tools/build_ommap.py` builds it; the programs
for Linux (x86_64, arm64), Windows (x86_64, x86) and macOS (x86_64, arm64) are in `bin/ommap/`.
On Windows the program asks Windows whether it is 64-bit or 32-bit (`comp_windows_arch`, which is
the updater's `win_native_arch` in `mohaa_model_launcher.py`: `IsWow64Process2`, so a 32-bit
Python on 64-bit Windows still gets the 64-bit build) and uses
that build, or one Windows can also run when it is missing (`comp_platform_dirs`); each
compile's log starts with the build used, e.g. `(compiler: 64-bit Windows build)`.

**Compile...** in the Editor section (or File > Compile map..., F9, which asks the page
through `edCompileAsk`) compiles what the page shows. The page sends `mohaa-edit-compile`
with `changed`, `edN`, `modKey` and, for a `.bsp` or a map with changes, `mapText`
(`modMapText()`: the decompiled `.map` with every edit in it). The launcher
(`_edit_compile`, mohaa_map_edit.py) then asks:

1. in the Compile window (`_compile_dialog`, its choices kept as `compile_opts`): the steps
   (**Full: bsp + vis + light**, **Quick test: bsp + fast vis + light**, **bsp only (for
   viewer only)**, or **map file only**: the `.map` written where chosen, nothing compiled,
   `_edit_save_map_only`); what a choice doesn't use greyed out, and a box with nothing that
   applies hidden (bsp only shows BSP and MAP, map file only MAP alone);
   MBuilder's switches for each step (`COMPILE_SWITCHES`: bsp `-v -nocurves -nodetail
   -nohint -onlyents -fulldetail`; with `-onlyents` the `.bsp` beside the map, else the
   opened one, is copied in for ommap to rewrite its entities, and vis is skipped; vis `-v -passageOnly -merge -derived -nofarplane`, light `-v
   -extra -notrace`), **Sun scale** (ticked by default, `light_sunon`; `SUN_SCALE` 0.82: light `-sunscale N`,
   none unticked or at 1),
   **Vis groups** (on; off adds `-nomanvis` to bsp and vis), **Cap the
   work per portal** (on, `VIS_CAP` 100,000 steps: vis `-cap N`) and a box of more switches
   for each step (`<step>_more`, checked by `check_options`: switches and numbers only, not
   `-gamedir` and the like; its tooltip lists the step's other switches, `MORE_SWITCH_TIPS`);
   the **MAP** box, the worldspawn's keys from the text sent (`worldspawn_keys`) as
   `"key" "value"` lines with a list that adds one (`WORLD_KEY_TIPS`), checked before the
   window closes (`parse_key_lines`) and written into the text when changed
   (`set_worldspawn_keys`: its key lines only); where the `.bsp` goes: asked, or the game's maps folder for
   the gametype (`GAMETYPES`: `maps`, `maps/dm`, `maps/obj`, from the folder the paks were
   loaded from, `_game_folder`); and whether to start the game after (`_start_game`: the
   game's program, `game_exe` once chosen, shown in the window with Browse..., asked for
   before the compile when it isn't found, `_game_program_ask`; the command line split by
   `shlex`, `+set g_gametype N` and
   `+devmap` with the map's path under `maps/`; Wine for a `.exe` off Windows);
2. where the `.bsp` goes, when asked (`compile_dir` remembered; deleted since, the file box starts
   in the nearest folder above it still there, `com_nearest_dir`, and makes nothing); in the game's maps folder, a
   `.bsp` there that Compile didn't write is replaced only when the user says so. The page's
   text (or the opened `.map`, copied) is written beside it as `<name>.map`, atomically; a
   `.map` there that Compile didn't write (`compile_written`), or the opened map itself, is
   replaced only when the user says so, the old one kept as `.bak`. Replacing the opened
   `.bsp` is asked too.

The compile runs on a worker thread and writes `<name>.bsp` beside that `.map` (atomically,
an older one kept as `.bak`, read back), then offers to open it. When the page's changes went
into the `.map`, the page is told (`edCompiledSaved`) and counts them saved.

Step by step:

- a game folder is made in the workspace: `scripts/` with every shader script from the
  loaded paks, `maps/` with a copy of the map; `ommap -gamedir` reads it;
- the copy is made as EA's compiler takes a map (`ea_prepare`): worldspawn's `map_time` set
  to now (the game rebuilds the AI paths of a map whose `.pth` has another time, so an old
  `.pth` is never used with the new `.bsp`), and each static prop given its model's
  collision brushes from the paks (`models/<model>.map`, turned, scaled and moved with it:
  the prop is solid in the game; the Output pane counts them). Copies already in the map are
  taken out first (`remove_brush_copies`): a decompiled map holds the ones from its last
  compile, and they piled up until `MAX_MAP_BRUSHSIDES`. Only the
  collision of `static_*` props in the map is replaced; other clip brushes (such as a
  `nonstatic_*` prop's) stay. A world brush left after that with a collision brush's very
  corners but other textures is the mapper's own version of it (`retextured_collision`: a
  helmet's metal clip retextured to one that stops bullets but lets players and actors walk
  through): it stays, and the prop's own brush isn't added on top of it. EA's compiler adds
  the prop's brushes whatever the map holds; a deleted collision brush still comes back;
- nothing is taken from any other file: what the `.map` says is what is compiled. Vis
  brushes in no `vis_leafgroup` are counted in the Output pane (they only split the map, as
  hints do). A `.bsp` keeps only the brushes of its vis groups, so they are put into the
  `.map` when one is made from it (`keep_vis_groups`: the `.map` written on opening, Save as
  .map and Compile on a `.bsp`'s page): each vis brush becomes a group (`mv1`...), and a
  group targets each group no cluster of it sees in that `.bsp`'s vis (`bsp_leafgroups`: on
  m3l1b, 115 groups and 3,493 blocks). Groups the map already has stay. A list too long for
  one value goes over `target`, `target2`... (`_target_keys`);
- bsp, then vis (skipped when the map leaks), then light, each timed; the compiler's lines go
  to the Output pane (its "entering" and "Unknown surfaceparm" lines left out), its
  `0...1...` progress as `  10%` lines while they come;
- when the map leaks, the compiler's trail (from the void to the entity it reached) is
  written beside the map as `<name>.lin`, said in the Output pane and drawn on the page in
  red; the gap in the outer walls is where it crosses them.

The light step bakes the map's lights, the world's sun and sky (`suncolor`,
`sundirection`, `sundiffuse`, `ambientlight` on worldspawn) into lightmaps for faces,
patches and terrain, and writes the light grid that lights players and models. Each light
(but those with NO_ENTITIES) is also kept as a light for models, which the game uses for
players and weapons, with the list of lights that can reach each leaf; static props
(`static_*`) get light per vertex: before the light step the launcher writes the props'
vertices beside the map copy (`<name>.smv`, posed and ordered as the game draws them, by
the Map Viewer's own model code) for ommap to light, each the way the game lights a
model (a light's strength at the model's centre, each vertex by how far it faces the
light, the ambient light and the light grid over the whole model). Terrain (`terrainDef`) is compiled
with its holes and level-of-detail data (a patch no open space reaches is left out), and
every brush side gets its surface type (what a footstep or bullet sounds like), stone
when none is named. Hint and clip brushes are open space, not solid. Light passes
through the clear parts of foliage, fences and tree lines: before the light step the
launcher also copies the images of the map's `alphashadow` shaders from the paks into
the compiler's game folder.

The reference for its output is EA's own: the `.map` sources EA released for mohdm1 to 3,
mohdm5 to 7, obj_team1 to 4 and m4l0 (gtsh77/MOHTools on GitHub), whose compiled `.bsp`
files are in the game's paks, and test maps compiled with EA's `Q3map.exe` from the same
release on the user's own machine. EA's tools are only run, never shipped with this
project, taken apart or copied into it: their licence allows personal use and nothing more.
Only the files they produce are compared, with `tools/bsp_compare.py ours.bsp reference.bsp`
(each lump's size and count, the shaders and their flags, the entities by class, the
surfaces by type, the terrain patches, the models and the world's bounds).

EA's released sources are older than the maps in the game (the game's mohdm6 and m4l0
have hundreds of clip brushes their `.map` files lack), so their `.bsp` files can't
match exactly. EA's `mohdm6.map` and `m4l0.map` compiled by ommap against the game's
own: the world's bounds, the models, the entities and the static models match, the two
draw the same geometry and terrain in the Map Viewer, the light grid has the same cells
(colours 15 apart on average on mohdm6, 6 on m4l0, out of 255), the lights for models
are the same, field for field, and the static props' vertex light has EA's layout and,
lit on EA's own mohdm6, is 12.6 apart a vertex on average out of 255.
Fences and grates let shots through their see-through pixels as EA's do (the same side
equations and fence masks), and textures are laid out by their images' real sizes.
Not yet the same (details in `tools/ommap/README.md`):

- **Light**: trees and bushes as static props are darker than EA's (30 apart a vertex on
  m4l0, where the other props are 11 apart); no `lightdef`s (the game doesn't read them). Terrain casts no shadow,
  as with EA's. Lightmaps match EA's in layout and brightness.
- **Terrain**: holes and variance match EA's node for node, the forced splits round
  holes to better than 99%; m4l0 keeps more patches than EA's because the shipped map's
  terrain was trimmed after its source was released.
- Static models are listed in the leaves a 64-unit box (times their scale) round their
  origin reaches, not their real size.
- Checked against EA's own compiler on the same `.map` (its `Q3map.exe`, run as a reference
  only): the same brushes and sides, props' collision included; still different are some
  sides' surface and content flags, the BSP's splits, the light grid's size on disk and the
  header's checksum (`tools/ommap/README.md`, Compared with EA's compiler).
- Compiling a decompiled `.bsp` again gives a slightly different file, which flips back on
  the next round. ommap adds each brush at the front of its list (`map.c`), so long runs of
  brushes come out in reverse order and the BSP splits differently. The brush, side and
  surface counts stay the same; this is not the map growing.
- Full vis on a large outdoor map is slow without the work cap (m4l0: over an hour; m3l1b in
  MBuilder: over 9 hours without finishing). With the cap Compile gives it (100,000 steps
  a portal) m3l1b's full vis takes under 3 minutes on two cores and sees about 15% less
  than fast vis and 12% more than vis run to the end (`tools/ommap/README.md`, Full vis on
  an open map).

## Light seams

`bin/mohaa_light_seams.py`, and `LS`, `lsAsk`, `MOHAA_SEAMS`, `lsCut`, `lsSelect` in the editor's page
code. The row is in `$world`'s card (`infoWorld`, wrapped by the editor).

- **Why light jumps.** The bsp step gives each flat face its own light points: every 32 units, or half the
  face's size on a side shorter than 64, starting at a multiple of that. The game blends between them. Two
  brushes in one flat wall are two faces; where their points don't coincide along the line where they meet,
  each side shows another blend.
- **Finding.** `find_seams` takes the faces of one wall with one texture, follows the lines two of them share,
  and compares the light every 4 units as the game would show it. A jump counts by its length and by the part
  of the brighter side it is, and only where both sides can be seen.
  - Editors mark nearly every detail brush as translucent, so that says nothing. `WallIndex.hides` takes such a
    brush for solid when its textures are on unmarked brushes too.
  - The compiler adds points to a face's outline, along its edges and now and then in the middle.
    `_true_corners` takes them out; with them one seam looked like several too short to count.
- **Which cuts can work.** Both sides show the same light when they have the same distance between points
  along the line, and each either has points right on the line or the same distance across it too. A
  piece's points lie at the multiples of that distance (32, or half the piece's width where that is less), so the
  cuts that give this can be worked out: `_ladder` (pieces that get wider away from the line), `_splits` (a
  piece cut evenly) and both brushes cut alike a few units beside the end (`DODGE`). `ways_for` puts them together
  along and across the line, through the whole brush or only in the strip beside the seam. `slabs_for` has them
  only in a slab behind the wall, for a brush whose other sides would suffer: a long ceiling with a seam on its
  narrow end, say.
- **Trying them.** Whether a light point ends up in the dark is only known once it is lit. How a brush is lit
  doesn't depend on how the one beside it is cut, so each copy of the map tries one way of every brush
  (`light_new_ways`), up to 64 copies a round, and `choose` works out which ways go together: two brushes that
  meet are picked as a pair, and where a pair stays stuck, `_loosen` cuts it as suits the two and lets the
  brushes beside them follow.
  - A wall nobody cut can get another visible shape beside a cut, and other light points with it. What that
    spoils counts against the nearest cut (`_take`).
  - `check` then compiles the whole map with the ways chosen. Now and then a brush does depend on a cut beside
    it: a light point that lay inside a pillar and now lies right on the cut through it stays black.
    `_learn` holds that against the cut, in every way that has it, and `choose` goes again; what still isn't
    better is put back.
  - The next round tries more ways at the seams left, slabs too, on top of the cuts made and instead of them.
    When one is still left at the end, `fix_all` starts once more from the cut map (`_AfterCuts`): a piece can be cut
    further than the whole brush could be at once.
- **What a cut can spoil.** A light point right against a beam, or between two pieces of a pillar, sees nothing and
  stays black. `TrueLight` has the same map lit with points 7 units apart, and a spot counts as worse only
  where it is brighter than anything that one has within 24 units or darker than anything within 8
  (`SHADE`: a dark spot on a bright wall shows more than light that reaches a bit far), and further off than
  before. It counts twice as much as a seam (`SPOILED_COSTS`). Not 8 units: brushes end at multiples of 8, and the finer map would have the same black
  points at their edges.
- **Compiling the copies.** `MapCopies` prepares the map once as a compile does (the props' collision added), then
  puts the cuts into that text. bsp and `light -nogrid -novertex` without vis give the same light on the
  walls as a full compile. The Compile window's switches are used. A brush that isn't in the prepared copy as
  the page has it (a prop's old collision) is never cut.
  - In the copies that only try something, the faces already known are marked as unlit between the two steps
    and the terrain is taken out (`only_these`). The rest get exactly the light they get in the whole map,
    in a fifth of the time, several copies side by side.
- **The answer.** `mohaa-edit-seams` with `tag`, `fix`, `own`, `src`, `mapText`; back come the brushes by their
  place among the world's plane brushes, and for a fix each one's old text and its pieces'. The page checks
  the count, the old text and that nothing was changed meanwhile, then makes one `edDoMany`.
- **Measured** (January 2027, 24 cores), on remastered versions of two maps, each as it was before any Fix all and after
  the old one. No leak, volumes exact, no wall further from its true light by as much as would count as a seam:

  | map | seams before | after | brushes cut | world brushes | time |
  |---|---|---|---|---|---|
  | m3l1a | 25 | 0 | 32 | 2061 to 2152 | about 2 min |
  | m3l1a, after the old Fix all | 10 | 0 | 22 | 2123 to 2169 | 40 s |
  | m3l1b | 58 | 0 | 88 | 3715 to 3880 | 1 min 55 s |
  | m3l1b, after the old Fix all | 31 | 0 | 63 | 3781 to 3902 | 1 min 40 s |

  From the page it can take more rounds, as it compiles the map without the props' old collision: the last one came to
  30 seams, none left and just under 4 minutes, with other work running beside it.
- **Light detail** in the Compile window is the other way: `-samplesize 16` or `8` for bsp and light. At 8 the
  same two maps had 4 and 13 seams left with no cut at all, for a `.bsp` half as big again.

## Surface content and picking faces

- **Surface content** (`edContApply`) writes one contents number on every face of each
  selected brush: structural `1`, detail `0x8000001`, detail translucent `0x28000000`, or
  `0` for the shader's own. The surface flags stay. Taking a brush out of detail also drops
  the faces' `+surfaceparm detail` words, which the page reads as detail.
- The compiler's `SetBrushContents` goes by the first side. When that is a `common/` texture
  that is see-through or non-solid (`edContLead`), a textured face (else caulk) is moved to
  the front. The brush record in the `.bsp` still ORs every side's contents, as EA's does.
- **Water** (`edLiqFaces`): the game asks what is at a player's feet, waist and eyes
  (`PM_SetWaterLevel`), so a brush is water by `CONTENTS_WATER` 0x20 and mustn't be solid. The
  243 water brushes in EA's maps are `water detail translucent`: a water texture on top, nodraw on
  the rest. The number is added to the textures' contents and can't take solid away, so
  every face that stops anything gets `common/nodraw` and, when none is drawn, the one facing up a
  water texture. Every face gets `0x28000000`; the liquid's own bit goes in only where no
  texture gives it (all nodraw, slime 0x10, lava 0x8).
  - The list goes by `brushCompiled` (`edContNow`), so water by its texture shows as water.
  - `D.csh` holds the paks' water shaders too, so one new to the map isn't taken for a solid
    stand-in. `edRetex` keeps slime and lava only under another water texture.
  - Measured in the game (1.11), walking at 252: water 30 deep 202, 120 deep 84, slime 120 deep 23,
    lava 120 deep 83; no damage in any and no tint (the tint only reaches the screen while the
    player is being hurt). `cansee` between two entities is blocked by slime and lava, not by
    water. A water `script_object` moved by script slows him to 84 while solid, not at all after
    `notsolid`. Twenty seconds under water cost no health. A `trigger_push` of speed 100 moved a
    player standing in water 30 deep 77 units in two seconds, 106 on dry ground.
- The Texture box takes the selected surface's texture whenever the selection or that
  texture changes (`edTexFollow`), and otherwise keeps what was typed. `edSameFaces` picks
  faces by that texture; across several brushes they are held in `ED.multi` (selection key
  to sides), which lapses when the selection changes. `edTexApplyAll` (Apply) writes
  brushes, patches and terrain in one Undo.
- Every texture lay on a brush face goes through `edRetex`, which drops the face's surface
  flags that came from the old shader (they are ORed onto the new one's) and keeps only
  detail and structural of its contents number (`CONT_BUILD`): a decompiled face carries the
  old shader's compiled contents. A nodraw texture given another nodraw one with no material
  keeps the old material and nomarks (`carry`). A stock `textures/common/` stand-in is filled
  from `D.csh` (`mapv_common_shaders`, built from the shader index) and marked `pk`, so this
  works before the launcher's `MOHAA_EDIT_TEX` answer, and In the game doesn't wait for it.
- The eyedropper and Alt+click also take the face's contents and surface flags numbers
  (`edSurfAt`, null off a brush), held apart from the tiling as `ED.hold.surf`, since a
  brush-primitive face has no tiling to take. `edSurfHeld(tx)` gives them while the box
  (`ED.surfToo`) is ticked and the hold still names that texture; Browse and tool textures make a
  hold without them.
  - `edSurfLay` runs after `edRetex`, which does nothing for a face that has the texture already.
    A whole brush gets both numbers as taken, and loses `+surfaceparm detail` in words when they
    aren't detail. One face gets only the `SURF_TICKS` bits: the compiler takes detail from the
    first side and ORs the rest, so a face's number is never only that face's.
  - `edOpenedSay` adds the note when a brush that blocked vis (`edBlocksVis`) no longer does.
- **Surface flags** (`edSurfHtml`, `edSurfApply`) write the faces' surface flags number. The
  material (`SF_MATERIAL` bits, `edSurfMat`) is set on every face of each brush (`edContPrims`),
  replacing any other: ommap's `BrushSurfaceFlags` gives every side the material of all of them
  (rock when none), and two bits match no `case` in the client's impact and footstep switches.
  The ticks (`SURF_TICKS`: nomarks, slick, nodamage, the flags the game reads off a side) go on
  `edSurfTargets`: `edMulti`, or `edFacesPicked` with the Texture tool, else every face. Other
  bits in the number are kept. `ladder` isn't offered: nothing calls `Player::StartClimbLadder`.
- The panel's line and the card's **In the game** come from the page's `brushCompiled`, as
  ommap writes the brush record (`EmitBrushes`):
  - a face's contents = its texture's (`texContents`: `te.cf`, solid unless a `CLEARS_SOLID`
    parm, the compiler's list: alphashadow isn't one, so AI routes keep such brushes solid
    too) OR its number;
  - the brush's = the first face's (translucent and not structural: detail too), OR every other
    face's but their detail and structural;
  - each side's flags = `te.sf` OR its number, plus the brush's material (rock when none).
  - `contStops` names who it stops by MASK_PLAYERSOLID, MASK_MONSTERSOLID, MASK_SHOT and
    MASK_VEHICLE. The note on the contents number shows only when it changes that.
  - Checked against compiled records: nodraw first with caulk, sunblock (alphashadow), a deck
    grate (fence), a metalclip with one face common/weapon, common/weapon with 0 and with
    detail translucent.
- A texture new to the page is a stand-in until the launcher's shader comes (`MOHAA_EDIT_TEX`).
  The editor's code lives inside `main()`, so it sets the page's `texWaiting` (`TXL.want`),
  and the line reads "waiting for ..." meanwhile.
- `edJoin` lets a `detail` or `func_group` entity be emptied: its block stays in the text with
  its keys only, so no entity number changes, and ommap drops it.
- `edEntsToWorld` (Classname `worldspawn`, or `edJoin(0)` with every brush of an entity
  selected) copies the entity's brushes and patches to the end of the world's block, moved by
  `edEntDelta` (how far Modify has moved it, `brDelta`) with `edMoveText`. It then marks the
  entity deleted in Modify (`modRowFor(ei).del`).
  - Its block stays in the text, hidden, so no entity number changes; `modMapText` drops it.
  - One `modHist` covers both, so it is one Undo.
  - Origin brushes stay with it (ommap: "origin brushes not allowed in world").
  - `edJoin` and `edNewEnt` move brushes by the same delta (target's subtracted).
  - `edRebuild` keeps the delta of a row Modify has moved when the entity's anchor (the middle
    of its brushes, when it has no origin key) changes with them: the row's `orig` origin
    becomes the new anchor and its origin the new anchor plus the old delta. After an Undo the
    restored `orig` already matches the restored brushes, so it is left alone.
- The Texture tool's own row (built after regRow): Same faces (`bEdSame`; for Draw brush and
  Terrain it stays in regRow), "mirror" `bTxFh` `bTxFv`, and while `ED.txAdj==='slide'` "lock
  slide" `bTxLkH` `bTxLkV`.
  - `ED.slideLock` is 'h', 'v' or null.
  - `edSlideDrag(dd,V,n)` limits the drag on the face pressed to the line in it along which its
    other texture vector doesn't change (`n × hold`), scaled so its own shift moves as the drag
    does.
  - `edTexAdjDown` and `edTexAdjGroup` give every face that one world move (`edSlideShift`), so a
    group stays lined up. A face's own axes would differ: a box's side and top.
  - `edSlideShift` keeps a shift the move doesn't change exactly (no rounding to 0.1).
  - `edPanel` clears the lock whenever Slide isn't on.
- **Seamless** (`bTxSeam`, op `seam` of the texture buttons' tally, so it shares their preview, 600 ms
  wait and single Undo). `edSeamRun` changes the tally's faces through `edSeamPlan`:
  - `edSeamFaces` lists the faces (no `common/` texture, no brushDef) with the one selected first in
    front (`edFacesOrder`, the selection's own order).
  - `edSeamEdges` / `edSeamTouch` find where two of them meet: an edge of either lying anywhere on the
    other, within 0.1 unit and at least 1 long, or two faces running through each other. Opposite
    faces in one plane don't count.
  - `edSeamSeen` gives the part of an edge no solid brush covers. Edges out of sight are used only to
    reach a face that has no other, and aren't counted in the note.
  - From the first face each next one is laid across the best edge (`c.rank`): pieces of one flat wall
    first, as a step shows most there and they always fit each other; then edges the boards cross
    level and whole; then slanting ones; by way of the floor last (it would stand boards on end).
    Among alike ones the longest in sight, square inside corners after the rest.
  - A slanted corner piece laid from the face above or below takes its boards' heights from the face
    beside it (`step.side`), or they would miss each other there.
  - `edSeamFold` maps a face's points onto its neighbour's plane, folded flat about the edge. Where
    the edge isn't level and the picture's lines are, on faces that lean, it maps by height instead.
  - `edSeamLay` turns that into shift, rotate and scale along the face's own world axis. A `.map` face
    can't lean a picture, so where one would have to, the levels are kept (`lead`), or else the turn
    is searched for with the edge held.
  - An edge nobody was laid across closes a ring. When the picture is off along one side only, that
    side is stretched along the way round, by 15% at most (`SEAM_STRETCH`). The pieces of a flat wall
    are stretched alike, and a stretch that would open an edge that meets isn't made.
  - Numbers that already show the same are kept, so a second press changes nothing.
  - `edSeamWhy` greys the button out, kept until the selection or the map changes.
- `edFaceOp` `fh` / `fv` (**mirror ↔ / ↕**, ids `bTxFh` / `bTxFv`):
  - the scale's sign changes, and the shift moves by `(lo+hi)/scale`, where lo and hi are the face
    winding's range along that texture axis at scale 1 (from `edCheck`), so the middle keeps its texel;
  - the shift is then kept in the repeat it was in, but only when the texture's real size is known
    (no stand-in, no `TF_MISSING`) and that side isn't clamped (`te.cm`, as `edTerrUnstreak`
    reads it: whole repeats would move a clampmap face off its picture), so two mirrors give the
    same numbers back. A hair under the size from rounding counts as 0;
  - a brush that `edCheck` can't close only gets the scale's sign changed, as before;
  - terrain patches already mirrored about their middle (`edTerrTexOp`).
- `modSyncSel` lets go of a map entity's focus (`MOD.sel`) when none of it is selected in the
  view (`selHoldsEnt`: its `e` key or one of its brushes), unless it is busy (`modBusy`: edited,
  trimmed, moved). It used to keep it whenever anything was selected, so a changed row (a new
  func_crate with its `debristype`) stayed Modify's focus after a click on a world brush, and the
  Classname box (`edCopySet` counts Modify's focus) showed "(several)".
- The editor's `modRender` wrapper draws the panel again when the Classname box's classes
  change (`edClsShown`, kept in `ED._clsKey` by `edPanel`), so Esc letting go of an entity in
  Modify updates it. It doesn't while something in the panel has the focus.
- `edFaceOp` `fit` keeps each scale's sign. It wrote positive scales before, which turned a face
  that read the right way through a negative scale (EA's crate sides) backwards. With a scale
  below 0 the shift is taken from the high end of the range.
- Map errors leaves out entities deleted in Modify: `brushDupGroups` and `samePlaneFaces`
  take a `gone(ent)` test (`modGone`), and their caches are keyed on that set too.
- A texture new to the page starts as `texFor`'s stand-in. `edTexMissing`, at the end of
  `edRebuild`, asks the launcher for every one, whichever edit made it; a name the paks don't
  have is asked for once. `MOHAA_EDIT_TEX` puts the selection back after its rebuild.
- A face name on an info card calls `selectCardFace`; `ED.faces` holds the sides picked on
  one brush, and `selFaceOf` hands `rebuildSelection` that set. Faces are numbered from 0
  everywhere, as on the card.

## Planned

Nothing further is planned for now; the differences above are what is left of the
compiler's.

Every tool takes exact values: corners and planes as coordinates,
sizes, texture shift / scale / rotation per face, each patch control point, each terrain
height, origins and angles, with the grid down to 1 unit.

## Known limits

- A moved brush entity: the AI's routes still trace the map's brushes where the `.bsp` has
  them (the page doesn't move them for its path checks), and in the game it keeps the light
  baked where it was compiled (its own surfaces' lightmaps go with it; the shadows it cast
  stay on the world). It can be moved, not turned, in Modify; `angles` typed in Class specs do turn
  it, about its origin or, with none, the world's 0 0 0.
- `angle` on a `func_crate`, `func_barrel` or `func_window` isn't drawn as a turn. The engine source
  reads as if the game turns them by it; that hasn't been seen in the game yet.
- A static prop in a `.bsp` (its own lump, not the entity lump) can't be changed here.
- A terrain texture line that is both turned and shifted (or turned with two different scales)
  is laid out by EA's compiler in another order than ours. EA's, worked out from what Q3map.exe
  writes for a test map: `p = x / sx + shift_s`, `q = -y / sy + shift_t`, then turned,
  `s = (p cos - q sin) / size`, `t = (p sin + q cos) / size`. The page, the decompiler and ommap
  turn first and add the shift last, all three alike, so a map made or decompiled here compiles
  as it is drawn. Only a `.map` made in MOHRadiant with such a line looks shifted. Changing it
  would move the terrain of maps already saved from here.
- A side leaning both ways at once at exactly 45 degrees, where no rounding of its points keeps
  its texture on the same wall, gets the nearest shift, rotate and scale (`edKeepAxis`).
- Some 6-sided frustums drawn on a wall fail the closed-solid check. Shapes built from
  corners rounded to whole units (`edHullB`) can do that where two faces are nearly level;
  the round shapes use exact faces instead (`edLathe`).
- A static prop moved or deleted in a decompiled map leaves its old collision brushes
  behind. Delete them by hand.
- Brushes: drawn, resized by faces, corners and edges, moved, clipped and textured in
  the view, or typed. A corner drag keeps the brush convex (the hull of its corners), so a
  corner pushed inward drops out rather than making a dent. A `brushDef` face keeps its
  texture matrix (its shift, scale and rotation can't be typed or fitted). After a brush
  change the page draws no baked light, Save as `.bsp` is refused, and the AI path checks
  still use the brushes as compiled.
- Patches: drawn (cylinder, cone, pipe bend), control points dragged, rows and columns
  added or removed, capped and thickened. There are no bevel or end-cap shapes beyond the
  disc cap, and an existing patch can't be bent as a whole (drag its points, or draw a
  pipe bend). Terrain: Join edges and Fit to neighbours only match vertices that sit at the
  same x y (blocks on the 64-unit grid); a new block is flat (or fitted) and textured with
  one texture. The same as brushes for the baked light, the `.bsp` save and the AI path
  checks.

- **Found (November 2026): the game froze where a compiled map's terrain came into view**,
  because every patch of a decompiled map had the same diagonal (`tools/ommap/README.md`,
  Terrain diagonals); fixed. The report below is from before that.
- **A compiled map crashes the game about a second after the player spawns** (reported
  on Windows with the original game: the map loads and the player spawns, then the game
  closes). Not found yet. Checked so far, against OpenMoHAA's loaders, on retail maps and
  on compiles of the starter room, a decompiled m4l0 (bsp + fast vis + light) and m4l0
  with terrain removed: every lump's size and every index in range (shaders, surfaces,
  draw indexes, brushes and sides, nodes and leafs, leaf lists, models, terrain shaders,
  lightmaps and neighbours, static model vertex data); the light grid's offsets length
  and palette, and every read `R_GetLightingGridValue` makes over the whole grid; the
  sphere lights, their leaves and the per-leaf light lists. Differences from EA's output
  that remain: no `LIGHTDEFS` (OpenMoHAA only counts it), terrain patches' `TERPATCH_NEIGHBOR`
  set per block (a block of one patch never has it; EA's alternate across the map) and
  shader content flags taken from the decompiled source. A bsp-only compile has no
  lightmaps (its surfaces still name them) and no light grid: the compile dialog and the
  Output pane now say it is for the viewer only. The game's `qconsole.log` written by the
  crashing run (it is overwritten by the next start) is what is needed next.
- Not yet checked on Windows: the WebView2 pane and the `.bat` menu; a moved door in the
  game. The Linux pane was checked under Xvfb (New map and the level script's messages); a
  map page itself needs WebGL 2, which the test machine's Qt doesn't have, so the script's
  save-and-reload was checked in headless Chrome and the launcher separately.
- A `.bsp` / `.map` / `.bak` dropped on the RUN file opens in the Map Viewer, as an editor
  page when Edit map was left on.

## The world's keys ($world)

The page's world card (`infoWorld`, `mohaa_map_page.py`) opens from the stats line under the
map's name (its tooltip lists the keys, `worldKeysTip`), the worldspawn's row in the class
list and Find (`world`, `$world`, `entnum: 1022`: `WORLD_ENTNUM`, the game's
ENTITYNUM_WORLD). It selects nothing. Each key gets what it does (`WORLD_KEYS`, from
OpenMoHAA `fgame/worldspawn.cpp` and the compiler's keys), what changed is marked, and the
keys are edited as `"key" "value"` lines (`modParse`; `"classname" "worldspawn"` must
stay). The edited keys (`WED.kv`) go into `modSets` (`worldSets`: entity 0, which
`write_bsp_entities` / `_find_entity` take for Save as .bsp), `modMapText` (`worldMapText`:
the first entity's key lines written again after its `{`, comments and brushes kept; the
editor's own `modMapText` calls it too) and `modUnsaved`, so Save as .bsp / .map, Compile and
the close question all see them. `farplane` and `farplane_color` change the page's fog as
typed.

## New geometry until it is saved

`EDNEW` (`mohaa_map_editor.js`) holds the scene primitives whose whole text lies inside what an
edit since the last save inserted (`ED.all[min(ED.saved, ED.n) .. ED.n)`): new brushes,
patches and terrain blocks, and moved or resized ones. `edNewCalc` runs after every rebuild
(`edRebuild`), `edNewSync` after a save (`modSaved` for a .map, `edCompiledSaved`, the brush-only
.map save, `modDiscardClose`) and redraws when the set changed. The editor's `faceShown` lets
their faces past the Show buttons' categories (Hide, `hidPrim` / `hidEnt`, still hides them), so
they are drawn and in the pick pass; `edNewLines` outlines their polygon edges in amber (from
`SC.edge`, with the editor's other marks, also with the editor off); and the editor's
`infoPrim` puts a "New: ... not saved yet" note at the top of their More info card.

**What counts as saved.** `ED.saved` is how many of the changes in `ED.all` the last save holds. A
number alone can't tell a save's change from another one made in its place after an Undo, so
`edDropUndone`, which every new change goes through, moves the saved changes it drops into
`ED.cut`. The map is as it was saved when `edSavedNow()` says so: `ED.n` is `ED.saved` and
`ED.cut` is empty. A Save or Compile takes the list of changes along (`edMark`), and `edMarkSaved`
works out how much of it is still there when the file is written. `edUnsavedN` is the number the
closing question names: the changes between the map now and the last save, forward or back of it,
and those in `ED.cut`. Clear unsaved geometry goes to `ED.saved`, forward too, and puts the ones in
`ED.cut` back.

When a map with unsaved geometry is opened again, **Discard** in the "Unsaved geometry work"
window only closes it (unless there are Modify changes too), so it is offered again next
time. That is on purpose, so one click can't lose the work: **File → Clear unsaved
geometry** is what removes it for good, as does **Discard changes** when closing the map.
Pages opened in an outside browser keep their copy in that browser's storage, which the
launcher can't clear.
- A brush entity's origin (1.0.375). The compiler (`tools/ommap/map.c`) takes the .map's
  `"origin"` key, an origin brush's middle overriding it, and moves the entity's brushes round it
  (`AdjustBrushesForOrigin`). With neither, the model stays in world coordinates and the game's
  origin is 0 0 0, so CrateObject's jitter (`setAngles` in `CrateThink`) and BarrelObject's turn it
  about the world's middle.
  - `edOriginFor(P,needBrush)` (SC.prims indices; their bounds are where they are drawn, see
    1.0.376) gives the middle of an origin brush among them, else of all of them. With needBrush
    (a func_rotatingdoor) it gives nothing without an origin brush. `edClsApply` (not for
    WORLDLIKE classes, which the compiler merges into the world) and `edNewEnt` write it after
    the classname.
  - `edOriginKeyOp(ei,mid)`: when an origin brush joins an entity that has an `origin` key
    (`edJoin`, or `edAddBrush` with *in entity*), the key is rewritten to the brush's middle in
    the same change. The rebuild then gives Modify rows the new anchor, keeping any delta.
  - The class checks read `edClsOf(ei)`, so a class changed in a Modify row counts.
  - Save as .bsp refuses any text edit (`modSave`'s `ED.n>0`), so a compiled model never meets an
    origin it wasn't built around.
  - `edNoOrigin(ei)` is a func_crate, func_barrel, script_object or func_rotatingdoor (ED_ORIGIN_TURNS)
    with no `origin` key, no origin brush (`SC.entInfo[ei].originBrush`) and not deleted in Modify.
    `edNoOriginHtml` draws its warning over Class specs (`edSpecHtml` is now that plus
    `edSpecInner`), with `bEdOrg` and, for crates and barrels, `bEdOrgAll` (`edNoOriginAll`).
  - `edGiveOrigin(L)` inserts the key just inside each entity's `{` in one `edDoMany`. The value is
    `brInfo(ei).anchor`, the middle Modify already uses, so after the rebuild a row that has
    moved the entity keeps its delta (base and anchor are the same numbers).
  - `entityBox` marks `none: true` for a brush entity with neither. Its `how`, the More info
    note and SIMULATE's turn summary say the game's origin is 0 0 0. The numbers stay measured
    from the middle, since Modify, doors and ladders use that point.
- Class specs' origin row, Select all and value lists (1.0.376).
  - The panel draws the warning (`edNoOriginHtml()` before `edSpecHtml`) from
    `edClsTargets().ents` (`edNoOriginSel`), so it shows with many selected. `bEdOrg` gives
    `fix` (the non-doors); `bEdOrgSel` is `edSelectNoOrigin`, every `edNoOriginEvery()` entity's
    prims by `edKeyOfPrim`.
  - `edSelKeep` / `edSelBack` keep the selection keys (and `ED.sel`) over an `edDoMany` that adds
    or takes away no brush: `edRebuild(null)` clears them, and prim numbers don't change.
  - `edOriginRow(ei)` for the `ED_ORIGIN_NAMES` classes: an origin brush's middle (disabled),
    else the key plus `edEntDelta` (bold), else the middle (`edOriginFor`; a door's is empty). It
    has its own `data-orgset` input, since a `data-spec` origin goes to `edSpecSet`, a Modify move.
  - `edOriginSet` writes typed minus delta through `edOriginTextOp`: the key replaced, put in
    after the `{`, or its line taken out. It throws when `kvl.origin` exists but can't be found
    before the first prim. The rebuild gives an unmoved Modify row the new anchor and a moved one
    keeps its delta, so the row and the saved key are the typed point. The `change` that follows
    Enter is quiet when nothing changes, and only Enter puts the focus back in the field.
  - The row's handlers wait a turn (`setTimeout`) and then for `EDDRAG` to be null. Pressing the
    view redraws the panel (`edSelectHit`), and taking the focused field away fires its `change`
    there and then, inside `edMoveDown0` before its drag exists; that drag's `q.pr` holds the
    text's offsets from the press, so an `edDoMany` before its `up` would move the wrong text.
  - SC.prims' bounds are where an entity is drawn: `brPose` (entPose) moves them with a Modify
    move. `edOriginFor` no longer adds `edEntDelta`, and `edJoin`'s origin-brush key is the
    brush's middle less the target's delta.
  - `edSoleKeyOp` / `edMoveBrush`: Move's drag of one brush and Exact values' Move also move the
    origin key of an entity whose only brush it is (`edMoveOps` already did for whole entities,
    `edOriginOps` for Rotate and Mirror). Move's drag of a patch does too (`edPatchCheck`, then
    Trim's `edPatchNewText` for its text).
  - `CSPEC_VALS`, `CSPEC_FLAGS`, `CSPEC_FLAGS_ALL` and `cspecValHelp(gc,cls,k,cur)` are in the
    editor; `row(k,gc)` adds the list to both titles, and the page's `cspecInfo` asks
    `MOHAA_EDITOR_API.cspecValHelp`. The tooltips are kept under 1,000 characters (the longest
    is 936).
  - A class_specs.json key may have a fourth item, the class's own description
    (`make_class_specs.py`), which `cspecGroups` uses over the shared event's. The shipped file
    got its 81 own descriptions merged in with its SH / BT marks kept: those come from Allied
    Assault's dumpallclasses listing, which a rebuild needs.
- A brush entity's `"angles"` (1.0.389). The game turns the entity about its origin when it spawns
  (`SimpleEntity::SetAngles`, `ScriptSlave::SetAnglesEvent`), and the compiler leaves the key alone.
  - `TURN` (ei to its angles, a Modify row's key first) is worked out by `turnCalc`: on every rebuild
    and by `brSync`. `doorXf` is the turn, then a door's swing, then Modify's move, and every way of
    posing an entity (`entPose`) goes through it from one shared copy of its geometry (`POSED.m`),
    so no two of them add up. `turnPivot` is the origin, or 0 0 0 with none.
  - `SC.pos`, the prims' bounds and face planes are then where it is drawn; the text is not. What
    reads the text to reshape something has to look at `TURN` first: `edTurnStop` in a tool's press,
    `edTurnedSel` for buttons, and `edTurnGuard` in `edDo` / `edDoMany` for all the rest, which lets a
    change through when no point in it moves.
  - A turned brush read as a cutter, a size to match or a face to land on comes from `edFacesDrawn`
    or the scene. `edTextPt` takes a drawn point back to the text, for a texture's place.
  - Modify's Yaw, angle boxes and rings go by `modAngRows`, which the editor narrows to rows that
    aren't brush entities, or have only `angle` (yaw only). `brRow` lives in the editor's own scope,
    so a `typeof brRow` check in the page's code never finds it.
  - `edTurnIn` turns the text (`edRotText`) and takes the key out of it (`edKeyOutOp`) and out of the
    Modify rows, or a save would write it back. `edTurnOff` is a Modify change.
- Textures that stay put (1.0.380).
  - A texture is laid along the wall or floor nearest to the way its face points. At exactly 45
    degrees two are equally near and the last decimal of the points decides (`edTexAxis`, the same
    choice as the page's `texVecs`). `edFaceLine` writes points to 3 places, or up to 6 where
    3 would name the other wall (`edFaceWritten`). `edShiftFace` moves a face and keeps its wall
    (`edKeepAxis`: other roundings first, then `edTurnLock` for the new wall); Move, Copy, Resize,
    Push out, `facesFromCorners`, `edMatchFaces` and Modify's `brMoveFace` use it.
  - Scales are written to 9 places (`edN9`). `edNumField`, `edNumOf` and `edNumPut` are number
    boxes that show 3 places and stand for the whole number until something is typed in them.
