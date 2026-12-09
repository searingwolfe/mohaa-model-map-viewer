#!/usr/bin/env python3
# -*- coding: utf-8 -*-
# ==============================================================================
#  mohaa_map_fx.py  --  the client effects (emitters) of the models a map places
#
#  A .tik can carry client effects: emitters that run from the moment the model exists
#  (fire, waterfalls, sparks), one-shots that fire when it spawns, and animation frame
#  commands that start or stop them (a model's "start" animation, for one). The Model Viewer
#  works all of this out in its own page; this module does the same work at map-build time
#  so the Map Viewer's page can run them where the map places the model.
#
#    fx_for_tik()    one model's effects as the record the page runs: its emitters (with
#                    their sprite pictures), init one-shots and animations
#    SpriteResolver  turns each emitter's `model` (a .spr, a volumetric smoke type or a
#                    sub-.tik) into a picture and the shader's blend and sizing rules
#
#  The parsing is the Model Viewer's own (mohaa_view.parse_tik_emitters, tik_anim_fx,
#  expand_subfx). SpriteResolver is the Model Viewer launcher's sprite resolver, which
#  needs a window, kept here so a map can be built without one; keep the two in step.
#
#  Nothing here touches Tk or the network. Failures are logged (MC.swallowed) and the
#  model is simply built without effects.
# ==============================================================================
# --- Vendored dependencies (bin/libs on Windows, bin/libs-linux on Linux, bin/libs-mac on macOS)
import sys
import os
_LIBS_NAME = "libs" if sys.platform.startswith("win") else ("libs-mac" if sys.platform == "darwin" else "libs-linux")
_libs_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), _LIBS_NAME)
if os.path.isdir(_libs_dir) and _libs_dir not in sys.path:
    sys.path.insert(0, _libs_dir)
_bin_dir = os.path.dirname(os.path.abspath(__file__))
if _bin_dir not in sys.path:
    sys.path.insert(0, _bin_dir)
import re
import struct
import tempfile

import mohaa_common as MC                       # logging, swallowed(), atomic writes, Pillow guard
try:
    import mohaa_view as MV                     # the .tik emitter and animation parsers
except Exception:                               # pragma: no cover - shipped together
    MC.swallowed()
    MV = None
try:
    import mohaa_textures as MTX                # pictures and shader properties from the paks
except Exception:                               # pragma: no cover - shipped together
    MC.swallowed()
    MTX = None

# ------------------------------------------------------------------------------
#  Constants
# ------------------------------------------------------------------------------
MAX_ANIMS = 64                  # animations kept per model
MAX_EMITTERS = 160              # emitters (with the ones animations add) kept per model
SKC_HEADER = 0x30               # bytes of an .skc header that hold what the page needs


