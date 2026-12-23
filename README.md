# GroundProof — the claims checker that refuses to guess

**Tagline (problem-first):** Students, patients and journalists get burned by AI answers that sound sure and aren't. GroundProof answers ONLY from checked sources: every claim carries its source link, and when the sources don't cover the question it says so and hands you to a human — never a confident guess.

For **Future AGI Hacks** (register by Dec 31, submit by Jan 7, 2027). Track: agent reliability / hallucination resistance.


## Setup (run it yourself)

```bash
npm install
npm run dev        # http://localhost:3000
# production:
npm run build && npm start
```

Requires Node 18+. No API keys, no accounts: the verdict engine is deterministic and the corpus ships in the repo (data/sources.json). Check a claim via the UI or POST /api/check with {"claim": "..."}.

## Eval
Held-out claims live in eval/claims.json (SUPPORTED / REFUTED / NOT_ENOUGH cases, including contradicted figures and off-corpus questions). Current run: 9/9 as designed.

## Named user
UPSC/competitive-exam aspirants checking facts they're about to write in an exam answer — one wrong "fact" can cost a year. (Secondary: journalists and students citing sources.)

## What it does
1. Paste a claim or question ("How many months does PMRF pay ₹70,000?").
2. GroundProof retrieves ONLY from its checked corpus (govt pages, verified PDFs) — never open-web generation.
3. Verdict panel: **SUPPORTED** (with the exact source paragraph + link), **REFUTED** (source that contradicts), **NOT ENOUGH** (abstain) — abstains state the reason and offer a human handoff (official portal link, RTI/ grievance route).
4. Every claim gets a confidence score and the source trail; nothing leaves the panel without a link.

## Why abstain-first wins (playbook lesson 3)
Deterministic retrieval decides the verdict; the model only writes the one-paragraph explanation of WHY the verdict is what it is. Data verified with source links; unknowns shown as abstain, never filled in.

## Where it stops (honest limits)
- Corpus is bounded: questions outside checked sources get abstain, not a guess. No open-web claims.
- No payment, no login walls: demo mode (?demo=1) for judges.
- Language: English first; Marathi/Kannada explainer is a stretch goal.

## AI disclosure
Model: [chosen at build]; used only to draft explanation text for a verdict the retrieval layer already made. No AI-generated facts. Full disclosure section updated in docs/writeup-draft.md.

## Stack (free tiers only)
Next.js + Vercel free · corpus JSON in repo · Streamlit fallback if Vercel blocks. Sponsor prize mapping set at build kickoff.

## TrajectDB trajectories (new)

GroundProof now runs on **TrajectDB** (Future AGI) — the open-source agent-observability database announced at Future AGI Hacks as its own track.

- Every check is recorded as a replayable, branchable **trajectory**: parse-claim → retrieval → verdict (+ handoff) spans, with sources, confidence and the abstain/handoff captured as span attributes.
- The **Trajectory log** panel lets you replay any past run, branch from it with a re-run (the re-run is linked to its parent), and search your history.
- **Export .tdb**: the whole history downloads as a portable, single-file TrajectDB snapshot.
- Runs fully in your browser via the official `@future-agi/trajectdb-edge` v1.12.0 WASM build (vendored, zero-dependency SDK); the store persists in IndexedDB. Nothing leaves your device.
