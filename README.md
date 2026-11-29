# FlagRAG — a real A/B/C test of retrieval architectures, run through Flagsmith

**Which search pipeline actually retrieves the right answer?** Teams argue about keyword vs vector
search on every RAG project. This project settles it with data: one multivariate Flagsmith flag
routes every query to one of three retrieval architectures, and a real experiment measures which
one ranks the correct documentation chunk first most often.

Built for **Track 01 — "Test Something Real"** of Toggle Wars (WeMakeDevs × Flagsmith).

## The experiment

| | |
|---|---|
| **Hypothesis** | Hybrid retrieval (BM25 + embedding fusion) and contextual hybrid both rank the correct documentation chunk first more often than plain BM25 keyword search. |
| **Flag** | `retrieval_pipeline` — one multivariate flag, 3 variants, ~34/33/33 split. |
| **Control** | `keyword` — classic Okapi BM25 over the chunk texts. |
| **Variant B** | `hybrid` — BM25 fused with dense embeddings (MiniLM, local ONNX) via reciprocal rank fusion. |
| **Variant C** | `contextual` — the hybrid pipeline run over *contextual chunk headers*: every chunk is prefixed with its document title + section before indexing, so both the lexical and semantic indexes can use document context. |
| **Metric** | `gold_rank1` — **Occurrence**, direction increase. Fires once per query run: did the pipeline rank the labeled gold chunk **first**? |
| **Unit** | One Flagsmith identity per query run — `getExperimentFlag` records the exposure, the pipeline runs, and `trackEvent('gold_rank1', { value })` reports the outcome under the same identifier. |

### Why this is a *real* experiment

The outcome of every query run is **measured, not simulated**: each of the 120 questions in
`src/queries.json` is labeled with the one documentation chunk that actually answers it
(`gold`), and an arm "wins" a run only if it genuinely ranked that chunk first. Which
architecture wins on this corpus was **unknown before the run** — the offline calibration below
put the arms ~10 points apart, and the gap between the two treatments is small enough that only
live traffic could decide it.

### Metric calibration (done offline, before the live run)

A gold-in-top-5 metric saturated all three arms (96.7%–99.2%), which would have made the live
experiment undecidable. We therefore calibrated the metric offline against the labeled set and
chose the strictest non-saturated cutoff, **gold@1**, as the experiment metric:

| Pipeline | gold@1 (offline, 120 queries) |
|---|---|
| keyword | 78.3% |
| hybrid | 85.8% |
| contextual | 87.5% |

The live experiment then measured the same quantity through real Flagsmith traffic and events.

## The app

A documentation search engine over 40 chunks of Flagsmith's own public documentation
(experimentation, SDKs, APIs, limits), with:

- **Ask the docs** — every search request is a real experiment identity: Flagsmith picks the
  variant, that pipeline answers, and the UI shows which architecture served the result.
- **Ground-truth benchmark** — runs all three pipelines over the 120 labeled questions in-page.
- **Send live traffic** — pushes N simulated query runs through Flagsmith as real identified
  users, each recording an exposure and a `gold_rank1` event.
- **Offline mode** — with no env key, the app falls back to deterministic hash bucketing so
  everything is testable without Flagsmith.

## How Flagsmith is used

- The multivariate flag `retrieval_pipeline` **is** the router: `getExperimentFlag` evaluates it
  per identity and records the exposure; a plain flags fetch would not enrol the identity.
- The Occurrence metric `gold_rank1` (event `gold_rank1`, direction increase) is the primary
  metric the experiment is judged on.
- Traffic allocation is Flagsmith's deterministic identity bucketing — nothing in the app chooses
  which user sees which arm.
- The Bayesian engine computes lift / 95% credible interval / chance to beat control per variant;
  the winner is then rolled out to 100% with the same flag, no redeploy.

## Run it

```bash
npm install
npm run bench 5     # offline calibration (all arms × 120 labeled queries)
npm run dryrun      # full loop with offline bucketing, no Flagsmith needed

# live:
#   1. create the flag/metric/experiment in the Flagsmith dashboard (see SETUP.md)
#   2. export FLAGSMITH_ENV_KEY=<dev env key>
npm start           # web UI on :8000 — ask questions, send live traffic
npm run runner -- --n=450   # the full experiment run (~150 identities per arm)
```

## Results

**Live experiment — 450 identities, run through Flagsmith on Nov 29, 2026** (each identity = one
query run: exposure recorded via `getExperimentFlag`, outcome reported via `gold_rank1`):

| Arm | Runs | Wins | gold@1 |
|---|---|---|---|
| keyword (control) | 173 | 134 | 77.5% |
| hybrid | 152 | 132 | 86.8% |
| contextual | 125 | 112 | 89.6% |

The live ordering and magnitudes match the offline calibration closely
(keyword 78.3% / hybrid 85.8% / contextual 87.5%): both treatments beat plain BM25 by
~9–12 percentage points, with contextual hybrid the strongest. Flagsmith's Bayesian engine
computed lift, 95% credible intervals and chance-to-beat-control per variant from these same
events — see the demo video for the dashboard.

Note on the split: arms received 173/152/125 runs rather than exactly equal counts — that's the
natural variance of Flagsmith's deterministic identity hash bucketing, not a design change
(weights were 34/33/33 throughout the run).

## Sources for the problem

- Bad retrieval is the root cause of grounded-answer failures in RAG systems — e.g. Moffatt v.
  Air Canada (2024 BCCRT 149, the airline held responsible for wrong chatbot information) and
  Deloitte's partial refund over an A$440,000 Australian government report containing
  non-existent citations (The Guardian, Oct 2025).
- Anthropic, "Contextual Retrieval" (2024): prepending document context to chunks materially
  reduces retrieval failures — the mechanism Variant C tests.

## Stack

Node.js (no framework), `@flagsmith/nodejs` 9.5, `@huggingface/transformers` (MiniLM-L6-v2,
quantized, fully local), vanilla HTML/CSS.
