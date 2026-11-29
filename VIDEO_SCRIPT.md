# Demo video script (~2 minutes, one take)

Record with Win+G (Game Bar) or any screen recorder. Open these tabs BEFORE recording:
1. Flagsmith dashboard → Experimentation → your experiment (results visible)
2. http://localhost:8000 (the app, running with the env key)

## Beats

**[0:00–0:20] Problem.**
"Every team building RAG argues about the same thing: should retrieval be keyword search,
vector search, or some hybrid? Bad retrieval is what makes AI answers hallucinate — Air Canada
lost a tribunal case over it, Deloitte had to refund a government report over fake citations.
Nobody A/B tests their retrieval pipeline. So we built the tool that does."

**[0:20–0:50] The app.**
Show localhost:8000. Type a question (use: "will the same user always see the same variant") and
press Search. Point at the "served by: <variant>" badge: "One multivariate Flagsmith flag picks
the retrieval architecture for every query. This user got keyword search — BM25."

**[0:50–1:20] The benchmark.**
Click "Run benchmark". Table appears: keyword ~78%, hybrid ~86%, contextual ~88%.
"120 labeled questions over 40 chunks of Flagsmith's own documentation — each pipeline must rank
the correct chunk FIRST. Offline, contextual looks best. But this is calibration, not proof."

**[1:20–1:50] The live experiment.**
Show the runner (or the Send-traffic button): "Every query run is a real Flagsmith identity.
getExperimentFlag records the exposure, the pipeline runs, and gold_rank1 reports whether the
gold chunk ranked first — Occurrence metric, direction increase. 450 identities later…"
Switch to the Flagsmith dashboard tab, hit Refresh results: show enrolled users, conversions,
lift, credible intervals, chance to beat control per variant.

**[1:50–2:10] Ship the winner.**
"Flagsmith's Bayesian engine gives the win probability — and we roll the winner out to 100% with
the same flag. No redeploy. That's a real experiment: the answer wasn't known before the run."

## Before recording
- Run the full 450-identity run so the dashboard shows real results with high win probability.
- Have the README open in another tab for the last shot.
