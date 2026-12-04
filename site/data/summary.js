/* Population-weighted summaries of the displayed household CE. */
(function (root) {
  'use strict';
  const keys = ['low', 'middle', 'high'], cache = new Map(), finite = Number.isFinite, floor = Math.floor;

  function groupsFor(key) {
    const c = root.EXPLORER_DATA?.countries[key];
    if (!c) throw new RangeError('Unknown model economy.');
    if (!(c.weights instanceof Float64Array) || c.weights.length !== c.n) {
      throw new Error('Load the saved country data before evaluating.');
    }
    const saved = cache.get(key);
    if (saved && saved.weights === c.weights && saved.grid === c.grid && saved.n === c.n) return saved;
    const block = c.grid.nb * c.grid.nk;
    function medianGroup(weights) {
      const indices = [];
      let mass = 0;
      for (let i = 0; i < c.n; i++) {
        const w = weights[i];
        if (!finite(w) || w < 0) throw new RangeError('Population weights must be finite and nonnegative.');
        if (w > 0) { indices.push(i); mass += w; }
      }
      if (!(mass > 0) || !finite(mass)) throw new RangeError('Each group needs positive population mass.');
      return {weights, indices: Uint32Array.from(indices), mass};
    }
    const groups = keys.map((_, j) => medianGroup(c.weights.map((w, i) =>
      w * c.grid.tercileMembership[floor(i / block)][j]
    )));
    const result = {weights: c.weights, grid: c.grid, n: c.n, groups, population: medianGroup(c.weights)};
    cache.set(key, result);
    return result;
  }

  // Error-free floating-point expansion, used only if a cut is so close to
  // half the mass that ordinary summation cannot safely decide its side.
  function addExact(partials, x) {
    let k = 0;
    for (let y of partials) {
      if (Math.abs(x) < Math.abs(y)) { const t = x; x = y; y = t; }
      const hi = x + y, lo = y - (hi - x);
      if (lo !== 0) partials[k++] = lo;
      x = hi;
    }
    partials.length = k;
    if (x !== 0) partials.push(x);
  }

  function exactCut(group, values, pivot) {
    const below = [], through = [];
    let lastBelow = -Infinity;
    for (const i of group.indices) {
      const x = values[i], w = group.weights[i];
      addExact(below, x < pivot ? w : -w);
      addExact(through, x <= pivot ? w : -w);
      if (x < pivot && x > lastBelow) lastBelow = x;
    }
    // These are signs of mass below/through the pivot minus all other mass.
    return {below: Math.sign(below.at(-1) || 0), through: Math.sign(through.at(-1) || 0), lastBelow};
  }

  function median(group, values) {
    const ids = group.indices, weights = group.weights, target = group.mass / 2;
    // Every discarded state is summed only once. This conservative bound also
    // covers the cached total and the current partition's summation error.
    const tolerance = 8 * ids.length * Number.EPSILON * group.mass;
    let first = 0, last = ids.length - 1, discarded = 0;
    while (first <= last) {
      const a = values[ids[first]], b = values[ids[(first + last) >>> 1]], c = values[ids[last]];
      const pivot = a < b ? (b < c ? b : Math.max(a, c)) : (a < c ? a : Math.max(b, c));
      let lo = first, at = first, hi = last, lower = 0, equal = 0;
      while (at <= hi) {
        const i = ids[at], x = values[i], w = weights[i];
        if (!finite(x)) throw new RangeError('Household welfare must be finite.');
        if (x < pivot) {
          lower += w; ids[at] = ids[lo]; ids[lo++] = i; at++;
        } else if (x > pivot) {
          ids[at] = ids[hi]; ids[hi--] = i;
        } else { equal += w; at++; }
      }
      const below = discarded + lower, through = below + equal;
      if (Math.abs(below - target) <= tolerance || Math.abs(through - target) <= tolerance) {
        const cut = exactCut(group, values, pivot);
        if (cut.below === 0) return cut.lastBelow === 0 ? 0 : cut.lastBelow;
        if (cut.below > 0) { last = lo - 1; continue; }
        if (cut.through >= 0) return pivot === 0 ? 0 : pivot;
      } else {
        if (below > target) { last = lo - 1; continue; }
        if (through >= target) return pivot === 0 ? 0 : pivot;
      }
      discarded = through; first = hi + 1;
    }
    throw new Error('Could not locate the population-weighted median.');
  }

  function checkedGroups(countryKey, ceValues) {
    const saved = groupsFor(countryKey);
    if (!ceValues || ceValues.length !== saved.n) throw new RangeError('One welfare value per household state is required.');
    return saved;
  }

  // Selection permutes reusable indices, never the input CE or model weights.
  // Take the first CE at which the weighted CDF reaches 0.5.
  function earningsMedians(countryKey, ceValues) {
    const {groups} = checkedGroups(countryKey, ceValues);
    return Object.fromEntries(keys.map((key, j) => [key, median(groups[j], ceValues)]));
  }

  function populationMedian(countryKey, ceValues) {
    return median(checkedGroups(countryKey, ceValues).population, ceValues);
  }

  root.ExplorerSummaries = Object.freeze({earningsMedians, populationMedian});
})(globalThis);
