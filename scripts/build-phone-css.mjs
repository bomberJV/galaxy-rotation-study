import {writeFile} from 'node:fs/promises';
import {PHONE_LAYERS, PHONE_TEXELS_PER_UNIT} from '../src/sparc-phone-layers.js';
import {VOLUME_DATA} from '../src/sparc-volume-data.js';
import {PHONE_OPTICS} from '../src/sparc-spiral.js';

const css=['/* Generated camera geometry. Optical positions and distances are in source texels. */'];
const number = v=>Number(v.toFixed(7));
const normals={xy:'z',xz:'y',yz:'x'};
const directions={xy:['x','y'],xz:['x','z'],yz:['y','z']};
for(const [axis,[u,v]] of Object.entries(directions)){
  // Local derivative of x/(1-z/d), y/(1-z/d) at the layer's center.
  // Both the layer and its screen-facing stars use the same projection.
  const affine=(screen,dir)=>'calc(var(--mag) * (var(--'+screen+dir+') + var(--'+screen+'c) * var(--inv) * var(--mag) * var(--z'+dir+')))';
  const normal=normals[axis];
  css.push('.slice-'+axis+'{--a:'+affine('x',u)+';--b:'+affine('y',u)+';--c:'+affine('x',v)+';--d:'+affine('y',v)+';--manual-opacity:abs(var(--z'+normal+'));opacity:var(--manual-opacity)}');
}
css.push('.phone-star-field{opacity:'+PHONE_OPTICS.flareOpacity+'}');
// Native transform/opacity keyframes let the compositor run the unattended
// orbit. The touch camera evaluates the same projection at the held phase.
function orbitFrames(id,items,tilt0,roll){
  const rad=v=>v*Math.PI/180, short=v=>Number(v.toFixed(4));
  const cr=Math.cos(rad(roll)),sr=Math.sin(rad(roll));
  const tracks=items.map(()=>[]);
  for(let step=0;step<=48;step++){
    const phase=2*Math.PI*step/48, cp=Math.cos(phase),sp=Math.sin(phase),travel=(1-cp)/2;
    const t=rad(tilt0+(30-tilt0)*travel),ct=Math.cos(t),st=Math.sin(t);
    const cols=[[cr*cp-sr*ct*sp,sr*cp+cr*ct*sp,st*sp],
      [-cr*sp-sr*ct*cp,-sr*sp+cr*ct*cp,st*cp],[sr*st,-cr*st,ct]];
    const inv=.19*travel/PHONE_TEXELS_PER_UNIT;
    for(const [i,{center,axis}] of items.entries()){
      const [x,y,z]=[0,1,2].map(j=>center.reduce((sum,c,k)=>sum+c*cols[k][j],0));
      const k=1/(1-z*inv);
      let transform='translate('+short(x*k)+'em,'+short(y*k)+'em)',opacity='';
      if(axis){
        const dirs=directions[axis].map(d=>'xyz'.indexOf(d));
        const matrix=dirs.flatMap(j=>[short(k*(cols[j][0]+x*inv*k*cols[j][2])),short(k*(cols[j][1]+y*inv*k*cols[j][2]))]);
        transform+=' matrix('+matrix.join(',')+',0,0) translate(var(--u),var(--v))';
        opacity=';opacity:'+short(Math.abs(cols['xyz'.indexOf(normals[axis])][2]));
      }else transform+=' scale('+short(k)+')';
      tracks[i].push(short(step*100/48)+'%{transform:'+transform+opacity+'}');
    }
  }
  for(const [i,{selector}] of items.entries()){
    const name='light-'+id+'-'+i;
    css.push('.phone-volume[data-phone-id="'+id+'"] '+selector+'{--orbit-name:'+name+'}');
    css.push('@keyframes '+name+'{'+tracks[i].join('')+'}');
  }
}

for(const [id,{pages,planes,stars,frame}] of Object.entries(PHONE_LAYERS)){
  const items=[];
  const {inclination,pa}=VOLUME_DATA[id],scope='.phone-volume[data-phone-id="'+id+'"]';
  css.push(scope+'{--texels:'+PHONE_TEXELS_PER_UNIT+';--earth-tilt:'+inclination+'deg;--earth-roll:'+(-90-pa)+'deg;--face-unit:'+frame.face+'cqw;--edge-unit:'+frame.edge+'cqw;--face-exposure:'+number(Math.max(1.04,Math.pow(51/frame.face,.83)))+';--face-inverse:'+number(frame.face/360/PHONE_TEXELS_PER_UNIT)+';--edge-inverse:'+number(frame.edge/360/PHONE_TEXELS_PER_UNIT)+'}');
  for(const [i,size] of pages.entries()){
    const suffix=i?'-'+(i+1):'';
    css.push(scope+' .page-'+i+"{background-image:url('/home/sparc-phone-volume-"+id+suffix+".webp');background-size:"+size.map(v=>v+'em').join(' ')+'}');
  }
  for(const [axis,stack] of Object.entries(planes)){
    for(const [i,[depth,u,v,page,tx,ty,width,height]] of stack.entries()){
      const cu=u+width/2,cv=v+height/2;
      const center=axis==='xy'?[cu,cv,depth]:axis==='xz'?[cu,depth,cv]:[depth,cu,cv];
      items.push({center,axis,selector:'.slice-'+axis+'-'+i});
      css.push(scope+' .slice-'+axis+'-'+i+'{width:'+width+'em;height:'+height+'em;background-position:-'+tx+'em -'+ty+'em;--x:'+center[0]+';--y:'+center[1]+';--z:'+center[2]+';--u:'+(-width/2)+'em;--v:'+(-height/2)+'em}');
    }
  }
  for(const [i,[x,y,z]] of stars.entries()){
    items.push({center:[x,y,z],selector:'.point-'+i});
    css.push(scope+' .point-'+i+'{--x:'+x+';--y:'+y+';--z:'+z+'}');
  }
  orbitFrames(id,items,inclination,-90-pa);
}
await writeFile(new URL('../src/sparc-phone-volume.css',import.meta.url),css.join('\n')+'\n');
