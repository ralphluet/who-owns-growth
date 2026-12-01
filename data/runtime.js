/* Joint first-order responses from one saved 13-group wage model per country. */
(function (root) {
  'use strict';
  const data = root.EXPLORER_DATA;
  const profiles = ['low', 'middle', 'high'], uses = ['cash', 'equity', 'public'];
  const groupKeys = ['all', 'owners', 'nonowners', 'low', 'middle', 'high'];
  const groupsCache = new Map();
  const lerp = (a, b, t) => t === 0 ? a : t === 1 ? b : a + t * (b - a);
  function country(key) {
    const result = data.countries[key];
    if (!result) throw new RangeError('Unknown model economy.');
    return result;
  }
  function replacementShares(weights) {
    if (!Array.isArray(weights) || weights.length !== 3 || weights.some(v => !Number.isFinite(v) || v < 0 || v > 1)) {
      throw new RangeError('Three nonnegative replacement shares are required.');
    }
    const sum = weights.reduce((s, v) => s + v, 0);
    if (sum > 1 + 1e-12) throw new RangeError('Replacement shares cannot exceed one.');
    return sum > 1 ? weights.map(v => v / sum) : weights.slice();
  }
  function replacementBounds(weights) { replacementShares(weights); return [1, 2]; }
  function replacementEfficiencyWeights(key, weights) {
    const c = country(key), shares = replacementShares(weights), grid = c.grid;
    const result = [0, 0, 0], uniform = 1 - shares.reduce((s, v) => s + v, 0);
    for (let h = 0; h < grid.nh; h++) {
      let exposure = uniform * grid.exposureByProfile.uniform[h];
      for (let j = 0; j < 3; j++) exposure += shares[j] * grid.exposureByProfile[profiles[j]][h];
      for (let j = 0; j < 3; j++) result[j] += grid.eta[h] * exposure * grid.tercileMembership[h][j];
    }
    return result;
  }
  function effectiveOmega(key, weights, omegaGroups) {
    if (!Array.isArray(omegaGroups) || omegaGroups.length !== 3 || omegaGroups.some(v => !Number.isFinite(v) || v < 1 || v > 2)) {
      throw new RangeError('Three group efficiencies between one and two are required.');
    }
    return Math.exp(replacementEfficiencyWeights(key, weights).reduce((s, w, j) => s + w * Math.log(omegaGroups[j]), 0));
  }
  function groupWeights(key, c) {
    const cached = groupsCache.get(key);
    if (cached && cached.weights === c.weights) return cached;
    if (!(c.weights instanceof Float64Array)) throw new Error('Load the saved country data before evaluating.');
    const owner = new Uint8Array(c.n), tiers = [new Float64Array(c.n), new Float64Array(c.n), new Float64Array(c.n)];
    const mass = new Float64Array(6), block = c.grid.nb * c.grid.nk;
    for (let i = 0; i < c.n; i++) {
      const p = c.weights[i], membership = c.grid.tercileMembership[Math.floor(i / block)];
      owner[i] = c.grid.k[Math.floor(i / c.grid.nb) % c.grid.nk] > 1e-10 ? 1 : 0;
      mass[0] += p; mass[owner[i] ? 1 : 2] += p;
      for (let j = 0; j < 3; j++) { tiers[j][i] = p * membership[j]; mass[j + 3] += tiers[j][i]; }
    }
    const result = {owner, tiers, mass, weights: c.weights}; groupsCache.set(key, result); return result;
  }
  function technology(c, weights, omega) {
    if (!Number.isFinite(omega) || omega < 1 || omega > 2) throw new RangeError('Efficiency must lie between one and two.');
    if (!c.joint) throw new Error('The joint experiment requires the validated joint model data.');
    const nodes = c.joint.nodes, base = nodes.uniform_130;
    const lower = omega <= 1.3 ? nodes.uniform_100 : base, upper = omega <= 1.3 ? base : nodes.uniform_200;
    const t = omega === lower.omega ? 0 : omega === upper.omega ? 1 : Math.log(omega / lower.omega) / Math.log(upper.omega / lower.omega);
    const terms = weights.map((weight, j) => ({weight, node: nodes[profiles[j] + '_130']})).filter(x => x.weight > 0);
    if (!(base.ce instanceof Float64Array) || !(lower.ce instanceof Float64Array) || !(upper.ce instanceof Float64Array)) {
      throw new Error('Wait for the saved joint responses to finish loading.');
    }
    return {nodes, base, lower, upper, t, terms};
  }
  function evaluateJoint(key, weights, omega, use = 'cash', taxRate = 0, comparator = 'no_automation', cashShare = .5, visitState) {
    const c = country(key), shares = replacementShares(weights);
    if (![...uses, 'mix'].includes(use)) throw new RangeError('Unknown revenue use.');
    if (!['no_automation', 'base', ...uses].includes(comparator)) throw new RangeError('Unknown policy comparator.');
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 10) throw new RangeError('Tax rates must lie between zero and ten percent.');
    if (!Number.isFinite(cashShare) || cashShare < 0 || cashShare > 1) throw new RangeError('The cash share must lie between zero and one.');
    const tech = technology(c, shares, omega), g = groupWeights(key, c), fraction = taxRate / 10;
    const active = shares.map((v,j) => v > 0 ? j : -1).filter(j => j >= 0), uniform = active.length === 0;
    const pureReplacement = omega === 1.3 && active.length === 1 && shares[active[0]] === 1;
    const baselineTechnology = uniform && omega === 1.3;
    const resolvedUse = use === 'mix' ? (cashShare === 0 ? 'equity' : cashShare === 1 ? 'cash' : 'mix') : use;
    const a = tech.nodes[(resolvedUse === 'mix' ? 'equity' : resolvedUse) + '_10'];
    const b = tech.nodes[(resolvedUse === 'mix' ? 'cash' : resolvedUse) + '_10'];
    const mix = resolvedUse === 'mix' ? cashShare : 0;
    const other = uses.includes(comparator) ? tech.nodes[comparator + '_10'] : tech.base;
    if (!(a.ce instanceof Float64Array) || !(b.ce instanceof Float64Array) || !(other.ce instanceof Float64Array)) {
      throw new Error('Wait for the saved policy responses to finish loading.');
    }
    const againstNoAutomation = comparator === 'no_automation';
    const identicalExperiments = !againstNoAutomation && (fraction === 0 || resolvedUse === comparator);
    const ceSum = new Float64Array(6), yesMass = new Float64Array(6);
    let negative = 0, indifferent = 0, absoluteYes = 0, absoluteCESum = 0;
    for (let i = 0; i < c.n; i++) {
      const baseline = tech.base.ce[i];
      let untreated = pureReplacement ? tech.terms[0].node.ce[i] : lerp(tech.lower.ce[i], tech.upper.ce[i], tech.t);
      if (!pureReplacement) for (const term of tech.terms) untreated += term.weight * (term.node.ce[i] - baseline);
      const endpoint = lerp(a.ce[i], b.ce[i], mix);
      const candidate = fraction === 0 ? untreated : baselineTechnology && fraction === 1 ? endpoint : untreated + fraction * (endpoint - baseline);
      // For policy ballots technology cancels analytically. Avoid roundoff votes
      // from subtracting two separately assembled but identical experiments.
      const ce = againstNoAutomation ? candidate : identicalExperiments ? 0 : fraction * (endpoint - other.ce[i]);
      const w = c.weights[i], own = g.owner[i] ? 1 : 2;
      if (visitState) visitState(i, ce, w);
      absoluteCESum += w * candidate; if (candidate > 0) absoluteYes += w;
      ceSum[0] += w * ce; ceSum[own] += w * ce;
      for (let j = 0; j < 3; j++) ceSum[j + 3] += g.tiers[j][i] * ce;
      if (ce > 0) {
        yesMass[0] += w; yesMass[own] += w;
        for (let j = 0; j < 3; j++) yesMass[j + 3] += g.tiers[j][i];
      } else if (ce < 0) negative += w; else indifferent += w;
    }
    const groups = {};
    groupKeys.forEach((name, j) => { groups[name] = {mass:g.mass[j], populationPercent:100*g.mass[j], support:100*yesMass[j]/g.mass[j], meanCE:ceSum[j]/g.mass[j]}; });
    const macro = {}, untaxedMacro = {}, comparatorMacro = {};
    for (const name of Object.keys(tech.base.macro)) {
      untaxedMacro[name] = tech.base.macro[name].map((baseline, q) => {
        let untreated = pureReplacement ? tech.terms[0].node.macro[name][q] : lerp(tech.lower.macro[name][q], tech.upper.macro[name][q], tech.t);
        if (!pureReplacement) for (const term of tech.terms) untreated += term.weight * (term.node.macro[name][q] - baseline);
        return untreated;
      });
      macro[name] = untaxedMacro[name].map((untreated,q) => fraction === 0 ? untreated : baselineTechnology && fraction === 1 ? lerp(a.macro[name][q],b.macro[name][q],mix) : untreated + fraction * (lerp(a.macro[name][q],b.macro[name][q],mix)-tech.base.macro[name][q]));
      comparatorMacro[name] = untaxedMacro[name].map((untreated,q) => againstNoAutomation ? 0 : comparator === 'base' || fraction === 0 ? untreated : untreated + fraction * (other.macro[name][q]-tech.base.macro[name][q]));
    }
    const untaxedY = untaxedMacro.Y[40], outputCost = untaxedY > 0 ? 100 * (untaxedY - macro.Y[40]) / untaxedY : null;
    const technologySaved = fraction === 0 && (uniform && [1,1.3,2].includes(omega) || omega === 1.3 && active.length === 1 && shares[active[0]] === 1);
    const policySaved = uniform && omega === 1.3 && fraction === 1 && resolvedUse !== 'mix';
    return {mode:'joint', modelFamily:'joint_labor_first_order', country:key, replacementWeights:shares,
      profile:uniform?'uniform':active.length===1?profiles[active[0]]:'mixture', strength:shares.reduce((s,v)=>s+v,0),
      omega, use, taxRate, comparator, cashShare,
      support:100*yesMass[0]/g.mass[0], opposition:100*negative/g.mass[0], indifferent:100*indifferent/g.mass[0],
      meanCE:groups.all.meanCE, groups, macro, untaxedMacro, comparatorMacro,
      supportVsNoAutomation:100*absoluteYes/g.mass[0], meanCEVsNoAutomation:absoluteCESum/g.mass[0],
      outputGainForgonePercent:outputCost, outputCostDefined:outputCost!==null,
      outputCostBasis:'Untaxed ten-year output gain at the same technology and replacement settings',
      initialRevenuePercentBaselineQuarterlyOutput:taxRate*c.joint.revenuePercentBaselineOutputPerRatePercent,
      taxRateAtYear10Percent:taxRate*Math.pow(c.joint.taxPersistence,40),
      priceMethod:'joint_first_order_equilibrium', macroPathBasis:'no_automation', welfareBasis:comparator,
      identicalExperiments, savedNode:technologySaved||policySaved,
      interpolation:{uniformNodes:[tech.lower.omega,tech.upper.omega],logOmegaWeight:tech.t,replacementWeights:shares,
        taxNodes:[0,10],taxWeight:fraction,cashShare:resolvedUse==='mix'?cashShare:resolvedUse==='cash'?1:0,
        method:'Piecewise log-efficiency interpolation plus saved replacement and policy directions from one common model',
        householdMethod:'Finite-difference response superposition, checked against independent joint holdouts'}};
  }
  function evaluateReplacement(key, weights, omega, visitState) { return evaluateJoint(key,weights,omega,'cash',0,'no_automation',.5,visitState); }
  function evaluatePolicy(key,use,taxRate,comparator='no_automation',cashShare=.5,visitState) { return evaluateJoint(key,[0,0,0],1.3,use,taxRate,comparator,cashShare,visitState); }
  function evaluate(key,profile,omega,strength=1,visitState) {
    const weights=[0,0,0];
    if(profile!=='uniform'){const j=profiles.indexOf(profile);if(j<0)throw new RangeError('Unknown replacement profile.');weights[j]=strength;}
    return evaluateReplacement(key,weights,omega,visitState);
  }
  root.ExplorerModel={evaluateJoint,evaluateReplacement,evaluatePolicy,evaluate,replacementBounds,replacementEfficiencyWeights,effectiveOmega};
})(globalThis);
