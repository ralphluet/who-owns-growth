#!/usr/bin/env python3
"""Package the frozen single-union and group-wage response archives for the Explorer."""
import argparse
import gzip
import hashlib
import io
import json
import math
import os
from pathlib import Path
import struct
import tempfile

RELEASE = Path(__file__).resolve().parents[1]
ARCHIVE = RELEASE.parents[1] / "joint_policy_explorer_20261201"
MANIFESTS = {
    "paper": "e619d5bf57e545af131e5026b7ccb2779bd45a0a56a9fa2f87e512b994c98154",
    "joint": "25b5427a9141cda19da9a39c8df437475e891962fc6ba33285c441a9bc690d59",
}
MACROS = set("Y C I K wF wH q N wageLow wageMiddle wageHigh".split())
ENCODING = "gzip-byte-shuffled-float64-le"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def json_bytes(value, compact=False):
    options = dict(separators=(",", ":")) if compact else dict(indent=2)
    return json.dumps(value, ensure_ascii=False, allow_nan=False, **options).encode()


def check(condition, message):
    if not condition:
        raise ValueError(message)


def unshuffle(packed, count):
    shuffled = gzip.decompress(packed)
    check(len(shuffled) == 8 * count, "Invalid decoded chunk size")
    raw = bytearray(len(shuffled))
    for byte in range(8):
        raw[byte::8] = shuffled[byte * count:(byte + 1) * count]
    return bytes(raw)


def pack(raw):
    stream = io.BytesIO()
    with gzip.GzipFile(fileobj=stream, mode="wb", compresslevel=9, mtime=0) as writer:
        writer.write(b"".join(raw[i::8] for i in range(8)))
    return stream.getvalue()


def read_archive(path, family):
    manifest = (path / "metadata.json").read_bytes()
    check(sha(manifest) == MANIFESTS[family], f"Unrecognized {family} source manifest")
    data = json.loads(manifest)
    vectors, raw_chunks, source_order = {}, {}, []
    for key, info in data["assets"].items():
        packed = (path / info["file"]).read_bytes()
        check(info["encoding"] == ENCODING and len(packed) == info["compressedBytes"]
              and sha(packed) == info["sha256"], f"Invalid {family} chunk {key}")
        raw = unshuffle(packed, info["floatCount"])
        check(len(raw) == info["rawBytes"] and sha(raw) == info["rawSha256"], f"Bad raw {key}")
        raw_chunks[key] = raw
        offset = 0
        for array in info["arrays"]:
            target = data
            location = tuple(array["path"])
            for component in location:
                target = target[component]
            length = array["length"]
            check(array["offset"] == offset and target == {"asset": key, "offset": offset, "length": length},
                  f"Invalid array pointer at {location}")
            vector = raw[offset * 8:(offset + length) * 8]
            check(location not in vectors and sha(vector) == array["sha256"], f"Bad vector at {location}")
            vectors[location] = vector
            if family == "paper":
                source_order.append((array["sourceOffset"], vector))
            offset += length
        check(offset == info["floatCount"], f"Incomplete {key}")
    source_raw = (raw for _, raw in sorted(source_order)) if family == "paper" else raw_chunks.values()
    check(sha(b"".join(source_raw)) == data["payload"]["sha256"], f"Bad {family} source payload")
    return data, vectors, raw_chunks


def weights_comparison(paper, joint):
    def samples(raw):
        return [v for (v,) in struct.iter_unpack("<d", raw)]
    a, b = samples(paper), samples(joint)
    for weights in [a, b]:
        check(all(math.isfinite(x) and x >= 0 for x in weights)
              and abs(math.fsum(weights) - 1) <= 1e-14, "Invalid stationary distribution")
    gaps = [abs(x - y) for x, y in zip(a, b)]
    result = {"maxStateWeightDifference": max(gaps), "sumAbsoluteWeightDifferences": math.fsum(gaps)}
    check(len(a) == len(b) and result["sumAbsoluteWeightDifferences"] <= 1e-14, "Household weights differ")
    return result


