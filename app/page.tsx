"use client";
import { useState } from "react";

type CheckResult = {
  verdict: "SUPPORTED" | "REFUTED" | "NOT_ENOUGH";
  reason: string;
  confidence: number;
  sources: { id: string; title: string; url: string; matchedFact: string }[];
  handoff?: string;
};

const VERDICT_STYLE: Record<CheckResult["verdict"], { bg: string; label: string; note: string }> = {
  SUPPORTED: { bg: "#1a7f37", label: "SUPPORTED", note: "Checked sources back this claim." },
  REFUTED: { bg: "#b62324", label: "REFUTED", note: "A checked source contradicts this claim." },
  NOT_ENOUGH: { bg: "#9e6a03", label: "NOT ENOUGH — ABSTAIN", note: "The checked sources don't settle this. No verdict issued." },
};

export default function Page() {
  const [claim, setClaim] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(c?: string) {
    const text = c ?? claim;
    if (!text.trim()) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claim: text }),
      });
      setResult(await res.json());
    } catch {
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px 80px" }}>
      <p style={{ fontSize: 13, letterSpacing: 2, color: "#7d8590", marginBottom: 8 }}>GROUNDPROOF</p>
      <h1 style={{ fontSize: 34, lineHeight: 1.15, marginBottom: 12 }}>
        The claims checker that refuses to guess.
      </h1>
      <p style={{ color: "#8b949e", marginBottom: 28, lineHeight: 1.6 }}>
        Answers only from checked sources, every verdict carries its source link, and when the
        sources don't cover the claim it abstains and hands you a human route. Never a confident guess.
      </p>

      <form onSubmit={(e) => { e.preventDefault(); run(); }} style={{ display: "flex", gap: 8 }}>
        <input
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          placeholder="Paste a claim or question, e.g. PMRF pays Rs 70,000 per month"
          style={{ flex: 1, padding: "12px 14px", borderRadius: 8, border: "1px solid #30363d", background: "#161b22", color: "#e6edf3", fontSize: 15 }}
        />
        <button
          type="submit"
          disabled={busy}
          style={{ padding: "12px 20px", borderRadius: 8, border: "none", background: busy ? "#30363d" : "#1a7f37", color: "#fff", fontWeight: 600, fontSize: 15, cursor: busy ? "wait" : "pointer" }}
        >
          {busy ? "Checking…" : "Check"}
        </button>
      </form>

      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        {["PMRF pays Rs 70,000 per month for the first two years", "PMRF pays Rs 80,000 per month", "What is the fee for JEE Advanced 2027?"].map(s => (
          <button key={s} onClick={() => { setClaim(s); run(s); }} style={{ padding: "6px 10px", borderRadius: 999, border: "1px solid #30363d", background: "transparent", color: "#8b949e", fontSize: 12, cursor: "pointer" }}>
            {s}
          </button>
        ))}
      </div>

      {result && (
        <section style={{ marginTop: 28, border: "1px solid #30363d", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ background: VERDICT_STYLE[result.verdict].bg, padding: "14px 18px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 18 }}>{VERDICT_STYLE[result.verdict].label}</strong>
            <span style={{ fontSize: 13, opacity: 0.9 }}>confidence {Math.round(result.confidence * 100)}%</span>
          </div>
          <div style={{ padding: "18px" }}>
            <p style={{ color: "#8b949e", fontSize: 13, marginBottom: 6 }}>{VERDICT_STYLE[result.verdict].note}</p>
            <p style={{ lineHeight: 1.6, marginBottom: result.handoff ? 12 : 0 }}>{result.reason}</p>
            {result.handoff && (
              <p style={{ background: "#161b22", border: "1px solid #30363d", borderRadius: 8, padding: "10px 14px", fontSize: 14, color: "#d2a8ff" }}>
                Human route: {result.handoff}
              </p>
            )}
            {result.sources.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <p style={{ fontSize: 12, letterSpacing: 1.5, color: "#7d8590", marginBottom: 8 }}>SOURCE TRAIL</p>
                {result.sources.map((s, i) => (
                  <a key={i} href={s.url} target="_blank" rel="noreferrer" style={{ display: "block", padding: "10px 12px", border: "1px solid #21262d", borderRadius: 8, marginBottom: 8, textDecoration: "none" }}>
                    <span style={{ color: "#58a6ff", fontWeight: 600, fontSize: 14 }}>{s.title}</span>
                    <span style={{ display: "block", color: "#8b949e", fontSize: 13, marginTop: 2 }}>“{s.matchedFact}”</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <footer style={{ marginTop: 48, color: "#484f58", fontSize: 12, lineHeight: 1.6 }}>
        Built for Future AGI Hacks · Deterministic retrieval decides the verdict; no model sits in the decision path.
        Corpus is bounded: unknowns abstain, they never get filled in.
      </footer>
    </main>
  );
}
