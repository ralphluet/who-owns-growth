# Public data packaging

This step repackages the existing portable explorer. It does not evaluate households, solve a model, change calibration, or alter any Float64 response.

From this directory run:

```sh
node build-data.cjs
```

The default input is the sibling explorer's `dist/data/explorer-data.js`. To package a separately supplied portable artifact, pass its path as the first argument. Input files are read only. Output is written to `../site/data/`. The builder uses Node's standard library only.

The portable payload's SHA-256 is checked before packaging. Each country is divided into three gzip-compressed, byte-shuffled Float64 assets:

- `common`: stationary weights and the uniform Omega 1.3 baseline welfare vector;
- `technology`: the other seven technology/displacement welfare vectors;
- `policy`: public-purchase, cash-payment and capital-grant welfare vectors.

Every asset is decompressed again during the build and compared byte-for-byte with the portable input. Each source vector occurs exactly once. `packaging.json` records the resulting sizes and hashes. All aggregate paths and other small metadata remain in `metadata.js` and `metadata.json`. Absolute producer-machine paths become stable archive-relative logical provenance identifiers, while the original source hashes are retained. The public data directory contains no model source, scratch files, or household microdata from surveys: its state vectors are numerical model outputs.

Load scripts in this order:

```html
<script src="data/metadata.js"></script>
<script src="data/loader.js"></script>
<script src="data/runtime.js"></script>
```

The release assembly copies the existing numerical `runtime.js` unchanged. The loader sets `EXPLORER_READY` to the country and mode selected by a valid `#experiment=` URL fragment, otherwise United States technology. Only the known country and mode values are accepted. `ExplorerLoader.initial` reports this initial selection. Before rendering another economy or mode, await `ExplorerLoader.ensure(country, mode)`, where country is `us` or `ea` and mode is `technology` or `policy`. It resolves to the same mutable `EXPLORER_DATA` object. In policy mode only the country's common and policy assets are required. Loaded assets are retained, concurrent requests share promises, and failed downloads can be retried by calling `ensure` again.

`ExplorerLoader.isReady(country, mode)` permits immediate renders from cache. `ExplorerLoader.status()` returns `loading`, `loadedAssets`, `pendingAssets` and `failedAssets`. Browser event `explorer-data-status` carries the same object in `event.detail`. The application should show loading feedback while awaiting data and render the latest requested country/mode after loading; completing a stale request must not overwrite the user's current selection.

The loader uses URLs relative to its own script, so deployment under a repository subpath works. A content-hash query parameter keeps an older browser cache from serving an outdated chunk after a data update. It checks both the downloaded gzip and decoded Float64 SHA-256 hashes before exposing an asset. HTTPS or localhost is required for Web Crypto; unlike the portable edition, the public edition is served over HTTP(S). An asset failure leaves verified assets cached. No solver, external analytics, API key, account or backend is needed.