class SpriteResolver:
    """Picks the picture and the blend, size and motion rules for each emitter's `model`.

    vfs: the loaded paks (mohaa_textures.Vfs); shaders: shader name -> texture;
    props: mohaa_textures.build_shader_props(vfs); tmp: a folder for scratch files.
    resolve(emitters) returns {model_ref_lower: entry}."""

    def __init__(self, vfs, shaders, props, tmp=None):
        self._vfs = vfs
        self._SH = shaders
        self._PROPS = props
        self._tmp = tmp or tempfile.gettempdir()

    def resolve(self, emitters):
        """The sprite entries for these emitters (see _resolve_emitter_sprites)."""
        return self._resolve_emitter_sprites(emitters)

    def _submodel_basesize(self, sub_text):
        """For a .tik sub-model particle (e.g. bh_metal_fastpiece -> splinter.skd), return
        (longest_world_size, aspect) where size = the skelmodel's longest bind-pose axis
        times the sub-tik's `scale`, and aspect = longest/middle extent. Lets the viewer
        draw mesh particles as the small, thin slivers they are. Returns (0.0, 1.0) on miss."""
        if self._vfs is None: return (0.0, 1.0)
        try:
            import mohaa_view as MV
            pathhead, skel = MV.parse_tik_setup_head(sub_text)
            if not skel: return (0.0, 1.0)
            skel=skel.replace("\\","/").strip().strip('"')
            pathhead=(pathhead or "").replace("\\","/").strip().strip('"')
            m=re.search(r'\bscale\s+([-\d.]+)', sub_text, re.I)
            tscale=float(m.group(1)) if m else 1.0
            cands=[]
            if "/" in skel or skel.lower().startswith("models/"): cands.append(skel)
            if pathhead: cands.append(pathhead.rstrip("/")+"/"+os.path.basename(skel))
            skel_vfs=None
            for c in cands:
                if self._vfs.exists(c): skel_vfs=self._vfs._k(c); break
            if not skel_vfs:
                bn="/"+os.path.basename(skel).lower()
                for k in self._vfs.names():
                    if k.endswith(bn): skel_vfs=k; break
            if not skel_vfs: return (0.0, 1.0)
            data=self._vfs.read(skel_vfs)
            if not data: return (0.0, 1.0)
            tmp=os.path.join(self._tmp or ".","_submodel_"+os.path.basename(skel))
            MC.atomic_write_bytes(tmp,data)
            try: dims=MV.skd_bind_dims(MV.parse_skd(tmp))
            finally:
                try: os.remove(tmp)
                except OSError: MC.swallowed()
            longest=dims[0]; middle=dims[1] if len(dims)>1 and dims[1]>0.01 else longest
            aspect=round(longest/middle, 3) if middle>0.01 else 1.0
            return (round(longest*tscale, 3), aspect)
        except Exception:
            MC.swallowed()
            return (0.0, 1.0)

    def _submodel_pose_channels(self, sub_text, pathhead):
        """Frame-0 channels of the sub-tik's `idle` animation, used to pose its skelmodel.

        A tempmodel from an RT_MODEL .tik is posed by an animation, not the raw skeleton:
        SpawnTempModel uses Anim_NumForName(tiki,"idle"), falling back to animation 0, at frame
        0 (cg_tempmodels.cpp:1337-1347). With identity rotations instead, e.g. muzflash.tik
        lies across the barrel rather than along it. Returns {} on any miss."""
        if self._vfs is None: return {}
        try:
            import mohaa_view as MV
            anims=MV.parse_tik_animations(sub_text)
            if not anims: return {}
            pick=None
            for a in anims:
                if (a.get("name") or "").strip().lower()=="idle": pick=a; break
            if pick is None: pick=anims[0]          # Anim_NumForName miss -> index 0
            ref=(pick.get("file") or "").replace("\\","/").strip().strip('"')
            if not ref: return {}
            pathhead=(pathhead or "").replace("\\","/").strip().strip('"')
            cands=[]
            if "/" in ref or ref.lower().startswith("models/"): cands.append(ref)
            if pathhead: cands.append(pathhead.rstrip("/")+"/"+os.path.basename(ref))
            key=None
            for c in cands:
                if self._vfs.exists(c): key=self._vfs._k(c); break
            if not key:
                bn="/"+os.path.basename(ref).lower()
                for k in self._vfs.names():
                    if k.endswith(bn): key=k; break
            if not key: return {}
            data=self._vfs.read(key)
            if not data: return {}
            tmp=os.path.join(self._tmp or ".","_subanim_"+os.path.basename(ref))
            MC.atomic_write_bytes(tmp,data)
            try: skc=MV.parse_skc(tmp)
            finally:
                try: os.remove(tmp)
                except OSError: MC.swallowed()
            fr=skc.get("frames") or []
            return dict(fr[0]) if fr else {}
        except Exception:
            MC.swallowed()
            return {}

    def _submodel_mesh(self, sub_text, max_aspect=3.0):
        """Bind-pose geometry for a .tik sub-model debris particle (metal_section, ibeam_piece):
        {v:[[x,y,z]...], t:[[a,b,c]...], ...} in model space (Z-up), scaled by the sub-tik
        `scale`, so the viewer can draw it as a 3D chunk. Returns None for thin slivers
        (aspect >= max_aspect, drawn as oriented billboards), sprite shaders, or on any miss."""
        if self._vfs is None: return None
        try:
            import mohaa_view as MV
            pathhead, skel = MV.parse_tik_setup_head(sub_text)
            if not skel: return None
            # Autosprite/animmap shaders (bh_wood_puff, bh_stone_puff) are camera-facing sprites
            # in-game, not meshes; their flat quad would otherwise render as a black square. Real
            # debris (bh_wood_piece) still gets a mesh.
            _shm=re.search(r'surface\s+\S+\s+shader\s+(\S+)', sub_text, re.I)
            if _shm and self._PROPS:
                _sp=(self._PROPS or {}).get(_shm.group(1).strip().lower())
                if _sp and (_sp.get("autosprite") or _sp.get("autosprite2") or _sp.get("frames")):
                    return None
            skel=skel.replace("\\","/").strip().strip('"')
            pathhead=(pathhead or "").replace("\\","/").strip().strip('"')
            m=re.search(r'\bscale\s+([-\d.]+)', sub_text, re.I)
            tscale=float(m.group(1)) if m else 1.0
            cands=[]
            if "/" in skel or skel.lower().startswith("models/"): cands.append(skel)
            if pathhead: cands.append(pathhead.rstrip("/")+"/"+os.path.basename(skel))
            skel_vfs=None
            for c in cands:
                if self._vfs.exists(c): skel_vfs=self._vfs._k(c); break
            if not skel_vfs:
                bn="/"+os.path.basename(skel).lower()
                for k in self._vfs.names():
                    if k.endswith(bn): skel_vfs=k; break
            if not skel_vfs: return None
            data=self._vfs.read(skel_vfs)
            if not data: return None
            tmp=os.path.join(self._tmp or ".","_mesh_"+os.path.basename(skel))
            MC.atomic_write_bytes(tmp,data)
            try: skd=MV.parse_skd(tmp)
            finally:
                try: os.remove(tmp)
                except OSError: MC.swallowed()
            # Pose the skeleton like the engine: the sub-tik's `idle` animation at frame 0
            # (cg_tempmodels.cpp:1337-1347).
            _ch=self._submodel_pose_channels(sub_text, pathhead)
            dims=MV.skd_bind_dims(skd, _ch)
            longest=dims[0]; mid=dims[1] if len(dims)>1 and dims[1]>0.01 else longest
            if mid>0.01 and (longest/mid)>=max_aspect: return None    # thin sliver -> billboard
            wR,wT=MV.compute_world(skd["bones"], _ch)
            verts=[]; tris=[]; uvs=[]; cen=[0.0,0.0,0.0]; nv=0; base=0
            for s in skd["surfaces"]:
                sv=[]
                for weights in s["verts"]:
                    P=[0.0,0.0,0.0]
                    for w in weights:
                        bi,wv,offv=w[0],w[1],w[2]
                        wp=MV.v_add(MV.mat_vec(wR[bi],offv),wT[bi])
                        P=[P[k]+wv*wp[k] for k in range(3)]
                    sv.append(P); cen=[cen[k]+P[k] for k in range(3)]; nv+=1
                # Per-vertex UVs so the viewer can texture the chunk with its real skin.
                _suv=s.get("uvs") or []
                for k in range(len(s["verts"])):
                    if k<len(_suv): uvs.extend([round(_suv[k][0],4),round(_suv[k][1],4)])
                    else: uvs.extend([0.0,0.0])
                for tr in s["tris"]:
                    tris.append([tr[0]+base,tr[1]+base,tr[2]+base])
                verts.extend(sv); base+=len(sv)
            if nv==0 or not tris: return None
            cen=[cen[k]/nv for k in range(3)]
            # Keep native model space (don't re-centre). A tempmodel's vertices rotate about the
            # entity origin with the particle's random angles (cg_tempmodels.cpp:1492-1494), so a
            # card authored away from its origin (bh_foliage_leaf's leaf.skd) is swung onto a shell
            # of radius |centroid|*scale. For fx_leaves_blowing that is the only per-leaf spread the
            # engine has; radialvelocity leaves the leaves at rest (cg_tempmodels.cpp:1511-1521).
            V=[[round(p[k]*tscale,3) for k in range(3)] for p in verts]
            out={"v":V,"t":tris}
            if any(uvs): out["uv"]=uvs
            # Texture from the sub-tik's first `surface <n> shader <s>` (tempmodels render with their
            # own skin in-game); the flat colour remains the fallback.
            try:
                m2=re.search(r'surface\s+\S+\s+shader\s+(\S+)', sub_text, re.I)
                if m2:
                    sh=m2.group(1).strip()
                    # Blend mode first, since it also decides the texture encoding. e.g. muzflash.tik's
                    # muzmodel shader is `blendFunc GL_SRC_ALPHA GL_ONE`: the card is added to the scene, so
                    # its black surround contributes nothing. `add` makes the viewer composite it additively
                    # without flat shading (no rgbGen -> CGEN_IDENTITY_LIGHTING, tr_shader.c:1755-1765).
                    _sp2=(self._PROPS or {}).get(sh.lower())
                    _add=bool(_sp2 and _sp2.get("additive"))
                    if _add: out["add"]=True
                    mp=self._SH.get(sh.lower()) if self._SH else None
                    t=self._vfs.find_texture(mp) if mp else self._vfs.find_texture(sh)
                    if t:
                        # Additive surfaces need a real alpha channel. In GL the black surround of a 24-bit
                        # texture adds nothing, but Canvas 'lighter' over a transparent canvas still adds alpha
                        # for every opaque texel, painting a black rectangle around e.g. the mg42 muzzle flash.
                        # emitter_clean (as used for additive sprites) keys near-black to transparent.
                        d=MTX.texture_to_dataurl(self._vfs,t,max_dim=512,keep_alpha=True,
                                                 emitter_clean=_add)
                        if d: out["tex"]=d
            except Exception:
                MC.swallowed()
            return out
        except Exception:
            MC.swallowed()
            return None

    def _avg_tex_color(self, texpath):
        """Mean RGB (0..1) of a VFS texture, for flat-shading 3D debris chunks. Metal-grey on miss."""
        default=[0.56,0.56,0.60]
        if not texpath or self._vfs is None: return default
        try:
            import io
            Image = MC.pil_image()          # Pillow >= 10.3, pixel limit set (mohaa_common)
            data=self._vfs.read(texpath)
            if not data: return default
            with Image.open(io.BytesIO(data)) as im:
                px=list(im.convert("RGB").resize((8,8)).getdata())
            n=len(px)
            if not n: return default
            return [round(sum(p[k] for p in px)/n/255.0,3) for k in range(3)]
        except Exception:
            MC.swallowed()
            return default

    def _resolve_emitter_sprites(self, emitters):
        """Resolve each emitter's `model` reference to a billboard sprite.

        Returns {model_ref_lower: entry}. An entry is {"tex": data URL, ...} plus render hints
        (additive, frames/fps, bundle, sprite_type, spritescale, texw/texh, basesize, mesh, ...),
        or {"subfx": [...]} for a dummy sub-tik whose effects the viewer flattens.
          .spr / volumetric -> the sprite's shader or image
          .tik              -> the sub-model's first `surface ... shader ...` texture"""
        out={}
        if self._vfs is None or MTX is None: return out
        for e in emitters:
            ref=(e.get("model") or "").replace("\\","/").strip().strip('"')
            if not ref: continue
            rl=ref.lower()
            if rl in out: continue
            du=None; shname=None; basesize=0.0; baseaspect=1.0; tp=None; _mesh=None; _banim=None; _edu=None
            # Volumetric smoke (`volumetric` flag, or `model <type>` naming one of the 12
            # cg_vsstypes) always renders with VSSSource.spr / VSSSource2.spr
            # (cg_volumetricsmoke.cpp), so map it to the vsssource sprite.
            _VSS_TYPES={"default","gun","bulletimpact","bulletdirtimpact","heavy","steam",
                        "mist","smokegrenade","grenade","fire","greasefire","debris"}
            is_vol=("volumetric" in (e.get("flags") or [])) or (rl in _VSS_TYPES)
            try:
                if is_vol:
                    base="vsssource"
                    cands=["textures/sprites/vsssource.tga","vsssource","sprites/vsssource"]
                    sh=self._SH.get(base) if self._SH else None
                    if sh: cands.insert(0,sh)
                    for c in cands:
                        t=self._vfs.find_texture(c)
                        if t: tp=t; du=MTX.texture_to_dataurl(self._vfs,tp,max_dim=512,emitter_clean=True); shname=base; break
                    # Each VSS puff draws through the vsssource shader (AddVSSSources,
                    # cg_volumetricsmoke.cpp:1167-1168; model chosen by T_RANDOMROLL, :1331-1340) with its
                    # counter-rotating GL_MODULATE bundle. Ship the animated bundle like the .spr path so the
                    # puffs render as grey wisps rather than dense white blobs.
                    if tp is not None and self._PROPS:
                        _pp=(self._PROPS or {}).get(base)
                        if _pp and _pp.get("bundle"):
                            _bd=_pp["bundle"]
                            _bt=self._vfs.find_texture(_bd.get("map") or "")
                            if _bt and (_bd.get("scroll") or _bd.get("rotate")):
                                _banim=(_bt,_bd)
                elif rl.endswith(".spr"):
                    # SPR_RegisterSprite (renderergl1/tr_sprite.c:31-56): the shader name is the .spr path
                    # minus its extension (`textures/effects/bang.spr` -> "textures/effects/bang"), falling
                    # back to an implicit shader from the same-path image. Basename candidates follow.
                    base=os.path.splitext(os.path.basename(rl))[0]
                    full=os.path.splitext(rl)[0]                       # path-noext shader name
                    cands=[]
                    if self._SH:
                        for k in (full, base):
                            sh=self._SH.get(k)
                            if sh and sh not in cands: cands.append(sh)
                    for c in (full+".tga", full+".jpg",
                              "textures/sprites/"+base+".tga", base, "sprites/"+base):
                        if c not in cands: cands.append(c)
                    shname=full if (self._PROPS or {}).get(full) else base
                    # A static detail bundle (nextbundle GL_MODULATE) is baked into the sprite pixels, e.g.
                    # mortar_dirthit's 8x16 mortar_noise grain.
                    _pp=(self._PROPS or {}).get(shname)
                    _bpath=None; _bscale=(1.0,1.0)
                    if _pp and _pp.get("bundle"):
                        _bd=_pp["bundle"]
                        _bt=self._vfs.find_texture(_bd.get("map") or "")
                        if _bt:
                            if _bd.get("scroll") or _bd.get("rotate"):
                                # Animated tcmods aren't baked; they're exported for runtime compositing so the
                                # grain drifts/spins like in-game.
                                _banim=(_bt,_bd)
                            else:
                                _bpath=_bt; _bscale=tuple(_bd.get("scale") or (1.0,1.0))
                    _edu=None
                    for c in cands:
                        t=self._vfs.find_texture(c)
                        if t: tp=t; du=MTX.texture_to_dataurl(self._vfs,tp,max_dim=512,emitter_clean=True,bundle_path=_bpath,bundle_scale=_bscale); break
                    # Erosion source for animated bundles: the viewer thresholds its alpha-test pattern
                    # from a static base x noise bake at phase 0 (the noise alpha carries the granular
                    # dissolve). The unbaked `du` stays the RGB source so the grain still moves.
                    if tp is not None and _banim is not None:
                        _abt,_abd=_banim
                        _edu=MTX.texture_to_dataurl(self._vfs,tp,max_dim=512,emitter_clean=True,
                                                    bundle_path=_abt,
                                                    bundle_scale=tuple(_abd.get("scale") or (1.0,1.0)))
                    # animmap-only shaders (e.g. air_explosion) have no base `map`, so every candidate
                    # misses. Use the first animmap frame as the base; the frame list is applied below.
                    if not du:
                        for _nm in (full, base):
                            _p=(self._PROPS or {}).get(_nm)
                            if _p and _p.get("frames"):
                                _ft=self._vfs.find_texture(_p["frames"][0])
                                if _ft:
                                    tp=_ft; shname=_nm
                                    du=MTX.texture_to_dataurl(self._vfs,tp,max_dim=512,emitter_clean=True)
                                    break
                elif rl.endswith(".tik"):
                    data=self._vfs.read(rl) if self._vfs.exists(rl) else None
                    if data is None:
                        bn="/"+os.path.basename(rl)
                        k=next((k for k in self._vfs.names() if k.endswith(bn)),None)
                        data=self._vfs.read(k) if k else None
                    if data:
                        sub=data.decode("latin-1","replace")
                        m=re.search(r'surface\s+\S+\s+shader\s+(\S+)',sub,re.I)
                        sh=m.group(1).strip() if m else None
                        if sh:
                            shname=sh
                            mp=self._SH.get(sh.lower()) if self._SH else None
                            tp=self._vfs.find_texture(mp) if mp else self._vfs.find_texture(sh)
                            # animmap-only shader (bh_wood_puff / bh_stone_puff: `animmap 20 woodpuff1..7.tga`) has
                            # no base texture; use the first frame, as the .spr path does.
                            if not tp and self._PROPS:
                                _pp=(self._PROPS or {}).get(sh.lower())
                                if _pp and _pp.get("frames"):
                                    tp=self._vfs.find_texture(_pp["frames"][0])
                        if tp: du=MTX.texture_to_dataurl(self._vfs,tp,max_dim=512,emitter_clean=True)
                        # Dummy fx sub-tik (snipesmoke, gas_mushroom_cloud): nothing drawable itself; its look
                        # comes from its idle-anim originspawn one-shots and init-client emitters, exported for
                        # the viewer to flatten (expand_subfx).
                        if not du:
                            _sf=self._collect_subfx(sub)
                            if _sf:
                                out[rl]={"subfx":_sf}
                                continue
                        # A .tik particle is a real mesh: record its true size and aspect so the viewer draws it
                        # at geometry scale.
                        basesize,baseaspect=self._submodel_basesize(sub)
                        # Chunky debris (metal_section, ibeam_piece) renders as tumbling 3D geometry; thin
                        # slivers stay billboards (mesh is None for those).
                        _mesh=self._submodel_mesh(sub)
                        if _mesh is not None:
                            _mesh["color"]=self._avg_tex_color(tp)
            except Exception:
                MC.swallowed()
                du=None
            if not du: continue
            # Original (pre-downscale) texture size, used by the viewer to size .spr sprites.
            texw,texh=self._orig_tex_dims(tp)
            props=(self._PROPS or {}).get((shname or "").lower())
            # A GL_ONE source blend ignores alpha (tr_shader.c NameToSrcBlendMode), so re-encode the
            # sprite for Canvas 'lighter' (see dataurl_gl_one_additive). Debris chunks keep their
            # native alpha since they draw source-over through the mesh path.
            _glone=bool(props and props.get("additive")
                        and props.get("srcalpha") is False and _mesh is None)
            if _glone: du=MTX.dataurl_gl_one_additive(du)
            entry={"tex":du}
            # The sprite's real blend mode, so water/smoke alpha-blend instead of stacking to white.
            if props is not None:
                entry["additive"]=bool(props.get("additive"))
                # rgbvertex: whether the emitter `color` reaches the framebuffer (a plain `blendfunc add`
                # stage like corona_util stays white). srcalpha: whether the source factor reads alpha
                # at all; with `add`, alpha/fade/flickeralpha have no effect.
                if "rgbvertex" in props: entry["rgbvertex"]=bool(props.get("rgbvertex"))
                if "srcalpha"  in props: entry["srcalpha"]=bool(props.get("srcalpha"))
                # alphafunc on a blendfunc-less base stage: pixels are either fully opaque or holes
                # (tr_shader.c NameToAFunc); the viewer erodes these instead of alpha-fading.
                if props.get("atest"): entry["alphatest"]=props["atest"]
            # Animated nextbundle: ship the noise texture and tcmod params for the viewer to multiply
            # over the sprite each frame (GL_MODULATE, tr_shader.c:1841-1853). halpha marks noise
            # with real alpha, which makes the erosion pattern move as well.
            if _banim is not None:
                _abt,_abd=_banim
                # MODULATE multiplies alpha as well as RGB (A = A0*A1), so ship the noise with its alpha
                # (keep_alpha): vsssource x vsssource2's counter-rotating smoke lives in that product.
                # Alpha-tested emitters keep the opaque encode, since their erosion pattern comes from
                # the base alpha only.
                _hal=bool(MTX.texture_has_varied_alpha(self._vfs,_abt))
                _ka=bool(_hal and not (props and props.get("atest")))
                _ndu=MTX.texture_to_dataurl(self._vfs,_abt,max_dim=256,keep_alpha=_ka)
                if _ndu:
                    _bn={"tex":_ndu,"scale":list(_abd.get("scale") or (1.0,1.0))}
                    if _abd.get("scroll"):
                        _bn["scroll"]=list(_abd["scroll"]); _bn["prescale"]=bool(_abd.get("prescale"))
                    if _abd.get("rotate"): _bn["rotate"]=float(_abd["rotate"])
                    if _abd.get("brot"): _bn["brot"]=float(_abd["brot"])
                    _bn["halpha"]=_hal
                    entry["bundle"]=_bn
                if _edu: entry["erode_sprite"]=_edu
            if is_vol:
                entry["volumetric"]=True
                entry["additive"]=False   # VSS smoke is alpha-blended, never additive
                # Quad width = texW * (radius/5) * spritescale (tr_sprite.c); carry the vsssource
                # shader's spritescale.
                entry["spritescale"]=float((props or {}).get("spritescale",1.0) or 1.0)
            # sprite_type is set only for an explicit `spritegen` and exported as-is, including
            # "parallel": the viewer needs an explicit parallel to suppress roll (tr_sprite.c:84-91),
            # while no keyword keeps its default.
            if props and props.get("sprite_type"):
                entry["sprite_type"]=props["sprite_type"]
            # deformVertexes lightglow rebuilds the quad from the camera axes every frame
            # (tr_shade_calc.c LightGlowDeform) regardless of spritegen, so e.g. fire_ring
            # (`spritegen oriented` + lightglow) must render camera-facing, not as a world quad.
            if props and props.get("lightglow"):
                entry["lightglow"]=True
            # Shader spriteScale applies to every spritegen quad (RB_DrawSprite: spr->scale * entity
            # scale), e.g. muzsprite / *_spriteflash at .3/.7 in effects.shader.
            if "spritescale" not in entry:
                _ss=float((props or {}).get("spritescale",1.0) or 1.0)
                if _ss!=1.0: entry["spritescale"]=_ss
            if texw: entry["texw"]=texw
            if texh: entry["texh"]=texh
            if props and props.get("frames"):
                frames=[]
                for fp in props["frames"][:32]:
                    t=self._vfs.find_texture(fp)
                    if t:
                        d=MTX.texture_to_dataurl(self._vfs,t,max_dim=512,emitter_clean=True)
                        if _glone: d=MTX.dataurl_gl_one_additive(d)   # same GL_ONE rule per frame
                        if d: frames.append(d)
                if len(frames)>1:
                    entry["frames"]=frames; entry["fps"]=props.get("fps") or 15
                    entry["additive"]=bool(props.get("additive"))
            if basesize>0:
                entry["basesize"]=basesize; entry["baseaspect"]=baseaspect
            if _mesh is not None:
                entry["mesh"]=_mesh
            out[rl]=entry
        return out

    def _collect_subfx(self, sub_text):
        """Inner client fx of a dummy sub-.tik (a spawned tempmodel with no drawable surface):
        its animations' `enter originspawn` blocks, init-client `sfx originspawn` /
        `delayedsfx` one-shots, and init-client emitters (stream=True, so the viewer runs them
        for the tempmodel's lifetime). Returns a JSON-safe list of param dicts."""
        out=[]
        try:
            import mohaa_view as MV
            for ta in MV.parse_tik_animations(sub_text):
                for c in ta.get("client",[]):
                    if c.get("prm") and (c.get("argv") or [""])[0].lower()=="originspawn":
                        out.append(dict(c["prm"]))
            # init{client{}} `sfx <spawncmd> ( ... )` / `delayedsfx <sec> ...` one-shots.
            # bazookaexp_base.tik's entire look is these (gren_boom.spr, vsssource.spr); it has no
            # animation fx or emitter blocks.
            for s in MV.parse_tik_init_sfx(sub_text):
                if s.get("prm"):
                    q=dict(s["prm"])
                    if s.get("delay"): q["startdelay"]=s["delay"]
                    out.append(q)
            for e in MV.parse_tik_emitters(sub_text):
                q=dict(e); q["stream"]=True
                out.append(q)
        except Exception:
            MC.swallowed()
            return []
        return out

    def _orig_tex_dims(self, texpath):
        """Original (w,h) of a VFS texture before downscaling, read from the file header
        (TGA/DDS/PNG/JPEG) so it works without PIL or with odd TGA variants, then via PIL.
        Returns (0,0) on failure. The viewer sizes .spr sprites from this (e.g. mortarhit2.tga
        is 512x512; the 32px default would make those sprites 16x too small)."""
        if not texpath or self._vfs is None: return (0,0)
        try:
            data=self._vfs.read(texpath)
        except Exception:
            MC.swallowed()
            data=None
        if not data: return (0,0)
        wh=self._dims_from_header(data, texpath)
        if wh[0] and wh[1]: return wh
        try:
            import io
            Image = MC.pil_image()          # Pillow >= 10.3, pixel limit set (mohaa_common)
            with Image.open(io.BytesIO(data)) as im:
                return (int(im.size[0]), int(im.size[1]))
        except Exception:
            MC.swallowed()
            return (0,0)

    @staticmethod
    def _dims_from_header(data, texpath=""):
        """Parse width/height straight from image bytes for the formats MOHAA ships.
        No decode, no PIL - just the header fields. Returns (0,0) if unrecognised."""
        try:
            ext=texpath.rsplit(".",1)[-1].lower() if texpath else ""
            # PNG: 8-byte sig, then IHDR with big-endian w,h at offset 16
            if data[:8]==b"\x89PNG\r\n\x1a\n" and len(data)>=24:
                import struct
                w,h=struct.unpack(">II", data[16:24]); return (w,h)
            # DDS: 'DDS ' magic, height @ offset 12, width @ 16 (little-endian)
            if data[:4]==b"DDS " and len(data)>=20:
                import struct
                h,w=struct.unpack("<II", data[12:20]); return (w,h)
            # JPEG: scan segments for a SOF marker carrying height,width
            if data[:2]==b"\xff\xd8":
                import struct
                i=2; n=len(data)
                while i+9<n:
                    if data[i]!=0xFF: i+=1; continue
                    mk=data[i+1]
                    if 0xC0<=mk<=0xCF and mk not in (0xC4,0xC8,0xCC):
                        h,w=struct.unpack(">HH", data[i+5:i+9]); return (w,h)
                    if mk in (0xD8,0xD9) or 0xD0<=mk<=0xD7: i+=2; continue
                    seg=struct.unpack(">H", data[i+2:i+4])[0]; i+=2+seg
            # TGA: width @ 12, height @ 14 (little-endian uint16). TGA has no magic, so only
            # trust it for a .tga path or a plausible header.
            if len(data)>=18 and (ext=="tga" or data[1] in (0,1)):
                import struct
                w,h=struct.unpack("<HH", data[12:16]); return (w,h)
        except Exception:
            MC.swallowed()
        return (0,0)


