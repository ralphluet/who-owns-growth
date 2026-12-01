/* Lossless packaging only: reads the portable artifact and runs no model code. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const release = path.resolve(__dirname, '..');
const sourceFile = path.resolve(process.argv[2] || path.join(release, '../dist/data/explorer-data.js'));
const output = path.join(release, 'site/data');
const currentMetadata = path.join(output, 'metadata.json');
if (fs.existsSync(currentMetadata) && JSON.parse(fs.readFileSync(currentMetadata, 'utf8')).jointSchemaVersion) {
  throw new Error('The legacy portable packager cannot overwrite joint-model data. Use the validated joint research-workstream exporter.');
}
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const sandbox = {window: {}};
vm.runInNewContext(fs.readFileSync(sourceFile, 'utf8'), sandbox, {timeout: 10000});
const original = sandbox.window.EXPLORER_DATA;
assert.equal(original.payload.encoding, 'gzip-base64-byte-shuffled-float64-le');
const shuffled = zlib.gunzipSync(Buffer.from(sandbox.window.EXPLORER_PACKED, 'base64'));

function unshuffle(input, count) {
  assert.equal(input.length, count * 8);
  const result = Buffer.allocUnsafe(input.length);
  for (let b = 0; b < 8; b++) for (let i = 0; i < count; i++) result[i * 8 + b] = input[b * count + i];
  return result;
}
function shuffle(input) {
  assert.equal(input.length % 8, 0);
  const count = input.length / 8, result = Buffer.allocUnsafe(input.length);
  for (let b = 0; b < 8; b++) for (let i = 0; i < count; i++) result[b * count + i] = input[i * 8 + b];
  return result;
}
const raw = unshuffle(shuffled, original.payload.floatCount);
assert.equal(digest(raw), original.payload.sha256, 'Portable Float64 hash mismatch');

function logicalSource(value) {
  if (!path.posix.isAbsolute(value)) return value;
  const pieces = value.split('/').filter(Boolean);
  const project = pieces.indexOf('AI_PortfolioGains');
  if (project >= 0) return 'archive/' + pieces.slice(project + 1).join('/');
  const linear = pieces.findIndex(x => x.startsWith('wog-linear-run.'));
  if (linear >= 0) return 'archive/evaluations/native-linear/' + pieces.slice(linear + 1).join('/');
  const labor = pieces.indexOf('wog-break-even-labor');
  if (labor >= 0) return 'archive/evaluations/labor-omega/' + pieces.slice(labor + 1).join('/');
  throw new Error('Unrecognized absolute provenance identifier; assign a stable logical source before release.');
}
function sanitize(value) {
  if (typeof value === 'string') return logicalSource(value);
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [logicalSource(k), sanitize(v)]));
  }
  return value;
}
const data = sanitize(JSON.parse(JSON.stringify(original)));
data.webSchemaVersion = 1;
data.assets = {};
const get = (object, keys) => keys.reduce((value, key) => value[key], object);
const set = (object, keys, value) => { get(object, keys.slice(0, -1))[keys.at(-1)] = value; };
const used = new Set();
const parts = [];
fs.mkdirSync(output, {recursive: true});

function buildChunk(country, mode, bindings) {
  const id = country + '-' + mode;
  let floatCount = 0;
  const arrays = bindings.map(keys => {
    const source = get(original, keys);
    assert(!used.has(source.offset), 'Repeated source vector');
    used.add(source.offset);
    const buffer = raw.subarray(source.offset * 8, (source.offset + source.length) * 8);
    const entry = {path: keys, offset: floatCount, length: source.length, sourceOffset: source.offset, sha256: digest(buffer)};
    floatCount += source.length;
    set(data, keys, {asset: id, offset: entry.offset, length: entry.length});
    return {entry, buffer};
  });
  const chunkRaw = Buffer.concat(arrays.map(x => x.buffer));
  const binary = zlib.gzipSync(shuffle(chunkRaw), {level: 9});
  const restored = unshuffle(zlib.gunzipSync(binary), floatCount);
  assert(restored.equals(chunkRaw), 'Compression changed Float64 bits');
  assert(binary.length < 8_000_000, 'Split this chunk further before release');
  for (const {entry, buffer} of arrays) {
    assert(restored.subarray(entry.offset * 8, (entry.offset + entry.length) * 8).equals(buffer));
  }
  const filename = id + '.bin.gz';
  fs.writeFileSync(path.join(output, filename), binary);
  data.assets[id] = {file: filename, country, mode, encoding: 'gzip-byte-shuffled-float64-le',
    floatCount, rawBytes: chunkRaw.length, compressedBytes: binary.length,
    sha256: digest(binary), rawSha256: digest(chunkRaw), arrays: arrays.map(x => x.entry)};
  parts.push({id, bytes: binary.length, floatCount, sha256: digest(binary)});
}

for (const [country, info] of Object.entries(original.countries)) {
  const baseline = info.scenarios.uniform.nodes.findIndex(x => x.omega === 1.3);
  assert(baseline >= 0);
  buildChunk(country, 'common', [
    ['countries', country, 'weights'],
    ['countries', country, 'scenarios', 'uniform', 'nodes', baseline, 'ce']
  ]);
  const technology = [];
  for (const [profile, scenario] of Object.entries(info.scenarios)) {
    scenario.nodes.forEach((node, i) => {
      if (profile !== 'uniform' || i !== baseline) technology.push(['countries', country, 'scenarios', profile, 'nodes', i, 'ce']);
    });
  }
  buildChunk(country, 'technology', technology);
  buildChunk(country, 'policy', Object.keys(info.policy.uses).map(use => ['countries', country, 'policy', 'uses', use, 'ce']));
}
assert.equal(parts.reduce((sum, p) => sum + p.floatCount, 0), original.payload.floatCount);
data.payload = {encoding: 'chunked-gzip-byte-shuffled-float64-le', floatCount: original.payload.floatCount,
  rawBytes: raw.length, compressedBytes: parts.reduce((sum, p) => sum + p.bytes, 0), sha256: original.payload.sha256};
data.meta.publicPackaging = {method: 'Lossless country/experiment chunks; unchanged Float64 responses',
  logicalSources: 'Provenance identifiers are archive-relative names; source SHA-256 digests are unchanged.',
  portableFloat64Sha256: original.payload.sha256,
  initialCountry: 'us', initialMode: 'technology',
  initialCompressedBytes: data.assets['us-common'].compressedBytes + data.assets['us-technology'].compressedBytes};
const serialized = JSON.stringify(data);
assert(!/\/(?:Users|private\/tmp|tmp)\//.test(serialized), 'Private machine path in public metadata');
fs.writeFileSync(path.join(output, 'metadata.json'), JSON.stringify(data, null, 2) + '\n');
fs.writeFileSync(path.join(output, 'metadata.js'), 'window.EXPLORER_DATA = ' + serialized + ';\n');
const validationPath = path.resolve(path.dirname(sourceFile), 'validation.json');
if (fs.existsSync(validationPath)) {
  fs.writeFileSync(path.join(output, 'validation.json'), JSON.stringify(sanitize(JSON.parse(fs.readFileSync(validationPath, 'utf8'))), null, 2) + '\n');
}
const receipt = {packagingOnly: true, exactFloat64RoundTrip: true, sourceArraySha256: original.payload.sha256,
  sourceVectorCount: used.size, sourceFloatCount: original.payload.floatCount,
  initialCompressedBytes: data.meta.publicPackaging.initialCompressedBytes,
  totalCompressedBytes: data.payload.compressedBytes, chunks: parts};
fs.writeFileSync(path.join(output, 'packaging.json'), JSON.stringify(receipt, null, 2) + '\n');
process.stdout.write(JSON.stringify(receipt, null, 2) + '\n');
