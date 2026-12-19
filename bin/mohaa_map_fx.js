// ==============================================================================
//  mohaa_map_fx.js  --  emitters (client effects) in the Map Viewer's page
//
//  A model the map places can carry client effects in its .tik: emitters that run from the
//  moment it exists (waterfalls, sparks, electrical fire), one-shots that fire when it spawns,
//  and animation frame commands that start or stop them (a "start" animation, for one).
//  mohaa_map_fx.py bakes them into each model's packet (M.fx: em, spr, init, an, dd, cn); this
//  file runs them where the map places the model.
//
//  The spawning, motion and fading is the Model Viewer's own (spawnParticle, stepParts and
//  fireAnimAt in mohaa_view.py's page), which follow the engine's cg_tempmodels.cpp,
//  cg_commands.cpp and cg_volumetricsmoke.cpp. There each page runs one effect on globals;
//  here each placed model has its own state (`s`: its emitters' accumulators, particles and
//  clock) so many run at once. Particles are kept in the Model Viewer's render space
//  (x, y up, z) relative to the model's origin and put into the map's space when drawn.
//
//  What runs and when:
//   - models near the camera run their emitters, as in the game (the rest are asleep);
//   - Simulate (Selection) on one model plays an animation of it: start, stop, ...;
//   - Show > Simple models turns every emitter off and draws the models as they were;
//   - an exploder's $exploderfire is quiet until it goes off: global/exploder.scr swaps its
//     model for fx/dummy.tik as the level starts, so in game its emitters don't exist yet.
//     When it goes off (Run exploder) its model plays its "start" animation, unless Emitters
//     off (Selection) is on; Simulate's Play plays it the same way, for 3 seconds.
//  Known limits: debris meshes (.tik particles) are drawn as flat cards, volumetric smoke
//  without its moving grain, alpha-tested sprites without their erosion, tags as the model's
//  origin, and no fog or baked light on particles.
//
//  MAP OF THIS SCRIPT  (search for the [NN] tag to jump)
//
//   [01]  SMALL HELPERS                shared by the rest
//   [02]  PLACEMENT                    local effect space to the map
//   [03]  INSTANCES                    one placed model's effects
//   [04]  FRAME COMMANDS               animation frame commands
//   [05]  SPAWNING                     new particles
//   [06]  STEPPING                     moving and ageing particles
//   [07]  WHICH MODELS RUN             choosing the models near the camera
//   [08]  FRAME LOOP                   one tick
//   [09]  DRAWING                      particles on screen
//   [10]  SHADER SPRITES               flame layers and camera-facing shader surfaces
//   [11]  PAGE HOOKS                   how the page calls in
//   [12]  SIMULATE ANIMATIONS          the selected model's animations
//   [13]  EMITTERS OFF AND EXPLODERS   the Selection button and exploder fire
//   [14]  FUNC BEAM                    beams from origin to endpoint
// ==============================================================================
(function(){
'use strict';
const EMX={
  last:0,inst:new Map(),at:0,cands:[],gem:new Set(),off:false,tex:new Map(),prog:null,vao:null,buf:null,
  sel:null,sim:{open:false,el:null,back:null,body:null,search:null,rows:[],hot:-1,pick:new Map(),loop:false,spd:20},
  range:4000,maxInst:32,maxParts:6000,drawn:0
};
window.EMX=EMX;
const SPR_K=1.1, VSS_UNIT=32;
const LS_LOOP='mohaaMapViewerFxLoop';
try{EMX.sim.loop=localStorage.getItem(LS_LOOP)==='on';}catch(_e){}

// =============================================================================
//  [01] SMALL HELPERS
// =============================================================================
function rc(c){if(!c)return 0;const v=c[1];
  return c[0]==='crandom'?(Math.random()*2-1)*v:c[0]==='random'?Math.random()*v:c[0]==='range'?c[1]+Math.random()*c[2]:v;}
function hasFlag(e,f){return !!(e.flags&&e.flags.indexOf(f)>=0);}
function isVol(e){return !!(e.volumetric||hasFlag(e,'volumetric'));}
const VSS_NAMES=['default','gun','bulletimpact','bulletdirtimpact','heavy','steam','mist','smokegrenade','grenade','fire','greasefire','debris'];
function vssTypeIdx(m){const n=(m||'').toLowerCase().replace(/"/g,'');const k=VSS_NAMES.indexOf(n);return k<0?0:k;}
const VSS_IN={0:100,1:100,2:100,3:150,4:200,5:50,6:600,7:800,8:600,9:1500,10:1500,11:50};
function vssGrow(t,r){
  switch(t){case 2:return 0.7;case 3:return 0.7;case 5:return 5.0;case 6:return 0.8;
    case 7:case 8:return (r>=24?0.4:1.6);case 9:case 10:return (r>=16?0.4:0.8);case 11:return 0.8;default:return 1.2;}}
function vssDecay(t,d){
  switch(t){case 1:return 0.07;case 2:return 0.075;case 3:return (d>0.6?0.05:0.4);case 4:return 0.008;case 5:return 0.75;
    case 6:return 0.016;case 7:return 0.005;case 8:return (d>0.7?0.025:0.38);case 11:return 0.125;default:return (d>0.4?0.01:0.0075);}}
const SWARM_TICK_HZ=125, SWARM_MAX_TICKS=16, SWARM_PHYS_HZ=10;
const VSS_LIVE_CAP=60, VOLMAX=200, PMAX=400;

// =============================================================================
//  [02] PLACEMENT
// =============================================================================
// the placement: local effect space -> the map
// The effect's forward is up unless the map gives the entity angles: a .tik's own `angles
// "270 0 0"` (what effect models carry) makes forward up, so those angles are the identity.
function placeR(kvl){
  const hasA=kvl&&(kvl.angles!=null||kvl.angle!=null);
  if(!hasA)return null;
  const A=anglesAxis(entAngles(kvl)),B=anglesAxis([270,0,0]);
  // world = Axis(A) * Axis(270 0 0)^T: columns of each are forward, left, up
  const R=[0,0,0,0,0,0,0,0,0];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){let v=0;for(let k=0;k<3;k++)v+=A[k][i]*B[k][j];R[i*3+j]=v;}
  if(Math.abs(R[0]-1)<1e-9&&Math.abs(R[4]-1)<1e-9&&Math.abs(R[8]-1)<1e-9)return null;
  return R;
}
function rotV(R,x,y,z){if(!R)return[x,y,z];
  return[R[0]*x+R[1]*y+R[2]*z,R[3]*x+R[4]*y+R[5]*z,R[6]*x+R[7]*y+R[8]*z];}

// =============================================================================
//  [03] INSTANCES
// =============================================================================
// an instance: one placed model's effects
// An emitter is on from the moment its model exists unless it says startoff
// (emitterthing_t::GetEmitTime, cg_commands.h).
function defaultActive(e){return !hasFlag(e,'startoff');}
// an exploder's $exploderfire: global/exploder.scr gives it fx/dummy.tik as the level starts,
// so until its exploder goes off it has no emitters at all
function isDormant(kvl){return !!kvl&&String(kvl.targetname||'').toLowerCase()==='exploderfire';}
function mkInst(key,M,rows,org,kvl,transient){
  const fx=M.fx,EM=fx.em,dormant=!transient&&isDormant(kvl);
  const s={key:key,M:M,fx:fx,EM:EM,parts:[],acc:EM.map(()=>0),act:EM.map(e=>!dormant&&defaultActive(e)),effT:0,pend:[],streams:[],
    rep:0.25,R:placeR(kvl),sc:Math.max(0.05,Math.hypot(rows[0],rows[4],rows[8])||1),org:org.slice(),fresh:true,
    anim:null,transient:!!transient,dormant:dormant,quietAt:null,age:0,dead:false,dist:0};
  return s;
}
// back as the model is placed: a dormant $exploderfire quiet, anything else running
function resetInst(s){
  s.parts.length=0;s.pend.length=0;s.streams.length=0;s.effT=0;s.rep=0.25;s.quietAt=null;
  s.acc=s.EM.map(()=>0);s.act=s.EM.map(e=>!s.dormant&&defaultActive(e));s.anim=null;
  if(!s.dormant)fireInitFx(s);
}
// a dormant $exploderfire played (Simulate's Play): as global/model.scr spawns its model, with
// its emitters on as a new model has them and its one-shots fired, then quiet again 3 s later
function wakeDormant(s){
  s.parts.length=0;s.pend.length=0;s.streams.length=0;s.effT=0;s.acc=s.EM.map(()=>0);
  s.act=s.EM.map(defaultActive);fireInitFx(s);s.quietAt=3;
}
function queueFx(s,delay,fn){if(delay>0.001)s.pend.push({t:s.effT+delay,fn:fn});else fn();}
function runPending(s){if(!s.pend.length)return;const keep=[];for(const p of s.pend){if(s.effT>=p.t)p.fn();else keep.push(p);}s.pend=keep;}
function setEmitter(s,name,on){for(let i=0;i<s.EM.length;i++)if(s.EM[i].name===name)s.act[i]=on;}
function volAlive(s){let n=0;for(const p of s.parts)if(p.vol)n++;return n;}
function spawnBurst(s,ei,n){
  const e=s.EM[ei];
  if(e&&isVol(e)){const room=VOLMAX-volAlive(s);if(room<=0)return;if(n>room)n=room;}
  for(let i=0;i<n&&s.parts.length<PMAX;i++)spawnParticle(s,ei,i,n);
}
function fireInitFx(s){const I=s.fx.init;if(!I)return;
  for(const sp of I.spawn){const e=s.EM[sp.em];
    queueFx(s,sp.delay||0,((ii,n)=>()=>spawnBurst(s,ii,n))(sp.em,Math.max(1,Math.round(e.count||1))));}}

// =============================================================================
//  [04] FRAME COMMANDS
// =============================================================================
// animation frame commands (fireAnimAt)
function fireAnimAt(s,at){
  const A=s.anim;if(!A||!A.fx)return;const fx=A.fx;
  for(const sp of (fx.spawn||[])){if(sp.at!==at)continue;
    for(const ei of sp.em){const e=s.EM[ei];
      queueFx(s,sp.delay||0,((ee,ii)=>()=>{
        if(ee.subdur){
          const live=s.streams.find(q=>q.ei===ii);
          if(live)live.t0=s.effT;else s.streams.push({ei:ii,t0:s.effT,dur:ee.subdur,acc:0});
        }else{
          let n=Math.max(1,Math.round(ee.count||1));
          if(isVol(ee)){
            const CAP=100,cnt=(ee.count||1),fs=(ee.life||0);let iSL;
            if(cnt*fs<10)iSL=Math.floor(cnt*fs);
            else{const detail=Math.min(1,(CAP*10)/(fs*cnt));iSL=Math.floor(fs*cnt*detail);if(iSL<10)iSL=10;}
            ee._vssISL=iSL;n=(iSL<=0)?0:Math.ceil(iSL/10);
          }
          if(n>0)spawnBurst(s,ii,n);
        }
      })(e,ei));}}
  for(const em of (fx.emit||[])){if(em.at!==at)continue;
    queueFx(s,em.delay||0,((n,o)=>()=>setEmitter(s,n,o))(em.name,em.on));}
}
function fireAnimStart(s){const A=s.anim;fireAnimAt(s,'entry');fireAnimAt(s,'first');fireAnimAt(s,0);
  if(A&&A.fr===1)fireAnimAt(s,'last');}
function fireAnimFrame(s,f){const A=s.anim;fireAnimAt(s,'every');fireAnimAt(s,f);if(A&&f===A.fr-1)fireAnimAt(s,'last');}
// start an animation: its entry commands run now, then one frame at a time at the speed
function animStart(s,i,fps){
  const a=s.fx.an[i];if(!a)return false;
  s.anim={i:i,n:a.n,fx:a.fx,fr:Math.max(1,a.fr|0),ft:a.ft||0.1,t:0,cur:0,fps:fps||0,playing:true,done:false};
  fireAnimStart(s);return true;
}
function animStep(s,dt){
  const A=s.anim;if(!A||!A.playing||A.done)return;
  const rate=A.fps>0?A.fps:1/A.ft;
  A.t+=dt*rate;
  let f=Math.floor(A.t);
  if(f>=A.fr){
    if(EMX.sim.loop&&s.key===(EMX.sel&&EMX.sel.key)){A.t-=A.fr;f=Math.floor(A.t);A.cur=0;fireAnimStart(s);}
    else{A.t=A.fr-1;f=A.fr-1;A.done=true;A.playing=false;}
  }
  while(A.cur<f){A.cur++;fireAnimFrame(s,A.cur);}
  A.cur=Math.max(A.cur,0);
}

// =============================================================================
//  [05] SPAWNING
// =============================================================================
// spawning (spawnParticle)
function spawnParticle(s,ei,bidx,btot){
  const e=s.EM[ei],rv=e.randvel||e.randvelaxis||[],ac=e.accel||[0,0,0],col=e.color||[1,1,1],R=s.R;
  let mx=0,my=0,mz=0;
  const spd=e.velocity||0;let dxm=0,dym=0,dzm=1;
  const fl=e.flags||[],inw=fl.indexOf('inwardsphere')>=0;
  if(inw){
    let ox,oy,oz,l2;
    do{ox=Math.random()*2-1;oy=Math.random()*2-1;oz=Math.random()*2-1;l2=ox*ox+oy*oy+oz*oz;}while(l2>1);
    const Rr=(e.radius!=null)?e.radius:0;
    mx+=ox*Rr;my+=oy*Rr;mz+=oz*Rr;dxm=-ox;dym=-oy;dzm=-oz;
  }else if(fl.indexOf('sphere')>=0){
    do{dxm=Math.random()*2-1;dym=Math.random()*2-1;dzm=Math.random()*2-1;}while(dxm*dxm+dym*dym+dzm*dzm>1);
  }else if(fl.indexOf('circle')>=0){
    const th=(btot>1)?(bidx/btot)*6.2832:Math.random()*6.2832;
    const Rr=(e.radius!=null)?e.radius:((e.cone&&e.cone[1])||0);
    if(Rr){dxm=Math.cos(th);dym=Math.sin(th);dzm=0;mx+=dxm*Rr;my+=dym*Rr;}
    else{dxm=Math.cos(th);dym=Math.sin(th);dzm=0;}
  }else if(fl.indexOf('cone')>=0){
    const cn=e.cone||[0,0];let fh=Math.random(),fr=Math.random();
    if(fh<fr){const t_=fh;fh=fr;fr=t_;}
    const th=Math.random()*6.2832,Rr=(cn[1]||0);
    mz+=fh*(cn[0]||0);mx+=Math.cos(th)*Rr;my+=Math.sin(th)*Rr;
  }else if(e.radius){
    const th=Math.random()*6.2832,ph=Math.acos(2*Math.random()-1);
    dxm=Math.sin(ph)*Math.cos(th);dym=Math.sin(ph)*Math.sin(th);dzm=Math.cos(ph);
    mx+=dxm*e.radius;my+=dym*e.radius;mz+=dzm*e.radius;
  }
  const ofo=e.offset||[],ofa=e.offsetalongaxis||[];
  mx+=rc(ofa[0]);my+=rc(ofa[1]);mz+=rc(ofa[2]);
  if(R){const rp=rotV(R,mx,my,mz);mx=rp[0];my=rp[1];mz=rp[2];
        const rd=rotV(R,dxm,dym,dzm);dxm=rd[0];dym=rd[1];dzm=rd[2];}
  mx+=rc(ofo[0]);my+=rc(ofo[1]);mz+=rc(ofo[2]);
  let px=mx*s.sc,py=mz*s.sc,pz=my*s.sc;
  if(e._dyn){px+=e._dyn[0];py+=e._dyn[2];pz+=e._dyn[1];}
  let vx=dxm*spd,vy=dym*spd,vz=dzm*spd;
  if(e.radialvelocity){const rvp=e.radialvelocity;const len=Math.hypot(mx,my,mz);
    if(len>1e-4){const fv=rvp[0]+(rvp[1]+(rvp[2]-rvp[1])*Math.random())/len;vx=mx*fv;vy=my*fv;vz=mz*fv;}
    else{vx=0;vy=0;vz=0;}}
  vx+=rc(rv[0]);vy+=rc(rv[1]);vz+=rc(rv[2]);
  const avc=e.avelocity||[];const av=[rc(avc[0]),rc(avc[1]),rc(avc[2])];
  const aroll=av[2]||0;
  const bright=(col[0]+col[1]+col[2])>1.6;
  const vc=(fl.indexOf('varycolor')>=0)?(0.8+Math.random()*0.2):1;
  const sa=(e.additive!=null)?e.additive:null;
  const isAdd=(sa!=null)?sa:bright;
  let doFade=(fl.indexOf('fade')>=0)||(e.fadedelay!=null);
  const isMesh=!!(e.hasmesh||(e.basesize>0));
  let a0=(e.alpha!=null?e.alpha:1),flick=(fl.indexOf('flickeralpha')>=0);
  if(!isMesh&&isAdd&&(e.srcalpha===false||(sa==null&&bright))){a0=1;doFade=false;flick=false;}
  let life=Math.max(0.05,(e.life||1)+(e.liferand?Math.random()*e.liferand:0));
  const hasrand=(e.scalemin!=null||e.scalemax!=null);
  let sc=hasrand?((e.scalemin||0)+Math.random()*Math.max(0,(e.scalemax||0)-(e.scalemin||0)))
                :((e.scale!=null?e.scale:1)+(e.scalerand?Math.random()*e.scalerand:0));
  let scr=(e.scalerate||0),vol=0;
  let ax=ac[0],ay=ac[2],az=ac[1];
  let V=null;
  if(isVol(e)){
    vol=1;
    const vt=vssTypeIdx(e.model);
    let r0=hasrand?sc:(e.scale!=null?e.scale:1);
    r0=Math.max(1,Math.min(32,r0));
    if(e._vssISL){const rem=e._vssISL-bidx*10;if(rem>0&&rem<10)r0*=rem/10;}
    sc=r0;scr=0;
    let fm=(ac[1]||0);if(fm<0.0001)fm=1;
    let sm=(ac[2]||0);if(!sm)sm=1;
    let ti=(ac[0]||0);if((vt===9||vt===10)&&ti===0)ti=24;
    V={t:vt,fm:fm,sm:sm,ti:ti,sa:(0.85+Math.random()*0.15)*a0,d:0,inMs:VSS_IN[vt]||100,ramped:0,cj:(0.7+Math.random()*0.3),rs:(Math.random()<0.5?1:-1)};
    ax=0;ay=0;az=0;life=600;
  }else sc*=s.sc;
  const sty=e.sprite_type||null;
  s.parts.push({ei:ei,x:px,y:py,z:pz,vx:vx,vy:vz,vz:vy,ax:ax,ay:ay,az:az,sx:px,sy:py,sz:pz,
    age:0,life:life,sc:sc,scr:scr,vol:vol,v:V,sscale:(e.spritescale||1),sprtype:sty,lglow:!!e.lightglow,
    swarm:(e.swarm||null),clampvel:(e.clampvel||null),basesize:(e.basesize||0),baseaspect:(e.baseaspect||1),
    texw:(e.texw||0),texh:(e.texh||0),r:col[0]*vc,g:col[1]*vc,b:col[2]*vc,a0:a0,flick:flick,
    roll:(fl.indexOf('randomroll')>=0?Math.random()*6.2832:((e.angles&&e.angles[2])?rc(e.angles[2])*Math.PI/180:0)),
    aroll:aroll*Math.PI/180,rroll:(fl.indexOf('randomroll')>=0),
    opy:(sty==='oriented')?[(e.angles&&e.angles[0])?rc(e.angles[0])*Math.PI/180:0,(e.angles&&e.angles[1])?rc(e.angles[1])*Math.PI/180:0]:null,
    opyr:(sty==='oriented')?[av[0]*Math.PI/180,av[1]*Math.PI/180]:null,
    stretch:(e.alignstretch||0),algn:(fl.indexOf('align')>=0||fl.indexOf('alignonce')>=0||(e.alignstretch||0)>0),
    collision:(fl.indexOf('collision')>=0),bounce:(e.bouncefactor!=null?e.bouncefactor:0.3),
    additive:isAdd,fade:doFade,fadedelay:(e.fadedelay||0),fadein:(e.fadein||0),fric:(e.friction||0)});
}

// =============================================================================
//  [06] STEPPING
// =============================================================================
// stepping (stepParts)
function stepParts(s,dt){
  const parts=s.parts,EM=s.EM;
  {let vn=0;for(let i=0;i<parts.length;i++)if(parts[i].vol)vn++;
   if(vn>VSS_LIVE_CAP){let drop=vn-VSS_LIVE_CAP;for(let i=0;i<parts.length&&drop>0;){if(parts[i].vol){parts.splice(i,1);drop--;}else i++;}}}
  for(let i=s.streams.length-1;i>=0;i--){const st=s.streams[i],e=EM[st.ei];
    const age=s.effT-st.t0;
    if(age>st.dur+0.02){s.streams.splice(i,1);continue;}
    const rate=Math.min(120,(e.spawnrate||10));
    st.acc+=dt*rate;
    if(st.acc>=1){const cv=e.carrier||[0,0,0],ca=e.carrieracc||[0,0,0];
      e._dyn=[cv[0]*age+0.5*ca[0]*age*age,cv[1]*age+0.5*ca[1]*age*age,cv[2]*age+0.5*ca[2]*age*age];
      while(st.acc>=1){st.acc-=1;spawnParticle(s,st.ei);}
      e._dyn=null;}}
  for(let ei=0;ei<EM.length;ei++){const e=EM[ei];
    if(e.animfx)continue;
    const volm=isVol(e),sr=(e.spawnrate||0);
    const rate=Math.min(300,sr>0?sr:Math.max(volm?0.1:1,(e.count||0)/Math.max(e.life||1,0.1)));
    if(!s.act[ei])continue;
    if(s.effT<(e.startdelay||0))continue;
    s.acc[ei]+=dt*rate;
    while(s.acc[ei]>=1){s.acc[ei]-=1;
      if(parts.length>=PMAX){s.acc[ei]=0;break;}
      if(volm)spawnBurst(s,ei,(e.count||1));else spawnParticle(s,ei);}
  }
  s.rep+=dt;
  if(s.rep>=0.25){s.rep=0;
    const vp=[];for(const p of parts)if(p.vol){p.rpx=0;p.rpy=0;p.rpz=0;vp.push(p);}
    for(let ai=0;ai<vp.length;ai++){const A=vp[ai];
      for(let bi=ai+1;bi<vp.length;bi++){const B=vp[bi];
        let ux=A.x-B.x,uy=A.y-B.y,uz=A.z-B.z;
        if(ux===0&&uy===0&&uz===0){ux=Math.random()*2-1;uy=Math.random()*2-1;uz=Math.random()*2-1;
          A.rpx+=ux;A.rpy+=uy;A.rpz+=uz;B.rpx-=ux;B.rpy-=uy;B.rpz-=uz;continue;}
        const d=Math.hypot(ux,uy,uz);
        if(d>(A.sc+B.sc)*2.5)continue;
        ux/=d;uy/=d;uz/=d;
        let fF,f=d-B.sc;
        if(f>0){f/=A.sc;if(f>1.49)f=0;else f=f*(f*0.0161-0.3104)+1.2887;if(f<0)f*=1.1;fF=f;}else fF=1;
        f=d-A.sc;
        if(f>0){f/=B.sc;if(f>1.49)f=0;else f=f*(f*0.0161-0.3104)+1.2887;if(f<0)f*=1.1;fF+=f;}else fF+=1;
        if(fF>-0.05&&fF<0.05)continue;
        const sh=(A.sc+B.sc)*0.09*fF,sv=(A.sc+B.sc)*0.03*fF;
        A.rpx+=ux*sh;A.rpy+=uy*sv;A.rpz+=uz*sh;B.rpx-=ux*sh;B.rpy-=uy*sv;B.rpz-=uz*sh;}}}
  for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.age+=dt;
    if(p.age>=p.life){parts.splice(i,1);continue;}
    if(p.swarm){
      const fq=Math.max(1,p.swarm[0]|0),ms=p.swarm[1],dl=p.swarm[2];
      if(p.po===undefined){p.po=[0,0,0];p.px=p.x;p.py=p.y;p.pz=p.z;p.ox=p.x;p.oy=p.y;p.oz=p.z;}
      p.swacc=(p.swacc||0)+dt;p.phacc=(p.phacc||0)+dt;
      let nt=Math.floor(p.swacc*SWARM_TICK_HZ);p.swacc-=nt/SWARM_TICK_HZ;
      if(nt>SWARM_MAX_TICKS)nt=SWARM_MAX_TICKS;
      const pdt=1/SWARM_PHYS_HZ;
      const physStep=()=>{p.ox=p.px;p.oy=p.py;p.oz=p.pz;p.px+=p.vx*pdt;p.py+=p.vy*pdt;p.pz+=p.vz*pdt;p.po[0]=p.vx;p.po[1]=p.vy;p.po[2]=p.vz;};
      for(let k=0;k<nt;k++){
        if(Math.random()*fq<1){p.vx=(Math.random()*2-1)*ms;p.vy=(Math.random()*2-1)*ms;p.vz=(Math.random()*2-1)*ms;}
        p.vx+=(p.px<p.po[0]?dl:-dl);p.vy+=(p.py<p.po[1]?dl:-dl);p.vz+=(p.pz<p.po[2]?dl:-dl);
        if(p.phacc>=pdt){p.phacc-=pdt;physStep();}
      }
      let guard=0;while(p.phacc>=pdt&&guard++<4){p.phacc-=pdt;physStep();}
      const frac=Math.max(0,Math.min(1,p.phacc*SWARM_PHYS_HZ));
      p.x=p.ox+(p.px-p.ox)*frac;p.y=p.oy+(p.py-p.oy)*frac;p.z=p.oz+(p.pz-p.oz)*frac;
    }else{p.vx+=p.ax*dt;p.vy+=p.ay*dt;p.vz+=p.az*dt;}
    if(p.vol&&p.v){
      const V=p.v;
      p.vx+=(p.rpx||0)*dt;p.vy+=(p.rpy||0)*dt;p.vz+=(p.rpz||0)*dt;
      const d=4*dt;
      p.vx=(p.vx>8?Math.max(8,p.vx-d):Math.min(8,p.vx+d));
      p.vz=(p.vz>4?Math.max(4,p.vz-d):Math.min(4,p.vz+d));
      p.vy=(p.vy>2?Math.max(2,p.vy-d):Math.min(2,p.vy+d));
      switch(V.t){
        case 3:if(p.vy>-8)p.vy-=dt*8;break;
        case 4:if(p.vy>-5)p.vy-=dt*3;break;
        case 5:if(p.vy<256)p.vy+=dt*40;break;
        case 6:if(p.vy>-25)p.vy-=dt*10;break;
        case 7:if(p.vy>-10)p.vy-=dt*4;break;
        case 9:case 10:if(V.ti>8){if(p.vy<V.ti)p.vy=Math.min(V.ti,p.vy+dt*V.ti);V.ti-=dt*V.ti*0.04;if(V.ti<10)V.ti=10;}break;
        case 11:if(p.vy>-800)p.vy-=dt*300;break;
      }
      p.sc=Math.max(1,Math.min(32,p.sc+dt*vssGrow(V.t,p.sc)*V.sm));
      const ms=p.age*1000;
      if(!V.ramped){if(ms>=V.inMs){V.ramped=1;V.d=V.sa;}else V.d=(ms/V.inMs)*V.sa;}
      else{V.d-=dt*vssDecay(V.t,V.d)*V.fm;if(V.d<=0.06){parts.splice(i,1);continue;}}
    }
    if(p.fric&&!p.swarm&&!p.vol){
      const base=1-p.fric*0.1;
      if(base<=0){p.vx=0;p.vy=0;p.vz=0;}else{const f=Math.pow(base,dt*10);p.vx*=f;p.vy*=f;p.vz*=f;}}
    if(p.clampvel){const c=p.clampvel;
      if(p.vx<c[0])p.vx=c[0];else if(p.vx>c[1])p.vx=c[1];
      if(p.vz<c[2])p.vz=c[2];else if(p.vz>c[3])p.vz=c[3];
      if(p.vy<c[4])p.vy=c[4];else if(p.vy>c[5])p.vy=c[5];}
    if(!p.swarm){p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;}
    if(p.rroll){
      if(p.rollT===undefined){p.rollF=p.roll;p.rollT=p.roll;p.rrt=0;}
      p.rrt+=dt;
      if(p.rrt>=0.1){p.rrt-=0.1;p.rollF=p.rollT;p.rollT=Math.random()*6.2832;}
      let dd=(p.rollT-p.rollF)%6.2832;
      if(dd>Math.PI)dd-=6.2832;else if(dd<-Math.PI)dd+=6.2832;
      p.roll=p.rollF+dd*(p.rrt/0.1);
    }else p.roll+=p.aroll*dt;
    if(p.collision){if(p.y<0&&p.vy<0){p.y=0;p.vy=-p.vy*p.bounce;p.vx*=0.7;p.vz*=0.7;}}
  }
}
// one step of an instance's clock: pending commands, the animation, then the particles
function stepInst(s,dt){
  s.effT+=dt;s.age+=dt;
  runPending(s);
  animStep(s,dt);
  runPending(s);
  stepParts(s,dt);
}
// advance by dt in steps no longer than 50 ms
function advance(s,dt){
  while(dt>0.0001){const h=Math.min(0.05,dt);stepInst(s,h);dt-=h;}
}
// a model that has just come into range has had its effect running all along: run it up to
// where it would be (as long as its longest-lived particles live, at most a few seconds)
function prewarm(s){
  let life=0;for(const e of s.EM){if(e.animfx)continue;life=Math.max(life,(e.life||1)+(e.liferand||0));}
  const t=Math.min(3,life);
  for(let k=0;k<Math.round(t/0.1);k++)stepInst(s,0.1);
  s.age=0;
}

// =============================================================================
//  [07] WHICH MODELS RUN
// =============================================================================
function entKey(ei){return 'e'+ei;}
function candidates(){
  const out=[],cp=cam.pos;
  if(!MAP||!MODELS)return out;
  const near=(o)=>Math.hypot(o[0]-cp[0],o[1]-cp[1],o[2]-cp[2]);
  for(const R of MODELS){
    if(!R.M||!R.M.fx||!R.M.fx.em.length)continue;
    for(const ei of R.inst){
      if(!entShown(ei))continue;
      const X=ENTS[ei];if(!X||!X.origin)continue;
      const mm=(typeof MOD!=='undefined')?MOD.ents.find(q=>q.ei===ei):null;
      if(mm&&(mm.del||modEdited(mm)))continue;                 // an edited one is Modify's (below)
      const rows=instRows(X),org=[rows[3],rows[7],rows[11]];
      out.push({key:entKey(ei),M:R.M,rows:rows,org:org,kvl:MAP.ents[ei].kvl,d:near(org),ei:ei});
    }
  }
  if(typeof MOD!=='undefined'&&MOD.mr)MOD.ents.forEach((m,i)=>{
    if(!modDrawn(i))return;
    const p=modTik(m),R=p&&MOD.mr.get(p);if(!R||!R.M||!R.M.fx||!R.M.fx.em.length)return;
    const rows=modInst(m),org=[rows[3],rows[7],rows[11]];
    const kvl={};for(const[k,v]of m.kv){const kl=k.toLowerCase();if(!(kl in kvl))kvl[kl]=v;}
    out.push({key:modIsMap(m)?entKey(m.ei):'m'+m.id,M:R.M,rows:rows,org:org,kvl:kvl,d:near(org),m:m});
  });
  return out;
}
function dropInst(key){const s=EMX.inst.get(key);if(s){EMX.inst.delete(key);}}
function refresh(){
  const all=candidates();
  all.sort((a,b)=>a.d-b.d);
  const want=new Map();
  const sel=EMX.sel&&EMX.sel.key;
  for(const c of all){
    if(want.size>=EMX.maxInst&&c.key!==sel)continue;
    if(c.d>EMX.range&&c.key!==sel)continue;
    want.set(c.key,c);
  }
  for(const[key,s]of [...EMX.inst]){
    if(s.transient)continue;
    if(!want.has(key))EMX.inst.delete(key);
  }
  for(const[key,c]of want){
    let s=EMX.inst.get(key);
    if(s&&(s.M!==c.M)){EMX.inst.delete(key);s=null;}
    if(!s){s=mkInst(key,c.M,c.rows,c.org,c.kvl,false);EMX.inst.set(key,s);
      if(!s.dormant){fireInitFx(s);prewarm(s);}s.fresh=false;}
    else{s.org=c.org;s.sc=Math.max(0.05,Math.hypot(c.rows[0],c.rows[4],c.rows[8])||1);s.R=placeR(c.kvl);}
    s.dist=c.d;
  }
}

// =============================================================================
//  [08] FRAME LOOP
// =============================================================================
// the frame loop
let _actTick=null;
function emxTick(now){
  if(!gl||!MAP)return false;
  const dt=Math.min(0.1,Math.max(0,(now-(EMX.last||now))/1000));EMX.last=now;
  if(typeof simpleModels!=='undefined'&&simpleModels){
    EMX.ssOn=false;
    if(EMX.inst.size){EMX.inst.clear();requestDraw();}
    return false;
  }
  if(!EMX.at||now-EMX.at>250){EMX.at=now;try{refresh();}catch(err){console.error(err);}}
  let any=false;
  for(const[key,s]of [...EMX.inst]){
    if(s.sleep)continue;
    advance(s,dt);
    // a played $exploderfire: global/model.scr deletes its model after 3 s (what it threw out
    // lives on until it fades)
    if(s.dormant&&s.quietAt!=null&&s.effT>=s.quietAt){s.quietAt=null;s.act=s.act.map(()=>false);s.streams.length=0;s.pend.length=0;}
    if(s.transient&&s.until!=null&&s.effT>=s.until){
      // global/model.scr: wait 3, anim stop, delete
      if(!s.stopped){s.stopped=true;const si=s.fx.an.findIndex(a=>a.n==='stop');if(si>=0){animStart(s,si);s.until=s.effT+2;}else EMX.inst.delete(key);}
      else EMX.inst.delete(key);
    }
    any=true;
  }
  EMX.ssOn=ssModels().length>0;if(EMX.ssOn)any=true;
  if(EMX.simPanelDirty){EMX.simPanelDirty=false;try{emPanelRefresh();}catch(_e){}}
  return any;
}

// =============================================================================
//  [09] DRAWING
// =============================================================================
const VS=`#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUV; layout(location=2) in vec4 aCol;
uniform mat4 uVP; out vec2 vUV; out vec4 vCol;
void main(){vUV=aUV;vCol=aCol;gl_Position=uVP*vec4(aPos,1.0);}`;
const FS=`#version 300 es
precision mediump float; uniform sampler2D uTex; uniform int uUseTex; in vec2 vUV; in vec4 vCol; out vec4 o;
void main(){vec4 t=uUseTex==1?texture(uTex,vUV):vec4(1.0,1.0,1.0,smoothstep(1.0,0.0,length(vUV*2.0-1.0)));o=t*vCol;if(o.a<0.004)discard;}`;
function glInit(){
  if(EMX.prog)return true;
  try{
    EMX.prog=compile(VS,FS);
    EMX.vao=gl.createVertexArray();EMX.buf=gl.createBuffer();
    gl.bindVertexArray(EMX.vao);gl.bindBuffer(gl.ARRAY_BUFFER,EMX.buf);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,36,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,36,12);
    gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,4,gl.FLOAT,false,36,20);
    gl.bindVertexArray(null);
    return true;
  }catch(err){console.error(err);EMX.prog=null;EMX.fail=true;return false;}
}
// a picture for an emitter's sprite (or one frame of it): loaded once per model
function texFor(fx,ref,frame){
  const ent=fx.spr&&fx.spr[ref];if(!ent)return null;
  const k=ref+'#'+frame;
  let t=fx._tex||(fx._tex=new Map());
  let r=t.get(k);
  if(r===undefined){
    const url=(frame>=0&&ent.frames&&ent.frames[frame])?ent.frames[frame]:ent.tex;
    r={tex:null,ok:false,w:0,h:0};t.set(k,r);
    if(!url)return null;
    const im=new Image();
    im.onload=()=>{
      try{
        const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        r.tex=tx;r.ok=true;r.w=im.naturalWidth;r.h=im.naturalHeight;requestDraw();
      }catch(err){console.error(err);}
    };
    im.onerror=()=>{r.bad=true;};
    im.src=url;
  }
  return r;
}
function pframe(fx,e,ref,age,eff){
  const ent=fx.spr&&fx.spr[ref];
  if(ent&&ent.frames&&ent.frames.length>1){const n=ent.frames.length;let k=Math.floor(age*(ent.fps||15))%n;if(k<0)k+=n;return k;}
  return -1;
}
function quadFor(s,p,e,ent,a,out,ax){
  // the quad's four corners in the map, as [x,y,z]
  const o=s.org;
  const cx=o[0]+p.x,cy=o[1]+p.z,cz=o[2]+p.y;      // render (x, y up, z) -> the map (x, y, z up)
  const scl=p.vol?p.sc:(p.sc*(1+p.scr*p.age));
  const f=ax.f,r=ax.r,u=ax.u;
  let tw=p.texw>0?p.texw:32,th=p.texh>0?p.texh:32;
  let hw,hh;
  let R=r,U=u;
  if(p.vol){
    const entS=scl/5.0,ss=(p.sscale||1),asp=(p.texw>0&&p.texh>0)?p.texw/p.texh:1;
    const wW=VSS_UNIT*entS*ss*(asp>=1?1:asp),wH=VSS_UNIT*entS*ss*(asp>=1?1/asp:1);
    hw=wW/2;hh=wH/2;
  }else if(p.basesize>0){
    // A mesh particle (a spark, a splinter): a thin streak along its way, as the Model Viewer
    // draws it. Its length is the model's, times alignstretch's one 10 Hz step of travel
    // (T2_ALIGNSTRETCH, cg_tempmodels.cpp); its width comes from the model's own length and
    // shape, not the stretched one, so a fast spark gets longer, not fatter.
    const spd=Math.hypot(p.vx,p.vy,p.vz),base=scl*p.basesize;
    let L=base;
    if(p.stretch>0)L*=Math.max(0.05,spd*0.1*p.stretch);
    const sh=Math.max(0.3,base/(p.baseaspect>1?p.baseaspect:1)*0.8);
    let A=null,C=null;                                // along its way, and across it
    if(spd>0.01){
      // the way it goes, in the map's axes, seen face on
      let d=[p.vx,p.vz,p.vy];const dl=Math.hypot(d[0],d[1],d[2])||1;d=[d[0]/dl,d[1]/dl,d[2]/dl];
      const k=d[0]*f[0]+d[1]*f[1]+d[2]*f[2];
      let t=[d[0]-f[0]*k,d[1]-f[1]*k,d[2]-f[2]*k];const tl=Math.hypot(t[0],t[1],t[2]);
      // coming straight at the camera, a stretched streak shrinks to nothing (it isn't drawn)
      if(tl<0.05&&p.stretch>0)return false;
      if(tl>1e-4){t=[t[0]/tl,t[1]/tl,t[2]/tl];
        A=t;C=[f[1]*t[2]-f[2]*t[1],f[2]*t[0]-f[0]*t[2],f[0]*t[1]-f[1]*t[0]];}
    }
    if(!A){                                           // not moving: standing upright
      A=[0,0,1];C=[ax.r[0],ax.r[1],0];const cl=Math.hypot(C[0],C[1])||1;C=[C[0]/cl,C[1]/cl,0];}
    // the quad's first texture axis runs along R and its second along U: a tall picture (the
    // 8 x 32 spark) has its long side along the way it goes, a wide one across
    if(ent&&p.texh>p.texw){R=C;hw=sh/2;U=A;hh=L/2;}
    else{R=A;hw=L/2;U=C;hh=sh/2;}
  }else{
    const kk=scl*SPR_K*(p.sscale||1);
    hw=kk*tw/2;hh=kk*th/2;
  }
  const typ=p.sprtype;
  if(!p.vol&&!(p.basesize>0)){
    if(typ==='upright'){
      let rx=f[1],ry=-f[0];const rl=Math.hypot(rx,ry);
      if(rl<0.04)return false;rx/=rl;ry/=rl;
      R=[rx,ry,0];U=[0,0,1];
    }else if(typ==='oriented'&&p.opy&&!p.lglow){
      let pi_,ya,ro;
      if(p.algn){const mh=Math.hypot(p.vx,p.vz),mv=Math.hypot(p.vx,p.vy,p.vz);
        if(mv>0.001){pi_=-Math.atan2(p.vy,mh);ya=Math.atan2(p.vz,p.vx);}else{pi_=p.opy[0];ya=p.opy[1];}ro=0;}
      else{pi_=p.opy[0]+p.opyr[0]*p.age;ya=p.opy[1]+p.opyr[1]*p.age;ro=p.roll;}
      const sy=Math.sin(ya),cy=Math.cos(ya),sp=Math.sin(pi_),cp=Math.cos(pi_),sr=Math.sin(ro),cr=Math.cos(ro);
      R=[sr*sp*cy-cr*sy,sr*sp*sy+cr*cy,sr*cp];U=[cr*sp*cy+sr*sy,cr*sp*sy-sr*cy,cr*cp];
    }else if(typ==='parallel_oriented'||!(typ||(e.model||'').toLowerCase().endsWith('.spr'))){
      const cr=Math.cos(p.roll),sr=Math.sin(p.roll);
      R=[r[0]*cr+u[0]*sr,r[1]*cr+u[1]*sr,r[2]*cr+u[2]*sr];U=[u[0]*cr-r[0]*sr,u[1]*cr-r[1]*sr,u[2]*cr-r[2]*sr];
    }
  }
  const rx=R[0]*hw,ry=R[1]*hw,rz=R[2]*hw,ux=U[0]*hh,uy=U[1]*hh,uz=U[2]*hh;
  out.push([cx-rx+ux,cy-ry+uy,cz-rz+uz],[cx+rx+ux,cy+ry+uy,cz+rz+uz],[cx-rx-ux,cy-ry-uy,cz-rz-uz],[cx+rx-ux,cy+ry-uy,cz+rz-uz]);
  return true;
}
// =============================================================================
//  [10] SHADER SPRITES
// =============================================================================
// shader sprites: a fire's flame layers (fire.tik), camera-facing surfaces whose shader
// cycles pictures (animMap). The page draws them still as sprites; with Simple models off they are
// drawn here, cycling their pictures as the game does (a layer's phase offsets its cycle).
function ssModels(){
  const out=[];if(!MAP||!MODELS)return out;
  for(const R of MODELS){
    if(!R.M||!R.M.fx||!R.M.fx.ss||!R.sprites||!R.sprites.length)continue;
    for(const ei of R.inst)if(entShown(ei)&&!EMX.gem.has(entKey(ei)))out.push({R:R,rows:instRows(ENTS[ei])});
  }
  if(typeof MOD!=='undefined'&&MOD.mr)MOD.ents.forEach((m,i)=>{
    if(!modDrawn(i)||aiHidM(m))return;
    const p=modTik(m),R=p&&MOD.mr.get(p);
    if(R&&R.M&&R.M.fx&&R.M.fx.ss&&R.sprites&&R.sprites.length&&!EMX.gem.has(modIsMap(m)?entKey(m.ei):'m'+m.id))out.push({R:R,rows:modInst(m)});
  });
  return out;
}
window.emxAnimated=function(R){return !!(R&&R.M&&R.M.fx&&R.M.fx.ss&&!(typeof simpleModels!=='undefined'&&simpleModels)&&!EMX.fail);};
function ssQuads(ax,V,runs){
  const t=performance.now()/1000;
  for(const it of ssModels()){
    const R=it.R,rows=it.rows,fx=R.M.fx,sc=Math.hypot(rows[0],rows[4],rows[8])||1;
    for(const s of R.sprites){
      const nm=((TEX[s.ti]||{}).n||'').toLowerCase(),d=fx.ss[nm];if(!d)continue;
      const ent=fx.spr[d.k];if(!ent||!ent.frames)continue;
      const n=ent.frames.length,fr=((Math.floor(t*(ent.fps||15)+(d.ph||0)*n)%n)+n)%n;
      const T=texFor(fx,d.k,fr);if(!T||!T.ok)continue;
      const c=[rows[0]*s.c[0]+rows[1]*s.c[1]+rows[2]*s.c[2]+rows[3],rows[4]*s.c[0]+rows[5]*s.c[1]+rows[6]*s.c[2]+rows[7],rows[8]*s.c[0]+rows[9]*s.c[1]+rows[10]*s.c[2]+rows[11]];
      const r=s.r*sc*0.75,add=ent.additive!==false;
      const key=d.k+'#'+fr+'|'+(add?1:0);
      let run=runs.length?runs[runs.length-1]:null;
      if(!run||run.key!==key){run={key:key,tex:T.tex,add:add,start:V.length/9,n:0};runs.push(run);}
      const P=(a,b)=>[c[0]+(ax.r[0]*a+ax.u[0]*b)*r,c[1]+(ax.r[1]*a+ax.u[1]*b)*r,c[2]+(ax.r[2]*a+ax.u[2]*b)*r];
      const q=[P(-1,1),P(1,1),P(-1,-1),P(1,-1)],uv=[[0,0],[1,0],[0,1],[1,1]];
      for(const k of[0,1,2,1,3,2]){const v=q[k];V.push(v[0],v[1],v[2],uv[k][0],uv[k][1],1,1,1,1);}
      run.n+=6;
    }
  }
}
function emxDraw(vp){
  if(!gl||(typeof simpleModels!=='undefined'&&simpleModels)||EMX.fail)return;
  if(!EMX.inst.size&&!EMX.ssOn)return;
  if(!glInit())return;
  const ax=camAxes(),cp=cam.pos;
  const list=[];let total=0;
  for(const s of EMX.inst.values()){
    for(const p of s.parts){
      const dx=s.org[0]+p.x-cp[0],dy=s.org[1]+p.z-cp[1],dz=s.org[2]+p.y-cp[2];
      const dep=dx*ax.f[0]+dy*ax.f[1]+dz*ax.f[2];
      if(dep<6)continue;
      list.push([dep,s,p]);
      if(++total>EMX.maxParts)break;}
    if(total>EMX.maxParts)break;
  }
  EMX.drawn=list.length;
  list.sort((a,b)=>b[0]-a[0]);
  const V=[];let run=null;const runs=[];
  const q=[];
  for(const[dep,s,p]of list){
    const e=s.EM[p.ei];if(!e)continue;
    const fx=s.fx,ref=(e.model||'').toLowerCase(),ent=fx.spr&&fx.spr[ref];
    const t=p.age/p.life;
    let a=p.a0;
    if(p.fade){const den=Math.max(0.001,p.life-p.fadedelay);let fd=1-(p.age-p.fadedelay)/den;if(fd>1)fd=1;if(fd<0)fd=0;a=p.a0*fd;}
    if(p.fadein>0&&p.age<p.fadein)a=p.a0*(p.age/p.fadein);
    if(p.flick)a*=Math.random();
    if(p.vol&&p.v)a=p.v.d;
    if(a<=0.01)continue;
    const fr=pframe(fx,e,ref,p.age,s.effT);
    const T=ent?texFor(fx,ref,fr):null;
    if(T&&!T.ok)continue;                                  // still decoding
    q.length=0;
    if(!quadFor(s,p,e,ent,a,q,ax))continue;
    let cr=p.r,cg=p.g,cb=p.b;
    if(ent&&ent.rgbvertex===false&&!p.vol){cr=cg=cb=1;}
    if(p.vol&&p.v){const j=p.v.cj;cr*=j;cg*=j;cb*=j;}
    const key=(T?ref+'#'+fr:'')+'|'+(p.additive?1:0);
    if(!run||run.key!==key){run={key:key,tex:T?T.tex:null,add:p.additive,start:V.length/9,n:0};runs.push(run);}
    const al=Math.min(1,a);
    const uv=[[0,0],[1,0],[0,1],[1,1]];
    for(const k of[0,1,2,1,3,2]){const c=q[k];V.push(c[0],c[1],c[2],uv[k][0],uv[k][1],cr,cg,cb,al);}
    run.n+=6;
  }
  ssQuads(ax,V,runs);
  if(!V.length)return;
  gl.useProgram(EMX.prog);gl.uniformMatrix4fv(EMX.prog.u.uVP,false,vp);
  gl.bindVertexArray(EMX.vao);gl.bindBuffer(gl.ARRAY_BUFFER,EMX.buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STREAM_DRAW);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE0);gl.uniform1i(EMX.prog.u.uTex,0);
  let lastAdd=null;
  for(const r of runs){
    if(r.add!==lastAdd){lastAdd=r.add;
      if(r.add)gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE);else gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);}
    gl.uniform1i(EMX.prog.u.uUseTex,r.tex?1:0);
    if(r.tex)gl.bindTexture(gl.TEXTURE_2D,r.tex);
    gl.drawArrays(gl.TRIANGLES,r.start,r.n);
  }
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.depthMask(true);
}
EMX.step=advance;EMX.mk=mkInst;EMX.tick=emxTick;EMX.draw=emxDraw;EMX.refresh=refresh;EMX.reset=resetInst;EMX.animStart=animStart;