# ------------------------------------------------------------------------------
#  One model's effects
# ------------------------------------------------------------------------------
def _find_in_vfs(vfs, ref, base_dirs):
    """A file a .tik refers to: as given, then in each base folder, then anywhere by name
    (some retail .tiks carry stale paths). The paks' own key, or None."""
    ref = (ref or "").replace("\\", "/").strip().strip('"')
    if not ref or ".." in ref:
        return None
    cands = [ref]
    for d in base_dirs:
        if d:
            cands.append(d.rstrip("/") + "/" + ref)
            cands.append(d.rstrip("/") + "/" + os.path.basename(ref))
    for c in cands:
        if vfs.exists(c):
            return vfs._k(c)
    bn = "/" + os.path.basename(ref).lower()
    for k in vfs.names():
        if k.endswith(bn):
            return k
    return None


def skc_timing(vfs, ref, base_dirs):
    """(frames, seconds per frame) of an animation's .skc, read from its header. An alias
    whose .skc is missing or odd still runs its frame commands in the game, as a one-frame
    hold, so that is what comes back for it: (1, 0.1)."""
    try:
        key = _find_in_vfs(vfs, ref, base_dirs)
        if not key or not key.lower().endswith(".skc"):
            return 1, 0.1
        data = vfs.read(key)
        if not data or len(data) < SKC_HEADER or data[:4] != b"SKAN":
            return 1, 0.1
        ft = struct.unpack_from("<f", data, 0x10)[0]
        nf = struct.unpack_from("<i", data, 0x2C)[0]
        if not (0 < nf <= 20000) or not (0.001 <= ft <= 5.0):
            return 1, 0.1
        return nf, round(ft, 5)
    except Exception:
        MC.swallowed()
        return 1, 0.1


