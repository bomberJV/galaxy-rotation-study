import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  EXAMPLE_IDS, chartDomain, curveSVG, populationRows, populationSVG,
  exampleView, comparisonView, populationView, measurementTable, validateFrozenData, enhance,
  FIRST_GALAXY, measuredPoint, explorerSVG, pointReadout, modelReadout, populationGrid, scenarioReadout,
  populationInspection, scenarioTable, sensitivityRecords, experienceMarkup,
} from '../src/sparc-bridge.js';
import { parseSensitivity } from '../src/sparc-sensitivity.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const paper = 'research/';
const [curves, fits, summary] = await Promise.all(['curves.json', 'fits.json', 'summary.json'].map(async (file) => JSON.parse(await read(paper + file))));
const profiles = await read(paper + 'profile_fits.csv');
const sensitivity = parseSensitivity(profiles, fits, summary);
const [page, css] = await Promise.all(['dist/index.html', 'src/sparc-bridge.css'].map(read));
const html = page.split('<script id="sparc-frozen"')[0];
const fixture = () => structuredClone({ curves, fits, summary, profiles });
const count = (text, pattern) => [...text.matchAll(pattern)].length;
const nonExample = Object.keys(fits).find((id) => !EXAMPLE_IDS.includes(id) && fits[id].NFW.chi2 - fits[id].Burkert.chi2 > 2);

test('runtime validation accepts the frozen inputs without mutating them', () => {
  const data = fixture(), before = structuredClone(data);
  assert.doesNotThrow(() => validateFrozenData(data.curves, data.fits, data.summary));
  assert.deepEqual(data, before);
});

test('runtime validation rejects absent or structurally corrupt measurements', async (t) => {
  const cases = {
    'missing example': d => { delete d.curves.DDO154; },
    'missing model predictions': d => { delete d.curves.DDO154.predictions; },
    'short prediction array': d => { d.curves.DDO154.predictions.NFW.pop(); },
    'empty aligned arrays': d => { for (const key of ['r', 'v', 'err', 'baryonic']) d.curves.DDO154[key] = []; d.curves.DDO154.predictions = { NFW: [], Burkert: [] }; },
    'zero radius': d => { d.curves.DDO154.r[0] = 0; },
    'zero uncertainty': d => { d.curves.DDO154.err[0] = 0; },
    'negative speed': d => { d.curves.DDO154.v[0] = -1; },
    'non-finite prediction': d => { d.curves.DDO154.predictions.Burkert[0] = NaN; },
    'non-finite measurement': d => { d.curves.DDO154.v[0] = Infinity; },
    'example fit disagreement': d => { d.curves.DDO154.fits.NFW.chi2 += 1; },
  };
  for (const [name, mutate] of Object.entries(cases)) await t.test(name, () => {
    const d = fixture(); mutate(d);
    assert.throws(() => validateFrozenData(d.curves, d.fits, d.summary));
  });
});

test('runtime validation rejects corrupt non-example fits before plotting the population', async (t) => {
  const cases = {
    Infinity: d => { d.fits[nonExample].NFW.chi2 = Infinity; },
    NaN: d => { d.fits[nonExample].NFW.chi2 = NaN; },
    'negative chi-squared': d => { d.fits[nonExample].Burkert.chi2 = -1; },
    'missing model': d => { delete d.fits[nonExample].NFW; },
    'missing parameters': d => { delete d.fits[nonExample].NFW.p; },
    'infinite parameter': d => { d.fits[nonExample].NFW.p[0] = Infinity; },
    'failed optimizer': d => { d.fits[nonExample].NFW.success = false; },
    'nonboolean boundary flag': d => { d.fits[nonExample].NFW.bound = 'false'; },
    'changed boundary count': d => { d.summary.baseline_bound_any = 24; },
    'missing population member': d => { delete d.fits[nonExample]; },
  };
  for (const [name, mutate] of Object.entries(cases)) await t.test(name, () => {
    const d = fixture(); mutate(d);
    assert.throws(() => validateFrozenData(d.curves, d.fits, d.summary));
  });
});

