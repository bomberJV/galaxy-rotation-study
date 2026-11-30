// Read the paper's already-fitted sensitivity runs. This module performs no fit,
// interpolation, halo calculation, or observational adjustment.
const HEADER = 'galaxy,n,disc_ml,bulge_ml,error_floor_kms,chi2_nfw,chi2_burkert,delta_chi2_nfw_minus_burkert,nfw_bound,burkert_bound,nfw_success,burkert_success';
const MLS = [0.3, 0.5, 0.7];
const CONFIGS = new Set(['0.3|5', '0.5|5', '0.7|5', '0.5|0']);
const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-10 * Math.max(1, Math.abs(a), Math.abs(b));
const fail = message => { throw new Error(`Frozen sensitivity: ${message}`); };
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function parseSensitivity(csv, fits, summary) {
  if (typeof csv !== 'string' || !fits || !summary) fail('missing exports');
  // This specific frozen CSV contains only unquoted scalar fields; reject a
  // changed schema instead of silently treating a general CSV as this export.
  const lines = csv.replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (lines.shift() !== HEADER || lines.length !== 400) fail('unexpected schema or row count');
  const numeric = value => {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)) fail('invalid number');
    const result = Number(value); if (!Number.isFinite(result)) fail('non-finite number'); return result;
  };
  const boolean = value => { if (value !== 'True' && value !== 'False') fail('invalid flag'); return value === 'True'; };
  const byId = new Map();
  for (const line of lines) {
    const values = line.split(','); if (values.length !== 12) fail('invalid record');
    const [id, nText, mlText, bulgeText, floorText, nfwText, burkertText, deltaText, nfwBoundText, burkertBoundText, nfwSuccess, burkertSuccess] = values;
    if (!/^[A-Za-z0-9-]+$/.test(id)) fail('invalid galaxy ID');
    const n = numeric(nText), ml = numeric(mlText), bulgeMl = numeric(bulgeText), floor = numeric(floorText);
    const chi2Nfw = numeric(nfwText), chi2Burkert = numeric(burkertText), delta = numeric(deltaText);
    const nfwBound = boolean(nfwBoundText), burkertBound = boolean(burkertBoundText);
    if (!boolean(nfwSuccess) || !boolean(burkertSuccess)) fail('unsuccessful stored fit');
    if (!Number.isInteger(n) || n < 12 || chi2Nfw < 0 || chi2Burkert < 0 || !close(delta, chi2Nfw - chi2Burkert)) fail('invalid fit statistics');
    const key = `${ml}|${floor}`;
    if (!CONFIGS.has(key) || !close(bulgeMl, 1.4 * ml)) fail('unexpected assumptions');
    if (!byId.has(id)) byId.set(id, new Map());
    const records = byId.get(id);
    if (records.has(key)) fail('duplicate galaxy/configuration');
    records.set(key, Object.freeze({ id, n, chi2Nfw, chi2Burkert, delta, nfwBound, burkertBound }));
  }
  const ids = [...byId.keys()].sort(order), fitIds = Object.keys(fits).sort(order);
  if (ids.length !== 100 || fitIds.length !== 100 || ids.some((id, i) => id !== fitIds[i])) fail('cohort differs from baseline');
  if (summary.sample_n !== 100 || summary.parent_n !== 175 || summary.radial_points !== 2742 || summary.baseline_disc_ml !== 0.5 || summary.baseline_bulge_ml !== 0.7 || summary.error_floor_kms !== 5) fail('unexpected baseline assumptions');
  for (const id of ids) {
    const records = byId.get(id), baseline = records.get('0.5|5'), fit = fits[id];
    if (records.size !== 4 || [...CONFIGS].some(key => !records.has(key)) || [...records.values()].some(row => row.n !== baseline.n)) fail('incomplete galaxy configurations');
    if (!fit?.NFW || !fit?.Burkert || !close(baseline.chi2Nfw, fit.NFW.chi2) || !close(baseline.chi2Burkert, fit.Burkert.chi2) || baseline.nfwBound !== fit.NFW.bound || baseline.burkertBound !== fit.Burkert.bound || fit.NFW.success !== true || fit.Burkert.success !== true) fail('baseline fit mismatch');
  }
  const scenarios = {};
  for (const ml of MLS) {
    const rows = ids.map(id => byId.get(id).get(`${ml}|5`));
    const burkertLower = rows.filter(row => row.delta > 0).length;
    const nfwLower = rows.filter(row => row.delta < 0).length;
    const within2 = rows.filter(row => Math.abs(row.delta) < 2).length;
    const boundAny = rows.filter(row => row.nfwBound || row.burkertBound).length;
    const expected = summary.ml_sensitivity?.filter(row => row.ml === ml);
    if (rows.reduce((sum, row) => sum + row.n, 0) !== summary.radial_points || burkertLower + nfwLower !== 100 || expected?.length !== 1 || expected[0].burkert_lower_chi2 !== burkertLower || expected[0].nfw_lower_chi2 !== nfwLower || expected[0].within_2 !== within2) fail('scenario summary mismatch');
    scenarios[String(ml)] = Object.freeze({ ml, bulgeMl: ml === 0.3 ? 0.42 : ml === 0.5 ? 0.7 : 0.98, rows: Object.freeze(rows), burkertLower, nfwLower, within2, boundAny });
  }
  const base = scenarios['0.5'];
  if (base.burkertLower !== summary.burkert_lower_chi2 || base.nfwLower !== summary.nfw_lower_chi2 || base.within2 !== summary.within_2 || base.boundAny !== summary.baseline_bound_any) fail('baseline summary mismatch');
  const flippedIds = ids.filter((id, i) => scenarios['0.3'].rows[i].delta * scenarios['0.7'].rows[i].delta < 0);
  if (flippedIds.length !== 30 || flippedIds.length !== summary.preference_sign_changes_ml_03_to_07) fail('sign-change summary mismatch');
  return Object.freeze({ ids: Object.freeze(ids), scenarios: Object.freeze(scenarios), flippedIds: Object.freeze(flippedIds) });
}
