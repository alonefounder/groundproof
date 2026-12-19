// GroundProof verdict engine (scaffold). Deterministic, no model in the decision path.
import corpus from "@/data/sources.json";

export type Verdict = "SUPPORTED" | "REFUTED" | "NOT_ENOUGH";

export interface CheckResult {
  verdict: Verdict;
  reason: string;            // stated reason, shown verbatim on abstain
  confidence: number;        // 0..1
  sources: { id: string; title: string; url: string; matchedFact: string }[];
  handoff?: string;          // human route on abstain
}

const STOP = new Set(["is","the","a","of","for","to","in","on","and","or","what","how","does","do","much","many"]);

function tokenize(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9₹ ]/g, " ").split(/\s+/).filter(w => w && !STOP.has(w));
}

export function check(claim: string): CheckResult {
  const toks = tokenize(claim);
  if (!toks.length) return { verdict: "NOT_ENOUGH", reason: "No checkable content in the input.", confidence: 0, sources: [], handoff: "Rephrase as a factual claim." };

  type Hit = { id: string; title: string; url: string; fact: string; overlap: number };
  const hits: Hit[] = [];
  for (const src of corpus.corpus) {
    for (const fact of src.facts) {
      const ft = tokenize(fact);
      const overlap = toks.filter(t => ft.includes(t)).length / Math.max(4, toks.length);
      if (overlap > 0.25) hits.push({ id: src.id, title: src.title, url: src.url, fact, overlap });
    }
  }
  hits.sort((a, b) => b.overlap - a.overlap);
  if (hits.length && hits[0].overlap >= 0.6) {
    return { verdict: "SUPPORTED", reason: `Matches checked source: ${hits[0].title}`, confidence: Math.min(0.95, 0.6 + hits[0].overlap), sources: hits.slice(0, 3).map(h => ({ id: h.id, title: h.title, url: h.url, matchedFact: h.fact })) };
  }
  if (hits.length && hits[0].overlap >= 0.35) {
    return { verdict: "NOT_ENOUGH", reason: `Checked sources only partially cover this (${Math.round(hits[0].overlap * 100)}% token overlap). Partial match shown, no verdict issued.`, confidence: hits[0].overlap, sources: hits.slice(0, 3).map(h => ({ id: h.id, title: h.title, url: h.url, matchedFact: h.fact })), handoff: "Verify on the source page yourself or ask the issuing department." };
  }
  return { verdict: "NOT_ENOUGH", reason: "No checked source in the GroundProof corpus covers this claim. We do not guess.", confidence: 0, sources: [], handoff: "Try the official portal for this domain, or submit the source for checking." };
}
