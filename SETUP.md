# Flagsmith setup — FlagRAG (do this once, ~5 minutes)

Everything below happens in the Flagsmith dashboard on the **Development** environment.
Run the app with `FLAGSMITH_ENV_KEY=<dev key> npm start`.

## 1. Create the multivariate flag (the experiment's arms)

Project → **Features** → **Create feature**:

- **Name:** `retrieval_pipeline`
- **Initial value (default):** `keyword`  ← this default value is the **control arm**
- Leave it **enabled**.

Then on the feature's detail page → **Multivariate** → add two variations:

| Variation value | Weight |
|---|---|
| `hybrid` | 33% |
| `contextual` | 33% |

The control (`keyword`) automatically receives the remaining ~34%.
Use "Split evenly" if you prefer — the labels must be exactly `keyword`, `hybrid`, `contextual`
(exposures are attributed by label).

## 2. Start the experiment

Project → **Experimentation** → **Create experiment**:

- **Feature:** `retrieval_pipeline`
- **Hypothesis:** "Hybrid retrieval (BM25 + embedding fusion) and contextual hybrid both rank the
  correct documentation chunk first more often than plain BM25 keyword search."
- **Primary metric:** create it here →
  - **Name:** `Gold chunk ranked first`
  - **Event:** `gold_rank1`
  - **Type:** Occurrence
  - **Direction:** increase
- **Rollout:** 100%
- **Start the experiment** ← must be running before sending traffic

## 3. Verify

- Copy the **Development environment key** (`env-…`), export it, and run `npm run runner -- --n=3`.
- Dashboard → Experimentation → the experiment → **Refresh results** (at most once per 5 min):
  you should see 3 identities enrolled across the variants and up to 3 `gold_rank1` conversions.
- Once verified: `npm run runner -- --n=450` for the full run (~150 identities per arm),
  or use the web UI's "Send live traffic" button.