// =============================================================================
//  [11] PAGE HOOKS
// =============================================================================
// hooks into the page
{
  const _drawSelection=drawSelection;
  drawSelection=function(vp){_drawSelection(vp);try{emxDraw(vp);}catch(err){console.error(err);EMX.fail=true;}};
  const _actT=actTick;
  actTick=function(now){const a=_actT(now);let b=false;try{b=emxTick(now);}catch(err){console.error(err);}return a||b;};
  // a hidden gem (Simulate's "hide gem"): the model isn't drawn, as while an actor is posed
  const _aiHid=aiHid,_aiHidM=aiHidM;
  aiHid=function(ei){return _aiHid(ei)||EMX.gem.has(entKey(ei));};
  aiHidM=function(m){return _aiHidM(m)||(!modIsMap(m)&&EMX.gem.has('m'+m.id));};
}

// =============================================================================
//  [12] SIMULATE ANIMATIONS
// =============================================================================
// SIMULATE: the animations of the selected model
// The one model selected (alone) that has effects: {key, ei|m, s} or null.
function emFocus(){
  try{
    if(!MAP||selAll().n>1||(typeof simpleModels!=='undefined'&&simpleModels))return null;
    const mo=MOD.ents[MOD.sel];let key=null,M=null,rows=null,kvl=null,ref=null;
    if(mo&&!modIsMap(mo)){
      if(mo.del)return null;
      const p=modTik(mo),R=p&&MOD.mr&&MOD.mr.get(p);if(!R||!R.M||!R.M.fx)return null;
      key='m'+mo.id;M=R.M;rows=modInst(mo);kvl={};for(const[k,v]of mo.kv){const kl=k.toLowerCase();if(!(kl in kvl))kvl[kl]=v;}
      ref={m:mo};
    }else{
      const ei=mo?mo.ei:selFocusEnt();if(!(ei>0)||!MAP.ents[ei])return null;
      const X=ENTS[ei];if(!X||X.model<0||!MODELS[X.model])return null;
      const R=MODELS[X.model];if(!R.M||!R.M.fx)return null;
      const mm=MOD.ents.find(q=>q.ei===ei);if(mm&&mm.del)return null;
      key=entKey(ei);M=R.M;rows=instRows(X);kvl=MAP.ents[ei].kvl;ref={ei:ei};
      if(mm&&modEdited(mm)){const p=modTik(mm),R2=p&&MOD.mr&&MOD.mr.get(p);if(R2&&R2.M&&R2.M.fx){M=R2.M;rows=modInst(mm);}}
    }
    return Object.assign({key:key,M:M,rows:rows,kvl:kvl},ref);
  }catch(_e){return null;}
}
window.emFocus=emFocus;
// the running state of the focused model, made at once if the range left it out
function focusInst(f){
  let s=EMX.inst.get(f.key);
  if(s&&s.M!==f.M){EMX.inst.delete(f.key);s=null;}
  if(!s){
    s=mkInst(f.key,f.M,f.rows,[f.rows[3],f.rows[7],f.rows[11]],f.kvl,false);EMX.inst.set(f.key,s);
    if(!s.dormant){fireInitFx(s);prewarm(s);}
  }
  return s;
}
function gemBtnSync(f){
  const b=$('bFxGem');if(!b)return;
  const on=f&&EMX.gem.has(f.key);b.classList.toggle('on',!!on);
}
function emPanel(f){
  const sec=$('simFx');if(!sec)return;
  const prev=EMX.sel;EMX.sel=f?{key:f.key}:null;
  if(!f){emMenuClose();return;}
  if(!prev||prev.key!==f.key){EMX.sim.pick.has(f.key)||0;}
  const fx=f.M.fx,s=focusInst(f);
  const A=s.anim,lbl=sec.querySelector('#fxAnimBtn .albl');
  lbl.textContent=A?A.n:'— choose an animation —';
  $('bFxPlay').disabled=!fx.an.length;
  $('bFxPlay').innerHTML=(A&&A.playing?'&#10074;&#10074; Pause':'&#9654; Play');
  $('bFxLoop').classList.toggle('on',EMX.sim.loop);
  $('bFxReset').disabled=false;
  const sc=$('fxScrub');sc.max=String(Math.max(0,(A?A.fr:1)-1));sc.value=String(A?Math.min(A.cur,A.fr-1):0);
  sc.disabled=!A||A.fr<2;
  $('fxFrLab').textContent='frame '+(A?A.cur:0);
  $('fxSpeed').value=String(EMX.sim.spd);$('fxFps').textContent=String(EMX.sim.spd);
  gemBtnSync(f);
  if(fx.ss&&!fx.em.length){$('fxSum').textContent='This model animates by itself, as in the game: its shader cycles the flame pictures. Show > Simple models draws it still.';return;}
  const n=fx.em.filter(e=>!e.animfx).length,run=s.act.filter((x,i)=>x&&!s.EM[i].animfx).length;
  const names=fx.an.map(a=>a.n);
  $('fxSum').textContent=(A?'Playing '+A.n+(A.fx?'':' (no effects of its own)')+'. ':'')+
    (n?run+' of '+n+' continuous emitter'+(n===1?' is':'s are')+' running'+(run<n?' (an animation such as start turns the rest on)':''):'This model only has one-shot effects: choose an animation (start) and press Play')+
    '\n'+s.parts.length+' particles live'+(fx.dd?'. The game never draws this model itself, only its effects (hide gem hides it here)':'');
}
function emPanelRefresh(){const f=emFocus();if(f&&$('simFx')&&$('simFx').style.display!=='none')emPanel(f);}
window.emPanel=emPanel;
function emMenuClose(){
  const S=EMX.sim;
  if(S.el){S.el.remove();S.el=null;}if(S.back){S.back.remove();S.back=null;}
  S.body=S.search=null;S.rows=[];S.hot=-1;S.open=false;
  const bt=$('fxAnimBtn');if(bt)bt.classList.remove('on');
  document.removeEventListener('keydown',menuKeys,true);
}
function menuKeys(ev){
  const S=EMX.sim;if(!S.el)return;
  if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();emMenuClose();return;}
  if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();ev.stopImmediatePropagation();
    const n=S.rows.length;if(!n)return;S.hot=(S.hot+(ev.key==='ArrowDown'?1:-1)+n)%n;menuHi();return;}
  if(ev.key==='Enter'){ev.preventDefault();ev.stopImmediatePropagation();if(S.hot>=0&&S.rows[S.hot])S.rows[S.hot].go();return;}
  ev.stopPropagation();
}
function menuHi(){
  const S=EMX.sim;S.rows.forEach((r,i)=>r.el.classList.toggle('hot',i===S.hot));
  if(S.hot>=0&&S.rows[S.hot])S.rows[S.hot].el.scrollIntoView({block:'nearest'});
}
function menuRender(f){
  const S=EMX.sim;if(!S.el)return;
  const fx=f.M.fx,q=(S.search.value||'').trim().toLowerCase();
  S.body.innerHTML='';S.rows=[];
  fx.an.forEach((a,i)=>{
    if(q&&a.n.toLowerCase().indexOf(q)<0)return;
    const d=document.createElement('div');d.className='amItem';
    const l=document.createElement('span');l.className='lbl';l.textContent=a.n;d.appendChild(l);
    const c=document.createElement('span');c.className='cnt';c.textContent=a.fx?'effects':'no effects';d.appendChild(c);
    d.title=a.n+' ('+a.fr+' frame'+(a.fr===1?'':'s')+')';
    const go=()=>{emMenuClose();pickAnim(i);};
    d.onclick=ev=>{ev.stopPropagation();go();};
    d.onmousemove=()=>{const k=S.rows.findIndex(r=>r.el===d);if(S.hot!==k){S.hot=k;menuHi();}};
    S.body.appendChild(d);S.rows.push({el:d,go:go});
  });
  if(!S.rows.length){const m=document.createElement('div');m.className='amNote';m.textContent=fx.an.length?'no animation matches "'+q+'"':'this model has no animations';S.body.appendChild(m);}
}
function menuPlace(){
  const S=EMX.sim,el=S.el;if(!el)return;
  const r=$('fxAnimBtn').getBoundingClientRect(),vw=window.innerWidth,vh=window.innerHeight,W=el.getBoundingClientRect().width||300;
  let left=r.left-6-W;if(left<4)left=Math.min(r.right+6,Math.max(4,vw-4-W));
  el.style.left=left+'px';el.style.maxHeight=(vh-8)+'px';
  const hh=Math.min(el.getBoundingClientRect().height,vh-8);
  el.style.top=Math.max(4,Math.min(r.top,vh-4-hh))+'px';
}
function emMenuOpen(){
  const f=emFocus();if(!f)return;emMenuClose();
  const S=EMX.sim;
  S.back=document.createElement('div');S.back.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:70';
  S.back.onclick=ev=>{if(!S.el||!S.el.contains(ev.target))emMenuClose();};
  document.body.appendChild(S.back);
  const el=S.el=document.createElement('div');el.className='amPanel';
  const h=document.createElement('div');h.className='amHead';
  const t=document.createElement('span');t.className='amPathTxt';t.textContent=f.M.fx.an.length+' animations';h.appendChild(t);el.appendChild(h);
  const se=S.search=document.createElement('input');se.className='amSearch';se.type='text';se.spellcheck=false;se.autocomplete='off';
  se.placeholder='search animations…';se.oninput=()=>{S.hot=-1;menuRender(f);menuPlace();};el.appendChild(se);
  S.body=document.createElement('div');S.body.className='amBody';el.appendChild(S.body);
  el.addEventListener('mousedown',ev=>{if(ev.target===se||ev.target===S.body)return;ev.preventDefault();});
  S.back.appendChild(el);S.open=true;
  $('fxAnimBtn').classList.add('on');
  document.addEventListener('keydown',menuKeys,true);
  menuRender(f);menuPlace();se.focus();
}
function pickAnim(i){
  const f=emFocus();if(!f)return;
  const s=focusInst(f);
  EMX.sim.pick.set(f.key,i);
  // choosing shows the animation at its first frame, paused: Play runs it
  s.anim={i:i,n:s.fx.an[i].n,fx:s.fx.an[i].fx,fr:Math.max(1,s.fx.an[i].fr|0),ft:s.fx.an[i].ft||0.1,t:0,cur:0,fps:EMX.sim.spd,playing:false,done:false,idle:true};
  emPanel(f);requestDraw();
}
function playBtn(){
  const f=emFocus();if(!f)return;
  const s=focusInst(f),A=s.anim;
  if(!A){flash('Choose an animation first (start, stop, ...)');return;}
  if(A.playing){A.playing=false;}
  else{
    if(A.idle||A.done||A.t>=A.fr-1){if(s.dormant)wakeDormant(s);animStart(s,A.i,EMX.sim.spd);}
    else A.playing=true;
  }
  emPanel(f);requestDraw();
}
function resetBtn(){
  const f=emFocus();if(!f)return;
  const s=focusInst(f);
  resetInst(s);
  emPanel(f);requestDraw();
}
function wire(){
  if(!$('simFx')||$('simFx')._wired)return;$('simFx')._wired=true;
  $('fxAnimBtn').onclick=()=>{EMX.sim.open?emMenuClose():emMenuOpen();};
  $('bFxPlay').onclick=playBtn;
  $('bFxLoop').onclick=()=>{EMX.sim.loop=!EMX.sim.loop;try{localStorage.setItem(LS_LOOP,EMX.sim.loop?'on':'off');}catch(_e){}emPanelRefresh();};
  $('bFxReset').onclick=resetBtn;
  $('fxScrub').oninput=()=>{
    const f=emFocus();if(!f)return;const s=focusInst(f),A=s.anim;if(!A)return;
    A.playing=false;A.t=+$('fxScrub').value;A.cur=A.t;$('fxFrLab').textContent='frame '+A.cur;};
  $('fxSpeed').oninput=()=>{EMX.sim.spd=+$('fxSpeed').value;$('fxFps').textContent=String(EMX.sim.spd);
    const f=emFocus();if(f){const A=focusInst(f).anim;if(A)A.fps=EMX.sim.spd;}};
  $('bFxGem').onclick=()=>{
    const f=emFocus();if(!f)return;
    if(EMX.gem.has(f.key))EMX.gem.delete(f.key);else EMX.gem.add(f.key);
    gemBtnSync(f);
    try{rebuildModels();rebuildSelection();}catch(err){console.error(err);}
    requestDraw();};
}
wire();
window.emWire=wire;

