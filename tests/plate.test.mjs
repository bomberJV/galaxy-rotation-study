import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {plateMarkup} from '../src/sparc-plate.js';
import {EXAMPLE_IDS} from '../src/sparc-evidence.js';

const curves=JSON.parse(await readFile(new URL('../research/curves.json',import.meta.url),'utf8'));

test('a viewer that blocks the bundle still parses the galaxy and camera controls',()=>{
  const markup=plateMarkup(curves).replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,'');
  assert.match(markup,/<div class="plate-stage">\s*<section class="phone-gallery"/);
  assert.match(markup,/name="phone-galaxy" value="NGC3198" checked/);
  assert.match(markup,/name="phone-camera" value="orbit" checked/);
  assert.match(markup,/name="phone-still-camera" value="sky" checked/);
});

test('the spiral model, first trace and four comparison panels preserve the identities and observations',()=>{
  const html=plateMarkup(curves);
  assert.match(html,/class="spiral-poster" src="\/home\/sparc-survey-fields.webp"/);
  assert.match(html,/data-spiral-canvas/);
  assert.match(html,/data-spiral-toggle/);
  const plots=[...html.matchAll(/<svg class="plate-plot"[^>]+>([\s\S]*?)<\/svg>/g)];
  const expected=['NGC3198','NGC2403','IC2574','DDO154','NGC3198',...EXAMPLE_IDS];
  assert.equal(plots.length,expected.length);
  expected.forEach((id,index)=>{
    assert.ok(plots[index][0].includes(id.replace(/(\D+)(\d+)/,'$1 $2')));
    assert.equal([...plots[index][1].matchAll(/class="plate-observation"/g)].length,curves[id].r.length);
    assert.equal([...plots[index][1].matchAll(/class="plate-error"/g)].length,curves[id].r.length);
  });
  assert.equal(curves.NGC3198.v.at(-1),149);
  assert.equal(curves.NGC3198.baryonic.at(-1).toFixed(1),'64.7');
});

test('the main chart exposes all four measured systems and the two stored halo predictions',()=>{
  const html=plateMarkup(curves);
  const galaxyPicker=html.match(/<select data-plate-galaxy>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual([...galaxyPicker.matchAll(/<option value="([^"]+)"/g)].map(match=>match[1]),EXAMPLE_IDS);
  assert.match(galaxyPicker,/<option value="NGC3198" selected>/);
  for(const id of EXAMPLE_IDS) {
    assert.ok(html.includes('data-plate-pick="'+id+'"'));
    for(const model of ['NFW','Burkert']) {
      assert.equal(curves[id].predictions[model].length,curves[id].r.length);
      assert.ok(html.includes('<option value="'+model+'">'));
    }
  }
  assert.match(html,/<details class="plate-records" data-plate-table/);
});

test('the four light maps have separate survey fields and share their identity with the chart', async()=>{
  const {VOLUME_DATA}=await import('../src/sparc-volume-data.js');
  const html=plateMarkup(curves), shell=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  assert.doesNotMatch(shell,/home\/galaxy\.js|sparc-disk\.webp/);
  assert.match(html,/data-light-maps hidden src="\/home\/sparc-light-maps.webp"/);
  const picker=html.match(/<select data-volume-galaxy[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual([...picker.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]),EXAMPLE_IDS);
  assert.equal(new Set(Object.values(VOLUME_DATA).map(v=>v.tile)).size,4);
  for(const id of EXAMPLE_IDS)assert.match(VOLUME_DATA[id].image,/layer=ls-dr9/);
  assert.match(html,/data-camera="edge"/);assert.match(html,/data-camera="sky"/);
});

test('light samples stay inside the illuminated pixel and have independent modeled heights', async()=>{
  const {sampleVolume}=await import('../src/sparc-spiral.js');
  const {VOLUME_DATA}=await import('../src/sparc-volume-data.js');
  const pixels=new Uint8ClampedArray(16);
  pixels.set([230,210,170,255],4);
  const points=sampleVolume(pixels,2,VOLUME_DATA.NGC3198,150);
  assert.deepEqual(sampleVolume(pixels,2,VOLUME_DATA.NGC3198,150),points);
  let count=0,above=0,below=0;
  for(const group of points)for(let i=0;i<group.length;i+=4){
    const sourceY=group[i+1]-group[i+2]*Math.tan(VOLUME_DATA.NGC3198.inclination*Math.PI/180);
    assert.ok(group[i]>=0 && group[i]<1 && sourceY>=-1 && sourceY<0);
    above+=Number(group[i+2]>0);below+=Number(group[i+2]<0);count++;
  }
  assert.equal(count,150);assert.ok(above>30 && below>30);
});

test('camera projections preserve sky inclination, expose edge-on height and resolve near/far parallax',async()=>{
  const {projectVolumePoint}=await import('../src/sparc-spiral.js');
  const tilt=73*Math.PI/180;
  const sky={sinYaw:0,cosYaw:1,sinRoll:0,cosRoll:1,sinTilt:Math.sin(tilt),cosTilt:Math.cos(tilt),inverseDistance:0};
  assert.deepEqual(projectVolumePoint(.3,.8,0,sky),[.3,.8*Math.cos(tilt),1]);
  const edge={...sky,sinTilt:1,cosTilt:0};
  assert.deepEqual(projectVolumePoint(.3,.8,.1,edge),[.3,-.1,1]);
  edge.inverseDistance=.26;
  const near=projectVolumePoint(.3,.8,.1,edge), far=projectVolumePoint(.3,-.8,.1,edge);
  assert.ok(near[0]>far[0] && near[2]>far[2]);
});

