import { OPENING_GALAXY, plateMarkup, plateCredit, setupPlate } from './sparc-plate.js';
import { EXAMPLE_IDS, PAPER_ROOT, chartDomain, curveSVG, comparisonView, populationView, exampleView, validateFrozenData } from './sparc-evidence.js';
import { galaxyScene } from './sparc-scene.js';
import { orbitMarkup, createMotion } from './sparc-motion.js';
import { parseSensitivity } from './sparc-sensitivity.js';
export { EXAMPLE_IDS, PAPER_ROOT, chartDomain, curveSVG, populationRows, populationSVG, comparisonView, populationView, exampleView, fitTable, measurementTable, validateFrozenData } from './sparc-evidence.js';
export const FIRST_GALAXY = OPENING_GALAXY;
const fmt = (n, digits = 1) => Number(n).toFixed(digits);
const sig = n => `${n > 0 ? '+' : ''}${fmt(n, 2)}`;
const RETURN = '/projects/';
const LABELS = { DDO154:'A short, slow curve', NGC2403:'The inner curve matters', NGC3198:'Out beyond 44 kpc', IC2574:'Still rising outward' };

export function measuredPoint(curve, index) {
  const i = Math.max(0, Math.min(curve.r.length - 1, Math.round(Number(index) || 0)));
  return { index:i, radius:curve.r[i], observed:curve.v[i], error:curve.err[i], baryonic:curve.baryonic[i], ratio:curve.baryonic[i] > 0 ? curve.v[i] / curve.baryonic[i] : null };
}
export function explorerSVG(id, curve, index = curve.r.length - 1) {
  const p = measuredPoint(curve, index), d = chartDomain(curve), x = 62 + p.radius / d.xMax * 416;
  const y = value => 28 + (d.yMax - value) / (d.yMax - d.yMin) * 227;
  return curveSVG(id, curve, d, true).replace('class="curve-chart"','class="curve-chart explorer-chart"').replace('</svg>', `<g class="radius-guide" aria-hidden="true"><line x1="${x}" x2="${x}" y1="28" y2="255"/><circle class="selected-observation" cx="${x}" cy="${y(p.observed)}" r="6"/><circle class="selected-prediction" cx="${x}" cy="${y(p.baryonic)}" r="4"/></g></svg>`);
}
export function pointReadout(id, curve, index) {
  const p = measuredPoint(curve, index);
  return `<div class="radius-caption"><span>${id}</span><span>Measured radius <strong>${p.radius} kpc</strong></span></div><div class="speed-reading observed-reading"><span class="metric-label"><i></i>Measured motion</span><p>${fmt(p.observed)}<small>km/s</small></p><span class="metric-note">± ${fmt(p.error)} km/s effective uncertainty</span></div><div class="speed-reading predicted-reading"><span class="metric-label"><i></i>Stars + gas prediction</span><p>${fmt(p.baryonic)}<small>km/s</small></p><span class="metric-note">From the visible-matter model</span></div><p class="gap-reading">${p.ratio === null ? 'The visible-matter prediction is zero at this radius.' : `<strong>${fmt(p.ratio, 2)}×</strong> the predicted speed at this radius.`}</p>`;
}
export function modelReadout(id, curve) {
  const a=curve.fits.NFW, b=curve.fits.Burkert;
  return `<div class="model-number nfw-number"><span>NFW model</span><strong>χ² ${fmt(a.chi2,2)}</strong>${a.bound?'<small>Near a parameter bound</small>':''}</div><div class="model-number burkert-number"><span>Burkert model</span><strong>χ² ${fmt(b.chi2,2)}</strong>${b.bound?'<small>Near a parameter bound</small>':''}</div><p>Each model distributes extra mass differently. A lower χ² indicates a closer fit under the chosen assumptions.</p>`;
}
export function populationGrid(sensitivity, ml = '0.5', selected = 'NGC2955', enabled = false) {
  return sensitivity.scenarios[ml].rows.map(row => `<button type="button"${enabled?'':' disabled'} class="galaxy-dot ${row.delta > 0 ? 'pref-burkert' : 'pref-nfw'}${row.nfwBound || row.burkertBound ? ' bound' : ''}${sensitivity.flippedIds.includes(row.id) ? ' flips' : ''}" data-population-id="${row.id}" aria-label="${row.id}: ${row.delta > 0 ? 'Burkert' : 'NFW'} lower chi-squared; difference ${sig(row.delta)}${row.nfwBound || row.burkertBound ? '; parameter-bound flag' : ''}" aria-pressed="${row.id === selected}" tabindex="${row.id === selected ? 0 : -1}"><span aria-hidden="true"></span><span class="sr-only">${row.id}</span></button>`).join('');
}
export function scenarioReadout(sensitivity, ml='0.5') {
  const s=sensitivity.scenarios[ml];
  return `<div class="scenario-score burkert-score"><strong>${s.burkertLower}</strong><span>Burkert lower χ²</span></div><span class="score-divider">OF<br><b>100</b></span><div class="scenario-score nfw-score"><strong>${s.nfwLower}</strong><span>NFW lower χ²</span></div>`;
}
export function populationInspection(sensitivity, ml='0.5', id='NGC2955') {
  const r=sensitivity.scenarios[ml].rows.find(row=>row.id===id);
  return `<span class="inspector-id">${id}</span><span class="inspector-verdict ${r.delta>0?'burkert-text':'nfw-text'}">${r.delta>0?'Burkert':'NFW'} has the lower χ²</span><dl><div><dt>NFW χ²</dt><dd>${fmt(r.chi2Nfw,2)}</dd></div><div><dt>Burkert χ²</dt><dd>${fmt(r.chi2Burkert,2)}</dd></div><div><dt>Difference</dt><dd>${sig(r.delta)}</dd></div></dl><p>${r.nfwBound||r.burkertBound ? `${[r.nfwBound?'NFW':'',r.burkertBound?'Burkert':''].filter(Boolean).join(' and ')} near a parameter bound.` : 'Neither fit is flagged near a parameter bound.'}</p>`;
}
export function scenarioTable(sensitivity) {
  return `<div class="table-scroll"><table><caption>Three recorded fits of the same 100 galaxies. Disc and bulge mass-to-light ratios change together; the error floor stays at 5 km/s. No intermediate scenarios are implied.</caption><thead><tr><th>Disc / bulge M/L</th><th>Burkert lower χ²</th><th>NFW lower χ²</th><th>|Δχ²| &lt; 2</th><th>Any bound flag</th></tr></thead><tbody>${Object.values(sensitivity.scenarios).map(s=>`<tr><th>${s.ml.toFixed(1)} / ${s.bulgeMl.toFixed(2)}</th><td>${s.burkertLower}</td><td>${s.nfwLower}</td><td>${s.within2}</td><td>${s.boundAny}</td></tr>`).join('')}</tbody></table></div>`;
}
export function sensitivityRecords(sensitivity) {
  return `<details class="scenario-records"><summary>Inspect all 300 recorded scenario fits</summary>${Object.entries(sensitivity.scenarios).map(([ml,s])=>`<div class="table-scroll" tabindex="0" role="region" aria-label="Disc mass-to-light ${ml} results"><table><caption>Disc M/L ${ml}; bulge ${s.bulgeMl.toFixed(2)}; 5 km/s error floor.</caption><thead><tr><th>Galaxy</th><th>NFW χ²</th><th>Burkert χ²</th><th>Δχ²</th><th>Bound flag</th></tr></thead><tbody>${s.rows.map(r=>`<tr><th>${r.id}</th><td>${r.chi2Nfw.toFixed(6)}</td><td>${r.chi2Burkert.toFixed(6)}</td><td>${r.delta.toFixed(6)}</td><td>${[r.nfwBound?'NFW':'',r.burkertBound?'Burkert':''].filter(Boolean).join(', ')||'None'}</td></tr>`).join('')}</tbody></table></div>`).join('')}</details>`;
}
export function experienceMarkup(curves, fits, summary, sensitivity) {
  const id=FIRST_GALAXY, c=curves[id], index=c.r.length-1;
  const point=measuredPoint(c,index);
  return `<header class="topbar"><a href="/projects/" class="preview-mark">By Brandon Frank Han-Chween Huang</a><nav aria-label="Experience navigation"><a href="#full-analysis" data-jump="full-analysis">Full analysis <span>↓</span></a><a href="${RETURN}" data-return-film>All projects <span>↗</span></a></nav></header>
<main>
${plateMarkup(curves)}
<div class="bridge-main">
<details class="orbit-drawer" id="orbit-comparison"><summary>Compare two illustrated orbits <span aria-hidden="true">+</span></summary>
<section class="opening race-opening" aria-labelledby="opening-title" id="orbit-stage">
  <div class="race-copy">
    <span class="overline">Galaxy rotation &nbsp; / &nbsp; SPARC</span>
    <h2 id="opening-title" tabindex="-1">One <em>lap.</em></h2>
    <p>Two markers start together. One moves at the speed astronomers measured. The other follows the prediction from stars and gas.</p>
    ${orbitMarkup(point)}
  </div>
  <figure class="race-figure">
    <div class="figure-heading"><strong id="scene-galaxy">${id}</strong><span><b id="scene-radius">${point.radius}</b> kpc from center</span></div>
    <div id="scene-display">${galaxyScene(point)}</div>
    <figcaption class="race-legend">
      <span class="legend-measured"><i></i>Measured speed <b data-laps="observed">1.00 laps</b></span>
      <span class="legend-model"><i></i>Stars + gas <b data-laps="baryonic">${(point.baryonic/point.observed).toFixed(2)} laps</b></span>
    </figcaption>
    <div class="race-caption"><span>Illustrated orbits · time compressed<br>Shared track at the selected radius</span><button type="button" id="motion-toggle" data-js-control hidden>Pause motion</button></div>
  </figure>
</section>
<section class="radius-lab" id="radius-lab" aria-labelledby="radius-title"><div class="section-heading"><div><span class="overline">Repeat the comparison</span><h2 id="radius-title">Try another <em>radius.</em></h2></div><p>Select a measurement closer to the center, or choose another galaxy to compare its outermost measurement.</p></div><nav class="galaxy-picker" aria-label="Choose a real galaxy" data-js-control hidden>${EXAMPLE_IDS.map(g=>`<button type="button" data-example="${g}" aria-pressed="${g===id}"><strong>${g}</strong><span>${LABELS[g]}</span></button>`).join('')}</nav><div class="radius-control" data-js-control hidden><label for="radius-slider">Choose a measured radius <output id="radius-value">${c.r[index]} kpc</output></label><input id="radius-slider" type="range" min="0" max="${index}" step="1" value="${index}" aria-describedby="radius-help"><div class="range-ends"><span id="radius-first">${c.r[0]} kpc</span><span id="radius-last">${c.r[index]} kpc</span></div><div class="radius-shortcuts"><button type="button" data-radius-end="inner">Inner measurement</button><button type="button" data-radius-end="outer">Outer measurement</button></div><p id="radius-help">Each stop is a real measurement. No points are interpolated.</p></div><a href="#orbit-stage" data-jump="orbit-stage" class="quiet-link">View the orbit ↑</a></section>
</details>
<section class="section-block assumptions-lab" id="assumptions-lab" aria-labelledby="assumption-title"><div class="section-heading"><div><span class="overline">THE SAME 100 GALAXIES</span><h2 id="assumption-title" tabindex="-1">Change the mass<br>of the <em>stars.</em></h2></div><p>How much mass does the same starlight represent? Choose an estimate and see which halo shape fits each galaxy more closely.</p></div><div class="assumption-workspace"><div class="population-side"><div class="population-toolbar"><span>100 GALAXIES / FIXED POSITIONS</span><label class="flip-filter" data-js-control hidden><input type="checkbox" id="highlight-flips"> Highlight galaxies that switch</label></div><div id="population-grid" class="population-grid" role="group" aria-label="100 galaxies in fixed alphabetical order. Arrow keys move between galaxies.">${populationGrid(sensitivity)}</div><div class="population-key"><span><i class="burkert-dot"></i>Burkert lower χ²</span><span><i class="nfw-dot"></i>NFW lower χ²</span><span><i class="bound-dot"></i>Outline: bound flag</span></div><p class="grid-help">Every mark is the same galaxy in every scenario. Select one to inspect its recorded fits.</p></div><div class="scenario-side"><span class="control-heading">Mass assigned to the same starlight</span><div class="scenario-switch" role="group" aria-label="Choose a recorded disc mass-to-light ratio" data-js-control hidden>${[['0.3','Lighter stars'],['0.5','Paper baseline'],['0.7','Heavier stars']].map(([ml,label])=>`<button type="button" data-scenario="${ml}" aria-pressed="${ml==='0.5'}"><strong>${ml}</strong><span>${label}</span></button>`).join('')}</div><p id="scenario-assumptions">Disc M/L <strong>0.5</strong> · bulge <strong>0.70</strong><br>Same observations · 5 km/s error floor</p><div id="scenario-readout" class="scenario-readout" aria-live="polite">${scenarioReadout(sensitivity)}</div><p class="scenario-caution">Counts of lower χ², not probabilities or votes for dark matter.</p><div class="population-inspector" id="population-inspector" aria-live="polite">${populationInspection(sensitivity)}</div><p class="try-note">Try <strong>0.3 → 0.7</strong>. NGC2955 changes preference. The measured motion has not changed.</p></div></div><div class="takeaway"><div><strong>30<span>/100</span></strong><p>galaxies change preference<br>between the two endpoints.</p></div><p>The measured speeds stay fixed.<br><em>Only the assumed stellar mass changes.</em></p></div><p class="scenario-scope" id="scenario-scope">Baseline: 13 within |Δχ²| &lt; 2; 25 with a parameter-bound flag. All three choices are existing recorded fits. Only this population comparison changes; the rotation curves above stay at the paper baseline.</p><details class="static-scenarios" open><summary>All three recorded outcomes</summary>${scenarioTable(sensitivity)}</details><div class="sample-scope"><strong>175</strong><span>galaxies in the SPARC catalog</span><i>→</i><strong>100</strong><span>in this paper sample<br>2,742 measured radii</span></div><p class="sample-counts">The working paper used 100 of the 175 galaxies. Of the 75 excluded, 53 had too few measurements, 12 failed the quality cut, and 10 were viewed too nearly face-on. The four examples above illustrate different curve shapes. <a data-sample-manifest href="/projects/papers/dark-matter-2026/sample_selection.csv" download="SPARC_sample_selection.csv">Download the 175 selection records (CSV)</a>.</p></section>
<details class="full-analysis" id="full-analysis"><summary><span>Open the full <em>analysis.</em></span><small>Rotation curves, halo models and source data</small><b aria-hidden="true">+</b></summary><section class="motion-lab section-block" id="motion-lab" aria-labelledby="motion-title"><div class="section-heading"><div><span class="overline">Selected measurement</span><h2 id="motion-title" tabindex="-1">Read the <em>curve.</em></h2></div><p>Each point marks a measured speed. Select one to compare it with the stars-and-gas prediction at the same radius.</p></div><div class="motion-workspace"><div class="plot-side"><div class="chart-topline"><span id="chart-galaxy">${id}</span><label class="analysis-galaxy" data-js-control hidden>Galaxy <select id="analysis-galaxy">${EXAMPLE_IDS.map(g=>`<option value="${g}"${g===id?' selected':''}>${g.replace(/^(NGC|DDO|IC)/,'$1 ')}</option>`).join('')}</select></label><span id="chart-count">${c.r.length} measured radii</span></div><div id="explorer-chart">${explorerSVG(id,c,index)}</div><div class="motion-legend"><span><i class="observed-key"></i>Measured speed</span><span><i class="baryonic-key"></i>Stars + gas model</span><span class="halo-legend"><i class="nfw-key"></i>NFW total model</span><span class="halo-legend"><i class="burkert-key"></i>Burkert total model</span></div><div class="reveal-control"><button type="button" id="reveal-models" class="primary-button" aria-pressed="false" data-js-control hidden>Reveal the halo models <span>+</span></button></div><p class="chart-note">Errors include the paper’s 5 km/s floor. Lines connect stored model predictions.</p></div><div class="reading-side"><div id="point-readout" aria-live="polite">${pointReadout(id,c,index)}</div><a class="quiet-link" id="real-galaxy-link" data-active-sandbox href="/projects/play/gravity/?galaxy=${id}#real" target="_blank" rel="noopener">Explore ${id} in the sandbox ↗</a></div></div><div class="model-reveal"><div><span class="overline">WHAT COULD EXPLAIN THE GAP?</span><h3>Add a different<br>distribution of matter.</h3><p>These two halo models offer different explanations for the same measured motion.</p></div><div class="model-action"><p class="model-prompt">Use “Reveal the halo models” above to compare their stored predictions with the measurements.</p><div class="model-readout" id="model-readout">${modelReadout(id,c)}</div><p class="baseline-note">Frozen baseline curves: disc M/L 0.5, bulge 0.7. The interactive sandbox uses its own settings.</p></div></div></section>
<section class="section-block comparison-section" id="comparison" aria-labelledby="comparison-title"><div class="section-heading"><div><span class="overline">Four example galaxies</span><h2 id="comparison-title" tabindex="-1">One galaxy isn’t<br><em>the whole picture.</em></h2></div><p>Four deliberately chosen examples. The same physical axes. Different shapes—and different fit outcomes.</p></div><div class="compact-legend"><span><i class="observed-key"></i>Observed</span><span><i class="baryonic-key"></i>Stars + gas</span><span><i class="nfw-key"></i>NFW total</span><span><i class="burkert-key"></i>Burkert total</span></div><div id="comparison-display">${comparisonView(curves)}</div></section>
<details class="evidence-drawer" id="evidence"><summary><span>Inspect the evidence</span><small>Measurements, fit records, assumptions and sources</small><b aria-hidden="true">+</b></summary><div class="evidence-content"><p class="static-status" id="static-status">Complete frozen still: all measurements and all three assumption outcomes are available below. Interactive controls are enabled when the exports load.</p><h3>The four example records</h3>${EXAMPLE_IDS.map(g=>`<details><summary>${g} · ${curves[g].r.length} measured radii</summary>${exampleView(g,curves[g])}</details>`).join('')}<h3>The baseline population</h3>${populationView(fits,summary)}<h3>The assumption experiment</h3>${scenarioTable(sensitivity)}${sensitivityRecords(sensitivity)}<p>Full precision: <a href="${PAPER_ROOT}profile_fits.csv">profile_fits.csv</a>. The four illustrative curve examples do not switch profile preference in this M/L experiment.</p></div></details>
<aside class="assumptions" aria-label="Scientific scope and sources">
  <p class="fixed-note"><strong>Fixed baseline:</strong> disc mass-to-light ratio 0.5; bulge 0.7. Catalog distance and inclination are held fixed. The bars are the quoted velocity errors combined in quadrature with an analyst-chosen 5 km/s floor, already included in the stored values.</p>
  <p><strong>What each view shows.</strong> The opening samples the selected galaxy’s optical survey image. Its brightness and shape guide the star field. Heights above and below the disk are modeled, and the camera moves around the galaxy. SPARC supplies the measured gas speeds and their uncertainties. The stars-and-gas and halo curves give model predictions. The two markers on the schematic orbit use one selected radius and a shared accelerated clock to compare the measured and predicted speeds.</p>
  <details><summary>Selection, limitations and provenance</summary>
    <p><strong>Selection:</strong> Q ≤ 2; inclination ≥ 30°; at least 12 positive, finite radius/speed/error rows. The parent catalog has 175 entries. The paper includes 100; the remaining 75 are excluded for 53 insufficient radial samples, 12 quality flags and 10 low inclinations, assigned in priority order. This is not a volume-complete sample.</p>
    <p>NGC2403, DDO154, NGC3198 and IC2574 are the paper’s four illustrative examples, selected to show varied curve shapes. Their relative model counts are not a population estimate. Only the full 100-galaxy result is used for the comparison above.</p>
    <p><strong>Model assumptions:</strong> NFW and Burkert each fit two halo parameters under broad bounds; no cosmological concentration prior. The objective assumes independent Gaussian errors, while the actual radial measurements share systematic uncertainties. The analysis does not propagate distance or inclination uncertainty, fit beam smearing or asymmetric drift, or include covariance. Parameter degeneracy and bounds limit interpretation.</p>
    <p>Δχ² = χ²<sub>NFW</sub> − χ²<sub>Burkert</sub>. Positive means Burkert has lower χ² under these assumptions. It is not a calibrated p-value, posterior probability, population model probability or a test of particle identity. A lower score does not establish absolute fit acceptability. Modified gravity was not tested.</p>
    <p><strong>Exploratory working paper, not peer-reviewed.</strong> Frozen results dated 2026-11-13; publication context and sources are retained in the <a href="/projects/papers/dark-matter-2026/" target="_blank" rel="noopener">paper</a>. This preview reads existing outputs and does not rerun the scientific analysis. The synthetic-recovery experiment is separate and is not plotted here.</p>
    <p>Observations: <a href="https://astroweb.cwru.edu/SPARC/" target="_blank" rel="noopener">SPARC — Lelli, McGaugh &amp; Schombert (2016), AJ 152, 157</a>, with original observation references in the selection file. Original data rights remain with their creators; the repository’s license does not relicense third-party observations. ${plateCredit()}</p>
    <p>Original research results and figures: Brandon Frank Han-Chween Huang, CC BY 4.0. Code: Apache 2.0. Research snapshot reviewed at <a href="https://github.com/bomberJV/dark-matter-research/tree/3bb891e3775fa404e420bdb936e6ca9c656326ba" target="_blank" rel="noopener">3bb891e</a>; SPARC outputs agree with the website’s existing imported snapshot. The charts here are redrawn from those numerical exports.</p>
    <div class="source-links"><a href="/projects/papers/dark-matter-2026/curves.json">Four curves · JSON</a><a href="/projects/papers/dark-matter-2026/fits.json">100 fits · JSON</a><a href="/projects/papers/dark-matter-2026/summary.json">Summary · JSON</a><a href="/projects/papers/dark-matter-2026/sample_selection.csv">175 selection outcomes · CSV</a><a href="https://github.com/bomberJV/dark-matter-research/blob/3bb891e3775fa404e420bdb936e6ca9c656326ba/REPRODUCING.md" target="_blank" rel="noopener">Reproduction instructions ↗</a></div>
  </details>
</aside>
</details>
<section class="closing section-block"><span class="overline">KEEP THE QUESTION OPEN</span><h2>We can measure the motion.<br><em>Explaining it is harder.</em></h2><p>These fits compare two halo profiles under specific assumptions. They do not establish what dark matter is, or test every possible explanation.</p><div class="closing-actions"><a class="primary-link" href="${RETURN}" data-return-film>Explore all projects <span>↗</span></a><a class="quiet-link" data-active-sandbox href="/projects/play/gravity/?galaxy=${id}#real" target="_blank" rel="noopener">Try the full galaxy sandbox ↗</a></div></section>
</div></main>`;
}

