import assert from 'node:assert/strict';
import test from 'node:test';
import {projectVolumePoint, sampleVolume} from '../src/sparc-spiral.js';
import {VOLUME_DATA} from '../src/sparc-volume-data.js';

test('modeled depth preserves every sampled sky position at each observed inclination and position angle',()=>{
  const light=new Uint8ClampedArray(4*4*4);
  light.set([118,182,228,255],4*2);
  light.set([230,191,156,255],4*9);
  for(const [id,config] of Object.entries(VOLUME_DATA)){
    // With zero inclination the sampled x,y are the underlying light-map
    // coordinates, independent of the assigned heights.
    const reference=sampleVolume(light,4,{...config,inclination:0},320);
    const volume=sampleVolume(light,4,config,320);
    const tilt=config.inclination*Math.PI/180,pa=config.pa*Math.PI/180;
    const camera={sinYaw:0,cosYaw:1,sinTilt:Math.sin(tilt),cosTilt:Math.cos(tilt),
      sinRoll:-Math.cos(pa),cosRoll:-Math.sin(pa),inverseDistance:0};
    let ahead=0,behind=0;
    volume.forEach((group,k)=>{
      assert.equal(group.length,reference[k].length);
      for(let i=0;i<group.length;i+=4){
        const [x,y]=projectVolumePoint(group[i],group[i+1],group[i+2],camera);
        const [skyX,skyY]=projectVolumePoint(reference[k][i],reference[k][i+1],0,camera);
        assert.ok(Math.hypot(x-skyX,y-skyY)<1e-7,id+' Earth-view displacement');
        ahead+=Number(group[i+2]>0);
        behind+=Number(group[i+2]<0);
      }
    });
    assert.ok(ahead>0 && behind>0,id+' modeled volume');
  }
});
