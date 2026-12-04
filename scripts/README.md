# Rebuilding the response archive

Run the following command from the repository root. It requires the two archived data directories from the research project.

```sh
python3 scripts/export-paper-basis.py \
  --paper-data /path/to/joint_policy_explorer_20261201/reference-site/data \
  --joint-data /path/to/joint_policy_explorer_20261201/candidate-site/data \
  --site site
```

The paper archive supplies six uniform-displacement experiments per economy. Three vary efficiency without a tax. Three apply a 10% tax with cash transfers, capital grants, or government purchases at Ω = 1.30. The group-wage archive supplies the concentrated displacement experiments, its own efficiency and policy responses, and the shared household weights. Each experiment includes a lifetime consumption-equivalent change for every initial household state and eleven quarterly paths. The exporter checks both source manifests, their household grids, population weights and payload hashes before writing the browser assets. The two sources agree on the stationary distribution to floating-point precision.

After exporting, run the benchmark checks and bind their receipt to these exact inputs. Pass the same data and site paths on the second export if using alternate locations.

```sh
node scripts/verify-model-basis.cjs --write-receipt
python3 scripts/export-paper-basis.py --bind-benchmarks
```

Each economy loads four losslessly compressed Float64 files. The fourth adds the paper’s uniform responses to the three group-wage files. The combined manifest records the byte offsets, lengths and hashes. The packaging record and `paper-basis-validation.json` identify the source archives and the exact arrays used. The historic validation and publication-review files describe the original group-wage data. Intermediate mixes weight complete responses from the two archives.

## Fixed-portfolio charts

From the research project root, run these exporters and checks:

```sh
python3 workstreams/explorer_asset_gains_distribution_20261202/scripts/export_asset_gains.py
python3 workstreams/explorer_group_outcomes_20261201/scripts/returns_export.py
node workstreams/explorer_asset_gains_distribution_20261202/scripts/test_asset_gains.cjs
node workstreams/explorer_group_outcomes_20261201/scripts/returns_test.cjs
```

The exporters require NumPy, pandas, h5py and the saved native model paths. They use maintained-capital payouts, realized liquid returns with the initial borrower wedge, and the installed-capital price from each displacement model. The paper’s price paths are checked against the saved path hashes in `workstreams/linear_irfs_20261201/Who_Owns_Growth_Row4_20261130/linear/reference/sources.json`. The group-wage paths and initial holdings are identified in `workstreams/joint_policy_explorer_20261201/run/{country}/manifest.json`. Both charts use the same response weights as the welfare and macro calculations.

## Browser loading and evaluation

Load `site/data/metadata.js`, `loader.js` and `runtime.js` in that order. The loader selects the economy from the shared URL or defaults to the United States. Await `ExplorerLoader.ensure(country, 'joint')` before evaluation. The loader verifies downloaded and decoded hashes, caches completed requests and retries failed requests. The static site needs HTTPS or localhost for Web Crypto.

```js
ExplorerModel.evaluateJoint(
  country, replacementWeights, omega, revenueUse,
  taxRate, comparator, cashShare, visitState
)
```

The callback receives the state index, welfare change relative to the selected comparator, and stationary population weight. Results include candidate, untaxed and comparator macro paths. The UI computes weighted welfare medians and percentile curves from the same statewise ballot values. The ten-year output cost divides the output loss relative to untaxed automation by the untaxed output gain at the same technology settings.

`build-data.cjs` serves the original portable explorer and refuses to replace joint-model data.