test('runtime validation rejects assumptions or summaries that contradict visible copy', async (t) => {
  for (const [key, value] of Object.entries({ sample_n: 99, parent_n: 174, radial_points: 2741,
    baseline_disc_ml: 0.7, baseline_bulge_ml: 0.9, error_floor_kms: 0,
    burkert_lower_chi2: 64, nfw_lower_chi2: 36, within_2: 12,
    baseline_bound_any: 24, preference_sign_changes_ml_03_to_07: 29 })) {
    await t.test(key, () => {
      const d = fixture(); d.summary[key] = value;
      assert.throws(() => validateFrozenData(d.curves, d.fits, d.summary));
    });
  }
});

test('the population renders exactly 100 unique real records, four selected examples and 25 boundary flags', () => {
  const svg = populationSVG(fits);
  const marks = [...svg.matchAll(/<circle class="([^"]*population-point[^"]*)" data-galaxy="([^"]+)"[^>]*>/g)];
  assert.equal(marks.length, 100);
  assert.deepEqual(marks.map((m) => m[2]).sort(), Object.keys(fits).sort());
  assert.deepEqual(marks.filter((m) => /\bchosen\b/.test(m[1])).map((m) => m[2]).sort(), [...EXAMPLE_IDS].sort());
  assert.equal(marks.filter((m) => /\bboundary\b/.test(m[1])).length, 25);
  assert.equal(marks.filter((m) => /\bburkert-point\b/.test(m[1])).length, 63);
  assert.equal(marks.filter((m) => /\bnfw-point\b/.test(m[1])).length, 37);
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
  const rows = populationRows(fits);
  assert.ok(rows.every((row, i) => i === 0 || rows[i - 1].delta <= row.delta));
  assert.equal(rows[0].id, 'NGC2841');
  assert.equal(rows.at(-1).id, 'ESO563-G021');
});

