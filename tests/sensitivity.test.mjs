import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseSensitivity } from '../src/sparc-sensitivity.js';

const root = new URL('../research/', import.meta.url);
const [csv, fits, summary] = await Promise.all([
  readFile(new URL('profile_fits.csv', root), 'utf8'),
  readFile(new URL('fits.json', root), 'utf8').then(JSON.parse),
  readFile(new URL('summary.json', root), 'utf8').then(JSON.parse),
]);
const result = parseSensitivity(csv, fits, summary);
const alter = (id, ml, floor, field, value) => {
  const lines = csv.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const headers = lines[0].split(','), index = headers.indexOf(field);
  const row = lines.findIndex(line => { const v = line.split(','); return v[0] === id && Number(v[2]) === ml && Number(v[4]) === floor; });
  assert.ok(row > 0 && index >= 0);
  const values = lines[row].split(','); values[index] = String(value); lines[row] = values.join(','); return lines.join('\n');
};

test('sensitivity CSV preserves the pinned upstream scientific export', () => {
  // Source tree 3bb891e3775fa404e420bdb936e6ca9c656326ba, independently read.
  // Materialization normalizes CRLF and adds a final newline; restore only EOLs.
  const source = csv.replace(/\r\n/g, '\n').replace(/\n+$/, '').replace(/\n/g, '\r\n') + '\r\n';
  const bytes = Buffer.from(source);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), '05d510d8485e99137353e5ad1a529c46568c2ae4');
});

test('all three stored scenarios keep the same 100 identities and match exported aggregates', () => {
  assert.equal(result.ids.length, 100);
  const expected = { '0.3': [47, 53, 17, 13, 0.42], '0.5': [63, 37, 13, 25, 0.7], '0.7': [77, 23, 15, 43, 0.98] };
  for (const [ml, values] of Object.entries(expected)) {
    const scenario = result.scenarios[ml];
    assert.deepEqual(scenario.rows.map(row => row.id), result.ids);
    assert.deepEqual([scenario.burkertLower, scenario.nfwLower, scenario.within2, scenario.boundAny, scenario.bulgeMl], values);
    assert.equal(scenario.rows.reduce((sum, row) => sum + row.n, 0), 2742);
  }
  assert.equal(result.flippedIds.length, 30);
  assert.equal(new Set(result.flippedIds).size, 30);
  // The four illustrative curve examples do not change sign in this M/L experiment.
  assert.ok(['NGC2403', 'NGC3198', 'DDO154', 'IC2574'].every(id => !result.flippedIds.includes(id)));
});

test('named changing galaxy retains exact scores rather than interpolated or invented states', () => {
  const expected = [-70.25056264710653, 2.731497880934782, 28.46700487224558];
  for (const [i, ml] of ['0.3', '0.5', '0.7'].entries()) {
    const row = result.scenarios[ml].rows.find(row => row.id === 'NGC2955');
    assert.equal(row.delta, expected[i]);
  }
  assert.ok(result.flippedIds.includes('NGC2955'));
  assert.equal(result.scenarios['0.4'], undefined);
  assert.ok(Object.isFrozen(result.scenarios['0.5'].rows[0]));
});

test('row order has no effect on galaxy identity or population position', () => {
  const [header, ...rows] = csv.trimEnd().split(/\r?\n/);
  assert.deepEqual(parseSensitivity([header, ...rows.reverse()].join('\n'), fits, summary), result);
});

test('missing, duplicate and changed configurations cannot silently alter the comparison', async t => {
  const lines = csv.trimEnd().split(/\r?\n/);
  const cases = {
    'missing record': lines.slice(0, -1).join('\n'),
    'duplicate record': [...lines.slice(0, -1), lines[1]].join('\n'),
    'extra record': [...lines, lines[1]].join('\n'),
    'different galaxy': csv.replaceAll('DDO154', 'IMPOSTER'),
    'changed schema': csv.replace('galaxy,n,', 'id,n,'),
    'unknown M/L': alter('DDO154', 0.3, 5, 'disc_ml', 0.4),
    'changed bulge M/L': alter('DDO154', 0.3, 5, 'bulge_ml', 0.7),
    'changed uncertainty floor': alter('DDO154', 0.3, 5, 'error_floor_kms', 0),
    'changed radial sample': alter('DDO154', 0.3, 5, 'n', 13),
  };
  for (const [name, input] of Object.entries(cases)) await t.test(name, () => assert.throws(() => parseSensitivity(input, fits, summary)));
});

test('invalid fit statistics are rejected even in the unused zero-floor run', async t => {
  for (const [field, value] of [['chi2_nfw', 'Infinity'], ['chi2_burkert', -1], ['delta_chi2_nfw_minus_burkert', 1e8], ['nfw_bound', 'false'], ['burkert_success', 'False']]) {
    await t.test(`${field}: ${value}`, () => assert.throws(() => parseSensitivity(alter('DDO154', 0.5, 0, field, value), fits, summary)));
  }
});

test('mismatched baseline or claims never replace the validated static presentation', async t => {
  await t.test('baseline score', () => {
    const changed = structuredClone(fits); changed.DDO154.NFW.chi2 += 1;
    assert.throws(() => parseSensitivity(csv, changed, summary));
  });
  await t.test('scenario count', () => {
    const changed = structuredClone(summary); changed.ml_sensitivity[0].burkert_lower_chi2++;
    assert.throws(() => parseSensitivity(csv, fits, changed));
  });
  await t.test('claimed sign changes', () => {
    const changed = structuredClone(summary); changed.preference_sign_changes_ml_03_to_07 = 31;
    assert.throws(() => parseSensitivity(csv, fits, changed));
  });
});
