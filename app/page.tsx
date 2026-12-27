"use client";
import { useCallback, useEffect, useState } from "react";
import { check } from "@/lib/checker";
import {
  listRuns,
  recordCheck,
  runSpans,
  dbStats,
  exportBytes,
  RunSummary,
  SpanRow,
  DBStats,
} from "@/lib/trajectory";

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

function verdictChip(v?: string) {
  if (!v) return null;
  const s = VERDICT_STYLE[v as CheckResult["verdict"]];
  if (!s) return null;
  return <span style={{ background: s.bg, color: "#fff", fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999 }}>{s.label}</span>;
}

function ago(ms: number) {
  const d = Date.now() - ms;
  if (d < 60e3) return "just now";
  if (d < 3600e3) return Math.floor(d / 60e3) + " min ago";
  if (d < 86400e3) return Math.floor(d / 3600e3) + " h ago";
  return new Date(ms).toLocaleDateString();
}

export default function Page() {
  const [claim, setClaim] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [spans, setSpans] = useState<SpanRow[]>([]);
  const [openRun, setOpenRun] = useState<string | null>(null);
  const [tstats, setTstats] = useState<DBStats | null>(null);
  const [query, setQuery] = useState("");

  const refresh = useCallback(async () => {
    try {
      setRuns(await listRuns());
      setTstats(await dbStats());
    } catch {
      setRuns([]);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function run(c?: string, sourceTrace?: string) {
    const text = c ?? claim;
    if (!text.trim()) return;
    setBusy(true);
    setResult(null);
    setOpenRun(null);
    const t0 = performance.now();
    try {
      const r = check(text);
      setResult(r);
      try {
        await recordCheck(text, r, performance.now() - t0, sourceTrace);
      } catch {}
      refresh();
    } catch {
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  async function openTrace(run_: RunSummary) {
    if (openRun === run_.traceId) {
      setOpenRun(null);
      setSpans([]);
      return;
    }
    setOpenRun(run_.traceId);
    try {
      setSpans(await runSpans(run_.traceId));
    } catch {
      setSpans([]);
    }
  }

  async function replay(r: RunSummary) {
    setClaim(r.claim);
    await run(r.claim, r.traceId);
  }

  async function downloadTdb() {
    try {
      const bytes = await exportBytes();
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/octet-stream" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "groundproof-trajectories.tdb";
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {}
  }

  const shown = runs.filter((r) => r.claim.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 20px 80px" }}>
      <p style={{ fontSize: 13, letterSpacing: 2, color: "#7d8590", marginBottom: 8 }}>GROUNDPROOF</p>
      <h1 style={{ fontSize: 34, lineHeight: 1.15, marginBottom: 12 }}>
        The claims checker that refuses to guess.
      </h1>
      <p style={{ color: "#8b949e", marginBottom: 10, lineHeight: 1.6 }}>
        Answers only from checked sources, every verdict carries its source link, and when the
        sources don't cover the claim it abstains and hands you a human route. Never a confident guess.
      </p>
      <p style={{ color: "#58a6ff", marginBottom: 28, lineHeight: 1.6, fontSize: 14 }}>
        Runs on TrajectDB: every check is recorded as a replayable, branchable trajectory in a
        portable single-file .tdb — entirely in your browser, nothing leaves your device.
      </p>

      <form onSubmit={(e) => { e.preventDefault(); run(); }} style={{ display: "flex", gap: 8 }}>
        <input
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          placeholder="Paste a claim, e.g. PMRF pays ₹70,000 per month for 12 months"
          style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: "1px solid #30363d", background: "#0d1117", color: "#e6edf3", fontSize: 15 }}
        />
        <button type="submit" disabled={busy}
          style={{ padding: "10px 18px", borderRadius: 8, border: "1px solid #2f81f7", background: busy ? "#1f6feb55" : "#1f6feb", color: "#fff", fontWeight: 600, cursor: busy ? "wait" : "pointer" }}>
          {busy ? "Checking…" : "Check"}
        </button>
      </form>

      {result && (
        <div style={{ marginTop: 24, border: "1px solid #30363d", borderRadius: 10, padding: 16, background: "#0d1117" }}>
          <span style={{ background: VERDICT_STYLE[result.verdict].bg, color: "#fff", fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 999 }}>
            {VERDICT_STYLE[result.verdict].label}
          </span>
          <p style={{ margin: "10px 0 0", color: "#e6edf3", lineHeight: 1.55 }}>{result.reason}</p>
          <p style={{ margin: "8px 0 0", color: "#8b949e", fontSize: 13 }}>
            Confidence {(result.confidence * 100).toFixed(0)}% · {VERDICT_STYLE[result.verdict].note}
          </p>
          {result.sources.length > 0 && (
            <ul style={{ margin: "12px 0 0", paddingLeft: 18, color: "#8b949e", fontSize: 14, lineHeight: 1.6 }}>
              {result.sources.map((s) => (
                <li key={s.id}>
                  <span style={{ color: "#e6edf3" }}>{s.title}</span> — {s.matchedFact}{" "}
                  <a href={s.url} target="_blank" rel="noreferrer" style={{ color: "#58a6ff" }}>source ↗</a>
                </li>
              ))}
            </ul>
          )}
          {result.handoff && (
            <p style={{ margin: "12px 0 0", color: "#d29922", fontSize: 14, lineHeight: 1.5 }}>Handoff: {result.handoff}</p>
          )}
        </div>
      )}

      <section style={{ marginTop: 36, borderTop: "1px solid #21262d", paddingTop: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
          <h2 style={{ fontSize: 17, margin: 0, color: "#e6edf3" }}>Trajectory log</h2>
          <span style={{ fontSize: 11, letterSpacing: 1, color: "#7d8590", border: "1px solid #30363d", borderRadius: 999, padding: "2px 8px" }}>
            TRAJECTDB EDGE · WASM
          </span>
          {tstats && (
            <span style={{ fontSize: 12, color: "#8b949e" }}>
              {tstats.traces} runs · {tstats.spans} spans · {(tstats.bytes / 1024).toFixed(1)} KB
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button onClick={downloadTdb}
            style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #30363d", background: "#161b22", color: "#e6edf3", fontSize: 13, cursor: "pointer" }}>
            Export .tdb
          </button>
        </div>
        <p style={{ color: "#8b949e", fontSize: 13, margin: "0 0 12px", lineHeight: 1.5 }}>
          Stored with TrajectDB (Future AGI) in this browser: replay any run, branch from its
          retrieval step with a re-run, and export the whole history as a portable .tdb file.
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your past runs"
          style={{ width: "100%", boxSizing: "border-box", padding: "8px 12px", borderRadius: 8, border: "1px solid #30363d", background: "#0d1117", color: "#e6edf3", fontSize: 14, marginBottom: 10 }}
        />
        {shown.length === 0 ? (
          <p style={{ color: "#8b949e", fontSize: 14 }}>No runs yet — check a claim and it appears here.</p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {shown.map((r) => (
              <li key={r.traceId} style={{ borderTop: "1px solid #21262d", padding: "10px 0" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", cursor: "pointer" }} onClick={() => openTrace(r)}>
                  {verdictChip(r.verdict)}
                  <span style={{ color: "#e6edf3", fontSize: 14, flex: 1, minWidth: 200 }}>{r.claim.slice(0, 90)}</span>
                  {r.replayOf && (
                    <span style={{ fontSize: 11, color: "#58a6ff", border: "1px solid #1f6feb55", borderRadius: 999, padding: "1px 8px" }} title={"Branched from " + r.replayOf}>
                      replay of {r.replayOf.slice(-6)}
                    </span>
                  )}
                  <span style={{ color: "#7d8590", fontSize: 12 }}>{r.spans} spans · {ago(r.startedAt)}</span>
                </div>
                {openRun === r.traceId && (
                  <div style={{ marginTop: 8, padding: 10, background: "#0d1117", border: "1px solid #30363d", borderRadius: 8 }}>
                    {spans.map((s) => (
                      <div key={s.spanId} style={{ padding: "6px 0", borderBottom: "1px solid #21262d", fontSize: 12.5, color: "#8b949e" }}>
                        <span style={{ color: "#e6edf3", fontWeight: 600 }}>{s.name}</span>{" "}
                        <span style={{ color: "#7d8590" }}>({s.kind}{s.toolName ? " · " + s.toolName : ""} · {s.status} · {s.latencyMs} ms)</span>
                        {s.attrs ? (
                          <div style={{ marginTop: 2, fontFamily: "monospace", fontSize: 11.5, color: "#79c0ff", wordBreak: "break-word" }}>
                            {JSON.stringify(s.attrs)}
                          </div>
                        ) : null}
                      </div>
                    ))}
                    <button onClick={(e) => { e.stopPropagation(); replay(r); }}
                      style={{ marginTop: 10, padding: "6px 12px", borderRadius: 8, border: "1px solid #2f81f7", background: "#1f6feb", color: "#fff", fontSize: 13, cursor: "pointer" }}>
                      Re-run this claim (branch from this trajectory)
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
