// MOHAA Map Viewer's Edit map: page code every map page carries. mohaa_map_view.py inlines
// this file at the end of the page script, just before main() runs. It is dormant until
// the page's editor mode is on (window.__EDITON__: #edit=1 in the URL the launcher opens,
// or setEditorMode(true) when View > Edit map is turned on); turning it on or off shows
// or hides its section and its picking in place, never rebuilding the page. Changes already
// made (brush entity rows, brush / patch / terrain edits) stay, save and undo with the
// mode off. It reads the page's globals and adds:
//   - the EDITOR section at the top of the side panel, with MODIFY moved up under it;
//   - New map..., which asks the launcher (mohaa-edit-new) to write a starter .map and open it;
//   - brush entities (doors, triggers, ladders...) in Modify, as whole units;
//   - the level script, edited in the page and saved beside the map by the launcher.
// The page's functions it changes are reassigned here (function declarations are plain
// global bindings), each wrapping the page's own.
//
//  MAP OF THIS SCRIPT  (search for the [NN] tag to jump)
//
//   [01]  SETUP                      the editor's state and hooks
//   [02]  BRUSH ENTITIES IN MODIFY   brush entities as whole units
//   [03]  LEVEL SCRIPT               editing the map's .scr
//   [04]  BRUSHES                    brush text, changes, tools and operations
//   [05]  PATCHES AND TERRAIN        their editing and picking
//   [06]  EDITING IN THE VIEW        draw, resize, move, clip, terrain
//   [07]  CORNERS, EDGES AND MORE    corners, textures, region, terrain blocks
//   [08]  THE PANEL                  the editor's side panel
// =============================================================================
//  [01] SETUP
// =============================================================================
(function(){
'use strict';
window.MOHAA_EDITOR=true;
const EON=()=>!!window.__EDITON__;          // the editor mode (setEditorMode in the page head)
const inHost=()=>{try{return !!(window.chrome&&window.chrome.webview);}catch(_e){return false;}};
const post=m=>{try{if(inHost()){window.chrome.webview.postMessage(m);return true;}}catch(_e){}return false;};
const fmt=v=>{const r=Math.round(v*1000)/1000;return String(Object.is(r,-0)?0:r);};

function edNew(){
  if(!post('mohaa-edit-new'))flash('New map needs the Map Viewer window (Edit map): it writes the file and opens it');
}

// =============================================================================
//  [02] BRUSH ENTITIES IN MODIFY
// =============================================================================
// A brush entity's place is its "origin" key, as in the game: SV_SetBrushModel gives the
// entity its brush model's bounds, and the model is drawn and collides at origin + bounds.
// The compiler keeps the .map's "origin" key (an origin brush's middle, a door's hinge, wins
// over it) and builds the brushes around it, so the game turns the entity about that point.
// An entity with neither has none, which is 0 0 0: its brushes stay where they are and it
// turns about the world's middle (edNoOrigin). In Modify such an entity's row gets an origin
// at the middle of its brushes (its anchor), so moving, trimming and Edit parameters work as
// for any entity. Saving turns that back into what the file holds:
//   .bsp  origin = the offset from where the compiler put it (left out when there is none),
//         or, with an origin brush, the origin moved by that offset;
//   .map  the brushes and patches themselves moved (texture shifts kept with them, as
//         MOHRadiant's texture lock does), and the origin key only if it had one.
// The map's own geometry is drawn where the row says (moved like an open door, entPose), so
// a moved door or trigger is picked and selected where it is now.
const BR=new Map();          // ei -> {base: the origin key or null, anchor, d: entPose's door-like record}
function brOk(ei){
  if(!(ei>0)||!MAP||ei>=MAP.ents.length)return false;
  // (the .bsp's static models come after its entities, with no brushes of their own; a brush
  // entity Copy adds goes at the end, after them, and is one all the same)
  const e=MAP.ents[ei],X=ENTS[ei],fs=(D.bsp&&D.bsp.firstStatic!=null)?D.bsp.firstStatic:(MAP.nMap||MAP.ents.length);
  return !!X&&X.hasGeo&&!!X.box&&!WORLDLIKE[e.cls]&&!e.scr&&(ei<fs||e.prims.some(Boolean));
}
function brInfo(ei){
  let I=BR.get(ei);if(I)return I;
  const X=ENTS[ei],b=X.box,base=parseVec(MAP.ents[ei].kvl.origin,3);
  const mid=[0,1,2].map(k=>b.origin[k]+(b.mins[k]+b.maxs[k])/2);
  I={base:base,anchor:base?base.slice():mid.map(v=>+fmt(v)),d:null};BR.set(ei,I);return I;
}
function brRow(m){return !!m&&m.ei!=null&&brOk(m.ei);}
// how far the row has moved the entity from where the map has it
function brDelta(m){const I=brInfo(m.ei),o=modOrigin(m);return[o[0]-I.anchor[0],o[1]-I.anchor[1],o[2]-I.anchor[2]];}
// the origin key the .bsp gets: base + delta, or delta alone; null for none
function brBspOrigin(m){const I=brInfo(m.ei),d=brDelta(m);
  if(I.base)return[I.base[0]+d[0],I.base[1]+d[1],I.base[2]+d[2]];
  return(d[0]||d[1]||d[2])?d:null;}
// the row's keys as the file holds them (the anchor taken back out)
function brKv(m){
  const o=brBspOrigin(m),out=[];let put=false;
  for(const[k,v]of m.kv){if(k.toLowerCase()==='origin'){if(o&&!put){out.push([k,o.map(fmt).join(' ')]);put=true;}continue;}out.push([k,v]);}
  if(o&&!put)out.push(['origin',o.map(fmt).join(' ')]);
  return out;
}

// a door works as its Modify row's keys say (doortype, angle, openangle... typed in Class
// specs) before they are saved
const _doorNew=doorNew;
doorNew=function(ei){
  const e=MAP.ents[ei],m=(MOD&&MOD.ents)?MOD.ents.find(x=>x.ei===ei&&!x.del):null;if(!e||!m)return _doorNew(ei);
  const kv=e.kv,kvl=e.kvl,hadO=kv.some(x=>x[0].toLowerCase()==='origin');
  e.kv=m.kv.filter(x=>hadO||x[0].toLowerCase()!=='origin');e.kvl={};for(const[k,v]of e.kv){const l=k.toLowerCase();if(!(l in e.kvl))e.kvl[l]=v;}
  try{return _doorNew(ei);}finally{e.kv=kv;e.kvl=kvl;}};
// a .bsp's static props (its static model lump, not its entity lump): Modify takes them, with
// Edit map on or off (they have no brushes for the editor to keep). Save as .bsp writes their
// place, turn and scale into that lump (write_bsp_entities); Save as .map and Compile... write
// them as the .map's entities. Brush entities need Edit map on (brOk): their brushes are its.
function edStaticOk(ei){
  if(!(ei>0)||!MAP||ei>=MAP.nMap||!(D.bsp&&D.bsp.firstStatic>0)||ei<D.bsp.firstStatic)return false;
  const e=MAP.ents[ei],X=ENTS[ei];return !!e&&!e.scr&&e.ts>=0&&!!X&&!!X.origin&&!X.hasGeo&&isStaticProp(ei);}
const _modTakes=modTakes;
modTakes=function(ei){return _modTakes(ei)||edStaticOk(ei)||(EON()&&brOk(ei));};

// the row a selected brush entity gets carries its anchor as its origin, in kv and orig alike
const _modSyncSel=modSyncSel;
modSyncSel=function(){
  _modSyncSel();
  let ch=false;
  for(const m of MOD.ents)if(brRow(m)&&!m.brA){m.brA=true;
    if(modKv(m,'origin')==null){const a=brInfo(m.ei).anchor.map(fmt).join(' ');m.kv.push(['origin',a]);if(m.orig)m.orig.push(['origin',a]);ch=true;}}
  if(ch)modRender();
};
const _modRestore=modRestore;
modRestore=function(s){_modRestore(s);for(const m of MOD.ents)if(brRow(m))m.brA=true;};

// Modify draws no box of its own for them: their brushes are drawn (moved), with the map's
// own label and selection
const _modDrawn=modDrawn;
modDrawn=function(i){const m=MOD.ents[i];return brRow(m)?false:_modDrawn(i);};
const _modBox=modBox;
modBox=function(m){
  if(!brRow(m))return _modBox(m);
  const X=ENTS[m.ei],b=X.box,a=brInfo(m.ei).anchor;
  return{mins:[0,1,2].map(k=>b.origin[k]+b.mins[k]-a[k]),maxs:[0,1,2].map(k=>b.origin[k]+b.maxs[k]-a[k])};
};
// Move puts its middle under the cursor, its bottom on the spot
const _modPlaceAt=modPlaceAt;
modPlaceAt=function(h,cls){
  const src=MOD.placing&&MOD.placing.move!=null?MOD.ents[MOD.placing.move]:null;
  if(!brRow(src))return _modPlaceAt(h,cls);
  if(!h||!h.point)return null;
  const b=modBox(src),p=h.point,up=-b.mins[2];
  if(!GRID.on)return[Math.round(p[0]),Math.round(p[1]),Math.round(p[2]+up)];
  const o=[gridSnap(p[0]),gridSnap(p[1]),gridSnap(p[2]+up)];if(o[2]<p[2]+up-0.01)o[2]+=gridSize();
  return o;
};
// Copy (Alt+C) with brushes selected: the editor's copy (edCarryStart), which follows the
// mouse until a click puts it down; with entities selected, Modify's; never both at once
const _modCopySel=modCopySel;
modCopySel=function(){
  if(ED.carry){edCarryEnd();flash('Copy: taken away');return;}
  let c=null;try{c=edCopySet();}catch(err){console.error(err);}
  if(c&&(c.prims.length||c.ents.length)){
    if(c.pts){flash('Copy takes brushes or entities, not both: Shift+click to leave one kind out of the selection');return;}
    if(!EON()){flash('To copy a brush, patch or terrain block, turn on "Edit map" at the top, then press Alt+C again');return;}
    try{edCarryStart(c);}catch(err){flash(err.message);}
    return;}
  _modCopySel();
};

// drawn where the rows put them: the door's own transform with the row's offset added
function brOffset(ei){
  if(!brOk(ei))return null;
  const m=MOD.ents.find(x=>x.ei===ei);if(!m||m.del||!brRow(m))return null;
  const d=brDelta(m);return(d[0]||d[1]||d[2])?d:null;
}
// Map errors looks at them there too
modGeoMove=function(m){if(!brRow(m)||m.del)return null;const d=brDelta(m);return(d[0]||d[1]||d[2])?d:null;};
// ---- "angles" on a brush entity ----------------------------------------------------------
// The game turns a brush entity by its "angles" (pitch yaw roll) about its origin when the level
// loads (SimpleEntity::SetAngles, ScriptSlave::SetAnglesEvent), on top of the way its brushes lie in
// the map. It is drawn, picked and checked turned like that here, the way a swung door is. ("angle"
// is something else: which way a door opens or a ladder faces.)
// The brushes' own text stays unturned, so what changes their shape or place by that text is refused
// (edTurnGuard) until the turn is put into the brushes, or the key taken away (edTurnHtml).
let TURN=new Map();           // ei -> its angles, for each one turned: worked out again by brSync
function turnCalc(){
  const T=new Map();
  if(MAP){const put=(ei,v)=>{const e=MAP.ents[ei],X=ENTS[ei],a=parseVec(v,3);T.delete(ei);
      if(a&&ei>0&&X&&X.hasGeo&&X.box&&!e.scr&&!WORLDLIKE[e.cls]&&a.some(x=>x%360))T.set(ei,a);};
    MAP.ents.forEach((e,ei)=>{if(e.kvl.angles!=null)put(ei,e.kvl.angles);});
    // (its Modify row's key counts, set there or in Class specs)
    for(const m of MOD.ents)if(m.ei!=null&&MAP.ents[m.ei]&&!m.del)put(m.ei,modKv(m,'angles'));}
  TURN=T;}
turnKey=function(){return'/'+[...TURN].map(x=>x[0]+':'+x[1].join(' ')).join(',');};
entAng0=function(ei){const a=TURN.get(ei);return a?a.slice():[0,0,0];};
// the point it turns about: its origin brush's middle or its "origin" key; with neither the game
// has it at the world's 0 0 0
function turnPivot(ei){const b=ENTS[ei].box;return b.none?[0,0,0]:b.origin.slice();}
function brTurn(ei){const a=TURN.get(ei);return a?{R:m3ang(a),o:turnPivot(ei),t:[0,0,0],yaw:0,ang:a.slice()}:null;}
// the turn, and then what a door does on top of it (X: its swing or slide, or null)
function turnThen(T,X){
  if(!X)return T;
  return{R:m3m(X.R,T.R),o:T.o,t:vsub(xfP(X,T.o),T.o),yaw:0,ang:[T.ang[0],T.ang[1]+(X.yaw||0),T.ang[2]]};}
// ...and Modify's move (d). An entity with no origin has its brushes moved when a .map is saved,
// and turns about 0 0 0 after that, so the move turns too
function turnMoved(ei,X,d){
  if(!d)return X;
  if(!X)return{R:M3I,o:[0,0,0],t:d,yaw:0};
  if(TURN.has(ei)&&ENTS[ei].box.none&&D.kind!=='bsp')d=m3v(X.R,d);
  return Object.assign({},X,{t:vadd(X.t,d)});}
const _doorXf=doorXf;
doorXf=function(ei){
  let X=_doorXf(ei);const T=brTurn(ei);
  if(T&&!EXP.mov.has(ei))X=turnThen(T,X);        // (Simulate and an exploder's run count from its angles already)
  return turnMoved(ei,X,brOffset(ei));};
errXf=function(ei,t){return turnMoved(ei,brTurn(ei),t)||{R:M3I,o:[0,0,0],t:[0,0,0]};};
entPl=function(ei,q){const T=TURN.size&&brTurn(ei);if(!T)return q;
  const n=xfN(T,q);return[n[0],n[1],n[2],vdot(n,xfP(T,[q[0]*q[3],q[1]*q[3],q[2]*q[3]]))];};
// Whatever poses an entity (a door, Simulate, an exploder, Modify) puts it where all of them together
// have it, starting from its geometry as the map has it, which they share: one that takes hold of
// it later would else take where it is now for that.
const _entPose=entPose;
entPose=function(d){
  if(!d.gm&&POSED.sc===SC&&POSED.m.has(d.ei))d.gm=POSED.m.get(d.ei);
  _entPose(d,doorXf(d.ei));};
// Simulate turns one with no origin about where the game has it, once its angles turn it
const _objState=objState;
objState=function(ei){
  if(OBJ.st.has(ei))return OBJ.st.get(ei);
  const s=_objState(ei),d=s.d;
  if(TURN.has(ei)&&ENTS[ei].box.none){for(let k=0;k<3;k++){d.mins[k]+=d.o[k];d.maxs[k]+=d.o[k];}d.o=[0,0,0];s.pos=[0,0,0];}
  return s;};
// what moves a brush entity the row has moved, or its angles turn (not a door): its box, as a
// door's, for what draws a moved door's box (the selection's outline, Fly to's bounds)
const _movObj=movObj;
movObj=function(ei){const d=_movObj(ei);if(d||(!TURN.has(ei)&&!brOffset(ei)))return d;
  const I=brInfo(ei);if(!I.d){const b=ENTS[ei].box;I.d={ei:ei,o:b.origin.slice(),mins:b.mins.slice(),maxs:b.maxs.slice(),gm:null};}return I.d;};
const brPosed=new Map();      // ei -> the turn and offset its geometry was last put at
function brPose(ei){
  const door=DOORS&&DOORS.get(ei);
  if(door){doorPose(door);return;}
  const I=brInfo(ei);
  if(!I.d){const b=ENTS[ei].box;I.d={ei:ei,o:b.origin.slice(),mins:b.mins.slice(),maxs:b.maxs.slice(),gm:null};}
  entPose(I.d,doorXf(ei));
}
function brSync(){
  if(!gl||!MAP)return;
  const want=new Map(),was=TURN;turnCalc();
  for(const[ei,a]of TURN)want.set(ei,a.join(' ')+'|'+(brOffset(ei)||[]).join(','));
  for(const m of MOD.ents)if(brRow(m)&&!want.has(m.ei)){const t=brOffset(m.ei);if(t)want.set(m.ei,'|'+t.join(','));}
  let moved=false;
  for(const ei of new Set([...was.keys(),...TURN.keys()]))if(String(was.get(ei))!==String(TURN.get(ei))){
    try{PG=null;PGP=null;EXP.solid=null;EXP.grid=null;}catch(_e){}   // what the paths, the player and debris bump into
    const s=OBJ.st.get(ei);                      // Simulate starts from the new angles
    if(s){if(EXP.mov.has(ei)||OBJ.runs.has(ei))s.ang0=entAng0(ei);else OBJ.st.delete(ei);}}
  for(const[ei,k]of want)if(brPosed.get(ei)!==k){brPose(ei);brPosed.set(ei,k);moved=true;}
  for(const ei of[...brPosed.keys()])if(!want.has(ei)){brPose(ei);brPosed.delete(ei);moved=true;}
  if(moved){errStale();rebuildSelection();lineDirty=true;requestDraw();}
}
// the page's first look at the map, once there is something to draw on
const _initGL=initGL;
initGL=function(){const r=_initGL.apply(this,arguments);setTimeout(()=>{try{brSync();}catch(err){console.error(err);}},0);return r;};
// r_showtris's data made anew has every entity as the map has it: the doors are put back by the
// page, these here
const _gvRebuild=gvRebuild;
gvRebuild=function(){_gvRebuild();if(GVNEW&&GV)for(const ei of brPosed.keys())if(!(DOORS&&DOORS.has(ei)))brPose(ei);};
const _modRender=modRender;
modRender=function(){_modRender();try{brSync();}catch(err){console.error(err);}try{edSaveButtons();}catch(_e){}try{edCopyBtn();}catch(_e){}
  try{if(EON()&&!!ED._entOnly!==edEntOnly())edPanel();}catch(_e){}   // the tools on or off as Modify's selection changes
  // the Classname box counts Modify's focus too, so it is drawn again when that changes (Esc
  // letting go of an entity in Modify), but not while something in the panel is being typed in
  try{const el=$('edBr');if(EON()&&ED._clsKey!==edClsShown()&&!(el&&el.contains(document.activeElement)))edPanel();}catch(_e){}
  // Clip's Cut intersects: on once 2 or more brushes are selected, off again with fewer
  try{const b=EON()&&ED.tool==='clip'?$('bEdCutX'):null;if(b&&b.disabled!==(edIxPis().length<2))edPanel();}catch(_e){}};
// Modify's own render enables its saves by its entities only: brush, patch and terrain
// changes (ED.n) count too, for Save as .map; Save as .bsp stays off and says why
function edSaveButtons(){
  const sm=$('bModSaveMap'),sb=$('bModSaveBsp');if(!sm||!sb)return;
  if(sb.dataset.title==null)sb.dataset.title=sb.title;
  if(!edSavedNow())sm.disabled=false;      // (everything undone after a save can be saved too)
  if(ED.n>0){sm.disabled=false;sb.disabled=true;
    sb.title='Brushes, patches or terrain changed, and a .bsp holds them compiled: use Save as .map (then Compile map makes the .bsp)';}
  else sb.title=sb.dataset.title;
}
// a deleted (DEL) or hidden one: its faces go with it (the map's markers already do, MOD_HID),
// also an entity that holds nothing but its origin brush, so it can't be clicked or deleted again
let BRHID=new Set();
const _faceShown=faceShown;
faceShown=function(f){
  if(BRHID.size&&BRHID.has(SC.faceEnt[f]))return false;
  // a brush, patch or terrain block added or changed here and not saved yet is drawn (and so
  // can be clicked) whatever the Show buttons hide (Caulk, Clips, Nodraw...), as Modify's
  // new entities are; only Hide on it, or on its entity, hides it
  // (New brushes off: they aren't drawn at all)
  if(EDNEW.size&&EDNEW.has(SC.facePrim[f]))return !(hiddenMask&C_NEWBR)&&!(hidPrim.size&&hidPrim.has(SC.facePrim[f]))&&!(hidEnt.size&&hidEnt.has(SC.faceEnt[f]));
  return _faceShown(f);};
const _modHideSync=modHideSync;
modHideSync=function(){
  _modHideSync();
  const s=new Set();
  for(const m of MOD.ents){
    if(!(m.ei>0)||!MAP.ents[m.ei])continue;
    const own=brRow(m)||MAP.ents[m.ei].prims.some(Boolean);
    if(own&&(m.hid||m.del))s.add(m.ei);
    else if(brRow(m)&&modNewHid(m)&&!modBusy(MOD.ents.indexOf(m)))s.add(m.ei);}
  if(s.size===BRHID.size&&[...s].every(x=>BRHID.has(x)))return;
  BRHID=s;if(gl)rebuildWorld();
};

// ---- saving: the keys and brushes as the file holds them --------------------------------
const _modSets=modSets;
modSets=function(){
  return _modSets().map(s=>{const m=MOD.ents.find(x=>x.ei===s.ei&&modIsMap(x));
    if(!brRow(m))return s;
    const I=brInfo(m.ei);
    return Object.assign({},s,{origin:I.base?I.base.slice():null,kv:m.del?MAP.ents[m.ei].kv.map(x=>[x[0],x[1]]):brKv(m)});});
};
// a brush face line: ( x y z ) ( x y z ) ( x y z ) texture sx sy rot scx scy ...
const FACE_RE=/^(\s*)\(\s*(\S+)\s+(\S+)\s+(\S+)\s*\)\s*\(\s*(\S+)\s+(\S+)\s+(\S+)\s*\)\s*\(\s*(\S+)\s+(\S+)\s+(\S+)\s*\)(\s*)(.*)$/;
function brMoveFace(ln,d){
  const r=FACE_RE.exec(ln);if(!r)return null;
  const v=r.slice(2,11).map(Number);if(v.some(x=>!isFinite(x)))return null;
  // the texture shift that keeps the picture where it was
  const t=/^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)(.*)$/.exec(r[12]),n=t&&!/^\(/.test(r[12])?t.slice(2,7).map(Number):null;
  if(n&&n.every(isFinite)){
    const was={p:v,tex:t[1],sh:[n[0],n[1]],rot:n[2],sc:[n[3],n[4]],tm:null},f=edFaceWritten(edMoveFaces([was],d,true)[0]);
    // (the turn and the scale stay as they are spelled unless they had to change)
    const lay=f.rot===n[2]&&f.sc[0]===n[3]&&f.sc[1]===n[4]?t.slice(4,7):[edN6(f.rot),edN9(f.sc[0]),edN9(f.sc[1])];
    return r[1]+edPtsText(f.p)+r[11]+t[1]+' '+fmt(f.sh[0])+' '+fmt(f.sh[1])+' '+lay.join(' ')+t[7];}
  return r[1]+edPtsText(edRoundPts(v.map((x,i)=>x+d[i%3]),3))+r[11]+r[12];
}
// a patch's control point rows: ( ( x y z s t ) ( x y z s t ) ... )
function brMovePatchRow(ln,d){
  return ln.replace(/\(\s*(-?[\d.e+-]+)\s+(-?[\d.e+-]+)\s+(-?[\d.e+-]+)\s+(-?[\d.e+-]+)\s+(-?[\d.e+-]+)\s*\)/gi,
    (all,x,y,z,s,t)=>'( '+fmt(+x+d[0])+' '+fmt(+y+d[1])+' '+fmt(+z+d[2])+' '+s+' '+t+' )');
}
// the entity's block with its keys and its brushes moved by d; throws when it holds
// something that can't be moved here (a terrain block)
// the keys a .map block gets: the brushes carry the move, so an origin only where the map
// had one (an origin brush's pivot), moved with them
function brMapKv(m){
  const I=brInfo(m.ei),d=brDelta(m),out=[];
  for(const[k,v]of m.kv){if(k.toLowerCase()!=='origin'){out.push([k,v]);continue;}
    if(I.base)out.push([k,[I.base[0]+d[0],I.base[1]+d[1],I.base[2]+d[2]].map(fmt).join(' ')]);}
  return out;
}
function brBlock(m,src){
  const lines=src.split('\n'),d=brDelta(m),out=['{',modText({kv:brMapKv(m)}).split('\n').slice(1,-1).join('\n')];
  let depth=0,kind='',started=false;
  for(let i=0;i<lines.length;i++){const ln=lines[i],s=ln.trim();
    if(!started){if(s==='{'){depth++;if(depth===2){started=true;out.push(ln);}}
      else if(depth===1&&s.startsWith('//'))out.push(ln);
      continue;}
    if(s==='{'){depth++;out.push(ln);continue;}
    if(s==='}'){depth--;if(depth===1)kind='';out.push(ln);if(depth===0)break;continue;}
    if(/^(patchdef2|patchdef3)$/i.test(s)){kind='patch';out.push(ln);continue;}
    if(/^terraindef$/i.test(s))throw new Error('it has a terrain block');
    if(/^brushdef$/i.test(s)){kind='bp';out.push(ln);continue;}
    if(d[0]||d[1]||d[2]){
      if(kind==='patch'&&/^\(\s*\(/.test(s)){out.push(brMovePatchRow(ln,d));continue;}
      if(s[0]==='('&&kind!=='patch'){const f=brMoveFace(ln,d);if(f==null)throw new Error('a brush line it can\'t read: '+s.slice(0,50));out.push(f);continue;}}
    out.push(ln);}
  return out.join('\n');
}
// the .map with the changes, as the page's own modMapText writes it (each changed entity's
// block written again, last first so the earlier offsets hold, the new ones added), with a
// brush entity's block keeping its brushes, moved
modMapText=function(){
  edTxFlush();                                   // texture clicks still waiting are made first
  let t=D.srcText;const ch=MOD.ents.filter(m=>modIsMap(m)&&modEdited(m)).sort((a,b)=>MAP.ents[b.ei].ts-MAP.ents[a.ei].ts);
  for(const m of ch){const e=MAP.ents[m.ei];if(!(e.ts>=0&&e.te>e.ts))continue;
    let blk='';
    if(!m.del){if(brRow(m)){try{blk=brBlock(m,t.slice(e.ts,e.te));}catch(err){throw new Error(entName(m.ei)+': '+err.message);}}
      else blk=edKeysKeepBrushes(m,t.slice(e.ts,e.te));}
    // a deleted entity takes the Map Editor's heading line over its block with it
    // ("// entity N (Map Editor: ...)"), so no stray heading is left in the file
    let s0=e.ts;
    if(m.del){const b0=Math.max(0,s0-400),mm=/(^|\n)[ \t]*\/\/ entity \d+ \(Map Editor[^\n]*\n\s*$/.exec(t.slice(b0,s0));
      if(mm)s0=b0+mm.index+mm[1].length;}
    t=t.slice(0,s0)+blk+t.slice(e.te);}
  t=worldMapText(t);            // the world's key lines, as its card changed them
  const add=modNewEnts();       // (not a Copy still following the mouse)
  if(add.length)t=t.replace(/\s*$/,'\n')+'// added in MOHAA Map Viewer\'s MODIFY\n'+add.map(modText).join('\n')+'\n';
  return t;
};
// a row's keys over an entity's block that keeps whatever brushes, patches or terrain the block
// has, as they are (a point entity's block is just its keys): the brushes are never left out
function edKeysKeepBrushes(m,blk){
  const kt=modText(m);let depth=0,q=false,k=-1;
  for(let i=0;i<blk.length;i++){const c=blk[i];
    if(c==='"'){q=!q;continue;}if(q)continue;
    if(c==='/'&&blk[i+1]==='/'){const j=blk.indexOf('\n',i);if(j<0)break;i=j;continue;}
    if(c==='{'){depth++;if(depth===2){k=i;break;}}else if(c==='}')depth--;}
  if(k<0)return kt;
  const ls=blk.lastIndexOf('\n',k)+1,pre=blk.slice(ls,k).trim()?k:ls;       // a "// brush 0" line before it goes along
  let st=pre;{const p0=blk.lastIndexOf('\n',ls-2)+1;if(/^\s*\/\/\s*brush/i.test(blk.slice(p0,ls)))st=p0;}
  return kt.replace(/\}\s*$/,'')+blk.slice(st,blk.lastIndexOf('}'))+'}';
}
// a .map that can't be written (a brush line it can't read) says why instead of saving
const _modSave=modSave;
modSave=function(kind){
  if(kind==='map'){try{modMapText();}catch(err){const s='Not saved: '+err.message;flash(s);$('modStat').textContent=s;modCloseAbort();return;}}
  _modSave(kind);
};
const _modCopyText=modCopyText;
modCopyText=function(){
  const sv=MOD.ents.map(m=>m.kv);
  try{MOD.ents.forEach(m=>{if(brRow(m))m.kv=brKv(m);});return _modCopyText();}
  finally{MOD.ents.forEach((m,i)=>{m.kv=sv[i];});}
};

// =============================================================================
//  [03] LEVEL SCRIPT
// =============================================================================
// the level script
// The map's .scr, beside the map file, edited in a box over the view. The launcher reads it
// (mohaa-edit-scr-load: the file beside the map, else a starting script) and saves it
// (mohaa-edit-scr-save), then builds the page again so what it spawns is redrawn; Modify's
// unsaved work and the camera come back with it.
const SCR={open:false,path:'',dirty:false,base:''};
function scrBox(){
  if($('edScr'))return $('edScr');
  const ov=document.createElement('div');ov.className='ov';ov.id='edScr';ov.style.display='none';
  ov.innerHTML='<div class="card" style="width:min(1000px,94vw);height:min(760px,90vh);display:flex;flex-direction:column">'+
    '<h3 id="edScrT" style="margin:0 0 4px">Level script</h3><div class="co" id="edScrP" style="margin-bottom:6px"></div>'+
    '<textarea id="edScrTxt" spellcheck="false" wrap="off" style="flex:1;width:100%;box-sizing:border-box;font:12px ui-monospace,Menlo,Consolas,monospace;tab-size:4;white-space:pre;resize:none"></textarea>'+
    '<div class="row" style="margin-top:8px;gap:6px"><span class="co" id="edScrSt" style="flex:1"></span>'+
    '<button id="edScrSave" title="Write it beside the map (the old file kept as .bak), then build the page again (Ctrl+S)">Save</button>'+
    '<button id="edScrClose" title="Close (Esc). Unsaved text asks first">Close</button></div></div>';
  $('stage').appendChild(ov);
  const ta=$('edScrTxt');
  ta.addEventListener('input',()=>{SCR.dirty=ta.value!==SCR.base;$('edScrSt').textContent=SCR.dirty?'changed, not saved':'';});
  ta.addEventListener('keydown',e=>{
    if(e.key==='Tab'){e.preventDefault();const a=ta.selectionStart,b=ta.selectionEnd;ta.setRangeText('\t',a,b,'end');ta.dispatchEvent(new Event('input'));}
    else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();scrSave();}
    else if(e.key==='Escape'){e.preventDefault();scrClose();}
    e.stopPropagation();});
  ov.addEventListener('keyup',e=>e.stopPropagation());
  $('edScrSave').onclick=scrSave;$('edScrClose').onclick=scrClose;
  return ov;
}
function scrOpen(){
  if(!D)return;
  if(!post('mohaa-edit-scr-load\n'+JSON.stringify({src:D.srcFile||'',name:D.name||''}))){
    flash('The level script is edited from the Map Viewer window (Edit map), which reads and writes the file');return;}
  flash('Reading the level script...');
}
// the Level script card (the "level script" link at the top) opens the editor from here
window.edScrCardBtn=()=>EON()&&inHost()?'<div class="row"><button class="sm" id="bScrEdit" title="Edit the map\'s level script in the page: Save writes it (the old one kept as .bak) and builds the page again, so what it spawns is redrawn">Edit script here...</button></div>':'';
document.addEventListener('click',e=>{const t=e.target;
  if(t&&t.closest&&t.closest('#bScrEdit,#edScrNew')){e.preventDefault();scrOpen();}});
window.MOHAA_EDIT_SCR=function(r){
  if(!r||!r.ok){flash((r&&r.msg)||'The level script can\'t be edited here');if(r&&r.msg)$('edNote2').textContent=r.msg;return;}
  const ov=scrBox();SCR.open=true;SCR.path=String(r.path||'');SCR.base=String(r.text||'');SCR.dirty=false;
  $('edScrT').textContent='Level script: '+SCR.path.split(/[\\/]/).pop();
  $('edScrP').textContent=r.note||SCR.path;$('edScrTxt').value=SCR.base;$('edScrSt').textContent='';
  ov.style.display='';stopCamera();setTimeout(()=>$('edScrTxt').focus(),0);
};
function scrClose(){
  if(SCR.dirty&&!window.confirm('The level script has changes that are not saved. Close it anyway?'))return;
  SCR.open=false;const ov=$('edScr');if(ov)ov.style.display='none';
}
function scrSave(){
  const txt=$('edScrTxt').value;
  if(!D||!post('mohaa-edit-scr-save\n'+JSON.stringify({src:D.srcFile||'',name:D.name||'',text:txt}))){flash('Saving needs the launcher');return;}
  $('edScrSt').textContent='saving...';
}
// the launcher's answer; on success it builds the page again: keep the camera and Modify's work
window.MOHAA_EDIT_SCR_SAVED=function(ok,msg){
  $('edScrSt').textContent=msg;flash(msg);
  if(!ok)return;
  SCR.base=$('edScrTxt').value;SCR.dirty=false;
  try{modBackupNow();MOD.leaving=true;}catch(_e){}
  post('mohaa-edit-scr-reload\n'+JSON.stringify({map:D.name||'',pos:cam.pos,yaw:cam.yaw,pitch:cam.pitch,roll:cam.roll}));
};
// the camera a script save kept, handed back by the launcher once the new page is ready
window.MOHAA_EDIT_CAM=function(c){
  if(!c||c.map!==(D.name||'')||!Array.isArray(c.pos)||c.pos.length!==3||!c.pos.every(isFinite))return;
  cam.pos=c.pos.map(Number);cam.yaw=+c.yaw||0;cam.pitch=+c.pitch||0;cam.roll=+c.roll||0;requestDraw();
};

// =============================================================================
//  [04] BRUSHES
// =============================================================================
// Brushes are edited in the .map text the page reads (D.srcText): each change replaces one
// brush's block (or adds or removes one), then the page reads the text again and builds its
// scene from it (edRebuild: what main() does after loading, on the same GL buffers), so a
// changed brush is drawn, picked, selected and textured as the page draws any brush. Every
// value can be typed: corners, the three points of each face's plane, move offsets, clip
// planes, texture shift / rotation / scale. Changes are steps in Modify's Undo (its
// snapshots carry how many brush changes are applied: ED.n), and they go into Modify's
// recovery file. A .bsp's brushes are compiled: once they change, the map saves as .map.
const ED={all:[],n:0,saved:0,cut:null,sel:null,face:-1,lit:false,busy:false};
const WMAX=65536;                          // q3map's MAX_WORLD_COORD
const num=(v,lo=-WMAX,hi=WMAX)=>{const x=Number(String(v).trim());if(String(v).trim()===''||!isFinite(x)||x<lo||x>hi)throw new Error('"'+v+'" is not a number from '+lo+' to '+hi);return x;};
const vadd=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vscale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];

// ---- the brush's faces as written in the .map -------------------------------------------
function edFaces(pr){return pr.d.faces.map(f=>({p:f.p.slice(),tex:f.tex,sh:f.sh.slice(),rot:f.rot,sc:f.sc.slice(),
  cont:f.cont|0,flags:f.flags|0,val:f.val||0,extra:f.extra||'',tm:f.tm?[f.tm[0].slice(),f.tm[1].slice()]:null}));}
const edRoundPts=(p,n)=>{const m=Math.pow(10,n);return p.map(v=>Math.round(v*m)/m);};
const edPtsText=p=>[0,3,6].map(i=>'( '+p.slice(i,i+3).map(edN6).join(' ')+' )').join(' ');
// which of the six ways (floor, ceiling, four walls) a face's texture is laid, as texVecs chooses it
function edTexAxis(pl){
  let best=0,bi=0;
  for(let i=0;i<6;i++){const d=pl[0]*BASE_AXIS[i*9]+pl[1]*BASE_AXIS[i*9+1]+pl[2]*BASE_AXIS[i*9+2];if(d>best){best=d;bi=i;}}
  return bi;}
// A side at exactly 45 degrees is as near to one wall as to the other, and the last decimal of its
// points decides which one its texture is laid along. So a move, or rounding the points for the
// .map, can turn it to the other wall, and the same shift, rotate and scale then show another part
// of the picture. Whether points p lay a texture the way the points was do:
function edSameAxis(was,p){
  const a=planeOf({p:was}),b=planeOf({p:p});
  return !a||!b||vdot(a,b)<0.9999||edTexAxis(a)===edTexAxis(b);}
// Keeps the face looking as it did with the points was: its points rounded so they name the same
// wall again, or, when no rounding does, its texture's numbers worked out for the other one.
function edKeepAxis(f,was){
  if(f.tm||edSameAxis(was,f.p))return f;
  for(const n of[3,4,5,6]){const p=edRoundPts(f.p,n);if(edSameAxis(was,p)){f.p=p;return f;}}
  return edTurnLock(Object.assign({},f),f,false,planeOf({p:was}));}
// the face as the .map gets it: its points to 3 places, or as many more as it takes (up to 6) to
// keep its texture on the same wall
function edFaceWritten(f){
  const g=Object.assign({},f,{p:edRoundPts(f.p,3)});
  if(!f.tm)for(const n of[3,4,5,6]){const p=edRoundPts(f.p,n);if(edSameAxis(f.p,p)){g.p=p;return g;}}
  return edKeepAxis(g,f.p);}
function edFaceLine(f){
  f=edFaceWritten(f);
  const P=edPtsText(f.p);
  // the texture's numbers with more places: it is turned and scaled about the middle of the
  // world, so far from it a scale of 0.0078125 cut to 0.007813 moves the picture by 30 texels
  if(f.tm)return P+' ( ( '+f.tm[0].map(edN9).join(' ')+' ) ( '+f.tm[1].map(edN9).join(' ')+' ) ) '+f.tex+' '+f.cont+' '+f.flags+' '+fmt(f.val)+(f.extra?' '+f.extra:'');
  return P+' '+f.tex+' '+edN6(f.sh[0])+' '+edN6(f.sh[1])+' '+edN6(f.rot)+' '+edN9(f.sc[0])+' '+edN9(f.sc[1])+' '+f.cont+' '+f.flags+' '+fmt(f.val)+(f.extra?' '+f.extra:'');
}
function edBrushText(faces){
  const bp=faces.some(f=>f.tm);
  return bp?'{\nbrushDef\n{\n'+faces.map(edFaceLine).join('\n')+'\n}\n}':'{\n'+faces.map(edFaceLine).join('\n')+'\n}';
}
// the brush closes into a solid inside the world, with a face on every plane.
// The faces' polygons are worked out as the view draws them, a corner within 0.01 of a plane
// counting as on it. Where two faces meet at a very shallow crease (a generated clip's faces
// often do), that leeway lets a face run a little past the crease, enough for a sound brush to
// look as if its faces don't close, so they are worked out again exactly before it is refused.
function edCheck(faces){
  if(faces.length<4)throw new Error('a brush needs at least 4 faces');
  const planes=faces.map(planeOf);if(planes.some(x=>!x))throw new Error('a face\'s three points are in a line');
  const r=edCloses(planes,brushWindings(planes));
  if(r.err==='open')throw new Error('the brush is open or reaches past the edge of the world');
  if(!r.err)return{planes:planes,ws:r.ws,live:r.live};
  const x=edCloses(planes,brushWindings(planes,1e-6));
  if(x.err==='open')throw new Error('the brush is open or reaches past the edge of the world');
  if(x.err)throw new Error('the faces don\'t close into a solid');
  return{planes:planes,ws:x.ws,live:x.live};
}
// whether the polygons ws of the planes close into a solid: {ws, live} or {err: 'shut' / 'open'}
function edCloses(planes,ws){
  const live=ws.map((w,k)=>w?k:-1).filter(k=>k>=0);
  if(live.length<4)return{err:'shut'};
  let tot=[0,0,0],area=0;
  for(const k of live){const w=ws[k],a=windingArea(w);area+=a;tot=vadd(tot,vscale(planes[k],a));
    for(let i=0;i<w.length;i++)if(Math.abs(w[i])>WMAX)return{err:'open'};}
  if(Math.max(Math.abs(tot[0]),Math.abs(tot[1]),Math.abs(tot[2]))>1e-4*Math.max(area,1))return{err:'shut'};
  return{ws:ws,live:live};
}
// the faces that carry a part of the surface (a clip leaves others with none)
function edPrune(faces){const c=edCheck(faces);return c.live.map(k=>faces[k]);}
// a face's texture kept where it is on the wall when its points move by d (as Modify's
// brush-entity move: the shift changed along the face's texture axes)
function edLockFace(f,d){
  const pl=planeOf(f);if(!pl)return;
  if(f.tm){const ax=bpAxes(pl),du=d[0]*ax[0][0]+d[1]*ax[0][1]+d[2]*ax[0][2],dv=d[0]*ax[1][0]+d[1]*ax[1][1]+d[2]*ax[1][2];
    f.tm[0][2]-=f.tm[0][0]*du+f.tm[0][1]*dv;f.tm[1][2]-=f.tm[1][0]*du+f.tm[1][1]*dv;return;}
  const V=texVecs(pl,f.sh,f.rot,f.sc);
  f.sh=[f.sh[0]-(V[0]*d[0]+V[1]*d[1]+V[2]*d[2]),f.sh[1]-(V[4]*d[0]+V[5]*d[1]+V[6]*d[2])];
}
// where a face puts point p on its texture: texels for the standard format, the matrix's own
// units for brush primitives (the same sums the page draws it with)
function edTexST(f,pl,p){
  if(f.tm){const a=bpAxes(pl),u=vdot(a[0],p),v=vdot(a[1],p);return[f.tm[0][0]*u+f.tm[0][1]*v+f.tm[0][2],f.tm[1][0]*u+f.tm[1][1]*v+f.tm[1][2]];}
  const V=texVecs(pl,f.sh,f.rot,f.sc);return[V[0]*p[0]+V[1]*p[1]+V[2]*p[2]+V[3],V[4]*p[0]+V[5]*p[1]+V[6]*p[2]+V[7]];}
// a, b, e with a*x + b*y + e = z through three points (x, y, z), or null when they lie on a line
function edFit3(X,Y,Z){
  const det=X[0]*(Y[1]-Y[2])-Y[0]*(X[1]-X[2])+(X[1]*Y[2]-X[2]*Y[1]);if(Math.abs(det)<1e-9)return null;
  const a=(Z[0]*(Y[1]-Y[2])-Y[0]*(Z[1]-Z[2])+(Z[1]*Y[2]-Z[2]*Y[1]))/det;
  const b=(X[0]*(Z[1]-Z[2])-Z[0]*(X[1]-X[2])+(X[1]*Z[2]-X[2]*Z[1]))/det;
  return[a,b,Z[0]-a*X[0]-b*Y[0]];}
// Texture lock for a turned face. A face's texture is laid along the world axes the face points
// most along, so a face turned to point another way would take the same shift, rotate and scale
// somewhere else on the picture. nf is old with its three points turned (point i of one is point
// i of the other): its shift, rotate and scale (or matrix) are worked out again so each of
// its points shows the part of the picture the same point showed before. A turn about the
// face's own line always fits; a slant the standard format can't hold is matched as near as it
// allows. swap: nf is a mirrored face, its points in the other order (point 2 - i of one is point
// i of the other). po: the plane old's texture is laid by, when that isn't its own points'.
// Returns nf.
function edTurnLock(old,nf,swap,po){
  po=po||planeOf(old);const pn=planeOf(nf);if(!po||!pn)return nf;
  const P=(swap?[6,3,0]:[0,3,6]).map(i=>old.p.slice(i,i+3)),Q=[0,3,6].map(i=>nf.p.slice(i,i+3)),ST=P.map(p=>edTexST(old,po,p));
  const S=ST.map(v=>v[0]),T=ST.map(v=>v[1]);
  if(nf.tm){const a=bpAxes(pn),U=Q.map(q=>vdot(a[0],q)),V=Q.map(q=>vdot(a[1],q)),rs=edFit3(U,V,S),rt=edFit3(U,V,T);
    if(rs&&rt)nf.tm=[rs.map(x=>+x.toFixed(9)),rt.map(x=>+x.toFixed(9))];return nf;}
  // the base axes texVecs picks for the new normal: the world axis s runs along (sv, its sign
  // xs) and the one t runs along (tv, its sign yt)
  const bi=edTexAxis(pn);
  const xv=BASE_AXIS.slice(bi*9+3,bi*9+6),yv=BASE_AXIS.slice(bi*9+6,bi*9+9);
  const sv=xv[0]?0:(xv[1]?1:2),tv=yv[0]?0:(yv[1]?1:2),xs=xv[sv],yt=yv[tv];
  const U=Q.map(q=>q[sv]),V=Q.map(q=>q[tv]),rs=edFit3(U,V,S),rt=edFit3(U,V,T);if(!rs||!rt)return nf;
  // s = xs (c U + s V) / sx + shift, t = yt (c V - s U) / sy + shift: the s row gives the turn
  // and sx (keeping sx's sign as it was), the t row then sy
  const hs=Math.hypot(rs[0],rs[1]);if(hs<1e-12)return nf;
  const sx=(old.sc[0]<0?-1:1)/hs,c=rs[0]*sx*xs,sn=rs[1]*sx*xs,den=-sn*rt[0]+c*rt[1];if(Math.abs(den)<1e-12)return nf;
  const sy=yt/den,snap=(x,q)=>{const r=Math.round(x);return Math.abs(x-r)<q?r:x;};
  let rot=Math.atan2(sn,c)*180/Math.PI;rot=snap(((rot%360)+360)%360,1e-6);if(rot>=360)rot-=360;
  nf.rot=+rot.toFixed(6);nf.sc=[+snap(sx,1e-9).toFixed(9),+snap(sy,1e-9).toFixed(9)];
  // a shift of a whole picture's width (or height) more looks the same: kept within one, when the
  // picture's size is known
  let sh=[rs[2],rt[2]];
  const te=typeof TEXI!=='undefined'?TEXI.get('textures/'+String(nf.tex).toLowerCase()):null;
  if(te&&!te.standin&&te.w&&te.h)sh=sh.map((v,k)=>{const w=k?te.h:te.w;return Math.abs(v)>=w?v-w*Math.trunc(v/w):v;});
  nf.sh=sh.map(v=>+snap(v,1e-6).toFixed(6));
  return nf;}
// a face moved by d, its texture left as the numbers lay it there
function edShiftFace(f,d){const was=f.p.slice();for(let i=0;i<9;i++)f.p[i]+=d[i%3];return edKeepAxis(f,was);}
function edMoveFaces(faces,d,lock){for(const f of faces){if(lock)edLockFace(f,d);edShiftFace(f,d);}return faces;}
// a box's six faces, each with three of its corners in the order q3map reads as outward
function edBoxFaces(mn,mx,tex){
  const out=[];
  for(let ax=0;ax<3;ax++)for(const s of[-1,1]){
    const u=(ax+1)%3,w=(ax+2)%3,v=s>0?mx[ax]:mn[ax];
    const pt=(cu,cw)=>{const q=[0,0,0];q[ax]=v;q[u]=cu;q[w]=cw;return q;};
    let P=[pt(mn[u],mn[w]),pt(mx[u],mn[w]),pt(mn[u],mx[w])];
    const n=vcross(vsub(P[0],P[1]),vsub(P[2],P[1]));if(n[ax]*s<0)P=[P[2],P[1],P[0]];
    out.push({p:[].concat(P[0],P[1],P[2]),tex:tex,sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null});}
  return out;
}
// a brush that is an axis-aligned box: its bounds per face axis, else null
function edBoxOf(faces){
  if(faces.length!==6)return null;const pls=faces.map(planeOf);const b={};
  for(const pl of pls){if(!pl)return null;const ax=[0,1,2].find(k=>Math.abs(Math.abs(pl[k])-1)<1e-9);if(ax==null)return null;
    const key=(pl[ax]>0?'+':'-')+ax;if(b[key]!=null)return null;b[key]=pl[ax]>0?pl[3]:-pl[3];}
  if(Object.keys(b).length!==6)return null;
  return{mn:[b['-0'],b['-1'],b['-2']],mx:[b['+0'],b['+1'],b['+2']]};
}
function edBounds(faces){const c=edCheck(faces),mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(const k of c.live){const w=c.ws[k];for(let i=0;i<w.length;i++){const a=i%3;if(w[i]<mn[a])mn[a]=w[i];if(w[i]>mx[a])mx[a]=w[i];}}
  return{mn:mn,mx:mx};}

// ---- the text: changes, undo, rebuild ---------------------------------------------------
// one change: at offset `at`, `del` was replaced by `ins`; sel is the brush to select after.
// Both are kept for Undo as strings of their own (ownStr): `del` is cut from the map's text,
// and as a cut piece each step would keep the whole text of its time in memory.
function edTextApply(op,back){
  const t=D.srcText,a=op.at,from=back?op.ins:op.del,to=back?op.del:op.ins;
  if(t.slice(a,a+from.length)!==from)throw new Error('the map text isn\'t what this change was made on');
  if(ED.text0==null)ED.text0=t;   // the text the .bsp was made from, before the first change of any kind
  D.srcText=t.slice(0,a)+to+t.slice(a+from.length);
}
function edGoto(n,sel){
  if(n===ED.n)return;
  while(ED.n>n){edTextApply(ED.all[ED.n-1],true);ED.n--;}
  while(ED.n<n){edTextApply(ED.all[ED.n],false);ED.n++;}
  edRebuild(sel!==undefined?sel:(ED.all[Math.max(0,ED.n-1)]||{}).sel);
}
// ---- what the last save holds ------------------------------------------------------------
// The first ED.saved changes of the list, and then ED.cut: changes it holds that aren't in the list any
// more, because they were undone after the save and a new change took their place. Their number alone
// doesn't tell: Save, Undo and a new change give the same number again with something else in it.
const edSavedNow=()=>ED.n===ED.saved&&!ED.cut;
// the changes made so far, as a Save or Compile takes them along
const edMark=()=>ED.all.slice(0,ED.n);
// that save is written: how much of it is still in the list (a shape can have been built again since, or
// something undone and another change made)
function edMarkSaved(ops){
  if(!ops)return;
  let k=0;while(k<ops.length&&ED.all[k]===ops[k])k++;
  ED.saved=k;ED.cut=k<ops.length?ops.slice(k):null;}
// a new change comes after the ones made so far: the undone ones after them can't be redone any more
function edDropUndone(){
  if(ED.n<ED.saved){ED.cut=ED.all.slice(ED.n,ED.saved).concat(ED.cut||[]);ED.saved=ED.n;}
  ED.all.length=ED.n;}
function edDo(at,del,ins,sel,what){
  edTurnGuard([{at:at,del:del,ins:ins}]);
  if(ED.crlf==null)ED.crlf=/\r\n/.test(D.srcText.slice(0,20000));
  if(ED.crlf)ins=ins.replace(/\r?\n/g,'\r\n');               // the file's own line endings
  try{if(MOD.edit>=0)modEditClose(true);}catch(_e){}
  modHist();
  edDropUndone();ED.all.push({at:at,del:ownStr(del),ins:ownStr(ins),sel:sel});
  try{edTextApply(ED.all[ED.n],false);}catch(err){ED.all.pop();MOD.undo.pop();throw err;}
  ED.n++;
  edRebuild(sel);
  modChanged(true);
  flash(what);
  edNewHidNote();
}
// New brushes off in Show hides what the Editor has just added or changed (until it is saved
// or compiled): say so, or the change looks like it wiped the brush or terrain away
function edNewHidNote(){
  try{if(!(hiddenMask&C_NEWBR)||!EDNEW||!EDNEW.size)return;
    flash('New brushes is off in Show ('+(lookOn('game')?'In-game look':lookOn('edit')?'Editor look':'this view')+'), so what you just changed ('+whoPrims([...EDNEW])+') is hidden until it is saved or compiled: click New brushes to see it');}catch(_e){}}
// ---- what the editor added or changed and hasn't saved: drawn always, outlined, marked ----
// A primitive is new when its whole text is part of what an edit since the last save wrote
// (a new brush, a moved or resized one, a new patch or terrain block). These are drawn and
// clickable even when a Show button hides their kind (a caulk brush with Caulk off),
// outlined in amber, and their More info card says they are new; once saved as a .map they
// are the map's own again.
let EDNEW=new Set();
function edNewCalc(){
  const s=new Set(),lo=Math.min(ED.saved,ED.n),ins=[];
  for(let i=lo;i<ED.n;i++){const t=ED.all[i]&&ED.all[i].ins;if(t)ins.push(t);}
  if(ins.length)SC.prims.forEach((p,pi)=>{const pr=MAP.ents[p.ent]&&MAP.ents[p.ent].prims[p.bn];
    if(!pr||!(pr.te>pr.ts))return;const t=D.srcText.slice(pr.ts,pr.te);
    if(t.length>2&&ins.some(x=>x.length>=t.length&&x.includes(t)))s.add(pi);});
  EDNEW=s;
}
// after a save (or Undo past one) the set changes without a rebuild: draw again
function edNewSync(){const old=EDNEW;edNewCalc();
  if(old.size===EDNEW.size&&[...old].every(x=>EDNEW.has(x)))return;
  if(gl){rebuildWorld();lineDirty=true;requestDraw();}
  // brushes no longer new (saved, compiled) are drawn as their kind now: one a Show button or
  // the look hides (a ladder's common/trigger in the In-game look) goes from view, so say so
  try{let bits=0,n=0;const L=[];for(const pi of old){if(EDNEW.has(pi))continue;const p=SC.prims[pi];if(!p||hidPrim.has(pi)||hidEnt.has(p.ent))continue;
      let any=false,b=0;for(let f=p.f0;f<p.f1;f++){if(faceShown(f)){any=true;break;}b|=SC.faceCat[f]&hiddenMask;}
      if(!any&&b){bits|=b;n++;L.push(pi);}}
    if(n){const fb=filterNamesFor(bits),pl=/buttons$/.test(fb),who=whoPrims(L);
      setTimeout(()=>flash(n+' saved brush'+(n===1?'':'es')+' ('+who+') '+(n===1?'is':'are')+' drawn as '+(n===1?'its':'their')+' kind now, no longer as new: '+fb+(pl?' hide ':' hides ')+(n===1?'it':'them')+' (click '+(pl?'them':'it')+' to show '+(n===1?'it':'them')+')'),1700);}}
  catch(err){console.error(err);}}
function edNewLines(L){
  if(!EDNEW.size||(hiddenMask&C_NEWBR))return;
  const c=[1,0.72,0.2,0.95],P=SC.pos;
  const shaping=EON()&&ED.prev?ED.prev.shaping:null;
  for(const pi of EDNEW){const p=SC.prims[pi];if(!p||hidPrim.has(pi)||(shaping&&shaping.indexOf(pi)>=0))continue;
    // Hide changes (beside Delete, with the Terrain tool) leaves terrain without its amber lines
    if(ED.hideTerrNew){const e=MAP.ents[p.ent],pr=e&&e.prims[p.bn];if(pr&&pr.kind===2)continue;}
    for(let f=p.f0;f<p.f1;f++){const ea=SC.faceE0[f],ec=SC.faceEN[f];
      for(let k=ea;k+1<ea+ec;k+=2){const a=SC.edge[k]*3,b=SC.edge[k+1]*3;
        L.push(P[a],P[a+1],P[a+2],c[0],c[1],c[2],c[3],P[b],P[b+1],P[b+2],c[0],c[1],c[2],c[3]);}}}
}
const _infoPrim=infoPrim;
infoPrim=function(pi){
  _infoPrim.apply(this,arguments);
  const b=$('infoBody');if(!b)return;
  {const r=SC.prims[pi];
    if(r&&TURN.has(r.ent)){const n=document.createElement('div');n.className='note warn';
      n.textContent='Drawn turned: "angles" '+edTurnA(r.ent)+' on '+entName(r.ent)+' turn it about its origin when the level loads. Numbers here that come from the brush\'s own text are the ones before that turn.';
      b.insertBefore(n,b.firstChild);}}
  if(!EDNEW.has(pi))return;
  const d=document.createElement('div');d.className='note warn';
  d.textContent='New: added or changed in the Map Editor and not saved yet, so it isn\'t in the map\'s file (nor in a .bsp) until Save as .map or Compile writes it. '+
    'It is drawn, outlined in amber, and can be clicked even when a Show button hides its kind (Caulk, Clips, Nodraw...). Undo takes it back.';
  b.insertBefore(d,b.firstChild);
};

// The page's scene from the text again: main()'s steps after loading, the GL buffers
// written again in place, the lazily built tables thrown away so they are built anew.
function edRebuild(sel){
  // the rebuild numbers the brushes anew: Resize's hover fill and lit corners start over
  selHot=null;_edRzMk=null;_edRzMkKey='';
  if(ED.carry)edCarryEnd();
  // script objects posed by Simulate stay posed through the rebuild (see objStash)
  let poses=[];try{poses=objStash();}catch(err){console.error(err);}
  if(GVNEW)gvFree();           // recomputed vis data is matched to the new scene below
  else if(GV)for(const ei of TURN.keys()){const g=POSED.sc===SC?POSED.m.get(ei):null;if(g&&g.gv)doorGv({ei:ei,o:ENTS[ei].box.origin,mins:ENTS[ei].box.mins,maxs:ENTS[ei].box.maxs},g.gv,null);}
  TURN=new Map();
  // The .bsp's baked light belongs to the text it was compiled from: once the text differs,
  // the view draws the .map's own faces at full brightness. It is kept, and comes back as
  // soon as Undo (or an edit that undoes another) brings the text back to that very text.
  const back=ED.lit&&ED.litSave&&ED.text0!=null&&D.srcText===ED.text0;
  if(LIT&&!ED.lit){ED.lit=true;ED.litSave=LIT;LIT=null;
    flash('The map changed: the view draws the .map now, without the .bsp\'s baked light (Undo back to the .bsp brings it back; Compile... bakes it again)');}
  MAP=readMap(D.srcText);
  // (an Undo can take away an entity Copy added: nothing may point past the map's end)
  SEL.clear();lastHit=null;try{setHover.h=null;}catch(_e){}
  scriptEnts();spawnKeys();
  try{for(const ei of[...hidEnt])if(ei>=MAP.ents.length)hidEnt.delete(ei);}catch(_e){}
  SC=buildScene(MAP,texFor,null);NF=SC.nf;
  setTimeout(terrTallNote,0);             // after the line saying what the change was
  // the same text as the .bsp's: the same faces in the same order, so its polygons, tied
  // to them by number, fit again (LIT.rep, each polygon's face)
  if(back){LIT=ED.litSave;ED.lit=false;try{CULL.uk=CULL.ub=null;}catch(_e){}
    try{if(!fullBright)flash('Back to the .bsp as compiled: the game\'s own lighting again');}catch(_e){}}
  // the culling boxes are per face: a change that keeps the face count (a brush moved into a
  // new entity, a brush reshaped) still reorders or moves faces
  try{CULL.fk=CULL.fb=null;}catch(_e){}
  try{PG=null;PGP=null;GRID.fk='';GRID.key='';}catch(_e){}     // the player collision (traces, the grid's focus) from the new geometry
  edNewCalc();
  buildEntities();turnCalc();prepMaterials();prepSeeThrough();doorsInit();expInit();
  ENTPRIMS=null;LINE_STARTS=null;TRACEBR=null;_texCounts=null;TEXUSE=null;SEARCH=null;TARGETED_BY=null;LBLOCC=null;
  GAME_TN=null;PNIDX=null;ENTVIS=null;
  // how far Modify has moved each brush entity, from the anchor it had before this change
  const moved=new Map();
  try{for(const m of MOD.ents)if(m.ei!=null&&m.brA&&!m.del&&BR.has(m.ei)&&brOk(m.ei))moved.set(m,brDelta(m));}catch(err){console.error(err);}
  BR.clear();brPosed.clear();hidPrim.clear();
  // a brush entity's Modify row holds its anchor as its origin: where its brushes' middle
  // was when the row was made. Brushes moved here move the middle; a row Modify itself hasn't
  // moved takes the new anchor, so the entity isn't drawn shifted back to where it was, and a
  // row it has moved keeps how far (a brush moved into it or out of it moves the middle too,
  // which would shift all its brushes by the difference)
  try{const ko=kv=>{for(const[k,v]of kv||[])if(k.toLowerCase()==='origin')return v;return null;};
    const put=(L,v)=>{for(const kv of L)if(kv[0].toLowerCase()==='origin')kv[1]=v;};
    for(const m of MOD.ents){if(m.ei==null||!m.brA||m.del||!brOk(m.ei))continue;
      const o=ko(m.kv);if(o==null)continue;
      const A=brInfo(m.ei).anchor,a=A.map(fmt).join(' ');
      if(o===ko(m.orig)){if(a!==o){put(m.kv,a);put(m.orig,a);}continue;}
      const d=moved.get(m);if(!d||a===ko(m.orig))continue;
      put(m.orig,a);put(m.kv,A.map((v,k)=>fmt(v+d[k])).join(' '));}}catch(err){console.error(err);}
  try{paDirty();paGeoChanged();}catch(_e){}
  if(gl){
    gl.bindBuffer(gl.ARRAY_BUFFER,B.pos);gl.bufferData(gl.ARRAY_BUFFER,SC.pos,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,B.uv);gl.bufferData(gl.ARRAY_BUFFER,SC.uv,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,B.pick);gl.bufferData(gl.ARRAY_BUFFER,SC.pick,gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    rebuildWorld();entDrawRebuild();      // the markers and models for the new ENTS
  }
  SEL.clear();lastHit=null;
  if(sel){const pi=SC.prims.findIndex(p=>p.ent===sel.ei&&p.bn===sel.bn);
    if(pi>=0){SEL.add(edKeyOfPrim(pi));ED.sel={ei:sel.ei,bn:sel.bn};}else ED.sel=null;}
  else ED.sel=null;
  selectionChanged();
  try{brSync();}catch(_e){}
  try{objRestore(poses);}catch(err){console.error(err);}
  try{gvRebuild();}catch(err){console.error(err);}
  try{syncButtons();}catch(_e){}              // Full Brightness shows whether the baked light is there
  lineDirty=true;requestDraw();
  edPanel();
  try{edTexMissing();}catch(err){console.error(err);}
}
// the brush to edit: the selected one (a brush, or the brush clicked of a brush entity)
function edPickSync(){
  if(!EON()){if(ED.sel){ED.sel=null;ED.face=-1;ED.pp=null;ED.tv=null;lineDirty=true;}return;}
  let s=null;
  if(SEL.size===1){const k=[...SEL][0];
    if(k[0]==='p'){const r=SC.prims[+k.slice(1)];if(r)s={ei:r.ent,bn:r.bn};}
    else if(k[0]==='e'){const ei=+k.slice(1);
      const keep=ED.sel&&ED.sel.ei===ei&&!(lastHit&&lastHit.prim>=0)?SC.prims.findIndex(p=>p.ent===ei&&p.bn===ED.sel.bn):-1;
      let pi=keep>=0?keep:lastHit&&lastHit.prim>=0&&SC.prims[lastHit.prim]&&SC.prims[lastHit.prim].ent===ei?lastHit.prim:-1;
      if(pi<0)pi=primsOfEnt(ei).find(i=>SC.prims[i].kind===0);if(pi!=null&&pi>=0&&SC.prims[pi])s={ei:ei,bn:SC.prims[pi].bn};}}
  const same=s&&ED.sel&&s.ei===ED.sel.ei&&s.bn===ED.sel.bn;
  ED.sel=s;
  if(!same){ED.face=-1;ED.faces=null;ED.pp=null;ED.tv=null;}
  if(s)edNearPoint();
  const face0=same?ED.face:-2;
  if(s&&lastHit&&lastHit.face>=0&&SC.facePrim[lastHit.face]===SC.prims.findIndex(p=>p.ent===s.ei&&p.bn===s.bn))ED.face=SC.faceSide[lastHit.face];
  if(!same||ED.face!==face0)ED.tileV=null;           // the Tiling row shows the new selection's
  lineDirty=true;edPanel();
}
// the Texture tool and terrain paint lay the box's texture down: there it stays as chosen
// What the Texture box shows: the texture of the face (or brush, patch or terrain block)
// selected, taken again whenever the selection or that surface's texture changes. In between
// it keeps what was typed or chosen, to Apply. With nothing, or several things, selected it
// keeps it too; terrain paint's box is what it lays, so it is left alone.
ED.texSig=null;
function edTexFollow(was){
  if(ED.tool==='terrain'&&ED.terr==='paint')return was;
  let sig=null,tx=null;
  if(ED.sel){const pr=edPrim(),f=pr&&pr.d.faces[ED.face];tx=f?f.tex:edSelTex();sig=ED.sel.ei+':'+ED.sel.bn+':'+ED.face+':'+tx;}
  if(sig===ED.texSig)return was;
  ED.texSig=sig;
  return tx||was;}
// A face given another texture. The numbers written on it in the .map are added to the new
// shader's, so what came from the old shader goes:
//  - surface flags: the old shader's (a nodraw face given a wall texture would otherwise
//    stay undrawn); a new texture with a surface type (rock, wood...) replaces the old type.
//    An invisible clip given another invisible one with no type of its own (a helmet's
//    metalclip made common/weapon) keeps its type and no marks: shots sound the same.
//  - contents: what the face stops and what it is (solid, the clips, water...) is the new
//    texture's to say; only detail and structural stay, the brush's own build choices. A
//    decompiled map writes the old texture's compiled contents on every face (a helmet's
//    metalclip: solid, playerclip, weaponclip), so common/weapon would still block players
//    and actors. Slime or lava stays under another water texture: no texture of the game's is
//    either, so the number is all that says it.
const SF_MATERIAL=0xFFFE000;                          // paper (0x2000) to carpet (0x8000000)
const SF_NOMARKS=0x20, CONT_BUILD=0x8000000|0x10000000;   // detail, structural
const CONT_LIQ=0x20|0x10|0x8;                          // water, slime, lava
function edRetex(f,tx){
  if(f.tex===tx)return;
  const words=t=>(texFor(t)||{}).p||[],was=words(f.tex),now=words(tx);
  let drop=0,oldMat=0,newMat=false;
  for(const[bit,name]of SF_NAMES){
    if(was.includes(name)){drop|=bit;if(bit&(SF_MATERIAL|SF_NOMARKS))oldMat|=bit;}
    if((bit&SF_MATERIAL)&&now.includes(name)){drop|=SF_MATERIAL;newMat=true;}}
  const carry=was.includes('nodraw')&&now.includes('nodraw')&&!newMat?(oldMat|((f.flags|0)&(SF_MATERIAL|SF_NOMARKS))):0;
  f.flags=((f.flags&~drop)|carry)|0;f.cont=((f.cont|0)&(CONT_BUILD|(texContents(texFor(tx)||{})&CONT_LIQ?CONT_LIQ:0)))|0;f.tex=tx;}
function edTexPainting(){return ED.tool==='texture'||(ED.tool==='terrain'&&ED.terr==='paint');}
// the most used texture of a list, a real one before a tool texture (caulk, clip ...)
// a cut face's texture: the brush's own most used one (Clip shows no Texture box)
function edCutTex(faces){let t=null;try{t=edMostTex((faces||[]).map(f=>f.tex));}catch(_e){}return edTexOk(t||'common/caulk');}
function edMostTex(L){
  const n=new Map();for(const t of L)if(t)n.set(t,(n.get(t)||0)+1);
  let best=null,bs=-1;for(const[t,c]of n){const sc=c+(/^common\//i.test(t)?0:1e6);if(sc>bs){bs=sc;best=t;}}
  return best;}
// the selection's texture: the face, patch or terrain patch clicked; else the picked face,
// else the brush's (or terrain block's) most used texture
function edSelTex(){
  if(!ED.sel)return null;
  if(edTerrPicked()){const c=edTerrCorner(edTerr().d);if(c&&c.tex)return c.tex;}
  try{const q=lastHit&&edPrimOfHit(lastHit);if(q&&q.ei===ED.sel.ei&&q.bn===ED.sel.bn){const t=edTexAt(lastHit);if(t)return t;}}catch(_e){}
  const pr=edPrim(),pp=edPatch(),tp=edTerr();
  if(pr){const fs=pr.d.faces,f=fs[ED.face];return f&&f.tex?f.tex:edMostTex(fs.map(x=>x.tex));}
  if(pp)return pp.d.tex||null;
  if(tp)return edMostTex((tp.d.corners||[]).map(c=>c&&c.tex));
  return null;}
// a texture chosen for the box (Browse..., tool textures, the eyedropper) also goes on what
// is selected: every face of a brush, a patch, every patch of a terrain block. One Undo.
function edTexApplySel(tx,tile){
  if(edMulti())return edTexApplyAll(tx,tile);          // faces picked on several brushes
  if(!ED.sel||(edTexPainting()&&ED.tool!=='texture'))return false;
  edTexOk(tx);
  const pr=edPrim(),pp=edPatch(),tp=edTerr();
  // the Texture tool with faces selected: those only
  if(pr&&ED.tool==='texture'&&ED.faceOnly&&ED.face>=0){const fs=edFaces(pr);if(!fs[ED.face])return false;
    const keep=ED.face,ks=edFacesPicked();
    for(const k of ks){const f=fs[k];edRetex(f,tx);if(tile&&tile.kind==='face'&&!f.tm){f.sc=tile.sc.slice();f.rot=tile.rot;f.sh=tile.sh.slice();}}
    if(edBrushText(fs)===D.srcText.slice(pr.ts,pr.te))return false;
    edSetFaces(fs,edFaceNames(ks).replace(/^f/,'F')+': '+tx+(tile&&tile.kind==='face'?', its tiling too':''));ED.face=keep;edSelFaceShow();edPanel();return true;}
  // the Texture tool takes only what a click in it picked: a face, or the brush Ctrl+click took
  if(ED.tool==='texture'&&!(pr&&ED.txBrush))return false;
  if(pr&&tile&&tile.kind==='face'){const fs=edFaces(pr);for(const f of fs){edRetex(f,tx);if(!f.tm){f.sc=tile.sc.slice();f.rot=tile.rot;f.sh=tile.sh.slice();}}
    edSetFaces(fs,'Every face of the brush: '+tx+', its tiling too');return true;}
  if(tp&&tile&&tile.kind==='terrain'){const T=edTerrData(tp);for(const c of T.cl){c[0]=tx;edTerrTileApply(c,tile,T.org,tx);}
    edSetTerr(T,'Every patch of the terrain block: '+tx+', its tiling too');return true;}
  if(pr){const fs=edFaces(pr);if(fs.every(f=>f.tex===tx))return false;for(const f of fs)edRetex(f,tx);edSetFaces(fs,'Every face of the brush: '+tx);return true;}
  if(pp){if(pp.d.tex===tx)return false;const P=edPatchData(pp);P.tex=tx;edSetPatch(P,'Patch: '+tx);return true;}
  if(tp){const T=edTerrData(tp);if(T.cl.every(c=>c[0]===tx))return false;for(const c of T.cl)c[0]=tx;edSetTerr(T,'Every patch of the terrain block: '+tx);return true;}
  return false;}
// ---- Tiling: how the texture lies (scale, rotate, shift) on the selected brush or terrain ----
// On a brush: the face clicked (or picked in Exact values), else every face; on a terrain
// block: every patch. The eyedropper takes a face's or terrain patch's tiling with its
// texture and gives both to the selection.
// the middle of one side of a brush (the average of its corners), where its text has it, or null
function edSideCentre(pi,side){
  const r=SC.prims[pi];if(!r)return null;
  const c=[0,0,0];let n=0;
  for(let fc=r.f0;fc<r.f1;fc++){
    if(SC.faceSide[fc]!==side)continue;
    const v0=SC.faceV0[fc],vn=SC.faceVN[fc];
    for(let v=v0;v<v0+vn;v++){c[0]+=SC.pos[v*3];c[1]+=SC.pos[v*3+1];c[2]+=SC.pos[v*3+2];n++;}}
  return n?edTextPt(r.ent,[c[0]/n,c[1]/n,c[2]/n]):null;      // (a texture is laid by the brush's own text)
}
// Lays a taken tiling on face f so the picture sits on it as it did on the face it came from.
// The texture is drawn from the map's own coordinates, so the same shift on a face somewhere else
// puts a different part of the picture there. The shift is moved by the difference between the two
// faces' middles, in whole turns of the picture, so a copy of a brush looks the same. Only for
// faces facing the way the source did; the scale and rotate stay as taken.
// ctr: the middle of f.
function edTileAlign(f,dt,tx,ctr){
  if(ED.tileAlign===false||!dt||!dt.pl||!dt.ctr||!ctr)return;
  const pl=planeOf(f);if(!pl)return;
  if(pl[0]*dt.pl[0]+pl[1]*dt.pl[1]+pl[2]*dt.pl[2]<0.999)return;
  const te=texFor(tx)||{},tw=te.w||64,th=te.h||64;
  const at=(n,P)=>{const V=texVecs(n,f.sh,f.rot,f.sc);return[(P[0]*V[0]+P[1]*V[1]+P[2]*V[2]+V[3])/tw,(P[0]*V[4]+P[1]*V[5]+P[2]*V[6]+V[7])/th];};
  const a=at(dt.pl,dt.ctr),b=at(pl,ctr);
  const fix=(d,m)=>{let x=d*m;x-=Math.round(x/m)*m;return x;};
  const r3=x=>Math.round(x*1e3)/1e3;
  f.sh=[r3(f.sh[0]+fix(a[0]-b[0],tw)),r3(f.sh[1]+fix(a[1]-b[1],th))];
}
function edTileAt(h){
  const q=edPrimOfHit(h);if(!q)return null;
  if(q.kind===0){const f=q.pr.d.faces[q.side];if(!f||f.tm)return null;return{kind:'face',sc:f.sc.slice(),rot:f.rot,sh:f.sh.slice(),pl:planeOf(f),ctr:edSideCentre(q.pi,q.side)};}
  if(q.kind===2&&h.point){const t=q.pr.d,nx=(t.W-1)/8,ny=(t.H-1)/8;
    const pi=Math.max(0,Math.min(nx-1,Math.floor((h.point[0]-t.org[0])/512))),pj=Math.max(0,Math.min(ny-1,Math.floor((h.point[1]-t.org[1])/512)));
    const c=t.corners[pj*(nx+1)+pi]||t.corners[0];if(!c)return null;return{kind:'terrain',sc:c.sc.slice(),rot:c.rot,sh:c.sh.slice(),tw:c.tw||0,org:t.org.slice()};}
  return null;}
// What the numbers on the brush face under a hit say: its surface content (weaponclip, detail,
// translucent ...) and its surface flags (metal, no marks ...). null for a patch, terrain or a
// .bsp's own surface. Apart from edTileAt, which has nothing for a brush-primitive face.
function edSurfAt(h){
  const q=edPrimOfHit(h);if(!q||q.kind!==0)return null;
  const f=q.pr.d.faces[q.side];return f?{cont:f.cont|0,flags:f.flags|0}:null;}
// the surface content and flags held with the texture tx, unless the panel's box turned them off
ED.surfToo=true;
function edSurfHeld(tx){const H=ED.hold;return H&&H.surf&&H.tx===tx&&ED.surfToo!==false?H.surf:null;}
// Lays them on face f, after its texture. On the whole brush they go as they were taken. On one
// face of it only the flags the game reads off that side do (no marks, slick, no fall damage):
// detail, what the brush stops and its material belong to the whole brush, and one face with
// others could turn a wall into detail or leave the brush with two materials.
function edSurfLay(f,s,whole){
  if(!whole){const t=SURF_TICKS.reduce((a,x)=>a|x[0],0);f.flags=(f.flags&~t)|(s.flags&t);return;}
  f.cont=s.cont;f.flags=s.flags;
  // "+surfaceparm detail" in words would make it detail again when the map is read back
  if(!(s.cont&CONT_DETAIL))f.extra=f.extra.replace(/\+surfaceparm\s+detail\b/gi,'').trim();}
// in words: what the contents number says, and the material
function edSurfSay(s){
  return(bitNames(s.cont,CF_NAMES).join(' ')||'as the texture says')+
    (s.flags&SF_MATERIAL?' \u00b7 '+bitNames(s.flags&SF_MATERIAL,SF_NAMES).join(' + '):'');}
// whether a brush of the world with these faces hides what is behind it and seals the map
function edBlocksVis(ei,fs){
  if(ei>0&&!isWorldlike(ei))return false;
  const c=brushCompiled(fs).cont;return!!(c&1)&&!(c&(CONT_DETAIL|CONT_TRANS));}
// ---- the terrain patch picked with the Texture tool ----------------------------------------
// A terrain block is a grid of 512-unit patches, each with its own texture line. A Texture
// tool click remembers which patch it landed on: the face and shift buttons and Tiling then
// work on that patch alone, and it is outlined in yellow. With none picked, on every patch.
const edPatchAt=(t,p)=>[Math.max(0,Math.min((t.W-1)/8-1,Math.floor((p[0]-t.org[0])/512))),Math.max(0,Math.min((t.H-1)/8-1,Math.floor((p[1]-t.org[1])/512)))];
function edTerrPicked(){
  const k=ED.txPatch;if(!k||ED.tool!=='texture'||!ED.sel)return null;
  const tp=edTerr();if(!tp)return null;const t=tp.d;
  if(k.id!==ED.sel.ei+':'+ED.sel.bn||k.org!==t.org.join(' ')||k.pi>=(t.W-1)/8||k.pj>=(t.H-1)/8)return null;
  return[k.pi,k.pj];}
function edTerrCorner(d){const one=edTerrPicked();return(one&&d.corners[one[1]*((d.W-1)/8+1)+one[0]])||d.corners[0];}
// a texture line's numbers, and how many units of ground one repeat of the texture covers
function edTerrLine(c){
  while(c.length<7)c.push('0');
  const size=+c[4]||0,te=texFor(c[0])||{};
  return{sh:[+c[1]||0,+c[2]||0],rot:+c[3]||0,size:size,sc:[+c[5]||1,+c[6]||1],tw:size||te.w||64,th:size||te.w||64};}   // one size for both ways, as terrPatchTC
// an angle in 0 to 360, so right angles are written exactly as 0, 90, 180 and 270: the game
// moves a clamped texture a whole repeat over if a patch's corner comes out a hair below 0
const edDeg=r=>{const v=Math.round((((r%360)+360)%360)*1e4)/1e4;return v>=360?0:v;};
const edWrap=(v,m)=>{const r=Math.round((((v%m)+m)%m)*1e3)/1e3;return r<0.0015||r>m-0.0015?0:r;};
// one face or shift button on the texture line c of the patch pi pj. Turning and flipping
// keep the patch's middle on the same spot of the picture, so a border or corner piece stays
// in its own square. Bigger and smaller change the size number and leave the scale at 1 or -1.
function edTerrTexOp(c,op,pi,pj){
  const o=edTerrLine(c);let sh=o.sh.slice(),rot=o.rot,sc=o.sc.slice(),size=o.size;
  const at=(s,r,k,x,y)=>{const V=texVecs([0,0,1],s,r,k);return[x*V[0]+y*V[1]+V[3],x*V[4]+y*V[5]+V[7]];};
  if(op==='sl')sh[0]-=8;else if(op==='sr')sh[0]+=8;else if(op==='su')sh[1]-=8;else if(op==='sd')sh[1]+=8;
  else if(op==='up2'||op==='dn2')size=Math.max(1,Math.min(65536,Math.round(op==='up2'?o.tw*2:o.tw/2)));
  else if(op==='nat'){sh=[0,0];rot=0;sc=[1,1];size=edTexSize(c[0])[0];}
  else if(op==='fit'){
    // once across the patch, keeping its turn and any flip
    rot=edDeg(rot);sc=sc.map(v=>v<0?-1:1);
    const box=k=>{const P=[0,1,2,3].map(n=>at([0,0],rot,k,(pi+(n&1))*512,(pj+(n>>1))*512));
      return[0,1].map(a=>[Math.min(...P.map(p=>p[a])),Math.max(...P.map(p=>p[a]))]);};
    const B=box(sc);size=Math.round((B[0][1]-B[0][0])*1e4)/1e4;
    const n=c.slice();n[4]=String(size);const m=edTerrLine(n);
    const th=m.th;sc=[sc[0],Math.round(sc[1]*(B[1][1]-B[1][0])/th*1e6)/1e6];
    const F=box(sc);sh=[edWrap(-F[0][0],m.tw),edWrap(-F[1][0],th)];}
  else{
    rot=edDeg(rot+(op==='rl'?90:op==='rr'?270:0));
    if(op==='fh')sc[0]=-sc[0];else if(op==='fv')sc[1]=-sc[1];
    const x=(pi+0.5)*512,y=(pj+0.5)*512,a=at(o.sh,o.rot,o.sc,x,y),b=at([0,0],rot,sc,x,y);
    sh=[edWrap(a[0]-b[0],o.tw),edWrap(a[1]-b[1],o.th)];}
  c[1]=edN6(sh[0]);c[2]=edN6(sh[1]);c[3]=edN6(rot);c[4]=size?edN6(size):c[4];c[5]=edN6(sc[0]);c[6]=edN6(sc[1]);}
// ---- Fix streaks ----------------------------------------------------------------------------
// On a clampmap texture the game draws long bars over whatever part of a terrain patch lies
// past the picture (see terrPatchTC). How far past it the patch pi pj reaches, in repeats.
function edTerrPast(c,pi,pj){
  const o=edTerrLine(c),te=texFor(c[0])||{},T=terrPatchTC({sh:o.sh,rot:o.rot,sc:o.sc,tw:o.size},te,pi,pj);
  return[T.s,T.t].map((v,a)=>(te.cm|0)&(a+1)?Math.max(...v)-T.base[a]-1:0);}
const TERR_PAST=0.002;                                // about a unit of ground: not worth a change
// Change the texture line c of the patch pi pj as little as will keep it inside the picture:
// the smallest shift, and only for a patch turned off a right angle (or tiled smaller than
// itself) a bigger size first, its middle kept near the same spot of the picture. The turn and
// any flip stay. True if the line was changed.
function edTerrUnstreak(c,pi,pj){
  const past=edTerrPast(c,pi,pj);if(past.every(v=>v<=TERR_PAST))return false;
  const o=edTerrLine(c),te=texFor(c[0])||{},cm=te.cm|0;
  const at=()=>{const m=edTerrLine(c),vs=texVecs([0,0,1],m.sh,m.rot,m.sc);
    return[0,1].map(a=>{const tw=a?m.th:m.tw,P=[0,1,2,3].map(n=>((pi+(n&1))*512*vs[a*4]+(pj+(n>>1))*512*vs[a*4+1]+vs[a*4+3])/tw);
      const lo=Math.min(...P),hi=Math.max(...P);return{lo:lo,span:hi-lo,tw:tw,sh:m.sh[a]};});};
  let A=at();
  const wide=Math.max(...[0,1].map(a=>cm&(a+1)?A[a].span:0));
  const mid=A.map(x=>x.lo+x.span/2);let want=null;
  if(wide>1+1e-6){
    const size=Math.ceil(o.tw*wide/0.999);if(size>65536)throw new Error('that texture line is too small to fix: set a bigger size');
    while(c.length<7)c.push('0');c[4]=String(size);A=at();
    // where the middle was in its repeat is where it should stay
    want=A.map((x,a)=>mid[a]-Math.floor(mid[a])+Math.floor(x.lo)-x.span/2);}
  const sh=[0,1].map(a=>{const x=A[a];if(!(cm&(a+1))||(!want&&past[a]<=TERR_PAST))return x.sh;
    const room=1-x.span,p=want?want[a]:x.lo;let best=null;
    for(let n=Math.floor(p)-1;n<=Math.floor(p)+1;n++){
      // with no room to spare the patch starts exactly on a repeat; else a hair inside it
      const m=Math.min(1e-4,Math.max(0,room)/2),v=room<1e-6?n:n+Math.max(m,Math.min(room-m,p-n));
      if(best===null||Math.abs(v-p)<Math.abs(best-p))best=v;}
    return edWrap(x.sh+(best-x.lo)*x.tw,x.tw);});
  c[1]=edN6(sh[0]);c[2]=edN6(sh[1]);
  if(edTerrPast(c,pi,pj).some(v=>v>TERR_PAST))throw new Error('that texture line can\'t be kept inside its picture: try the Fit or Natural button');
  return true;}
// the Fix streaks button: the patch picked with the Texture tool, else every patch of every
// selected terrain block. One Undo.
function edTerrFixStreaks(){
  const pis=edTerrSelPis();if(!pis.length)throw new Error('select a terrain cell first');
  const one=pis.length===1?edTerrPicked():null,ops=[],said=[];let n=0,clamped=false,last=null;
  for(const pi of pis){const pr=edPrOfPi(pi);if(!pr)continue;const T=edTerrData(pr),nx=(T.W-1)/8,ny=(T.H-1)/8;let m=0;
    for(let k=0;k<T.cl.length;k++){const i=k%(nx+1),j=Math.floor(k/(nx+1));if(i>=nx||j>=ny||(one&&(i!==one[0]||j!==one[1])))continue;
      const c=T.cl[k];if(!(texFor(c[0])||{}).cm)continue;clamped=true;
      const was=edTerrLine(c);if(!edTerrUnstreak(c,i,j))continue;
      const now=edTerrLine(c);m++;
      said.push((was.size!==now.size?'size '+fmt(was.tw)+' → '+fmt(now.tw)+', ':'')+'shift '+was.sh.map(fmt).join(' ')+' → '+now.sh.map(fmt).join(' '));}
    if(!m)continue;n+=m;edTerrCheck(T);last=T;
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edTerrText(T),sel:null});}
  if(!n){flash(clamped?'Nothing to fix: no streaks on '+(one?'that terrain patch':'the selection'):'Nothing to fix: this texture repeats in the game, so it can\'t streak');return;}
  const what='Streaks fixed on '+n+' terrain patch'+(n===1?': '+said[0]:'es')+
    (terrClamp?'':' - the In-game look (G) shows streaks');
  ED.tileV=null;
  if(pis.length===1){edSetTerr(last,what);edPanel();return;}
  const keep=[...SEL];edDoMany(ops,what);
  SEL.clear();for(const k of keep){const v=+k.slice(1);if(k[0]==='p'&&SC.prims[v])SEL.add(k);}selectionChanged();lineDirty=true;requestDraw();}
// a yellow frame just inside the picked patch, following the ground (lines on the edges
// themselves would hide among the selection's red ones)
function edTerrPickedMarks(A){
  const one=edTerrPicked();if(!one)return;const t=edTerr().d;
  const at=(u,v)=>{const i=Math.min(7,Math.floor(u/TER_STEP)),j=Math.min(7,Math.floor(v/TER_STEP)),fx=u/TER_STEP-i,fy=v/TER_STEP-j,vi=one[0]*8+i,vj=one[1]*8+j;
    const h=(a,b)=>t.heights[(vj+b)*t.W+vi+a],z=(h(0,0)*(1-fx)+h(1,0)*fx)*(1-fy)+(h(0,1)*(1-fx)+h(1,1)*fx)*fy;
    return[t.org[0]+one[0]*512+u,t.org[1]+one[1]*512+v,t.org[2]+z+3];};
  for(const d of[5,8,11]){const S=[d,64,128,192,256,320,384,448,512-d];
    for(let k=0;k<8;k++){segPush(A,at(S[k],d),at(S[k+1],d),C_TERR);segPush(A,at(S[k],512-d),at(S[k+1],512-d),C_TERR);
      segPush(A,at(d,S[k]),at(d,S[k+1]),C_TERR);segPush(A,at(512-d,S[k]),at(512-d,S[k+1]),C_TERR);}}}
function edSelTile(){
  const pr=edPrim(),tp=edTerr();
  if(pr){const f=pr.d.faces[ED.face>=0?ED.face:0];if(!f||f.tm)return null;return{kind:'face',sc:f.sc.slice(),rot:f.rot,sh:f.sh.slice()};}
  if(tp){const c=edTerrCorner(tp.d);if(!c)return null;return{kind:'terrain',sc:c.sc.slice(),rot:c.rot,sh:c.sh.slice(),tw:c.tw||0,org:tp.d.org.slice()};}
  return null;}
// A terrain texture line given a tiling: scale, rotate, shift and the texture's size (the 5th
// number: how many units one width of the texture covers at scale 1; the decompiler writes the
// image's width). Terrain texture coordinates start at each block's own origin, so a tiling
// taken from another block has its shift moved on by the step between the two origins (as
// Fill gaps does), and the picture runs on across them.
function edTerrTileApply(c,tile,org,tx){
  while(c.length<7)c.push('0');
  let sh=tile.sh;
  if(tile.org&&org&&(tile.org[0]!==org[0]||tile.org[1]!==org[1])){
    const vs=texVecs([0,0,1],tile.sh,tile.rot,tile.sc),dx=org[0]-tile.org[0],dy=org[1]-tile.org[1],te=texFor(tx||c[0])||{};
    const tw=tile.tw||te.w||64,th=tw;
    // a move by whole repeats keeps the numbers; one a hair under a whole repeat is 0
    if(dx||dy)sh=[edWrap(tile.sh[0]+dx*vs[0]+dy*vs[1],tw),edWrap(tile.sh[1]+dx*vs[4]+dy*vs[5],th)];}
  c[1]=edN6(sh[0]);c[2]=edN6(sh[1]);c[3]=edN6(tile.rot);if(tile.tw)c[4]=String(Math.round(tile.tw));c[5]=edN6(tile.sc[0]);c[6]=edN6(tile.sc[1]);}
function edTileHtml(){
  const M=edMulti();
  if(!ED.sel&&!M)return'';const pr=M?null:edPrim(),tp=M?null:edTerr();if(!pr&&!tp&&!M)return'';
  const kind=pr||M?'face':'terrain';let t=(ED.tileV&&ED.tileV.kind===kind)?ED.tileV:M?null:edSelTile();
  if(!t&&M){const[key,set]=[...M][0],r=SC.prims[+key.slice(1)],f=MAP.ents[r.ent].prims[r.bn].d.faces[[...set][0]];
    if(!f.tm)t={kind:'face',sc:f.sc,rot:f.rot,sh:f.sh};}
  if(!t)return'';
  const who=M?'the faces selected':pr?(edWholeBrush()?'every face':edFaceSet()?edFaceNames(edFacesPicked()):ED.face>=0?'face '+ED.face+' (the one clicked)':'every face'):edTerrPicked()?'terrain patch '+edTerrPicked().join(' ')+' (the one clicked)':'every patch of the block';
  return edLine('Tiling',edCap('scale')+edNumField('edTlK0',t.sc[0],38)+edNumField('edTlK1',t.sc[1],38)+edCap('rotate')+edNumField('edTlR',t.rot,34)+
    // an empty full-width item starts the second line, so shift sits with its boxes and Set;
    // both lines stay in one row, so Enter in any box still presses Set
    '<span style="flex-basis:100%;height:0"></span>'+
    edCap('shift')+edNumField('edTlS0',t.sh[0],38)+edNumField('edTlS1',t.sh[1],38)+
    (kind==='terrain'?edCap('size')+edField('edTlW',fmt(t.tw||edTexSize((edTerrCorner(tp.d)||{}).tex||'')[0]),40):'')+edBtn('bEdTile','Set','This scale, rotate and shift on '+who+'. The eyedropper takes them with a texture'),
    'How the texture lies on '+who+': scale x y (on a brush 0.5 is the editor\'s default, 1 twice as big; below 0 flips), rotate in degrees, shift x y in texels'+(kind==='terrain'?', and size: how many units one width of the texture covers at scale 1 (the game\'s own blocks use the image\'s width, often 512; 256 tiles it twice as small)':'')+'. The eyedropper copies them from the surface it takes a texture from.');}
function edTileRead(){
  const v=id=>edNumOf(id,-1e6,1e6),kind=edMulti()||edPrim()?'face':'terrain';
  const t={kind:kind,sc:[v('edTlK0'),v('edTlK1')],rot:v('edTlR'),sh:[v('edTlS0'),v('edTlS1')]};
  if(kind==='terrain'&&$('edTlW')){t.tw=num($('edTlW').value,1,65536)|0;if(t.tw<1)throw new Error('the size must be at least 1');}
  if(!t.sc[0]||!t.sc[1])throw new Error('a scale can\'t be 0');return t;}
function edTileSet(){
  const t=edTileRead();ED.tileV=t;const M=edMulti();
  if(M)return edMultiFaces(M,(fs,k)=>{const f=fs[k];f.sc=t.sc.slice();f.rot=t.rot;f.sh=t.sh.slice();},'tiling: scale '+t.sc.map(fmt).join(' ')+', rotate '+fmt(t.rot)+', shift '+t.sh.map(fmt).join(' '));
  const pr=edPrim(),tp=edTerr();
  if(pr){const fs=edFaces(pr),entire=edWholeBrush(),ks=entire?fs.map((_f,i)=>i):edFaceSet()?edFacesPicked():ED.face>=0?[ED.face]:fs.map((_f,i)=>i);let n=0;
    for(const k of ks){const f=fs[k];if(!f||f.tm)continue;f.sc=t.sc.slice();f.rot=t.rot;f.sh=t.sh.slice();n++;}
    if(!n)throw new Error('that face uses brush-primitive texturing: its matrix is kept');
    const keep=ED.face;
    edSetFaces(fs,'Tiling on '+(ks.length===fs.length?'every face':edFaceNames(ks))+': scale '+t.sc.map(fmt).join(' ')+', rotate '+fmt(t.rot)+', shift '+t.sh.map(fmt).join(' '));ED.face=keep;if(entire){ED.faceOnly=false;ED.txBrush=true;}edSelFaceShow();edPanel();return;}
  if(tp){const T=edTerrData(tp),one=edTerrPicked(),L=one?[T.cl[one[1]*((T.W-1)/8+1)+one[0]]].filter(Boolean):T.cl;
    for(const c of L)edTerrTileApply(c,{sc:t.sc,rot:t.rot,sh:t.sh,tw:t.tw},null,c[0]);
    edSetTerr(T,'Tiling on '+(one?'terrain patch '+one.join(' '):'every patch')+': scale '+t.sc.map(fmt).join(' ')+', rotate '+fmt(t.rot)+', shift '+t.sh.map(fmt).join(' ')+(t.tw?', size '+t.tw:''));return;}
  throw new Error('select a brush or a terrain block');}

// ---- Delete (the Delete key, or the Delete beside the selection): the selected brushes ----
// Brushes, patches and terrain blocks go from the text; a brush entity whose every brush is
// selected is deleted as Modify deletes it (its row flagged DEL), so no entity is left
// without brushes. One Undo puts it all back.
function edDeleteSel(){
  let c;try{c=edCopySet();}catch(_e){return false;}
  if(!c.prims.length&&!c.ents.length)return false;
  if(c.pts)throw new Error('Delete takes brushes or entities, not both: Shift+click to leave one kind out of the selection');
  // (an entity already deleted, DEL in Modify, isn't deleted again)
  const items=c.prims.map(pi=>{const r=SC.prims[pi];return MAP.ents[r.ent].prims[r.bn];}).filter(Boolean),ents=c.ents.filter(ei=>!MOD.ents.some(m=>m.ei===ei&&m.del));
  if(!items.length&&!ents.length){flash('Already deleted (DEL in Modify): its DEL tag in Modify, or Undo (Alt+Z), puts it back');SEL.clear();selectionChanged();return true;}
  const what=(items.length?items.length+(items.length===1?' brush':' brushes'):'')+(items.length&&ents.length?' and ':'')+(ents.length?ents.map(entName).join(', '):'');
  if(items.length)edDoMany(items.map(pr=>({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:'',sel:null})),'Deleted '+what+' (Undo, Alt+Z, puts it back)');
  else modHist();
  if(ents.length){for(const ei of ents)modRowFor(ei).del=true;modChanged(true);flash('Deleted '+what+' (Undo, Alt+Z, puts it back)');}
  SEL.clear();lastHit=null;selectionChanged();lineDirty=true;requestDraw();return true;}
// Alt+Delete: the Editor's Delete only (brushes; never Modify's rows)
window.addEventListener('keydown',e=>{
  if(e.key!=='Delete'||!e.altKey||e.ctrlKey||e.metaKey||!EON()||typeof MAP==='undefined'||!MAP)return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  e.preventDefault();e.stopPropagation();
  if(MOD.edit>=0||MOD.placing||ED.carry||EDDRAG){flash('Finish what is under way first (Esc)');return;}
  try{if(!edDeleteSel())flash('Nothing to delete: select brushes, patches or terrain blocks (Modify\'s Delete takes its entities)');}catch(err){flash(err.message);}},true);
window.addEventListener('keydown',e=>{
  if(e.key!=='Delete'||!EON()||typeof MAP==='undefined'||!MAP||e.altKey||e.metaKey)return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  if(MOD.edit>=0||MOD.placing||ED.carry||EDDRAG)return;
  let done=false;try{done=edDeleteSel();}catch(err){flash(err.message);done=true;}
  if(done){e.preventDefault();e.stopPropagation();}},true);

// ---- Trim (with Move or Resize): the selection nudged from the keyboard -----------------------
// As Modify's Trim origin: W A S D / arrows along the world axis nearest the way the camera
// looks, Space / C up and down, by Modify's trim step. Move moves the selected brushes; Resize
// pushes out the face of each selected brush that faces that way (Shift+key pulls it in), so a
// brush too thin to grab a side of (a wire) can be stretched. The whole trim is one Undo.
// ---- a patch stretched by Trim (Resize): a pipe or wire made longer or shorter -----------
// Its two spans (along the control net's rows and along its columns), each from the middle of
// its first line of points to the middle of its last; the longer of the spans pointing the
// way of the key (by more than a third) has the end that way moved out along the span by v (in, with v
// below 0), the lines between it and the other end by their share, so a straight pipe stays
// straight and evenly spaced and a sagging wire keeps its sag. The texture keeps its size
// (it repeats on along the new length). null: no span points that way.
function edPatchAxes(P){
  const w=P.w,h=P.h,pt=(j,i)=>{const o=(j*h+i)*5;return[P.pts[o],P.pts[o+1],P.pts[o+2]];};
  const mid=L=>{const c=[0,0,0];for(const p of L)for(let a=0;a<3;a++)c[a]+=p[a]/L.length;return c;};
  const lineJ=j=>{const L=[];for(let i=0;i<h;i++)L.push(pt(j,i));return L;},lineI=i=>{const L=[];for(let j=0;j<w;j++)L.push(pt(j,i));return L;};
  const out=[];
  for(const[n,line]of[[w,lineJ],[h,lineI]]){if(n<2){out.push(null);continue;}
    const c=[];for(let k=0;k<n;k++)c.push(mid(line(k)));
    const a=vsub(c[n-1],c[0]),len=Math.hypot(a[0],a[1],a[2]);out.push(len>0.01?{n:n,c:c,u:vscale(a,1/len),len:len}:null);}
  return out;}
// the patch's points stretched in place (P from edPatchData); false: no span points that way
function edPatchStretch(P,d,v){
  const A=edPatchAxes(P);let best=0,k=-1,sg=1;
  // of the spans pointing that way, the longer (along a wire that runs slantwise, not across it)
  A.forEach((ax,i)=>{if(!ax)return;const q=vdot(ax.u,d);if(Math.abs(q)>0.33&&ax.len>best){best=ax.len;k=i;sg=q>0?1:-1;}});
  if(k<0)return false;
  const ax=A[k],L2=ax.len+v;if(L2<1)throw new Error('the patch can\'t get shorter than that');
  const w=P.w,h=P.h,idx=(a,b)=>((k===0?a*h+b:b*h+a))*5;   // a: along the span, b: across it
  const nb=k===0?h:w,opp=sg>0?0:ax.n-1,ratio=L2/ax.len;
  for(let a=0;a<ax.n;a++){
    const f=Math.max(0,Math.min(1,vdot(vsub(ax.c[a],ax.c[opp]),ax.u)*sg/ax.len)),m=vscale(ax.u,sg*v*f);
    for(let b=0;b<nb;b++){const o=idx(a,b),oo=idx(opp,b);
      for(let c=0;c<3;c++)P.pts[o+c]=Math.round((P.pts[o+c]+m[c])*1000)/1000;
      for(const c of[3,4])P.pts[o+c]=Math.round((P.pts[oo+c]+(P.pts[o+c]-P.pts[oo+c])*ratio)*1e4)/1e4;}}
  edPatchCheck(P);return true;}
// a stretched patch's text: its own, with the changed points written into it
function edPatchNewText(pr,P){
  const t=D.srcText.slice(pr.ts,pr.te),q=edPatchParts(t),mx=t.slice(q.m0,q.m1);
  return t.slice(0,q.m0)+(edPatchSplice(mx,P)||edPatchMatrix(P))+t.slice(q.m1);}
// a patch's text stretched by one step; null: no span points that way
function edPatchTrimText(pr,d,v){const P=edPatchData(pr);return edPatchStretch(P,d,v)?edPatchNewText(pr,P):null;}
// Move's Trim takes brushes, patches and terrain blocks only: with an entity in the selection
// too it doesn't start (the keys stay the camera's) and says why
const ED_TRIM_ENTS='Trim only works with just brushes, patches or terrain blocks selected: take the entities out of the selection (Modify\'s Trim origin, Alt+T, moves entities)';
function edTrim(on){
  if(on==null)on=!ED.trim;
  if(on&&!(ED.tool==='move'||ED.tool==='resize'))return;
  if(!on)edTrimFlush();                                       // presses still waiting are made first
  if(on){if(MOD.trim)modTrim(false);if(!edJoinPrims().length){flash('Select a brush first');return;}
    if(ED.tool==='move'&&edCopySet().pts){flash(ED_TRIM_ENTS);return;}
    if(edTurnedSel()>=0){flashWarn(edTurnSay(edTurnedSel()));return;}
    stopCamera();ED.trimN=0;}
  ED.trim=!!on;edPanel();
  flash(on?(ED.tool==='move'?'Trim: W A S D / arrows move the selection, Space / C up and down':'Trim: W A S D / arrows / Space / C push the brush\'s face (or a wire\'s end) that way out, Shift+key pulls it in')+
    ', '+MOD_STEPS[MOD.stepI]+' at a time (Modify\'s trim step). Esc or T stops':'Trim off');}
// ---- gathering the key presses -----------------------------------------------------------
// Changing a brush means rewriting the map's text and rebuilding the view, which takes long
// enough on a big map that doing it for every press (or every repeat of a held key) lags
// behind the keyboard. So the presses are only added up, with an outline in the selection colour showing where
// they lead, and the brushes are changed once, in one go, when the keys have been let go of
// and no other press has followed for a moment.
const ED_TRIM_DIRS=new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','c']);
const ED_TRIM_QUIET=300;    // ms after the last key is let go: long enough to catch quick tapping
const ED_TRIM_HELD=1200;    // ms for a key still down: longer than the pause before it starts to
                            // repeat; it also covers a key release that never reaches the page
let edTrimQ=null,edTrimTimer=0;
const edTrimSig=()=>ED.tool+'|'+ED.n+'|'+edJoinPrims().join(',');
function edTrimDir(kl){
  const A=modAxes();
  if(kl==='w'||kl==='arrowup')return A.f;if(kl==='s'||kl==='arrowdown')return A.f.map(v=>-v);
  if(kl==='d'||kl==='arrowright')return A.r;if(kl==='a'||kl==='arrowleft')return A.r.map(v=>-v);
  if(kl===' ')return[0,0,1];if(kl==='c')return[0,0,-1];
  return null;}
// a fresh tally for what is selected now: Move keeps one offset, Resize a working copy of
// each selected brush's faces or patch's points
function edTrimBegin(){
  const q={sig:edTrimSig(),keep:[...SEL],held:new Set(),count:0,kinds:new Set(),sum:0,ends:0,off:[0,0,0],C:null,items:[]};
  if(ED.tool==='move'){const c=edCopySet();if(c.pts)throw new Error(ED_TRIM_ENTS);
    if(!c.prims.length&&!c.ents.length)throw new Error('Select a brush first');
    q.C=edCarryBuild(c);}
  else for(const pi of edJoinPrims()){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn];
    if(!pr||pr.kind>1)continue;
    q.items.push({pr:pr,faces:pr.kind===0?edFaces(pr):null,patch:pr.kind===1?edPatchData(pr):null,changed:false});}
  return q;}
// one press added to the tally; throws, leaving the tally as it was, when it can't be done
function edTrimAdd(q,d,pull){
  const st=MOD_STEPS[MOD.stepI];
  if(ED.tool==='move'){q.off=q.off.map((x,k)=>x+d[k]*st);}
  else{const v=pull?-st:st,next=[];
    for(const it of q.items){
      if(it.patch){const P=Object.assign({},it.patch,{pts:it.patch.pts.slice()});if(edPatchStretch(P,d,v))next.push([it,'patch',P]);continue;}
      const fs=it.faces.map(f=>Object.assign({},f,{p:f.p.slice()}));let k=-1,best=0.5;
      fs.forEach((f,i)=>{const pl=planeOf(f);if(!pl)return;const dd=pl[0]*d[0]+pl[1]*d[1]+pl[2]*d[2];if(dd>best){best=dd;k=i;}});
      if(k<0)continue;edShiftFace(fs[k],vscale(planeOf(fs[k]),v));
      try{edCheck(fs);}catch(_e){throw new Error('that would turn the brush inside out');}
      next.push([it,'faces',fs]);}
    if(!next.length)throw new Error('Trim resizes brushes and patches (a pipe or wire: press the key that points along it); a terrain block has its own tools');
    // every brush could take the step: keep it
    for(const[it,what,val]of next){it[what]=val;it.changed=true;}
    q.ends=Math.max(q.ends,next.length);q.sum+=st;q.kinds.add(edAxKey(d)+(pull?'in':'out'));}
  q.count++;}
function edTrimPreview(q){
  const H=[],c=C_HOT();
  if(ED.tool==='move'){edCarryShow(q.off,q.C);flash('Trim: move '+q.off.map(fmt).join(' ')+' (made when you stop pressing)');return;}
  for(const it of q.items){if(it.patch)edNetEdges(H,it.patch,c);else facesEdges(H,it.faces,c);}
  edShow(H,null);flash('Trim: '+q.count+(q.count===1?' step':' steps')+' (made when you stop pressing)');}
function edTrimArm(){
  clearTimeout(edTrimTimer);
  if(edTrimQ)edTrimTimer=setTimeout(edTrimFlush,edTrimQ.held.size?ED_TRIM_HELD:ED_TRIM_QUIET);}
// forget the presses waiting (what they were for is gone)
function edTrimDrop(){
  clearTimeout(edTrimTimer);if(!edTrimQ)return;edTrimQ=null;edShow();}
// make the changes the presses add up to, as one edit
function edTrimFlush(){
  const q=edTrimQ;if(!q)return;
  edTrimQ=null;clearTimeout(edTrimTimer);edShow();
  if(!ED.trim||!q.count)return;
  if(q.sig!==edTrimSig()){flash('Trim: the selection or the map changed, so the waiting steps were not made');return;}
  try{
    const n0=MOD.undo.length;
    if(ED.tool==='move'){
      if(!q.off.some(v=>v))return;                            // there and back again
      edDoMany(edMoveOps(q.C,q.off),'Trim: moved '+q.off.map(fmt).join(' '));}
    else{const ops=[];
      for(const it of q.items){if(!it.changed)continue;const pr=it.pr;
        ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:it.patch?edPatchNewText(pr,it.patch):edBrushText(it.faces),sel:null});}
      const one=q.kinds.size===1,pull=[...q.kinds][0].endsWith('in');
      edDoMany(ops,one?'Trim: '+(q.ends===1?'its end':q.ends+' ends')+' '+(pull?'pulled in ':'pushed out ')+q.sum:'Trim: '+q.count+' steps made');}
    if(ED.trimN++>0&&MOD.undo.length>n0)MOD.undo.splice(n0,MOD.undo.length-n0);   // one Undo for the trim
    SEL.clear();for(const k of q.keep)SEL.add(k);selectionChanged();lineDirty=true;requestDraw();}
  catch(err){flash(err.message);}}
function edTrimPress(e){
  const kl=e.key.toLowerCase(),d=edTrimDir(kl),pull=ED.tool==='resize'&&e.shiftKey;
  if(edTrimQ&&edTrimQ.sig!==edTrimSig())edTrimDrop();
  const q=edTrimQ||edTrimBegin();
  edTrimQ=q;q.held.add(kl);
  try{edTrimAdd(q,d,pull);edTrimPreview(q);
    ED.tflash={k:edAxKey(d),t:performance.now(),pull:pull};setTimeout(requestDraw,240);requestDraw();}
  finally{edTrimArm();}}
// one key's trim made at once, m steps of it (for callers that aren't the keyboard)
function edTrimKey(e,m){
  const kl=e.key.toLowerCase(),d=edTrimDir(kl),pull=ED.tool==='resize'&&e.shiftKey;
  edTrimFlush();
  if(kl==='escape'||kl==='t'){edTrim(false);return true;}
  if(!d)return CAM_KEYS_FREE.has(kl)||CAM_KEYS_RAD.has(kl);   // the camera stays put
  const q=edTrimBegin();for(let i=Math.max(1,m||1);i>0;i--)edTrimAdd(q,d,pull);
  edTrimQ=q;edTrimFlush();return true;}
window.addEventListener('keydown',e=>{
  if(!ED.trim)return;
  if(!EON()||!(ED.tool==='move'||ED.tool==='resize')){edTrimDrop();ED.trim=false;return;}
  const kl=e.key.toLowerCase();
  if(kl==='shift')return;                                     // part of a Shift+key press
  const tg=e.target&&e.target.tagName,typing=tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT';
  // any other key (Undo, save, Esc...) acts on the map with the waiting presses made
  if(e.ctrlKey||e.altKey||e.metaKey||typing||!ED_TRIM_DIRS.has(kl))edTrimFlush();
  if(e.ctrlKey||e.altKey||e.metaKey||typing)return;
  // nothing selected any more (a click on nothing, an Undo): Trim goes off and the key
  // goes to the camera, so it never holds the camera's keys with nothing to trim
  if(!edJoinPrims().length&&!(ED.tool==='move'&&SEL.size)){edTrimDrop();edTrim(false);return;}
  let took=false;
  try{
    if(ED_TRIM_DIRS.has(kl)){took=true;edTrimPress(e);}
    else if(kl==='escape'||kl==='t'){took=true;edTrim(false);}
    else took=CAM_KEYS_FREE.has(kl)||CAM_KEYS_RAD.has(kl);    // the camera stays put
  }catch(err){flash(err.message);}
  if(took){e.preventDefault();e.stopPropagation();}},true);
// while trimming, the camera's keys are let go of too where the page would hear them
window.addEventListener('keyup',e=>{
  const kl=e.key.toLowerCase();
  if(edTrimQ&&edTrimQ.held.delete(kl))edTrimArm();            // let go: the short wait starts
  if(!ED.trim||e.ctrlKey||e.altKey||e.metaKey)return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  if(kl===' '||CAM_KEYS_FREE.has(kl)||CAM_KEYS_RAD.has(kl)){e.preventDefault();e.stopPropagation();}},true);
// a click (in the view or on a button), or leaving the window, also makes the waiting presses
window.addEventListener('mousedown',e=>{if(e.target===glcv)edTrimFlush();},true);
// a setting of the shape just made, still waiting to be built, comes before what the press does
// (it may let go of the shape, or start a new one)
window.addEventListener('mousedown',e=>{if(_edRmkT&&!(e.target&&e.target.closest&&e.target.closest('[data-edspw]')))edRemakeFlush();},true);
window.addEventListener('click',()=>edTrimFlush(),true);
window.addEventListener('blur',()=>edTrimFlush());
// ---- the trim arrows: as Modify's Trim origin draws them on an entity, on the selected brushes
// White arrows out of each side of the selection's box (Move: the box round it all; Resize:
// each brush, only the sides with a face that a key pushes), red for a moment as a key moves
// or pushes that way (cyan as Shift pulls a face in). A big side gets a few of them, tiled
// from its middle, and each arrow is drawn bigger the farther it is from the camera, so a
// giant brush (a vis box) still shows them from far away.
const edAxKey=d=>(d[0]>0.5?'+x':d[0]<-0.5?'-x':d[1]>0.5?'+y':d[1]<-0.5?'-y':d[2]>0?'+z':'-z');
const ED_AX=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
let edTrimCache=null;
// a brush's, patch's or terrain block's box, from what the view draws of it
function edPrimBox(pi){const p=SC.prims[pi],mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];if(!p)return null;
  for(let f=p.f0;f<p.f1;f++){const ea=SC.faceE0[f],ec=SC.faceEN[f];for(let k=ea;k<ea+ec;k++){const v=SC.edge[k]*3;
    for(let a=0;a<3;a++){const x=SC.pos[v+a];if(x<mn[a])mn[a]=x;if(x>mx[a])mx[a]=x;}}}
  return mn[0]<=mx[0]?{mn:mn,mx:mx}:null;}
function edTrimBoxes(){
  const P=edJoinPrims(),key=ED.tool+'|'+ED.n+'|'+P.join(',');
  if(edTrimCache&&edTrimCache.key===key)return edTrimCache.boxes;
  const boxOf=edPrimBox;
  let boxes=[];
  if(ED.tool==='resize'&&P.length<=24){
    for(const pi of P){const r=SC.prims[pi],pr=r&&MAP.ents[r.ent].prims[r.bn];if(!pr||pr.kind>1)continue;const b=boxOf(pi);if(!b)continue;
      if(pr.kind===1){let A=[];try{A=edPatchAxes(edPatchData(pr)).filter(Boolean);}catch(_e){}   // a patch: the ends of its spans
        b.dirs=ED_AX.filter(d=>A.some(ax=>Math.abs(vdot(ax.u,d))>0.33));if(b.dirs.length)boxes.push(b);continue;}
      let pls=[];try{pls=edFaces(pr).map(planeOf).filter(Boolean);}catch(_e){}
      b.dirs=ED_AX.filter(d=>pls.some(pl=>pl[0]*d[0]+pl[1]*d[1]+pl[2]*d[2]>0.5));boxes.push(b);}}
  else{const U={mn:[Infinity,Infinity,Infinity],mx:[-Infinity,-Infinity,-Infinity],dirs:ED_AX};
    for(const pi of P){if(ED.tool==='resize'){const r=SC.prims[pi],pr=r&&MAP.ents[r.ent].prims[r.bn];if(!pr||pr.kind>1)continue;}
      const b=boxOf(pi);if(!b)continue;for(let a=0;a<3;a++){U.mn[a]=Math.min(U.mn[a],b.mn[a]);U.mx[a]=Math.max(U.mx[a],b.mx[a]);}}
    if(U.mn[0]<=U.mx[0])boxes=[U];}
  edTrimCache={key:key,boxes:boxes};return boxes;}
// where on a side, across one of its spans: its middle, then every step out from it (at most 3 a way)
function edTrimSpots(lo,hi){const c=(lo+hi)/2,h=(hi-lo)/2,st=Math.max(512,(hi-lo)/7),n=Math.min(3,Math.floor((h-st*0.25)/st));
  const out=[c];for(let i=1;i<=n;i++)out.push(c-i*st,c+i*st);return out;}
function edDrawTrim(vp){
  if(!ED.trim||!gl||typeof MAP==='undefined'||!MAP||!EON())return;
  let boxes;try{boxes=edTrimBoxes();}catch(_e){return;}if(!boxes.length)return;
  const L=[],now=performance.now(),F=ED.tflash,hot=F&&now-F.t<220,cp=cam.pos;
  const lin=(p,q,c)=>{L.push(p[0],p[1],p[2],q[0],q[1],q[2],c[0],c[1],c[2],c[3],q[0],q[1],q[2],p[0],p[1],p[2],c[0],c[1],c[2],c[3]);};
  for(const b of boxes)for(const d of b.dirs){
    const ax=d[0]?0:d[1]?1:2,u=(ax+1)%3,v=(ax+2)%3,side=d[ax]>0?b.mx[ax]:b.mn[ax],k=edAxKey(d);
    const col=hot&&F.k===k?(F.pull?[0.2,0.9,1,1]:[1,0.15,0.1,1]):[1,1,1,1];
    for(const su of edTrimSpots(b.mn[u],b.mx[u]))for(const sv of edTrimSpots(b.mn[v],b.mx[v])){
      const p=[0,0,0];p[ax]=side;p[u]=su;p[v]=sv;
      const dist=Math.hypot(p[0]-cp[0],p[1]-cp[1],p[2]-cp[2]),Ln=Math.max(18,dist*0.06),g=Math.max(6,Ln*0.3);
      const s=[p[0]+d[0]*g,p[1]+d[1]*g,p[2]+d[2]*g],e=[s[0]+d[0]*Ln,s[1]+d[1]*Ln,s[2]+d[2]*Ln];
      lin(s,e,col);
      for(const w of[u,v]){const o=[0,0,0];o[w]=Ln*0.28;   // the head, seen from any side
        lin(e,[e[0]-d[0]*Ln*0.4+o[0],e[1]-d[1]*Ln*0.4+o[1],e[2]-d[2]*Ln*0.4+o[2]],col);
        lin(e,[e[0]-d[0]*Ln*0.4-o[0],e[1]-d[1]*Ln*0.4-o[1],e[2]-d[2]*Ln*0.4-o[2]],col);}}}
  if(L.length){drawTrimArrows(vp,L);gl.disable(gl.BLEND);gl.depthMask(true);}}
// Edit map's copies of the trim step and grid controls follow the originals
ctlCopiesHook=()=>{
  const sc=$('edStepC');if(sc){sc.value=MOD.stepI;$('edStepCV').textContent=MOD_STEPS[MOD.stepI];}
  const gp=$('edGridPC');if(gp)gp.textContent=$('bGrid').textContent;
  const gs=$('edGridSzC');if(gs){gs.value=GRID.i;$('edGridVC').textContent=gridSize();}
  const go=$('edGridOnC');if(go)go.classList.toggle('on',GRID.on);
  if(ED.tool==='draw'||ED.tool==='resize'||ED.tool==='move'){const th=$('edToolHelp');if(th)th.innerHTML=helpLinesHtml(edHelp());}};
const _drawModifyEd=drawModify;
drawModify=function(vp){_drawModifyEd(vp);try{edDrawTrim(vp);}catch(_e){}try{edDrawRot(vp);}catch(_e){}};

// ---- Classname: what the selected brushes are --------------------------------------------
// Brushes of the world (or a func_group) become one new entity of that class, with the
// brushes moved into it; a brush entity gets the new class through Modify (a key change, so
// Save as .bsp keeps it without compiling). Point entities have theirs in Edit parameters.
function edClsTargets(){
  if(typeof MAP==='undefined'||!MAP)return null;
  let c;try{c=edCopySet();}catch(_e){return null;}
  // a brush entity's brush selected: the class is the entity's
  c.prims=c.prims.filter(pi=>{const ei=SC.prims[pi].ent;if(ei>0&&edBrushEnt(ei)){if(!c.ents.includes(ei))c.ents.push(ei);return false;}return true;});
  if(ED.sel&&ED.sel.ei>0&&edBrushEnt(ED.sel.ei)&&!c.ents.includes(ED.sel.ei))c.ents.push(ED.sel.ei);
  return(c.prims.length||c.ents.length)?c:null;}
function edClsOf(ei){const m=MOD.ents.find(x=>x.ei===ei);const v=m?modKv(m,'classname'):null;return v||MAP.ents[ei].kvl.classname||MAP.ents[ei].cls;}
// the classes the Classname box shows: what is selected, the world's brushes as worldspawn
function edClsSet(c){
  const S=new Set();for(const pi of c.prims){const r=SC.prims[pi];S.add(MAP.ents[r.ent].kvl.classname||MAP.ents[r.ent].cls);}for(const ei of c.ents)S.add(edClsOf(ei));
  return S;}
// what the Classname box would show now, to tell when it needs drawing again
function edClsShown(){if(!EON())return'';const c=edClsTargets();return c?[...edClsSet(c)].sort().join('|'):'';}
function edClsHtml(){
  const c=edClsTargets();if(!c)return'';
  const S=edClsSet(c);
  const v=S.size===1?[...S][0]:'';
  return'<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px">Classname '+edField('edCls',v,148).replace('<input ','<input placeholder="'+(S.size>1?'(several)':'')+'" ')+
    '<button class="sm" id="bEdCls" title="The brush entity classes: the world\'s brushes selected become one new entity of the class chosen (the brushes moved into it); a brush entity selected gets the class (a key change, kept by Save as .bsp), or with worldspawn its brushes go back into the world (the entity deleted). Typing a class and Enter does the same.">Browse...</button></div>';}
// what a class still needs once a brush has it (its keys are in Class specs)
function edClsHint(cl){
  if(cl==='func_rotatingdoor')return' (it turns on its origin brush: Move into one, or Draw one with common/origin and \'in entity\' ticked; its "angle" and "doortype" are in Class specs)';
  if(cl==='func_door')return' (it slides the way its "angle" says, all but its "lip": both in Class specs)';
  if(cl==='script_door')return' (its map script moves it: initthread, openthread, closethread)';
  if(cl==='func_ladder')return' (set its "angle" in Class specs: the way a climber looks at it; the facing arrow shows it)';
  if(/^trigger_/.test(cl))return' (its "setthread", "wait", "delay" and "message" are in Class specs)';
  if(cl==='func_crate'||cl==='func_barrel')return' ('+(cl==='func_crate'?'"debristype"':'"barreltype"')+' is in Class specs)';
  return'';}
function edClsApply(cls){
  cls=String(cls||'').trim();
  if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(cls))throw new Error('a classname is letters, digits and _');
  const c=edClsTargets();if(!c)throw new Error('select a brush, patch or brush entity first');
  if(c.pts)throw new Error('point entities are selected too: theirs is in Modify\'s Edit parameters (Alt+E)');
  const cl=cls.toLowerCase(),world=cl==='worldspawn';
  const ents=c.ents.filter(ei=>edClsOf(ei)!==cls),prims=world?[]:c.prims;
  // worldspawn: a brush entity's brushes go back into the world, and the entity is deleted
  if(world&&ents.length){edEntsToWorld(ents.filter(ei=>!MOD.ents.some(m=>m.ei===ei&&m.del)),[]);return;}
  if(!ents.length&&!prims.length){flash('Classname: no change');return;}
  if(ents.length){modHist();for(const ei of ents)modSetKv(modRowFor(ei),'classname',cls);modChanged(true);
    flash('Classname '+cls+': '+(ents.length===1?entName(ents[0]):ents.length+' brush entities')+' (Save as .bsp keeps it without compiling)'+edClsHint(cl));}
  if(prims.length){
    const items=prims.map(pi=>{const r=SC.prims[pi];return MAP.ents[r.ent].prims[r.bn];});
    if(items.some(pr=>pr.kind===2))throw new Error('terrain stays in the world: leave the terrain block out of the selection');
    const ops=items.map(pr=>({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:'',sel:null}));
    const ne=MAP.nMap,org=WORLDLIKE[cl]?null:edOriginFor(prims,cl==='func_rotatingdoor');
    let ins=(/\n$/.test(D.srcText)?'':'\n')+'// entity '+ne+' (Map Editor: '+cls+')\n{\n"classname" "'+cls+'"\n'+(org?'"origin" "'+org.map(fmt).join(' ')+'"\n':'');
    items.forEach((pr,k)=>{ins+='// '+(pr.kind?'patch':'brush')+' '+k+'\n'+D.srcText.slice(pr.ts,pr.te)+'\n';});
    ins+='}\n';
    ops.push({at:D.srcText.length,del:'',ins:ins,sel:null,ents:1});
    if(ED.nText0==null)ED.nText0=MAP.nMap;
    edDoMany(ops,'Classname '+cls+': '+(items.length===1?'the brush is':items.length+' brushes are')+' now entity '+ne+edClsHint(cl));
    SEL.clear();lastHit=null;if(MAP.ents[ne])for(const pi of primsOfEnt(ne))SEL.add(edKeyOfPrim(pi));selectionChanged();lineDirty=true;requestDraw();}
  else edPanel();}
// ---- Surface content: whether the selected brushes block vis, or are water ------------------
// A face's contents number in the .map is added to what its shader says, and the compiler
// takes a whole brush's contents from its first face, so every face gets the same one. A
// detail or see-through brush is walked into and shot like any other but blocks no vis.
const CONT_DETAIL=0x8000000,CONT_TRANS=0x20000000,CONT_STRUCT=0x10000000;
const CONTPICKS=[['structural','solid: blocks vis'],['detail','detail: blocks no vis'],
  ['detailtrans','detail translucent'],['water','water'],['slime','slime (barely walkable)'],['lava','lava (blocks AI sight)'],
  ['shader','as the texture says']];
// Water is a brush the game finds a player's feet, waist or eyes inside, so it can't be solid.
// EA's has a water texture on top, common/nodraw on the other faces, and is detail
// translucent; the water comes from the texture's own surfaceparm. No texture of the game's is
// slime or lava: a number on the faces makes those out of water. In the game slime all but stops
// a player, lava is like water, AI see through neither, and neither hurts or tints the view.
const ED_LIQ={water:0x20,slime:0x10,lava:0x8},ED_LIQ_TEX='misc_outside/canal_sludge';
const edLiqKind=c=>c&0x8?'lava':c&0x10?'slime':c&0x20?'water':'';
function edContPrims(){
  return edJoinPrims().filter(pi=>{const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn];return pr&&pr.kind===0&&pr.d&&pr.d.faces.length;});}
function edContKind(c){
  c|=0;
  if(!c)return'shader';
  if(c&CONT_LIQ)return edLiqKind(c);
  if(c&CONT_DETAIL)return c&CONT_TRANS?'detailtrans':'detail';
  return c&CONT_TRANS?'other':'structural';}
// what in the texture itself stops a brush blocking vis, whatever its contents number says
function edContShader(tex){
  const p=(texFor(tex)||{}).p||[];
  return p.filter(x=>x==='trans'||x==='detail'||CLEARS_SOLID.has(x));}
// The face a brush should take its contents from, when its first is a tool texture that
// is see-through or not solid (common/nodraw first, say, on a wall): a textured solid one, else caulk. -1
// when the first face will do, or no other would
function edContLead(faces){
  const tool=f=>/^common\//i.test(f.tex),solid=f=>!edContShader(f.tex).length;
  if(!faces.length||!tool(faces[0])||solid(faces[0]))return -1;
  const k=faces.findIndex(f=>!tool(f)&&solid(f));
  return k>0?k:faces.findIndex(f=>/^common\/caulk$/i.test(f.tex));}
// what the list shows for a brush: a liquid by what the compiler makes of all its faces (the
// texture says water, seldom a number), 'solidliq' when a solid face keeps everybody out of
// it, else what the first face's number says
function edContNow(faces){
  const c=brushCompiled(faces).cont,q=edLiqKind(c);
  if(q)return c&1?'solidliq':faces.some(f=>f.cont|0)?q:'shader';
  return edContKind(faces[0].cont);}
// a texture that stops nobody and nothing, so a face of a water brush can have it
const edLiqSoft=f=>!(texContents(texFor(f.tex)||{})&~(CONT_BUILD|CONT_TRANS|CONT_LIQ));
const edLiqShown=f=>!((((texFor(f.tex)||{}).sf|0)|(f.flags|0))&0x80);     // not nodraw
// the water texture for a top face: the Texture box's when it is one, else the canal's
function edLiqTex(){
  const el=$('edTex'),t=edTexName((el&&el.value||'').trim()).toLowerCase(),k=texKey(t||'x');
  const e=t?TEXI.get(k)||(D.csh||{})[k]:null;
  return e&&texContents(e)&CONT_LIQ&&!((e.sf|0)&0x80)?t:ED_LIQ_TEX;}
// A brush's faces made water (or slime, or lava). A number can't take away a texture's solid, so
// every face whose texture stops anything becomes common/nodraw, and when that leaves no face
// drawn, the one that looks up most takes the water texture. A brush of nothing but nodraw stays
// unseen (water under a surface drawn some other way). The liquid goes in the number only
// where no texture gives it, so plain water ends up with the same numbers as EA's.
function edLiqFaces(fs,bit){
  const hard=fs.filter(f=>!edLiqSoft(f)),say=[];
  if(hard.length&&!fs.some(f=>edLiqSoft(f)&&edLiqShown(f))){
    let up=fs[0],best=-2;for(const f of fs){const pl=planeOf(f);if(pl&&pl[2]>best){best=pl[2];up=f;}}
    const tx=edLiqTex();edRetex(up,tx);up.flags=0;say.push(tx);}
  for(const f of fs)if(!edLiqSoft(f)){edRetex(f,'common/nodraw');f.flags=0;if(!say.includes('common/nodraw'))say.push('common/nodraw');}
  const has=fs.reduce((a,f)=>a|texContents(texFor(f.tex)||{}),0);
  for(const f of fs){f.cont=(CONT_DETAIL|CONT_TRANS|(has&bit?0:bit))|0;f.flags&=~SF_MATERIAL;}   // water sounds like water
  return say;}
// the note under the list for the water, slime and lava among the selected brushes
function edLiqWhy(P){
  const kinds=new Set(),by=new Set(),hard=new Set();let low=1e9,bare=0;
  for(const pi of P){const r=SC.prims[pi],fs=MAP.ents[r.ent].prims[r.bn].d.faces,c=brushCompiled(fs).cont,q=edLiqKind(c);
    if(!q)continue;
    if(c&1){for(const f of fs)if((texContents(texFor(f.tex)||{})|f.cont)&1)hard.add(f.tex);continue;}
    kinds.add(q);low=Math.min(low,r.maxs[2]-r.mins[2]);
    if(!fs.some(edLiqShown))bare++;
    for(const f of fs)if(texContents(texFor(f.tex)||{})&CONT_LIQ)by.add(f.tex);}
  let s='';
  if(hard.size)s+='Water nobody can get into: '+[...hard].slice(0,3).join(', ')+(hard.size>3?' ...':'')+(hard.size===1?' is':' are')+' solid. Choose water here to make '+(hard.size===1?'it':'them')+' common/nodraw. ';
  if(kinds.size){
    s+='Players wade in it, slower the deeper it is, and shots splash. '+(by.size?'The texture '+[...by].slice(0,2).join(' or ')+' makes it water. ':'');
    if(kinds.has('slime'))s+='Slime all but stops them. ';
    if(kinds.has('lava'))s+='Lava slows them no more than water does. ';
    if(kinds.has('slime')||kinds.has('lava'))s+='AI can\'t see through slime or lava, and neither hurts: add a trigger_hurt for that. ';
    if(low<=16)s+='Only '+fmt(low)+' units deep: steps sound like a puddle up to 16. ';
    if(bare)s+='Nothing of it is drawn: put a water texture on its top face. ';}
  return s.trim();}
function edContWhy(P){
  const words=new Set();let ents=0,lead=0;
  P=P.filter(pi=>{const r=SC.prims[pi];return!edLiqKind(brushCompiled(MAP.ents[r.ent].prims[r.bn].d.faces).cont);});
  for(const pi of P){const r=SC.prims[pi],f=MAP.ents[r.ent].prims[r.bn].d.faces;
    if(edContLead(f)>0){lead++;}else for(const w of edContShader(f[0].tex))words.add(f[0].tex+' ('+w+')');
    if(r.ent>0&&!isWorldlike(r.ent))ents++;}
  let s='';
  if(lead)s+=(lead===1?'1 brush takes its':lead+' brushes take their')+' contents from a see-through or non-solid first face (such as common/nodraw): choosing solid or detail puts a solid face first. ';
  if(words.size)s+='Blocks no vis whatever is chosen, by its first face\'s texture: '+[...words].slice(0,3).join(', ')+(words.size>3?' ...':'')+'. ';
  if(ents)s+=(ents===P.length?'A brush entity\'s brushes never block vis.':ents+' of these are brush entities\', which never block vis.');
  return s.trim();}
function edContHtml(){
  if(typeof MAP==='undefined'||!MAP)return'';
  const P=edContPrims();if(!P.length)return'';
  const facesOf=pi=>{const r=SC.prims[pi];return MAP.ents[r.ent].prims[r.bn].d.faces;};
  const K=new Set(P.map(pi=>edContNow(facesOf(pi))));
  let v=K.size===1?[...K][0]:'';
  const hard=v==='solidliq';
  // a first face that undoes the number shows no choice as made, so that any pick applies
  const stuck=!hard&&P.some(pi=>{const r=SC.prims[pi];return edContLead(MAP.ents[r.ent].prims[r.bn].d.faces)>0;});
  if(stuck)v='';
  const opts=CONTPICKS.map(o=>o.slice());
  // "as the texture says (water)", when that is what it says
  if(v==='shader'){const q=new Set(P.map(pi=>edLiqKind(brushCompiled(facesOf(pi)).cont))),q0=[...q][0];
    if(q.size===1&&q0)opts[opts.length-1][1]+=' ('+q0+')';}
  if(!CONTPICKS.some(o=>o[0]===v)){opts.unshift(['',hard?'(solid water)':stuck?'(first face see-through)':v?'translucent':'(several)']);v='';}
  const why=(edLiqWhy(P)+' '+edContWhy(P)).trim();
  return'<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px" title="'+
    'Whether the selected brushes ('+P.length+') block vis, which is what r_showtris culls by. Set on every face of each, whichever faces are picked. '+
    'Solid: a structural brush, as the main bunker\'s walls are. Detail and translucent brushes are just as solid to walk into and shoot, but hide nothing. '+
    'Takes a Recompute vis or a Compile to show (Save as .bsp does not keep it). One Undo.\n\n'+
    'Water: make the brush fill the pool from its floor to the surface, then choose water. Faces with a solid texture become common/nodraw, and the top gets the water texture in the Texture box, else '+ED_LIQ_TEX+' (put any other water texture on it afterwards). '+
    'In the game a player keeps 80% of his speed 30 units deep and a third of it 120 deep. '+
    'Slime leaves him a tenth, lava is like water, and AI see through neither. Neither hurts by itself. '+
    'Water that moves (a room that floods): Classname script_object, moved by the level script and left solid there, or it is no longer water.">Surface content '+edSel('edCont',opts,v)+'</div>'+
    (why?'<div class="co">'+esc(why)+'</div>':'');}
function edContApply(kind){
  if(!CONTPICKS.some(o=>o[0]===kind))return;
  const P=edContPrims();if(!P.length)throw new Error('select a brush first');
  const ops=[],laid=new Set(),liq=ED_LIQ[kind]||0;let moved=0,wet=0;
  for(const pi of P){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn],fs=edFaces(pr);
    if(liq){const was=edBrushText(fs);
      for(const tx of edLiqFaces(fs,liq))laid.add(tx);
      const now=edBrushText(fs);
      if(now!==was)ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:now,sel:null});
      continue;}
    // the compiler goes by the first face: a solid one is moved there (the shape is the same)
    const lead=kind==='shader'?-1:edContLead(fs);
    if(lead>0){fs.unshift(fs.splice(lead,1)[0]);moved++;}
    // the first face's other bits are kept; the solid bit only where the texture is solid
    const base=fs[0].cont&~(CONT_DETAIL|CONT_TRANS|CONT_STRUCT|CONT_LIQ|1);
    const solid=(texFor(fs[0].tex).p||[]).some(x=>CLEARS_SOLID.has(x))?0:1;
    const c=kind==='structural'?base|solid:kind==='detail'?base|solid|CONT_DETAIL:kind==='detailtrans'?base|CONT_DETAIL|CONT_TRANS:0;
    // EA's maps also say it in words on the face ("+surfaceparm detail"), which would make
    // the brush detail again on reading it back, so a brush taken out of detail loses them
    const words=kind==='structural'||kind==='shader';
    let changed=lead>0;
    for(const f of fs){
      const extra=words?f.extra.replace(/\+surfaceparm\s+detail\b/gi,'').trim():f.extra;
      if(f.cont!==c||extra!==f.extra)changed=true;
      f.cont=c;f.extra=extra;}
    if(brushCompiled(fs).cont&CONT_LIQ)wet++;
    if(!changed)continue;
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edBrushText(fs),sel:null});}
  // a water texture keeps the brush water whatever its number says
  const still=wet&&kind!=='shader'?'. Still water, by its texture: a solid texture on every face takes that off':'';
  if(!ops.length){flash('Surface content: no change'+still);edPanel();return;}
  // brushes are rewritten where they are, so the selection keeps its keys
  const keys=[...SEL],face=ED.face,only=ED.faceOnly,whole=ED.txBrush,picked=ED.faces,n=ops.length;
  edDoMany(ops,'Surface content, '+CONTPICKS.find(o=>o[0]===kind)[1]+': '+(n===1?'1 brush':n+' brushes')+
    (moved?' ('+moved+' had a solid face moved first, so their face numbers changed)':'')+
    (liq?(laid.size?' (its solid faces are now '+[...laid].join(' and ')+')':'')+'. Compile puts it in the game':still||'. Recompute vis or Compile shows it'));
  SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
  ED.face=moved?-1:face;ED.faceOnly=only&&!moved;ED.txBrush=whole;ED.faces=moved?null:picked;if(moved)ED.multi=null;edSelFaceShow();edPanel();}
// ---- Surface flags: what a shot, a footstep or a slide finds on the selected brushes ------
// A face's surface flags number in the .map is added to what its texture's surfaceparms say,
// so a number can add a flag but never take one away. The compiler gives every side of a
// brush the material of all its faces (rock when none names one), so the material goes on
// every face, and only one: two on one brush match none of the game's sounds and effects.
// The ticks are flags the game reads off the side it meets (the rest of the number is kept).
const SURF_TICKS=[[0x20,'no marks','nomarks: no bullet holes or marks on it, as EA\'s clip textures have it'],
  [2,'slick','slick: it slides underfoot, as ice'],[1,'no fall damage','nodamage: landing on it never hurts']];
const SURF_MATS=SF_NAMES.filter(x=>x[0]&SF_MATERIAL);
const SURF_STOPS=0x1|0x2000|0x10000|0x20000|0x40000|0x80000;   // solid, fence and the clips
// the faces the ticks act on: those picked with the Texture tool, else every face of each
// selected brush. [{pi, ks:[face numbers]}]
function edSurfTargets(whole){
  const M=whole?null:edMulti();
  if(M)return[...M].map(([key,set])=>({pi:+key.slice(1),ks:[...set]}));
  const P=edContPrims(),all=pi=>{const r=SC.prims[pi];return MAP.ents[r.ent].prims[r.bn].d.faces.map((_f,i)=>i);};
  if(!whole&&P.length===1&&ED.tool==='texture'&&ED.faceOnly&&edPrim())return[{pi:P[0],ks:edFacesPicked()}];
  return P.map(pi=>({pi:pi,ks:all(pi)}));}
function edSurfFaces(T){
  const out=[];
  for(const t of T){const r=SC.prims[t.pi],fs=MAP.ents[r.ent].prims[r.bn].d.faces;for(const k of t.ks)if(fs[k])out.push(fs[k]);}
  return out;}
function edSurfHtml(){
  if(typeof MAP==='undefined'||!MAP)return'';
  const P=edContPrims();if(!P.length)return'';
  const all=edSurfFaces(edSurfTargets(true)),picked=edSurfFaces(edSurfTargets(false));
  const sf=f=>((texFor(f.tex)||{}).sf|0)>>>0;
  // the material: the faces' own number, with the texture's own one named beside "as the texture says"
  const own=new Set(all.map(f=>(f.flags>>>0)&SF_MATERIAL)),texm=new Set(all.map(f=>sf(f)&SF_MATERIAL));
  const v=own.size===1?[...own][0]:-1,tm=texm.size===1?[...texm][0]:-1;
  const opts=[['0','as the texture says ('+(tm<0?'several':tm?bitNames(tm,SF_NAMES).join(' + '):'none: rock')+')']].concat(SURF_MATS.map(m=>[String(m[0]),m[1]]));
  let val=String(v);
  if(v<0||!opts.some(o=>o[0]===val)){opts.unshift(['',v<0?'(several)':bitNames(v,SF_NAMES).join(' + ')]);val='';}
  const ticks=SURF_TICKS.map(([bit,name,tip])=>{
    let tex=0,mine=0;for(const f of picked){if(sf(f)&bit)tex++;else if((f.flags>>>0)&bit)mine++;}
    const n=picked.length,full=n>0&&tex+mine===n,byTex=n>0&&tex===n;
    return'<label title="'+esc(tip+(byTex?'\n\nThe texture gives it, and a number can\'t take it away.':''))+'"><input type="checkbox" id="edSurfB'+bit+'"'+
      ' data-all="'+(full&&mine>0?1:0)+'"'+(full?' checked':'')+(byTex?' disabled':'')+(!full&&tex+mine>0?' data-ind="1"':'')+'>'+name+'</label>';}).join('');
  const who=picked.length<all.length?'the faces selected':'every face';
  // the list takes only the room beside its label, so a long name doesn't drop it below
  let h='<div class="row" style="gap:4px;flex-wrap:nowrap;align-items:center;margin-top:4px" title="'+esc(
    'What a shot, a footstep or a slide finds on the selected brushes: each face\'s surface flags number, added to what its texture\'s surfaceparms say (a number can add a flag, never take one away).\n\n'+
    'The material goes on every face of each brush, and only one: the compiler gives the whole brush the material of all its faces, and two match none of the game\'s sounds. The ticks go on '+who+'.\n\n'+
    'Change the texture first: a new texture drops the flags the old one gave (an invisible clip given another one with no material of its own, metalclip to common/weapon, keeps its material and no marks). A static prop\'s collision brush (a helmet\'s metalclip, say) keeps its flags only with another texture, as the compile replaces one that still has its paks\' textures with the paks\' own.\n\n'+
    'Compile shows it in the game. One Undo.')+'">Surface flags '+edSel('edSurfMat',opts,val).replace('style="','style="flex:1;min-width:0;')+'</div>'+
    '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:2px">'+ticks+'</div>';
  const notes=[];
  if(v>0&&tm>0&&v!==tm)notes.push('The texture says '+bitNames(tm,SF_NAMES).join(' + ')+' already: with a second material the brush matches none of the game\'s sounds. Pick "as the texture says", or a texture without a material of its own (common/weapon, say).');
  // a contents number that makes the brush stop more than its texture does: a decompiled
  // brush keeps its old texture's (a helmet's metalclip retextured still says solid playerclip)
  const extra=new Set();
  for(const pi of P){const r=SC.prims[pi];let sh=0,num=0;
    // what the textures stop, and what the faces' numbers add, every face counting (brushCompiled)
    for(const f of MAP.ents[r.ent].prims[r.bn].d.faces){sh|=texContents(texFor(f.tex)||{});num|=f.cont>>>0;}
    const add=(num&~sh&SURF_STOPS)>>>0;
    if(add&&contStops(sh|add).join()!==contStops(sh).join())for(const nm of bitNames(add,CF_NAMES))extra.add(nm);}
  if(extra.size)notes.push('The contents number adds '+[...extra].join(' ')+' to what the texture says (an old texture\'s, as a decompiled map has them): a new texture or Surface content "as the texture says" takes it off, then "detail translucent" keeps the brush out of vis as EA\'s clips are.');
  const lines=new Set(P.map(pi=>{const r=SC.prims[pi];return brushGameLine(MAP.ents[r.ent].prims[r.bn].d.faces);}));
  notes.push('In the game: '+(lines.size===1?[...lines][0]:'the selected brushes differ (each one\'s More info says)')+'.');
  return h+notes.map(t=>'<div class="co">'+esc(t)+'</div>').join('');}
// fn(the face's number) -> the new number, on every face of each brush (whole) or on the faces the ticks act on
function edSurfApply(whole,fn,what){
  const T=edSurfTargets(whole);if(!T.length)throw new Error('select a brush first');
  const ops=[];
  for(const t of T){const r=SC.prims[t.pi],pr=MAP.ents[r.ent].prims[r.bn],fs=edFaces(pr);
    for(const k of t.ks)if(fs[k])fs[k].flags=fn(fs[k].flags>>>0)>>>0;
    const was=D.srcText.slice(pr.ts,pr.te),ins=edBrushText(fs);
    if(ins!==was)ops.push({at:pr.ts,del:was,ins:ins,sel:null});}
  if(!ops.length){flash('Surface flags: no change');edPanel();return;}
  // brushes are rewritten where they are, so the selection and the faces picked stay
  const keys=[...SEL],face=ED.face,only=ED.faceOnly,wb=ED.txBrush,picked=ED.faces,M=ED.multi,n=ops.length;
  edDoMany(ops,'Surface flags, '+what+': '+(n===1?'1 brush':n+' brushes')+'. Compile shows it in the game');
  SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
  ED.face=face;ED.faceOnly=only;ED.txBrush=wb;ED.faces=picked;ED.multi=M;edSelFaceShow();edPanel();}
function edSurfMat(bit){
  bit=(bit>>>0)&SF_MATERIAL;
  edSurfApply(true,v=>(v&~SF_MATERIAL)|bit,bit?bitNames(bit,SF_NAMES).join(' + '):'material as the texture says');}
function edSurfTick(bit,on){
  const t=SURF_TICKS.find(x=>x[0]===bit);if(!t)return;
  edSurfApply(false,v=>on?(v|bit):(v&~bit),(on?'':'took off ')+t[1]);}
// the faces selected on one brush, when there is more than one: picking one selects it alone
function edFacePickHtml(){
  if(typeof MAP==='undefined'||!MAP)return'';
  const M=edMulti();
  if(M){const n=[...M.values()].reduce((a,s)=>a+s.size,0);
    return'<div class="row co" style="margin-top:4px">Faces: '+n+' selected on '+M.size+(M.size===1?' brush':' brushes')+'</div>';}
  if(SEL.size!==1)return'';
  const pr=edPrim();if(!pr)return'';
  const ks=edFacesPicked();if(ks.length<2)return'';
  const opts=[['',ks.length+' faces selected']].concat(ks.map(k=>[String(k),'face '+k+' - '+esc(pr.d.faces[k].tex)]));
  // long texture names would make the list as wide as the panel and drop it below its label,
  // so it takes only the room left beside it
  return'<div class="row" style="gap:4px;flex-wrap:nowrap;align-items:center;margin-top:4px" title="The faces selected on this brush. Pick one to select it alone (with the Texture tool).">Faces '+
    edSel('edFacePick',opts,'').replace('style="','style="flex:1;min-width:0;')+'</div>';}
// how far Modify has moved a brush entity from where the text has it (the world: not at all)
function edEntDelta(ei){
  if(!(ei>0))return[0,0,0];
  const m=MOD.ents.find(x=>x.ei===ei&&!x.del);
  if(!brRow(m)||modKv(m,'origin')==null)return[0,0,0];
  return brDelta(m);}
// a brush's or patch's text moved by d, as brBlock moves a brush entity's brushes when it is saved
function edMoveText(txt,d){
  if(!(d[0]||d[1]||d[2]))return txt;
  let kind='';
  return txt.split('\n').map(ln=>{const s=ln.trim();
    if(/^(patchdef2|patchdef3)$/i.test(s)){kind='patch';return ln;}
    if(/^brushdef$/i.test(s)){kind='bp';return ln;}
    if(kind==='patch'&&/^\(\s*\(/.test(s))return brMovePatchRow(ln,d);
    if(s[0]==='('&&kind!=='patch'){const f=brMoveFace(ln,d);if(f==null)throw new Error('a brush line it can\'t read: '+s.slice(0,50));return f;}
    return ln;}).join('\n');}
const edIsOriginBrush=pr=>!!pr&&pr.kind===0&&!!pr.d&&!!pr.d.faces&&pr.d.faces.some(f=>/(^|\/)origin$/i.test(f.tex));
// ---- Back into the world: a brush entity's brushes made the world's again ---------------------
// Classname worldspawn, or Move into the world with every brush of an entity selected (a crate
// turned back into plain brushes, say). Each brush and patch is written into the world's block
// where it is seen (as far as Modify has moved the entity), and the entity, left with none, is
// deleted as Modify's Delete deletes one: it keeps its number (and its block, hidden) until the
// map is saved, so no other entity is renumbered. Undo puts it all back (its DEL tag in Modify
// brings the entity back but leaves the copies in the world). Its keys go with it, and so does
// an origin brush (the compiler takes none in the world). rest: brushes
// of other entities selected too, moved as Move into moves them. One Undo.
function edEntsToWorld(whole,rest){
  {const t=whole.find(ei=>TURN.has(ei));if(t!=null)throw new Error(edTurnSay(t));}
  rest=rest||[];
  const W=MAP.ents[0],end=W?D.srcText.lastIndexOf('}',W.te-1):-1;
  if(!W||end<W.ts)throw new Error('the world\'s block can\'t be found in the text');
  const nl=String.fromCharCode(10),nb0=W.prims.length,ops=[];
  let ins='',n=0,org=0,solid=0;
  const put=(pr,from,d)=>{
    ins+='// '+(pr.kind===1?'patch':'brush')+' '+(nb0+n)+' (Map Editor: from '+(from?'entity '+from:'the world')+')'+nl+edMoveText(D.srcText.slice(pr.ts,pr.te),d)+nl;n++;
    // a brush entity's brushes block no vis, the world's solid ones do
    const f0=pr.kind===0&&pr.d&&pr.d.faces&&pr.d.faces[0];
    if(f0){const k=edContKind(f0.cont);if(k==='structural'||(k==='shader'&&!edContShader(f0.tex).length))solid++;}};
  for(const x of rest){ops.push({at:x.pr.ts,del:D.srcText.slice(x.pr.ts,x.pr.te),ins:'',sel:null});put(x.pr,x.ei,edEntDelta(x.ei));}
  for(const ei of whole){const e=MAP.ents[ei],d=edEntDelta(ei);
    for(const pr of e.prims){if(!pr)continue;if(edIsOriginBrush(pr)){org++;continue;}put(pr,ei,d);}}
  if(!n)throw new Error('there are no brushes to put in the world (an origin brush stays with its entity)');
  ops.push({at:end,del:'',ins:ins,sel:null});
  const names=whole.map(ei=>entKvlNow(ei).targetname).filter(Boolean);
  const what=whole.map(ei=>ei+' ('+edClsOf(ei)+')').join(', ');
  const them=n===1?'it':'them';
  edDoMany(ops,(n===1?'1 brush':n+' brushes')+' of '+(whole.length===1?'entity ':'entities ')+what+' now in the world, and the '+(whole.length===1?'entity is':'entities are')+' deleted'+
    (names.length?' (with its keys: $'+names.join(', $')+' is gone from the map)':' (with its keys)')+
    (org?'; its origin brush goes with it (the compiler takes none in the world)':'')+
    (solid?'. In the world '+(n===1?'it is solid and blocks':'they are solid and block')+' vis: set Surface content to detail to have '+them+' block none, as in the entity':'')+
    '. Undo (Alt+Z) puts it back');
  for(const ei of whole)modRowFor(ei).del=true;
  modChanged(true);
  SEL.clear();lastHit=null;
  for(let k=0;k<n;k++){const pi=SC.prims.findIndex(p=>p.ent===0&&p.bn===nb0+k);if(pi>=0)SEL.add('p'+pi);}
  selectionChanged();lineDirty=true;requestDraw();}
// ---- Entity: the selected brushes moved into one entity -----------------------------------
// MOHRadiant's "move into entity": the brushes (and patches) selected go into the entity
// picked in the list (one of theirs, or the world), out of the ones they are in now. A
// door's origin brush made apart (a copy of another door's) joins its door so; one taken
// out of a door goes back to the world. Every brush of an entity given to the world takes
// the entity away (edEntsToWorld); no other entity is left without brushes, and terrain
// stays in the world.
function edJoinPrims(){
  const out=[];for(const pi of selectedPrims())if(SC.prims[pi])out.push(pi);
  for(const ei of selectedEnts())for(const pi of primsOfEnt(ei))if(!out.includes(pi))out.push(pi);
  return out;}
function edJoinHtml(){
  if(typeof MAP==='undefined'||!MAP)return'';
  const P=edJoinPrims();if(!P.length)return'';
  const ents=[];for(const pi of P){const ei=SC.prims[pi].ent;if(!ents.includes(ei))ents.push(ei);}
  // the world's brushes alone: nothing to move them into, but New (or Classname) makes them an entity
  if(ents.length<2&&ents[0]===0)return'<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px">Entity the world '+
    '<button class="sm" id="bEdNewEnt" title="Make the selected brushes and patches a new script_object entity (an entity number of its own). Classname above makes other classes. One Undo.">New</button></div>'+
    '<div class="co">A func_crate, a door, a trigger...: type its class in Classname above and press Enter (or Browse...).</div>';
  const worldIn=ents.includes(0);
  if(!worldIn)ents.push(0);
  // An entity whose every brush is selected can't give them all away (a group can), so when there is
  // one such entity the others go into it: an origin brush's own entity, picked after the brushes it
  // should turn. Otherwise the first of them (the one selected first), as a door built from a brush
  // then its origin. A pick made in the list is kept while the same brushes stay selected.
  const cnt=new Map();for(const pi of P){const ei=SC.prims[pi].ent;cnt.set(ei,(cnt.get(ei)||0)+1);}
  const full=ents.filter(ei=>ei>0&&!/^(detail|func_group)$/i.test(edClsOf(ei))&&cnt.get(ei)>=MAP.ents[ei].prims.filter(Boolean).length);
  const key=P.slice().sort((a,b)=>a-b).join(',');
  let def=full.length===1?full[0]:ents.find(ei=>ei>0)||0;
  // one entity's every brush alone: the only place they can go is back into the world
  const alone=!worldIn&&ents.length===2&&full.length===1;
  if(alone)def=0;
  if(ED.joinPick&&ED.joinPick.k===key&&ents.includes(ED.joinPick.t))def=ED.joinPick.t;
  ED.joinKey=key;
  // (with the targetname, so two script_objects can be told apart)
  const opts=ents.map(ei=>[String(ei),ei===0?'the world':ei+' '+esc(entName(ei))]);
  return'<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px">Entity '+edSel('edJoinT',opts,String(def))+
    '<button class="sm" id="bEdJoin" title="Move the selected brushes and patches into this entity (out of the ones they are in now), as MOHRadiant\'s move into entity: a door\'s origin brush joins its door so, and the world takes brushes back out of an entity. With every brush of an entity selected, the world takes them all and the entity is deleted (its keys with it), as Classname worldspawn does. One Undo.&#10;&#10;Select the brushes of both entities (a door and an origin brush, say) to have both in the list.">Move into</button>'+
    '<button class="sm" id="bEdNewEnt" title="Make the selected brushes and patches a new script_object entity of their own (an entity number of its own, out of the ones they are in now), so a copied origin brush can turn or move a different model than the entity it was copied from. Its targetname is set in the entity\'s own row below. One Undo.">New</button></div>'+
    (alone?'<div class="co">the world, then Move into (or Classname worldspawn): its brushes go back into the world and the entity is deleted.</div>':'');}
function edJoin(ti){
  if(!(ti>=0)||!MAP.ents[ti])throw new Error('pick the entity to move them into');
  const P=edJoinPrims().filter(pi=>SC.prims[pi].ent!==ti);
  if(!P.length){flash('They are all in that entity already');return;}
  const items=P.map(pi=>{const r=SC.prims[pi];return{ei:r.ent,pr:MAP.ents[r.ent].prims[r.bn]};}).filter(x=>x.pr);
  if(ti>0&&items.some(x=>x.pr.kind===2))throw new Error('terrain stays in the world: leave the terrain block out of the selection');
  const took=new Map();for(const x of items)took.set(x.ei,(took.get(x.ei)||0)+1);
  // a "detail" or func_group entity only groups brushes, so all of them may leave it: the
  // compiler throws the empty group away. Any other entity needs a brush to stay one
  const group=ei=>/^(detail|func_group)$/i.test(edClsOf(ei));
  let emptied=0;const whole=[];
  for(const[ei,n]of took)if(ei>0&&n>=MAP.ents[ei].prims.filter(Boolean).length){
    if(group(ei)){emptied++;continue;}
    if(ti===0){whole.push(ei);continue;}            // the world takes it all: the entity goes
    throw new Error('entity '+ei+' ('+entName(ei)+') would have no brushes left: to move the others into it, pick '+ei+' in the list beside Move into (or leave one of its brushes out)');}
  if(whole.length)return edEntsToWorld(whole,items.filter(x=>!whole.includes(x.ei)));
  const e=MAP.ents[ti],end=D.srcText.lastIndexOf('}',e.te-1);
  if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
  const ops=items.map(x=>({at:x.pr.ts,del:D.srcText.slice(x.pr.ts,x.pr.te),ins:'',sel:null}));
  // (where they are seen: the text of an entity Modify has moved is moved too)
  const dt=edEntDelta(ti);
  let ins='';items.forEach((x,k)=>{ins+='// '+(x.pr.kind===1?'patch':x.pr.kind===2?'terrain':'brush')+' '+(e.prims.length+k)+' (Map Editor: from '+(x.ei?'entity '+x.ei:'the world')+')\n'+edMoveText(D.srcText.slice(x.pr.ts,x.pr.te),vsub(edEntDelta(x.ei),dt))+'\n';});
  ops.push({at:end,del:'',ins:ins,sel:null});
  // (an origin brush among them: the entity's origin key, if it has one, goes to its middle)
  const obi=ti>0?P.find(pi=>SC.prims[pi].origin):undefined;
  // (its bounds are where it is drawn, a Modify move already in them, brPose: the text it gets
  // in the entity is that less the entity's own move)
  if(obi!=null){const r=SC.prims[obi];
    const kop=edOriginKeyOp(ti,[0,1,2].map(k=>(r.mins[k]+r.maxs[k])/2-dt[k]));if(kop)ops.push(kop);}
  const nb0=e.prims.length,origin=items.some(x=>x.pr.kind===0&&x.pr.d&&x.pr.d.faces&&x.pr.d.faces.some(f=>/(^|\/)origin$/i.test(f.tex)));
  // (entities aren't added or taken away, so the target keeps its number)
  edDoMany(ops,(items.length===1?'1 brush':items.length+' brushes')+' moved into '+(ti?'entity '+ti+' ('+(e.kvl.classname||e.cls)+')':'the world')+
    (ti&&origin?': it now turns or moves about that origin brush':'')+
    (emptied?' (the group left empty is dropped when compiled)':''));
  // selected after: the whole entity, or in the world the brushes moved
  SEL.clear();lastHit=null;
  if(ti>0)for(const pi of primsOfEnt(ti))SEL.add(edKeyOfPrim(pi));
  else for(let k=0;k<items.length;k++){const pi=SC.prims.findIndex(p=>p.ent===0&&p.bn===nb0+k);if(pi>=0)SEL.add('p'+pi);}
  selectionChanged();lineDirty=true;requestDraw();}
// ---- a brush entity's origin: the point the game turns it about ---------------------------
// EA's maps give every brush entity an "origin" key: the middle of its origin brush when it
// has one, else the middle of its brushes. With none the game's origin is the world's 0 0 0,
// and the compiler leaves the brushes where they are, so a turn swings the whole entity round
// that point: a crate 2000 units away, wiggled 5 degrees by a bullet, jumps about 175 units.
// The origin a new entity of these brushes gets (SC.prims indices), or null when none of them
// has a size. Their bounds are where they are drawn: a brush entity Modify has moved is posed
// there (brPose moves SC.prims' bounds with it), which is where their text is written out. A
// rotating door (needBrush) gets one only from an origin brush: its middle isn't its hinge, and
// with no key its warning over Class specs still asks for the brush
function edOriginFor(P,needBrush){
  const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];let ob=null;
  for(const pi of P){const r=SC.prims[pi];if(!r||!isFinite(r.mins[0]))continue;
    let a=r.mins,b=r.maxs;
    if(TURN.has(r.ent)){const w=edTextBox(pi),t=brOffset(r.ent)||[0,0,0];if(!w)continue;a=vadd(w.mn,t);b=vadd(w.mx,t);}
    if(r.origin){ob=[0,1,2].map(k=>(a[k]+b[k])/2);continue;}
    for(let k=0;k<3;k++){if(a[k]<mn[k])mn[k]=a[k];if(b[k]>mx[k])mx[k]=b[k];}}
  if(needBrush&&!ob)return null;
  const o=ob||(isFinite(mn[0])?[0,1,2].map(k=>(mn[k]+mx[k])/2):null);
  return o?o.map(v=>+fmt(v)):null;}
// An origin brush joining an entity that has an "origin" key: the key becomes the brush's
// middle, the point the compiler takes over the key, so the file and the page agree on where
// it turns (a script_object made with New, then given a hinge). The change, or null
function edOriginKeyOp(ei,mid){
  const e=MAP.ents[ei];if(!(ei>0)||!e||!mid)return null;
  const first=e.prims.filter(Boolean).reduce((a,pr)=>Math.min(a,pr.ts),e.te);
  const m=/"origin"\s+"([^"]*)"/i.exec(D.srcText.slice(e.ts,first));if(!m)return null;
  const v='"origin" "'+mid.map(x=>fmt(x)).join(' ')+'"';
  return m[0]===v?null:{at:e.ts+m.index,del:m[0],ins:v,sel:null};}
// the classes the game turns about their origin, and how
const ED_ORIGIN_TURNS={func_crate:'a bullet wiggles it',func_barrel:'a bullet wiggles it',
  script_object:'a script turns it',func_rotatingdoor:'it swings open'};
// a brush entity of those with no "origin" key and no origin brush: the game turns it about 0 0 0
function edNoOrigin(ei){
  const e=MAP.ents[ei];
  if(!(ei>0)||!e||e.scr||e.kvl.origin!=null||!e.prims.some(Boolean)||!ED_ORIGIN_TURNS[String(edClsOf(ei)).toLowerCase()])return false;
  const inf=SC.entInfo&&SC.entInfo[ei];if(inf&&inf.originBrush)return false;
  return !MOD.ents.some(m=>m.ei===ei&&m.del);}
// every entity of those classes in the map that edNoOrigin finds (Select all), or only those of
// the classes listed (Every crate and barrel)
function edNoOriginEvery(only){
  const L=[];for(let ei=1;ei<MAP.ents.length;ei++){if(!MAP.ents[ei]||!edNoOrigin(ei))continue;
    const c=String(edClsOf(ei)).toLowerCase();if(!only||only.includes(c))L.push(ei);}
  return L;}
function edNoOriginAll(){return edNoOriginEvery(['func_crate','func_barrel']);}
// the selected brush entities with no origin: L all of them, fix those Origin at its middle
// takes (a rotating door needs its hinge instead), n how many brush entities are selected
function edNoOriginSel(){
  let c=null;try{c=edClsTargets();}catch(_e){c=null;}
  if(!c||!c.ents.length)return null;
  const L=c.ents.filter(edNoOrigin);if(!L.length)return null;
  return{L:L,fix:L.filter(ei=>String(edClsOf(ei)).toLowerCase()!=='func_rotatingdoor'),n:c.ents.length};}
// ---- a brush entity turned by its "angles": the note, the two ways out of it, and the guard -----
// a brush's faces where it is drawn: turned with its entity, for what takes over its shape or place
// (Cut intersects' cutter, Match dimensions, Resize landing on it)
function edFacesDrawn(pi){
  const r=SC.prims[pi],fs=edFaces(edPrOfPi(pi));if(!TURN.has(r.ent))return fs;
  const X=doorXf(r.ent);for(const f of fs)f.p=[0,3,6].flatMap(i=>xfP(X,f.p.slice(i,i+3)));
  return fs;}
// a drawn point of an entity's brush as its text has it, before the turn
function edTextPt(ei,p){
  const X=TURN.has(ei)?doorXf(ei):null;if(!X)return p;
  const d=vsub(vsub(p,X.t),X.o),R=X.R;return[0,1,2].map(k=>X.o[k]+R[k]*d[0]+R[3+k]*d[1]+R[6+k]*d[2]);}
const edTurnA=ei=>(TURN.get(ei)||[]).map(fmt).join(' ');
function edTurnSay(ei){return entName(ei)+' is turned by its "angles" ('+edTurnA(ei)+'). Over Class specs, "Take the angles away" if its brushes are turned already, else "Put the turn into its brushes"';}
// the first turned entity with a brush selected, or -1
function edTurnedSel(){if(TURN.size)for(const pi of edJoinPrims()){const r=SC.prims[pi];if(r&&TURN.has(r.ent))return r.ent;}return -1;}
// Move, Resize, Clip or Slide pressed on one (or on a selection with one in it): it is selected, so the
// buttons are there, and the tool stops
function edTurnStop(x,y){
  if(!TURN.size)return;
  const h=edHit(x,y),q=edPrimOfHit(h);let ei=-1;
  if(q&&TURN.has(q.ei)){ei=q.ei;const k=edKeyOfPrim(q.pi);if(k&&!SEL.has(k))edSelectHit(h);}
  else if((q&&SEL.has(edKeyOfPrim(q.pi)))||(ED.tool==='clip'&&ED.sel))ei=edTurnedSel();
  if(ei>=0)throw new Error(edTurnSay(ei));}
// the points in a brush's or patch's text, as numbers (a patch's s and t aren't among them)
function edTextPts(t){
  const out=[];
  for(const ln of String(t||'').split('\n')){const s=ln.trim();if(s[0]!=='(')continue;
    const row=/^\(\s*\(/.test(s),g=s.match(/\(\s*-?[\d.][^()]*\)/g)||[];
    for(const p of row?g:g.slice(0,3)){const v=p.slice(1,-1).trim().split(/\s+/).map(Number);if(v.length>=3)out.push(v[0],v[1],v[2]);}}
  return out;}
// A change to the text that would reshape, move, add or take elsewhere a brush of a turned entity is
// refused; textures, contents, keys and deleting are fine.
function edTurnGuard(ops){
  if(!TURN.size||ED.turning)return;
  let left=-1;
  const at=op=>{for(const ei of TURN.keys()){const e=MAP.ents[ei];if(op.at>=e.ts&&op.at<e.te)return ei;}return -1;};
  for(const op of ops){const ei=at(op);if(ei<0)continue;
    const a=edTextPts(op.del),b=edTextPts(op.ins);
    if(!b.length){if(a.length)left=ei;continue;}
    if(a.length!==b.length||a.some((v,i)=>!(Math.abs(v-b[i])<0.002)))throw new Error(edTurnSay(ei));}
  if(left>=0&&ops.some(op=>at(op)<0&&edTextPts(op.ins).length))throw new Error(edTurnSay(left));}
// a brush's or patch's bounds by its text
function edTextBox(pi){
  const r=SC.prims[pi],pr=r&&MAP.ents[r.ent].prims[r.bn];if(!pr)return null;
  try{if(pr.kind===0)return edBounds(edFaces(pr));
    const P=edPatchData(pr).pts,mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<P.length;i+=5)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P[i+k]);mx[k]=Math.max(mx[k],P[i+k]);}
    return{mn:mn,mx:mx};}catch(_e){return null;}}
function edTurnEnts(){const c=TURN.size?edClsTargets():null;return c?c.ents.filter(ei=>TURN.has(ei)):[];}
function edTurnHtml(){
  let L=[];try{L=edTurnEnts();}catch(_e){}
  if(!L.length)return'';
  const one=L.length===1,none=L.filter(ei=>ENTS[ei].box.none).length;
  return'<div class="co" style="margin-top:6px;color:var(--warn)">\u26a0 '+(one?'Its "angles" ('+esc(edTurnA(L[0]))+') turn it':'"angles" turn '+L.length+' of the entities selected, each')+
    ' about its origin when the level loads, on top of the way its brushes lie. It is drawn as the game will have it.'+
    (none?' With no "origin" that is about the world\'s 0 0 0.':'')+'</div><div class="row" style="gap:4px;margin-top:2px;flex-wrap:wrap">'+
    edBtn('bEdTurnIn','Put the turn into '+(one?'its':'their')+' brushes',esc('Keep it as it is drawn now: the brushes themselves are turned and the "angles" key goes, so that they can be moved and reshaped. (A script that reads or adds to its angles then finds 0 0 0.) One Undo.'))+
    edBtn('bEdTurnOff','Take the angles away',esc('Keep the brushes as the map has them: the "angles" key goes and the turn with it. The one to use when the brushes have been turned already and the key turns them once more. Modify\'s Undo (Alt+Z) puts it back.'))+'</div>';}
// the change that takes a key out of an entity's block, its whole line, or null when it isn't there
function edKeyOutOp(ei,name){
  const e=MAP.ents[ei],first=e.prims.filter(Boolean).reduce((a,pr)=>Math.min(a,pr.ts),e.te),b=D.srcText.indexOf('{',e.ts);
  if(b<0||b>first)throw new Error('entity '+ei+'\'s block can\'t be found in the text');
  const m=new RegExp('"'+name+'"[ \\t]+"[^"\\r\\n]*"','i').exec(D.srcText.slice(b+1,first));if(!m)return null;
  const at=b+1+m.index,cut=D.srcText.slice(at-2,at)==='\r\n'?2:D.srcText[at-1]==='\n'?1:0;
  return{at:at-cut,del:D.srcText.slice(at-cut,at+m[0].length),ins:'',sel:null};}
function edTurnIn(){
  const L=edTurnEnts();if(!L.length)throw new Error('select a brush entity its "angles" turn first');
  const ops=[],K=edSelKeep(),was=L.map(edTurnA);
  for(const ei of L){const G=m3ang(TURN.get(ei)),C=turnPivot(ei);
    if(ENTS[ei].box.none&&brOffset(ei))throw new Error(entName(ei)+' has no "origin" and Modify has moved it: save the map first, or give it an origin');
    for(const pr of MAP.ents[ei].prims){if(!pr)continue;if(pr.kind===2)throw new Error('a terrain block doesn\'t turn');
      ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edRotText(pr,G,C).text,sel:null});}
    const k=edKeyOutOp(ei,'angles');if(k)ops.push(k);}
  ED.turning=true;
  try{edDoMany(ops,L.length===1?entName(L[0])+' looks the same: the turn ('+was[0]+') is in its brushes now, and its "angles" key is gone. Undo (Alt+Z) puts both back':
    L.length+' entities look the same: their turns are in their brushes now, and their "angles" keys are gone. Undo (Alt+Z) puts them back');}
  finally{ED.turning=false;}
  // the key goes from their Modify rows too, or saving would write it back
  let ch=false;const no=x=>x[0].toLowerCase()!=='angles';
  for(const m of MOD.ents)if(L.includes(m.ei)){m.kv=m.kv.filter(no);if(m.orig)m.orig=m.orig.filter(no);ch=true;}
  if(ch)modChanged(true);
  edSelBack(K);}
function edTurnOff(){
  const L=edTurnEnts();if(!L.length)throw new Error('select a brush entity its "angles" turn first');
  const rows=L.map(modRowFor);modHist();
  for(const m of rows)m.kv=m.kv.filter(x=>x[0].toLowerCase()!=='angles');
  modChanged(true);lineDirty=true;
  flash((L.length===1?entName(L[0])+' has':L.length+' entities have')+' no "angles" now: the brushes stand as the map has them. Compile to see it in the game');
  edPanel();}
// the warning over Class specs, for one entity selected or many (after Select all), with the
// buttons that give them an origin, select every entity in the map with the warning, or give
// every crate and barrel one
function edNoOriginHtml(){
  const S=edNoOriginSel();if(!S)return'';
  const doors=S.L.length-S.fix.length,every=edNoOriginEvery(),all=edNoOriginAll();
  let h='<div class="co" style="margin-top:6px;color:var(--warn)">\u26a0 ';
  if(S.L.length===1&&S.n===1){const cls=String(edClsOf(S.L[0])).toLowerCase();
    h+='No "origin": in the game '+ED_ORIGIN_TURNS[cls]+' about the world\'s 0 0 0, not about '+(doors?'its hinge, so it sweeps across the map. Move an origin brush (common/origin) into it at the hinge, or type the hinge point in its hinge origin below.':'itself, so it swings far across the map.');}
  else h+='No "origin" on '+S.L.length+' of the '+S.n+' selected: in the game each turns about the world\'s 0 0 0 (a bullet wiggles a crate or barrel, a script turns a script_object, a door swings open), not about itself, so it swings far across the map.'+
    (doors?' '+(doors===1?'The rotating door':doors+' rotating doors')+' among them need'+(doors===1?'s':'')+' a hinge: an origin brush there, or the hinge point typed in its own Class specs.':'');
  h+='</div><div class="row" style="gap:4px;margin-top:2px;flex-wrap:wrap">';
  if(S.fix.length)h+=edBtn('bEdOrg',S.fix.length===1?'Origin at its middle':'Origin at their middles ('+S.fix.length+')',
    esc('Give '+(S.fix.length===1?entName(S.fix[0])+' an "origin" key at the middle of its brushes':'each of these '+S.fix.length+' an "origin" key at the middle of its brushes')+', as the map\'s own crates have (one change: Undo puts it back). Compile to see it in the game.'));
  h+=edBtn('bEdOrgSel','Select all ('+every.length+')',esc('Select every entity in the map with this warning: each func_crate, func_barrel, script_object and func_rotatingdoor that has no "origin" key and no origin brush ('+every.length+'). Origin at their middles then gives them one.'));
  h+='</div>';
  if(all.some(ei=>!S.fix.includes(ei)))h+='<div class="row" style="gap:4px;margin-top:2px">'+
    edBtn('bEdOrgAll','Every crate and barrel ('+all.length+')',esc('Give every func_crate and func_barrel in the map that has no "origin" key (and no origin brush) one at the middle of its brushes, in one change (Undo puts them all back). Compile to see it in the game.'))+'</div>';
  return h;}
// Select all: every entity in the map with the warning, all of its brushes
function edSelectNoOrigin(){
  const L=edNoOriginEvery();
  SEL.clear();lastHit=null;
  for(const ei of L)for(const pi of primsOfEnt(ei)){const k=edKeyOfPrim(pi);if(k)SEL.add(k);}
  selectionChanged();lineDirty=true;requestDraw();
  flash(L.length?L.length+(L.length===1?' entity':' entities')+' with no "origin" selected: Origin at their middles gives them one':'No entity in the map is missing its origin');}
// The selection, kept over a change to the text that adds and takes away no brush (an entity's
// keys), which edRebuild clears: the same selection keys, and the brush Exact values shows
function edSelKeep(){return{k:[...SEL],s:ED.sel?{ei:ED.sel.ei,bn:ED.sel.bn}:null};}
function edSelBack(K){
  SEL.clear();for(const k of K.k)SEL.add(k);
  if(K.s&&MAP.ents[K.s.ei]&&MAP.ents[K.s.ei].prims[K.s.bn])ED.sel=K.s;
  selectionChanged();lineDirty=true;requestDraw();}
// those entities' "origin" keys written into the text, each just inside its block's {
function edGiveOrigin(L){
  L=L.filter(edNoOrigin);
  if(!L.length){flash('They all have an origin already');return;}
  const ops=[];
  for(const ei of L){const e=MAP.ents[ei],first=Math.min(...e.prims.filter(Boolean).map(pr=>pr.ts));
    const b=D.srcText.indexOf('{',e.ts);
    if(b<0||b>first)throw new Error('entity '+ei+'\'s block can\'t be found in the text');
    // the middle Modify already uses for it (its anchor), so a row that has moved it keeps its place
    const o=brOk(ei)?brInfo(ei).anchor:edOriginFor(primsOfEnt(ei));if(!o)continue;
    ops.push({at:b+1,del:'',ins:'\n"origin" "'+o.map(fmt).join(' ')+'"',sel:null});}
  if(!ops.length){flash('No brushes to find a middle for');return;}
  const K=edSelKeep();
  edDoMany(ops,(ops.length===1?entName(L[0])+' has':ops.length+' entities have')+' an "origin" at the middle of '+(ops.length===1?'its':'their')+' brushes now: compile to see it in the game');
  edSelBack(K);}
// ---- Class specs' origin row: the point the game turns the entity about ----------------------
// The "origin" key of a crate, barrel, script_object or rotating door, typed as x y z where it is
// drawn now. The compiler builds the entity's model round that point (AdjustBrushesForOrigin),
// so only the point it turns about moves: its brushes stay where they are. An origin brush sets
// the point itself (its middle, over any key), so with one the row only shows it.
const ED_ORIGIN_NAMES={func_crate:'wiggle origin',func_barrel:'wiggle origin',script_object:'turn origin',func_rotatingdoor:'hinge origin'};
const ED_ORIGIN_HELP={
  wiggle:'The point a bullet wiggles it about. A shot tilts it a few degrees back and forth for a moment (less the taller it is: about 2.5\u00b0 for a crate 32 high), turning about this point, so each part moves by its distance from the point times the tilt.\n'+
    '\u2022 At its middle (as the map\'s own crates have it): it wobbles in place\n\u2022 Lower, at its base: it rocks on the floor\n'+
    '\u2022 Higher: its bottom swings sideways more, like something hung from the point (it doesn\'t hop: above it, a tilt moves it sideways)\n'+
    '\u2022 To one side: it bobs up and down (2.5\u00b0 lifts or drops a point 64 units away by about 3 units)\n\u2022 Far off (0 0 0, with no key): it swings across the map',
  script_object:'The point its script turns it about: its rotate commands (rotateX, rotateYdownto...) and its angles turn it about here, and moveto or jumpto puts this point on the spot named.',
  func_rotatingdoor:'The hinge: the door swings its openangle about the upright line through this point. At its middle it would spin in place like a revolving door, half of it swinging each way: put it on the hinge edge. An origin brush (common/origin) there does the same, and wins over the key.'};
function edOriginRow(ei){
  const cls=String(edClsOf(ei)).toLowerCase(),name=ED_ORIGIN_NAMES[cls];if(!name)return'';
  const e=MAP.ents[ei],inf=SC.entInfo&&SC.entInfo[ei],ob=!!(inf&&inf.originBrush),door=cls==='func_rotatingdoor';
  const d=edEntDelta(ei),key=parseVec(e.kvl.origin,3);
  let v='',how;
  if(ob){const o=edOriginFor(primsOfEnt(ei),true);v=o?o.map(fmt).join(' '):'';
    how='Set by its origin brush: the compiler puts the origin at that brush\'s middle (and leaves any key aside). Move or resize the origin brush to move it.';}
  else if(key){v=key.map((x,k)=>fmt(x+d[k])).join(' ');how='Its "origin" key (where it is drawn now).';}
  else if(door)how='No key yet, so the game swings it about 0 0 0: type the hinge point (x y z) and Enter.';
  else{const o=edOriginFor(primsOfEnt(ei));v=o?o.map(fmt).join(' '):'';
    how='No key yet, so the game turns it about 0 0 0. This is the middle of its brushes: Enter gives it this one, or type another.';}
  const help=ED_ORIGIN_HELP[cls==='func_crate'||cls==='func_barrel'?'wiggle':cls];
  const tip=how+'\n\n'+help+'\n\nOnly the point moves: its brushes stay where they are. Compile to see it in the game.'+(ob?'':'\n\nEnter sets it; empty takes the key away (Undo puts it back)');
  return'<div class="row" style="gap:4px;align-items:center;margin-top:4px"><span style="width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(name+': x y z\n\n'+tip)+'">'+
    (key&&!ob?'<b>'+name+'</b>':name)+'</span><input type="text" data-orgset="1" value="'+esc(v)+'" placeholder="'+(door?'the hinge: x y z':'x y z')+'"'+(ob?' disabled':'')+
    ' title="'+esc(tip)+'" style="flex:1;min-width:60px;padding:1px 3px;font:inherit;font-size:11px"></div>';}
// the change that writes kv ('"origin" "x y z"', or null to take the key away) into the
// entity's block: the key replaced, put in just inside the {, or its line taken out; null when
// there is nothing to change
function edOriginTextOp(ei,kv){
  const e=MAP.ents[ei],first=e.prims.filter(Boolean).reduce((a,pr)=>Math.min(a,pr.ts),e.te);
  const b=D.srcText.indexOf('{',e.ts);
  if(b<0||b>first)throw new Error('entity '+ei+'\'s block can\'t be found in the text');
  const m=/"origin"\s+"[^"]*"/i.exec(D.srcText.slice(b+1,first));
  if(!m){if(e.kvl.origin!=null)throw new Error('entity '+ei+'\'s "origin" key can\'t be found in the text before its brushes');
    return kv?{at:b+1,del:'',ins:'\n'+kv,sel:null}:null;}
  const at=b+1+m.index;
  if(kv)return m[0]===kv?null:{at:at,del:m[0],ins:kv,sel:null};
  // the whole line goes, with the line break before it
  const cut=D.srcText.slice(at-2,at)==='\r\n'?2:D.srcText[at-1]==='\n'?1:0;
  return{at:at-cut,del:D.srcText.slice(at-cut,at+m[0].length),ins:'',sel:null};}
// the row's value typed: three numbers, where it is drawn now (a Modify row that has moved the
// entity moves the key with it when it is saved, so the text gets the number less that move)
function edOriginSet(ei,v,quiet){
  v=String(v==null?'':v).trim();
  const e=MAP.ents[ei];if(!(ei>0)||!e||e.scr)throw new Error('select a brush entity first');
  const inf=SC.entInfo&&SC.entInfo[ei];
  if(inf&&inf.originBrush)throw new Error('its origin brush sets where it turns (the compiler puts the origin at that brush\'s middle, over any key): move the origin brush instead');
  const d=edEntDelta(ei);let kv=null,a=null;
  if(v!==''){a=v.replace(/,/g,' ').split(/\s+/).map(Number);
    if(a.length!==3||!a.every(isFinite))throw new Error('the origin is three numbers: x y z');
    kv='"origin" "'+a.map((x,k)=>fmt(x-d[k])).join(' ')+'"';}
  const op=edOriginTextOp(ei,kv);
  if(!op){if(!quiet)flash(kv?entName(ei)+' turns about that point already':entName(ei)+' has no "origin" key to take away');return;}
  const K=edSelKeep();
  edDoMany([op],kv?entName(ei)+' turns about '+a.map(fmt).join(' ')+' now (its brushes stay where they are): compile to see it in the game'
    :entName(ei)+' has no "origin" key now: in the game it turns about 0 0 0 (compile to see it)');
  edSelBack(K);
  // after Enter, the field again for the next value (not when the focus left it: that set it)
  if(!quiet)try{const inp=document.querySelector('input[data-orgset]');if(inp&&!inp.disabled){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length);}}catch(_e){}}
// The only brush of a brush entity moved by o: its "origin" key goes with it, as it does when a
// whole entity is moved (edMoveOps), so the point the game turns it about stays on it. The
// change, or null (no key, more than one brush, or the world's)
function edSoleKeyOp(ei,o){
  if(!(ei>0)||isWorldlike(ei)||primsOfEnt(ei).length!==1)return null;
  const v=parseVec(MAP.ents[ei].kvl.origin,3);if(!v)return null;
  return edOriginKeyOp(ei,v.map((x,k)=>x+o[k]));}
// a brush moved by o (Move's drag, Exact values' Move), with that key when there is one (Move's
// drag of a patch does the same, with edPatchNewText)
function edMoveBrush(pr,ei,o,lock,what){
  const fs=edMoveFaces(edFaces(pr),o,lock),kop=edSoleKeyOp(ei,o);
  if(!kop){edSetFaces(fs,what);return;}
  edCheck(fs);
  const K=edSelKeep();
  edDoMany([{at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edBrushText(fs),sel:null},kop],what+' (its entity\'s "origin" key with it)');
  edSelBack(K);}
// New: the brushes selected become a new script_object entity of their own (as Classname does
// for the world's brushes), taken out of the entities they are in now. A brush copied out of one
// entity, an origin brush say, then belongs to its own entity instead of joining the first.
function edNewEnt(){
  const P=edJoinPrims();if(!P.length)throw new Error('select a brush first');
  const items=P.map(pi=>{const r=SC.prims[pi];return{ei:r.ent,pr:MAP.ents[r.ent].prims[r.bn]};}).filter(x=>x.pr);
  if(items.some(x=>x.pr.kind===2))throw new Error('terrain stays in the world: leave the terrain block out of the selection');
  const took=new Map();for(const x of items)took.set(x.ei,(took.get(x.ei)||0)+1);
  // an entity other than a group needs a brush to stay one (as Move into says)
  const group=ei=>/^(detail|func_group)$/i.test(edClsOf(ei));
  for(const[ei,n]of took)if(ei>0&&n>=MAP.ents[ei].prims.filter(Boolean).length&&!group(ei))
    throw new Error('entity '+ei+' ('+MAP.ents[ei].cls+') would have no brushes left: delete it in Modify, or leave one of its brushes out');
  const ops=items.map(x=>({at:x.pr.ts,del:D.srcText.slice(x.pr.ts,x.pr.te),ins:'',sel:null}));
  const ne=MAP.nMap;
  const nl=String.fromCharCode(10);
  const org=edOriginFor(P);
  let ins=(D.srcText.endsWith(nl)?'':nl)+'// entity '+ne+' (Map Editor: new script_object)'+nl+'{'+nl+'"classname" "script_object"'+nl+(org?'"origin" "'+org.map(fmt).join(' ')+'"'+nl:'');
  items.forEach((x,k)=>{ins+='// '+(x.pr.kind?'patch':'brush')+' '+k+' (Map Editor: from '+(x.ei?'entity '+x.ei:'the world')+')'+nl+edMoveText(D.srcText.slice(x.pr.ts,x.pr.te),edEntDelta(x.ei))+nl;});
  ins+='}'+nl;
  ops.push({at:D.srcText.length,del:'',ins:ins,sel:null,ents:1});
  if(ED.nText0==null)ED.nText0=MAP.nMap;
  edDoMany(ops,(items.length===1?'The brush is':items.length+' brushes are')+' now entity '+ne+', a new script_object: give it a targetname below, then Move into it');
  SEL.clear();lastHit=null;if(MAP.ents[ne])for(const pi of primsOfEnt(ne))SEL.add(edKeyOfPrim(pi));selectionChanged();lineDirty=true;requestDraw();}
// ---- Class specs: the selected brush entity's keys by what its class takes -----------------
// cspecGroups (the page's, from bin/data/class_specs.json): the class's own keys open, the
// ones its general parents take (ScriptSlave, Trigger, Entity...) under "more". A key typed
// here is set in the entity's Modify row (a key change: Save as .bsp keeps it); emptied, it
// goes. SH / BT mark keys Allied Assault itself doesn't have.
function edSpecEnt(){
  const c=edClsTargets();if(!c||c.prims.length||c.ents.length!==1)return -1;
  const ei=c.ents[0];return MAP.ents[ei]&&!MAP.ents[ei].scr?ei:-1;}
// its targetname, first: the name scripts and other entities call it by ($name), whatever the class
function edTnRow(ei){
  const v=cspecValues(ei).get('targetname');
  return'<div class="row" style="gap:4px;align-items:center;margin-top:4px"><span style="width:118px" title="targetname: the name the level script and other entities call it by ($name; their target key names it)">'+
    (v!=null?'<b>targetname</b>':'targetname')+'</span><input type="text" data-spec="targetname" value="'+esc(v!=null?v:'')+'" placeholder="its $name" '+
    'title="The name the level script and other entities call it by: $name in the script, and a trigger\'s or path\'s target key names it. Letters, digits and _ (no spaces).\n\nEnter sets it; empty takes it away" style="flex:1;min-width:60px;padding:1px 3px;font:inherit;font-size:11px"></div>';}
// last, under Class specs (or Exact values when there are none): Edit parameters for a brush
// entity (all its keys as text, Modify's editor) and Delete for whatever is selected
function edEntBtns(){
  const ei=edSpecEnt();if(ei<0&&!ED.sel)return'';
  if(ei<0)return'';
  return'<div class="row" style="gap:4px;margin-top:6px">'+edBtn('bEdParm','Edit parameters','Every key of '+esc(entName(ei)).replace(/"/g,'&quot;')+' as text, in Modify\'s editor (Modify\'s Undo, Alt+Z, puts it back)')+'</div>';}
// ---- func_beam: the keys of the one beam selected (the map's, or one Modify added) -----------
// A beam is drawn from its origin to its "endpoint" (or to its "target"): numsegments pieces
// of "scale" width, its colour times "alpha" added to what is behind it (so 0 0 0 isn't seen).
// A key typed here is set in the entity's Modify row, as Class specs does; emptied, it goes.
const BEAM_KEYS=[
  ['targetname','a name','The name the level script and other entities call it by ($name). Letters, digits and _ (no spaces).'],
  ['endpoint','x y z','Where the beam ends: it is drawn from its origin to here. A beam whose endpoint is its origin is a point (nothing to see).'],
  ['target','a targetname','The beam ends at the origin of the entity with this targetname (used when there is no endpoint).'],
  ['color','r g b','Its colour, each 0 to 1 (1 1 1 is white). The beam adds its colour to what is behind it: 0 0 0 shows nothing.'],
  ['alpha','0 to 1','How strong it is (the game\'s default is 1; a laser is often 0.4).'],
  ['endalpha','0 to 1','The strength at the far end (it fades from alpha to this).'],
  ['scale','width','How wide it is (the game\'s beam scale: 1 is thin, 3 a thick laser).'],
  ['numsegments','whole number','How many pieces it is cut into (the game\'s default is 4). More than 1 with a maxoffset makes it jagged, like electricity.'],
  ['minoffset','units','The least a piece\'s joint is moved sideways (the game\'s default is 0).'],
  ['maxoffset','units','The most a piece\'s joint is moved sideways (the game\'s default is 5).'],
  ['overlap','units','How much each piece overlaps the next, to fill the cracks when it is jagged (default 0).'],
  ['life','seconds','How long a PERSIST beam stays on when activated.'],
  ['delay','seconds','The time between its updates (slows its jitter).'],
  ['shader','a shader','The shader it is drawn with (the game\'s default is beamshader).'],
  ['damage','whole number','What it does to someone it hits (default 0).'],
  ['numspherebeams','whole number','Beams around a sphere at its end (sphere effect).'],
  ['radius','units','The radius of that sphere.'],
  ['angles','p y r','Which way it points when it has no endpoint or target.']
];
const BEAM_FLAGS=[[1,'START_ON','On from the start (without it the game hides the beam until a script activates it). Editor draws it either way.'],
  [2,'PERSIST','Stays on for its "life" when activated.'],[4,'WAVE','A wave moves along it.'],[8,'NOISE','It crackles.']];
const BEAM_VEC={endpoint:3,color:3,angles:3};
function edBeamOne(){
  if(typeof MAP==='undefined'||!MAP||typeof selAll!=='function')return null;
  try{if(selAll().n!==1)return null;}catch(_e){return null;}
  const rows=modSelEnts(false).filter(m=>!m.del&&modCls(m)==='func_beam');
  if(rows.length===1)return{m:rows[0]};
  if(rows.length)return null;
  for(const ei of selectedEnts())if(modTakes(ei)&&String(MAP.ents[ei].kvl.classname||'').toLowerCase()==='func_beam')return{ei:ei};
  return null;}
function edBeamHtml(){
  const o=edBeamOne();if(!o)return'';
  const val=o.m?modKvl(o.m):MAP.ents[o.ei].kvl;
  const row=k=>{const v=val[k[0]];
    return'<div class="row" style="gap:4px;align-items:center;margin-top:2px"><span style="width:96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(k[0]+': '+k[1]+'\n\n'+k[2])+'">'+(v!=null?'<b>'+esc(k[0])+'</b>':esc(k[0]))+'</span>'+
      '<input type="text" data-beam="'+k[0]+'" value="'+esc(v!=null?v:'')+'" placeholder="'+esc(k[1])+'" title="'+esc(k[1]+'\n\n'+k[2]+'\n\nEnter sets it; empty takes the key away')+'" style="flex:1;min-width:60px;padding:1px 3px;font:inherit;font-size:11px"></div>';};
  const sf=parseInt(val.spawnflags||'0',10)|0;
  let h='<details id="edBeam" open style="margin-top:6px"><summary style="cursor:pointer" title="The beam\'s keys. Each is one Modify change (Undo, Alt+Z, puts it back).">func_beam: the beam</summary>';
  h+=BEAM_KEYS.map(row).join('');
  h+='<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:4px">'+BEAM_FLAGS.map(f=>'<label title="'+esc(f[2])+'"><input type="checkbox" data-beamflag="'+f[0]+'"'+(sf&f[0]?' checked':'')+'>'+f[1]+'</label>').join('')+'</div>';
  h+='<div class="row" style="gap:4px;margin-top:4px"><button class="sm" id="bBeamEnd" title="Set the endpoint to the beam\'s origin (a point again)">Endpoint = origin</button></div>';
  h+='<div class="co" style="margin-top:4px;color:var(--warn)">In Allied Assault a saved game (an autosave, or F5) made while a func_beam exists crashes the game when it is loaded. See the compile note.</div>';
  h+='<div class="co" style="margin-top:4px">Bold: set on this beam. Enter sets a key, empty takes it away.</div></details>';
  return h;}
function edBeamSet(o,k,v){
  v=String(v==null?'':v).trim();
  if(/["\r\n]/.test(v))throw new Error('a key\'s value can\'t hold quotes or line breaks');
  const l=k.toLowerCase();
  if(l==='targetname'){v=v.replace(/^\$/,'');if(/\s/.test(v))throw new Error('a targetname can\'t hold spaces');}
  else if(v!==''&&BEAM_VEC[l]){
    const a=v.split(/\s+/).map(Number);
    if(a.length!==3||!a.every(isFinite))throw new Error('"'+k+'" is three numbers: x y z');
    if(l==='color'&&a.some(x=>x<0||x>1))throw new Error('a colour is three numbers from 0 to 1');
    v=a.join(' ');}
  else if(v!==''&&['alpha','endalpha','scale','minoffset','maxoffset','overlap','life','delay','damage','radius','numsegments','numspherebeams'].includes(l)){
    const n=Number(v);if(!isFinite(n))throw new Error('"'+k+'" is a number');
    if((l==='alpha'||l==='endalpha')&&(n<0||n>1))throw new Error('"'+k+'" is from 0 to 1');
    if(n<0)throw new Error('"'+k+'" can\'t be below 0');
    if((l==='numsegments'||l==='numspherebeams')&&(n!==Math.floor(n)||n<1))throw new Error('"'+k+'" is a whole number, 1 or more');
    v=String(n);}
  const m=o.m||modRowFor(o.ei),i=m.kv.findIndex(x=>x[0].toLowerCase()===l),cur=i>=0?m.kv[i][1]:null;
  if((cur==null&&v==='')||cur===v)return;
  modHist();
  if(v==='')m.kv.splice(i,1);else if(i>=0)m.kv[i][1]=v;else m.kv.push([k,v]);
  modChanged(true);lineDirty=true;
  flash((v===''?'"'+k+'" taken away':'"'+k+'" "'+v+'"')+' on the beam (Save as .bsp keeps it without compiling)');
  edPanel();requestDraw();}
function edBeamBind(el){
  const o=edBeamOne();if(!o)return;
  el.querySelectorAll('input[data-beam]').forEach(inp=>{
    inp.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();e.stopImmediatePropagation();edRun(()=>edBeamSet(o,inp.dataset.beam,inp.value))();});
    inp.addEventListener('change',()=>edRun(()=>edBeamSet(o,inp.dataset.beam,inp.value))());});
  el.querySelectorAll('input[data-beamflag]').forEach(cb=>{
    cb.addEventListener('change',()=>edRun(()=>{const val=o.m?modKvl(o.m):MAP.ents[o.ei].kvl;
      let sf=parseInt(val.spawnflags||'0',10)|0;const b=+cb.dataset.beamflag;sf=cb.checked?(sf|b):(sf&~b);
      edBeamSet(o,'spawnflags',String(sf));})());});
  const e=$('bBeamEnd');
  if(e)e.onclick=edRun(()=>{const val=o.m?modKvl(o.m):MAP.ents[o.ei].kvl;edBeamSet(o,'endpoint',val.origin||'0 0 0');});}
// ---- Class specs: what a key's values mean ---------------------------------------------------
// For the keys that take one of a few values, the row's tooltip lists them (and More info's
// Class specs table). Read from OpenMoHAA's game code (code/fgame: crateobject.cpp, windows.cpp,
// barrels.cpp, doors.cpp, trigger.cpp, g_utils.cpp, misc.cpp, characterstate.cpp, q_shared.c)
// and Allied Assault's own paks (models/fx/crates/debris_<n>.tik). Keyed by the game class and
// key (CrateObject.debristype), or by the key alone for every class that takes it: [what the
// value does, the values as [value, meaning] pairs or one line of names]
const CSPEC_MOD='all (any kind: the default), bullet, fast_bullet, shotgun, grenade, rocket, explosion, explodewall, landmine, aagun,\n'+
  'bash, fire, on_fire, flashbang, crush, crush_every_frame, falling, vehicle, impact, thrownobject, impale,\n'+
  'gib, beam, electric, electricwater, telefrag, lava, slime, suicide, last_self_inflicted, none';
const CSPEC_MOODS='none, normal, action, suspense, mystery, success, failure, surprise, special, aux1 to aux7';
const CSPEC_VALS={
  'CrateObject.debristype':['What flies out when it breaks (models/fx/crates/debris_<n>.tik); 0 with no key.',
    [['0','wood, for a crate about 32 across: chunks, planks and splinters'],['1','wood, for a crate about 64 across: more chunks, spread twice as far'],
     ['2','cardboard, for a box about 16 across: a few light scraps'],['3','cardboard, for a box about 32 across: cardboard bits, no sound']]],
  'WindowObject.debristype':['What flies out when it breaks (models/fx/windows/debris_<n>.tik); 0 with no key.',
    [['0','glass: a shatter of glass bits (1 to 3 are the same glass in Allied Assault\'s paks)']]],
  'BarrelObject.barreltype':['What it holds (75 health); with no key, or any other word, it is empty.',
    [['water','it never explodes: only an explosion breaks it'],['oil','a shot makes it leak oil (it isn\'t destroyed); an explosion bursts it in a shower of flames'],
     ['gas','a few bullet hits, or an explosion, make it explode (even INDESTRUCTABLE)'],['empty','nothing special: it just thunks']]],
  'Door.doortype':['Its sounds (door_<type>_open_move, _open_stop, _close_move, _close_stop, _locked) and how long it takes to open (a "time" key sets its own); wood with no key.',
    [['wood','wooden door sounds; it opens in 1 second'],['metal','metal door sounds; it opens in 1.5 seconds']]],
  'angle':['',[['-1','straight up'],['-2','straight down'],['0 to 359','a yaw in degrees: 0 east (+x), 90 north (+y), 180 west, 270 south']]],
  'Trigger.multifaceted':['Two sides, by where the one setting it off is, measured from its origin (0 0 0 with no origin key): on the first side it does what it always does, on the other its alt (trigger_music\'s altcurrent and altfallback).',
    [['0','one side (the default)'],['1','north / south: +y is the first side'],['2','east / west: +x is the first'],['3','above / below: +z is the first']]],
  'Entity.damage_type':['The one kind of damage it takes (any other does nothing to it):',CSPEC_MOD],
  'UseObject.damage_type':['The kind of damage that sets it off; none with no key, so no damage does:',CSPEC_MOD.replace('all (any kind: the default)','all (any kind)')],
  'TriggerHurt.damagetype':['The kind of damage it does; crush with no key:',CSPEC_MOD.replace('all (any kind: the default), ','')],
  'ScriptSlave.setmeansofdeath':['The kind of damage its "dmg" does:',CSPEC_MOD.replace('all (any kind: the default), ','')],
  'UseAnim.camera':['',[['topdown',''],['behind',''],['front',''],['side',''],['behind_fixed',''],['side_left',''],['side_right',''],['behind_nopitch','']]],
  'TriggerMusic.current':['The moods:',CSPEC_MOODS],'TriggerMusic.fallback':['The moods:',CSPEC_MOODS],
  'TriggerMusic.altcurrent':['The moods:',CSPEC_MOODS],'TriggerMusic.altfallback':['The moods:',CSPEC_MOODS]};
// spawnflags: each class's own bits (the QUAKED lines of the game code), then the ones every
// class has (Level::inhibitEntity: the game leaves the entity out)
const CSPEC_TRIG=[[4,'NOT_PLAYERS','players don\'t set it off'],[8,'MONSTERS','AI sets it off too'],[16,'PROJECTILES','rockets and grenades set it off too']];
const CSPEC_DOOR=[[1,'START_OPEN','it starts open and works the other way round'],[4,'DOOR_DONT_LINK','it doesn\'t open with the doors touching it'],
  [8,'NOT_PLAYERS','players can\'t open it'],[16,'NOT_MONSTERS','AI can\'t open it'],[32,'TOGGLE','it stays open until it is used again'],
  [64,'AUTO_OPEN','it opens when someone comes near'],[128,'TARGETED','only a trigger or a script opens it']];
const CSPEC_NOTOUCH=[[1,'NOTOUCH','touching it doesn\'t set it off (a trigger or script does)']].concat(CSPEC_TRIG);
const CSPEC_USE=CSPEC_TRIG.slice(0,2);
const CSPEC_EXPL=[[1,'MULTI_USE','it can be set off more than once'],[2,'RANDOM_TIME','the wait between explosions varies by its "random"'],
  [4,'VISIBLE','the trigger is drawn'],[8,'RANDOM_SCALE','explosions (and debris) 0.25 to 1 times its scale']];
const CSPEC_FLAGS={
  func_crate:[[1,'INDESTRUCTABLE','in OpenMoHAA\'s code a shot only wiggles it, but EA\'s own crates that have it still break in Allied Assault'],[2,'NOTSTACKEDON','when it breaks or falls, the crates on top of it aren\'t told to fall']],
  func_barrel:[[1,'INDESTRUCTABLE','explosions don\'t break it (a gas barrel still explodes)']],
  func_door:CSPEC_DOOR,script_door:CSPEC_DOOR,
  func_rotatingdoor:CSPEC_DOOR.slice(0,1).concat([[2,'OPEN_DIRECTION','with START_OPEN: the other way open']],CSPEC_DOOR.slice(1)),
  script_object:[[1,'NOT_SOLID','not solid: things pass through it']],script_model:[[1,'NOT_SOLID','not solid: things pass through it']],
  func_beam:BEAM_FLAGS,
  func_explodeobject:CSPEC_EXPL.concat([[16,'NO_EXPLOSIONS','no explosions'],[32,'METAL_DEBRIS','metal debris, with no debrismodel'],
    [64,'ROCK_DEBRIS','rock debris, with no debrismodel'],[128,'NOTSOLID','the debris isn\'t solid']]),
  func_multi_exploder:CSPEC_EXPL,
  func_explodingwall:[[1,'RANDOMANGLES','its pieces fly off at random angles'],[2,'LANDSHATTER','it shatters when it lands']].concat(CSPEC_TRIG,
    [[32,'INVISIBLE','invisible and not solid until it is set off'],[64,'ACCUMALATIVE','damage adds up (no one-shot threshold)'],[128,'TWOSTAGE','once landed, it can be shattered']]),
  func_fallingrock:[[1,'AUTO_RESET','back to the start when done falling'],[2,'NO_RANDOMNESS','it falls the same way each time'],[4,'REMOVE_ON_GROUND','removed when done']],
  func_fulcrum:[[1,'X_AXIS_ONLY','it tips about X only'],[2,'Y_AXIS_ONLY','it tips about Y only']],
  func_sinkobject:[[2,'FALLAWAY','it sinks faster and faster'],[4,'NO_RESET','it never comes back up']],
  func_objective:[[1,'StartOn','shown when the level loads']],
  func_towobjective:[[1,'StartOn','shown when the level loads'],[2,'Respawner','a team\'s respawn point']],
  func_useanim:[[1,'VISIBLE','the trigger is drawn'],[2,'TOUCHABLE','standing in it sets it off'],[4,'CONTINUOUS','it keeps setting itself off']],
  func_useobject:[[1,'MULTI-STATE','two states: each use switches it']],
  trigger_multiple:CSPEC_TRIG.concat([[128,'DAMAGE','only shooting it sets it off']]),
  trigger_multipleall:CSPEC_TRIG.concat([[128,'DAMAGE','only shooting it sets it off']]),
  trigger_once:CSPEC_NOTOUCH,trigger_save:CSPEC_NOTOUCH,trigger_secret:CSPEC_NOTOUCH,
  trigger_use:CSPEC_USE,trigger_useonce:CSPEC_USE,trigger_sideduse:CSPEC_USE,trigger_nodamage:CSPEC_USE,
  trigger_camerause:[[1,'VISIBLE','the trigger is drawn']].concat(CSPEC_USE),
  trigger_givepowerup:CSPEC_USE.concat([[128,'DAMAGE','only shooting it sets it off']]),
  trigger_changelevel:[[1,'NO_INTERMISSION','no intermission view first']].concat(CSPEC_TRIG),
  trigger_relay:[[4,'NOT_PLAYERS','not set off by players\' events'],[8,'MONSTERS','set off by AI\'s too'],[16,'PROJECTILES','and by rockets\' and grenades\'']],
  trigger_hurt:[[4,'NOT_PLAYERS','it doesn\'t hurt players'],[8,'MONSTERS','it hurts AI'],[16,'PROJECTILES','it hurts rockets and grenades']],
  trigger_damagetargets:[[1,'SOLID','a shot at it passes its damage on to its targets'],[4,'NOT_PLAYERS','it doesn\'t hurt players'],[8,'NOT_MONSTERS','it doesn\'t hurt AI'],[16,'PROJECTILES','it hurts rockets and grenades']],
  trigger_push:[[4,'NOT_PLAYERS','it doesn\'t push players'],[8,'MONSTERS','it pushes AI'],[16,'PROJECTILES','it pushes rockets and grenades']],
  trigger_pushany:[[4,'NOT_PLAYERS','it doesn\'t push players'],[8,'MONSTERS','it pushes AI'],[16,'PROJECTILES','it pushes rockets and grenades']],
  trigger_teleport:[[1,'VISIBLE','the trigger is drawn'],[4,'NOT_PLAYERS','it doesn\'t teleport players'],[8,'NOT_MONSTERS','it doesn\'t teleport AI'],
    [16,'NOT_PROJECTILES','it doesn\'t teleport rockets and grenades'],[32,'NO_EFFECTS','no effect: the teleport is instant']],
  trigger_music:[[1,'NORMAL','the mood it plays (the first one ticked)'],[2,'ACTION','']].concat(CSPEC_TRIG,[[32,'SUSPENSE',''],[64,'MYSTERY',''],[128,'SURPRISE','']])};
const CSPEC_FLAGS_ALL=[[256,'NOT_EASY','not in the game on easy'],[512,'NOT_MEDIUM','not on medium'],[1024,'NOT_HARD','not on hard'],
  [2048,'NOT_DEATHMATCH','not in multiplayer'],[4096,'DETAIL','left out when the detail setting is 0 (it is 1 unless changed)'],[8192,'DEVELOPMENT','only with developer 1']];
// the list for the key k of game class gc (cls: the entity's classname; cur: its value now),
// or '' for a key without one
function cspecValHelp(gc,cls,k,cur){
  const l=String(k||'').toLowerCase();
  if(l==='spawnflags'){
    const F=CSPEC_FLAGS[String(cls||'').toLowerCase()]||[],n=parseInt(cur,10)|0;
    const line=f=>'\u2022 '+f[0]+' '+f[1]+(f[2]?': '+f[2]:'')+(n&f[0]?' (on)':'');
    return'Bits added together (1 + 2 = 3).'+(F.length?' Its own:\n'+F.map(line).join('\n'):'')+'\nEvery class:\n'+CSPEC_FLAGS_ALL.map(line).join('\n');}
  const V=CSPEC_VALS[gc+'.'+l]||CSPEC_VALS[l];if(!V)return'';
  const L=typeof V[1]==='string'?V[1]:V[1].map(x=>'\u2022 '+x[0]+(x[1]?' = '+x[1]:'')).join('\n');
  return(V[0]?V[0]+'\n':'')+L;}
function edSpecHtml(){
  if(typeof cspecGroups!=='function')return'';
  const ei=edSpecEnt();if(ei<0)return'';
  return edSpecInner(ei);}
function edSpecInner(ei){
  const cls=edClsOf(ei),G=cspecGroups(cls);
  if(!G)return'<div class="co" style="margin-top:6px">Class specs: '+esc(cls)+' isn\'t a class the game code lists.</div>'+edTnRow(ei);
  const val=cspecValues(ei),turns=!!ED_ORIGIN_NAMES[String(cls).toLowerCase()];
  const row=(k,gc)=>{const v=val.get(k.n.toLowerCase()),vh=cspecValHelp(gc,cls,k.n,v),tip=cspecArgs(k)+(k.d?'\n\n'+k.d:'')+(vh?'\n\n'+vh:'');
    return'<div class="row" style="gap:4px;align-items:center;margin-top:2px"><span style="width:118px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(k.n+': '+tip)+'">'+
      (v!=null?'<b>'+esc(k.n)+'</b>':esc(k.n))+'</span>'+cspecBadge(k.v)+
      '<input type="text" data-spec="'+esc(k.n)+'" value="'+esc(v!=null?v:'')+'" placeholder="'+esc(cspecArgs(k))+'" title="'+esc(tip+'\n\nEnter sets it; empty takes the key away')+'" style="flex:1;min-width:60px;padding:1px 3px;font:inherit;font-size:11px"></div>';};
  // a crate's (barrel's, script_object's, rotating door's) "origin" is where it turns: its own
  // row under the class's keys; the one under "more" would move it instead (Modify's Move)
  const keys=g=>turns?g.keys.filter(k=>k.n.toLowerCase()!=='origin'):g.keys;
  const own=G.filter(g=>g.own),more=G.filter(g=>!g.own&&keys(g).length);
  let h='<details id="edSpecs"'+(ED.specs!==false?' open':'')+' style="margin-top:6px"><summary style="cursor:pointer" title="The keys '+esc(cls)+' takes from the map, from OpenMoHAA\'s game code (its events: a key is sent to the entity as the event of that name). SH / BT: Spearhead / Breakthrough only.">Class specs: '+esc(cls)+'</summary>'+edTnRow(ei);
  for(const g of own){const K=keys(g);if(!K.length)continue;h+='<div class="co" style="margin-top:4px">'+esc(g.c)+'</div>';for(const k of K)h+=row(k,g.c);}
  if(turns)h+=edOriginRow(ei);
  if(more.length){h+='<details id="edSpecMore"'+(ED.specMore?' open':'')+' style="margin-top:4px"><summary style="cursor:pointer">more, from '+esc(more.map(g=>g.c).join(', '))+'</summary>';
    if(ED.specMore)for(const g of more){h+='<div class="co" style="margin-top:4px">'+esc(g.c)+'</div>';for(const k of keys(g))h+=row(k,g.c);}
    h+='</details>';}
  h+='<div class="co" style="margin-top:4px">Bold: set on this entity. Enter sets a key, empty takes it away (Modify\'s Undo, Alt+Z, puts it back).</div></details>';
  return h;}
function edSpecSet(ei,k,v){
  v=String(v==null?'':v).trim();
  if(/["\r\n]/.test(v))throw new Error('a key\'s value can\'t hold quotes or line breaks');
  if(k.toLowerCase()==='targetname'){v=v.replace(/^\$/,'');if(/\s/.test(v))throw new Error('a targetname can\'t hold spaces (the script names it $'+v.split(/\s/)[0]+'...)');}
  const m=modRowFor(ei),l=k.toLowerCase(),i=m.kv.findIndex(x=>x[0].toLowerCase()===l),cur=i>=0?m.kv[i][1]:null;
  if((cur==null&&v==='')||cur===v)return;
  modHist();
  if(v==='')m.kv.splice(i,1);else if(i>=0)m.kv[i][1]=v;else m.kv.push([k,v]);
  modChanged(true);lineDirty=true;
  try{if(DOOR_CLASSES[MAP.ents[ei].cls])doorsInit();}catch(_e){}
  flash((v===''?'"'+k+'" taken away':'"'+k+'" "'+v+'"')+' on '+entName(ei)+' (Save as .bsp keeps it without compiling)');
  edPanel();}
// Modify's Edit parameters closed (opened here or there): Class specs shows the keys as they are now
const _edModEditClose=modEditClose;
modEditClose=function(){const r=_edModEditClose.apply(this,arguments);try{if(EON())edPanel();}catch(_e){}return r;};
function edSpecBind(el){
  const sd=$('edSpecs');if(sd)sd.ontoggle=()=>{ED.specs=sd.open;};
  const sm=$('edSpecMore');if(sm)sm.ontoggle=()=>{const was=!!ED.specMore;ED.specMore=sm.open;if(sm.open&&!was)edPanel();};
  const ei=edSpecEnt();if(ei<0)return;
  el.querySelectorAll('input[data-spec]').forEach(inp=>{
    inp.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();e.stopImmediatePropagation();edRun(()=>edSpecSet(ei,inp.dataset.spec,inp.value))();});
    inp.addEventListener('change',()=>edRun(()=>edSpecSet(ei,inp.dataset.spec,inp.value))());});
  // the origin row: its own setter (a typed "origin" above would move the entity instead). It
  // changes the map's text, so it waits for a drag of the view's Move tool to end: a drag holds
  // the text's places from when it began, and a change before it lets go would put its brush
  // wrong. Pressing the view to start one redraws this panel, and taking the field away sets it
  // there and then, before the drag has begun, so the check waits for that press to finish
  const later=(v,quiet)=>{let n=0;const go=()=>{
      if(EDDRAG){if(n++<600)setTimeout(go,100);else flash('The origin wasn\'t set: a drag in the view never ended. Type it again.');return;}
      edRun(()=>edOriginSet(ei,v,quiet))();};setTimeout(go,0);};
  el.querySelectorAll('input[data-orgset]').forEach(inp=>{
    inp.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();e.stopImmediatePropagation();later(inp.value,false);});
    inp.addEventListener('change',()=>later(inp.value,true));});}
// the list: the definitions' brush classes and the map's own brush entities' classes
const ECL={el:null,back:null,hot:0,hits:[]};
function edClsAll(){
  const n=new Map(),d=new Map();
  for(const x of(D.bcls||[]))d.set(x[0].toLowerCase(),{c:x[0],t:x[1]||'',n:0});
  for(let ei=1;ei<MAP.nMap;ei++){const e=MAP.ents[ei];if(!e.prims.length||WORLDLIKE[e.cls])continue;const k=e.cls;
    const r=d.get(k)||{c:e.kvl.classname||k,t:'',n:0};r.n++;d.set(k,r);}
  const L=[...d.values()].sort((a,b)=>a.c.toLowerCase()<b.c.toLowerCase()?-1:1);
  // a brush entity selected: worldspawn first, which puts its brushes back into the world
  let c=null;try{c=edClsTargets();}catch(_e){c=null;}
  if(c&&c.ents.length){L.splice(0,L.length,...L.filter(x=>x.c.toLowerCase()!=='worldspawn'));
    L.unshift({c:'worldspawn',t:'the world: the brushes go back into it, and the entity is deleted',n:0});}
  return L;}
function edClsClose(){if(ECL.back)ECL.back.remove();ECL.el=ECL.back=null;document.removeEventListener('keydown',edClsKey,true);}
function edClsPick(cl){edClsClose();edRun(()=>edClsApply(cl))();}
function edClsOpen(){
  edClsClose();ECL.hot=0;ECL.all=edClsAll();
  ECL.back=document.createElement('div');ECL.back.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:70';
  ECL.back.onclick=ev=>{if(!ECL.el||!ECL.el.contains(ev.target))edClsClose();};
  document.body.appendChild(ECL.back);
  const el=ECL.el=document.createElement('div');el.className='amPanel';
  el.innerHTML='<div class="amHead"><span class="amPathTxt">brush entity classes</span><span id="eclCnt"></span></div>'+
    '<input class="amSearch" type="text" id="eclSearch" placeholder="filter classes\u2026" spellcheck="false"><div class="amBody" id="eclBody"></div>';
  ECL.back.appendChild(el);
  const se=$('eclSearch');se.oninput=()=>{ECL.hot=0;edClsRender();};
  el.addEventListener('mousedown',ev=>{if(ev.target===se)return;ev.preventDefault();});
  document.addEventListener('keydown',edClsKey,true);
  edClsRender();se.focus();}
function edClsRender(){
  const bd=$('eclBody');if(!bd)return;
  const w=($('eclSearch').value||'').toLowerCase().split(/\s+/).filter(Boolean),cur=(($('edCls')&&$('edCls').value)||'').toLowerCase();
  const H=ECL.hits=ECL.all.filter(x=>w.every(t=>x.c.toLowerCase().includes(t)));
  ECL.hot=Math.max(0,Math.min(ECL.hot,H.length-1));
  bd.innerHTML=H.map((x,i)=>'<div class="amItem'+(i===ECL.hot?' hot':'')+(x.c.toLowerCase()===cur?' sel':'')+'" data-c="'+esc(x.c)+'" title="'+esc(x.c+(x.t?': '+x.t:'')+(x.n?' ('+x.n+' in this map)':''))+'">'+
    '<span class="lbl">'+esc(x.c)+'</span><span class="cnt">'+(x.n||'')+'</span></div>').join('')+(H.length?'':'<div class="amNote">no class matches that (Enter in the box takes any name typed there)</div>');
  bd.onclick=ev=>{const r=ev.target.closest('[data-c]');if(r){ev.stopPropagation();edClsPick(r.dataset.c);}};
  $('eclCnt').textContent=H.length+' / '+ECL.all.length;
  const b=$('bEdCls');if(!b)return;
  const r=b.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,wd=ECL.el.offsetWidth||340;
  let left=r.left-6-wd;if(left<4)left=Math.min(r.right+6,Math.max(4,vw-4-wd));
  ECL.el.style.left=left+'px';ECL.el.style.maxHeight=(vh-8)+'px';
  const h=Math.min(ECL.el.getBoundingClientRect().height,vh-8);ECL.el.style.top=Math.max(4,Math.min(r.top,vh-4-h))+'px';}
function edClsKey(ev){
  if(!ECL.el)return;
  if(ev.key==='Escape'){edClsClose();ev.preventDefault();ev.stopPropagation();return;}
  if(ev.key==='Enter'){const x=ECL.hits[ECL.hot];if(x)edClsPick(x.c);ev.preventDefault();ev.stopPropagation();return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ECL.hot+=ev.key==='ArrowDown'?1:-1;edClsRender();
    const h=ECL.el.querySelector('.amItem.hot');if(h)h.scrollIntoView({block:'nearest'});ev.preventDefault();ev.stopPropagation();return;}
  ev.stopPropagation();}
function edTexApplyRun(tx,tile){if(!tile)ED.terrTake=null;try{edDropBtn();}catch(_e){}if(ED.tool==='texture'&&tx){ED.hold={tx:tx,tile:tile||null};try{edPanel();}catch(_e){}}try{return edTexApplySel(tx,tile);}catch(err){flash(err.message);const st=$('edBrSt');if(st)st.textContent=err.message;return false;}}
const _selectionChanged=selectionChanged;
selectionChanged=function(){_selectionChanged.apply(this,arguments);try{edPickSync();}catch(err){console.error(err);}try{edCopyBtn();}catch(_e){}try{edClipSync();}catch(_e){}try{edDropBtn();}catch(_e){}try{modTurnSync();}catch(_e){}try{edBrushBtnSync();}catch(_e){}try{edHelpSync();}catch(_e){}
  if(ED.faceOnly&&ED.tool==='texture')edSelFaceShow();};
// the Texture tool's selection: one face of the brush (ED.face) unless Ctrl+click took the
// whole brush. The page's rebuildSelection asks selFaceOf which face of a brush to show.
ED.faceOnly=false;
// several faces of one brush picked at once (Shift+click on the face names of its card):
// {id: the brush, set: the sides}; ED.face is the one of them the face fields show
ED.faces=null;
function edFaceSet(){
  const F=ED.faces;
  if(!F||ED.tool!=='texture'||!ED.faceOnly||!ED.sel||F.id!==ED.sel.ei+':'+ED.sel.bn||!F.set.has(ED.face))return null;
  const pr=edPrim();if(!pr||[...F.set].some(k=>k>=pr.d.faces.length))return null;
  return F.set.size>1?F.set:null;}
// faces picked on several brushes at once (Same faces, or Shift+click): selection key -> Set
// of sides. Patches and terrain blocks selected with them count as whole. It holds only while
// exactly those brushes stay selected
ED.multi=null;
function edMulti(){
  const M=ED.multi;
  if(!M||ED.tool!=='texture'||!ED.faceOnly||!M.size||SEL.size<2)return null;
  for(const k of SEL){if(M.has(k))continue;
    const r=k[0]==='p'&&SC.prims[+k.slice(1)],pr=r&&MAP.ents[r.ent].prims[r.bn];
    if(!pr||pr.kind===0)return null;}
  for(const[key,set]of M){
    if(!SEL.has(key))return null;
    const r=SC.prims[+key.slice(1)],pr=r&&MAP.ents[r.ent].prims[r.bn];
    if(!pr||pr.kind!==0||[...set].some(k=>k>=pr.d.faces.length))return null;}
  return M;}
// Same faces: on each brush selected, the faces wearing the Texture box's texture become the
// selection; a brush with none of them leaves it
function edSameFaces(){
  const el=$('edTex'),tx=edTexName((el&&el.value||'').trim()).toLowerCase();
  if(!tx)throw new Error('the Texture box is empty: select a face first');
  const found=[];
  for(const pi of edContPrims()){const r=SC.prims[pi],sides=[];
    MAP.ents[r.ent].prims[r.bn].d.faces.forEach((f,k)=>{if(edTexName(f.tex).toLowerCase()===tx)sides.push(k);});
    if(sides.length)found.push([pi,sides]);}
  if(!found.length)throw new Error('no face of the selected brushes has '+tx);
  if(ED.tool!=='texture')edSetTool('texture');
  if(found.length===1){
    const[pi,sides]=found[0],keep=ED.sel&&sides.includes(ED.face)?ED.face:sides[0];
    edPickFaces(pi,new Set(sides),keep);}
  else{
    ED.multi=null;ED.faces=null;ED.faceOnly=false;SEL.clear();lastHit=null;
    for(const[pi]of found)SEL.add(edKeyOfPrim(pi));
    selectionChanged();
    ED.faceOnly=true;ED.txBrush=false;ED.face=-1;
    ED.multi=new Map(found.map(([pi,sides])=>[edKeyOfPrim(pi),new Set(sides)]));
    edSelFaceShow();edPanel();}
  const n=found.reduce((a,x)=>a+x[1].length,0);
  flash(n+(n===1?' face':' faces')+' with '+tx+(found.length>1?' on '+found.length+' brushes':'')+' selected');}
// said after laying a surface content that took brushes out of the walls that seal the map
function edOpenedSay(n){
  return!n?'':'. Note: '+(n===1?'the brush':n+' brushes')+' blocked vis and '+(n===1?'doesn\'t':'don\'t')+
    ' now, so an outer wall would leak: Surface content "solid" sets '+(n===1?'it':'them')+' back';}
// Apply: the Texture box's texture on everything selected (the faces picked, else every face
// of each brush, each patch and each terrain block), as one Undo
// surf: the surface content and flags held with it, for a texture the eyedropper took
function edTexApplyAll(tx,tile,surf){
  edTexOk(tx);
  const M=edMulti(),one=!M&&SEL.size===1&&ED.tool==='texture'&&ED.faceOnly&&ED.face>=0&&edPrim()?edFacesPicked():null;
  const P=edJoinPrims();if(!P.length)throw new Error('select a face, brush, patch or terrain block first');
  const ops=[];let faces=0,brushes=0,others=0,opened=0;
  for(const pi of P){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn];if(!pr)continue;
    const was=D.srcText.slice(pr.ts,pr.te);let ins=was;
    if(pr.kind===0){const fs=edFaces(pr),picked=M?[...M.get(edKeyOfPrim(pi))]:one||fs.map((_f,k)=>k);let n=0;
      const all=picked.length===fs.length,shut=!!surf&&all&&edBlocksVis(r.ent,fs);
      for(const k of picked){const f=fs[k],lay=tile&&tile.kind==='face'&&!f.tm;if(f.tex===tx&&!lay&&!surf)continue;
        const line=edFaceLine(f);
        edRetex(f,tx);if(lay){f.sc=tile.sc.slice();f.rot=tile.rot;f.sh=tile.sh.slice();}
        if(surf)edSurfLay(f,surf,all);
        if(edFaceLine(f)!==line)n++;}
      if(n){ins=edBrushText(fs);if(ins!==was){faces+=n;brushes++;if(shut&&!edBlocksVis(r.ent,fs))opened++;}}}
    else if(pr.kind===1){if(pr.d.tex!==tx){const q=edPatchParts(was);ins=was.slice(0,q.t0)+tx+was.slice(q.t1);others++;}}
    else{const T=edTerrData(pr);
      if(T.cl.some(c=>c[0]!==tx)||(tile&&tile.kind==='terrain')){for(const c of T.cl){c[0]=tx;if(tile&&tile.kind==='terrain')edTerrTileApply(c,tile,T.org,tx);}
        ins=edTerrText(T);if(ins!==was)others++;}}
    if(ins!==was)ops.push({at:pr.ts,del:was,ins:ins,sel:null});}
  if(!ops.length){flash('Already '+tx);return false;}
  // everything is rewritten where it is, so the selection keeps its keys
  const keys=[...SEL],face=ED.face,only=ED.faceOnly,whole=ED.txBrush,picked=ED.faces,multi=ED.multi;
  const what=[];if(brushes)what.push(faces+(faces===1?' face':' faces')+' on '+brushes+(brushes===1?' brush':' brushes'));
  if(others)what.push(others+(others===1?' patch or terrain block':' patches and terrain blocks'));
  edDoMany(ops,tx+': '+what.join(', ')+(surf&&brushes?', surface content '+edSurfSay(surf):'')+edOpenedSay(opened));
  SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
  ED.face=face;ED.faceOnly=only;ED.txBrush=whole;ED.faces=picked;ED.multi=multi;edSelFaceShow();edPanel();
  return true;}
// the sides selected on the selected brush: those picked, the one clicked with the Texture
// tool, else all of them
function edFacesPicked(){
  const pr=edPrim();if(!pr)return[];
  const S=edFaceSet();if(S)return[...S].sort((a,b)=>a-b);
  if(ED.tool==='texture'&&ED.faceOnly&&pr.d.faces[ED.face])return[ED.face];
  return pr.d.faces.map((_f,i)=>i);}
// the same in the order they were selected (Seamless begins from the first)
function edFacesOrder(){const S=edFaceSet();return S?[...S]:edFacesPicked();}
function edFaceNames(ks){return(ks.length===1?'face ':'faces ')+ks.join(', ');}
const _selectCardFace=selectCardFace;
selectCardFace=function(pi,side,add){
  const r=SC.prims[pi];if(!r)return;
  if(!EON()){_selectCardFace(pi,side,add);return;}
  const pr=MAP.ents[r.ent].prims[r.bn];if(!pr||pr.kind!==0||!pr.d.faces[side])return;
  const key=edKeyOfPrim(pi),here=!!ED.sel&&ED.sel.ei===r.ent&&ED.sel.bn===r.bn&&SEL.size===1;
  if(add&&!here&&SEL.size){SEL.add(key);selectionChanged();
    flash('Faces are picked on one brush at a time: that brush is added to the selection whole');return;}
  let set=new Set();
  if(add&&here&&ED.tool==='texture'&&(ED.faceOnly||ED.txBrush))set=new Set(edFacesOrder());
  if(add&&set.has(side)){if(set.size>1)set.delete(side);}else set.add(side);
  const act=set.has(side)?side:[...set].pop();
  if(ED.tool!=='texture')edSetTool('texture');
  edPickFaces(pi,set,act);
  const ks=edFacesPicked();flash(edFaceNames(ks).replace(/^f/,'F')+' selected');
};
// these sides of one brush selected with the Texture tool, act the one the face fields show
function edPickFaces(pi,set,act){
  const r=SC.prims[pi],key=edKeyOfPrim(pi);
  const p=SC.prims[pi];let face=-1;for(let f=p.f0;f<p.f1;f++)if(SC.faceSide[f]===act){face=f;break;}
  lastHit={face:face,prim:pi,ent:r.ent,point:null};
  ED.faces=null;ED.multi=null;ED.faceOnly=false;SEL.clear();SEL.add(key);selectionChanged();
  ED.faceOnly=true;ED.txBrush=false;ED.face=act;ED.tileV=null;
  ED.faces=set.size>1?{id:r.ent+':'+r.bn,set:set}:null;
  edSelFaceShow();edPanel();
}
try{ED.clipMode=localStorage.getItem('mohaa_clip_mode')==='eye'?'eye':'face';}catch(_e){ED.clipMode='face';}
selFaceOf=pi=>{
  if(!EON())return -1;
  const many=edMulti();if(many)return many.get(edKeyOfPrim(pi))||-1;
  if(!ED.sel)return -1;
  const p=SC&&SC.prims[pi];if(!(p&&p.ent===ED.sel.ei&&p.bn===ED.sel.bn))return -1;
  if(ED.tool==='clip'&&ED.clipShow)return -2;            // Clip draws the half that stays instead
  if(ED.tool!=='texture'||!ED.faceOnly||!(ED.face>=0)||!edPrim())return -1;
  return edFaceSet()||ED.face;};
function edSelFaceShow(){try{rebuildSelection();}catch(_e){}lineDirty=true;requestDraw();}
function edPrim(){if(!ED.sel)return null;const e=MAP.ents[ED.sel.ei];const pr=e&&e.prims[ED.sel.bn];return pr&&pr.kind===0?pr:null;}
// replace the selected brush with these faces (checked first)
function edSetFaces(faces,what){
  const pr=edPrim();if(!pr)throw new Error('select a brush first');
  edCheck(faces);
  const ins=edBrushText(faces),del=D.srcText.slice(pr.ts,pr.te);
  if(ins===del){flash('No change');return;}
  edDo(pr.ts,del,ins,{ei:ED.sel.ei,bn:ED.sel.bn},what);
}
// a new brush at the end of an entity's block (worldspawn unless a brush entity is selected)
function edAddBrush(ei,faces,what){
  edCheck(faces);
  const e=MAP.ents[ei],end=D.srcText.lastIndexOf('}',e.te-1);
  if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
  const ins='// brush '+e.prims.length+' (Map Editor)\n'+edBrushText(faces)+'\n';
  // an origin brush drawn into an entity with an origin key: the key goes to its middle
  let kop=null;
  if(ei>0&&faces.length&&faces.every(f=>/(^|\/)origin$/i.test(f.tex))){const b=edBounds(faces);kop=edOriginKeyOp(ei,[0,1,2].map(k=>(b.mn[k]+b.mx[k])/2));}
  if(!kop){edDo(end,'',ins,{ei:ei,bn:e.prims.length},what);return;}
  const nb=e.prims.length;
  edDoMany([{at:end,del:'',ins:ins,sel:null},kop],what+' (its origin key moved to the middle of the origin brush)');
  SEL.clear();lastHit=null;const pi=SC.prims.findIndex(p=>p.ent===ei&&p.bn===nb);if(pi>=0)SEL.add(edKeyOfPrim(pi));
  selectionChanged();lineDirty=true;requestDraw();
}

// several new brushes in one Undo step, all selected after (a staircase, an archway...)
function edAddBrushes(ei,list,what){
  for(const f of list)edCheck(f);
  const e=MAP.ents[ei],end=D.srcText.lastIndexOf('}',e.te-1),nb0=e.prims.length;
  if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
  const ins=list.map((f,k)=>'// brush '+(nb0+k)+' (Map Editor)\n'+edBrushText(f)+'\n').join('');
  edDo(end,'',ins,{ei:ei,bn:nb0},what);
  SEL.clear();lastHit=null;
  for(let k=0;k<list.length;k++){const pi=SC.prims.findIndex(p=>p.ent===ei&&p.bn===nb0+k);if(pi>=0)SEL.add(edKeyOfPrim(pi));}
  selectionChanged();lineDirty=true;requestDraw();}

// ---- Undo: brush changes are steps in Modify's own Undo -------------------------------
const _modSnap=modSnap;
// the view's selection goes with each step too: an Undo or Redo of a brush change selects
// again what was selected when the step was kept (the same text, so the same brush numbers)
modSnap=function(){const s=_modSnap();s.edN=ED.n;s.esel=[...SEL];return s;};
const _modRestore2=modRestore;
modRestore=function(s){if(typeof s==='string')s=JSON.parse(s);_modRestore2(s);
  if(s&&s.edN!=null&&s.edN!==ED.n){try{edGoto(s.edN);}catch(err){flash('Brushes not undone: '+err.message);return;}
    if(Array.isArray(s.esel)&&s.esel.length){SEL.clear();lastHit=null;
      for(const k of s.esel){const n=+String(k).slice(1);if(k[0]==='p'?n<SC.prims.length:k[0]==='e'?n<MAP.ents.length:false)SEL.add(k);}
      try{selectionChanged();}catch(_e){}lineDirty=true;requestDraw();}}};
// how many brush changes lie between the map now and the last save: those made since, and those it
// holds that have been undone (texture clicks still waiting to be made are one more)
const edUnsavedN=()=>Math.abs(ED.n-ED.saved)+(ED.cut?ED.cut.length:0)+(edTxQ?1:0);
// unsaved: Modify's work or brush changes since the last .map save
const _modUnsaved=modUnsaved;
// (texture clicks still waiting to be made count too, and undoing everything the save holds is a change)
modUnsaved=function(){const u=_modUnsaved();if(edSavedNow()&&!edTxQ)return u;return Object.assign({nw:0,ch:0},u||{},{br:Math.max(1,edUnsavedN())});};
const _modSave2=modSave;
modSave=function(kind){
  edTxFlush();edRemakeFlush();
  if(kind==='bsp'&&ED.n>0){const s='Brushes, patches or terrain changed, and a .bsp holds them compiled: Save as .map (a compiler turns it into a .bsp)';flash(s);$('modStat').textContent=s;modCloseAbort();return;}
  ED.saving=kind;ED.savingAt=edMark();
  // only brushes changed: Modify's own Save has nothing to send, so the .map goes as its does (also
  // with nothing new since the last save: another copy, under another name)
  if(kind==='map'&&(ED.n>0||!edSavedNow())&&!modSets().length&&!modNewEnts().length){
    if(MOD.edit>=0)modEditClose(true);
    MOD.pendKey=modSaveKey();
    const req={kind:'map',ents:'',set:[],brushes:ED.n,mapText:modMapText(),src:D.srcFile||'',vpath:D.path||'',mapFile:(D.bsp&&D.bsp.mapFile)||'',isBsp:D.kind==='bsp',name:D.name||''};
    if(post('mohaa-modify-save\n'+JSON.stringify(req))){flash('Saving: choose where in the launcher');return;}
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([req.mapText],{type:'text/plain'}));
    a.download=(D.name||'map')+'_modified.map';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
    edMarkSaved(ED.savingAt);ED.saving=ED.savingAt=null;edNewSync();return;}
  _modSave2(kind);
};
// Discard on closing lets the brush changes go too (and their kept copy)
const _modDiscardClose=modDiscardClose;
modDiscardClose=function(){edMarkSaved(edMark());edNewSync();_modDiscardClose();};
// closing with brush changes unsaved: the launcher's question names them, and offers no
// Save as .bsp (a .bsp can't take them)
const _closeViewer=closeViewer;
closeViewer=function(force){
  edTxFlush();edRemakeFlush();
  const un=!force?modUnsaved():null;
  if(un&&un.br&&inHost()){post('mohaa-close-ask\n'+JSON.stringify({new:un.nw,changed:un.ch,brushes:un.br,isBsp:false,name:D.name||''}));return;}
  if(un&&un.br&&!inHost()&&!window.confirm('There are '+un.br+' geometry changes (brushes, patches, terrain; and '+un.nw+' new, '+un.ch+' changed entities) not saved. Close anyway and lose them?'))return;
  _closeViewer(force||(un&&un.br&&!inHost()));
};
const _modSaved=modSaved;
modSaved=function(ok,msg){if(ok&&ED.saving==='map'){edMarkSaved(ED.savingAt);edNewSync();}ED.saving=ED.savingAt=null;return _modSaved(ok,msg);};
// Modify's recovery file carries the brush changes (and a copy with only those is kept too).
// The last change itself is compared as well as their number: an Undo and another change right
// after it leave the number as it was.
let _bkLast=null;
modBackupNow=function(){
  _modBkT=0;if(!MAP||!MOD||modBackupAsked())return;
  const un=modUnsaved(),id=modBackupId();
  const snap=un?modKeptSnap():null,br=un&&ED.n>ED.saved?ED.all.slice(0,ED.n):null;
  const key=snap?JSON.stringify(snap.ents)+'|'+(br?br.length+':'+ED.saved:''):'';
  const last=br?br[br.length-1]:null;
  if(key===_modBkKey&&last===_bkLast)return;_modBkKey=key;_bkLast=last;
  const o=snap?Object.assign(id,{t:Date.now(),nw:un.nw,ch:un.ch,ents:snap.ents},br?{brush:{ops:br}}:{}):id;
  const txt=JSON.stringify(o);memWatch();if(!modBackupFits(txt))return;
  try{if(window.chrome&&window.chrome.webview){window.chrome.webview.postMessage('mohaa-modify-backup\n'+txt);return;}}catch(_e){}
  const k='mohaaMapViewerModify|'+id.map+'|'+id.mt;
  if(snap)LS.set(k,txt);else{try{localStorage.removeItem(k);}catch(_e){}}
};
const _REC=window.MOHAA_MODIFY_RECOVERY;
window.MOHAA_MODIFY_RECOVERY=function(b){
  const ops=b&&b.brush&&Array.isArray(b.brush.ops)?b.brush.ops.filter(o=>o&&typeof o.at==='number'&&typeof o.del==='string'&&typeof o.ins==='string'):[];
  if(!ops.length||ED.n){_REC(b);return;}
  const id=modBackupId();if(b.map!==id.map||String(b.mt||'')!==id.mt)return;
  const when=b.t?new Date(b.t).toLocaleString():'earlier';
  const ov=document.createElement('div');ov.className='ov';ov.id='edRecOv';
  ov.innerHTML='<div class="card" style="max-width:520px"><h3>Unsaved geometry work</h3><div class="co" style="margin-bottom:10px">'+
    'This map was closed or reloaded with '+ops.length+' geometry change'+(ops.length===1?'':'s')+' (brushes, patches, terrain) not saved ('+esc(when)+'). Restore '+(ops.length===1?'it':'them')+
    (b.ents&&b.ents.length?' (Modify\'s entities are asked about next)':'')+'?</div><div class="row">'+
    '<button id="bEdRecYes">Restore</button><span style="flex:1"></span><button id="bEdRecNo">Discard</button></div></div>';
  $('stage').appendChild(ov);
  // with no entities to ask about, the restored geometry is offered to be saved now (else
  // once that question is answered)
  const next=()=>{ov.remove();if(b.ents&&b.ents.length)_REC(b);saveAsk('restored');};
  $('bEdRecYes').onclick=()=>{
    const keep=D.srcText;
    try{for(const o of ops)edTextApply(o,false);ED.all=ops.map(o=>({at:o.at,del:o.del,ins:o.ins,sel:o.sel||null}));ED.n=ops.length;edRebuild(ED.all[ED.n-1].sel);flash('Geometry changes restored: '+ops.length);}
    catch(err){D.srcText=keep;flash('The geometry changes don\'t fit this map any more: '+err.message);}
    next();};
  $('bEdRecNo').onclick=next;
};

// File > Clear unsaved geometry (the launcher): the open page goes back to its last saved
// geometry and forgets every change after it, keeping the page open. A change the save holds that
// was undone comes back, also when another has taken its place. Modify's entity work stays, unless a change
// wrote an entity's keys (entity numbers may have moved), when the changes to the map's own
// entities go with the geometry. The kept copy is rewritten at once.
window.MOHAA_EDIT_CLEAR_GEO=function(){
  try{
    if(typeof MAP==='undefined'||!MAP||!ED.all)return;
    const keep=ED.saved||0,gone=ED.all.slice(keep,Math.max(keep,ED.n)),redo=ED.all.slice(ED.n,Math.max(keep,ED.n)),back=ED.cut||[];
    const nb=redo.length+back.length;
    if(!gone.length&&!nb){flash('The geometry here is as it was last saved: nothing to clear');return;}
    const touched=gone.concat(redo,back).some(o=>o&&((o.del||'')+(o.ins||'')).indexOf('"')>=0);
    if(ED.carry)edCarryEnd();
    if(ED.match)edMatchEnd();
    edGoto(keep,null);
    ED.all.length=keep;ED.n=keep;
    for(const o of back){edTextApply(o,false);ED.all.push(o);ED.n++;}
    if(back.length){ED.saved=ED.n;ED.cut=null;edRebuild(null);}
    MOD.undo.length=0;MOD.redo.length=0;
    if(touched){MOD.ents=MOD.ents.filter(m=>m.ei==null);MOD.sel=-1;MOD.multi.clear();}
    SEL.clear();selectionChanged();
    modChanged(true);try{edPanel();edCopyBtn();}catch(_e){}
    _modBkKey=null;modBackupNow();
    flash('Unsaved geometry cleared: '+[gone.length?gone.length+' change'+(gone.length===1?'':'s')+' forgotten':'',nb?nb+' saved one'+(nb===1?'':'s')+' you had undone back in place':''].filter(Boolean).join(', ')+(touched?'; changes to the map\'s own entities went with them':''));
  }catch(err){console.error(err);flash('Could not clear the unsaved geometry here: '+err.message);}
};

// ---- the operations (each from the panel's typed values) ------------------------------
function edVec(prefix){return[0,1,2].map(k=>num($(prefix+k).value));}
function edOpBox(){
  const mn=edVec('edBmn'),mx=edVec('edBmx');
  if(!(mx[0]>mn[0]&&mx[1]>mn[1]&&mx[2]>mn[2]))throw new Error('each max must be greater than its min');
  const pr=edPrim(),faces=edFaces(pr),box=edBoxOf(faces);if(!box)throw new Error('this brush isn\'t a box: change its faces one by one');
  // each face slides along its axis; its points keep their place on the plane
  for(const f of faces){const pl=planeOf(f),ax=[0,1,2].find(k=>Math.abs(Math.abs(pl[k])-1)<1e-9),v=pl[ax]>0?mx[ax]:mn[ax];
    for(let q=0;q<3;q++)f.p[q*3+ax]=v;}
  edSetFaces(faces,'Brush resized');
}
function edOpMove(sign){
  const d=vscale(edVec('edMv'),sign||1);if(!d[0]&&!d[1]&&!d[2])throw new Error('type how far to move it');
  const pr=edPrim();if(!pr)throw new Error('select a brush first');
  if(pr.kind!==0)throw new Error('select a brush first');
  edMoveBrush(pr,ED.sel.ei,d,$('edLock').checked,'Brush moved '+d.map(fmt).join(' '));
}
function edOpCopy(){
  const d=edVec('edMv');const pr=edPrim();
  edAddBrush(ED.sel.ei,edMoveFaces(edFaces(pr),d,$('edLock').checked),'Brush copied, moved '+d.map(fmt).join(' '));
}
function edOpDelete(){
  const pr=edPrim();if(!pr)throw new Error('select a brush first');
  const e=MAP.ents[ED.sel.ei];
  if(ED.sel.ei>0&&e.prims.filter(x=>x&&x.kind===0).length<2)throw new Error('it is its entity\'s last brush: delete the entity in Modify instead');
  edDo(pr.ts,D.srcText.slice(pr.ts,pr.te),'',null,'Brush deleted');
}
function edOpNew(){
  const sz=edVec('edNs');if(sz.some(v=>v<=0))throw new Error('the size must be more than 0 each way');
  const a=camAxes(),L=4096,e=vadd(cam.pos,vscale(a.f,L));let p=vadd(cam.pos,vscale(a.f,Math.max(128,sz[0])));
  try{const t=pgTrace(cam.pos,e,[0,0,0],[0,0,0],false);if(t&&!t.startsolid&&t.f<1)p=vadd(cam.pos,vscale(a.f,t.f*L));}catch(_e){}
  const g=snapG(),snap=v=>Math.round(v/g)*g;
  const mn=[snap(p[0]-sz[0]/2),snap(p[1]-sz[1]/2),snap(p[2])],mx=[mn[0]+sz[0],mn[1]+sz[1],mn[2]+sz[2]];
  const tex=($('edTex').value||'').trim()||'common/caulk';
  const ent=ED.sel&&ED.sel.ei>0&&!isWorldlike(ED.sel.ei)&&ED.into?ED.sel.ei:0;
  edAddBrush(ent,edBoxFaces(mn,mx,tex),'New brush '+sz.map(fmt).join(' x ')+' at '+mn.map(fmt).join(' '));
}
// clip: keep the part behind the plane through three points (their order picks the side,
// as in the .map), or behind an axis plane
function edOpClip(){
  const faces=edFaces(edPrim());let P;
  if($('edClAx').value!=='pts'){
    const ax=+$('edClAx').value,v=num($('edClV').value),keepBelow=$('edClKeep').value==='below';
    const box=edBounds(faces);const u=(ax+1)%3,w=(ax+2)%3,lo=[box.mn[u]-64,box.mn[w]-64],hi=[box.mx[u]+64,box.mx[w]+64];
    const pt=(cu,cw)=>{const q=[0,0,0];q[ax]=v;q[u]=cu;q[w]=cw;return q;};
    P=[pt(lo[0],lo[1]),pt(hi[0],lo[1]),pt(lo[0],hi[1])];
    const n=vcross(vsub(P[0],P[1]),vsub(P[2],P[1]));const s=keepBelow?1:-1;if(n[ax]*s<0)P=[P[2],P[1],P[0]];
  }else P=[edVec('edCa'),edVec('edCb'),edVec('edCc')];
  const nf={p:[].concat(P[0],P[1],P[2]),tex:edCutTex(faces),sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null};
  if(!planeOf(nf))throw new Error('the three points are in a line');
  let out;try{out=edPrune(faces.concat([nf]));}catch(err){throw new Error('nothing of the brush is left on that side ('+err.message+')');}
  if(!out.includes(nf))throw new Error('the plane doesn\'t cut the brush: all of it is kept');
  edSetFaces(out,'Brush clipped ('+out.length+' faces)');
}
// one face: its three points, its texture and how it lies
function edOpFace(){
  const faces=edFaces(edPrim()),k=ED.face;if(k<0||!faces[k])throw new Error('pick a face (click it in the view, or in the list)');
  const f=faces[k];
  // (a coordinate left as it is shown stays as it is, every decimal)
  f.p=[].concat(edVec('edFa'),edVec('edFb'),edVec('edFc')).map((v,i)=>v===+fmt(f.p[i])?f.p[i]:v);
  if(!f.tm){f.sh=[edNumOf('edFs0',-1e6,1e6),edNumOf('edFs1',-1e6,1e6)];f.rot=edNumOf('edFr',-3600,3600);
    f.sc=[edNumOf('edFk0',-1e3,1e3),edNumOf('edFk1',-1e3,1e3)];if(!f.sc[0]||!f.sc[1])throw new Error('a scale can\'t be 0');}
  edSetFaces(faces,'Face '+k+' set');ED.face=k;edSelFaceShow();edPanel();
}
function edOpPush(){
  const faces=edFaces(edPrim()),k=ED.face;if(k<0||!faces[k])throw new Error('pick a face first');
  const a=num($('edPush').value);if(!a)throw new Error('type how far to push it out (or in, below 0)');
  edShiftFace(faces[k],vscale(planeOf(faces[k]),a));
  edSetFaces(faces,'Face '+k+' pushed '+fmt(a));
}
function edOpTexAll(){
  const tx=($('edTex').value||'').trim();if(!/^[^\s"(){}]+$/.test(tx))throw new Error('choose a texture first');
  const faces=edFaces(edPrim());for(const f of faces)edRetex(f,tx);edSetFaces(faces,'Every face: '+tx);
}
function edRun(fn){return()=>{try{fn();}catch(err){flash(err.message);const s=$('edBrSt');if(s)s.textContent=err.message;}};}

// ---- textures: the map's, and any in the paks (the launcher sends their pictures) ------
// Browse... opens on two folders, Textures in this map and All textures. Inside, the folders
// are those under textures/, then that folder's own textures as pictures. A folder with
// textures of its own wears the first one's picture; one holding only folders is a plain
// folder. Typing searches the folder you are in and everything under it.
const TXL={list:null,asked:false,want:new Set(),no:new Set(),stack:[],tree:null,
  thumb:new Map(),thWant:new Set(),thQueue:[],thTimer:0};
texWaiting=n=>TXL.want.has(n);          // the page's In the game waits for these
const TX_ROOTS=['Textures in this map','All textures'],TX_MAXR=600,TX_BATCH=48;
function edTexName(n){return String(n||'').replace(/^textures\//i,'');}
function edTexOwn(){return TEX.filter(t=>!t.standin&&!t.sim&&/^textures\//.test(t.n)).map(t=>t.n);}
// A few textures sit straight under textures/ with no folder: the weather ones (rain, snow,
// drips, water, the missing-texture picture) go in a weather folder, the window ones in a
// window folder. Only the browser groups them; their names stay as they are.
function edTexLoose(n){
  if(/^(rain|snow\d*|drip|aldiewater|notexture)/.test(n))return['weather'];
  if(/window|^central_europe_winter$/.test(n))return['window'];
  return[];
}
// names as folders: {n, dirs: Map, tex: [full names], c: how many under it}
function edTexTree(names){
  const mk=n=>({n:n,dirs:new Map(),tex:[],c:0}),root=mk('');
  for(const full of names){
    const parts=edTexName(full).split('/');parts.pop();let at=root;at.c++;
    if(!parts.length)parts.push(...edTexLoose(edTexName(full)));
    for(const p of parts){let d=at.dirs.get(p);if(!d){d=mk(p);at.dirs.set(p,d);}at=d;at.c++;}
    at.tex.push(full);}
  return root;
}
function edTexTrees(){
  if(TXL.tree)return TXL.tree;
  const own=edTexOwn().sort(),all=[...new Set(own.concat(TXL.list||[]))].sort();
  return TXL.tree={[TX_ROOTS[0]]:edTexTree(own),[TX_ROOTS[1]]:edTexTree(all)};
}
// the folder TXL.stack leads to (null at the top)
function edTexDir(){
  const T=edTexTrees();if(!TXL.stack.length)return null;
  let at=T[TXL.stack[0]];const kept=[TXL.stack[0]];
  for(const n of TXL.stack.slice(1)){const d=at&&at.dirs.get(n);if(!d)break;at=d;kept.push(n);}
  TXL.stack=kept;return at||null;
}
function edTexNames(d,out){for(const n of d.tex)out.push(n);for(const k of d.dirs.values())edTexNames(k,out);return out;}
function edTexClose(){const ov=$('edTxOv');if(ov)ov.style.display='none';
  const a=document.activeElement;if(a&&a.id==='edTxQ')a.blur();}
function edTexUp(){
  if($('edTxQ').value)$('edTxQ').value='';else if(TXL.stack.length)TXL.stack.pop();else return;
  edTexRender();$('edTxL').scrollTop=0;
}
function edTexInto(n){TXL.stack.push(n);$('edTxQ').value='';edTexRender();$('edTxL').scrollTop=0;}
function edTexOpen(target){
  TXL.target=target;
  let ov=$('edTxOv');
  if(!ov){ov=document.createElement('div');ov.className='ov';ov.id='edTxOv';
    ov.innerHTML='<div class="card" style="width:min(900px,94vw);height:min(720px,90vh);display:flex;flex-direction:column">'+
      '<h3 style="margin:0 0 6px">Textures</h3><div class="row" style="gap:6px"><button id="edTxUp" title="Go back to the previous folder (Backspace in an empty search box)">← Back</button>'+
      '<input id="edTxQ" spellcheck="false" autocomplete="off" style="flex:1">'+
      '<button id="edTxX">Close</button></div><div class="co" id="edTxN" style="margin:4px 0"></div>'+
      '<div id="edTxL" style="flex:1;overflow:auto;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start"></div></div>';
    $('stage').appendChild(ov);
    $('edTxL').addEventListener('scroll',edTexWatch,{passive:true});
    $('edTxQ').addEventListener('input',edTexRender);$('edTxX').onclick=edTexClose;$('edTxUp').onclick=edTexUp;
    $('edTxQ').addEventListener('keydown',e=>{e.stopPropagation();
      if(e.key==='Escape')edTexClose();
      else if(e.key==='Backspace'&&!$('edTxQ').value){e.preventDefault();edTexUp();}});
    // a click on a tile leaves the search box its focus, so keys don't reach the page
    $('edTxL').addEventListener('mousedown',e=>{if(e.target!==$('edTxL'))e.preventDefault();});
    $('edTxL').addEventListener('click',e=>{
      const dir=e.target.closest('[data-d]');if(dir){edTexInto(dir.getAttribute('data-d'));return;}
      const it=e.target.closest('[data-t]');if(!it)return;edTexChoose(it.getAttribute('data-t'));edTexClose();});}
  ov.style.display='flex';stopCamera();TXL.tree=null;
  if(!TXL.list&&!TXL.asked&&post('mohaa-edit-texlist'))TXL.asked=true;
  $('edTxQ').value='';edTexRender();setTimeout(()=>$('edTxQ').focus(),0);
}
// the picture a texture already has: the page's own, or one the launcher sent
function edTexUrl(n){const t=TEXI.get(n);return (t&&!t.standin&&TEXURL[t.i])||TXL.thumb.get(n)||'';}
function edTexPic(n){
  const url=edTexUrl(n);
  if(url)return '<img src="'+url+'" style="width:96px;height:96px;object-fit:cover;display:block">';
  const none=TXL.thumb.get(n)==='';
  return '<div data-th="'+esc(n)+'" style="width:96px;height:96px;background:var(--panel2,#333);display:flex;align-items:center;justify-content:center;opacity:.7">'+(none?'no picture':'')+'</div>';
}
const TX_FOLDER='<svg viewBox="0 0 48 40" width="64" height="54" aria-hidden="true"><path d="M2 6a3 3 0 0 1 3-3h12l5 5h21a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3z" fill="currentColor" opacity=".75"/></svg>';
function edTexCard(attr,pic,label,title,colour){
  return '<div '+attr+' title="'+esc(title)+'" style="width:96px;cursor:pointer;font-size:11px;overflow:hidden">'+pic+
    '<div style="white-space:nowrap;text-overflow:ellipsis;overflow:hidden'+(colour?';color:'+colour:'')+'">'+esc(label)+'</div></div>';
}
function edTexFolderCard(d){
  const first=d.tex.length?d.tex[0]:'';
  const pic=first?'<div style="position:relative">'+edTexPic(first)+'<span style="position:absolute;left:2px;bottom:2px;color:var(--accent);line-height:0">'+
      TX_FOLDER.replace('width="64" height="54"','width="28" height="24"')+'</span></div>'
    :'<div style="width:96px;height:96px;display:flex;align-items:center;justify-content:center;color:var(--accent)">'+TX_FOLDER+'</div>';
  return edTexCard('data-d="'+esc(d.n)+'"',pic,d.n+' ('+d.c+')',d.n+': '+d.c+' texture'+(d.c===1?'':'s'),'var(--accent)');
}
function edTexRender(){
  const at=edTexDir(),T=edTexTrees(),q=$('edTxQ').value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const own=new Set(edTexOwn());
  let h='',status='';
  $('edTxUp').disabled=!at&&!q.length;
  $('edTxQ').placeholder=at?'search in '+(TXL.stack.length>1?TXL.stack.slice(1).join('/'):TXL.stack[0])+': words in the name':'search all textures: words in the name';
  if(!at&&!q.length){
    for(const r of TX_ROOTS)h+='<div data-d="'+r+'" style="width:100%;cursor:pointer;padding:6px 8px;display:flex;gap:8px;color:var(--accent);border:1px solid var(--line);border-radius:4px">'+
      '<span style="flex:1">'+r+'</span><span style="opacity:.7">'+T[r].c+'</span><span>▸</span></div>';
  }else if(q.length){
    const hits=edTexNames(at||T[TX_ROOTS[1]],[]).filter(n=>q.every(w=>edTexName(n).includes(w))).sort();
    for(const n of hits.slice(0,TX_MAXR))h+=edTexCard('data-t="'+esc(n)+'"',edTexPic(n),edTexName(n),n);
    status=hits.length+' found'+(hits.length>TX_MAXR?' - the first '+TX_MAXR+' shown: type to narrow':'');
  }else{
    const dirs=[...at.dirs.values()].sort((a,b)=>a.n<b.n?-1:a.n>b.n?1:0);
    for(const d of dirs)h+=edTexFolderCard(d);
    for(const n of at.tex.slice(0,TX_MAXR))h+=edTexCard('data-t="'+esc(n)+'"',edTexPic(n),n.slice(n.lastIndexOf('/')+1),n+(own.has(n)?' (in this map)':''));
    status=TXL.stack.join(' › ')+': '+at.c+(at.tex.length>TX_MAXR?' - the first '+TX_MAXR+' of this folder shown: type to narrow':'');
  }
  if(!TXL.list)status+=(status?' · ':'')+(TXL.asked?'the paks\' list is coming...':'the paks\' textures are listed when the page is open in the Map Viewer window');
  $('edTxL').innerHTML=h;
  $('edTxN').textContent=status;
  edTexWatch();
}
// pictures are asked for only as their tiles come into view (after a render and a scroll)
function edTexWatch(){
  const L=$('edTxL');if(!L)return;
  const box=L.getBoundingClientRect(),top=box.top-200,bottom=box.bottom+200;
  for(const t of L.querySelectorAll('[data-th]')){
    const r=t.getBoundingClientRect();if(r.bottom<top)continue;if(r.top>bottom)break;
    const n=t.getAttribute('data-th');
    if(!TXL.thumb.has(n)&&!TXL.thWant.has(n)){TXL.thWant.add(n);TXL.thQueue.push(n);}}
  if(TXL.thQueue.length&&!TXL.thTimer)TXL.thTimer=setTimeout(edTexAskThumbs,60);
}
function edTexAskThumbs(){
  TXL.thTimer=0;
  while(TXL.thQueue.length){const some=TXL.thQueue.splice(0,TX_BATCH);
    if(!post('mohaa-edit-thumbs\n'+JSON.stringify(some)))for(const n of some)TXL.thWant.delete(n);}
}
window.MOHAA_EDIT_THUMBS=function(pics){
  for(const n in pics||{}){const url=String(pics[n]||'');
    if(url&&!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(url))continue;
    TXL.thumb.set(n,url);TXL.thWant.delete(n);}
  const L=$('edTxL');if(!L)return;
  for(const el of L.querySelectorAll('[data-th]')){const n=el.getAttribute('data-th');if(!TXL.thumb.has(n))continue;
    const url=TXL.thumb.get(n);
    if(url)el.outerHTML=edTexPic(n);else el.textContent='no picture';}
};
window.MOHAA_EDIT_TEXLIST=function(list,why){TXL.list=Array.isArray(list)?list.map(x=>String(x).toLowerCase()):null;TXL.asked=false;TXL.tree=null;
  if(why)flash(why);if($('edTxOv')&&$('edTxOv').style.display!=='none')edTexRender();};
function edTexChoose(n){
  const name=edTexName(n),el=$(TXL.target||'edTex');if(el)el.value=name;
  const e=TEXI.get(n);if((!e||e.standin)&&!TXL.want.has(n)&&post('mohaa-edit-tex\n'+n)){TXL.want.add(n);flash('Fetching '+name+' from the paks...');}
  if((TXL.target||'edTex')==='edTex')edTexApplyRun(name);
}
// A texture the map didn't use when the page was built has only a plain stand-in: no picture
// and none of its shader's words. Whichever way it got onto a surface (tool textures, Apply,
// a typed name, a new brush), the launcher is asked for it once.
function edTexMissing(){
  for(const t of TEX){
    if(!t.standin||t.sim||!/^textures\//.test(t.n)||TXL.want.has(t.n)||TXL.no.has(t.n))continue;
    if(post('mohaa-edit-tex\n'+t.n))TXL.want.add(t.n);}
}
// the launcher's picture for a texture: filled into its entry (the map's stand-in if a face
// already names it), then the scene built again so the faces use its size
window.MOHAA_EDIT_TEX=async function(name,b64){
  const n=String(name||'').toLowerCase();TXL.want.delete(n);
  try{const P=await decodePacket(String(b64||''));
    for(const t of P.tex||[]){let te=TEXI.get(t.n);
      if(te&&!te.standin)continue;
      if(!te){te={i:TEX.length};TEX.push(te);MAT.push(null);matFaces.push([]);}
      const i=te.i;Object.keys(te).forEach(k=>{if(k!=='i')delete te[k];});Object.assign(te,t,{i:i});delete te.b;delete te.gb;
      TEXI.set(t.n,te);MAT[i]=matOf(te);GLT[i]=colourTex(te.c||[0.5,0.5,0.5]);
      if(t.b!=null)TEXURL[i]=blobTexture(t.b,t.m,x=>{GLT[i]=x;},P);}
    // the scene is built again from the same text, so everything selected stays selected
    const keys=[...SEL],face=ED.face,only=ED.faceOnly,whole=ED.txBrush,picked=ED.faces,multi=ED.multi;
    edRebuild(ED.sel);
    if(keys.length){SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
      ED.face=face;ED.faceOnly=only;ED.txBrush=whole;ED.faces=picked;ED.multi=multi;edSelFaceShow();edPanel();}
    flash(edTexName(n)+' loaded');
  }catch(err){flash(edTexName(n)+' can\'t be shown: '+(err&&err.message||err));}
};
window.MOHAA_EDIT_TEX_FAIL=function(name,why){const n=String(name||'').toLowerCase();TXL.want.delete(n);
  // one the paks don't have isn't asked for again by itself; paks still loading are
  if(!/still loading/.test(String(why)))TXL.no.add(n);
  flash(edTexName(name)+': '+why);};

// =============================================================================
//  [05] PATCHES AND TERRAIN
// =============================================================================
// The same way as brushes: each change is a checked edit of the block's text, then the scene
// is built again from it. Only what changes is rewritten (a patch's texture and control
// points, a terrain block's origin, texture lines and heights); the rest stays as it was,
// such as a patch's header and a terrain vertex's other flags (maxdetail ...).
const edN6=x=>{const r=Math.round(x*1e6)/1e6;return String(Object.is(r,-0)?0:r);};
const edN9=x=>{const r=x.toFixed(9).replace(/\.?0+$/,'');return r==='-0'?'0':r;};
const edTexOk=tx=>{if(!/^[^\s"(){}]+$/.test(tx||''))throw new Error('a texture name without spaces, quotes or brackets');return tx;};
function edPrimOf(kind){if(!ED.sel)return null;const e=MAP.ents[ED.sel.ei];const pr=e&&e.prims[ED.sel.bn];return pr&&pr.kind===kind?pr:null;}
function edPatch(){return edPrimOf(1);}
function edTerr(){return edPrimOf(2);}
function edSkipWs(s,i){while(i<s.length){if(/\s/.test(s[i])){i++;continue;}if(s[i]==='/'&&s[i+1]==='/'){const n=s.indexOf('\n',i);i=n<0?s.length:n+1;continue;}break;}return i;}
// a ( ) or { } group starting at s[i]: the index just past its closer
function edGroup(s,i){const o=s[i],c=o==='('?')':o==='{'?'}':'';if(!c)throw new Error('the block isn\'t laid out as expected');
  let d=0;for(let k=i;k<s.length;k++){if(s[k]===o)d++;else if(s[k]===c&&!--d)return k+1;}throw new Error('the block\'s brackets don\'t close');}
function edWord(s,i){const a=edSkipWs(s,i);let b=a;while(b<s.length&&!/[\s(){}]/.test(s[b]))b++;if(b===a)throw new Error('the block isn\'t laid out as expected');return[a,b];}
// a new block at the end of an entity (the world unless a brush entity is given)
function edAddBlock(ei,text,label,what){
  const e=MAP.ents[ei],end=D.srcText.lastIndexOf('}',e.te-1);
  if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
  edDo(end,'','// '+label+' '+e.prims.length+' (Map Editor)\n'+text+'\n',{ei:ei,bn:e.prims.length},what);
}
function edReplace(pr,ins,what){
  const del=D.srcText.slice(pr.ts,pr.te);
  if(ins===del){flash('No change');return;}
  edDo(pr.ts,del,ins,{ei:ED.sel.ei,bn:ED.sel.bn},what);
}
function edDeletePrim(pr,what){edDo(pr.ts,D.srcText.slice(pr.ts,pr.te),'',null,what);}
function edNewSpot(){
  const a=camAxes(),L=4096,e=vadd(cam.pos,vscale(a.f,L));let p=vadd(cam.pos,vscale(a.f,256));
  try{const t=pgTrace(cam.pos,e,[0,0,0],[0,0,0],false);if(t&&!t.startsolid&&t.f<1)p=vadd(cam.pos,vscale(a.f,t.f*L));}catch(_e){}
  return p;
}
function edTexSize(tx){const te=TEXI.get('textures/'+String(tx).toLowerCase());return[(te&&!te.standin&&te.w)||256,(te&&!te.standin&&te.h)||256];}

// ---- patches -----------------------------------------------------------------------------
// The control points as the .map holds them: w rows of h points, each x y z s t.
function edPatchData(pr){const d=pr.d;return{w:d.w,h:d.h,tex:d.tex,pts:Array.from(d.pts)};}
function edPatchParts(txt){
  const m=/patchdef[23]/i.exec(txt);if(!m)throw new Error('not a patch');
  let i=edSkipWs(txt,m.index+m[0].length);if(txt[i]!=='{')throw new Error('the patch isn\'t laid out as expected');
  const[t0,t1]=edWord(txt,i+1);
  const h0=edSkipWs(txt,t1),h1=edGroup(txt,h0);
  const m0=edSkipWs(txt,h1),m1=edGroup(txt,m0);
  return{t0:t0,t1:t1,m0:m0,m1:m1};
}
function edPatchMatrix(P){
  const rows=[];
  for(let j=0;j<P.w;j++){const r=[];for(let i=0;i<P.h;i++){const o=(j*P.h+i)*5;r.push('( '+[0,1,2,3,4].map(k=>edN6(P.pts[o+k])).join(' ')+' )');}rows.push('( '+r.join(' ')+' )');}
  return '(\n'+rows.join('\n')+'\n)';
}
function edPatchCheck(P){
  edTexOk(P.tex);
  if(P.w<3||P.h<3||!(P.w&1)||!(P.h&1)||P.w>129||P.h>129)throw new Error('a patch has 3 to 129 control points each way, an odd number');
  for(let k=0;k<P.pts.length;k++){const v=P.pts[k];if(!isFinite(v))throw new Error('a control point isn\'t a number');
    if(k%5<3&&Math.abs(v)>WMAX)throw new Error('a control point outside -65536 to 65536');}
}
function edPatchText(P){return '{\npatchDef2\n{\n'+P.tex+'\n( '+P.w+' '+P.h+' 0 0 0 )\n'+edPatchMatrix(P)+'\n}\n}';}
// the matrix with only the points that changed written again, so the rest keeps its text
function edPatchSplice(m,P){
  const re=/\(([^()]*)\)/g;let k=0,out='',last=0,x;
  while((x=re.exec(m))){const o=k*5,was=x[1].trim().split(/\s+/).map(Number),cur=P.pts.slice(o,o+5);
    if(cur.length===5&&cur.some((v,i)=>v!==was[i])){out+=m.slice(last,x.index)+'( '+cur.map(edN6).join(' ')+' )';last=x.index+x[0].length;}
    k++;}
  if(k!==P.w*P.h)return null;
  return out+m.slice(last);
}
function edSetPatch(P,what){
  const pr=edPatch();if(!pr)throw new Error('select a patch first');
  edPatchCheck(P);
  const t=D.srcText.slice(pr.ts,pr.te),q=edPatchParts(t),m=t.slice(q.m0,q.m1);
  const mm=(P.w===pr.d.w&&P.h===pr.d.h&&edPatchSplice(m,P))||edPatchMatrix(P);
  edReplace(pr,t.slice(0,q.t0)+(P.tex===pr.d.tex?t.slice(q.t0,q.t1):P.tex)+t.slice(q.t1,q.m0)+mm+t.slice(q.m1),what);
}
// texture coordinates: "natural" (texels the size of the scale given, along the control
// net, as a brush face at that scale) or "fit" (the texture once across each way)
function edPatchTex(P,mode,scale){
  const [tw,th]=edTexSize(P.tex),pt=(j,i)=>{const o=(j*P.h+i)*5;return[P.pts[o],P.pts[o+1],P.pts[o+2]];};
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++){
    const o=(j*P.h+i)*5;
    if(mode==='fit'){P.pts[o+3]=j/(P.w-1);P.pts[o+4]=i/(P.h-1);continue;}
    let s=0,t=0;for(let k=1;k<=j;k++)s+=dist(pt(k-1,i),pt(k,i));for(let k=1;k<=i;k++)t+=dist(pt(j,k-1),pt(j,k));
    P.pts[o+3]=s/(tw*scale);P.pts[o+4]=t/(th*scale);}
  return P;
}
// which way a patch faces: its control net's rows (the .map's outer lists) crossed with its
// columns, as q3map's normals come out in the game's .bsp files (checked on m4l0 and mohdm6:
// 1,114 of 1,116 patch squares). The middle of the net, or its first square if that is flat.
function edPatchFacing(P){
  const pt=(j,i)=>{const o=(j*P.h+i)*5;return[P.pts[o],P.pts[o+1],P.pts[o+2]];};
  const at=(j,i)=>{const a=vsub(pt(Math.min(P.w-1,j+1),i),pt(Math.max(0,j-1),i)),b=vsub(pt(j,Math.min(P.h-1,i+1)),pt(j,Math.max(0,i-1)));return vcross(a,b);};
  for(const[j,i]of[[(P.w-1)/2,(P.h-1)/2],[0,0],[P.w-1,P.h-1]]){const n=at(j,i),l=Math.hypot(n[0],n[1],n[2]);if(l>1e-6)return n.map(x=>x/l);}
  return null;
}
// a new patch's control points: a shape in the box mn + size (each faces out: up, or away
// from its middle; Flip turns it round)
function edPatchShape(shape,mn,sz,tex){
  const r2=Math.SQRT2,P={tex:tex,w:3,h:3,pts:[]};
  const put=(x,y,z)=>P.pts.push(x,y,z,0,0);
  const arc=(n,a0,a1)=>{const out=[];for(let j=0;j<n;j++){const a=(a0+(a1-a0)*j/(n-1))*Math.PI/180,k=(j&1)?r2:1;out.push([Math.cos(a)*k,Math.sin(a)*k]);}return out;};
  const c=[mn[0]+sz[0]/2,mn[1]+sz[1]/2];
  if(shape==='flat'){for(let j=0;j<3;j++)for(let i=0;i<3;i++)put(mn[0]+sz[0]*j/2,mn[1]+sz[1]*i/2,mn[2]);}
  else if(shape==='wallx'){for(let j=0;j<3;j++)for(let i=0;i<3;i++)put(mn[0]+sz[0]*j/2,mn[1],mn[2]+sz[2]*(2-i)/2);}
  else if(shape==='wally'){for(let j=0;j<3;j++)for(let i=0;i<3;i++)put(mn[0],mn[1]+sz[1]*(2-j)/2,mn[2]+sz[2]*(2-i)/2);}
  else if(shape==='cyl'){P.w=9;for(const[ca,sa] of arc(9,0,360))for(let i=0;i<3;i++)put(c[0]+ca*sz[0]/2,c[1]+sa*sz[1]/2,mn[2]+sz[2]*i/2);}
  else if(shape==='sphere'||shape==='dome'){
    // a ring round (as the cylinder's) times a curve from pole to pole (a sphere) or from the
    // rim to the top (a dome), each point the two arcs' product
    const mer=shape==='sphere'?arc(5,-90,90):arc(3,0,90),zc=shape==='sphere'?mn[2]+sz[2]/2:mn[2],hz=shape==='sphere'?sz[2]/2:sz[2];
    P.w=9;P.h=mer.length;
    for(const[ca,sa] of arc(9,0,360))for(const[mc,ms] of mer)put(c[0]+ca*mc*sz[0]/2,c[1]+sa*mc*sz[1]/2,zc+ms*hz);}
  else if(shape==='archx'){P.w=5;for(const[ca,sa] of arc(5,180,0))for(let i=0;i<3;i++)put(c[0]+ca*sz[0]/2,mn[1]+sz[1]*i/2,mn[2]+sa*sz[2]);}
  else if(shape==='archy'){P.w=5;for(const[ca,sa] of arc(5,0,180))for(let i=0;i<3;i++)put(mn[0]+sz[0]*i/2,c[1]+ca*sz[1]/2,mn[2]+sa*sz[2]);}
  else throw new Error('pick a shape');
  return edPatchTex(P,'natural',0.5);
}
function edPatchOpNew(){
  const sz=edVec('edPNs');const shape=$('edPShape').value;
  if(sz.some((v,k)=>v<0||(v===0&&!(shape==='flat'&&k===2)&&!(shape==='wallx'&&k===1)&&!(shape==='wally'&&k===0))))throw new Error('the size must be more than 0 each way the shape uses');
  const p=edNewSpot(),g=snapG(),snap=v=>Math.round(v/g)*g;
  const mn=[snap(p[0]-sz[0]/2),snap(p[1]-sz[1]/2),snap(p[2])];
  const P=edPatchShape(shape,mn,sz,edTexOk(($('edTex').value||'').trim()||'common/caulk'));edPatchCheck(P);
  const ent=ED.sel&&ED.sel.ei>0&&!isWorldlike(ED.sel.ei)&&ED.into?ED.sel.ei:0;
  edAddBlock(ent,edPatchText(P),'patch','New patch ('+P.w+' x '+P.h+' points) at '+mn.map(fmt).join(' '));
}
function edPatchPoint(P){const j=ED.pp?ED.pp[0]:0,i=ED.pp?ED.pp[1]:0;return(j<P.w&&i<P.h)?[j,i]:[0,0];}
function edPatchOpPoint(){
  const P=edPatchData(edPatch());const j=num($('edPj').value,0,P.w-1)|0,i=num($('edPi').value,0,P.h-1)|0;
  const v=edVec('edPv'),o=(j*P.h+i)*5;P.pts[o]=v[0];P.pts[o+1]=v[1];P.pts[o+2]=v[2];
  P.pts[o+3]=num($('edPs').value,-1e6,1e6);P.pts[o+4]=num($('edPt').value,-1e6,1e6);
  ED.pp=[j,i];edSetPatch(P,'Point '+j+' '+i+' set');
}
function edPatchOpMove(copy){
  const pr=edPatch(),P=edPatchData(pr),d=edVec('edPMv');if(!d[0]&&!d[1]&&!d[2])throw new Error('type how far to move it');
  const what=copy?'all':$('edPApply').value,[pj,pi]=edPatchPoint(P);
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++){
    if(what==='point'&&(j!==pj||i!==pi))continue;if(what==='row'&&j!==pj)continue;if(what==='col'&&i!==pi)continue;
    const o=(j*P.h+i)*5;for(let k=0;k<3;k++)P.pts[o+k]+=d[k];}
  if(copy){edPatchCheck(P);edAddBlock(ED.sel.ei,edPatchText(P),'patch','Patch copied, moved '+d.map(fmt).join(' '));return;}
  edSetPatch(P,(what==='all'?'Patch':what==='point'?'Point':what==='row'?'Row '+pj:'Column '+pi)+' moved '+d.map(fmt).join(' '));
}
function edPatchOpTurn(){
  const P=edPatchData(edPatch());let mn=[Infinity,Infinity],mx=[-Infinity,-Infinity];
  for(let o=0;o<P.pts.length;o+=5)for(let k=0;k<2;k++){mn[k]=Math.min(mn[k],P.pts[o+k]);mx[k]=Math.max(mx[k],P.pts[o+k]);}
  const cx=(mn[0]+mx[0])/2,cy=(mn[1]+mx[1])/2;
  for(let o=0;o<P.pts.length;o+=5){const x=P.pts[o]-cx,y=P.pts[o+1]-cy;P.pts[o]=cx-y;P.pts[o+1]=cy+x;}
  edSetPatch(P,'Patch turned 90 degrees round its middle');
}
function edPatchOpFlip(){
  const P=edPatchData(edPatch()),q=P.pts.slice();
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++)for(let k=0;k<5;k++)P.pts[(j*P.h+i)*5+k]=q[(j*P.h+(P.h-1-i))*5+k];
  edSetPatch(P,'Patch flipped (it faces the other way)');
}
function edPatchOpTex(){
  const P=edPatchData(edPatch());P.tex=edTexOk(($('edTex').value||'').trim());
  const m=$('edPTm').value;if(m!=='keep')edPatchTex(P,m,num($('edPTs').value,0.001,1000));
  edSetPatch(P,'Patch texture '+P.tex+(m==='keep'?'':' ('+m+')'));
}
function edPatchOpDelete(){edDeletePrim(edPatch(),'Patch deleted');}

// ---- terrain -----------------------------------------------------------------------------
// A terrainDef: W x H vertices 64 units apart (8 per 512-unit patch, so 8k+1 each way), an
// origin, one texture line per patch corner and a height with two ( ) flag groups per vertex
// (the first and second triangle of the square it starts: nodraw cuts a hole).
const TER_STEP=64;
function edTerrParts(txt){
  const m=/terraindef/i.exec(txt);if(!m)throw new Error('not a terrain block');
  let i=edSkipWs(txt,m.index+m[0].length);if(txt[i]!=='{')throw new Error('the terrain block isn\'t laid out as expected');
  const w=[];let at=i+1;for(let k=0;k<6;k++){const r=edWord(txt,at);w.push(r);at=r[1];}
  const c0=edSkipWs(txt,at),c1=edGroup(txt,c0),e0=edSkipWs(txt,c1),e1=edGroup(txt,e0);
  return{W:parseInt(txt.slice(w[0][0],w[0][1]),10),H:parseInt(txt.slice(w[1][0],w[1][1]),10),o0:w[3][0],o1:w[5][1],c0:c0,c1:c1,e0:e0,e1:e1};
}
function edTerrData(pr){
  const t=D.srcText.slice(pr.ts,pr.te),q=edTerrParts(t),V=[];
  const s0=q.e0+1,s=t.slice(s0,q.e1-1);let i=0;
  while((i=edSkipWs(s,i))<s.length){
    const[a,b]=edWord(s,i);const h=parseFloat(s.slice(a,b));if(!isFinite(h))throw new Error('a terrain height isn\'t a number');
    i=b;let end=b;const g=[];while((i=edSkipWs(s,i))<s.length&&s[i]==='('){const e=edGroup(s,i);g.push(s.slice(i+1,e-1).trim().split(/\s+/).filter(Boolean));i=end=e;}
    while(g.length<2)g.push([]);V.push({h:h,g:g,h0:h,g0:JSON.stringify(g),a:s0+a,b:s0+end});}
  if(V.length!==q.W*q.H)throw new Error('the terrain block has '+V.length+' heights for '+q.W+' x '+q.H+' vertices');
  const cl=[],cl0=[],cs=t.slice(q.c0+1,q.c1-1),re=/\(([^()]*)\)/g;let x;
  while((x=re.exec(cs))){const c=x[1].trim().split(/\s+/);cl.push(c);cl0.push({s:c.join(' '),a:q.c0+1+x.index,b:q.c0+1+x.index+x[0].length});}
  return{txt:t,q:q,W:q.W,H:q.H,org:pr.d.org.slice(),org0:pr.d.org.slice(),V:V,cl:cl,cl0:cl0};
}
const edHole=(v,s)=>v.g[s].some(x=>/^(nodraw|invisible)$/i.test(x));   // EA's two kinds of hole
function edTerrCheck(T){
  if((T.W-1)%8||(T.H-1)%8||T.W<9||T.H<9||T.W>257||T.H>257)throw new Error('a terrain block is 9, 17, 25 ... 257 vertices each way');
  for(let k=0;k<2;k++){
    if(T.org[k]%TER_STEP)throw new Error('a terrain block\'s x and y are on the 64-unit grid (the .bsp stores them so)');
    const a=T.org[k]/TER_STEP,b=a+((k?T.H:T.W)-1)-8;
    if(a<-128||b>127)throw new Error('a terrain block stays inside -8192 to 8192 on x and y (the .bsp stores where each patch is in one signed byte of 64-unit steps)');}
  for(const v of T.V){if(!isFinite(v.h))throw new Error('a terrain height isn\'t a number');if(Math.abs(T.org[2]+v.h)>32000)throw new Error('a terrain height past 32000 (the .bsp stores the patch\'s base in 16 bits)');}
}
// patches whose heights span more than the .bsp can hold (each patch's heights are bytes
// times 2 above its lowest point: 510 at most)
function edTerrSpan(T){let n=0,worst=0;
  for(let pj=0;pj<T.H-1;pj+=8)for(let pi=0;pi<T.W-1;pi+=8){let lo=Infinity,hi=-Infinity;
    for(let b=0;b<9;b++)for(let a=0;a<9;a++){const h=T.V[(pj+b)*T.W+pi+a].h;lo=Math.min(lo,h);hi=Math.max(hi,h);}
    if(hi-lo>510){n++;worst=Math.max(worst,hi-lo);}}
  return{n:n,worst:worst};}
function edTerrHeights(T){
  return '{\n'+T.V.map(v=>'\t\t\t'+v.h.toFixed(6)+' '+edGroups(v)).join('\n')+'\n\t\t}';
}
function edTerrCorners(T){return '{\n'+T.cl.map(c=>'\t\t\t0 0 ( '+c.join(' ')+' )').join('\n')+'\n\t\t}';}
const edGroups=v=>v.g.map(x=>'( '+x.join(' ')+(x.length?' ':'')+')').join(' ');
// the block's text with only what changed written again (its origin, a texture line, a
// vertex's height and flags), so everything else keeps its own text
function edTerrText(T){
  const t=T.txt,q=T.q,rep=[];
  if(T.org.some((v,k)=>v!==T.org0[k]))rep.push([q.o0,q.o1,T.org.map(v=>v.toFixed(6)).join(' ')]);
  T.cl.forEach((c,k)=>{const o=T.cl0[k];if(o&&c.join(' ')!==o.s)rep.push([o.a,o.b,'( '+c.join(' ')+' )']);});
  for(const v of T.V)if(v.h!==v.h0||JSON.stringify(v.g)!==v.g0)rep.push([v.a,v.b,v.h.toFixed(6)+' '+edGroups(v)]);
  rep.sort((a,b)=>a[0]-b[0]);
  let out='',at=0;for(const[a,b,s]of rep){out+=t.slice(at,a)+s;at=b;}
  return out+t.slice(at);
}
function edTerrNewText(W,H,org,tex,hs){
  const nc=((W-1)/8+1)*((H-1)/8+1),cl=[];for(let k=0;k<nc;k++)cl.push([tex,'0','0','0.00',String(edTexSize(tex)[0]),'1','1','0','0','0']);
  const V=[];for(let k=0;k<W*H;k++)V.push({h:hs?hs[k]:0,g:[[],[]]});
  for(const c of cl)edTerrLayTaken(c,tex,org,org);
  const T={W:W,H:H,org:org,V:V,cl:cl};edTerrCheck(T);
  return '{\nterrainDef\n{\n'+W+' '+H+' 0\n'+org.map(v=>v.toFixed(6)).join(' ')+'\n\t\t'+edTerrCorners(T)+'\n\t\t'+edTerrHeights(T)+'\n}\n}';
}
function edSetTerr(T,what){
  const pr=edTerr();if(!pr)throw new Error('select a terrain block first');
  edTerrCheck(T);const sp=edTerrSpan(T);
  edReplace(pr,edTerrText(T),what+(sp.n?' - '+sp.n+(sp.n===1?' patch spans':' patches span')+' more than 510 in height (up to '+fmt(sp.worst)+'): a .bsp holds 510 above each patch\'s lowest point':''));
}
function edTerrVert(T){const v=ED.tv||[0,0];return[Math.min(T.W-1,Math.max(0,v[0])),Math.min(T.H-1,Math.max(0,v[1]))];}
function edTerrRect(T,pfx,maxI,maxJ){
  const a=[num($(pfx+'0').value,0,maxI)|0,num($(pfx+'1').value,0,maxJ)|0],b=[num($(pfx+'2').value,0,maxI)|0,num($(pfx+'3').value,0,maxJ)|0];
  return[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
}
function edTerrOpHeights(){
  const T=edTerrData(edTerr()),[i0,j0,i1,j1]=edTerrRect(T,'edTr',T.W-1,T.H-1),v=num($('edThV').value,-32000,32000),add=$('edThM').value==='add';
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=T.V[j*T.W+i];x.h=add?x.h+v:v;}
  edSetTerr(T,'Heights '+(add?'raised by ':'set to ')+fmt(v)+' on '+(i1-i0+1)*(j1-j0+1)+' vertices');
}
function edTerrOpHill(){
  const T=edTerrData(edTerr()),[ci,cj]=edTerrVert(T),r=num($('edThR').value,1,1e5),a=num($('edThA').value,-32000,32000),shape=$('edThS').value;
  let n=0;
  for(let j=0;j<T.H;j++)for(let i=0;i<T.W;i++){const d=Math.hypot(i-ci,j-cj)*TER_STEP;if(d>r)continue;
    const f=shape==='flat'?1:shape==='cone'?1-d/r:(1+Math.cos(Math.PI*d/r))/2;
    const x=T.V[j*T.W+i];x.h=Math.round((x.h+a*f)*100)/100;n++;}
  edSetTerr(T,'Raised by '+fmt(a)+' ('+shape+') within '+fmt(r)+' of vertex '+ci+' '+cj+' ('+n+' vertices)');
}
function edTerrOpSmooth(){
  const T=edTerrData(edTerr()),[i0,j0,i1,j1]=edTerrRect(T,'edTr',T.W-1,T.H-1),old=T.V.map(v=>v.h);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){let s=0,c=0;
    for(const[di,dj]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj;if(a<0||b<0||a>=T.W||b>=T.H)continue;s+=old[b*T.W+a];c++;}
    T.V[j*T.W+i].h=Math.round(s/c*100)/100;}
  edSetTerr(T,'Smoothed '+(i1-i0+1)*(j1-j0+1)+' vertices');
}
function edTerrOpHoles(on){
  const T=edTerrData(edTerr()),[i0,j0,i1,j1]=edTerrRect(T,'edTq',T.W-2,T.H-2);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const v=T.V[j*T.W+i];
    for(let s=0;s<2;s++){v.g[s]=v.g[s].filter(x=>!/^(nodraw|invisible)$/i.test(x));if(on)v.g[s].push('nodraw');}}
  edSetTerr(T,(on?'Hole cut in ':'Filled ')+(i1-i0+1)*(j1-j0+1)+' squares');
}
function edTerrOpTex(){
  const T=edTerrData(edTerr()),tx=edTexOk(($('edTex').value||'').trim());
  const sh=[edNumOf('edTs0',-1e6,1e6),edNumOf('edTs1',-1e6,1e6)],rot=edNumOf('edTrot',-3600,3600),sc=[edNumOf('edTk0',-1e3,1e3),edNumOf('edTk1',-1e3,1e3)];
  if(!sc[0]||!sc[1])throw new Error('a scale can\'t be 0');
  for(const c of T.cl){while(c.length<7)c.push('0');c[0]=tx;c[1]=edN6(sh[0]);c[2]=edN6(sh[1]);c[3]=edN6(rot);c[5]=edN6(sc[0]);c[6]=edN6(sc[1]);}
  edSetTerr(T,'Terrain texture '+tx);
}
function edTerrOpMove(copy){
  const pr=edTerr(),T=edTerrData(pr),d=edVec('edTMv');if(!d[0]&&!d[1]&&!d[2])throw new Error('type how far to move it');
  if(d[0]%TER_STEP||d[1]%TER_STEP)throw new Error('a terrain block moves in 64-unit steps on x and y');
  T.org=vadd(T.org,d);
  if(copy){edTerrCheck(T);edAddBlock(ED.sel.ei,edTerrText(T),'terrain','Terrain copied, moved '+d.map(fmt).join(' '));return;}
  edSetTerr(T,'Terrain moved '+d.map(fmt).join(' '));
}
function edTerrOpNew(){
  const nx=num($('edTNx').value,1,32)|0,ny=num($('edTNy').value,1,32)|0,p=edNewSpot(),W=nx*8+1,H=ny*8+1;
  const org=[Math.round((p[0]-nx*256)/TER_STEP)*TER_STEP,Math.round((p[1]-ny*256)/TER_STEP)*TER_STEP,Math.round(p[2])];
  edAddBlock(0,edTerrNewText(W,H,org,edTexOk(($('edTex').value||'').trim()||'common/caulk')),'terrain','New terrain '+W+' x '+H+' at '+org.map(fmt).join(' '));
}
function edTerrOpDelete(){edDeletePrim(edTerr(),'Terrain deleted');}

// ---- picking a control point or vertex from the click ------------------------------------------
function edNearPoint(){
  const h=lastHit;if(!h||!h.point||h.prim<0||!ED.sel)return;
  const r=SC.prims[h.prim];if(!r||r.ent!==ED.sel.ei||r.bn!==ED.sel.bn)return;
  const pr=MAP.ents[r.ent].prims[r.bn];if(!pr)return;const p=h.point;
  if(pr.kind===1){const d=pr.d;let best=Infinity;
    for(let j=0;j<d.w;j++)for(let i=0;i<d.h;i++){const o=(j*d.h+i)*5,q=Math.hypot(d.pts[o]-p[0],d.pts[o+1]-p[1],d.pts[o+2]-p[2]);if(q<best){best=q;ED.pp=[j,i];}}}
  else if(pr.kind===2){const d=pr.d;ED.tv=[Math.min(d.W-1,Math.max(0,Math.round((p[0]-d.org[0])/TER_STEP))),Math.min(d.H-1,Math.max(0,Math.round((p[1]-d.org[1])/TER_STEP)))];}
}
// the selected patch's control net and point, or the terrain vertex, drawn over the view
// the compiler's leak trail (from the void to the entity it reached), in red
function edLeakLines(H){
  const p=ED.leak;if(!p||p.length<2)return;
  for(let k=1;k<p.length;k++)H.push(p[k-1][0],p[k-1][1],p[k-1][2],1,0.15,0.15,1,p[k][0],p[k][1],p[k][2],1,0.15,0.15,1);
}
window.MOHAA_EDIT_LEAK=function(pts){
  ED.leak=Array.isArray(pts)?pts.filter(v=>Array.isArray(v)&&v.length===3&&v.every(isFinite)).slice(0,2000):null;
  lineDirty=true;requestDraw();
  if(ED.leak&&ED.leak.length){const a=ED.leak[0];
    flash('The map leaks: the red line runs from the void ('+a.map(fmt).join(' ')+') to the entity it reached; the gap is where it crosses the outer walls');}
};
// A selected brush also shows a yellow line where its sides cut the surfaces of the world (the
// page draws the outline itself: purple where hidden, red, cyan on another brush's edge).
let edSelCache={key:'',Y:[],P:[]};
function edSelBehind(H){
  const lists=[];let other=false;
  for(const k of SEL){if(k[0]!=='p'){other=true;continue;}
    const r=SC.prims[+k.slice(1)],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];
    if(!pr||pr.kind!==0||!pr.d||!pr.d.faces||!pr.d.faces.length){other=true;continue;}
    // (where it is drawn: turned by its entity's angles, moved in Modify, or a door that has swung)
    const X=r.ent>0?doorXf(r.ent):null;
    if(lists.length<24)lists.push(X?pr.d.faces.map(f=>({p:[0,3,6].flatMap(i=>xfP(X,f.p.slice(i,i+3)))})):pr.d.faces);else other=true;}
  if(!lists.length||other)return;
  const key=lists.map(fs=>fs.map(f=>f.p.join(',')).join(';')).join('|');
  if(edSelCache.key!==key||edSelCache.sc!==SC){
    const P=[];for(const fs of lists)facesEdges(P,fs,[0,0,0,1]);
    let Y=[];try{Y=edIntersectLines(P.__f||[]);}catch(err){console.error(err);}
    edSelCache={key:key,sc:SC,Y:Y,P:P};}
  const P=edSelCache.P;
  for(let k=0;k<edSelCache.Y.length;k++)edYel.push(edSelCache.Y[k]);}
function edMarks(){
  edBeh=[];edYel=[];
  const H=[],L=[];if(typeof MAP==='undefined'||!MAP)return{H:H,L:L};
  try{edNewLines(L);}catch(_e){}
  if(!EON()){edLeakLines(H);return{H:H,L:L};}
  if(ED.prev){for(let k=0;k<ED.prev.H.length;k++)H.push(ED.prev.H[k]);for(let k=0;k<ED.prev.L.length;k++)L.push(ED.prev.L[k]);
    // the same outline in purple, drawn only where the world is in front of it
    if(ED.prev.beh)for(let k=0;k<ED.prev.H.length;k+=7)edBeh.push(ED.prev.H[k],ED.prev.H[k+1],ED.prev.H[k+2],ED_PURPLE[0],ED_PURPLE[1],ED_PURPLE[2],ED_PURPLE[3]);
    if(ED.prev.faces){if(!ED.prev.Y){try{ED.prev.Y=edIntersectLines(ED.prev.faces);}catch(err){console.error(err);ED.prev.Y=[];}}
      for(let k=0;k<ED.prev.Y.length;k++)H.push(ED.prev.Y[k]);}}
  if(!(ED.prev&&ED.prev.beh))try{edSelBehind(H);}catch(err){console.error(err);}
  if(!EDDRAG)try{edCornerMarks(L);}catch(_e){}
  if(!EDDRAG)try{edTerrPickedMarks(H);}catch(_e){}
  if(!ED.sel){edLeakLines(H);return{H:H,L:L};}
  const pr=MAP.ents[ED.sel.ei]&&MAP.ents[ED.sel.ei].prims[ED.sel.bn];if(!pr){edLeakLines(H);return{H:H,L:L};}
  const sc=hexRGB(TH.sel),line=(A,a,b,c)=>A.push(a[0],a[1],a[2],c[0],c[1],c[2],c[3],b[0],b[1],b[2],c[0],c[1],c[2],c[3]);
  const cross=(A,p,r,c)=>{for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=r;b[k]+=r;line(A,a,b,c);}};
  const hot=[sc[0],sc[1],sc[2],1],dim=[1,1,1,0.55];
  edLeakLines(H);
  if(pr.kind===1){const d=pr.d,pt=(j,i)=>{const o=(j*d.h+i)*5;return[d.pts[o],d.pts[o+1],d.pts[o+2]];};
    for(let j=0;j<d.w;j++)for(let i=0;i<d.h;i++){if(j+1<d.w)line(L,pt(j,i),pt(j+1,i),dim);if(i+1<d.h)line(L,pt(j,i),pt(j,i+1),dim);cross(L,pt(j,i),3,dim);}
    const[j,i]=ED.pp&&ED.pp[0]<d.w&&ED.pp[1]<d.h?ED.pp:[0,0];cross(H,pt(j,i),10,hot);}
  else if(pr.kind===2){const d=pr.d,[i,j]=ED.tv?[Math.min(d.W-1,ED.tv[0]),Math.min(d.H-1,ED.tv[1])]:[0,0];
    const p=[d.org[0]+i*TER_STEP,d.org[1]+j*TER_STEP,d.org[2]+d.heights[j*d.W+i]];cross(H,p,16,hot);line(H,p,[p[0],p[1],p[2]+48],hot);}
  return{H:H,L:L};
}
const _rebuildLines=rebuildLines;
rebuildLines=function(){
  let M=null;try{M=edMarks();}catch(err){console.error(err);}
  window.__edBehind=null;window.__edYellow=null;
  if(!gl||!M||(!M.H.length&&!M.L.length&&!edBeh.length&&!edYel.length))return _rebuildLines.apply(this,arguments);
  // the page's lines as it uploads them (its selection's first), then again with these added
  const bd=gl.bufferData;let got=null;
  gl.bufferData=function(t,data,u){if(t===gl.ARRAY_BUFFER&&data instanceof Float32Array&&!got)got=data;return bd.call(gl,t,data,u);};
  try{_rebuildLines.apply(this,arguments);}finally{gl.bufferData=bd;}
  const a=got?Array.from(got.subarray(0,lineVerts*7)):[],h=hotVerts*7;
  const out=M.H.concat(a.slice(0,h),a.slice(h),M.L),nb=edBeh.length/7;
  const ny=edYel.length/7,all=(nb||ny)?out.concat(edBeh,edYel):out;
  gl.bindBuffer(gl.ARRAY_BUFFER,B.line);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(all),gl.DYNAMIC_DRAW);
  lineVerts=out.length/7;hotVerts+=M.H.length/7;window.__edBehind=nb?{s:lineVerts,n:nb}:null;window.__edYellow=ny?{s:lineVerts+nb,n:ny}:null;
};

// =============================================================================
//  [06] EDITING IN THE VIEW
// =============================================================================
// editing in the view: draw, resize, move, clip, terrain
// The Editor section's tools, used with the mouse in the 3D view as MOHRadiant's are in its
// 2D views: drag out a brush, pull its faces, slide it, cut it on a line, and paint or shape
// terrain. Every drag is shown as outlines while the mouse moves and written to the map's
// text once, on release (one Undo step). Coordinates snap to the view's grid size (the Grid
// slider, 8 at first, whether the grid is drawn or not).
// the shapes Draw brush makes: brushes, then curved patches (sides for the n-sided ones)
// id, menu label, name in messages, menu group, and (for most) what the shape is for. The
// menu shows the groups in the order they first appear here
const ED_SHAPES=[
  ['box','box','box','Basic solids (single brush)'],
  ['freehand','freehand shape (draw any outline)','freehand shape','Basic solids (single brush)','Draw any outline corner by corner, or trace it with the button held, then set its depth. An outline with inward corners is made of several brushes'],
  ['prism','polygon prism / cylinder (n sides)','prism','Basic solids (single brush)','A round or many-sided column of one brush'],
  ['chamfer','chamfered / bevelled cylinder (n sides)','chamfered cylinder','Basic solids (single brush)','A cylinder with its top and bottom rims cut at 45 degrees: pillars, oil drums, bollards'],
  ['bevel','bevelled box','bevelled box','Basic solids (single brush)','A box with its edges cut at 45 degrees: pillars, crates, concrete barriers'],
  ['pyramid','pyramid / cone (n sides, point top)','pyramid','Basic solids (single brush)'],
  ['frustum','frustum (n sides, flat top)','frustum','Basic solids (single brush)','A pyramid or cone with its top cut off flat: bunker roofs, pillboxes, pedestals'],
  ['bipyramid','octahedron / diamond (n sides)','diamond','Basic solids (single brush)','Two pyramids base to base: finials, light fittings, rocks'],
  ['spike','spike / tetrahedron','spike','Basic solids (single brush)','Four faces (three sides and a base); with a flat top, the dragon\'s teeth anti-tank obstacles'],
  ['bsphere','sphere (n-sided brush)','sphere','Basic solids (single brush)'],
  ['capsule','capsule / pill (n sides)','capsule','Basic solids (single brush)','A cylinder with a rounded dome on both ends'],
  ['twisted','twisted / tapered prism (n sides)','twisted prism','Basic solids (single brush)','A prism whose top is turned or scaled against its base (a brush stays convex, so the twisted sides are flat facets)'],
  ['pipe','hollow cylinder / pipe (n brushes)','hollow cylinder','Hollow and compound solids','A tall round wall with a set thickness, with or without end caps'],
  ['ring','hollow ring / tube (n brushes)','ring','Hollow and compound solids','A round wall of n pieces: wells, round bunkers, thick pipes'],
  ['btorus','torus / donut (n brushes)','brush torus','Hollow and compound solids','A solid ring made of brushes, so it collides without clip brushes'],
  ['star','star / gear prism (n brushes)','star','Hollow and compound solids','A middle prism with a point or tooth on each side: machinery, clock towers, medallions'],
  ['wedge','wedge / ramp (low end, landing)','wedge','Ramps and stairs','A ramp; a low end above 0 makes a truncated wedge, a flat top a landing at the high end'],
  ['ramp3','ramp on 3 sides (half frustum)','three-sided ramp','Ramps and stairs','Slopes on three sides up to a flat top; the back stands straight up at the high end'],
  ['cornerout','corner ramp, outer','outer corner ramp','Ramps and stairs','Where two ramps meet round an outside corner: it rises toward the high corner'],
  ['cornerin','corner ramp, inner (2 brushes)','inner corner ramp','Ramps and stairs','Where two ramps meet in an inside corner: high along the two sides that meet at the high corner'],
  ['curvramp','curved ramp / spiral walkway (n brushes)','curved ramp','Ramps and stairs','A smooth sloping curve without steps: parking ramps, curved walkways'],
  ['sawtooth','sawtooth / serrated wedge (n brushes)','sawtooth','Ramps and stairs','Small wedges in a row: tank traps, corrugated barriers'],
  ['stairs','staircase (step brushes)','staircase','Ramps and stairs','Steps rising along the longer side, or the shorter one for wide stairs (rises along); each step its own brush, and a clip ramp over them'],
  ['curvstairs','curved staircase (n step brushes)','curved staircase','Ramps and stairs','Steps along a sweeping arc'],
  ['spiral','spiral staircase','spiral staircase','Ramps and stairs','Steps round a middle, rising as they turn'],
  ['pyrstairs','pyramid stairs (n sides)','pyramid stairs','Ramps and stairs','Tiers stacked and stepping inward: monuments, fountains, platforms'],
  ['gable','gable roof','gable roof','Roofs','A pitched roof: two slopes up to a ridge along the longer side'],
  ['hip','hip roof','hip roof','Roofs','Slopes on all four sides up to a ridge (or a point)'],
  ['shed','shed / skillion roof','shed roof','Roofs','A single sloped slab of a set thickness'],
  ['gambrel','gambrel roof (barn)','gambrel roof','Roofs','Two slopes on each side: steep low down, shallow above, up to a ridge'],
  ['mansard','mansard roof','mansard roof','Roofs','Two slopes on all four sides, steep then shallow, up to a flat top'],
  ['spire','conical / n-sided spire roof','spire','Roofs','A steep pointed roof with a flared eave: steeples, turrets, guard towers'],
  ['dormer','dormer roof','dormer','Roofs','A small gabled window roof whose back is cut to sit on a bigger roof slope rising toward the drag\'s end'],
  ['sawroof','sawtooth factory roof (n bays)','factory roof','Roofs','Repeating lopsided roof bays, as on warehouses and factories'],
  ['lwall','L-shaped walls (2 brushes)','L walls','Walls and openings','Two walls meeting in a corner, not overlapping'],
  ['twall','T-shaped walls (2 brushes)','T walls','Walls and openings','A wall with another meeting its middle'],
  ['xwall','cross walls (3 brushes)','cross walls','Walls and openings','Two walls crossing'],
  ['uwall','U-shaped wall / alcove (3 brushes)','U walls','Walls and openings','A back wall and two sides: bays, embrasures, doorway recesses'],
  ['nroom','n-sided room / tower (n brushes)','room','Walls and openings','Walls round a many-sided room, with a floor, a ceiling and a doorway if wanted'],
  ['window','window / door frame (4 brushes)','window frame','Walls and openings','A wall with a rectangular opening: the sides, sill and lintel round it'],
  ['porthole','circular / n-sided porthole wall (n brushes)','porthole wall','Walls and openings','A wall with a round or many-sided hole in its middle'],
  ['arch','archway in a wall (n brushes)','archway','Walls and openings','A wall with a round, pointed or flat-topped opening through it, from convex brushes'],
  ['garch','pointed / gothic archway (n brushes)','gothic archway','Walls and openings','A wall with an opening of two curves meeting in a point'],
  ['pillar','pillar / column with base and capital','pillar','Structural and trim','A shaft with a wider block under and over it'],
  ['ibeam','I-beam / H-beam (3 brushes)','I-beam','Structural and trim','Two flanges and a web: girders, bridges, ruins'],
  ['buttress','buttress / angled support','buttress','Structural and trim','A stepped brace against a wall at the drag\'s end: churches, bridges, bunkers'],
  ['crenel','crenellation / battlement wall (n brushes)','battlement','Structural and trim','A wall topped with blocks and gaps by turns'],
  ['cornice','cornice / baseboard molding strip','molding','Structural and trim','A stepped or bevelled trim strip for the top or foot of a wall'],
  ['mound','mound / hillock (n sides)','mound','Terrain and battlefield','A low rounded rise of one brush'],
  ['crater','crater / foxhole rim (n brushes)','crater','Terrain and battlefield','A raised lip sloping in and out round a hole: shell craters, foxholes'],
  ['trench','trench / ditch (curved patch)','trench','Terrain and battlefield','A U- or V-shaped channel along the longer side: foxholes, trenches, drains'],
  ['tgrid','terrain grid / heightmap (curved patch)','grid patch','Terrain and battlefield','A flat patch with many control points, to pull into hills, roads or shell holes'],
  ['cyl','cylinder / pipe','cylinder','Curved patches'],
  ['cone','cone','cone','Curved patches'],
  ['funnel','funnel / flared pipe','funnel','Curved patches','A pipe whose far end flares out like a horn'],
  ['sphere','sphere','sphere','Curved patches'],
  ['dome','dome','dome','Curved patches'],
  ['elbow','pipe bend','pipe bend','Curved patches'],
  ['corner3','corner bevel / 3-way junction','corner bevel','Curved patches','The rounded corner where three bevels meet (an eighth of a ball)'],
  ['torus','torus / donut','torus','Curved patches','A closed ring of pipe'],
  ['vault','barrel vault / tunnel','barrel vault','Curved patches','A half cylinder along the longer side: tunnel ceilings, vaulted halls (or a barrel roof facing out)'],
  ['bevelp','bevel / cove','bevel','Curved patches','A quarter-round: a rounded outside edge, or a cove filling an inside corner'],
  ['endcap','end cap (inverted / flat back)','end cap','Curved patches','Closes the half-round end of a barrel vault or arch, or fills the flat wall round it'],
  ['scurve','S-curve ramp','S-curve','Curved patches','A strip that curves up from the low end to the high one and levels off, smoothly both ways'],
  ['spiralpatch','curved ramp / spiral patch','spiral strip','Curved patches','A flat strip that climbs as it curves'],
  ['tarp','tarp / cloth / hanging banner','tarp','Curved patches','A sheet sagging from its corners (tents, covers), or hanging with a wave (banners, flags, curtains)']];
const ED_SIDED={prism:1,pyramid:1,bsphere:1,frustum:1,bipyramid:1,ring:1,chamfer:1,capsule:1,twisted:1,pipe:1,btorus:1,star:1,pyrstairs:1,spire:1,nroom:1,porthole:1,mound:1,crater:1};
// shapes whose frame has a way round (a rises toward the drag's end): Tab turns them
const ED_TURNS={wedge:1,ramp3:1,cornerout:1,cornerin:1,stairs:1,gable:1,hip:1,gambrel:1,arch:1,window:1,lwall:1,twall:1,xwall:1,vault:1,bevelp:1,trench:1,scurve:1,spike:1,
  curvramp:1,sawtooth:1,curvstairs:1,shed:1,dormer:1,sawroof:1,uwall:1,nroom:1,porthole:1,garch:1,ibeam:1,buttress:1,crenel:1,cornice:1,tgrid:1,corner3:1,endcap:1,spiralpatch:1,tarp:1};
// ---- the shape list: a filter box, the shapes last made, then every group ----------------
const ED_RECENT_KEY='mohaa_recent_shapes',ED_RECENT_MAX=4;
function edRecentLoad(){
  let L=[];try{L=JSON.parse(localStorage.getItem(ED_RECENT_KEY)||'[]');}catch(_e){}
  return Array.isArray(L)?L.filter(id=>ED_SHAPES.some(x=>x[0]===id)).slice(0,ED_RECENT_MAX):[];}
// a shape was made: it goes to the front of the recent ones
function edShapeUsed(id){
  ED.recent=[id].concat((ED.recent||edRecentLoad()).filter(x=>x!==id)).slice(0,ED_RECENT_MAX);
  try{localStorage.setItem(ED_RECENT_KEY,JSON.stringify(ED.recent));}catch(_e){}}
// the shape button: it shows the shape picked and opens the list
function edShapeSelHtml(){
  const x=ED_SHAPES.find(s=>s[0]===ED.shape)||ED_SHAPES[0];
  return'<button class="sm" id="edShape" title="'+esc((x[4]?x[4]+'\n\n':'')+'Click for the list of '+ED_SHAPES.length+' shapes')+'" style="display:flex;align-items:center;gap:6px;flex:1 1 180px;min-width:0">'+
    '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left">'+esc(x[1])+'</span><span class="co" style="font-size:10px">▸</span></button>';}
// every word typed must be somewhere in the shape's name, group or description
function edShapeMatches(id,q){
  const x=ED_SHAPES.find(s=>s[0]===id);if(!x)return false;
  const t=[x[0],x[1],x[2],x[3],x[4]||''].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w=>t.indexOf(w)>=0);}
// the list's rows as [heading, shapes]: the shapes last made, then every group. While
// something is typed, only what matches (and no recent ones, which would show twice)
function edShapeRows(q){
  const out=[];
  if(!q){if(!ED.recent)ED.recent=edRecentLoad();
    const R=ED.recent.map(id=>ED_SHAPES.find(x=>x[0]===id)).filter(Boolean);
    if(R.length)out.push(['Recently made',R]);}
  const first=out.length;
  for(const x of ED_SHAPES){if(q&&!edShapeMatches(x[0],q))continue;
    let g=out.slice(first).find(r=>r[0]===x[3]);if(!g)out.push(g=[x[3],[]]);g[1].push(x);}
  return out;}
// the list pops out beside the panel with a filter box at its top, as the game cvars list
const ESH={el:null,back:null,hot:0,hits:[]};
function edShapeClose(){
  if(ESH.back)ESH.back.remove();ESH.el=ESH.back=null;
  document.removeEventListener('keydown',edShapeKey,true);}
function edShapePick(id){
  edShapeClose();
  if(EDDRAG&&EDDRAG.kind==='draw'&&(!!EDDRAG.free)!==(id==='freehand')){EDDRAG=null;edShow();}
  ED.shape=id;edPanel();if(EDDRAG&&EDDRAG.kind==='draw')edDrawPrev();}
function edShapeOpen(){
  edShapeClose();
  // a click anywhere else closes the list, its button included (how it toggles)
  ESH.back=document.createElement('div');ESH.back.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:70';
  ESH.back.onclick=ev=>{if(!ESH.el||!ESH.el.contains(ev.target))edShapeClose();};
  document.body.appendChild(ESH.back);
  const el=ESH.el=document.createElement('div');el.className='amPanel';el.id='edShapePanel';
  el.innerHTML='<div class="amHead"><span class="amPathTxt">shapes</span><span class="amCnt" id="eshCnt"></span></div>'+
    '<input class="amSearch" type="text" id="eshSearch" placeholder="filter shapes…" spellcheck="false" autocomplete="off"><div class="amBody" id="eshBody"></div>';
  ESH.back.appendChild(el);
  const se=$('eshSearch'),bd=$('eshBody');
  se.oninput=()=>{ESH.hot=0;ESH.moved=false;edShapeRender();bd.scrollTop=0;};
  // the filter box keeps the keys while rows are clicked
  el.addEventListener('mousedown',ev=>{if(ev.target===se)return;ev.preventDefault();});
  bd.onclick=ev=>{const r=ev.target.closest('[data-edshape]');if(r){ev.stopPropagation();edShapePick(r.getAttribute('data-edshape'));}};
  document.addEventListener('keydown',edShapeKey,true);
  ESH.hot=-1;edShapeRender();
  const cur=bd.querySelector('.amItem.hot');if(cur)cur.scrollIntoView({block:'nearest'});
  se.focus();}
// hot -1: just opened, so the shape in use is the one lit
function edShapeRender(){
  const bd=$('eshBody');if(!bd)return;
  const q=($('eshSearch').value||'').trim(),rows=edShapeRows(q),H=ESH.hits=[];
  for(const r of rows)for(const x of r[1])H.push(x);
  if(ESH.hot<0)ESH.hot=Math.max(0,H.findIndex(x=>x[0]===ED.shape));
  // typing lights the first shape whose own name has the words
  else if(q&&!ESH.moved){const words=q.toLowerCase().split(/\s+/);ESH.hot=Math.max(0,H.findIndex(x=>words.every(w=>x[1].toLowerCase().indexOf(w)>=0)));}
  ESH.hot=Math.max(0,Math.min(ESH.hot,H.length-1));
  let i=0;
  bd.innerHTML=rows.map(r=>'<div class="amGrp">'+esc(r[0])+'</div>'+r[1].map(x=>{const on=x[0]===ED.shape,hot=i++===ESH.hot;
    return'<div class="amItem'+(on?' on':'')+(hot?' hot':'')+'" data-edshape="'+x[0]+'" title="'+esc(x[4]||x[1])+'"><span class="arw">'+(on?'✓':'')+'</span><span class="lbl">'+esc(x[1])+'</span></div>';}).join('')).join('')+
    (H.length?'':'<div class="amNote">No shape matches that</div>');
  $('eshCnt').textContent=(q?new Set(H.map(x=>x[0])).size+' / ':'')+ED_SHAPES.length;
  edShapePlace();}
function edShapePlace(){
  const b=$('edShape');if(!b||!ESH.el)return;
  const r=b.getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,wd=ESH.el.offsetWidth||340;
  // clear of the whole side panel, so it covers none of it
  const sd=$('side'),edge=sd?Math.min(r.left,sd.getBoundingClientRect().left):r.left;
  let left=edge-6-wd;if(left<4)left=Math.min(r.right+6,Math.max(4,vw-4-wd));
  ESH.el.style.left=left+'px';ESH.el.style.maxHeight=(vh-8)+'px';ESH.el.style.top='4px';
  const h=Math.min(ESH.el.getBoundingClientRect().height,vh-8);ESH.el.style.top=Math.max(4,Math.min(r.top,vh-4-h))+'px';}
// every key stays in the list while it is open; Up / Down move, Enter picks, Esc closes
function edShapeKey(ev){
  if(!ESH.el)return;
  ev.stopPropagation();
  if(ev.key==='Escape'){edShapeClose();ev.preventDefault();return;}
  if(ev.key==='Enter'){ev.preventDefault();const x=ESH.hits[ESH.hot];if(x)edShapePick(x[0]);return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();const n=ESH.hits.length;if(!n)return;
    ESH.hot=(ESH.hot+(ev.key==='ArrowDown'?1:n-1))%n;ESH.moved=true;edShapeRender();
    const h=ESH.el.querySelector('.amItem.hot');if(h)h.scrollIntoView({block:'nearest'});return;}
  ESH.moved=false;}
window.addEventListener('resize',edShapeClose);
// whether the shape has a way round with its settings as they are (a ring has none until sides are
// left out of it)
const edTurns=()=>!!ED_TURNS[ED.shape]||ED.shape==='spiral'||((ED.shape==='ring'||ED.shape==='pipe')&&spv('skip')>0);
function edShapeName(){const x=ED_SHAPES.find(q=>q[0]===ED.shape)||ED_SHAPES[0];return ED_SIDED[ED.shape]?ED.sides+'-sided '+x[2]:x[2];}
ED.tool='select';ED.drop=false;ED.shape='box';ED.sides=8;ED.terr='holes';ED.trad=192;ED.clip=null;ED.prev=null;ED.exact=false;
let EDDRAG=null,EDHOV=null,_edHovT=0,edClipCtrl=false;
// Everything the editor places, draws, moves, resizes or copies goes in whole units unless
// Grid is on; only then does it snap to the grid's size
const snapG=()=>GRID.on?gridSize():1;
// how far a traced outline may wobble off a straight side and still be straightened: the grid
// step with Grid on, else a fixed 8 units (straightening a hand trace, not snapping it)
const ED_FH_WOBBLE=8;
const snapV=v=>Math.round(v/snapG())*snapG();
const EDTOOLS=[['select','Select','↖','Click to select; the view and Modify work as usual.'],
  ['draw','Draw brush','▭','Drag on a floor, wall or ceiling to draw the brush\'s outline on it; let go, move the mouse to set its height, click to make it (Esc cancels).'],
  ['resize','Resize','⇕','Drag a face of a brush to pull it out or push it in; drag a corner or an edge (the white crosses) to reshape it; drag a patch\'s control point. Shift+drag: along the edge; Ctrl+drag: across it, either way square to it (the way the mouse goes first picks); Ctrl+Shift+drag: the whole face grows or shrinks, every edge together; Ctrl+drag a face: it and the opposite face together; Alt+drag on an edge: add a corner in its middle and drag it; Alt+Shift+drag: up and down. With Grid off it stops exactly flush with the brush beside it (outlined green), and moves by less than a unit when you are close.'],
  ['move','Move','✥','Drag a brush, patch or terrain block to slide it across at its height (a brush in a selection of more: all of them); Shift+click: add to the selection. Held while dragging: Shift up and down; Ctrl along the face\'s normal; Ctrl+Shift along one axis; Ctrl+Alt stacked over where it started.'],
  ['clip','Clip','✂','Click the brush to cut, then two points: the cut runs through them straight through the brush from the face clicked (or, set below, along the line as you see it). A third point tilts it: the cut then passes through all three. With Grid on, the points snap to the grid on the face clicked. The part that stays is tinted red, the cut face cyan, the part cut away a faint outline. Enter cuts, Shift+Enter splits it in two, Tab swaps the side kept. Hold Alt to see a vertical slice right through the brush under the mouse, before any click and Ctrl (or Alt+Shift) for a horizontal one; Ctrl+Alt and Ctrl+Alt+Shift stand exactly along your line of sight. A click puts the slice down. Ctrl+click on another brush picks that one.'],
  ['texture','Texture','▦','Click a face to select it (Ctrl+click: the whole brush), to fit, turn, mirror, shift or scale its texture. Take a texture with the eyedropper or Alt+click (or choose one with Browse or tool textures) and each click lays it, until Let go or Esc. Shift+click adds a face to the selection or takes it out, Ctrl+Shift+click a whole brush; neither lays the texture.'],
  ['terrain','Terrain','▲','Click or drag on terrain: cut or fill single triangles, raise or lower ground, flatten or smooth it.']];
// The selection is only what Modify changes (point entities, path nodes, a .bsp's static
// props, Modify's new entities): the tools that work on brushes, patches and terrain are off,
// as Modify's buttons are while brushes are selected
function edEntOnly(){
  if(typeof MAP==='undefined'||!MAP||!EON())return false;
  if([...selectedPrims()].length)return false;
  const E=[...selectedEnts()].filter(ei=>ei>0&&MAP.ents[ei]),R=(MOD&&MOD.ents)?modSelEnts(false):[];
  if(!E.length&&!R.length)return false;
  return E.every(ei=>!brOk(ei)&&!(ENTS[ei]&&ENTS[ei].hasGeo))&&R.every(m=>!brRow(m));}
const ED_ENT_TOOLS=new Set(['select','draw']);   // the tools still on then
const ED_ENT_OFF='\n\nOff while an entity, path node or static prop is selected: Modify (below) moves, trims and turns it. Select a brush, patch or terrain block (or click an empty spot) to use this.';
function edToolHtml(){
  const off=ED._entOnly=edEntOnly();
  let h='<div class="row" style="gap:3px;flex-wrap:wrap">';
  for(const[k,l,ic,tip]of EDTOOLS){const d=off&&!ED_ENT_TOOLS.has(k);
    h+='<button class="sm'+(ED.tool===k?' on':'')+'" data-edtool="'+k+'"'+(d?' disabled':'')+' title="'+esc(tip+(d?ED_ENT_OFF:''))+'" style="flex:1 1 30%">'+ic+' '+l+'</button>';}
  h+='</div>';
  if(ED.tool==='draw')h+=edRow('shape '+edShapeSelHtml())+edShapeParamsHtml()+
    // "in entity", "radial draw" (where the shape has no direction of its own) and "cubical draw" on a line
    // under the shape
    edRow('<label title="Put new brushes and patches in the selected brush entity instead of the world"><input type="checkbox" id="edIntoEnt"'+(ED.into?' checked':'')+'>in entity</label>'+
      (edRadialOk()?'<label title="'+esc('Draw from the middle: the point you press is the centre and the outline grows out from it all round, a square (a circle for the round shapes) as far out as the mouse is. Off: the press is a corner')+'"><input type="checkbox" id="edRadial"'+(ED.radial?' checked':'')+'>radial draw</label>':'')+
      (edCubeOk()?'<label title="'+esc('Draw it as wide, as deep and as tall as each other: the outline stays square, the height follows it while you drag, and the shape is made when you let go (there is no height to set after). With radial draw it grows out from its middle. Off: any outline, then its height')+'"><input type="checkbox" id="edCube"'+(ED.cube?' checked':'')+'>cubical draw</label>':''))+
    // Draw any axis and Match dimensions sit on a line of their own under the shape, whatever the shape
    edRow('<button class="sm" id="bEdDPlane" title="'+esc('Which plane a new brush\'s outline is drawn on (click for the next):\nDraw any axis: the surface under the mouse, a slope too (the brush stands square on it)\nDraw XY: flat, as a floor\nDraw XZ: upright, facing y, through the point clicked\nDraw YZ: upright, facing x, through the point clicked\nThen the mouse sets its depth.')+'">▭ '+({any:'Draw any axis',xy:'Draw XY',xz:'Draw XZ',yz:'Draw YZ'}[ED.dplane||'any'])+'</button>'+
    '<button class="sm'+(ED.match?' on':'')+'" id="bEdMatch" '+(ED.match||edHasBrush()?'':' disabled')+' title="'+esc('Match dimensions (green until you click), greyed out until a brush is selected: with a brush selected, press this, then click another brush or any entity (a script-spawned trigger too). The selected brushes become boxes of its size, turned the way it is, and stay where they are. An entity gives its outer box, a path node its small cube. The one clicked is not changed. One Undo.\n\nEsc cancels')+'">⧉ Match dimensions</button>');
  if(ED.tool==='terrain'){h+=edRow(edSel('edTerrMode',[['holes','cut / fill triangles'],['raise','raise / lower'],['flatten','flatten'],['smooth','smooth'],['paint','paint texture'],['new','draw a new block'],['fill','fill holes in cells']],ED.terr)+
    (['raise','flatten','smooth'].indexOf(ED.terr)>=0?' radius '+edSel('edTrad',[64,128,192,256,384,512,768,1024].map(n=>[String(n),String(n)]),String(ED.trad)):'')+
    (ED.terr==='new'?'<label title="Where the new block touches other terrain it takes its heights, its other edges stay at the height drawn, and the ground between carries on smoothly from them. Off: flat at the height drawn"><input type="checkbox" id="edTFit" checked>meet the terrain round it</label>':''));
    if(ED.terr==='paint')h+=edRow('<label title="'+esc('Filling holes (Ctrl+click, Fill holes): give the vertices only cut-away triangles touched new heights that carry on the ground round them. Off: they keep the heights the map has for them (the yellow outline shows those)')+'"><input type="checkbox" id="edTpShape"'+(ED.tpShape?' checked':'')+'>reshape them</label>'+
      edBtn('bEdTHoles','Fill holes','Every cell of the selected terrain blocks drawn whole again (Shift+click adds a block to the selection); Undo puts the holes back'));
    if(ED.terr==='fill')h+=edRow('<label title="'+esc('Give the ground that was cut away new heights, worked out from the drawn ground round it, so the filled cells meet it (and each other) without steps. Off: it keeps the heights the map has for it')+'"><input type="checkbox" id="edTfShape"'+(ED.tfShape!==false?' checked':'')+'>reshape to meet the ground round it</label>')+
      edRow(edBtn('bEdTHoles','Fill holes','Fill every hole in all the selected terrain blocks at once, worked out together (Shift+click selects several). A click in the view fills only the cell clicked, and a drag the cells in its area')+edBtn('bEdTGaps','Fill gaps','Not the same as filling holes: this adds new terrain where there is none. It makes new 512-unit cells in every empty square the selected cells close in on all sides, and in every notch one cell deep, shaped to carry on the ground round them (Shift+click selects several)')+
      '<label title="'+esc('New cells take the texture of the cell beside them, lined up across the seam. Off: the Texture box\'s')+'"><input type="checkbox" id="edTfTexN"'+(ED.tfTexN!==false?' checked':'')+'>texture from the cells beside</label>');}
  if(edTerrSelPis().length)h+=edRow('terrain block'+(edTerrSelPis().length>1?'s':'')+' '+edBtn('bEdTJoin','Join edges','Make the selected blocks meet their neighbours with no gaps or steps, keeping their shape. With a brush selected too (Shift+click), the terrain edge along it is bent to meet its top edge. Ground too tall for a .bsp (over 510 in one block) is lowered, on the neighbours too')+
      edBtn('bEdTFit','Fit to neighbours','The same as Join edges, then the whole inside is smoothed out again between the edges (this replaces the inside\'s shape)'));
  if(ED.tool==='texture')h+=edRow('face '+edBtn('bTxFit','Fit','Stretch the texture once across the face')+edBtn('bTxRl','⟲','Turn it 90 degrees')+edBtn('bTxRr','⟳','Turn it -90 degrees')+
    edBtn('bTxUp','×2','Twice as big')+edBtn('bTxDn','÷2','Half as big')+edSeamBtn())+
    edRow('shift '+edBtn('bTxSl','←')+edBtn('bTxSr','→')+edBtn('bTxSu','↑')+edBtn('bTxSd','↓')+edAdjBtns());
  if(ED.tool==='texture'&&edTerr()){const one=edTerrPicked();
    h+=edRow('<span class="co">'+(one?'face and shift: terrain patch '+one.join(' ')+', outlined yellow':'face and shift: every patch of this block (click a patch to work on it alone)')+'</span>'+
      '')+edRow(edBtn('bTxAll','All patches',one?'Work on every patch of the block instead':'Every patch of the block is being worked on already: click a patch to work on it alone').replace('<button',one?'<button':'<button disabled')+
      // only terrain streaks this way, so the button comes with a terrain selection
      (edTerrSelPis().length?edBtn('bTxStreak','Fix streaks','Long bars in the game (seen here in the In-game look): a clampmap texture reaching past its picture. Shifts it back inside by as little as possible, making it bigger only if no shift can; the selected terrain patch, or every patch selected. Adjust it further afterwards if you like. One Undo.'):''));}
  if(edPatch()&&(ED.tool==='resize'||ED.tool==='select'))h+=edRow('patch '+edBtn('bPRa','+rows','Two more rows of control points (the shape stays the same)')+edBtn('bPRr','−rows')+
    edBtn('bPCa','+cols','Two more columns of control points')+edBtn('bPCr','−cols'))+
    edRow(edBtn('bPCap','Cap ends','Close the open ends of a pipe, cylinder or cone with disc patches')+edBtn('bPThk','Thicken','A copy pushed back this far (facing the other way), with strips joining the open edges')+
      edField('edThick',ED.thick||16,36));
  if(['select','resize','clip','move'].indexOf(ED.tool)>=0)h+=edBrushToolsHtml();
  const same=['draw','texture','terrain'].indexOf(ED.tool)>=0&&edContPrims().length;
  const regRow=edRow(edBtn('bEdReg',ED.region?'Region off':'Region: selection',ED.region?'Draw the whole map again':'Draw only what is near the selection (plus the margin), as MOHRadiant\'s Region: easier to work in a crowded spot')+
    (ED.region?'':' margin '+edSel('edRegM',[0,64,128,256,512,1024].map(n=>[String(n),String(n)]),String(ED.regm||256)))+
    (ED.tool==='texture'?edBtn('bTxNat','Natural','No shift or turn; scale 0.5 on a brush face (the editor\'s default), the texture\'s own size on terrain'):'')+
    (same&&ED.tool!=='texture'?edBtn('bEdSame','Same faces','On each selected brush, select the faces that wear the texture in the Texture box below'):'')+
    (ED.tool==='terrain'?edDropHtml():'')+
    (ED.tool==='move'||ED.tool==='resize'?'<button class="sm'+(ED.trim?' on':'')+'" id="bEdTrim"'+(off?' data-off="1"':'')+(off||(!ED.trim&&!edHasTrimmable())?' disabled':'')+' title="'+esc((off?'Trim (brushes): Modify\'s Trim origin moves the selected entity.\n\n':'')+(ED.tool==='move'?'Greyed out until a brush, patch or terrain block is selected.\n\n':'Greyed out until a brush or patch is selected.\n\n')+(ED.tool==='move'?
      'Trim: W A S D / arrows move the selected brushes along the world axis nearest the way you look, Space / C up and down, one trim step (the slider below, as Modify\'s Trim origin) per key press. Esc or T stops. One Undo for the whole trim.':
      'Trim: W A S D / arrows / Space / C push the face of each selected brush that faces that way out by one trim step (the slider below) per key press (Shift+key pulls it in): a way to stretch a brush too thin to grab a side of (a wire). Esc or T stops. One Undo for the whole trim.'))+'">'+(ED.tool==='move'?'✥':'⇕')+' Trim</button>':''));
  h+=same&&ED.tool!=='texture'?regRow.replace('gap:4px;flex-wrap:wrap','gap:3px;flex-wrap:nowrap;white-space:nowrap')
    .replace(/class="sm"/g,'class="sm" style="padding-left:4px;padding-right:4px"').replace('<select ','<select data-fit="1" '):regRow;
  // the Texture tool's own row: Same faces, the two mirrors and, while Slide is on, its two locks
  // (a lock keeps the slide to the picture's left-right or up-down, as the shift arrows move it)
  if(ED.tool==='texture'){
    const lk=(id,on,label,tip)=>'<button class="sm'+(on?' on':'')+'" id="'+id+'" title="'+esc(tip)+'">'+label+'</button>';
    h+=edRow((same?edBtn('bEdSame','Same faces','On each selected brush, select the faces that wear the texture in the Texture box below'):'')+
      '<span style="display:inline-flex;gap:4px;align-items:center;white-space:nowrap">mirror '+
      edBtn('bTxFh','↔','Mirror the texture left-right on the face selected (or the faces: Shift+click, Ctrl+click for the whole brush, Same faces; or the terrain patch), about its middle, so it shows the same part of the picture: writing that reads backwards then reads the right way. Left-right is the picture\'s own, whatever its turn. A face that already reads right comes out backwards, so select only the backwards ones')+
      edBtn('bTxFv','↕','Mirror the texture up-down about the middle of the face (the same as left-right plus a half turn)')+'</span>'+
      (ED.txAdj==='slide'?'<span style="display:inline-flex;gap:4px;align-items:center;white-space:nowrap">lock slide '+
        lk('bTxLkH',ED.slideLock==='h','↔','Slide left-right only: a drag moves the texture along the picture\'s width (as the ← → shift buttons do) and its up-down shift stays as it is. Press again to slide freely')+
        lk('bTxLkV',ED.slideLock==='v','↕','Slide up-down only: a drag moves the texture along the picture\'s height (as the ↑ ↓ shift buttons do) and its left-right shift stays as it is. Press again to slide freely')+'</span>':''));}
  // copies of Modify's trim step and Display's grid, by the tools that use them (they stay
  // one setting: moving either moves both)
  if(ED.tool==='move'||ED.tool==='resize')h+='<div class="row co" style="align-items:center;margin-top:3px">trim step <input type="range" id="edStepC" min="0" max="13" step="1" value="'+MOD.stepI+'" style="flex:1;min-width:0" title="Trim step, 1 to 50 units: each key press while Trim is on moves the selected brushes (✥ Trim) or pushes their faces out (⇕ Trim) by this many units, step by step, as Modify\'s Trim origin moves the selected entity or node. The same setting as Modify\'s trim step"><span id="edStepCV" style="min-width:22px;text-align:right">'+MOD_STEPS[MOD.stepI]+'</span></div>';
  if(['move','resize','draw','clip'].includes(ED.tool))h+='<div class="row co" style="align-items:center;margin-top:3px"><button class="sm" id="edGridPC" style="min-width:66px" title="Which planes the grid draws (click for the next):\nGrid XY: flat, like the floor\nGrid XZ: upright, facing y\nGrid YZ: upright, facing x\nGrid all: the whole 3D lattice\nWhile Grid is on, the selected brushes snap to the grid shown (Modify: the selected entity or node). The same as Display\'s">'+$('bGrid').textContent+'</button>'+
    '<input type="range" id="edGridSzC" min="0" max="9" step="1" value="'+GRID.i+'" style="flex:1;min-width:0" title="Grid size, 1 to 512 units ({ and }): while Grid is on, Move, Resize, Draw brush, Clip and copies snap to the grid shown, in steps of this size, and Modify\'s Add and Move snap the entity or node to it. With Grid off they all go in whole units, whatever the size. The same as Display\'s"><span id="edGridVC" style="min-width:30px;text-align:right">'+gridSize()+'</span>'+
    '<button class="sm'+(GRID.on?' on':'')+'" id="edGridOnC" title="The grid on or off (+). On: the selected brushes snap to the grid shown as you Move or Resize them, and Modify\'s selected entity or node as you Add or Move it. Off: they go in single units, and so do Clip\'s points (Draw brush still uses the grid\'s size). The same as Display\'s Grid">Grid +</button></div>';
  if(ED.tool==='clip')h+=edRow('<button class="sm" id="bEdClipM" title="'+esc('How a cut through two points stands (click for the other):\n2 points: square to face: straight through the brush from the face the first point is on (a line across a cube\'s top cuts it straight down)\n2 points: through the eye: along the line as you see it on the screen, so from an angle it slants through the brush\nA third point overrides both: the cut passes through all three points (click one on another face to tilt it, e.g. at the bottom of the other side for a slope).')+'">'+(ED.clipMode==='eye'?'2 points: through the eye':'2 points: square to face')+'</button>'+edIxBtnHtml());
  if(ED.tool==='clip'&&ED.clip&&ED.clip.pts.length>=2)
    h+=edRow(edBtn('bEdCut','Clip','Cut the brush and keep the red side (Enter)')+edBtn('bEdSplit','Split in two','Cut it and keep both halves as two brushes (Shift+Enter)')+
      edBtn('bEdFlipC','Other side','Keep the other side (Tab)')+edBtn('bEdClrC','Start over','Clear the points (Esc)'));
  if(ED.match&&ED.tool==='draw')h+='<div class="co" id="edMatchHelp" style="margin-top:4px;margin-bottom:10px;line-height:1.35;white-space:pre-line">'+helpLinesHtml(edMatchHelp())+'</div>';
  if(ED.trim&&(ED.tool==='move'||ED.tool==='resize'))h+='<div class="co" id="edTrimHelp" style="margin-top:4px;margin-bottom:10px;line-height:1.35;white-space:pre-line">'+helpLinesHtml(edTrimHelp())+'</div>';
  // nothing can be drawn while Match dimensions waits for its click: its own help shows alone
  if(!(ED.match&&ED.tool==='draw'))h+='<div class="co" id="edToolHelp" style="margin-top:4px;line-height:1.35;white-space:pre-line">'+helpLinesHtml(edHelp())+'</div>';
  return h;}
// what the keys do while Trim is on (W A S D go along the world axes nearest the way you look),
// a line each
// whether a brush is selected (what Trim and Match dimensions work on)
function edHasBrush(){try{return typeof MAP!=='undefined'&&!!MAP&&selectedPrims().some(pi=>{const r=SC.prims[pi],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];return pr&&pr.kind===0;});}catch(_e){return false;}}
// something selected that Trim works on: Resize stretches brushes and patches (a wire or
// pipe made longer), Move moves terrain blocks as well
function edHasTrimmable(){try{const top=ED.tool==='move'?2:1;return typeof MAP!=='undefined'&&!!MAP&&selectedPrims().some(pi=>{const r=SC.prims[pi],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];return pr&&pr.kind<=top;});}catch(_e){return false;}}
// Trim is greyed out while nothing it works on is selected, Match dimensions while no brush is
function edBrushBtnSync(){
  const has=edHasBrush(),t=$('bEdTrim'),m=$('bEdMatch');
  if(t&&!t.dataset.off)t.disabled=!edHasTrimmable()&&!ED.trim;
  if(m)m.disabled=!has&&!ED.match;
  edMergeSync();}
function edMatchHelp(){
  return['Match dimensions on:','Click the brush or entity whose size and angles the selected brush should take.',
    'It can be a script-spawned trigger or entity too; a path node gives its small cube.',
    'The brush keeps its centre and textures; the one clicked is not changed.',
    '• Shift+click: match its exact clipped shape too','• Ctrl+click: match its exact Z (height) position too',
    '• Alt+click: match its exact X and Y position too','• Hold two or all three to combine them: Ctrl+Alt+Shift makes an exact copy right over it',
    '• Esc or press the button again to cancel'].join('\n');}
function edTrimHelp(){
  const L=['Trim on:','• W / S: forward and back','• A / D: left and right (or the arrow keys)','• Space / C: up and down'];
  if(ED.tool==='move')L.push('Each key moves the selection that way by Modify\'s trim step.');
  else L.push('Each key pushes the side facing that way out by Modify\'s trim step.',
    '• Hold Shift: pull it in instead (Shift+A shortens the left end, Shift+D the right)',
    'A pipe or wire: the keys that point along it make that end longer or shorter.');
  L.push('Quick or held presses add up (see the outline) and are made together when you stop.');
  L.push('The camera stays still (one Undo for it all).','• Esc or T: stop');
  return L.join('\n');}
// the help under the tool buttons (keys in the accent colour), after the selection or a copy changes
function edHelpSync(){const th=$('edToolHelp');if(th)th.innerHTML=helpLinesHtml(edHelp());}
// Clip's help lines for its held-key cuts (a line for each, so every key shows in the accent
// colour) and the Cut intersects button, shown whichever point the cut is at. The slices show as
// soon as the keys are held; a click only puts one down. Vertical and horizontal are as seen on
// the screen: looking down on a floor, Alt+Shift cuts straight down too, from left to right
const ED_CLIP_PICK_TIP='Ctrl+click another brush: select that one instead';
const ED_CLIP_ALT_TIPS=['Hold Alt: shows a vertical slice under the mouse, no click needed','Hold Ctrl (or Alt+Shift): shows a horizontal slice',
  'Hold Ctrl+Alt: vertical, exactly along your line of sight','Hold Ctrl+Alt+Shift: horizontal, exactly along your line of sight',
  'Click while holding them: puts that slice down; then Enter cuts'];
const ED_CLIP_ADD_TIP='Shift+click: add to the selection or take out';      // before the first point only: after it, a point goes down
const ED_CLIP_ESC_TIP='Esc: start over';
const ED_CLIP_IX_TIP='Cut intersects: with 2 or more brushes selected (Select tool, Shift+click), the one selected first cuts away where the others overlap it';
function edHelp(){
  const t=ED.tool,g=snapG();
  if(ED._entOnly)return'An entity, path node or static prop is selected: Modify (below) moves it (Move, Trim origin), turns it (Yaw, angles) and edits its keys. The tools here work on brushes, patches and terrain: select one (or click an empty spot) to use them.';
  const B=(...L)=>L.filter(Boolean).map(x=>'• '+x).join('\n');
  // a copy following the mouse: its keys, in any tool
  if(ED.carry)return'Copy: click on the map to put it down.\n'+B.apply(null,['Nothing held: on the surface under the mouse'].concat(moveKeyLines(),['Alt+Q: turn it 90° (Alt+Shift+Q back)','Alt+R: turn only the arrows','Esc or Alt+C: take it away']));
  if(t==='select'){
    if(edHasBrush())return'Brushes selected.\n'+B('Alt+C: copy them (the copy follows the mouse until you click)','Alt+Delete or Delete: delete them','Alt+Q: turn them 90° (Alt+Shift+Q back)','Alt+Z / Alt+Y: undo / redo','Alt+click: select every brush with that texture','Ctrl+click a script_object or other brush entity: select all its brushes','Shift+click: add to the selection or take out','Esc: let go of the selection','Grid '+g);
    return'Pick a tool above to build in the view.\n'+B('Click a brush, patch or terrain block to select it','Ctrl+click a script_object or other brush entity: select all its brushes','Shift+click: add to the selection or take out','Grid '+g);}
  if(t==='draw'){
    if(EDDRAG&&EDDRAG.phase==='height')return'Move the mouse to set the height, then click to make it.\n'+B(edTurns()?'Tab: turn it a quarter round (Shift+Tab back)':'','Esc: cancel');
    const sn=(ED_SHAPES.find(x=>x[0]===ED.shape)||[])[4],any=ED.dplane==null||ED.dplane==='any';
    if(EDDRAG&&EDDRAG.free&&EDDRAG.phase==='outline')return'Click each corner, or hold the button and trace: a corner is made where your line turns.\n'+
      B('While tracing, tap Shift, Ctrl or Alt: a corner here','Close it: click the first (green) corner, double-click or Enter','Backspace: take back a corner','Esc or right-click: cancel','Corners land on the grid ('+g+')');
    if(ED.shape==='freehand')return'Click or trace the corners of any outline on a floor, wall, ceiling or slope, close it, then set its depth.\n'+
      B(any?'On a slope, Ctrl / Alt at the first corner turn the drawing plane':'','Shift+click: select brushes without drawing',sn);
    const cube=ED.cube&&edCubeOk();
    return'Drag on '+({any:'a floor, wall, ceiling or slope',xy:'any surface (the outline lies flat, XY)',xz:'any surface (the outline stands upright facing y, XZ)',yz:'any surface (the outline stands upright facing x, YZ)'}[ED.dplane||'any'])+(cube?' to draw the '+edShapeName()+', as tall as it is wide and deep (grid '+g+'). Let go to make it. It gets the texture below.\n':' to draw the '+edShapeName()+'\'s outline (grid '+g+'), then set its height. It gets the texture below.\n')+
      B((ED_SP[ED.shape]||[]).length||ED_SIDED[ED.shape]?'Its settings above also change the one you just made, while it is still selected':'',ED_TURNS[ED.shape]?(cube?'It rises the way you drag the farthest':'It rises toward where the drag ends, along its longer side'):'',edTurns()?'Tab: turn it a quarter round'+(cube?' while you drag':'')+' (Shift+Tab back)':'',
        any?'Ctrl: draw the first plane square to the face, standing up it':'',any?'Alt: square to the face, along its level line':'',any?'Ctrl+Alt: flat, level with the world':'',
        'Shift+click: select brushes without drawing',sn?sn:'');}
  if(t==='resize')return'Drag a brush\'s face along its own direction, or a corner or edge (white crosses) to reshape it.\n'+B('With a patch selected, drag its control points','Shift: left / right (along edge)','Ctrl: forward / backward (across edge)','Alt: split edge (adds new vertex)','Ctrl+Shift on a face: the whole face, every edge in or out together','Ctrl+Shift on a corner: every edge meeting it longer or shorter alike (start near edge)','Ctrl+Shift on an edge: the edge longer or shorter, both ends alike (start near vertex)','Ctrl+Alt+click a corner: remove it; an edge: its corners join at its middle','Ctrl on a face: it and the opposite face together',GRID.on?'Grid '+g:'Lands flush on the brush beside it (outlined green); finer steps closer up. Grid + snaps to the grid');
  if(t==='texture')return ED.hold?'Click: lay '+ED.hold.tx+' on that face.\n'+B('Ctrl+click: the whole brush'+(edSurfHeld(ED.hold.tx)?', with its surface content':'')+' (patches and terrain too)','Esc or Let go: stop laying it'):
    'Click: select that face, then fit, turn, mirror, shift or scale its texture below.\n'+B('Ctrl+click: the whole brush','Shift+click: add a face or take one out','On terrain a click picks one 512 patch','To lay a texture, take one with the eyedropper or Alt+click (or Browse / tool textures)');
  if(t==='move')return'Drag a brush, patch or terrain block across at its height.\n'+B.apply(null,[(GRID.on?'Grid '+g:'Whole units (Grid + snaps to the grid)')+' (terrain moves in 64s, across only)','Press on one that is in a selection of more and they all move'].concat(moveKeyLines(true),['Keys can change during a drag; each goes on from where it is','Shift+click (no drag): add to the selection or take out']));
  if(t==='clip'){const n=ED.clip?ED.clip.pts.length:0;
    if(!edPrim())return'Click the brush to cut (it is selected), then click two points for the cut.\n'+B(...ED_CLIP_ALT_TIPS,ED_CLIP_ADD_TIP,ED_CLIP_IX_TIP);
    return n===0?'Click the first point of the cut'+(GRID.on?' (it snaps to grid '+gridSize()+' on the face)':'')+'.\n'+B(...ED_CLIP_ALT_TIPS,ED_CLIP_PICK_TIP,ED_CLIP_ADD_TIP,ED_CLIP_IX_TIP):
      n===1?'Click the second point: the cut runs through both points, '+(ED.clipMode==='eye'?'along the line as you see it (from an angle it slants through the brush).':'straight through the brush from the face the first point is on.')+'\n'+B(...ED_CLIP_ALT_TIPS,ED_CLIP_PICK_TIP,ED_CLIP_ESC_TIP,ED_CLIP_IX_TIP):
      n===2?'Make the cut (the red part stays, the cyan face is the cut).\n'+B('Enter: cut','Shift+Enter: split in two','Tab: keep the other side','Or click a third point: the cut then passes through all three (one on another face tilts it)',ED_CLIP_ESC_TIP,...ED_CLIP_ALT_TIPS,ED_CLIP_PICK_TIP):
      ED.clip&&ED.clip.alt?'The slice is down, right through the brush (the red part stays, the cyan face is the cut). Enter makes the cut.\n'+B('Enter: cut','Shift+Enter: split in two','Tab: keep the other side','Click: starts over with points',ED_CLIP_ESC_TIP,...ED_CLIP_ALT_TIPS,ED_CLIP_PICK_TIP):
      'Three points: the cut passes through all of them.\n'+B('Enter: cut','Shift+Enter: split in two','Tab: keep the other side','Click: starts over with a new first point',ED_CLIP_ESC_TIP,...ED_CLIP_ALT_TIPS,ED_CLIP_PICK_TIP);}
  if(t==='terrain'){const m=ED.terr;
    if(m==='paint')return'Click a terrain cell (512 x 512) to give it the Texture box\'s texture.\n'+B('Alt+click: take the texture under the mouse','Hold Ctrl: see every triangle of the cell, cut-away ones too','Ctrl+click: texture the whole cell and fill its holes');
    if(m==='fill')return'Click a terrain cell to fill all its holes at once (the green outlines show them), or drag across many: each cell whose middle is in the area.\n'+B('With "reshape", the filled ground is worked out to meet the ground round it, all the cells together','The Fill holes button does every selected block at once','Fill gaps adds new cells where there is no terrain');
    if(m==='new')return'Drag out the cells for a new terrain block (whole 512-unit cells, lined up with the terrain nearest, at the height clicked).\n'+B('Shift while dragging: raise or lower it','The red triangles show the ground it will make','With "meet the terrain round it", it takes the heights of the terrain it touches and carries on smoothly from them','Cells that are terrain already are left out (yellow)','Each new cell is a block of its own');
    if(m==='holes')return'Click a terrain triangle to cut it away, or a cut-away one (outlined in yellow) to fill it back.\n'+B('Drag across to do many','The game draws and collides with what is left');
    if(m==='raise')return'Press on the terrain and drag up or down to raise or lower it round that spot (within '+ED.trad+' units, smooth at the edges).\n'+B('The yellow triangles are the ones it changes','Ctrl: the whole cell (512 x 512)','Alt: just the corner point under the mouse, the edge of a cell, or else the one triangle','With two or more blocks selected, pressing on one shapes across them all (Ctrl: all of each)');
    if(m==='flatten'||m==='smooth')return(m==='flatten'?'Click on the terrain: the ground within '+ED.trad+' units takes that spot\'s height.':'Click on the terrain to smooth bumps within '+ED.trad+' units.')+'\n'+B('The yellow triangles are the ones it changes','Ctrl: the whole cell (512 x 512)','Alt: just the corner point under the mouse, the edge of a cell, or else the one triangle','With two or more blocks selected, clicking on one works across them all (Ctrl: all of each)');}
  return'';}
function edSetTool(t){
  edShapeClose();
  if(ED.match)edMatchEnd();
  if(ED.drop)edDrop(false);
  if(ED.trim){edTrimFlush();ED.trim=false;flash('Trim off');}
  if(ED.carry){edCarryEnd();flash('Copy: taken away');}
  const wasClip=ED.tool==='clip';
  EDDRAG=null;ED.prev=null;if(t!=='clip')ED.clip=null;else ED.clip={pts:[],flip:false};
  // (Rotate and Slide are the Texture tool's: they go off with it, not on again with the next Texture)
  if(t!==ED.tool){ED.faceOnly=false;ED.txBrush=false;ED.txPatch=null;ED.hold=null;ED.faces=null;ED.multi=null;ED.txAdj=null;}
  ED.tool=t;glcv.style.cursor=edCursor();
  if(wasClip){_edClipHov=null;EDFILL=null;ED.clipShow=false;edRzRestore();}else edSelFaceShow();
  lineDirty=true;requestDraw();edPanel();}
function edToolBind(el){
  el.querySelectorAll('[data-edtool]').forEach(b=>b.onclick=()=>edSetTool(b.getAttribute('data-edtool')));
  const s=$('edShape');if(s)s.onclick=()=>edShapeOpen();
  edShapeParamsBind(el);edBrushToolsBind();
  const ie=$('edIntoEnt');if(ie)ie.onchange=()=>{ED.into=ie.checked;};
  const rd=$('edRadial');if(rd)rd.onchange=()=>{ED.radial=rd.checked;};
  const cb=$('edCube');if(cb)cb.onchange=()=>{ED.cube=cb.checked;edHelpSync();};
  const sc=$('edStepC');if(sc)sc.oninput=()=>{MOD.stepI=+sc.value;$('modStep').value=MOD.stepI;$('modStepV').textContent=MOD_STEPS[MOD.stepI];$('edStepCV').textContent=MOD_STEPS[MOD.stepI];slidersPost();};
  const gp=$('edGridPC');if(gp)gp.onclick=()=>$('bGrid').click();
  const gs=$('edGridSzC');if(gs)gs.oninput=()=>setGridSize(+gs.value);
  const go=$('edGridOnC');if(go)go.onclick=()=>setGrid(!GRID.on);
  const mtc=$('bEdMatch');if(mtc)mtc.onclick=edMatchToggle;
  const dpl=$('bEdDPlane');if(dpl)dpl.onclick=()=>{const L=['any','xy','xz','yz'];ED.dplane=L[(L.indexOf(ED.dplane||'any')+1)%4];edPanel();};
  const tm=$('edTerrMode');if(tm)tm.onchange=()=>{ED.terr=tm.value;edPanel();};
  const tr=$('edTrad');if(tr)tr.onchange=()=>{ED.trad=+tr.value;edPanel();};
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=edRun(fn);};
  on('bEdCut',()=>edClipDo(false));on('bEdSplit',()=>edClipDo(true));
  on('bEdTJoin',()=>edTerrFitSel(false));on('bEdTFit',()=>edTerrFitSel(true));
  on('bEdTHoles',edTerrFillHolesSel);on('bEdTGaps',edTerrFillGaps);
  const tps=$('edTpShape');if(tps)tps.onchange=()=>{ED.tpShape=tps.checked;};
  const tfn=$('edTfTexN');if(tfn)tfn.onchange=()=>{ED.tfTexN=tfn.checked;};
  const tfs=$('edTfShape');if(tfs)tfs.onchange=()=>{ED.tfShape=tfs.checked;};
  for(const id in ED_TX_BTNS)on(id,()=>edFaceTex(ED_TX_BTNS[id]));
  on('bTxStreak',edTerrFixStreaks);
  for(const[id,a]of[['bTxLkH','h'],['bTxLkV','v']])on(id,()=>{ED.slideLock=ED.slideLock===a?null:a;edPanel();
    flash(ED.slideLock?'Slide locked: a drag moves the texture '+(a==='h'?'left-right':'up-down')+' only':'Slide unlocked: a drag moves the texture freely');});
  for(const[id,m]of[['bTxRot','rot'],['bTxSlide','slide']]){const b=$(id);if(b)b.onclick=()=>{
    ED.txAdj=ED.txAdj===m?null:m;
    // one of the three at a time: Rotate and Slide put the Dropper (and the texture it holds) away
    let letGo='';if(ED.txAdj){if(ED.drop)edDrop(false);if(ED.hold){ED.hold=null;letGo=' (the held texture is let go)';}}
    edPanel();
    flash(ED.txAdj?(m==='rot'?'Rotate on: left-drag on a brush face to turn its texture (Esc or a right click puts it back)'+letGo:'Slide on: left-drag on a brush face to slide its texture (Esc or a right click puts it back)'+letGo):'Rotate / Slide off: a click selects, as before');};}
  on('bEdTHideNew',()=>{ED.hideTerrNew=!ED.hideTerrNew;lineDirty=true;requestDraw();edPanel();
    flash(ED.hideTerrNew?'Yellow lines on new and changed terrain hidden (Show changes brings them back)':'New and changed terrain is outlined in yellow again');});
  on('bTxAll',()=>{ED.txPatch=null;ED.tileV=null;edSelFaceShow();edPanel();});
  on('bPCap',edPatchCap);on('bPThk',()=>{ED.thick=+$('edThick').value||16;edPatchThicken();});
  on('bPRa',()=>edPatchRows('w',true));on('bPRr',()=>edPatchRows('w',false));on('bPCa',()=>edPatchRows('h',true));on('bPCr',()=>edPatchRows('h',false));
  on('bEdReg',()=>{const m=$('edRegM');if(m)ED.regm=+m.value;edRegionSet(!ED.region);});
  on('bEdFlipC',()=>{ED.clip.flip=!ED.clip.flip;edClipPrev();});
  on('bEdCutX',edIxRun);
  on('bEdClipM',()=>{ED.clipMode=ED.clipMode==='eye'?'face':'eye';try{localStorage.setItem('mohaa_clip_mode',ED.clipMode);}catch(_e){}if(ED.clip)edClipPrev();edPanel();});on('bEdClrC',()=>{ED.clip={pts:[],flip:false};edClipPrev();edPanel();});}

// ---- outlines --------------------------------------------------------------------------------
const C_HOT=()=>{const c=hexRGB(TH.sel);return[c[0],c[1],c[2],1];},C_DIM=[1,1,1,0.5],C_BAD=[1,0.3,0.3,1],C_GOOD=[0.4,1,0.5,1];
function segPush(A,a,b,c){A.push(a[0],a[1],a[2],c[0],c[1],c[2],c[3],b[0],b[1],b[2],c[0],c[1],c[2],c[3]);}
function wEdges(A,w,c){const m=w.length/3;for(let i=0;i<m;i++){const j=(i+1)%m;segPush(A,[w[i*3],w[i*3+1],w[i*3+2]],[w[j*3],w[j*3+1],w[j*3+2]],c);}}
function facesEdges(A,faces,c){const ws=brushWindings(faces.map(planeOf));for(const w of ws)if(w)wEdges(A,w,c);
  (A.__f||(A.__f=[])).push(faces);}      // remembered, so edShow can show where the outline meets the ground
// beh: the outline of something being put down (Move, Copy, Draw, Resize), also drawn in purple
// where the world is in front of it; a hover outline is only drawn as it is
function edShow(H,L,beh){ED.prev=(H||L)?{H:H||[],L:L||[],faces:H&&H.__f?H.__f:null,Y:null,beh:!!beh}:null;lineDirty=true;requestDraw();}
// ---- where an outline being placed meets the world ---------------------------------------------
// The outline (Move, Copy, Draw) shows in red above the ground and in purple where it is inside
// the ground, a wall or another brush; a yellow line marks where its sides cut the surfaces.
let edBeh=[],edYel=[],edWBox=null;
const ED_PURPLE=[0.5,0.2,0.95,1],ED_YELLOW=[1,0.85,0.1,1];
// every world face's bounds, once per built map
function edWorldBoxes(){
  if(edWBox&&edWBox.sc===SC&&edWBox.n===SC.nf)return edWBox.b;
  const b=new Float32Array(SC.nf*6),P=SC.pos,T=SC.tri;
  for(let f=0;f<SC.nf;f++){let a0=1e30,a1=1e30,a2=1e30,z0=-1e30,z1=-1e30,z2=-1e30;const i0=SC.faceI0[f],n=SC.faceIN[f];
    for(let k=i0;k<i0+n;k++){const v=T[k]*3,x=P[v],y=P[v+1],z=P[v+2];
      if(x<a0)a0=x;if(x>z0)z0=x;if(y<a1)a1=y;if(y>z1)z1=y;if(z<a2)a2=z;if(z>z2)z2=z;}
    b.set([a0,a1,a2,z0,z1,z2],f*6);}
  edWBox={sc:SC,n:SC.nf,b:b};return b;}
// the segments where the sides of these brushes cut the faces of the world (not the ones selected)
function edIntersectLines(list){
  const out=[];if(!list||!list.length||!SC||!SC.nf)return out;
  const B=edWorldBoxes(),P=SC.pos,T=SC.tri;
  for(const faces of list){
    const pl=faces.map(planeOf);if(pl.some(x=>!x))continue;
    let ws;try{ws=brushWindings(pl);}catch(_e){continue;}
    const mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];
    for(const w of ws)if(w)for(let i=0;i<w.length;i++){const a=i%3;if(w[i]<mn[a])mn[a]=w[i];if(w[i]>mx[a])mx[a]=w[i];}
    if(mn[0]>mx[0])continue;
    for(let f=0;f<SC.nf;f++){
      const o=f*6;if(B[o]>mx[0]+1||B[o+3]<mn[0]-1||B[o+1]>mx[1]+1||B[o+4]<mn[1]-1||B[o+2]>mx[2]+1||B[o+5]<mn[2]-1)continue;
      if(faceVis&&!faceVis[f])continue;
      const pi=SC.facePrim[f],r=SC.prims[pi];if(SEL.has('p'+pi)||(r&&SEL.has('e'+r.ent)))continue;
      const i0=SC.faceI0[f],n=SC.faceIN[f];
      for(let k=i0;k<i0+n;k+=3){
        const V=[0,1,2].map(j=>{const v=T[k+j]*3;return[P[v],P[v+1],P[v+2]];});
        for(let i=0;i<pl.length;i++){
          const q=pl[i],d=V.map(v=>q[0]*v[0]+q[1]*v[1]+q[2]*v[2]-q[3]),pts=[];
          for(let a=0;a<3;a++){const b=(a+1)%3;
            if(Math.abs(d[a])<1e-6)pts.push(V[a]);
            else if(d[a]*d[b]<0){const t=d[a]/(d[a]-d[b]);pts.push([V[a][0]+(V[b][0]-V[a][0])*t,V[a][1]+(V[b][1]-V[a][1])*t,V[a][2]+(V[b][2]-V[a][2])*t]);}}
          if(pts.length<2)continue;
          let A=pts[0],C=pts[1];if(pts.length>2&&vdot(vsub(A,C),vsub(A,C))<1e-8)C=pts[2];
          let ok=true;
          for(let j=0;j<pl.length&&ok;j++){if(j===i)continue;const m=pl[j];
            const s0=m[0]*A[0]+m[1]*A[1]+m[2]*A[2]-m[3],s1=m[0]*C[0]+m[1]*C[1]+m[2]*C[2]-m[3],e=0.01;
            if(s0>e&&s1>e){ok=false;break;}
            if(s0>e){const t=(s0-e)/(s0-s1);A=[A[0]+(C[0]-A[0])*t,A[1]+(C[1]-A[1])*t,A[2]+(C[2]-A[2])*t];}
            else if(s1>e){const t=(s1-e)/(s1-s0);C=[C[0]+(A[0]-C[0])*t,C[1]+(A[1]-C[1])*t,C[2]+(A[2]-C[2])*t];}}
          if(!ok)continue;
          const dd=vsub(A,C);if(vdot(dd,dd)<0.01)continue;
          segPush(out,A,C,ED_YELLOW);
          if(out.length>7*2*6000)return out;}}}}
  return out;}

// ---- the mouse in the view -------------------------------------------------------------------
function edXY(e){const r=glcv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];}
function edHit(x,y){return hitInfo(pickAt(x,y),x,y);}
// a terrain pixel whose exact point the pick missed (along its outline): the ray on the terrain,
// or through the pixel's corners
function edHitT(x,y){const h=edHit(x,y),q=edPrimOfHit(h);if(q&&q.kind===2&&!h.point){const g=edTerrHit(x,y);if(g&&g.point)return g;
  for(const[dx,dy]of[[0.5,0.5],[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5]]){const pt=rayTris(cam.pos,screenRay(x+dx,y+dy),SC.faceI0[h.face],SC.faceIN[h.face]);if(pt){h.point=pt;break;}}}return h;}
function edSelectHit(h){SEL.clear();const k=h?keyOfHit(h):null;if(k)SEL.add(k);lastHit=h;selectionChanged();}
function edPrimOfHit(h){
  if(!h||h.face<0)return null;const pi=SC.facePrim[h.face],r=SC.prims[pi];if(!r)return null;
  const pr=MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];return pr?{pi:pi,ei:r.ent,bn:r.bn,pr:pr,kind:pr.kind,side:SC.faceSide[h.face]}:null;}
// where the mouse ray meets a plane (normal n, n.x = d), or null
function rayPlane(x,y,n,d){const o=cam.pos,r=screenRay(x,y),dn=vdot(n,r);if(Math.abs(dn)<1e-6)return null;const t=(d-vdot(n,o))/dn;if(t<=0)return null;return vadd(o,vscale(r,t));}
// how far along the line P + dir*t the mouse ray passes closest
function rayLineT(x,y,P,dir){const o=cam.pos,r=screenRay(x,y),w=vsub(P,o),a=vdot(dir,dir),b=vdot(dir,r),c=vdot(r,r),d=vdot(dir,w),e=vdot(r,w),den=a*c-b*b;
  if(Math.abs(den)<1e-9)return 0;return(b*e-c*d)/den;}
const AXV=k=>{const v=[0,0,0];v[k]=1;return v;};
// ---- the eyedropper: the next click on a surface puts its texture in the Texture box ---------
const DROPICON='<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M10.2 3.3l1.3-1.3a1.8 1.8 0 0 1 2.5 2.5l-1.3 1.3 .8.8-1.2 1.2-4.6-4.6 1.2-1.2z"/><path d="M8.5 5.5 2.8 11.2 2.2 13.8 4.8 13.2 10.5 7.5"/></svg>';
const DROPCUR='url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 16 16" fill="white" stroke="black" stroke-width="1.2" stroke-linejoin="round"><path d="M10.2 3.3l1.3-1.3a1.8 1.8 0 0 1 2.5 2.5l-1.3 1.3 .8.8-1.2 1.2-4.6-4.6 1.2-1.2z"/><path d="M8.5 5.5 2.8 11.2 2.2 13.8 4.8 13.2 10.5 7.5z"/></svg>')+'") 2 18, crosshair';
// Each tool's cursor in the view: a crosshair (its middle is the spot clicked) with a small
// picture at its lower right, the one on the tool's button, so the cursor tells which tool is
// on. Each line is drawn twice, a wide black one under a thin light one, so it shows on light
// and dark surfaces alike: the crosshair bright white, the picture a dimmer grey, so the eye
// goes to the crosshair. Select keeps the ordinary arrow. A browser that can't show the picture
// falls back to the plain crosshair.
const ED_CUR_PICS={
  draw:'M18 20H30V29H18Z',
  resize:'M24 17.5V30.5M21 20.5L24 17.5L27 20.5M21 27.5L24 30.5L27 27.5',
  move:'M24 17.5V30.5M17.5 24H30.5M22 19.5L24 17.5L26 19.5M22 28.5L24 30.5L26 28.5M19.5 22L17.5 24L19.5 26M28.5 22L30.5 24L28.5 26',
  clip:'M18.5 28a2 2 0 1 0 4 0a2 2 0 1 0-4 0M25.5 28a2 2 0 1 0 4 0a2 2 0 1 0-4 0M21.8 26.4L28 17.5M26.2 26.4L20 17.5',
  texture:'M18 18H30V30H18ZM22 18V30M26 18V30M18 22H30M18 26H30',
  terrain:'M17.5 29.5L21.5 22L24 25L27 19L30.5 29.5Z'};
const ED_CUR_CROSS='M10 1V7M10 13V19M1 10H7M13 10H19';
function edCurUrl(pic){
  const line=(d,w,c,o)=>'<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-opacity="'+o+'" stroke-linecap="round" stroke-linejoin="round"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">'+
    line(pic,2.6,'#000',0.55)+line(pic,1,'#a8a8a8',0.85)+line(ED_CUR_CROSS,3.4,'#000',1)+line(ED_CUR_CROSS,1.6,'#fff',1)+'</svg>';
  return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'") 10 10, crosshair';}
const ED_CURSORS={};
for(const k in ED_CUR_PICS)ED_CURSORS[k]=edCurUrl(ED_CUR_PICS[k]);
// the view's cursor for what the editor is doing now: the eyedropper's pipette, Match's copy
// arrow, else the tool's own (the ordinary arrow with Edit map off or Select on)
function edCursor(){
  if(!EON())return '';
  if(ED.drop)return DROPCUR;
  if(ED.match)return 'copy';
  return ED.tool==='select'?'':(ED_CURSORS[ED.tool]||'crosshair');}
let edDropAt=null;
function edDrop(on){
  ED.drop=!!on;edDropAt=null;
  if(ED.drop&&ED.txAdj){ED.txAdj=null;edPanel();}      // the Dropper and Rotate / Slide are never on together
  glcv.style.cursor=edCursor();
  edDropBtn();
  if(ED.drop)flash('Eyedropper: click a surface to take its texture (Esc cancels)');}
// the eyedropper's button is green only while it is picking (the cursor is the pipette)
function edDropBtn(){const b=$('bEdDrop');if(b)b.classList.toggle('on',!!ED.drop);}
// What the Texture tool lays with each click: ED.hold {tx, tile, surf}, from the eyedropper, an
// Alt+click, Browse or tool textures. The panel shows it with Let go; Let go, Esc or another
// tool drops it, and then a click only selects.
ED.hold=null;
ED.tileAlign=true;      // a held tiling is moved to sit on the face as it did on the one it was taken from
// How a terrain patch's texture lay when it was last taken {tx, tile}. It stays in every
// terrain mode, so new terrain (and paint) lays that texture the same way while the Texture
// box still names it. Browse, tool textures or taking from another kind of surface drops it.
ED.terrTake=null;
const edTerrTaken=tx=>ED.terrTake&&ED.terrTake.tx===tx?ED.terrTake.tile:null;
// a new terrain texture line c at org: laid as taken, the cell at base getting the very
// numbers taken and any others carrying the picture on from it. False if nothing was taken.
function edTerrLayTaken(c,tx,org,base){
  const t=edTerrTaken(tx);if(!t)return false;
  edTerrTileApply(c,Object.assign({},t,{org:base}),org,tx);return true;}
function edHoldSet(tx,tile,surf){
  const el=$('edTex');if(el)el.value=tx;
  const lay=tile&&tile.kind==='terrain'?tile:null;
  ED.terrTake=lay?{tx:tx,tile:lay}:null;
  if(!edTexPainting()){ED.hold=null;
    let say='Texture: '+tx;
    if(lay&&ED.tool==='terrain')say+=', laid as taken (scale '+lay.sc.map(fmt).join(' ')+', rotate '+fmt(lay.rot)+', shift '+lay.sh.map(fmt).join(' ')+') on new terrain';
    flash(say);edPanel();return;}
  ED.hold={tx:tx,tile:tile||null,surf:surf||null};if(tile)ED.tileV=tile;
  ED.txAdj=null;                         // a held texture is laid by a click: Rotate / Slide would take that click
  flash('Holding '+tx+(tile&&tile.kind==='face'?' (scale '+tile.sc.map(fmt).join(' ')+', rotate '+fmt(tile.rot)+', shift '+tile.sh.map(fmt).join(' ')+')':'')+
    (ED.tool==='texture'&&edSurfHeld(tx)?', surface content '+edSurfSay(surf):'')+
    (ED.tool==='texture'?': click a face to lay it (Ctrl+click: the whole brush); Esc lets it go':': click a terrain patch to lay it'));
  edPanel();}
function edHoldDrop(quiet){if(!ED.hold)return false;ED.hold=null;if(!quiet)flash('Let go of the texture: a click selects');edPanel();return true;}
function edHoldHtml(){
  if(ED.tool!=='texture')return'';
  const H=ED.hold;
  if(!H)return'<div class="co" style="margin-top:4px">No texture held: a click selects a face (Ctrl+click: the whole brush). Take one to lay with the eyedropper or Alt+click, or choose one with Browse... or tool textures.</div>';
  const t=H.tile&&H.tile.kind==='face'?H.tile:null;
  return'<div class="row" style="gap:6px;align-items:center;margin-top:4px;padding:3px 5px;border:1px solid var(--accent);border-radius:4px"><span>Holding <b>'+esc(H.tx)+'</b>'+
    (t?' <span class="co">scale '+t.sc.map(fmt).join(' ')+' · rotate '+fmt(t.rot)+' · shift '+t.sh.map(fmt).join(' ')+'</span>':'')+
    '<br><span class="co">Each click lays it on that face (Ctrl+click: the whole brush).</span>'+
    (t&&t.ctr?'<br><label class="co" title="On: the picture lies on each face as it did where it was taken (a copy of a brush looks the same). Off: the very same numbers, so faces side by side carry the picture on from one to the next."><input type="checkbox" id="edHoldAl"'+(ED.tileAlign!==false?' checked':'')+'> line up with where it was taken</label>':'')+
    (H.surf?'<br><label class="co" title="'+esc('On: Ctrl+click (and Apply on whole brushes) also gives the brush the surface content and surface flags of the face it was taken from.\nContents: '+
      (bitNames(H.surf.cont,CF_NAMES).join(' ')||'as the texture says')+'\nSurface: '+(bitNames(H.surf.flags,SF_NAMES).join(' ')||'as the texture says')+
      '\n\nA click on one face lays only no marks, slick and no fall damage: the rest belongs to the whole brush.\n\nOff: the brush stays detail or solid as it is, and only the texture says what it stops.')+
      '"><input type="checkbox" id="edHoldSf"'+(ED.surfToo!==false?' checked':'')+'> its surface content too (Ctrl+click): '+esc(edSurfSay(H.surf))+'</label>':'')+'</span>'+
    '<button class="sm" id="bEdHoldX" title="Stop laying this texture: clicks only select again (Esc)">Let go</button></div>';}
// the texture of what a click hit: a brush face, a patch, a terrain patch, or any other
// surface the page draws (a .bsp's own draw surfaces); null for a model or an entity
function edTexAt(h){
  if(!h||h.face<0)return null;
  const q=edPrimOfHit(h);
  if(q&&q.kind===0){const f=q.pr.d.faces[q.side];if(f&&f.tex)return f.tex;}
  else if(q&&q.kind===1){if(q.pr.d.tex)return q.pr.d.tex;}
  else if(q&&q.kind===2&&h.point){const t=q.pr.d,nx=(t.W-1)/8,ny=(t.H-1)/8;
    const pi=Math.max(0,Math.min(nx-1,Math.floor((h.point[0]-t.org[0])/512))),pj=Math.max(0,Math.min(ny-1,Math.floor((h.point[1]-t.org[1])/512)));
    const c=t.corners[pj*(nx+1)+pi]||t.corners[0];if(c&&c.tex)return c.tex;}
  const te=TEX[SC.faceTex[h.face]];
  return te&&te.n?te.n.replace(/^textures\//,''):null;}
function edDropTake(h){
  const tx=edTexAt(h);
  if(!tx){flash(h&&h.face<0?'That is a model or an entity: click a brush, patch or terrain surface':'Nothing there: click a surface');return false;}
  let tile=null,surf=null;try{tile=edTileAt(h);surf=edSurfAt(h);}catch(_e){}
  // it only takes: the texture goes into the Texture box, and the Texture tool (or terrain
  // paint) holds it, with its tiling and surface content, to lay with each click
  edDrop(false);edHoldSet(tx,tile,surf);return true;}
// a press on the view while it's on: the camera still turns on a drag; a click (no drag) takes
window.addEventListener('mousedown',e=>{if(ED.drop&&e.button===0&&e.target===glcv)edDropAt=[e.clientX,e.clientY];},true);
window.addEventListener('mouseup',e=>{
  if(!ED.drop||e.button!==0||!edDropAt||!MAP)return;
  const a=edDropAt;edDropAt=null;
  if(Math.abs(e.clientX-a[0])+Math.abs(e.clientY-a[1])>4)return;
  e.stopPropagation();try{drag=null;}catch(_e){}
  const[x,y]=edXY(e);
  try{edDropTake(edHitT(x,y));}catch(err){flash(err.message);}},true);
// ---- selecting a brush entity's brushes one by one (editor on) -----------------------------
// With the editor on, a click picks the brush under the mouse, a door's origin brush apart
// from its door; Shift+click adds or takes away one brush. Every brush of an entity selected
// is that entity for Copy (a new entity). Modify still has the entity's row (its keys, Move
// as a whole), for the entity whose brushes are selected.
function edKeyOfPrim(pi){const r=SC.prims[pi];if(!r)return null;return(r.ent>0&&!isWorldlike(r.ent)&&!EON())?'e'+r.ent:'p'+pi;}
const _keyOfHit=keyOfHit;
keyOfHit=function(h){if(EON()&&h&&h.prim>=0&&SC.prims[h.prim]&&h.ent>0&&MAP.ents[h.ent]&&MAP.ents[h.ent].prims.length)return'p'+h.prim;return _keyOfHit(h);};
const _selFocusEnt=selFocusEnt;
selFocusEnt=function(){const ei=_selFocusEnt();if(ei>=0||!EON()||selectedEnts().size)return ei;
  const S=new Set();for(const pi of selectedPrims()){const r=SC.prims[pi];if(r)S.add(r.ent);}
  if(S.size===1){const e=[...S][0];if(e>0&&!isWorldlike(e))return e;}
  return ei;};
// the changes that move what a carry holds by o (an entity whose every brush moves takes its
// origin key along)
function edMoveOps(C,o){
  const ops=[];
  const put=it=>{const pr=it.pr;ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:it.text(o),sel:null});};
  for(const g of C.groups.values())g.forEach(put);
  for(const E of C.ents){E.items.forEach(put);
    const e=MAP.ents[E.ei],first=Math.min(...E.items.map(it=>it.pr.ts)),head=D.srcText.slice(e.ts,first),m=/"origin"\s+"([^"]*)"/i.exec(head);
    if(m){const v=m[1].trim().split(/\s+/).map(Number);if(v.length===3&&v.every(isFinite))
      ops.push({at:e.ts+m.index,del:m[0],ins:'"origin" "'+v.map((x,i)=>fmt(x+o[i])).join(' ')+'"',sel:null});}}
  return ops;}
// Move with the brush pressed already in a selection of more: the whole selection moves, an
// entity whose every brush is in it with its origin key
function edMoveSelDown(h,q,e){
  const inSel=SEL.has('p'+q.pi)||SEL.has('e'+q.ei);if(!inSel)return false;
  let c;try{c=edCopySet();}catch(_e){return false;}
  if(c.pts)return false;
  const C=edCarryBuild(c);if(C.n<2)return false;
  const keep=[...SEL];
  const d={kind:'move',off:[0,0,0]};
  const low=C.terr?null:edMoveLow(c.prims.concat(...c.ents.map(ei=>primsOfEnt(ei))));
  const S=edMoveState(h,low,C.terr,C.tall);
  d.move=(mx,my,ev)=>{edMoveXY=[mx,my];const o=edMoveSolve(S,mx,my,ev);if(!o)return;
    d.off=o;edCarryShow(o,C);flash('move '+C.n+' by '+o.map(fmt).join(' ')+edMoveTxt(S));};
  d.up=()=>{EDDRAG=null;edMoveXY=null;edShow();const o=d.off;if(!o[0]&&!o[1]&&!o[2])return;
    edDoMany(edMoveOps(C,o),C.n+' moved '+o.map(fmt).join(' '));
    SEL.clear();for(const k of keep)SEL.add(k);selectionChanged();lineDirty=true;requestDraw();};
  EDDRAG=d;return true;}
// Resize: the face the mouse is over (or the corner / edge it would take) outlined in green
let _edRzT=0,_edRzOn=false,_edRzKey='';
// what the hover lights up besides the green lines: the white crosses of the corners it would
// take turned green (red: Ctrl+Alt would remove them), {sel, ids, c}; and the face it would pull
// filled green instead of the selection's red (the page's selHot). True when the fill changed.
let _edRzMk=null,_edRzMkKey='';
function edRzHot(mk,face){
  const k=mk?mk.sel+'|'+mk.ids.join(',')+'|'+mk.c.join(','):'';
  if(k!==_edRzMkKey){_edRzMkKey=k;_edRzMk=mk;lineDirty=true;requestDraw();}
  const fk=face?face.pi+':'+face.side:'',ok=selHot?selHot.pi+':'+selHot.side:'';
  if(fk===ok)return false;
  selHot=face;try{rebuildSelection();}catch(_e){}requestDraw();return true;}
// The green lines take the place of the selection's red (and the mouse-over's) outline on
// that face or edge: those outlines are drawn after every other line, so the edges under
// the green are left out of them while it shows (edRzOutlines), and put back after.
function edRzOutlines(pi,skip){
  if(!gl)return;
  const mine=q=>typeof pi==='number'?q===pi:pi.has(q);      // one brush or block, or a Set of them
  const of=(pis,cut)=>{const edg=[];for(const q of pis){const p=SC.prims[q];if(!p)continue;const fo=selFaceOf?selFaceOf(q):-1;if(fo===-2)continue;
    for(let f=p.f0;f<p.f1;f++){if(faceVis&&!faceVis[f])continue;if(typeof fo==='object'?!fo.has(SC.faceSide[f]):fo>=0&&SC.faceSide[f]!==fo)continue;const ea=SC.faceE0[f],ec=SC.faceEN[f];
      for(let k=ea;k+1<ea+ec;k+=2){const a=SC.edge[k],b=SC.edge[k+1];if(cut&&mine(q)&&skip(a,b))continue;edg.push(a,b);}}}return edg;};
  const sel=[...selectedPrims()];for(const ei of selectedEnts())sel.push(...primsOfEnt(ei));
  const se=of(sel,true);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.selE);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(se.length?se:[0,0]),gl.DYNAMIC_DRAW);selEdgeCount=se.length;
  const hk=setHover.key;
  if(hk&&!SEL.has(hk)&&hovEdgeCount){const hp=hk[0]==='p'?[+hk.slice(1)]:primsOfEnt(+hk.slice(1)),he=of(hp,true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,B.hovE);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(he.length?he:[0,0]),gl.DYNAMIC_DRAW);hovEdgeCount=he.length;}
  requestDraw();}
function edRzRestore(){try{rebuildSelection();refreshHover();}catch(_e){}}
function edResizeHover(x,y,alt,scale,ctrl){
  const H=[],G=C_GOOD;let key='',pi=-1,skip=null,mk=null,hotF=null;
  const P=SC.pos,near=(v,q)=>Math.abs(P[v*3]-q[0])<0.05&&Math.abs(P[v*3+1]-q[1])<0.05&&Math.abs(P[v*3+2]-q[2])<0.05;
  try{const g=edGrabAt(x,y,alt&&!scale&&!ctrl);
    // the corners it would take light up: the corner, or both ends of the edge (not the new
    // middle corner of an Alt split)
    if(g&&g.kind!=='ppt'&&ED.sel&&!(alt&&!ctrl&&!scale&&g.kind==='edge'))mk={sel:ED.sel.ei+':'+ED.sel.bn,ids:g.ids.slice(),c:ctrl&&alt&&!scale?C_BAD:G};
    const cross=(i,c)=>{const p=g.G.V[i],r=edVertR(g.G,i);for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=r;b[k]+=r;segPush(H,a,b,c);}};
    if(g&&g.kind!=='ppt'&&(scale||(ctrl&&alt))){
      // Ctrl+Shift on a corner: its edges; on an edge: the edge. Ctrl+Alt: what would be removed, in red
      const c=scale?G:C_BAD,i=g.ids[0];
      if(g.kind==='vert'){cross(i,c);if(scale)for(const e of g.G.E){const o=e[0]===i?e[1]:e[1]===i?e[0]:-1;if(o>=0)segPush(H,g.G.V[i],g.G.V[o],c);}}
      else{g.ids.forEach(k=>cross(k,c));segPush(H,g.G.V[g.ids[0]],g.G.V[g.ids[1]],c);}
      key=(scale?'S':'R')+g.kind+':'+g.ids.join(',');}
    else if(scale){
      // Ctrl+Shift away from the corners and edges: the whole face that would grow or shrink
      const hq=edPrimOfHit(edHit(x,y)),T=TURN.has(hq?hq.ei:ED.sel?ED.sel.ei:-1)?null:edScaleTarget(null,hq);
      if(T){const sp=T.pl;wEdges(H,T.w,G);pi=hq?hq.pi:SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn);
        key='s:'+pi+':'+T.k;hotF={pi:pi,side:T.k};
        skip=(a,b)=>{const on=v=>Math.abs(P[v*3]*sp[0]+P[v*3+1]*sp[1]+P[v*3+2]*sp[2]-sp[3])<0.05;return on(a)&&on(b);};}}
    else if(g&&(g.kind==='vert'||g.kind==='edge')){
      // Alt: the edge that would be split, with a cross where the new corner goes (its middle)
      const marks=alt&&g.kind==='edge'?[{p:vscale(vadd(g.G.V[g.ids[0]],g.G.V[g.ids[1]]),0.5),r:Math.min(edVertR(g.G,g.ids[0]),edVertR(g.G,g.ids[1]))}]:g.ids.map(i=>({p:g.G.V[i],r:edVertR(g.G,i)}));
      for(const m of marks)for(let k=0;k<3;k++){const a=m.p.slice(),b=m.p.slice();a[k]-=m.r;b[k]+=m.r;segPush(H,a,b,G);}
      if(g.kind==='edge'){const A=g.G.V[g.ids[0]],B2=g.G.V[g.ids[1]];segPush(H,A,B2,G);
        pi=SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn);
        skip=(a,b)=>(near(a,A)&&near(b,B2))||(near(a,B2)&&near(b,A));}
      key=g.kind+(alt?'a':'')+':'+g.ids.join(',');}
    else if(!g){const h=edHit(x,y),q=edPrimOfHit(h);
      if(q&&q.kind===0&&!TURN.has(q.ei)){const fs=edFaces(q.pr),w=edCheck(fs).ws[q.side],pl=planeOf(fs[q.side]);
        if(w){wEdges(H,w,G);pi=q.pi;key='f:'+q.pi+':'+q.side;hotF={pi:q.pi,side:q.side};
          if(pl)skip=(a,b)=>{const on=v=>Math.abs(P[v*3]*pl[0]+P[v*3+1]*pl[1]+P[v*3+2]*pl[2]-pl[3])<0.05;return on(a)&&on(b);};}}}}catch(_e){}
  key+='|'+setHover.key+'|'+[...SEL].slice(0,32).join(',');
  // (a new fill rebuilds the selection's lines too, so the outline under the green is taken out again)
  if(edRzHot(H.length?mk:null,H.length?hotF:null))_edRzKey='';
  if(H.length){_edRzOn=true;edShow(H,null);if(key!==_edRzKey){_edRzKey=key;if(skip)edRzOutlines(pi,skip);else edRzRestore();}}
  else if(_edRzOn){_edRzOn=false;_edRzKey='';edShow();edRzRestore();}}
window.addEventListener('mousemove',e=>{
  if(ED.tool!=='resize'||!EON()||!MAP||EDDRAG||ED.carry||ED.drop){if(!EDDRAG)edRzHot(null,null);if(_edRzOn&&!EDDRAG){_edRzOn=false;_edRzKey='';edRzRestore();}return;}
  if(e.target!==glcv){edRzHot(null,null);if(_edRzOn){_edRzOn=false;_edRzKey='';edShow();edRzRestore();}return;}
  const now=performance.now();if(now-_edRzT<50)return;_edRzT=now;
  // the corner crosses keep their size on screen: redraw them once the camera has moved a good way
  if(_edMkCam&&Math.hypot(cam.pos[0]-_edMkCam[0],cam.pos[1]-_edMkCam[1],cam.pos[2]-_edMkCam[2])>40){lineDirty=true;requestDraw();}
  const[x,y]=edXY(e);edResizeHover(x,y,e.altKey,(e.ctrlKey||e.metaKey)&&e.shiftKey,e.ctrlKey||e.metaKey);},true);
// ---- the Dropper and the Texture tool: what the next click takes or paints, in yellow ------
// a brush face (every face of the brush with Ctrl on the Texture tool), a whole patch, the
// terrain patch (512 units) under the mouse, or a .bsp surface; where the selection's red
// outline runs along it, the yellow takes its place
const C_TXH=[1,0.9,0.15,1];
let _edTxT=0,_edTxOn=false,_edTxKey='',_edTxXY=null,_edTxSC=null,_edTxWhole=false,_edTxPick=false,_edTxTo=0;
const edCtrl=e=>!!e&&!!(e.ctrlKey||e.metaKey);
function edTxActive(){return EON()&&!!MAP&&!!SC&&!EDDRAG&&!ED.carry&&(ED.drop||edTexPainting())&&!(_edTxPick&&ED.tool==='terrain'&&!ED.drop);}
function edTxOff(){if(_edTxOn){_edTxOn=false;_edTxKey='';edShow();edRzRestore();}}
function edTexHover(x,y,whole){
  const H=[],Y=C_TXH,P=SC.pos;let key='',pi=-1,skip=null;
  const pt=v=>[P[v*3],P[v*3+1],P[v*3+2]];
  try{const terr=!ED.drop&&ED.tool==='terrain',h=terr?edTerrHit(x,y):edHitT(x,y);
    if(h&&h.face>=0){const q=edPrimOfHit(h);
      if(q&&q.kind===0&&!terr){const fs=edFaces(q.pr),c=edCheck(fs);pi=q.pi;
        const X=q.ei>0?doorXf(q.ei):null;          // (turned by its angles, moved in Modify, or a door that has swung)
        if(X)c.ws=c.ws.map(w=>{if(!w)return w;const o=[];for(let i=0;i<w.length;i+=3)o.push(...xfP(X,[w[i],w[i+1],w[i+2]]));return o;});
        if(whole&&!ED.drop&&ED.tool==='texture'){for(const w of c.ws)if(w)wEdges(H,w,Y);key='b:'+pi;skip=()=>true;}
        else{const w=c.ws[q.side],pl=SC.facePlane[h.face]||planeOf(fs[q.side]);
          if(w){wEdges(H,w,Y);key='f:'+pi+':'+q.side;
            if(pl){const on=v=>Math.abs(P[v*3]*pl[0]+P[v*3+1]*pl[1]+P[v*3+2]*pl[2]-pl[3])<0.05;skip=(a,b)=>on(a)&&on(b);}}}}
      else if(q&&q.kind===1&&!terr){const p=SC.prims[q.pi];pi=q.pi;key='p:'+pi;skip=()=>true;
        for(let f=p.f0;f<p.f1;f++){if(faceVis&&!faceVis[f])continue;const ea=SC.faceE0[f],ec=SC.faceEN[f];
          for(let k=ea;k+1<ea+ec;k+=2)segPush(H,pt(SC.edge[k]),pt(SC.edge[k+1]),Y);}}
      else if(q&&q.kind===2&&h.point){   // the 8 x 8 squares one texture line covers, along the ground
        const t=q.pr.d,W=t.W,Hh=t.H,nbx=Math.max(1,(W-1)>>3),nby=Math.max(1,(Hh-1)>>3),ht=t.heights;
        const bx=Math.max(0,Math.min(nbx-1,Math.floor((h.point[0]-t.org[0])/512))),by=Math.max(0,Math.min(nby-1,Math.floor((h.point[1]-t.org[1])/512)));
        const i0=bx*8,i1=bx===nbx-1?W-1:i0+8,j0=by*8,j1=by===nby-1?Hh-1:j0+8;
        const V=(i,j)=>[t.org[0]+i*64,t.org[1]+j*64,t.org[2]+(ht?ht[j*W+i]||0:0)];
        for(let i=i0;i<i1;i++){segPush(H,V(i,j0),V(i+1,j0),Y);segPush(H,V(i,j1),V(i+1,j1),Y);}
        for(let j=j0;j<j1;j++){segPush(H,V(i0,j),V(i0,j+1),Y);segPush(H,V(i1,j),V(i1,j+1),Y);}
        // Ctrl: every triangle of the cell, the cut-away ones too (Ctrl+click fills them)
        if(whole&&!ED.drop)for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){const tr=terrainTris(i,j);
          for(let g=0;g<2;g++){const a=V(...tr[g*3]),b=V(...tr[g*3+1]),c=V(...tr[g*3+2]);segPush(H,a,b,Y);segPush(H,b,c,Y);segPush(H,c,a,Y);}}
        pi=q.pi;key='t:'+pi+':'+bx+':'+by+(whole?':w':'');
        const x0=t.org[0]+i0*64-0.05,x1=t.org[0]+i1*64+0.05,y0=t.org[1]+j0*64-0.05,y1=t.org[1]+j1*64+0.05;
        const inn=v=>P[v*3]>=x0&&P[v*3]<=x1&&P[v*3+1]>=y0&&P[v*3+1]<=y1;skip=(a,b)=>inn(a)&&inn(b);}
      else if(!q&&ED.drop){const f=h.face,ea=SC.faceE0[f],ec=SC.faceEN[f],vs=new Set();   // a surface of the page's own (a .bsp's)
        for(let k=ea;k+1<ea+ec;k+=2){const a=SC.edge[k],b=SC.edge[k+1];segPush(H,pt(a),pt(b),Y);vs.add(a);vs.add(b);}
        pi=SC.facePrim?SC.facePrim[f]:-1;key='s:'+f;if(pi!=null&&pi>=0)skip=(a,b)=>vs.has(a)&&vs.has(b);}}}catch(_e){H.length=0;}
  if(SC!==_edTxSC){_edTxSC=SC;_edTxKey='';}
  key+='|'+setHover.key+'|'+[...SEL].slice(0,32).join(',');
  if(H.length){_edTxOn=true;edShow(H,null);if(key!==_edTxKey){_edTxKey=key;if(skip&&pi>=0)edRzOutlines(pi,skip);else edRzRestore();}}
  else if(_edTxOn){_edTxOn=false;_edTxKey='';edShow();edRzRestore();}}
// once more where the mouse is: after a click (the map is built again), Shift, or a tool change
function edTxKick(){clearTimeout(_edTxTo);_edTxTo=setTimeout(()=>{
  if(!edTxActive()||!_edTxXY){if(!EDDRAG)edTxOff();return;}_edTxKey='';edTexHover(_edTxXY[0],_edTxXY[1],_edTxWhole);},0);}
window.addEventListener('mousemove',e=>{
  _edTxWhole=edCtrl(e);_edTxPick=e.shiftKey;
  if(!edTxActive()){if(!EDDRAG)edTxOff();return;}
  if(e.target!==glcv){_edTxXY=null;edTxOff();return;}
  const[x,y]=edXY(e);_edTxXY=[x,y];
  const now=performance.now();clearTimeout(_edTxTo);
  if(now-_edTxT<50){_edTxTo=setTimeout(()=>{if(edTxActive()&&_edTxXY){_edTxT=performance.now();edTexHover(_edTxXY[0],_edTxXY[1],_edTxWhole);}},50);return;}
  _edTxT=now;edTexHover(x,y,_edTxWhole);},true);
window.addEventListener('mouseup',()=>{if(_edTxOn||edTxActive())edTxKick();},true);
for(const ev of['keydown','keyup'])window.addEventListener(ev,e=>{_edTxWhole=edCtrl(e);_edTxPick=e.shiftKey;if(_edTxOn||edTxActive())edTxKick();},true);
// ---- Copy (Alt+C): the selected brushes, patches, terrain blocks and brush entities again ----
// They follow the mouse (their middle under it, their bottom on the surface it is over, on
// the grid; terrain on its 64-unit steps) until a click puts them down: brushes, patches and
// terrain into the entity each came from, a brush entity as a new entity at the end of the
// map (without targetname or target, as Modify's Copy). One Undo takes them all away.
function edBrushEnt(ei){const e=MAP.ents[ei];return !!e&&ei>0&&ei<MAP.nMap&&!e.scr&&!isWorldlike(ei)&&e.ts>=0&&e.prims.some(Boolean);}
function edCopySet(){
  const byEnt=new Map(),prims=[],ents=[],pts=[];
  for(const pi of selectedPrims()){const r=SC.prims[pi];if(!r||!MAP.ents[r.ent]||!MAP.ents[r.ent].prims[r.bn])continue;
    let L=byEnt.get(r.ent);if(!L){L=[];byEnt.set(r.ent,L);}L.push(pi);}
  // every brush of a brush entity selected: the entity itself (a copy is a new entity)
  for(const[ei,L]of byEnt){if(edBrushEnt(ei)&&L.length>=primsOfEnt(ei).length)ents.push(ei);else prims.push(...L);}
  for(const ei of selectedEnts()){if(edBrushEnt(ei)){if(!ents.includes(ei))ents.push(ei);}else if(ei>0)pts.push(ei);}
  // Modify's row for the entity whose brushes are selected is only its focus
  for(const m of modSelEnts(false)){if(m.ei!=null&&byEnt.has(m.ei))continue;
    if(m.ei!=null&&edBrushEnt(m.ei)){if(!ents.includes(m.ei))ents.push(m.ei);}else if(m.ei==null||!pts.includes(m.ei))pts.push(m);}
  return{prims:prims,ents:ents,pts:pts.length};}
// the Editor's own Copy / Undo / Redo / Delete row (under Angles): Copy and Delete take the
// selected brushes, patches, terrain blocks and brush entities; Modify's buttons take its
// entities. (Alt+C still copies whichever is selected.)
// ---- Make material clips: convex solid brushes shaped on an entity's model ---------------------
// A prop of the compiled map (a static model) has no collision at all, and a script_model with a
// .tik is solid as its plain box (scriptslave.cpp: SOLID_BBOX), so both get nothing of their shape
// or material in game. Many maps therefore have hand-made clip brushes (woodclip, metalclip...)
// round such things. This makes them from the mesh. A model is built of separate pieces (a wheel,
// a strut, a plate, a drum), so each connected piece gets the convex brush that wraps it: a round
// piece comes out as a prism with its own number of sides, a slanted one slanted. A piece that
// leaves much empty room inside its wrapping (an L, a U, a bent plate) is cut in two, again while
// that helps. Neighbours that fit one brush together are joined, pieces buried inside another
// brush are left out, and the total stays under a hundred, ready to be trimmed by hand.
const CLIP_PARM={wood:'woodclip',metal:'metalclip',glass:'glassclip',dirt:'dirtclip',rock:'stoneclip',stone:'stoneclip',
  sand:'sandclip',grass:'grassclip',mud:'mudclip',snow:'snowclip',gravel:'gravelclip',foliage:'foliageclip',
  paper:'paperclip',carpet:'carpetclip',grill:'grillclip',puddle:'puddleclip'};
// when a surface's shader says nothing: its texture's (or the model's) name
const CLIP_WORDS=[[/glass|window|windshield/,'glass'],[/sand|burlap|sack/,'sand'],[/dirt|earth|soil/,'dirt'],
  [/stone|brick|concrete|rock|cement|plaster/,'rock'],[/grass/,'grass'],[/mud/,'mud'],[/snow/,'snow'],
  [/foliage|leaf|tree|bush|branch/,'foliage'],[/paper|map|book/,'paper'],[/carpet|rug/,'carpet'],
  [/wood|crate|plank|board|barrel|door|furniture|table|chair|bench|pallet|fence/,'wood'],
  [/metal|steel|iron|tank|truck|jeep|vehicle|gun|cannon|turret|flak|rust|engine|wheel|tire|ammo|helmet|mg42/,'metal']];
// the material (a CLIP_PARM key) of a surface of a model: its shader's surfaceparm, else words
function edClipMat(ti,mdl){
  // the game's own sandbags use dirt (its bullet hits look better than sand's)
  if(/sandbag/.test(String(mdl).toLowerCase()))return 'dirt';
  const T=(typeof TEX!=='undefined'&&TEX[ti])||{};
  for(const q of T.p||[])if(CLIP_PARM[String(q).toLowerCase()])return String(q).toLowerCase();
  const nm=String(T.n||'').toLowerCase();
  for(const[re,k]of CLIP_WORDS)if(re.test(nm))return k;
  for(const[re,k]of CLIP_WORDS)if(re.test(mdl))return k;
  return 'metal';}   // nothing says otherwise: most models are hard objects, so metal
const MC_ALL=6000;           // at 100% accuracy, no more brushes than this (the biggest triangles first)
const MC_THIN=2;             // a flat plate or a wire is made at least this thick
const MC_OVER=1.5;           // a brush corner stands no further than this outside the shape it wraps
function edMcEigen(C){      // axes of a symmetric 3x3 (Jacobi): three unit vectors
  const A=[C[0].slice(),C[1].slice(),C[2].slice()],V=[[1,0,0],[0,1,0],[0,0,1]];
  for(let it=0;it<24;it++){
    let p=0,q=1,m=Math.abs(A[0][1]);
    if(Math.abs(A[0][2])>m){p=0;q=2;m=Math.abs(A[0][2]);}
    if(Math.abs(A[1][2])>m){p=1;q=2;m=Math.abs(A[1][2]);}
    if(m<1e-9)break;
    const th=(A[q][q]-A[p][p])/(2*A[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),sn=t*c;
    for(let k=0;k<3;k++){const kp=A[k][p],kq=A[k][q];A[k][p]=c*kp-sn*kq;A[k][q]=sn*kp+c*kq;}
    for(let k=0;k<3;k++){const pk=A[p][k],qk=A[q][k];A[p][k]=c*pk-sn*qk;A[q][k]=sn*pk+c*qk;}
    for(let k=0;k<3;k++){const kp=V[k][p],kq=V[k][q];V[k][p]=c*kp-sn*kq;V[k][q]=sn*kp+c*kq;}}
  return[0,1,2].map(j=>[V[0][j],V[1][j],V[2][j]]);}
// the three directions the points spread along, longest first or not (their principal axes)
function edMcAxes(P){
  const m=[0,0,0];for(const p of P)for(let k=0;k<3;k++)m[k]+=p[k]/P.length;
  const C=[[0,0,0],[0,0,0],[0,0,0]];
  for(const p of P){const d=[p[0]-m[0],p[1]-m[1],p[2]-m[2]];for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[a][b]+=d[a]*d[b];}
  return edMcEigen(C).map(e=>vnorm(e)||[1,0,0]);}
// points snapped to quarter units, each once
function edMcSnap(P){
  const seen=new Set(),out=[];
  for(const p of P){const q=[Math.round(p[0]*4)/4,Math.round(p[1]*4)/4,Math.round(p[2]*4)/4],k=q[0]+','+q[1]+','+q[2];
    if(!seen.has(k)){seen.add(k);out.push(q);}}
  return out;}
// the convex wrapping of some points: {v: volume, pts: its corners, F: its triangles}. A flat or
// wire-thin set is given MC_THIN of thickness first, so it wraps into a solid.
function edMcHull(P){
  let Q=edMcSnap(P);if(!Q.length)return null;
  for(const e of Q.length>2?edMcAxes(Q):[[1,0,0],[0,1,0],[0,0,1]]){
    let lo=1e30,hi=-1e30;for(const p of Q){const u=vdot(p,e);if(u<lo)lo=u;if(u>hi)hi=u;}
    if(hi-lo<MC_THIN){const d=(MC_THIN-(hi-lo))/2,R=[];for(const p of Q){R.push(vadd(p,vscale(e,d)),vsub(p,vscale(e,d)));}Q=edMcSnap(R);}}
  const F=hull3(Q);if(!F||F.length<4)return null;
  const used=new Set();for(const f of F)for(const i of f.v)used.add(i);
  const c=[0,0,0];for(const i of used)for(let k=0;k<3;k++)c[k]+=Q[i][k]/used.size;
  let v=0;for(const f of F){const a=Q[f.v[0]],nn=vcross(vsub(Q[f.v[1]],a),vsub(Q[f.v[2]],a));f.area=Math.hypot(nn[0],nn[1],nn[2])/2;
    v+=f.area*Math.abs(vdot(f.n,c)-f.d)/3;}
  return{v:v,pts:[...used].map(i=>Q[i]),F:F,all:Q};}
// a polygon list cut by a plane into what is below it and what is above it
function edMcCut(polys,e,t){
  const A=[],B=[];
  for(const g of polys){const d=g.p.map(p=>vdot(p,e)-t);
    if(d.every(x=>x<=0.01)){A.push(g);continue;}
    if(d.every(x=>x>=-0.01)){B.push(g);continue;}
    const a=[],b=[];
    for(let i=0;i<g.p.length;i++){const j=(i+1)%g.p.length,p=g.p[i];
      if(d[i]<=0)a.push(p);if(d[i]>=0)b.push(p);
      if(d[i]*d[j]<0){const s=d[i]/(d[i]-d[j]),m=[0,1,2].map(k=>p[k]+(g.p[j][k]-p[k])*s);a.push(m);b.push(m);}}
    if(a.length>2)A.push({p:a,k:g.k,a:edMcArea(a)});if(b.length>2)B.push({p:b,k:g.k,a:edMcArea(b)});}
  return[A,B];}
function edMcArea(p){let a=0;for(let i=2;i<p.length;i++){const n=vcross(vsub(p[i-1],p[0]),vsub(p[i],p[0]));a+=Math.hypot(n[0],n[1],n[2])/2;}return a;}
const edMcPts=polys=>[].concat(...polys.map(g=>g.p));
// cut a piece in two, and each half again, while that takes away enough empty room. `whole` is the
// volume of the piece the cutting started from: dents too small to matter beside it are left.
// `cuts` are the planes already cut along ([direction, distance]), kept with each part.
function edMcSplit(polys,hull,minGain,whole,depth,cuts,out){
  const keep=()=>out.push({polys:polys,h:hull,cuts:cuts});
  // a short piece stays whole; a long one is looked at however thin it is, as a bent rod wraps into
  // a plate of little volume that would still wall off the open air inside its bend
  let long=0;for(const e of[[1,0,0],[0,1,0],[0,0,1]]){let lo=1e30,hi=-1e30;for(const p of hull.pts){const u=vdot(p,e);if(u<lo)lo=u;if(u>hi)hi=u;}long=Math.max(long,hi-lo);}
  if(depth>=6||long<14){keep();return;}
  const axes=[[1,0,0],[0,1,0],[0,0,1]];
  for(const e of edMcAxes(hull.all))if(!axes.some(a=>Math.abs(vdot(a,e))>0.97))axes.push(e);
  let best=null;
  for(const e of axes){
    // cut where the shape has corners
    const lv=[...new Set(edMcPts(polys).map(p=>Math.round(vdot(p,e))))].sort((a,b)=>a-b).slice(1,-1);
    const pick=lv.length<=12?lv:Array.from({length:12},(_,i)=>lv[Math.floor((i+0.5)*lv.length/12)]);
    for(const t of pick){const[A,B]=edMcCut(polys,e,t);if(!A.length||!B.length)continue;
      const ha=edMcHull(edMcPts(A)),hb=edMcHull(edMcPts(B));if(!ha||!hb)continue;
      if(!best||ha.v+hb.v<best.v)best={v:ha.v+hb.v,A:A,B:B,ha:ha,hb:hb,cut:[e,t]};}}
  const saved=best?hull.v-best.v:0;
  if(saved<whole*0.01||!(saved>=Math.max(minGain,hull.v*0.12)||(saved>=hull.v*0.35&&saved>=150))){keep();return;}
  const more=cuts.concat([best.cut]);
  edMcSplit(best.A,best.ha,minGain,whole,depth+1,more,out);edMcSplit(best.B,best.hb,minGain,whole,depth+1,more,out);}
// the squared distance from a point to a triangle
function edMcDist2(p,a,b,c){
  const ab=vsub(b,a),ac=vsub(c,a),ap=vsub(p,a),d1=vdot(ab,ap),d2=vdot(ac,ap);
  const sq=q=>{const d=vsub(p,q);return vdot(d,d);};
  if(d1<=0&&d2<=0)return sq(a);
  const bp=vsub(p,b),d3=vdot(ab,bp),d4=vdot(ac,bp);if(d3>=0&&d4<=d3)return sq(b);
  const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return sq(vadd(a,vscale(ab,d1/(d1-d3))));
  const cp=vsub(p,c),d5=vdot(ab,cp),d6=vdot(ac,cp);if(d6>=0&&d5<=d6)return sq(c);
  const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return sq(vadd(a,vscale(ac,d2/(d2-d6))));
  const va=d3*d6-d5*d4;if(va<=0&&d4>=d3&&d5>=d6)return sq(vadd(b,vscale(vsub(c,b),(d4-d3)/((d4-d3)+(d5-d6)))));
  const n=va+vb+vc;return n?sq(vadd(a,vadd(vscale(ab,vb/n),vscale(ac,vc/n)))):sq(a);}
// how much of a wrapping's surface has nothing of the model near it (0 to 1): a lot for a
// hollow thing such as a boat or a truck bed, whose inside must stay open. The faces a cut made
// are left out: nothing of the model was there to begin with.
function edMcOpen(polys,hull,near,cuts){
  const T=[];for(const g of polys)for(let i=2;i<g.p.length;i++)T.push([g.p[0],g.p[i-1],g.p[i]]);
  const S=hull.all,W=[[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3],[1/3,1/3,1/3]];
  let all=0,open=0;
  for(const f of hull.F){if(f.area<1||cuts.some(c=>f.v.every(i=>Math.abs(vdot(S[i],c[0])-c[1])<1)))continue;
    for(const w of W){const p=[0,1,2].map(k=>w[0]*S[f.v[0]][k]+w[1]*S[f.v[1]][k]+w[2]*S[f.v[2]][k]);
      all+=f.area;if(!T.some(t=>edMcDist2(p,t[0],t[1],t[2])<near*near))open+=f.area;}}
  return all?open/all:0;}
// a flat sheet that covers little of the outline round it (a ring or a U)
function edMcRing(polys){
  const h=edMcHull(edMcPts(polys));if(!h)return false;
  const g=polys.reduce((a,b)=>b.a>a.a?b:a),n=vnorm(vcross(vsub(g.p[1],g.p[0]),vsub(g.p[2],g.p[0])));
  let face=0,tri=0,long=0;if(!n)return false;
  for(const f of h.F)if(vdot(f.n,n)>0.9)face+=f.area;
  for(const q of polys)tri+=q.a;
  for(const p of h.pts)for(const q of h.pts)long=Math.max(long,Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]),Math.abs(p[2]-q[2]));
  return long>=64&&polys.length<=60&&tri<face*0.45;}
// a hollow piece's walls: its triangles gathered into nearly flat sheets, hanging together
function edMcSheets(polys,off){
  const key=p=>Math.round(p[0]*2)+','+Math.round(p[1]*2)+','+Math.round(p[2]*2);
  const nrm=polys.map(g=>vnorm(vcross(vsub(g.p[1],g.p[0]),vsub(g.p[2],g.p[0])))),byEdge=new Map();
  const edges=polys.map(g=>g.p.map((p,i)=>{const a=key(p),b=key(g.p[(i+1)%g.p.length]);return a<b?a+'|'+b:b+'|'+a;}));
  edges.forEach((E,t)=>{for(const e of E){let l=byEdge.get(e);if(!l)byEdge.set(e,l=[]);l.push(t);}});
  const done=polys.map(()=>false),out=[];
  for(const seed of polys.map((g,i)=>i).sort((a,b)=>polys[b].a-polys[a].a)){
    if(done[seed])continue;done[seed]=true;
    const n=nrm[seed],d=n?vdot(n,polys[seed].p[0]):0,sheet=[seed];
    for(let q=0;n&&q<sheet.length;q++)for(const e of edges[sheet[q]])for(const t of byEdge.get(e)){
      if(done[t]||!nrm[t]||Math.abs(vdot(n,nrm[t]))<0.87||polys[t].p.some(p=>Math.abs(vdot(n,p)-d)>off))continue;
      done[t]=true;sheet.push(t);}
    out.push(sheet);}
  // The rim of a plate (its thickness: a narrow strip along each edge) is a sheet of its own, and wrapped
  // alone it comes out as a thin sliver that sticks out. Each narrow strip joins the sheet it borders
  // the most, so the plate and its rim are wrapped as one slab.
  const owner=new Int32Array(polys.length);out.forEach((sh,k)=>{for(const i of sh)owner[i]=k;});
  const width=sh=>{let ar=0,lo=[1e30,1e30,1e30],hi=[-1e30,-1e30,-1e30];
    for(const i of sh){ar+=polys[i].a;for(const p of polys[i].p)for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k];}}
    return ar/Math.max(1,Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]));};
  const order=out.map((sh,k)=>k).sort((a,b)=>width(out[a])-width(out[b]));
  for(const k of order){
    const sh=out[k];if(!sh.length||width(sh)>Math.max(3,off*0.7))continue;
    const votes=new Map();
    for(const i of sh)for(const e of edges[i])for(const t of byEdge.get(e)){const o=owner[t];if(o!==k&&out[o].length)votes.set(o,(votes.get(o)||0)+1);}
    let bo=-1,bv=0;for(const[o,v]of votes)if(v>bv&&width(out[o])>width(sh)){bv=v;bo=o;}
    if(bo<0)continue;
    for(const i of sh){out[bo].push(i);owner[i]=bo;}out[k]=[];}
  return out.filter(sh=>sh.length).map(sh=>sh.map(i=>polys[i]));}
// a wrapping's outward planes [nx, ny, nz, d]: its faces' directions, those within `deg` degrees
// of each other taken as one, each moved out to hold every corner
function edMcPlanes(h,deg){
  const F=h.F.slice().sort((a,b)=>b.area-a.area);let N=[];
  for(let d=deg||9;d<=45;d+=4){
    const cs=Math.cos(d*Math.PI/180);N=[];
    for(const f of F)if(f.area>0.05&&!N.some(n=>vdot(n,f.n)>cs))N.push(f.n);
    if(N.length<=26)break;}
  const far=n=>{let d=-1e30;for(const p of h.pts){const u=vdot(p,n);if(u>d)d=u;}return d;};
  const out=N.map(n=>[n[0],n[1],n[2],far(n)]);
  // the box round it in its own directions caps any sharp point the planes left out would make
  // (set a little out, so a plane that only touches a corner is dropped cleanly)
  for(const e of edMcAxes(h.pts))for(const s of[1,-1]){const n=vscale(e,s);
    if(!N.some(m=>vdot(m,n)>0.985))out.push([n[0],n[1],n[2],far(n)+0.3]);}
  return out;}
// A part with an opening right through it (a gun shield's windows, a door's window, a hatch):
// wrapped in one brush it would wall the opening off. The part is looked at end on, along each of
// its three main directions; its triangles are laid on a grid across it, and the empty cells that
// covered ones close in are the openings. What is left of its outline is cut into a few big
// rectangles, which the caller wraps one by one, so the openings stay open. Round holes (a wheel's
// hub) are left alone. `grade` (1 or more) is how much bigger than the smallest an opening must be
// (at a low accuracy only the big ones count). Returns {eu, ev, n: the way through, t: the part's
// depth along n, holes: [[u0, u1, v0, v1]], rects: [[u0, u1, v0, v1]]} or null when there is no
// opening worth keeping.
function edMcPierce(polys,closedOnly,grade){
  const P=edMcPts(polys);if(P.length<4)return null;
  const gr=Math.max(1,grade||1);
  const tris=[];for(const g of polys)for(let i=2;i<g.p.length;i++)tris.push([g.p[0],g.p[i-1],g.p[i]]);
  // the part's own main directions, and the model's x, y and z (a window in a shield is square to
  // the model, not to the part's tilted main directions)
  const A=edMcAxes(P).map(e=>vnorm(e)||[1,0,0]),M=[[1,0,0],[0,1,0],[0,0,1]],frames=[];
  // a part's own axes, with the directions across its face turned to the model's: of the model's
  // x, y and z, the one lying most in the face is one way across it, and the other is square to it
  // (a tilted shield's edges run level and up its slope, not in whatever way its points happen to spread)
  for(let k=0;k<3;k++){
    const n=A[k];let m=0;for(let q=1;q<3;q++)if(Math.abs(vdot(M[q],n))<Math.abs(vdot(M[m],n)))m=q;
    const ev=vnorm(vsub(M[m],vscale(n,vdot(M[m],n))));if(!ev){frames.push([A[k],A[(k+1)%3],A[(k+2)%3]]);continue;}
    frames.push([n,vcross(ev,n),ev]);}
  for(let k=0;k<3;k++)if(!A.some(a=>Math.abs(vdot(a,M[k]))>0.97))frames.push([M[k],M[(k+1)%3],M[(k+2)%3]]);
  let best=null;
  for(const fr of frames){
    const n=fr[0],eu=fr[1],ev=fr[2];
    const rng=e=>{let lo=1e30,hi=-1e30;for(const p of P){const u=vdot(p,e);if(u<lo)lo=u;if(u>hi)hi=u;}return[lo,hi];};
    const ru=rng(eu),rv=rng(ev),rn=rng(n),Lu=ru[1]-ru[0],Lv=rv[1]-rv[0];
    if(Lu<12||Lv<12)continue;
    // a plate (a shield, a door): most of its surface faces along n, whatever its tilt; a chunky part's
    // surface faces every way and its outline's dents are not openings
    let flat=0,all=0;
    for(const t of tris){const nn=vcross(vsub(t[1],t[0]),vsub(t[2],t[0])),ar=vlen3(nn);if(ar<1e-9)continue;all+=ar;if(Math.abs(vdot(nn,n))>0.9*ar)flat+=ar;}
    const plateLike=all>0&&flat>all*0.55;
    const cell=Math.max(1,Math.max(Lu,Lv)/44),W=Math.ceil(Lu/cell),H=Math.ceil(Lv/cell);
    const on=new Uint8Array(W*H);
    for(const t of tris){
      const q=t.map(p=>[(vdot(p,eu)-ru[0])/cell,(vdot(p,ev)-rv[0])/cell]);
      const den=(q[1][1]-q[2][1])*(q[0][0]-q[2][0])+(q[2][0]-q[1][0])*(q[0][1]-q[2][1]);
      // (a triangle thinner than a cell, like a window liner seen nearly end on, is drawn as its lines too)
      const lg=Math.max(Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]),Math.hypot(q[2][0]-q[1][0],q[2][1]-q[1][1]),Math.hypot(q[0][0]-q[2][0],q[0][1]-q[2][1]));
      if(Math.abs(den)<1e-3||Math.abs(den)/Math.max(lg,1e-6)<1.2){
        // seen edge on (a window's liner seen end on): the triangle is a line, its cells are marked along it
        for(let e=0;e<3;e++){const a0=q[e],b0=q[(e+1)%3],steps=Math.max(1,Math.ceil(Math.hypot(b0[0]-a0[0],b0[1]-a0[1])*3));
          for(let k=0;k<=steps;k++){const x=Math.floor(a0[0]+(b0[0]-a0[0])*k/steps),y=Math.floor(a0[1]+(b0[1]-a0[1])*k/steps);if(x>=0&&x<W&&y>=0&&y<H)on[y*W+x]=1;}}
        if(Math.abs(den)<1e-3)continue;}
      const i0=Math.max(0,Math.floor(Math.min(q[0][0],q[1][0],q[2][0]))),i1=Math.min(W-1,Math.floor(Math.max(q[0][0],q[1][0],q[2][0])));
      const j0=Math.max(0,Math.floor(Math.min(q[0][1],q[1][1],q[2][1]))),j1=Math.min(H-1,Math.floor(Math.max(q[0][1],q[1][1],q[2][1])));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const px=i+0.5,py=j+0.5,a=((q[1][1]-q[2][1])*(px-q[2][0])+(q[2][0]-q[1][0])*(py-q[2][1]))/den,b=((q[2][1]-q[0][1])*(px-q[2][0])+(q[0][0]-q[2][0])*(py-q[2][1]))/den;
        if(a>=-0.001&&b>=-0.001&&1-a-b>=-0.001)on[j*W+i]=1;}}
    // the outline of the part end on: the empty cells inside it are openings (closed, like a
    // window, or open at an edge, like the gap in a gun shield)
    const pts=P.map(p=>[(vdot(p,eu)-ru[0])/cell,(vdot(p,ev)-rv[0])/cell]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
    const lo=[],up=[];for(const p of pts){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
    for(let i=pts.length-1;i>=0;i--){const p=pts[i];while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}
    const poly=lo.slice(0,-1).concat(up.slice(0,-1));
    // (a small part's walls seen end on fall on its outline: its outline is taken a little wide)
    const grow=Math.max(Lu,Lv)<30?0.75:0,inside=new Uint8Array(W*H);
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){let ok=1;for(let q=0;q<poly.length&&ok;q++){const A0=poly[q],B0=poly[(q+1)%poly.length];if(cr(A0,B0,[i+0.5,j+0.5])<-grow*Math.hypot(B0[0]-A0[0],B0[1]-A0[1])-1e-6)ok=0;}inside[j*W+i]=ok;}
    let insideN=0;for(let k=0;k<W*H;k++)insideN+=inside[k];
    const seen=new Uint8Array(W*H),holes=[];
    for(let k0=0;k0<on.length;k0++){
      if(on[k0]||!inside[k0]||seen[k0])continue;
      const cells=[k0];seen[k0]=1;let i0=W,i1=-1,j0=H,j1=-1,edge=false;
      for(let q=0;q<cells.length;q++){const k=cells[q],i=k%W,j=(k-i)/W;
        if(i===0||j===0||i===W-1||j===H-1||!inside[k-1]||!inside[k+1]||!inside[k-W]||!inside[k+W])edge=true;
        if(i<i0)i0=i;if(i>i1)i1=i;if(j<j0)j0=j;if(j>j1)j1=j;
        for(const m of[i>0?k-1:-1,i<W-1?k+1:-1,k-W,k+W]){if(m<0||m>=on.length||on[m]||!inside[m]||seen[m])continue;seen[m]=1;cells.push(m);}}
      const w=(i1-i0+1)*cell,hh=(j1-j0+1)*cell,fill=cells.length/((i1-i0+1)*(j1-j0+1));
      // big enough, and not round (a wheel's hub): a window is nearly a full rectangle, a slot is long
      if(w<6*gr||hh<6*gr||cells.length*cell*cell<Math.max(30*gr*gr,Lu*Lv*0.015))continue;
      if(!edge&&fill<0.85&&Math.max(w,hh)<Math.min(w,hh)*1.6)continue;
      // a gap open at the edge (a notch) is only taken in a thin part (a shield, a plate), where it
      // is a good part of it and a clean rectangle: in a chunky part it is just its outline
      if(edge&&(closedOnly||fill<0.45||Math.min(w,hh)<14||cells.length<insideN*0.06||!plateLike))continue;
      holes.push({cells:cells,i0:i0,i1:i1,j0:j0,j1:j1,edge:edge});}
    if(!holes.length)continue;
    // windows (closed) count four times a notch: a part's windows come before its outline
    const total=holes.reduce((a,c)=>a+c.cells.length*(c.edge?1:4),0);
    if(!best||total>best.total)best={n:n,eu:eu,ev:ev,ru:ru,rv:rv,rn:rn,cell:cell,W:W,H:H,holes:holes,total:total,inside:inside,on:on};}
  if(!best)return null;
  const{eu,ev,ru,rv,W,H,holes,on}=best;
  const isHole=new Uint8Array(W*H);for(const c of holes)for(const k of c.cells)isHole[k]=1;
  // the rectangles lie on the outline but off the openings, and between them they must take in
  // (nearly) all of the part's own surface: the cells its triangles cover
  const region=new Uint8Array(W*H);let cells=0,surf=0;
  for(let k=0;k<W*H;k++)if(best.inside[k]&&!isHole[k]){region[k]=1;cells++;if(on[k])surf++;}
  if(!cells)return null;
  // the part's corners across it: a rectangle's edge near one is moved onto it, so the cut runs
  // along the part's own edge (a window's side) and not along the grid beside it
  const us=[...new Set(P.map(p=>Math.round(vdot(p,eu)*4)/4))],vs=[...new Set(P.map(p=>Math.round(vdot(p,ev)*4)/4))];
  const snap=(x,L,tol)=>{let b=x,bd=tol;for(const y of L){const d=Math.abs(y-x);if(d<bd){bd=d;b=y;}}return b;};
  for(const m of[1,2,3]){
    // a coarser grid is the same grid with m by m cells taken as one
    const w2=Math.ceil(W/m),h2=Math.ceil(H/m),reg=new Uint8Array(w2*h2);
    let c2=0;for(let j=0;j<h2;j++)for(let i=0;i<w2;i++){let a=0,t=0;for(let dj=0;dj<m;dj++)for(let di=0;di<m;di++){const ii=i*m+di,jj=j*m+dj;if(ii<W&&jj<H){t++;a+=region[jj*W+ii];}}if(a*2>=t){reg[j*w2+i]=1;c2++;}}
    const used=new Uint8Array(w2*h2),rects=[];let left=c2;
    for(;rects.length<18;){
      const hgt=new Int32Array(w2);let bst=null;
      for(let j=0;j<h2;j++){
        for(let i=0;i<w2;i++)hgt[i]=reg[j*w2+i]&&!used[j*w2+i]?hgt[i]+1:0;
        for(let i=0;i<w2;i++){let mn=1e9;for(let k=i;k<w2&&hgt[k]>0;k++){mn=Math.min(mn,hgt[k]);const a=(k-i+1)*mn;if(!bst||a>bst.a)bst={a:a,i0:i,i1:k,j0:j-mn+1,j1:j};}}}
      if(!bst||bst.a<Math.max(2,c2*0.012))break;
      for(let j=bst.j0;j<=bst.j1;j++)for(let i=bst.i0;i<=bst.i1;i++){used[j*w2+i]=1;left--;}
      rects.push(bst);}
    // the part's surface that no rectangle takes in (the caller gives such bits to the nearest one)
    let miss=0;for(let k=0;k<W*H;k++){if(!region[k]||!on[k])continue;const i=k%W,j=(k-i)/W;if(!used[Math.floor(j/m)*w2+Math.floor(i/m)])miss++;}
    if(rects.length>14||left>c2*0.06||miss>surf*0.04||rects.length<2)continue;
    const cell=best.cell*m,c1=best.cell;
    // neighbouring rectangles share their edges exactly (snapped alike), so they meet without
    // overlapping. A rectangle as thin as a wall seen end on would snap both its edges onto the
    // wall and take in nothing: such a one keeps its grid edges.
    const span=(a,b,L)=>{const x=snap(a,L,c1),y=snap(b,L,c1);return y-x>=Math.max(0.5,(b-a)*0.5)?[x,y]:[a,b];};
    return{eu:eu,ev:ev,n:best.n,t:best.rn,
      holes:holes.map(c=>[ru[0]+c.i0*c1,ru[0]+(c.i1+1)*c1,rv[0]+c.j0*c1,rv[0]+(c.j1+1)*c1]),
      rects:rects.map(r=>span(ru[0]+r.i0*cell,ru[0]+(r.i1+1)*cell,us).concat(span(rv[0]+r.j0*cell,rv[0]+(r.j1+1)*cell,vs)))};}
  return null;}
// What is left of some polygons once a box (a window pane's room) is taken out: up to six parts,
// each on one side of the box. The box is B = {n, eu, ev, u: [a, b], v: [a, b], t: [a, b]}.
function edMcCarve(polys,B){
  const P=edMcPts(polys);if(!P.length)return[polys];
  const lo=[1e30,1e30,1e30],hi=[-1e30,-1e30,-1e30];for(const p of P)for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k];}
  const bl=[1e30,1e30,1e30],bh=[-1e30,-1e30,-1e30];
  for(const a of B.u)for(const b of B.v)for(const c of B.t){const q=vadd(vadd(vscale(B.eu,a),vscale(B.ev,b)),vscale(B.n,c));for(let k=0;k<3;k++){if(q[k]<bl[k])bl[k]=q[k];if(q[k]>bh[k])bh[k]=q[k];}}
  if([0,1,2].some(k=>bh[k]<lo[k]-1||bl[k]>hi[k]+1))return[polys];
  const out=[];
  let[A1,r]=edMcCut(polys,B.n,B.t[0]);out.push(A1);
  let[mid,A2]=edMcCut(r,B.n,B.t[1]);out.push(A2);
  let[lu,r2]=edMcCut(mid,B.eu,B.u[0]);out.push(lu);
  let[inu,ru]=edMcCut(r2,B.eu,B.u[1]);out.push(ru);
  let[lv,r3]=edMcCut(inu,B.ev,B.v[0]);out.push(lv);
  let[,rv]=edMcCut(r3,B.ev,B.v[1]);out.push(rv);
  return out.filter(x=>x.length);}
// The model's pieces: [{planes, kind, size}] in the model's own frame (scale applied)
function edMcParts(R,sc,mdl,acc){
  acc=acc==null?90:Math.max(0,Math.min(100,+acc));
  const P=R.pos,I=R.idx;
  const lo=[1e30,1e30,1e30],hi=[-1e30,-1e30,-1e30];
  for(let i=0;i<P.length;i+=3)for(let k=0;k<3;k++){const v=P[i+k]*sc;if(v<lo[k])lo[k]=v;if(v>hi[k])hi[k]=v;}
  const big=Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]);
  if(!(big>0))return null;
  const kinds=[];const kid=m=>{let i=kinds.indexOf(m);if(i<0){kinds.push(m);i=kinds.length-1;}return i;};
  // the triangles, and which of them hang together (share a corner)
  const ids=new Map(),par=[],tris=[];
  const find=a=>{while(par[a]!==a){par[a]=par[par[a]];a=par[a];}return a;};
  // glass is kept apart from the body it sits in (its corners are given their own ids), so a
  // window pane is a piece by itself that can be made into glass
  const vid=(p,glass)=>{const k=(glass?'g':'')+Math.round(p[0]*10)+','+Math.round(p[1]*10)+','+Math.round(p[2]*10);let i=ids.get(k);if(i==null){i=par.length;par.push(i);ids.set(k,i);}return i;};
  for(const s of R.surfs){
    // headlight beams, flares and glows are only light (drawn additive): nothing to stand on
    if(((typeof TEX!=='undefined'&&TEX[s.ti])||{}).f&TF_ADD)continue;
    const k=kid(edClipMat(s.ti,mdl));
    for(let t=s.first;t+2<s.first+s.count;t+=3){
      const p=[0,1,2].map(j=>{const i=I[t+j]*3;return[P[i]*sc,P[i+1]*sc,P[i+2]*sc];});
      const v=p.map(q=>vid(q,kinds[k]==='glass'));par[find(v[1])]=find(v[0]);par[find(v[2])]=find(v[0]);
      tris.push({p:p,k:k,a:edMcArea(p),v:v[0]});}}
  if(!tris.length)return null;
  const topKind=list=>{const a={};for(const t of list)a[t.k]=(a[t.k]||0)+t.a;let m=null,b=0;for(const k in a)if(a[k]>b){b=a[k];m=kinds[k];}return m;};
  // 0%: one box round the whole model
  if(acc<=0){
    const mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];
    for(const t of tris)for(const p of t.p)for(let k=0;k<3;k++){if(p[k]<mn[k])mn[k]=p[k];if(p[k]>mx[k])mx[k]=p[k];}
    const c=[];for(const x of[mn[0],mx[0]])for(const y of[mn[1],mx[1]])for(const z of[mn[2],mx[2]])c.push([x,y,z]);
    const h=edMcHull(c);if(!h)return null;
    return{boxes:[{hull:h,kind:topKind(tris),pts:h.pts,size:big}],pieces:1};}
  // 100%: every triangle of the mesh as a thin brush, nothing joined, no limit (but the brush count a
  // map can hold: the biggest triangles are kept if there are more than MC_ALL)
  if(acc>=100){
    const seen=new Set(),out=[];
    for(const t of tris.slice().sort((a,b)=>b.a-a.a)){
      if(t.a<0.3)continue;
      const key=t.p.map(p=>p.map(v=>Math.round(v*4)).join(',')).sort().join('|');if(seen.has(key))continue;seen.add(key);
      const h=edMcHull(t.p);if(!h)continue;
      out.push({exact:true,hull:h,kind:kinds[t.k],pts:h.pts,size:Math.max(...[0,1,2].map(k=>Math.max(...t.p.map(p=>p[k]))-Math.min(...t.p.map(p=>p[k]))))});
      if(out.length>=MC_ALL)break;}
    return{boxes:out,pieces:tris.length};}
  // the accuracy sets how big a hollow or a dent must be to matter, how small a piece may be, and how
  // many brushes there may be (90% is what the button always made: up to 90)
  const fine=acc<=90?Math.max(0.35,Math.min(4,Math.pow(90/Math.max(acc,10),0.8))):Math.max(0.2,0.9*Math.pow(0.5,(acc-90)/5));
  const cap=acc<=90?Math.max(1,Math.round(Math.pow(90,acc/90))):Math.round(90*Math.pow(40,(acc-90)/10));
  const comps=new Map();for(const t of tris){const r=find(t.v);let c=comps.get(r);if(!c){c=[];comps.set(r,c);}c.push(t);}
  // the empty room a cut must take away, or a joining may add: about a cube 1/20 of the model,
  // and never less than 7 units a side (a dent in a sandbag is not worth a brush)
  const gain=Math.pow(Math.max(7,Math.min(16,big/20))*fine,3);
  const pieces=[];
  const wrap=(c,out)=>{const h=edMcHull(edMcPts(c));if(h)edMcSplit(c,h,gain,h.v,0,[],out);};
  const keeps=[],panes=[],compList=[...comps.values()],glassK=kinds.indexOf('glass');
  const isGlassComp=c=>glassK>=0&&c.every(t=>t.k===glassK);
  if(acc>=30)for(const c of compList){
    if(!isGlassComp(c))continue;
    // a window pane: the room round it (a little way in and out of the body) is kept for the pane alone
    const PP=edMcPts(c),AA=edMcAxes(PP).map(e=>vnorm(e)||[1,0,0]);
    const rg=e=>{let l=1e30,h=-1e30;for(const p of PP){const u=vdot(p,e);if(u<l)l=u;if(u>h)h=u;}return[l,h];};
    const ord=[0,1,2].sort((x,y)=>rg(AA[x])[1]-rg(AA[x])[0]-(rg(AA[y])[1]-rg(AA[y])[0])),n=AA[ord[0]];
    // the room is squared to the pane's own sides: the axes of its corner points lean toward the
    // diagonal when a corner is listed twice (a pane made of two triangles), and a leaning room
    // would cut the window's frame away with the glass
    let eu=AA[ord[1]],ev=AA[ord[2]],area=(rg(eu)[1]-rg(eu)[0])*(rg(ev)[1]-rg(ev)[0]);
    for(const g of c)for(let i=0;i<g.p.length;i++){
      const d=vsub(g.p[(i+1)%g.p.length],g.p[i]),s=vsub(d,vscale(n,vdot(d,n)));
      if(Math.hypot(s[0],s[1],s[2])<0.5)continue;
      const e=vnorm(s),f=vcross(n,e),a=rg(e),b=rg(f),ar=(a[1]-a[0])*(b[1]-b[0]);
      if(ar<area-1e-6){area=ar;eu=e;ev=f;}}
    const ru=rg(eu),rv=rg(ev),rt=rg(n);
    if(ru[1]-ru[0]<4||rv[1]-rv[0]<4)continue;
    const dep=Math.max(6,Math.min(22,Math.min(ru[1]-ru[0],rv[1]-rv[0])*0.6));
    const B={n:n,eu:eu,ev:ev,u:[ru[0]-0.5,ru[1]+0.5],v:[rv[0]-0.5,rv[1]+0.5],t:[rt[0]-dep,rt[1]+dep]};
    panes.push(B);
    const pts=[];for(const fu of[0.25,0.75])for(const fv of[0.25,0.75])pts.push(vadd(vadd(vscale(eu,ru[0]+(ru[1]-ru[0])*fu),vscale(ev,rv[0]+(rv[1]-rv[0])*fv)),vscale(n,(rt[0]+rt[1])/2)));
    keeps.push({glass:true,pts:pts});}
  // at a low accuracy only the bigger openings are kept open (1 at 90% and up, about 1.5 at 30%)
  const grade=Math.sqrt(Math.max(1,fine));
  // a part, wrapped; openings through it cut it into rectangles first, each looked at again once
  const carve=(c,depth,out)=>{
    const pr=acc>=30&&depth<2?edMcPierce(c,depth>0,grade):null;
    if(!pr){wrap(c,out);return;}
    for(const h of pr.holes){
      const pts=[];for(const fu of[0.2,0.5,0.8])for(const fv of[0.2,0.5,0.8])for(const ft of[0.3,0.7])
        pts.push(vadd(vadd(vscale(pr.eu,h[0]+(h[1]-h[0])*fu),vscale(pr.ev,h[2]+(h[3]-h[2])*fv)),vscale(pr.n,pr.t[0]+(pr.t[1]-pr.t[0])*ft)));
      keeps.push({glass:false,pts:pts});}
    // each rectangle takes the part's surface that lies over it, none of it twice; the bits along an
    // opening's edge or the outline that no rectangle took go to the nearest one, so none is lost
    let rest=c;
    const sets=pr.rects.map(r=>{
      const[a,r1]=edMcCut(rest,pr.eu,r[0]),[mid,b]=edMcCut(r1,pr.eu,r[1]),[lo,r2]=edMcCut(mid,pr.ev,r[2]),[q,hi]=edMcCut(r2,pr.ev,r[3]);
      rest=a.concat(b,lo,hi);return q;});
    // (the one it would stretch the least: a window liner's side wall goes with the strip beside it,
    // not with the strip above whose corner it touches, which would then reach across the window)
    for(const g of rest){
      let u0=1e30,u1=-1e30,v0=1e30,v1=-1e30;
      for(const p of g.p){const u=vdot(p,pr.eu),v=vdot(p,pr.ev);if(u<u0)u0=u;if(u>u1)u1=u;if(v<v0)v0=v;if(v>v1)v1=v;}
      let bi=-1,bd=1e30;
      pr.rects.forEach((r,i)=>{if(!sets[i].length)return;
        const grow=(Math.max(r[1],u1)-Math.min(r[0],u0))*(Math.max(r[3],v1)-Math.min(r[2],v0))-(r[1]-r[0])*(r[3]-r[2]);
        const du=Math.max(r[0]-(u0+u1)/2,0,(u0+u1)/2-r[1]),dv=Math.max(r[2]-(v0+v1)/2,0,(v0+v1)/2-r[3]),dd=grow+(du*du+dv*dv)*1e-3;
        if(dd<bd){bd=dd;bi=i;}});
      if(bi>=0)sets[bi].push(g);}
    if(!sets.some(q=>q.length)){wrap(c,out);return;}
    for(const q of sets)if(q.length){const f=out.length;carve(q,depth+1,out);for(let k=f;k<out.length;k++){out[k].flat=true;awayFrom(out[k],pr);}}};
  // A wall with no thickness of its own standing across the part (a window's liner, seen end on) is
  // given its MC_THIN of thickness on the side away from the nearest opening, not half into it, so
  // a lined window stays as big as an unlined one.
  const awayFrom=(x,pr)=>{
    const P0=edMcPts(x.polys);if(P0.length<3||!pr.holes.length)return;
    let thin=null;
    for(const a of edMcAxes(P0)){const e=vnorm(a);if(!e)continue;let lo=1e30,hi=-1e30;for(const p of P0){const u=vdot(p,e);if(u<lo)lo=u;if(u>hi)hi=u;}
      if(!thin||hi-lo<thin.w)thin={e:e,w:hi-lo};}
    if(!thin||thin.w>=MC_THIN||Math.abs(vdot(thin.e,pr.n))>0.5)return;
    const m=[0,1,2].map(k=>P0.reduce((s,p)=>s+p[k],0)/P0.length),mu=vdot(m,pr.eu),mv=vdot(m,pr.ev);
    let hc=null,hd=1e30;for(const h of pr.holes){const hu=(h[0]+h[1])/2,hv=(h[2]+h[3])/2,dd=(hu-mu)*(hu-mu)+(hv-mv)*(hv-mv);if(dd<hd){hd=dd;hc=[hu,hv];}}
    const side=(mu-hc[0])*vdot(thin.e,pr.eu)+(mv-hc[1])*vdot(thin.e,pr.ev)>=0?1:-1;
    // where the wall's own faces stand (those square to the thin direction): a stub of the wall it
    // meets at an end (the liner's top or bottom, a unit long) must not pull the whole wall's brush
    // into the opening, so nothing goes past the wall's face on the opening's side
    let f0=1e30,f1=-1e30;
    for(const g of x.polys){const q=g.p;if(q.length<3)continue;const nn=[0,0,0];
      for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];nn[0]+=(a[1]-b[1])*(a[2]+b[2]);nn[1]+=(a[2]-b[2])*(a[0]+b[0]);nn[2]+=(a[0]-b[0])*(a[1]+b[1]);}
      const L=Math.hypot(nn[0],nn[1],nn[2]);if(L<1e-9||Math.abs(vdot(nn,thin.e))<0.9*L)continue;
      for(const p of q){const u=vdot(p,thin.e);if(u<f0)f0=u;if(u>f1)f1=u;}}
    let P1=P0;
    if(f0<=f1){const face=side>0?f0:f1;
      P1=P0.map(p=>{const u=vdot(p,thin.e);return side>0?(u<face?vadd(p,vscale(thin.e,face-u)):p):(u>face?vadd(p,vscale(thin.e,face-u)):p);});}
    let a0=1e30,a1=-1e30;for(const p of P1){const u=vdot(p,thin.e);if(u<a0)a0=u;if(u>a1)a1=u;}
    const h=edMcHull(P1.concat(P1.map(p=>vadd(p,vscale(thin.e,side*Math.max(0,MC_THIN-(a1-a0)))))));
    if(h)x.h=h;};
  for(const c of compList){
    const got=[],p0=pieces.length;
    // the size of the whole piece of the model (bolts are dropped at the end, but not the small bits
    // a big part was cut into)
    let cs=0;{const PC=edMcPts(c);for(let k=0;k<3;k++){let a=1e30,b=-1e30;for(const p of PC){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k];}cs=Math.max(cs,b-a);}}
    if(isGlassComp(c)||acc<30)wrap(c,got);
    else{
      // the room of every window pane is cut out of what it sits in, so nothing reaches into a window
      let sets=[c];for(const B of panes){const next=[];for(const st of sets)for(const part of edMcCarve(st,B))next.push(part);sets=next;}
      for(const st of sets){
        const from=got.length;
        // a hollow part (a gun shield, a truck body) is looked at sheet by sheet: a window or gap in one
        // wall is cut out of that wall alone, not through the whole depth of the part
        let parts=[st];
        if(acc>=30){const P0=edMcPts(st),h0=edMcHull(P0);
          if(h0){let long=0;for(let k=0;k<3;k++){let lo=1e30,hi=-1e30;for(const p of P0){if(p[k]<lo)lo=p[k];if(p[k]>hi)hi=p[k];}long=Math.max(long,hi-lo);}
            if(long>=64&&edMcOpen(st,h0,Math.max(4,long*0.04),[])>0.18){
              // only when one of the walls really has an opening: else the part is wrapped as it always was
              const sh=edMcSheets(st,Math.max(5,long*0.02));
              if(sh.length>1&&sh.some(w=>w.length>=4&&edMcPierce(w,false,grade)))parts=sh;}}}
        for(const part of parts)carve(part,0,got);
        if(sets.length>1)for(let k=from;k<got.length;k++)got[k].flat=true;}}
    // a big piece with much of its wrapping over thin air holds a hollow: wall it instead
    for(const x of got){
      let long=0;for(let k=0;k<3;k++){let a=1e30,b=-1e30;for(const p of x.h.pts){if(p[k]<a)a=p[k];if(p[k]>b)b=p[k];}long=Math.max(long,b-a);}
      if(long>=64&&edMcOpen(x.polys,x.h,Math.max(4,long*0.04),x.cuts)>0.18)for(const sheet of edMcSheets(x.polys,Math.max(5,long*0.02))){
        // a flat ring (the rim round a truck bed) would wrap into a lid: its triangles are taken
        // one by one instead, and the joining below puts each straight strip back together
        if(edMcRing(sheet))for(const g of sheet){const h=edMcHull(g.p);if(h){pieces.push({polys:[g],h:h});}}
        else wrap(sheet,pieces);}
      else{pieces.push(x);}}
    for(let k=p0;k<pieces.length;k++)pieces[k].cs=cs;}
  const box=h=>{const mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];for(const p of h.pts)for(let k=0;k<3;k++){if(p[k]<mn[k])mn[k]=p[k];if(p[k]>mx[k])mx[k]=p[k];}return{mn:mn,mx:mx};};
  const item=(h,share)=>({h:h,share:share,bb:box(h),planes:null,dead:false,flat:false});
  let list=pieces.map(x=>{const share={};for(const g of x.polys)share[g.k]=(share[g.k]||0)+g.a;const b=item(x.h,share);b.flat=!!x.flat;b.cs=x.cs||0;return b;});
  const glass=kinds.indexOf('glass');
  const isGlass=b=>{let top=null,v=0;for(const k in b.share)if(b.share[k]>v){v=b.share[k];top=+k;}return top===glass&&glass>=0;};
  const size=b=>Math.max(...[0,1,2].map(k=>b.bb.mx[k]-b.bb.mn[k]));
  const share=(a,b)=>{const s=Object.assign({},a.share);for(const k in b.share)s[k]=(s[k]||0)+b.share[k];return s;};
  // a piece buried in a bigger one adds nothing (one standing out by a hair is buried too, but not
  // one standing out a unit or more: that would leave a slit where it was, e.g. a plate's edge on a deck)
  const inside=(b,a)=>{if(isGlass(a)!==isGlass(b))return false;if([0,1,2].some(k=>b.bb.mn[k]<a.bb.mn[k]-0.5||b.bb.mx[k]>a.bb.mx[k]+0.5))return false;
    if(!a.planes)a.planes=edMcPlanes(a.h);return b.h.pts.every(p=>a.planes.every(q=>q[0]*p[0]+q[1]*p[1]+q[2]*p[2]<=q[3]+0.5));};
  const bury=()=>{const L=list.slice().sort((a,b)=>b.h.v-a.h.v);
    for(let i=0;i<L.length;i++){if(L[i].dead)continue;for(let j=i+1;j<L.length;j++)if(!L[j].dead&&inside(L[j],L[i])){L[j].dead=true;L[i].share=share(L[i],L[j]);L[i].cs=Math.max(L[i].cs,L[j].cs);}}
    list=list.filter(b=>!b.dead);};
  bury();
  // a wrapping's own planes [nx, ny, nz, d], and whether a point lies `m` or more inside them
  const hullPl=h=>h.pl||(h.pl=h.F.map(f=>{let d=-1e30;for(const p of h.pts){const u=vdot(p,f.n);if(u>d)d=u;}return[f.n[0],f.n[1],f.n[2],d];}));
  const holds=(h,p,m)=>hullPl(h).every(r=>r[0]*p[0]+r[1]*p[1]+r[2]*p[2]<=r[3]-m);
  const inBox=(b,p)=>[0,1,2].every(k=>p[k]>=b.bb.mn[k]-1&&p[k]<=b.bb.mx[k]+1);
  // the points of an opening that another piece of the model already fills (a deck laid inside its
  // frame, a strut behind a gap) can never be kept clear: they are let go, so they don't stop joinings
  const prune=from=>{let gone=false;
    for(const k of keeps){if(k.glass)continue;const n0=k.pts.length;
      k.pts=k.pts.filter(p=>!from.some(b=>!isGlass(b)&&inBox(b,p)&&holds(b.h,p,0.25)));if(k.pts.length<n0)gone=true;}
    return gone;};
  prune(list);
  // join the pair that adds the least empty room, while it is little or there are too many
  const near=(a,b)=>[0,1,2].every(k=>a.bb.mn[k]<=b.bb.mx[k]+2&&b.bb.mn[k]<=a.bb.mx[k]+2);
  const pair=(a,b)=>{if(isGlass(a)!==isGlass(b))return null;const h=edMcHull(a.h.pts.concat(b.h.pts));return h?{a:a,b:b,h:h,cost:h.v-a.h.v-b.h.v}:null;};
  // how much of the openings found in the parts, and of the window panes' rooms (keeps), a joined
  // brush would fill (a pane's room counts far more than an opening); kept with the pair until the
  // openings change
  let kver=0;
  const crossN=q=>{
    if(q.kv===kver)return q.nx;
    q.kv=kver;q.nx=0;if(!keeps.length)return 0;
    const gl=isGlass(q.a);
    for(const k of keeps){if(gl&&k.glass)continue;
      for(const p of k.pts)if(holds(q.h,p,1))q.nx+=k.glass?100:1;}
    return q.nx;};
  const crosses=q=>crossN(q)>0;
  let pairs=[];
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)if(near(list[i],list[j])){const q=pair(list[i],list[j]);if(q)pairs.push(q);}
  for(;;){
    let best=null;
    for(const q of pairs){if(q.a.dead||q.b.dead)continue;
      if(q.a.flat||q.b.flat)continue;
      const two=q.a.h.v+q.b.h.v;
      // little beside the two together, and beside the smaller one: a big brush taking in a small
      // notch would bulge out to it on one side
      if(q.cost>Math.max(two*0.08,Math.min(gain*0.5,two*0.25))||q.cost>Math.min(q.a.h.v,q.b.h.v)*0.6+40)continue;
      if((!best||q.cost<best.cost)&&!crosses(q))best=q;}
    if(!best&&list.length>cap){
      // still too many: the joining that fills the least of the openings, and of those the cheapest,
      // however much it adds. No piece is ever left out: at a low accuracy a model fully covered
      // matters more than an opening kept open (the cut-up parts may be joined again now too).
      let bn=1e30;
      for(const q of pairs){if(q.a.dead||q.b.dead)continue;const x=crossN(q);if(x<bn||(x===bn&&q.cost<best.cost)){bn=x;best=q;}}}
    // (nothing left that may be joined: the pieces stay as they are, even over the count)
    if(!best)break;
    best.a.dead=best.b.dead=true;
    const n=item(best.h,share(best.a,best.b));n.cs=Math.max(best.a.cs,best.b.cs);
    list=list.filter(b=>!b.dead);
    pairs=pairs.filter(q=>!q.a.dead&&!q.b.dead);
    for(const b of list)if(near(n,b)){const q=pair(n,b);if(q)pairs.push(q);}
    list.push(n);
    // an opening the joined brush filled is no longer kept clear
    if(crossN(best)>0&&prune([n]))kver++;}
  bury();
  // bolts, rivets and the like, too small to stop anything (but not the small bits a big part was cut into)
  const tiny=Math.max(1.5,Math.min(7,big*0.025)*fine);
  if(list.some(b=>size(b)>=tiny))list=list.filter(b=>size(b)>=tiny||b.cs>=tiny*2);
  const out=list.sort((a,b)=>b.h.v-a.h.v).map(b=>{let m=null,best=0;
    for(const k in b.share)if(kinds[k]!=null&&b.share[k]>best){best=b.share[k];m=kinds[k];}
    return{hull:b.h,kind:m,pts:b.h.pts,size:size(b)};});
  return{boxes:out,pieces:comps.size};}
// one piece's brush in the map: its planes as faces (three points each), turned and placed like
// the entity, hundredths of a unit. Many planes meeting almost in one corner can leave a brush
// that does not close, so a simpler set is tried, down to the plain box round the piece.
function edMcFaces(b,s,ax,tex){
  const place=t=>[0,1,2].map(c=>Math.round((s.o[c]+t[0]*ax[0][c]+t[1]*ax[1][c]+t[2]*ax[2][c])*100)/100);
  const cen=[0,0,0];for(const p of b.pts)for(let k=0;k<3;k++)cen[k]+=p[k]/b.pts.length;
  const make=planes=>edPrune(planes.map(q=>{const n=[q[0],q[1],q[2]],ref=Math.abs(n[2])<0.9?[0,0,1]:[1,0,0];
    const u=vnorm(vcross(ref,n)),v=vcross(n,u),m=vsub(cen,vscale(n,vdot(n,cen)-q[3]));
    // (a - b) x (c - b) points out of the brush
    const P=[vadd(m,vscale(u,64)),m,vadd(m,vscale(v,64))].map(place);
    return Object.assign(edTmplFace(tex),{p:[].concat(P[0],P[1],P[2])});}));
  // With fewer planes than the shape has faces, two can meet well outside it and leave a triangle
  // sticking out (the two sides of a thin plate meet a long way off). So each corner of the brush,
  // in the model's frame, is checked against the true shape: a plane is added that trims the worst
  // one, until none stands further out than MC_OVER.
  const mid=[0,0,0];for(const p of b.pts)for(let k=0;k<3;k++)mid[k]+=p[k]/b.pts.length;
  const reach=n=>{let d=-1e30;for(const p of b.pts){const u=vdot(p,n);if(u>d)d=u;}return d;};
  // whether every corner of the brush stays within `m` units of the box round the piece (a set of
  // planes that leaves one side open makes a brush that runs off to the edge of the world)
  const lo=[1e30,1e30,1e30],hi=[-1e30,-1e30,-1e30];for(const p of b.pts)for(let k=0;k<3;k++){if(p[k]<lo[k])lo[k]=p[k];if(p[k]>hi[k])hi[k]=p[k];}
  const within=(faces,m)=>{const c=edCheck(faces);
    for(const k of c.live){const w=c.ws[k];
      for(let j=0;j<w.length;j+=3){const r=[w[j]-s.o[0],w[j+1]-s.o[1],w[j+2]-s.o[2]];
        for(let a=0;a<3;a++){const u=r[0]*ax[a][0]+r[1]*ax[a][1]+r[2]*ax[a][2];if(u<lo[a]-m||u>hi[a]+m)return false;}}}
    return true;};
  const trimmed=planes=>{
    let faces=make(planes);
    for(let go=0;go<24;go++){
      const c=edCheck(faces);let worst=MC_OVER,cut=null;
      for(const k of c.live){const w=c.ws[k];
        for(let j=0;j<w.length;j+=3){const r=[w[j]-s.o[0],w[j+1]-s.o[1],w[j+2]-s.o[2]],p=[0,1,2].map(a=>r[0]*ax[a][0]+r[1]*ax[a][1]+r[2]*ax[a][2]);
          // a corner is outside the shape by at least as far as it passes the shape's furthest
          // point in any direction: tried outward from the middle, and square to each face
          const out=vnorm(vsub(p,mid));
          for(const n of(out?[out]:[]).concat(b.hull.F.map(q=>q.n))){
            const over=vdot(p,n);if(over-worst<=-1e29)continue;
            const d=reach(n);if(over-d>worst){worst=over-d;cut=[n[0],n[1],n[2],d];}}}}
      if(!cut)break;
      planes=planes.concat([cut]);
      try{faces=make(planes);}catch(_e){break;}}
    return faces;};
  if(b.exact){try{return make(edMcPlanes(b.hull,3));}catch(_e){}}
  for(const deg of[9,14,19,27,36]){try{const f=trimmed(edMcPlanes(b.hull,deg));if(within(f,8))return f;}catch(_e){}}
  // A good set of planes can still fail the closing test where several of them meet almost in one
  // corner (a thin plate with a bevelled edge). The same set less one of its smaller planes is tried
  // next; the trimming puts back a plane if a corner then stands out.
  // (only a brush that stays round the piece is taken: without that plane a side can be left open)
  {const pl=edMcPlanes(b.hull,9);for(let i=pl.length-1;i>=0;i--){try{const f=trimmed(pl.filter((_,j)=>j!==i));if(within(f,MC_OVER+0.5))return f;}catch(_e){}}}
  // last, the box round the piece: along the model's axes or along its own, whichever is the smaller
  // (a box turned to a tilted piece's spread can stand well out past it at the corners)
  const boxOf=E=>{const out=[];let v=1;for(const e of E){let lo=1e30,hi=-1e30;for(const p of b.pts){const u=vdot(p,e);if(u<lo)lo=u;if(u>hi)hi=u;}
    v*=Math.max(hi-lo,0.01);out.push([e[0],e[1],e[2],hi],[-e[0],-e[1],-e[2],-lo]);}return{planes:out,v:v};};
  const own=boxOf(edMcAxes(b.pts)),flat=boxOf([[1,0,0],[0,1,0],[0,0,1]]);
  return make((flat.v<=own.v?flat:own).planes);}
// the selected entities that have a model to wrap: [{m, R, o, ang, sc, mdl}]
// (modify: also the rows Modify's own list has selected, for Modify's button)
function edClipSources(modify){
  const out=[];if(typeof MAP==='undefined'||!MAP||typeof modSelEnts!=='function')return out;
  // Modify's rows that are selected, and the map's own selected entities as they are in the map
  // (read only: a row is made for a map entity only when Modify works on it)
  // (an entity added in Modify is no map entity, so it is picked by Modify's own selection)
  const rows=modSelEnts(false).filter(m=>modify||m.ei==null),has=new Set(rows.map(m=>m.ei).filter(e=>e!=null));
  // any selected entity with a model will do: the map's own, a static prop, or one the level
  // script spawns (the brushes go to the world, so the entity itself isn't changed)
  for(const ei of selectedEnts()){if(has.has(ei)||ei<=0||ei>=MAP.ents.length||ENTS[ei].hasGeo||!ENTS[ei].origin)continue;
    if(WORLDLIKE[MAP.ents[ei].cls])continue;
    rows.push(MOD.ents.find(x=>x.ei===ei)||{ei:ei,kv:MAP.ents[ei].kv.map(x=>[x[0],x[1]])});}
  for(const m of rows){
    try{if(!m||m.del||(m.ei!=null&&ENTS[m.ei]&&ENTS[m.ei].hasGeo)||(typeof brRow==='function'&&m.id!=null&&brRow(m)))continue;
      const p=modTik(m);if(!p)continue;const R=modModelR(p);if(!R||modTiny(R.M))continue;
      out.push({m:m,R:R,o:modOrigin(m),ang:entAngles(modKvl(m)),sc:parseFloat(modKv(m,'scale'))||1,mdl:p});}catch(_e){}}
  return out;}
function edClipSync(){
  let ne=0,nm=0;try{ne=edClipSources(false).length;nm=edClipSources(true).length;}catch(_e){}
  edClipOpts();
  for(const id of['bEdClipsRow','bModClipsRow']){const b=$(id);if(!b)continue;const n=id==='bModClipsRow'?(window.__EDITON__?nm:0):ne;
    b.style.display=n?(id==='bModClipsRow'?'flex':''):'none';
    const btn=id==='bModClipsRow'?$('bModClips'):$('bEdClips');
    if(btn){btn.title='Make material clips: solid brushes of the right material (wood, metal, glass...) shaped on each part of the selected '+(n===1?'entity':'entities')+' model, added to the world, so shots and steps meet its parts and players and actors can get round its details instead of its plain box. One Undo takes them away.';
      if(!btn.onclick)btn.onclick=()=>{try{edMakeClips(id==='bModClipsRow');}catch(err){console.error(err);flash('Make material clips: '+err.message);}};}}}
// the accuracy and the material of the clips to make, as two drop-downs beside each button
// (both buttons share them)
const CLIP_ACC=[100,95,90,80,70,60,50,40,30,20,10,0];
const CLIP_MATS=[['auto','auto metal'],['metal','all metal'],['clip','clip'],['glass','glass'],['dirt','dirt'],['snow','snow'],['sand','sand'],
  ['wood','wood'],['stone','stone'],['grass','grass'],['gravel','gravel'],['mud','mud'],['foliage','foliage'],['paper','paper'],['carpet','carpet'],['grill','grill'],['puddle','puddle']];
function edClipOpts(){
  for(const el of document.querySelectorAll('.clipOpts')){
    if(!el.firstChild){
      el.innerHTML='<select class="clipAcc" style="width:56px;padding:2px" title="Accuracy: how closely the clips follow the model.&#10;0%: one box round the whole model.&#10;10% to 80%: fewer, bigger brushes (up to about 50).&#10;90%: what this button always made (up to 90 brushes, windows and openings kept open).&#10;95%: up to about 570 brushes.&#10;100%: every triangle of the mesh as a thin brush, nothing joined and no limit (a vehicle can make thousands)">'+
        CLIP_ACC.map(a=>'<option value="'+a+'">'+a+'%</option>').join('')+'</select>'+
        '<select class="clipMat" style="width:92px;padding:2px" title="The material the clips are made of.&#10;auto metal: metal, except where the model\'s surface says otherwise (window glass, sandbags are dirt, wood...)&#10;all metal: every brush metalclip&#10;clip: plain common/clip (stops players and monsters, not shots)&#10;or any one material for every brush">'+
        CLIP_MATS.map(m=>'<option value="'+m[0]+'">'+m[1]+'</option>').join('')+'</select>';
      for(const sel of el.querySelectorAll('select'))sel.onchange=()=>{
        if(sel.className==='clipAcc')ED.clipAcc=+sel.value;else ED.clipMat=sel.value;edClipOpts();};}
    const a=el.querySelector('.clipAcc'),m=el.querySelector('.clipMat');
    if(a)a.value=String(ED.clipAcc==null?90:ED.clipAcc);if(m)m.value=ED.clipMat||'auto';}}
function edMakeClips(modify){
  const src=edClipSources(modify);if(!src.length){flash('Make material clips: select an entity that has a model');return;}
  const acc=ED.clipAcc==null?90:ED.clipAcc,mat=ED.clipMat||'auto';
  const list=[],cnt={};let bad=0,near=0;
  for(const s of src){
    const r=edMcParts(s.R,s.sc,s.mdl,acc);if(!r)continue;
    const ax=anglesAxis(s.ang);
    for(const q of r.boxes){
      // auto: the surface's own material (metal when nothing says); otherwise the one picked
      const name=mat==='auto'?(CLIP_PARM[q.kind]||CLIP_PARM.metal):mat==='clip'?'clip':(CLIP_PARM[mat]||CLIP_PARM.metal),tex='common/'+name;
      let faces;try{faces=edMcFaces(q,s,ax,tex);}catch(_e){bad++;continue;}
      list.push(faces);cnt[tex.slice(7)]=(cnt[tex.slice(7)]||0)+1;}
    // clip brushes already close to it
    try{const e0=MAP.ents[0],mb=s.R.M.b,rad=mb?Math.max(...[0,1,2].map(k=>Math.max(Math.abs(mb[0][k]),Math.abs(mb[1][k]))))*s.sc:0;
      for(const p of SC.prims){if(p.ent!==0||p.kind!==0)continue;const pr=e0.prims[p.bn];
        if(!pr||!pr.d||!pr.d.faces.some(f=>/clip$/i.test(f.tex)))continue;
        const c=[(p.mins[0]+p.maxs[0])/2,(p.mins[1]+p.maxs[1])/2,(p.mins[2]+p.maxs[2])/2];
        if(Math.hypot(c[0]-s.o[0],c[1]-s.o[1],c[2]-s.o[2])<rad)near++;}}catch(err){console.error(err);}}
  if(!list.length){flash('Make material clips: no brush came out'+(bad?' ('+bad+' did not close into a solid)':''));return;}
  const parts=Object.keys(cnt).map(k=>cnt[k]+' '+k).join(', ');
  edAddBrushes(0,list,'Made '+list.length+' material clips ('+parts+') at '+acc+'% accuracy'+
    (bad?'; '+bad+' left out (they did not close into a solid)':'')+(near?'; '+near+' clip brushes were already near it':'')+': Undo (Alt+Z) takes them away');
}
function edCopyBtn(){const b=$('bEdCopy');if(!b||typeof MAP==='undefined'||!MAP)return;
  let n=0,t=0;try{const c=edCopySet();n=c.prims.length+c.ents.length;t=n+c.pts;}catch(_e){}
  b.classList.toggle('on',!!ED.carry);b.disabled=!ED.carry&&!n;b.textContent=!ED.carry&&t>1?'Copy ('+t+')':'Copy';
  const d=$('bEdDel');if(d)d.disabled=!n;
  const u=$('bEdUndo'),r=$('bEdRedo');if(u)u.disabled=!MOD.undo.length;if(r)r.disabled=!MOD.redo.length;
  try{edClipSync();}catch(_e){}}
function edEditRow(){
  if(typeof MAP==='undefined'||!MAP)return'';
  return'<div class="row" id="bEdClipsRow" style="gap:4px;margin-top:6px;display:none;flex-wrap:wrap;align-items:center">'+edBtn('bEdClips','Make material clips','')+'<span class="clipOpts" style="display:flex;gap:4px"></span></div>'+
    '<div class="row" style="gap:4px;margin-top:6px;flex-wrap:wrap">'+
    edBtn('bEdCopy','Copy','Copy: the selected brushes, patches, terrain blocks and brush entities follow the mouse until a click puts them down (hold Shift for up and down, Ctrl along a face\'s normal, Alt to keep their height, Ctrl+Shift along one axis, Ctrl+Alt to stack over the original; Turn, Alt+Q, turns them first; Esc takes them away). One Undo.&#10;&#10;Hotkey: Alt+C')+
    edBtn('bEdUndo','Undo','Undo the last change (brushes and Modify\'s entities are one history, in the order made: this and Modify\'s Undo are the same)&#10;&#10;Hotkey: Alt+Z, or Ctrl+Z')+
    edBtn('bEdRedo','Redo','Redo the last change undone&#10;&#10;Hotkey: Alt+Y, or Ctrl+Y')+
    edBtn('bEdDel','Delete','Delete the selected brushes, patches and terrain blocks (a brush entity with all its brushes selected: the entity, flagged DEL). One Undo.&#10;&#10;Hotkey: Alt+Delete (Delete too, when brushes are selected)')+
    // with the Terrain tool, whatever it is set to do
    (ED.tool==='terrain'?edBtn('bEdTHideNew',ED.hideTerrNew?'Show changes':'Hide changes',ED.hideTerrNew?'Outline new and changed terrain in yellow again':'Take the yellow lines off all new and changed terrain, to see its textures. It stays so in the other tools too until clicked again; the changes themselves are kept'):'')+'</div>';}
// one primitive as data that can be moved: its bounds, its outline at an offset, its text there
function edCarryItem(pr){const it=edCarryItem0(pr);it.pr=pr;return it;}
function edCarryItem0(pr){
  if(pr.kind===0){const fs=edFaces(pr),b=edBounds(fs);
    return{mn:b.mn,mx:b.mx,
      lines:(H,o,c)=>facesEdges(H,edMoveFaces(fs.map(f=>Object.assign({},f,{p:f.p.slice()})),o,false),c),
      text:o=>edBrushText(edMoveFaces(edFaces(pr),o,ED.lock!==false)),label:'brush'};}
  if(pr.kind===1){const P0=edPatchData(pr),mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<P0.pts.length;i+=5)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P0.pts[i+k]);mx[k]=Math.max(mx[k],P0.pts[i+k]);}
    const at=o=>{const P=edPatchData(pr);for(let i=0;i<P.pts.length;i+=5){P.pts[i]+=o[0];P.pts[i+1]+=o[1];P.pts[i+2]+=o[2];}return P;};
    return{mn:mn,mx:mx,lines:(H,o,c)=>edNetEdges(H,at(o),c),text:o=>edPatchText(at(o)),label:'patch'};}
  const T0=edTerrData(pr),X=(T0.W-1)*64,Y=(T0.H-1)*64;let lo=Infinity,hi=-Infinity;for(const v of T0.V){lo=Math.min(lo,v.h);hi=Math.max(hi,v.h);}
  return{mn:[T0.org[0],T0.org[1],T0.org[2]+lo],mx:[T0.org[0]+X,T0.org[1]+Y,T0.org[2]+hi],terr:true,
    lines:(H,o,c)=>{const x0=T0.org[0]+o[0],y0=T0.org[1]+o[1],z=T0.org[2]+o[2]+lo;const A=[x0,y0,z],B=[x0+X,y0,z],C=[x0+X,y0+Y,z],D2=[x0,y0+Y,z];
      segPush(H,A,B,c);segPush(H,B,C,c);segPush(H,C,D2,c);segPush(H,D2,A,c);},
    text:o=>{const T=edTerrData(pr);T.org=[T.org[0]+o[0],T.org[1]+o[1],T.org[2]+o[2]];edTerrCheck(T);return edTerrText(T);},label:'terrain'};}
function edCarryStart(c){
  {const t=c.ents.concat(c.prims.map(pi=>SC.prims[pi].ent)).find(ei=>TURN.has(ei));if(t!=null)throw new Error(edTurnSay(t));}
  if(MOD.edit>=0)modEditClose(true);
  if(MOD.trim)modTrim(false);
  if(MOD.placing)modPlaceCancel();
  if(MOD.linking)modLinkCancel();
  if(ED.drop)edDrop(false);
  EDDRAG=null;
  ED.carry=edCarryBuild(c);
  edCopyBtn();edHelpSync();
  const n=ED.carry.n,what=n===1?'it':'them',nm=(c.prims.length===1&&!c.ents.length)?'the '+edCarryItem(MAP.ents[SC.prims[c.prims[0]].ent].prims[SC.prims[c.prims[0]].bn]).label:
    (c.ents.length===1&&!c.prims.length)?entName(c.ents[0]):(c.prims.length+c.ents.length)+' (as they are spaced)';
  flash('Copied '+nm+': click on the map to put '+what+' down (hold Alt to keep the height, Ctrl+Alt to stack, Shift for up and down; Esc or Alt+C takes '+what+' away)'+(c.ents.some(ei=>MAP.ents[ei].kv.some(kv=>/^(targetname|target)$/i.test(kv[0])))?'. Their targetname and target are left out':''));
}
// what a copy or a move takes: brushes by the entity they are in, whole entities, the bounds
function edCarryBuild(c){
  const groups=new Map(),ents=[],mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];let terr=false,n=0;
  const grow=it=>{for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],it.mn[k]);mx[k]=Math.max(mx[k],it.mx[k]);}if(it.terr)terr=true;n++;};
  for(const pi of c.prims){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn],it=edCarryItem(pr);grow(it);
    let g=groups.get(r.ent);if(!g){g=[];groups.set(r.ent,g);}g.push(it);}
  for(const ei of c.ents){const e=MAP.ents[ei],its=e.prims.filter(Boolean).map(edCarryItem);its.forEach(grow);ents.push({ei:ei,items:its});}
  if(!n)throw new Error('Nothing to copy: select a brush, patch or terrain block');
  if(!isFinite(mn[0]))throw new Error('the selection has no size to place');
  return{groups:groups,ents:ents,base:[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,mn[2]],tall:mx[2]-mn[2],terr:terr,off:null,n:n,ed:ED.n};
}
// A copy following the mouse (Alt+C), before it is put down:
//  Turn (Alt+Q, Alt+Shift+Q back; Modify's Turn button): its brushes and patches turned 90
//    degrees about its middle, as Turn would turn them, the entities' origins with them; their
//    arrows ("angle" / "angles") stay as they are. Terrain doesn't turn.
//  Yaw (Alt+R, Alt+Shift+R back; Modify's Yaw button): only the copied entities' arrows turn
//    90 degrees ("angle" / "angles" yaw); the brushes stay as they are.
function edCarryTurn(dy){
  const C=ED.carry;if(!C)return;
  if(C.terr){flash('A copy with a terrain block can\'t turn (MOHAA\'s terrain lies square on the grid)');return;}
  const turn=(((C.turn||0)+dy)%360+360)%360,G=turn?m3ang([0,turn,0]):null,Cc=[C.base[0],C.base[1],C.base[2]];
  const its=[];
  try{for(const[ei,g]of C.groups)its.push([g,g.map(it=>edCarryItemRot(it.pr,G,Cc))]);
    for(const E of C.ents)its.push([E.items,E.items.map(it=>edCarryItemRot(it.pr,G,Cc))]);}
  catch(err){flash(err.message);return;}
  for(const[arr,nw]of its)nw.forEach((it,k)=>{arr[k]=it;});
  C.turn=turn;C.G=G;C.Cc=Cc;edCarryRedo();
  flash('Copy turned '+turn+'° (Alt+Q turns it 90° more, Alt+Shift+Q back; Yaw, Alt+R, turns only the arrows; click to put it down)');}
function edCarryYaw(dy){
  const C=ED.carry;if(!C)return;
  if(!C.ents.some(E=>MAP.ents[E.ei].kv.some(kv=>/^angles?$/i.test(kv[0])))){flash('Nothing in this copy has an arrow (angle / angles) to yaw: Turn (Alt+Q) turns the brushes');return;}
  C.yaw=(((C.yaw||0)+dy)%360+360)%360;
  flash('Copy\'s arrows: yaw '+(C.yaw?'+'+C.yaw+'°':'as copied')+' (Alt+R again +90°; Turn, Alt+Q, turns the brushes)');}
function edCarryItemRot(pr,G,Cc){
  if(!G)return edCarryItem(pr);
  if(pr.kind===2)throw new Error('A terrain block doesn\'t turn');
  const R=edRotText(pr,G,Cc);let it;
  if(R.faces){const fs=R.faces,b=edBounds(fs),cp=()=>structuredClone(fs);
    it={mn:b.mn,mx:b.mx,label:'brush',lines:(H,o,c)=>facesEdges(H,edMoveFaces(cp(),o,false),c),
      text:o=>edBrushText(edMoveFaces(cp(),o,ED.lock!==false))};}
  else{const P0=R.patch,mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<P0.pts.length;i+=5)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],P0.pts[i+k]);mx[k]=Math.max(mx[k],P0.pts[i+k]);}
    const at=o=>{const P=structuredClone(P0);for(let i=0;i<P.pts.length;i+=5){P.pts[i]+=o[0];P.pts[i+1]+=o[1];P.pts[i+2]+=o[2];}return P;};
    it={mn:mn,mx:mx,label:'patch',lines:(H,o,c)=>edNetEdges(H,at(o),c),text:o=>edPatchText(at(o))};}
  it.pr=pr;return it;}
window.addEventListener('keydown',e=>{
  if(!ED.carry||!e.altKey||e.ctrlKey||e.metaKey)return;const k=(e.key||'').toLowerCase();
  if(k==='r')edCarryYaw(e.shiftKey?-90:90);else if(k==='q')edCarryTurn(e.shiftKey?-90:90);else return;
  e.preventDefault();e.stopPropagation();},true);
// Modify's Turn and Yaw buttons: a copy following the mouse first; Turn then turns the selected
// brushes and patches (as Edit map's Turn by yaw 90, their brush entities' origins too) with
// the point entities selected with them, round the same middle (one Undo)
const _modTurn=modTurn,_modTurnOk=modTurnOk;
modTurnOk=function(){return !!ED.carry||(EON()&&edRotPrims().length>0)||_modTurnOk();};
modTurn=function(dy){
  if(ED.carry){edCarryTurn(dy);return;}
  if(MOD.placing){_modTurn(dy);return;}
  if(EON()&&edRotPrims().length){const C=edRotCenter(),G=m3ang([0,dy,0]);
    const pts=modSelEnts(true).filter(m=>!m.del&&!brRow(m));
    try{edRotApply(G,'Turned '+(dy>0?'+':'')+dy+'° about the selection\'s middle (one Undo)',C);}catch(err){flash(err.message);return;}
    // (the rebuild after a brush change can let an untouched map entity's row go: take it again)
    if(pts.length){const at=pts.map(m=>[m,m.ei,modOrigin(m)]);
      for(const[m0,ei,o]of at){const m=MOD.ents.includes(m0)?m0:(ei!=null&&MAP.ents[ei]?modRowFor(ei):null);if(!m)continue;
        const w=m3v(G,vsub(o,C));modSetKv(m,'origin',[0,1,2].map(k=>+(C[k]+w[k]).toFixed(3)).join(' '));modTurnArrow(m,dy);}
      modChanged(pts.some(modIsNode));}
    return;}
  _modTurn(dy);};
// Modify's mirror x y z: the brushes and patches selected too go with the entities
// a door's or trigger's row isn't one of the point entities Turn and Mirror work on: its
// brushes carry it, and its origin key with them (turned here too it would move twice)
const _modTurnEnts=modTurnEnts;
modTurnEnts=function(){return _modTurnEnts().filter(m=>!brRow(m));};
// Nor do the angle boxes, the rings and Yaw: "angles" on a brush entity turns its brushes again when
// the game starts. One with "angle" (which way a door opens) keeps them, for its yaw only.
const _modAngRows=modAngRows,_modYawOnly=modYawOnly;
modAngRows=function(){return _modAngRows().filter(m=>modUsesAngle(m)||!brRow(m));};
modYawOnly=function(m){return _modYawOnly(m)||brRow(m);};
const _modMirror=modMirror,_modMirrorOk=modMirrorOk;
modMirrorOk=function(){return !ED.carry&&!MOD.placing&&((EON()&&edRotPrims().length>0)||_modMirrorOk());};
modMirror=function(k){
  if(ED.carry){flash('Put the copy down first (click), then mirror it');return;}
  if(EON()&&!MOD.placing&&edRotPrims().length){try{edBrushMirror(k);}catch(err){flash(err.message);}return;}
  _modMirror(k);};
const _modYaw=modYaw;
modYaw=function(){if(ED.carry){edCarryYaw(90);return;}_modYaw();};

function edCarryEnd(){if(!ED.carry)return;ED.carry=null;ED.cx=null;edCarryAt=null;edShow();try{edCopyBtn();modRender();modTurnSync();edHelpSync();}catch(_e){}}
// the offset that puts the copies' middle under the mouse and their bottom on what it is over.
// The held keys (moveMode, C.mode) change that: Alt keeps its height, Ctrl+Shift one axis too,
// Ctrl+Alt stacks over the original, Shift goes up and down, Ctrl out along a face's normal.
function edCarryOff(x,y){
  const C=ED.carry;let p=null;
  const xy=C.terr?(v=>Math.round(v/64)*64):snapV,A=C.anchor||[0,0,0],m=C.mode||'';
  if(m==='stack')return[0,0,edCarryRise(C,y)];
  // Alt, Ctrl+Shift: across at the height it has (the original's when the copy starts with Alt
  // still held from Alt+C); Alt+Shift: at the original's height. Every surface is ignored
  if(m==='level'||m==='axis'||m==='start'){const hz=m==='start'?0:A[2],z=C.base[2]+A[2];p=rayPlane(x,y,[0,0,1],z);
    // looking along that height or away from it would throw the copy off into the distance
    if(!p||Math.hypot(p[0]-cam.pos[0],p[1]-cam.pos[1])>32768)return null;
    // (from where the mouse was when the key went down, C.z0, so it doesn't jump; at the start,
    // with Alt still down from Alt+C, its middle goes under the mouse)
    const Z=C.z0,o=Z?[A[0]+xy(p[0]-Z[0]),A[1]+xy(p[1]-Z[1]),hz]:[xy(p[0]-C.base[0]),xy(p[1]-C.base[1]),hz];
    if(m==='axis'){if(Math.abs(o[0]-A[0])>=Math.abs(o[1]-A[1]))o[1]=A[1];else o[0]=A[0];}
    return o;}
  // Shift: straight up and down from where it is; Ctrl: out from the face along its normal
  if(m==='up'&&ED.cx){const q=extPoint(ED.cx,x,y);return[A[0],A[1],snapV(q[2]-C.base[2])];}
  if(m==='normal'&&ED.cx){const q=extPoint(ED.cx,x,y);return[xy(q[0]-C.base[0]),xy(q[1]-C.base[1]),snapV(q[2]-C.base[2])];}
  else try{const h=edHit(x,y);if(h&&h.face>=0&&h.point)p=h.point;}catch(_e){}
  if(!p)p=rayPlane(x,y,[0,0,1],C.base[2]);if(!p)return null;
  return[xy(p[0]-C.base[0]),xy(p[1]-C.base[1]),snapV(p[2]-C.base[2])];}
// how far up or down a stacked copy is: as far as the mouse has gone up or down the screen
// since Ctrl+Alt went down. Near a whole number of the selection's own height it snaps there,
// so a copy sits flush on the original even when that height is off the grid.
function edCarryRise(C,y){
  if(!C.from){const b=C.base,far=Math.hypot(b[0]-cam.pos[0],b[1]-cam.pos[1],b[2]+C.tall/2-cam.pos[2]);
    C.from={y:y,k:Math.max(far,256)*2*Math.tan(fovX*Math.PI/360)/W};}      // units per pixel there
  const up=(C.from.y-y)*C.from.k;
  if(C.tall>0){const n=Math.round(up/C.tall);
    if(Math.abs(up-n*C.tall)<=Math.min(10*C.from.k,C.tall/4))return n*C.tall;}
  return snapV(up);}
// which keys are held decides how the copy follows the mouse (moveMode, as Move and Modify's
// placing; Cmd counts as Ctrl on a Mac). A change starts the new way from where the copy is
// (C.anchor, its offset then). True when the way changed.
function edCarryMode(C,e){
  const mode=moveMode(e);if(mode===C.mode)return false;
  const A=C.off?C.off.slice():[0,0,0];
  C.mode=mode;C.from=null;C.anchor=A;ED.cx=null;C.z0=null;
  const xy=edCarryXY;
  if(mode==='up'&&xy){const p=[C.base[0]+A[0],C.base[1]+A[1],C.base[2]+A[2]];
    ED.cx={p:p,n:[0,0,1],both:true,t:0,x0:xy[0],y0:xy[1]};ED.cx.q=p.slice();extZero(ED.cx);}
  else if((mode==='level'||mode==='axis'||mode==='start')&&xy&&C.off){const z=rayPlane(xy[0],xy[1],[0,0,1],C.base[2]+A[2]);
    if(z&&Math.hypot(z[0]-cam.pos[0],z[1]-cam.pos[1])<32768)C.z0=z;}
  else if(mode==='normal'&&xy){let h=null,n=null;try{h=edHit(xy[0],xy[1]);if(h&&h.face>=0&&h.point)n=hitNormal(h);}catch(_e){}
    // from where the copy is, along the normal of the face under the mouse (none: straight up)
    if(!n){n=[0,0,1];C.noFace=true;}else C.noFace=false;
    const p=[C.base[0]+A[0],C.base[1]+A[1],C.base[2]+A[2]];
    ED.cx={p:p,n:n,both:true,t:0,x0:xy[0],y0:xy[1]};ED.cx.q=p.slice();extZero(ED.cx);}
  return true;}
function edCarryShow(o,C0){
  const C=C0||ED.carry,H=[],c=C_HOT();
  for(const g of C.groups.values())for(const it of g)it.lines(H,o,c);
  for(const E of C.ents)for(const it of E.items)it.lines(H,o,c);
  if(ED.cx&&ED.cx.q){const Y=[1,0.9,0.35,1],p=ED.cx.p;segPush(H,p,ED.cx.q,Y);
    for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=6;b[k]+=6;segPush(H,a,b,Y);}}
  edShow(H,null,true);}
// a list of changes made as one (one Undo, one rebuild): applied from the end of the text back
function edDoMany(ops,what){
  edTurnGuard(ops);
  if(ED.crlf==null)ED.crlf=/\r\n/.test(D.srcText.slice(0,20000));
  if(ED.crlf)for(const op of ops)op.ins=op.ins.replace(/\r?\n/g,'\r\n');
  ops.sort((a,b)=>b.at-a.at);
  try{if(MOD.edit>=0)modEditClose(true);}catch(_e){}
  modHist();
  edDropUndone();const n0=ED.n;
  try{for(const op of ops){op.del=ownStr(op.del);op.ins=ownStr(op.ins);ED.all.push(op);edTextApply(op,false);ED.n++;}}
  catch(err){while(ED.n>n0){ED.n--;edTextApply(ED.all[ED.n],true);}ED.all.length=n0;MOD.undo.pop();throw err;}
  edRebuild(null);
  modChanged(true);
  flash(what);edNewHidNote();}
function edCarryPlace(o){
  const C=ED.carry;if(!C)return;
  if(C.ed!==ED.n){edCarryEnd();throw new Error('The map changed while copying: copy again');}
  ED.carry=null;ED.cx=null;edCarryAt=null;edShow();edHelpSync();
  edCopyDo(C,o);}
// the copies written (one change) and made the selection
function edCopyDo(C,o){
  const ops=[],want=[];
  for(const[ei,g]of C.groups){const e=MAP.ents[ei],end=D.srcText.lastIndexOf('}',e.te-1);
    if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
    let ins='';g.forEach((it,k)=>{ins+='// '+it.label+' '+(e.prims.length+k)+' (Map Editor)\n'+it.text(o)+'\n';want.push({ei:ei,bn:e.prims.length+k});});
    ops.push({at:end,del:'',ins:ins,sel:null});}
  if(C.ents.length){
    let ins=/\n$/.test(D.srcText)?'':'\n';const n0=MAP.nMap;
    C.ents.forEach((E,j)=>{const e=MAP.ents[E.ei];
      ins+='// entity '+(n0+j)+' (Map Editor: a copy of entity '+E.ei+')\n{\n';
      for(const[k,v]of e.kv){if(/^(targetname|target)$/i.test(k))continue;
        let val=String(v);if(/^origin$/i.test(k)){let q=val.trim().split(/\s+/).map(Number);if(q.length===3&&q.every(isFinite)){
          if(C.G){const w=m3v(C.G,vsub(q,C.Cc));q=[0,1,2].map(i=>Math.round((C.Cc[i]+w[i])*1000)/1000);}   // Turn moves it
          val=q.map((x,i)=>fmt(x+o[i])).join(' ');}}
        else if(C.yaw&&/^angle$/i.test(k)){const a=parseFloat(val);if(isFinite(a)&&a!==-1&&a!==-2)val=fmt(((a+C.yaw)%360+360)%360);}
        else if(C.yaw&&/^angles$/i.test(k)){const q=val.trim().split(/\s+/).map(Number);if(q.length===3&&q.every(isFinite)){q[1]=((q[1]+C.yaw)%360+360)%360;val=q.map(fmt).join(' ');}}
        ins+='"'+k+'" "'+val+'"\n';}
      E.items.forEach((it,k)=>{ins+='// '+it.label+' '+k+'\n'+it.text(o)+'\n';});
      ins+='}\n';want.push({ent:n0+j});});
    ops.push({at:D.srcText.length,del:'',ins:ins,sel:null,ents:C.ents.length});
    if(ED.nText0==null)ED.nText0=MAP.nMap;}
  const n=C.n;
  edDoMany(ops,'Copied '+(n===1?'':n+' ')+'(moved '+o.map(fmt).join(' ')+'): Undo (Alt+Z) takes '+(n===1?'it':'them')+' away');
  // the copies are the selection now
  SEL.clear();lastHit=null;
  for(const w of want){if(w.ent!=null){if(MAP.ents[w.ent])for(const pi of primsOfEnt(w.ent))SEL.add(edKeyOfPrim(pi));continue;}
    const pi=SC.prims.findIndex(p=>p.ent===w.ei&&p.bn===w.bn);if(pi>=0)SEL.add(edKeyOfPrim(pi));}
  selectionChanged();lineDirty=true;requestDraw();}
// entities Copy adds go after the map's last (the static props' too, on a .bsp's page): they
// are not static props, and the level script's entities after them keep their models
const _isStaticProp=isStaticProp;
isStaticProp=function(ei){if(ED.nText0!=null&&ei>=ED.nText0&&ei<MAP.nMap)return false;return _isStaticProp(ei);};
const _scriptEnts=scriptEnts;
scriptEnts=function(){
  const S=D.scr,n=MAP.ents.length;
  if(ED.nText0!=null&&S&&S.ents&&S.base!=null&&S.base!==n&&S.base>=ED.nText0){
    const d=n-S.base,shift=o=>{if(!o||typeof o!=='object')return o;const r={};for(const k of Object.keys(o)){const i=+k;r[(isFinite(i)&&i>=S.base)?i+d:k]=o[k];}return r;};
    if(D.modelOf)D.modelOf=shift(D.modelOf);
    if(D.lit&&D.lit.el&&!Array.isArray(D.lit.el))D.lit.el=shift(D.lit.el);
    S.base=n;}
  return _scriptEnts.apply(this,arguments);};
let edCarryAt=null,edCarryRaf=0,edCarryXY=null;
window.addEventListener('mousedown',e=>{if(ED.carry&&e.button===0&&e.target===glcv)edCarryAt=[e.clientX,e.clientY];},true);
window.addEventListener('mousemove',e=>{
  if(!ED.carry||!MAP)return;edCarryXY=edXY(e);edCarryMode(ED.carry,e);
  if(edCarryRaf)return;
  edCarryRaf=requestAnimationFrame(()=>{edCarryRaf=0;const C=ED.carry;if(!C||!edCarryXY)return;
    try{const o=edCarryOff(edCarryXY[0],edCarryXY[1]);if(o){C.off=o;edCarryShow(o);}}catch(err){console.error(err);}});},true);
window.addEventListener('mouseup',e=>{
  if(!ED.carry||e.button!==0||!edCarryAt||!MAP)return;
  const a=edCarryAt;edCarryAt=null;
  if(Math.abs(e.clientX-a[0])+Math.abs(e.clientY-a[1])>4)return;
  e.stopPropagation();try{drag=null;}catch(_e){}
  const[x,y]=edXY(e);edCarryMode(ED.carry,e);
  try{const o=edCarryOff(x,y);if(!o){flash(ED.carry.mode==='level'||ED.carry.mode==='axis'||ED.carry.mode==='start'?'Look down (or up) toward the height the copy is at to put it down':'Point at the map to put the copy down');return;}edCarryPlace(o);}catch(err){flash(err.message);}},true);
// a line (up and down, or out along a face's normal) is drawn yellow back to where it started
function edCarryRedo(){const C=ED.carry;if(!C||!edCarryXY)return;try{const o=edCarryOff(edCarryXY[0],edCarryXY[1]);if(o){C.off=o;edCarryShow(o);}}catch(err){console.error(err);}}
// Shift, Ctrl or Alt pressed or let go while carrying a copy: show it the new way at once
function edCarryKey(e){
  if((e.key!=='Shift'&&e.key!=='Control'&&e.key!=='Alt'&&e.key!=='Meta')||!ED.carry||!MAP)return;
  if(e.key==='Alt')e.preventDefault();             // or the window's menu takes the keyboard
  if(e.repeat)return;
  if(!edCarryMode(ED.carry,e))return;
  const m=ED.carry.mode;
  if(m)flash(m==='normal'&&ED.carry.noFace?'Ctrl: no face under the mouse, so straight up and down':MOVE_MODE_TXT[m]+' (let go: back on the surfaces)');
  // before the mouse has moved there is no spot to measure from: a stack shows on the original
  if(m==='stack'&&!edCarryXY){ED.carry.off=[0,0,0];edCarryShow(ED.carry.off);return;}
  edCarryRedo();}
window.addEventListener('keydown',edCarryKey,true);
window.addEventListener('keyup',edCarryKey,true);
window.addEventListener('keydown',e=>{
  if(!ED.carry||e.key!=='Escape')return;
  e.stopPropagation();e.preventDefault();edCarryEnd();flash('Copy: taken away');},true);
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!(ED.drop||(ED.hold&&ED.tool==='texture')))return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  e.stopPropagation();e.preventDefault();
  if(ED.drop){edDrop(false);flash('Eyedropper: cancelled');}else edHoldDrop();},true);
// ---- Match dimensions: the selected brushes take another brush's or entity's size and angles --
// The button (beside Draw any axis) goes green; the next brush or entity clicked is the model.
// Each brush selected before turns into a box of that size, turned the way it is, and stays
// centred where it was. A brush as the model gives its own size along its own faces; an
// entity (a script-spawned trigger too) gives the outer box the game sees for it, a path node
// its small cube. Nothing of the model is changed.
let edMatchAt=null;
function edMatchFrame(faces){
  // the axes of a brush's own faces (three that stand square to each other), as near the
  // world's own as they can be, else the world's
  const I=[1,0,0,0,1,0,0,0,1],N=[];
  for(const f of faces){const p=planeOf(f);if(p){const L=Math.hypot(p[0],p[1],p[2])||1;N.push([p[0]/L,p[1]/L,p[2]/L]);}}
  let tri=null;
  for(let i=0;i<N.length&&!tri;i++)for(let j=0;j<N.length&&!tri;j++){
    if(Math.abs(vdot(N[i],N[j]))>1e-3)continue;
    const c=vcross(N[i],N[j]),L=Math.hypot(c[0],c[1],c[2]);if(L<0.5)continue;
    tri=[N[i],N[j],[c[0]/L,c[1]/L,c[2]/L]];}
  if(!tri)return I;
  const ax=[null,null,null],used=new Set();
  for(const k of[0,1,2]){let best=-1,bi=-1;
    tri.forEach((v,i)=>{if(!used.has(i)&&Math.abs(v[k])>best){best=Math.abs(v[k]);bi=i;}});
    used.add(bi);const v=tri[bi],s=v[k]<0?-1:1;ax[k]=[v[0]*s,v[1]*s,v[2]*s];}
  if(vdot(vcross(ax[0],ax[1]),ax[2])<0)ax[2]=[-ax[2][0],-ax[2][1],-ax[2][2]];
  return[ax[0][0],ax[1][0],ax[2][0],ax[0][1],ax[1][1],ax[2][1],ax[0][2],ax[1][2],ax[2][2]];
}
// the model's size and turn for what was clicked: {G, size:[x,y,z], what}, or null for nothing usable
function edMatchTarget(x,y){
  const mi=typeof modPick==='function'?modPick(x,y):-1;
  if(mi>=0){const m=MOD.ents[mi],b=modBox(m);
    const o=modOrigin(m);
    return{G:[1,0,0,0,1,0,0,0,1],size:[0,1,2].map(k=>b.maxs[k]-b.mins[k]),what:modCls(m),centre:[0,1,2].map(k=>o[k]+(b.mins[k]+b.maxs[k])/2)};}
  const h=edHit(x,y);if(!h)return null;
  const key=keyOfHit(h);if(!key)return null;
  const ent=ei=>{const b=entityBox(ei);if(!b)return null;
    const a=b.ax,G=a?[a[0][0],a[1][0],a[2][0],a[0][1],a[1][1],a[2][1],a[0][2],a[1][2],a[2][2]]:[1,0,0,0,1,0,0,0,1];
    const e=MAP.ents[ei];
    const mid=[0,1,2].map(k=>(b.mins[k]+b.maxs[k])/2),o=b.origin;
    return{G:G,size:[0,1,2].map(k=>b.maxs[k]-b.mins[k]),centre:[0,1,2].map(k=>o[k]+(b.wmins?(b.wmins[k]+b.wmaxs[k])/2:mid[k])),what:(e&&e.kvl&&e.kvl.classname||'entity')+(e&&e.kvl&&e.kvl.targetname?' $'+e.kvl.targetname:'')};};
  if(key[0]==='e')return ent(+key.slice(1));
  const pi=+key.slice(1),r=SC.prims[pi],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];
  if(!pr)return null;
  if(pr.kind!==0){const b=edPrimBox(pi);if(!b)return null;
    return{G:[1,0,0,0,1,0,0,0,1],size:[0,1,2].map(k=>b.mx[k]-b.mn[k]),centre:[0,1,2].map(k=>(b.mn[k]+b.mx[k])/2),what:'the '+(pr.kind===1?'patch':'terrain block'),pi:pi};}
  const fs=edFacesDrawn(pi),G=edMatchFrame(fs),c=edCheck(fs),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const k of c.live){const w=c.ws[k];for(let i=0;i<w.length;i+=3)for(let a=0;a<3;a++){
    const d=G[a]*w[i]+G[3+a]*w[i+1]+G[6+a]*w[i+2];if(d<lo[a])lo[a]=d;if(d>hi[a])hi[a]=d;}}
  const wb=edBounds(fs),centre=[0,1,2].map(k=>(wb.mn[k]+wb.mx[k])/2);
  return{G:G,size:[0,1,2].map(k=>hi[k]-lo[k]),centre:centre,faces:fs,what:'brush '+pi,pi:pi};
}
// one brush as the box of that size and turn, centred where it was; its faces keep their
// textures by the way each now faces
function edMatchFaces(old,T,M){
  M=M||{};
  const b=edBounds(old),C=[0,1,2].map(k=>(b.mn[k]+b.mx[k])/2),op=old.map(planeOf),tex=old[0]?old[0].tex:'common/caulk',was=[];
  const from=(wn,p)=>{let best=-2,bi=0;op.forEach((q,i)=>{if(!q)return;const d=q[0]*wn[0]+q[1]*wn[1]+q[2]*wn[2];if(d>best){best=d;bi=i;}});
    const o=old[bi];was.push(o?o.p:null);return{p:p,tex:o?o.tex:tex,sh:o?o.sh.slice():[0,0],rot:o?o.rot:0,sc:o?o.sc.slice():[0.5,0.5],cont:o?o.cont:0,flags:o?o.flags:0,val:o?o.val:0,extra:o?o.extra:'',tm:null};};
  let nf;
  if(M.shift&&T.faces){
    // the exact shape: every face of the model brush, each with the texture of the face of this brush it now matches best
    nf=T.faces.map(f=>{const pl=planeOf(f);return from(pl?[pl[0],pl[1],pl[2]]:[0,0,1],f.p.slice());});
  }else{
    // a box of its size and turn, centred where this brush was
    const h=T.size.map(v=>v/2),G=T.G;
    nf=edBoxFaces([-h[0],-h[1],-h[2]],h,tex).map(f=>{
      const lp=planeOf(f),wn=m3v(G,[lp[0],lp[1],lp[2]]),P=[];
      for(let i=0;i<9;i+=3){const v=m3v(G,[f.p[i],f.p[i+1],f.p[i+2]]);for(let k=0;k<3;k++)P.push(C[k]+v[k]);}
      return from(wn,P);});}
  // where it ends up: its own centre, with the model's X and Y (Alt) and Z (Ctrl) where asked
  const sb=edBounds(nf),Cs=[0,1,2].map(k=>(sb.mn[k]+sb.mx[k])/2);     // the middle of the shape's bounds, as the info card gives a brush's centre
  const want=[0,1,2].map(k=>((k<2&&M.alt)||(k===2&&M.ctrl))&&T.centre?T.centre[k]:C[k]);
  for(const f of nf)for(let i=0;i<9;i++)f.p[i]=Math.round((f.p[i]+want[i%3]-Cs[i%3])*1000)/1000;
  nf.forEach((f,i)=>{if(was[i])edKeepAxis(f,was[i]);});
  return nf;
}
function edMatchBtn(){const b=$('bEdMatch');if(b)b.classList.toggle('on',!!ED.match);try{edPanel();}catch(_e){}}
function edMatchEnd(msg){ED.match=null;edMatchAt=null;
  if(glcv)glcv.style.cursor=edCursor();edMatchBtn();if(msg)flash(msg);}
function edMatchToggle(){
  if(ED.match){edMatchEnd('Match dimensions: cancelled');return;}
  const pis=selectedPrims().filter(pi=>{const r=SC.prims[pi],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];return pr&&pr.kind===0;});
  if(!pis.length){flash('Select a brush first, then Match dimensions, then click the brush or entity to match');return;}
  if(ED.drop)edDrop(false);
  ED.match={pis:pis,keep:[...SEL],n:ED.n};edMatchAt=null;glcv.style.cursor='copy';edMatchBtn();
  flash('Match dimensions: click the brush or entity whose size and angles '+(pis.length>1?'these '+pis.length+' brushes':'this brush')+' should take (Esc cancels)');
}
function edMatchDo(T,K){
  K=K||{};
  const M=ED.match;if(M.n!==ED.n){edMatchEnd('The map changed meanwhile: select the brushes and try again');return;}
  const ops=[];
  for(const pi of M.pis){const r=SC.prims[pi],pr=r&&MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];if(!pr||pr.kind!==0)continue;
    if(T.size.some(v=>!(v>=1))){flash(T.what+' has no size to match');return;}
    const fs=edMatchFaces(edFaces(pr),T,K);
    try{edCheck(fs);}catch(_e){flash('That size and angle makes a brush that comes apart');return;}
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edBrushText(fs),sel:null});}
  if(!ops.length){edMatchEnd('Nothing to match');return;}
  const keep=M.keep,a=m3toAng(T.G);
  edMatchEnd();
  const how=[K.shift&&T.faces?'exact shape':'',K.alt?'X Y position':'',K.ctrl?'Z position':''].filter(Boolean);
  try{edDoMany(ops,'Matched '+ops.length+' brush'+(ops.length>1?'es':'')+' to '+T.what+': '+T.size.map(fmt).join(' x ')+', angles '+a.map(v=>fmt(Math.round(v*100)/100)).join(' ')+(how.length?', '+how.join(' and '):'')+' (one Undo)');}
  catch(err){flash(err.message);return;}
  SEL.clear();for(const k of keep)SEL.add(k);selectionChanged();lineDirty=true;requestDraw();
}
window.addEventListener('mousedown',e=>{if(ED.match&&e.button===0&&e.target===glcv){edMatchAt=[e.clientX,e.clientY];e.stopImmediatePropagation();e.preventDefault();}},true);
window.addEventListener('mouseup',e=>{
  if(!ED.match||e.button!==0||!edMatchAt||!MAP)return;
  const a=edMatchAt;edMatchAt=null;
  e.stopImmediatePropagation();
  if(Math.abs(e.clientX-a[0])+Math.abs(e.clientY-a[1])>4)return;
  const[x,y]=edXY(e);let T=null;
  try{T=edMatchTarget(x,y);}catch(err){flash(err.message);return;}
  if(!T){flash('Click a brush or an entity to match (Esc cancels)');return;}
  if(T.pi!=null&&ED.match.pis.includes(T.pi)){flash('That is one of the brushes being matched: click another');return;}
  edMatchDo(T,{shift:e.shiftKey,ctrl:e.ctrlKey||e.metaKey,alt:e.altKey});},true);
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!ED.match)return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  e.stopImmediatePropagation();e.preventDefault();edMatchEnd('Match dimensions: cancelled');},true);
// ---- Angles: turn the selected brushes and patches about their middle -------------------------
// A turn typed in (pitch yaw roll, as an entity's angles) and Turn; Yaw for a quick 90 degrees
// of yaw (the same as Alt+Q); or with the mouse:
// Rotate - a circle round the selection, facing the camera: drag inside it to turn it about the
// line you look along (Shift: tumble it, left / right about the screen's up line, up / down
// about its side line); Axes - three rings, the world's X (red), Y (green) and Z (blue): drag
// one to turn about that axis. Whole degrees (Ctrl: 15s). The fields show the turn as it is
// dragged; letting go makes it (one Undo). Points land on 1/1000 of a unit; with texture lock
// on, each turned face's texture is turned with it (edTurnLock), else laid anew. An entity turned with all its brushes turns its origin key too.
// Terrain blocks stay as they are (MOHAA's terrain lies square on the grid).
ED.rmode=null;let EDROT=null,edRotHov=-1;
// (the turn maths and the gizmo itself are the page's: m3*, gz*, shared with Modify's Angles)
function edRotPrims(){return edJoinPrims().filter(pi=>{const r=SC.prims[pi],pr=r&&MAP.ents[r.ent].prims[r.bn];return !!pr&&pr.kind<2;});}
let edRotCache=null;
function edRotCenter(){
  const P=edRotPrims();if(!P.length)return null;const key=ED.n+'|'+P.join(',');
  if(edRotCache&&edRotCache.key===key)return edRotCache.C;
  const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(const pi of P){const b=edPrimBox(pi);if(!b)continue;for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],b.mn[k]);mx[k]=Math.max(mx[k],b.mx[k]);}}
  const C=mn[0]<=mx[0]?[0,1,2].map(k=>(mn[k]+mx[k])/2):null;edRotCache={key:key,C:C};return C;}
// a brush's or patch's text turned by G about C
function edRotText(pr,G,C){
  const rp=(A,o)=>{const v=m3v(G,[A[o]-C[0],A[o+1]-C[1],A[o+2]-C[2]]);for(let k=0;k<3;k++)A[o+k]=Math.round((C[k]+v[k])*1000)/1000;};
  if(pr.kind===0){const fs=edFaces(pr),lock=ED.lock!==false;
    for(const f of fs){const was=lock?structuredClone(f):null;for(let i=0;i<9;i+=3)rp(f.p,i);if(was)edTurnLock(was,f);}
    try{edCheck(fs);}catch(_e){throw new Error('a brush turned that way comes apart: try a rounder angle');}return{faces:fs,text:edBrushText(fs)};}
  const P=edPatchData(pr);for(let o=0;o<P.pts.length;o+=5)rp(P.pts,o);
  edPatchCheck(P);const t=D.srcText.slice(pr.ts,pr.te),q=edPatchParts(t),mx=t.slice(q.m0,q.m1);
  return{patch:P,text:t.slice(0,q.m0)+(edPatchSplice(mx,P)||edPatchMatrix(P))+t.slice(q.m1)};}
// an entity turned (or mirrored) with all its brushes: its origin key goes with them, put where
// to(origin) says
function edOriginOps(ops,to){
  let c=null;try{c=edCopySet();}catch(_e){}
  if(c)for(const ei of c.ents){const e=MAP.ents[ei],its=primsOfEnt(ei).map(pi=>e.prims[SC.prims[pi].bn]).filter(Boolean);if(!its.length)continue;
    const first=Math.min(...its.map(pr=>pr.ts)),head=D.srcText.slice(e.ts,first),m=/"origin"\s+"([^"]*)"/i.exec(head);
    if(m){const v=m[1].trim().split(/\s+/).map(Number);if(v.length===3&&v.every(isFinite))
      ops.push({at:e.ts+m.index,del:m[0],ins:'"origin" "'+to(v).map(x=>fmt(Math.round(x*1000)/1000)).join(' ')+'"',sel:null});}}}
function edRotApply(G,what,C0){
  const P=edRotPrims();if(!P.length)throw new Error('Select a brush or a patch to turn (terrain blocks don\'t turn)');
  const C=C0||edRotCenter(),keep=[...SEL],ops=[];
  for(const pi of P){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn];ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edRotText(pr,G,C).text,sel:null});}
  edOriginOps(ops,v=>vadd(C,m3v(G,vsub(v,C))));
  edDoMany(ops,what);
  SEL.clear();for(const k of keep)SEL.add(k);selectionChanged();lineDirty=true;requestDraw();}
function edAngRead(){const a=['edAngP','edAngY','edAngR'].map(id=>num($(id).value,-1e5,1e5));if(a.some(v=>!isFinite(v)))throw new Error('angles: three numbers, pitch yaw roll');return a;}
function edAngShow(G){const a=m3toAng(G);['edAngP','edAngY','edAngR'].forEach((id,k)=>{const el=$(id);if(el)el.value=fmt(a[k]);});}
function edAngTurn(){const a=edAngRead();if(!a[0]&&!a[1]&&!a[2])throw new Error('type a turn first: pitch yaw roll in degrees');
  edRotApply(m3ang(a),'Turned by pitch '+fmt(a[0])+', yaw '+fmt(a[1])+', roll '+fmt(a[2]));}
function edAngHtml(){
  if(typeof MAP==='undefined'||!MAP||!edRotPrims().length)return'';
  // the fields are narrow, with little padding, so that Turn fits on their line and a turn like
  // -135 still shows whole; the other buttons go underneath
  const f=id=>edField(id,'0',32).replace('padding:1px 3px','padding:1px');
  return edLine('Angles',edCap('pitch')+f('edAngP')+edCap('yaw')+f('edAngY')+edCap('roll')+f('edAngR')+
    edBtn('bEdAng','Turn','Turn the selection by these angles about its middle (pitch, yaw, roll in degrees, as an entity\'s angles). One Undo.'),
    'A turn for the selected brushes and patches about their middle')+
  edLine('',edBtn('bEdYaw','Yaw','Turn the selection 90 degrees of yaw about its middle. One Undo.&#10;&#10;Hotkey: Alt+Q')+
    '<button class="sm'+(ED.rmode==='rotate'?' on':'')+'" id="bEdRotT" title="'+esc('A circle round the selection, facing you: drag inside it to turn the selection about the line you look along; whole degrees. The angles above show the turn as you drag; letting go makes it.\nShift: tumble it\nCtrl: 15 degrees at a time')+'">⟳ Rotate</button>'+
    '<button class="sm'+(ED.rmode==='axes'?' on':'')+'" id="bEdAxesT" title="'+esc('Three rings round the selection: the world\'s X (red), Y (green) and Z (blue). Drag a ring to turn the selection about that axis. Whole degrees, Ctrl: 15 at a time.')+'">⊕ Axes</button>',
    'Yaw turns the selection a quarter turn; Rotate and Axes turn it with the mouse');}
function edRotMode(m){ED.rmode=ED.rmode===m?null:m;edRotHov=-1;if(ED.rmode&&MROT.mode){MROT.mode=null;try{modAngSync();}catch(_e){}}edPanel();requestDraw();
  if(ED.rmode)flash(ED.rmode==='rotate'?'Rotate: drag inside the circle round the selection (Shift: tumble)':'Axes: drag a ring to turn the selection about X, Y or Z');}
function edRotG(){return gzG(edRotCenter());}
function edRingHit(x,y){return gzRingHit(edRotG(),GZ_XYZ,x,y);}
function edRotStart(x,y,e){
  if(!edRotPrims().length)return null;
  if(edTurnedSel()>=0)throw new Error(edTurnSay(edTurnedSel()));
  return gzStart(edRotG(),ED.rmode==='axes'?'rings':'circle',GZ_XYZ,x,y,e.shiftKey);}
function edRotPreview(st){
  const H=[],col=C_HOT();
  for(const pi of edRotPrims()){const r=SC.prims[pi],pr=MAP.ents[r.ent].prims[r.bn];
    try{const R=edRotText(pr,st.G,st.C);if(R.faces)facesEdges(H,R.faces,col);else edNetEdges(H,R.patch,col);}catch(_e){}}
  edShow(H,null);edAngShow(st.G);const a=m3toAng(st.G);flash('Turn '+st.what+': pitch '+fmt(a[0])+', yaw '+fmt(a[1])+', roll '+fmt(a[2])+' (let go to make it, Esc cancels)');}
// the gizmo, drawn after Modify's lines
function edDrawRot(vp){
  if(!ED.rmode||!gl||typeof MAP==='undefined'||!MAP||!EON())return;
  gzDraw(vp,edRotG(),ED.rmode==='axes'?'rings':'circle',GZ_XYZ,EDROT?EDROT.k:edRotHov,!!EDROT);}
window.addEventListener('mousedown',e=>{
  if(!ED.rmode||e.button!==0||e.target!==glcv||typeof MAP==='undefined'||!MAP||!EON()||ED.drop||ED.match||ED.carry||EDDRAG)return;
  if(typeof MOD!=='undefined'&&(MOD.placing||MOD.trim))return;
  const[x,y]=edXY(e);let st=null;try{st=edRotStart(x,y,e);}catch(err){flash(err.message);}
  if(!st)return;EDROT=st;e.stopImmediatePropagation();e.preventDefault();requestDraw();},true);
window.addEventListener('mousemove',e=>{
  if(typeof MAP==='undefined'||!MAP||!ED.rmode)return;
  const[x,y]=edXY(e);
  if(EDROT){e.stopImmediatePropagation();const st=EDROT;if(st.raf)return;
    st.raf=requestAnimationFrame(()=>{st.raf=0;if(EDROT!==st)return;try{st.G=st.turn(x,y,e);edRotPreview(st);}catch(err){flash(err.message);}});return;}
  if(ED.rmode==='axes'&&e.target===glcv&&!e.buttons){const k=edRingHit(x,y);if(k!==edRotHov){edRotHov=k;requestDraw();}}},true);
window.addEventListener('mouseup',e=>{
  if(!EDROT||e.button!==0)return;e.stopImmediatePropagation();
  const st=EDROT;EDROT=null;if(st.raf){cancelAnimationFrame(st.raf);st.raf=0;}
  edShow();const a=m3toAng(st.G);
  if(!a[0]&&!a[1]&&!a[2]){edAngShow(M3I);requestDraw();return;}
  try{edRotApply(st.G,'Turned '+st.what+': pitch '+fmt(a[0])+', yaw '+fmt(a[1])+', roll '+fmt(a[2]),st.C);}catch(err){flash(err.message);}
  requestDraw();},true);
window.addEventListener('keydown',e=>{
  if(!EDROT||e.key!=='Escape')return;e.stopImmediatePropagation();e.preventDefault();
  const st=EDROT;EDROT=null;if(st.raf)cancelAnimationFrame(st.raf);edShow();edAngShow(M3I);flash('Turn cancelled');requestDraw();},true);
window.addEventListener('mousedown',e=>{
  if(ED.drop||ED.match||ED.carry||!EON()||ED.tool==='select'||e.target!==glcv||!MAP)return;
  if(typeof MOD!=='undefined'&&(MOD.placing||MOD.trim))return;     // Modify is placing or trimming: the click is its
  if(e.button===2&&EDDRAG){e.stopPropagation();e.preventDefault();if(EDDRAG.cancel)EDDRAG.cancel();EDDRAG=null;edShow();edPanel();return;}
  if(e.button!==0)return;
  const[x,y]=edXY(e);
  let took=false;
  try{
    if(ED.tool==='draw'&&EDDRAG&&EDDRAG.free&&EDDRAG.phase==='outline'){EDDRAG.down(x,y);took=true;}
    else if(ED.tool==='draw'){
      // Shift alone: only selects (click adds or takes out a brush), nothing is drawn; Ctrl and
      // Alt turn the first plane on a surface (Draw any axis)
      if(e.shiftKey&&!e.ctrlKey&&!e.altKey&&!e.metaKey)took=edShiftPick(x,y,e,false,()=>false);
      else{ED.dmod={ctrl:e.ctrlKey||e.metaKey,alt:e.altKey};try{took=edDrawDown(x,y);}finally{ED.dmod=null;}}}
    else if(ED.tool==='resize')took=edShiftPick(x,y,e,false,(a,b,ev)=>edGrabDown(a,b,ev)||edResizeDown(a,b,ev));
    else if(ED.tool==='texture')took=edPaintDown(x,y,e);
    else if(ED.tool==='move')took=edMoveDown(x,y,e);
    else if(ED.tool==='clip'){edClipCtrl=e.ctrlKey||e.metaKey;took=e.altKey||(edClipCtrl&&edClipSliceKeys(edClipMods(e),edHit(x,y)))?edClipAltDown(x,y,e):(ED.clip&&ED.clip.pts.length)?edClipDown(x,y):edShiftPick(x,y,e,false,(a,b)=>edClipDown(a,b));}
    else if(ED.tool==='terrain'){
      // Shift only selects (terrain blocks, or a brush to join them to). Drawing a new block is the exception: there it
      // raises the block while dragging. Ctrl takes the whole cell
      if(ED.terr==='new')took=edTerrNewDown(x,y,e);
      else if(e.shiftKey)took=edTerrPick(x,y);
      else took=ED.terr==='fill'?edTerrFillDown(x,y):ED.terr==='paint'?edPaintDown(x,y,e,true):edTerrDown(x,y,e);}
  }catch(err){flash(err.message);EDDRAG=null;edShow();took=true;}
  if(took){e.stopPropagation();e.preventDefault();
    const a=document.activeElement;if(a&&a!==document.body&&/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(a.tagName))a.blur();}},true);
window.addEventListener('mousemove',e=>{
  if(ED.carry||!EON()||ED.tool==='select'||!MAP)return;
  const[x,y]=edXY(e);
  if(EDDRAG){e.stopPropagation();
    // the shape's settings can be changed before the last click: its height waits meanwhile
    if(EDDRAG.kind==='draw'&&EDDRAG.phase==='height'&&e.target&&e.target.closest&&e.target.closest('#side'))return;
    // a traced outline needs every movement, not only the last one of each frame
    if(EDDRAG.free&&EDDRAG.phase==='outline'){try{EDDRAG.move(x,y,e);}catch(err){flash(err.message);}return;}
    if(!EDDRAG.raf)EDDRAG.raf=requestAnimationFrame(()=>{const d=EDDRAG;if(!d)return;d.raf=0;try{d.move(x,y,e);}catch(err){flash(err.message);}});return;}
  // terrain: what a press here would change, outlined
  ED.thov=e.target===glcv?[x,y]:null;
  if(ED.tool==='terrain'&&ED.terr!=='new'&&ED.terr!=='paint'&&e.target===glcv){const now=performance.now();if(now-_edHovT<60)return;_edHovT=now;
    edTerrModeHover(x,y,e);return;}
  if(ED.tool==='terrain'&&ED.terr==='new'&&e.target===glcv){const now=performance.now();if(now-_edHovT<60)return;_edHovT=now;
    // the 512-unit cell a drag would start in, on the lattice of the terrain nearest
    const h=edHit(x,y);if(!h||!h.point){if(ED.prev)edShow();return;}
    const cells=terrCells(),lat=edTerrLatAt(h.point,cells)||[0,0],cx=lat[0]+Math.floor((h.point[0]-lat[0])/512)*512,cy=lat[1]+Math.floor((h.point[1]-lat[1])/512)*512,z=h.point[2]+1;
    const tk=terrTaken(cells,cx,cy);
    const q=[[cx,cy,z],[cx+512,cy,z],[cx+512,cy+512,z],[cx,cy+512,z]],L=[],col=tk?[1,0.85,0.2,1]:C_HOT();
    for(let m=0;m<4;m++)segPush(L,q[m],q[(m+1)%4],col);for(let k=1;k<8;k++){segPush(L,[cx+k*64,cy,z],[cx+k*64,cy+512,z],[col[0],col[1],col[2],0.35]);segPush(L,[cx,cy+k*64,z],[cx+512,cy+k*64,z],[col[0],col[1],col[2],0.35]);}
    edShow(L,null);return;}},true);
// the red outlines taken out for a terrain preview go back once the mouse leaves the view or
// another tool is picked
window.addEventListener('mousemove',e=>{
  if(_edThOn&&!EDDRAG&&(!EON()||ED.tool!=='terrain'||ED.terr==='new'||ED.terr==='paint'||e.target!==glcv)){edTerrOutlinesOff();edShow();}},true);
// pressing or letting go of Shift, Ctrl or Alt changes what is outlined without the mouse moving
for(const ev of['keydown','keyup'])window.addEventListener(ev,e=>{
  if(['Shift','Control','Meta','Alt'].indexOf(e.key)<0||!EON()||!MAP||ED.tool!=='terrain'||EDDRAG||!ED.thov||ED.terr==='new'||ED.terr==='paint')return;
  if(e.key==='Alt')e.preventDefault();      // Alt alone would move the keyboard to the window's menu
  edTerrModeHover(ED.thov[0],ED.thov[1],e);},true);
window.addEventListener('mouseup',e=>{
  if(!EDDRAG||e.button!==0)return;e.stopPropagation();
  const d=EDDRAG;if(d.raf){cancelAnimationFrame(d.raf);d.raf=0;}
  const[x,y]=edXY(e);
  try{if(d.up)d.up(x,y,e);}catch(err){flash(err.message);EDDRAG=null;edShow();}},true);
window.addEventListener('keydown',e=>{
  if(!EON()||ED.tool==='select'||!MAP)return;
  const tg=e.target&&e.target.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT')return;
  if(EDDRAG&&EDDRAG.free&&EDDRAG.phase==='outline'){
    // Alt alone would move the keyboard to the window's menu (its release too, below)
    if(e.key==='Alt')e.preventDefault();
    const mod=['Shift','Control','Meta','Alt'].indexOf(e.key)>=0;
    if(e.key==='Enter'||e.key==='Backspace'||e.key==='Delete'||(mod&&EDDRAG.press)){
      e.stopImmediatePropagation();e.preventDefault();
      if(e.key==='Enter')EDDRAG.close();else if(!mod)EDDRAG.back();else if(!e.repeat)EDDRAG.corner();
      return;}}
  if(e.key==='Escape'&&(EDDRAG||(ED.clip&&ED.clip.pts.length))){e.stopPropagation();e.preventDefault();if(EDDRAG&&EDDRAG.cancel)EDDRAG.cancel();EDDRAG=null;if(ED.clip){ED.clip={pts:[],flip:false};edClipPrev(true);}else edShow();edPanel();return;}
  if(e.key==='Tab'&&EDDRAG&&EDDRAG.kind==='draw'&&edTurns()){e.stopPropagation();e.preventDefault();
    ED.drot=((ED.drot||0)+(e.shiftKey?3:1))%4;edDrawPrev();return;}
  if(ED.tool==='clip'&&ED.clip&&ED.clip.pts.length>=2){
    if(e.key==='Enter'){e.stopPropagation();e.preventDefault();edRun(()=>edClipDo(e.shiftKey))();return;}
    if(e.key==='Tab'){e.stopPropagation();e.preventDefault();ED.clip.flip=!ED.clip.flip;edClipPrev();return;}}},true);

window.addEventListener('keyup',e=>{
  if(e.key==='Alt'&&EON()&&EDDRAG&&EDDRAG.free&&EDDRAG.phase==='outline')e.preventDefault();},true);

// ---- Draw: an outline on a surface, then a height --------------------------------------------
// the plane the outline is drawn on, for the page's grid (drawGrid) to lie on while drawing
window.__edDrawPlane=()=>EDDRAG&&EDDRAG.kind==='draw'&&!EDDRAG.slope?{ax:EDDRAG.ax,c:EDDRAG.c}:null;
// Radial draw: the shapes that rise toward where the drag ends (ramps, stairs, roofs, walls...) need a
// corner to start from; the rest can start from their middle
function edRadialOk(){return !ED_TURNS[ED.shape]&&ED.shape!=='freehand';}
// Cubical draw: the outline is kept square and the height the same as its sides, all from the one
// drag. Not for an outline drawn corner by corner, nor the terrain grid, which has no height
function edCubeOk(){return ED.shape!=='freehand'&&ED.shape!=='tgrid';}
const ED_CUBE_CLICK=4;        // pixels: a drag shorter than this is a click that shook, and makes nothing
const ED_CUBE_TURN=1.25;      // how much farther the drag must go one way than the other to turn a shape
// what a drag starts with for it
const edCubeStart=()=>ED.cube&&edCubeOk()?{cube:true,way:0,sg:[1,1]}:{cube:false};
// how far the outline goes from the point pressed when the mouse is du, dw from it. A square has
// no longer side for a ramp or stairs to rise along, so the way dragged the farthest is it, and
// it takes a clear lead to change: a drag along the diagonal would turn the shape back and forth
function edCubeSpan(d,du,dw){
  const m=[du,dw],r=Math.max(Math.abs(du),Math.abs(dw)),o=1-d.way;
  for(const k of[0,1])if(m[k])d.sg[k]=Math.sign(m[k]);
  if(Math.abs(m[o])>Math.abs(m[d.way])*ED_CUBE_TURN)d.way=o;
  d.depth=(d.radial?2:1)*r*(d.s||1);
  return[d.sg[0]*r,d.sg[1]*r];}
function edDrawDown(x,y){
  if(EDDRAG&&EDDRAG.phase==='height'){edDrawMake();return true;}
  const h=edHit(x,y),fixed={xy:2,xz:1,yz:0}[ED.dplane||'any'];let ax=2,n=[0,0,1],c,P=null,pl=null;
  if(h&&h.point){P=h.point;const q=edPrimOfHit(h);if(q&&q.kind===0)pl=SC.facePlane[h.face]||null;}
  // Draw any axis on a slope: the outline lies on the slope, the brush stands square on it
  const dm=ED.dmod&&(ED.dmod.ctrl||ED.dmod.alt)?ED.dmod:null;
  if(fixed==null&&P&&pl&&(dm||Math.max(Math.abs(pl[0]),Math.abs(pl[1]),Math.abs(pl[2]))<0.999))return edDrawSlope(x,y,P,pl,dm);
  if(fixed!=null){ax=fixed;
    if(P)c=Math.round(P[ax]);
    else if(ax===2)c=ED.lastZ!=null?ED.lastZ:snapV(cam.pos[2]-128);
    else c=snapV(cam.pos[ax]+camAxes().f[ax]*256);
    // the depth goes out of the surface clicked, else toward the camera
    const sg=pl&&Math.abs(pl[ax])>0.1?Math.sign(pl[ax]):(Math.sign(cam.pos[ax]-c)||1);n=vscale(AXV(ax),sg);}
  else if(P){if(pl){ax=[0,1,2].reduce((a,k)=>Math.abs(pl[k])>Math.abs(pl[a])?k:a,0);n=AXV(ax);if(pl[ax]<0)n=vscale(n,-1);}
    c=Math.round(P[ax]);}
  else c=ED.lastZ!=null?ED.lastZ:snapV(cam.pos[2]-128);
  const s=n[ax]<0?-1:1,pn=AXV(ax);
  const at=(px,py)=>{const q=rayPlane(px,py,pn,c);if(!q)return null;const o=q.slice();for(let k=0;k<3;k++)if(k!==ax)o[k]=snapV(o[k]);o[ax]=c;return o;};
  const a=at(x,y);if(!a)return false;
  if(ED.shape==='freehand'){ED.lastZ=ax===2?c:ED.lastZ;const u=(ax+1)%3,w=(ax+2)%3;
    return edFreeStart({ax:ax,c:c,s:s},(px,py)=>{const q=rayPlane(px,py,pn,c);return q?[q[u],q[w]]:null;},
      p=>{const q=[0,0,0];q[ax]=c;q[u]=p[0];q[w]=p[1];return q;},AXV(ax),Math.max(8,snapG())*s,x,y);}
  const d={kind:'draw',phase:'rect',ax:ax,c:c,s:s,a:a,b:a.slice(),depth:0,radial:ED.radial&&edRadialOk(),...edCubeStart()};
  const cen=a.slice(),uu=(ax+1)%3,ww=(ax+2)%3;
  d.move=(mx,my)=>{
    if(d.phase==='rect'){const b=at(mx,my);
      if(b&&d.cube){const q=edCubeSpan(d,b[uu]-cen[uu],b[ww]-cen[ww]);b[uu]=cen[uu]+q[0];b[ww]=cen[ww]+q[1];}
      if(b&&d.radial){const r=Math.max(Math.abs(b[uu]-cen[uu]),Math.abs(b[ww]-cen[ww]));
        d.a=cen.slice();d.b=cen.slice();d.a[uu]-=r;d.a[ww]-=r;d.b[uu]+=r;d.b[ww]+=r;}
      else if(b)d.b=b;}
    else{const t=rayLineT(mx,my,d.mid,AXV(ax));let v=snapV(t);if(!v)v=snapG()*s;d.depth=v;}
    edDrawPrev();};
  d.up=(mx,my)=>{
    if(d.phase!=='rect')return;
    // a cubical draw is made right here, so it takes in the last of the drag
    if(d.cube){if(Math.hypot(mx-x,my-y)<ED_CUBE_CLICK)d.a=d.b;else d.move(mx,my);}
    const u=(ax+1)%3,w=(ax+2)%3;
    if(Math.abs(d.b[u]-d.a[u])<snapG()||Math.abs(d.b[w]-d.a[w])<snapG()){EDDRAG=null;edShow();flash('Drag out an outline at least '+(GRID.on?'one grid square ('+snapG()+')':'1 unit')+' each way');return;}
    d.phase='height';if(!d.cube)d.depth=Math.max(8,snapG())*s;d.mid=[0,1,2].map(k=>(d.a[k]+d.b[k])/2);
    if(d.cube){edDrawMake();return;}
    $('edToolHelp')&&($('edToolHelp').innerHTML=helpLinesHtml(edHelp()));edDrawPrev();};
  EDDRAG=d;ED.lastZ=ax===2?c:ED.lastZ;edDrawPrev();return true;}
// a sloped face: the outline in the face's own frame (u along the slope's level line, w up it,
// n out of it), from the point clicked, on the grid in that frame; the depth along n
const edSlopeW=(S,l)=>[0,1,2].map(k=>Math.round((S.O[k]+S.u[k]*l[0]+S.w[k]*l[1]+S.n[k]*l[2])*1000)/1000);
// With Ctrl and / or Alt held, the first plane turns off the face (Draw any axis), through the
// point clicked:
//   none      parallel to the face
//   Ctrl      square to it, standing up it (along the face's up-slope line)
//   Alt       square to it, along its level line
//   Ctrl+Alt  flat, level with the world
function edDrawSlope(x,y,P,pl,dm){
  let n=vnorm(pl.slice(0,3)),u=vnorm(vcross([0,0,1],n))||[1,0,0],w=vcross(n,u);const O=P.map(v=>Math.round(v*1000)/1000);
  let mode='';
  if(dm){const n0=n,u0=u,w0=w;
    if(dm.ctrl&&dm.alt){mode='flat';n=[0,0,1];u=u0;w=vcross(n,u);}
    else if(dm.ctrl){mode='up';n=u0;u=w0;w=n0;}
    else{mode='along';n=w0;u=n0;w=u0;}
    // the depth goes toward the camera, so the brush grows out into the view
    if(vdot(n,vsub(cam.pos,O))<0){n=vscale(n,-1);w=vscale(w,-1);}}
  const dn=vdot(n,O);
  const S={O:O,u:u,w:w,n:n,mode:mode};
  const loc=(px,py)=>{const q=rayPlane(px,py,n,dn);if(!q)return null;const r=vsub(q,O);return[snapV(vdot(r,u)),snapV(vdot(r,w))];};
  if(ED.shape==='freehand')return edFreeStart({slope:S},(px,py)=>{const q=rayPlane(px,py,n,dn);if(!q)return null;const r=vsub(q,O);return[vdot(r,u),vdot(r,w)];},
    p=>edSlopeW(S,[p[0],p[1],0]),n,Math.max(8,snapG()),x,y);
  const d={kind:'draw',phase:'rect',slope:S,a:[0,0],b:[0,0],depth:0,radial:ED.radial&&edRadialOk(),...edCubeStart()};
  d.move=(mx,my)=>{
    if(d.phase==='rect'){let b=loc(mx,my);
      if(b&&d.cube)b=edCubeSpan(d,b[0],b[1]);
      if(b&&d.radial){const r=Math.max(Math.abs(b[0]),Math.abs(b[1]));d.a=[-r,-r];d.b=[r,r];}
      else if(b)d.b=b;}
    else{const t=rayLineT(mx,my,d.mid,n);let v=snapV(t);if(!v)v=snapG();d.depth=v;}
    edDrawPrev();};
  d.up=(mx,my)=>{
    if(d.phase!=='rect')return;
    // a cubical draw is made right here, so it takes in the last of the drag
    if(d.cube){if(Math.hypot(mx-x,my-y)<ED_CUBE_CLICK)d.a=d.b;else d.move(mx,my);}
    if(Math.abs(d.b[0]-d.a[0])<snapG()||Math.abs(d.b[1]-d.a[1])<snapG()){EDDRAG=null;edShow();flash('Drag out an outline at least '+(GRID.on?'one grid square ('+snapG()+')':'1 unit')+' each way');return;}
    d.phase='height';if(!d.cube)d.depth=Math.max(8,snapG());d.mid=edSlopeW(S,[(d.a[0]+d.b[0])/2,(d.a[1]+d.b[1])/2,0]);
    if(d.cube){edDrawMake();return;}
    $('edToolHelp')&&($('edToolHelp').innerHTML=helpLinesHtml(edHelp()));edDrawPrev();};
  EDDRAG=d;edDrawPrev();return true;}
// ---- Draw: a freehand outline --------------------------------------------------------------
// Corners are placed by clicking, or by holding the button and tracing: a corner is made where
// the traced line stops being straight (and where Shift, Ctrl or Alt is tapped). Closing the
// outline goes on to the depth, as for the other shapes. Points are [u, w] on the drawing plane.
const FH_TURN=9;      // how far (screen pixels) a traced line may stray before it gets a corner
const FH_NEAR=12;     // a click this close to the first corner closes the outline
const edFhCross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
const edFhSame=(a,b)=>Math.abs(a[0]-b[0])<1e-6&&Math.abs(a[1]-b[1])<1e-6;
// do the lines a-b and c-d cross or touch?
function edFhMeet(a,b,c,d){
  const d1=edFhCross(c,d,a),d2=edFhCross(c,d,b),d3=edFhCross(a,b,c),d4=edFhCross(a,b,d);
  if(d1*d2<0&&d3*d4<0)return true;
  const on=(p,q,r)=>Math.min(p[0],q[0])-1e-6<=r[0]&&r[0]<=Math.max(p[0],q[0])+1e-6&&Math.min(p[1],q[1])-1e-6<=r[1]&&r[1]<=Math.max(p[1],q[1])+1e-6;
  return(!d1&&on(c,d,a))||(!d2&&on(c,d,b))||(!d3&&on(a,b,c))||(!d4&&on(a,b,d));}
// would the edge from the last corner to q run into an earlier edge? (`closing`: q is the first corner)
function edFhBlocked(P,q,closing){
  const n=P.length,last=P[n-1];
  for(let i=closing?1:0;i<n-2;i++)if(edFhMeet(last,q,P[i],P[i+1]))return true;
  // doubling straight back over the edge just drawn
  return n>1&&!edFhCross(P[n-2],last,q)&&(q[0]-last[0])*(P[n-2][0]-last[0])+(q[1]-last[1])*(P[n-2][1]-last[1])>0;}
// the outline without doubled corners or corners in the middle of a straight side
function edFhClean(P){
  const Q=P.filter((p,i)=>!edFhSame(p,P[(i+1)%P.length]));
  for(let i=0;Q.length>2&&i<Q.length;){const n=Q.length;
    if(Math.abs(edFhCross(Q[(i+n-1)%n],Q[i],Q[(i+1)%n]))<1e-6){Q.splice(i,1);i=0;}else i++;}
  return Q;}
const edFhArea=P=>P.reduce((a,p,i)=>{const q=P[(i+1)%P.length];return a+p[0]*q[1]-q[0]*p[1];},0)/2;
// does any side of the closed outline run into another?
function edFhSimple(P){
  const n=P.length;
  for(let i=0;i<n;i++)for(let j=i+2;j<n;j++)if(!(i===0&&j===n-1)&&edFhMeet(P[i],P[i+1],P[j],P[(j+1)%n]))return false;
  return true;}
// a traced outline's wobble taken out: corners the tracing made that barely stand off the line
// between their neighbours (within one grid step). One bending inward goes more readily, as it
// would split the brush.
// Corners placed by hand are always kept.
function edFhSteady(P,step){
  const Q=P.slice();
  while(Q.length>3){
    const way=Math.sign(edFhArea(Q))||1,n=Q.length;let best=-1,low=Infinity;
    for(let i=0;i<n;i++){if(!Q[i].auto)continue;
      const a=Q[(i+n-1)%n],c=Q[(i+1)%n],len=Math.hypot(c[0]-a[0],c[1]-a[1]);if(!len)continue;
      const off=edFhCross(a,Q[i],c)/len,deep=Math.abs(off);
      // outward, it must also be shallow beside the side it stands on (a traced circle stays round)
      if(deep<=step+1e-6&&(off*way<0||deep<=len*0.12)&&deep<low&&edFhSimple(Q.filter((_,k)=>k!==i))){low=deep;best=i;}}
    if(best<0)break;
    Q.splice(best,1);}
  return Q;}
// a brush can only be convex: the outline (not crossing itself) cut into convex pieces. How few
// come out depends on the corner the cutting starts at, so each is tried and the fewest kept.
function edFhParts(P){
  const V=edFhArea(P)<0?P.slice().reverse():P.slice();
  let best=null;
  for(let from=0;from<Math.min(V.length,48)&&(!best||best.length>1);from++){
    const got=edFhCutUp(V.slice(from).concat(V.slice(0,from)));
    if(!best||got.length<best.length)best=got;}
  return best;}
// triangles first (ears clipped off), then neighbours joined again wherever the two stay convex
function edFhCutUp(V){
  const left=V.map((_,i)=>i),parts=[];
  while(left.length>3){
    let cut=-1;
    for(let k=0;k<left.length&&cut<0;k++){const n=left.length,a=V[left[(k+n-1)%n]],b=V[left[k]],c=V[left[(k+1)%n]];
      if(edFhCross(a,b,c)<=1e-6)continue;
      if(left.some(i=>{const p=V[i];return p!==a&&p!==b&&p!==c&&edFhCross(a,b,p)>=-1e-6&&edFhCross(b,c,p)>=-1e-6&&edFhCross(c,a,p)>=-1e-6;}))continue;
      cut=k;}
    if(cut<0)throw new Error('that outline can\'t be split into brushes');
    const n=left.length;parts.push([left[(cut+n-1)%n],left[cut],left[(cut+1)%n]]);left.splice(cut,1);}
  parts.push(left.slice());
  const convex=L=>L.every((i,k)=>edFhCross(V[L[(k+L.length-1)%L.length]],V[i],V[L[(k+1)%L.length]])>=-1e-6);
  for(let again=true;again;){again=false;
    for(let i=0;i<parts.length&&!again;i++)for(let j=i+1;j<parts.length&&!again;j++){const A=parts[i],B=parts[j];
      for(let k=0;k<A.length;k++){const a=A[k],b=A[(k+1)%A.length],m=B.indexOf(b);
        if(m<0||B[(m+1)%B.length]!==a)continue;
        // round A from b back to a, then round the rest of B
        const L=[];for(let t=1;t<=A.length;t++)L.push(A[(k+t)%A.length]);
        for(let t=2;t<B.length;t++)L.push(B[(m+t)%B.length]);
        if(convex(L)){parts[i]=L;parts.splice(j,1);again=true;}
        break;}}}
  return parts.map(L=>edFhClean(L.map(i=>V[i])));}
// the brushes of the outline being drawn, from mn[ax] to mx[ax]
function edFreeFaces(mn,mx,ax,tex){
  const d=EDDRAG;if(!d||!d.free||d.pts.length<3)throw new Error('draw an outline first');
  const u=(ax+1)%3,w=(ax+2)%3,h0=mn[ax],h1=mx[ax];
  const at=(p,h)=>{const q=[0,0,0];q[ax]=h;q[u]=p[0];q[w]=p[1];return q;};
  const list=(d.parts||(d.parts=edFhParts(d.pts))).map(P=>{
    const cu=P.reduce((a,p)=>a+p[0],0)/P.length,cw=P.reduce((a,p)=>a+p[1],0)/P.length,inside=at([cu,cw],(h0+h1)/2);
    const F=P.map((p,i)=>{const q=P[(i+1)%P.length];return edFace3(at(p,h0),at(q,h0),at(q,h1),inside,tex);});
    F.push(edFace3(at(P[0],h0),at(P[1],h0),at(P[2],h0),inside,tex),edFace3(at(P[0],h1),at(P[1],h1),at(P[2],h1),inside,tex));
    return F.filter(Boolean);});
  return list.length===1?{faces:list[0]}:{brushes:list};}
function edFreeStart(base,raw,world,normal,depth0,x,y){
  const d=Object.assign({kind:'draw',free:true,phase:'outline',pts:[],a:null,b:null,depth:0,radial:false,
    cur:null,press:null,path:[],anchor:null,clicked:null},base);
  const snap=r=>r&&[snapV(r[0]),snapV(r[1])];
  const scr=r=>project(world(r));
  const nearFirst=(mx,my,p)=>{if(d.pts.length<3)return false;const q=scr(d.pts[0]);
    return edFhSame(p,d.pts[0])||(!!q&&Math.hypot(q[0]-mx,q[1]-my)<=FH_NEAR);};
  const add=p=>{
    const n=d.pts.length;if(n&&edFhSame(p,d.pts[n-1]))return false;
    if(n&&(d.pts.some(q=>edFhSame(q,p))||edFhBlocked(d.pts,p,false))){d.warn='No corner there: that side would cross the outline';return false;}
    d.pts.push(p);d.warn='';return true;};
  d.close=()=>{
    const P=edFhClean(edFhSteady(d.pts,GRID.on?snapG():ED_FH_WOBBLE));
    if(P.length<3){flash('A shape needs at least three corners that are not in one straight line');return false;}
    const n=d.pts.length;
    if(edFhBlocked(d.pts.slice(0,n),d.pts[0],true)||Math.abs(edFhArea(P))<1){flash('The closing side would cross the outline: add another corner first (Backspace takes one back)');return false;}
    d.pts=P;d.press=null;
    const lo=[Math.min(...P.map(p=>p[0])),Math.min(...P.map(p=>p[1]))],hi=[Math.max(...P.map(p=>p[0])),Math.max(...P.map(p=>p[1]))];
    if(d.slope){d.a=lo;d.b=hi;d.mid=edSlopeW(d.slope,[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,0]);}
    else{d.a=world(lo);d.b=world(hi);d.mid=world([(lo[0]+hi[0])/2,(lo[1]+hi[1])/2]);}
    d.phase='height';d.depth=depth0;
    $('edToolHelp')&&($('edToolHelp').innerHTML=helpLinesHtml(edHelp()));edDrawPrev();return true;};
  d.down=(mx,my)=>{
    const r=raw(mx,my),p=snap(r);if(!p)return;
    const now=performance.now(),c=d.clicked,twice=c&&now-c.t<400&&Math.hypot(c.x-mx,c.y-my)<6;
    d.clicked={x:mx,y:my,t:now};d.warn='';
    if(twice&&d.pts.length>=3){d.close();return;}
    if(nearFirst(mx,my,p)){d.close();return;}
    add(p);d.press={x:mx,y:my,moved:false};d.anchor=r;d.path=[];d.cur=r;edFreePrev(d,world,snap);};
  d.move=(mx,my,e)=>{
    if(d.phase==='height'){const t=rayLineT(mx,my,d.mid,normal);let v=snapV(t);if(!v)v=snapG()*(d.s||1);d.depth=v;edDrawPrev();return;}
    const r=raw(mx,my);if(!r)return;d.cur=r;
    if(d.press&&(!e||e.buttons&1)){
      if(Math.hypot(mx-d.press.x,my-d.press.y)>8)d.press.moved=true;
      d.path.push(r);
      // the traced points since the last corner, seen on screen (a straight line stays straight
      // there): the one straying furthest from the straight run to the mouse becomes a corner
      const A=scr(d.anchor);
      if(A){let far=0,at=-1;const vx=mx-A[0],vy=my-A[1],len=vx*vx+vy*vy;
        d.path.forEach((q,i)=>{const Q=scr(q);if(!Q)return;
          const t=len?Math.max(0,Math.min(1,((Q[0]-A[0])*vx+(Q[1]-A[1])*vy)/len)):0,off=Math.hypot(Q[0]-A[0]-vx*t,Q[1]-A[1]-vy*t);
          if(off>far){far=off;at=i;}});
        if(far>FH_TURN){const q=d.path[at],p=snap(q);if(add(p)){p.auto=true;d.anchor=q;d.path=d.path.slice(at+1);}}}}
    edFreePrev(d,world,snap);};
  d.up=(mx,my)=>{
    if(d.phase!=='outline'||!d.press)return;const moved=d.press.moved;d.press=null;
    if(!moved){edFreePrev(d,world,snap);return;}
    const p=snap(raw(mx,my));if(!p)return;
    if(nearFirst(mx,my,p)){d.close();return;}
    add(p);edFreePrev(d,world,snap);};
  // a corner where the mouse is now (a modifier tapped while tracing)
  d.corner=()=>{if(!d.press||!d.cur)return;if(add(snap(d.cur))){d.anchor=d.cur;d.path=[];}edFreePrev(d,world,snap);};
  d.back=()=>{d.pts.pop();d.press=null;d.path=[];d.warn='';
    if(!d.pts.length){EDDRAG=null;edShow();edPanel();return;}
    edFreePrev(d,world,snap);};
  EDDRAG=d;d.down(x,y);
  $('edToolHelp')&&($('edToolHelp').innerHTML=helpLinesHtml(edHelp()));return true;}
// the outline so far: its sides, the one to the mouse, a cross on each corner (bigger on the
// first once it can be clicked to close)
function edFreePrev(d,world,snap){
  const H=[],col=C_HOT(),dim=[col[0],col[1],col[2],0.5],P=d.pts,n=P.length;
  for(let i=0;i+1<n;i++)segPush(H,world(P[i]),world(P[i+1]),col);
  const m=d.cur&&snap(d.cur);
  if(n&&m&&!edFhSame(m,P[n-1]))segPush(H,world(P[n-1]),world(m),edFhBlocked(P,m,n>2&&edFhSame(m,P[0]))?[1,0.2,0.2,1]:col);
  if(n>2&&m)segPush(H,world(m),world(P[0]),dim);
  P.forEach((p,i)=>{const c=world(p),size=Math.max(1,Math.hypot(c[0]-cam.pos[0],c[1]-cam.pos[1],c[2]-cam.pos[2])*(i===0&&n>2?0.012:0.005));
    for(const e of[[size,0],[0,size]])segPush(H,world([p[0]-e[0],p[1]-e[1]]),world([p[0]+e[0],p[1]+e[1]]),i===0&&n>2?[0.2,1,0.4,1]:col);});
  edShow(H,null,true);
  flash(d.warn||'Freehand: '+n+' corner'+(n===1?'':'s')+(n>2?' - click the first (green) one or press Enter to close it':''));}
// a double-click closes an outline: it is not also the view's "focus what is selected"
window.addEventListener('dblclick',e=>{
  if(e.target===glcv&&EDDRAG&&EDDRAG.kind==='draw'){e.stopImmediatePropagation();e.preventDefault();}},true);
function edDrawBox(){
  const d=EDDRAG,mn=[0,0,0],mx=[0,0,0];
  if(d.slope)return{mn:[Math.min(d.a[0],d.b[0]),Math.min(d.a[1],d.b[1]),Math.min(0,d.depth)],mx:[Math.max(d.a[0],d.b[0]),Math.max(d.a[1],d.b[1]),Math.max(0,d.depth)]};
  for(let k=0;k<3;k++){if(k===d.ax){const o=d.c+d.depth;mn[k]=Math.min(d.c,o);mx[k]=Math.max(d.c,o);}else{mn[k]=Math.min(d.a[k],d.b[k]);mx[k]=Math.max(d.a[k],d.b[k]);}}
  return{mn:mn,mx:mx};}
// the shape being drawn: brush faces or a patch, turned into the slope's frame on a slope
function edDrawShape(){
  const d=EDDRAG,b=edDrawBox();
  if(!d.slope)return{f:edShapeFaces(b.mn,b.mx,d.ax,edDrawOpt()),b:b};
  const f=edShapeFaces(b.mn,b.mx,2,edDrawOpt()),S=d.slope;
  for(const L of f.faces?[f.faces]:f.brushes||[])for(const F of L)for(let i=0;i<9;i+=3){const q=edSlopeW(S,F.p.slice(i,i+3));F.p[i]=q[0];F.p[i+1]=q[1];F.p[i+2]=q[2];}
  for(const P of f.patches||(f.patch?[f.patch]:[]))for(let o=0;o<P.pts.length;o+=5){const q=edSlopeW(S,P.pts.slice(o,o+3));P.pts[o]=q[0];P.pts[o+1]=q[1];P.pts[o+2]=q[2];}
  return{f:f,b:b};}
function edDrawPrev(){
  const d=EDDRAG;if(!d||(d.free&&d.phase==='outline'))return;const H=[],col=C_HOT();
  // (a cubical draw shows the whole shape from the start, and letting go makes it)
  const flat=d.phase==='rect'&&!(d.cube&&d.depth),make=d.phase==='rect'?'let go to make it':'click to make it';
  if(d.slope){
    const S=d.slope,p=(a,b)=>edSlopeW(S,[a,b,0]),outline=()=>{for(const[a,b]of edOutline2D(d.a[0],d.b[0],d.a[1],d.b[1]))segPush(H,p(a[0],a[1]),p(b[0],b[1]),col);};
    if(flat){outline();
      flash(Math.abs(d.b[0]-d.a[0])+' x '+Math.abs(d.b[1]-d.a[1])+' on the slope');}
    else{let R=null,why='';try{R=edDrawShape();}catch(err){why=err.message;}const b=R?R.b:edDrawBox();
      if(R)try{edShapeEdges(H,R.f,col);}catch(_e){}else if(d.phase==='rect')outline();
      flash((b.mx[0]-b.mn[0])+' x '+(b.mx[1]-b.mn[1])+' x '+(b.mx[2]-b.mn[2])+' on the slope'+(why?'  - '+why:'  ('+make+(edTurns()?'; Tab turns it':'')+')'));}
    edShow(H,null,true);return;}
  const u=(d.ax+1)%3,w=(d.ax+2)%3,p=(cu,cw)=>{const q=d.a.slice();q[u]=cu;q[w]=cw;return q;};
  const outline=()=>{for(const[a,b]of edOutline2D(d.a[u],d.b[u],d.a[w],d.b[w]))segPush(H,p(a[0],a[1]),p(b[0],b[1]),col);};
  if(flat){outline();
    flash(Math.abs(d.b[u]-d.a[u])+' x '+Math.abs(d.b[w]-d.a[w]));}
  else{const b=edDrawBox();
    let why='';try{edShapeEdges(H,edShapeFaces(b.mn,b.mx,d.ax,edDrawOpt()),col);}catch(err){why=err.message;if(d.phase==='rect')outline();}
    flash((b.mx[0]-b.mn[0])+' x '+(b.mx[1]-b.mn[1])+' x '+(b.mx[2]-b.mn[2])+(why?'  - '+why:'  ('+make+(edTurns()?'; Tab turns it':'')+')'));}
  edShow(H,null,true);}
// the outlines of a shape being drawn: one brush, several, or a patch's control net
function edShapeEdges(H,f,col){if(f.faces)facesEdges(H,f.faces,col);else if(f.brushes)for(const L of f.brushes)facesEdges(H,L,col);else for(const P of f.patches||[f.patch])edNetEdges(H,P,col);}
// which way the shape being drawn points: up 1 when its depth goes up its axis (the outline
// is its base: a pyramid's point, a dome's top are at the far end), hi the side a wedge rises
// toward (the end of the drag, along the outline's longer side, or the way a cubical draw was
// dragged the farthest; stairs can be set to climb the shorter one)
function edDrawOpt(){
  const d=EDDRAG;if(!d)return{up:1};
  const up=(d.depth||0)<0?-1:1;
  let du,dw;if(d.slope){du=d.b[0]-d.a[0];dw=d.b[1]-d.a[1];}else{const u=(d.ax+1)%3,w=(d.ax+2)%3;du=d.b[u]-d.a[u];dw=d.b[w]-d.a[w];}
  let hi=(d.cube?d.way===0:Math.abs(du)>=Math.abs(dw))?{k:0,s:du<0?-1:1}:{k:1,s:dw<0?-1:1};
  if(ED.shape==='stairs'&&spv('rise')==='short'){const k=1-hi.k;hi={k:k,s:(k?dw:du)<0?-1:1};}
  for(let r=0;r<(ED.drot||0);r++)hi=hi.k===0?{k:1,s:hi.s}:{k:0,s:-hi.s};      // Tab: a quarter turn each
  return{up:up,hi:hi};}
// the outline the drag draws, in the plane (u, w): the shape seen from above its base
function edOutline2D(a0,a1,b0,b1){
  const u0=Math.min(a0,a1),u1=Math.max(a0,a1),w0=Math.min(b0,b1),w1=Math.max(b0,b1),out=[],cu=(u0+u1)/2,cw=(w0+w1)/2;
  const loop=V=>{for(let k=0;k<V.length;k++)out.push([V[k],V[(k+1)%V.length]]);};
  const ell=n=>{const V=[];for(let k=0;k<n;k++){const a=2*Math.PI*k/n;V.push([cu+(u1-u0)/2*Math.cos(a),cw+(w1-w0)/2*Math.sin(a)]);}return V;};
  const sh=ED.shape;
  if(ED_SIDED[sh]&&sh!=='porthole'){const V=edPolyUV(u0,u1,w0,w1,ED.sides);loop(V);
    if(sh==='pyramid'||sh==='spire'||sh==='bipyramid')for(const v of V)out.push([v,[cu,cw]]);}
  else if(sh==='cyl'||sh==='cone'||sh==='funnel'||sh==='sphere'||sh==='dome'||sh==='spiral'||sh==='torus'){const V=ell(32);loop(V);
    if(sh==='cone')for(let k=0;k<32;k+=4)out.push([V[k],[cu,cw]]);}
  else if(sh==='elbow'){const R=Math.min(u1-u0,w1-w0);let q=[u0+R,w0];
    for(let k=1;k<=8;k++){const a=k/8*Math.PI/2,v=[u0+R*Math.cos(a),w0+R*Math.sin(a)];out.push([q,v]);q=v;}
    out.push([[u0,w0],[u0+R,w0]]);out.push([[u0,w0],[u0,w0+R]]);}
  else loop([[u0,w0],[u1,w0],[u1,w1],[u0,w1]]);
  return out;}
// the n corners round the ellipse in the box (on whole units), as a prism's sides stand
function edPolyUV(u0,u1,w0,w1,n){
  const cu=(u0+u1)/2,cw=(w0+w1)/2,ru=(u1-u0)/2,rw=(w1-w0)/2,off=n===4?Math.PI/4:Math.PI/2+Math.PI/n,V=[];
  for(let k=0;k<n;k++){const a=off+2*Math.PI*k/n;V.push([Math.round(cu+ru*Math.cos(a)),Math.round(cw+rw*Math.sin(a))]);}
  return V;}
// a brush face through three points, turned so it faces away from a point inside the brush
function edFace3(A,B,C,inside,tex){
  const n=vcross(vsub(A,B),vsub(C,B));if(Math.hypot(n[0],n[1],n[2])<1e-6)return null;
  const P=vdot(n,vsub(B,inside))<0?[C,B,A]:[A,B,C];
  return{p:[].concat(P[0],P[1],P[2]),tex:tex,sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null};}
// the shape in the box: brush faces, or a patch for the curved ones
function edShapeFaces(mn,mx,ax,opt){
  opt=opt||{up:1};
  const tex=edTexOk(($('edTex')&&$('edTex').value||'').trim()||'common/caulk');
  // a tapered box or prism, or a pyramid with a pedestal or a flat top, is built as a hull in the frame
  const taper=(ED.shape==='box'||ED.shape==='prism')&&spv('top')<100,ped=ED.shape==='pyramid'&&(spv('base')>0||spv('top')>0),dome=ED.shape==='bsphere'&&spv('part')==='half';
  if(taper||ped||dome)return edShapeMore(mn,mx,ax,opt,tex);
  if(ED.shape==='freehand')return edFreeFaces(mn,mx,ax,tex);
  if(ED.shape==='box')return{faces:edBoxFaces(mn,mx,tex)};
  if(ED.shape==='prism')return{faces:edPrismFaces(mn,mx,ax,ED.sides,tex)};
  if(ED.shape==='pyramid')return{faces:edPyramidFaces(mn,mx,ax,ED.sides,opt.up,tex)};
  if(ED.shape==='wedge'&&!spv('low')&&!spv('flat'))return{faces:edWedgeFaces(mn,mx,ax,opt,tex)};
  if(ED.shape==='bsphere')return{faces:edSphereFaces(mn,mx,ax,ED.sides,tex,edBands(ED.sides))};
  if(['cyl','cone','sphere','dome','elbow'].indexOf(ED.shape)<0)return edShapeMore(mn,mx,ax,opt,tex);
  // the curved shapes are built standing on z, then turned so they stand on the face they were
  // drawn on (a cyclic swap of the axes keeps the patch facing outward)
  const u=(ax+1)%3,w=(ax+2)%3,lmn=[mn[u],mn[w],mn[ax]],sz=[mx[u]-mn[u],mx[w]-mn[w],mx[ax]-mn[ax]];
  const sh=ED.shape,P=sh==='cone'||(sh==='cyl'&&spv('top')!==100)?edPatchCone(lmn,sz,tex,spv('top')/100):sh==='elbow'?edPatchElbow(lmn,sz,tex):edPatchShape(sh==='sphere'||sh==='dome'?sh:'cyl',lmn,sz,tex);
  // drawn hanging (its depth down its axis): a cone's point, a dome's top the other way, the
  // rows' order turned round so it still faces out
  const caps=sh==='cyl'?spv('caps'):(sh==='cone'||sh==='dome')&&+spv('cap')?'bottom':'none';
  if(opt.up<0&&(sh==='cone'||sh==='dome'||(sh==='cyl'&&(spv('top')!==100||caps!=='none')))){const z0=lmn[2],z1=lmn[2]+sz[2],rows=[];
    for(let j=0;j<P.w;j++){const r=P.pts.slice(j*P.h*5,(j+1)*P.h*5);for(let o=0;o<r.length;o+=5)r[o+2]=z0+z1-r[o+2];rows.push(r);}
    P.pts=[].concat(...rows.reverse());edPatchTex(P,'natural',0.5);}
  if(ax!==2)for(let o=0;o<P.pts.length;o+=5){const x=P.pts[o],y=P.pts[o+1],z=P.pts[o+2];P.pts[o+u]=x;P.pts[o+w]=y;P.pts[o+ax]=z;}
  // discs over the open ends, facing the way the rest does
  const L=[P],inward=spv('face')==='in';
  if(caps!=='none'){const m=edPatchMid(P);
    for(const i of[caps!=='top'?0:-1,caps==='top'||caps==='both'?P.h-1:-1]){if(i<0)continue;
      const R=Array.from({length:P.w},(_,j)=>ptOf(P,j,i)),c=edPatchMid({pts:[].concat(...R.slice(0,-1).map(p=>[...p,0,0]))});
      L.push(edStrip(R,R.map(()=>c),tex,inward?c.map((v,k)=>2*v-m[k]):m));}}
  if(inward)edPatchOver(P);
  return L.length>1?{patches:L}:{patch:P};}
// turns a patch to face the other way
function edPatchOver(P){
  const q=P.pts.slice();
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++)for(let k=0;k<5;k++)P.pts[(j*P.h+i)*5+k]=q[(j*P.h+(P.h-1-i))*5+k];
  return edPatchTex(P,'natural',0.5);}
// a pyramid (a cone with n sides): its base the outline drawn, its point over the middle at
// the far end of its depth
function edPyramidFaces(mn,mx,ax,n,up,tex){
  const u=(ax+1)%3,w=(ax+2)%3,h0=up>0?mn[ax]:mx[ax],h1=up>0?mx[ax]:mn[ax];
  const V=edPolyUV(mn[u],mx[u],mn[w],mx[w],n),pt=(uv,h)=>{const q=[0,0,0];q[ax]=h;q[u]=uv[0];q[w]=uv[1];return q;};
  const c=[(mn[u]+mx[u])/2,(mn[w]+mx[w])/2],apex=pt(c,h1),inside=pt(c,(h0*3+h1)/4);
  const box=edBoxFaces(mn,mx,tex),out=[up>0?box[ax*2]:box[ax*2+1]];
  for(let k=0;k<n;k++){const A=V[k],B=V[(k+1)%n];if(A[0]===B[0]&&A[1]===B[1])continue;
    const F=edFace3(pt(A,h0),pt(B,h0),apex,inside,tex);if(F)out.push(F);}
  return out;}
// a wedge (a ramp): a box whose top slopes from the base at one end up to the full height at
// the other (opt.hi: along the outline's u or w, rising toward its - or + end)
function edWedgeFaces(mn,mx,ax,opt,tex){
  const u=(ax+1)%3,w=(ax+2)%3,up=opt.up,h0=up>0?mn[ax]:mx[ax],h1=up>0?mx[ax]:mn[ax];
  const L=opt.hi&&opt.hi.k===1?w:u,K=L===u?w:u,s=opt.hi?opt.hi.s:1,lo=s>0?mn[L]:mx[L],hiE=s>0?mx[L]:mn[L];
  const box=edBoxFaces(mn,mx,tex),out=[up>0?box[ax*2]:box[ax*2+1],s>0?box[L*2+1]:box[L*2],box[K*2],box[K*2+1]];
  const pt=(l,k,h)=>{const q=[0,0,0];q[L]=l;q[K]=k;q[ax]=h;return q;};
  const inside=pt((lo+hiE*3)/4,(mn[K]+mx[K])/2,(h0*3+h1)/4);
  const F=edFace3(pt(lo,mn[K],h0),pt(lo,mx[K],h0),pt(hiE,mn[K],h1),inside,tex);if(F)out.push(F);
  return out;}
// a sphere of brush faces: n round, n/2 bands from pole to pole (each band's faces flat, the
// poles' ends triangles)
// how many rows of faces a sphere has: as set, or half as many as its sides (fewer when that
// would be too many faces for one brush)
function edBands(n){
  const b=spv('bands'),m=b!=null?Math.max(2,b|0):Math.max(2,Math.min(Math.round(n/2),Math.floor(ED_MAX_FACES/n)));
  spGot({bands:m});return m;}
function edSphereFaces(mn,mx,ax,n,tex,m){
  const u=(ax+1)%3,w=(ax+2)%3,c=[0,1,2].map(k=>(mn[k]+mx[k])/2),r=[0,1,2].map(k=>(mx[k]-mn[k])/2);
  const off=n===4?Math.PI/4:Math.PI/2+Math.PI/n,R3=v=>Math.round(v*1000)/1000;
  const P=(i,j)=>{const ph=-Math.PI/2+Math.PI*i/m,th=off+2*Math.PI*j/n,q=[0,0,0];
    q[u]=R3(c[u]+r[u]*Math.cos(ph)*Math.cos(th));q[w]=R3(c[w]+r[w]*Math.cos(ph)*Math.sin(th));q[ax]=R3(c[ax]+r[ax]*Math.sin(ph));return q;};
  const out=[];
  for(let i=0;i<m;i++)for(let j=0;j<n;j++){
    const A=P(i,j),B=P(i,j+1),C=P(i+1,j+1),D=P(i+1,j);
    const F=i===0?edFace3(A,C,D,c,tex):edFace3(A,B,C,c,tex);if(F)out.push(F);}
  return out;}
function edNetEdges(A,P,c){const at=(j,i)=>{const o=(j*P.h+i)*5;return[P.pts[o],P.pts[o+1],P.pts[o+2]];};
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++){if(j+1<P.w)segPush(A,at(j,i),at(j+1,i),c);if(i+1<P.h)segPush(A,at(j,i),at(j,i+1),c);}}
// an n-sided prism standing on axis ax, its sides round the ellipse in the box (corners on
// whole units), its ends the box's two faces on that axis
function edPrismFaces(mn,mx,ax,n,tex){
  const u=(ax+1)%3,w=(ax+2)%3,cu=(mn[u]+mx[u])/2,cw=(mn[w]+mx[w])/2;
  const V=edPolyUV(mn[u],mx[u],mn[w],mx[w],n);
  const box=edBoxFaces(mn,mx,tex),out=[box[ax*2],box[ax*2+1]];
  const pt=(uv,h)=>{const q=[0,0,0];q[ax]=h;q[u]=uv[0];q[w]=uv[1];return q;};
  for(let k=0;k<n;k++){const A=V[k],B=V[(k+1)%n];if(A[0]===B[0]&&A[1]===B[1])continue;
    let P=[pt(B,mn[ax]),pt(A,mn[ax]),pt(A,mx[ax])];
    const nn=vcross(vsub(P[0],P[1]),vsub(P[2],P[1])),mid=[(A[0]+B[0])/2-cu,(A[1]+B[1])/2-cw];
    if(nn[u]*mid[0]+nn[w]*mid[1]<0)P=[P[2],P[1],P[0]];
    out.push({p:[].concat(P[0],P[1],P[2]),tex:tex,sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null});}
  return out;}
// ---- more shapes: each built in its own frame, then placed --------------------------------
// The frame (edLoc): a runs along the outline's rising side (the longer side, toward where the
// drag ended; Tab turns it), b across it, h up from the base the outline lies on. A brush is
// the convex hull of its corners (facesFromCorners), so any set of corners makes a sound
// brush; corners are put on whole units. Shapes of more than one brush (stairs, arches, rings,
// walls) are a list of such brushes; curved ones are patches, turned to face the right way.
function edLoc(mn,mx,ax,opt){
  const u=(ax+1)%3,w=(ax+2)%3,up=opt.up||1,h0=up>0?mn[ax]:mx[ax];
  const L=opt.hi&&opt.hi.k===1?w:u,K=L===u?w:u,s=opt.hi?opt.hi.s:1;
  const P=(a,b,h)=>{const q=[0,0,0];q[L]=s>0?mn[L]+a:mx[L]-a;q[K]=mn[K]+b;q[ax]=h0+up*h;return q;};
  const V=(da,db,dh)=>vsub(P(da,db,dh),P(0,0,0));
  return{A:mx[L]-mn[L],B:mx[K]-mn[K],H:mx[ax]-mn[ax],P:P,V:V};}
// the frame turned over from side to side when the shape is set to climb the other way than it
// would as drawn (which way that is depends on which way the outline was dragged)
function edWay(F){
  const way=spv('way');if(way!=='l'&&way!=='r')return F;
  const left=vdot(vcross(F.V(1,0,0),F.V(0,1,0)),F.V(0,0,1))>0;if(left===(way==='l'))return F;
  const P=(a,b,h)=>F.P(a,F.B-b,h);
  return{A:F.A,B:F.B,H:F.H,P:P,V:(da,db,dh)=>vsub(P(da,db,dh),P(0,0,0))};}
// the underside of a step that isn't solid: one step down, or as thick as set
function edSlabLow(h0,h1){const t=spv('t');return t==null?h0:Math.max(0,h1-t);}
// common/clip ramps over the noses of curved steps: from each step's front edge to the next's,
// two wedges to a step, so each sloping top is flat. at(t, f): the point t of the way up, at the
// share f of the radius
function edStepClips(F,at,n,q,eh,solid){
  const L=[];
  for(let k=0;k+1<n;k++){const h0=eh(k+1),h1=eh(k+2),lo=solid?0:eh(k),o0=at(k/n,1),o1=at((k+1)/n,1),i0=at(k/n,q),i1=at((k+1)/n,q);
    const wedge=T=>edHullB(F,[].concat(T.map(([p,h])=>[p[0],p[1],h]),T.map(([p])=>[p[0],p[1],lo])),'common/clip');
    if(q>0)L.push(wedge([[o0,h0],[o1,h1],[i0,h0]]),wedge([[i0,h0],[o1,h1],[i1,h1]]));
    else L.push(wedge([[o0,h0],[o1,h1],[i0,Math.round((h0+h1)/2)]]));}
  return L;}
const edSameSpot=(F,a0,a1)=>{const p=F.P(a0,0,0),q=F.P(a1,0,0);return p.every((v,k)=>Math.round(v)===Math.round(q[k]));};
// the sides of a ring left out: the ones most toward where the drag ended (a), side by side
function edLeftOut(V,k){
  const n=V.length,c=[0,1].map(i=>V.reduce((s,p)=>s+p[i],0)/n),off=j=>{const q=V[(j+1)%n];return Math.abs(Math.atan2((V[j][1]+q[1])/2-c[1],(V[j][0]+q[0])/2-c[0]));};
  return new Set(V.map((_p,j)=>[off(j),j]).sort((a,b)=>a[0]-b[0]).slice(0,Math.max(0,Math.min(n-1,k))).map(x=>x[1]));}
function edTmplFace(tex){return{p:[0,0,0,0,0,0,0,0,0],tex:tex,sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null};}
// a brush through these corners (frame points [a, b, h]): their convex hull
function edHullB(F,pts,tex){
  const seen=new Set(),Q=[];
  for(const p of pts){const q=F.P(p[0],p[1],p[2]).map(v=>Math.round(v));const k=q.join(',');if(!seen.has(k)){seen.add(k);Q.push(q);}}
  if(Q.length<4)throw new Error('too small to make that shape: draw it bigger');
  try{return facesFromCorners(Q,[edTmplFace(tex)]);}
  catch(_e){throw new Error('a piece of it would be too thin: use fewer pieces or bigger ones, or draw it bigger');}}
// a box in the frame, and a prism standing on a polygon (b, a pairs) between two heights
const edBoxB=(F,a0,a1,b0,b1,h0,h1,tex)=>edHullB(F,[[a0,b0,h0],[a1,b0,h0],[a1,b1,h0],[a0,b1,h0],[a0,b0,h1],[a1,b0,h1],[a1,b1,h1],[a0,b1,h1]],tex);
const edPrismB=(F,poly,h0,h1,tex)=>edHullB(F,[].concat(poly.map(p=>[p[0],p[1],h0]),poly.map(p=>[p[0],p[1],h1])),tex);
// n corners round the ellipse in the frame's outline (as a prism's), around its middle
function edPolyAB(F,n){return edPolyUV(0,F.A,0,F.B,n);}
const edShrink=(poly,c,t)=>poly.map(p=>[c[0]+(p[0]-c[0])*t,c[1]+(p[1]-c[1])*t]);
// the settings each shape has (shown under the shape when it is picked): id, label, kind, the
// value at first, the choices or the range (and step), a tip, and when it counts (always, when
// left out). Kinds: n a number, a a number that may be left empty (it follows from the outline
// or from another setting), s a choice, c a check box
// box and prism: a flat top smaller than the base (a tapered column) and a straight pedestal under it
const TAPER_TOP=['top','flat top %','n',100,[0,100],'How big the top is, as a share of the base (100: straight sides; less: the sides slope in)'];
const TAPER_BASE=['base','vertical base %','n',0,[0,95],'How much of the height is a straight-sided pedestal before the sides slope in (needs a top under 100)'];
// settings several shapes share
const SP_WALL=['wall','wall','n',16,[1,4096],'How thick the wall is (units, measured at the corners). Setting it sets the opening too'];
const SP_OPEN=['open','opening radius','a',null,[1,8192],'How far the opening in the middle reaches from the centre (units, to its corners, across the shorter side). Bigger: a wider opening and a thinner wall. Empty: it follows from the wall'];
const SP_SKIP=['skip','sides left out','n',0,[0,31],'Leave this many sides out, for a curved wall or an entrance. The gap is toward where the drag ended (Tab turns it)'];
const SP_SOLID=['solid','to the floor','c',1,null,'Each step down to the floor; off: slabs'];
const SP_STEPT=['t','step thickness','a',null,[1,4096],'How thick each slab is (units). Empty: as thick as one step is high'];
const SP_STEPH=['sh','step height','a',null,[1,512],'How high each step is (units; players walk up 16 without a jump): it works out how many steps there are. Empty: it follows from the number of steps'];
const SP_WAY=['way','climbs','s','auto',[['auto','as drawn'],['l','to the left'],['r','to the right']],'Which way it curves as you go up it (as drawn: it depends on which way you dragged)'];
const SP_SWEEP=(def,max)=>['sweep','curve °','n',def,[15,max,15],'How far round it goes, in degrees (90: a quarter circle, 360: all the way round, more: another turn above the first)'];
const SP_COUNT=['count','openings','n',1,[1,32],'How many openings side by side, evenly spaced along the wall'];
const SP_POS=['pos','position %','n',50,[0,100],'Where the opening stands along the wall (50: in the middle, 0 and 100: at the ends)',()=>spv('count')<2];
const SP_FACE=['face','faces','s','out',[['out','outward'],['in','inward (seen from inside)']],'Which side the patch is drawn on'];
const SP_T2=['t2','second thickness','a',null,[1,4096],'How thick the other wall is (units). Empty: the same'];
const SP_ARCHUP=['rise','arch height %','n',100,[5,300],'How tall the arch is over the opening\'s sides (100: its full height; less: flatter; more: taller)'];
const SP_TUBE=['tw','tube width','a',null,[2,4096],'How thick the ring itself is (units, across the shorter side). Empty: it follows from the opening, or from the outline'];
const SP_CAPS=['caps','end caps','s','none',[['none','none'],['bottom','bottom'],['top','top'],['both','both']],'Which ends are closed'];
const ED_SP={
  box:[TAPER_TOP,TAPER_BASE],
  prism:[TAPER_TOP,TAPER_BASE],
  pyramid:[['base','vertical base %','n',0,[0,95],'How much of the height is a straight-sided pedestal under the slope (0: the slope starts at the base)'],['top','flat top %','n',0,[0,100],'How big the flat top is, as a share of the base (0: it comes to a point)']],
  frustum:[['base','vertical base %','n',0,[0,95],'How much of the height is a straight-sided pedestal under the slope'],['top','flat top %','n',50,[0,95],'How big the flat top is, as a share of the base (0: a point, a pyramid)']],
  bipyramid:[['mid','widest at %','n',50,[2,98],'How high its widest part is, as a share of the height'],['top','flat ends %','n',0,[0,95],'How big the flat ends are, as a share of the widest part (0: points)']],
  spike:[['top','top %','n',0,[0,95],'0: a point (a tetrahedron); more: a flat top, as the dragon\'s teeth anti-tank obstacles'],['base','vertical base %','n',0,[0,95],'How much of the height is a straight-sided pedestal under the slope']],
  bevel:[['cut','bevel','n',16,[1,4096],'How far each edge is cut back (units)'],['edges','edges','s','vert',[['vert','upright edges'],['top','upright and top edges'],['all','every edge']],'Which edges are cut at 45 degrees']],
  bsphere:[['part','part','s','all',[['all','whole sphere'],['half','half (a dome)']],'The whole sphere, or the half on the side away from the surface it is drawn on'],['bands','bands','a',null,[2,32],'How many rows of faces from bottom to top: more is rounder. Empty: it follows from the sides']],
  wedge:[['low','low end %','n',0,[0,95],'The low end\'s height, as a share of the full height (0: a thin edge; more: a truncated wedge)'],['flat','flat top %','n',0,[0,95],'How much of the top at the high end is flat (a ramp that ends in a landing)']],
  ramp3:[['top','top %','n',50,[0,100],'How big the flat top is; its back side stands straight up at the high end'],['low','low end %','n',0,[0,95],'How high its foot is, as a share of the full height (0: a thin edge)']],
  cornerout:[['top','top %','n',0,[0,95],'0: rises to a point at the high corner; more: to a flat square there'],['low','low end %','n',0,[0,95],'How high its foot is, as a share of the full height (as the ramps it joins)']],
  cornerin:[['flat','flat top %','n',0,[0,95],'How much of the top along the two high sides is flat (as the ramps it joins)'],['low','low end %','n',0,[0,95],'How high its foot is, as a share of the full height (as the ramps it joins)']],
  gable:[['ridge','ridge at %','n',50,[0,100],'Where the ridge stands across the roof (50: in the middle; 0 or 100: one slope only)'],['form','made of','s','solid',[['solid','one solid brush'],['slabs','two slabs (open under)']],'A solid block, or a slab for each slope with room under it'],
    ['wall','upright eave %','n',0,[0,90],'How much of the height is upright wall under the slopes',()=>spv('form')!=='slabs'],['t','thickness','n',8,[1,4096],'How thick the slabs are, straight up (units)',()=>spv('form')==='slabs'],['ends','gable walls','c',0,null,'Also the two three-cornered walls that close its ends, as thick as the slabs',()=>spv('form')==='slabs']],
  hip:[['ridge','ridge','s','auto',[['auto','slopes the same all round'],['0','none (a point)'],['25','25 % of the length'],['50','50 %'],['75','75 %']],'How long the ridge along the top is'],['wall','upright eave %','n',0,[0,90],'How much of the height is upright wall under the slopes']],
  gambrel:[['brk','break %','n',60,[5,95],'Where the steep lower slope turns into the shallow upper one, as a share of the height'],['in','inset %','n',15,[1,45],'How far in the break is, as a share of the width']],
  mansard:[['brk','break %','n',70,[5,95],'Where the steep lower slopes turn into the shallow upper ones, as a share of the height'],['in','inset %','n',12,[1,45],'How far in the break is, as a share of the size'],['top','top %','n',40,[0,90],'How big the flat top is']],
  stairs:[['rise','rises along','s','long',[['long','the longer side'],['short','the shorter side (wide stairs)']],'Which side of the outline the steps climb along, toward where the drag ended'],['steps','steps','a',null,[2,128],'How many steps. Empty: it follows from the step height'],
    ['sh','step height','n',16,[1,512],'How high each step is (units; players walk up 16 without a jump): it works out how many steps there are'],['land','landing %','n',0,[0,90],'How much of the length is a flat landing at the top'],
    ['clip','clip ramp','c',1,null,'Also a common/clip ramp over the step noses, so players walk up smoothly'],SP_SOLID,SP_STEPT.concat([()=>!+spv('solid')])],
  spiral:[['steps','steps','n',16,[3,128],'How many steps'],SP_STEPH,['turns','turns','n',1,[0.25,8,0.25],'How many times round'],SP_WAY,['inner','inner %','n',20,[0,90],'The hole in the middle, as a share of the radius'],['col','column','c',1,null,'A column up the middle, filling the hole',()=>spv('inner')>0],
    ['cols','column sides','n',12,[3,32],'How many sides the column has',()=>spv('inner')>0&&+spv('col')],['clip','clip ramp','c',0,null,'Also common/clip ramps over the step noses, so players walk up smoothly'],['solid','to the floor','c',0,null,'Each step down to the floor; off: slabs (always slabs when it goes round more than once)',()=>spv('turns')<=1],SP_STEPT.concat([()=>!+spv('solid')||spv('turns')>1])],
  arch:[['seg','arch brushes','n',8,[2,64],'How many brushes the curve over the opening is made of: more is rounder',()=>spv('form')!=='flat'],['form','arch','s','round',[['round','round'],['pointed','pointed'],['flat','flat (a lintel)']],'The arch\'s shape'],['open','opening %','n',60,[5,95],'How wide the opening is, as a share of the wall\'s length'],
    ['spring','sides %','n',50,[0,95],'How high the opening\'s sides are before the arch starts (lower when the arch wouldn\'t fit under the wall\'s top)'],SP_ARCHUP.concat([()=>spv('form')!=='flat']),['sill','sill %','n',0,[0,90],'How high the bottom of the opening is (0: a doorway to the floor)'],SP_COUNT,SP_POS],
  window:[['open','opening %','n',40,[5,95],'How wide the opening is, as a share of the wall\'s length'],['high','height %','n',40,[5,95],'How tall the opening is'],['sill','sill %','n',35,[0,90],'How high the bottom of the opening is (0: a door)'],SP_COUNT,SP_POS],
  ring:[SP_WALL,SP_OPEN,SP_SKIP],
  lwall:[['t','thickness','n',16,[1,4096],'How thick the walls are (units)'],SP_T2],
  twall:[['t','thickness','n',16,[1,4096],'How thick the walls are (units)'],SP_T2,['pos','meets at %','n',50,[0,100],'Where the second wall meets the first, along it (50: its middle)']],
  xwall:[['t','thickness','n',16,[1,4096],'How thick the walls are (units)'],SP_T2,['pos','crosses at %','n',50,[0,100],'Where the second wall crosses the first, along it (50: its middle)'],['pos2','and at %','n',50,[0,100],'Where the first wall crosses the second, along it (50: its middle)']],
  vault:[['face','faces','s','in',[['in','inward (a tunnel or vault ceiling)'],['out','outward (a barrel roof)']],'Which side the patch is drawn on'],['side','upright sides %','n',0,[0,90],'How much of the height is upright wall before the curve starts']],
  bevelp:[['form','curve','s','round',[['round','round edge (convex)'],['cove','cove (concave corner)']],'A rounded outside edge, or a curved fill in an inside corner']],
  trench:[['form','profile','s','u',[['u','U (rounded)'],['v','V']],'The channel\'s cross-section'],['floor','flat floor %','n',0,[0,90],'How wide its flat floor is, as a share of the width (0: none)']],
  tarp:[['hang','hangs','s','flat',[['flat','flat (sags)'],['up','upright (banner)']],'A tarp held by its corners, or a banner hanging upright'],['pinch','pinch %','n',0,[0,90],'How far the top edge is gathered in',()=>spv('hang')==='up'],['sag','sag %','n',30,[0,100],'How far the middle hangs down (upright: how deep the wave is)'],['pts','points','s','9',[['5','5 x 5'],['9','9 x 9'],['13','13 x 13']],'How many control points each way (more: a softer drape)'],['rip','ripple','n',0,[0,100],'Small waves across it, as a share of the height']],
  scurve:[['across','points across','s','3',[['3','3'],['5','5']],'Control points across the strip']],
  chamfer:[['cut','bevel','n',8,[1,4096],'How far the rims are cut back (units)'],['rims','rims','s','both',[['both','top and bottom'],['top','top only'],['bottom','bottom only']],'Which rims are cut']],
  capsule:[['dome','dome %','n',50,[5,100],'How tall each rounded end is, as a share of the most it can be'],['rings','roundness','n',3,[1,8],'How many rows of faces each rounded end has: more is rounder'],['ends','rounded ends','s','both',[['both','both'],['top','top only'],['bottom','bottom only']],'Which ends are rounded (the other one flat)']],
  twisted:[['turn','twist °','n',30,[-180,180],'How far the top is turned against the base (degrees)'],['top','top %','n',100,[5,400],'The top\'s size as a share of the base']],
  pipe:[SP_WALL,SP_OPEN,SP_CAPS,['capt','cap thickness','a',null,[1,4096],'How thick the end caps are (units). Empty: as thick as the wall (16 at most when the opening is set)',()=>spv('caps')!=='none'],SP_SKIP],
  btorus:[SP_TUBE,SP_OPEN,['tube','tube sides','s','6',[['4','4'],['6','6'],['8','8'],['12','12'],['16','16']],'How many sides the tube has round']],
  star:[['form','shape','s','star',[['star','star (points)'],['gear','gear (flat teeth)']],'Pointed star or flat-topped cog; the sides above are its points or teeth'],['inner','inner %','n',55,[10,95],'The middle prism\'s size as a share of the whole'],['hole','hole %','n',0,[0,95],'An opening through the middle, as a share of the middle prism (0: none)'],['tooth','tooth %','n',50,[10,90],'How much of each side a tooth stands on',()=>spv('form')==='gear']],
  curvramp:[SP_SWEEP(90,1440),SP_WAY,['seg','pieces','n',8,[2,128],'How many pieces along the curve, two brushes each: more is rounder'],['inner','inner %','n',50,[5,95],'The inner edge, as a share of the radius'],['solid','to the floor','c',1,null,'Solid down to the floor; off: a walkway of a set thickness (always a walkway when it goes round more than once)',()=>spv('sweep')<=360],
    ['t','thickness','n',8,[1,4096],'The walkway\'s thickness (units)',()=>!+spv('solid')||spv('sweep')>360]],
  sawtooth:[['count','teeth','n',4,[1,64],'How many wedges in the row'],['gap','gap %','n',0,[0,80],'Space after each wedge, as a share of its length'],['peak','peak %','n',100,[0,100],'Where each wedge is highest along its length (100: an upright end; 50: even on both sides)'],['low','base %','n',0,[0,90],'How much of the height is a solid base under the whole row']],
  curvstairs:[SP_SWEEP(90,1440),SP_WAY,['steps','steps','n',8,[2,128],'How many steps'],SP_STEPH,['inner','inner %','n',50,[5,95],'The inner edge, as a share of the radius'],['clip','clip ramp','c',0,null,'Also common/clip ramps over the step noses, so players walk up smoothly'],
    ['solid','to the floor','c',1,null,'Each step down to the floor; off: slabs (always slabs when it goes round more than once)',()=>spv('sweep')<=360],SP_STEPT.concat([()=>!+spv('solid')||spv('sweep')>360])],
  pyrstairs:[['steps','tiers','n',4,[2,32],'How many tiers'],['top','top %','n',30,[5,95],'The top tier\'s size as a share of the bottom one']],
  shed:[['t','thickness','n',8,[1,4096],'The roof slab\'s thickness (units)']],
  spire:[['eave','eave %','n',12,[0,60],'How much of the height the flared eave takes (0: no eave)'],['neck','shaft %','n',75,[10,100],'The width above the eave, as a share of the base',()=>spv('eave')>0],['top','top %','n',0,[0,95],'0: a point; more: a flat top']],
  dormer:[['wall','wall %','n',45,[0,90],'How much of the height is wall under the little gable']],
  sawroof:[['bays','bays','n',3,[1,32],'How many roof bays'],['peak','peak %','n',80,[0,100],'Where each ridge stands along its bay (100: an upright glazed side)'],['low','base %','n',0,[0,90],'How much of the height is a solid base under all the bays']],
  uwall:[['t','thickness','n',16,[1,4096],'How thick the two side walls are (units)'],['t2','back thickness','a',null,[1,4096],'How thick the back wall is (units). Empty: the same']],
  nroom:[SP_WALL,['open','inner radius','a',null,[1,8192],'How far the room reaches from its centre (units, to its corners, across the shorter side). Empty: it follows from the wall'],['floor','floor','c',1,null,'A floor inside the walls\' footprint'],['ceil','ceiling','c',0,null,'A ceiling on top'],
    ['ft','floor thickness','a',null,[1,4096],'How thick the floor and ceiling are (units). Empty: as thick as the wall (16 at most when the inner radius is set)',()=>+spv('floor')||+spv('ceil')],['door','doorway','c',1,null,'An opening in one wall, toward the drag\'s end (Tab turns it)'],
    ['doors','doorways','n',1,[1,16],'How many walls have a doorway, evenly round the room',()=>+spv('door')],['dw','door width %','n',100,[5,100],'How wide the doorway is, as a share of its wall (100: the whole wall is left out)',()=>+spv('door')],['dh','door height %','n',100,[5,100],'How tall the doorway is, as a share of the wall\'s height (under 100: wall over it)',()=>+spv('door')]],
  porthole:[['open','hole %','n',50,[5,95],'The hole\'s size as a share of the wall\'s length or height, whichever is less'],['rad','hole radius','a',null,[1,8192],'How far the hole reaches from its middle (units). Empty: it follows from the hole %'],['pos','position %','n',50,[1,99],'Where the hole\'s middle is along the wall (50: halfway)'],['up','height %','n',50,[1,99],'How high the hole\'s middle is in the wall (50: halfway)']],
  garch:[['seg','arch brushes','n',8,[2,64,2],'How many brushes the curve over the opening is made of (an even number): more is rounder'],['open','opening %','n',60,[5,95],'How wide the opening is, as a share of the wall\'s length'],['spring','sides %','n',40,[0,95],'How high the opening\'s sides are before the arch starts'],SP_ARCHUP,['sill','sill %','n',0,[0,90],'How high the bottom of the opening is (0: a doorway to the floor)'],SP_COUNT,SP_POS],
  pillar:[['base','base %','n',10,[0,40],'The base block\'s height, as a share of the whole (0: none)'],['cap','capital %','n',10,[0,40],'The top block\'s height (0: none)'],['shaft','shaft %','n',65,[10,95],'The shaft\'s width, as a share of the blocks\''],['round','shaft','s','8',[['4','square'],['6','6 sides'],['8','8 sides'],['12','12 sides'],['16','16 sides'],['24','24 sides'],['32','32 sides']],'The shaft\'s cross-section'],
    ['taper','shaft top %','n',100,[10,150],'How wide the shaft is at its top, as a share of its foot (100: straight)'],['blocks','blocks','s','square',[['square','square'],['round','as the shaft']],'The shape of the base and the capital']],
  ibeam:[['flange','flange','n',8,[1,4096],'How thick the top and bottom plates are (units)'],['web','web','n',8,[1,4096],'How thick the plate between them is (units)']],
  buttress:[['steps','steps','n',3,[1,16],'How many stages it steps back in'],['slope','slope %','n',50,[0,100],'How much of each stage\'s height its sloped cap takes'],['top','top depth %','a',null,[1,95],'How deep it still is at the top, as a share of its depth at the foot. Empty: one stage\'s share']],
  crenel:[['count','merlons','n',4,[2,64],'How many raised blocks'],['high','merlon %','n',30,[5,90],'The blocks\' height, as a share of the whole'],['gap','gap %','n',75,[10,400],'Each gap\'s length as a share of a block\'s']],
  cornice:[['form','profile','s','step',[['step','stepped'],['slope','bevelled']],'The strip\'s cross-section'],['steps','steps','n',3,[2,16],'How many steps',()=>spv('form')==='step'],['foot','baseboard','c',0,null,'Widest at the bottom (a baseboard) instead of at the top (a cornice)']],
  mound:[['top','top %','n',25,[0,95],'The flat top\'s size as a share of the base (0: it comes to a point)'],['rings','rings','n',3,[1,8],'How many slopes from base to top']],
  crater:[['hole','hole %','n',45,[5,90],'The floor of the hole, as a share of the whole'],['crest','crest %','n',72,[10,98],'Where the lip is highest, as a share of the radius'],['flat','lip %','n',0,[0,40],'A flat strip along the top of the lip, as a share of the radius']],
  tgrid:[['cols','points along','s','9',[['3','3'],['5','5'],['9','9'],['17','17'],['31','31']],'Control points along the longer side'],['rows','points across','s','9',[['3','3'],['5','5'],['9','9'],['17','17'],['31','31']],'Control points across']],
  cyl:[['top','top %','n',100,[1,400],'How wide the far end is, as a share of the end on the surface it is drawn on (100: straight)'],SP_CAPS,SP_FACE],
  cone:[['top','top %','n',0,[0,95],'How wide the open top is, as a share of the base (0: a point)'],['cap','base cap','c',0,null,'Close its base with a flat disc'],SP_FACE],
  sphere:[SP_FACE],
  dome:[['cap','base cap','c',0,null,'Close its open side with a flat disc'],SP_FACE],
  elbow:[['sweep','bend °','n',90,[15,180,15],'How far round the pipe bends, in degrees (90: a corner)'],['tw','pipe width','a',null,[2,4096],'How wide the pipe is (units). Empty: as wide as it is tall (narrower past 90 degrees when it wouldn\'t fit)'],SP_FACE],
  funnel:[['neck','neck %','n',40,[5,95],'The narrow end\'s width, as a share of the flared one'],['bell','flares from %','n',70,[5,95],'How far along the pipe stays narrow before it flares out'],['face','faces','s','out',[['out','outward'],['in','inward']],'Which side the patch is drawn on']],
  corner3:[['face','faces','s','out',[['out','outward (rounded corner)'],['in','inward (inside corner)']],'Which side the patch is drawn on']],
  endcap:[['form','fills','s','disc',[['disc','the half-round opening'],['back','the flat wall round it']],'The half disc itself, or what is left of the rectangle round it'],['face','faces','s','out',[['out','away from the tunnel'],['in','into the tunnel']],'Which side the patch is drawn on']],
  spiralpatch:[SP_SWEEP(180,1080),SP_WAY,['inner','inner %','n',50,[0,95],'The inner edge, as a share of the radius']],
  torus:[SP_TUBE,SP_OPEN,SP_FACE]};
// two settings for the same measure: the second counts while it has a number, and then the
// first shows what follows from it (and the other way round). Typing in one lets go of the other
const ED_PAIR={ring:['wall','open'],pipe:['wall','open'],nroom:['wall','open'],btorus:['tw','open'],torus:['tw','open'],porthole:['open','rad'],stairs:['sh','steps'],spiral:['steps','sh'],curvstairs:['steps','sh']};
const spNum=d=>d[2]==='n'||d[2]==='a';
const spOn=d=>!d[6]||!!d[6]();
function spv(id){const sh=ED.shape,d=(ED_SP[sh]||[]).find(x=>x[0]===id),v=(ED.sp||{})[sh+'.'+id];
  if(!d)return 0;
  if(!spNum(d))return v==null?d[3]:v;
  const t=v==null?'':String(v).trim(),n=+t;
  return t===''||!isFinite(n)?d[3]:Math.min(d[4][1],Math.max(d[4][0],n));}
// what the shape came out with, for the settings left empty (shown in them)
function spGot(o){ED.spGot=ED.spGot||{};ED.spGot[ED.shape]=Object.assign({},ED.spGot[ED.shape],o);}
// the wall of a round shape as a share of its radius, from its wall or its opening
function spWallShare(half){
  const o=spv('open'),t=o!=null?half-o:spv('wall');
  if(o!=null&&t<=0)throw new Error('the opening is as wide as the shape: make it smaller (or empty, to go by the wall)');
  if(t>=half)throw new Error('the wall is as thick as the shape: make it thinner or draw it bigger');
  spGot({wall:t,open:half-t});return t/half;}
// how thick the caps, floor or ceiling of a round shape are: as set, or as its wall (but a wall
// made thick by a small opening doesn't make them thick too)
function spFlat(id,wall){const t=spv(id);return t!=null?t:spv('open')!=null?Math.min(16,wall):wall;}
// a ring's tube (half its width, as a share of the outline's half) from its width or its opening
function spTubeShare(m,auto){
  const o=spv('open'),w=o!=null?m/2-o:spv('tw')!=null?spv('tw'):auto*m;
  if(o!=null&&w<=0)throw new Error('the opening is as wide as the ring: make it smaller');
  if(w>m/2)throw new Error('the tube is too thick for a ring this size: make it thinner or draw it bigger');
  spGot({tw:w,open:m/2-w});return w/m;}
// how many steps: from the number, or from how high each is
function spSteps(H,least){
  const sh=spv('sh'),st=spv('steps'),byH=ED.shape==='stairs'?st==null:sh!=null;
  const n=Math.max(least,Math.min(128,byH?Math.round(H/sh):st|0));
  spGot({steps:n,sh:H/n});return n;}
// ---- the settings row ---------------------------------------------------------------------
// the number a field shows: the one typed, or what the shape came out with
function edSpText(d){
  const sh=ED.shape,v=(ED.sp||{})[sh+'.'+d[0]],G=(ED.spGot||{})[sh]||{},P=ED_PAIR[sh];
  if(P&&P[0]===d[0]&&spv(P[1])!=null)return{v:G[d[0]]!=null?fmt(Math.round(G[d[0]]*100)/100):'',auto:true};
  if(v!=null&&String(v).trim()!==''&&isFinite(+v))return{v:String(spv(d[0])),auto:false};
  if(d[2]==='n')return{v:String(d[3]),auto:false};
  return{v:G[d[0]]!=null?fmt(Math.round(G[d[0]]*100)/100):'',auto:true};}
const ED_SIDE_COUNTS=[3,4,5,6,7,8,9,10,11,12,13,14,15,16,18,20,24,28,32];
function edShapeParamsHtml(){
  const L=ED_SP[ED.shape]||[];if(!L.length&&!ED_SIDED[ED.shape])return'';
  // each setting stays in one piece when the row wraps
  const one=(id,tip,on,s)=>'<span data-edspw="'+id+'" title="'+esc(tip)+'" style="display:'+(on?'inline-flex':'none')+';align-items:center;gap:3px">'+s+'</span>';
  const out=[];
  if(ED_SIDED[ED.shape])out.push(one('sides','How many sides it has round'+(/\(n brushes\)/.test((ED_SHAPES.find(x=>x[0]===ED.shape)||[])[1])?' (each is a brush of its own)':'')+'. More is rounder; it stays for the next shape',true,
    '<span class="co">sides</span>'+edSel('edSides',ED_SIDE_COUNTS.map(n=>[String(n),String(n)]),String(ED.sides))));
  for(const d of L){const[id,lab,kind,,ch,tip]=d,v=spv(id);
    if(kind==='c')out.push(one(id,tip,spOn(d),'<label style="display:inline-flex;align-items:center;gap:2px"><input type="checkbox" data-edsp="'+id+'"'+(+v?' checked':'')+'>'+esc(lab)+'</label>'));
    else if(kind==='s')out.push(one(id,tip,spOn(d),'<span class="co">'+esc(lab)+'</span><select data-edsp="'+id+'" style="padding:2px 4px;font-size:11px">'+ch.map(o=>'<option value="'+o[0]+'"'+(String(v)===o[0]?' selected':'')+'>'+esc(o[1])+'</option>').join('')+'</select>'));
    else{const T=edSpText(d);
      out.push(one(id,tip+'\n\n'+fmt(ch[0])+' to '+fmt(ch[1])+'. Up / Down (or the arrows beside it) make it bigger or smaller, with Shift by 10',spOn(d),'<span class="co">'+esc(lab)+'</span><input type="text" inputmode="decimal" autocomplete="off" data-edsp="'+id+'" value="'+esc(T.v)+'" placeholder="auto" style="width:44px;padding:1px 3px;font:inherit;font-size:11px'+(T.auto?';color:var(--dim)':'')+'">'+
        '<span style="display:inline-flex;flex-direction:column;line-height:8px;font-size:8px;cursor:pointer;user-select:none"><span class="co" data-edspin="'+id+' 1" style="font-size:8px;padding:0 2px">▲</span><span class="co" data-edspin="'+id+' -1" style="font-size:8px;padding:0 2px">▼</span></span>'));}}
  return edRow(out.join('')).replace('gap:4px','gap:4px 9px');}
// brings the row up to date without building it again (the field being typed in is left alone)
function edShapeParamsSync(){
  for(const d of ED_SP[ED.shape]||[]){const x=document.querySelector('[data-edsp="'+d[0]+'"]');if(!x)continue;
    const w=x.closest('[data-edspw]');if(w)w.style.display=spOn(d)?'inline-flex':'none';
    if(!spNum(d))continue;
    const T=edSpText(d);x.style.color=T.auto?'var(--dim)':'';
    if(x!==document.activeElement)x.value=T.v;}}
// a setting changed: v '' puts a number back to what it is at first
function edSpSet(id,v){
  const sh=ED.shape,d=(ED_SP[sh]||[]).find(x=>x[0]===id),P=ED_PAIR[sh];if(!d)return;
  ED.sp=ED.sp||{};
  if(spNum(d)&&String(v).trim()==='')delete ED.sp[sh+'.'+id];
  else{ED.sp[sh+'.'+id]=v;if(P&&P[0]===id)delete ED.sp[sh+'.'+P[1]];}
  // picking which side the stairs climb starts fresh: an earlier Tab turn would undo it
  if(sh==='stairs'&&id==='rise'){ED.drot=0;if(ED.lastMade&&ED.lastMade.shape===sh)ED.lastMade.drag.drot=0;}}
// what a change shows in: the shape being drawn, or the one just made
function edSpShow(now){
  if(EDDRAG&&EDDRAG.kind==='draw'){edDrawPrev();edShapeParamsSync();return;}
  edShapeParamsSync();edRemakeSoon(now);}
function edShapeParamsBind(el){
  const n=el.querySelector('#edSides');if(n)n.onchange=()=>{ED.sides=+n.value;edHelpSync();edSpShow(true);};
  const step=(id,by,x)=>{const d=ED_SP[ED.shape].find(q=>q[0]===id),was=parseFloat(x.value),from=isFinite(was)?was:d[3];
    if(from==null){flash('It is worked out from the outline: draw the shape first, or type a number');return;}
    const v=Math.min(d[4][1],Math.max(d[4][0],from+by*(d[4][2]||1)));
    x.value=fmt(v);edSpSet(id,x.value);edSpShow(false);};
  el.querySelectorAll('[data-edspin]').forEach(b=>{const[id,s]=b.getAttribute('data-edspin').split(' ');
    // (the press doesn't take the keyboard from the field)
    b.onmousedown=e=>e.preventDefault();
    b.onclick=e=>step(id,+s*(e.shiftKey?10:1),el.querySelector('[data-edsp="'+id+'"]'));});
  el.querySelectorAll('[data-edsp]').forEach(x=>{const id=x.getAttribute('data-edsp');
    if(x.type==='checkbox'||x.tagName==='SELECT'){x.onchange=()=>{edSpSet(id,x.type==='checkbox'?(x.checked?1:0):x.value);edSpShow(true);};return;}
    const d=(ED_SP[ED.shape]||[]).find(q=>q[0]===id);
    // an emptied field may be about to get a new number: only leaving it so puts it back
    x.oninput=()=>{const t=x.value.trim();if(t!==''&&!isFinite(+t))return;if(t===''&&d[2]==='n')return;edSpSet(id,t);edSpShow(false);};
    x.onchange=()=>{const t=x.value.trim();if(t!==''&&!isFinite(+t)){x.value=edSpText(d).v;return;}if(t===''){edSpSet(id,'');edSpShow(false);}};
    x.onblur=()=>edShapeParamsSync();
    x.onkeydown=e=>{if(e.key==='Enter')edRemakeFlush();
      else if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(id,(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:1),x);}};});}
// the shape in the frame: {faces} (one brush), {brushes} (several), {patch} or {patches}
function edShapeMore(mn,mx,ax,opt,tex){
  const F=edWay(edLoc(mn,mx,ax,opt)),A=F.A,B=F.B,H=F.H,sh=ED.shape,pct=id=>spv(id)/100,c=[A/2,B/2];
  const one=f=>({faces:f}),many=L=>({brushes:L});
  if(sh==='frustum'||sh==='spike'||sh==='pyramid'||sh==='prism'||sh==='box'){
    const n=sh==='spike'?3:ED.sides,rect=[[0,0],[A,0],[A,B],[0,B]],base=sh==='box'?rect:edPolyAB(F,n);
    // the base outline at the bottom (and at the pedestal's top), the shrunk outline at the top
    const ped=pct('base')*H,top=edShrink(base,c,pct('top')).map(p=>[p[0],p[1],H]),P=base.map(p=>[p[0],p[1],0]);
    if(ped>0)P.push(...base.map(p=>[p[0],p[1],ped]));
    return one(edHullB(F,[].concat(P,top),tex));}
  if(sh==='bipyramid'){const e=edPolyAB(F,ED.sides),t=pct('top'),ends=h=>t>0?edShrink(e,c,t).map(p=>[p[0],p[1],h]):[[c[0],c[1],h]];
    return one(edHullB(F,[].concat(e.map(p=>[p[0],p[1],H*pct('mid')]),ends(0),ends(H)),tex));}
  if(sh==='bevel'){const k=Math.min(spv('cut'),Math.floor(Math.min(A,B)/2)-1,spv('edges')==='vert'?Infinity:Math.floor(H/2)-1),ed=spv('edges'),P=[];
    if(k<1)throw new Error('too small for that bevel: draw it bigger or bevel less');
    // a corner whose three edges are cut: a point on each of its three faces, set in along the
    // other two axes; one whose upright edge alone is cut: a point each side of that edge
    for(const a of[0,A])for(const b of[0,B])for(const h of[0,H]){const da=a?-k:k,db=b?-k:k,dh=h?-k:k,cut3=ed==='all'||(ed==='top'&&h===H);
      if(cut3)P.push([a+da,b+db,h],[a+da,b,h+dh],[a,b+db,h+dh]);else P.push([a+da,b,h],[a,b+db,h]);}
    return one(edHullB(F,P,tex));}
  if(sh==='wedge'){const lo=pct('low')*H,fl=pct('flat')*A,P=[];
    for(const b of[0,B])P.push([0,b,0],[A,b,0],[A,b,H],[A-fl,b,H],[0,b,lo]);return one(edHullB(F,P,tex));}
  // (the ramps' feet: an upright edge as high as asked round the low sides)
  const foot=(...L)=>pct('low')>0?L.map(p=>[p[0],p[1],pct('low')*H]):[];
  if(sh==='ramp3'){const t=pct('top'),P=[[0,0,0],[A,0,0],[A,B,0],[0,B,0],...foot([0,0],[A,0],[A,B],[0,B])];
    P.push([A*(1-t),B*(1-t)/2,H],[A,B*(1-t)/2,H],[A,B*(1+t)/2,H],[A*(1-t),B*(1+t)/2,H]);return one(edHullB(F,P,tex));}
  if(sh==='cornerout'){const t=pct('top');return one(edHullB(F,[[0,0,0],[A,0,0],[A,B,0],[0,B,0],[A,B,H],[A*(1-t),B,H],[A,B*(1-t),H],[A*(1-t),B*(1-t),H],...foot([0,0],[A,0],[0,B])],tex));}
  if(sh==='cornerin'){const f=pct('flat'),x=A*(1-f),y=B*(1-f),up=f>0?[[x,y,H]]:[],lo=foot([0,0]);
    return many([edHullB(F,[[0,0,0],[A,0,0],[A,B,0],[A,0,H],[A,B,H],...lo,...up,...(f>0?[[x,0,H]]:[])],tex),edHullB(F,[[0,0,0],[0,B,0],[A,B,0],[0,B,H],[A,B,H],...lo,...up,...(f>0?[[0,y,H]]:[])],tex)]);}
  if(sh==='gable'){const r=B*pct('ridge'),wh=pct('wall')*H;
    if(spv('form')==='slabs'){const t=Math.min(spv('t'),H-1),L=[];if(t<1)throw new Error('too small to make that shape: draw it bigger');
      // each slope a slab; where the ridge is at one side there is only the one
      const slab=(b,l0,l1)=>Math.abs(b-r)<1?null:edHullB(F,[].concat(...[l0,l1].map(a=>[[a,b,0],[a,b,t],[a,r,H],[a,r,H-t]])),tex);
      L.push(slab(0,0,A),slab(B,0,A));
      if(+spv('ends')&&A>2*t)for(const a of[0,A-t])L.push(edHullB(F,[].concat(...[a,a+t].map(x=>[[x,0,0],[x,B,0],[x,r,H-t]])),tex));
      return many(L.filter(Boolean));}
    return one(edHullB(F,[[0,0,0],[A,0,0],[A,B,0],[0,B,0],[0,r,H],[A,r,H],...(wh>0?[[0,0,wh],[A,0,wh],[A,B,wh],[0,B,wh]]:[])],tex));}
  if(sh==='hip'){const rr=spv('ridge'),r=rr==='auto'?Math.max(0,A-B):A*(+rr)/100,wh=pct('wall')*H;
    return one(edHullB(F,[[0,0,0],[A,0,0],[A,B,0],[0,B,0],[A/2-r/2,B/2,H],[A/2+r/2,B/2,H],...(wh>0?[[0,0,wh],[A,0,wh],[A,B,wh],[0,B,wh]]:[])],tex));}
  if(sh==='gambrel'){const bh=pct('brk')*H,i=pct('in')*B;
    if(bh/i<=(H-bh)/(B/2-i))throw new Error('the lower slope must be steeper than the upper one: raise the break or bring it in');
    const P=[];for(const a of[0,A])P.push([a,0,0],[a,i,bh],[a,B/2,H],[a,B-i,bh],[a,B,0]);return one(edHullB(F,P,tex));}
  if(sh==='mansard'){const bh=pct('brk')*H,ia=pct('in')*A/2,ib=pct('in')*B/2,t=pct('top');
    const P=[[0,0,0],[A,0,0],[A,B,0],[0,B,0],[ia,ib,bh],[A-ia,ib,bh],[A-ia,B-ib,bh],[ia,B-ib,bh]];
    for(const p of edShrink([[ia,ib],[A-ia,ib],[A-ia,B-ib],[ia,B-ib]],c,t))P.push([p[0],p[1],H]);
    const steep=(i,half)=>bh/i>(H-bh)/Math.max(1e-6,(half-i)*(1-t));
    if(!steep(ia,A/2)||!steep(ib,B/2))throw new Error('the lower slopes must be steeper than the upper ones: raise the break, bring it in, or make the top bigger');
    return one(edHullB(F,P,tex));}
  if(sh==='stairs'){const n=spSteps(H,2),run=A*(1-pct('land'));
    const ea=k=>k===n?A:Math.round(run*k/n),eh=k=>Math.round(H*k/n),solid=!!+spv('solid'),L=[];spGot({t:Math.round(H/n)});
    for(let k=0;k<n;k++){if(ea(k+1)-ea(k)<1||eh(k+1)<1)throw new Error('too many steps for that size: fewer steps or a bigger outline');
      L.push(edBoxB(F,ea(k),ea(k+1),0,B,solid?0:edSlabLow(eh(k),eh(k+1)),eh(k+1),tex));}
    if(+spv('clip')){const r=eh(1),last=ea(n-1);L.push(edHullB(F,[[0,0,0],[A,0,0],[A,0,H],[last,0,H],[0,0,r],[0,B,0],[A,B,0],[A,B,H],[last,B,H],[0,B,r]],'common/clip'));}
    return many(L);}
  if(sh==='spiral'){const n=spSteps(H,3),tu=spv('turns'),q=pct('inner'),solid=!!+spv('solid')&&tu<=1,L=[];
    if(2*Math.PI*tu/n>Math.PI/2+1e-9)throw new Error('each step would turn more than a quarter of the way round: more steps or fewer turns');
    const pt=(ang,f)=>[c[0]+A/2*f*Math.cos(ang),c[1]+B/2*f*Math.sin(ang)],eh=k=>Math.round(H*k/n);spGot({t:Math.round(H/n)});
    for(let k=0;k<n;k++){const a0=2*Math.PI*tu*k/n,a1=2*Math.PI*tu*(k+1)/n,am=(a0+a1)/2;
      if(eh(k+1)-eh(k)<1&&!solid)throw new Error('too many steps for that height');
      const poly=[pt(a0,1),pt(am,1),pt(a1,1)];if(q>0)poly.push(pt(a1,q),pt(a0,q));else poly.push([c[0],c[1]]);
      L.push(edPrismB(F,poly,solid?0:edSlabLow(eh(k),eh(k+1)),eh(k+1),tex));}
    if(+spv('col')&&q>0)L.push(edPrismB(F,edShrink(edPolyAB(F,spv('cols')|0),c,q),0,H,tex));
    if(+spv('clip'))L.push(...edStepClips(F,(t,f)=>pt(2*Math.PI*tu*t,f),n,q,eh,solid));
    return many(L);}
  if(sh==='arch'||sh==='garch'||sh==='window'){
    // the wall in as many equal lengths as there are openings, one opening in the middle of each
    // (a single one stands where it is set to), then the wall between them
    const N=Math.max(1,spv('count')|0),ow=Math.round(A/N*pct('open')),sill=Math.round(H*pct('sill')),L=[],X=[];
    if(ow<1||A/N-ow<1)throw new Error(N>1?'too many openings for that length: fewer, or draw the wall longer':'the opening is as wide as the wall: make it narrower');
    for(let i=0;i<N;i++){const x=Math.round(N>1?A*(i+0.5)/N-ow/2:(A-ow)*pct('pos'));X.push([x,x+ow]);}
    for(let i=0;i<=N;i++){const a0=i?X[i-1][1]:0,a1=i<N?X[i][0]:A;if(a1-a0>=1)L.push(edBoxB(F,a0,a1,0,B,0,H,tex));}
    for(const[x0,x1]of X){
      if(sill>0)L.push(edBoxB(F,x0,x1,0,B,0,sill,tex));
      if(sh==='window'){const top=sill+Math.round(H*pct('high'));if(top>=H)throw new Error('the opening reaches the top: make it lower or the sill lower');
        L.push(edBoxB(F,x0,x1,0,B,top,H,tex));continue;}
      // (the gothic arch needs a piece each side of its point: an even number)
      const gothic=sh==='garch',form=gothic?'pointed':spv('form'),seg=form==='flat'?1:gothic?(spv('seg')|0)+((spv('seg')|0)&1):spv('seg')|0,rise=(form==='round'?ow/2:form==='pointed'?ow*Math.sqrt(3)/2:0)*pct('rise');
      // the sides as high as asked, or lower so the arch's top stays at least 8 under the wall's
      // (the gothic arch's point is lowered when the wall is too low for its full height)
      const low=gothic&&rise>0?Math.max(0.05,Math.min(1,(H-8-sill)/rise)):1;
      const spring=Math.min(Math.max(sill,Math.round(H*pct('spring'))),Math.floor(H-rise*low-8+1e-6));
      if(spring<sill)throw new Error('the arch doesn\'t fit in the wall: make it taller, the arch lower, the opening narrower or the sill lower');
      // the opening's sides up to where the arch starts are the piers; above, one brush per piece
      const curve=x=>form==='round'?Math.sqrt(Math.max(0,(ow/2)**2-(x-(x0+x1)/2)**2)):form==='pointed'?Math.sqrt(Math.max(0,ow*ow-(x-(x<(x0+x1)/2?x1:x0))**2)):0;
      const xs=[],up=low*pct('rise');for(let k=0;k<=seg;k++)xs.push(form==='round'?(x0+x1)/2-ow/2*Math.cos(Math.PI*k/seg):x0+ow*k/seg);
      for(let k=0;k<seg;k++){const xa=xs[k],xb=xs[k+1],ya=spring+curve(xa)*up,yb=spring+curve(xb)*up;
        // (pieces too narrow to have a width in whole units: their neighbours meet there)
        if(edSameSpot(F,xa,xb))continue;
        L.push(edHullB(F,[[xa,0,ya],[xb,0,yb],[xb,0,H],[xa,0,H],[xa,B,ya],[xb,B,yb],[xb,B,H],[xa,B,H]],tex));}}
    return many(L);}
  if(sh==='ring'){const n=ED.sides,fi=1-spWallShare(Math.min(A/2,B/2)),outer=edPolyAB(F,n),inner=edShrink(outer,c,fi),L=[],out=edLeftOut(outer,spv('skip')|0);
    for(let k=0;k<n;k++){if(out.has(k))continue;const k2=(k+1)%n;L.push(edPrismB(F,[outer[k],outer[k2],inner[k2],inner[k]],0,H,tex));}
    return many(L);}
  if(sh==='lwall'||sh==='twall'||sh==='xwall'){const most=Math.floor(Math.min(A,B)/2),t=Math.min(spv('t'),most),t2=spv('t2')!=null?Math.min(spv('t2'),most):t;
    if(t<1||t2<1)throw new Error('too small for walls that thick');spGot({t2:t2});
    if(sh==='lwall')return many([edBoxB(F,0,A,0,t,0,H,tex),edBoxB(F,0,t2,t,B,0,H,tex)]);
    // where the second wall stands along the first (kept inside the outline)
    const along2=(len,p,w)=>Math.max(0,Math.min(Math.round(len-w),Math.round(len*p-w/2))),m0=along2(A,pct('pos'),t2),m1=m0+t2;
    if(sh==='twall')return many([edBoxB(F,0,A,B-t,B,0,H,tex),edBoxB(F,m0,m1,0,B-t,0,H,tex)]);
    const n0=along2(B,pct('pos2'),t),n1=n0+t,L=[edBoxB(F,0,A,n0,n1,0,H,tex)];
    if(n0>=1)L.push(edBoxB(F,m0,m1,0,n0,0,H,tex));if(B-n1>=1)L.push(edBoxB(F,m0,m1,n1,B,0,H,tex));
    return many(L);}
  // ---- curved patches: rows along a (j), points along the profile (i); look: the way it faces
  const net=(rows,look)=>{const Pp={tex:tex,w:rows.length,h:rows[0].length,pts:[]};
    for(const r of rows)for(const q of r){const w=F.P(q[0],q[1],q[2]);Pp.pts.push(Math.round(w[0]*1000)/1000,Math.round(w[1]*1000)/1000,Math.round(w[2]*1000)/1000,0,0);}
    const fc=edPatchFacing(Pp),want=F.V(look[0],look[1],look[2]);
    if(fc&&vdot(fc,want)<0){const q=Pp.pts.slice();for(let j=0;j<Pp.w;j++)for(let i=0;i<Pp.h;i++)for(let k=0;k<5;k++)Pp.pts[(j*Pp.h+i)*5+k]=q[(j*Pp.h+(Pp.h-1-i))*5+k];}
    return{patch:edPatchTex(Pp,'natural',0.5)};};
  const along=(prof,n)=>{const rows=[];for(let j=0;j<n;j++){const a=A*j/(n-1);rows.push(prof.map(p=>[a,p[0],p[1]]));}return rows;};
  if(sh==='vault'){const inw=spv('face')!=='out',s=pct('side')*H,prof=s>0?[[0,0],[0,s/2],[0,s],[0,H],[B/2,H],[B,H],[B,s],[B,s/2],[B,0]]:[[0,0],[0,H],[B/2,H],[B,H],[B,0]];return net(along(prof,3),inw?[0,0,-1]:[0,0,1]);}
  if(sh==='trench'){const f=pct('floor'),x0=B*(1-f)/2,x1=B-x0;
    const prof=f>0?(spv('form')==='v'?[[0,H],[x0/2,H/2],[x0,0],[B/2,0],[x1,0],[(x1+B)/2,H/2],[B,H]]:[[0,H],[0,0],[x0,0],[B/2,0],[x1,0],[B,0],[B,H]]):spv('form')==='v'?[[0,H],[B/4,H/2],[B/2,0],[3*B/4,H/2],[B,H]]:[[0,H],[0,0],[B/2,0],[B,0],[B,H]];return net(along(prof,3),[0,0,1]);}
  if(sh==='bevelp'){const cove=spv('form')==='cove',rows=[];
    for(let k=0;k<3;k++){const b=B*k/2;rows.push([[0,b,H],cove?[0,b,0]:[A,b,H],[A,b,0]]);}
    return net(rows,[1,0,1]);}
  if(sh==='scurve'){const n=+spv('across'),rows=[],prof=[[0,0],[A/4,0],[A/2,H/2],[3*A/4,H],[A,H]];
    for(const[a,h]of prof){const r=[];for(let i=0;i<n;i++)r.push([a,B*i/(n-1),h]);rows.push(r);}
    return net(rows,[-1,0,2]);}
  if(sh==='tarp'&&spv('hang')==='up'){const n=+spv('pts'),sg=pct('sag'),rp=pct('rip'),pin=pct('pinch'),rows=[];
    for(let j=0;j<n;j++){const r=[],u=j/(n-1);for(let i=0;i<n;i++){const v=i/(n-1),
        wave=sg*Math.sin(u*Math.PI*3)*(0.25+0.75*v)+rp*0.5*Math.sin(u*Math.PI*8)*v;
      r.push([A/2+(A*u-A/2)*(1-pin*(1-v)**3),B/2+B/2*Math.max(-1,Math.min(1,wave)),H*(1-v)]);}rows.push(r);}
    return net(rows,[0,-1,0]);}
  if(sh==='tarp'){const n=+spv('pts'),sg=pct('sag'),rp=pct('rip'),rows=[];
    for(let j=0;j<n;j++){const r=[],u=j/(n-1);for(let i=0;i<n;i++){const v=i/(n-1),f=(1-(2*u-1)**2)*(1-(2*v-1)**2);
      r.push([A*u,B*v,H-H*sg*f*1.6+(rp?H*rp*0.5*Math.sin(u*Math.PI*6)*f:0)]);}rows.push(r);}
    for(const r of rows)for(const q of r)q[2]=Math.max(0,Math.min(H,q[2]));
    return net(rows,[0,0,1]);}
  if(sh==='torus'){const m=Math.min(A,B),set=spv('open')!=null||spv('tw')!=null;
    // r: half the tube's width; as set, or as round as fits. Set by hand, the tube is as wide as
    // asked and as tall as it was drawn
    const auto=Math.min(H/2,A/4,B/4),r=set?m*spTubeShare(m,0)/2:auto,rh=set?H/2:auto,Ra=A/2-r,Rb=B/2-r,r2=Math.SQRT2,rows=[];
    if(!set)spGot({tw:r*2,open:m/2-r*2});
    const arc=n=>{const o=[];for(let j=0;j<n;j++){const a=2*Math.PI*j/(n-1),k=(j&1)?r2:1;o.push([Math.cos(a)*k,Math.sin(a)*k]);}return o;};
    for(const[ca,sa]of arc(9)){const row=[];for(const[cb,sb]of arc(9))row.push([c[0]+(Ra+r*cb)*ca,c[1]+(Rb+r*cb)*sa,H/2+rh*sb]);rows.push(row);}
    const P=net(rows,[0,0,0]);const fc=edPatchFacing(P.patch);
    // faces out: away from the tube's middle at the net's middle point
    const mid=P.patch.pts.slice(((4*9)+4)*5,((4*9)+4)*5+3),ring=F.P(c[0]+Ra*Math.cos(Math.PI),c[1]+Rb*Math.sin(Math.PI),H/2);
    if(fc&&vdot(fc,vsub(mid,ring))<0)edPatchOver(P.patch);
    if(spv('face')==='in')edPatchOver(P.patch);
    return P;}
  return edShapeAdded(F,tex,net);}
// ---- helpers for the round and curved shapes ---------------------------------------------
// n points round an ellipse in frame (a, b), not put on whole units, starting as a prism's do
function edRound(c,ra,rb,n,turn){
  const off=(n===4?Math.PI/4:Math.PI/2+Math.PI/n)+(turn||0),V=[];
  for(let k=0;k<n;k++){const t=off+2*Math.PI*k/n;V.push([c[0]+ra*Math.cos(t),c[1]+rb*Math.sin(t)]);}
  return V;}
// one convex brush turned about the upright middle: prof is a list of [height, size] from the
// bottom up, size being a share of the outline. Every face is a flat band between two levels,
// so it stays exact however round it is (points to 1/1000 of a unit)
function edLathe(F,prof,n,tex){
  const c=[F.A/2,F.B/2],R3=v=>Math.round(v*1000)/1000;
  const rings=prof.map(([h,s])=>edRound(c,F.A/2*s,F.B/2*s,n).map(p=>F.P(p[0],p[1],h).map(R3)));
  const last=prof.length-1,inside=F.P(c[0],c[1],(prof[0][0]+prof[last][0])/2),out=[];
  const add=(a,b,d)=>{const f=edFace3(a,b,d,inside,tex);if(f)out.push(f);};
  for(let i=0;i<last;i++)for(let k=0;k<n;k++){const k2=(k+1)%n;
    if(prof[i][1]>0)add(rings[i][k],rings[i][k2],prof[i+1][1]>0?rings[i+1][k2]:rings[i+1][k]);
    else add(rings[i][k],rings[i+1][k2],rings[i+1][k]);}
  if(prof[0][1]>0)add(rings[0][0],rings[0][1],rings[0][2]);
  if(prof[last][1]>0)add(rings[last][0],rings[last][1],rings[last][2]);
  edCheck(out);return out;}
// a curve fitted in the outline: a quarter circle round a corner, a half round the middle of a
// side, more round the middle. at(t, f): t from 0 to 1 along it, f the share of the radius
// (q: the inner edge's share of the radius)
function edArc(F,sweep,q){
  const span=sweep*Math.PI/180,X=[],Y=[];
  // the outline is the box round the curve and its inner edge: their ends, and the points
  // farthest out each way that the curve passes
  for(const a of[0,span,...[90,180,270].filter(d=>d<sweep).map(d=>d*Math.PI/180)])for(const f of[q||0,1]){X.push(f*Math.cos(a));Y.push(f*Math.sin(a));}
  const fit=(L,size)=>{const lo=Math.min(...L.map(tidy)),hi=Math.max(...L.map(tidy)),r=size/(hi-lo);return[r,0-lo*r];},tidy=v=>Math.abs(v)<1e-9?0:v;
  const[ra,ca]=fit(X,F.A),[rb,cb]=fit(Y,F.B);
  return{span:span,at:(t,f)=>{const a=span*t;return[ca+ra*f*Math.cos(a),cb+rb*f*Math.sin(a)];}};}
// walls round an n-sided outline, t of its radius thick: the outer and inner corners
function edWallRing(F,n,t){
  const c=[F.A/2,F.B/2],fi=1-t;
  const outer=edPolyAB(F,n);return{c:c,outer:outer,inner:edShrink(outer,c,fi)};}
// the added shapes. net(rows, look) makes a patch facing "look"; along(profile, n) repeats a
// cross-section along the a side
function edShapeAdded(F,tex,net){
  const A=F.A,B=F.B,H=F.H,sh=ED.shape,pct=id=>spv(id)/100,c=[A/2,B/2],n=ED.sides;
  const one=f=>({faces:f}),many=L=>({brushes:L});
  const small=()=>{throw new Error('too small to make that shape: draw it bigger');};
  const at3=(p,h)=>[p[0],p[1],h];
  // a brush from a side view: the outline in (a, h) run through from b0 to b1
  const side=(prof,b0,b1)=>edHullB(F,[].concat(prof.map(p=>[p[0],b0,p[1]]),prof.map(p=>[p[0],b1,p[1]])),tex);
  // the same, from a cross-section in (b, h) run along from a0 to a1
  const cross=(prof,a0,a1)=>edHullB(F,[].concat(prof.map(p=>[a0,p[0],p[1]]),prof.map(p=>[a1,p[0],p[1]])),tex);
  if(sh==='chamfer'){const k=Math.min(spv('cut'),H/2-1,Math.min(A,B)/2-1),rims=spv('rims');if(k<=0)small();
    const s=1-k/(Math.min(A,B)/2),lo=rims!=='top',hi=rims!=='bottom';
    if(!lo||!hi)return one(edLathe(F,lo?[[0,s],[k,1],[H,1]]:[[0,1],[H-k,1],[H,s]],n,tex));
    return one(edLathe(F,H-2*k>0.5?[[0,s],[k,1],[H-k,1],[H,s]]:[[0,s],[H/2,1],[H,s]],n,tex));}
  if(sh==='bsphere'){const m=Math.max(1,Math.round(edBands(n)/2)),prof=[];
    for(let i=0;i<=m;i++){const a=Math.PI/2*i/m;prof.push([H*Math.sin(a),i===m?0:Math.cos(a)]);}
    return one(edLathe(F,prof,n,tex));}
  if(sh==='capsule'){const ends=spv('ends'),lo=ends!=='top',hi=ends!=='bottom',steps=spv('rings')|0;
    const d=Math.min(lo&&hi?H/2:H,Math.min(A,B)/2)*pct('dome');if(d<1)small();
    // (a very flat end can't take many nearly level rows: it gets as many as will hold together)
    for(let r=steps;r>=1;r--){const prof=lo?[]:[[0,1]];
      if(lo)for(let i=0;i<=r;i++){const a=Math.PI/2*i/r;prof.push([d-d*Math.cos(a),i?Math.sin(a):0]);}
      if(hi)for(let i=r;i>=0;i--){const a=Math.PI/2*i/r,h=H-d+d*Math.cos(a);
        if(h-prof[prof.length-1][0]>0.5)prof.push([h,i?Math.sin(a):0]);}
      else if(H-prof[prof.length-1][0]>0.5)prof.push([H,1]);
      try{return one(edLathe(F,prof,n,tex));}catch(_e){}}
    small();}
  if(sh==='mound'){const t=pct('top');
    // a small mound can't take many nearly level slopes: it gets as many as will hold together
    for(let r=spv('rings')|0;r>=1;r--){const prof=[];
      for(let i=0;i<=r;i++){const a=Math.PI/2*i/r;prof.push([H*Math.sin(a),i===r?t:t+(1-t)*Math.cos(a)]);}
      try{return one(edLathe(F,prof,n,tex));}catch(_e){}}
    small();}
  if(sh==='twisted'){const s=pct('top'),turn=spv('turn')*Math.PI/180;
    const base=edRound(c,A/2,B/2,n),top=edRound(c,A/2*s,B/2*s,n,turn);
    return one(edHullB(F,[].concat(base.map(p=>at3(p,0)),top.map(p=>at3(p,H))),tex));}
  if(sh==='pipe'){const half=Math.min(A/2,B/2),share=spWallShare(half),R=edWallRing(F,n,share),caps=spv('caps'),t=spFlat('capt',share*half),L=[],out=edLeftOut(R.outer,spv('skip')|0);
    const lo=caps==='bottom'||caps==='both'?t:0,hi=caps==='top'||caps==='both'?H-t:H;spGot({capt:t});
    if(hi-lo<1)throw new Error('the end caps leave no room for the wall: make it taller or the caps thinner');
    for(let k=0;k<n;k++){if(out.has(k))continue;const k2=(k+1)%n;L.push(edPrismB(F,[R.outer[k],R.outer[k2],R.inner[k2],R.inner[k]],lo,hi,tex));}
    if(lo>0)L.push(edPrismB(F,R.outer,0,lo,tex));if(hi<H)L.push(edPrismB(F,R.outer,hi,H,tex));
    return many(L);}
  if(sh==='nroom'){const half=Math.min(A/2,B/2),share=spWallShare(half),R=edWallRing(F,n,share),t=spFlat('ft',share*half),L=[],floor=!!+spv('floor'),ceil=!!+spv('ceil');
    const lo=floor?t:0,hi=ceil?H-t:H;spGot({ft:t});if(hi-lo<1)throw new Error('the floor and ceiling leave no room for walls: make it taller');
    // the doorways: the wall whose middle lies farthest toward the drag's end, then evenly round
    const doors=new Set();let first=-1,best=-Infinity;
    if(+spv('door')){for(let k=0;k<n;k++){const m=R.outer[k][0]+R.outer[(k+1)%n][0];if(m>best){best=m;first=k;}}
      const D=Math.min(n,spv('doors')|0);for(let j=0;j<D;j++)doors.add((first+Math.round(j*n/D))%n);}
    const dw=pct('dw'),dh=pct('dh'),top=Math.round(lo+(hi-lo)*dh);
    for(let k=0;k<n;k++){const k2=(k+1)%n,O=[R.outer[k],R.outer[k2]],I=[R.inner[k],R.inner[k2]];
      const wall=(s0,s1,h0,h1)=>{const p=(E,s)=>[E[0][0]+(E[1][0]-E[0][0])*s,E[0][1]+(E[1][1]-E[0][1])*s];
        L.push(edPrismB(F,[p(O,s0),p(O,s1),p(I,s1),p(I,s0)],h0,h1,tex));};
      if(!doors.has(k)){wall(0,1,lo,hi);continue;}
      // a doorway: the wall either side of it and over it
      const s=(1-dw)/2;if(s*Math.hypot(I[1][0]-I[0][0],I[1][1]-I[0][1])>=2){wall(0,s,lo,hi);wall(1-s,1,lo,hi);}
      if(hi-top>=1)wall(s,1-s,top,hi);}
    if(floor)L.push(edPrismB(F,R.outer,0,lo,tex));if(ceil)L.push(edPrismB(F,R.outer,hi,H,tex));
    return many(L);}
  if(sh==='btorus'){const m=+spv('tube'),half=Math.min(A,B),set=spv('open')!=null||spv('tw')!=null;
    // r: half the tube's width along a. As set, or 36 % of the ring across, no wider than tall
    const r=set?A*spTubeShare(half,0)/2:Math.min(A*0.18,H/2),rh=H/2,Ra=A/2-r,L=[];if(!set)spGot({tw:2*r*half/A,open:half/2-2*r*half/A});
    if(r<2||rh<2||B<8)small();
    // the tube's cross-section, stretched to touch its own width and height (6 sides lie
    // flat top and bottom); the whole ring is built round, then squeezed to the outline
    const off=m===6?0:0.5,raw=[];for(let j=0;j<m;j++){const q=2*Math.PI*(j+off)/m;raw.push([Math.cos(q),Math.sin(q)]);}
    const mx=Math.max(...raw.map(p=>Math.abs(p[0]))),my=Math.max(...raw.map(p=>Math.abs(p[1])));
    const ang=edRound([0,0],1,1,n).map(p=>Math.atan2(p[1],p[0]));
    const cut=t=>raw.map(([x,y])=>{const d=Ra+r*x/mx;return[c[0]+d*Math.cos(t),c[1]+d*Math.sin(t)*B/A,rh+rh*y/my];});
    const R3=v=>Math.round(v*1000)/1000,world=p=>F.P(p[0],p[1],p[2]).map(R3);
    for(let k=0;k<n;k++){const P=cut(ang[k]).map(world),Q=cut(ang[(k+1)%n]).map(world),mid=[0,0,0],faces=[];
      for(const p of P.concat(Q))for(let i=0;i<3;i++)mid[i]+=p[i]/(2*m);
      for(let j=0;j<m;j++)faces.push(edFace3(P[j],P[(j+1)%m],Q[(j+1)%m],mid,tex));
      faces.push(edFace3(P[0],P[1],P[2],mid,tex),edFace3(Q[0],Q[1],Q[2],mid,tex));
      const good=faces.filter(Boolean);edCheck(good);L.push(good);}
    return many(L);}
  if(sh==='star'){const inner=edShrink(edPolyAB(F,n),c,pct('inner')),gear=spv('form')==='gear',w=pct('tooth');
    // (with a hole, the middle is a ring of pieces)
    const hole=pct('hole'),L=hole>0?inner.map((p,k)=>{const q=inner[(k+1)%n],[p1,q1]=edShrink([p,q],c,hole);return edPrismB(F,[p,q,q1,p1],0,H,tex);}):[edPrismB(F,inner,0,H,tex)],ang=edRound([0,0],1,1,n).map(p=>Math.atan2(p[1],p[0]));
    for(let k=0;k<n;k++){const p=inner[k],q=inner[(k+1)%n],mid=ang[k]+Math.PI/n;
      // (a gear tooth's foot reaches a little into the middle prism, so no hairline gap is left)
      const tip=d=>[c[0]+A/2*Math.cos(mid+d),c[1]+B/2*Math.sin(mid+d)],lerp=s=>edShrink([[p[0]+(q[0]-p[0])*s,p[1]+(q[1]-p[1])*s]],c,0.97)[0];
      // a tooth's tip is a little narrower than where it stands
      const half=Math.PI/n*w*pct('inner')*0.7;
      L.push(edPrismB(F,gear?[lerp((1-w)/2),tip(-half),tip(half),lerp((1+w)/2)]:[p,tip(0),q],0,H,tex));}
    return many(L);}
  if(sh==='curvramp'||sh==='curvstairs'){const sweep=spv('sweep'),stairs=sh==='curvstairs',q=pct('inner'),solid=!!+spv('solid')&&sweep<=360;
    const N=stairs?spSteps(H,2):spv('seg')|0,arc=edArc(F,sweep,q),L=[],eh=k=>Math.round(H*k/N);
    if(arc.span/N>Math.PI/2+1e-9)throw new Error('each piece would turn more than a quarter of the way round: use more '+(stairs?'steps':'pieces'));
    if(stairs)spGot({t:Math.round(H/N)});
    for(let k=0;k<N;k++){const o0=arc.at(k/N,1),o1=arc.at((k+1)/N,1),i0=arc.at(k/N,q),i1=arc.at((k+1)/N,q);
      const h0=eh(k),h1=eh(k+1);
      if(stairs){if(h1<1||(!solid&&h1-h0<1))throw new Error('too many steps for that height');
        L.push(edPrismB(F,[o0,arc.at((k+0.5)/N,1),o1,i1,i0],solid?0:edSlabLow(h0,h1),h1,tex));continue;}
      const t=spv('t'),b0=solid?0:Math.max(0,h0-t),b1=solid?0:Math.max(0,h1-t);
      // two wedge-shaped halves, so the sloping top is exactly flat in each
      const half=(P,tops,bots)=>edHullB(F,[].concat(P.map((p,j)=>at3(p,tops[j])),P.map((p,j)=>at3(p,bots[j]))),tex);
      L.push(half([o0,o1,i0],[h0,h1,h0],[b0,b1,b0]),half([i0,o1,i1],[h0,h1,h1],[b0,b1,b1]));}
    if(stairs&&+spv('clip'))L.push(...edStepClips(F,arc.at,N,q,eh,solid));
    return many(L);}
  if(sh==='sawtooth'||sh==='sawroof'){const roof=sh==='sawroof',N=(roof?spv('bays'):spv('count'))|0,L=[],lo=Math.round(H*pct('low'));
    if(lo>0)L.push(edBoxB(F,0,A,0,B,0,lo,tex));
    for(let k=0;k<N;k++){const a0=Math.round(A*k/N),a1=Math.round(A*(k+1)/N);
      const end=roof?a1:Math.round(a0+(a1-a0)*(1-pct('gap')));
      if(end-a0<2)throw new Error('too many for that length: use fewer or draw it longer');
      L.push(side([[a0,lo],[end,lo],[Math.round(a0+(end-a0)*pct('peak')),H]],0,B));}
    return many(L);}
  if(sh==='pyrstairs'){const N=spv('steps')|0,t=pct('top'),base=edPolyAB(F,n),L=[];
    for(let k=0;k<N;k++){const h0=Math.round(H*k/N),h1=Math.round(H*(k+1)/N);if(h1-h0<1)throw new Error('too many tiers for that height');
      L.push(edPrismB(F,edShrink(base,c,1-(1-t)*k/(N-1)),h0,h1,tex));}
    return many(L);}
  if(sh==='shed'){const t=Math.min(spv('t'),H-1);if(t<1)small();return one(side([[0,0],[0,t],[A,H],[A,H-t]],0,B));}
  if(sh==='spire'){const eh=Math.round(H*pct('eave')),neck=pct('neck'),top=pct('top')*neck;
    const frust=(s0,s1,h0,h1)=>edLathe(F,[[h0,s0],[h1,s1]],n,tex);
    if(eh<1)return one(frust(1,pct('top'),0,H));
    return many([frust(1,neck,0,eh),frust(neck,top,eh,H)]);}
  if(sh==='dormer'){const wh=Math.round(H*pct('wall')),aw=A*wh/H;
    // under it lies the big roof's slope, from the front's foot up to the ridge's far end
    const P=[[0,0,0],[0,B,0],[0,B/2,H],[A,B/2,H]];
    if(wh>0)P.push([0,0,wh],[0,B,wh],[aw,0,wh],[aw,B,wh]);
    return one(edHullB(F,P,tex));}
  if(sh==='uwall'){const t=Math.min(spv('t'),Math.floor(Math.min(A,B/2))-1),t2=spv('t2')!=null?Math.min(spv('t2'),A-1):t;if(t<1||t2<1)small();spGot({t2:t2});
    return many([edBoxB(F,A-t2,A,0,B,0,H,tex),edBoxB(F,0,A-t2,0,t,0,H,tex),edBoxB(F,0,A-t2,B-t,B,0,H,tex)]);}
  if(sh==='porthole'){const ca=A*pct('pos'),ch=H*pct('up'),r=spv('rad')!=null?spv('rad'):Math.min(A,H)/2*pct('open'),L=[];if(r<2)small();
    // the hole stays inside the wall, with something left round it
    const most=Math.min(ca,A-ca,ch,H-ch);if(most<3)throw new Error('there is no room for a hole that near the edge of the wall: move it nearer the middle');
    if(r>most-1)throw new Error('the hole reaches the edge of the wall ('+fmt(Math.floor(most-1))+' is the widest radius there): make it smaller or move it nearer the middle');
    spGot({rad:r,open:r/(Math.min(A,H)/2)*100});
    const turn=2*Math.PI,norm=t=>((t%turn)+turn)%turn;
    const ang=edRound([0,0],1,1,n).map(p=>Math.atan2(p[1],p[0]));
    const hole=ang.map(t=>[ca+r*Math.cos(t),ch+r*Math.sin(t)]);
    // where a ray from the middle at that angle leaves the wall's rectangle
    const rim=t=>{const x=Math.cos(t),y=Math.sin(t),s=Math.min(Math.abs(x)>1e-9?(x>0?A-ca:ca)/Math.abs(x):Infinity,Math.abs(y)>1e-9?(y>0?H-ch:ch)/Math.abs(y):Infinity);return[ca+x*s,ch+y*s];};
    const corners=[[A,H],[0,H],[0,0],[A,0]];
    for(let k=0;k<n;k++){const k2=(k+1)%n,span=norm(ang[k2]-ang[k]);
      const P=[hole[k],hole[k2],rim(ang[k]),rim(ang[k2])];
      for(const q of corners){const d=norm(Math.atan2(q[1]-ch,q[0]-ca)-ang[k]);if(d<span-1e-9)P.push(q);}
      L.push(side(P,0,B));}
    return many(L);}
  if(sh==='pillar'){const part=id=>spv(id)>0?Math.max(1,Math.round(H*pct(id))):0,bh=part('base'),th=part('cap'),s=pct('shaft'),m=+spv('round'),tp=pct('taper'),L=[];
    if(H-bh-th<1)small();
    const poly=m===4?[[0,0],[A,0],[A,B],[0,B]]:edRound(c,A/2,B/2,m);
    const block=(h0,h1)=>L.push(spv('blocks')==='round'?edPrismB(F,poly,h0,h1,tex):edBoxB(F,0,A,0,B,h0,h1,tex));
    if(bh)block(0,bh);
    // (a shaft that narrows is turned exactly, so its slanting sides stay flat)
    L.push(tp===1?edPrismB(F,edShrink(poly,c,s),bh,H-th,tex):edLathe(F,[[bh,s*(m===4?Math.SQRT2:1)],[H-th,s*tp*(m===4?Math.SQRT2:1)]],m,tex));
    if(th)block(H-th,H);
    return many(L);}
  if(sh==='ibeam'){const f=Math.min(spv('flange'),Math.floor(H/2)-1),w=Math.min(spv('web'),B-2);if(f<1||w<1)small();
    const b0=Math.round((B-w)/2);
    return many([edBoxB(F,0,A,0,B,0,f,tex),edBoxB(F,0,A,b0,b0+w,f,H-f,tex),edBoxB(F,0,A,0,B,H-f,H,tex)]);}
  if(sh==='buttress'){const N=spv('steps')|0,s=pct('slope'),L=[],top=spv('top')!=null?pct('top'):1/(N+1);spGot({top:top*100});
    const deep=k=>Math.round(spv('top')!=null?A*(1-top)*k/N:A*k/(N+1));
    for(let k=0;k<N;k++){const h0=Math.round(H*k/N),h1=Math.round(H*(k+1)/N),a0=deep(k),a1=deep(k+1);
      if(h1-h0<1||a1-a0<1)throw new Error('too many stages for that size');
      L.push(side([[a0,h0],[A,h0],[A,h1],[a1,h1],[a0,h1-(h1-h0)*s]],0,B));}
    return many(L);}
  if(sh==='crenel'){const N=spv('count')|0,g=pct('gap'),unit=A/(N+(N-1)*g),mh=Math.round(H*pct('high'));
    if(unit<1||mh<1||H-mh<1)throw new Error('too many merlons for that size: use fewer or draw it bigger');
    const L=[edBoxB(F,0,A,0,B,0,H-mh,tex)];
    for(let k=0;k<N;k++){const a0=Math.round(unit*k*(1+g)),a1=k===N-1?A:Math.round(unit*k*(1+g)+unit);L.push(edBoxB(F,a0,a1,0,B,H-mh,H,tex));}
    return many(L);}
  if(sh==='cornice'){const foot=!!spv('foot'),flip=h=>foot?H-h:h;
    if(spv('form')==='slope')return one(cross([[0,flip(0)],[B/4,flip(0)],[B,flip(H*0.75)],[B,flip(H)],[0,flip(H)]],0,A));
    const N=spv('steps')|0,L=[];
    for(let k=0;k<N;k++){const h0=Math.round(H*k/N),h1=Math.round(H*(k+1)/N),d=Math.round(B*(k+1)/N);
      if(h1-h0<1||d<1)throw new Error('too many steps for that size');
      L.push(edBoxB(F,0,A,0,d,Math.min(flip(h0),flip(h1)),Math.max(flip(h0),flip(h1)),tex));}
    return many(L);}
  if(sh==='crater'){const q=pct('hole'),cr=Math.max(pct('crest'),q+0.02),fl=Math.min(pct('flat'),Math.max(0,0.99-cr)),base=edPolyAB(F,n),L=[];
    const lip=[[q,0],[1,0],[cr,H]];if(fl>0)lip.push([cr+fl,H]);
    for(let k=0;k<n;k++){const P=[];for(const v of[base[k],base[(k+1)%n]])for(const[f,h]of lip)P.push(at3(edShrink([v],c,f)[0],h));
      L.push(edHullB(F,P,tex));}
    return many(L);}
  // ---- the added patches
  if(sh==='tgrid'){const w=+spv('cols'),h=+spv('rows'),rows=[];
    for(let j=0;j<w;j++){const r=[];for(let i=0;i<h;i++)r.push([A*j/(w-1),B*i/(h-1),H]);rows.push(r);}
    return net(rows,[0,0,1]);}
  // an eight-point ring (nine with the closing one); the points between lie on the corners
  const ring=(s,h)=>{const out=[];for(let j=0;j<9;j++){const t=j*Math.PI/4,k=(j&1)?Math.SQRT2:1;out.push([c[0]+A/2*s*k*Math.cos(t),c[1]+B/2*s*k*Math.sin(t),h]);}return out;};
  if(sh==='funnel'){const s=pct('neck'),b=pct('bell'),lv=[[s,0],[s,H*(b/2)],[s,H*b],[s,H],[1,H]];
    const R=net(ring(1,0).map((_p,j)=>lv.map(([f,h])=>ring(f,h)[j])),[0,0,0]);
    // outward: away from the upright middle at the net's first point
    const P=R.patch,fc=edPatchFacing(P),mid=F.P(c[0],c[1],0),p=P.pts.slice(0,3),fo=fc&&vdot(fc,vsub(p,mid))>0;
    if(fo!==(spv('face')==='out'))edPatchOver(P);return R;}
  if(sh==='corner3'){const arc=[[1,0],[1,1],[0,1]],rows=arc.map(([ca,sa])=>arc.map(([mc,ms])=>[A*ca*mc,B*sa*mc,H*ms]));
    return net(rows,spv('face')==='out'?[1,1,1]:[-1,-1,-1]);}
  if(sh==='endcap'){const arch=[[0,0],[0,H],[B/2,H],[B,H],[B,0]],disc=spv('form')==='disc';
    const other=disc?arch.map(()=>[B/2,0]):[[0,H],[0,H],[B/2,H],[B,H],[B,H]];
    const rows=arch.map((p,j)=>[p,[(p[0]+other[j][0])/2,(p[1]+other[j][1])/2],other[j]].map(q=>[0,q[0],q[1]]));
    return net(rows,spv('face')==='out'?[-1,0,0]:[1,0,0]);}
  // (31 points along is the most that compiles: past 675 degrees each piece turns further)
  if(sh==='spiralpatch'){const sweep=spv('sweep'),q=pct('inner'),arc=edArc(F,sweep,q),segs=Math.min(15,Math.ceil(sweep/45)),rows=[],stretch=1/Math.cos(arc.span/segs/2);
    for(let j=0;j<=2*segs;j++){const t=j/(2*segs),k=(j&1)?stretch:1;rows.push([q,(q+1)/2,1].map(f=>at3(arc.at(t,f*k),H*t)));}
    return net(rows,[0,0,1]);}
  throw new Error('pick a shape');}
// ---- brush tools: split, widen or narrow the top or base, mirror ---------------------------
// They work on every brush selected (a brush entity's brushes too, but never its common/origin
// brush), each brush's text replaced by its new piece or pieces in one Undo step, and the
// pieces selected after.
function edSelBrushPis(){
  const S=new Set();
  for(const k of SEL){const n=+k.slice(1);
    if(k[0]==='p'){const r=SC.prims[n];if(r&&r.kind===0)S.add(n);}
    else if(k[0]==='e'&&n>0)for(const pi of primsOfEnt(n))if(SC.prims[pi].kind===0)S.add(pi);}
  if(!S.size&&edPrim()){const pi=SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn);if(pi>=0)S.add(pi);}
  return[...S].filter(pi=>{const pr=edPrOfPi(pi);return pr&&pr.d&&!pr.d.faces.every(f=>/(^|\/)common\/origin$/i.test(f.tex));});}
// fn(faces) -> a list of face lists (the pieces); one op per brush, then the pieces selected
function edBrushRun(fn,what){
  const pis=edSelBrushPis();if(!pis.length)throw new Error('select a brush first (Shift+click adds more)');
  const ops=[];let pieces=0,skipped=0;
  for(const pi of pis){const pr=edPrOfPi(pi);let L;try{L=fn(edFaces(pr));}catch(err){if(pis.length===1)throw err;skipped++;continue;}
    if(!L||!L.length){skipped++;continue;}
    for(const f of L)edCheck(f);
    pieces+=L.length;ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:L.map(edBrushText).join('\n'),sel:null});}
  if(!ops.length)throw new Error('nothing to change: '+(skipped?'it can\'t be done to the selected brush'+(pis.length>1?'es':''):'select a brush'));
  edDoMany(ops,what(pis.length-skipped,pieces)+(skipped?' ('+skipped+' brush'+(skipped===1?'':'es')+' left as '+(skipped===1?'it was':'they were')+')':''));
  edSelectOpBrushes(ops);}
// the brushes the ops just wrote, selected: the text each op put in, found where it now starts
// (edDoMany wrote them from the end of the text back, so each starts where its op did, moved on
// by the ops before it)
function edSelectOpBrushes(ops){
  const asc=ops.slice().sort((a,b)=>a.at-b.at),spans=[];let shift=0;
  for(const op of asc){spans.push([op.at+shift,op.at+shift+op.ins.length]);shift+=op.ins.length-op.del.length;}
  SEL.clear();lastHit=null;
  SC.prims.forEach((p,pi)=>{const pr=edPrOfPi(pi);if(!pr||p.kind!==0)return;if(spans.some(([a,b])=>pr.ts>=a&&pr.te<=b))SEL.add('p'+pi);});
  selectionChanged();lineDirty=true;requestDraw();}
// a brush cut by the plane x[k] = v into the part below and the part above (either may be null)
function edCutAxis(faces,k,v){
  const tex=edCutTex(faces),u=(k+1)%3,w=(k+2)%3,bb=edBounds(faces);
  const P=(a,b)=>{const q=[0,0,0];q[k]=v;q[u]=a;q[w]=b;return q;},A=P(0,0),B=P(64,0),C=P(0,64);
  const mid=[0,1,2].map(i=>(bb.mn[i]+bb.mx[i])/2),lo=mid.slice(),hi=mid.slice();lo[k]=v-1;hi[k]=v+1;
  const side=inside=>{try{return edPrune(faces.concat([edFace3(A,B,C,inside,tex)]));}catch(_e){return null;}};
  return[side(lo),side(hi)];}
// split along the axes given ('x', 'xy', 'xyz'...): in half across each, through the middle of
// the brush's box (on whole units)
function edSplitFaces(faces,axes){
  let L=[faces];
  for(const ch of axes){const k='xyz'.indexOf(ch),out=[];
    for(const f of L){const bb=edBounds(f),v=Math.round((bb.mn[k]+bb.mx[k])/2);
      if(v<=bb.mn[k]||v>=bb.mx[k]){out.push(f);continue;}
      for(const p of edCutAxis(f,k,v))if(p)out.push(p);}
    L=out;}
  if(L.length<2)throw new Error('too thin to split that way');
  return L;}
function edBrushSplit(axes){
  edBrushRun(f=>edSplitFaces(f,axes),(n,p)=>(n===1?'Brush':n+' brushes')+' split '+({x:'in half across x',y:'in half across y',z:'in half across z (top and bottom)',xy:'in 4 (across x and y)',xz:'in 4 (across x and z)',yz:'in 4 (across y and z)',xyz:'in 8'}[axes]||axes)+': '+p+' pieces');}
// a corner read back from the brush's faces, its float noise taken off (whole units when within 0.01)
const edCornerSnap=v=>v.map(x=>{const r=Math.round(x);return Math.abs(x-r)<0.01?r:Math.round(x*1000)/1000;});
// the corners at the top (or base) moved out from (or in toward) their middle by the grid step
// each side; a point widens into a square, and narrowing past nothing leaves a point
function edTaperFaces(faces,top,grow){
  const G=brushGeom(faces),V=G.V.map(edCornerSnap),zs=V.map(v=>v[2]),z=top?Math.max(...zs):Math.min(...zs);
  const ids=V.map((v,i)=>Math.abs(v[2]-z)<0.01?i:-1).filter(i=>i>=0);
  const c=[0,1].map(k=>ids.reduce((s,i)=>s+V[i][k],0)/ids.length);
  const ext=Math.max(...ids.map(i=>Math.max(Math.abs(V[i][0]-c[0]),Math.abs(V[i][1]-c[1]))));
  const g=gridSize();let out;
  if(ext<0.01){if(!grow)throw new Error('the '+(top?'top':'base')+' is already a point');
    out=V.filter((v,i)=>ids.indexOf(i)<0);for(const[dx,dy]of[[-g,-g],[g,-g],[g,g],[-g,g]])out.push([c[0]+dx,c[1]+dy,z]);}
  else{const f=Math.max(0,(ext+(grow?g:-g))/ext);out=V.map((v,i)=>ids.indexOf(i)<0?v:[Math.round(c[0]+(v[0]-c[0])*f),Math.round(c[1]+(v[1]-c[1])*f),v[2]]);}
  const seen=new Set(),Q=[];for(const v of out){const s=v.map(x=>Math.round(x*1000)).join(',');if(!seen.has(s)){seen.add(s);Q.push(v);}}
  return[facesFromCorners(Q,faces)];}
function edBrushTaper(top,grow){
  edBrushRun(f=>edTaperFaces(f,top,grow),n=>(n===1?'The brush\'s ':n+' brushes\' ')+(top?'top':'base')+(grow?' widened':' narrowed')+' by '+gridSize()+' each side (the grid step)');}
// Mirror: everything selected swaps sides together about one middle (a pyramid across z: upside
// down). m is twice where the mirror stands on the axis k, so v goes to m - v.
// A brush's faces: each keeps its own texture, so the wall on the left is on the right after. Its
// three points change sides, which would make it face inward, so their order turns round too.
// lock (Texture lock): its texture is mirrored with it, or it keeps its numbers. (The points are
// rounded as the .map holds them before that: a face at 45 degrees takes its texture from one side
// or the other by the last digit)
function edMirrorFaces(faces,k,m,lock){
  for(const f of faces){const was=lock?structuredClone(f):null,P=f.p.slice();
    for(let i=0;i<3;i++)for(let a=0;a<3;a++){const v=P[(2-i)*3+a];f.p[i*3+a]=Math.round((a===k?m-v:v)*1000)/1000;}
    if(was)edTurnLock(was,f,true);}
  return faces;}
// a patch: its rows go in the other order, so it still faces the same way out
function edMirrorPatch(P,k,m){
  const out=[];
  for(let i=P.w-1;i>=0;i--)for(let j=0;j<P.h;j++){const o=(i*P.h+j)*5,q=P.pts.slice(o,o+5);q[k]=Math.round((m-q[k])*1000)/1000;out.push(...q);}
  P.pts=out;return P;}
// the middle of the selected brushes and patches together (an entity's origin brush, which the
// game doesn't draw, moves with the rest and doesn't count towards it)
function edMirrorMid(P){
  const org=pi=>{const pr=edPrOfPi(pi);return pr.kind===0&&pr.d.faces.every(f=>/(^|\/)common\/origin$/i.test(f.tex));};
  const seen=P.filter(pi=>!org(pi)),mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(const pi of seen.length?seen:P){const b=edPrimBox(pi);if(!b)continue;for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],b.mn[k]);mx[k]=Math.max(mx[k],b.mx[k]);}}
  if(!(mn[0]<=mx[0]))throw new Error('nothing drawn to mirror');
  const a=edCornerSnap(mn),b=edCornerSnap(mx);return[0,1,2].map(k=>(a[k]+b[k])/2);}
// the editor's mirror x y z, and Modify's when brushes are selected: brushes, patches, whole
// brush entities (their origin keys too) and the point entities selected with them. One Undo
function edBrushMirror(k){
  const P=edRotPrims();if(!P.length)throw new Error('select a brush or a patch first (Shift+click adds more; terrain blocks can\'t be mirrored)');
  const terr=edTerrSelPis().length;if(terr)throw new Error('terrain blocks can\'t be mirrored: take '+(terr===1?'the terrain block':'the '+terr+' terrain blocks')+' out of the selection first (Shift+click)');
  if(modSelRefuse('Mirror'))return;
  const pts=modTurnEnts();
  const C=edMirrorMid(P),m=Math.round(C[k]*2000)/1000,lock=ED.lock!==false,keep=[...SEL],ops=[];
  for(const pi of P){const pr=edPrOfPi(pi),t=D.srcText.slice(pr.ts,pr.te);let ins;
    if(pr.kind===0){const fs=edMirrorFaces(edFaces(pr),k,m,lock);edCheck(fs);ins=edBrushText(fs);}
    else{const Q=edMirrorPatch(edPatchData(pr),k,m);edPatchCheck(Q);const q=edPatchParts(t);ins=t.slice(0,q.m0)+(edPatchSplice(t.slice(q.m0,q.m1),Q)||edPatchMatrix(Q))+t.slice(q.m1);}
    ops.push({at:pr.ts,del:t,ins:ins,sel:null});}
  edOriginOps(ops,v=>v.map((x,a)=>a===k?m-x:x));
  const nb=P.filter(pi=>SC.prims[pi].kind===0).length,np=P.length-nb,say=[];
  if(nb)say.push(nb===1?'1 brush':nb+' brushes');if(np)say.push(np===1?'1 patch':np+' patches');if(pts.length)say.push(pts.length===1?'1 entity':pts.length+' entities');
  const what=say.join(', ').replace(/, ([^,]*)$/,' and $1')+' mirrored across '+'xyz'[k]+(k===2?' (upside down)':'')+(P.length+pts.length>1?', together about their middle (one Undo)':'');
  const at=pts.map(x=>[x,x.ei]);
  edDoMany(ops,what);
  SEL.clear();for(const key of keep)SEL.add(key);selectionChanged();
  // (the rebuild after a brush change can let an untouched map entity's row go: take it again)
  if(at.length){for(const[m0,ei]of at){const x=MOD.ents.includes(m0)?m0:(ei!=null&&MAP.ents[ei]?modRowFor(ei):null);if(x)modMirrorRow(x,k,m);}
    modChanged(pts.some(modIsNode));}
  lineDirty=true;requestDraw();}
// ---- Merge: the selected brushes as few brushes as they can be ---------------------------
// Brushes that touch or overlap become one brush when together they fill one shape with no
// dent or gap in it (every corner of the shape round all of them is inside one of them), as
// MOHRadiant's CSG Merge does: two boxes side by side, a box with smaller ones inside or
// poking out flush. When all of them can't be one, every two (then every three) that can are
// made one, again and again until no more can, so what is left is as few brushes as it can be
// without cutting any: brushes that together have a notch (an L, a cross) stay as they are.
// Faces keep their textures; faces where two brushes met are gone. Only brushes of one entity
// (all the world's, or all one door's) with the same contents (solid, detail, clip, water...)
// are merged. Origin brushes, patches and terrain are left out. One Undo.
const ED_MERGE_MAX=64;        // brushes at most in one Merge (each pair is tried, then each three)
const ED_MERGE_TRIPLES=12;    // past this many brushes left, threes are not tried
const ED_MERGE_PIECES=200;    // pieces left uncovered past which a set is taken as not one shape
// whether two boxes {mn, mx} touch or overlap
function edMergeNear(a,b){for(let k=0;k<3;k++)if(a.mx[k]<b.mn[k]-0.01||b.mx[k]<a.mn[k]-0.01)return false;return true;}
// a brush's box from the scene (no faces worked out), or null
function edMergeBoxPi(pi){const r=SC.prims[pi];return r&&r.mins&&isFinite(r.mins[0])?{mn:r.mins,mx:r.maxs}:null;}
// what a brush is made of, as the compiler reads it from its first face (edContLead), and the
// way its faces are written (standard or brush primitives): brushes alike in this can be one
function edMergeSig(faces){
  const k=edContLead(faces),f=faces[k>0?k:0];
  return edContKind(f.cont)+'|'+edContShader(f.tex).sort().join(',')+'|'+(faces.some(x=>x.tm)?'bp':'std');}
// the one brush the face lists L make together, or null when they don't fill it
function edMergeTry(L){
  const V=[],all=[];
  for(const f of L){for(const v of brushGeom(f).V)V.push(v);for(const x of f)all.push(x);}
  let H;try{H=facesFromCorners(V,all);}catch(_e){return null;}
  const hv=edIxVol(H);if(!hv)return null;
  // together they hold less than it does: they can't fill it (the quick no, before any cutting)
  if(L.reduce((t,f)=>t+edIxVol(f),0)<hv*(1-1e-6)-1)return null;
  // what of it lies outside every one of them: nothing (or float dust) when they fill it; a
  // great many pieces left over means they don't, and stops the cutting there
  let left=[H];
  for(const C of L){const next=[];
    for(const K of left){const r=edIxCarve(K,C,'common/caulk');if(!r)return null;for(const q of r)next.push(q);}
    left=next;if(!left.length)break;if(left.length>ED_MERGE_PIECES)return null;}
  const dust=left.reduce((t,K)=>t+edIxVol(K),0);
  return dust<=Math.max(1,hv*1e-6)?H:null;}
// the merged brush's first face: the first brush's own lead face (its texture and contents),
// so the compiler reads the same contents from it
function edMergeLead(H,first){
  const k=edContLead(first),lead=first[k>0?k:0],words=edContShader(lead.tex).sort().join(',');
  let i=H.findIndex(f=>f.tex===lead.tex&&(f.cont|0)===(lead.cont|0));
  if(i<0)i=H.findIndex(f=>!/^common\//i.test(f.tex)&&edContShader(f.tex).sort().join(',')===words);
  if(i<0){i=0;H[0]=Object.assign({},H[0],{cont:lead.cont|0});}
  if(i>0){const f=H.splice(i,1)[0];H.unshift(f);}
  return H;}
// F: the brushes' face lists, in the order selected. Returns the groups left: {f: faces,
// src: the numbers in F of the brushes in it, first selected first}
function edMergeAll(F){
  let id=0,G=F.map((f,i)=>({f:f,src:[i],bb:edBounds(f),id:id++}));
  // the sets of groups already tried and found not to make one shape: never tried again
  // (a group made by a join is new, so the sets it is in are tried afresh)
  const failed=new Set();
  const join=ids=>{const key=ids.map(i=>G[i].id).sort((a,b)=>a-b).join(',');if(failed.has(key))return false;
    const H=edMergeTry(ids.map(i=>G[i].f));if(!H){failed.add(key);return false;}
    const src=[].concat(...ids.map(i=>G[i].src)).sort((a,b)=>a-b),g={f:H,src:src,bb:edBounds(H),id:id++};
    const keep=G.filter((_g,i)=>ids.indexOf(i)<0);keep.splice(Math.min(...ids),0,g);G=keep;return true;};
  if(G.length>1&&join(G.map((_g,i)=>i)))return G;
  let again=true;
  while(again&&G.length>1){again=false;
    for(let i=0;i<G.length&&!again;i++)for(let j=i+1;j<G.length&&!again;j++)
      if(edMergeNear(G[i].bb,G[j].bb)&&join([i,j]))again=true;
    if(again||G.length>ED_MERGE_TRIPLES)continue;
    // three that only make one shape together (an L filled in by a third)
    for(let i=0;i<G.length&&!again;i++)for(let j=i+1;j<G.length&&!again;j++)for(let k=j+1;k<G.length&&!again;k++){
      const n=(edMergeNear(G[i].bb,G[j].bb)?1:0)+(edMergeNear(G[i].bb,G[k].bb)?1:0)+(edMergeNear(G[j].bb,G[k].bb)?1:0);
      if(n>=2&&join([i,j,k]))again=true;}}
  return G;}
// whether Merge has a chance with the selection: 2 or more brushes of one entity (at most
// ED_MERGE_MAX), two of them touching or overlapping by their boxes. '' when it does, else why not
function edMergeWhyNot(pis){
  if(pis.length<2)return'Select 2 or more brushes first (Shift+click adds more).';
  if(pis.length>ED_MERGE_MAX)return'Merge works on up to '+ED_MERGE_MAX+' brushes at a time.';
  if(new Set(pis.map(pi=>SC.prims[pi].ent)).size>1)return'The brushes must all be the world\'s, or all one entity\'s.';
  const B=pis.map(edMergeBoxPi);if(B.some(b=>!b))return'';
  for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++)if(edMergeNear(B[i],B[j]))return'';
  return'None of the selected brushes touch or overlap.';}
function edBrushMerge(){
  const pis=edSelBrushPis(),why=edMergeWhyNot(pis);
  if(why)throw new Error('Merge: '+why);
  const F=pis.map(pi=>edFaces(edPrOfPi(pi)));
  if(new Set(F.map(edMergeSig)).size>1)throw new Error('Merge: the brushes aren\'t all made of the same (solid, detail, clip, water...) or have their faces written two ways: only brushes alike are merged');
  const G=edMergeAll(F);
  if(G.length===F.length){flash('Merge: nothing merged: no two of them fill one shape together with no dent or gap (an L or a cross stays as it is)');return;}
  const ops=[];
  for(const g of G){
    const pr0=edPrOfPi(pis[g.src[0]]),old0=D.srcText.slice(pr0.ts,pr0.te);
    if(g.src.length===1){ops.push({at:pr0.ts,del:old0,ins:old0,sel:null});continue;}   // left as it was, still selected
    const H=edMergeLead(g.f,F[g.src[0]]);edCheck(H);
    ops.push({at:pr0.ts,del:old0,ins:edBrushText(H),sel:null});
    for(const i of g.src.slice(1)){const pr=edPrOfPi(pis[i]);ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:'',sel:null});}}
  const left=G.filter(g=>g.src.length===1).length;
  edDoMany(ops,'Merged '+F.length+' brushes into '+G.length+(G.length===1?' brush':' brushes')+
    (left?' ('+left+' left as '+(left===1?'it was: it':'they were: they')+' make no one shape with the others)':''));
  edSelectOpBrushes(ops);}
function edBrushToolsHtml(){
  const n=edSelBrushPis().length;if(!n)return'';
  const g=gridSize();
  // "brush" whatever the count, so Merge fits on the line
  return edRow('brush '+
    edSel('edSplitAx',[['x','in half across x'],['y','in half across y'],['z','in half across z'],['xy','in 4 (x and y)'],['xz','in 4 (x and z)'],['yz','in 4 (y and z)'],['xyz','in 8']],ED.splitAx||'x')+
    edBtn('bEdSplit2','Split','Cut the selected brush'+(n>1?'es':'')+' through the middle of '+(n>1?'each':'its')+' box, as chosen; each piece is its own brush (a frustum split in half across x is a three-sided ramp, in 4 across x and y four outer corner ramps)')+
    edMergeBtnHtml())+
    edRow('top '+edBtn('bEdTopM','−','Narrow the top: its corners '+g+' (the grid step) nearer its middle each side; past nothing it becomes a point')+edBtn('bEdTopP','+','Widen the top: its corners '+g+' further out each side; a point opens into a square')+
      ' base '+edBtn('bEdBaseM','−','Narrow the base the same way')+edBtn('bEdBaseP','+','Widen the base the same way')+
      ' mirror '+['x','y','z'].map((a,k)=>edBtn('bEdMir'+'XYZ'[k],a,'Mirror across '+a+(k===2?' (upside down)':'')+', through the middle of everything selected: brushes, patches and entities change sides together. Each face keeps its own texture, mirrored with it while Texture lock is on')).join(''));}
const ED_MERGE_TIP='Merge: make the selected brushes one brush, where together they fill one shape with no dent or gap (boxes side by side, a brush inside another or poking out flush). When they can\'t all be one, those that can are merged, so as few brushes as possible are left; brushes that together make an L or a cross stay as they are. Faces keep their textures. Brushes of one entity with the same contents only. One Undo';
function edMergeBtnHtml(){
  const why=edMergeWhyNot(edSelBrushPis());
  return'<button class="sm" id="bEdMerge"'+(why?' disabled':'')+' title="'+esc(ED_MERGE_TIP+(why?'\n\n'+why:''))+'">Merge</button>';}
// on or off as the selection changes (2 or more brushes of one entity, two of them touching)
function edMergeSync(){
  const b=$('bEdMerge');if(!b)return;
  const why=edMergeWhyNot(edSelBrushPis());b.disabled=!!why;b.title=ED_MERGE_TIP+(why?'\n\n'+why:'');}
function edBrushToolsBind(){
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=edRun(fn);};
  const sa=$('edSplitAx');if(sa)sa.onchange=()=>{ED.splitAx=sa.value;};
  on('bEdSplit2',()=>edBrushSplit(ED.splitAx||'x'));
  on('bEdMerge',edBrushMerge);
  on('bEdTopM',()=>edBrushTaper(true,false));on('bEdTopP',()=>edBrushTaper(true,true));
  on('bEdBaseM',()=>edBrushTaper(false,false));on('bEdBaseP',()=>edBrushTaper(false,true));
  on('bEdMirX',()=>edBrushMirror(0));on('bEdMirY',()=>edBrushMirror(1));on('bEdMirZ',()=>edBrushMirror(2));}
// ---- the shape just made follows its settings while it stays selected ---------------------
// Every setting under Draw brush also changes the shape last made: it is built again from the
// same drag and the text the draw added is rewritten, so it stays one Undo step (once saved or
// compiled, the first change after it is a step of its own). Only while nothing else has been
// done since and all of it is still selected; otherwise a setting is for the next shape, and a
// note says so
function edPiecesText(f,n0){
  const L=f.faces?[['brush',edBrushText(f.faces)]]:f.brushes?f.brushes.map(b=>['brush',edBrushText(b)]):(f.patches||[f.patch]).map(P=>['patch',edPatchText(P)]);
  return{n:L.length,text:L.map((t,k)=>'// '+t[0]+' '+(n0+k)+' (Map Editor)\n'+t[1]+'\n').join('')};}
function edPiecesCheck(f){
  if(f.brushes&&!f.brushes.length)throw new Error('nothing would be left of it: leave less out');
  for(const b of f.faces?[f.faces]:f.brushes||[]){edCheck(b);
    // (the compiler stops at 300 sides in one brush, bevel planes and all)
    if(b.length>ED_MAX_FACES)throw new Error('that is '+b.length+' faces in one brush, and '+ED_MAX_FACES+' is the most: use fewer sides or rows');}
  for(const P of f.patches||(f.patch?[f.patch]:[]))edPatchCheck(P);}
const ED_MAX_FACES=256;
// the pieces a draw added, by their place in the entity
function edSelectPieces(ent,nb0,n){
  SEL.clear();lastHit=null;
  for(let k=0;k<n;k++){const pi=SC.prims.findIndex(p=>p.ent===ent&&p.bn===nb0+k);if(pi>=0)SEL.add(edKeyOfPrim(pi));}
  selectionChanged();lineDirty=true;requestDraw();}
function edMadeSelected(L){
  if(SEL.size!==L.count)return false;
  for(let k=0;k<L.count;k++){const pi=SC.prims.findIndex(p=>p.ent===L.ent&&p.bn===L.nb0+k);if(pi<0||!SEL.has(edKeyOfPrim(pi)))return false;}
  return true;}
const edMadeSig=()=>JSON.stringify([ED_SIDED[ED.shape]?ED.sides:0,ED.drot||0,(ED_SP[ED.shape]||[]).map(d=>spv(d[0]))]);
// the shape a setting would change now, or null. The last edit must be that very draw: brushes
// added after an Undo can have the same numbers
function edMadeLive(){
  const L=ED.lastMade;
  return L&&L.shape===ED.shape&&ED.all[ED.n-1]===L.op&&ED.all.length===ED.n&&MOD.undo.length===L.undo&&!ED.carry&&edMadeSelected(L)?L:null;}
let _edRmkT=0,_edRmkMs=0;
// typing and held keys wait for a rest, longer on a map that takes long to build again
function edRemakeSoon(now){
  clearTimeout(_edRmkT);_edRmkT=0;
  if(now)edRun(edShapeRemake)();
  else _edRmkT=setTimeout(()=>{_edRmkT=0;edRun(edShapeRemake)();},Math.max(300,Math.min(1500,2*_edRmkMs)));}
function edRemakeFlush(){if(_edRmkT)edRemakeSoon(true);}
function edShapeRemake(){
  const L=ED.lastMade;if(!L||L.shape!==ED.shape||EDDRAG)return;
  const turned=ED.drot;ED.drot=L.drag.drot;
  const sig=edMadeSig();if(sig===L.sig){ED.drot=turned;return;}
  if(!edMadeLive()){ED.drot=turned;
    const nm=edShapeName(),there=ED.all[L.n-1]===L.op&&ED.n>=L.n;
    flash('Set for the next '+nm+': the one you made '+(!there?'was undone':ED.n===L.n&&MOD.undo.length===L.undo&&!ED.carry?'is not selected any more (select all of it to change it)':'can\'t follow its settings once something else was changed (Undo that first)'));return;}
  const t0=performance.now(),name=edShapeName(),box=$('edTex'),typed=box?box.value:'';
  let ins,n;
  try{EDDRAG=Object.assign({},L.drag);if(box)box.value=L.tex;
    const f=edDrawShape().f;edPiecesCheck(f);const T=edPiecesText(f,L.nb0);ins=T.text;n=T.n;}
  catch(err){throw new Error(err.message+' (the '+name+' stays as it was)');}
  finally{EDDRAG=null;ED.drot=turned;if(box)box.value=typed;}
  if(ED.crlf)ins=ins.replace(/\r?\n/g,'\r\n');
  const old=ED.all[ED.n-1],saved=ED.saved===ED.n;let op=Object.assign({},old,{ins:ownStr(ins)});
  // the field being typed in keeps the keyboard and its caret through the new panel
  const at=document.activeElement,id=at&&at.getAttribute&&(at.getAttribute('data-edsp')||(at.id==='edSides'?'edSides':'')),keep=id&&at.type==='text'?[at.value,at.selectionStart,at.selectionEnd]:null;
  if(saved){edDo(old.at,old.ins,ins,old.sel,name);op=ED.all[ED.n-1];L.n=ED.n;L.undo=MOD.undo.length;}
  else{edTextApply(old,true);
    try{edTextApply(op,false);}catch(err){edTextApply(old,false);throw err;}
    ED.all[ED.n-1]=op;}
  L.op=op;L.sig=sig;L.count=n;
  // (what was worked out from the shape as it was, kept by the number of changes)
  edTrimCache=null;edRotCache=null;
  if(!saved)edRebuild(op.sel);
  edSelectPieces(L.ent,L.nb0,n);modChanged(true);
  if(ED.match)edMatchEnd();      // it holds the brushes as they were
  const x=id&&(id==='edSides'?$(id):document.querySelector('[data-edsp="'+id+'"]'));
  if(x&&x!==document.activeElement){x.focus();if(keep){x.value=keep[0];x.setSelectionRange(keep[1],keep[2]);}}
  edShapeParamsSync();
  _edRmkMs=performance.now()-t0;
  flash(name[0].toUpperCase()+name.slice(1)+' rebuilt'+(n>1?': '+n+(op.ins.indexOf('patchDef2')>=0?' patches':' brushes'):''));}
function edDrawMake(){
  const d=EDDRAG,R=edDrawShape(),b=R.b,f=R.f;edPiecesCheck(f);EDDRAG=null;edShow();
  const tex=($('edTex')&&$('edTex').value)||'',n0=ED.n;
  const sz=[0,1,2].map(k=>b.mx[k]-b.mn[k]),at=d.slope?edSlopeW(d.slope,b.mn):b.mn;
  const ent=ED.sel&&ED.sel.ei>0&&!isWorldlike(ED.sel.ei)&&ED.into?ED.sel.ei:0,nb0=MAP.ents[ent].prims.length;
  const size=sz.map(fmt).join(' x '),where=(d.slope?' on the slope':'')+' at '+at.map(fmt).join(' ');
  if(f.faces)edAddBrush(ent,f.faces,'New '+(ED.shape==='box'?'brush':edShapeName())+' '+size+where);
  else if(f.brushes)edAddBrushes(ent,f.brushes,'New '+edShapeName()+' ('+f.brushes.length+' brushes) '+size+where);
  else if(f.patches)edAddPatches(f.patches,'New '+edShapeName()+' ('+f.patches.length+' patches) '+size,ent);
  else edAddBlock(ent,edPatchText(f.patch),'patch','New '+edShapeName()+' '+size);
  // (an origin brush that also moved its entity's origin key took two changes: not followed)
  ED.lastMade=null;
  if(ED.shape!=='freehand'&&ED.n===n0+1){const L=ED.lastMade={shape:ED.shape,drag:{kind:'draw',phase:'height',a:d.a,b:d.b,c:d.c,ax:d.ax,s:d.s,depth:d.depth,slope:d.slope,mid:d.mid,cube:d.cube,way:d.way,drot:ED.drot||0},
      tex:tex,ent:ent,nb0:nb0,count:edPiecesText(f,nb0).n,sig:edMadeSig(),op:ED.all[ED.n-1],n:ED.n,undo:MOD.undo.length};
    if(!edMadeSelected(L))edSelectPieces(ent,nb0,L.count);}
  edShapeUsed(ED.shape);edPanel();}

// ---- Resize with Grid off: flush with what is beside it, finer steps close up -----------------
// Walls are often not on whole units (2148.176, or a slanted one anywhere), so a face, corner or
// edge pulled in whole units stops short of them or goes past. With Grid off a pull lands exactly
// on the brush beside it when that is nearer than the next step, and the steps get smaller as the
// view gets closer. With Grid on everything lands on the grid only.
const RS_PX=6;                // pixels round a neighbour's face or corner in which a pull lands on it
const RS_TILT=1;              // units: a neighbour's face leaning from the pulled one by less still counts
// how many pixels a unit along dir is on the screen at P
function rsPpu(P,dir){const a=project(P),b=project(vadd(P,dir));return a&&b?Math.hypot(b[0]-a[0],b[1]-a[1]):0;}
function rsStep(ppu){return GRID.on?gridSize():ppu>=40?0.125:ppu>=20?0.25:ppu>=10?0.5:1;}
function rsRound(v,ppu){const g=rsStep(ppu);return Math.round(v/g)*g;}
// how near (in units) a pull must come to a neighbour to land on it. Never past the middle between
// two whole units from far off, so the other steps can all still be reached
function rsReach(ppu){const px=ppu>1e-6?RS_PX/ppu:1e9;return Math.min(px,0.5);}
// the faces of the other brushes shown whose bounds touch the box mn to mx:
// [{f, pi, n, d, V}], V the face's corners
function rsFaces(pr,mn,mx){
  const out=[];
  for(let pi=0;pi<SC.prims.length;pi++){const p=SC.prims[pi];if(p.kind!==0||!isFinite(p.mins[0]))continue;
    if([0,1,2].some(k=>p.mins[k]>mx[k]||p.maxs[k]<mn[k])||edPrOfPi(pi)===pr)continue;
    let seen=!faceVis;for(let f=p.f0;f<p.f1&&!seen;f++)seen=!!faceVis[f];
    if(!seen)continue;
    for(let f=p.f0;f<p.f1;f++){const P=SC.facePlane[f];if(!P||SC.faceVN[f]<3)continue;
      const V=[];for(let i=SC.faceV0[f],e=i+SC.faceVN[f];i<e;i++)V.push([SC.pos[i*3],SC.pos[i*3+1],SC.pos[i*3+2]]);
      out.push({f:f,pi:pi,n:[P[0],P[1],P[2]],d:P[3],V:V});}}
  return out;}
function rsBox(V,g){const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const v of V)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],v[k]-g);mx[k]=Math.max(mx[k],v[k]+g);}return[mn,mx];}
const rsMeet=(a,b)=>[0,1,2].every(k=>a[0][k]<=b[1][k]&&a[1][k]>=b[0][k]);
function rsName(pi){const r=SC.prims[pi];return(isWorldlike(r.ent)?'':entName(r.ent)+' ')+'brush '+r.bn;}
// the outline of the face a pull is flush with, green
function rsMark(H,f){const V=[];for(let i=SC.faceV0[f],e=i+SC.faceVN[f];i<e;i++)V.push([SC.pos[i*3],SC.pos[i*3+1],SC.pos[i*3+2]]);
  V.forEach((v,i)=>segPush(H,v,V[(i+1)%V.length],C_GOOD));}
// the nearest of the places L ([{t, ...}]) to t within reach, when no step is nearer; or null
function rsPick(L,t,ppu){let b=null,bd=rsReach(ppu);for(const c of L){const d=Math.abs(c.t-t);if(d<=bd){bd=d;b=c;}}return b;}
// where the face W (its corners) with outward normal n, pulled along n, comes to lie on the plane of a
// face beside it: [{t, f, pi, p}]. p: three points of that face as the .map has them, in the order
// that faces the pulled one's way: taken over, so the two lie on the very same plane
function rsFlushFaces(pr,W,n){
  const far=1024,all=rsBox(W.concat(W.map(v=>vadd(v,vscale(n,far))),W.map(v=>vadd(v,vscale(n,-far)))),16),out=[];
  for(const q of rsFaces(pr,all[0],all[1])){
    const c=vdot(q.n,n);if(Math.abs(c)<0.9999)continue;
    const T=W.map(v=>(q.d-vdot(q.n,v))/c),lo=Math.min(...T),hi=Math.max(...T);if(hi-lo>RS_TILT)continue;
    let t=(lo+hi)/2;if(!rsMeet(rsBox(W.map(v=>vadd(v,vscale(n,t))),16),rsBox(q.V,0)))continue;
    let p=null;try{p=edFacesDrawn(q.pi)[SC.faceSide[q.f]].p.slice();}catch(_e){continue;}
    const pl=p&&planeOf({p:p});if(!pl||q.V.some(v=>Math.abs(vdot(pl,v)-pl[3])>0.05))continue;
    if(c<0)p=p.slice(6,9).concat(p.slice(3,6),p.slice(0,3));
    if(hi-lo<0.002)t=Math.round(t*1e5)/1e5;
    if(!out.some(o=>Math.abs(o.t-t)<0.0004))out.push({t:t,f:q.f,pi:q.pi,p:p});}
  return out;}
// the same for corners, edges and patch points dragged: pts, the points that move together
function rsNear(pr,pts){
  const S={hit:null,lines:new Map(),cuts:new Map()};
  // along a line: where one of the points meets a neighbour's face
  S.along=dir=>{const key=dir.map(v=>v.toFixed(6)).join(' ');let L=S.lines.get(key);if(L)return L;L=[];S.lines.set(key,L);
    const b=rsBox(pts.concat(pts.map(v=>vadd(v,vscale(dir,512))),pts.map(v=>vadd(v,vscale(dir,-512)))),1);
    for(const q of rsFaces(pr,b[0],b[1])){const c=vdot(q.n,dir);if(Math.abs(c)<0.05)continue;const B=rsBox(q.V,1);
      for(const v of pts){const t=(q.d-vdot(q.n,v))/c,x=vadd(v,vscale(dir,t));
        if(Math.abs(t)<=512&&rsMeet([x,x],B)&&!L.some(o=>Math.abs(o.t-t)<0.0004))L.push({t:Math.round(t*1e5)/1e5,f:q.f,pi:q.pi});}}
    return L;};
  // across the plane x[ax] = v: the outlines the neighbours have where it cuts them, [{a, b, f, pi}]
  S.cut=(ax,v)=>{const key=ax+' '+v;let L=S.cuts.get(key);if(L)return L;L=[];S.cuts.set(key,L);
    const mn=pts[0].map(x=>x-1024),mx=pts[0].map(x=>x+1024);mn[ax]=v-0.01;mx[ax]=v+0.01;
    for(const q of rsFaces(pr,mn,mx)){
      if(Math.abs(q.n[ax])>0.99999)continue;         // (a face lying in the plane: its neighbours' cuts are its edges)
      const X=[];q.V.forEach((a,i)=>{const b=q.V[(i+1)%q.V.length],da=a[ax]-v,db=b[ax]-v;
        if(Math.abs(da)<0.01)X.push(a);else if(da*db<0&&Math.abs(db)>=0.01)X.push(vadd(a,vscale(vsub(b,a),da/(da-db))));});
      if(X.length<2)continue;let a=X[0],b=X[1],w=-1;for(const p of X)for(const o of X){const l=vlen3(vsub(p,o));if(l>w){w=l;a=p;b=o;}}
      if(w>0.05)L.push({a:a,b:b,f:q.f,pi:q.pi,n:q.n,d:q.d});}
    return L;};
  return S;}
// a point pulled along dir by t: how far it goes
function rsAlong(P0,dir,t,S){
  if(S)S.hit=null;const ppu=rsPpu(vadd(P0,vscale(dir,t)),dir);
  if(!GRID.on&&S){const c=rsPick(S.along(dir),t,ppu);if(c){S.hit=c;return c.t;}}
  return rsRound(t,ppu);}
// a point dragged across the plane x[ax] = v to q: onto a neighbour's corner or along its side
// when the mouse is on it, else the nearest step
function rsAcross(q,ax,S,mx,my){
  const u=(ax+1)%3,w=(ax+2)%3,pu=rsPpu(q,AXV(u)),pw=rsPpu(q,AXV(w)),out=q.slice();
  if(S)S.hit=null;
  if(!GRID.on&&S){const L=S.cut(ax,q[ax]),r=rsReach(Math.min(pu,pw)),tidy=v=>Math.round(v*1000)/1000;let b=null,bd=r*1.5;
    for(const s of L)for(const p of[s.a,s.b]){const d=Math.hypot(p[u]-q[u],p[w]-q[w]);if(d<bd){bd=d;b={f:s.f,pi:s.pi,at:p};}}
    if(b){S.hit=b;out[u]=tidy(b.at[u]);out[w]=tidy(b.at[w]);return out;}
    bd=r;let s0=null;for(const s of L){const du=s.b[u]-s.a[u],dw=s.b[w]-s.a[w],l2=du*du+dw*dw;if(l2<1e-9)continue;
      const k=((q[u]-s.a[u])*du+(q[w]-s.a[w])*dw)/l2;if(k<0||k>1)continue;const d=Math.abs((q[u]-s.a[u])*dw-(q[w]-s.a[w])*du)/Math.sqrt(l2);if(d<bd){bd=d;s0=s;}}
    // along the side in steps, the other coordinate worked out from the face's plane
    if(s0){const long=Math.abs(s0.b[u]-s0.a[u])>=Math.abs(s0.b[w]-s0.a[w])?u:w,o=long===u?w:u;
      out[long]=rsRound(q[long],long===u?pu:pw);out[o]=tidy((s0.d-s0.n[ax]*q[ax]-s0.n[long]*out[long])/s0.n[o]);
      if(isFinite(out[o])){S.hit=s0;return out;}out[o]=q[o];}}
  out[u]=rsRound(q[u],pu);out[w]=rsRound(q[w],pw);return out;}

// ---- Resize: pull one face of a brush ---------------------------------------------------------
// e: the press (Ctrl+Shift grows or shrinks the whole face, Ctrl pulls it with the opposite one)
function edResizeDown(x,y,e){
  edTurnStop(x,y);
  const h=edHit(x,y),q=edPrimOfHit(h);if(!q)return false;
  edSelectHit(h);
  if(q.kind!==0){flash('Resize pulls brush faces. A patch: drag its control points, or ⇕ Trim makes a pipe or wire longer or shorter; a terrain block: Terrain or Exact values');return true;}
  const ctrl=!!(e&&(e.ctrlKey||e.metaKey));
  if(ctrl&&e.shiftKey)return edScaleFaceDown(x,y,null,h,q);
  const faces=edFaces(q.pr),k=q.side,pl=planeOf(faces[k]);if(!pl)return true;
  const n=pl.slice(0,3),P0=h.point||[0,0,0];
  const d={kind:'face',k:k,n:n,P0:P0,faces:faces,dist:0,ok:true};
  // faces lying on the same plane as the one pulled (a brush that was reshaped can keep a second
  // face on a wall) move with it, or the pull would do nothing
  const twins=faces.map((f,i)=>{const o=planeOf(f);if(i===k)return true;if(!o||vdot(o,pl)<0.99999)return false;
    const m=[0,1,2].map(c=>(f.p[c]+f.p[3+c]+f.p[6+c])/3);return Math.abs(pl[0]*m[0]+pl[1]*m[1]+pl[2]*m[2]-pl[3])<0.1;});
  // Ctrl: the face facing the other way across the brush goes out (or in) by the same distance, so the
  // brush grows or shrinks from its middle; the nearest such face when there are several
  let opp=-1,no=null;
  if(ctrl){let gap=1e9;faces.forEach((f,j)=>{if(j===k)return;const o=planeOf(f);if(!o||vdot(o,pl)>-0.99999)return;
    const gp=Math.abs(o[3]+pl[3]);if(gp<gap){gap=gp;opp=j;no=o.slice(0,3);}});}
  // (at: flush with a neighbour, whose three points the face takes over)
  const make=(v,at)=>{const fs=edFaces(q.pr);fs.forEach((f,j)=>{if(twins[j]){if(at){const was=f.p;f.p=at.p.slice();edKeepAxis(f,was);}else edShiftFace(f,vscale(n,v));}
    if(j===opp)edShiftFace(f,vscale(no,v));});return fs;};
  // Like Move, the face is snapped to where it ends up: a face lying off the grid is brought onto it by the
  // first pull and stays on it (only on a face that faces along an axis; a slanted one snaps its pull)
  const ax=[0,1,2].find(i=>Math.abs(n[i])>0.9999),f0=ax!=null?faces[k].p[ax]:0;
  const land=t=>ax==null||!GRID.on?snapV(t):Math.round((snapV(f0+t*n[ax])-f0)*n[ax]*1000)/1000;
  // Grid off: the places where the face is flush with one beside it, found once per drag; closer than
  // whole units the steps are places on the map (halves, quarters, eighths), not distances
  let near=null;
  const beside=()=>{if(near)return near;near=[];try{const w=edCheck(faces).ws[k],W=[];if(w)for(let i=0;i<w.length;i+=3)W.push([w[i],w[i+1],w[i+2]]);if(W.length>2)near=rsFlushFaces(q.pr,W,n);}catch(err){console.error(err);}return near;};
  d.move=(mx,my)=>{const t=rayLineT(mx,my,P0,n),ppu=GRID.on?0:rsPpu(vadd(P0,vscale(n,t)),n);d.at=null;
    if(!GRID.on&&Math.abs(t)>1e-9)d.at=rsPick(beside(),t,ppu);
    d.dist=d.at?d.at.t:GRID.on||rsStep(ppu)===1?land(t):ax!=null?Math.round((rsRound(f0+t*n[ax],ppu)-f0)*n[ax]*1000)/1000:rsRound(t,ppu);
    if(d.at&&Math.abs(d.dist)<0.0004)d.at=null;       // (it is there already)
    d.out=make(d.dist,d.at);let ok=true;try{edCheck(d.out);}catch(_e){ok=false;}d.ok=ok;
    const H=[];facesEdges(H,ok?d.out:faces,ok?C_HOT():C_BAD);if(ok&&d.at)rsMark(H,d.at.f);edShow(H,null,true);
    flash(ok?'face '+(opp>=0?'and the opposite face ':'')+(d.dist>=0?'out ':'in ')+fmt(Math.abs(d.dist))+(d.at?', flush with '+rsName(d.at.pi):''):'that would turn the brush inside out');};
  d.up=()=>{EDDRAG=null;edShow();if(!d.dist||!d.ok)return;edSetFaces(d.out,'Face '+k+(opp>=0?' and the opposite face':'')+(d.dist>0?' pulled out ':' pushed in ')+fmt(Math.abs(d.dist))+(d.at?', flush with '+rsName(d.at.pi):''));};
  EDDRAG=d;return true;}

// ---- Move: slide a brush, patch or terrain block ----------------------------------------------
// Move with Shift: a click (no drag) adds the brush to the selection or takes it out, as
// with Select; a Shift+drag still moves up and down
// Resize, Clip and Terrain likewise: Shift+click (no drag) adds what is under the mouse to the
// selection or takes it out; a Shift+drag is the tool's own (down: the tool's press)
// With Resize, Ctrl held with Shift reaches the tool, for its Ctrl+Shift drags
function edShiftPick(x,y,e,terr,down){
  const keepCtrl=ED.tool==='resize';
  if(!e.shiftKey)return down(x,y,e);
  const h=terr?edTerrHit(x,y):edHit(x,y),q=edPrimOfHit(h);if(!q)return false;
  const k=keyOfHit(h),d={kind:'shiftpick',inner:null};
  d.move=(mx,my,ev)=>{
    if(!d.inner){if(Math.abs(mx-x)+Math.abs(my-y)<5)return;
      EDDRAG=null;down(x,y,{shiftKey:true,altKey:e.altKey,ctrlKey:!!keepCtrl&&!!e.ctrlKey,metaKey:!!keepCtrl&&!!e.metaKey});d.inner=EDDRAG;EDDRAG=d;if(!d.inner)return;}
    d.inner.move(mx,my,ev);};
  d.up=(mx,my,ev)=>{
    if(d.inner){EDDRAG=d.inner;return d.inner.up(mx,my,ev);}
    EDDRAG=null;if(!k)return;
    if(SEL.has(k))SEL.delete(k);else SEL.add(k);
    lastHit=h;selectionChanged();
    flash(SEL.size+' selected (Shift+click adds or takes out; Esc lets go of them all)');};
  EDDRAG=d;return true;}
function edMoveDown(x,y,e){
  if(!e.shiftKey)return edMoveDown0(x,y,e);
  const h=edHit(x,y),q=edPrimOfHit(h);if(!q||!h.point)return false;
  const k=keyOfHit(h),d={kind:'shiftpick',inner:null};
  d.move=(mx,my,ev)=>{
    if(!d.inner){if(Math.abs(mx-x)+Math.abs(my-y)<5)return;
      EDDRAG=null;edMoveDown0(x,y,{shiftKey:true,altKey:e.altKey,ctrlKey:false,metaKey:false});d.inner=EDDRAG;EDDRAG=d;if(!d.inner)return;}
    d.inner.move(mx,my,ev);};
  d.up=(mx,my,ev)=>{
    if(d.inner){EDDRAG=d.inner;return d.inner.up(mx,my,ev);}
    EDDRAG=null;if(!k)return;
    if(SEL.has(k))SEL.delete(k);else SEL.add(k);
    lastHit=h;selectionChanged();};
  EDDRAG=d;return true;}
// Move snaps where the thing ends up, not how far it went: the low corner of what is moved lands
// on the grid, so a brush drawn off the grid is brought onto it by the first move and stays on
// it. The bounds' low corner of those brushes and patches, or null.
function edMoveLow(pis){
  const lo=[Infinity,Infinity,Infinity];
  for(const pi of pis){const b=edPrimBox(pi);if(!b)continue;for(let k=0;k<3;k++)if(b.mn[k]<lo[k])lo[k]=b.mn[k];}
  return lo.every(isFinite)?lo:null;}
// the offset for a drag of `raw` units from that low corner, ending on the grid (sn is the snap)
function edMoveSnapped(lo,raw,sn){
  return[0,1,2].map(k=>lo?Math.round((sn(lo[k]+raw[k])-lo[k])*1000)/1000:sn(raw[k]));}
// the offset along normal n for the mouse at mx, my (pressed at P0): on a face that faces along
// an axis the low corner lands on the grid, as a Move across does; on a slant, whole steps along it
function edMoveAlong(n,low,P0,mx,my,t0){
  const t=rayLineT(mx,my,P0,n)-(t0||0),ax=[0,1,2].find(k=>Math.abs(n[k])>0.9999);
  if(ax!=null){const raw=[0,0,0],o=[0,0,0];raw[ax]=n[ax]*t;o[ax]=low?edMoveSnapped(low,raw,snapV)[ax]:snapV(raw[ax]);return o;}
  const st=snapV(t);return n.map(v=>Math.round(v*st*1000)/1000);}
// Move's held keys (moveMode, the same as Modify's placing), read on every mouse move and when a
// key goes down or up, so they can change during one drag. S holds the drag: P0 the point
// pressed, P that point carried along to where the drag is now when the keys last changed,
// base the offset then (each way starts from there, so nothing jumps), low the bounds' low
// corner (snapping), tall their height (a stack), terr for terrain (only across, in 64s).
function edMoveState(h,low,terr,tall){return{P0:h.point.slice(),P:h.point.slice(),base:[0,0,0],off:[0,0,0],h:h,low:low,terr:!!terr,tall:tall||0,mode:null,n:null};}
function edMoveSolve(S,mx,my,e){
  let m=moveMode(e||{});
  if(S.terr&&m!=='axis')m='';                          // terrain: across only (Ctrl+Shift: one axis)
  if(m==='normal'&&!S.n){try{S.n=hitNormal(S.h);}catch(_e){S.n=null;}if(!S.n)m='';}
  if(m!==S.mode){
    // a change: from where it is now, measured from where the mouse is now (S.z0 a point on
    // the new plane, S.t0 how far along the new line), so it carries on without a jump. The
    // first way, at the press, is measured from the point pressed.
    S.z0=null;S.t0=0;
    if(S.mode!==null){S.base=S.off.slice();S.P=[0,1,2].map(k=>S.P0[k]+S.off[k]);
      if(m==='up'||m==='normal'){const t=rayLineT(mx,my,S.P,m==='up'?[0,0,1]:S.n);S.t0=isFinite(t)?t:0;}
      else if(m!=='stack')S.z0=rayPlane(mx,my,[0,0,1],S.P[2]);}
    S.mode=m;if(m)flash(MOVE_MODE_TXT[m]);}
  const B=S.base,lo=S.low?S.low.map((v,k)=>v+B[k]):null,P=S.P;let o;
  if(m==='stack'){
    // over where it started: up or down by whole heights of itself, else to the grid
    let t=rayLineT(mx,my,S.P0,[0,0,1]);if(!isFinite(t))t=0;
    let r=stackSnap(t,S.tall,S.P0);if(r==null)r=S.low?edMoveSnapped(S.low,[0,0,t],snapV)[2]:snapV(t);
    return S.off=[0,0,r];}
  if(m==='normal')o=edMoveAlong(S.n,lo,P,mx,my,S.t0);
  else if(m==='up'){const t=rayLineT(mx,my,P,[0,0,1])-S.t0;if(!isFinite(t))return null;o=[0,0,lo?edMoveSnapped(lo,[0,0,t],snapV)[2]:snapV(t)];}
  else{
    // across, the mouse read at the height it had when the keys changed (where the cursor
    // was); Alt+Shift then puts it back at the height it started at
    const p=rayPlane(mx,my,[0,0,1],P[2]);if(!p)return null;
    const Z=S.z0||P;let raw=[p[0]-Z[0],p[1]-Z[1],0];if(m==='axis')raw=axisOnly(raw);
    const sn=S.terr?(v=>Math.round(v/64)*64):snapV;
    o=lo?edMoveSnapped(lo,raw,sn):raw.map(sn);o[2]=m==='start'?-B[2]:0;
    if(m==='axis'){if(raw[0])o[1]=0;else o[0]=0;}}
  return S.off=[0,1,2].map(k=>Math.round((B[k]+o[k])*1000)/1000);}
// a key going down or up during a Move drag shows the new way at once, without waiting for the mouse
let edMoveXY=null;
function edMoveKey(e){
  if(e.key!=='Shift'&&e.key!=='Control'&&e.key!=='Alt'&&e.key!=='Meta')return;
  const d=EDDRAG&&EDDRAG.kind==='shiftpick'?EDDRAG.inner:EDDRAG;
  if(!d||d.kind!=='move'||!edMoveXY)return;
  if(e.key==='Alt')e.preventDefault();               // or the window's menu takes the keyboard
  if(e.repeat)return;
  try{d.move(edMoveXY[0],edMoveXY[1],e);}catch(err){flash(err.message);}}
window.addEventListener('keydown',edMoveKey,true);
window.addEventListener('keyup',edMoveKey,true);
const edMoveTxt=S=>S.mode?' ('+MOVE_MODE_TXT[S.mode]+')':'';
function edMoveDown0(x,y,e){
  edTurnStop(x,y);
  const h=edHit(x,y),q=edPrimOfHit(h);if(!q||!h.point)return false;
  if(edMoveSelDown(h,q,e))return true;
  edSelectHit(h);
  const step=q.kind===2?64:0;
  const d={kind:'move',q:q,off:[0,0,0]};
  const low=step?null:edMoveLow([q.pi]),bx=edPrimBox(q.pi);
  const S=edMoveState(h,low,!!step,bx?bx.mx[2]-bx.mn[2]:0);
  d.move=(mx,my,ev)=>{
    edMoveXY=[mx,my];const o=edMoveSolve(S,mx,my,ev);if(!o)return;
    d.off=o;const H=[],c=C_HOT();
    if(q.kind===0)facesEdges(H,edMoveFaces(edFaces(q.pr),o,false),c);
    else if(q.kind===1){const P=edPatchData(q.pr);for(let i=0;i<P.pts.length;i+=5){P.pts[i]+=o[0];P.pts[i+1]+=o[1];P.pts[i+2]+=o[2];}edNetEdges(H,P,c);}
    else{const t=q.pr.d,x0=t.org[0]+o[0],y0=t.org[1]+o[1],z=t.org[2],X=(t.W-1)*64,Y=(t.H-1)*64;
      const A=[x0,y0,z],B=[x0+X,y0,z],C=[x0+X,y0+Y,z],D2=[x0,y0+Y,z];segPush(H,A,B,c);segPush(H,B,C,c);segPush(H,C,D2,c);segPush(H,D2,A,c);}
    edShow(H,null,true);flash('move '+o.map(fmt).join(' ')+edMoveTxt(S));};
  d.up=()=>{EDDRAG=null;edMoveXY=null;edShow();const o=d.off;if(!o[0]&&!o[1]&&!o[2])return;
    if(q.kind===0)edMoveBrush(q.pr,q.ei,o,ED.lock!==false,'Brush moved '+o.map(fmt).join(' '));
    else if(q.kind===1){const P=edPatchData(q.pr);for(let i=0;i<P.pts.length;i+=5){P.pts[i]+=o[0];P.pts[i+1]+=o[1];P.pts[i+2]+=o[2];}
      // a patch that is all of its entity (a patch barrel) takes the entity's origin key along
      const what='Patch moved '+o.map(fmt).join(' '),kop=edSoleKeyOp(q.ei,o);
      if(!kop)edSetPatch(P,what);
      else{edPatchCheck(P);const K=edSelKeep();
        edDoMany([{at:q.pr.ts,del:D.srcText.slice(q.pr.ts,q.pr.te),ins:edPatchNewText(q.pr,P),sel:null},kop],what+' (its entity\'s "origin" key with it)');
        edSelBack(K);}}
    else{const T=edTerrData(q.pr);T.org=[T.org[0]+o[0],T.org[1]+o[1],T.org[2]];edSetTerr(T,'Terrain moved '+o.map(fmt).join(' '));}};
  EDDRAG=d;return true;}

// ---- Clip: two (or three) points, then cut ----------------------------------------------------
function edClipDown(x,y){
  edTurnStop(x,y);
  const h=edHit(x,y);
  const pr=edPrim(),q=edPrimOfHit(h);
  // a patch (a pipe, a bend, any curved surface) or a terrain block isn't a brush: nothing to cut
  if(q&&q.kind!==0&&(!pr||edClipCtrl||!(ED.clip&&ED.clip.pts.length))){edSelectHit(h);ED.clip=null;edPanel();
    flashWarn(q.kind===1?'A patch (a pipe, a pipe bend, any curved surface) can\'t be clipped: Clip cuts brushes. Resize\'s control points or Trim shorten a pipe.'
      :'A terrain block can\'t be clipped: Clip cuts brushes. Terrain shapes it.');return true;}
  // no brush yet (or Ctrl+click): the click picks the brush to cut; after that every click
  // is a point of the cut, wherever it lands
  if(!pr||(edClipCtrl&&q)){if(!q)return false;edSelectHit(h);ED.clip={pts:[],flip:false};edClipPrev();edPanel();return true;}
  if(!h||!h.point)return true;
  const p=edClipSnap(h);
  if(ED.clip.pts.length>=3){ED.clip.pts=[];ED.clip.alt=false;}
  // the first point's face: a two-point cut stands square to it
  if(!ED.clip.pts.length){const pl=h.face>=0&&SC.faceKind&&SC.faceKind[h.face]===0&&SC.facePlane?SC.facePlane[h.face]:null;
    ED.clip.n=pl?[pl[0],pl[1],pl[2]]:null;}
  ED.clip.pts.push(p);ED.clip.eye=cam.pos.map(v=>Math.round(v));
  edClipPrev();edPanel();return true;}
// where a click puts a point: with Grid on, on the grid's lines across the face clicked (the
// face's own axis is worked out from its plane, so the point stays on the face, not above or
// in it); with Grid off, the whole unit
function edClipSnap(h){
  const p=h.point;if(!GRID.on)return p.map(v=>Math.round(v));
  const g=gridSize(),q=p.map(v=>Math.round(v/g)*g);
  const pl=h.face>=0&&SC.faceKind&&SC.faceKind[h.face]===0&&SC.facePlane?SC.facePlane[h.face]:null;
  if(!pl)return q;
  let k=0;for(let i=1;i<3;i++)if(Math.abs(pl[i])>Math.abs(pl[k]))k=i;
  if(Math.abs(pl[k])<1e-6)return q;
  let s=pl[3];for(let i=0;i<3;i++)if(i!==k)s-=pl[i]*q[i];
  q[k]=Math.round(s/pl[k]*1000)/1000;return q;}
// the point the next click would put, under the mouse (and the cut it would make)
let _edClipHovT=0,_edClipHovTo=0,_edClipHov=null;
function edClipHover(x,y,m){
  _edClipHov=null;ED.clipAltPrev=null;_edClipLast=[x,y];
  // Alt or Ctrl held: the slice a click would put down there, shown before the click
  const next=ED.clip&&edPrim()&&!(ED.clip.pts.length>=3);          // a plain click would put a point down
  if(ED.tool==='clip'&&(next||(m&&(m.alt||m.ctrl)))){
    const h=edHit(x,y),q=edPrimOfHit(h),s=edClipSliceKeys(m,h);
    if(s){if(edPrim()||(q&&q.kind===0))ED.clipAltPrev=edClipAltPts(edClipSnap(h),s,edPrim()?null:q,edClipOwnFace(h));}
    else if(next&&h&&h.point)_edClipHov=edClipSnap(h);}
  edClipPrev(true);}
const edClipMods=e=>({alt:!!e.altKey,shift:!!e.shiftKey,ctrl:!!(e.ctrlKey||e.metaKey)});
// the slice the held keys (edClipMods) ask for at a hit, for edClipAltPts, or null for none. Ctrl
// alone is the same as Alt+Shift, horizontal, but only over the brush being cut: on any other
// brush a Ctrl+click picks that one instead
function edClipSliceKeys(m,h){
  if(!m||!h||!h.point)return null;if(m.alt)return m;
  return m.ctrl&&!m.shift&&edClipOnOwn(h)?{alt:true,shift:true,ctrl:false}:null;}
let _edClipLast=null;
window.addEventListener('mousemove',e=>{
  if(!EON()||!MAP||ED.tool!=='clip'||EDDRAG||ED.carry||ED.drop)return;
  if(e.target!==glcv){_edClipLast=null;if(_edClipHov||ED.clipAltPrev){_edClipHov=null;ED.clipAltPrev=null;edClipPrev(true);}return;}
  const[x,y]=edXY(e),m=edClipMods(e),now=performance.now();clearTimeout(_edClipHovTo);
  if(now-_edClipHovT<40){_edClipHovTo=setTimeout(()=>{_edClipHovT=performance.now();edClipHover(x,y,m);},40);return;}
  _edClipHovT=now;edClipHover(x,y,m);},true);
// pressing or letting go of Alt, Shift or Ctrl changes the cut shown without moving the mouse
// (a bare Alt press doesn't go on to the browser, which would take it for its menu)
function edClipModKey(e){
  if(!(e.key==='Alt'||e.key==='Shift'||e.key==='Control'||e.key==='Meta'))return;
  if(!EON()||!MAP||ED.tool!=='clip'||EDDRAG||ED.carry||ED.drop)return;
  if(e.type==='keydown'&&e.key==='Alt')e.preventDefault();
  clearTimeout(_edClipHovTo);              // a move still waiting has the keys from before
  if(_edClipLast)edClipHover(_edClipLast[0],_edClipLast[1],edClipMods(e));}
window.addEventListener('keydown',edClipModKey,true);
window.addEventListener('keyup',edClipModKey,true);
window.addEventListener('blur',()=>{if(ED.clipAltPrev){ED.clipAltPrev=null;try{edClipPrev(true);}catch(_e){}}});
// ---- Alt+click: a one-click cut through the point under the mouse --------------------------
// All three points go down at once, so the cut runs right through the brush through the point
// clicked, standing as you see it, without having to find points on its faces:
//   Alt+click: on the world's own planes (x, y or z), the one that looks most upright on the
//     screen: a clean vertical slice as you look at it
//   Alt+Shift+click: the same, the one that looks flattest: a level slice
//   (either way not the plane of the face clicked, which would cut nothing off: on a floor or the
//     top of a crate, Alt+Shift cuts straight down from left to right, and on a crate's side seen
//     at a low angle, Alt cuts across that side)
//   Ctrl+Alt+click: exactly along your line of sight, upright on the screen (Ctrl+Alt+Shift: flat)
//   Ctrl+click on the brush being cut: as Alt+Shift+click (edClipSliceKeys)
// With no brush selected yet, the brush clicked is selected and cut. The cut is shown while the
// keys are held, before the click; then Enter, Shift+Enter and Tab work as for any cut.
function edClipAltPts(p,m,q,own){
  const a=camAxes();let d1,d2;
  if(m.ctrl){d1=vnorm(vsub(p,cam.pos))||a.f;d2=m.shift?a.r:a.u;}
  else{const s=m.shift?a.u:a.r;let k=-1;
    for(let i=0;i<3;i++)if(!(own&&Math.abs(own[i])>0.9999)&&(k<0||Math.abs(s[i])>Math.abs(s[k])))k=i;
    d1=[0,0,0];d2=[0,0,0];d1[(k+1)%3]=1;d2[(k+2)%3]=1;}
  const r=v=>v.map(x=>Math.round(x*1000)/1000);
  return{pts:[r(p),r(vadd(p,vscale(d1,64))),r(vadd(p,vscale(d2,64)))],prim:q||null};}
// whether a hit is on the brush a slice is for: the selected brush, or with none selected the one
// under the mouse
function edClipOnOwn(h){const q=edPrimOfHit(h);return!!q&&q.kind===0&&(!edPrim()||q.pr===edPrim());}
// the plane of the face under the mouse, when it is one of that brush's; null on any other
function edClipOwnFace(h){
  if(!edClipOnOwn(h))return null;
  return h.face>=0&&SC.faceKind&&SC.faceKind[h.face]===0&&SC.facePlane?SC.facePlane[h.face]:null;}
function edClipAltDown(x,y,e){
  edTurnStop(x,y);
  const h=edHit(x,y),s=edClipSliceKeys(edClipMods(e),h);if(!s)return false;
  if(!edPrim()){const q=edPrimOfHit(h);if(!q||q.kind!==0)return false;edSelectHit(h);if(!edPrim())return false;}
  const c=edClipAltPts(edClipSnap(h),s,null,edClipOwnFace(h));
  ED.clip={pts:c.pts,flip:false,alt:true,eye:cam.pos.map(v=>Math.round(v))};ED.clipAltPrev=null;
  edClipPrev();edPanel();return true;}
// the cutting face: through the points, keeping the side the flip says
function edClipFace(alt){
  const c=ED.clip||{pts:[],flip:false},P=alt?alt.pts:c.pts;if(!P||P.length<2)return null;
  // two points: the cut runs through them square to the face the first was clicked on (a
  // line across a cube's top cuts straight down through it), or, with "2 points: through
  // the eye", through them and the eye, following the line drawn on the screen. A third point
  // sets the tilt instead: the cut passes through all three.
  const a=P[0],b=P[1];
  const sq=P.length===2&&ED.clipMode!=='eye'&&c.n?vadd(a,vscale(c.n,64)):null;
  let k=P.length>2?P[2]:sq||c.eye;
  let n=vcross(vsub(a,b),vsub(k,b));
  if(Math.hypot(n[0],n[1],n[2])<1e-6&&sq){k=c.eye;n=vcross(vsub(a,b),vsub(k,b));}   // the line runs along the normal
  if(Math.hypot(n[0],n[1],n[2])<1e-6)return null;
  let pts=[a,b,k];
  if(c.flip)pts=[k,b,a];
  return{p:[].concat(pts[0],pts[1],pts[2]),tex:edCutTex(edFaces(edClipPr(alt))),sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null};}
// the brush a cut is for: the selected one, or the one under the mouse an Alt preview shows
function edClipPr(alt){
  if(TURN.size&&TURN.has(edPrim()?ED.sel.ei:alt&&alt.prim?alt.prim.ei:-1))return null;      // (it isn't where its text says: edTurnStop)
  return edPrim()||(alt&&alt.prim&&alt.prim.pr&&alt.prim.kind===0?alt.prim.pr:null);}
function edFlipFace(f){const g=Object.assign({},f);g.p=f.p.slice(6,9).concat(f.p.slice(3,6),f.p.slice(0,3));return g;}
function edClipHalves(){
  const alt=ED.tool==='clip'?ED.clipAltPrev:null,pr=edClipPr(alt),nf=edClipFace(alt);if(!pr||!nf)return null;const faces=edFaces(pr),nfo=edFlipFace(nf);
  let keep=null,other=null;try{keep=edPrune(faces.concat([nf]));}catch(_e){}try{other=edPrune(edFaces(pr).concat([nfo]));}catch(_e){}
  return{keep:keep,other:other,nf:nf,nfo:nfo};}
// The cut: the half that stays is tinted and outlined like the selection (the brush's own
// selection tint is hidden meanwhile, so Tab moves the red from one half to the other), the
// half cut away is a faint white outline, and the cutting face is cyan. The next point is a
// dimmer green cross under the mouse (with one point down, the line it would cut along).
const C_CUTF=[0.3,0.95,1,1],C_GONE=[1,1,1,0.4],C_NEXT=[0.4,1,0.5,0.55];
function edFillW(T,w,c){const m=w.length/3;
  for(let i=1;i+1<m;i++)for(const j of[0,i,i+1]){const x=w[j*3],y=w[j*3+1],z=w[j*3+2];T.push(x,y,z,x,y,z,c[0],c[1],c[2],c[3]);}}
function edClipPrev(hover){
  const H=[],L=[],T=[];
  const P=(ED.clip&&ED.clip.pts)||[];
  // an Alt cut's other two points are only there to set its slant: the cross is on the one clicked
  const crosses=ED.clipAltPrev?[ED.clipAltPrev.pts[0]]:ED.clip&&ED.clip.alt?P.slice(0,1):P;
  for(const p of crosses){for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=8;b[k]+=8;segPush(H,a,b,ED.clipAltPrev?C_NEXT:C_GOOD);}}
  const n=_edClipHov&&ED.tool==='clip'?_edClipHov:null;
  if(n){for(let k=0;k<3;k++){const a=n.slice(),b=n.slice();a[k]-=6;b[k]+=6;segPush(H,a,b,C_NEXT);}
    if(P.length===1)segPush(H,P[0],n,C_NEXT);}
  const hv=ED.tool==='clip'?edClipHalves():null,show=!!(hv&&hv.keep&&hv.other);
  if(hv&&(hv.keep||hv.other)){
    const sc=hexRGB(TH.sel),hot=[sc[0],sc[1],sc[2],1],tint=[sc[0],sc[1],sc[2],0.38];
    if(hv.other){const ws=brushWindings(hv.other.map(planeOf));
      hv.other.forEach((f,i)=>{const w=ws[i];if(w&&f!==hv.nfo)wEdges(H,w,C_GONE);});}
    if(hv.keep){const ws=brushWindings(hv.keep.map(planeOf));
      hv.keep.forEach((f,i)=>{const w=ws[i];if(!w)return;
        if(f===hv.nf){edFillW(T,w,[C_CUTF[0],C_CUTF[1],C_CUTF[2],0.22]);wEdges(H,w,C_CUTF);}
        else{edFillW(T,w,tint);wEdges(H,w,hot);}});}
    if(P.length>=2&&!hover)flash(show?'Enter: cut (keep the red part; the cyan face is the cut) - Shift+Enter: split - Tab: other side':'the cut misses the brush: move a point');}
  EDFILL=T.length?new Float32Array(T):null;
  if(show!==!!ED.clipShow){ED.clipShow=show;try{rebuildSelection();}catch(_e){}}
  edShow(H,L);}
function edClipDo(split){
  ED.clipAltPrev=null;                                        // the cut made is the one clicked, not one Alt shows
  const hv=edClipHalves();if(!hv)throw new Error('click two points on the brush first');
  if(!hv.keep||!hv.other)throw new Error('the cut doesn\'t cross the brush: one side would be all of it');
  const pr=edPrim(),del=D.srcText.slice(pr.ts,pr.te);
  ED.clip={pts:[],flip:false};EDFILL=null;ED.clipShow=false;edShow();
  if(!split){edSetFaces(hv.keep,'Brush clipped ('+hv.keep.length+' faces)');return;}
  edDo(pr.ts,del,edBrushText(hv.keep)+'\n'+edBrushText(hv.other),{ei:ED.sel.ei,bn:ED.sel.bn},'Brush split in two');}

// ---- Cut intersects: the brush selected first cuts away the overlap from the others -------
// The selection is taken in the order it was clicked. The first brush (or brush entity) keeps
// its shape, and every brush selected after it that overlaps it loses the part inside it. Each
// one after that is cut the same way by all the brushes selected before it, so in the end none
// overlap. A brush that the cut leaves out of shape for one brush (a notch, an L) becomes the
// few pieces of it that lie outside, as MOHRadiant's CSG Subtract does; one wholly inside an
// earlier brush is deleted. A pair that only touches is left alone.
const ED_IX_MIN=1;          // cubic units: an overlap smaller than this only touches
const ED_IX_ORIGIN=/(^|\/)common\/origin$/i;
// the solid the faces close into: {vol, mid (the average of its corners), c (edCheck's)}, or
// null when they close into nothing bigger than ED_IX_MIN
function edIxSolid(faces){
  let c;try{c=edCheck(faces);}catch(_e){return null;}
  const m=[0,0,0];let n=0;
  for(const k of c.live){const w=c.ws[k];for(let i=0;i<w.length;i+=3){m[0]+=w[i];m[1]+=w[i+1];m[2]+=w[i+2];n++;}}
  if(!n)return null;
  for(let k=0;k<3;k++)m[k]/=n;
  let vol=0;for(const k of c.live){const pl=c.planes[k];vol+=windingArea(c.ws[k])*(pl[3]-vdot(pl,m))/3;}
  return vol>=ED_IX_MIN?{vol:vol,mid:m,c:c}:null;}
function edIxVol(faces){const s=edIxSolid(faces);return s?s.vol:0;}
// a face on the plane of the points p (9 numbers, facing out of the brush it is added to), with
// the texture Clip gives a cut face
function edIxFace(p,tex){return{p:p.slice(),tex:tex,sh:[0,0],rot:0,sc:[0.5,0.5],cont:0,flags:0,val:0,extra:'',tm:null};}
const edIxRev=p=>p.slice(6,9).concat(p.slice(3,6),p.slice(0,3));
// brush K with the part inside brush C taken away: [] when K is wholly inside C, [K] when they
// don't overlap, else the pieces of K outside C. Each face of C that K reaches past cuts off a
// piece (what lies past the face), and the rest goes on to the next face; the face that cuts
// off the biggest piece goes first, which keeps the pieces few and large. Null when a piece
// can't be made.
function edIxCarve(K,C,tex){
  if(!edIxSolid(K.concat(C)))return[K];
  const out=[],left=C.slice();let rem=K;
  while(left.length){
    let best=-1,bv=0;
    for(let i=0;i<left.length;i++){const v=edIxVol(rem.concat([edIxFace(edIxRev(left[i].p),tex)]));if(v>bv){bv=v;best=i;}}
    if(best<0)break;                                          // nothing more of it outside C
    const g=left.splice(best,1)[0];
    try{out.push(edPrune(rem.concat([edIxFace(edIxRev(g.p),tex)])));rem=edPrune(rem.concat([edIxFace(g.p,tex)]));}catch(_e){return null;}}
  return out;}
// groups of brushes (lists of faces) in selection order: every brush of a later group loses
// what lies inside any brush of an earlier group; brushes of one group don't cut each other.
// Returns each brush's pieces (none when deleted), which changed, which failed, and counts
function edIxCutAll(G){
  const pieces=G.map(g=>g.map(f=>[f])),changed=G.map(g=>g.map(()=>false)),failed=G.map(g=>g.map(()=>false));
  let cut=0,gone=0;
  for(let j=1;j<G.length;j++)for(let b=0;b<G[j].length;b++){
    const tex=edCutTex(G[j][b]),bbB=edBounds(G[j][b]);let P=[G[j][b]],hit=false,bad=false;
    for(let i=0;i<j&&P.length&&!bad;i++)for(const C of G[i]){
      const a=edBounds(C);if([0,1,2].some(k=>a.mx[k]<=bbB.mn[k]+0.01||bbB.mx[k]<=a.mn[k]+0.01))continue;
      const next=[];
      for(const K of P){const r=edIxCarve(K,C,tex);if(!r){bad=true;break;}if(r.length!==1||r[0]!==K)hit=true;next.push(...r);}
      if(bad)break;P=next;if(!P.length)break;}
    if(bad){failed[j][b]=true;continue;}
    if(!hit)continue;
    pieces[j][b]=P;changed[j][b]=true;if(P.length)cut++;else gone++;}
  return{pieces:pieces,changed:changed,failed:failed,cut:cut,gone:gone};}
// the selected brushes as groups in the order they were selected: one group per selection (a
// brush, or a brush entity's brushes), or one per brush when only one thing is selected.
// Origin brushes, patches and terrain are left out. Each group is a list of primitive numbers;
// G.keys holds the selection key each group came from
function edIxGroups(){
  const seen=new Set(),G=[],keys=[];
  const ok=pi=>{const r=SC.prims[pi],pr=r&&r.kind===0?edPrOfPi(pi):null;return!!(pr&&pr.d&&!pr.d.faces.every(f=>ED_IX_ORIGIN.test(f.tex)));};
  for(const k of SEL){const n=+k.slice(1),L=[];
    if(k[0]==='p'){if(ok(n))L.push(n);}
    else if(k[0]==='e'&&n>0)for(const pi of primsOfEnt(n))if(ok(pi))L.push(pi);
    const g=L.filter(pi=>!seen.has(pi));g.forEach(pi=>seen.add(pi));if(g.length){G.push(g);keys.push(k);}}
  const out=G.length===1?G[0].map(pi=>[pi]):G;
  out.keys=G.length===1?G[0].map(pi=>'p'+pi):keys;return out;}
function edIxPis(){return[].concat(...edIxGroups());}
const edIxName=pi=>{const r=SC.prims[pi];return'brush '+r.bn+(r.ent>0?' of '+entName(r.ent):'');};
function edIxRun(){
  const G=edIxGroups(),n=G.reduce((s,g)=>s+g.length,0);
  if(n<2||G.length<2)throw new Error('Cut intersects: select 2 or more brushes first (Select tool: click the brush that cuts, then Shift+click the ones it cuts)');
  // (one turned by its "angles" cuts where it is drawn, but isn't cut itself)
  for(let j=1;j<G.length;j++)for(const pi of G[j])if(TURN.has(SC.prims[pi].ent))throw new Error(edTurnSay(SC.prims[pi].ent));
  const R=edIxCutAll(G.map(g=>g.map(edFacesDrawn)));
  // a brush entity never loses its last brush: those are kept as they were
  const kept=new Set();
  for(let j=1;j<G.length;j++)G[j].forEach((pi,b)=>{const ei=SC.prims[pi].ent;
    if(!R.changed[j][b]||R.pieces[j][b].length||ei<=0)return;
    const rest=primsOfEnt(ei).filter(q=>{const r=SC.prims[q];if(r.kind===0){const pr=edPrOfPi(q);if(pr&&pr.d&&pr.d.faces.every(f=>ED_IX_ORIGIN.test(f.tex)))return false;}
      const at=G.findIndex(g=>g.includes(q));if(at<1)return true;const c=G[at].indexOf(q);return!(R.changed[at][c]&&!R.pieces[at][c].length);});
    if(!rest.length)primsOfEnt(ei).forEach(q=>kept.add(q));});
  let cut=0,gone=0,split=0,failed=0,keptN=0;
  const ops=[];
  G.forEach((g,j)=>g.forEach((pi,b)=>{const pr=edPrOfPi(pi),old=D.srcText.slice(pr.ts,pr.te);let ins=old;
    if(R.failed[j][b])failed++;
    else if(R.changed[j][b]){
      if(kept.has(pi)&&!R.pieces[j][b].length)keptN++;
      else{const P=R.pieces[j][b];ins=P.map(edBrushText).join('\n');if(P.length){cut++;if(P.length>1)split++;}else gone++;}}
    // every brush is written, unchanged ones as they were, so they all stay selected after
    ops.push({at:pr.ts,del:old,ins:ins,sel:null,grp:j});}));
  const who=G[0].length===1?edIxName(G[0][0])+' (selected first)':'the '+G[0].length+' brushes selected first';
  const note=(failed?'; '+failed+(failed===1?' brush':' brushes')+' couldn\'t be cut and '+(failed===1?'is':'are')+' left as before':'')+
    (keptN?'; '+keptN+(keptN===1?' brush is':' brushes are')+' wholly inside but kept, as the last of '+(keptN===1?'its':'their')+' entity (delete the entity in Modify if not needed)':'');
  if(!cut&&!gone){flash('Cut intersects: '+(failed||keptN?'nothing was cut':'nothing selected after '+who+' overlaps it, or one another, so nothing was cut')+note);return;}
  const did=[cut?'cut '+cut+(cut===1?' brush':' brushes')+(split?' ('+split+' of them'+' split into pieces to keep the shape outside it)':''):'',
    gone?'deleted '+gone+(gone===1?' brush':' brushes')+' wholly inside':''].filter(Boolean).join(' and ');
  edDoMany(ops,'Cut intersects: '+who+' '+did+note);
  edSelectOpBrushes(ops);
  // the selection back in its first order (a brush entity selected whole stays whole), so the
  // brushes that cut stay first and pressing it again works the same way
  const asc=ops.slice().sort((a,b)=>a.at-b.at),spans=G.map(()=>[]);let shift=0;
  for(const op of asc){spans[op.grp].push([op.at+shift,op.at+shift+op.ins.length]);shift+=op.ins.length-op.del.length;}
  const all=[...SEL],order=[];
  G.forEach((_g,j)=>{const k=G.keys[j];
    if(k[0]==='e'&&MAP.ents[+k.slice(1)]){order.push(k);return;}
    for(const q of all){const pr=edPrOfPi(+q.slice(1));if(pr&&spans[j].some(([a,b])=>pr.ts>=a&&pr.te<=b))order.push(q);}});
  const inE=new Set();for(const k of order)if(k[0]==='e')for(const pi of primsOfEnt(+k.slice(1)))inE.add('p'+pi);
  SEL.clear();for(const k of order.concat(all))if(!inE.has(k))SEL.add(k);selectionChanged();}
// the button, on Clip's row: on with 2 or more brushes selected
function edIxBtnHtml(){
  const n=edIxPis().length;
  return'<button class="sm" id="bEdCutX"'+(n<2?' disabled':'')+' title="'+esc('Cut intersects: the brush selected first cuts through the others. It keeps its shape, and each brush selected after it loses the part of it inside it (one Undo). Select a big brush first and a small one poking into it is cut back to its face; select the small one first and it cuts a notch out of the big one. A brush that can\'t stay one brush with the notch is split into the few pieces outside; one wholly inside the first is deleted. With three or more, each is cut by all those selected before it, so none overlap after. Select in that order: the Select tool, click the brush that cuts, then Shift+click the others. Patches and terrain blocks are left out.'+
    (n<2?'\n\nSelect 2 or more brushes first.':''))+'">Cut intersects</button>';}

// ---- Terrain: triangles, heights -------------------------------------------------------------
function tVert(t,i,j){return[t.org[0]+i*TER_STEP,t.org[1]+j*TER_STEP,t.org[2]+t.heights[j*t.W+i]];}
// the triangle under a point: square (i, j) and which of its two (0 = the +x one)
function tTriAt(t,p){
  const fx=(p[0]-t.org[0])/TER_STEP,fy=(p[1]-t.org[1])/TER_STEP;
  const i=Math.max(0,Math.min(t.W-2,Math.floor(fx))),j=Math.max(0,Math.min(t.H-2,Math.floor(fy)));
  const tr=terrainTris(i,j),inT=(a,b,c)=>{const s=(p1,p2,p3)=>(p1[0]-p3[0])*(p2[1]-p3[1])-(p2[0]-p3[0])*(p1[1]-p3[1]),q=[fx,fy];
    const d1=s(q,a,b),d2=s(q,b,c),d3=s(q,c,a);return!((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0));};
  return{i:i,j:j,g:inT(tr[0],tr[1],tr[2])?0:1};}
function tTriEdges(A,t,tt,col){const tr=terrainTris(tt.i,tt.j).slice(tt.g*3,tt.g*3+3).map(v=>tVert(t,v[0],v[1]).map((x,k)=>k===2?x+1:x));
  segPush(A,tr[0],tr[1],col);segPush(A,tr[1],tr[2],col);segPush(A,tr[2],tr[0],col);}
function tIsHole(t,tt){const k=tt.j*t.W+tt.i;return!!(tt.g?t.hole2[k]:t.hole1[k]);}
// the terrain under the mouse, even behind clip or other editor brushes drawn in front
function edTerrHit(x,y){
  let h=edHit(x,y),q=edPrimOfHit(h);if(q&&q.kind===2&&h.point)return h;
  const o=cam.pos,r=screenRay(x,y);let best=null,bd=Infinity;
  for(let f=0;f<SC.nf;f++){const pi=SC.facePrim[f],pr=SC.prims[pi];if(!pr||pr.kind!==2)continue;
    const pt=rayTris(o,r,SC.faceI0[f],SC.faceIN[f]);if(!pt)continue;const dv=vsub(pt,o),d=Math.hypot(dv[0],dv[1],dv[2]);
    if(d<bd){bd=d;best={id:f+1,face:f,ent:SC.faceEnt[f],prim:pi,point:pt};}}
  return best||h;}
// ---- raise / lower, flatten and smooth: what a press changes, outlined in yellow -----------
const C_TERR=[1,0.85,0.2,1],C_TERRCUT=[1,0.85,0.2,0.35];
// the whole cell instead of the radius: Ctrl
const edTerrWhole=e=>edCtrl(e);
// one point, one 64-unit piece of a cell's outline, or one triangle, instead of the radius: Alt
const edTerrOne=e=>!!e&&!!e.altKey;
const TER_EDGE=14;    // how near a point, or a cell's outline, the mouse takes that rather than the triangle
// what Alt picks at point C of the block t: {pts: [[i, j], ...], tri} for a triangle,
// {pts} alone for a corner point, or for a piece of the outline of a 512-unit cell
function edTerrOnePick(t,C){
  const lx=C[0]-t.org[0],ly=C[1]-t.org[1],cl=(v,hi)=>Math.max(0,Math.min(hi,v));
  // a corner of a cell or triangle first: one point alone, so that a sloping edge can be levelled
  const pi=cl(Math.round(lx/TER_STEP),t.W-1),pj=cl(Math.round(ly/TER_STEP),t.H-1);
  if(Math.hypot(lx-pi*TER_STEP,ly-pj*TER_STEP)<=TER_EDGE)return{pts:[[pi,pj]],tri:null};
  const gx=cl(Math.round(lx/512)*8,t.W-1),gy=cl(Math.round(ly/512)*8,t.H-1),dx=Math.abs(lx-gx*TER_STEP),dy=Math.abs(ly-gy*TER_STEP);
  if(Math.min(dx,dy)<=TER_EDGE){
    if(dx<=dy){const j=cl(Math.floor(ly/TER_STEP),t.H-2);return{pts:[[gx,j],[gx,j+1]],tri:null};}
    const i=cl(Math.floor(lx/TER_STEP),t.W-2);return{pts:[[i,gy],[i+1,gy]],tri:null};}
  const a=tTriAt(t,C);return{pts:terrainTris(a.i,a.j).slice(a.g*3,a.g*3+3),tri:a};}
// Alt's share of a press on block pi: the picked vertices, and the same spots in every other
// block that has a vertex there, so no step opens between them
function edTerrOneReaches(pi,C){
  const t0=edPrOfPi(pi).d,pick=edTerrOnePick(t0,C),spots=new Set(pick.pts.map(([i,j])=>(t0.org[0]+i*TER_STEP)+','+(t0.org[1]+j*TER_STEP)));
  const out=[];
  SC.prims.forEach((pr,k)=>{if(pr.kind!==2)return;const t=edPrOfPi(k).d,near=[];
    for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++)if(spots.has((t.org[0]+i*TER_STEP)+','+(t.org[1]+j*TER_STEP)))near.push([i,j,1]);
    if(near.length)out.push({pi:k,t:t,reach:{near:near,cell:null,one:{pick:pick,here:k===pi}}});});
  return out;}
// the picked triangle or edge alone, at the height it would have after a raise of `lift`
function edTerrOneLines(A,t,one,lift,sides){
  if(!one.here)return;
  const V=one.pick.pts,P=v=>{const p=tVert(t,v[0],v[1]);p[2]+=1+(lift||0);return p;},n=one.pick.tri?3:1;
  if(V.length===1){       // a point: a small diamond round it, with a tick standing on it
    const c=P(V[0]),r=10,D=[[r,0],[0,r],[-r,0],[0,-r]].map(([x,y])=>[c[0]+x,c[1]+y,c[2]]);
    for(let m=0;m<4;m++){segPush(A,D[m],D[(m+1)%4],C_TERR);segPush(A,D[m],c,C_TERR);}
    segPush(A,c,[c[0],c[1],c[2]+24],C_TERR);return;}
  for(let m=0;m<n;m++){const a=V[m],b=V[(m+1)%V.length];segPush(A,P(a),P(b),C_TERR);if(sides)edSideAdd(sides,t,a,b);}}
// Where a terrain preview runs along the selection's red outline (or the mouse-over's), those
// edges are left out while it shows, so the preview can be seen. Edges are matched by their
// x y ends, since a preview is lifted a unit above the ground.
let _edThOn=false,_edThTo=0,_edThKey='',_edThLeft='';
const edXYKey=(x,y)=>Math.round(x)+','+Math.round(y);
function edSideAdd(sides,t,a,b){
  const A=edXYKey(t.org[0]+a[0]*TER_STEP,t.org[1]+a[1]*TER_STEP),B=edXYKey(t.org[0]+b[0]*TER_STEP,t.org[1]+b[1]*TER_STEP);
  sides.add(A+'|'+B);sides.add(B+'|'+A);}
function edTerrOutlinesOff(){clearTimeout(_edThTo);_edThKey='';if(_edThOn){_edThOn=false;edRzRestore();}}
function edTerrOutlines(pis,sides){
  const P=SC.pos,all=new Set([...pis,...edTerrSelPis()]);
  // the outlines are only rebuilt when the preview moves or the page has drawn them again
  const key=[...all].join()+';'+[...sides].join(';'),left=()=>selEdgeCount+','+hovEdgeCount+','+setHover.key;
  const run=()=>{if(!_edThOn||(key===_edThKey&&left()===_edThLeft))return;
    edRzOutlines(all,(a,b)=>sides.has(edXYKey(P[a*3],P[a*3+1])+'|'+edXYKey(P[b*3],P[b*3+1])));_edThKey=key;_edThLeft=left();};
  _edThOn=true;run();
  clearTimeout(_edThTo);_edThTo=setTimeout(run,60);}   // again after the page has drawn its mouse-over outline
// triangles (and any other edges, as pairs of grid points) of one block, in solid yellow
function edTerrYellow(L,t,pi,tris,segs){
  const sides=new Set();
  for(const tt of tris){tTriEdges(L,t,tt,C_TXH);const v=terrainTris(tt.i,tt.j).slice(tt.g*3,tt.g*3+3);
    for(let k=0;k<3;k++)edSideAdd(sides,t,v[k],v[(k+1)%3]);}
  for(const[a,b]of segs||[]){const P=p=>tVert(t,p[0],p[1]).map((v,k)=>k===2?v+1:v);segPush(L,P(a),P(b),C_TXH);edSideAdd(sides,t,a,b);}
  edTerrOutlines([pi],sides);}
// what a press would do here, in every terrain mode but drawing a new block (and painting,
// which the texture preview shows)
function edTerrModeHover(x,y,e){
  if(e.shiftKey){edTerrOutlinesOff();if(ED.prev)edShow();return;}      // Shift only selects
  if(ED.terr!=='holes'&&ED.terr!=='fill'){edTerrHover(x,y,e);return;}
  const H=edTerrRayAll(x,y);if(!H){edTerrOutlinesOff();if(ED.prev)edShow();return;}
  const L=[],t=H.t;
  if(ED.terr==='holes'){
    // the block's cut-away triangles faintly, the one under the mouse in solid yellow
    edTerrHoleLines(L,t,[1,0.85,0.2,0.4]);edTerrYellow(L,t,H.pi,[H]);}
  else{
    // the cell under the mouse and its cut-away triangles
    const ci=Math.min(Math.max(1,(t.W-1)>>3)-1,H.i>>3),cj=Math.min(Math.max(1,(t.H-1)>>3)-1,H.j>>3),i0=ci*8,j0=cj*8,segs=[],tris=[];
    for(let k=0;k<8;k++)segs.push([[i0+k,j0],[i0+k+1,j0]],[[i0+k,j0+8],[i0+k+1,j0+8]],[[i0,j0+k],[i0,j0+k+1]],[[i0+8,j0+k],[i0+8,j0+k+1]]);
    for(let j=j0;j<Math.min(t.H-1,j0+8);j++)for(let i=i0;i<Math.min(t.W-1,i0+8);i++)for(let g=0;g<2;g++){const tt={i:i,j:j,g:g};if(tIsHole(t,tt))tris.push(tt);}
    edTerrYellow(L,t,H.pi,tris,segs);}
  edShow(L,null);}
// Shift+click in the Terrain tool: the block goes into the selection or comes out of it
function edTerrPick(x,y){
  // a brush in front is picked as itself (Join edges meets terrain to it); one with no drawn
  // texture on the face clicked (clip, caulk...) lets the terrain behind it be picked
  let h=edHit(x,y),q=edPrimOfHit(h);
  const toolFace=q&&q.kind===0&&q.side>=0&&/^common[/]/i.test(((q.pr.d.faces[q.side])||{}).tex||'');
  if(!q||q.kind!==0||toolFace){const th=edTerrHit(x,y),tq=edPrimOfHit(th);if(tq&&tq.kind===2){h=th;q=tq;}}
  if(!q)return false;
  if(q.kind!==2&&q.kind!==0)return true;
  const k='p'+q.pi;if(SEL.has(k))SEL.delete(k);else SEL.add(k);
  edTerrOutlinesOff();edShow();lastHit=h;selectionChanged();
  const n=edTerrSelPis().length,m=edTerrSelBrushes().length;
  flash(n+' terrain block'+(n===1?'':'s')+(m?' and '+m+' brush'+(m===1?'':'es'):'')+' selected');
  return true;}
// an edit of one block of a selection of more leaves them all selected
function edTerrReselect(group){
  if(!group||group.length<2)return;
  SEL.clear();for(const pi of group)if(SC.prims[pi])SEL.add('p'+pi);lastHit=null;selectionChanged();}
// the vertices [i, j, weight] a press at point C changes: those within the radius, fading out
// toward its edge, or every one of the 512-unit cell under it, all at full weight
function edTerrReach(t,C,whole){
  const near=[];
  if(whole){const a=tTriAt(t,C),ci=Math.min(Math.max(1,(t.W-1)>>3)-1,a.i>>3),cj=Math.min(Math.max(1,(t.H-1)>>3)-1,a.j>>3);
    for(let j=cj*8;j<=Math.min(t.H-1,cj*8+8);j++)for(let i=ci*8;i<=Math.min(t.W-1,ci*8+8);i++)near.push([i,j,1]);
    return{near:near,cell:[ci,cj]};}
  const R=ED.trad;
  for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++){const dd=Math.hypot(t.org[0]+i*TER_STEP-C[0],t.org[1]+j*TER_STEP-C[1]);if(dd<=R)near.push([i,j,(1+Math.cos(Math.PI*dd/R))/2]);}
  return{near:near,cell:null};}
// the triangles that change (the whole cell's, or each with a corner that moves), drawn at
// the heights they would have after a raise of `lift`; cut-away ones fainter
function edTerrReachLines(A,t,reach,lift,sides){
  if(reach.one){edTerrOneLines(A,t,reach.one,lift,sides);return;}
  const w=new Map(),squares=new Set();
  for(const[i,j,f]of reach.near){if(f<1e-9)continue;w.set(j*t.W+i,f);
    for(const[a,b]of[[i,j],[i-1,j],[i,j-1],[i-1,j-1]]){if(a<0||b<0||a>=t.W-1||b>=t.H-1)continue;
      if(reach.cell&&(a>>3!==reach.cell[0]||b>>3!==reach.cell[1]))continue;squares.add(b*t.W+a);}}
  const P=v=>{const p=tVert(t,v[0],v[1]);p[2]+=1+(lift||0)*(w.get(v[1]*t.W+v[0])||0);return p;};
  const cut=[],kept=[];
  for(const k of squares){const i=k%t.W,j=(k-i)/t.W,tris=terrainTris(i,j);
    for(let g=0;g<2;g++){const tr=tris.slice(g*3,g*3+3);
      if(!reach.cell&&!tr.some(v=>w.has(v[1]*t.W+v[0])))continue;
      if(sides)for(let m=0;m<3;m++)edSideAdd(sides,t,tr[m],tr[(m+1)%3]);
      const hole=tIsHole(t,{i:i,j:j,g:g}),c=hole?C_TERRCUT:C_TERR,V=tr.map(P),to=hole?cut:kept;
      for(let m=0;m<3;m++)segPush(to,V[m],V[(m+1)%3],c);}}
  for(const v of cut)A.push(v);for(const v of kept)A.push(v);}
// the blocks a shaping press on block pi changes: every terrain block selected, when it is
// one of two or more selected, else that block alone
function edTerrGroup(pi){const L=edTerrSelPis();return L.length>1&&L.indexOf(pi)>=0?L:[pi];}
// each block's share of a press at C: [{pi, t, reach}], leaving out blocks nothing moves in.
// Across several blocks the whole-cell key takes every vertex of all of them
function edTerrReaches(pis,C,whole){
  const out=[];
  for(const pi of pis){const t=edPrOfPi(pi).d;let reach;
    if(whole&&pis.length>1){const near=[];for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++)near.push([i,j,1]);reach={near:near,cell:null};}
    else reach=edTerrReach(t,C,whole);
    if(reach.near.length)out.push({pi:pi,t:t,reach:reach});}
  return out;}
function edTerrHover(x,y,e){
  const h=edTerrHit(x,y),q=edPrimOfHit(h);
  if(!q||q.kind!==2||!h.point){edTerrOutlinesOff();if(ED.prev)edShow();return;}
  const parts=edTerrOne(e)?edTerrOneReaches(q.pi,h.point):edTerrReaches(edTerrGroup(q.pi),h.point,edTerrWhole(e)),L=[],sides=new Set();
  for(const p of parts)edTerrReachLines(L,p.t,p.reach,0,sides);
  edTerrShow(null,L,parts.map(p=>p.pi));edTerrOutlines(parts.map(p=>p.pi),sides);}
// the blocks shaped go without their amber "new" outlines meanwhile: the same lines, nearly
// the same colour, would hide which triangles are yellow
function edTerrShow(H,L,pis){edShow(H,L);ED.prev.shaping=pis;}
// Flatten, smooth or raise written to every block with a share in it, as one Undo step.
// A vertex that several of the blocks share is flattened and smoothed from one height, their
// average, so it stays one point; a raise adds the same amount to each. fn(z, own, f, x, y)
// gives a vertex's new world height from that average, its own height and its weight.
function edTerrShape(group,parts,fn,what){
  const key=(t,i,j)=>(t.org[0]+i*TER_STEP)+','+(t.org[1]+j*TER_STEP),sum=new Map();
  for(const pi of group){const t=edPrOfPi(pi).d;for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++){const k=key(t,i,j),s=sum.get(k)||[0,0];s[0]+=t.org[2]+t.heights[j*t.W+i];s[1]++;sum.set(k,s);}}
  const Z=k=>{const s=sum.get(k);return s?s[0]/s[1]:null;};
  const done=parts.map(p=>{const pr=edPrOfPi(p.pi),T=edTerrData(pr);
    for(const[i,j,f]of p.reach.near){const v=T.V[j*T.W+i],x=T.org[0]+i*TER_STEP,y=T.org[1]+j*TER_STEP;
      v.h=Math.round((fn(Z(x+','+y),T.org[2]+v.h,f,x,y,Z)-T.org[2])*100)/100;}
    return{pr:pr,T:T};});
  if(group.length<2&&done[0].pr===edTerr()){edSetTerr(done[0].T,what);return;}
  const ops=[];let over=0;
  for(const d of done){edTerrCheck(d.T);if(edTerrSpan(d.T).n)over++;const ins=edTerrText(d.T),del=D.srcText.slice(d.pr.ts,d.pr.te);
    if(ins!==del)ops.push({at:d.pr.ts,del:del,ins:ins,sel:null});}
  if(!ops.length){flash('No change');return;}
  const keep=[...SEL];
  edDoMany(ops,what+(over?' - '+over+' block'+(over===1?' spans':'s span')+' more than 510 in height (a .bsp holds 510 above each patch\'s lowest point)':''));
  SEL.clear();for(const k of keep){const n=+k.slice(1);if(k[0]!=='p'||SC.prims[n])SEL.add(k);}selectionChanged();lineDirty=true;requestDraw();}
function edTerrDown(x,y,e){
  if(ED.terr==='holes')return edTerrHolesDown(x,y);
  const h=edTerrHit(x,y),q=edPrimOfHit(h);if(!q||q.kind!==2||!h.point){if(q){edSelectHit(h);flash('The Terrain tool works on terrain blocks');return true;}return false;}
  // pressing one of two or more selected blocks keeps them selected and works across them all
  const group=edTerrGroup(q.pi),many=group.length>1;
  if(!many)edSelectHit(h);
  const mode=ED.terr,C=h.point,one=edTerrOne(e),whole=!one&&edTerrWhole(e),parts=one?edTerrOneReaches(q.pi,C):edTerrReaches(group,C,whole);
  // Alt can reach into blocks beside the selection: they share in the edit
  const shaped=one?parts.map(p=>p.pi):group;
  if(!parts.length){flash('no terrain vertex within '+ED.trad+' units of that spot');return true;}
  const spots=new Set();for(const p of parts)for(const[i,j]of p.reach.near)spots.add((p.t.org[0]+i*TER_STEP)+','+(p.t.org[1]+j*TER_STEP));
  // one point alone: its height, which a drag keeps to the .bsp's 2-unit steps
  let pt=null;if(one){const p=parts.find(p=>p.reach.one.here);if(p&&p.reach.one.pick.pts.length===1){const[i,j]=p.reach.one.pick.pts[0];pt=tVert(p.t,i,j)[2];}}
  const count=spots.size,of=one?' (Alt: '+(pt?'one point':parts.some(p=>p.reach.one.here&&p.reach.one.pick.tri)?'one triangle':'one edge')+')':!many?(whole?' (the whole cell)':''):whole?' (all of the '+group.length+' selected blocks)':' across '+parts.length+' of the '+group.length+' selected blocks';
  if(mode==='flatten'){edTerrShape(shaped,parts,(z,own,f)=>z+(C[2]-z)*Math.min(1,f*1.5),'Flattened '+count+' vertices to '+fmt(Math.round(C[2]))+of);edTerrHover(x,y,e);return true;}
  if(mode==='smooth'){edTerrShape(shaped,parts,(z,own,f,px,py,Z)=>{let s=0,c=0;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const v=Z((px+di*TER_STEP)+','+(py+dj*TER_STEP));if(v==null)continue;s+=v;c++;}return z+(s/c-z)*f;},'Smoothed '+count+' vertices'+of);edTerrHover(x,y,e);return true;}
  // raise / lower: drag up or down
  const sp=project(C),up=project(vadd(C,[0,0,64]));const ppu=sp&&up?Math.max(0.05,Math.hypot(up[0]-sp[0],up[1]-sp[1])/64):1;
  const d={kind:'traise',amt:0,y0:y};
  // yellow: the triangles where they would end up; green: how far each vertex moves
  d.move=(mx,my)=>{d.amt=Math.round((d.y0-my)/ppu/2)*2;if(pt!=null&&d.amt)d.amt=Math.round((Math.round((pt+d.amt)/2)*2-pt)*100)/100;const H=[],L=[];
    for(const p of parts){edTerrReachLines(L,p.t,p.reach,d.amt);
      for(const[i,j,f]of p.reach.near){const v=tVert(p.t,i,j);segPush(H,v,[v[0],v[1],v[2]+d.amt*f],C_GOOD);}}
    edTerrShow(H,L,parts.map(p=>p.pi));flash((d.amt>=0?'raise ':'lower ')+Math.abs(d.amt)+of+(pt!=null?' - height '+fmt(Math.round((pt+d.amt)*100)/100):''));};
  d.up=(mx,my,ev)=>{EDDRAG=null;edShow();if(!d.amt)return;edTerrShape(shaped,parts,(z,own,f)=>own+d.amt*f,(d.amt>0?'Raised ':'Lowered ')+count+' vertices by '+(whole?'':'up to ')+Math.abs(d.amt)+of);if(ev)edTerrHover(mx,my,ev);};
  EDDRAG=d;d.move(x,y);return true;}

// what is selected, in one line, with Delete
function edSelSummary(){
  if(!ED.sel&&ED._entOnly)return'';    // an entity: the help above says Modify has it
  if(!ED.sel)return'<div class="co" style="margin-top:4px">Nothing selected: click a brush, patch or terrain block (any tool selects what it is used on).</div>';
  const pr=MAP.ents[ED.sel.ei]&&MAP.ents[ED.sel.ei].prims[ED.sel.bn];if(!pr)return'';
  const who=ED.sel.ei===0?'the world':entName(ED.sel.ei);let s='';
  if(pr.kind===0){let bb=null;try{bb=edBounds(edFaces(pr));}catch(_e){}s='Brush '+ED.sel.bn+' of '+esc(who)+' - '+pr.d.faces.length+' faces'+(bb?', '+[0,1,2].map(k=>fmt(bb.mx[k]-bb.mn[k])).join(' x '):'');}
  else if(pr.kind===1)s='Patch '+ED.sel.bn+' of '+esc(who)+' - '+pr.d.w+' x '+pr.d.h+' points, '+esc(pr.d.tex);
  else s='Terrain '+ED.sel.bn+' - '+(pr.d.W-1)*64+' x '+(pr.d.H-1)*64+' units';
  // Delete is last in the panel (edEntBtns), beside Edit parameters for a brush entity
  return'<div class="row" style="gap:4px;align-items:center;margin-top:6px"><span style="flex:1"><b>'+s+'</b></span></div>';}
// =============================================================================
//  [07] CORNERS, EDGES AND MORE
// =============================================================================
// part 2: corners and edges, patch points, textures, region, terrain blocks
const TEXPRESETS=[['','- tool textures -'],['common/caulk','caulk (unseen faces)'],['common/hint','hint (vis split)'],['common/vis','vis (MOHAA vis brush)'],
  ['common/skip','skip (hint brush sides)'],['common/clip','clip (blocks all)'],['common/playerclip','player clip'],['common/monster','AI clip'],
  ['common/nodraw','nodraw'],['common/trigger','trigger'],['common/origin','origin'],['common/areaportal','area portal'],['common/ladder','ladder'],
  ['common/caulksky','caulk sky'],['common/weapon','weapon clip'],['common/foliageclip','foliage clip (shots rustle leaves)']];
// ---- a convex hull (incremental): the brush made from its corners again ----------------------
function hull3(P){
  const n=P.length;if(n<4)return null;
  let sz=0;for(const p of P)for(const q of P)sz=Math.max(sz,Math.abs(p[0]-q[0]),Math.abs(p[1]-q[1]),Math.abs(p[2]-q[2]));
  const eps=Math.max(1e-6,sz*1e-7);
  const mk=(a,b,c)=>{const nn=vnorm(vcross(vsub(P[b],P[a]),vsub(P[c],P[a])));return nn?{v:[a,b,c],n:nn,d:vdot(nn,P[a])}:null;};
  // a first tetrahedron: four corners not on one plane
  let i1=-1,best=0;for(let i=1;i<n;i++){const d=vlen3(vsub(P[i],P[0]));if(d>best){best=d;i1=i;}}if(i1<0)return null;
  let i2=-1;best=0;for(let i=1;i<n;i++){const d=vlen3(vcross(vsub(P[i1],P[0]),vsub(P[i],P[0])));if(d>best){best=d;i2=i;}}if(i2<0||best<eps)return null;
  const f0=mk(0,i1,i2);let i3=-1;best=0;for(let i=1;i<n;i++){const d=Math.abs(vdot(f0.n,P[i])-f0.d);if(d>best){best=d;i3=i;}}if(i3<0||best<eps)return null;
  const cen=[0,1,2].map(k=>(P[0][k]+P[i1][k]+P[i2][k]+P[i3][k])/4);
  let F=[];const add=(a,b,c)=>{let f=mk(a,b,c);if(!f)return;if(vdot(f.n,cen)-f.d>0)f=mk(a,c,b);if(f)F.push(f);};
  add(0,i1,i2);add(0,i1,i3);add(0,i2,i3);add(i1,i2,i3);
  const used=new Set([0,i1,i2,i3]);
  for(let i=0;i<n;i++){if(used.has(i))continue;
    const vis=F.filter(f=>vdot(f.n,P[i])-f.d>eps);if(!vis.length)continue;
    const ed=new Set();for(const f of vis)for(let k=0;k<3;k++)ed.add(f.v[k]+','+f.v[(k+1)%3]);
    F=F.filter(f=>vis.indexOf(f)<0);
    for(const e of ed){const[a,b]=e.split(',').map(Number);if(ed.has(b+','+a))continue;const f=mk(a,b,i);if(f)F.push(f);}}
  return F;}
function vlen3(v){return Math.hypot(v[0],v[1],v[2]);}
// a brush's corners and edges, from its face polygons
function brushGeom(faces){
  const c=edCheck(faces),V=[],key=new Map(),E=new Map();
  const vi=(x,y,z)=>{const k=Math.round(x*1000)+','+Math.round(y*1000)+','+Math.round(z*1000);let i=key.get(k);if(i==null){i=V.length;V.push([x,y,z]);key.set(k,i);}return i;};
  for(const k of c.live){const w=c.ws[k],m=w.length/3,ids=[];for(let q=0;q<m;q++)ids.push(vi(w[q*3],w[q*3+1],w[q*3+2]));
    for(let q=0;q<m;q++){const a=ids[q],b=ids[(q+1)%m],kk=Math.min(a,b)+','+Math.max(a,b);if(a!==b)E.set(kk,[Math.min(a,b),Math.max(a,b)]);}}
  return{V:V,E:[...E.values()]};}
// the brush through these corners: a face for each plane of their hull, each with the
// texture of the old face that faced most the same way
function facesFromCorners(V,old){
  const F=hull3(V);if(!F||F.length<4)throw new Error('the corners don\'t make a solid');
  // The hull is made of triangles. A face of the old brush whose corners were moved is no longer flat, so its
  // triangles lie a little off each other's plane. Triangles that nearly share a plane are one face: the
  // biggest triangle's plane stands for them, when all their corners are within 0.15 of it (a corner of a
  // far smaller triangle can then be off the face by that much at most). Two planes kept apart must differ by more:
  // the brush check drops a face whose middle is within 0.02 of an earlier plane that nearly agrees with it, which
  // left a hole in the brush when two triangles here differed by less than that.
  const area=f=>vlen3(vcross(vsub(V[f.v[1]],V[f.v[0]]),vsub(V[f.v[2]],V[f.v[0]])));
  F.sort((a,b)=>area(b)-area(a));
  const groups=[];
  for(const f of F){let g=groups.find(g=>vdot(g.n,f.n)>0.99999&&f.v.every(i=>Math.abs(vdot(g.n,V[i])-g.d)<0.15));if(!g)groups.push({n:f.n,d:f.d,v:f.v});}
  const opl=old.map(planeOf);
  const out=groups.map(g=>{
    let bi=0,bd=-2;opl.forEach((pl,k)=>{if(!pl)return;const d=vdot(pl,g.n)-(Math.abs(pl[3]-g.d)<0.01?0:1e-3);if(d>bd){bd=d;bi=k;}});
    const src=old[bi];let P=[V[g.v[0]],V[g.v[1]],V[g.v[2]]];
    const nn=vcross(vsub(P[0],P[1]),vsub(P[2],P[1]));if(vdot(nn,g.n)<0)P=[P[2],P[1],P[0]];
    return edKeepAxis(Object.assign({},src,{p:[].concat(P[0],P[1],P[2]),sh:src.sh.slice(),sc:src.sc.slice(),tm:src.tm?[src.tm[0].slice(),src.tm[1].slice()]:null}),src.p);});
  edCheck(out);return out;}
// the axis plane a dragged point slides on: the one most square to the view (Shift: up / down)
function dragPlaneAxis(){const f=camAxes().f;return[0,1,2].reduce((a,k)=>Math.abs(f[k])>Math.abs(f[a])?k:a,0);}
// dir: Ctrl's way ("forward and backward"), a line through the point in steps of the grid
// S (rsNear): what is beside it, landed on exactly with Grid off
function pointDrag(P0,mx,my,vert,dir,S){
  if(dir)return vadd(P0,vscale(dir,rsAlong(P0,dir,rayLineT(mx,my,P0,dir),S)));
  if(vert){const t=rayLineT(mx,my,P0,[0,0,1]);if(GRID.on)return[P0[0],P0[1],snapV(P0[2]+t)];
    const s=rsAlong(P0,[0,0,1],t,S);return[P0[0],P0[1],S&&S.hit?P0[2]+s:rsRound(P0[2]+t,rsPpu(vadd(P0,[0,0,t]),[0,0,1]))];}
  const ax=dragPlaneAxis(),q=rayPlane(mx,my,AXV(ax),P0[ax]);if(!q)return null;
  if(GRID.on)return[0,1,2].map(k=>k===ax?P0[k]:snapV(q[k]));
  q[ax]=P0[ax];return rsAcross(q,ax,S,mx,my);}
// Ctrl's direction for a dragged edge: level with the world and across the edge (the way a wall
// edge pushes in and out); for a corner, a patch point or an upright edge, the way the view looks
function edFwdDir(e){
  const f=camAxes().f;let d=[f[0],f[1],0];
  if(e){const c=[-e[1],e[0],0];if(Math.hypot(c[0],c[1])>1e-3*Math.hypot(e[0],e[1],e[2])+1e-9)d=c;}
  const L=Math.hypot(d[0],d[1]);return L>1e-6?[d[0]/L,d[1]/L,0]:[0,1,0];}
// how big a corner's white cross is: the same on screen at any distance (within limits), and
// never more than a fifth of the shortest edge at that corner, so a tiny brush's crosses are tiny
function edVertR(G,i){
  const p=G.V[i],c=cam.pos,dist=Math.hypot(p[0]-c[0],p[1]-c[1],p[2]-c[2]);
  let r=Math.min(8,Math.max(0.5,dist*0.008)),m=1e30;
  for(const e of G.E){const o=e[0]===i?e[1]:e[1]===i?e[0]:-1;if(o>=0)m=Math.min(m,vlen3(vsub(G.V[o],p)));}
  if(m<1e30)r=Math.min(r,m*0.2);
  return Math.max(0.1,r);}
// the corner, edge or patch point of the selected brush or patch near the mouse
// edgeOnly (Alt: split an edge): only edges are looked at, the nearest one within 8 pixels
function edGrabAt(x,y,edgeOnly){
  const pr=ED.sel&&MAP.ents[ED.sel.ei]&&MAP.ents[ED.sel.ei].prims[ED.sel.bn];if(!pr||TURN.has(ED.sel.ei))return null;
  if(pr.kind===0){let G;try{G=brushGeom(edFaces(pr));}catch(_e){return null;}
    // a corner is taken within 10 pixels, less where its edges are short on screen, so the edges
    // of a tiny brush can still be picked
    const sc=G.V.map(v=>project(v)),reach=G.V.map(()=>10);
    for(const e of G.E){const a=sc[e[0]],b=sc[e[1]];if(!a||!b)continue;const l=Math.hypot(a[0]-b[0],a[1]-b[1])*0.35;
      reach[e[0]]=Math.min(reach[e[0]],Math.max(3,l));reach[e[1]]=Math.min(reach[e[1]],Math.max(3,l));}
    let bv=-1,bd=1e9;if(!edgeOnly)G.V.forEach((v,i)=>{const s=sc[i];if(!s)return;const d=Math.hypot(s[0]-x,s[1]-y);if(d<reach[i]&&d<bd){bd=d;bv=i;}});
    if(bv>=0)return{kind:'vert',pr:pr,G:G,ids:[bv]};
    let be=null;
    bd=edgeOnly?8:6;for(const e of G.E){const a=project(G.V[e[0]]),b=project(G.V[e[1]]);if(!a||!b)continue;const d=segDist2(x,y,a,b);if(d<bd){bd=d;be=e;}}
    if(be)return{kind:'edge',pr:pr,G:G,ids:be.slice()};
    return null;}
  if(pr.kind===1){const P=edPatchData(pr);let bi=-1,bd=12;
    for(let k=0;k<P.pts.length/5;k++){const s=project([P.pts[k*5],P.pts[k*5+1],P.pts[k*5+2]]);if(!s)continue;const d=Math.hypot(s[0]-x,s[1]-y);if(d<bd){bd=d;bi=k;}}
    if(bi>=0)return{kind:'ppt',pr:pr,P:P,k:bi};}
  return null;}
function segDist2(px,py,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;let t=l2?((px-a[0])*dx+(py-a[1])*dy)/l2:0;t=Math.max(0,Math.min(1,t));return Math.hypot(px-a[0]-t*dx,py-a[1]-t*dy);}
function edGrabDown(x,y,e){
  const ctrl=!!(e.ctrlKey||e.metaKey);
  let g=edGrabAt(x,y,e.altKey&&!e.shiftKey&&!ctrl);if(!g)return false;
  // Ctrl+Alt+click: the corner or edge is taken away (a patch point stays)
  if(ctrl&&e.altKey&&!e.shiftKey&&g.kind!=='ppt')return edRemoveDown(g);
  // Ctrl+Shift: a corner's edges all longer or shorter, or an edge longer or shorter (the whole
  // face is Ctrl+Shift on the face itself, away from its corners and edges)
  if(ctrl&&e.shiftKey&&g.kind==='vert')return edCornerEdgesDown(g);
  if(ctrl&&e.shiftKey&&g.kind==='edge')return edEdgeLengthDown(x,y,g);
  // Alt: split the edge. A brush is the solid through its corners, so the new corner (the middle of
  // the edge) changes nothing until it is dragged: the press starts dragging it
  if(e.altKey&&!e.shiftKey&&g.kind==='edge'){
    const V=g.G.V.concat([vscale(vadd(g.G.V[g.ids[0]],g.G.V[g.ids[1]]),0.5)]);
    g={kind:'vert',pr:g.pr,G:{V:V,E:g.G.E},ids:[V.length-1],split:true,
      along:vnorm(vsub(g.G.V[g.ids[1]],g.G.V[g.ids[0]]))};}
  // Shift: along the edge (left / right); Ctrl: across it (forward / backward, level); Alt+Shift: up and down
  const vert=e.altKey&&e.shiftKey&&!ctrl,fwd=ctrl,along=e.shiftKey&&!e.altKey&&!ctrl;
  if(g.kind==='ppt'){const P0=[g.P.pts[g.k*5],g.P.pts[g.k*5+1],g.P.pts[g.k*5+2]];
    const d={kind:'ppt',to:P0};
    const dir=fwd?edFwdDir(null):along?edAlongDir(g):null,S=rsNear(g.pr,[P0]);
    d.move=(mx,my)=>{const q=pointDrag(P0,mx,my,vert,dir,S);if(!q)return;d.to=q;const P=edPatchData(g.pr);P.pts[g.k*5]=q[0];P.pts[g.k*5+1]=q[1];P.pts[g.k*5+2]=q[2];
      const H=[];edNetEdges(H,P,C_HOT());if(S.hit)rsMark(H,S.hit.f);edShow(H,null);flash('point ( '+q.map(fmt).join(' ')+' )'+(S.hit?', on '+rsName(S.hit.pi):''));};
    d.up=()=>{EDDRAG=null;edShow();if(d.to.every((v,k)=>v===P0[k]))return;const P=edPatchData(g.pr);P.pts[g.k*5]=d.to[0];P.pts[g.k*5+1]=d.to[1];P.pts[g.k*5+2]=d.to[2];
      edSetPatch(P,'Patch point moved to '+d.to.map(fmt).join(' '));};
    EDDRAG=d;return true;}
  const old=edFaces(g.pr),A=g.G.V[g.ids[0]];
  const d={kind:g.kind,off:[0,0,0],out:null};
  const dir=fwd?edFwdDir(g.kind==='edge'?vsub(g.G.V[g.ids[1]],g.G.V[g.ids[0]]):null):along?edAlongDir(g):null;
  // Ctrl on an edge: it can go either way square to itself (level across it, or the other way, up and down for
  // a level edge); the way the mouse takes it first picks which
  const perp=fwd&&g.kind==='edge'&&!g.split?edPerpAxes(vsub(g.G.V[g.ids[1]],g.G.V[g.ids[0]])):null;
  // (free, only the corner under the mouse can land on something; along a line, any that moves)
  const S=rsNear(g.pr,g.ids.map(i=>g.G.V[i]));
  d.move=(mx,my)=>{const q=perp?edPerpDrag(A,mx,my,perp,x,y,S):pointDrag(A,mx,my,vert,dir,S);if(!q)return;d.off=vsub(q,A);
    const V=g.G.V.map((v,i)=>g.ids.indexOf(i)>=0?vadd(v,d.off):v.slice());
    let ok=true;try{d.out=facesFromCorners(V,old);}catch(_e){ok=false;d.out=null;}
    const H=[];if(ok)facesEdges(H,d.out,C_HOT());else facesEdges(H,old,C_BAD);
    for(const i of g.ids){const p=V[i],r=edVertR(g.G,i);for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=r;b[k]+=r;segPush(H,a,b,C_GOOD);}}
    if(ok&&S.hit)rsMark(H,S.hit.f);
    edShow(H,null);flash((g.kind==='vert'?'corner':'edge')+' by '+d.off.map(fmt).join(' ')+(ok?S.hit?', on '+rsName(S.hit.pi):'':' - that doesn\'t make a solid'));};
  d.up=()=>{EDDRAG=null;edShow();
    const still=!d.out||(!d.off[0]&&!d.off[1]&&!d.off[2]);
    if(still&&g.split)flash('Edge split: the new corner changes nothing until it is dragged (Alt+press the edge, then drag out or in)');
    if(still)return;
    edSetFaces(d.out,(g.split?'Edge split, new corner moved':g.kind==='vert'?'Corner moved':'Edge moved')+' '+d.off.map(fmt).join(' ')+' ('+d.out.length+' faces)');};
  EDDRAG=d;return true;}

// a 3 x 3 matrix's determinant, and x with M x = b by Cramer's rule (det: M's determinant, not 0)
function edDet3(M){return M[0][0]*(M[1][1]*M[2][2]-M[1][2]*M[2][1])-M[0][1]*(M[1][0]*M[2][2]-M[1][2]*M[2][0])+M[0][2]*(M[1][0]*M[2][1]-M[1][1]*M[2][0]);}
function edSolve3(M,b,det){return[0,1,2].map(c=>edDet3(M.map((row,r)=>row.map((v,k)=>k===c?b[r]:v)))/det);}
// A drag that reshapes the selected brush by moving some of its corners: step(mx, my) gives the
// corners as they would be ({V, msg, what}; V null while nothing has changed). The brush is the
// solid through its corners, so faces that are no longer flat split, as with a corner drag.
function edCornersDrag(g,step){
  const old=edFaces(g.pr),d={kind:'reshape',out:null,what:''};
  d.move=(mx,my)=>{const r=step(mx,my);if(!r)return;let ok=true;d.out=null;d.what=r.what;
    if(r.V){try{d.out=facesFromCorners(r.V,old);}catch(_e){ok=false;}}
    const H=[];if(d.out)facesEdges(H,d.out,C_HOT());else facesEdges(H,old,ok?C_HOT():C_BAD);
    edShow(H,null);flash(r.msg+(ok?'':' - that doesn\'t make a solid'));};
  d.up=()=>{EDDRAG=null;edShow();if(!d.out)return;edSetFaces(d.out,d.what+' ('+d.out.length+' faces)');};
  EDDRAG=d;return true;}
// Ctrl+Shift on a corner: every edge meeting it longer (or shorter) by the same amount. The corner
// moves along the one line that stretches all its edges alike (for three edges it always exists;
// with more, the nearest to it); the other corners stay. The amount is in whole units or grid steps.
function edCornerEdgesDown(g){
  const i=g.ids[0],V0=g.G.V,A=V0[i],nb=[];
  for(const e of g.G.E){const o=e[0]===i?e[1]:e[1]===i?e[0]:-1;if(o>=0)nb.push(o);}
  const U=nb.map(o=>vnorm(vsub(A,V0[o]))).filter(Boolean);if(U.length<2){flash('That corner has too few edges');return true;}
  // w with u.w = 1 for each edge u (least squares when there are more than three)
  const M=[0,1,2].map(r=>[0,1,2].map(c=>U.reduce((t,u)=>t+u[r]*u[c],0))),b=[0,1,2].map(r=>U.reduce((t,u)=>t+u[r],0));
  const det=edDet3(M);let w=Math.abs(det)>1e-9?edSolve3(M,b,det):null;
  if(!w||!isFinite(w[0])){const av=vnorm(U.reduce((a,u)=>vadd(a,u),[0,0,0]));if(!av){flash('That corner can\'t be pulled that way');return true;}
    const k=U.reduce((t,u)=>t+vdot(u,av),0)/U.length;w=vscale(av,1/Math.max(k,1e-6));}
  const dir=vnorm(w),wl=vlen3(w),len0=nb.map(o=>vlen3(vsub(A,V0[o])));
  return edCornersDrag(g,(mx,my)=>{
    const s=rsRound(rayLineT(mx,my,A,dir)/wl,rsPpu(A,w));if(!s)return{V:null,msg:'its '+nb.length+' edges as they are',what:''};
    const P=vadd(A,vscale(w,s)).map(v=>Math.round(v*1000)/1000),V=V0.map((v,k)=>k===i?P:v.slice());
    const ch=nb.map((o,k)=>vlen3(vsub(P,V0[o]))-len0[k]),av=ch.reduce((a,c)=>a+c,0)/ch.length;
    return{V:V,msg:'corner '+(s>0?'out':'in')+': its '+nb.length+' edges each about '+fmt(Math.round(Math.abs(av)*100)/100)+(av>=0?' longer':' shorter'),
      what:'Corner pulled '+(s>0?'out':'in')+': its '+nb.length+' edges each about '+fmt(Math.round(Math.abs(av)*100)/100)+(av>=0?' longer':' shorter')};});}
// Ctrl+Shift on an edge: the edge longer or shorter, both its ends sliding along its line by the
// same amount (whole units or grid steps each), the middle staying where it is
function edEdgeLengthDown(x,y,g){
  const A=g.G.V[g.ids[0]],B=g.G.V[g.ids[1]],u=vnorm(vsub(B,A));if(!u)return true;
  const L=vlen3(vsub(B,A)),M=vscale(vadd(A,B),0.5),t0=rayLineT(x,y,M,u),sg=t0<0?-1:1;
  return edCornersDrag(g,(mx,my)=>{
    const e=rsRound((rayLineT(mx,my,M,u)-t0)*sg,rsPpu(M,u));if(!e)return{V:null,msg:'edge '+fmt(Math.round(L*1000)/1000)+' long',what:''};
    if(L+2*e<0.5)return{V:null,msg:'the edge can\'t get any shorter',what:''};
    const r=v=>v.map(c=>Math.round(c*1000)/1000),pA=r(vsub(A,vscale(u,e))),pB=r(vadd(B,vscale(u,e)));
    const V=g.G.V.map((v,k)=>k===g.ids[0]?pA:k===g.ids[1]?pB:v.slice()),nl=fmt(Math.round((L+2*e)*1000)/1000);
    return{V:V,msg:'edge '+(e>0?'longer':'shorter')+' by '+fmt(Math.abs(2*e))+' (now '+nl+')',what:'Edge made '+(e>0?'longer':'shorter')+' by '+fmt(Math.abs(2*e))+' (now '+nl+')'};});}
// Ctrl+Alt+click on a corner or edge: it is taken away. A corner goes and the brush is the solid
// through the rest (the corner cut off flat); an edge's two corners become one at its middle, so
// the faces beside it close up over it. Shown while the button is down; letting go makes it.
function edRemoveDown(g){
  const old=edFaces(g.pr),V0=g.G.V;let V,what;
  if(g.kind==='vert'){V=V0.filter((_v,k)=>k!==g.ids[0]);what='Corner removed';}
  else{const m=vscale(vadd(V0[g.ids[0]],V0[g.ids[1]]),0.5).map(v=>Math.round(v*1000)/1000);
    V=V0.filter((_v,k)=>k!==g.ids[0]&&k!==g.ids[1]).concat([m]);what='Edge removed (its corners joined at its middle)';}
  let out=null;try{out=facesFromCorners(V,old);}catch(_e){}
  if(!out){flash('Taking that '+(g.kind==='vert'?'corner':'edge')+' away leaves no solid');return true;}
  const H=[];facesEdges(H,out,C_HOT());edShow(H,null);
  flash(what.replace(/ removed/,' to be removed')+': let go to remove it, right-click to keep it');
  const d={kind:'remove',move:()=>{},up:()=>{EDDRAG=null;edShow();edSetFaces(out,what+' ('+out.length+' faces)');},cancel:()=>{edShow();flash('Kept');}};
  EDDRAG=d;return true;}
// The two ways square to an edge: a, level across it (the view's, for an upright edge), and b, square to both
function edPerpAxes(e){
  const u=vnorm(e);if(!u)return null;
  const a=edFwdDir(e),b=vnorm(vcross(u,a));if(!b)return null;
  return{a:a,b:b,lock:null};}
// Ctrl on an edge. Until the mouse has gone a few pixels nothing moves; then the way it went picks a or b: the
// one whose line on the screen the mouse followed (an axis pointing into the screen, which shows as a dot,
// is the pick when the mouse went across it). That way is kept for the rest of the drag; the edge then
// follows the mouse along it in grid steps.
function edPerpDrag(P0,mx,my,s,x,y,S){
  if(S)S.hit=null;const dx=mx-x,dy=my-y,m=Math.hypot(dx,dy);
  if(!s.lock){
    if(m<6)return P0.slice();
    const o=project(P0),L=50,sc=v=>{const q=project(vadd(P0,vscale(v,L)));return o&&q?[q[0]-o[0],q[1]-o[1]]:null;};
    const A=sc(s.a),B=sc(s.b);
    if(!A||!B)s.lock='a';
    else{const la=Math.hypot(A[0],A[1]),lb=Math.hypot(B[0],B[1]),big=Math.max(la,lb);
      // a line that shows short beside the other one points into the screen: the mouse crossing it is its way
      const score=(v,l)=>l<0.3*big?0.5:Math.abs(dx*v[0]+dy*v[1])/(m*l);
      s.lock=score(A,la)>=score(B,lb)?'a':'b';}}
  const dir=s.lock==='a'?s.a:s.b,t=rsAlong(P0,dir,rayLineT(mx,my,P0,dir),S);
  return vadd(P0,vscale(dir,t));}
// Shift's way for a dragged point: along its edge. An edge slides along itself; a corner runs along the
// one of its edges that lies most across the screen (left / right); a patch point along its row of the
// patch. Falls back to the level line across the view when the choice has no length.
function edAlongDir(g){
  const r=camAxes().r,lev=vnorm([r[0],r[1],0])||[1,0,0];
  if(g.kind==='edge')return vnorm(vsub(g.G.V[g.ids[1]],g.G.V[g.ids[0]]))||lev;
  if(g.kind==='ppt'){const h=g.P.h,i=g.k%h,a=i>0?g.k-1:g.k,b=i<h-1?g.k+1:g.k,o=k=>[g.P.pts[k*5],g.P.pts[k*5+1],g.P.pts[k*5+2]];
    return vnorm(vsub(o(b),o(a)))||lev;}
  if(g.along)return g.along;
  const i=g.ids[0];let best=null,bs=-1;
  for(const e of g.G.E){const o=e[0]===i?e[1]:e[1]===i?e[0]:-1;if(o<0)continue;
    const u=vnorm(vsub(g.G.V[o],g.G.V[i]));if(!u)continue;const sc=Math.abs(vdot(u,r));if(sc>bs){bs=sc;best=u;}}
  return best||lev;}
// Ctrl+Shift: the face a grabbed corner or edge belongs to (the one of them most facing the camera), or the
// face under the mouse; null when there is none
function edScaleTarget(g,q){
  let pr,k=-1;
  if(g&&g.kind!=='ppt')pr=g.pr;else if(q&&q.kind===0){pr=q.pr;k=q.side;}else return null;
  const faces=edFaces(pr),c=edCheck(faces);
  if(k<0){
    const pts=g.ids.map(i=>g.G.V[i]);
    const has=(w,p)=>{for(let i=0;i<w.length;i+=3)if(Math.abs(w[i]-p[0])<0.05&&Math.abs(w[i+1]-p[1])<0.05&&Math.abs(w[i+2]-p[2])<0.05)return true;return false;};
    let best=-1e9;
    for(const f of c.live){const w=c.ws[f],pl=planeOf(faces[f]);if(!w||!pl||!pts.every(p=>has(w,p)))continue;
      const m=w.length/3,C=[0,0,0];for(let i=0;i<w.length;i++)C[i%3]+=w[i]/m;
      const sc=pl[0]*(cam.pos[0]-C[0])+pl[1]*(cam.pos[1]-C[1])+pl[2]*(cam.pos[2]-C[2]);
      if(sc>best){best=sc;k=f;}}
    if(k<0)return null;}
  const w=c.ws[k],pl=planeOf(faces[k]);if(!w||!pl)return null;
  return{pr:pr,faces:faces,k:k,w:w,pl:pl};}
// Ctrl+Shift+drag: the whole face grows or shrinks in its own plane, every edge moving out (or in) the same
// distance, so an octagon stays an octagon; the faces beside it tilt to meet it (the brush is the solid
// through its corners, as for a corner drag). The mouse moving away from the face's middle grows it, toward the middle shrinks it.
function edScaleFaceDown(x,y,g,h0,q0){
  const h=h0||edHit(x,y),q=q0||edPrimOfHit(h);
  if(!g){if(!q)return false;edSelectHit(h);
    if(q.kind!==0){flash('Ctrl+Shift grows or shrinks a brush face');return true;}}
  const T=edScaleTarget(g,q);if(!T)return true;
  const n=T.pl.slice(0,3),m=T.w.length/3,old=T.faces;
  let G;try{G=brushGeom(old);}catch(_e){return true;}
  const V=[],C=[0,0,0];for(let i=0;i<m;i++){const p=[T.w[i*3],T.w[i*3+1],T.w[i*3+2]];V.push(p);for(let k=0;k<3;k++)C[k]+=p[k]/m;}
  // each edge's outward direction in the face
  const o=V.map((a,i)=>{const t=vnorm(vcross(vsub(V[(i+1)%m],a),n));if(!t)return null;return vdot(t,vsub(a,C))<0?vscale(t,-1):t;});
  if(o.some(t=>!t)){flash('That face has an edge with no length');return true;}
  // the corner of each pair of neighbouring edges, moved so both edges have moved out by dd
  const grow=dd=>{const out=[];for(let i=0;i<m;i++){const a=o[(i+m-1)%m],b=o[i],den=1+vdot(a,b);if(den<1e-6)return null;
    out.push(vadd(V[i],vscale(vadd(a,b),dd/den)));}return out;};
  const ids=V.map(p=>G.V.findIndex(v=>Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])<0.05));
  if(ids.some(i=>i<0)){flash('That brush can\'t be reshaped this way');return true;}
  const P0=g?vscale(g.ids.map(i=>g.G.V[i]).reduce((a,b)=>vadd(a,b)),1/g.ids.length):(h.point||C);
  const r0=vlen3(vsub(P0,C));      // how far from the middle the press was
  const d={kind:'facescale',dd:0,ok:true,out:null};
  d.move=(mx,my)=>{const P=rayPlane(mx,my,n,T.pl[3]);if(!P)return;
    const dd=rsRound(vlen3(vsub(P,C))-r0,rsPpu(C,vnorm(vsub(P,C))||o[0])),nv=dd?grow(dd):null;d.dd=dd;
    let ok=true;d.out=null;
    if(dd){
      ok=!!nv&&nv.every((p,i)=>vdot(vsub(nv[(i+1)%m],p),vsub(V[(i+1)%m],V[i]))>1e-6);
      if(ok){const A=G.V.map(v=>v.slice());ids.forEach((gi,j)=>{A[gi]=nv[j];});try{d.out=facesFromCorners(A,old);}catch(_e){ok=false;d.out=null;}}}
    d.ok=ok;
    const H=[];if(d.out)facesEdges(H,d.out,C_HOT());else facesEdges(H,old,ok?C_HOT():C_BAD);
    if(ok&&nv)for(let i=0;i<m;i++)segPush(H,nv[i],nv[(i+1)%m],C_GOOD);
    edShow(H,null,true);
    flash(ok?'face '+(dd>=0?'out ':'in ')+Math.abs(dd)+' all round':'that would turn the brush inside out');};
  d.up=()=>{EDDRAG=null;edShow();if(!d.dd||!d.ok||!d.out)return;
    edSetFaces(d.out,'Face '+T.k+(d.dd>0?' grown ':' shrunk ')+'by '+fmt(Math.abs(d.dd))+' all round ('+d.out.length+' faces)');};
  EDDRAG=d;return true;}
// the selected brush's corners, shown while Resize is on
let _edMkCam=null;
function edCornerMarks(L){
  if(ED.tool!=='resize'||!ED.sel||TURN.has(ED.sel.ei))return;
  _edMkCam=cam.pos.slice();const pr=MAP.ents[ED.sel.ei]&&MAP.ents[ED.sel.ei].prims[ED.sel.bn];if(!pr||pr.kind!==0)return;
  let G;try{G=brushGeom(edFaces(pr));}catch(_e){return;}
  // the corners the mouse would take are green (red: Ctrl+Alt would remove them), the rest white
  const hot=_edRzMk&&_edRzMk.sel===ED.sel.ei+':'+ED.sel.bn?_edRzMk:null;
  G.V.forEach((p,i)=>{const r=edVertR(G,i),c=hot&&hot.ids.includes(i)?hot.c:[1,1,1,0.9];for(let k=0;k<3;k++){const a=p.slice(),b=p.slice();a[k]-=r;b[k]+=r;segPush(L,a,b,c);}});}

// ---- textures on faces -------------------------------------------------------------------
function edTexBox(){return edTexOk(($('edTex')&&$('edTex').value||'').trim()||'common/caulk');}
// Rotate / Slide: drag a brush face's texture freely. The face is selected by the press; while the
// mouse moves the face's texture follows it (the faces' picture is changed on the card at once), and
// the release makes it one change (one Undo). Rotate turns about the middle of the face.
// The faces Rotate or Slide moves together: when the face pressed is one of several selected (on
// one brush, or on several), all of them; else null and only the pressed face moves.
function edAdjGroup(q){
  const M=edMulti();
  if(M&&M.has('p'+q.pi)&&M.get('p'+q.pi).has(q.side)){
    const L=[];for(const[kk,set]of M)for(const k of set)L.push({pi:+kk.slice(1),k:k});
    return L.length>1?L:null;}
  const S=edFaceSet(),r=SC.prims[q.pi];
  if(S&&r&&ED.sel&&r.ent===ED.sel.ei&&r.bn===ED.sel.bn&&S.has(q.side))return[...S].map(k=>({pi:q.pi,k:k}));
  return null;
}
// Slide's lock (lock slide ↔ / ↕): the drag dd (a move in the world, on the face pressed, whose
// texture vectors are V and normal n) kept to the way that moves its picture left-right only
// (or up-down only). Every face the drag moves takes this same move, so faces side by side stay
// lined up as they do in a free slide.
function edSlideDrag(dd,V,n){
  if(!ED.slideLock)return dd;
  const S=V.slice(0,3),T=V.slice(4,7),h=ED.slideLock==='h',go=h?S:T,hold=h?T:S;
  const u=vcross(n,hold),k=vdot(go,u);       // u: in the face, along which the held one doesn't change
  return Math.abs(k)<1e-9?dd:vscale(u,vdot(go,dd)/k);}
// a face's shift after the move dd: a shift the move doesn't change keeps its exact number
function edSlideShift(sh,V,dd){
  return[0,1].map(a=>{const m=V[a*4]*dd[0]+V[a*4+1]*dd[1]+V[a*4+2]*dd[2];return Math.abs(m)<1e-6?sh[a]:Math.round((sh[a]-m)*10)/10;});}
// Rotate or Slide on every selected face at once. The drag is measured on the pressed face. Slide
// moves each face's picture by the same distance in the world. Rotate turns each face's picture by
// the same angle (the other way on a face turned away from the pressed one) about the middle of the
// pressed face, so faces side by side stay lined up. One Undo step for all of them.
function edTexAdjGroup(x,y,h,q,group){
  const mode=ED.txAdj,B=new Map(),T=[];
  for(const g of group){
    let b=B.get(g.pi);
    if(!b){const r=SC.prims[g.pi],pr=r&&MAP.ents[r.ent].prims[r.bn];if(!pr||pr.kind!==0)continue;b={pi:g.pi,pr:pr,fs:edFaces(pr)};B.set(g.pi,b);}
    const f=b.fs[g.k];if(!f||f.tm)continue;
    const pl=planeOf(f);if(!pl)continue;
    T.push({b:b,k:g.k,f:f,pl:pl,sh:f.sh.slice(),rot:f.rot,sc:f.sc.slice()});}
  const L=T.find(t=>t.b.pi===q.pi&&t.k===q.side);
  if(!L||T.length<2)return false;
  const n=L.pl.slice(0,3),c=edCheck(L.b.fs),w=c.ws[L.k];if(!w)return false;
  const C=[0,0,0],m=w.length/3;for(let i=0;i<w.length;i++)C[i%3]+=w[i]/m;
  const P0=rayPlane(x,y,n,L.pl[3])||h.point;if(!P0)return false;
  const st=(V,p)=>[p[0]*V[0]+p[1]*V[1]+p[2]*V[2]+V[3],p[0]*V[4]+p[1]*V[5]+p[2]*V[6]+V[7]];
  for(const t of T){t.V0=texVecs(t.pl,t.sh,t.rot,t.sc);t.stC=st(t.V0,C);
    t.flip=(t.pl[0]*n[0]+t.pl[1]*n[1]+t.pl[2]*n[2])<0?-1:1;}
  const V0=L.V0,want=st(V0,P0);
  let e1=vsub(P0,C);e1=vsub(e1,vscale(n,vdot(e1,n)));
  if(Math.hypot(e1[0],e1[1],e1[2])<1e-3){const a=Math.abs(n[2])<0.9?[0,0,1]:[1,0,0];e1=vsub(a,vscale(n,vdot(a,n)));}
  e1=vscale(e1,1/Math.hypot(e1[0],e1[1],e1[2]));const e2=vcross(n,e1);
  const r1=v=>Math.round(v*10)/10;
  const put=()=>{for(const t of T)edTexPreview({pi:t.b.pi},t.k,t.f);};
  const d={kind:'texadj',moved:false,out:null};
  d.move=(mx,my)=>{
    const P=rayPlane(mx,my,n,L.pl[3]);if(!P)return;
    let say;
    if(mode==='slide'){
      const dd=edSlideDrag(vsub(P,P0),L.V0,n);
      for(const t of T){t.f.sh=edSlideShift(t.sh,t.V0,dd);t.f.rot=t.rot;}
      say='shift '+L.f.sh.map(fmt).join(' ');}
    else{
      const r=vsub(P,C),th=Math.atan2(vdot(r,e2),vdot(r,e1))*180/Math.PI;
      let best=null;
      for(const sg of[1,-1]){
        const rot=((Math.round((L.rot+sg*th)*10)/10)%360+360)%360,V=texVecs(L.pl,[0,0],rot,L.sc);
        const sh=[L.stC[0]-(C[0]*V[0]+C[1]*V[1]+C[2]*V[2]),L.stC[1]-(C[0]*V[4]+C[1]*V[5]+C[2]*V[6])];
        const mv=st(texVecs(L.pl,sh,rot,L.sc),P),e=Math.abs(mv[0]-want[0])+Math.abs(mv[1]-want[1]);
        if(!best||e<best.e)best={e:e,rot:rot};}
      const delta=best.rot-L.rot;
      for(const t of T){
        const rot=(((Math.round((t.rot+t.flip*delta)*10)/10)%360)+360)%360,V=texVecs(t.pl,[0,0],rot,t.sc);
        t.f.rot=rot;t.f.sh=[r1(t.stC[0]-(C[0]*V[0]+C[1]*V[1]+C[2]*V[2])),r1(t.stC[1]-(C[0]*V[4]+C[1]*V[5]+C[2]*V[6]))];}
      say='rotate '+fmt(L.f.rot);}
    d.moved=true;put();
    flash(T.length+' faces: '+say);};
  const back=()=>{for(const t of T){t.f.sh=t.sh.slice();t.f.rot=t.rot;}put();};
  d.cancel=back;
  d.up=()=>{EDDRAG=null;edShow();
    if(!d.moved){edPanel();return;}
    const ops=[];
    for(const b of B.values()){const was=D.srcText.slice(b.pr.ts,b.pr.te),ins=edBrushText(b.fs);if(ins!==was)ops.push({at:b.pr.ts,del:was,ins:ins,sel:null});}
    if(!ops.length){back();edPanel();return;}
    const M=edMulti(),keys=[...SEL],said=T.length+' faces, texture '+(mode==='slide'?'slid':'turned');
    if(ops.length===1&&!M){
      const b=[...B.values()][0],set=new Set(T.map(t=>t.k));
      edSetFaces(b.fs,said);edPickFaces(b.pi,set,q.side);return;}
    edDoMany(ops,said);
    SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
    ED.face=-1;ED.faceOnly=true;ED.txBrush=false;ED.faces=null;ED.multi=M;edSelFaceShow();edPanel();};
  EDDRAG=d;return true;}
function edTexAdjDown(x,y,h,q){
  edTurnStop(x,y);
  // pressed on one of several selected faces: they all move (the selection stays as it is)
  {const G=edAdjGroup(q);if(G&&edTexAdjGroup(x,y,h,q,G))return true;}
  edSelectHit(h);
  ED.faceOnly=true;ED.txBrush=false;ED.face=q.side;ED.faces=null;ED.multi=null;edSelFaceShow();
  const faces=edFaces(q.pr),k=q.side,f=faces[k],pl=planeOf(f);
  if(!pl)return true;
  if(f.tm){flash('This face uses brush-primitive texturing: its matrix is kept as it is');return true;}
  const n=pl.slice(0,3),mode=ED.txAdj,base={sh:f.sh.slice(),rot:f.rot,sc:f.sc.slice()};
  const c=edCheck(faces),w=c.ws[k];if(!w)return true;
  const C=[0,0,0],m=w.length/3;for(let i=0;i<w.length;i++)C[i%3]+=w[i]/m;
  const P0=rayPlane(x,y,n,pl[3])||h.point;if(!P0)return true;
  const st=(V,p)=>[p[0]*V[0]+p[1]*V[1]+p[2]*V[2]+V[3],p[0]*V[4]+p[1]*V[5]+p[2]*V[6]+V[7]];
  const V0=texVecs(pl,base.sh,base.rot,base.sc),want=st(V0,P0),stC=st(V0,C);
  // two axes lying in the face, the first towards the press
  let e1=vsub(P0,C);e1=vsub(e1,vscale(n,vdot(e1,n)));
  if(Math.hypot(e1[0],e1[1],e1[2])<1e-3){const a=Math.abs(n[2])<0.9?[0,0,1]:[1,0,0];e1=vsub(a,vscale(n,vdot(a,n)));}
  e1=vscale(e1,1/Math.hypot(e1[0],e1[1],e1[2]));const e2=vcross(n,e1);
  const r1=v=>Math.round(v*10)/10;
  const set=(sh,rot)=>{f.sh=sh;f.rot=rot;edTexPreview(q,k,f);};
  const d={kind:'texadj',sh:base.sh.slice(),rot:base.rot,moved:false};
  d.move=(mx,my)=>{
    const P=rayPlane(mx,my,n,pl[3]);if(!P)return;
    if(mode==='slide'){
      const dd=edSlideDrag(vsub(P,P0),V0,n);
      d.sh=edSlideShift(base.sh,V0,dd);d.rot=base.rot;}
    else{
      const r=vsub(P,C),th=Math.atan2(vdot(r,e2),vdot(r,e1))*180/Math.PI;
      let best=null;
      for(const sg of[1,-1]){
        const rot=((Math.round((base.rot+sg*th)*10)/10)%360+360)%360,V=texVecs(pl,[0,0],rot,base.sc);
        const sh=[stC[0]-(C[0]*V[0]+C[1]*V[1]+C[2]*V[2]),stC[1]-(C[0]*V[4]+C[1]*V[5]+C[2]*V[6])];
        const got=st(texVecs(pl,sh,rot,base.sc),P0),err=Math.abs(got[0]-want[0])+Math.abs(got[1]-want[1]);
        // the texture has to follow the mouse: the turn whose picture carries the press point round to the mouse
        const mv=st(texVecs(pl,sh,rot,base.sc),P),err2=Math.abs(mv[0]-want[0])+Math.abs(mv[1]-want[1]);
        if(!best||err2<best.e)best={e:err2,rot:rot,sh:sh.map(r1),e0:err};}
      d.rot=best.rot;d.sh=best.sh;}
    d.moved=true;set(d.sh,d.rot);
    flash(mode==='slide'?'shift '+d.sh.map(fmt).join(' '):'rotate '+fmt(d.rot)+' (shift '+d.sh.map(fmt).join(' ')+')');};
  d.cancel=()=>{set(base.sh,base.rot);};
  d.up=()=>{EDDRAG=null;edShow();
    if(!d.moved||(d.rot===base.rot&&d.sh[0]===base.sh[0]&&d.sh[1]===base.sh[1])){if(d.moved)set(base.sh,base.rot);edPanel();return;}
    const out=edFaces(q.pr);out[k].sh=d.sh;out[k].rot=d.rot;
    edSetFaces(out,'Face '+k+' texture: '+(mode==='slide'?'slid to shift '+d.sh.map(fmt).join(' '):'turned to '+fmt(d.rot)));
    ED.face=k;ED.faceOnly=true;edSelFaceShow();edPanel();};
  EDDRAG=d;return true;}
// a brush face's picture as these texture settings lay it, on the card without rebuilding the map
function edTexPreview(q,k,f){
  try{
    const pr=SC.prims[q.pi];if(!pr)return;
    const pl=planeOf(f),te=texFor(f.tex),tw=te.w||64,th=te.h||64,V=texVecs(pl,f.sh,f.rot,f.sc);
    for(let fc=pr.f0;fc<pr.f1;fc++){if(SC.faceSide[fc]!==k)continue;
      const v0=SC.faceV0[fc],vn=SC.faceVN[fc];
      for(let v=v0;v<v0+vn;v++){const x=SC.pos[v*3],y=SC.pos[v*3+1],z=SC.pos[v*3+2];
        SC.uv[v*2]=(x*V[0]+y*V[1]+z*V[2]+V[3])/tw;SC.uv[v*2+1]=(x*V[4]+y*V[5]+z*V[6]+V[7])/th;}
      gl.bindBuffer(gl.ARRAY_BUFFER,B.uv);gl.bufferSubData(gl.ARRAY_BUFFER,v0*8,SC.uv.subarray(v0*2,(v0+vn)*2));}
    requestDraw();
  }catch(err){console.error(err);}}
function edPaintDown(x,y,e,terr){
  const h=terr?edTerrHit(x,y):edHitT(x,y),q=edPrimOfHit(h);if(!q)return false;
  if(terr&&(q.kind!==2||!h.point)){edSelectHit(h);flash('Terrain paint works on terrain blocks (the Texture tool paints brushes and patches)');return true;}
  if(e.altKey){   // pick: the texture under the mouse (and its tiling) is held, as the eyedropper takes it
    const tx=edTexAt(h);if(tx){let t=null,s=null;try{t=edTileAt(h);s=edSurfAt(h);}catch(_e){}edHoldSet(tx,t,s);}return true;}
  // Ctrl takes the whole brush or block; Shift only adds to the selection or takes out
  const whole=edCtrl(e),group=terr?edTerrGroup(q.pi):null;
  if(!terr&&e.shiftKey){edTexToggle(q,whole);return true;}
  if(!terr&&ED.txAdj&&q.kind===0&&!whole&&h.point)return edTexAdjDown(x,y,h,q);
  // on terrain the Texture tool remembers the patch clicked (Ctrl+click without a held
  // texture: every patch of the block, as Ctrl takes a whole brush)
  const onTerr=!terr&&q.kind===2&&!!h.point;
  if(!terr&&!onTerr)ED.txPatch=null;
  if(onTerr){const at=edPatchAt(q.pr.d,h.point);ED.tileV=null;
    ED.txPatch=whole&&!ED.hold?null:{id:q.ei+':'+q.bn,org:q.pr.d.org.join(' '),pi:at[0],pj:at[1]};}
  edSelectHit(h);
  if(onTerr){edPanel();edSelFaceShow();}
  const terrSay=()=>{const one=edTerrPicked();flash((one?'Terrain patch '+one.join(' ')+' selected':'Every patch of the terrain block selected')+': the buttons below turn, mirror and shift its texture');};
  // a click selects the face it lands on (Ctrl+click: the whole brush), so what is
  // highlighted is what the texture, the face buttons and the eyedropper change
  if(q.kind===0){ED.faceOnly=!whole;ED.txBrush=whole;ED.face=q.side;ED.faces=null;ED.multi=null;edSelFaceShow();}
  // the Texture tool lays only a texture it holds (from the eyedropper, Alt+click, Browse or
  // tool textures); without one a click just selects. Terrain paint lays the Texture box's.
  if(!terr&&!ED.hold){edPanel();if(onTerr)terrSay();return true;}
  const again=()=>{edTerrReselect(group);return true;};
  const tx=terr?edTexBox():ED.hold.tx,hd=ED.hold&&ED.hold.tx===tx?ED.hold.tile:null,dt=hd||(terr?edTerrTaken(tx):null),tl=dt?', its tiling too':'';
  const tileF=(f,k)=>{if(dt&&dt.kind==='face'&&!f.tm){f.sc=dt.sc.slice();f.rot=dt.rot;f.sh=dt.sh.slice();edTileAlign(f,dt,tx,edSideCentre(q.pi,k));}};
  if(q.kind===0){const fs=edFaces(q.pr),sf=edSurfHeld(tx);
    if(whole){const shut=!!sf&&edBlocksVis(q.ei,fs);
      fs.forEach((f,k)=>{edRetex(f,tx);tileF(f,k);if(sf)edSurfLay(f,sf,true);});
      edSetFaces(fs,'Every face of the brush: '+tx+tl+(sf?', surface content '+edSurfSay(sf):'')+edOpenedSay(shut&&!edBlocksVis(q.ei,fs)?1:0));}
    else{const f=fs[q.side];edRetex(f,tx);tileF(f,q.side);if(sf)edSurfLay(f,sf,false);ED.face=q.side;
      if(edBrushText(fs)===D.srcText.slice(q.pr.ts,q.pr.te)){edPanel();return true;}   // already so: just picked
      const c=texContents(texFor(tx)||{}),more=sf&&(c|sf.cont)!==(c|f.cont);
      edSetFaces(fs,'Face '+q.side+': '+tx+tl+(more?'. Ctrl+click gives the whole brush its surface content too ('+edSurfSay(sf)+')':''));ED.face=q.side;}}
  else if(q.kind===1){const P=edPatchData(q.pr);P.tex=tx;edSetPatch(P,'Patch: '+tx);}
  else{const T=edTerrData(q.pr),pi=Math.max(0,Math.min((T.W-1)/8-1,Math.floor((h.point[0]-T.org[0])/512))),pj=Math.max(0,Math.min((T.H-1)/8-1,Math.floor((h.point[1]-T.org[1])/512))),nx=(T.W-1)/8;
    const c=T.cl[pj*(nx+1)+pi];if(!c)throw new Error('that terrain patch has no texture line');c[0]=tx;
    const tt=dt&&dt.kind==='terrain';if(tt)edTerrTileApply(c,dt,T.org,tx);
    let nf=0;if(whole){T.pi=q.pi;nf=terrFillCell(T,pi,pj,!!ED.tpShape,ED.tpShape?terrVerts(new Set([q.pi])).Z:null);}
    edSetTerr(T,'Terrain patch '+pi+' '+pj+': '+tx+(tt?tl:'')+(nf?', '+nf+' hole triangles filled'+(ED.tpShape?' and reshaped':''):''));}
  return again();}
// Shift+click with the Texture tool: the face goes into the selection or comes out of it
// (with Ctrl, the whole brush). A patch or terrain block is always taken whole.
function edTexToggle(q,whole){
  const prOf=pi=>{const r=SC.prims[pi];return r&&MAP.ents[r.ent].prims[r.bn];};
  const every=pi=>new Set(prOf(pi).d.faces.map((_f,k)=>k));
  const M=edMulti(),one=!M&&SEL.size===1&&ED.faceOnly&&edPrim()?edFacesOrder():null;
  // what is selected now, as brush -> sides, and the patches and terrain blocks
  const picks=new Map(),others=new Set();
  for(const pi of edJoinPrims()){const key='p'+pi,pr=prOf(pi);if(!pr)continue;
    if(pr.kind!==0){others.add(key);continue;}
    picks.set(key,M&&M.has(key)?new Set(M.get(key)):one?new Set(one):every(pi));}
  const key='p'+q.pi;
  if(q.kind!==0){if(others.has(key))others.delete(key);else others.add(key);}
  else{const set=picks.get(key)||new Set(),all=every(q.pi);
    if(whole){if(set.size<all.size)picks.set(key,all);else picks.delete(key);}
    else if(set.has(q.side)){set.delete(q.side);if(!set.size)picks.delete(key);}
    else{set.add(q.side);picks.set(key,set);}}
  ED.multi=null;ED.faces=null;ED.faceOnly=false;ED.txBrush=false;ED.txPatch=null;ED.tileV=null;
  const lone=picks.size===1&&!others.size?[...picks][0]:null;
  if(lone&&lone[1].size<every(+lone[0].slice(1)).size)edPickFaces(+lone[0].slice(1),lone[1],lone[1].has(q.side)?q.side:[...lone[1]].pop());
  else{
    SEL.clear();for(const k of[...picks.keys(),...others])SEL.add(k);lastHit=null;selectionChanged();
    if(lone){ED.txBrush=true;ED.face=-1;}
    else if(picks.size){ED.faceOnly=true;ED.face=-1;ED.multi=picks;}
    edSelFaceShow();edPanel();}
  const n=[...picks.values()].reduce((a,s)=>a+s.size,0),m=others.size;
  flash(n||m?[n?n+(n===1?' face':' faces')+' on '+picks.size+(picks.size===1?' brush':' brushes'):'',m?m+(m===1?' patch or terrain block':' patches and terrain blocks'):''].filter(Boolean).join(', ')+' selected':'Nothing selected');}
// the same change to every face picked across several brushes, as one Undo
function edMultiFaces(M,change,what){
  const ops=[];let n=0;
  for(const[key,set]of M){const r=SC.prims[+key.slice(1)],pr=MAP.ents[r.ent].prims[r.bn],fs=edFaces(pr);
    for(const k of set)if(!fs[k].tm){change(fs,k,pr);n++;}
    const was=D.srcText.slice(pr.ts,pr.te),ins=edBrushText(fs);
    if(ins!==was)ops.push({at:pr.ts,del:was,ins:ins,sel:null});}
  if(!n)throw new Error('those faces use brush-primitive texturing: their matrix is kept as it is');
  if(!ops.length){flash('No change');return;}
  const keys=[...SEL];
  edDoMany(ops,n+(n===1?' face, ':' faces, ')+what);
  SEL.clear();for(const k of keys)SEL.add(k);lastHit=null;selectionChanged();
  ED.face=-1;ED.faceOnly=true;ED.txBrush=false;ED.faces=null;ED.multi=M;edSelFaceShow();edPanel();}
// how a face's texture lies: fit once across, turn, mirror, shift, scale, reset
function edFaceOp(op,fs,k){
  const f=fs[k],pl=planeOf(f),[tw,th]=edTexSize(f.tex);
  if(op==='fit'){const c=edCheck(fs),w=c.ws[k];if(!w)throw new Error('the face has no surface');
    const V=texVecs(pl,[0,0],f.rot,[1,1]);let a=Infinity,b=-Infinity,cc=Infinity,dd=-Infinity;
    for(let i=0;i<w.length;i+=3){const s=V[0]*w[i]+V[1]*w[i+1]+V[2]*w[i+2],t=V[4]*w[i]+V[5]*w[i+1]+V[6]*w[i+2];a=Math.min(a,s);b=Math.max(b,s);cc=Math.min(cc,t);dd=Math.max(dd,t);}
    // a scale below 0 (a mirrored texture) stays below 0, so the picture reads the same way round
    const sg=f.sc.map(v=>v<0?-1:1);
    f.sc=[(b-a)/tw*sg[0],(dd-cc)/th*sg[1]].map(v=>Math.round(v*10000)/10000);
    f.sh=[-(sg[0]<0?b:a)/f.sc[0],-(sg[1]<0?dd:cc)/f.sc[1]].map((v,i)=>Math.round((((v%[tw,th][i])+[tw,th][i])%[tw,th][i])*100)/100);}
  else if(op==='rl')f.rot=(f.rot+90)%360;else if(op==='rr')f.rot=(f.rot+270)%360;
  else if(op==='fh'||op==='fv'){
    // mirrored about the middle of the face, so it shows the same part of the picture the other
    // way round (a scale below 0 alone mirrors it about the texture's own corner, which slides
    // it across the face). Left-right is along the picture's width, whatever its turn.
    const a=op==='fh'?0:1,old=f.sc[a]||1;f.sc[a]=-old;
    let w=null;try{w=edCheck(fs).ws[k];}catch(_e){w=null;}
    if(w&&w.length>=9){
      const V=texVecs(pl,[0,0],f.rot,[1,1]),o=a*4;let lo=Infinity,hi=-Infinity;
      for(let i=0;i<w.length;i+=3){const v=V[o]*w[i]+V[o+1]*w[i+1]+V[o+2]*w[i+2];lo=Math.min(lo,v);hi=Math.max(hi,v);}
      // the shift that keeps the middle on the same texel, less whole repeats of the picture
      // when its size is known, so mirroring twice gives back the same numbers (a stand-in or
      // a texture the paks don't have has no real size yet). Not on a clampmap's clamped side:
      // whole repeats there would move the face off the picture, into long bars.
      const te=TEXI.get('textures/'+String(f.tex).toLowerCase());
      const size=te&&!te.standin&&!(te.f&TF_MISSING)&&!((te.cm|0)&(a+1))?[te.w,te.h][a]:0;
      // (in the same repeat as before: 0 to the picture's size stays there; a hair under the
      // size, from rounding, is the 0 it came from)
      const d=(lo+hi)/old,was=f.sh[a];let v=was+d;
      if(size>0){const base=size*Math.floor(was/size);let r=(((v-base)%size)+size)%size;if(size-r<1e-4)r=0;v=base+r;}
      f.sh[a]=v;}}
  else if(op==='up2')f.sc=f.sc.map(v=>v*2);else if(op==='dn2')f.sc=f.sc.map(v=>v/2);
  else if(op==='sl')f.sh[0]-=8;else if(op==='sr')f.sh[0]+=8;else if(op==='su')f.sh[1]-=8;else if(op==='sd')f.sh[1]+=8;
  else if(op==='nat'){f.sh=[0,0];f.rot=0;f.sc=[0.5,0.5];}}
// ---- Seamless: one texture running on over faces that touch --------------------------------
// The face selected first keeps its texture. From it the others are laid one after another, each as
// if it were folded flat into its neighbour's plane about the edge where they meet, so the picture
// crosses that edge without a step whatever the angle, and the face takes over its neighbour's
// scale, turn and mirroring. Faces going all the way round a room or a pillar come back to where
// they began at some other place of the picture, so there the widths are stretched a little when
// that is enough to close the ring. A face here is {pl: its plane, P: its corners, f: its .map
// numbers, tex, size: the picture's width and height where whole repeats of it look the same}.
const SEAM_TOL=0.1;        // units two faces may be apart and still touch
const SEAM_MIN=1;          // units they have to touch along (a shared corner isn't an edge)
const SEAM_STRETCH=0.15;   // the most a face is stretched to close a ring
const SEAM_OFF=0.6;        // texels two pictures may be apart on an edge and still meet
const seamAt=(p,d,t)=>[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t];
const seamMid=c=>seamAt(c.p,vsub(c.q,c.p),0.5);
// the stretch of the line a to b that lies on face F: [from, to] as parts of it, or null
function edSeamOn(a,b,F){
  const d=vsub(b,a),n=F.pl;let t0=0,t1=1;
  const cut=(m,e)=>{const v=e+SEAM_TOL-vdot(m,a),s=vdot(m,d);
    if(Math.abs(s)<1e-9){if(v<0)t1=-1;}else if(s>0)t1=Math.min(t1,v/s);else t0=Math.max(t0,v/s);};
  cut(n,n[3]);cut([-n[0],-n[1],-n[2]],-n[3]);
  if(!F.rim){const c=[0,1,2].map(k=>F.P.reduce((s,p)=>s+p[k],0)/F.P.length);
    F.rim=F.P.map((p,i)=>{const m=vnorm(vcross(vsub(F.P[(i+1)%F.P.length],p),n));if(!m)return null;
      const o=vdot(m,p);return vdot(m,c)>o?[-m[0],-m[1],-m[2],-o]:[m[0],m[1],m[2],o];}).filter(Boolean);}
  for(const r of F.rim)cut(r,r[3]);
  return t1>t0?[t0,t1]:null;}
// The edge where two faces meet: {p, q: its ends, len, turn: above 0 for an inside corner, below 0
// for an outside one}, or null. An edge of either lying anywhere on the other counts, its middle
// too, so a pillar meets the wall behind it and a wall may run on past the corner. So do two faces
// that run through each other.
function edSeamTouch(A,B){
  if(vdot(A.pl,B.pl)<-0.999)return null;
  let best=null;
  const take=(a,b,t,own,on)=>{const d=vsub(b,a),len=(t[1]-t[0])*Math.hypot(d[0],d[1],d[2]);
    if(len>=SEAM_MIN&&(!best||len>best.len+1e-6))best={p:seamAt(a,d,t[0]),q:seamAt(a,d,t[1]),len:len,own:own,on:on};};
  for(const[X,Y]of[[A,B],[B,A]])X.P.forEach((a,i)=>{const b=X.P[(i+1)%X.P.length],t=edSeamOn(a,b,Y);if(t)take(a,b,t,X,Y);});
  if(!best){
    const c=vcross(A.pl,B.pl),l=vdot(c,c);if(l<1e-6)return null;
    const o=vscale(vadd(vscale(vcross(B.pl,c),A.pl[3]),vscale(vcross(c,A.pl),B.pl[3])),1/l),d=vnorm(c);
    const m=vdot(vsub(A.P[0],o),d),a=seamAt(o,d,m-8192),b=seamAt(o,d,m+8192),s=edSeamOn(a,b,A),t=edSeamOn(a,b,B);
    if(s&&t&&Math.min(s[1],t[1])>Math.max(s[0],t[0]))take(a,b,[Math.max(s[0],t[0]),Math.min(s[1],t[1])],A,B);
    if(!best)return null;}
  best.turn=0;for(const p of best.own.P){const h=vdot(vsub(p,best.p),best.on.pl);if(Math.abs(h)>Math.abs(best.turn))best.turn=h;}
  if(Math.abs(best.turn)<SEAM_TOL*2)best.turn=0;
  return best;}
// Where a point of face B comes to lie on A's plane ({at}), folded flat about their edge c.
// Slanted faces whose boards run level (the top of a bunker wall that goes round a bend) can't be
// folded so: the boards would leave the second face at an angle. There a point goes to the place at
// its own height instead, so the boards stay level and meet at every height (lead: the side of the
// picture, 0 its width or 1 its height, that runs up the wall and has to be right).
function edSeamFold(A,B,c,fa){
  const m=seamMid(c),e=vnorm(vsub(c.q,c.p)),lev=n=>vnorm([-n[1],n[0],0]);
  if(Math.abs(e[2])>0.05&&Math.abs(A.pl[2])<0.999&&Math.abs(B.pl[2])<0.999&&Math.abs(A.pl[2])+Math.abs(B.pl[2])>1e-3){
    const ua=lev(A.pl),ub=lev(B.pl),va=vcross(A.pl,ua),vb=vcross(B.pl,ub),k=va[2]/vb[2];
    const o=edTexST(fa,A.pl,m),su=edTexST(fa,A.pl,vadd(m,ua)),sv=edTexST(fa,A.pl,vadd(m,va));
    const lead=[1,0].find(a=>Math.abs(su[a]-o[a])<0.05*Math.abs(sv[a]-o[a]));
    if(lead!=null&&vdot(ua,ub)>-0.3&&k>0.625&&k<1.6)
      return{lead:lead,at:p=>{const r=vsub(p,m);return vadd(vadd(m,vscale(ua,vdot(r,ub))),vscale(va,r[2]/va[2]));}};}
  const along=n=>vnorm(vsub(e,vscale(n,vdot(e,n)))),ea=along(A.pl),eb=along(B.pl),oa=vcross(A.pl,ea),ob=vcross(B.pl,eb);
  return{at:p=>{const r=vsub(p,m);return vadd(vadd(m,vscale(ea,vdot(r,eb))),vscale(oa,vdot(r,ob)));}};}
// Face B's numbers so that each point p of it shows st(p) of the picture. A .map face holds a shift,
// a turn and two scales, which can't lean a picture. Where that would be needed, the side of it named
// by lead is kept right and the other as wide as it should be along the level; with no lead (a turned
// texture on an angled wall) the turn is searched for that is least off with the edge c still met.
function edSeamLay(B,c,st,lead){
  const pl=B.pl,bi=edTexAxis(pl),xv=BASE_AXIS.slice(bi*9+3,bi*9+6),yv=BASE_AXIS.slice(bi*9+6,bi*9+9);
  const sv=xv[0]?0:(xv[1]?1:2),tv=yv[0]?0:(yv[1]?1:2),xs=xv[sv],yt=yv[tv];
  const m=seamMid(c),e=vnorm(vsub(c.q,c.p)),e1=vnorm(vsub(e,vscale(pl,vdot(e,pl)))),e2=vcross(pl,e1),R=64;
  const z0=st(m),z1=st(seamAt(m,e1,R)),z2=st(seamAt(m,e2,R)),det=e1[sv]*e2[tv]-e1[tv]*e2[sv];
  const row=[0,1].map(a=>{const x=(z1[a]-z0[a])/R,y=(z2[a]-z0[a])/R;return[(x*e2[tv]-y*e1[tv])/det,(y*e1[sv]-x*e2[sv])/det];});
  const dirs=t=>{const co=Math.cos(t),si=Math.sin(t);return[[xs*co,xs*si],[-yt*si,yt*co]];};
  const snap=(x,q)=>{const r=Math.round(x);return Math.abs(x-r)<q?r:x;};
  const h0=Math.hypot(row[0][0],row[0][1]),h1=Math.hypot(row[1][0],row[1][1]);if(!(h0>1e-9)||!(h1>1e-9))return null;
  let th,k,mid=z0;
  if(Math.abs(row[0][0]*row[1][0]+row[0][1]*row[1][1])<1e-6*h0*h1){
    th=Math.atan2(row[0][1],row[0][0]);const d=dirs(th);k=[0,1].map(a=>row[a][0]*d[a][0]+row[a][1]*d[a][1]);}
  else if(lead!=null){
    th=lead?Math.atan2(-row[1][0],row[1][1]):Math.atan2(row[0][1],row[0][0]);const d=dirs(th),o=1-lead,u=vnorm([-pl[1],pl[0],0]);
    k=[0,0];k[lead]=row[lead][0]*d[lead][0]+row[lead][1]*d[lead][1];
    k[o]=(row[o][0]*u[sv]+row[o][1]*u[tv])/(d[o][0]*u[sv]+d[o][1]*u[tv]);if(!isFinite(k[o])||Math.abs(k[o])<1e-6)return null;}
  else{
    // the edge's ends count for far more than the face's corners
    const S=[[c.p,1e6],[c.q,1e6]].concat(B.P.map(p=>[p,1])).map(([p,w])=>({u:p[sv]-m[sv],v:p[tv]-m[tv],z:st(p),w:w}));
    const at=t=>{const d=dirs(t),r={e:0,k:[],mid:[]};
      for(const a of[0,1]){let W=0,H=0,Z=0,HH=0,HZ=0;
        for(const s of S){const h=s.u*d[a][0]+s.v*d[a][1],z=s.z[a];W+=s.w;H+=s.w*h;Z+=s.w*z;HH+=s.w*h*h;HZ+=s.w*h*z;}
        const q=W*HH-H*H,g=q>1e-9*W*W?(W*HZ-H*Z)/q:0,o=(Z-g*H)/W;
        r.k.push(g);r.mid.push(o);if(Math.abs(g)<1e-6)r.e=Infinity;
        for(const s of S){const h=s.u*d[a][0]+s.v*d[a][1],x=g*h+o-s.z[a];r.e+=s.w*x*x;}}
      return r;};
    const D=Math.PI/180;let b=0,be=Infinity;
    for(let t=0;t<180;t++){const r=at(t*D);if(r.e<be){be=r.e;b=t;}}
    for(let w=1;w>1e-7;w/=3)for(const t of[b-w,b-w/3,b+w/3,b+w]){const r=at(t*D);if(r.e<be){be=r.e;b=t;}}
    if(!isFinite(be))return null;
    th=snap(b,1e-4)*D;const r=at(th);k=r.k;mid=r.mid;}
  // the turn between -90 and 90, a scale below 0 where the picture is mirrored (a hair off a whole
  // degree comes from the brushes' rounded corners: 0.002 is a third of a texel over 10,000)
  let rot=snap(th*180/Math.PI,2e-3);while(rot>90){rot-=180;k=k.map(v=>-v);}while(rot<=-90){rot+=180;k=k.map(v=>-v);}
  if(rot<0)rot+=360;rot=+rot.toFixed(6);
  const sc=k.map(v=>+(1/v).toFixed(9)),V=texVecs(pl,[0,0],rot,sc);
  // (whole repeats of the picture off the shift)
  const sh=[0,1].map(a=>{let v=mid[a]-(V[a*4]*m[0]+V[a*4+1]*m[1]+V[a*4+2]*m[2]);const w=B.size[a];
    if(w>0){v-=w*Math.floor(v/w);if(w-v<1e-4||v<1e-4)v=0;}return +v.toFixed(6);});
  return{sh:sh,rot:rot,sc:sc};}
// how far apart in texels the pictures of A and B are on their edge c, for the picture's width and
// height: {end: at the worst of its points, mid: at its middle (signed)}. Whole repeats don't count.
function edSeamGap(A,fa,B,fb,c){
  const d=[c.p,seamMid(c),c.q].map(p=>{const x=edTexST(fa,A.pl,p),y=edTexST(fb,B.pl,p);return[x[0]-y[0],x[1]-y[1]];});
  return[0,1].map(a=>{const w=A.size[a],o=w>0?w*Math.round(d[1][a]/w):0;return{end:Math.max(...d.map(v=>Math.abs(v[a]-o))),mid:d[1][a]-o};});}
// k equations in k unknowns (Gauss), or null
function edSeamSolve(M,y){
  const n=y.length,A=M.map((r,i)=>r.concat(y[i]));
  for(let i=0;i<n;i++){let p=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[p][i]))p=r;
    if(Math.abs(A[p][i])<1e-6)return null;[A[i],A[p]]=[A[p],A[i]];
    for(let r=0;r<n;r++)if(r!==i){const g=A[r][i]/A[i][i];for(let c=i;c<=n;c++)A[r][c]-=g*A[i][c];}}
  return A.map((r,i)=>r[n]/r[i]);}
// The edges faces F share with each other (only faces with the same texture). first: stop at one.
function edSeamEdges(F,first){
  const C=[],B=F.map((X,i)=>{const lo=[0,1,2].map(k=>Math.min(...X.P.map(p=>p[k]))-SEAM_TOL),hi=[0,1,2].map(k=>Math.max(...X.P.map(p=>p[k]))+SEAM_TOL);return{i:i,lo:lo,hi:hi};});
  const S=B.slice().sort((a,b)=>a.lo[0]-b.lo[0]);
  for(let x=0;x<S.length;x++)for(let y=x+1;y<S.length&&S[y].lo[0]<=S[x].hi[0];y++){
    const a=S[x],b=S[y];if(F[a.i].tex!==F[b.i].tex||a.lo[1]>b.hi[1]||b.lo[1]>a.hi[1]||a.lo[2]>b.hi[2]||b.lo[2]>a.hi[2])continue;
    const i=Math.min(a.i,b.i),j=Math.max(a.i,b.i),c=edSeamTouch(F[i],F[j]);
    if(c){C.push(Object.assign(c,{i:i,j:j}));if(first)return C;}}
  return C;}
// The whole selection F, in the order it was selected. seen(c, way): how much of an edge can be seen
// (0 to 1; way points into the open), as a wall that runs on behind another meets faces there that
// nobody sees. Returns the numbers for every face (out), and how it came out.
function edSeamPlan(F,seen){
  const C=edSeamEdges(F),at=F.map(()=>[]),L=[],floor=X=>Math.abs(X.pl[2])>0.85;
  for(const c of C){const A=F[c.i].pl,B=F[c.j].pl,rise=Math.abs(c.q[2]-c.p[2])/c.len,upright=Math.max(Math.abs(A[2]),Math.abs(B[2]))<0.05;
    c.see=seen?seen(c,vnorm(vadd(A.slice(0,3),B.slice(0,3)))):1;
    // The best edges first, as those left over may keep a step. Pieces of one flat wall, where a step
    // shows most and which always fit each other. Then edges a wall's boards cross level and whole,
    // then slanting ones, and the way over a floor or ceiling last, as it would stand the next wall's
    // boards on end. Among alike ones the longest in sight, with a square inside corner after the
    // rest, as a step shows least there. Edges nobody can see come after everything else.
    c.flat=c.turn===0;
    const kind=c.kind=c.flat?1e9:floor(F[c.i])!==floor(F[c.j])?1:floor(F[c.i])||upright||rise<0.05?1e6:1e3;
    c.rank=c.len*(c.see||1e-15)*(c.turn>0?1:1.25)*(1+Math.max(0,vdot(A,B)))*kind;at[c.i].push(c);at[c.j].push(c);}
  // the order the faces are laid in: each from a neighbour laid before it
  const step=new Array(F.length).fill(null),deep=[],used=new Set();let groups=0;
  F.forEach((_f,r)=>{if(step[r]||!at[r].length)return;
    groups++;step[r]={from:-1};deep[r]=0;const edge=at[r].slice();
    for(;;){let b=null,bi=-1;
      for(let x=edge.length-1;x>=0;x--){const c=edge[x];if(step[c.i]&&step[c.j]){edge.splice(x,1);if(bi>x)bi--;continue;}
        const d=deep[step[c.i]?c.i:c.j];
        if(!b||c.rank>b.c.rank*1.02||(c.rank>b.c.rank*0.98&&(d<b.d||(d===b.d&&C.indexOf(c)<C.indexOf(b.c))))){b={c:c,d:d};bi=x;}}
      if(!b)break;
      const from=step[b.c.i]?b.c.i:b.c.j,to=from===b.c.i?b.c.j:b.c.i;
      step[to]={from:from,c:b.c};deep[to]=b.d+1;used.add(b.c);L.push(to);edge.push(...at[to]);}});
  // A slanted corner piece laid from the face above or below it leans more than the faces beside it,
  // so its boards would miss theirs. It takes the heights of its boards from the one beside it.
  const turnOf=new Map(L.map((i,n)=>[i,n]));
  for(const i of L)if(step[i].c.kind===1e6&&Math.abs(F[i].pl[2])>0.05)
    for(const c of at[i]){const k=c.i===i?c.j:c.i,b=step[i].side;
      if(c.kind===1e3&&c.see>0&&(step[k].from<0||turnOf.get(k)<turnOf.get(i))&&(!b||c.rank>b.c.rank))step[i].side={from:k,c:c};}
  // lay them all. grow: how much more of the picture's side a than it should a face shows, for the
  // first face of each set stretched alike (one that isn't in it goes on as its neighbour does)
  let set=null;const extra=(grow,i)=>{while(i>=0&&!grow.has(set[i]))i=step[i].from;return i<0?0:grow.get(set[i]);};
  const lay=(grow,a)=>{const out=F.map(X=>X.f);
    for(const i of L){const s=step[i],A=F[s.from],B=F[i],fa=out[s.from],to=edSeamFold(A,B,s.c,fa),m0=edTexST(fa,A.pl,seamMid(s.c));
      const g=grow?(1+extra(grow,i))/(1+extra(grow,s.from)):1;
      let up=null;
      if(s.side){const k=s.side.from,N=F[k],by=edSeamFold(N,B,s.side.c,out[k]),l=by.lead;
        const run=l==null?1:Math.abs(edTexST(fa,A.pl,s.c.p)[l]-edTexST(fa,A.pl,s.c.q)[l]);
        if(run<SEAM_OFF){const h=p=>edTexST(out[k],N.pl,by.at(p))[l],h0=h(seamMid(s.c));up=(z,p)=>{z[l]=m0[l]+h(p)-h0;};}}
      const st=p=>{const z=edTexST(fa,A.pl,to.at(p));if(up)up(z,p);if(g!==1)z[a]=m0[a]+(z[a]-m0[a])*g;return z;};
      const n=edSeamLay(B,s.c,st,to.lead);out[i]=n?Object.assign({},B.f,n):B.f;}
    return out;};
  let out=lay(null);
  const apart=(o,c)=>edSeamGap(F[c.i],o[c.i],F[c.j],o[c.j],c),shut=(g,a)=>g[a].end<SEAM_OFF;
  // The rings: edges nobody was laid across that are off along one side (a) of the picture only. Going
  // round, every wall is stretched a little to take that up. The edges that meet already go into the
  // sums first, so that they still do.
  const rows=[],rest=C.filter(c=>!used.has(c)&&c.see>0).map(c=>({c:c,g:apart(out,c)}));
  const fits=x=>shut(x.g,0)&&shut(x.g,1)?1:0;rest.sort((x,y)=>fits(y)-fits(x)||y.c.rank-x.c.rank);
  // (the side of the picture that more of them are off on, by their length)
  const off=[0,1].map(b=>rest.reduce((n,{c,g})=>n+(!shut(g,b)&&shut(g,1-b)?c.len:0),0)),a=off[1]>off[0]?1:0;let stretch=0;
  if(off[a]){
    // stretched alike: the pieces of one flat wall, and faces whose picture runs along their edge
    const run=(o,i,p,q)=>edTexST(o[i],F[i].pl,p)[a]-edTexST(o[i],F[i].pl,q)[a];
    set=F.map((_f,i)=>i);
    for(const i of L){const{from:k,c:e}=step[i];if(e.flat||(Math.abs(run(out,i,e.p,e.q))*SEAM_STRETCH>SEAM_OFF&&shut(apart(out,e),a)))set[i]=set[k];}
    const plain=out;
    for(const{c,g}of rest){
      if(rows.length>=48)break;
      if(!shut(g,1-a)||!(F[c.i].size[a]>0))continue;
      // the way round: how far along the picture each set of faces between here and the first one goes
      const r=new Map(),walk=(i,sg)=>{let p=seamMid(c);
        while(step[i].c){const q=seamMid(step[i].c),u=set[i];if(step[u].c)r.set(u,(r.get(u)||0)+sg*run(plain,i,p,q));p=q;i=step[i].from;}};
      walk(c.i,1);walk(c.j,-1);
      const T=rows.concat({r:r,y:-g[a].mid}),w=new Map();
      for(const t of T)for(const[i,d]of t.r)w.set(i,(w.get(i)||0)+Math.abs(d));
      const M=T.map(s=>T.map(t=>{let v=0;for(const[i,d]of s.r)if(t.r.has(i)&&w.get(i)>1e-6)v+=d*t.r.get(i)/w.get(i);return v;}));
      const y=edSeamSolve(M,T.map(t=>t.y));if(!y)continue;
      const G=new Map();let most=0;
      for(const[i,wi]of w)if(wi>1e-6){const x=T.reduce((s,t,n)=>s+y[n]*(t.r.get(i)||0)/wi,0);G.set(i,x);most=Math.max(most,Math.abs(x));}
      if(most>SEAM_STRETCH)continue;
      // not at the price of an edge that meets now
      if(most>1e-6){const o=lay(G,a);if(C.some(e=>e.see>0&&[0,1].some(b=>shut(apart(out,e),b)&&!shut(apart(o,e),b))))continue;out=o;}
      rows.push(T[T.length-1]);stretch=most;}}
  // numbers that already show the same stay as they are
  let moved=0;
  out=out.map((f,i)=>{const X=F[i];if(f===X.f)return f;
    const d=X.P.map(p=>{const x=edTexST(f,X.pl,p),y=edTexST(X.f,X.pl,p);return[x[0]-y[0],x[1]-y[1]];});
    const same=[0,1].every(a=>{const w=X.size[a],o=w>0?w*Math.round(d[0][a]/w):0;return d.every(v=>Math.abs(v[a]-o)<0.02);});
    if(same)return X.f;moved++;return f;});
  const R={out:out,moved:moved,groups:groups,alone:at.filter(x=>!x.length).length,stretch:stretch,meet:0,lines:0,open:0,edges:C,step:step};
  const inSight=C.some(c=>c.see>0);
  for(const c of C){if(inSight&&!(c.see>0))continue;const g=apart(out,c),s=shut(g,0),t=shut(g,1);
    c.gap=g;if(s&&t)R.meet++;else if((s&&Math.abs(g[1].mid)<SEAM_OFF)||(t&&Math.abs(g[0].mid)<SEAM_OFF))R.lines++;else R.open++;}
  return R;}
// The faces of a tally's items ({pi, fs, ks}) that Seamless works on: those with a texture of their
// own, not a common/ tool one. first: the face to begin from ({pi, k}), when it isn't the first listed.
function edSeamFaces(items,first){
  const F=[];
  for(const it of items){const ei=SC.prims[it.pi].ent;if(TURN.has(ei))throw new Error(edTurnSay(ei));}   // which faces touch goes by the text
  for(const it of items){const pls=it.fs.map(planeOf);if(pls.some(x=>!x))continue;const ws=brushWindings(pls);
    for(const k of it.ks){const f=it.fs[k],w=ws[k],tex=edTexName(f.tex).toLowerCase();if(!w||f.tm||/^common\//.test(tex))continue;
      // whole repeats look the same only where the picture's size is known, and not on a clampmap's clamped side
      const te=TEXI.get('textures/'+tex),ok=te&&!te.standin&&!(te.f&TF_MISSING),cm=ok?te.cm|0:0;
      F.push({pi:it.pi,k:k,fs:it.fs,f:f,pl:pls[k],P:Array.from({length:w.length/3},(_,i)=>w.slice(i*3,i*3+3)),tex:tex,size:ok?[cm&1?0:te.w||64,cm&2?0:te.h||64]:[0,0]});}}
  const i=first?F.findIndex(X=>X.pi===first.pi&&X.k===first.k):-1;if(i>0)F.unshift(F.splice(i,1)[0]);
  return F;}
// how much of an edge can be seen: points along it, a little out into the open, that no brush of the
// world (or of the entities ents) covers. A clip, trigger or hint brush hides nothing.
function edSeamSeen(ents){
  const kept=new Map(),through=f=>{const te=texFor(f.tex);return te.g!=='caulk'&&(!!EDITOR_SEE_THROUGH[te.g]||!!(te.f&TF_NODRAW));};
  const solid=pi=>{let v=kept.get(pi);if(v===undefined){const r=SC.prims[pi],L=MAP.ents[r.ent].prims[r.bn].d.faces;v=L.every(through)?null:L.map(planeOf).filter(Boolean).map(q=>entPl(r.ent,q));kept.set(pi,v);}return v;};
  return(c,way)=>{
    if(!way)return 1;
    const N=9,pts=Array.from({length:N},(_x,i)=>seamAt(seamAt(c.p,vsub(c.q,c.p),(i+0.5)/N),way,0.25)),hid=pts.map(()=>false);
    const lo=[0,1,2].map(k=>Math.min(pts[0][k],pts[N-1][k])),hi=[0,1,2].map(k=>Math.max(pts[0][k],pts[N-1][k]));
    SC.prims.forEach((r,pi)=>{
      if(r.kind!==0||(r.ent>0&&!isWorldlike(r.ent)&&!ents.has(r.ent))||[0,1,2].some(k=>r.mins[k]>hi[k]||r.maxs[k]<lo[k]))return;
      const L=solid(pi);if(L)pts.forEach((p,i)=>{if(!hid[i]&&L.every(q=>vdot(q,p)<q[3]-0.01))hid[i]=true;});});
    return hid.filter(x=>!x).length/N;};}
// Seamless on a tally's faces (fs: the working copies it changes). Returns how it came out, in words.
function edSeamRun(q,next){
  const F=edSeamFaces(q.items.map((it,i)=>({pi:it.pi,fs:next[i],ks:it.ks})),q.first);
  const R=edSeamPlan(F,edSeamSeen(new Set(F.map(X=>SC.prims[X.pi].ent))));
  if(!R.groups)throw new Error('Seamless: '+ED_SEAM_OFF);
  const n=R.meet+R.lines+R.open,a=F[R.step.findIndex(s=>s&&s.from<0)],each=(R.open?(n-R.open)+' of '+n+' edges meet':n===1?'the edge meets':n===2?'both edges meet':'all '+n+' edges meet')+
    (R.lines?' ('+(R.lines===n?'':R.lines+' of them ')+'slanted: the texture\'s lines meet at every height, what is between them shifts a little)':'');
  if(!R.moved)throw new Error('Seamless: already laid that way, '+each+(R.open?' (selecting another face first moves the step elsewhere)':''));
  R.out.forEach((f,i)=>{const g=F[i].fs[F[i].k];g.sh=f.sh.slice();g.rot=f.rot;g.sc=f.sc.slice();});
  return(R.groups>1?R.groups+' groups of faces, each from the one':'from face '+a.k+' of brush '+SC.prims[a.pi].bn+',')+' selected first: '+each+
    (R.stretch>5e-4?', the widths stretched up to '+(R.stretch*100).toFixed(1)+'% so it comes out even all the way round':'')+
    (R.open?'; where one doesn\'t, the picture comes round to another place (selecting another face first moves that step elsewhere)':'')+
    (R.alone?'; '+R.alone+(R.alone===1?' face touches':' faces touch')+' no other one selected and '+(R.alone===1?'stays as it was':'stay as they were'):'');}
const ED_SEAM_OFF='select two or more faces with the same texture (not a common/ tool one) that touch along an edge (Shift+click adds a face). The front of a pillar or of a thicker piece of wall doesn\'t touch the wall behind it: select its narrow side face too';
const ED_SEAM_TIP='Lay the texture over the selected faces as one, so it runs on across the edges where they touch. The face selected first keeps its texture as it is; the others follow it, taking over its scale, turn and mirroring.\n\nInside and outside corners, angled walls, a pillar against a wall (with its narrow sides selected too) and a wall that runs on behind another all work. Faces that aren\'t selected stay as they are. Round a closed room or pillar the widths are stretched by up to 15% so the last corner meets too; where that isn\'t enough, one corner is left with a step. One Undo.';
function edSeamBtn(){const why=edSeamWhy();return'<button class="sm" id="bTxSeam"'+(why?' disabled':'')+' title="'+esc((why?why+'\n\n':'')+ED_SEAM_TIP)+'">Seamless</button>';}
// why the Seamless button is greyed out ('' when it isn't), worked out again when the selection or the map changes
let _seamWhy=null;
function edSeamWhy(){
  const sig=edTxSig();
  if(!_seamWhy||_seamWhy.map!==MAP||_seamWhy.sig!==sig){
    let on=false;try{const q=edTxBegin(),F=q.T?[]:edSeamFaces(q.items,null);on=F.length>1&&edSeamEdges(F,true).length>0;}catch(_e){}
    _seamWhy={map:MAP,sig:sig,why:on?'':'Greyed out: '+ED_SEAM_OFF};}
  return _seamWhy.why;}
// every face of the one brush selected, after a Ctrl+click took it whole
function edWholeBrush(){return ED.tool==='texture'&&ED.txBrush&&!ED.faceOnly;}
// ---- the texture buttons' clicks, added up --------------------------------------------------
// Fit, turn, mirror, x2, /2, Seamless and shift: each click shows on the faces at once, but the map's text is
// changed (and the view rebuilt, which takes long enough on a big map to lag behind quick
// clicking) once, when no click has followed for a moment: one edit, one Undo, as Trim's keys do.
const ED_TX_QUIET=600;     // ms after the last click
const ED_TX_BTNS={bTxFit:'fit',bTxRl:'rl',bTxRr:'rr',bTxFh:'fh',bTxFv:'fv',bTxUp:'up2',bTxDn:'dn2',bTxSl:'sl',bTxSr:'sr',bTxSu:'su',bTxSd:'sd',bTxNat:'nat',bTxSeam:'seam'};
const ED_TX_SAID={fit:'fitted',rl:'turned 90',rr:'turned -90',fh:'mirrored left-right',fv:'mirrored up-down',up2:'twice as big',dn2:'half as big',sl:'shift',sr:'shift',su:'shift',sd:'shift',nat:'natural',seam:'seamless'};
let edTxQ=null,edTxTimer=0;
const edTxSig=()=>{const M=edMulti(),t=edTerrPicked();
  return[ED.tool,ED.n,[...SEL].join(','),ED.face,ED.faceOnly,ED.txBrush,M?[...M].map(([k,s])=>k+':'+[...s].join('.')).join(','):edPrim()&&edFaceSet()?edFacesPicked().join('.'):'',t?t.join(' '):''].join('|');};
// a fresh tally for what is selected now: working copies of the faces, or of the terrain block's texture lines
function edTxBegin(){
  const M=edMulti(),q={sig:edTxSig(),n:ED.n,map:MAP,count:0,ops:[],M:M,items:[],T:null,L:null,tp:null,one:null,entire:false,face:ED.face,first:null,seam:''};
  if(M){for(const[key,set]of M){const pi=+key.slice(1),pr=edPrOfPi(pi),fs=edFaces(pr),ks=[...set].filter(k=>!fs[k].tm);if(ks.length)q.items.push({pi:pi,pr:pr,fs:fs,ks:ks});}
    if(!q.items.length)throw new Error('those faces use brush-primitive texturing: their matrix is kept as it is');return q;}
  if(edTerr()){const tp=edTerr(),T=edTerrData(tp),nx=(T.W-1)/8,ny=(T.H-1)/8,one=edTerrPicked();
    // with no patch picked, every texture line of the block, each about its own patch
    q.L=(one?[[one[1]*(nx+1)+one[0],one[0],one[1]]]:T.cl.map((_c,k)=>[k,Math.min(nx-1,k%(nx+1)),Math.min(ny-1,Math.floor(k/(nx+1)))])).filter(l=>T.cl[l[0]]);
    if(!q.L.length)throw new Error('that terrain patch has no texture line');
    q.T=T;q.tp=tp;q.one=one;return q;}
  const pr=edPrim();if(!pr)throw new Error('select a brush face or a terrain patch first (click it with the Texture tool)');
  const fs=edFaces(pr);q.entire=edWholeBrush();if(!q.entire&&!fs[ED.face])throw new Error('pick a face: click it with the Texture tool');
  const ks=(q.entire?fs.map((_f,i)=>i):edFaceSet()?edFacesPicked():[ED.face]).filter(k=>!fs[k].tm);
  if(!ks.length)throw new Error('this face uses brush-primitive texturing: its matrix is kept as it is');
  const pi=SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn);
  q.items.push({pi:pi,pr:pr,fs:fs,ks:ks});q.first={pi:pi,k:q.entire?ED.face:edFacesOrder()[0]};return q;}
// one click added; throws, leaving the tally as it was, when it can't be done
function edTxAdd(q,op){
  if(q.T){if(op==='seam')throw new Error('Seamless works on brush faces');
    const cl=q.T.cl.map(c=>c&&c.slice());for(const[k,pi,pj]of q.L)edTerrTexOp(cl[k],op,pi,pj);q.T.cl=cl;}
  else{const next=q.items.map(it=>it.fs.map(f=>Object.assign({},f,{sh:f.sh.slice(),sc:f.sc.slice()})));
    if(op==='seam')q.seam=edSeamRun(q,next);
    else q.items.forEach((it,i)=>{for(const k of it.ks)edFaceOp(op,next[i],k);});
    q.items.forEach((it,i)=>{it.fs=next[i];});}
  q.count++;q.ops.push(op);}
// what the clicks come to, in words: the numbers of a lone face or terrain patch, else what was pressed
function edTxSay(q){
  const n=q.items.reduce((a,it)=>a+it.ks.length,0),c=q.T?q.L.length===1&&edTerrLine(q.T.cl[q.L[0][0]]):n===1&&q.items[0].fs[q.items[0].ks[0]];
  const who=q.T?(q.one?'Terrain patch '+q.one[0]+' '+q.one[1]:'Every patch of the terrain block'):q.M?n+(n===1?' face,':' faces,'):q.entire?'Every face':edFaceNames(q.items[0].ks).replace(/^f/,'F');
  const seen=new Map();for(const o of q.ops)seen.set(ED_TX_SAID[o],(seen.get(ED_TX_SAID[o])||0)+1);
  return who+' texture: '+[...seen].map(([s,m])=>s===ED_TX_SAID.seam?s+' '+q.seam:s+(m>1?' x'+m:'')).join(', ')+(c?' (now shift '+c.sh.map(fmt).join(' ')+', rotate '+fmt(c.rot)+', scale '+c.sc.map(fmt).join(' ')+')':'');}
function edTxPreview(q){
  if(q.T){edTerrPreview(SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn),q.T,new Set(q.L.map(l=>l[0])));}
  else for(const it of q.items)for(const k of it.ks)edTexPreview(it,k,it.fs[k]);
  // the Tiling row's boxes follow
  const it=q.items[0],t=q.T?edTerrLine(q.T.cl[q.L[0][0]]):it.fs[it.ks.includes(q.face)?q.face:it.ks[0]];
  ED.tileV=null;for(const[id,v]of[['edTlK0',t.sc[0]],['edTlK1',t.sc[1]],['edTlR',t.rot],['edTlS0',t.sh[0]],['edTlS1',t.sh[1]]]){const el=$(id);if(el)edNumPut(el,v);}
  const w=$('edTlW');if(w&&q.T&&t.size)w.value=fmt(t.size);
  flash(edTxSay(q));}
// a terrain block's picture as the texture lines in T lay it (only: which lines), on the card
// without rebuilding the map
function edTerrPreview(pi,T,only){
  try{const r=SC.prims[pi];if(!r||!gl)return;const nx=(T.W-1)/8,ny=(T.H-1)/8,lay=new Map();
    for(const k of only){const c=T.cl[k],o=edTerrLine(c),te=texFor(c[0])||{};
      lay.set(k,{vs:texVecs([0,0,1],o.sh,o.rot,o.sc),o:o,back:te.cm?terrPatchTC({sh:o.sh,rot:o.rot,sc:o.sc,tw:o.size},te,Math.min(nx-1,k%(nx+1)),Math.min(ny-1,Math.floor(k/(nx+1)))).base:[0,0]});}
    for(let f=r.f0;f<r.f1;f++){const i0=SC.faceI0[f],ni=SC.faceIN[f];let hit=false;
      for(let i=i0;i<i0+ni;i+=3){const v=[SC.tri[i],SC.tri[i+1],SC.tri[i+2]],mid=a=>(SC.pos[v[0]*3+a]+SC.pos[v[1]*3+a]+SC.pos[v[2]*3+a])/3-T.org[a];
        const L=lay.get(Math.max(0,Math.min(ny-1,Math.floor(mid(1)/512)))*(nx+1)+Math.max(0,Math.min(nx-1,Math.floor(mid(0)/512))));if(!L)continue;hit=true;
        for(const n of v){const x=SC.pos[n*3]-T.org[0],y=SC.pos[n*3+1]-T.org[1],V=L.vs;
          SC.uv[n*2]=(x*V[0]+y*V[1]+V[3])/L.o.tw-L.back[0];SC.uv[n*2+1]=(x*V[4]+y*V[5]+V[7])/L.o.th-L.back[1];}}
      if(hit){const v0=SC.faceV0[f],vn=SC.faceVN[f];gl.bindBuffer(gl.ARRAY_BUFFER,B.uv);gl.bufferSubData(gl.ARRAY_BUFFER,v0*8,SC.uv.subarray(v0*2,(v0+vn)*2));}}
    requestDraw();
  }catch(err){console.error(err);}}
function edTxArm(){clearTimeout(edTxTimer);if(edTxQ)edTxTimer=setTimeout(edTxFlush,ED_TX_QUIET);}
function edFaceTex(op){
  if(edTxQ&&edTxQ.sig!==edTxSig())edTxFlush();                // (something else is selected now)
  const q=edTxQ||edTxBegin();
  edTxAdd(q,op);edTxQ=q;
  try{edTxPreview(q);}finally{edTxArm();}}
// make the change the clicks add up to, as one edit
function edTxFlush(){
  const q=edTxQ;if(!q)return;
  edTxQ=null;clearTimeout(edTxTimer);
  if(q.n!==ED.n||q.map!==MAP){flash('Texture: the map changed, so the waiting clicks were not made');return;}
  try{
    const said=edTxSay(q);
    if(q.sig!==edTxSig()){       // the selection has moved on: the faces clicked get their change, the selection stays
      const ops=q.T?[{at:q.tp.ts,del:D.srcText.slice(q.tp.ts,q.tp.te),ins:edTerrText(q.T),sel:null}]:
        q.items.map(it=>({at:it.pr.ts,del:D.srcText.slice(it.pr.ts,it.pr.te),ins:edBrushText(it.fs),sel:null}));
      const keep=[...SEL],face=ED.face,todo=ops.filter(o=>o.ins!==o.del);if(!todo.length)return;
      edDoMany(todo,said);SEL.clear();for(const k of keep)SEL.add(k);selectionChanged();ED.face=face;edPanel();lineDirty=true;requestDraw();return;}
    if(q.T){edSetTerr(q.T,said);edPanel();return;}
    if(q.M){const by=new Map(q.items.map(it=>[it.pr,it.fs]));
      const n=q.items.reduce((a,it)=>a+it.ks.length,0);
      edMultiFaces(q.M,(fs,k,pr)=>{const w=by.get(pr)[k];fs[k].sh=w.sh.slice();fs[k].rot=w.rot;fs[k].sc=w.sc.slice();},said.replace(/^\d+ faces?, /,''));return;}
    edSetFaces(q.items[0].fs,said);
    ED.face=q.face;if(q.entire){ED.faceOnly=false;ED.txBrush=true;}edSelFaceShow();edPanel();}
  catch(err){flash(err.message);}}
const edTxBtn=t=>!!(t&&t.id&&ED_TX_BTNS[t.id]);
// anything else done (a click elsewhere, a press in the view, a key, leaving the window) works on
// the map with the waiting clicks made; while a texture button is held down they wait
window.addEventListener('mousedown',e=>{if(!edTxQ)return;if(edTxBtn(e.target))clearTimeout(edTxTimer);else edTxFlush();},true);
window.addEventListener('mouseup',()=>{if(edTxQ)edTxArm();},true);
window.addEventListener('click',e=>{if(edTxQ&&!edTxBtn(e.target))edTxFlush();},true);
window.addEventListener('keydown',e=>{if(!edTxQ||['Shift','Control','Alt','Meta'].includes(e.key)||(edTxBtn(e.target)&&(e.key==='Enter'||e.key===' ')))return;edTxFlush();},true);
window.addEventListener('blur',()=>edTxFlush());

// ---- patches: rows and columns, more shapes ------------------------------------------------
// one quadratic segment (A B C) into two (A, AB, M) (M, BC, C): the same surface, more points
function edPatchGrow(P,dir,add){
  const w=P.w,h=P.h,at=(j,i)=>{const o=(j*h+i)*5;return P.pts.slice(o,o+5);};
  const nj=dir==='w'?w:h,ni=dir==='w'?h:w,get=(a,b)=>dir==='w'?at(a,b):at(b,a);
  let lines=[];for(let a=0;a<nj;a++){const L=[];for(let b=0;b<ni;b++)L.push(get(a,b));lines.push(L);}
  const mix=(x,y,s)=>x.map((v,k)=>v+(y[k]-v)*s);
  const seg=Math.max(0,Math.min((nj-3)/2,Math.floor(((dir==='w'?(ED.pp?ED.pp[0]:0):(ED.pp?ED.pp[1]:0)))/2)));
  const s0=seg*2;
  if(add){if(nj+2>129)throw new Error('a patch has 129 points a side at most');
    const A=lines[s0],B=lines[s0+1],C=lines[s0+2];
    const AB=A.map((p,k)=>mix(p,B[k],0.5)),BC=B.map((p,k)=>mix(p,C[k],0.5)),M=AB.map((p,k)=>mix(p,BC[k],0.5));
    lines.splice(s0+1,1,AB,M,BC);}
  else{if(nj<5)throw new Error('it has the fewest '+(dir==='w'?'rows':'columns')+' a patch can have (3)');
    const s=Math.min(s0,nj-5),A=lines[s],M=lines[s+2],C=lines[s+4];
    const B=M.map((p,k)=>p.map((v,c)=>(4*v-A[k][c]-C[k][c])/2));
    lines.splice(s+1,3,B);}
  const nn=lines.length,out={w:dir==='w'?nn:w,h:dir==='w'?h:nn,tex:P.tex,pts:[]};
  for(let j=0;j<out.w;j++)for(let i=0;i<out.h;i++){const p=dir==='w'?lines[j][i]:lines[i][j];out.pts.push(...p);}
  return out;}
function edPatchRows(dir,add){const P=edPatchGrow(edPatchData(edPatch()),dir,add);edSetPatch(P,'Patch '+(add?'+2 ':'-2 ')+(dir==='w'?'rows':'columns')+' ('+P.w+' x '+P.h+' points)');}
// caps and thickness for the selected patch. A cap closes an open ring (a pipe or cone's end)
// with a disc patch whose middle row meets at the ring's centre; Thicken adds a copy pushed
// out along the surface (facing the other way) and strips joining their open edges, so a
// thin sheet becomes a solid-looking slab, wall or tube.
const ptOf=(P,j,i)=>{const o=(j*P.h+i)*5;return[P.pts[o],P.pts[o+1],P.pts[o+2]];};
const vnear=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<0.01;
function edPatchEdges(P){
  const E=[];
  E.push(Array.from({length:P.w},(_,j)=>[j,0]),Array.from({length:P.w},(_,j)=>[j,P.h-1]),
         Array.from({length:P.h},(_,i)=>[0,i]),Array.from({length:P.h},(_,i)=>[P.w-1,i]));
  return E;}
function edPatchMid(P){const c=[0,0,0];for(let k=0;k<P.pts.length;k+=5){c[0]+=P.pts[k];c[1]+=P.pts[k+1];c[2]+=P.pts[k+2];}const n=P.pts.length/5;return c.map(v=>v/n);}
// a strip patch n x 3 from one row of points to another (its middle row halfway), turned to
// face away from the point "away"
function edStrip(A,B,tex,away){
  const n=A.length,P={tex:tex,w:n,h:3,pts:[]};
  for(let j=0;j<n;j++){const a=A[j],b=B[j];P.pts.push(...a,0,0,...[0,1,2].map(k=>(a[k]+b[k])/2),0,0,...b,0,0);}
  const f=edPatchFacing(P);
  if(f){let m=[0,0,0];for(let j=0;j<n;j++)for(let k=0;k<3;k++)m[k]+=(A[j][k]+B[j][k])/(2*n);
    if((m[0]-away[0])*f[0]+(m[1]-away[1])*f[1]+(m[2]-away[2])*f[2]<0){const R={tex:tex,w:n,h:3,pts:[]};for(let j=n-1;j>=0;j--)R.pts.push(...P.pts.slice(j*15,j*15+15));return edPatchTex(R,'natural',0.5);}}
  return edPatchTex(P,'natural',0.5);}
function edPatchCap(){
  const P=edPatchData(edPatch()),mid=edPatchMid(P),out=[];
  for(const e of edPatchEdges(P)){const R=e.map(([j,i])=>ptOf(P,j,i));if(R.length<3||!vnear(R[0],R[R.length-1]))continue;
    const c=[0,0,0];for(let k=0;k<R.length-1;k++)for(let q=0;q<3;q++)c[q]+=R[k][q]/(R.length-1);
    out.push(edStrip(R,R.map(()=>c),P.tex,mid));}
  if(!out.length)throw new Error('this patch has no open ring to cap: caps close the ends of a pipe, cylinder or cone (an edge that comes back to where it starts)');
  edAddPatches(out,'Capped: '+out.length+(out.length===1?' end':' ends'));}
function edPatchThicken(){
  const P=edPatchData(edPatch()),t=+($('edThick')&&$('edThick').value)||16;
  const wrapJ=vnear(ptOf(P,0,0),ptOf(P,P.w-1,0))&&vnear(ptOf(P,0,P.h-1),ptOf(P,P.w-1,P.h-1)),wrapI=vnear(ptOf(P,0,0),ptOf(P,0,P.h-1))&&vnear(ptOf(P,P.w-1,0),ptOf(P,P.w-1,P.h-1));
  const nb=(k,n,w)=>k<0?(w?n-2:0):k>=n?(w?1:n-1):k;
  const Q={tex:P.tex,w:P.w,h:P.h,pts:P.pts.slice()};
  for(let j=0;j<P.w;j++)for(let i=0;i<P.h;i++){
    const a=vsub(ptOf(P,nb(j+1,P.w,wrapJ),i),ptOf(P,nb(j-1,P.w,wrapJ),i)),b=vsub(ptOf(P,j,nb(i+1,P.h,wrapI)),ptOf(P,j,nb(i-1,P.h,wrapI)));
    let n=vcross(a,b),l=Math.hypot(n[0],n[1],n[2]);if(l<1e-6){n=edPatchFacing(P)||[0,0,1];l=1;}
    const o=(j*P.h+i)*5;for(let k=0;k<3;k++)Q.pts[o+k]=Math.round((P.pts[o+k]-n[k]/l*t)*1000)/1000;}
  // the copy faces the other way: its rows in reverse order
  const B={tex:P.tex,w:P.w,h:P.h,pts:[]};for(let j=P.w-1;j>=0;j--)B.pts.push(...Q.pts.slice(j*P.h*5,(j+1)*P.h*5));
  const out=[edPatchTex(B,'natural',0.5)],mid=edPatchMid({pts:P.pts.concat(Q.pts)});
  for(const e of edPatchEdges(P)){const A=e.map(([j,i])=>ptOf(P,j,i));if(A.every(v=>vnear(v,A[0])))continue;
    const sameAs=e.map(([j,i])=>ptOf(Q,j,i));if(A.every((v,k)=>vnear(v,sameAs[k])))continue;
    if((e[0][0]===0&&e[1][0]===0&&wrapJ)||(e[0][0]===P.w-1&&e[1][0]===P.w-1&&wrapJ)||(e[0][1]===0&&e[1][1]===0&&wrapI)||(e[0][1]===P.h-1&&e[1][1]===P.h-1&&wrapI))continue;
    out.push(edStrip(A,sameAs,P.tex,mid));}
  edAddPatches(out,'Thickened by '+fmt(t)+': '+out.length+' patches added');}
// several new patches in one undo step, in the entity given or after the selected one in its own
function edAddPatches(list,what,ent){
  for(const P of list)edPatchCheck(P);
  const ei=ent!=null?ent:ED.sel?ED.sel.ei:0,e=MAP.ents[ei],end=D.srcText.lastIndexOf('}',e.te-1);
  if(end<e.ts)throw new Error('the entity\'s block can\'t be found in the text');
  const txt=list.map((P,k)=>'// patch '+(e.prims.length+k)+' (Map Editor)\n'+edPatchText(P)+'\n').join('');
  edDo(end,'',txt,{ei:ei,bn:e.prims.length},what);}
// a cone: a cylinder whose top ring is drawn in to its middle (or to the share t of its width);
// an elbow: a bend of pipe, a quarter circle at first
function edPatchCone(mn,sz,tex,t){
  const P=edPatchShape('cyl',mn,sz,tex),c=[mn[0]+sz[0]/2,mn[1]+sz[1]/2];
  for(let j=0;j<P.w;j++){const o=(j*P.h+2)*5,m=(j*P.h+1)*5;const x=c[0]+(P.pts[o]-c[0])*(t||0),y=c[1]+(P.pts[o+1]-c[1])*(t||0);P.pts[o]=x;P.pts[o+1]=y;P.pts[m]=(P.pts[m]+x)/2;P.pts[m+1]=(P.pts[m+1]+y)/2;}
  return edPatchTex(P,'natural',0.5);}
function edPatchElbow(mn,sz,tex){
  const r=sz[2]/2,zc=mn[2]+r,tw=spv('tw'),r2=Math.SQRT2,sweep=spv('sweep'),A=sweep*Math.PI/180;
  // past a corner the bend also reaches back from its centre: the centre moves in to make room,
  // and a pipe as wide as it is tall may have to be narrower to fit (as in a cubical draw, where
  // it is as tall as the whole outline)
  const back=sweep>90?-Math.cos(A):0,wide=Math.min(sz[0]/(1+back),sz[1]);
  const rw=tw!=null?tw/2:sweep>90||(EDDRAG&&EDDRAG.cube)?Math.min(r,wide/2.25):r;
  spGot({tw:rw*2});
  const Rb=Math.max(rw*1.25,wide-rw),cx=mn[0]+back*(Rb+rw);
  const ring=[];for(let j=0;j<9;j++){const a=j*45*Math.PI/180,k=(j&1)?r2:1;ring.push([Math.cos(a)*k,Math.sin(a)*k]);}
  const path=[[1,0],[r2*Math.cos(Math.PI/4),r2*Math.sin(Math.PI/4)],[0,1]];
  if(sweep!==90){path.length=0;const N=2*Math.ceil(sweep/90);
    for(let i=0;i<=N;i++){const a=A*i/N,k=(i&1)?1/Math.cos(A/N):1;path.push([Math.cos(a)*k,Math.sin(a)*k]);}}
  const P={tex:tex,w:9,h:path.length,pts:[]};
  for(let j=0;j<9;j++)for(let i=0;i<P.h;i++){const rad=Rb+rw*ring[j][0];P.pts.push(cx+path[i][0]*rad,mn[1]+path[i][1]*rad,zc+r*ring[j][1],0,0);}
  return edPatchTex(P,'natural',0.5);}

// ---- region: only what is round the selection is drawn (MOHRadiant's Region) ----------------
ED.region=null;
function edRegionSet(on){
  if(!on){ED.region=null;}
  else{const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity],grow=(a,b)=>{for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],a[k]);mx[k]=Math.max(mx[k],b[k]);}};
    for(const k of SEL){const n=+k.slice(1);if(k[0]==='p'){const p=SC.prims[n];if(p&&p.mins)grow(p.mins,p.maxs);}
      else{const X=ENTS[n];if(X&&X.box){const o=X.box.origin;grow([0,1,2].map(i=>o[i]+X.box.mins[i]),[0,1,2].map(i=>o[i]+X.box.maxs[i]));}else if(X&&X.origin)grow(X.origin,X.origin);}}
    if(!isFinite(mn[0]))throw new Error('select what to work round first');
    const m=+($('edRegM')&&$('edRegM').value)||256;ED.region={mn:mn.map(v=>v-m),mx:mx.map(v=>v+m)};}
  rebuildWorld();try{rebuildMarkers();}catch(_e){}lineDirty=true;requestDraw();edPanel();
  flash(ED.region?'Region: only what is within the box round the selection is drawn':'Region off: the whole map is drawn');}
function edInRegion(mn,mx){const R=ED.region;if(!R)return true;for(let k=0;k<3;k++)if(mx[k]<R.mn[k]||mn[k]>R.mx[k])return false;return true;}
{const _fs=faceShown;faceShown=function(f){if(!_fs(f))return false;if(!ED.region)return true;const p=SC.prims[SC.facePrim[f]];return!p||!p.mins||edInRegion(p.mins,p.maxs);};}
{const _es=entShown;entShown=function(ei){if(!_es(ei))return false;if(!ED.region)return true;const X=ENTS[ei];if(!X||!X.origin)return true;return edInRegion(X.origin,X.origin);};}

// ---- terrain blocks: drawn, fitted to their neighbours ----------------------------------------
// every other terrain block's vertex heights by x y (the shared edges of neighbouring blocks)
function terrHeightsMap(skipPi){
  const M=new Map();
  for(let pi=0;pi<SC.prims.length;pi++){if(pi===skipPi)continue;const r=SC.prims[pi];if(!r||r.kind!==2)continue;const t=MAP.ents[r.ent].prims[r.bn].d;
    for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++){const k=(t.org[0]+i*TER_STEP)+','+(t.org[1]+j*TER_STEP);if(!M.has(k))M.set(k,t.org[2]+t.heights[j*t.W+i]);}}
  return M;}
// edge heights from the neighbouring blocks, the inside blended between the edges (a Coons
// patch), so a block dropped into a gap meets the ground round it
function terrFit(T,skipPi,inside){
  const M=terrHeightsMap(skipPi),W=T.W,H=T.H,z0=T.org[2],hv=(i,j)=>T.V[j*W+i];
  let n=0;
  const edge=(i,j)=>{const z=M.get((T.org[0]+i*TER_STEP)+','+(T.org[1]+j*TER_STEP));if(z!=null){hv(i,j).h=Math.round((z-z0)*100)/100;n++;}};
  for(let i=0;i<W;i++){edge(i,0);edge(i,H-1);}for(let j=1;j<H-1;j++){edge(0,j);edge(W-1,j);}
  if(inside){const h=(i,j)=>hv(i,j).h,c00=h(0,0),c10=h(W-1,0),c01=h(0,H-1),c11=h(W-1,H-1);
    for(let j=1;j<H-1;j++)for(let i=1;i<W-1;i++){const u=i/(W-1),v=j/(H-1);
      hv(i,j).h=Math.round(((1-v)*h(i,0)+v*h(i,H-1)+(1-u)*h(0,j)+u*h(W-1,j)-((1-u)*(1-v)*c00+u*(1-v)*c10+(1-u)*v*c01+u*v*c11))*100)/100;}}
  return n;}
// Joining terrain works on plain copies of every block, {x, y, W, H, z: world heights}.
// "owners" lists, for each x,y on a block's edge, which blocks have a vertex there.
const TER_MAX=510;                    // the tallest a 512 patch of a .bsp can be
function terrOwners(B){
  const M=new Map();
  B.forEach((t,b)=>{for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++){if(i&&j&&i<t.W-1&&j<t.H-1)continue;
    const k=(t.x+i*TER_STEP)+','+(t.y+j*TER_STEP);let L=M.get(k);if(!L){L=[];M.set(k,L);}L.push([b,j*t.W+i]);}});
  return M;}
// Gives every spot on the selected blocks' edges one height for all the blocks that meet
// there: the unselected blocks' (they stay put), or the average when all are selected.
function terrJoinEdges(B,sel,owners){
  let moved=0,worst=0,shared=0;
  for(const L of owners.values()){
    if(L.length<2||!L.some(([b])=>sel.has(b)))continue;shared++;
    const rest=L.filter(([b])=>!sel.has(b)),from=rest.length?rest:L;
    const z=from.reduce((s,[b,v])=>s+B[b].z[v],0)/from.length;
    for(const[b,v]of L){const d=Math.abs(B[b].z[v]-z);if(d<0.01)continue;B[b].z[v]=z;moved++;worst=Math.max(worst,d);}}
  return{moved:moved,worst:worst,shared:shared};}
// A .bsp patch taller than TER_MAX is cut off when compiled, which opens a step beside it.
// This lowers the tops of such patches, in the selected blocks and the ones touching them.
// A vertex other blocks share is lowered in all of them, so no new step opens.
function terrLowerTall(B,sel,owners){
  const watch=new Map(),lowered=new Set();
  const patchesAt=(b,v)=>{const t=B[b],i=v%t.W,j=Math.floor(v/t.W);
    for(const pj of[Math.floor((j-1)/8),Math.floor(j/8)])for(const pi of[Math.floor((i-1)/8),Math.floor(i/8)])
      if(pi>=0&&pj>=0&&pi*8<t.W-1&&pj*8<t.H-1)watch.set(b+':'+pi+':'+pj,[b,pi,pj]);};
  for(const b of sel)for(let v=0;v<B[b].z.length;v++)patchesAt(b,v);
  for(const L of owners.values())if(L.some(([b])=>sel.has(b)))for(const[b,v]of L)patchesAt(b,v);
  const verts=(b,pi,pj)=>{const L=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)L.push((pj*8+j)*B[b].W+pi*8+i);return L;};
  const span=(b,V)=>{let lo=Infinity,hi=-Infinity;for(const v of V){lo=Math.min(lo,B[b].z[v]);hi=Math.max(hi,B[b].z[v]);}return[lo,hi];};
  for(let pass=0;pass<64;pass++){let again=false;
    for(const[b,pi,pj]of[...watch.values()]){const t=B[b],V=verts(b,pi,pj),[lo,hi]=span(b,V);
      if(hi-lo<=TER_MAX+0.001)continue;
      for(const v of V){if(t.z[v]<=lo+TER_SPAN)continue;
        const k=(t.x+(v%t.W)*TER_STEP)+','+(t.y+Math.floor(v/t.W)*TER_STEP),i=v%t.W,j=Math.floor(v/t.W);
        const edge=!(i&&j&&i<t.W-1&&j<t.H-1);
        for(const[c,w]of edge?owners.get(k):[[b,v]]){if(B[c].z[w]<=lo+TER_SPAN)continue;
          B[c].z[w]=lo+TER_SPAN;lowered.add(c+':'+w);patchesAt(c,w);again=true;}}}
    if(!again)break;}
  let over=0;for(const[b,pi,pj]of watch.values()){const[lo,hi]=span(b,verts(b,pi,pj));if(hi-lo>TER_MAX+0.001)over++;}
  return{lowered:lowered.size,over:over};}
function edTerrSelBrushes(){const L=[];for(const k of SEL){if(k[0]!=='p')continue;const pi=+k.slice(1),r=SC.prims[pi];if(r&&r.kind===0)L.push(pi);}return L;}
// the edges of the selected brushes' upward faces (floors and slopes), as pairs of points
function edTerrBrushEdges(){
  const E=[];
  for(const pi of edTerrSelBrushes()){
    const p=SC.prims[pi],F=[];
    for(let f=p.f0;f<p.f1;f++){const V=[];for(let q=0;q<SC.faceVN[f];q++){const v=(SC.faceV0[f]+q)*3;V.push([SC.pos[v],SC.pos[v+1],SC.pos[v+2]]);}if(V.length>2)F.push(V);}
    const mean=L=>[0,1,2].map(a=>L.reduce((s,v)=>s+v[a],0)/L.length),mid=mean([].concat(...F));
    for(const V of F){
      // the face's normal (Newell), turned to point out of the brush
      let n=[0,0,0];V.forEach((a,q)=>{const b=V[(q+1)%V.length];n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1]);});
      const c=mean(V),len=Math.hypot(n[0],n[1],n[2]);if(!len)continue;
      const out=(n[0]*(c[0]-mid[0])+n[1]*(c[1]-mid[1])+n[2]*(c[2]-mid[2]))<0?-1:1;
      if(out*n[2]/len<0.3)continue;
      V.forEach((a,q)=>E.push([a,V[(q+1)%V.length]]));}}
  return E;}
// the height of the brush edge at x, y: of the edges within half a terrain step there, the
// nearest (the higher of two as near), or null
function edTerrEdgeZ(E,x,y){
  let best=null,bd=TER_STEP/2+0.01;
  for(const[a,b]of E){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;if(l<0.01)continue;
    const u=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/l)),d=Math.hypot(a[0]+dx*u-x,a[1]+dy*u-y),z=a[2]+(b[2]-a[2])*u;
    if(d<bd-0.5||(d<=bd+0.5&&(best==null||z>best))){bd=Math.min(bd,d);best=z;}}
  return best==null?null:Math.abs(best-Math.round(best))<0.05?Math.round(best):best;}
// Join edges: the selected blocks and their neighbours are given the same heights where they
// meet, and any patch too tall for a .bsp is brought down. Fit to neighbours: that, then each
// selected block's inside worked out again as smooth ground between its edges (terrSolve;
// this replaces the inside's shape). Says what moved, or that nothing needed to.
function edTerrFitSel(inside){
  const pis=edTerrSelPis();if(!pis.length)throw new Error('select a terrain block first (Shift+click adds more)');
  const all=[],B=[],sel=new Set();
  SC.prims.forEach((p,pi)=>{if(p.kind!==2)return;const t=edPrOfPi(pi).d;if(pis.includes(pi))sel.add(B.length);
    all.push(pi);B.push({x:t.org[0],y:t.org[1],W:t.W,H:t.H,z:Array.from(t.heights,h=>t.org[2]+h)});});
  const was=B.map(t=>t.z.slice()),owners=terrOwners(B);
  const joined=terrJoinEdges(B,sel,owners);
  // with brushes selected too, the selected blocks' edges that run along a brush's edge take
  // its height (and so do the blocks sharing those spots)
  const E=edTerrBrushEdges();let met=0,onBrush=0;
  for(const[k,L]of owners){if(!E.length||!L.some(([b])=>sel.has(b)))continue;
    const c=k.split(','),z=edTerrEdgeZ(E,+c[0],+c[1]);if(z==null)continue;met++;
    for(const[b,v]of L){if(Math.abs(B[b].z[v]-z)>=0.01)onBrush++;B[b].z[v]=z;}}
  if(edTerrSelBrushes().length&&!met)throw new Error('no upward edge of the selected brush runs along an edge of the selected terrain (within '+TER_STEP/2+' units across)');
  if(!joined.shared&&!met)throw new Error('no other terrain block shares an edge with '+(pis.length===1?'this one':'these')+' (to meet a brush, select it too: Shift+click)');
  let tall=terrLowerTall(B,sel,owners),inn=0;
  if(inside){for(const b of sel){const t=B[b],known=new Map(),unk=new Set(),key=v=>(t.x+(v%t.W)*TER_STEP)+','+(t.y+Math.floor(v/t.W)*TER_STEP);
      const isIn=v=>{const i=v%t.W,j=Math.floor(v/t.W);return i>0&&j>0&&i<t.W-1&&j<t.H-1;};
      t.z.forEach((z,v)=>{if(isIn(v))unk.add(key(v));else known.set(key(v),z);});
      const S=terrSolve(known,unk,was[b][0]);
      t.z.forEach((z,v)=>{if(isIn(v)){t.z[v]=S.get(key(v));inn++;}});}
    const after=terrLowerTall(B,sel,owners);tall={lowered:tall.lowered+after.lowered,over:after.over};}
  const ops=[];let beside=0;
  B.forEach((t,b)=>{if(!t.z.some((z,v)=>Math.abs(z-was[b][v])>=0.01))return;
    const pr=edPrOfPi(all[b]),T=edTerrData(pr);
    t.z.forEach((z,v)=>{if(Math.abs(z-was[b][v])>=0.01)T.V[v].h=Math.round((z-T.org[2])*100)/100;});
    edTerrCheck(T);if(!sel.has(b))beside++;
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edTerrText(T),sel:null});});
  const stuck=tall.over?' - '+tall.over+' patch'+(tall.over===1?' is':'es are')+' still taller than a .bsp holds ('+TER_MAX+'): lower the ground there':'';
  if(!ops.length){flash((pis.length===1?'Its':'Their')+' edges already meet the neighbouring blocks\''+(met?' and the brush':'')+' ('+(joined.shared+met)+' spots): nothing to move'+stuck);return;}
  const keep=[...SEL];
  edDoMany(ops,(inside?'Fitted to its neighbours: ':'Edges joined: ')+(met?onBrush+' vertices moved to the brush\'s edge, ':'')+joined.moved+' edge vertices moved'+(joined.moved?' (the largest step '+fmt(Math.round(joined.worst*100)/100)+')':'')+
    (tall.lowered?', '+tall.lowered+' lowered so no patch is taller than a .bsp holds ('+TER_MAX+')':'')+
    (inside?', '+inn+' inside vertices worked out again':'')+' on '+ops.length+' block'+(ops.length===1?'':'s')+
    (beside?' ('+beside+' beside the selection)':'')+stuck);
  SEL.clear();for(const k of keep){const n=+k.slice(1);if(k[0]==='p'&&SC.prims[n])SEL.add(k);}selectionChanged();lineDirty=true;requestDraw();}
// Draw a new block: drag out whole 512-unit cells, on the 512 lattice of the terrain nearest
// (or the 64 grid where there is none); Shift+drag raises or lowers it. With "meet the terrain
// round it" its vertices on other blocks' take their heights, the edges with nothing beside
// them its own height, and the rest is worked out to carry on smoothly between (terrSolve);
// cells already terrain are left out. Each cell becomes a 9 x 9 terrain block of its own, so
// it is picked, textured and deleted by itself. The preview shows the cells and the ground
// they will make, triangle by triangle.
function edTerrLatAt(p,cells){let best=null,bd=1536;for(const c of cells){const d=Math.hypot(c.x+256-p[0],c.y+256-p[1]);if(d<bd){bd=d;best=c;}}return best?terrLat(best):null;}
function edTerrNewDown(x,y,e){
  const h=edHit(x,y);
  const fit=$('edTFit')?$('edTFit').checked:true,cells=terrCells();
  const d={kind:'tnew',z0:h&&h.point?Math.round(h.point[2]):(ED.lastZ!=null?ED.lastZ:0),dz:0,sy:null,sz:0,mx:x,my:y,shift:!!(e&&e.shiftKey),prevT:0,prevKey:''};
  const z=()=>d.z0+d.dz;
  const onPlane=(px,py)=>rayPlane(px,py,[0,0,1],z());
  const a=onPlane(x,y);if(!a)return false;
  const lat=edTerrLatAt(a,cells)||[((Math.round(a[0]/64)*64)%512+512)%512,((Math.round(a[1]/64)*64)%512+512)%512];
  d.a=a;d.b=a.slice();
  // the known ground near (taken once: it doesn't change while the block is drawn)
  const KZ=fit?terrVerts(null).Z:new Map();
  const box=()=>{const ci=v=>Math.floor((v-lat[0])/512),cj=v=>Math.floor((v-lat[1])/512);
    const i0=Math.min(ci(d.a[0]),ci(d.b[0])),i1=Math.max(ci(d.a[0]),ci(d.b[0])),j0=Math.min(cj(d.a[1]),cj(d.b[1])),j1=Math.max(cj(d.a[1]),cj(d.b[1]));
    const nx=Math.min(32,i1-i0+1),ny=Math.min(32,j1-j0+1),org=[lat[0]+i0*512,lat[1]+j0*512];
    const taken=[];for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)taken.push(terrTaken(cells,org[0]+i*512,org[1]+j*512));
    return{nx:nx,ny:ny,org:org,taken:taken};};
  // the block's heights (world z), worked out for the preview (short) or for good (long)
  const heights=(B,budget)=>{const W=B.nx*8+1,H=B.ny*8+1,Z=new Float64Array(W*H).fill(z());if(!fit)return Z;
    const key=(i,j)=>(B.org[0]+i*64)+','+(B.org[1]+j*64),known=new Map(),unk=new Set();
    const x0=B.org[0]-1024,x1=B.org[0]+B.nx*512+1024,y0=B.org[1]-1024,y1=B.org[1]+B.ny*512+1024;
    for(const[k,v]of KZ){const p=k.split(',');if(+p[0]>=x0&&+p[0]<=x1&&+p[1]>=y0&&+p[1]<=y1)known.set(k,v);}
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=key(i,j);if(known.has(k))continue;
      if(i===0||j===0||i===W-1||j===H-1)known.set(k,z());else unk.add(k);}
    const S=terrSolve(known,unk,z(),budget),A=new Map();
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=key(i,j);A.set(k,S.has(k)?S.get(k):known.get(k));}
    const spots=[];B.taken.forEach((tk,c)=>{if(!tk)spots.push([B.org[0]+(c%B.nx)*TER_CELL,B.org[1]+Math.floor(c/B.nx)*TER_CELL]);});
    d.held=terrKeepSpan(spots,A,KZ);
    for(let j=0;j<H;j++)for(let i=0;i<W;i++)Z[j*W+i]=A.get(key(i,j));
    return Z;};
  const draw=(full)=>{const B=box(),W=B.nx*8+1,c=C_HOT(),Y=[1,0.85,0.2,1],L=[],zz=z();
    const P=(i,j,Z)=>[B.org[0]+i*64,B.org[1]+j*64,(Z?Z[j*W+i]:zz)+1];
    let Z=d.lastZ;const k=B.org.join(',')+'|'+B.nx+'x'+B.ny+'|'+zz;
    if(full||k!==d.prevKey){if(full||performance.now()-d.prevT>90){Z=heights(B,40);d.lastZ=Z;d.prevKey=k;d.prevT=performance.now();}
      else{Z=null;clearTimeout(d.rt);d.rt=setTimeout(()=>{if(EDDRAG===d)draw(false);},100);}}   // worked out again a moment later
    for(let cj=0;cj<B.ny;cj++)for(let ci=0;ci<B.nx;ci++){const tk=B.taken[cj*B.nx+ci],i0=ci*8,j0=cj*8;
      if(tk){const q=[P(i0,j0),P(i0+8,j0),P(i0+8,j0+8),P(i0,j0+8)];for(let m=0;m<4;m++)segPush(L,q[m],q[(m+1)%4],Y);continue;}
      for(let j=j0;j<j0+8;j++)for(let i=i0;i<i0+8;i++){const tr=terrainTris(i,j);
        for(let g=0;g<2;g++){const A=P(...tr[g*3],Z),Bv=P(...tr[g*3+1],Z),C=P(...tr[g*3+2],Z);segPush(L,A,Bv,c);segPush(L,Bv,C,c);segPush(L,C,A,c);}}}
    edShow(L,null);
    const nt=B.taken.filter(Boolean).length;
    flash('new terrain '+B.nx+' x '+B.ny+' cells ('+B.nx*512+' x '+B.ny*512+') at height '+fmt(zz)+(d.dz?' ('+(d.dz>0?'+':'')+d.dz+')':'')+
      (nt?' · '+nt+' cell'+(nt===1?' is':'s are')+' terrain already (left out)':'')+' · Shift+drag: up / down');};
  d.move=(mx,my,ev)=>{d.mx=mx;d.my=my;const sh=ev?!!ev.shiftKey:d.shift;
    if(sh){const C=[(d.a[0]+d.b[0])/2,(d.a[1]+d.b[1])/2,z()],sp=project(C),up=project(vadd(C,[0,0,64])),upp=sp&&up?64/Math.max(1,Math.hypot(up[0]-sp[0],up[1]-sp[1])):1;
      if(d.sy==null){d.sy=my;d.sz=d.dz;}d.dz=d.sz+Math.round((d.sy-my)*upp/8)*8;}
    else{d.sy=null;const q=onPlane(mx,my);if(q)d.b=q;}
    draw(false);};
  d.key=sh=>{d.shift=sh;if(!sh)d.sy=null;d.move(d.mx,d.my,{shiftKey:sh});};
  d.up=()=>{EDDRAG=null;edShow();const B=box(),W=B.nx*8+1;
    if(B.taken.every(Boolean))throw new Error('that area is terrain already');
    // worked out over the whole area at once, then cut into cells, so shared edges match
    const Z=heights(B,2500),tex=edTexBox(),size=edTexSize(tex)[0];
    const e=MAP.ents[0],nb0=e.prims.length;let txt='',n=0,over=0;
    B.taken.forEach((tk,c)=>{if(tk)return;const ci=c%B.nx,cj=Math.floor(c/B.nx),org=[B.org[0]+ci*TER_CELL,B.org[1]+cj*TER_CELL];
      const hs=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)hs.push(Z[(cj*8+j)*W+ci*8+i]);
      // the texture runs on from cell to cell: coordinates start at each cell's own corner
      const tl=[tex,'0','0','0.00',String(size),'1','1','0','0','0'];
      if(!edTerrLayTaken(tl,tex,org,B.org))edTerrTileApply(tl,{sc:[1,1],rot:0,sh:[0,0],tw:size,org:B.org},org,tex);
      const C=edTerrCell(org,hs,tl);if(edTerrSpan(C.T).n)over++;
      txt+=edTerrCellText(C.T,nb0+n);n++;});
    const end=D.srcText.lastIndexOf('}',e.te-1);if(end<e.ts)throw new Error('the world\'s block can\'t be found in the text');
    const skipped=B.taken.filter(Boolean).length;ED.lastZ=z();
    edDo(end,'',txt,null,'New terrain: '+n+' cell'+(n===1?'':'s, each its own block,')+' at '+B.org.map(fmt).join(' ')+', height '+fmt(z())+(fit?', meeting the terrain round it':'')+
      (skipped?' ('+skipped+' cell'+(skipped===1?'':'s')+' already terrain: left out)':'')+
      (d.held?', '+d.held+' vertices held back so no cell spans more than a .bsp holds':'')+
      (over?' - '+over+' cell'+(over===1?' spans':'s span')+' more than 510 in height, because the terrain beside '+(over===1?'it':'them')+' differs by more than a .bsp cell holds: select '+(over===1?'it':'them')+' and press Join edges':''));
    // nothing selected afterwards: the new cells show their own outlines, and a click takes one
    SEL.clear();lastHit=null;selectionChanged();lineDirty=true;requestDraw();};
  EDDRAG=d;d.move(x,y,e);return true;}
// Shift pressed or let go while a block is drawn: up / down from here, without moving the mouse
window.addEventListener('keydown',e=>{if(e.key==='Shift'&&EDDRAG&&EDDRAG.kind==='tnew'&&!e.repeat)EDDRAG.key(true);},true);
window.addEventListener('keyup',e=>{if(e.key==='Shift'&&EDDRAG&&EDDRAG.kind==='tnew')EDDRAG.key(false);},true);
// ---- terrain cells: filling a cell's holes, and new cells in the empty squares --------------
// A terrain cell is one 512-unit patch (8 x 8 squares of 64): a decompiled map has one 9 x 9
// terrainDef per cell. Every vertex is keyed "x,y" on the 64 grid, in world units.
const TER_CELL=512;
// every terrain block's vertices: height by "x,y", and whether a drawn triangle touches it
function terrVerts(skip){
  const Z=new Map(),drawn=new Set();
  for(let pi=0;pi<SC.prims.length;pi++){if(skip&&skip.has(pi))continue;const r=SC.prims[pi];if(!r||r.kind!==2)continue;
    const pr=MAP.ents[r.ent]&&MAP.ents[r.ent].prims[r.bn];if(!pr||!pr.d)continue;const t=pr.d;
    for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++){const k=(t.org[0]+i*TER_STEP)+','+(t.org[1]+j*TER_STEP);
      if(!Z.has(k))Z.set(k,t.org[2]+t.heights[j*t.W+i]);
      for(const[a,b]of[[i,j],[i-1,j],[i,j-1],[i-1,j-1]]){if(a<0||b<0||a>=t.W-1||b>=t.H-1)continue;const q=b*t.W+a;if(!t.hole1[q]||!t.hole2[q]){drawn.add(k);break;}}}}
  return{Z:Z,drawn:drawn};}
// Heights for the unknown vertices ("x,y" keys) that carry on the known ground round them
// smoothly: a first guess from the known heights within 768 units (nearer counting more),
// then relaxed until each is the average of its neighbours (a soap film over the gap: it
// meets every known edge exactly), then bent so slopes run on through the gap as well (each
// point where the 13-point stencil fits settles to a thin plate). A vertex with no known
// height near it takes z0. Returns a Map key -> height.
function terrSolve(known,unk,z0,budget){
  const T0=performance.now(),ms=budget||2500;
  const U=[...unk],n=U.length,idx=new Map(),X=new Float64Array(n),Y=new Float64Array(n),val=new Float64Array(n);
  U.forEach((k,i)=>{idx.set(k,i);const p=k.split(',');X[i]=+p[0];Y[i]=+p[1];});
  if(!n)return new Map();
  // the known heights in 512-unit buckets, for the first guess
  const B=new Map(),bk=(x,y)=>Math.floor(x/512)+','+Math.floor(y/512);
  for(const[k,z]of known){const p=k.split(','),x=+p[0],y=+p[1],b=bk(x,y);let L=B.get(b);if(!L){L=[];B.set(b,L);}L.push(x,y,z);}
  let lo=Infinity,hi=-Infinity;for(const z of known.values()){if(z<lo)lo=z;if(z>hi)hi=z;}
  for(let i=0;i<n;i++){let sw=0,sz=0;const bx=Math.floor(X[i]/512),by=Math.floor(Y[i]/512);
    for(let a=bx-2;a<=bx+2;a++)for(let b=by-2;b<=by+2;b++){const L=B.get(a+','+b);if(!L)continue;
      for(let q=0;q<L.length;q+=3){const d2=(L[q]-X[i])**2+(L[q+1]-Y[i])**2;if(d2>768*768)continue;const w=1/(d2+1);sw+=w;sz+=w*L[q+2];}}
    val[i]=sw?sz/sw:z0;}
  // each vertex's stencil, worked out once: for the 4 sides, 4 corners and 4 two-away points,
  // the unknown's index (>= 0), or -1 with the known height in kv, or -2 for nothing there
  const S=TER_STEP,OFF=[[S,0],[-S,0],[0,S],[0,-S],[S,S],[S,-S],[-S,S],[-S,-S],[2*S,0],[-2*S,0],[0,2*S],[0,-2*S]];
  const ni=new Int32Array(n*12),kv=new Float64Array(n*12);
  for(let i=0;i<n;i++)for(let o=0;o<12;o++){const k=(X[i]+OFF[o][0])+','+(Y[i]+OFF[o][1]),u=idx.get(k);
    if(u!==undefined)ni[i*12+o]=u;else{const z=known.get(k);if(z!==undefined){ni[i*12+o]=-1;kv[i*12+o]=z;}else ni[i*12+o]=-2;}}
  const at=(i,o)=>{const u=ni[i*12+o];return u>=0?val[u]:u===-1?kv[i*12+o]:NaN;};
  const harm=i=>{let s=0,c=0;for(let o=0;o<4;o++){const v=at(i,o);if(v===v){s+=v;c++;}}return c?s/c:val[i];};
  for(let it=0;it<3000;it++){let ch=0;
    for(let i=0;i<n;i++){const v=val[i]+1.7*(harm(i)-val[i]);ch=Math.max(ch,Math.abs(v-val[i]));val[i]=v;}
    if(ch<0.005||(it%25===24&&performance.now()-T0>ms*0.4))break;}
  const soap=Float64Array.from(val);
  const full=new Uint8Array(n);for(let i=0;i<n;i++){let ok=1;for(let o=0;o<12;o++)if(ni[i*12+o]===-2){ok=0;break;}full[i]=ok;}
  const plate=i=>{let s1=0,s2=0,s3=0;for(let o=0;o<4;o++)s1+=at(i,o);for(let o=4;o<8;o++)s2+=at(i,o);for(let o=8;o<12;o++)s3+=at(i,o);return(8*s1-2*s2-s3)/20;};
  for(let it=0;it<20000;it++){let ch=0;
    for(let i=0;i<n;i++){const v=val[i]+1.8*((full[i]?plate(i):harm(i))-val[i]);ch=Math.max(ch,Math.abs(v-val[i]));val[i]=v;}
    if(ch<0.0002||(it%50===49&&performance.now()-T0>ms))break;}
  // a bend that runs away (far past the known heights) falls back to the soap film
  const span=isFinite(lo)?Math.max(64,hi-lo):64;
  if(!val.every(v=>isFinite(v)&&(!isFinite(lo)||(v>lo-span&&v<hi+span))))val.set(soap);
  const out=new Map();U.forEach((k,i)=>out.set(k,Math.round(val[i]*100)/100));return out;}
// the terrain blocks selected (any tool), as their prim numbers
function edTerrSelPis(){const L=[];for(const k of SEL){if(k[0]!=='p')continue;const pi=+k.slice(1),r=SC.prims[pi];if(r&&r.kind===2)L.push(pi);}
  if(!L.length&&edTerr()){const pi=SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn);if(pi>=0)L.push(pi);}
  return L;}
function edPrOfPi(pi){const r=SC.prims[pi];return r&&MAP.ents[r.ent]?MAP.ents[r.ent].prims[r.bn]:null;}
// Fill a cell's holes: every triangle of 512-unit patch (ci, cj) of block T drawn again.
// reshape: the vertices only hole triangles touched before (and no other block shares) are
// given heights that carry on the ground round them; otherwise they keep the heights the map
// already has for them (the yellow outline shows those). Returns how many triangles it filled.
function terrFillCell(T,ci,cj,reshape,known){
  let n=0;const W=T.W,i0=ci*8,j0=cj*8,was=new Set();
  const hole=(i,j)=>{const v=T.V[j*W+i];return[edHole(v,0),edHole(v,1)];};
  for(let j=j0;j<j0+8;j++)for(let i=i0;i<i0+8;i++){const v=T.V[j*W+i],h=hole(i,j);
    for(let s=0;s<2;s++)if(h[s]){v.g[s]=v.g[s].filter(x=>!/^(nodraw|invisible)$/i.test(x));n++;}}
  if(!reshape||!n)return n;
  // which vertices a drawn triangle touched before (in the whole block)
  const T0=edTerrData(edPrOfPi(T.pi)),drawn=new Set();
  for(let j=0;j<T.H-1;j++)for(let i=0;i<W-1;i++){const v=T0.V[j*W+i];if(edHole(v,0)&&edHole(v,1))continue;for(const[a,b]of[[i,j],[i+1,j],[i,j+1],[i+1,j+1]])drawn.add(a+','+b);}
  const K=new Map(known),unk=new Set(),key=(i,j)=>(T.org[0]+i*TER_STEP)+','+(T.org[1]+j*TER_STEP);
  for(let j=0;j<T.H;j++)for(let i=0;i<W;i++){const k=key(i,j);
    const inCell=i>=i0&&i<=i0+8&&j>=j0&&j<=j0+8;
    if(inCell&&!drawn.has(i+','+j)&&!known.has(k)){unk.add(k);was.add(i+','+j);}else if(!K.has(k)||inCell)K.set(k,T.org[2]+T.V[j*W+i].h);}
  const Z=terrSolve(K,unk,T.org[2]);
  for(const ij of was){const[i,j]=ij.split(',').map(Number);T.V[j*W+i].h=Math.round((Z.get(key(i,j))-T.org[2])*100)/100;}
  return n;}
// Fill holes (terrain paint): every cell of the selected blocks drawn whole, in one Undo step
function edTerrFillHolesSel(){
  const pis=edTerrSelPis();if(!pis.length)throw new Error('select the terrain blocks whose holes to fill (Shift+click adds one)');
  if(ED.tool==='terrain'&&ED.terr==='fill'){const cells=[];for(const pi of pis){const t=edPrOfPi(pi).d;
      for(let cj=0;cj<Math.max(1,(t.H-1)>>3);cj++)for(let ci=0;ci<Math.max(1,(t.W-1)>>3);ci++)if(edCellHoles(t,ci,cj))cells.push({pi:pi,ci:ci,cj:cj});}
    if(!cells.length){flash('No holes in the selected terrain');return;}
    edTerrFillCellsJoint(cells,ED.tfShape!==false,'Holes filled');return;}
  const reshape=!!ED.tpShape,ops=[];let tris=0,cells=0;
  for(const pi of pis){const pr=edPrOfPi(pi);if(!pr)continue;const T=edTerrData(pr);T.pi=pi;
    const known=reshape?terrVerts(new Set([pi])).Z:null;let m=0;
    for(let cj=0;cj<(T.H-1)/8;cj++)for(let ci=0;ci<(T.W-1)/8;ci++){const k=terrFillCell(T,ci,cj,reshape,known);if(k){m+=k;cells++;}}
    if(!m)continue;tris+=m;edTerrCheck(T);
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edTerrText(T),sel:null});}
  if(!ops.length){flash('No holes in the selected terrain');return;}
  const keep=[...SEL];edDoMany(ops,'Filled '+tris+' terrain triangles in '+cells+' cell'+(cells===1?'':'s')+(reshape?', reshaped to meet the ground round them':''));
  SEL.clear();for(const k of keep){const n=+k.slice(1);if(k[0]==='p'&&SC.prims[n])SEL.add(k);}selectionChanged();lineDirty=true;requestDraw();}
// every terrain cell (512-unit patch) in the map: its lowest corner, and the block it is in
function terrCells(){
  const L=[];
  for(let pi=0;pi<SC.prims.length;pi++){const r=SC.prims[pi];if(!r||r.kind!==2)continue;const pr=edPrOfPi(pi);if(!pr||!pr.d)continue;const t=pr.d;
    for(let cj=0;cj<Math.max(1,(t.H-1)>>3);cj++)for(let ci=0;ci<Math.max(1,(t.W-1)>>3);ci++)
      L.push({x:t.org[0]+ci*TER_CELL,y:t.org[1]+cj*TER_CELL,pi:pi,ci:ci,cj:cj,pr:pr});}
  return L;}
// The texture line a new cell at (x, y) takes from a neighbouring cell c: the same texture,
// its shift moved on by the step between the two blocks' origins, so the picture runs on
// across the seam (terrain texture coordinates start at each terrainDef's own origin).
function terrTexLine(c,x,y){
  const t=c.pr.d,nbx=Math.max(1,(t.W-1)>>3),cr=t.corners[c.cj*(nbx+1)+c.ci]||t.corners[0];if(!cr)return null;
  const vs=texVecs([0,0,1],cr.sh,cr.rot,cr.sc),dx=x-t.org[0],dy=y-t.org[1],te=texFor(cr.tex)||{};
  const tw=cr.tw||te.w||64,th=tw,md=(v,m)=>((v%m)+m)%m;
  const s0=md(cr.sh[0]+dx*vs[0]+dy*vs[1],tw),s1=md(cr.sh[1]+dx*vs[4]+dy*vs[5],th);
  return[cr.tex,edN6(Math.round(s0*1e4)/1e4),edN6(Math.round(s1*1e4)/1e4),edN6(cr.rot),String(cr.tw|0),edN6(cr.sc[0]),edN6(cr.sc[1]),String(cr.cont|0),String(cr.flags|0),'0'];}
// a 9 x 9 cell at lowest corner org from its 81 world heights and one texture line, checked
function edTerrCell(org,hs,tl){
  const base=Math.floor(Math.min(...hs));
  const T={W:9,H:9,org:[org[0],org[1],base],V:hs.map(h=>({h:Math.round((h-base)*100)/100,g:[[],[]]})),cl:[tl,tl,tl,tl]};
  edTerrCheck(T);return{T:T,span:Math.max(...hs)-base};}
const edTerrCellText=(T,n)=>'// terrain '+n+' (Map Editor)\n{\nterrainDef\n{\n9 9 0\n'+T.org.map(v=>v.toFixed(6)).join(' ')+'\n\t\t'+edTerrCorners(T)+'\n\t\t'+edTerrHeights(T)+'\n}\n}\n';
// New 9 x 9 terrain cells at these lowest corners ([x, y] on one 512 lattice), shaped to carry
// on the ground round them (terrSolve), each textured as a neighbouring cell (or the Texture
// box's), added to the world in one Undo step and selected.
function edTerrAddCells(spots,z0,what){
  if(!spots.length)throw new Error('no empty cell to fill there');
  const V=terrVerts(null),known=V.Z,unk=new Set(),key=(x,y)=>x+','+y;
  for(const[x,y]of spots)for(let j=0;j<9;j++)for(let i=0;i<9;i++){const k=key(x+i*TER_STEP,y+j*TER_STEP);if(!known.has(k))unk.add(k);}
  const Z=terrSolve(known,unk,z0),A=new Map(known);for(const[k,v]of Z)A.set(k,v);
  const held=terrKeepSpan(spots,A,known),hz=(x,y)=>A.get(key(x,y));
  const cells=terrCells(),fromN=ED.tfTexN!==false,box=edTexBox();
  const nearCell=(x,y)=>{let best=null,bd=Infinity;for(const c of cells){const d=Math.hypot(c.x-x,c.y-y);if(d<bd){bd=d;best=c;}}return bd<=TER_CELL*1.5?best:null;};
  let txt='',span=0;const e=MAP.ents[0],nb0=e.prims.length;
  spots.forEach(([x,y],k)=>{
    const hs=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)hs.push(hz(x+i*TER_STEP,y+j*TER_STEP));
    const c=fromN?nearCell(x,y):null;let tl=c&&terrTexLine(c,x,y);
    if(!tl){tl=[box,'0','0','0.00',String(edTexSize(box)[0]),'1','1','0','0','0'];edTerrLayTaken(tl,box,[x,y],spots[0]);}
    const C=edTerrCell([x,y],hs,tl);span=Math.max(span,C.span);txt+=edTerrCellText(C.T,nb0+k);});
  const end=D.srcText.lastIndexOf('}',e.te-1);if(end<e.ts)throw new Error('the world\'s block can\'t be found in the text');
  edDo(end,'',txt,null,what+(held?', '+held+' vertices held back so no cell spans more than a .bsp holds':'')+(span>510?' - a cell spans '+fmt(Math.round(span))+' in height, more than the 510 a .bsp holds: select it and press Join edges':''));
  SEL.clear();lastHit=null;
  for(let k=0;k<spots.length;k++){const pi=SC.prims.findIndex(p=>p.ent===0&&p.bn===nb0+k);if(pi>=0)SEL.add('p'+pi);}
  selectionChanged();lineDirty=true;requestDraw();}
// The most a new cell's heights may span. The .bsp holds 510 above each cell's lowest point,
// counted from an even height up to 2 under it, so 508 always fits.
const TER_SPAN=508;
// Pulls new cells (lowest corners in spots) that would span too much back within TER_SPAN.
// Z holds every vertex's height by "x,y" and is changed in place. Vertices shared with
// existing terrain (the keys of fixed) never move, so no seam opens: only the new ground
// gives way. A cell whose existing edges alone differ by more can't be helped and is left.
// Returns how many vertices moved.
function terrKeepSpan(spots,Z,fixed){
  const cells=spots.map(([x,y])=>{const L=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)L.push((x+i*TER_STEP)+','+(y+j*TER_STEP));return L;});
  const moved=new Set();
  for(let pass=0;pass<64;pass++){let again=false;
    for(const L of cells){let lo=Infinity,hi=-Infinity,flo=Infinity,fhi=-Infinity;
      for(const k of L){const v=Z.get(k);lo=Math.min(lo,v);hi=Math.max(hi,v);if(fixed.has(k)){flo=Math.min(flo,v);fhi=Math.max(fhi,v);}}
      if(hi-lo<=TER_SPAN+0.001||fhi-flo>TER_SPAN)continue;
      // the window the cell keeps to: centred on its heights, moved to take in the fixed ones
      let base=(lo+hi-TER_SPAN)/2;if(fhi>=flo)base=Math.min(Math.max(base,fhi-TER_SPAN),flo);
      base=Math.round(base*100)/100;
      for(const k of L){if(fixed.has(k))continue;const v=Z.get(k),n=Math.min(Math.max(v,base),base+TER_SPAN);
        if(n!==v){Z.set(k,n);moved.add(k);again=true;}}}
    if(!again)break;}
  return moved.size;}
// the 512 lattice of a cell, and whether a square of it is taken by any terrain cell
const terrLat=c=>[((c.x%TER_CELL)+TER_CELL)%TER_CELL,((c.y%TER_CELL)+TER_CELL)%TER_CELL];
const terrTaken=(cells,x,y)=>cells.some(c=>Math.abs(c.x-x)<TER_CELL&&Math.abs(c.y-y)<TER_CELL);
// Fill gaps: among the selected blocks' cells, every empty square they close in on all sides,
// then every notch one cell deep (an empty square with terrain on three sides, or on two
// opposite ones), again until none is left. Squares open to the outside stay empty.
function edTerrFillGaps(){
  const pis=new Set(edTerrSelPis());if(pis.size<2&&!(pis.size===1&&(edPrOfPi([...pis][0]).d.W>9||edPrOfPi([...pis][0]).d.H>9)))
    throw new Error('select the terrain cells round the gaps first: Shift+click adds one, with any tool');
  const cells=terrCells(),sel=cells.filter(c=>pis.has(c.pi)),lat=terrLat(sel[0]);
  const onLat=c=>terrLat(c)[0]===lat[0]&&terrLat(c)[1]===lat[1];
  const g=c=>[Math.round((c.x-lat[0])/TER_CELL),Math.round((c.y-lat[1])/TER_CELL)];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const c of sel){if(!onLat(c))continue;const[a,b]=g(c);x0=Math.min(x0,a);y0=Math.min(y0,b);x1=Math.max(x1,a);y1=Math.max(y1,b);}
  if(!isFinite(x0))throw new Error('the selected cells aren\'t on one 512-unit lattice');
  x0--;y0--;x1++;y1++;
  const W=x1-x0+1,H=y1-y0+1,full=new Uint8Array(W*H),at=(a,b)=>(b-y0)*W+(a-x0),wx=a=>lat[0]+a*TER_CELL,wy=b=>lat[1]+b*TER_CELL;
  for(const c of sel)if(onLat(c)){const[a,b]=g(c);full[at(a,b)]=1;}
  // taken by terrain that isn't selected: not filled, and counts as ground for the notches
  const taken=new Uint8Array(W*H);for(let b=y0;b<=y1;b++)for(let a=x0;a<=x1;a++)if(!full[at(a,b)]&&terrTaken(cells,wx(a),wy(b)))taken[at(a,b)]=1;
  const add=new Uint8Array(W*H);
  // squares closed in: not reached by a flood from the border over empty squares
  const out=new Uint8Array(W*H),st=[];
  for(let b=y0;b<=y1;b++)for(let a=x0;a<=x1;a++)if((a===x0||a===x1||b===y0||b===y1)&&!full[at(a,b)]&&!taken[at(a,b)]){out[at(a,b)]=1;st.push([a,b]);}
  while(st.length){const[a,b]=st.pop();for(const[da,db]of[[1,0],[-1,0],[0,1],[0,-1]]){const A=a+da,Bb=b+db;if(A<x0||A>x1||Bb<y0||Bb>y1)continue;const k=at(A,Bb);
    if(out[k]||full[k]||taken[k])continue;out[k]=1;st.push([A,Bb]);}}
  for(let b=y0+1;b<y1;b++)for(let a=x0+1;a<x1;a++){const k=at(a,b);if(!full[k]&&!taken[k]&&!out[k])add[k]=1;}
  // notches one cell deep, inside the selection's box
  const solid=(a,b)=>a>=x0&&a<=x1&&b>=y0&&b<=y1&&(full[at(a,b)]||taken[at(a,b)]||add[at(a,b)]);
  for(let pass=0;pass<64;pass++){let more=false;
    for(let b=y0+1;b<y1;b++)for(let a=x0+1;a<x1;a++){const k=at(a,b);if(full[k]||taken[k]||add[k])continue;
      const e=solid(a+1,b),w=solid(a-1,b),n=solid(a,b+1),s=solid(a,b-1),c=e+w+n+s;
      if(c>=3||(e&&w)||(n&&s)){add[k]=1;more=true;}}
    if(!more)break;}
  const spots=[];for(let b=y0;b<=y1;b++)for(let a=x0;a<=x1;a++)if(add[at(a,b)])spots.push([wx(a),wy(b)]);
  if(!spots.length){flash('No gap to fill: every empty square round the selected cells is open to the outside (drag out an area to fill those)');return;}
  const z0=sel.reduce((s,c)=>s+c.pr.d.org[2],0)/sel.length;
  edTerrAddCells(spots,z0,'Filled '+spots.length+' terrain cell'+(spots.length===1?'':'s')+' in the gaps');}
// ---- terrain triangles under the mouse, cut-away ones too --------------------------------
// The view's picking only meets drawn triangles, so a hole can't be clicked through it: this
// casts the mouse ray at every triangle of the terrain blocks (from their heights), drawn or
// cut away. Returns {pi, t, i, j, g (0: the square's first triangle), hole, point} or null.
function edTerrBB(t){if(t._bb)return t._bb;let lo=Infinity,hi=-Infinity;for(const h of t.heights){if(h<lo)lo=h;if(h>hi)hi=h;}
  return t._bb={mn:[t.org[0],t.org[1],t.org[2]+lo-1],mx:[t.org[0]+(t.W-1)*TER_STEP,t.org[1]+(t.H-1)*TER_STEP,t.org[2]+hi+1]};}
function edRayBox(o,d,mn,mx){let t0=0,t1=Infinity;
  for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-12){if(o[k]<mn[k]||o[k]>mx[k])return null;continue;}
    let a=(mn[k]-o[k])/d[k],b=(mx[k]-o[k])/d[k];if(a>b){const s=a;a=b;b=s;}t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)return null;}
  return t0;}
function edRayTri(o,d,A,B,C){const e1=vsub(B,A),e2=vsub(C,A),pv=vcross(d,e2),det=vdot(e1,pv);if(Math.abs(det)<1e-9)return null;
  const tv=vsub(o,A),u=vdot(tv,pv)/det;if(u<0||u>1)return null;const qv=vcross(tv,e1),v=vdot(d,qv)/det;if(v<0||u+v>1)return null;
  const t=vdot(e2,qv)/det;return t>0?t:null;}
function edTerrRayAll(x,y,onlyPi){
  const o=cam.pos,d=screenRay(x,y);let best=null,bd=Infinity;
  for(let pi=0;pi<SC.prims.length;pi++){if(onlyPi!=null&&pi!==onlyPi)continue;const r=SC.prims[pi];if(!r||r.kind!==2)continue;
    const pr=edPrOfPi(pi);if(!pr||!pr.d||!pr.d.heights)continue;const t=pr.d,bb=edTerrBB(t),tb=edRayBox(o,d,bb.mn,bb.mx);if(tb==null||tb>bd)continue;
    for(let j=0;j<t.H-1;j++)for(let i=0;i<t.W-1;i++){const tr=terrainTris(i,j);
      for(let g=0;g<2;g++){const A=tVert(t,...tr[g*3]),B=tVert(t,...tr[g*3+1]),C=tVert(t,...tr[g*3+2]),q=edRayTri(o,d,A,B,C);
        if(q!=null&&q<bd){bd=q;const k=j*t.W+i;best={pi:pi,t:t,i:i,j:j,g:g,hole:!!(g?t.hole2[k]:t.hole1[k])};}}}}
  if(best)best.point=vadd(o,vscale(d,bd));
  return best;}
// the cut-away triangles of one block (or of one of its cells), as outlines
function edTerrHoleLines(L,t,col,ci,cj){
  const i0=ci!=null?ci*8:0,i1=ci!=null?Math.min(t.W-1,ci*8+8):t.W-1,j0=cj!=null?cj*8:0,j1=cj!=null?Math.min(t.H-1,cj*8+8):t.H-1;
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){const k=j*t.W+i;for(let g=0;g<2;g++){if(!(g?t.hole2[k]:t.hole1[k]))continue;tTriEdges(L,t,{i:i,j:j,g:g},col);}}}
const edCellHoles=(t,ci,cj)=>{let n=0;for(let j=cj*8;j<Math.min(t.H-1,cj*8+8);j++)for(let i=ci*8;i<Math.min(t.W-1,ci*8+8);i++){const k=j*t.W+i;n+=(t.hole1[k]?1:0)+(t.hole2[k]?1:0);}return n;};
// cut / fill triangles: press on a triangle, drawn or cut away, and drag across more
function edTerrHolesDown(x,y){
  const H=edTerrRayAll(x,y);if(!H)return false;
  edTerrOutlinesOff();const group=edTerrGroup(H.pi);
  SEL.clear();SEL.add('p'+H.pi);lastHit=null;selectionChanged();
  const pr=edPrOfPi(H.pi),t=pr.d,cut=!H.hole,set=new Map();
  const add=tt=>set.set(tt.i+','+tt.j+','+tt.g,tt);add(H);
  const d={kind:'thole'};
  const prev=()=>{const L=[];edTerrHoleLines(L,t,[1,0.85,0.2,0.4]);edTerrYellow(L,t,H.pi,[...set.values()]);edShow(L,null);
    flash((cut?'cut ':'fill ')+set.size+' triangle'+(set.size===1?'':'s'));};
  d.move=(mx,my)=>{const h2=edTerrRayAll(mx,my,H.pi);if(h2&&h2.hole===H.hole){add(h2);prev();}};
  d.up=()=>{EDDRAG=null;edTerrOutlinesOff();edShow();const T=edTerrData(pr);
    for(const tt of set.values()){const v=T.V[tt.j*T.W+tt.i];v.g[tt.g]=v.g[tt.g].filter(s=>!/^(nodraw|invisible)$/i.test(s));if(cut)v.g[tt.g].push('nodraw');}
    edSetTerr(T,(cut?'Cut ':'Filled ')+set.size+' terrain triangle'+(set.size===1?'':'s'));edTerrReselect(group);};
  EDDRAG=d;prev();return true;}
// Fill holes in whole cells, one Undo step: every triangle of the cells drawn again. reshape:
// the vertices no drawn triangle touched (anywhere in the map) are given new heights, worked out
// together for all the cells (terrSolve) from the drawn ground round them, so neighbouring
// filled cells meet without seams; off, they keep the heights the map has for them.
function edTerrFillCellsJoint(cells,reshape,what){
  if(!cells.length)throw new Error('no terrain cell there');
  const V=terrVerts(null),key=(t,i,j)=>(t.org[0]+i*TER_STEP)+','+(t.org[1]+j*TER_STEP);
  const byPi=new Map();for(const c of cells){let L=byPi.get(c.pi);if(!L){L=[];byPi.set(c.pi,L);}L.push(c);}
  const unk=new Set();
  if(reshape)for(const c of cells){const t=edPrOfPi(c.pi).d;
    for(let j=c.cj*8;j<=Math.min(t.H-1,c.cj*8+8);j++)for(let i=c.ci*8;i<=Math.min(t.W-1,c.ci*8+8);i++){const k=key(t,i,j);if(!V.drawn.has(k))unk.add(k);}}
  let S=new Map();
  if(unk.size){const known=new Map();for(const k of V.drawn)known.set(k,V.Z.get(k));
    const z0=cells.reduce((s,c)=>s+edPrOfPi(c.pi).d.org[2],0)/cells.length;S=terrSolve(known,unk,z0);}
  // a neighbouring block whose edge holds a copy of a reshaped vertex takes it too, so the seam
  // stays closed (only along its edges: a block lying over the cells is left as it is)
  const onEdge=(t,i,j)=>i===0||j===0||i===t.W-1||j===t.H-1;
  if(S.size)SC.prims.forEach((p,pi)=>{if(p.kind!==2||byPi.has(pi))return;const t=edPrOfPi(pi).d;
    for(let j=0;j<t.H;j++)for(let i=0;i<t.W;i++)if(onEdge(t,i,j)&&S.has(key(t,i,j))){byPi.set(pi,[]);return;}});
  const ops=[];let tris=0,nc=0,moved=0;
  for(const[pi,L]of byPi){const pr=edPrOfPi(pi),T=edTerrData(pr);let m=0;
    if(!L.length)for(let j=0;j<T.H;j++)for(let i=0;i<T.W;i++){const z=onEdge(T,i,j)?S.get(key(T,i,j)):null;if(z!=null){const v=T.V[j*T.W+i],h=Math.round((z-T.org[2])*100)/100;if(h!==v.h){v.h=h;moved++;m=-1;}}}
    for(const c of L){let k=0;
      for(let j=c.cj*8;j<Math.min(T.H-1,c.cj*8+8);j++)for(let i=c.ci*8;i<Math.min(T.W-1,c.ci*8+8);i++){const v=T.V[j*T.W+i];
        for(let s=0;s<2;s++)if(edHole(v,s)){v.g[s]=v.g[s].filter(x=>!/^(nodraw|invisible)$/i.test(x));k++;}}
      for(let j=c.cj*8;j<=Math.min(T.H-1,c.cj*8+8);j++)for(let i=c.ci*8;i<=Math.min(T.W-1,c.ci*8+8);i++){const z=S.get(key(T,i,j));
        if(z!=null){const v=T.V[j*T.W+i],h=Math.round((z-T.org[2])*100)/100;if(h!==v.h){v.h=h;moved++;}}}
      if(k){nc++;m+=k;}}
    if(!m&&!moved)continue;if(m>0)tris+=m;edTerrCheck(T);
    ops.push({at:pr.ts,del:D.srcText.slice(pr.ts,pr.te),ins:edTerrText(T),sel:null});}
  if(!ops.length){flash('No holes in '+(cells.length===1?'that cell':'those cells'));return;}
  const keep=[...SEL];
  edDoMany(ops,what+': '+tris+' triangle'+(tris===1?'':'s')+' filled in '+nc+' cell'+(nc===1?'':'s')+(reshape&&moved?', '+moved+' vertices reshaped to meet the ground round them':''));
  SEL.clear();for(const k of keep){const n=+k.slice(1);if(k[0]==='p'&&SC.prims[n])SEL.add(k);}selectionChanged();lineDirty=true;requestDraw();}
// fill holes mode: click a cell to fill its holes, or drag across many (each cell whose middle
// is in the area)
function edTerrFillDown(x,y){
  edTerrOutlinesOff();
  const H=edTerrRayAll(x,y),h=H?null:edHit(x,y);
  const z=H?H.point[2]:h&&h.point?h.point[2]:(ED.lastZ!=null?ED.lastZ:0);
  const at=(px,py)=>rayPlane(px,py,[0,0,1],z);const a=at(x,y);if(!a&&!H)return false;
  const d={kind:'tfill',a:a,b:a,x0:x,y0:y,far:false,cells:[]};
  const pick=()=>{const mn=[Math.min(d.a[0],d.b[0]),Math.min(d.a[1],d.b[1])],mx=[Math.max(d.a[0],d.b[0]),Math.max(d.a[1],d.b[1])];
    return terrCells().filter(c=>{const t=c.pr.d,cx=c.x+256,cy=c.y+256;return cx>=mn[0]&&cx<=mx[0]&&cy>=mn[1]&&cy<=mx[1]&&edCellHoles(t,c.ci,c.cj);});};
  d.move=(mx,my)=>{if(Math.abs(mx-d.x0)+Math.abs(my-d.y0)>5)d.far=true;if(!d.far||!d.a)return;const b=at(mx,my);if(b)d.b=b;d.cells=pick();
    const L=[],r=C_HOT(),zz=z+1,q=[[d.a[0],d.a[1],zz],[d.b[0],d.a[1],zz],[d.b[0],d.b[1],zz],[d.a[0],d.b[1],zz]];for(let m=0;m<4;m++)segPush(L,q[m],q[(m+1)%4],r);
    for(const c of d.cells)edTerrHoleLines(L,c.pr.d,C_GOOD,c.ci,c.cj);
    edShow(L,null);flash(d.cells.length+' cell'+(d.cells.length===1?'':'s')+' with holes to fill');};
  d.up=()=>{EDDRAG=null;edShow();const reshape=ED.tfShape!==false;
    if(!d.far){if(!H)throw new Error('click a terrain cell (its holes too: the outlines show them), or drag across several');
      const pr=edPrOfPi(H.pi),ci=Math.min(Math.max(1,(pr.d.W-1)>>3)-1,H.i>>3),cj=Math.min(Math.max(1,(pr.d.H-1)>>3)-1,H.j>>3);
      edTerrFillCellsJoint([{pi:H.pi,ci:ci,cj:cj}],reshape,'Cell filled');return;}
    edTerrFillCellsJoint(d.cells.map(c=>({pi:c.pi,ci:c.ci,cj:c.cj})),reshape,'Cells filled');};
  EDDRAG=d;return true;}
// ---- the panel's patch and terrain parts ---------------------------------------------------
const edRow=s=>'<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px">'+s+'</div>';
const edSel=(id,opts,v)=>'<select id="'+id+'" style="padding:2px 4px;font-size:11px">'+opts.map(o=>'<option value="'+o[0]+'"'+(o[0]===v?' selected':'')+'>'+o[1]+'</option>').join('')+'</select>';
// the Texture tool's two drag modes (one at a time): the button stays green until pressed again
function edAdjBtns(){
  const b=(id,on,label,tip)=>'<button class="sm'+(on?' on':'')+'" id="'+id+'" title="'+esc(tip)+'">'+label+'</button>';
  return b('bTxRot',ED.txAdj==='rot','↻ Rotate','Turn the texture freely, by any angle: with this on, left-drag on a brush face and the texture turns about the middle of the face, following the mouse (the face buttons above turn it only 90 degrees). Click again to turn it off.')+
    b('bTxSlide',ED.txAdj==='slide','✥ Slide','Slide the texture freely, by any amount: with this on, left-drag on a brush face and the texture follows the mouse, a tenth of a unit at a time (the arrow buttons move it 8). Click again to turn it off.');
}
const edBtn=(id,label,tip)=>'<button class="sm" id="'+id+'"'+(tip?' title="'+tip+'"':'')+'>'+label+'</button>';
function edNewHtml(){
  return edLine('Patch',edSel('edPShape',[['flat','flat (floor)'],['wallx','wall along x'],['wally','wall along y'],['cyl','cylinder'],['sphere','sphere'],['dome','dome'],['archx','arch along x'],['archy','arch along y']],ED.pshape||'flat')+
      edXYZ('edPNs',ED.pns||[128,128,128],36)+edBtn('bEdPNew','Add','A patch of this shape and size (x y z) on the surface straight ahead, on the grid, with the texture above'),'A curved patch: its shape and its size along x, y and z')+
    edLine('Terrain',edCap('x')+edField('edTNx',ED.tn?ED.tn[0]:1,28)+edCap('y')+edField('edTNy',ED.tn?ED.tn[1]:1,28)+edCap('patches of 512')+
      edBtn('bEdTNew','Add','A flat terrain block this many 512-unit patches each way, on the 64-unit grid where you look, with the texture above'),'A terrain block: how many 512-unit patches along x and y');
}
function edPatchHtml(pr){
  const d=pr.d,[j,i]=edPatchPoint(edPatchData(pr)),o=(j*d.h+i)*5,P=d.pts;
  let h=edHead('<b>Patch '+ED.sel.bn+'</b> of '+esc(ED.sel.ei===0?'the world':entName(ED.sel.ei))+' - '+d.w+' x '+d.h+' control points, '+esc(d.tex));
  const fc=edPatchFacing(edPatchData(pr));h+='<div class="co">It faces '+(fc?'( '+fc.map(x=>fmt(Math.round(x*100)/100)).join(' ')+' ) at its middle (the game draws one side unless its shader has cull none)':'no way: its points are in a line')+'</div>';
  h+=edLine('Point',edCap('row')+edField('edPj',j,30)+edCap('column')+edField('edPi',i,30),'Which control point (or click near one in the view)');
  h+=edLine('Position',[0,1,2].map(k=>edCap('xyz'[k])+edField('edPv'+k,edN6(P[o+k]),56)).join(''),'The point\'s place');
  h+=edLine('Tex pos',edCap('s')+edField('edPs',edN6(P[o+3]),56)+edCap('t')+edField('edPt',edN6(P[o+4]),56)+edBtn('bEdPSet','Set point','Set the point\'s place and texture position to these'),'Where the texture is at this point (s across, t down; 1 = once across)');
  h+=edLine('Move by',edXYZ('edPMv',ED.mv||[GRID.on?gridSize():16,0,0])+edSel('edPApply',[['all','the patch'],['point','the point'],['row','its row'],['col','its column']],ED.papply||'all')+
    edBtn('bEdPMv','Move')+edBtn('bEdPCp','Copy','A copy of the whole patch, moved by x y z'),'How far to move the patch (or its point, row or column) along x, y and z');
  h+=edLine('',edBtn('bEdPTurn','Turn 90','Turn it 90 degrees round the middle of its points (anticlockwise seen from above)')+edBtn('bEdPFlip','Flip','Make it face the other way')+edBtn('bEdPDel','Delete'));
  h+=edLine('Texture',edSel('edPTm',[['keep','keep s t'],['natural','natural, scale'],['fit','fit once across']],ED.ptm||'natural')+edCap('scale')+edField('edPTs',ED.pts||0.5,36)+edBtn('bEdPTex','Set texture'),'The Texture box\'s texture on the patch, laid as chosen');
  return h;
}
function edTerrHtml(pr){
  const d=pr.d,T={W:d.W,H:d.H},[i,j]=edTerrVert(T),k=j*d.W+i,c=d.corners[0]||{sh:[0,0],rot:0,sc:[1,1]};
  const sq=[Math.min(i,d.W-2),Math.min(j,d.H-2)],ij=(pfx,a,b)=>edCap('i')+edField(pfx+a[0],a[1],30)+edCap('j')+edField(pfx+b[0],b[1],30);
  let h=edHead('<b>Terrain '+ED.sel.bn+'</b> - '+d.W+' x '+d.H+' vertices ('+(d.W-1)*64+' x '+(d.H-1)*64+' units) at '+esc(d.org.map(fmt).join(' ')));
  h+=edLine('Vertex',ij('edTv',['i',i],['j',j])+'<span class="co">( '+[d.org[0]+i*64,d.org[1]+j*64,d.org[2]+d.heights[k]].map(fmt).join(' ')+' ), height '+fmt(d.heights[k])+'</span>',
    'Which vertex: i along x, j along y, from the block\'s corner (or click the terrain)');
  h+=edLine('Heights',edCap('from')+ij('edTr',['0',i],['1',j])+edCap('to')+ij('edTr',['2',i],['3',j]),'The vertices from one corner to the other');
  h+=edLine('',edSel('edThM',[['set','set to'],['add','raise by']],ED.thm||'set')+edField('edThV',fmt(d.heights[k]),48)+edBtn('bEdTH','Apply')+edBtn('bEdTSm','Smooth','Each vertex the average of it and its four neighbours, once'));
  h+=edLine('Hill',edCap('raise')+edField('edThA',ED.tha!=null?ED.tha:32,44)+edCap('radius')+edField('edThR',ED.thr||256,44)+
    edSel('edThS',[['smooth','smooth'],['cone','cone'],['flat','flat']],ED.ths||'smooth')+edBtn('bEdTHill','Raise','Below 0 lowers'),'Raise (below 0: lower) the ground round the vertex, within the radius');
  h+=edLine('Squares',edCap('from')+ij('edTq',['0',sq[0]],['1',sq[1]])+edCap('to')+ij('edTq',['2',sq[0]],['3',sq[1]])+
    edBtn('bEdTHole','Cut hole','nodraw on both triangles of each square')+edBtn('bEdTFill','Fill'),'The 64-unit squares from one corner to the other');
  h+=edLine('Texture',edCap('scale')+edNumField('edTk0',c.sc[0],36)+edNumField('edTk1',c.sc[1],36)+edCap('rotate')+edNumField('edTrot',c.rot,34)+
    edCap('shift')+edNumField('edTs0',c.sh[0],36)+edNumField('edTs1',c.sh[1],36)+edBtn('bEdTTex','Set'),'The Texture box\'s texture on every patch of the block, with this scale, rotate and shift (the same order as Tiling above)');
  h+=edLine('Move by',edXYZ('edTMv',ED.tmv||[64,0,0])+edBtn('bEdTMv','Move','x and y in 64-unit steps')+edBtn('bEdTCp','Copy'),'How far to move the block (or a copy): x and y in 64-unit steps');
  h+=edLine('',edBtn('bEdTDel','Delete'));
  const sp=edTerrSpan({W:d.W,H:d.H,V:Array.from(d.heights,x=>({h:x}))});
  if(sp.n)h+='<div class="co" style="color:var(--warn)">'+sp.n+' of its patches span more than 510 in height (up to '+fmt(sp.worst)+'): a .bsp holds each patch\'s heights in 2-unit steps, 510 above its lowest point at most. The rest is drawn cut off, as it will compile: Join edges lowers it to fit.</div>';
  return h;
}
function edPTBind(on){
  const keep=()=>{const g=id=>$(id)&&$(id).value;ED.pshape=g('edPShape')||ED.pshape;try{ED.pns=edVec('edPNs');}catch(_e){}
    if($('edTNx'))ED.tn=[g('edTNx'),g('edTNy')];if($('edPApply'))ED.papply=g('edPApply');if($('edPTm')){ED.ptm=g('edPTm');ED.pts=g('edPTs');}
    if($('edThM')){ED.thm=g('edThM');ED.tha=g('edThA');ED.thr=g('edThR');ED.ths=g('edThS');}
    try{if($('edPMv'))ED.mv=edVec('edPMv');}catch(_e){}try{if($('edTMv'))ED.tmv=edVec('edTMv');}catch(_e){}};
  const op=fn=>()=>{keep();fn();};
  on('bEdPNew',op(edPatchOpNew));on('bEdTNew',op(edTerrOpNew));
  on('bEdPSet',op(edPatchOpPoint));on('bEdPMv',op(()=>edPatchOpMove(false)));on('bEdPCp',op(()=>edPatchOpMove(true)));
  on('bEdPTurn',op(edPatchOpTurn));on('bEdPFlip',op(edPatchOpFlip));on('bEdPDel',op(edPatchOpDelete));on('bEdPTex',op(edPatchOpTex));
  on('bEdTH',op(edTerrOpHeights));on('bEdTSm',op(edTerrOpSmooth));on('bEdTHill',op(edTerrOpHill));
  on('bEdTHole',op(()=>edTerrOpHoles(true)));on('bEdTFill',op(()=>edTerrOpHoles(false)));on('bEdTTex',op(edTerrOpTex));
  on('bEdTMv',op(()=>edTerrOpMove(false)));on('bEdTCp',op(()=>edTerrOpMove(true)));on('bEdTDel',op(edTerrOpDelete));
  // typing a point's or vertex's number shows that one
  const pick=(a,b,set)=>{for(const id of[a,b]){const el=$(id);if(el)el.addEventListener('change',()=>{const x=parseInt($(a).value,10),y=parseInt($(b).value,10);if(isFinite(x)&&isFinite(y)){set(x,y);lineDirty=true;requestDraw();edPanel();}});}};
  pick('edPj','edPi',(x,y)=>{ED.pp=[x,y];});pick('edTvi','edTvj',(x,y)=>{ED.tv=[x,y];});
}

// ---- the panel's brush part --------------------------------------------------------------
// a box for a number shown to 3 places: left as it is, it stands for the whole number (edNumOf),
// so Set doesn't cut a scale of 0.216518 to 0.217 when only the shift beside it was changed
function edNumField(id,x,w){return edField(id,fmt(x),w).replace('<input ','<input data-full="'+(+x)+'" data-as="'+fmt(x)+'" ');}
function edNumPut(el,x){el.value=el.dataset.as=fmt(x);el.dataset.full=String(x);}
function edNumOf(id,lo,hi){const e=$(id);return e.dataset.full&&e.value.trim()===e.dataset.as?+e.dataset.full:num(e.value,lo,hi);}
function edField(id,v,w,ph){return '<input type="text" id="'+id+'" value="'+esc(String(v))+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+' style="width:'+(w||52)+'px;padding:1px 3px;font:inherit;font-size:11px">';}
function edVecFields(pfx,v,w){return [0,1,2].map(k=>edField(pfx+k,fmt(v[k]),w)).join('');}
// Exact values' rows: a label column, then each box with its own small name (x y z, i j...),
// then the row's buttons (Enter in a box presses the row's first button)
const edCap=t=>'<span class="co" style="font-size:10px;margin-left:2px">'+t+'</span>';
const edLab=(t,tip)=>'<span style="flex:none;width:62px;padding-top:3px"'+(tip?' title="'+esc(tip)+'"':'')+'>'+t+'</span>';
function edLine(label,inner,tip){return'<div class="row" style="gap:3px;align-items:flex-start;margin-top:3px">'+edLab(label,tip)+
  '<span style="display:flex;flex-wrap:wrap;gap:3px;align-items:center;flex:1;min-width:0">'+inner+'</span></div>';}
function edXYZ(pfx,v,w){return [0,1,2].map(k=>edCap('xyz'[k])+edField(pfx+k,fmt(v[k]),w||44)).join('');}
function edHead(t){return'<div style="margin-top:8px;padding-top:4px;border-top:1px solid var(--line,#333)">'+t+'</div>';}
// the eyedropper's button: beside tool textures, or with the Terrain tool on the Region line
function edDropHtml(){return'<button class="sm'+(ED.drop?' on':'')+'" id="bEdDrop" title="Eyedropper (green while it picks): click this, then click any surface in the view; its texture goes into the Texture box. With the Texture tool it is held, with its tiling, to lay on each face clicked, and a Ctrl+click gives the whole brush its surface content and flags too (the panel shows them; Let go or Esc drops it). Esc or a second click here cancels the picking.">'+DROPICON+'</button>';}
function edPanel(){
  const el=$('edBr');if(!el||typeof MAP==='undefined'||!MAP)return;
  if(ED.txAdj!=='slide')ED.slideLock=null;     // Slide's lock goes with it
  try{ED._clsKey=edClsShown();}catch(_e){ED._clsKey='';}
  const pr=edPrim();let h=edToolHtml();
  const tex=edTexFollow(($('edTex')&&$('edTex').value)||'');
  // the Texture box: only the tools that use a texture show it (Draw brush: new brushes;
  // Texture: what it lays; Terrain: paint). It stays in the page (hidden) for the rest.
  const texOn=['draw','texture','terrain'].indexOf(ED.tool)>=0;
  h+='<div class="row" style="gap:4px;flex-wrap:wrap;align-items:center;margin-top:4px'+(texOn?'':';display:none')+'">Texture '+edField('edTex',tex,170,'Search for a texture')+'<button class="sm" id="bEdTex" title="Choose from the map\'s textures and the paks\': new brushes get it, and so does what is selected (with the Texture tool: the face selected, or the whole brush after a Ctrl+click), and the Texture tool holds it to lay with each click. One Undo.">Browse...</button>'+
     (ED.tool==='terrain'?'':'<span style="display:flex;gap:4px;align-items:center;flex:1 1 200px;min-width:0">'+
     edSel('edTexP',TEXPRESETS,'').replace('style="','style="flex:1;min-width:0;')+edDropHtml()+
     '<button class="sm" id="bEdApply" title="Put the texture in the Texture box on everything selected: the faces selected, else every face of each selected brush, patch and terrain block. One the eyedropper took gives whole brushes its surface content too. One Undo.">Apply</button></span>')+'</div>';
  h+=edHoldHtml();
  h+=edClsHtml();
  h+=edContHtml();
  h+=edSurfHtml();
  h+=edFacePickHtml();
  h+=edJoinHtml();
  h+=edTileHtml();
  h+=edSelSummary();
  h+=edAngHtml();
  h+=edEditRow();
  h+='<details id="edExact"'+(ED.exact?' open':'')+' style="margin-top:6px"><summary style="cursor:pointer" title="Every value typed in: sizes, corners, planes, control points, heights, texture shifts">Exact values</summary>';
  h+=edHead('<b>New</b> <span class="co">(on the surface straight ahead, with the Texture above)</span>');
  h+=edLine('Box',edXYZ('edNs',ED.ns||[64,64,64],40)+edBtn('bEdNewB','Add','A box this size (x y z) on the surface straight ahead, on the grid, with the texture above'),'A box: its size along x, y and z');
  h+=edNewHtml();
  const pp=pr?null:edPatch(),tp=pr?null:edTerr();
  if(pp)h+=edPatchHtml(pp);
  else if(tp)h+=edTerrHtml(tp);
  else if(pr){
    const faces=edFaces(pr),box=edBoxOf(faces);let bb=null;try{bb=edBounds(faces);}catch(_e){}
    h+=edHead('<b>Brush '+ED.sel.bn+'</b> of '+esc(ED.sel.ei===0?'the world':entName(ED.sel.ei))+' - '+faces.length+' faces'+(box?', a box':''));
    if(bb){h+=edLine('Min',edXYZ('edBmn',bb.mn),'The corner with the smallest x, y and z');
      h+=edLine('Max',edXYZ('edBmx',bb.mx)+'<button class="sm" id="bEdBox"'+(box?'':' disabled')+' title="'+(box?'Set the box\'s two corners to Min and Max':'Only a box can be sized by its corners: move its faces instead')+'">Set</button>','The corner with the largest x, y and z');}
    h+=edLine('Move by',edXYZ('edMv',ED.mv||[GRID.on?gridSize():16,0,0])+
       '<button class="sm" id="bEdMv" title="Move it by x y z">Move</button><button class="sm" id="bEdMvB" title="Move it back the other way">Back</button>'+
       '<button class="sm" id="bEdCp" title="A copy, moved by x y z">Copy</button>','How far to move it (or a copy) along x, y and z');
    h+=edLine('',
       '<label title="Keep each face\'s texture where it is on the wall as the brush moves"><input type="checkbox" id="edLock" '+(ED.lock===false?'':'checked')+'>texture lock</label>'+
       '<button class="sm" id="bEdDel" title="Delete this brush (Undo brings it back)">Delete</button>');
    h+=edLine('Clip at','<select id="edClAx" style="padding:2px 4px;font-size:11px"><option value="0">x =</option><option value="1">y =</option><option value="2" selected>z =</option><option value="pts">3 points</option></select>'+
       edField('edClV',bb?fmt((bb.mn[2]+bb.mx[2])/2):'0')+'<select id="edClKeep" style="padding:2px 4px;font-size:11px"><option value="below">keep below</option><option value="above">keep above</option></select>'+
       '<button class="sm" id="bEdCl" title="Cut the brush on this plane and keep one side; the new face gets the texture above">Clip</button>','Cut the brush on a flat plane (x, y or z at a value) or through three points')+
       '<div id="edClP" style="display:none">'+['a','b','c'].map((x,k)=>edLine('Point '+(k+1),edXYZ('edC'+x,[0,0,0]))).join('')+
       '<div class="co">the part behind the plane is kept (the points go clockwise seen from the side cut away, as in a .map)</div></div>';
    h+=edHead('Faces <span class="co">(click one in the view or here)</span>')+'<div style="max-height:150px;overflow:auto">';
    faces.forEach((f,k)=>{const pl=planeOf(f);h+='<div data-edf="'+k+'" class="'+(k===ED.face?'on ':'')+'it" style="cursor:pointer;padding:1px 4px'+(k===ED.face?';background:var(--onbg);color:var(--accent)':'')+'">'+k+'. ('+pl.slice(0,3).map(x=>fmt(x)).join(' ')+') at '+fmt(pl[3])+' - '+esc(f.tex)+'</div>';});
    h+='</div>';
    const f=faces[ED.face];
    if(f){h+=edHead('<b>Face '+ED.face+'</b> <span class="co">'+esc(f.tex)+'</span>')+
      edLine('Point 1',edXYZ('edFa',f.p.slice(0,3),52),'Three points on the face\'s plane, clockwise seen from outside the brush (as in a .map)')+
      edLine('Point 2',edXYZ('edFb',f.p.slice(3,6),52))+edLine('Point 3',edXYZ('edFc',f.p.slice(6,9),52))+
      (f.tm?'<div class="co">brush primitives texturing: its matrix is kept</div>':
      edLine('Shift',edCap('x')+edNumField('edFs0',f.sh[0],48)+edCap('y')+edNumField('edFs1',f.sh[1],48),'Where the texture starts, in texels across and up the face')+
      edLine('Rotate',edNumField('edFr',f.rot,48)+edCap('degrees'))+
      edLine('Scale',edCap('x')+edNumField('edFk0',f.sc[0],48)+edCap('y')+edNumField('edFk1',f.sc[1],48),'0.5 is the editor\'s default; 1 is twice as big; below 0 flips it'))+
      edLine('','<button class="sm" id="bEdF" title="Set the face\'s points and its texture\'s shift, rotate and scale to these">Set face</button>')+
      edLine('Push out',edField('edPush',GRID.on?gridSize():8,44)+'<button class="sm" id="bEdPush" title="Move the face along its normal (below 0: in)">Push</button>','Move the face this far out along its normal (below 0: in)')+
      edLine('','<button class="sm" id="bEdTall" title="The Texture box\'s texture on every face">Texture on all faces</button>');}
  }else h+='<div class="co" style="margin-top:4px">Select a brush, patch or terrain block to type its values here.</div>';
  h+='</details>';
  h+=edBeamHtml();
  h+=edNoOriginHtml();
  h+=edTurnHtml();
  h+=edSpecHtml();
  h+=edEntBtns();
  h+='<div class="co" id="edBrSt" style="margin-top:4px"></div>';
  el.innerHTML=h;
  edToolBind(el);
  const txp=$('edTexP');if(txp)txp.onchange=()=>{if(txp.value){const tv=txp.value;$('edTex').value=tv;flash('Texture: '+tv+(tv==='common/hint'?' - a hint brush: hint on the faces that should split the map, skip on the rest':''));txp.value='';edTexApplyRun(tv);}txp.value='';};
  const dx=$('edExact');if(dx)dx.ontoggle=()=>{ED.exact=dx.open;};
  edSpecBind(el);
  edBeamBind(el);
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=edRun(fn);};
  on('bEdNewB',()=>{ED.ns=edVec('edNs');edOpNew();});on('bEdBox',edOpBox);
  on('bEdMv',()=>{ED.mv=edVec('edMv');edOpMove(1);});on('bEdMvB',()=>{ED.mv=edVec('edMv');edOpMove(-1);});
  on('bEdCp',()=>{ED.mv=edVec('edMv');edOpCopy();});on('bEdDel',edOpDelete);on('bEdCl',edOpClip);
  on('bEdF',edOpFace);on('bEdPush',edOpPush);on('bEdTall',edOpTexAll);
  edPTBind(on);
  on('bEdSame',edSameFaces);on('bEdApply',()=>{const tx=($('edTex').value||'').trim();edTexApplyAll(tx,null,edSurfHeld(tx));});
  on('bEdTex',()=>edTexOpen('edTex'));on('bEdCls',edClsOpen);on('bEdJoin',()=>edJoin(+$('edJoinT').value));
  const jt=$('edJoinT');if(jt)jt.onchange=()=>{ED.joinPick={k:ED.joinKey,t:+jt.value};};on('bEdNewEnt',()=>edNewEnt());
  const sc=$('edCont');if(sc)sc.onchange=edRun(()=>edContApply(sc.value));
  const sm=$('edSurfMat');if(sm)sm.onchange=edRun(()=>{if(sm.value==='')return;edSurfMat(+sm.value);});
  for(const t of SURF_TICKS){const cb=$('edSurfB'+t[0]);if(!cb)continue;
    if(cb.dataset.ind)cb.indeterminate=true;
    // every face has it (some of their own): a click takes it off; else it goes on them all
    cb.onchange=edRun(()=>edSurfTick(t[0],cb.dataset.all!=='1'));}
  const sf=$('edFacePick');if(sf)sf.onchange=edRun(()=>{if(sf.value==='')return;
    selectCardFace(SC.prims.findIndex(p=>p.ent===ED.sel.ei&&p.bn===ED.sel.bn),+sf.value,false);
    if($('info').classList.contains('on'))showInfo(infoMode);});
  const ce=$('edCls');if(ce)ce.addEventListener('keydown',e=>{if(e.key!=='Enter')return;e.preventDefault();e.stopImmediatePropagation();edRun(()=>edClsApply(ce.value))();});
  const dp=$('bEdDrop');if(dp)dp.onclick=()=>edDrop(!ED.drop);
  on('bEdHoldX',()=>edHoldDrop());
  const hal=$('edHoldAl');if(hal)hal.onchange=()=>{ED.tileAlign=hal.checked;};
  const hsf=$('edHoldSf');if(hsf)hsf.onchange=()=>{ED.surfToo=hsf.checked;};
  const tbx=$('edTex');if(tbx)tbx.addEventListener('input',edDropBtn);
  const lk=$('edLock');if(lk)lk.onchange=()=>{ED.lock=lk.checked;};
  on('bEdDelQ',()=>{if(!edDeleteSel())flash('Select a brush, patch or terrain block first');});
  on('bEdDelE',()=>{if(!edDeleteSel())flash('Select a brush, patch or terrain block first');});
  on('bEdDel',()=>{if(!edDeleteSel())flash('Select a brush, patch or terrain block first');});
  on('bEdCopy',()=>{if(ED.carry){edCarryEnd();flash('Copy: taken away');return;}
    const c=edCopySet();if(!c.prims.length&&!c.ents.length){flash('Select brushes, patches or terrain blocks to copy');return;}
    if(c.pts){flash('Copy takes brushes or entities, not both: Shift+click to leave one kind out of the selection (Modify\'s Copy takes the entities)');return;}
    edCarryStart(c);});
  on('bEdUndo',()=>modUndoGo(-1));on('bEdRedo',()=>modUndoGo(1));
  try{edCopyBtn();}catch(_e){}
  on('bEdParm',()=>{const ei=edSpecEnt();if(ei<0)throw new Error('select a brush entity first');
    const i=MOD.ents.indexOf(modRowFor(ei));if(i<0)throw new Error('it has no Modify row');
    if(MOD.edit>=0)modEditClose(true);modEditOpen(i);});
  on('bEdOrg',()=>{const S=edNoOriginSel();if(!S||!S.fix.length)throw new Error('select a crate, barrel or script_object with no origin first');edGiveOrigin(S.fix);});
  on('bEdOrgSel',edSelectNoOrigin);
  on('bEdTurnIn',edTurnIn);on('bEdTurnOff',edTurnOff);
  on('bEdOrgAll',()=>edGiveOrigin(edNoOriginAll()));
  on('bEdTrim',()=>edTrim());on('bEdTile',edTileSet);
  on('bEdAng',edAngTurn);on('bEdYaw',()=>modTurn(90));on('bEdRotT',()=>edRotMode('rotate'));on('bEdAxesT',()=>edRotMode('axes'));
  el.querySelectorAll('input[id^="edTl"]').forEach(i=>i.addEventListener('change',()=>{try{ED.tileV=edTileRead();}catch(_e){}}));
  const cx=$('edClAx');if(cx)cx.onchange=()=>{$('edClP').style.display=cx.value==='pts'?'':'none';$('edClV').disabled=cx.value==='pts';};
  el.querySelectorAll('[data-edf]').forEach(d=>d.onclick=()=>{ED.faces=null;ED.face=+d.getAttribute('data-edf');if(ED.tool==='texture'){ED.faceOnly=true;edSelFaceShow();}edPanel();});
  // typing in the panel never moves the camera
  el.querySelectorAll('input,select').forEach(i=>i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){const b=i.closest('.row')&&i.closest('.row').querySelector('button:not(#edShape)');if(b&&!b.disabled)b.click();}}));
}

// =============================================================================
//  [08] THE PANEL
// =============================================================================
// What the page edits and where Save writes it, once the map has loaded (D is set by main).
function edNote(){
  const el=$('edNote');if(!el)return true;
  if(typeof D==='undefined'||!D||!MAP){el.textContent='Loading the map...';return false;}
  const kind=D.kind==='bsp'?'.bsp':'.map';
  try{edPanel();}catch(err){console.error(err);}
  const li=t=>'<li style="margin:2px 0">'+t+'</li>';
  el.innerHTML='<div>Editing <b>'+esc((D.name||'map')+kind)+'</b></div>'+
    '<ul style="margin:4px 0 0;padding-left:16px;line-height:1.35">'+
    li('<b style="color:var(--accent)">Compile...:</b> a .bsp of what you see, changes included; the .map it is built from is kept beside it')+
    li('Baked light comes back once it is compiled')+
    li('<b style="color:var(--accent)">Save as .map:</b> keeps your work to carry on later'+(D.kind==='bsp'?' (<b style="color:var(--accent)">Save as .bsp:</b> entity changes only)':''))+
    li('Nothing is written over this map without asking')+
    li('Doors, triggers and other brush entities change, move and delete as a whole (their origin: the middle of their brushes, or their origin brush)')+
    '</ul>';
  return true;
}
// Compile...: the launcher builds a .bsp from what the page shows. A .bsp's map, or any map
// with changes, goes as its text (the decompiled .map with every edit in it); the launcher
// asks where the .bsp goes and writes that text beside it as the .map it compiles.
// One at a time: the button greys out from the click until the launcher's Compile window has
// closed again (edCompileIdle), so clicking it several times opens the window once.
let ED_CMP_ASK=false;
function edCompileAsk(){
  edTxFlush();edRemakeFlush();
  if(ED_CMP_ASK){flash('Compile: the Compile window is already open in the launcher');return;}
  if(MOD.edit>=0)modEditClose(true);
  if(MOD.trim)modTrim(false);
  const u=modUnsaved(),n=u?(u.nw||0)+(u.ch||0)+(u.br||0):0,changed=!!u||!edSavedNow();
  const req={unsaved:n,changed:changed,edN:ED.n,modKey:modSaveKey(),isBsp:D.kind==='bsp',name:D.name||'',src:D.srcFile||'',
    // always the text: "saved" can mean saved into a .map Compile wrote elsewhere, and the
    // launcher compares it with the file it would compile from
    mapText:modMapText()};
  if(post('mohaa-edit-compile\n'+JSON.stringify(req))){ED_CMP_ASK=true;ED.compileAt=edMark();edCmpBtn();flash('Compile: choose how and where in the launcher');}
  else flash('Compiling is done by the Map Viewer window (Edit map)');
}
// the launcher's Compile window closed (cancelled, or the compile started): the button works again
function edCompileIdle(){ED_CMP_ASK=false;edCmpBtn();}
// greyed out while the Compile window is open; its label stays "Compile..." so it keeps its
// place on the line with New map and Recompute vis (the tooltip says why it is grey)
function edCmpBtn(){const b=$('bEdCmp');if(!b||!inHost())return;
  if(b.dataset.t0==null)b.dataset.t0=b.title;
  b.disabled=ED_CMP_ASK;b.textContent='Compile...';
  b.title=ED_CMP_ASK?'The Compile window is open: compile or close it there first':b.dataset.t0;}
// a compile wrote the page's text as the .map beside the .bsp: the changes it held are saved
function edCompiledSaved(n,key,path){
  const at=ED.compileAt;ED.compileAt=null;
  if(at&&at.length===n&&n===ED.n&&at.every((o,k)=>o===ED.all[k])){edMarkSaved(at);try{edNewSync();}catch(_e){}}
  if(key===modSaveKey())MOD.savedKey=key;
  try{modBackupNow();}catch(_e){}
  const m='Compiled: the changes are in '+String(path||'the .map beside the .bsp');flash(m);
  try{$('modStat').textContent=m;}catch(_e){}
}
window.edCompileAsk=edCompileAsk;window.edCompileIdle=edCompileIdle;window.edCompiledSaved=edCompiledSaved;
// Recompute vis: the map as it is shown goes to the launcher, which compiles bsp + vis and
// answers with MOHAA_VIS (the new r_showtris data) or MOHAA_VIS_FAIL
function edVisAsk(){
  edTxFlush();
  if(MOD.edit>=0)modEditClose(true);
  if(MOD.trim)modTrim(false);
  const req={tag:visAsked(),isBsp:D.kind==='bsp',src:D.srcFile||'',mapText:modMapText()};
  if(!post('mohaa-edit-vis\n'+JSON.stringify(req))){flash('Recomputing vis is done by the Map Viewer window (Edit map)');return;}
  const b=$('bEdVis');if(b){b.disabled=true;b.textContent='Computing vis...';}
  flash('Recompute vis: compiling bsp + vis of the map as it is (Esc stops it)');
}
// ---- Light seams ($world's window) --------------------------------------------------------
// Where two brushes with one texture meet in a flat wall and the baked light jumps from one to
// the other. The launcher finds them on a compiled copy of the map as it is now, and tries the
// cuts that take them away on more copies (mohaa_light_seams.py); its answer comes to
// MOHAA_SEAMS. The cuts are made here, all as one change, so one Undo takes them back.
const LS={tag:'',fix:false,at:[],key:'',rows:null,say:''};
let _lsN=0;
// the map is still as it was when the launcher was asked (or its cuts were made)
const lsSame=()=>LS.at.length===ED.n&&LS.at.every((o,k)=>o===ED.all[k])&&LS.key===modSaveKey();
// the world's brushes in the order they are written, as the launcher counts them: their numbers here
function lsWorld(){const L=[];(MAP.ents[0].prims||[]).forEach((pr,bn)=>{if(pr&&pr.kind===0&&pr.d)L.push(bn);});return L;}
function lsAsk(fix){
  if(LS.tag)return;
  if(fix&&!EON()){flash('Fix all cuts brushes: turn on Edit map first');return;}
  if(!fix&&LS.rows&&lsSame()){lsSelect();return;}
  edTxFlush();edRemakeFlush();
  if(MOD.edit>=0)modEditClose(true);
  if(MOD.trim)modTrim(false);
  const tag=String(D.srcFile||D.name||'map')+'#s'+Date.now()+'.'+(++_lsN);
  // a .bsp nothing was changed in is looked at with its own light; anything else is compiled first
  const own=D.kind==='bsp'&&!ED.n&&!modSets().length&&!modNewEnts().length;
  if(!post('mohaa-edit-seams\n'+JSON.stringify({tag:tag,fix:fix,own:own,src:D.srcFile||'',mapText:modMapText()}))){
    flash('Light seams are worked out by the Map Viewer window, which runs the compiler');return;}
  LS.tag=tag;LS.fix=fix;LS.rows=null;LS.at=edMark();LS.key=modSaveKey();window.LSBUSY=true;
  LS.say=fix?'Compiling a copy of the map to find the light seams, then trying cuts on more copies. A big map takes a few minutes (Esc stops it).'
    :own?'Looking at the light of this .bsp...':'Compiling a copy of the map (bsp + light) to look at its light. Esc stops it.';
  lsDraw();flash('Light seams: '+(fix?'working out the cuts':'looking')+' (Esc stops it)');}
window.MOHAA_SEAMS_AT=function(turn,left){if(!LS.tag||!LS.fix)return;
  LS.say='Round '+turn+': '+left+' light seam'+(left===1?'':'s')+' left. Trying cuts on copies of the map (Esc stops it).';lsDraw();};
window.MOHAA_SEAMS=function(r){
  if(!LS.tag||!r||r.tag!==LS.tag)return;
  LS.tag='';window.LSBUSY=false;
  try{
    if(!r.ok)throw new Error(r.why||'it didn\'t work');
    if(!lsSame())throw new Error('the map was changed meanwhile, so press it again');
    const W=lsWorld(),n=r.seams.length,s=n===1?'':'s';
    if(W.length!==r.brushes)throw new Error('the brushes couldn\'t be matched to the page\'s');
    if(LS.fix)lsKeepCard(()=>lsCut(W,r));
    LS.rows=r.seams;LS.at=edMark();LS.key=modSaveKey();
    if(!LS.fix)LS.say=n?n+' light seam'+s+' found, the strongest first.':'No light seams: the light runs on wherever two brushes with one texture meet.';
    lsDraw();
    if(!LS.fix)lsSelect();
  }catch(err){LS.rows=null;LS.say='Light seams: '+(err&&err.message||err)+'.';lsDraw();flash(LS.say);}};
// the cuts the launcher found to help: each brush's text replaced by its pieces'
function lsCut(W,r){
  const E=MAP.ents[0].prims,was=r.before,left=r.seams.length,k=r.cuts.length;
  const ops=r.cuts.map(c=>{const pr=E[W[c.i]],old=D.srcText.slice(pr.ts,pr.te);
    if(old.replace(/\r/g,'')!==String(c.old).replace(/\r/g,''))throw new Error('a brush isn\'t what the launcher was sent');
    return{at:pr.ts,del:old,ins:String(c.new).replace(/\r/g,''),sel:null};});
  LS.say=!was?'No light seams, so nothing to fix.':!k?'None of the cuts tried helps with the '+was+' light seam'+(was===1?'':'s')+' here, so nothing was cut.':
    was+' light seam'+(was===1?'':'s')+' found, '+left+' left: '+k+' brush'+(k===1?'':'es')+' cut into '+(r.pieces-r.brushes+k)+' pieces (Undo takes it all back). Compile with light to see it.';
  if(ops.length){edDoMany(ops,'Light seams: '+LS.say);edSelectOpBrushes(ops);}else flash('Light seams: '+LS.say);}
// $world's window stays open, where it was, over something that changes the selection
function lsKeepCard(fn){
  const on=infoMode==='world'&&$('info').classList.contains('on'),top=$('infoBody').scrollTop;
  try{fn();}finally{if(on){showInfo('world');$('infoBody').scrollTop=top;}}}
// the brushes on both sides of the seams given (all of them, or one), selected
function lsSelect(one){
  const W=lsWorld(),pi=new Map();SC.prims.forEach((p,i)=>{if(p.ent===0)pi.set(p.bn,i);});
  const L=one?[one]:LS.rows||[],S=new Set();
  for(const q of L)for(const i of[q.a,q.b])if(pi.has(W[i]))S.add('p'+pi.get(W[i]));
  if(!S.size){flash('Light seams: '+LS.say);return;}
  lsKeepCard(()=>{SEL.clear();for(const k of S)SEL.add(k);lastHit=null;selectionChanged();lineDirty=true;requestDraw();});
  flash(one?'Light '+one.pair.join(' | ')+' at '+fvec(one.at):L.length+' light seam'+(L.length===1?'':'s')+': '+S.size+' brush'+(S.size===1?'':'es')+' selected');}
const LS_SHOWN=60;
function lsHtml(){
  const off=LS.tag||!inHost()?' disabled':'',old=LS.rows&&!lsSame(),no=inHost()?'':'\n\nNeeds the Map Viewer window, which runs the compiler';
  let h='<h4>Light seams<span class="sp"></span><button class="sm" id="lsSel"'+off+' title="'+esc('Find every place where two brushes with the same texture meet in one flat wall and the baked light jumps between them, and select those brushes. A copy of the map as it is now is compiled to look at (a .bsp without changes is looked at as it is). Nothing is saved'+no)+'">Select all</button> '+
    '<button class="sm" id="lsFix"'+off+' title="'+esc('Cut the brushes at every light seam so the light runs on, with caulk inside the cuts. Different cuts are tried on copies of the map, each compiled and measured, and only those that help are made. Textures stay as they are. One Undo takes it all back. Needs Edit map'+no)+'">Fix all</button></h4>';
  h+='<div class="note">'+esc(old?'The map has changed since the last look: Select all looks again.':LS.say||
    'Two brushes can meet in one flat wall and still show different light, because the compiler works the light out at points 32 units apart on each by itself.')+'</div>';
  if(LS.rows&&!old&&LS.rows.length){const W=lsWorld();
    h+='<div class="note" style="max-height:150px;overflow:auto">'+LS.rows.slice(0,LS_SHOWN).map((q,i)=>'<div><a class="ek" data-ls="'+i+'" title="Select the two brushes and look at the seam">'+
      q.pair[0]+' | '+q.pair[1]+'</a> brush '+W[q.a]+(q.a===q.b?'':' and '+W[q.b])+' at '+esc(fvec(q.at))+'</div>').join('')+
      (LS.rows.length>LS_SHOWN?'<div>and '+(LS.rows.length-LS_SHOWN)+' weaker ones</div>':'')+'</div><div class="note">The numbers are the light (0 to 255) on either side of the seam.</div>';}
  return h;}
function lsDraw(){
  const d=$('cardLs');if(!d)return;
  d.innerHTML=lsHtml();
  $('lsSel').onclick=()=>lsAsk(false);$('lsFix').onclick=()=>lsAsk(true);
  for(const a of d.querySelectorAll('[data-ls]'))a.onclick=()=>{const q=LS.rows&&LS.rows[+a.getAttribute('data-ls')];if(!q||!lsSame()){lsDraw();return;}
    lsSelect(q);
    // straight at a wall; at a floor or a ceiling a little from the side the camera is facing from
    const f=camAxes().f,s=Math.abs(q.n[2])>.9?70/(Math.hypot(f[0],f[1])||1):0;
    flyLook(q.at,LS_LOOK,[q.at[0]+q.n[0]*200-f[0]*s,q.at[1]+q.n[1]*200-f[1]*s,q.at[2]+q.n[2]*200]);};}
const LS_LOOK=112;             // how far from it a seam is looked at
const _infoWorld=infoWorld;
infoWorld=function(){
  _infoWorld.apply(this,arguments);
  const k=$('cardWorldDyn');if(!k||infoMode!=='world')return;
  const d=document.createElement('div');d.id='cardLs';k.parentNode.insertBefore(d,k);lsDraw();};
// Shift+Esc: stop a compile that is running (the launcher asks first, and says when none is).
// Esc alone does it too, through escape() (escJobs), once the transient tools have let go of it.
window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return;
  if(post('mohaa-edit-compile-stop')){e.preventDefault();e.stopPropagation();}},true);
function edSection(){
  const side=$('side');if(!side||$('edSect'))return;
  const s=document.createElement('div');s.className='sect';s.id='edSect';
  const host=inHost();
  s.innerHTML='<h2>Editor</h2>'+
    '<div class="row" style="gap:4px;flex-wrap:wrap">'+
    '<button class="sm" id="bEdNew"'+(host?'':' disabled')+' title="'+
    (host?'Start a new map: a sealed 512 x 512 x 256 room with a player start and a light, saved as a .map where you choose, then opened here (Ctrl+N in the launcher)'
         :'New map needs the Map Viewer window (Edit map), which writes the file and opens it')+'">New map...</button>'+
    '<button class="sm" id="bEdVis"'+(host?'':' disabled')+' title="'+
    (host?'Work out r_showtris again after hint, vis or vis_leafgroup brushes (or any walls) were added or removed. Compiles bsp + full vis of the map as you see it, with the Compile window\'s switches; nothing is saved or written beside the map. It can take a while on a big map (Esc stops it)'
         :'Recomputing vis is done by the Map Viewer window (Edit map), which runs the compiler')+'">Recompute vis</button>'+
    '<button class="sm" id="bEdCmp"'+(host?'':' disabled')+' title="'+
    (host?'Build a .bsp from the map as you see it, changes included: bsp + vis + light, saved where you choose (F9 in the launcher). Esc stops a compile that is running (it asks first), putting back the .map it wrote'
         :'Compiling is done by the Map Viewer window (Edit map), which runs the compiler')+'">Compile...</button>'+
    '</div><div class="co" id="edNoScr" style="margin-top:6px"></div><div class="co" id="edNote" style="margin-top:6px"></div><div class="co" id="edNote2" style="margin-top:4px;color:var(--warn)"></div>'+
    '<h2 style="margin-top:8px">Brushes, patches and terrain</h2><div id="edBr" style="font-size:11px"></div>';
  const mod=$('modSect');if(mod)MODHOME={p:mod.parentNode,n:mod.nextSibling};   // where it goes back to
  // under Selection and Simulate, so those two stay where they always are at the top of the
  // panel (above the Editor and Modify, a long Modify list would push them out of sight)
  const first=side.querySelector('.sect'),after=($('simSect')&&$('simSect').parentNode===side)?$('simSect'):first;
  side.insertBefore(s,after?after.nextSibling:side.firstChild);
  $('bEdNew').onclick=edNew;$('bEdVis').onclick=edVisAsk;
  $('bEdCmp').onclick=edCompileAsk;
  if(!edNote()){const t=setInterval(()=>{if(edNote())clearInterval(t);},250);}
  edMode(EON());
  // once main() has put the camera at its start, tell the launcher the page is ready
  const r=setInterval(()=>{const L=$('loading');
    if(typeof D!=='undefined'&&D&&MAP&&L&&L.style.display==='none'){clearInterval(r);post('mohaa-edit-ready\n'+JSON.stringify({map:D.name||''}));
      // a map with a script has the "level script" link at the top; one without can start it here
      if(!D.scr&&host)$('edNoScr').innerHTML='<a class="scrlink" id="edScrNew" title="Write a level script (.scr) beside the map file">level script: none yet, start one</a>';}},250);
}

// the mode, on or off in place: the Editor section shown with Modify moved up under it, or
// hidden with Modify back where the Map Viewer has it; off clears the editor's own selection
// and its marks (the leak trail stays)
let MODHOME=null,TITLE0=null;
// Edit map turned off: a brush entity's brushes picked one by one become the entity again,
// as a click selects it with the editor off (its SELECTION card, Open door...)
function edSelWhole(){
  if(typeof MAP==='undefined'||!MAP||!SEL.size)return;
  const out=new Set();let ch=false;
  for(const k of SEL){
    if(k[0]==='p'){const r=SC.prims[+k.slice(1)];if(r&&r.ent>0&&!isWorldlike(r.ent)){out.add('e'+r.ent);ch=true;continue;}}
    out.add(k);}
  if(!ch)return;
  SEL.clear();for(const k of out)SEL.add(k);
  if(lastHit&&lastHit.prim>=0&&SC.prims[lastHit.prim]&&!out.has('p'+lastHit.prim)&&!out.has('e'+lastHit.ent))lastHit=null;
  selectionChanged();}
function edMode(on){
  edTxFlush();                                   // texture clicks still waiting are made first
  const s=$('edSect'),mod=$('modSect');
  if(s)s.style.display=on?'':'none';
  if(mod&&s){if(on)s.parentNode.insertBefore(mod,s.nextSibling);
    else if(MODHOME&&MODHOME.p)MODHOME.p.insertBefore(mod,MODHOME.n&&MODHOME.n.parentNode===MODHOME.p?MODHOME.n:null);}
  if(TITLE0==null)TITLE0=document.title.replace(/^Map Editor - /,'');
  document.title=on?'Map Editor - '+TITLE0:TITLE0;
  try{edClipSync();}catch(_e){}
  if(on){
    // the brush that was selected when Edit map went off (the selection became its whole entity):
    // selected again, as it was, if nothing else was picked in between
    try{const w=ED.wasPrims;ED.wasPrims=null;
      if(w&&w.length&&typeof MAP!=='undefined'&&MAP){
        const ents=new Set(w.map(pi=>'e'+SC.prims[pi].ent));
        if(SEL.size===ents.size&&[...SEL].every(k=>ents.has(k))){
          SEL.clear();for(const pi of w)SEL.add('p'+pi);lastHit={face:-1,prim:w[0],ent:SC.prims[w[0]].ent,point:null};selectionChanged();}}}catch(err){console.error(err);}
    try{edPickSync();}catch(err){console.error(err);}}
  else{
    try{if(typeof MAP!=='undefined'&&MAP)ED.wasPrims=[...SEL].filter(k=>k[0]==='p').map(k=>+k.slice(1)).filter(pi=>SC.prims[pi]&&SC.prims[pi].ent>0&&!isWorldlike(SC.prims[pi].ent));}catch(_e){ED.wasPrims=null;}
    ED.sel=null;ED.face=-1;ED.pp=null;ED.tv=null;try{edSelWhole();}catch(err){console.error(err);}}
  try{if(typeof MAP!=='undefined'&&MAP){edPanel();lineDirty=true;requestDraw();}}catch(err){console.error(err);}
  // the tool's cursor with Edit map on, the ordinary arrow with it off
  try{if(typeof glcv!=='undefined'&&glcv)glcv.style.cursor=edCursor();}catch(_e){}
  // Modify takes more with the editor on (brush entities, a .bsp's static props): the
  // selection's rows and the note on what can't be taken, made again for the new mode
  try{if(typeof MAP!=='undefined'&&MAP)modSyncSel();}catch(err){console.error(err);}
  try{const sd=$('side');if(sd)sd.scrollTop=0;}catch(_e){}      // the panel from its top: the Editor section comes and goes
}
window.__EDITHOOKS__&&window.__EDITHOOKS__.push(edMode);

// what the editor holds, for the test harness and the console (read it; change it through the panel)
window.MOHAA_EDITOR_API={rsFlushFaces:rsFlushFaces,rsNear:rsNear,rsFaces:rsFaces,edMirrorFaces:edMirrorFaces,edTexHover:edTexHover,get txKey(){return _edTxKey;},edRotApply:edRotApply,edRotCenter:edRotCenter,edRotMode:edRotMode,edRingHit:edRingHit,edRotG:edRotG,edDrawShape:edDrawShape,get rot(){return EDROT;},edPatchTrimText:edPatchTrimText,edPatchAxes:edPatchAxes,edTrimBoxes:edTrimBoxes,edDrawTrim:edDrawTrim,edTrim:edTrim,edTrimKey:edTrimKey,edDeleteSel:edDeleteSel,edTileSet:edTileSet,edTileAt:edTileAt,edSelTile:edSelTile,edSetFaces:edSetFaces,edSelWhole:edSelWhole,edJoin:edJoin,edJoinHtml:edJoinHtml,edRzOutlines:edRzOutlines,get rzKey(){return _edRzKey;},get drag(){return EDDRAG;},ED:ED,edMoveDown:edMoveDown,edMoveSelDown:edMoveSelDown,edPrimOfHit:edPrimOfHit,edResizeHover:edResizeHover,edKeyOfPrim:edKeyOfPrim,edClsApply:edClsApply,edClsShown:edClsShown,edClsTargets:edClsTargets,edClsAll:edClsAll,edCopySet:edCopySet,edCarryStart:edCarryStart,edCarryPlace:edCarryPlace,edCarryEnd:edCarryEnd,edSelTex:edSelTex,edTexApplySel:edTexApplySel,edTexChoose:edTexChoose,edDrop:edDrop,edTexAt:edTexAt,edDropTake:edDropTake,edPaintDown:edPaintDown,edFaces:edFaces,edFaceLine:edFaceLine,edBounds:edBounds,edCheck:edCheck,edPanel:edPanel,brRow:brRow,edPatchData:edPatchData,edTerrData:edTerrData,edTerrSpan:edTerrSpan,edMarks:edMarks,edPatchFacing:edPatchFacing,edTerrFitSel:edTerrFitSel,edRegionSet:edRegionSet,edSetTerr:edSetTerr,terrHeightsMap:terrHeightsMap,
  edAddBrush:edAddBrush,edBoxFaces:edBoxFaces,edNew:()=>EDNEW,edNewLines:edNewLines,edNewSync:edNewSync,
  edPrim:edPrim,edMulti:edMulti,edFacesPicked:edFacesPicked,edFaceTex:edFaceTex,edContApply:edContApply,edClsApply:edClsApply,edClsAll:edClsAll,edJoin:edJoin,edClipSnap:edClipSnap,edClipHalves:edClipHalves,get clipHov(){return _edClipHov;},
  cspecValHelp:cspecValHelp,edNoOriginEvery:edNoOriginEvery,edOriginSet:edOriginSet,edSelectNoOrigin:edSelectNoOrigin};

try{edSection();}catch(err){console.error(err);}
})();
