# FlagRAG — a real A/B/C test of retrieval architectures, run through Flagsmith

**Which search pipeline actually retrieves the right answer?** Teams argue about keyword vs vector
search on every RAG project. This project settles it with data: one multivariate Flagsmith flag
routes every query to one of three retrieval architectures, and a real experiment measures which
one ranks the correct documentation chunk first most often.

Built for **Track 01 — "Test Something Real"** of Toggle Wars (WeMakeDevs × Flagsmith).

**Live demo:** <https://flagrag.onrender.com> — hosted on Render's free tier (a GitHub Actions
pinger keeps it awake). The very first request after a long idle can take ~50s to spin up;
every search after that is served in under a second, each one routed by the Flagsmith flag to
the winning `contextual` pipeline.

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

**Live experiment — 450 identities through Flagsmith on Nov 29, 2026** (each identity = one query
run: exposure recorded via `getExperimentFlag`, success reported via the `gold_rank1` event):

| Arm | Runs | Hits | Occurrence rate |
|---|---|---|---|
| keyword (control) | 146 | 113 | **77.4%** |
| hybrid | 151 | 132 | **87.4%** |
| contextual | 153 | 135 | **88.2%** |

Both treatments beat plain BM25 keyword search by ~10–11 percentage points, with contextual
hybrid the strongest — consistent with the offline calibration (78.3% / 85.8% / 87.5%) and with
per-run client-side measurements across two independent full runs (all within ±1.2pp).

**Flagsmith's Bayesian verdict on those events:**

| Variant | Exposures | Occ. rate | Lift vs control | 95% credible interval | Win probability |
|---|---|---|---|---|---|
| keyword (control) | 146 | 77.4% | Baseline | Baseline | <1% |
| hybrid | 151 | 87.4% | **+12.9%** | [0.9%, 25.0%] | **98%** |
| contextual | 153 | 88.2% | **+14.0%** | [2.0%, 26.0%] | **99%** |

> **99% Winner Probability Confirmed — contextual is outperforming Control by +14.0% with 99%
> probability of being the best variant. Consider rolling out contextual to all users.**
> — Flagsmith's recommendation banner at 450 enrolled users

**Winner shipped:** the flag's default value was flipped from `keyword` to `contextual` — every
user now gets the winning retrieval architecture, with no redeploy.

![Flagsmith experiment results — winner banner](docs/experiment-winner.png)

![Flagsmith analysis — win probabilities](docs/experiment-analysis.png)

**Methodology note — Occurrence-semantics correction.** The first full run sent a `gold_rank1`
event on every query (value 1 on hits, 0 on misses). That is incorrect for an Occurrence metric:
the event's presence marks the conversion regardless of its value, so every arm read ~100% and
no signal was possible. We corrected the runner to fire `gold_rank1` only on success (an exposed
identity that never converts contributes a 0, which is exactly Occurrence semantics), ended that
experiment, and re-ran it fresh with new identities. Client-side hit rates were consistent
across both runs, so the correction changed attribution, not the underlying pipelines.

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
