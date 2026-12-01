/* Load each country's saved response vectors on demand; no model computations. */
(function (root) {
  'use strict';
  const data = root.EXPLORER_DATA;
  const scriptURL = document.currentScript && document.currentScript.src;
  const baseURL = root.EXPLORER_DATA_BASE_URL || new URL('.', scriptURL || document.baseURI).href;
  const promises = new Map(), loaded = new Set(), pending = new Set(), failed = new Map();
  const modes = new Set(['joint', 'technology', 'policy']);
  const get = (object, keys) => keys.reduce((value, key) => value[key], object);
  const set = (object, keys, value) => { get(object, keys.slice(0, -1))[keys[keys.length - 1]] = value; };

  function status() {
    return {loading: pending.size > 0, loadedAssets: Array.from(loaded), pendingAssets: Array.from(pending),
      failedAssets: Array.from(failed, ([asset, message]) => ({asset, message}))};
  }
  function notify() {
    if (typeof root.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      root.dispatchEvent(new CustomEvent('explorer-data-status', {detail: status()}));
    }
  }
  async function sha256(bytes) {
    if (!root.crypto || !root.crypto.subtle) throw new Error('Secure browser access is required to verify saved model data.');
    const digest = new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes));
    return Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
  }
  function assetIds(country, mode) {
    if (!data || !Object.hasOwn(data.countries, country)) throw new Error('Unknown model economy.');
    if (!modes.has(mode)) throw new Error('Unknown model experiment.');
    if (!data.countries[country].joint) throw new Error('Validated joint model data have not been exported.');
    return data.countries[country].joint.assets;
  }
  function isReady(country, mode = 'joint') {
    return assetIds(country, mode).every(id => loaded.has(id));
  }
  function loadAsset(id) {
    if (promises.has(id)) return promises.get(id);
    const info = data.assets[id];
    if (!info) return Promise.reject(new Error('Missing saved model asset.'));
    // Install the promise synchronously so overlapping country/mode requests
    // share one download and one Float64 backing buffer.
    const promise = Promise.resolve().then(async () => {
      pending.add(id); failed.delete(id); notify();
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress the saved model data. Please update your browser.');
      const assetURL = new URL(info.file, baseURL);
      assetURL.searchParams.set('v', info.sha256.slice(0, 16));
      const response = await fetch(assetURL, {cache: 'force-cache'});
      if (!response.ok) throw new Error('Saved model download failed (' + response.status + ').');
      const compressed = new Uint8Array(await response.arrayBuffer());
      if (compressed.byteLength !== info.compressedBytes || await sha256(compressed) !== info.sha256) {
        throw new Error('Saved model download did not match its verified source. Reload to try again.');
      }
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
      const shuffled = new Uint8Array(await new Response(stream).arrayBuffer());
      const count = info.floatCount;
      if (shuffled.byteLength !== count * 8) throw new Error('Saved model data have the wrong length.');
      const bytes = new Uint8Array(shuffled.byteLength);
      for (let b = 0; b < 8; b++) {
        const start = b * count;
        for (let i = 0; i < count; i++) bytes[i * 8 + b] = shuffled[start + i];
      }
      if (await sha256(bytes) !== info.rawSha256) throw new Error('Decoded model data did not match the saved Float64 values.');
      // Browser platforms supported by this application use little-endian
      // Float64 typed arrays. Reject an incompatible platform explicitly.
      if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) throw new Error('This platform uses an unsupported number format.');
      const floats = new Float64Array(bytes.buffer);
      for (const array of info.arrays) {
        set(data, array.path, floats.subarray(array.offset, array.offset + array.length));
      }
      loaded.add(id);
      return data;
    }).catch(error => {
      failed.set(id, error.message || 'Saved model data could not load.');
      promises.delete(id); // A later ensure() may retry only the failed asset.
      throw error;
    }).finally(() => { pending.delete(id); notify(); });
    promises.set(id, promise);
    return promise;
  }
  async function ensure(country, mode = 'joint') {
    await Promise.all(assetIds(country, mode).map(loadAsset));
    return data;
  }
  function initialSelection() {
    const result = {country: 'us', mode: 'joint'};
    try {
      const hash = root.location && root.location.hash;
      if (typeof hash !== 'string' || !hash.startsWith('#experiment=')) return result;
      const value = JSON.parse(decodeURIComponent(hash.slice(12)));
      if (value && typeof value === 'object') {
        if (value.country === 'us' || value.country === 'ea') result.country = value.country;
        // Legacy technology/policy links use the same complete joint country payload.
      }
    } catch (_) { /* Malformed saved links use the normal initial experiment. */ }
    return result;
  }
  const initial = Object.freeze(initialSelection());
  root.ExplorerLoader = {ensure, isReady, status, initial};
  root.EXPLORER_READY = ensure(initial.country, initial.mode);
})(globalThis);