def paper_chunk(key, paper, vectors, joint):
    c = paper["countries"][key]
    n = c["n"]
    identifier = key + "-paper"
    cc = joint["countries"][key]
    check(c["grid"] == cc["grid"] and n == cc["n"] == c["grid"]["nk"] * c["grid"]["nb"] * c["grid"]["nh"],
          f"Household grids differ for {key}")
    scenarios = c["scenarios"]["uniform"]["nodes"]
    check([node["omega"] for node in scenarios] == [1, 1.3, 2], "Invalid uniform efficiency grid")
    selected = [(name, ("scenarios", "uniform", "nodes", i), node) for i, (name, node) in
                enumerate(zip(["uniform_100", "uniform_130", "uniform_200"], scenarios))]
    policy = c["policy"]
    check(policy["fixed"]["omega"] == 1.3 and policy["fixed"]["profile"] == "uniform"
          and policy["fixed"]["taxPersistence"] == cc["joint"]["taxPersistence"], "Policy calibrations differ")
    for use in ("cash", "equity", "public"):
        node = policy["uses"][use]
        check(node["taxRate"] == 10, "Invalid tax endpoint")
        selected.append((use + "_10", ("policy", "uses", use), node))

    raw, nodes, arrays, evidence = bytearray(), {}, [], {}
    for name, source, node in selected:
        ce = vectors[("countries", key, *source, "ce")]
        check(len(ce) == n * 8 and all(math.isfinite(v) for (v,) in struct.iter_unpack("<d", ce)), f"Invalid {name} CE")
        check(set(node["macro"]) == MACROS and all(len(series) == joint["quarterCount"]
              and all(math.isfinite(v) for v in series) for series in node["macro"].values()), f"Invalid {name} macro")
        offset = len(raw) // 8
        pointer = {"asset": identifier, "offset": offset, "length": n}
        nodes[name] = {**node, "ce": pointer}
        arrays.append({"path": ["countries", key, "paper", "nodes", name, "ce"], "offset": offset,
                       "length": n, "sha256": sha(ce)})
        evidence[name] = {"referenceNode": list(source), "ceSha256": sha(ce),
                          "macroSha256": sha(json_bytes(node["macro"], compact=True))}
        raw.extend(ce)
    packed = pack(raw)
    count = len(raw) // 8
    check(unshuffle(packed, count) == raw, f"Lossy {identifier} round trip")
    info = {"file": identifier + ".bin.gz", "country": key, "mode": "paper", "encoding": ENCODING,
            "floatCount": count, "rawBytes": len(raw), "compressedBytes": len(packed),
            "sha256": sha(packed), "rawSha256": sha(raw), "arrays": arrays}
    cc["paper"] = {"nodes": nodes, "sourceMetadataSha256": MANIFESTS["paper"]}
    cc["joint"]["assets"].append(identifier)
    cc["joint"]["omegaMin"] = 1.2
    joint["assets"][identifier] = info
    return identifier, packed, raw, evidence


def write_if_changed(path, content):
    if path.exists() and path.read_bytes() == content:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        out.write(content)
        filename = out.name
    os.chmod(filename, 0o644)
    os.replace(filename, path)