export async function enhance(scope = document, { embedded=false, onReturn=null } = {}) {
  const root=scope.querySelector('[data-sparc-bridge]'); if(!root)return;
  const $=selector=>scope.querySelector(selector), $$=selector=>[...scope.querySelectorAll(selector)];
  if(scope.host)scope.host.classList.toggle('embedded',embedded);else document.documentElement.classList.toggle('embedded',embedded);
  $$('[data-return-film]').forEach(a=>a.addEventListener('click',e=>{if(onReturn){e.preventDefault();onReturn();}}));
  $$('[data-jump]').forEach(a=>a.addEventListener('click',e=>{const section=$('#'+a.dataset.jump);if(section){e.preventDefault();if(section.tagName==='DETAILS')section.open=true;section.scrollIntoView({block:'start',behavior:'instant'});section.querySelector('summary,h1,h2')?.focus({preventScroll:true});}}));
  if(typeof location!=='undefined' && new URLSearchParams(location.search).get('still')==='1'){
    $('.phone-camera input[value="sky"]').checked=true;
    root.dataset.ready='still';return;
  }
  try {
    const inline=$('#sparc-frozen'); let data;
    if(inline)data=JSON.parse(inline.textContent);
    else {const values=await Promise.all(['curves.json','fits.json','summary.json','profile_fits.csv'].map(async name=>{const r=await fetch(PAPER_ROOT+name);if(!r.ok)throw Error('Frozen export unavailable');return name.endsWith('.csv')?r.text():r.json();}));data={curves:values[0],fits:values[1],summary:values[2],profiles:values[3]};}
    validateFrozenData(data.curves,data.fits,data.summary);
    const sensitivity=parseSensitivity(data.profiles,data.fits,data.summary);
    const motion=createMotion(scope);
    let id=FIRST_GALAXY,index=data.curves[id].r.length-1,ml='0.5',selected='NGC2955',halos=false;
    const renderPoint=()=>{
      const c=data.curves[id],p=measuredPoint(c,index);index=p.index;motion.update(p);
      $('#explorer-chart').innerHTML=explorerSVG(id,c,index);$('#point-readout').innerHTML=pointReadout(id,c,index);
      $('#radius-value').textContent=`${p.radius} kpc`;$('#radius-slider').value=String(index);
      $('#radius-slider').setAttribute('aria-valuetext',`${p.radius} kiloparsecs; observed ${fmt(p.observed)} kilometers per second; stars and gas model ${fmt(p.baryonic)}`);
      $('#scene-radius').textContent=p.radius;
      $('#explorer-chart svg').setAttribute('aria-label',`${id}: observed speeds and stars-and-gas model${halos?', with total NFW and Burkert models':''}. Selected radius ${p.radius} kiloparsecs. Exact values in the adjacent readout and evidence tables.`);
    };
    const setRadius=(at,fromPlate=false)=>{
      if(at===index)return;
      index=at;plate?.selectRadius(at,fromPlate);renderPoint();
    };
    const setGalaxy=(value,at=data.curves[value].r.length-1)=>{
      id=value;const c=data.curves[id];index=at;
      plate?.selectGalaxy(id,index);
      $('#analysis-galaxy').value=id;
      $('#scene-galaxy').textContent=id;$('#chart-galaxy').textContent=id;$('#chart-count').textContent=`${c.r.length} measured radii`;
      $('#radius-slider').max=String(c.r.length-1);$('#radius-first').textContent=`${c.r[0]} kpc`;$('#radius-last').textContent=`${c.r[index]} kpc`;$('#model-readout').innerHTML=modelReadout(id,c);
      for(const link of $$('[data-active-sandbox]'))link.href=`/projects/play/gravity/?galaxy=${id}#real`;
      $('#real-galaxy-link').textContent=`Explore ${id} in the sandbox ↗`;
      $$('[data-example]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.example===id)));renderPoint();
    };
    const inspect=galaxy=>{selected=galaxy;$('#population-inspector').innerHTML=populationInspection(sensitivity,ml,selected);$$('[data-population-id]').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.populationId===selected));b.tabIndex=b.dataset.populationId===selected?0:-1;});};
    const setScenario=value=>{
      ml=value;const s=sensitivity.scenarios[ml];$('#population-grid').innerHTML=populationGrid(sensitivity,ml,selected,true);$('#scenario-readout').innerHTML=scenarioReadout(sensitivity,ml);
      $('#scenario-assumptions').innerHTML=`Disc M/L <strong>${ml}</strong> · bulge <strong>${s.bulgeMl.toFixed(2)}</strong><br>Same observations · 5 km/s error floor`;
      $('#scenario-scope').textContent=`This scenario: ${s.within2} within |Δχ²| < 2; ${s.boundAny} with a parameter-bound flag. All three choices are existing recorded fits. Only this population comparison changes; the rotation curves above stay at the paper baseline.`;
      $$('[data-scenario]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.scenario===ml)));inspect(selected);
    };
    const plate=setupPlate(scope,data.curves,{onGalaxyChange:setGalaxy,onRadiusChange:at=>setRadius(at,true)});
    $('#chart-galaxy').hidden=true;
    $('#analysis-galaxy').addEventListener('change',e=>setGalaxy(e.target.value));
    $$('[data-example]').forEach(b=>b.addEventListener('click',()=>setGalaxy(b.dataset.example)));
    $$('[data-radius-end]').forEach(b=>b.addEventListener('click',()=>setRadius(b.dataset.radiusEnd==='inner'?0:data.curves[id].r.length-1)));
    $('#radius-slider').addEventListener('input',e=>setRadius(Number(e.target.value)));
    $('#explorer-chart').addEventListener('click',e=>{const svg=$('#explorer-chart svg');if(!svg||!svg.getBoundingClientRect)return;const rect=svg.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width*500,c=data.curves[id],r=(x-62)/416*chartDomain(c).xMax;setRadius(c.r.reduce((best,v,i)=>Math.abs(v-r)<Math.abs(c.r[best]-r)?i:best,0));});
    $('#reveal-models').addEventListener('click',()=>{halos=!halos;root.dataset.models=halos?'shown':'hidden';$('#reveal-models').setAttribute('aria-pressed',String(halos));$('#reveal-models').innerHTML=halos?'Hide the halo models <span>−</span>':'Reveal the halo models <span>+</span>';renderPoint();});
    $$('[data-scenario]').forEach(b=>b.addEventListener('click',()=>setScenario(b.dataset.scenario)));
    $('#highlight-flips').addEventListener('change',e=>$('#population-grid').classList.toggle('highlight-flips',e.target.checked));
    $('#population-grid').addEventListener('click',e=>{const b=e.target.closest('[data-population-id]');if(b)inspect(b.dataset.populationId);});
    $('#population-grid').addEventListener('keydown',e=>{const b=e.target.closest('[data-population-id]');if(!b)return;const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-10,ArrowDown:10}[e.key];if(delta===undefined)return;e.preventDefault();const at=sensitivity.ids.indexOf(b.dataset.populationId),next=sensitivity.ids[Math.max(0,Math.min(99,at+delta))];inspect(next);$(`[data-population-id="${next}"]`).focus({preventScroll:true});});
    root.classList.add('enhanced');root.dataset.models='hidden';$$('[data-js-control]').forEach(el=>el.hidden=false);$$('[data-population-id]').forEach(el=>el.disabled=false);$('.static-scenarios').open=false;
    $('#static-status').textContent='The controls use the frozen exports. All plotted measurements and all three recorded scenarios remain inspectable here.';renderPoint();root.dataset.ready='true';
    return {setActive(active){motion.setActive(active);plate?.setActive(active);},destroy(){motion.destroy();plate?.destroy();}};
  }catch{root.dataset.ready='fallback';$('#static-status').textContent='Interactive exports are unavailable. This complete still retains all four galaxies, all three recorded assumption outcomes, the full baseline population, and exact data tables.';}
}
if(typeof document!=='undefined')enhance();
