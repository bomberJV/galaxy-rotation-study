// Presentation only: every mark comes from the working paper's frozen exports.
// No catalogue ingestion, halo fitting, synthetic observations or live requests.
export const EXAMPLE_IDS = Object.freeze(['NGC2403', 'DDO154', 'NGC3198', 'IC2574']);
export const PAPER_ROOT = '/projects/papers/dark-matter-2026/';
const NS = 'http://www.w3.org/2000/svg';
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const round = (value, digits = 2) => Number(value).toFixed(digits);
const signed = value => `${value > 0 ? '+' : ''}${round(value)}`;
const NOTE = {
  NGC2403: 'The two fitted profiles separate in the inner curve. Under the paper’s fixed assumptions, NFW has the lower χ².',
  DDO154: 'A shorter, slower rotation curve. Burkert has the lower χ² here, with a difference just above the paper’s descriptive |Δχ²| < 2 band.',
  NGC3198: 'The measurements extend beyond 44 kpc. Both fitted curves track much of the outer profile; the χ² difference is just above 2.',
  IC2574: 'The observed speed rises across the measured radii. Burkert has the lower χ²; the NFW solution is flagged near a parameter boundary.'
};

export function populationRows(fits) {
  return Object.entries(fits).map(([id, fit]) => ({ id, fit, delta: fit.NFW.chi2 - fit.Burkert.chi2 }))
    .sort((a, b) => a.delta - b.delta || a.id.localeCompare(b.id));
}

export function chartDomain(curves) {
  const entries = Array.isArray(curves) ? curves : [curves];
  const radius = Math.max(...entries.flatMap(c => c.r));
  const xStep = radius > 25 ? 10 : radius > 10 ? 5 : 2;
  return {
    xMax: Math.ceil(radius / xStep) * xStep,
    yMin: Math.min(0, Math.floor(Math.min(...entries.flatMap(c => c.v.map((v, i) => v - c.err[i]))) / 20) * 20),
    yMax: Math.ceil(Math.max(...entries.flatMap(c => [...c.v.map((v, i) => v + c.err[i]), ...c.predictions.NFW, ...c.predictions.Burkert, ...c.baryonic])) / 20) * 20
  };
}

export function curveSVG(id, curve, domain = chartDomain(curve), compact = false) {
  const W = compact ? 500 : 900, H = compact ? 310 : 400;
  const L = 62, R = 22, T = 28, B = 55;
  const X = r => L + r / domain.xMax * (W - L - R);
  const Y = v => T + (domain.yMax - v) / (domain.yMax - domain.yMin) * (H - T - B);
  const path = (values, cls) => `<path class="model ${cls}" d="${curve.r.map((r,i) => `${i ? 'L' : 'M'}${round(X(r))},${round(Y(values[i]))}`).join(' ')}"/>`;
  let marks = '';
  for (let i = 0; i <= 4; i++) {
    const y = domain.yMin + (domain.yMax - domain.yMin) * i / 4;
    const x = domain.xMax * i / 4;
    marks += `<line class="grid" x1="${L}" x2="${W-R}" y1="${Y(y)}" y2="${Y(y)}"/><text class="tick" x="${L-12}" y="${Y(y)+4}" text-anchor="end">${round(y,0)}</text><text class="tick" x="${X(x)}" y="${H-B+25}" text-anchor="middle">${Number(x.toFixed(2))}</text>`;
  }
  marks += path(curve.baryonic,'baryons') + path(curve.predictions.NFW,'nfw') + path(curve.predictions.Burkert,'burkert');
  marks += curve.r.map((r,i) => `<g><title>${id}: radius ${r} kpc; observed ${curve.v[i]} km/s; effective uncertainty ±${round(curve.err[i],6)} km/s</title><line class="error" x1="${X(r)}" x2="${X(r)}" y1="${Y(curve.v[i]-curve.err[i])}" y2="${Y(curve.v[i]+curve.err[i])}"/><circle class="observation" cx="${X(r)}" cy="${Y(curve.v[i])}" r="${compact ? 2.5 : 3}"/></g>`).join('');
  return `<svg xmlns="${NS}" class="curve-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${id}: ${curve.r.length} observed speeds with effective uncertainty bars, baryonic model, and total NFW and Burkert model curves. Radius in kiloparsecs, speed in kilometers per second. Tabulated values and a full-precision source link follow."><title>${id} · observed rotation curve and frozen model fits</title>${marks}<text class="axis-title" x="${L}" y="14">SPEED · KM/S</text><text class="axis-title" x="${(L+W-R)/2}" y="${H-6}" text-anchor="middle">RADIUS · KPC</text></svg>`;
}

