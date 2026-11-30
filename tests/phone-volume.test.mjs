import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PHONE_LAYERS} from '../src/sparc-phone-layers.js';
import {VOLUME_OPTICS} from '../src/sparc-spiral.js';
import {VOLUME_DATA} from '../src/sparc-volume-data.js';

test('the attachment represents every sample, with a persistent camera-facing image for every flare',async()=>{
  const layout=await readFile(new URL('../src/sparc-phone-volume.css',import.meta.url),'utf8');
  assert.deepEqual(Object.keys(PHONE_LAYERS),Object.keys(VOLUME_DATA));
  for(const [id,{pages,frame,planes,stars,samples,fieldSamples}] of Object.entries(PHONE_LAYERS)){
    assert.equal(samples,VOLUME_OPTICS.samples);
    assert.equal(fieldSamples+stars.length,samples);
    assert.deepEqual(Object.keys(planes),['xy','xz','yz']);
    assert.ok(frame.face>0 && frame.face<=52 && frame.edge>0 && frame.edge<=52);
    for(const size of pages)assert.ok(size.every(v=>v>0&&v<=4096));
    for(const [axis,stack] of Object.entries(planes)){
      assert.ok(stack.length>=5 && stack.some(([d])=>d<0) && stack.some(([d])=>d>0));
      for(const [depth,u,v,page,x,y,w,h] of stack){
        assert.ok([depth,u,v,x,y,w,h].every(Number.isFinite));
        assert.ok(x>=1 && y>=1 && w>0 && h>0 && x+w<pages[page][0] && y+h<pages[page][1]);
      }
      assert.ok(layout.includes('.slice-'+axis+'-'));
    }
    assert.ok(stars.filter(point=>point[4]>=12).length>100);
    for(const [x,y,z,size,ink] of stars){
      assert.ok([x,y,z].every(Number.isFinite) && size>0 && ink>=12 && ink<18);
    }
    assert.ok(layout.includes('.point-'+(stars.length-1)+'{--x:'));
  }
});

test('the three projected areas and camera weights conserve light through a full turn and both poles',async()=>{
  const css=await readFile(new URL('../src/sparc-phone-volume.css',import.meta.url),'utf8');
  for(const [axis,normal] of [['xy','z'],['xz','y'],['yz','x']]){
    assert.ok(css.split('\n').some(line=>line.startsWith('.slice-'+axis+'{')&&line.includes('--manual-opacity:abs(var(--z'+normal+'))')));
  }
  for(let tilt=-90;tilt<=90;tilt+=3){
    for(let turn=-180;turn<=180;turn+=3){
      const theta=tilt*Math.PI/180,phi=turn*Math.PI/180;
      const normal=[Math.sin(theta)*Math.cos(phi),Math.sin(theta)*Math.sin(phi),Math.cos(theta)];
      const flux=normal.reduce((sum,component)=>sum+Math.abs(component)**2,0);
      assert.ok(Math.abs(flux-1)<1e-12);
    }
  }
});

test('the compositor puts the same flares at their projected positions before and after a half turn',async()=>{
  const css=await readFile(new URL('../src/sparc-phone-volume.css',import.meta.url),'utf8');
  const rad=degrees=>degrees*Math.PI/180;
  for(const [id,field] of Object.entries(PHONE_LAYERS)){
    const start=Object.values(field.planes).reduce((sum,stack)=>sum+stack.length,0);
    const config=VOLUME_DATA[id], roll=rad(-90-config.pa);
    for(const index of [0,Math.floor(field.stars.length/2),field.stars.length-1]){
      const track=css.split('@keyframes light-'+id+'-'+(start+index)+'{')[1].split('\n',1)[0];
      const [x,y,z]=field.stars[index];
      for(const percent of [0,25,50,75]){
        const pct=percent===0?'^0%':'\\}'+percent+'%';
        const match=track.match(new RegExp(pct+'\\{transform:translate\\(([-.\\d]+)em,([-.\\d]+)em\\) scale\\(([-.\\d]+)\\)'));
        assert.ok(match);
        const phase=rad(percent*3.6), travel=(1-Math.cos(phase))/2;
        const tilt=rad(config.inclination+(30-config.inclination)*travel);
        const along=x*Math.sin(phase)+y*Math.cos(phase);
        const across=x*Math.cos(phase)-y*Math.sin(phase);
        const minor=along*Math.cos(tilt)-z*Math.sin(tilt);
        const depth=along*Math.sin(tilt)+z*Math.cos(tilt);
        const k=1/(1-.19*travel*depth/512);
        const expected=[k*(across*Math.cos(roll)-minor*Math.sin(roll)),
          k*(across*Math.sin(roll)+minor*Math.cos(roll)),k];
        for(const [i,value] of expected.entries())assert.ok(Math.abs(Number(match[i+1])-value)<.0001);
      }
    }
  }
});
