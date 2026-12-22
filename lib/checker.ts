// GroundProof verdict engine. Deterministic, no model in the decision path:
// the verdict is decided by retrieval against the checked corpus only.
import corpus from "@/data/sources.json";

export type Verdict = "SUPPORTED" | "REFUTED" | "NOT_ENOUGH";

export interface CheckResult {
  verdict: Verdict;
  reason: string;            // stated reason, shown verbatim on abstain
  confidence: number;        // 0..1
  sources: { id: string; title: string; url: string; matchedFact: string }[];
  handoff?: string;          // human route on abstain
}

const STOP = new Set(["is","are","the","a","an","of","for","to","in","on","and","or","what","how","does","do","much","many","per","year","years","month","months","gives","pays","offer","offers","get","gets","provide","provides"]);

function tokenize(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z0-9₹% ]/g, " ").split(/\s+/).filter(w => w && !STOP.has(w));
}

function numbers(s: string): string[] {
  // normalised numeric tokens: 70,000 -> 70000; 80,000 -> 80000; also ₹ and %
  return (s.replace(/[₹,]/g, "").toLowerCase().match(/\d+(?:\.\d+)?%?/g)) ?? [];
}

function entityTokens(toks: string[]): string[] {
  // tokens that are not numeric: the "about what" part of the claim
  return toks.filter(t => !/^\d+(\.\d+)?%?$/.test(t.replace(/[₹,]/g, "")));
}

export function check(claim: string): CheckResult {
  const text = String(claim ?? "").slice(0, 600);
  const toks = tokenize(text);
  const nums = numbers(text);
  if (!toks.length) {
    return { verdict: "NOT_ENOUGH", reason: "No checkable content in the input.", confidence: 0, sources: [], handoff: "Rephrase as a factual claim." };
  }

  type Hit = { id: string; title: string; url: string; fact: string; overlap: number; numAgree: boolean; numConflict: boolean };
  const hits: Hit[] = [];
  const ents = entityTokens(toks);
  for (const src of corpus.corpus) {
    for (const fact of src.facts) {
      const ft = tokenize(fact);
      const fEnts = entityTokens(ft);
      const overlap = ents.length ? ents.filter(t => fEnts.includes(t)).length / ents.length : 0;
      if (overlap <= 0.15) continue;
      const fNums = numbers(fact);
      const numAgree = nums.length > 0 && fNums.length > 0 && nums.some(n => fNums.includes(n));
      const numConflict = nums.length > 0 && fNums.length > 0 && !nums.some(n => fNums.includes(n));
      hits.push({ id: src.id, title: src.title, url: src.url, fact, overlap, numAgree, numConflict });
    }
  }
  hits.sort((a, b) => b.overlap - a.overlap);

  const top = hits[0];
  const topSources = hits.slice(0, 3).map(h => ({ id: h.id, title: h.title, url: h.url, matchedFact: h.fact }));

  // Contradiction: strong entity match with the source, but every numeric in the
  // claim conflicts with every numeric in the matched fact.
  if (top && top.overlap >= 0.6 && top.numConflict && !top.numAgree && nums.length > 0) {
    return {
      verdict: "REFUTED",
      reason: `The checked source covering this topic states different figures: "${top.fact}" Source: ${top.title}. The claim does not match the checked record.`,
      confidence: Math.min(0.9, 0.6 + top.overlap * 0.3),
      sources: topSources,
    };
  }

  if (top && top.overlap >= 0.6) {
    return {
      verdict: "SUPPORTED",
      reason: `Matches checked source: ${top.title}.`,
      confidence: Math.min(0.95, 0.6 + top.overlap * 0.35),
      sources: topSources,
    };
  }

  if (top && top.overlap >= 0.35) {
    return {
      verdict: "NOT_ENOUGH",
      reason: `Checked sources only partially cover this (${Math.round(top.overlap * 100)}% of topic terms matched). Partial match shown, no verdict issued.`,
      confidence: top.overlap,
      sources: topSources,
      handoff: "Verify on the source page yourself, or ask the issuing department.",
    };
  }

  return {
    verdict: "NOT_ENOUGH",
    reason: "No checked source in the GroundProof corpus covers this claim. We do not guess.",
    confidence: 0,
    sources: [],
    handoff: "Try the official portal for this domain, or submit the source for checking.",
  };
}