export function populationSVG(fits) {
  const rows = populationRows(fits), W = 800, H = 445, L = 66, R = 28, T = 54, B = 58;
  // Explicit symmetric log: sign(delta) * log10(1 + abs(delta)/2).
  const symlog = d => Math.sign(d) * Math.log10(1 + Math.abs(d)/2);
  const top = Math.ceil(Math.max(...rows.map(r => Math.abs(r.delta))) / 50) * 50;
  const X = index => L + index / (rows.length - 1) * (W - L - R);
  const Y = d => T + (symlog(top) - symlog(d)) / (2 * symlog(top)) * (H - T - B);
  let content = `<rect class="near-tie" x="${L}" y="${Y(2)}" width="${W-L-R}" height="${Y(-2)-Y(2)}"/>`;
  for (const tick of [-100,-20,-2,0,2,20,100]) content += `<line class="grid ${tick===0?'zero':''}" x1="${L}" x2="${W-R}" y1="${Y(tick)}" y2="${Y(tick)}"/><text class="tick" x="${L-12}" y="${Y(tick)+4}" text-anchor="end">${tick>0?'+':''}${tick}</text>`;
  for (const rank of [1,25,50,75,100]) content += `<text class="tick" x="${X(rank-1)}" y="${H-B+25}" text-anchor="middle">${rank}</text>`;
  content += rows.map((row,index) => {
    const chosen = EXAMPLE_IDS.includes(row.id), bound = row.fit.NFW.bound || row.fit.Burkert.bound;
    const title = `${row.id}; rank ${index+1}; Δχ² ${signed(row.delta)}; ${row.delta>0?'Burkert':'NFW'} lower χ²${bound?'; boundary flagged':''}`;
    return `<circle class="population-point ${row.delta>0?'burkert-point':'nfw-point'} ${chosen?'chosen':''} ${bound?'boundary':''}" data-galaxy="${escape(row.id)}" cx="${X(index)}" cy="${Y(row.delta)}" r="${chosen?5:3.25}"><title>${escape(title)}</title></circle>`;
  }).join('');
  const offsets = {NGC2403:[48,-22],NGC3198:[-60,50],DDO154:[60,-35],IC2574:[20,-36]};
  for (const id of EXAMPLE_IDS) {
    const i = rows.findIndex(row => row.id === id), row = rows[i], [dx,dy] = offsets[id];
    content += `<line class="leader" x1="${X(i)}" y1="${Y(row.delta)}" x2="${X(i)+dx}" y2="${Y(row.delta)+dy}"/><text class="example-label" x="${X(i)+dx}" y="${Y(row.delta)+dy+(dy>0?16:-8)}" text-anchor="middle">${id}</text>`;
  }
  return `<svg xmlns="${NS}" class="population-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="All 100 paper galaxies, sorted by NFW minus Burkert chi-squared on a symmetric-log axis. 63 have lower Burkert chi-squared, 37 lower NFW; the four illustrative galaxies are highlighted. Full values follow in the table."><title>100 galaxies · conditional fit comparison</title>${content}<text class="axis-title" x="${L}" y="18">Δχ² · SYMMETRIC LOG</text><text class="direction" x="${W-R}" y="18" text-anchor="end">+ BURKERT LOWER · − NFW LOWER</text><text class="axis-title" x="${(L+W-R)/2}" y="${H-5}" text-anchor="middle">GALAXY RANK · SORTED BY Δχ²</text></svg>`;
}

