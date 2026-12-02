# Who Owns Growth? Interactive model

Coauthor preview for **Who Owns Growth? Portfolios, Welfare, and Political Support for AI**, by Luigi-Maria Briglia, Ralph Luetticke and Lukasz Rachel.

The explorer combines saved first-order model responses for the United States and euro area. Machine efficiency, replacement across earnings groups, machine-use taxes and the use of tax revenues can all vary together. Moving the controls requires no model solve or server computation.

## Preview

GitHub Pages serves the static `site/` directory. The preview is not access-controlled; anyone with its URL can view and download its contents. Search engines are asked not to index it. No manuscript PDF is included, and the preview is not linked from the authors' homepages.

For a local preview:

```sh
python3 -m http.server 8000 --directory site --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`. HTTP or HTTPS is required to fetch and verify the saved binary assets.

## Building intuition

`intuition.html` explains the first-order firm-wage decomposition and the economic role of each control. Select a term in the equation to see its mechanism. Navigation between the explorer and intuition page preserves the current experiment in the URL. The page uses no additional model data or new solves.

## Combined controls

The November 30, 2026 calibration is fixed. Each economy has 140,000 household states. A common model with thirteen worker wage groups supplies all technology and policy responses.

- Efficiency spans Ω = 1.00–2.00, interpolating in log Ω between the saved uniform-displacement nodes 1.00, 1.30 and 2.00.
- Replacement sliders allocate up to 100% across the saved low-, middle- and high-earner displacement directions. The remaining weight is uniform replacement. Increasing a slider beyond the available weight reduces the others proportionally. Every replacement mixture supports the full efficiency range.
- Initial machine-use tax rates span 0–10%. Revenues finance equal cash transfers, equal-value capital grants, government purchases, or a cash/grant mixture. Each use has its own equilibrium response in the common model.
- Different task efficiencies across earnings groups are an aggregation extension under Cobb–Douglas task pools, pooled machine services and exogenous displacement. They enter through a displaced-task-weighted geometric mean; they are not independently solved multidimensional efficiency scenarios.

The browser combines welfare at the household-state level before classifying strictly positive gains and aggregating population weights. Votes and medians are not interpolated directly. Every automation alternative in a policy ballot uses the same selected efficiency and replacement settings. At zero tax, all revenue uses coincide with untaxed automation. Identical alternatives produce complete indifference and zero strict support.

Output and wages are log percentages relative to no automation. Welfare is in percent of permanent consumption relative to the chosen ballot alternative. The dashed macro path is untaxed automation at the same technology settings. Policy output cost is the fraction of that untaxed **ten-year output gain** forgone. When the untaxed gain is nonpositive, the display reports the output difference in log percentage points instead. Government purchases do not enter household utility in these welfare calculations.

## Numerical interpretation and validation

The explorer uses first-order equilibrium responses and finite-step household welfare evaluations. It is not a nonlinear transition solver. The saved response basis has nine nodes per economy and three independently replayed combined validation cases per economy: low-earner displacement with Ω = 1 and cash transfers; high-earner displacement with Ω = 2 and capital grants; and a replacement mixture with Ω = 1.45, a 5% tax and mixed transfers.

Validation binds native source, path and household-output hashes. It checks dated equilibrium equations, unchanged automation and earnings-risk paths, transfer funding, household population weights, welfare normalization, and both percentile charts. Practical holdout tolerances are 0.01 percentage points for population-weighted individual and mean welfare errors and 0.1 percentage points for support differences and the population with a changed vote. Strict affine finite-step equality is reported separately and is not claimed. Existing distribution/grid qualifications from the native solution remain recorded.

The common group-wage representation is compared with the earlier explorer in the validation record. That comparison remains separate from the internal joint-model and interpolation checks. At the default US benchmark, support is 39.172796% compared with 38.726877% previously; ten-year output is 10.77574 versus 10.74862 log percent. The economic calibration is unchanged. Adding the wage directions changes the retained value-function basis, and the US shared-operator difference matches the patterns generated by two interpolation-knot derivative jumps. The earlier-explorer alignment failures remain recorded. The explicit publication review accepts this common numerical representation for the coauthor explorer; it does not claim exact reproduction, mesh convergence, or replacement of the paper's accepted results.

## Distribution charts

Two percentile charts show mean individual lifetime welfare or the share gaining, ranked by initial productive capital and initial net noncapital income (after-tax earnings plus entrepreneurial payouts). They include all households, including nonowners and entrepreneurs. Equal-valued states are pooled; each step spans its initial population mass. Rankings remain fixed across parameter settings.

The charts use the Figure 4 definitions and presentation. The default welfare axis is −2% to +6%; triangles mark clipped values. Full-range mode, hover/keyboard readouts, top-decile summaries and JSON downloads retain the complete values. The area under either support curve reproduces aggregate support; the population-weighted welfare curve reproduces mean individual welfare.

## Earnings-group outcomes

The group selector shows wages at year ten, extra asset income over the first ten years, and median lifetime welfare (the default). Worker groups use fixed fractional initial earnings-tercile memberships and exclude entrepreneurs.

Medians use the combined individual welfare values and the first value reaching half the group’s population mass. They are never interpolated from saved medians. All welfare statistics use the selected ballot comparator.

Extra asset income sums additional maintained-capital payouts and credited realized liquid returns on fixed initial holdings, over the first forty quarters including announcement. It is divided by the group's initial total wealth: productive-capital value plus liquid assets, net of debt (`q_ss*k + b`). Thus 100% means ten years of additional asset income equal initial wealth. This is the ratio of group total extra payouts to group total initial wealth, not a population-weighted mean of household percentage ratios. It excludes later saving, trading, direct transfers and terminal productive-capital revaluation. Liquid returns include the announcement profit-claim revaluation credited to that portfolio. Each selected policy contributes its own equilibrium price response. Like wages, this measure stays relative to no automation regardless of the welfare comparator. Actual income from evolving initial-cohort portfolios would require a separate household-policy and forward-distribution replay; this chart does not claim that result.

These statistics use validated saved household results and transition paths; no new model solve is required.

## Where asset gains go

A separate chart ranks all households by initial total net wealth and shows each population decile’s share of cumulative extra asset payouts and valuation gains. It also reports the top 10% and top 1% shares. This uses all households, including entrepreneurs, and proportional splitting of equal-wealth boundary atoms. It is an initial-portfolio exposure calculation relative to no automation: maintained-capital payouts plus credited liquid returns over the first forty quarters, plus terminal productive-capital revaluation. The announcement capital-price jump is not added a second time; liquid returns already include the announcement profit-claim revaluation.

Shares preserve negative contributions and sum to 100%. When aggregate extra gains are nonpositive or numerically negligible, the chart instead reports each decile’s contribution relative to aggregate initial wealth. Initial ranks and holdings stay fixed; subsequent saving/trading and direct policy transfers are excluded. At the baseline, the top wealth decile receives about 85.08% of gains in the US and 73.86% in the euro area; top-percentile shares are 28.79% and 17.29%.

## Data and deployment

Compressed binary assets preserve all exported Float64 values exactly. Assets are loaded once per economy, verified against compressed and decoded SHA-256 hashes, and cached. Subsequent control changes perform no network requests. Metadata, validation and packaging records retain logical source identifiers and source hashes. Logical archive identifiers are provenance labels, not public download URLs. The data are numerical model states, not household survey microdata.

This repository contains the browser explorer and saved responses, not the complete model replication package. Publication does not launch model calculations. Source changes belong on `main`; the `gh-pages` branch contains the contents of `site/`, including `.nojekyll`.