test('the four comparison panels share physical axes and preserve every observed point', () => {
  const domain = chartDomain(EXAMPLE_IDS.map((id) => curves[id]));
  // IC2574's innermost effective uncertainty crosses zero; do not clip that bar.
  assert.deepEqual(domain, { xMax: 50, yMin: -20, yMax: 180 });
  const markup = comparisonView(curves);
  assert.equal(count(markup, /class="curve-chart"/g), 4);
  assert.match(markup, /No radius or velocity normalization/);
  for (const id of EXAMPLE_IDS) {
    const svg = curveSVG(id, curves[id], domain, true);
    assert.ok(markup.includes(svg), `${id} uses the identical common domain`);
    assert.equal(count(svg, /class="observation"/g), curves[id].r.length);
    assert.equal(count(svg, /class="error"/g), curves[id].r.length);
    assert.equal(count(svg, /class="model /g), 3);
    assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    const observations = [...svg.matchAll(/<circle class="observation" cx="([^"]+)" cy="([^"]+)"/g)];
    observations.forEach((match, i) => {
      const expectedX = 62 + curves[id].r[i] / domain.xMax * (500 - 62 - 22);
      const expectedY = 28 + (domain.yMax - curves[id].v[i]) / (domain.yMax - domain.yMin) * (310 - 28 - 55);
      assert.ok(Math.abs(+match[1] - expectedX) < 1e-10);
      assert.ok(Math.abs(+match[2] - expectedY) < 1e-10);
    });
  }
});

test('the no-JavaScript still preserves the complete motion, comparison and three-scenario evidence', () => {
  // Recover the source template's paths from embedded files for comparison.
  const sourceView=html.replaceAll('href="https://brandonfhuang.com/', 'href="/')
    .replace(/class="spiral-poster" src="data:[^"]+"/,'class="spiral-poster" src="/home/sparc-survey-fields.webp"')
    .replace(/class="mobile-field" src="data:[^"]+"/,'class="mobile-field" src="/home/sparc-phone-fields.webp"')
    .replace(/data-light-maps hidden src="data:[^"]+"/,'data-light-maps hidden src="/home/sparc-light-maps.webp"')
    .replace(/data-sample-manifest download="[^"]+" href="data:[^"]+"/,'data-sample-manifest href="/projects/papers/dark-matter-2026/sample_selection.csv"');
  assert.ok(sourceView.includes(experienceMarkup(curves, fits, summary, sensitivity)), 'the complete generated experience matches its frozen inputs');
  assert.ok(sourceView.includes(explorerSVG(FIRST_GALAXY, curves[FIRST_GALAXY])), 'the opening chart contains measured points and stored predictions');
  assert.ok(sourceView.includes(pointReadout(FIRST_GALAXY, curves[FIRST_GALAXY], curves[FIRST_GALAXY].r.length - 1)), 'opening readout parity');
  assert.ok(sourceView.includes(comparisonView(curves)), 'all four aligned curves and tables have parity');
  assert.ok(sourceView.includes(populationView(fits, summary)), 'all 100 records and summary have parity');
  assert.ok(sourceView.includes(scenarioTable(sensitivity)), 'all three scenario outcomes available without changing a control');
  assert.ok(sourceView.includes(sensitivityRecords(sensitivity)), 'every recorded scenario fit remains inspectable');
  for (const id of EXAMPLE_IDS) {
    assert.ok(sourceView.includes(exampleView(id, curves[id])), `${id} full example`);
    assert.ok(sourceView.includes(measurementTable(id, curves[id])), `${id} accessible table`);
  }
  assert.match(html, /class="static-scenarios" open/);
  const hiddenPanels = [...html.matchAll(/<section\b[^>]*\bhidden\b[^>]*>/g)].map(match => match[0]);
  assert.equal(hiddenPanels.length, 2);
  assert.ok(hiddenPanels.every(tag => /data-plate-panel="[12]"/.test(tag)), 'only the two enhanced views start hidden');
  assert.match(html, /class="plate-static-link" href="#full-analysis"/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(html, /<strong>175<\/strong><span>galaxies in the SPARC catalog/);
  assert.match(html, /<strong>100<\/strong><span>in this paper sample<br>2,742 measured radii/);
  assert.match(html, /Shared track at the selected radius/);
});

test('the radius explorer selects recorded measurements without interpolating data', () => {
  for (const id of EXAMPLE_IDS) {
    const c = curves[id], before = structuredClone(c);
    for (let i = 0; i < c.r.length; i++) {
      const point = measuredPoint(c, i);
      assert.deepEqual(point, { index: i, radius: c.r[i], observed: c.v[i], error: c.err[i], baryonic: c.baryonic[i], ratio: c.baryonic[i] > 0 ? c.v[i] / c.baryonic[i] : null });
      assert.equal(measuredPoint(c, i + 0.4).radius, c.r[i]);
      const svg = explorerSVG(id, c, i);
      assert.equal(count(svg, /class="observation"/g), c.r.length, 'no new observations appear');
      assert.equal(count(svg, /class="error"/g), c.r.length);
      assert.equal(count(svg, /class="selected-observation"/g), 1);
      const observed = [...svg.matchAll(/<circle class="observation" cx="([^"]+)" cy="([^"]+)"/g)][i];
      const selected = svg.match(/<circle class="selected-observation" cx="([^"]+)" cy="([^"]+)"/);
      assert.ok(Math.abs(Number(selected[1]) - Number(observed[1])) < 1e-10);
      assert.ok(Math.abs(Number(selected[2]) - Number(observed[2])) < 1e-10, 'the selected overlay points at the real measured sample');
      assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
    }
    assert.equal(measuredPoint(c, -20).radius, c.r[0]);
    assert.equal(measuredPoint(c, c.r.length + 50).radius, c.r.at(-1));
    assert.deepEqual(c, before);
  }
});

test('speed readouts preserve the discrepancy and the inner-radius counterexample', () => {
  const outer = { DDO154: [5.92, 45.5, '16.3', '2.80'], NGC3198: [44.08, 149, '64.7', '2.30'], NGC2403: [20.87, 134, '51.4', '2.60'], IC2574: [10.23, 67.5, '32.0', '2.11'] };
  for (const [id, [radius, observed, prediction, ratio]] of Object.entries(outer)) {
    const c = curves[id], p = measuredPoint(c, c.r.length - 1), view = pointReadout(id, c, p.index);
    assert.equal(p.radius, radius); assert.equal(p.observed, observed);
    assert.ok(view.includes(`<p>${prediction}<small>km/s</small>`));
    assert.ok(view.includes(`<strong>${ratio}×</strong>`));
    assert.match(view, /Measured motion/); assert.match(view, /Stars \+ gas prediction/);
  }
  const inner = measuredPoint(curves.NGC3198, 0);
  assert.ok(inner.observed < inner.baryonic, 'the visible-matter prediction does not underpredict everywhere');
  assert.ok(inner.ratio < 1);
  assert.match(pointReadout('NGC3198', curves.NGC3198, 0), /0\.55×/);
});

test('the assumption grid keeps 100 galaxy identities in fixed positions and exposes exactly 30 changing preferences', () => {
  const before = structuredClone({ curves, fits, summary });
  const rows = {};
  for (const [ml, expectedBurkert, expectedBound] of [['0.3', 47, 13], ['0.5', 63, 25], ['0.7', 77, 43]]) {
    const markup = populationGrid(sensitivity, ml);
    rows[ml] = [...markup.matchAll(/<button[^>]*class="([^"]*)"[^>]*data-population-id="([^"]+)"[^>]*>/g)];
    assert.equal(rows[ml].length, 100);
    assert.deepEqual(rows[ml].map(m => m[2]), Object.keys(fits).sort());
    assert.equal(rows[ml].filter(m => /\bpref-burkert\b/.test(m[1])).length, expectedBurkert);
    assert.equal(rows[ml].filter(m => /\bbound\b/.test(m[1])).length, expectedBound);
    assert.equal(rows[ml].filter(m => /\bflips\b/.test(m[1])).length, 30);
    assert.equal(count(markup, /tabindex="0"/g), 1, 'one roving keyboard entry point');
    assert.equal(count(markup, /aria-pressed="true"/g), 1);
    assert.ok(scenarioReadout(sensitivity, ml).includes(`<strong>${expectedBurkert}</strong>`));
  }
  const changed = rows['0.3'].filter((m, i) => /\bpref-burkert\b/.test(m[1]) !== /\bpref-burkert\b/.test(rows['0.7'][i][1])).map(m => m[2]);
  assert.deepEqual(changed, sensitivity.flippedIds);
  assert.equal(changed.length, 30);
  assert.ok(EXAMPLE_IDS.every(id => !changed.includes(id)), 'the four curve examples are not falsely presented as switchers');
  assert.match(populationInspection(sensitivity, '0.3', 'NGC2955'), /NFW has the lower χ²/);
  assert.match(populationInspection(sensitivity, '0.7', 'NGC2955'), /Burkert has the lower χ²/);
  assert.deepEqual({ curves, fits, summary }, before, 'population scenarios leave baseline curves and fits untouched');
});

test('the standalone returns to the project index', () => {
  const links = [...html.matchAll(/<a\b[^>]*data-return-film[^>]*>/g)];
  assert.ok(links.length >= 2);
  for (const link of links) {
    const href = link[0].match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&');
    const url = new URL(href, 'https://brandonfhuang.com');
    assert.equal(url.origin, 'https://brandonfhuang.com');
    assert.equal(url.pathname, '/projects/');
    assert.equal(url.search, '');
  }
});

test('the offline edition embeds its runtime assets and carries licenses', () => {
  assert.doesNotMatch(html, /<iframe\b|<link[^>]*rel="stylesheet"/i);
  assert.match(html,/data:image\/webp;base64,/);
  assert.match(html,/data:font\/ttf;base64,/);
  assert.match(html,/data-study-source href=".\/source.zip"/);
  assert.match(page,/id="third-party-notices"/);
});

function enhancementScope({ invalid = false, missingProfiles = false, inline = true } = {}) {
  class Node {
    constructor() { this.listeners = new Map(); this.attributes = {}; this.hidden = false; this.classes = new Set(); this.markup = 'frozen still'; this.textContent = ''; this.dataset = {}; this.classList = { add: value => this.classes.add(value), toggle: (value, on) => on ? this.classes.add(value) : this.classes.delete(value) }; }
    set innerHTML(value) { this.markup = value; this.onMarkup?.(value); }
    get innerHTML() { return this.markup; }
    addEventListener(type, handler) { this.listeners.set(type, handler); }
    setAttribute(key, value) { this.attributes[key] = value; }
    querySelector() { return new Node(); }
    closest(selector) { return selector === '[data-population-id]' && this.dataset.populationId ? this : null; }
    focus() { this.focused = true; }
    scrollIntoView() { this.scrolled = true; }
  }
  const selectors = ['[data-sparc-bridge]', '#sparc-frozen', '#explorer-chart', '#explorer-chart svg', '#point-readout', '#radius-value', '#radius-slider', '#scene-radius', '[data-radius-ring]', '#scene-display', '#scene-galaxy', '#chart-galaxy', '#analysis-galaxy', '#chart-count', '#radius-first', '#radius-last', '#model-readout', '#real-galaxy-link', '#population-inspector', '#population-grid', '#scenario-readout', '#scenario-assumptions', '#scenario-scope', '#reveal-models', '#highlight-flips', '.static-scenarios', '#static-status'];
  const nodes = Object.fromEntries(selectors.map(key => [key, new Node()]));
  const data = fixture();
  if (invalid) data.fits[nonExample].NFW.chi2 = 'invalid';
  if (missingProfiles) delete data.profiles;
  nodes['#sparc-frozen'].textContent = JSON.stringify(data);
  if (!inline) delete nodes['#sparc-frozen'];
  const examples = EXAMPLE_IDS.map(id => { const node = new Node(); node.dataset.example = id; return node; });
  const scenarios = ['0.3', '0.5', '0.7'].map(ml => { const node = new Node(); node.dataset.scenario = ml; return node; });
  const returns = [new Node()], controls = [new Node(), new Node()], markers = [new Node(), new Node()];
  controls.forEach(node => { node.hidden = true; });
  let population = [];
  nodes['#population-grid'].onMarkup = markup => {
    population = [...markup.matchAll(/<button[^>]*data-population-id="([^"]+)"[^>]*>/g)].map(match => {
      const node = new Node(); node.dataset.populationId = match[1]; return node;
    });
  };
  nodes['#population-grid'].innerHTML = populationGrid(sensitivity);
  nodes['#explorer-chart'].innerHTML = explorerSVG(FIRST_GALAXY, curves[FIRST_GALAXY]);
  nodes['#point-readout'].innerHTML = pointReadout(FIRST_GALAXY, curves[FIRST_GALAXY], curves[FIRST_GALAXY].r.length - 1);
  const closingSandbox = new Node();
  const collections = { '[data-active-sandbox]': [nodes['#real-galaxy-link'], closingSandbox], '[data-return-film]': returns, '[data-jump]': [], '[data-example]': examples, '[data-scenario]': scenarios, '[data-js-control]': controls, '[data-radius-marker],[data-radius-halo]': markers };
  const scope = { host: new Node(), querySelector: selector => {
    const match = selector.match(/^\[data-population-id="([^"]+)"\]$/);
    return match ? population.find(node => node.dataset.populationId === match[1]) : nodes[selector];
  }, querySelectorAll: selector => selector === '[data-population-id]' ? population : collections[selector] || [] };
  return { scope, nodes, examples, scenarios, returns, controls, closingSandbox, data, get population() { return population; } };
}

test('enhancement scopes the motion explorer, sampled slider, model reveal and film return to the supplied shadow root', async () => {
  const h = enhancementScope(); let returns = 0;
  await enhance(h.scope, { embedded: true, onReturn: () => { returns++; } });
  assert.equal(h.scope.host.classes.has('embedded'), true);
  assert.equal(h.nodes['[data-sparc-bridge]'].classes.has('enhanced'), true);
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.ready, 'true');
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.models, 'hidden');
  assert.ok(h.controls.every(node => node.hidden === false));
  assert.equal(h.nodes['#point-readout'].innerHTML, pointReadout('NGC3198', curves.NGC3198, 42));
  h.nodes['#radius-slider'].listeners.get('input')({ target: { value: '0' } });
  assert.equal(h.nodes['#point-readout'].innerHTML, pointReadout('NGC3198', curves.NGC3198, 0));
  assert.equal(h.nodes['#radius-value'].textContent, '0.32 kpc');
  assert.match(h.nodes['#radius-slider'].attributes['aria-valuetext'], /0\.32 kiloparsecs; observed/);
  h.nodes['#analysis-galaxy'].listeners.get('change')({target:{value:'IC2574'}});
  assert.equal(h.nodes['#scene-galaxy'].textContent,'IC2574');
  assert.equal(h.nodes['#model-readout'].innerHTML,modelReadout('IC2574',curves.IC2574));
  h.examples.find(node => node.dataset.example === 'DDO154').listeners.get('click')();
  assert.equal(h.nodes['#radius-slider'].max, '11');
  assert.equal(h.nodes['#analysis-galaxy'].value,'DDO154');
  assert.equal(h.nodes['#point-readout'].innerHTML, pointReadout('DDO154', curves.DDO154, 11));
  assert.equal(h.nodes['#real-galaxy-link'].href, '/projects/play/gravity/?galaxy=DDO154#real');
  assert.equal(h.closingSandbox.href,h.nodes['#real-galaxy-link'].href);
  h.nodes['#reveal-models'].listeners.get('click')();
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.models, 'shown');
  assert.equal(h.nodes['#reveal-models'].attributes['aria-pressed'], 'true');
  assert.match(h.nodes['#explorer-chart svg'].attributes['aria-label'], /with total NFW and Burkert models/);
  h.nodes['#reveal-models'].listeners.get('click')();
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.models, 'hidden');
  let prevented = false; h.returns[0].listeners.get('click')({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true); assert.equal(returns, 1);
});