def publication_status(release, out, outputs, require_benchmark):
    """Bind the independent runtime receipt only to the exact tested inputs."""
    status = {**release, "packagingValidationPassed": True}
    receipt = out / "benchmark-validation.json"
    verifier = Path(__file__).with_name("verify-model-basis.cjs")
    if receipt.is_file() and verifier.is_file():
        saved = receipt.read_bytes()
        result = json.loads(saved)
        sources = result.get("inputsSha256", {})
        valid = (result.get("modelFamily") == release["modelFamily"] and "metadata.json" in sources
                 and "runtime.js" in sources and result.get("scriptSha256") == sha(verifier.read_bytes()))
        for name, digest in {**sources, **result.get("assetSha256", {})}.items():
            check(Path(name).name == name, "Invalid numerical receipt input name")
            file = out / name
            current = outputs[file] if file in outputs else file.read_bytes() if file.is_file() else None
            valid = valid and current is not None and sha(current) == digest
        if valid:
            status.update(benchmarkValidation="data/benchmark-validation.json", benchmarkValidationSha256=sha(saved),
                          verificationScript="scripts/verify-model-basis.cjs", verificationScriptSha256=result["scriptSha256"])
            return status
    check(not require_benchmark, "Run node scripts/verify-model-basis.cjs --write-receipt on this package first")
    return status


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--paper-data", type=Path, default=ARCHIVE / "reference-site/data")
    parser.add_argument("--joint-data", type=Path, default=ARCHIVE / "candidate-site/data")
    parser.add_argument("--site", type=Path, default=RELEASE / "site")
    parser.add_argument("--bind-benchmarks", action="store_true",
                        help="require a matching numerical receipt from verify-model-basis.cjs")
    args = parser.parse_args()
    paper, paper_vectors, _ = read_archive(args.paper_data, "paper")
    joint, joint_vectors, chunks = read_archive(args.joint_data, "joint")
    check(all(paper[k] == joint[k] for k in ("calibration", "quarterCount", "ceUnit", "macroUnit")),
          "Calibration, horizons or units differ")
    out = args.site / "data"
    outputs = {}
    evidence = {"sourceMetadataSha256": MANIFESTS, "exporterSha256": sha(Path(__file__).read_bytes()),
                "calibration": joint["calibration"], "quarterCount": joint["quarterCount"], "countries": {}}
    for key, info in joint["assets"].items():
        file = out / info["file"]
        if file.exists():
            check(sha(file.read_bytes()) == info["sha256"], f"Existing group-wage chunk {key} has changed")
        else:
            outputs[file] = (args.joint_data / info["file"]).read_bytes()

    for country in joint["countries"]:
        weight_path = ("countries", country, "weights")
        bounds = weights_comparison(paper_vectors[weight_path], joint_vectors[weight_path])
        identifier, packed, raw, nodes = paper_chunk(country, paper, paper_vectors, joint)
        chunks[identifier] = raw
        outputs[out / joint["assets"][identifier]["file"]] = packed
        evidence["countries"][country] = {"identicalHouseholdGrid": True, **bounds, "nodes": nodes}

    payload = joint["payload"]
    assets = joint["assets"]
    payload.update(floatCount=sum(a["floatCount"] for a in assets.values()), rawBytes=sum(a["rawBytes"] for a in assets.values()),
                   compressedBytes=sum(a["compressedBytes"] for a in assets.values()), sha256=sha(b"".join(chunks.values())))
    evidence["combinedArraySha256"] = payload["sha256"]
    receipt = json_bytes(evidence) + b"\n"
    outputs[out / "paper-basis-validation.json"] = receipt
    old_release = joint["release"]
    meta = joint["meta"]
    meta["groupWageArchive"] = {"scope": "Original group-wage model and its within-model holdouts.",
                                "numericalValidation": meta.pop("numericalValidation"),
                                "publicationReview": meta.pop("publicationReview"), "release": old_release}
    meta["paperArchive"] = {"sourceMetadataSha256": MANIFESTS["paper"], "sourceValidation": paper["meta"]["validation"]}
    meta["publicPackaging"]["method"] = "Lossless Float64 chunks for both sets of responses on the same household grid."
    initial = sum(assets[key]["compressedBytes"] for key in joint["countries"]["us"]["joint"]["assets"])
    meta["publicPackaging"]["initialCompressedBytes"] = initial
    release = {"modelFamily": "paper_uniform_group_wage_profiles", "sourceMetadataSha256": MANIFESTS,
               "packagingValidation": "data/paper-basis-validation.json", "packagingValidationSha256": sha(receipt),
               "interiorValidation": "Mixed single-union and group-wage profiles interpolate saved responses; independent mixed-profile equilibria are unavailable."}
    joint.update(release=release, modelFamily=release["modelFamily"], webSchemaVersion=3, paperBasisSchemaVersion=1)
    joint["method"] = ("Uniform displacement uses the paper's single-union model. Concentrated displacement uses "
                       "the group-wage model. Interpolation combines each model's household welfare and macro paths "
                       "at the selected common efficiency and policy before calculating votes or summaries.")
    joint["limitations"] = [
        "Intermediate displacement profiles interpolate complete first-order experiments from two wage-setting models.",
        "Efficiency uses piecewise interpolation in log efficiency. Each model uses its own efficiency and policy directions.",
        "Household welfare uses saved finite-difference responses. The initial stationary distribution and household grid are fixed.",
        "The 5% tax and mixed revenue uses interpolate the saved 0% and 10% experiments. Independent equilibria for mixed profiles are unavailable.",
        "A policy ballot holds replacement and efficiency fixed. The output cost uses the untaxed ten-year output gain at those settings.",
    ]
    packaging = {"packagingOnly": True, "exactFloat64RoundTrip": True, "sourceVectorCount": sum(len(a["arrays"]) for a in assets.values()),
                 "sourceFloatCount": payload["floatCount"], "sourceArraySha256": payload["sha256"], "release": release,
                 "chunks": [{"id": k, "bytes": a["compressedBytes"], "floatCount": a["floatCount"], "sha256": a["sha256"]} for k, a in assets.items()],
                 "initialCompressedBytes": initial, "totalCompressedBytes": payload["compressedBytes"]}
    outputs[out / "packaging.json"] = json_bytes(packaging) + b"\n"
    outputs[out / "metadata.json"] = json_bytes(joint) + b"\n"
    outputs[out / "metadata.js"] = b"window.EXPLORER_DATA = " + json_bytes(joint, compact=True) + b";\n"
    status = publication_status(release, out, outputs, args.bind_benchmarks)
    outputs[args.site / "publication-status.json"] = json_bytes(status) + b"\n"
    for path, content in outputs.items():
        write_if_changed(path, content)
    print(f"Verified and packaged {packaging['sourceVectorCount']} response and population vectors in {len(assets)} chunks.")


if __name__ == "__main__":
    main()