// =============================================================================
//  [13] EMITTERS OFF AND EXPLODERS
// =============================================================================
// Selection > Emitters off, and an exploder's fire
// The button sits after Reset exploder; on (green) it holds for every exploder in the map
// until it is turned off.
function offSync(){
  const b=$('bExpEmOff');if(!b)return;
  b.classList.toggle('on',EMX.off);
  b.title=EMX.off?'Emitters are off for every exploder in this map: its $exploderfire models don\'t play their effects. Click to turn them back on'
    :'Turn this on to set exploders off without their emitters (the $exploderfire models\' fire, smoke and sparks). It stays on for every exploder in the map until you turn it off';
}
window.emOffClick=function(){EMX.off=!EMX.off;offSync();flash(EMX.off?'Emitters off: exploders go off without their fire and smoke':'Emitters on: an exploder\'s fire plays when it goes off');};
window.emOffSync=offSync;
// an $exploderfire going off: global/model.scr spawns its model at its origin, plays "start"
// and 3 seconds later "stop" and deletes it
window.emxFire=function(ei,set){
  if(EMX.off||(typeof simpleModels!=='undefined'&&simpleModels))return false;
  const X=ENTS[ei];if(!X||X.model<0||!MODELS[X.model])return false;
  const M=MODELS[X.model].M;if(!M||!M.fx)return false;
  const rows=instRows(X),org=[rows[3],rows[7],rows[11]];
  const key='x'+set+'_'+ei;
  const s=mkInst(key,M,rows,org,MAP.ents[ei].kvl,true);s.set=set;s.until=3;
  const si=M.fx.an.findIndex(a=>a.n==='start');
  fireInitFx(s);
  if(si>=0)animStart(s,si);
  EMX.inst.set(key,s);requestDraw();return true;
};
window.emxClearSet=function(set){for(const[k,s]of [...EMX.inst])if(s.transient&&s.set===set)EMX.inst.delete(k);requestDraw();};
// =============================================================================
//  [14] FUNC BEAM
// =============================================================================
// func_beam: a beam drawn from its origin to its endpoint
// The game's beam (FuncBeam, beam.cpp; drawn by cgame's CG_Beam) is a strip of "beamshader"
// (additive: its colour times its alpha is added to what is behind it) from the origin to the
// "endpoint" (or to the origin of its "target"), "scale" wide, cut into "numsegments" pieces that
// the "minoffset" / "maxoffset" of it jump about. A beam is drawn here whatever its START_ON
// flag says, so the map's beams (and a level script's, which the viewer reads) can be seen and
// set up in Editor. A colour of 0 0 0 adds nothing: it is there, but not seen.
const BEAM={prog:null,vao:null,buf:null,idx:null,map:null,fail:false,n:0};
window.BEAM=BEAM;
BEAM.list=()=>beamsNow();
const BVS=`#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol;
uniform mat4 uVP; out vec4 vCol;
void main(){vCol=aCol;gl_Position=uVP*vec4(aPos,1.0);}`;
const BFS=`#version 300 es
precision mediump float; in vec4 vCol; out vec4 o;
void main(){o=vCol;}`;
function beamVec(s,n){
  const a=String(s==null?'':s).trim().split(/\s+/).map(Number);
  return a.length>=n&&a.slice(0,n).every(isFinite)?a.slice(0,n):null;}