# Sprite facts the page needs on each emitter (the rest stay in the shared picture table)
_HINTS = ("basesize", "baseaspect", "texw", "texh", "alphatest", "spritescale", "sprite_type")
_FLAG_HINTS = ("additive", "rgbvertex", "srcalpha")


def _carry_hints(e, ent):
    """Copy a sprite entry's sizing and blend rules onto an emitter."""
    if not isinstance(ent, dict):
        return
    for k in _HINTS:
        if ent.get(k):
            e[k] = ent[k]
    for k in _FLAG_HINTS:
        if k in ent:
            e[k] = ent[k]
    if ent.get("volumetric"):
        e["volumetric"] = True
    if ent.get("lightglow"):
        e["lightglow"] = True
    if ent.get("mesh"):
        e["hasmesh"] = True


_PHASE_CACHE = {}


def _shader_phase(vfs, name):
    """The animMapPhase offset (a fraction of a cycle) of a shader's first stage, 0 when it has none."""
    key = (id(vfs), name.lower())
    if key in _PHASE_CACHE:
        return _PHASE_CACHE[key]
    phase = 0.0
    pat = re.compile(r"^%s[ \t]*\r?\n?[ \t]*\{.*?^\}" % re.escape(name), re.I | re.S | re.M)
    try:
        for n in vfs.names():
            if not n.endswith(".shader"):
                continue
            data = vfs.read(n)
            if not data:
                continue
            m = pat.search(data.decode("latin-1", "replace"))
            if m:
                pm = re.search(r"animmapphase\s+\S+\s+([-\d.]+)", m.group(0), re.I)
                if pm:
                    phase = float(pm.group(1))
                break
    except Exception:
        MC.swallowed()
    _PHASE_CACHE[key] = phase
    return phase


