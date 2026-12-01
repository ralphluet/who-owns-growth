/* Household interpolation and aggregation over already decoded saved responses. */
(function (root) {
  "use strict";
  const data = root.EXPLORER_DATA;
  const groupKeys = ["all", "owners", "nonowners", "low", "middle", "high"];
  const cachedGroups = new Map();
  const lerp = (a, b, t) => t === 0 ? a : t === 1 ? b : a + t * (b - a);

  function bracket(scenario, omega) {
    if (!Number.isFinite(omega) || omega < scenario.omegaMin - 1e-10 || omega > scenario.omegaMax + 1e-10) {
      throw new RangeError("This combination is outside the saved parameter range.");
    }
    const nodes = scenario.nodes;
    for (const node of nodes) if (Math.abs(node.omega - omega) < 1e-12) return [node, node, 0];
    for (let i = 1; i < nodes.length; i++) {
      if (omega <= nodes[i].omega) {
        const a = nodes[i - 1], b = nodes[i];
        return [a, b, Math.log(omega / a.omega) / Math.log(b.omega / a.omega)];
      }
    }
    return [nodes[nodes.length - 1], nodes[nodes.length - 1], 0];
  }

  function countryAndStrength(countryKey, profile, strength) {
    const country = data.countries[countryKey];
    if (!country) throw new Error("Unknown country.");
    if (!country.scenarios[profile]) throw new Error("Unknown displacement profile.");
    if (!(strength >= 0 && strength <= 1)) throw new RangeError("Displacement concentration must be between zero and one.");
    return country;
  }

  function groupWeights(countryKey, country) {
    if (cachedGroups.has(countryKey)) return cachedGroups.get(countryKey);
    const p = country.weights, grid = country.grid;
    if (!(p instanceof Float64Array)) throw new Error("Await EXPLORER_READY before evaluating.");
    const owner = new Uint8Array(country.n);
    const low = new Float64Array(country.n), middle = new Float64Array(country.n), high = new Float64Array(country.n);
    const mass = new Float64Array(6), block = grid.nb * grid.nk;
    for (let i = 0; i < country.n; i++) {
      const tiers = grid.tercileMembership[Math.floor(i / block)], w = p[i];
      owner[i] = grid.k[Math.floor(i / grid.nb) % grid.nk] > 1e-10 ? 1 : 0;
      low[i] = w * tiers[0]; middle[i] = w * tiers[1]; high[i] = w * tiers[2];
      mass[0] += w; mass[owner[i] ? 1 : 2] += w;
      mass[3] += low[i]; mass[4] += middle[i]; mass[5] += high[i];
    }
    const result = {owner, low, middle, high, mass};
    cachedGroups.set(countryKey, result);
    return result;
  }

  function evaluate(countryKey, profile, omega, strength = 1, visitState) {
    const country = countryAndStrength(countryKey, profile, strength);
    const targetActive = profile !== "uniform" && strength > 0;
    const [ua, ub, ut] = bracket(country.scenarios.uniform, omega);
    const [ta, tb, tt] = targetActive ? bracket(country.scenarios[profile], omega) : [ua, ub, ut];
    const blend = targetActive ? strength : 0;
    const g = groupWeights(countryKey, country), p = country.weights;
    const yesMass = new Float64Array(6), ceSum = new Float64Array(6);
    let negative = 0, indifferent = 0;
    for (let i = 0; i < country.n; i++) {
      const u = lerp(ua.ce[i], ub.ce[i], ut);
      const ce = blend === 0 ? u : lerp(u, lerp(ta.ce[i], tb.ce[i], tt), blend);
      const w = p[i], ownerIndex = g.owner[i] ? 1 : 2;
      if (visitState) visitState(i, ce, w);
      ceSum[0] += w * ce; ceSum[ownerIndex] += w * ce;
      ceSum[3] += g.low[i] * ce; ceSum[4] += g.middle[i] * ce; ceSum[5] += g.high[i] * ce;
      if (ce > 0) {
        yesMass[0] += w; yesMass[ownerIndex] += w;
        yesMass[3] += g.low[i]; yesMass[4] += g.middle[i]; yesMass[5] += g.high[i];
      } else if (ce < 0) negative += w; else indifferent += w;
    }
    const groups = {};
    for (let j = 0; j < groupKeys.length; j++) {
      groups[groupKeys[j]] = {mass: g.mass[j], populationPercent: 100 * g.mass[j],
        support: 100 * yesMass[j] / g.mass[j], meanCE: ceSum[j] / g.mass[j]};
    }
    const macro = {};
    for (const key of Object.keys(ua.macro)) {
      macro[key] = ua.macro[key].map((v, q) => {
        const u = lerp(v, ub.macro[key][q], ut);
        return blend === 0 ? u : lerp(u, lerp(ta.macro[key][q], tb.macro[key][q], tt), blend);
      });
    }
    return {country: countryKey, profile, omega, strength: blend,
      support: 100 * yesMass[0] / g.mass[0], opposition: 100 * negative / g.mass[0], indifferent: 100 * indifferent / g.mass[0],
      meanCE: groups.all.meanCE, groups, macro,
      savedNode: targetActive ? blend === 1 && ta === tb : ua === ub,
      interpolation: {uniformNodes: [ua.omega, ub.omega], targetNodes: [ta.omega, tb.omega], logOmegaWeights: [ut, tt]}};
  }

  function efficiencyWeights(countryKey, profile, strength = 1) {
    const country = countryAndStrength(countryKey, profile, strength), grid = country.grid;
    const base = grid.exposureByProfile.uniform, target = grid.exposureByProfile[profile];
    const result = [0, 0, 0];
    const mix = profile === "uniform" ? 0 : strength;
    for (let h = 0; h < grid.nh; h++) {
      const weight = grid.eta[h] * lerp(base[h], target[h], mix);
      for (let j = 0; j < 3; j++) result[j] += weight * grid.tercileMembership[h][j];
    }
    return result;
  }

  const replacementProfiles = ["low", "middle", "high"];
  function replacementShares(weights) {
    if (!Array.isArray(weights) || weights.length !== 3 || weights.some(x => !Number.isFinite(x) || x < 0 || x > 1)) {
      throw new RangeError("Three nonnegative replacement shares are required.");
    }
    const total = weights.reduce((sum, x) => sum + x, 0);
    if (total > 1 + 1e-12) throw new RangeError("Targeted replacement shares cannot exceed one.");
    // Floating point addition can exceed one by a few ulps for valid sliders.
    return total > 1 ? weights.map(x => x / total) : weights.slice();
  }
  function replacementBounds(weights) {
    const shares = replacementShares(weights);
    return shares[1] > 0 ? [1.3, 1.3] : shares[0] + shares[2] > 0 ? [1, 1.3] : [1, 2];
  }
  function replacementEfficiencyWeights(countryKey, weights) {
    const shares = replacementShares(weights);
    const result = efficiencyWeights(countryKey, "uniform", 0).map(x => x * (1 - shares.reduce((sum, x) => sum + x, 0)));
    for (let j = 0; j < shares.length; j++) {
      if (shares[j] === 0) continue;
      const target = efficiencyWeights(countryKey, replacementProfiles[j], 1);
      for (let g = 0; g < 3; g++) result[g] += shares[j] * target[g];
    }
    return result;
  }

  // Each slider allocates weight to a saved, normalized displacement profile.
  // The unallocated weight remains uniform; population votes are computed only
  // after combining the household CE values, never by mixing aggregate votes.
  function evaluateReplacement(countryKey, weights, omega, visitState) {
    const shares = replacementShares(weights), active = shares.map((x, j) => x > 0 ? j : -1).filter(j => j >= 0);
    const [lo, hi] = replacementBounds(shares);
    if (!Number.isFinite(omega) || omega < lo - 1e-10 || omega > hi + 1e-10) {
      throw new RangeError("This replacement mixture is outside the saved efficiency range.");
    }
    // Reuse the original arithmetic on pure and uniform/one-profile cases so
    // previously shared endpoints and blends retain their exact results.
    if (active.length <= 1) {
      const j = active[0];
      const result = evaluate(countryKey, j === undefined ? "uniform" : replacementProfiles[j], omega, j === undefined ? 0 : shares[j], visitState);
      result.replacementWeights = shares;
      return result;
    }
    const country = countryAndStrength(countryKey, "uniform", 0);
    const uniformShare = Math.max(0, 1 - shares.reduce((sum, x) => sum + x, 0));
    const parts = [{profile: "uniform", weight: uniformShare}, ...active.map(j => ({profile: replacementProfiles[j], weight: shares[j]}))]
      .filter(x => x.weight > 0).map(x => ({...x, nodes: bracket(country.scenarios[x.profile], omega)}));
    const g = groupWeights(countryKey, country), p = country.weights;
    const yesMass = new Float64Array(6), ceSum = new Float64Array(6);
    let negative = 0, indifferent = 0;
    for (let i = 0; i < country.n; i++) {
      let ce = 0;
      for (const part of parts) {
        const [a, b, t] = part.nodes;
        ce += part.weight * lerp(a.ce[i], b.ce[i], t);
      }
      const w = p[i], ownerIndex = g.owner[i] ? 1 : 2;
      if (visitState) visitState(i, ce, w);
      ceSum[0] += w * ce; ceSum[ownerIndex] += w * ce;
      ceSum[3] += g.low[i] * ce; ceSum[4] += g.middle[i] * ce; ceSum[5] += g.high[i] * ce;
      if (ce > 0) {
        yesMass[0] += w; yesMass[ownerIndex] += w;
        yesMass[3] += g.low[i]; yesMass[4] += g.middle[i]; yesMass[5] += g.high[i];
      } else if (ce < 0) negative += w; else indifferent += w;
    }
    const groups = {};
    for (let j = 0; j < groupKeys.length; j++) {
      groups[groupKeys[j]] = {mass: g.mass[j], populationPercent: 100 * g.mass[j],
        support: 100 * yesMass[j] / g.mass[j], meanCE: ceSum[j] / g.mass[j]};
    }
    const macro = {};
    for (const key of Object.keys(parts[0].nodes[0].macro)) {
      macro[key] = parts[0].nodes[0].macro[key].map((_, q) => {
        let value = 0;
        for (const part of parts) {
          const [a, b, t] = part.nodes;
          value += part.weight * lerp(a.macro[key][q], b.macro[key][q], t);
        }
        return value;
      });
    }
    return {country: countryKey, profile: "mixture", omega, strength: 1 - uniformShare, replacementWeights: shares,
      support: 100 * yesMass[0] / g.mass[0], opposition: 100 * negative / g.mass[0], indifferent: 100 * indifferent / g.mass[0],
      meanCE: groups.all.meanCE, groups, macro, savedNode: false,
      interpolation: {replacementProfiles: parts.map(part => ({profile: part.profile, weight: part.weight,
        omegaNodes: [part.nodes[0].omega, part.nodes[1].omega], logOmegaWeight: part.nodes[2]})), mixtureHasIndependentHoldout: false}};
  }

  function effectiveOmega(countryKey, profile, strength, omegaGroups) {
    if (!Array.isArray(omegaGroups) || omegaGroups.length !== 3 || omegaGroups.some(x => !(x > 0 && Number.isFinite(x)))) {
      throw new RangeError("Three positive worker-group efficiency ratios are required.");
    }
    const weights = efficiencyWeights(countryKey, profile, strength);
    return Math.exp(weights.reduce((sum, w, j) => sum + w * Math.log(omegaGroups[j]), 0));
  }

  function evaluatePolicy(countryKey, use, taxRate, comparator = "no_automation", cashShare = 0.5, visitState) {
    const country = data.countries[countryKey];
    if (!country || !country.policy) throw new Error("Unknown country or missing policy data.");
    const policy = country.policy;
    if (!["public", "cash", "equity", "mix"].includes(use)) throw new Error("Unknown revenue use.");
    if (!policy.comparators.includes(comparator)) throw new Error("Unknown policy comparator.");
    if (!Number.isFinite(taxRate) || taxRate < policy.rateMin || taxRate > policy.rateMax) throw new RangeError("The impact tax rate must be between zero and ten percent.");
    if (!Number.isFinite(cashShare) || cashShare < 0 || cashShare > 1) throw new RangeError("The cash share must be between zero and one.");
    const base = country.scenarios.uniform.nodes.find(x => x.omega === 1.3);
    const g = groupWeights(countryKey, country), p = country.weights, fraction = taxRate / 10;
    const resolvedUse = use === "mix" ? (cashShare === 0 ? "equity" : cashShare === 1 ? "cash" : "mix") : use;
    const a = policy.uses[resolvedUse === "mix" ? "equity" : resolvedUse];
    const b = policy.uses[resolvedUse === "mix" ? "cash" : resolvedUse];
    const mix = resolvedUse === "mix" ? cashShare : 0;
    const againstNoAutomation = comparator === "no_automation";
    const other = comparator === "base" || againstNoAutomation ? base : policy.uses[comparator];
    // At zero tax every revenue use is the same untaxed experiment. Exact identity
    // also applies at allocation endpoints; do not manufacture tiny sign changes.
    const identicalExperiments = !againstNoAutomation && (taxRate === 0 || resolvedUse === comparator);
    const yesMass = new Float64Array(6), ceSum = new Float64Array(6);
    let negative = 0, indifferent = 0, absoluteYes = 0, absoluteCESum = 0;
    for (let i = 0; i < country.n; i++) {
      const endpoint = lerp(a.ce[i], b.ce[i], mix);
      const candidate = lerp(base.ce[i], endpoint, fraction);
      const reference = againstNoAutomation ? 0 : lerp(base.ce[i], other.ce[i], fraction);
      const ce = identicalExperiments ? 0 : candidate - reference;
      const w = p[i], ownerIndex = g.owner[i] ? 1 : 2;
      if (visitState) visitState(i, ce, w);
      absoluteCESum += w * candidate;
      if (candidate > 0) absoluteYes += w;
      ceSum[0] += w * ce; ceSum[ownerIndex] += w * ce;
      ceSum[3] += g.low[i] * ce; ceSum[4] += g.middle[i] * ce; ceSum[5] += g.high[i] * ce;
      if (ce > 0) {
        yesMass[0] += w; yesMass[ownerIndex] += w;
        yesMass[3] += g.low[i]; yesMass[4] += g.middle[i]; yesMass[5] += g.high[i];
      } else if (ce < 0) negative += w; else indifferent += w;
    }
    const groups = {};
    for (let j = 0; j < groupKeys.length; j++) {
      groups[groupKeys[j]] = {mass: g.mass[j], populationPercent: 100 * g.mass[j],
        support: 100 * yesMass[j] / g.mass[j], meanCE: ceSum[j] / g.mass[j]};
    }
    const macro = {}, comparatorMacro = {};
    for (const key of Object.keys(base.macro)) {
      macro[key] = base.macro[key].map((v, q) => lerp(v, lerp(a.macro[key][q], b.macro[key][q], mix), fraction));
      comparatorMacro[key] = base.macro[key].map((v, q) => againstNoAutomation ? 0 : lerp(v, other.macro[key][q], fraction));
    }
    return {mode: "policy", country: countryKey, use, taxRate, comparator, cashShare,
      profile: "uniform", omega: 1.3, strength: 0,
      support: 100 * yesMass[0] / g.mass[0], opposition: 100 * negative / g.mass[0], indifferent: 100 * indifferent / g.mass[0],
      meanCE: groups.all.meanCE, groups, macro, comparatorMacro,
      supportVsNoAutomation: 100 * absoluteYes / g.mass[0], meanCEVsNoAutomation: absoluteCESum / g.mass[0],
      outputGainForgonePercent: 100 * (base.macro.Y[40] - macro.Y[40]) / base.macro.Y[40],
      initialRevenuePercentBaselineQuarterlyOutput: taxRate * policy.revenueAtImpactPercentBaselineQuarterlyOutputPerRatePercent,
      taxRateAtYear10Percent: taxRate * Math.pow(policy.fixed.taxPersistence, 40),
      priceMethod: "own_equilibrium", macroPathBasis: "no_automation", welfareBasis: comparator,
      identicalExperiments, savedNode: taxRate === 0 || (taxRate === 10 && resolvedUse !== "mix"),
      interpolation: {taxNodes: [0, 10], taxWeight: fraction, cashShare: resolvedUse === "mix" ? cashShare : resolvedUse === "cash" ? 1 : 0,
        policy5PercentIsIndependentHoldout: false, mixtureHasIndependentHoldout: false}};
  }

  root.ExplorerModel = {evaluate, bracket, effectiveOmega, efficiencyWeights, evaluatePolicy,
    evaluateReplacement, replacementEfficiencyWeights, replacementBounds};
})(globalThis);
