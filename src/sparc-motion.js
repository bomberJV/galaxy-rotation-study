import { tracerPosition } from './sparc-scene.js';

export const REPLAY_MS = 8000;
export function lapComparison(point, progress=1) {
  const fraction=Math.max(0,Math.min(1,Number(progress)||0));
  return {observed:fraction,baryonic:point.observed>0?fraction*point.baryonic/point.observed:0};
}
export function orbitMarkup(point) {
  const modelLaps=lapComparison(point).baryonic.toFixed(2);
  return `<div class="clock-actions" data-js-control hidden>
    <button type="button" id="orbit-play" class="clock-button">Start the clock</button>
    <label class="time-scrub" for="orbit-time">Elapsed <output id="orbit-progress">0%</output>
    <input id="orbit-time" type="range" min="0" max="1000" step="1" value="0" aria-label="Elapsed fraction of one measured lap"></label>
    </div><p id="orbit-status" role="status" class="sr-only"></p>
    <div class="race-result" id="orbit-result" aria-live="polite"><span>One measured lap</span><strong>${modelLaps} model laps</strong><p>${point.observed.toFixed(1)} km/s measured · ${point.baryonic.toFixed(1)} km/s predicted</p></div>`;
}

export function createMotion(scope, env=globalThis) {
  const $=s=>scope.querySelector(s), root=$('[data-sparc-bridge]');
  const doc=root?.ownerDocument || env.document, media=env.matchMedia?.('(prefers-reduced-motion: reduce)');
  let point=null, progress=0, playing=false, paused=false, active=true, destroyed=false, finished=false;
  let frame=null, last=null, lastPaint=-Infinity;
  let orbitVisible=!env.IntersectionObserver;
  const reduced=()=>!!media?.matches;
  const wanted=()=>!destroyed && active && !paused && !reduced() && !doc?.hidden && playing && orbitVisible;
  const cleanups=[];
  function bind(node,event,fn){node?.addEventListener?.(event,fn);cleanups.push(()=>node?.removeEventListener?.(event,fn));}
  function paint() {
    if(!point)return;
    const laps=lapComparison(point,progress);
    for(const kind of ['observed','baryonic']){
      const pos=tracerPosition(laps[kind]);
      $(`[data-tracer="${kind}"]`)?.setAttribute('transform',`translate(${pos.x} ${pos.y})`);
      $(`[data-trail="${kind}"]`)?.setAttribute('stroke-dasharray',`${Math.min(1,laps[kind])} 1`);
      const label=$(`[data-laps="${kind}"]`);if(label)label.textContent=`${laps[kind].toFixed(2)} laps`;
    }
    const slider=$('#orbit-time'), percent=Math.round(progress*100);
    if(slider){slider.value=String(Math.round(progress*1000));slider.setAttribute('aria-valuetext',`${percent} percent, ${laps.observed.toFixed(2)} measured laps, ${laps.baryonic.toFixed(2)} predicted laps`);}
    const output=$('#orbit-progress');if(output)output.textContent=percent+'%';
  }
  function controls() {
    const play=$('#orbit-play'), toggle=$('#motion-toggle'), status=$('#orbit-status');
    root.dataset.motion=reduced()?'reduced':paused?'paused':'running';
    root.dataset.clock=progress===1?'complete':playing?'playing':progress>0?'paused':'ready';
    if(progress===1)finished=true;
    if(finished)root.dataset.explored='true';
    if(toggle){toggle.textContent=reduced()?'Reduced motion':paused?'Resume motion':'Pause motion';toggle.disabled=reduced();toggle.setAttribute('aria-pressed',String(paused||reduced()));}
    if(play)play.textContent=reduced()?'Show result':playing&&!paused?'Pause clock':progress===1?'Replay the lap':progress===0?'Start the clock':'Resume clock';
    const result=$('#orbit-result');
    if(result)result.hidden=progress!==1;
    if(status)status.textContent=progress===1?'One measured lap complete.':playing&&!paused?'Clock running.':progress===0?'Both markers are at the starting line.':'Clock paused.';
  }
  function schedule(){
    if(!wanted()){if(frame!==null)env.cancelAnimationFrame?.(frame);frame=null;last=null;return;}
    if(frame===null&&env.requestAnimationFrame)frame=env.requestAnimationFrame(tick);
  }
  function tick(now){
    frame=null;if(!wanted()){last=null;return;}
    const dt=last===null?0:Math.min(100,Math.max(0,now-last));last=now;
    if(playing&&orbitVisible){
      progress=Math.min(1,progress+dt/REPLAY_MS);
      if(progress>=1){playing=false;paint();controls();}
    }
    if(now-lastPaint>=1000/30){
      if(playing&&orbitVisible)paint();lastPaint=now;
    }
    schedule();
  }
  bind($('#motion-toggle'),'click',()=>{paused=!paused;controls();schedule();});
  bind($('#orbit-play'),'click',()=>{
    if(reduced()){progress=1;playing=false;}
    else if(playing&&!paused)playing=false;
    else {if(progress===1)progress=0;paused=false;playing=true;}
    paint();controls();schedule();
  });
  bind($('#orbit-time'),'input',e=>{progress=Math.max(0,Math.min(1,Number(e.target.value)/1000));playing=false;paint();controls();schedule();});
  bind(doc,'visibilitychange',schedule);
  bind(media,'change',()=>{if(reduced())playing=false;controls();schedule();});
  const observer=env.IntersectionObserver?new env.IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.target.id==='orbit-stage')orbitVisible=entry.isIntersecting;
    schedule();
  },{threshold:.01}):null;
  if($('#orbit-stage'))observer?.observe($('#orbit-stage'));
  return {
    update(next){
      if(point && point.radius===next.radius && point.baryonic===next.baryonic && point.observed===next.observed)return;
      point=next;playing=false;progress=finished?1:0;
      const result=$('#orbit-result');
      if(result)result.innerHTML=`<span>At ${point.radius} kpc from the centre</span><strong>1 lap <i>/</i> ${lapComparison(point).baryonic.toFixed(2)} laps</strong><p>${point.observed.toFixed(1)} km/s measured · ${point.baryonic.toFixed(1)} km/s predicted</p>`;
      paint();controls();schedule();
    },
    setActive(value){active=!!value;if(!active)playing=false;controls();schedule();},
    destroy(){destroyed=true;schedule();observer?.disconnect();for(const cleanup of cleanups)cleanup();}
  };
}

