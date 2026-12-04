/* Run from any directory with Node 22+. Optionally write the numerical receipt. */
'use strict';
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {fileURLToPath, pathToFileURL} = require('node:url');

const dataDir = path.resolve(__dirname, '../site/data');
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const vertices = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]];
const profiles = ['uniform', 'low', 'middle', 'high'];
// Columns in Tables 3 and D.3: support, output after ten years, median and mean CE.
const benchmarkRows = {us: [38.73, 10.75, -.47, 1.51], ea: [32.02, 9.89, -1.17, 2.27]};
const exposureVotes = {us: [38.7, 25.1, 42.9, 94.1], ea: [32.0, 25.5, 34.0, 72.2]};
// Tables 5 and D.6: output, share of output gain forgone, median CE vs no automation,
// support vs no automation and vs untaxed automation (cash vs capital checked below).
const policyRows = {
  us: {cash: {5: [9.2, 14.2, .92, 100, 90.9], 10: [7.7, 28.3, 2.46, 100, 90.9]},
    equity: {5: [9.5, 11.5, .28, 63.5, 85.3], 10: [8.3, 22.9, 1.04, 97.8, 85.3]},
    public: {5: [9.3, 13.6, -1.57, 21.1, 0], 10: [7.8, 27.2, -2.66, 13, 0]}},
  ea: {cash: {5: [8.5, 13.7, .47, 77.4, 84.5], 10: [7.2, 27.5, 2.10, 100, 84.5]},
    equity: {5: [9.2, 7.2, -.29, 41.9, 76.9], 10: [8.5, 14.5, .55, 67.9, 76.9]},
    public: {5: [8.6, 13.5, -2.16, 25.7, 0], 10: [7.2, 27, -3.16, 21.6, 0]}}
};

function printed(label, actual, expected, digits) {
  assert.equal(Number(actual.toFixed(digits)), expected, `${label}: ${actual} (table: ${expected})`);
}
// Manuscript layout spec '2>1' shortens already two-decimal output and cost to tenths.
function manuscriptTenths(value) {
  const hundredths = Number(Math.abs(value).toFixed(2).replace('.', ''));
  return Math.sign(value) * Math.round(hundredths / 10) / 10;
}
function maxError(actual, expected) {
  assert.equal(actual.length, expected.length);
  let error = 0;
  for (let i = 0; i < actual.length; i++) error = Math.max(error, Math.abs(actual[i] - expected[i]));
  return error;
}
function maxPathError(actual, expected) {
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort());
  return Math.max(...Object.keys(actual).map(name => maxError(actual[name], expected[name])));
}
function blend(vectors, weights) {
  return vectors[0].map((_, i) => vectors.reduce((sum, vector, j) => sum + vector[i] * weights[j], 0));
}

