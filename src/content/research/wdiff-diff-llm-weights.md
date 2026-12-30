---
title: "WeightDiff (wdiff v0.4.4): Diffing LLM Checkpoints (safetensors vs GGUF) Without a GPU"
description: "How wdiff v0.4.4 compares LLM checkpoints on CPU with GGML↔HF RoPE parity (1.366 → 0.000), Rademacher sign-flip RMT null testing (40/40 → 0–1/40 Laplace false positives), and cross-domain structural diagnostics. Includes full 12-page paper & conference slides."
publishDate: 2026-12-12
updatedDate: 2026-12-30
category: "LLM Tooling"
tags: ["LLM", "safetensors", "GGUF", "model diffing", "Random Matrix Theory", "LoRA", "interpretability", "wdiff", "weight-diff"]
featured: true
---

> **TL;DR:** Benchmarks (MMLU, GSM8K) tell you a fine-tune’s score changed; they don’t tell you *what mechanically changed inside the matrices*. With [`weight-diff` v0.4.4](https://pypi.org/project/weight-diff/) (`pip install weight-diff`), you can diff raw weights on CPU across `.safetensors` and `.gguf` checkpoints with exact RoPE layout parity (`1.366 → 0.000` relative error), separate structural updates from heavy-tailed or heteroscedastic noise via **Rademacher sign-flip RMT**, and project top directions through the static unembedding lens.
>
> **Research Artifacts (Dec 2026):** [Read the 12-Page Seminar Paper (PDF)](/papers/WeightDiff_v0.4.4_Paper.pdf) · [View the Conference Slides (PDF)](/papers/WeightDiff_v0.4.4_Conference_Slides.pdf) · [Try the Interactive Parameter Lab](/#wdiff-lab)

## The problem this solves

Download a “fine-tuned”, “uncensored”, or “merged” checkpoint and the model card makes claims. Verifying those claims by benchmark alone is slow, non-deterministic, and — worst of all — silent about mechanism. Was safety behaviour removed by zeroing one direction? Was the model continually trained? Is a quantized GGUF actually the same weights, or did something drift in conversion?

Weight diffing answers those questions directly from the tensors:

- **How much** changed, per layer (relative Frobenius delta, cosine similarity)
- **What kind** of change it is (rank-1 ablation, low-rank LoRA-style update, sparse edit, full-rank retraining, or just SGD noise)
- **Which direction** it moved in — decoded into plain-English concepts via the logit lens

## Install

```bash
pip install weight-diff
# or run without installing:
uvx --from weight-diff wdiff modelA.safetensors modelB.safetensors
```

The CLI binary is `wdiff`; the package is `weight-diff`. Source and docs: [github.com/Aayushbankar/wdiff](https://github.com/Aayushbankar/wdiff).

## Workflow 1 — Base vs fine-tune / “uncensored” model

```bash
wdiff base.gguf uncensored.gguf --deep --lens
```

- `--deep` runs randomized SVD on each 2-D matrix delta (`k=16` retained modes), computes **full-Frobenius top-1 energy** \(E_1 = \sigma_1^2 / \|\Delta W\|_F^2\) and **stable rank** \(r_s = \|\Delta W\|_F^2 / \sigma_1^2\), and calibrates the signal rank against a **Rademacher sign-flip RMT null** (`K=50` replicates, minimum p-value \(1/51 \approx 0.0196\)). Unlike closed-form Marčenko–Pastur (which produces `40/40` false positives under heavy-tailed Laplace noise) or entry-wise permutation (`20/20` false positives under row-scaled heteroscedastic noise), sign-flipping preserves marginal heavy tails and per-row/column variance profiles (`0–1/40` Laplace FPs, `0/20` heteroscedastic FPs).
- `--cross-domain` adds `cross_domain.py` diagnostics: **Frobenius cosine alignment** between update deltas, **magnitude-normalized delta** \(|\Delta W_{ij}| / (|W_{ij}| + \varepsilon)\), **per-neuron displacement**, and **MAD uncertainty thresholding**.
- `--lens` projects the top singular vector of down-projection deltas through the unembedding matrix \(W_U\) to surface promoted/suppressed vocabulary tokens on CPU with zero forward passes.

Each layer receives a **heuristic structural label** — `Unmodified`, `Sparse Delta` (`≥35%` zeros), `Rank-1-Dominant`, `No Detected Signal`, `Low-Rank-Dominant` (`2 ≤ k ≤ 64` and `r_s ≤ 40`), or `Distributed Spectral` — reflecting matrix geometry rather than claiming training provenance.

## Workflow 2 — FP16 safetensors vs quantized GGUF

```bash
wdiff model_fp16.safetensors model_q4_k_m.gguf --deep
```

Cross-format diffing needs care: GGUF stores dequantized weights in Fortran order, and GGML interleaves RoPE coordinates where Hugging Face splits them in halves. Naive comparison reports massive false divergence. wdiff dequantizes on the fly, matches tensor names across conventions, and applies RoPE coordinate parity automatically (disable with `--no-rope-parity` if you need the raw comparison). Memory stays bounded by the largest single tensor, not the model — a 7B-class checkpoint diffs in roughly 1 GB of heap on CPU.

## Workflow 3 — Inspect a LoRA adapter without merging it

```bash
wdiff base_model.safetensors --lora adapter.safetensors --deep --lens
```

This folds the adapter mathematically as \(W_0 + \frac{\alpha}{r}BA\) — reading `rank` and `alpha` from `adapter_config.json` — without writing a merged checkpoint to disk. Useful before trusting a community adapter: you see its true rank, where it acts, and what it promotes/suppresses.

For pipeline use, `--json` streams machine-readable metrics, and `--report report.html` writes a self-contained interactive HTML dashboard (topology map, per-layer spectral plots, layer inspector) with no external requests.

## Honest limits

- Both checkpoints must share tensor topology after canonicalisation; cross-architecture comparisons require separate structural metrics rather than direct element-wise subtraction.
- **Sign-flip null calibration vs. full FWER:** With `K=50` replicates, resolution is bounded at `p ≥ 1/51 ≈ 0.0196`, and a single-step max-statistic test still yields `0–1/40` (`0–2.5%`) detections under Laplace noise.
- **Structural pattern ≠ provenance:** A rank-1-dominant or low-rank-dominant badge characterizes the *weight-space geometry*, not proof of how the checkpoint was trained. Real-model `Q4_K_M` diffs also include quantization differences unless paired with matched FP16/BF16 controls.
- Weight diffing explains *what changed mechanically*, not behavioral safety. Pair structural inspection with dedicated behavioral evaluations before drawing alignment conclusions.

## Try it on your own pair of models

```bash
pip install weight-diff
wdiff modelA.safetensors modelB.safetensors --deep --cross-domain --lens --report diff_report.html
```

**290/290 automated tests** (`pytest`, `ruff` clean) cover the readers, RoPE parity, full-Frobenius spectral metrics, Rademacher sign-flip RMT, cross-domain diagnostics, logit lens, and HTML report generation in `v0.4.4`. Contributions and issues welcome on [GitHub](https://github.com/Aayushbankar/wdiff).

---

*Cross-references: [12-Page Paper (PDF)](/papers/WeightDiff_v0.4.4_Paper.pdf) · [Conference Slides (PDF)](/papers/WeightDiff_v0.4.4_Conference_Slides.pdf) · [Interactive Lab](/#wdiff-lab) · [PyPI: weight-diff](https://pypi.org/project/weight-diff/) · [GitHub: wdiff](https://github.com/Aayushbankar/wdiff) · [Systems spec sheet](/systems/wdiff)*
