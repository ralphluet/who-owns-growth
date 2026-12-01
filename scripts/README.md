# Saved-data packaging

The current site combines technology and policy responses from the same model representation. Its data were exported offline by `joint_policy_explorer_20261201/scripts/export_joint_explorer.py` after completing the native-path and household validation. The exporter is part of the research workstream, which requires the model archives; this browser repository is not the full replication package.

Each economy has three lossless gzip-compressed, byte-shuffled Float64 assets: shared population weights and the uniform Ω = 1.30 welfare vector; the other efficiency/replacement vectors; and the three policy vectors. Every source vector occurs once. `site/data/packaging.json` records the source hashes, sizes and exact Float64 round-trip checks. Metadata contains the smaller aggregate paths and logical archive provenance. These household-state arrays are model outputs, not survey microdata.

The export requires completed numerical validation for both economies and unchanged input/output hashes. Differences from the earlier explorer remain reported separately. An explicit, hash-bound publication review is required to resolve any material difference in benchmark compatibility; it cannot waive a failed numerical or interpolation check. The release metadata records this decision and its evidence.

`build-data.cjs` is retained for the earlier portable explorer. It cannot replace a joint-model export and refuses to overwrite joint-model data.

## Browser loading

Load scripts in this order:

```html
<script src="data/metadata.js?v=20261201-joint"></script>
<script src="data/loader.js?v=20261201-joint"></script>
<script src="data/runtime.js?v=20261201-joint"></script>
```

The loader sets `EXPLORER_READY` to the country selected by a valid `#experiment=` URL fragment, defaulting to the United States. Await `ExplorerLoader.ensure(country, 'joint')` before evaluation. It loads all three assets for the selected economy, then resolves to the same mutable `EXPLORER_DATA` object. Loaded data are retained, concurrent requests share promises, and failed downloads can be retried without fetching successful assets again.

`ExplorerLoader.isReady(country, 'joint')` permits immediate renders from cache. `ExplorerLoader.status()` reports loading, loaded, pending and failed assets. The browser event `explorer-data-status` carries the same status. A late country download must not replace a more recently requested selection.

The loader resolves asset URLs relative to its own script, supporting repository subpaths. Content-hash query parameters prevent stale asset-cache collisions. Both downloaded gzip and decoded Float64 SHA-256 hashes are verified before data are exposed. HTTPS or localhost is required for Web Crypto. No solver, analytics, API key, account or backend is needed.

The combined numerical API is:

```js
ExplorerModel.evaluateJoint(
  country, replacementWeights, omega, revenueUse,
  taxRate, comparator, cashShare, visitState
)
```

The optional callback receives each state's comparator-specific welfare and population weight for distribution charts. Results include candidate, untaxed-same-technology and ballot-comparator macro paths. An undefined output-cost fraction is returned as `null`, never infinity.
