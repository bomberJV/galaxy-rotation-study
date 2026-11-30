import { VOLUME_DATA } from './sparc-volume-data.js';

const DEG = Math.PI / 180;
// One optical model for the live canvas and the baked mobile light fields.
export const VOLUME_OPTICS = {
  samples:48500, palette:['#5789c4','#9bcaf1','#e1edff','#f7e4c9','#ecb57e','#74c5d2'],
  diffuseOpacity:.054, pointOpacity:.85, flareOpacity:.92, pointFloor:.44, flareRadius:2.7,
  flareCore:.12, flareShoulder:.29, flareShoulderOpacity:116/255, bloomOpacity:.68, bloomBlur:4
};
// At phone scale the full-field bloom spreads isolated knots into adjacent
// dust lanes. Give compact samples their light directly. Flares keep their
// own small radial profiles in both the canvas and the attachment.
export const PHONE_OPTICS = {
  ...VOLUME_OPTICS, diffuseOpacity:.068, pointOpacity:1, pointFloor:.47,
  pointSizeScale:1.12, bloomOpacity:0, bloomBlur:0
};
const inks = VOLUME_OPTICS.palette;

function randomSource(seed) {
  return () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return (seed+.5)/4294967296; };
}

export function sampleSky() {
  const rng=randomSource(592817);
  return Array.from({length:100},()=>[rng(),rng(),.28+rng()**4*.9]);
}

// Each point represents sampled display light. Keep its location stable while
// the camera moves. The assumed heights are independent of the survey pixels.
export function sampleVolume(rgba, side, config, count=VOLUME_OPTICS.samples) {
  const cdf = new Float64Array(side*side);
  let total=0;
  for (let i=0;i<cdf.length;i++) {
    const off=i*4;
    const light=(.26*rgba[off]+.50*rgba[off+1]+.24*rgba[off+2])/255;
    total+=light**1.32;
    cdf[i]=total;
  }
  if (!total) throw new Error('Empty survey light map');
  const rng=randomSource(20261125+config.tile);
  const groups=Array.from({length:inks.length*3},()=>[]);
  const sightlineSlope=Math.tan(config.inclination*DEG);
  for (let i=0;i<count;i++) {
    const pick=rng()*total;
    let lo=0,hi=cdf.length-1;
    while(lo<hi){const mid=(lo+hi)>>>1;if(cdf[mid]<=pick)lo=mid+1;else hi=mid;}
    const x=((lo%side+rng())/side-.5)*2;
    const diskPlaneY=((Math.floor(lo/side)+rng())/side-.5)*2;
    const central=Math.exp(-(x*x+diskPlaneY*diskPlaneY)/.03);
    const color=lo*4,r=rgba[color],g=rgba[color+1],b=rgba[color+2];
    const dwarf=config.tile>=2;
    const thickness=dwarf?.060:(.028+.067*central);
    const u=rng()-.5;
    const z=-Math.sign(u)*Math.log(1-2*Math.abs(u))*thickness;
    // Move in three dimensions along the observed line of sight. The
    // projected minor-axis coordinate stays diskPlaneY * cos(inclination).
    const y=diskPlaneY+z*sightlineSlope;
    const tone=rng();
    let ink=2;
    if(r>b*1.07 && r>g*.91)ink=tone<.55?4:3;
    else if(b>r*1.18)ink=tone<.49?0:tone<.87?1:2;
    else if(g>r*1.19 && g>b*1.04)ink=5;
    else if(tone<.45)ink=3;
    const tier=rng(), diffuse=tier<.73, beacon=tier>.997;
    const size=diffuse?.0034+rng()*.006:beacon?.0044+rng()*.004:.0015+rng()**3*.0033;
    groups[ink+(beacon?2:diffuse?0:1)*inks.length].push(x,y,z,size);
  }
  return groups.map(points=>Float32Array.from(points));
}

// The observed view is effectively orthographic. As the observer moves closer
// on an orbit, near and far points separate in size and in angular position.
export function projectVolumePoint(x,y,z,camera,out=[]) {
  const across=x*camera.cosYaw-y*camera.sinYaw, along=x*camera.sinYaw+y*camera.cosYaw;
  const vertical=along*camera.cosTilt-z*camera.sinTilt;
  const depth=along*camera.sinTilt+z*camera.cosTilt;
  const perspective=1/(1-depth*camera.inverseDistance);
  out[0]=(across*camera.cosRoll-vertical*camera.sinRoll)*perspective;
  out[1]=(across*camera.sinRoll+vertical*camera.cosRoll)*perspective;
  out[2]=perspective;
  return out;
}