async function run() {
  // Use the browser loader, including its compressed and unshuffled Float64 hash checks.
  const context = vm.createContext({document: {baseURI: pathToFileURL(dataDir + '/').href}, URL, Float64Array,
    Blob, Response, DecompressionStream, crypto: crypto.webcrypto, fetch: async url => new Response(fs.readFileSync(fileURLToPath(url)))});
  context.window = context;
  for (const name of ['metadata.js', 'loader.js', 'runtime.js', 'summary.js']) {
    vm.runInContext(fs.readFileSync(path.join(dataDir, name), 'utf8'), context, {filename: name});
  }
  await Promise.all(['us', 'ea'].map(key => context.ExplorerLoader.ensure(key)));
  const data = context.EXPLORER_DATA;
  const evaluate = context.ExplorerModel.evaluateJoint;
  const receipt = {modelFamily: data.modelFamily,
    inputsSha256: Object.fromEntries(['metadata.json', 'metadata.js', 'loader.js', 'runtime.js', 'summary.js']
      .map(file => [file, digest(path.join(dataDir, file))])),
    assetSha256: Object.fromEntries(Object.values(data.assets).map(info => [info.file, info.sha256])),
    scriptSha256: digest(__filename), countries: {}};
  for (const key of ['us', 'ea']) {
    const c = data.countries[key];
    assert.equal(c.n, 140000);
    function values(shares, omega = 1.3, use = 'cash', tax = 0, comparator = 'no_automation', cash = .5) {
      const ce = new Float64Array(c.n);
      const result = evaluate(key, shares, omega, use, tax, comparator, cash, (i, v) => { ce[i] = v; });
      return {ce, macro: result.macro, result};
    }
    const benchmark = values(vertices[0]);
    const median = ce => context.ExplorerSummaries.populationMedian(key, ce);
    const row = [benchmark.result.support, benchmark.macro.Y[40], median(benchmark.ce), benchmark.result.meanCE];
    row.forEach((v, i) => printed(`${key} benchmark column ${i}`, v, benchmarkRows[key][i], 2));
    assert.equal(manuscriptTenths(row[1]), key === 'us' ? 10.8 : 9.9);
    const supportByProfile = {};
    function checkSaved(scenario, node) {
      assert.equal(Object.keys(node.macro).length, 11);
      assert.ok(Object.values(node.macro).every(p => p.length === 121));
      assert.equal(maxError(scenario.ce, node.ce), 0);
      assert.equal(maxPathError(scenario.macro, node.macro), 0);
    }
    for (const [j, shares] of vertices.entries()) {
      const state = values(shares);
      const profile = profiles[j];
      printed(`${key} ${profile}`, state.result.support, exposureVotes[key][j], 1);
      checkSaved(state, (j ? c.joint : c.paper).nodes[profile + '_130']);
      supportByProfile[profile] = state.result.support;
    }
    checkSaved(values(vertices[0], 2), c.paper.nodes.uniform_200);
    const policies = {};
    for (const [use, rates] of Object.entries(policyRows[key])) {
      for (const [rate, expected] of Object.entries(rates)) {
        const tax = Number(rate);
        const yes = values(vertices[0], 1.3, use, tax);
        const vsBase = values(vertices[0], 1.3, use, tax, 'base');
        const result = [yes.macro.Y[40], yes.result.outputGainForgonePercent, median(yes.ce), yes.result.support, vsBase.result.support];
        result.forEach((v, i) => printed(`${key} ${use} ${tax}% column ${i}`,
          i < 2 ? manuscriptTenths(v) : v, expected[i], i === 2 ? 2 : 1));
        assert.ok(Math.abs(yes.result.initialRevenuePercentBaselineQuarterlyOutput - .225 * tax) < 1e-14);
        assert.equal(yes.result.taxRateAtYear10Percent, tax * .999 ** 40);
        if (tax === 10) checkSaved(yes, c.paper.nodes[use + '_10']);
        assert.equal(maxPathError(yes.macro, vsBase.macro), 0);
        assert.equal(maxPathError(vsBase.result.comparatorMacro, benchmark.macro), 0);
        policies[`${use}_${tax}`] = result;
      }
    }
    const cashVsEquity = values(vertices[0], 1.3, 'cash', 10, 'equity').result.support;
    printed(`${key} cash vs capital`, cashVsEquity, key === 'us' ? 100 : 95.3, 1);
    // Untaxed output is affine on the profile simplex, piecewise affine in log Ω.
    // Its extrema thus occur at the vertices and log-efficiency breakpoints.
    let minimumUntaxedOutput = Infinity;
    for (const shares of vertices) for (const omega of [1.2, 1.3, 2]) {
      minimumUntaxedOutput = Math.min(minimumUntaxedOutput, values(shares, omega).macro.Y[40]);
    }
    assert.ok(minimumUntaxedOutput > 0);
    const shares = [.13, .27, .19], weights = [1 - shares.reduce((a, b) => a + b), ...shares];
    let mixedCEError = 0, mixedMacroError = 0;
    for (const alternate of ['no_automation', 'base', 'cash', 'equity', 'public']) {
      const args = [1.47, 'mix', 5, alternate, .37];
      const endpoints = vertices.map(vertex => values(vertex, ...args));
      const mixture = values(shares, ...args);
      mixedCEError = Math.max(mixedCEError, maxError(mixture.ce, blend(endpoints.map(e => e.ce), weights)));
      for (const field of ['macro', 'comparatorMacro', 'untaxedMacro']) {
        for (const name of Object.keys(mixture.result[field])) {
          const expected = blend(endpoints.map(e => e.result[field][name]), weights);
          mixedMacroError = Math.max(mixedMacroError, maxError(mixture.result[field][name], expected));
        }
      }
    }
    assert.ok(mixedCEError < 1e-10 && mixedMacroError < 1e-10);
    const tie = values(shares, 1.71, 'mix', 10, 'cash', 1);
    assert.ok(tie.ce.every(v => v === 0));
    assert.ok(Math.abs(tie.result.indifferent - 100) < 1e-12);
    for (const args of [[vertices[0], 1.19], [vertices[0], 2.01], [vertices[0], 1.3, 'cash', 7],
      [vertices[0], 1.3, 'cash', 0, 'base'], [[.6, .6, 0], 1.3]]) {
      assert.throws(() => evaluate(key, ...args));
    }
    receipt.countries[key] = {states: c.n, series: 11, quarters: 121,
      benchmark: {support: row[0], tenYearOutput: row[1], medianCE: row[2], meanCE: row[3]}, supportByProfile,
      policyColumns: ['tenYearOutput','outputGainForgonePercent','medianCE','supportVsNoAutomation','supportVsUntaxed'],
      policies, cashVsEquity, minimumUntaxedOutput, savedEndpointMaxError: 0, mixedCEError, mixedMacroError};
  }
  const text = JSON.stringify(receipt, null, 2) + '\n';
  if (process.argv.includes('--write-receipt')) fs.writeFileSync(path.join(dataDir, 'benchmark-validation.json'), text);
  process.stdout.write(text);
}
run().catch(error => { console.error(error); process.exitCode = 1; });