function beamNum(s,d){const v=parseFloat(s);return isFinite(v)?v:d;}
// every func_beam as it stands now: the map's own (not Modify's changed ones), then Modify's rows
function beamsNow(){
  const out=[];
  if(typeof MAP==='undefined'||!MAP||typeof ENTS==='undefined'||!ENTS)return out;
  if(BEAM.map!==MAP){BEAM.map=MAP;BEAM.idx=[];
    for(let ei=1;ei<MAP.ents.length;ei++)if(String(MAP.ents[ei].kvl.classname||'').toLowerCase()==='func_beam')BEAM.idx.push(ei);}
  const tgt=name=>{
    if(!name)return null;
    for(const ti of ENTS.tn.get(name)||[]){const Y=ENTS[ti];if(Y&&Y.anchor)return Y.anchor;}
    for(const m of MOD.ents)if(!m.del&&modKv(m,'targetname')===name)return modOrigin(m);
    return null;};
  const add=(k,org,key)=>{
    const end=beamVec(k.endpoint,3)||tgt(k.target);
    if(!end)return;
    const d=Math.hypot(end[0]-org[0],end[1]-org[1],end[2]-org[2]);
    if(d<0.5)return;
    out.push({k:k,org:org,end:end,len:d,key:key});};
  const rows=new Set();for(const m of MOD.ents)if(m.ei!=null)rows.add(m.ei);
  for(const ei of BEAM.idx){
    if(rows.has(ei))continue;
    const X=ENTS[ei];if(!X||!X.anchor||!entVisible(ei))continue;
    add(MAP.ents[ei].kvl,X.anchor,ei);}
  MOD.ents.forEach((m,i)=>{
    if(modCls(m)!=='func_beam'||!modDrawn(i))return;
    add(modKvl(m),modOrigin(m),'m'+m.id);});
  return out;}