export function measurementTable(id, curve) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="${id} measurement table"><table><caption>${id} · frozen paper values, displayed to 6 decimal places where needed. Full precision: <a href="${PAPER_ROOT}curves.json">curves.json</a>.</caption><thead><tr><th scope="col">Radius<br>kpc</th><th scope="col">Observed<br>km/s</th><th scope="col">Effective ±σ<br>km/s</th><th scope="col">Baryonic<br>km/s</th><th scope="col">NFW total<br>km/s</th><th scope="col">Burkert total<br>km/s</th></tr></thead><tbody>${curve.r.map((r,i)=>`<tr><td>${r}</td><td>${curve.v[i]}</td><td>${round(curve.err[i],6)}</td><td>${round(curve.baryonic[i],6)}</td><td>${round(curve.predictions.NFW[i],6)}</td><td>${round(curve.predictions.Burkert[i],6)}</td></tr>`).join('')}</tbody></table></div>`;
}

export function fitTable(fits, ids = Object.keys(fits)) {
  return `<div class="table-scroll" tabindex="0" role="region" aria-label="Frozen fit statistics"><table><caption>Frozen baseline fits · Δχ² = χ²<sub>NFW</sub> − χ²<sub>Burkert</sub>. Full precision and fitted parameters: <a href="${PAPER_ROOT}fits.json">fits.json</a>.</caption><thead><tr><th scope="col">Galaxy</th><th scope="col">NFW χ²</th><th scope="col">Burkert χ²</th><th scope="col">Δχ²</th><th scope="col">Boundary flag</th></tr></thead><tbody>${ids.map(id=>{const f=fits[id];return `<tr${EXAMPLE_IDS.includes(id)?' class="selected-row"':''}><th scope="row">${escape(id)}</th><td>${round(f.NFW.chi2,6)}</td><td>${round(f.Burkert.chi2,6)}</td><td>${round(f.NFW.chi2-f.Burkert.chi2,6)}</td><td>${[f.NFW.bound?'NFW':'',f.Burkert.bound?'Burkert':''].filter(Boolean).join(', ')||'None'}</td></tr>`;}).join('')}</tbody></table></div>`;
}

export function exampleView(id, curve) {
  const delta = curve.fits.NFW.chi2-curve.fits.Burkert.chi2;
  return `<div class="example-heading"><div><span class="overline">Example ${String(EXAMPLE_IDS.indexOf(id)+1).padStart(2,'0')} / 04</span><h2 tabindex="-1">${id}</h2></div><p>${curve.r.length} measured radii<br>${curve.r[0]}–${curve.r.at(-1)} kpc</p></div><figure><div class="desktop-curve">${curveSVG(id,curve)}</div><div class="mobile-curve">${curveSVG(id,curve,chartDomain(curve),true)}</div><figcaption>Observed points; modeled lines connect stored predictions only. No interpolated observations. Axes fit this galaxy. Error bars include the paper’s 5 km/s floor.</figcaption></figure><div class="example-reading"><p>${NOTE[id]}</p><p class="delta">Δχ² <strong>${signed(delta)}</strong>${curve.fits.NFW.bound?'<span> NFW boundary flagged</span>':''}</p></div><div class="example-links"><a class="text-link real-galaxy-link" href="/projects/play/gravity/?galaxy=${id}#real" target="_blank" rel="noopener">Explore ${id} in Real galaxies ↗</a><span>Interactive sandbox fits use its own settings.</span></div><details class="measurements"><summary>Inspect all ${curve.r.length} measurements and the stored fits</summary>${fitTable({[id]:curve.fits},[id])}${measurementTable(id,curve)}</details>`;
}

export function comparisonView(curves) {
  const domain=chartDomain(EXAMPLE_IDS.map(id=>curves[id]));
  return `<p class="axis-note">Every panel uses the same physical axes: 0–${domain.xMax} kpc and ${domain.yMin}–${domain.yMax} km/s. No radius or velocity normalization.</p><div class="comparison-grid">${EXAMPLE_IDS.map(id=>`<figure><figcaption><strong>${id}</strong><span>${curves[id].r.length} radii · Δχ² ${signed(curves[id].fits.NFW.chi2-curves[id].fits.Burkert.chi2)}</span></figcaption>${curveSVG(id,curves[id],domain,true)}${id==='IC2574'?'<p class="flag">NFW fit near a parameter boundary.</p>':''}</figure>`).join('')}</div><p class="selection-note">These four were selected in the paper to show varied rotation-curve shapes. They are not a random sample and do not estimate population frequencies.</p><details><summary>Compare the four frozen fit records</summary>${fitTable(Object.fromEntries(EXAMPLE_IDS.map(id=>[id,curves[id].fits])),EXAMPLE_IDS)}</details><details><summary>Read every plotted measurement</summary>${EXAMPLE_IDS.map(id=>`<h3>${id}</h3>${measurementTable(id,curves[id])}`).join('')}</details>`;
}

export function populationView(fits, summary) {
  const rows=populationRows(fits);
  return `<div class="population-statement"><p><strong>${summary.burkert_lower_chi2}</strong> Burkert lower χ²</p><span>of ${summary.sample_n}</span><p><strong>${summary.nfw_lower_chi2}</strong> NFW lower χ²</p></div><figure>${populationSVG(fits)}<figcaption>One point per included galaxy. Large white rings mark the four examples; open points flag a fit near a parameter bound. The shaded band is |Δχ²| &lt; 2.</figcaption></figure><p class="axis-note">Vertical transform: sign(Δχ²) × log₁₀(1 + |Δχ²| / 2). Tick labels show the original χ² difference. The transform compresses the tails; it changes no score.</p><div class="population-notes"><p><strong>${summary.within_2} / ${summary.sample_n}</strong> are within |Δχ²| &lt; 2, a descriptive band rather than a significance threshold.</p><p><strong>${summary.baseline_bound_any} / ${summary.sample_n}</strong> have at least one profile near a parameter boundary.</p><p><strong>${summary.preference_sign_changes_ml_03_to_07} / ${summary.sample_n}</strong> reverse preference sign when disc M/L changes from 0.3 to 0.7.</p></div><p class="conclusion">The comparison depends on the assumptions.<br><em>A lower χ² does not identify dark matter.</em></p><details><summary>Inspect the full ${summary.sample_n}-galaxy comparison</summary>${fitTable(fits,rows.map(row=>row.id))}</details>`;
}

export function validateFrozenData(curves, fits, summary) {
  const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(!record(curves)||!record(fits)||!record(summary)) throw new Error('Missing frozen exports');
  if (summary.sample_n!==100 || summary.parent_n!==175 || summary.radial_points!==2742 || Object.keys(fits).length!==100) throw new Error('Unexpected frozen sample');
  if(summary.baseline_disc_ml!==0.5||summary.baseline_bulge_ml!==0.7||summary.error_floor_kms!==5||summary.optimizer_failures!==0) throw new Error('Unexpected baseline assumptions');
  const validFit=fit=>record(fit)&&Number.isFinite(fit.chi2)&&fit.chi2>=0&&Array.isArray(fit.p)&&fit.p.length===2&&fit.p.every(Number.isFinite)&&typeof fit.bound==='boolean'&&fit.success===true;
  for(const fit of Object.values(fits)){
    if(!record(fit)||!validFit(fit.NFW)||!validFit(fit.Burkert)) throw new Error('Invalid population fit');
  }
  for(const id of EXAMPLE_IDS){
    const c=curves[id],f=fits[id];
    if(!record(c)||!f||!Array.isArray(c.r)||c.r.length<12||!['r','v','err','baryonic'].every(k=>Array.isArray(c[k])&&c[k].length===c.r.length&&c[k].every(Number.isFinite))||!record(c.predictions)||!record(c.fits)) throw new Error('Unexpected example export');
    if(!c.r.every((r,i)=>r>0&&(i===0||r>c.r[i-1]))||!c.v.every(v=>v>0)||!c.err.every(e=>e>0)||!c.baryonic.every(v=>v>=0)) throw new Error('Invalid example measurements');
    for(const profile of ['NFW','Burkert']){
      const prediction=c.predictions[profile],fit=c.fits[profile];
      if(!Array.isArray(prediction)||prediction.length!==c.r.length||!prediction.every(v=>Number.isFinite(v)&&v>=0)||!validFit(fit)||fit.chi2!==f[profile].chi2||fit.bound!==f[profile].bound||fit.success!==f[profile].success||!fit.p.every((p,i)=>p===f[profile].p[i])) throw new Error('Example fit mismatch');
    }
  }
  const rows=populationRows(fits);
  if(!rows.every(row=>Number.isFinite(row.delta))||summary.burkert_lower_chi2!==63||summary.nfw_lower_chi2!==37||summary.within_2!==13||summary.baseline_bound_any!==25||rows.filter(r=>r.delta>0).length!==summary.burkert_lower_chi2||rows.filter(r=>r.delta<0).length!==summary.nfw_lower_chi2||rows.filter(r=>Math.abs(r.delta)<2).length!==summary.within_2||rows.filter(r=>r.fit.NFW.bound||r.fit.Burkert.bound).length!==summary.baseline_bound_any) throw new Error('Frozen summary mismatch');
  // The bridge has baseline per-galaxy fits only; sensitivity remains a checked,
  // explicitly frozen aggregate from summary.json, not a recomputation here.
  if(summary.preference_sign_changes_ml_03_to_07!==30||!Array.isArray(summary.ml_sensitivity)||summary.ml_sensitivity.length!==3) throw new Error('Unexpected sensitivity summary');
  const sensitivity=[[0.3,47,53,17],[0.5,63,37,13],[0.7,77,23,15]];
  for(const [ml,burkert,nfw,within] of sensitivity){
    const matches=summary.ml_sensitivity.filter(row=>row.ml===ml);
    if(matches.length!==1||matches[0].burkert_lower_chi2!==burkert||matches[0].nfw_lower_chi2!==nfw||matches[0].within_2!==within||!Number.isFinite(matches[0].median_delta)) throw new Error('Unexpected sensitivity summary');
  }
}

