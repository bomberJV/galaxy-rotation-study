import { VOLUME_DATA } from './sparc-volume-data.js';
import { PHONE_LAYERS } from './sparc-phone-layers.js';
import { setupSpiral, PHONE_OPTICS } from './sparc-spiral.js';
import { EXAMPLE_IDS, measurementTable } from './sparc-evidence.js';

export const OPENING_GALAXY = 'NGC3198';
const number = v => Number(v.toFixed(1)).toString();
const name = id => id.replace(/^(NGC|IC|DDO)/,'$1 ');

function axes(small,curve){
  const width=small?320:600, height=small?176:316;
  const left=small?32:48, right=width-18, top=small?12:20, bottom=height-(small?27:38);
  const end = curve.r.at(-1);
  const xMax = small ? 50 : [6,12,24,50].find(limit=>limit>=end);
  return {width,height,left,right,top,bottom,xMax,x:r=>left+r/xMax*(right-left),y:v=>bottom-(v+20)/200*(bottom-top)};
}

function plot(c,id,small=false,model='baryonic'){
  const {width,height,left,right,top,bottom,xMax,x,y}=axes(small,c);
  let grid='';
  for(const v of [0,80,160]){
    grid+=`<line class="plate-gridline" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
  }
  for(const r of (small?[0,25,50]:[0,xMax/2,xMax])){
    grid+=`<text x="${x(r)}" y="${bottom+17}" text-anchor="middle">${r}</text>`;
  }
  const series=model==='baryonic'?c.baryonic:c.predictions[model];
  const pred=c.r.map((r,i)=>`${i?'L':'M'}${x(r).toFixed(2)} ${y(series[i]).toFixed(2)}`).join(' ');
  const dots=c.r.map((r,i)=>{
    const px=x(r).toFixed(2), py=y(c.v[i]).toFixed(2);
    return `<line class="plate-error" x1="${px}" x2="${px}" y1="${y(c.v[i]-c.err[i])}" y2="${y(c.v[i]+c.err[i])}"/><circle class="plate-observation" cx="${px}" cy="${py}" r="${small?1.7:2.8}"/>`;
  }).join('');
  const selection=small?'':`<g class="plate-selection"><line data-plate-guide y1="${top}" y2="${bottom}"/><circle data-plate-observed r="5.2"/><circle data-plate-model r="4.1"/></g>`;
  return `<svg class="plate-plot" viewBox="0 0 ${width} ${height}" role="img" aria-label="${name(id)}, ${c.r.length} measured speeds and ${model==='baryonic'?'stars-and-gas':model+' total model'} predictions. Radius in kiloparsecs, speed in kilometers per second.">${grid}<path class="plate-prediction" d="${pred}"/>${dots}${selection}</svg>`;
}

export function plateCredit(){
  return 'Point density and color follow Legacy Surveys DR9 optical images. We deproject each disk using its SPARC inclination and a THINGS position angle, then assign illustrative heights. The points sample light from unresolved stars. Individual stellar distances along our line of sight are unknown. The camera orbits the reconstructed disk. The rotation curves independently measure gas speed. Adapted imagery: <a href="https://www.legacysurvey.org/acknowledgment/">Legacy Surveys / D. Lang (Perimeter Institute)</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. <a href="https://academic.oup.com/view-large/123119086">THINGS disk orientations</a> and <a href="https://astroweb.case.edu/SPARC/SPARC_Lelli2016c.mrt">SPARC inclinations</a>.';
}

function phoneVolume(id) {
  const {planes,stars} = PHONE_LAYERS[id];
  const slices = Object.entries(planes).flatMap(([axis,stack]) =>
    stack.map((tile,i)=>`<i class="phone-light phone-slice slice-${axis} slice-${axis}-${i} page-${tile[3]}"></i>`)
  ).join('');
  const optics=PHONE_OPTICS;
  const gradients=optics.palette.map((ink,tone)=>
    `<radialGradient id="flare-${id}-${tone}"><stop stop-color="#fffffc"/><stop offset="${optics.flareCore}" stop-color="${ink}"/><stop offset="${optics.flareShoulder}" stop-color="${ink}" stop-opacity="${optics.flareShoulderOpacity}"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`
  ).join('');
  const points=stars.map(([x,y,z,size,ink],i)=>
    `<circle class="phone-light phone-star point-${i}" cx="0" cy="0" r="${(size*optics.flareRadius).toFixed(4)}em" fill="url(#flare-${id}-${ink%optics.palette.length})"/>`
  ).join('');
  const flares='<svg class="phone-star-field" aria-hidden="true"><defs>'+gradients+'</defs>'+points+'</svg>';
  return '<span class="phone-subject phone-volume" data-phone-id="'+id+'"><span class="phone-model">'+slices+flares+'</span></span>';
}

function phoneCameraStage(ids, cameras) {
  // Bringing an inactive scrollport back to its own size resets both axes.
  // Each preset therefore opens centered even after a previous swipe.
  const bank = key => '<div class="phone-pan-bank bank-'+key+'">'+cameras.map(([mode])=>
    '<div class="phone-pan pan-'+mode+'" tabindex="0" role="region" aria-label="Turn and tilt the galaxy" aria-describedby="phone-gesture-help"><span></span></div>'
  ).join('')+'</div>';
  const anglePicker = (axis, label) => '<label>'+label+'<select class="step-'+axis+'">'+
    [-90,-60,-30,0,30,60,90].map(deg=>`<option value="${deg}"${deg===0?' selected':''}>${deg}°</option>`).join('')+'</select></label>';
  return '<div class="phone-window"><div class="phone-square">'+
    '<div class="phone-camera-state"><div class="phone-lens" aria-hidden="true">'+ids.map(phoneVolume).join('')+'</div>'+
    '<div class="phone-orbit-tools">'+
    '<label class="phone-pause"><input type="checkbox"><span class="when-running">Pause</span><span class="when-paused">Play</span></label>'+
    '<label class="phone-reset"><input type="checkbox"><span class="resume-orbit">Resume orbit</span><span class="reset-view">Reset view</span></label>'+
    '</div></div>'+bank('a')+bank('b')+
    '<div class="phone-step-controls">'+anglePicker('yaw','Turn')+anglePicker('pitch','Tilt')+'</div></div>'+
    '<p id="phone-gesture-help" class="phone-gesture-help"><span class="gesture-touch">Swipe to turn and tilt</span><span class="gesture-pointer">Scroll or use arrow keys to turn and tilt</span></p></div>';
}

function phoneGallery(curves){
  const ids=Object.keys(VOLUME_DATA);
  const choices=(group,options,initial)=>options.map(([value,label])=>
    `<label><input type="radio" name="phone-${group}" value="${value}"${value===initial?' checked':''}><span>${label}</span></label>`).join('');
  const subjects=render=>ids.map(id=>`<span class="phone-subject" data-phone-id="${id}">${render(id)}</span>`).join('');
  const cameras=[['orbit','3D orbit'],['sky','Earth view'],['face','Face-on'],['edge','Edge-on']];
  const picker=(group,initial)=>`<fieldset class="phone-options phone-${group}"><legend>Viewing angle</legend>${choices(group,cameras,initial)}</fieldset>`;
  return `<section class="phone-gallery" aria-label="Galaxy viewer">
    <div class="plate-kicker">Galaxy Rotation Study &nbsp;/&nbsp; SPARC</div>
    <h1>${subjects(id=>{const [prefix,digits]=name(id).split(' ');return `${prefix} <em>${digits}</em>`;})}</h1>
    <fieldset class="phone-options phone-galaxies"><legend>Galaxy</legend>${choices('galaxy',ids.map(id=>[id,name(id)]),OPENING_GALAXY)}</fieldset>
    ${phoneCameraStage(ids,cameras)}
    ${picker('camera','orbit')}${picker('still-camera','sky')}
    <p class="phone-measure">${subjects(id=>{const c=curves[id];return `At ${number(c.r.at(-1))} kpc from the center, gas in ${name(id)} moves at ${number(c.v.at(-1))} km/s.`;})}</p>
    ${ids.map(id=>`<details class="phone-curve phone-subject" data-phone-id="${id}"><summary>See the rotation curve</summary>${plot(curves[id],id)}<p>Radius in kpc · Speed in km/s<br>Points show measured gas speeds. The line shows the stars-and-gas prediction.</p></details>`).join('')}
    <div class="phone-credit">Survey light · Modeled depth · Orbiting camera<br>${subjects(id=>`<a href="${VOLUME_DATA[id].image}" target="_blank" rel="noopener">Original image ↗</a>`)} &nbsp; <a href="https://www.legacysurvey.org/acknowledgment/">Legacy Surveys / D. Lang</a></div>
  </section>`;
}

export function plateMarkup(curves){
  const c=curves[OPENING_GALAXY];
  return `<section id="galaxy-study" class="photo-essay" data-plate-mode="0" aria-label="Galaxy rotation study"><div class="plate-stage">
  ${phoneGallery(curves)}
  <div class="spiral-sky"><div class="spiral-reference"><img class="mobile-field" src="/home/sparc-phone-fields.webp" width="3072" height="768" alt="NGC 3198, reconstructed from survey light and seen from Earth."><img class="spiral-poster" src="/home/sparc-survey-fields.webp" width="1792" height="448" alt="NGC 3198 seen from Earth in the Legacy Surveys optical image."></div><img data-light-maps hidden src="/home/sparc-light-maps.webp" alt=""><canvas data-spiral-canvas role="img" aria-label="Galaxy viewed from Earth" tabindex="-1"></canvas><div class="volume-scale" aria-hidden="true"><span data-volume-bar></span></div></div>
  <section class="plate-panel plate-intro" data-plate-panel="0" aria-labelledby="plate-title"><div class="plate-kicker">Galaxy Rotation Study &nbsp;/&nbsp; SPARC</div>
    <h1 id="plate-title">NGC <em>3198</em></h1><p data-volume-story>Far beyond its bright center, gas still circles NGC 3198 at nearly 150 km/s.</p>
    <button class="plate-action" type="button" data-plate-goto="1" data-js-control hidden>Trace its gas <span aria-hidden="true">→</span></button><a class="plate-static-link" href="#full-analysis" data-jump="full-analysis">Explore the measurements ↓</a></section>
  <div class="volume-controls" hidden><div class="volume-tools"><select data-volume-galaxy aria-label="Galaxy to view in 3D">${EXAMPLE_IDS.map(id=>`<option value="${id}"${id===OPENING_GALAXY?' selected':''}>${name(id)}</option>`).join('')}</select>
    <div class="camera-angles" role="group" aria-label="Camera angle"><button type="button" data-camera="sky">Earth view</button><button type="button" data-camera="face">Face-on</button><button type="button" data-camera="edge">Edge-on</button></div><button type="button" data-spiral-toggle>Pause orbit</button></div>
    <span class="orbit-hint"><span class="orbit-desktop-hint">Drag to orbit · Arrow keys to tilt and turn</span><span class="orbit-touch-hint">Drag the galaxy to turn it</span></span></div>
  <div class="spiral-caption"><span>Survey light · Modeled depth · Orbiting camera</span><a data-volume-original href="${VOLUME_DATA[OPENING_GALAXY].image}" target="_blank" rel="noopener">Original image ↗</a><a href="https://www.legacysurvey.org/acknowledgment/">Legacy Surveys / D. Lang (Perimeter Institute)</a></div>
  <section class="plate-panel plate-reading" data-plate-panel="1" aria-labelledby="plate-reading-title" hidden>
    <div class="plate-caption"><div class="plate-kicker">Measured rotation</div><h2 id="plate-reading-title" tabindex="-1" data-plate-name>NGC <em>3198</em></h2>
    <p data-plate-story></p><div class="plate-speed"><div><small>Measured speed</small><strong data-plate-speed></strong> <span>km/s</span></div><div><small data-plate-model-name>Stars + gas</small><strong data-plate-pred></strong> <span>km/s</span></div></div>
    <span class="plate-note" data-plate-note></span><p class="plate-fit" data-plate-fit></p></div>
    <div class="plate-instrument"><div class="plate-controls"><label>Galaxy<select data-plate-galaxy>${EXAMPLE_IDS.map(id=>`<option value="${id}"${id===OPENING_GALAXY?' selected':''}>${name(id)}</option>`).join('')}</select></label>
    <label>Predicted speed<select data-plate-profile><option value="baryonic">Stars + gas alone</option><option value="NFW">With an NFW halo</option><option value="Burkert">With a Burkert halo</option></select></label></div>
    <div class="plot-labels"><span>Speed · km/s</span><span class="plot-keys"><b>● Measured</b><b data-plate-key>━ Stars + gas</b></span></div>
    <div data-plate-chart>${plot(c,OPENING_GALAXY)}</div><div class="plot-x">Radius · kpc</div>
    <label class="plate-slider-label" for="plate-radius">Distance from center <output data-plate-radius></output></label><input id="plate-radius" type="range" min="0" max="${c.r.length-1}" step="1" value="${c.r.length-1}">
    <div class="plate-actions"><button type="button" class="plate-line-btn" data-plate-cross>Follow the gas outward →</button><button type="button" class="plate-line-btn" data-plate-goto="2">Compare four galaxies →</button></div></div></section>
  <section class="plate-panel plate-multiple" data-plate-panel="2" aria-labelledby="plate-many-title" hidden>
    <div class="plate-caption"><div class="plate-kicker">SPARC &nbsp;/&nbsp; Four examples</div><h2 id="plate-many-title" tabindex="-1">Four <em>galaxies.</em></h2><p>These four galaxies span different sizes and speeds. Both axes stay fixed here. Select a galaxy to inspect its measurements.</p><a class="plate-line-btn" href="#assumptions-lab" data-jump="assumptions-lab">Explore the 100-galaxy sample ↓</a></div>
    <div class="plate-mosaic"><div class="mosaic-key">Speed (km/s) by radius (kpc) <span>● Measured &nbsp; – Stars + gas</span></div>${EXAMPLE_IDS.map(id=>`<figure><figcaption><button type="button" class="plate-pick" data-plate-pick="${id}">${name(id)} <span aria-hidden="true">↗</span></button></figcaption>${plot(curves[id],id,true)}</figure>`).join('')}</div></section>
  </div><nav class="plate-nav" aria-label="Galaxy study views" data-js-control hidden>${['3D galaxy','Rotation curve','Four galaxies'].map((label,i)=>`<button type="button" data-plate-tab="${i}" aria-pressed="${i===0}">${label}</button>`).join('')}</nav>
  <details class="plate-records" data-plate-table hidden><summary data-plate-table-label>Measurement table</summary><p class="plate-note" data-plate-source></p><div data-plate-rows></div></details></section>`;
}

export function setupPlate(scope,curves,{onGalaxyChange,onRadiusChange}){
  const stage=scope.querySelector('.photo-essay');if(!stage)return null;
  const spiral=setupSpiral(stage);
  const $=s=>stage.querySelector(s),all=s=>Array.from(stage.querySelectorAll(s));
  const slider=$('#plate-radius'),cross=$('[data-plate-cross]'),galaxy=$('[data-plate-galaxy]'),profile=$('[data-plate-profile]');
  const win=stage.ownerDocument.defaultView, reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
  // Original rotation-reference codes from the sample manifest, keyed by the SPARC catalog identifier.
  const rotationRefs={NGC2403:'Da06, Fr02',DDO154:'Be91, CB89',NGC3198:'Da06, Be91, Be87',IC2574:'Sa96, MC94'};
  const stories={
    NGC3198:'The gas speeds up near the center, then holds nearly steady. The stars-and-gas prediction falls toward the outer disk.',
    DDO154:'The gas picks up speed across this small galaxy. At the last measurement it is moving almost three times as fast as the stars and gas alone predict.',
    NGC2403:'The gas speeds up sharply, then levels off. The closely spaced inner measurements help distinguish the two halo models.',
    IC2574:'The gas is still gaining speed near the edge of the measured disk. One halo fit reaches the allowed limit on a parameter.'
  };
  let c=curves[OPENING_GALAXY],last=c.r.length-1,scale=axes(false,c),index=last,frame=null;
  function stop(){
    if(frame!==null)win.cancelAnimationFrame(frame);
    frame=null;cross.textContent=index===last?'Return to the center ←':'Follow the gas outward →';
  }
  function select(at){
    index=at;slider.value=String(at);
    const r=c.r[at],speed=c.v[at],pred=profile.value==='baryonic'?c.baryonic[at]:c.predictions[profile.value][at],px=scale.x(r);
    $('[data-plate-speed]').textContent=number(speed);$('[data-plate-pred]').textContent=number(pred);
    $('[data-plate-radius]').textContent=`${r} kpc`;
    $('[data-plate-note]').textContent=`Measurement ${at+1} of ${c.r.length} · effective uncertainty ±${number(c.err[at])} km/s`;
    slider.setAttribute('aria-valuetext',`${r} kiloparsecs, measured ${number(speed)}, predicted ${number(pred)} kilometers per second`);
    const guide=$('[data-plate-guide]');guide.setAttribute('x1',px);guide.setAttribute('x2',px);
    for(const [type,value] of [['observed',speed],['model',pred]]){
      const dot=$('[data-plate-'+type+']');dot.setAttribute('cx',px);dot.setAttribute('cy',scale.y(value));
    }
  }
  function show(to,focus=false){
    stop();stage.dataset.plateMode=to;
    spiral?.show(String(to)==='0');
    $('[data-plate-table]').hidden=String(to)!=='1';
    all('[data-plate-panel]').forEach(p=>p.hidden=p.dataset.platePanel!==String(to));
    all('[data-plate-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.plateTab===String(to))));
    if(focus)$(`[data-plate-panel="${to}"] h2`)?.focus({preventScroll:true});
  }
  all('[data-plate-tab]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.plateTab)));
  all('[data-plate-goto]').forEach(b=>b.addEventListener('click',()=>{
    if(b.dataset.plateGoto==='1' && index===last)onRadiusChange(0);
    show(b.dataset.plateGoto,true);
  }));
  function refresh(galaxyChanged){
    const id=galaxy.value,model=profile.value,withHalo=model!=='baryonic';
    c=curves[id];last=c.r.length-1;scale=axes(false,c);
    slider.max=String(last);
    stage.dataset.subject=id;
    const [prefix,digits]=name(id).split(' ');
    $('[data-plate-name]').innerHTML=`${prefix} <em>${digits}</em>`;
    $('#plate-title').innerHTML=`${prefix} <em>${digits}</em>`;
    $('[data-volume-galaxy]').value=id;
    const openingStory=id===OPENING_GALAXY?'Far beyond its bright center, gas still circles NGC 3198 at nearly 150 km/s.':stories[id];
    $('[data-volume-story]').textContent=id==='IC2574'
      ?'Gas speeds up toward the edge. Published disk tilts range from 53° to the 75° used here, so its face-on shape is uncertain.'
      :openingStory;
    $('[data-volume-original]').href=VOLUME_DATA[id].image;
    const reference=$('.spiral-poster');
    reference.style.transform=`translateX(${-25*VOLUME_DATA[id].tile}%)`;
    const mobileField=$('.mobile-field');
    mobileField.style.transform=reference.style.transform;
    mobileField.alt=name(id)+' reconstructed from survey light and seen from Earth.';
    reference.alt=name(id)+' seen from Earth in the Legacy Surveys optical image.';
    spiral?.selectGalaxy(id);
    $('[data-plate-story]').textContent=stories[id];
    const caption=withHalo?'Stars + gas + '+model:'Stars + gas';
    $('[data-plate-model-name]').textContent=caption;
    $('[data-plate-key]').textContent='━ '+caption;
    $('[data-plate-chart]').innerHTML=plot(c,id,false,model);
    const score=$('[data-plate-fit]');
    if(withHalo){
      const flag=['NFW','Burkert'].filter(m=>c.fits[m].bound).join(' and ');
      const shape=model==='NFW'?'NFW concentrates matter in a central cusp.':'Burkert has a core with nearly uniform central density.';
      score.textContent=`${shape} Whole-curve fit (χ²): NFW ${c.fits.NFW.chi2.toFixed(2)}, Burkert ${c.fits.Burkert.chi2.toFixed(2)}. Lower values mean a closer fit under the same assumptions.${flag?' The '+flag+' fit reaches a parameter limit.':''}`;
    }else score.textContent='The prediction uses the measured distribution of starlight and gas. Add a halo to see how extra mass changes the curve.';
    if(galaxyChanged){
      $('[data-plate-source]').textContent=`SPARC catalog ID ${id} · original rotation references: ${rotationRefs[id]}. The error column includes the working paper’s 5 km/s uncertainty floor.`;
      $('[data-plate-rows]').innerHTML=measurementTable(id,c);
      // Match the downloaded page's explicit public source URL after changing galaxies.
      const link=$('[data-plate-rows] a');
      if(link && stage.ownerDocument.querySelector('#sparc-frozen'))link.href=new URL(link.getAttribute('href'),'https://brandonfhuang.com').href;
      $('[data-plate-table-label]').textContent=`Inspect the ${c.r.length} measurements for ${name(id)}`;
    }
    select(index);stop();
  }
  function applyGalaxy(id,at){
    galaxy.value=id;index=at;refresh(true);
  }
  $('[data-volume-galaxy]').addEventListener('change',e=>onGalaxyChange(e.target.value));
  galaxy.addEventListener('change',()=>onGalaxyChange(galaxy.value,0));
  profile.addEventListener('change',()=>refresh(false));
  all('[data-plate-pick]').forEach(button=>button.addEventListener('click',()=>{
    onGalaxyChange(button.dataset.platePick,0);show(1,true);
  }));
  const chart=$('[data-plate-chart]');
  function inspectPosition(event){
    const svg=chart.querySelector('svg'),matrix=svg.getScreenCTM();
    if(!matrix)return;
    const px=new win.DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()).x;
    const radius=(px-scale.left)*scale.xMax/(scale.right-scale.left);
    const nearest=c.r.reduce((best,r,i)=>Math.abs(r-radius)<Math.abs(c.r[best]-radius)?i:best,0);
    onRadiusChange(nearest);stop();
  }
  chart.addEventListener('pointermove',e=>{if(e.pointerType==='mouse' && frame===null)inspectPosition(e);});
  chart.addEventListener('click',inspectPosition);
  slider.addEventListener('input',()=>{onRadiusChange(Number(slider.value));stop();});
  cross.addEventListener('click',()=>{
    if(frame!==null){stop();return;}
    const start=index,end=start===last?0:last;
    if(reduced.matches){onRadiusChange(end);stop();return;}
    const began=win.performance.now(),length=Math.max(350,2500*Math.abs(end-start)/last);
    cross.textContent='Pause trace';
    function tick(now){
      const t=Math.min(1,(now-began)/length), sample=Math.round(start+(end-start)*t);
      if(sample!==index)onRadiusChange(sample);
      if(t===1)stop();else frame=win.requestAnimationFrame(tick);
    }
    frame=win.requestAnimationFrame(tick);
  });
  function visibility(){if(stage.ownerDocument.hidden)stop();}
  stage.ownerDocument.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',stop);
  const observer=win.IntersectionObserver?new win.IntersectionObserver(entries=>{if(!entries[0].isIntersecting)stop();}):null;observer?.observe(stage);
  refresh(true);show(0);
  return {
    selectGalaxy:applyGalaxy,
    selectRadius(at,fromPlate){select(at);if(!fromPlate)stop();},
    setActive(value){spiral?.setActive(value);if(!value)stop();},
    destroy(){spiral?.destroy();stop();observer?.disconnect();reduced.removeEventListener('change',stop);stage.ownerDocument.removeEventListener('visibilitychange',visibility);}
  };
}