export function setupSpiral(stage) {
  const $=selector=>stage.querySelector(selector);
  const canvas=$('[data-spiral-canvas]'), atlas=$('[data-light-maps]');
  const controls=$('.volume-controls'), toggle=$('[data-spiral-toggle]');
  const doc=stage.ownerDocument, win=doc.defaultView, ctx=canvas.getContext('2d');
  if(!ctx)return null;
  const source=doc.createElement('canvas'), reader=source.getContext('2d',{willReadFrequently:true});
  const glow=doc.createElement('canvas'), blur=glow.getContext('2d');
  if(!reader || !blur)return null;
  const preference=win.matchMedia('(prefers-reduced-motion: reduce)');
  const events=new win.AbortController(), options={signal:events.signal};
  const views=Array.from(controls.querySelectorAll('[data-camera]'));
  // The website normally tints canvas ink and gradient stops for each theme.
  // These luminosities belong to the survey image, including its flare sprites.
  const surveyColors=typeof pageTheme==='undefined'?draw=>draw():pageTheme.untinted;
  // A small radial sprite is used only for a few exceptionally bright samples.
  const flares=surveyColors(()=>inks.map(color=>{
    const sprite=doc.createElement('canvas');sprite.width=sprite.height=32;
    const brush=sprite.getContext('2d'), gradient=brush.createRadialGradient(16,16,0,16,16,16);
    gradient.addColorStop(0,'#fffffc');gradient.addColorStop(VOLUME_OPTICS.flareCore,color);
    gradient.addColorStop(VOLUME_OPTICS.flareShoulder,color+Math.round(255*VOLUME_OPTICS.flareShoulderOpacity).toString(16));gradient.addColorStop(1,color+'00');
    brush.fillStyle=gradient;brush.fillRect(0,0,32,32);return sprite;
  }));
  const cache=new Map(), projected=new Float64Array(3);
  const phoneView=win.matchMedia('(max-width:760px), (pointer:coarse) and (max-height:540px)');
  const bar=$('[data-volume-bar]');
  let id='NGC3198', groups=null, width=0,height=0,dpr=1, tilt=0,yaw=0,roll=0;
  let phase=0, blend=0, baseTilt=0, manual=false, drag=null;
  let request=null, last=null, ready=false, opening=true, active=true, visible=true, paused=preference.matches;
  const sky=sampleSky();

  function oriented() {
    const config=VOLUME_DATA[id];
    yaw=0;tilt=config.inclination*DEG;roll=Math.atan2(-Math.cos(config.pa*DEG),-Math.sin(config.pa*DEG));
    phase=0;baseTilt=tilt;blend=0;manual=false;
  }
  function setPreset(mode) {
    oriented();
    if(mode!=='sky'){tilt=(mode==='edge'?90:0)*DEG;roll=-.2;blend=1;manual=true;}
    paused=true;paint();sync();
    for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.camera===mode));
  }
  function clearPreset(){for(const b of views)b.setAttribute('aria-pressed','false');}
  function paint(){
    if(!groups || !width || !height)return;
    surveyColors(paintVolume);
  }
  function paintVolume(){
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const small=win.matchMedia('(max-width:760px)').matches, cx=width*(small?.5:.51),cy=height*(small?.50:.47);
    const scale=Math.min(width*(small?.54:.50),height*(small?.52:.63));
    const optics=phoneView.matches ? PHONE_OPTICS : VOLUME_OPTICS;
    const opacities=[optics.diffuseOpacity,optics.pointOpacity,optics.flareOpacity];
    const camera={sinTilt:Math.sin(tilt),cosTilt:Math.cos(tilt),sinYaw:Math.sin(yaw),cosYaw:Math.cos(yaw),
      sinRoll:Math.sin(roll),cosRoll:Math.cos(roll),inverseDistance:blend*.26};
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.52;ctx.fillStyle='#96aac0';
    for(const [x,y,s] of sky)ctx.fillRect(x*width,y*height,s,s);
    ctx.globalCompositeOperation='lighter';
    for(let ink=0;ink<groups.length;ink++){
      const p=groups[ink],tone=ink%inks.length,tier=Math.floor(ink/inks.length);
      ctx.fillStyle=inks[tone];ctx.globalAlpha=opacities[tier];
      const sizeScale=scale*(tier===1 ? (optics.pointSizeScale || 1) : 1);
      for(let i=0;i<p.length;i+=4){
        projectVolumePoint(p[i],p[i+1],p[i+2],camera,projected);
        const x=projected[0], y=projected[1], k=projected[2];
        const s=Math.max(optics.pointFloor,p[i+3]*sizeScale)*k;
        const px=cx+x*scale,py=cy+y*scale;
        if(tier===2){const radius=s*VOLUME_OPTICS.flareRadius;ctx.drawImage(flares[tone],px-radius,py-radius,2*radius,2*radius);}
        else ctx.fillRect(px-s/2,py-s/2,s,s);
      }
    }
    if(optics.bloomOpacity){
      blur.clearRect(0,0,glow.width,glow.height);
      blur.drawImage(canvas,0,0,glow.width,glow.height);
      ctx.globalAlpha=optics.bloomOpacity;ctx.filter='blur('+optics.bloomBlur+'px)';
      ctx.drawImage(glow,0,0,width,height);ctx.filter='none';
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
    const span=VOLUME_DATA[id].extent<=3?1:5;
    bar.style.width=(span/VOLUME_DATA[id].extent*scale)+'px';
    bar.textContent=span+' kpc';
    stage.dataset.volumeInclination=String(Math.round(tilt/DEG));
  }
  function resize(){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width || !rect.height)return;
    width=rect.width;height=rect.height;
    // Use the native pixel ratio whenever the canvas fits the backing-store budget.
    dpr=Math.min(win.devicePixelRatio||1,3,Math.sqrt(3000000/(width*height)));
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    glow.width=Math.max(1,Math.round(width/3));glow.height=Math.max(1,Math.round(height/3));paint();
  }
  function selectGalaxy(next){
    if(!VOLUME_DATA[next])return;
    const changed=id!==next;
    id=next;
    if(!ready || (!changed && groups))return;
    const config=VOLUME_DATA[id], side=atlas.naturalHeight;
    if(!cache.has(id)){
      source.width=source.height=side;
      reader.drawImage(atlas,config.tile*side,0,side,side,0,0,side,side);
      cache.set(id,sampleVolume(reader.getImageData(0,0,side,side).data,side,config));
    }
    groups=cache.get(id);oriented();clearPreset();
    canvas.setAttribute('aria-label',id.replace(/(\D+)(\d+)/,'$1 $2')+' in three dimensions. Drag or use arrow keys to orbit and tilt.');
    stage.dataset.cloudSubject=id;paint();sync();
  }
  function tick(now){
    request=null;
    if(last===null)last=now;
    const dt=Math.min(100,now-last);
    if(dt>=1000/30){
      last=now;yaw+=dt*.00013;phase+=dt*.00021;blend=Math.min(1,blend+dt*.00038);
      if(!manual){tilt=baseTilt+(.77-baseTilt)*(1-Math.cos(phase))*.95;roll-=dt*.000038;}
      paint();
    }
    request=win.requestAnimationFrame(tick);
  }
  function sync(){
    if(request!==null)win.cancelAnimationFrame(request);
    request=null;last=null;toggle.textContent=paused?'Play orbit':'Pause orbit';toggle.dataset.paused=String(paused);
    toggle.setAttribute('aria-label',toggle.textContent);
    if(ready && active && opening && visible && !paused && !doc.hidden)request=win.requestAnimationFrame(tick);
  }
  function init(){
    if(ready || atlas.naturalWidth!==atlas.naturalHeight*4 || !atlas.naturalHeight)return;
    ready=true;selectGalaxy(id);stage.dataset.spiralReady='true';
    controls.hidden=false;canvas.tabIndex=0;resize();sync();
  }
  function move(dx,dy){
    manual=true;paused=true;blend=1;clearPreset();
    yaw+=dx*.009;tilt=Math.min(Math.PI*.55,Math.max(-Math.PI*.55,tilt+dy*.008));
    paint();sync();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary || e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
  },options);
  canvas.addEventListener('pointermove',e=>{
    if(!drag || drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;move(dx,dy);
  },options);
  canvas.addEventListener('lostpointercapture',()=>{drag=null;},options);
  canvas.addEventListener('keydown',e=>{
    const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
    if(delta){e.preventDefault();move(...delta);}
  },options);
  for(const b of views)b.addEventListener('click',()=>setPreset(b.dataset.camera),options);
  toggle.addEventListener('click',()=>{paused=!paused;if(!paused)clearPreset();sync();},options);
  preference.addEventListener('change',()=>{paused=preference.matches;sync();},options);
  doc.addEventListener('visibilitychange',sync,options);
  const observer=win.IntersectionObserver?new win.IntersectionObserver(([e])=>{visible=e.isIntersecting;sync();}):null;
  observer?.observe(canvas);
  const sizing=win.ResizeObserver?new win.ResizeObserver(resize):null;
  if(sizing)sizing.observe(canvas);else win.addEventListener('resize',resize,options);
  atlas.addEventListener('load',init,options);if(atlas.complete)init();
  return {selectGalaxy,show(value){opening=value;if(value)resize();sync();},
    setActive(value){active=value;sync();},
    destroy(){active=false;sync();observer?.disconnect();sizing?.disconnect();events.abort();}};
}

