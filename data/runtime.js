/* Interpolate complete manuscript and group-wage experiments on their common household grid. */
(function (root) {
  'use strict';
  const data = root.EXPLORER_DATA;
  const profiles = ['low', 'middle', 'high'], uses = ['cash', 'equity', 'public'];
  const groupKeys = ['all', 'owners', 'nonowners', 'low', 'middle', 'high'];
  const groupsCache = new Map();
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
  function replacementBounds(weights) { replacementShares(weights); return [1.2, 2]; }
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
  function logBracket(omega) {
    if (!Number.isFinite(omega) || omega < 1.2 || omega > 2) throw new RangeError('Efficiency must lie between 1.20 and 2.00.');
    const low = omega <= 1.3 ? 1 : 1.3, high = omega <= 1.3 ? 1.3 : 2;
    const weight = omega === high ? 1 : Math.log(omega / low) / Math.log(high / low);
    return {low, high, weight};
  }

  function revenueShares(use, cashShare) {
    if (use === 'base') return {uniform_130: 1};
    if (uses.includes(use)) return {[use + '_10']: 1};
    if (use !== 'mix') throw new RangeError('Unknown revenue use.');
    if (!Number.isFinite(cashShare) || cashShare < 0 || cashShare > 1) throw new RangeError('Cash share must lie between zero and one.');
    return {cash_10: cashShare, equity_10: 1 - cashShare};
  }

  function add(row, name, value) {
    const total = (row[name] || 0) + value;
    if (total === 0) delete row[name];
    else row[name] = total;
  }

  function policyDifference(groupShare, taxRate, use, comparator, cashShare) {
    const result = {paper: {}, joint: {}};
    if (taxRate === 0) return result;
    const current = revenueShares(use, cashShare), alternative = revenueShares(comparator, cashShare);
    for (const [family, share] of [['paper', 1 - groupShare], ['joint', groupShare]]) {
      const multiplier = share * taxRate / 10;
      for (const name of new Set([...Object.keys(current), ...Object.keys(alternative)])) {
        add(result[family], name, multiplier * ((current[name] || 0) - (alternative[name] || 0)));
      }
    }
    return result;
  }

  // At each pure profile use its own efficiency slope and its own policy increments.
  // Interpolation across profiles is performed on complete paths from these models.
  function scenarioCoefficients(weights, omega, use = 'cash', taxRate = 0, cashShare = .5) {
    const shares = replacementShares(weights), groupShare = Math.min(1, shares.reduce((a,b) => a+b, 0));
    const {low, high, weight} = logBracket(omega);
    if (!uses.includes(use) && use !== 'mix') throw new RangeError('Unknown revenue use.');
    if (![0, 5, 10].includes(taxRate)) throw new RangeError('The initial tax rate must be 0%, 5% or 10%.');
    if (!Number.isFinite(cashShare) || cashShare < 0 || cashShare > 1) throw new RangeError('Cash share must lie between zero and one.');
    const result = {paper: {}, joint: {}};
    const policy = policyDifference(groupShare, taxRate, use, 'base', cashShare);
    for (const [family, share] of [['paper', 1 - groupShare], ['joint', groupShare]]) {
      add(result[family], 'uniform_' + Math.round(low * 100), share * (1 - weight));
      add(result[family], 'uniform_' + Math.round(high * 100), share * weight);
      for (const [name, coefficient] of Object.entries(policy[family])) add(result[family], name, coefficient);
    }
    add(result.joint, 'uniform_130', -groupShare);
    for (let j = 0; j < profiles.length; j++) add(result.joint, profiles[j] + '_130', shares[j]);
    return result;
  }

  function resolveTerms(c, coefficients) {
    const terms = [];
    for (const [family, row] of Object.entries(coefficients)) {
      for (const [name, weight] of Object.entries(row)) {
        const node = c[family].nodes[name];
        if (!(node.ce instanceof Float64Array)) throw new Error('Load the household responses before evaluating.');
        terms.push({weight, node});
      }
    }
    return terms;
  }

  function weightedValue(terms, index) {
    let v = 0;
    for (let j = 0; j < terms.length; j++) v += terms[j].weight * terms[j].values[index];
    return v;
  }

  function macroPaths(terms, template) {
    const result = {};
    for (const [name, path] of Object.entries(template)) {
      const vectors = terms.map(({weight, node}) => ({weight, values: node.macro[name]}));
      result[name] = path.map((_, q) => weightedValue(vectors, q));
    }
    return result;
  }

  function evaluateJoint(key, weights, omega, use = 'cash', taxRate = 0, comparator = 'no_automation', cashShare = .5, visitState) {
    const c = country(key), shares = replacementShares(weights);
    if (!['no_automation', 'base', ...uses].includes(comparator)) throw new RangeError('Unknown ballot comparison.');
    const againstNoAutomation = comparator === 'no_automation';
    if (!againstNoAutomation && taxRate === 0) throw new RangeError('Untaxed automation is compared with no automation.');
    const groupShare = Math.min(1, shares.reduce((a,b) => a+b, 0));
    const candidateTerms = resolveTerms(c, scenarioCoefficients(shares, omega, use, taxRate, cashShare));
    const candidateCE = candidateTerms.map(({weight, node}) => ({weight, values: node.ce}));
    // Subtract policy endpoints before summing household welfare. Common technology
    // cancels within each family, and comparing identical packages gives exact ties.
    const delta = againstNoAutomation ? [] : resolveTerms(c, policyDifference(groupShare, taxRate, use, comparator, cashShare));
    const ballotCE = delta.map(({weight, node}) => ({weight, values: node.ce}));
    const g = groupWeights(key, c), ceSum = new Float64Array(6), yesMass = new Float64Array(6);
    let negative = 0, indifferent = 0, absoluteYes = 0, absoluteCESum = 0;
    for (let i = 0; i < c.n; i++) {
      const candidate = weightedValue(candidateCE, i);
      const ce = againstNoAutomation ? candidate : weightedValue(ballotCE, i);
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
    groupKeys.forEach((name, j) => { groups[name] = {mass:g.mass[j], populationPercent:100*g.mass[j]/g.mass[0],
      support:100*yesMass[j]/g.mass[j], meanCE:ceSum[j]/g.mass[j]}; });
    const template = c.paper.nodes.uniform_130.macro;
    const macro = macroPaths(candidateTerms, template);
    const untaxedTerms = taxRate === 0 ? candidateTerms : resolveTerms(c, scenarioCoefficients(shares, omega));
    const untaxedMacro = taxRate === 0 ? macro : macroPaths(untaxedTerms, template);
    let comparatorMacro;
    if (comparator === 'base') comparatorMacro = untaxedMacro;
    else if (againstNoAutomation) comparatorMacro = macroPaths([], template);
    else comparatorMacro = macroPaths(resolveTerms(c, scenarioCoefficients(shares, omega, comparator, taxRate)), template);
    const untaxedY = untaxedMacro.Y[40];
    if (!(untaxedY > 0)) throw new Error('Expected a positive untaxed ten-year output gain on the supported domain.');
    const active = shares.map((v,j) => v > 0 ? j : -1).filter(j => j >= 0);
    const bracket = logBracket(omega);
    const savedNode = candidateTerms.length === 1 && candidateTerms[0].weight === 1;
    return {mode:'joint', modelFamily:'paper_uniform_group_wage_profiles', country:key, replacementWeights:shares,
      profile:active.length === 0 ? 'uniform' : active.length === 1 ? profiles[active[0]] : 'mixture', strength:groupShare,
      omega, use, taxRate, comparator, cashShare,
      support:100*yesMass[0]/g.mass[0], opposition:100*negative/g.mass[0], indifferent:100*indifferent/g.mass[0],
      meanCE:groups.all.meanCE, groups, macro, untaxedMacro, comparatorMacro,
      supportVsNoAutomation:100*absoluteYes/g.mass[0], meanCEVsNoAutomation:absoluteCESum/g.mass[0],
      outputGainForgonePercent:100*(untaxedY-macro.Y[40])/untaxedY, outputCostDefined:true,
      outputCostBasis:'Untaxed ten-year output gain at the same technology and replacement settings',
      initialRevenuePercentBaselineQuarterlyOutput:taxRate*c.joint.revenuePercentBaselineOutputPerRatePercent,
      taxRateAtYear10Percent:taxRate*Math.pow(c.joint.taxPersistence,40),
      priceMethod:'interpolation_of_first_order_equilibrium_paths', macroPathBasis:'no_automation', welfareBasis:comparator,
      identicalExperiments:!againstNoAutomation && delta.length === 0, savedNode,
      interpolation:{uniformNodes:[bracket.low,bracket.high],logOmegaWeight:bracket.weight,replacementWeights:shares,
        singleUnionWeight:1-groupShare, groupWageWeight:groupShare, taxNodes:[0,10], taxWeight:taxRate/10,
        cashShare:use === 'mix' ? cashShare : use === 'cash' ? 1 : 0,
        method:'Weighted complete profile paths, with efficiency and policy directions from each profile’s own model',
        householdMethod:'Interpolate household consumption equivalents on the common state grid, then evaluate the ballot'}};
  }

  function evaluateReplacement(key, weights, omega, visitState) { return evaluateJoint(key,weights,omega,'cash',0,'no_automation',.5,visitState); }
  function evaluatePolicy(key,use,taxRate,comparator='no_automation',cashShare=.5,visitState) { return evaluateJoint(key,[0,0,0],1.3,use,taxRate,comparator,cashShare,visitState); }
  function evaluate(key,profile,omega,strength=1,visitState) {
    const weights=[0,0,0];
    if(profile!=='uniform'){const j=profiles.indexOf(profile);if(j<0)throw new RangeError('Unknown replacement profile.');weights[j]=strength;}
    return evaluateReplacement(key,weights,omega,visitState);
  }
  root.ExplorerModel={evaluateJoint,evaluateReplacement,evaluatePolicy,evaluate,replacementBounds,scenarioCoefficients};
})(globalThis);
