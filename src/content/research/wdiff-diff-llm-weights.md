---
title: "How to Diff Two LLM Checkpoints (safetensors vs GGUF) Without a GPU"
description: "A practical guide to comparing a base model against a fine-tune, abliterated, merged, or quantized checkpoint at the weight level — exact drift, spectral signal vs SGD noise, and logit-lens concept decoding with wdiff (PyPI: weight-diff), no GPU and no forward passes required."
publishDate: 2026-12-12
updatedDate: 2026-12-12
category: "LLM Tooling"
tags: ["LLM", "safetensors", "GGUF", "model diffing", "LoRA", "model merging", "interpretability", "wdiff", "weight-diff"]
featured: true
---

> **TL;DR:** Benchmarks (MMLU, GSM8K) tell you a fine-tune’s score changed; they don’t tell you *what mechanically changed inside the matrices*. If you have two checkpoints — base vs fine-tune, FP16 safetensors vs Q4 GGUF, or a base model plus a LoRA adapter — you can diff the raw weights on CPU: install `weight-diff` from PyPI (`pip install weight-diff`), run `wdiff modelA.safetensors modelB.gguf --deep --lens`, and read per-layer drift, whether the update is a surgical rank-1 edit or broad retraining, and which concepts the edit promoted or suppressed. No GPU, no inference.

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

- `--deep` enables spectral analysis: randomized SVD of each delta, with signal rank decided against the Marcenko–Pastur noise edge (finite-N Tracy–Widom corrections, per-value p-values with FDR control). That separation is the core trick — it distinguishes a real structural update from stochastic training noise that happens to have large norm.
- `--lens` projects the top singular vector of each down-projection delta through the unembedding matrix. If a “remove refusal” edit worked by suppressing one direction, the suppressed tokens it surfaces are exactly the refusal vocabulary (`prohibited`, `unfortunately`, `impossible`, …). Zero forward passes; CPU only.

Each layer is auto-classified — `Surgical Rank-1 Ablation`, `Low-Rank Adapter (LoRA/DPO)`, `Sparse Update`, `Full-Rank Continual Learning`, `Stochastic SGD Noise`, `Small-SV Signal`, or `Unmodified` — so a quick scan of badges usually answers “was this really retrained, or just edited?”.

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

- Both checkpoints must share architecture/tensor naming after canonicalisation; genuinely different architectures need alignment/merging tools first.
- “Signal vs noise” is a statistical decision (Marcenko–Pastur + Tracy–Widom) — borderline layers deserve a look at the p-values, not just the badge.
- Weight diffing explains *what changed mechanically*, not behaviour. Pair it with evals (and the logit-lens concepts) before concluding a model is safe/unsafe — a rank-1 badge plus suppressed refusal tokens is evidence, not proof.

## Try it on your own pair of models

```bash
pip install weight-diff
wdiff modelA.safetensors modelB.safetensors --deep --lens --report diff_report.html
```

235 automated tests cover the readers, metrics, spectral/RMT analysis, logit lens, and report generation in the repository. Contributions and issues welcome on [GitHub](https://github.com/Aayushbankar/wdiff).

---

*Cross-references: [PyPI: weight-diff](https://pypi.org/project/weight-diff/) · [GitHub: wdiff](https://github.com/Aayushbankar/wdiff) · [Systems spec sheet](/systems/wdiff) · [AI-Augmented Systems Engineering](/research/ai-augmented-systems-engineering)*