function beamGlInit(){
  if(BEAM.prog)return true;
  if(BEAM.fail)return false;
  try{
    BEAM.prog=compile(BVS,BFS);
    BEAM.vao=gl.createVertexArray();BEAM.buf=gl.createBuffer();
    gl.bindVertexArray(BEAM.vao);gl.bindBuffer(gl.ARRAY_BUFFER,BEAM.buf);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,28,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,28,12);
    gl.bindVertexArray(null);
    return true;
  }catch(err){console.error(err);BEAM.prog=null;BEAM.fail=true;return false;}}
// a small repeatable "random" for the jumps of a beam's pieces (so they don't shimmer)
function beamRnd(seed){const x=Math.sin(seed*12.9898+78.233)*43758.5453;return x-Math.floor(x);}
function beamDraw(vp){
  if(!gl||BEAM.fail||(typeof simpleModels!=='undefined'&&simpleModels))return;
  const list=beamsNow();BEAM.n=list.length;
  if(!list.length||!beamGlInit())return;
  const cp=cam.pos,V=[];
  list.forEach((b,bi)=>{
    const k=b.k;
    const col=beamVec(k.color,3)||[1,1,1];
    const a0=Math.max(0,Math.min(1,beamNum(k.alpha,1)));
    const a1=k.endalpha!=null&&k.endalpha!==''?Math.max(0,Math.min(1,beamNum(k.endalpha,a0))):a0;
    const w=Math.max(0.2,beamNum(k.scale,1))*2;
    const segs=Math.max(1,Math.min(64,Math.round(beamNum(k.numsegments,1))));
    const mx=Math.max(0,beamNum(k.maxoffset,0)),mn=Math.max(0,Math.min(mx,beamNum(k.minoffset,0)));
    const dx=(b.end[0]-b.org[0])/b.len,dy=(b.end[1]-b.org[1])/b.len,dz=(b.end[2]-b.org[2])/b.len;
    // two vectors across the beam, to jump a piece's joint sideways
    let ux=-dy,uy=dx,uz=0;let ul=Math.hypot(ux,uy);if(ul<1e-4){ux=1;uy=0;ul=1;}ux/=ul;uy/=ul;
    const vx=dy*uz-dz*uy,vy=dz*ux-dx*uz,vz=dx*uy-dy*ux;
    const pts=[];
    for(let i=0;i<=segs;i++){
      const t=i/segs;let p=[b.org[0]+(b.end[0]-b.org[0])*t,b.org[1]+(b.end[1]-b.org[1])*t,b.org[2]+(b.end[2]-b.org[2])*t];
      if(i>0&&i<segs&&mx>0){
        const o1=(mn+(mx-mn)*beamRnd(bi*97+i))*(beamRnd(bi*31+i*7)<0.5?-1:1),o2=(mn+(mx-mn)*beamRnd(bi*53+i*3))*(beamRnd(bi*17+i*5)<0.5?-1:1);
        p=[p[0]+ux*o1+vx*o2,p[1]+uy*o1+vy*o2,p[2]+uz*o1+vz*o2];}
      pts.push(p);}
    for(let i=0;i<segs;i++){
      const A=pts[i],B=pts[i+1];
      const ex=B[0]-A[0],ey=B[1]-A[1],ez=B[2]-A[2];
      const mxp=(A[0]+B[0])/2-cp[0],myp=(A[1]+B[1])/2-cp[1],mzp=(A[2]+B[2])/2-cp[2];
      let sx=ey*mzp-ez*myp,sy=ez*mxp-ex*mzp,sz=ex*myp-ey*mxp;
      const sl=Math.hypot(sx,sy,sz);if(sl<1e-6)continue;
      const f=w/2/sl;sx*=f;sy*=f;sz*=f;
      const ta=a0+(a1-a0)*(i/segs),tb=a0+(a1-a0)*((i+1)/segs);
      const v=[[A[0]-sx,A[1]-sy,A[2]-sz,ta],[A[0]+sx,A[1]+sy,A[2]+sz,ta],[B[0]-sx,B[1]-sy,B[2]-sz,tb],[B[0]+sx,B[1]+sy,B[2]+sz,tb]];
      for(const q of[0,1,2,1,3,2]){const c=v[q];V.push(c[0],c[1],c[2],col[0],col[1],col[2],c[3]);}}
  });
  if(!V.length)return;
  gl.useProgram(BEAM.prog);gl.uniformMatrix4fv(BEAM.prog.u.uVP,false,vp);
  gl.bindVertexArray(BEAM.vao);gl.bindBuffer(gl.ARRAY_BUFFER,BEAM.buf);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(V),gl.STREAM_DRAW);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE);
  gl.drawArrays(gl.TRIANGLES,0,V.length/7);
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.depthMask(true);
}
{
  const _dsBeam=drawSelection;
  drawSelection=function(vp){_dsBeam(vp);try{beamDraw(vp);}catch(err){console.error(err);BEAM.fail=true;}};
}
})();
