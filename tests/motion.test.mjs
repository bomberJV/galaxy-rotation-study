import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { lapComparison, orbitMarkup, createMotion } from '../src/sparc-motion.js';
import {tracerPosition} from '../src/sparc-scene.js';
const curves=JSON.parse(await readFile(new URL('../research/curves.json',import.meta.url),'utf8'));
const point=(id,i)=>({radius:curves[id].r[i],observed:curves[id].v[i],baryonic:curves[id].baryonic[i]});
test('illustrative laps preserve every selected frozen speed ratio, including faster baryonic predictions',()=>{
  for(const c of Object.values(curves))for(let i=0;i<c.r.length;i++)if(c.v[i]>0){
    const p={observed:c.v[i],baryonic:c.baryonic[i]};
    assert.equal(lapComparison(p,.5).baryonic,.5*c.baryonic[i]/c.v[i]);
    assert.equal(lapComparison(p).observed,1);
  }
  assert.ok(lapComparison(point('NGC3198',0)).baryonic>1);
  assert.match(orbitMarkup(point('DDO154',11)),/0\.36 model laps/);
  assert.match(orbitMarkup(point('DDO154',11)),/Start the clock/);
});
test('the two ends of a schematic lap meet',()=>{
  const start=tracerPosition(0,120),end=tracerPosition(1,120);
  assert.ok(Math.hypot(start.x-end.x,start.y-end.y)<1e-9);
});
function harness(reduced=false){
  class Element { constructor(){this.dataset={};this.attributes={};this.listeners=new Map();this.id='';this.writes=0;} setAttribute(k,v){this.attributes[k]=String(v);this.writes++;}addEventListener(k,v){this.listeners.set(k,v);}removeEventListener(k){this.listeners.delete(k);}fire(k,arg={}){this.listeners.get(k)?.(arg);} }
  const nodes=new Map(),$=s=>{if(!nodes.has(s))nodes.set(s,new Element());return nodes.get(s);};
  $('#scene-display').id='scene-display';$('#orbit-stage').id='orbit-stage';
  const doc=new Element();doc.hidden=false;const media=new Element();media.matches=reduced;
  let observer,clock=0,seq=0;const frames=new Map();
  const env={document:doc,matchMedia:()=>media,requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq;},cancelAnimationFrame:id=>frames.delete(id),IntersectionObserver:class {constructor(fn){observer=fn;}observe(){}disconnect(){observer=null;}}};
  const motion=createMotion({querySelector:$},env);motion.update(point('DDO154',11));
  return {$,doc,media,motion,frames,visible:(hero,orbit)=>observer([{target:$('#scene-display'),isIntersecting:hero},{target:$('#orbit-stage'),isIntersecting:orbit}]),step:(ms=40)=>{clock+=ms;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(clock));},click:s=>$(s).fire('click')};
}
test('one animation loop stops offscreen, paused, hidden, closed, and destroyed',()=>{
  const h=harness();assert.equal(h.frames.size,0);
  h.visible(true,false);assert.equal(h.frames.size,0);
  h.visible(true,true);h.click('#orbit-play');assert.equal(h.frames.size,1);
  h.click('#motion-toggle');assert.equal(h.frames.size,0);h.click('#motion-toggle');assert.equal(h.frames.size,1);
  h.doc.hidden=true;h.doc.fire('visibilitychange');assert.equal(h.frames.size,0);
  h.doc.hidden=false;h.doc.fire('visibilitychange');assert.equal(h.frames.size,1);
  h.motion.setActive(false);assert.equal(h.frames.size,0);h.motion.setActive(true);h.click('#orbit-play');assert.equal(h.frames.size,1);
  h.visible(false,false);assert.equal(h.frames.size,0);
  h.visible(true,true);h.motion.destroy();assert.equal(h.frames.size,0);assert.equal(h.doc.listeners.size,0);
});
test('finite replay and keyboard-compatible scrubber share the same clock and preserve ratios',()=>{
  const h=harness();assert.equal(h.$('#orbit-progress').textContent,'0%');assert.equal(h.$('#orbit-result').hidden,true);h.visible(false,true);h.click('#orbit-play');h.step();
  for(let i=0;i<100;i++)h.step();
  assert.equal(h.$('#orbit-progress').textContent,'50%');
  assert.equal(h.$('[data-laps="baryonic"]').textContent,'0.18 laps');
  h.click('#orbit-play');assert.equal(h.frames.size,0);
  h.$('#orbit-time').fire('input',{target:{value:'250'}});
  assert.equal(h.$('[data-laps="observed"]').textContent,'0.25 laps');
  h.click('#orbit-play');h.step();for(let i=0;i<151;i++)h.step();
  assert.equal(h.$('#orbit-progress').textContent,'100%');assert.equal(h.frames.size,0);
  assert.equal(h.$('[data-laps="baryonic"]').textContent,'0.36 laps');
});
test('reduced motion starts at zero, never schedules animation, and supports manual time changes',()=>{
  const h=harness(true);assert.equal(h.$('#orbit-progress').textContent,'0%');h.visible(true,true);assert.equal(h.frames.size,0);
  assert.equal(h.$('#motion-toggle').disabled,true);
  h.$('#orbit-time').fire('input',{target:{value:'500'}});assert.equal(h.$('#orbit-progress').textContent,'50%');
  h.click('#orbit-play');assert.equal(h.$('#orbit-progress').textContent,'100%');assert.equal(h.frames.size,0);
  h.media.matches=false;h.media.fire('change');assert.equal(h.frames.size,0);h.click('#orbit-play');assert.equal(h.frames.size,1);
  h.media.matches=true;h.media.fire('change');assert.equal(h.frames.size,0);
});
test('completed discovery unlocks other radii and preserves the reversed endpoint',()=>{
  const h=harness();h.visible(false,true);h.$('#orbit-time').fire('input',{target:{value:'1000'}});h.click('#orbit-play');h.step();h.step();
  h.motion.update(point('NGC3198',0));assert.equal(h.frames.size,0);
  assert.equal(h.$('[data-laps="baryonic"]').textContent,'1.83 laps');
  assert.match(h.$('#orbit-result').innerHTML,/0\.32 kpc/);
});