test('population controls switch only recorded fits, preserve identities, and support a roving keyboard selection', async () => {
  const h = enhancementScope();
  await enhance(h.scope, { embedded: true });
  const originalCurve = h.nodes['#explorer-chart'].innerHTML, originalReading = h.nodes['#point-readout'].innerHTML;
  const before = structuredClone(h.data);
  h.nodes['#highlight-flips'].listeners.get('change')({ target: { checked: true } });
  assert.equal(h.nodes['#population-grid'].classes.has('highlight-flips'), true);
  for (const ml of ['0.3', '0.7', '0.5']) {
    h.scenarios.find(node => node.dataset.scenario === ml).listeners.get('click')();
    assert.deepEqual(h.population.map(node => node.dataset.populationId), sensitivity.ids);
    assert.equal(h.nodes['#scenario-readout'].innerHTML, scenarioReadout(sensitivity, ml));
    assert.equal(h.nodes['#population-inspector'].innerHTML, populationInspection(sensitivity, ml, 'NGC2955'));
    assert.equal(h.nodes['#explorer-chart'].innerHTML, originalCurve, 'population scenario does not invent an alternate curve');
    assert.equal(h.nodes['#point-readout'].innerHTML, originalReading);
    assert.equal(h.nodes['#population-grid'].classes.has('highlight-flips'), true);
    assert.match(h.nodes['#scenario-scope'].textContent, /rotation curves above stay at the paper baseline/);
  }
  const start = h.population.find(node => node.dataset.populationId === 'NGC2955'), nextId = sensitivity.ids[sensitivity.ids.indexOf('NGC2955') + 1];
  let prevented = false;
  h.nodes['#population-grid'].listeners.get('keydown')({ target: start, key: 'ArrowRight', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(h.population.find(node => node.dataset.populationId === nextId).focused, true);
  assert.equal(h.population.filter(node => node.tabIndex === 0).length, 1);
  assert.equal(h.nodes['#population-inspector'].innerHTML, populationInspection(sensitivity, '0.5', nextId));
  h.scenarios[0].listeners.get('click')();
  assert.equal(h.nodes['#population-inspector'].innerHTML, populationInspection(sensitivity, '0.3', nextId), 'selected identity survives scenario changes');
  const selected = h.population.at(-1);
  h.nodes['#population-grid'].listeners.get('click')({ target: selected });
  assert.equal(h.nodes['#population-inspector'].innerHTML, populationInspection(sensitivity, '0.3', selected.dataset.populationId));
  assert.deepEqual(h.data, before);
});

test('the opening, curve, analysis, orbit and sandbox share the visitor’s galaxy and measurement', async () => {
  const h=enhancementScope();
  const Node=h.nodes['#chart-galaxy'].constructor, stage=new Node(), controls=new Map();
  const field=selector=>{
    if(!controls.has(selector))controls.set(selector,new Node());
    return controls.get(selector);
  };
  const mosaic=new Node();mosaic.dataset.platePick='NGC2403';
  stage.querySelector=field;
  stage.querySelectorAll=selector=>selector==='[data-plate-pick]'?[mosaic]:[];
  stage.ownerDocument=new Node();
  stage.ownerDocument.querySelector=()=>null;
  stage.ownerDocument.defaultView={matchMedia:()=>new Node()};
  field('[data-spiral-canvas]').getContext=()=>null;
  field('[data-plate-profile]').value='baryonic';
  field('[data-plate-galaxy]').value=FIRST_GALAXY;
  field('.spiral-poster').style={};
  field('.mobile-field').style={};
  h.nodes['.photo-essay']=stage;
  await enhance(h.scope,{embedded:true});
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.ready,'true');
  const assertSelection=(id,at)=>{
    assert.equal(stage.dataset.subject,id);
    assert.equal(field('[data-volume-galaxy]').value,id);
    assert.equal(field('[data-plate-galaxy]').value,id);
    assert.equal(field('#plate-radius').value,String(at));
    assert.equal(h.nodes['#analysis-galaxy'].value,id);
    assert.equal(h.nodes['#radius-slider'].max,String(curves[id].r.length-1));
    assert.equal(h.nodes['#chart-galaxy'].textContent,id);
    assert.equal(h.nodes['#point-readout'].innerHTML,pointReadout(id,curves[id],at));
    assert.equal(h.nodes['#scene-galaxy'].textContent,id);
    assert.equal(h.nodes['#scene-radius'].textContent,curves[id].r[at]);
    assert.equal(h.nodes['#real-galaxy-link'].href,`/projects/play/gravity/?galaxy=${id}#real`);
    assert.equal(h.closingSandbox.href,h.nodes['#real-galaxy-link'].href);
  };
  field('[data-volume-galaxy]').listeners.get('change')({target:{value:'IC2574'}});
  assertSelection('IC2574',curves.IC2574.r.length-1);
  field('[data-plate-galaxy]').value='DDO154';
  field('[data-plate-galaxy]').listeners.get('change')();
  assertSelection('DDO154',0);
  field('#plate-radius').value='3';field('#plate-radius').listeners.get('input')();
  assertSelection('DDO154',3);
  mosaic.listeners.get('click')();
  assertSelection('NGC2403',0);
  h.nodes['#analysis-galaxy'].listeners.get('change')({target:{value:'NGC3198'}});
  assertSelection('NGC3198',curves.NGC3198.r.length-1);
  h.nodes['#radius-slider'].listeners.get('input')({target:{value:'7'}});
  assertSelection('NGC3198',7);
});

test('invalid baseline or missing scenario data retain the complete still and working return callback', async (t) => {
  for (const options of [{ invalid: true }, { missingProfiles: true }]) await t.test(JSON.stringify(options), async () => {
  const h = enhancementScope(options); let returned = false;
  const originalCurve = h.nodes['#explorer-chart'].innerHTML, originalGrid = h.nodes['#population-grid'].innerHTML;
  await enhance(h.scope, { embedded: true, onReturn: () => { returned = true; } });
  assert.equal(h.nodes['[data-sparc-bridge]'].classes.has('enhanced'), false);
  assert.equal(h.nodes['[data-sparc-bridge]'].dataset.ready, 'fallback');
  assert.ok(h.controls.every(node => node.hidden));
  assert.equal(h.nodes['#explorer-chart'].innerHTML, originalCurve);
  assert.equal(h.nodes['#population-grid'].innerHTML, originalGrid);
  assert.match(h.nodes['#static-status'].textContent, /complete still retains all four galaxies, all three recorded assumption outcomes/);
  h.returns[0].listeners.get('click')({ preventDefault() {} }); assert.equal(returned, true);
  });
});

test('remote enhancement loads all four frozen resources and a failed resource leaves the still usable', async (t) => {
  for (const fail of [false, true]) await t.test(fail ? 'CSV fetch failure' : 'successful resources', async () => {
    const h = enhancementScope({ inline: false }), requests = [], priorFetch = globalThis.fetch;
    globalThis.fetch = async url => {
      requests.push(url);
      const file = url.split('/').at(-1);
      if (file === 'profile_fits.csv') return { ok: !fail, text: async () => profiles };
      return { ok: true, json: async () => ({ 'curves.json': curves, 'fits.json': fits, 'summary.json': summary })[file] };
    };
    try {
      await enhance(h.scope, { embedded: true });
      assert.deepEqual(requests.sort(), ['curves.json', 'fits.json', 'profile_fits.csv', 'summary.json'].map(file => '/projects/papers/dark-matter-2026/' + file));
      assert.equal(h.nodes['[data-sparc-bridge]'].dataset.ready, fail ? 'fallback' : 'true');
      assert.equal(h.controls[0].hidden, fail);
    } finally { globalThis.fetch = priorFetch; }
  });
});
