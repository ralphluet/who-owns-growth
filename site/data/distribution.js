/* Population-rank summaries of statewise welfare, using fixed initial holdings/income. */
(function (root) {
  "use strict";
  const cached = new Map();
  const ranks = root.EXPLORER_DISTRIBUTION_RANKS;
  if (!ranks) throw new Error("Initial distribution ranks are missing.");

  function axis(values) {
    if (values.some(value => !Number.isFinite(value))) throw new Error("Nonfinite initial ranking value.");
    const ordered = [...new Set(values)].sort((a, b) => a - b);
    const indices = new Map(ordered.map((value, i) => [value, i]));
    return {values: ordered, index: values.map(value => indices.get(value)), mass: new Float64Array(ordered.length)};
  }

  function geometry(countryKey) {
    const country = root.EXPLORER_DATA.countries[countryKey], source = ranks.countries[countryKey];
    if (!country || !source || !(country.weights instanceof Float64Array)) throw new Error("Load this country's saved results before ranking households.");
    const existing = cached.get(countryKey);
    if (existing && existing.weights === country.weights) return existing;
    const grid = country.grid;
    if (["nb", "nk", "nh"].some(key => grid[key] !== source[key]) || country.n !== grid.nb * grid.nk * grid.nh ||
        grid.k.length !== source.capitalGrid.length || grid.k.some((value, i) => value !== source.capitalGrid[i])) {
      throw new Error("Initial rank geometry does not match the saved model.");
    }
    const capital = axis(grid.k), income = axis(source.incomeByH), block = grid.nb * grid.nk;
    let total = 0;
    for (let i = 0; i < country.n; i++) {
      const weight = country.weights[i];
      if (!Number.isFinite(weight) || weight < 0) throw new Error("Invalid population weight.");
      capital.mass[capital.index[Math.floor(i / grid.nb) % grid.nk]] += weight;
      income.mass[income.index[Math.floor(i / block)]] += weight;
      total += weight;
    }
    if (Math.abs(total - 1) > 1e-10) throw new Error("Population weights must sum to one.");
    for (const dimension of [capital, income]) {
      let cumulative = 0;
      dimension.atoms = dimension.values.map((value, i) => {
        const mass = dimension.mass[i], percentileLow = cumulative * 100 / total;
        cumulative += mass;
        return {value, mass, percentileLow, percentileHigh: cumulative * 100 / total};
      });
      dimension.atoms[dimension.atoms.length - 1].percentileHigh = 100;
    }
    const result = {country, weights: country.weights, capital, income, block, nb: grid.nb, nk: grid.nk};
    cached.set(countryKey, result);
    return result;
  }

  function createAccumulator(countryKey) {
    const g = geometry(countryKey);
    const capitalCE = new Float64Array(g.capital.values.length), capitalYes = new Float64Array(capitalCE.length);
    const incomeCE = new Float64Array(g.income.values.length), incomeYes = new Float64Array(incomeCE.length);
    let nextState = 0, finished = false;
    function add(i, ce, weight) {
      if (finished || i !== nextState || !Number.isFinite(ce) || weight !== g.weights[i]) throw new Error("Rank summaries require every household state once, in saved order, with its initial population weight.");
      nextState++;
      const k = g.capital.index[Math.floor(i / g.nb) % g.nk], h = g.income.index[Math.floor(i / g.block)];
      capitalCE[k] += weight * ce; incomeCE[h] += weight * ce;
      if (ce > 0) {capitalYes[k] += weight; incomeYes[h] += weight;}
    }
    function finish() {
      if (nextState !== g.country.n) throw new Error("Incomplete household rank summary.");
      finished = true;
      const summarize = (dimension, ce, yes) => dimension.atoms.flatMap((atom, i) => atom.mass > 0 ? [{
        ...atom, meanCE: ce[i] / atom.mass, support: 100 * yes[i] / atom.mass
      }] : []);
      return {capital: summarize(g.capital, capitalCE, capitalYes), income: summarize(g.income, incomeCE, incomeYes)};
    }
    return {add, finish};
  }

  root.ExplorerDistribution = {createAccumulator, definitions: ranks.definitions};
})(globalThis);