def _shader_sprites(txt, vfs, resolver):
    """{shader name: (picture entry, phase)} for the surfaces of a .tik whose shader cycles
    several pictures (animMap) and always faces the camera (fire.tik's three flame layers)."""
    out = {}
    for m in re.finditer(r"surface\s+\S+\s+shader\s+(\S+)", txt or "", re.I):
        name = m.group(1).strip().strip('"')
        if name.lower() in out or len(out) >= 8:
            continue
        try:
            got = resolver.resolve([{"model": name + ".spr", "flags": [], "name": "ss"}])
        except Exception:
            MC.swallowed()
            continue
        ent = got.get(name.lower() + ".spr")
        if isinstance(ent, dict) and len(ent.get("frames") or []) > 1:
            out[name.lower()] = (ent, _shader_phase(vfs, name))
    return out


def fx_for_tik(txt, tik_path, vfs, resolver):
    """One model's client effects as the page runs them, or None when it has none.

    txt: the .tik's text with its $include files in; tik_path: its place in the paks;
    vfs: the paks; resolver: a SpriteResolver. The record:
      em    the emitters (the Model Viewer's records, sprite rules carried on each)
      spr   {model reference: picture entry}, shared by the emitters that use it
      init  {"spawn": [{"em", "delay"}], "period"} one-shots fired when the model appears
      an    [{"n": name, "fr": frames, "ft": seconds per frame, "fx": frame commands}]
      dd    True when the game never draws the model itself (an effect anchor)
      cn    the .tik's own classname (animate, ...)"""
    if MV is None or not txt or not isinstance(txt, str):
        return None
    try:
        emitters = MV.parse_tik_emitters(txt)
    except Exception:
        MC.swallowed()
        return None
    # Frame commands: the one-shots that animations carry
    try:
        tikanims = MV.parse_tik_animations(txt)
    except Exception:
        MC.swallowed()
        tikanims = []
    # Init one-shots (`sfx originspawn ( ... )`): they fire when the model appears
    initfx = None
    try:
        blocks = MV.parse_tik_init_sfx(txt)
    except Exception:
        MC.swallowed()
        blocks = []
    if blocks:
        spawn = []
        period = 0.0
        for blk in blocks:
            prm = dict(blk["prm"])
            prm["name"] = "initfx_%d" % len(emitters)
            prm["kind"] = blk["cmd"]
            prm["animfx"] = True
            if blk.get("tag"):
                prm["tag"] = blk["tag"]
            emitters.append(prm)
            spawn.append({"em": len(emitters) - 1, "delay": round(blk["delay"], 4)})
            period = max(period, blk["delay"] + float(prm.get("life") or 1.0))
        initfx = {"spawn": spawn, "period": round(max(1.0, period), 3)}
    try:
        classname = MV.parse_tik_classname(txt)
    except Exception:
        MC.swallowed()
        classname = None
    # A hidden `classname animate` effect sits idle until the level plays its "start"
    # animation, whose emitteron turns the emitters on (the Model Viewer does the same)
    hidden = bool(re.search(r"rendereffects\s+\+?dontdraw", txt, re.I))
    if (classname or "").lower() == "animate" and hidden:
        for e in emitters:
            if "startoff" not in e["flags"]:
                e["flags"].append("startoff")
    dontdraw = hidden
    try:
        dontdraw = hidden or bool(MV.parse_tik_server_hidden(txt))
    except Exception:
        MC.swallowed()
    tik_dir = os.path.dirname((tik_path or "").lower())
    anims = []
    for ta in tikanims[:MAX_ANIMS]:
        try:
            fx = MV.tik_anim_fx(ta, emitters)
        except Exception:
            MC.swallowed()
            fx = None
        nf, ft = skc_timing(vfs, ta.get("file"), [tik_dir])
        anims.append({"n": ta["name"], "fr": nf, "ft": ft, "fx": fx})
    shader_sprites = _shader_sprites(txt, vfs, resolver)
    if (not emitters and not shader_sprites) or len(emitters) > MAX_EMITTERS * 4:
        return None
    # The pictures, and the rules of each sprite's blend and size
    try:
        spritemap = resolver.resolve(emitters)
    except Exception:
        MC.swallowed()
        spritemap = {}
    for e in emitters:
        ref = (e.get("model") or "").lower()
        ent = spritemap.get(ref)
        if ent is None:
            continue
        if isinstance(ent, dict) and ent.get("subfx"):
            e["_subfx"] = ent["subfx"]
            continue
        _carry_hints(e, ent)
        e["sprite"] = ent
    try:
        MV.expand_subfx(emitters, [{"name": a["n"], "fx": a["fx"]} for a in anims], spritemap)
    except Exception:
        MC.swallowed()
    spr = {}
    for e in emitters:
        ent = e.pop("sprite", None)
        e.pop("_subfx", None)
        if ent is not None:
            ref = (e.get("model") or "").lower()
            _carry_hints(e, ent)
            spr.setdefault(ref, ent)
    out = {"em": emitters, "spr": spr, "an": anims, "dd": bool(dontdraw)}
    if shader_sprites:
        # the model's own camera-facing surfaces whose shader cycles pictures (a fire)
        out["ss"] = {}
        shared = {}
        for name, (ent, phase) in shader_sprites.items():
            # layers of one flame use the same pictures: ship them once
            sig = (len(ent["frames"]), ent["frames"][0], ent["frames"][-1])
            key = shared.setdefault(sig, "ss:" + name)
            out["spr"].setdefault(key, ent)
            out["ss"][name] = {"k": key, "ph": phase}
    if initfx:
        out["init"] = initfx
    if classname:
        out["cn"] = classname
    return out


class LazyResolver:
    """A SpriteResolver for one set of paks whose shader index and properties (about half a
    second of work) are only made when a model with emitters first needs them."""

    def __init__(self, vfs):
        self._vfs = vfs
        self._r = None

    def resolve(self, emitters):
        """See SpriteResolver.resolve."""
        if self._r is None:
            if MTX is None:
                return {}
            shaders = MTX.build_shader_index(self._vfs, {})
            props = MTX.build_shader_props(self._vfs)
            self._r = SpriteResolver(self._vfs, shaders, props)
        return self._r.resolve(emitters)


def resolver_for(vfs):
    """The LazyResolver kept on these paks (made once per set of paks)."""
    r = getattr(vfs, "_mohaa_fx_resolver", None)
    if r is None:
        r = LazyResolver(vfs)
        try:
            vfs._mohaa_fx_resolver = r
        except AttributeError:
            MC.swallowed()
    return r
