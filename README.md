# Who Owns Growth? Interactive model

Coauthor preview for **Who Owns Growth? Portfolios, Welfare, and Political Support for AI**, by Luigi-Maria Briglia, Ralph Luetticke and Lukasz Rachel.

The explorer uses saved first-order model responses for the United States and euro area. It supports task efficiency, displacement across earnings groups, an explicit aggregation extension for heterogeneous task efficiencies, and machine-use taxes with alternative revenue uses. It does not solve a new equilibrium.

## Preview

The GitHub Pages site serves `site/`. No application backend, Julia runtime or external data service is required. The preview is not access-controlled; anyone with its URL can view and download its contents. Search engines are asked not to index it. No manuscript PDF is included.

For a local preview:

```sh
python3 -m http.server 8000 --directory site --bind 127.0.0.1
```

Open `http://127.0.0.1:8000`. Loading through HTTP or HTTPS is required because the web version fetches saved binary assets. A localhost origin supports browser integrity checks.

## Saved results and interpolation

The November 30, 2026 calibration and December 1, 2026 response archive are fixed. Each economy has 140,000 model household states. Lifetime welfare is interpolated at the household-state level before classifying strictly positive gains and aggregating population weights. Votes and medians are not interpolated directly.

- Uniform displacement: saved efficiency nodes Ω = 1.00, 1.30 and 2.00; interpolation in log Ω.
- Low-/high-earner displacement: saved Ω = 1.00 and 1.30 endpoints, with a convex concentration mixture relative to uniform displacement.
- Middle-earner displacement: Ω = 1.30 only.
- Replacement and efficiency use matching three-group controls. Replacement sliders allocate up to 100% across the saved low-/middle-/high-earner profiles; unused weight is uniform. Raising one slider reduces the others proportionally if needed. The supported efficiency range is the intersection of the selected profiles. Legacy profile/strength links map to these visible controls and preserve their results.
- Machine-use taxes: initial rates 0–10%, common efficiency Ω = 1.30 and uniform displacement. Each revenue instrument uses its own equilibrium responses. Tax-rate interpolation is linear. Cash/capital-grant mixtures combine those responses before evaluating household votes.
- Different task efficiencies across earnings groups are an aggregation extension under Cobb–Douglas task pools, pooled machine services and exogenous displacement. They enter through a displaced-task-weighted geometric mean; the site does not contain independently solved multidimensional efficiency scenarios.

Output and wages are log percentages relative to no automation. Welfare is in percent of permanent consumption. Policy ballots use the selected comparison; policy output costs are measured as a share of the untaxed **ten-year output gain**. Public purchases do not enter household utility in these welfare calculations.

The finite-step household evaluations match the reported saved results but their interpolation remains approximate. The independent Ω = 1.45 check is close without passing the archive's strict affine-welfare gate. No individual votes change at that check. Intermediate replacement or policy mixtures have not been independently solved. The interface describes these limitations and rejects unsupported parameter combinations.

## Distribution charts

Two percentile charts show mean lifetime welfare or the share gaining, ranked by initial productive capital and initial net noncapital income (after-tax earnings plus entrepreneurial payouts). They include all households, including nonowners and entrepreneurs. Equal-valued capital/income states are pooled; each step spans its initial population mass. Rankings remain fixed across parameter settings. Policy gains use the selected ballot comparator.

The capital chart reproduces the current Figure 4 at the benchmark. The default welfare axis is −2% to +6%, as in that figure; triangles mark clipped values. Full-range mode, hover/keyboard readouts, top-decile summaries and JSON downloads retain the complete values. The area under either support curve reproduces aggregate support; the population-weighted welfare curve reproduces mean individual CE.

`site/data/distribution-ranks.js` contains 14 saved initial income values per economy, the capital grid and source hashes. `distribution.js` aggregates the interpolated household CE values without new solves or network requests. Checks match all 200 benchmark capital atoms in Figure 4 and archived capital/income fifth summaries.

## Data loading and provenance

Six compressed binary files preserve every Float64 value exactly. A shared baseline/weight file and one experiment file are loaded per economy. The default initial data download is about 7.6 MB, plus page assets and metadata; switching to a previously unloaded country or experiment downloads its remaining file(s), then caches them. Each file is verified against its compressed and decoded SHA-256 hashes before use.

`site/data/metadata.json`, `validation.json` and `packaging.json` retain the logical source identifiers, source hashes and numerical checks. The logical `archive/` identifiers identify originating research artifacts; they are not public download URLs. The data are numerical model states, not household survey microdata.

See `scripts/README.md` for the lossless packaging procedure. This repository contains the browser explorer and saved responses, not the complete model replication package. Publication does not launch model calculations.

## Deployment

GitHub Pages is configured from the `gh-pages` branch. That branch contains only the contents of `site/`, including `.nojekyll`. Source changes belong on `main`; publish the validated static build to `gh-pages` after review.
