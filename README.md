# Who Owns Growth? Interactive model

Interactive companion to **Who Owns Growth? Household Portfolios and Political Support for AI**, by Luigi-Maria Briglia, Ralph Luetticke and Lukasz Rachel.

The explorer shows how machine efficiency, the distribution of task displacement and machine-use tax policy affect households in the United States and euro area. Changes to the controls use precomputed first-order responses.

## Preview

GitHub Pages serves the static `site/` directory. The preview is not access-controlled; anyone with its URL can view and download its contents. Search engines are asked not to index it. The paper linked in the navigation is included in the release.

For a local preview:

```sh
python3 -m http.server 8000 --directory site --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`. HTTP or HTTPS is required to fetch and verify the saved binary assets.

## Building intuition

`intuition.html` explains the first-order firm-wage decomposition and the economic role of each control. Select a term in the equation to see its mechanism. Navigation between the explorer and intuition page preserves the current experiment in the URL. The page uses no additional model data or new solves.

## Combined controls

Each country uses its calibrated stationary distribution of 140,000 household states. The uniform-displacement experiment uses the paper’s single-union responses. Low-, middle- and high-earner displacement use its group-wage responses.

- The economy-wide machine efficiency spans Ω = 1.20–2.00. The browser interpolates in log Ω.
- A replacement preset selects one of the four displacement profiles. A custom mix assigns shares to the three concentrated profiles and the balance to uniform replacement.
- The initial machine-use tax is 0%, 5% or 10%. Positive rates finance cash, capital grants, a mixture of the two, or government purchases. At zero tax the reference is no automation and revenue allocation is disabled.
- Welfare is in percent of permanent consumption relative to the selected ballot alternative. The landing metrics include the population-weighted median and mean individual welfare across all households, including entrepreneurs.
- Output and wages are log percentages relative to no automation. The dashed path is untaxed automation at the same technology settings. Output cost is the fraction of that untaxed **ten-year output gain** forgone.

## How the response archives are combined

The single-union and group-wage archives use the same calibration and state grid. Their numerical linearizations select slightly different bases for the household value functions. The previous all-group-wage explorer therefore gave 39.17% US support even for uniform displacement. The single-union uniform response used in the paper gives 38.73%.

For each side of a ballot the explorer evaluates the uniform and concentrated cases with their respective technology and fiscal responses. It weights their **paths and state-level welfare changes** by displacement shares. The same weights apply to both sides of the ballot. Custom mixes between numerical representations are interpolation. Household support is counted *after* comparing each state’s welfare. The displayed medians, vote shares and output costs are calculated from the resulting values. Only eligible comparisons are offered in the interface.

Tables 3, 5, D.3 and D.6 in the bundled paper give independent checks on the endpoints. Uniform US ten-year output is 10.74861755 log percent. The explorer displays 10.75%; Table 3 rounds first to two decimals and then to one decimal, reporting 10.8%.

## Distribution charts

Two percentile charts show mean individual lifetime welfare or the share gaining, ranked by initial productive capital and initial net noncapital income (after-tax earnings plus entrepreneurial payouts). They include all households, including nonowners and entrepreneurs. Equal-valued states are pooled; each step spans its initial population mass. Rankings remain fixed across parameter settings.

The charts use the Figure 4 definitions and presentation. The default welfare axis is −2% to +6%; triangles mark clipped values. Full-range mode, hover/keyboard readouts, top-decile summaries and JSON downloads retain the complete values. The area under either support curve reproduces aggregate support; the population-weighted welfare curve reproduces mean individual welfare.

## Earnings-group outcomes

The group selector shows wages at year ten, extra asset income over the first ten years, and median lifetime welfare (the default). Worker groups use fixed fractional initial earnings-tercile memberships and exclude entrepreneurs.

Medians use the combined individual welfare values and the first value reaching half the group’s population mass. They are never interpolated from saved medians. All welfare statistics use the selected ballot comparator.

Extra asset income sums additional maintained-capital payouts and credited realized liquid returns on fixed initial holdings, over the first forty quarters including announcement. It is divided by the group's initial total wealth: productive-capital value plus liquid assets, net of debt (`q_ss*k + b`). Thus 100% means ten years of additional asset income equal initial wealth. This is the ratio of group total extra payouts to group total initial wealth, not a population-weighted mean of household percentage ratios. It excludes later saving, trading, direct transfers and terminal productive-capital revaluation. Liquid returns include the announcement profit-claim revaluation credited to that portfolio. Each selected policy contributes its own equilibrium price response. Like wages, this measure stays relative to no automation regardless of the welfare comparator. Actual income from evolving initial-cohort portfolios would require a separate household-policy and forward-distribution replay; this chart does not claim that result.

These statistics use validated saved household results and transition paths; no new model solve is required.

## Where asset gains go

A separate chart ranks all households by initial total net wealth and shows each population decile’s share of cumulative extra asset payouts and valuation gains. It also reports the top decile’s share. This uses all households, including entrepreneurs, and proportional splitting of equal-wealth boundary atoms. It is an initial-portfolio exposure calculation relative to no automation: maintained-capital payouts plus credited liquid returns over the first forty quarters, plus terminal productive-capital revaluation. The announcement capital-price jump is not added a second time; liquid returns already include the announcement profit-claim revaluation.

Shares preserve negative contributions and sum to 100%. When aggregate extra gains are nonpositive or numerically negligible, the chart instead reports each decile’s contribution relative to aggregate initial wealth. Initial ranks and holdings stay fixed; subsequent saving/trading and direct policy transfers are excluded.

## Data and deployment

Compressed binary assets preserve all exported Float64 values exactly. Assets are loaded once per economy, verified against compressed and decoded SHA-256 hashes, and cached. Subsequent control changes perform no network requests. Metadata, validation and packaging records retain logical source identifiers and source hashes. Logical archive identifiers are provenance labels, not public download URLs. The data are numerical model states, not household survey microdata.

This repository contains the browser explorer and saved responses, not the complete model replication package. Publication does not launch model calculations. Source changes belong on `main`; the `gh-pages` branch contains the contents of `site/`, including `.nojekyll`.
