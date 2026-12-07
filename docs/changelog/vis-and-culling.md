# Visibility and culling

What decides how much of a map the game draws, found by compiling test rooms and copies of
the stock Omaha Beach maps with the built-in compiler (December 2026). Figures are from the
compiled `.bsp`'s visibility data, looking all ways, with doors and the view cone ignored.

## What blocks vis

A brush blocks vis only when all of these are true:

- it belongs to the world (or a `func_group`), not to another entity;
- it is not `detail`;
- it is solid and not translucent.

The compiler takes a brush's contents from its **first face** (`SetBrushContents` in
`map.c`): the shader's contents plus the contents number written on that face in the `.map`.

| Blocks vis | Does not block vis |
|---|---|
| Ordinary textures and sky; `common/` caulk, caulksky, caulkshadow, black, trigger, ladder, light, portal, skyportal, rain, patharea, rope, modelshader, blank_lightmap, adjustable_color, switchflat, switchflat_pulse | Every clip texture, hint, skip, waterskip, vis, nodraw, origin, sunblock, white_volumetric, adjustable_volumetric, static_visible, blastmark3; water, glass and fence textures; anything `detail`; brush entities; patches; terrain; static models |

An areaportal blocks only while its door is shut. Some textures look cut-out but still block:
`algiers/afrikatrim_set1`, for one, has its `surfaceparm fence` line commented out.

Terrain is not part of the BSP tree, so a hill never hides what is behind it. Outdoors, the
things that can are structural brushes and `vis_leafgroup`s.

## Traps with the first face

- **`common/nodraw` listed first** makes the whole brush see-through, even a thick wall. A
  two-room test map leaks unless a solid face comes first.
- **A hint brush whose first face is `common/skip`** becomes detail (skip is translucent) and
  splits nothing. Putting `common/hint` on every face is the safe choice.
- **Decompiled maps can reorder faces.** A compiled `.bsp` lists a brush's sides with the
  axis-aligned ones first, which can put a nodraw side first. The brush was solid in the
  original compile but comes out see-through when the decompiled `.map` is compiled again.
  Using caulk instead of nodraw on those faces avoids it.

## Hints and vis groups

- A `common/hint` brush splits the map where you want a portal. In one `m3l1b` bunker room,
  removing four hints raised what is seen from inside them from 68% to 86% of clusters, and
  from about 6,200 to 15,000 triangles.
- Judge hints with **full** vis. Fast vis showed 94% with the hints in, more than full vis
  without them.
- The stock maps also use `vis_leafgroup` entities made of `common/vis` brushes. A group never
  sees the groups its `target` names, and that is one way only: to hide two areas from each
  other, each must name the other. A vis brush that is in no group only splits, like a hint.
- A map decompiled from a `.bsp` gets the original groups written into it, so compiling it
  never needs the original `.bsp`.
- The editor's **Copy** leaves out `targetname` and `target`, so give a copied
  `vis_leafgroup` both again or it blocks nothing.

## Areaportals and doors

- The compiler keeps areaportal brushes only in the world. One inside any entity (a door, or
  a `detail` group) is dropped with "areaportals only allowed in world".
- A brush copied from a door stays part of the door. Move it out with **Entity: the world**,
  **Move into**. Don't use **Classname** for this: on a brush entity it changes the class of
  the whole entity (a door becomes `detail`), not just the selected brush.
- The two sides must be fully sealed from each other apart from the portal, with structural
  brushes. If they aren't, the portal "doesn't touch two areas" and does nothing. Walls made
  of `detail` brushes can't seal anything: add a shell of structural caulk.
- The portal must be no thicker than its door. If the door touches only one area, opening it
  changes nothing (`SV_AdjustAreaPortalState`).
- A solid contents number left on an areaportal's face (copied from a wall) still makes two
  areas but also leaves an invisible wall. Set **Surface content** to *as the texture says*.
- While a door is shut the AI can't see through the portal either (`AreasConnected`).

## Comparing in the Map Viewer

Turn on `r_showtris 1` and use **Recompute vis** in the Map Editor to compare before and
after a change. The viewer's farplane cull reads the world's `farplane` key or `r_farplane`,
not a farplane set by the level script; set `r_farplane` by hand to match the game.

## Compiler notes

- Full vis could crash with `0xC0000005` on large maps. `CreatePassages` (`visflow.c`) copied
  a whole winding structure from a smaller allocation. Fixed in the built-in compiler.
- Still open: the built-in compiler lists static props in more leafs than the original
  compiler did (about 4 per prop against 2), so some props are drawn that needn't be. The
  cause isn't known.
