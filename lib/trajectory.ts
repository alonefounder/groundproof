// TrajectDB integration. Every GroundProof check is recorded as a replayable,
// branchable trajectory in a portable single-file .tdb database, running fully
// in the browser via the official TrajectDB Edge WASM build
// (@future-agi/trajectdb-edge v1.12.0, Apache-2.0). No server, nothing leaves
// the device.
import type { CheckResult } from "./checker";

type AnyDb = {
  ingestSpan: (span: Record<string, unknown>) => { ok: boolean; span_id?: string; spans: number };
  exportNdjson: () => string;
  exportSnapshot: () => Uint8Array;
  saveToIndexedDb: (dbName?: string, key?: string) => Promise<number>;
  stats: () => Record<string, any>;
};

let dbPromise: Promise<AnyDb> | null = null;

async function loadSdk(): Promise<any> {
  // The zero-dependency ESM SDK ships in /public and is loaded at runtime so it
  // stays out of the JS bundle and the static build.
  const url = "/groundproof/vendor/trajectdb_wasm.mjs";
  const dyn = new Function("u", "return import(u)") as (u: string) => Promise<any>;
  return dyn(url);
}

async function getDb(): Promise<AnyDb> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const mod = await loadSdk();
      const rt = await mod.TrajectEdgeWasm.init("/groundproof/trajectdb.wasm");
      try {
        // Persisted store: survives reloads, held in this browser only.
        return await rt.openFromIndexedDb("groundproof-trajectories", "runs");
      } catch {
        return rt.open();
      }
    })();
  }
  return dbPromise;
}

export interface RunSummary {
  traceId: string;
  claim: string;
  verdict?: string;
  confidence?: number;
  startedAt: number;
  spans: number;
  replayOf?: string;
}

export interface SpanRow {
  spanId: string;
  name: string;
  kind: string;
  toolName?: string;
  status: string;
  timestampMs: number;
  latencyMs: number;
  attrs?: Record<string, unknown>;
}

export interface DBStats {
  traces: number;
  spans: number;
  bytes: number;
}

function parseNdjson(nd: string): Record<string, any>[] {
  return nd
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export async function recordCheck(
  claim: string,
  r: CheckResult,
  durMs: number,
  sourceTrace?: string
): Promise<string | null> {
  try {
    const db = await getDb();
    const traceId = "gp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
    const t = Date.now();
    const s1 = db.ingestSpan({
      trace_id: traceId,
      name: "parse-claim",
      kind: "agent.think",
      status: "ok",
      timestamp_ms: t,
      latency_ms: 0,
      attrs: { claim, tokens: (claim.match(/\S+/g) || []).length },
    });
    const s2 = db.ingestSpan({
      trace_id: traceId,
      parent_span_id: s1.span_id ?? undefined,
      name: "retrieval",
      kind: "tool.call",
      tool_name: "groundproof.retrieval",
      tool_args: claim,
      tool_result:
        (r.sources.length || 0) + " checked source(s)" + (r.sources[0] ? ", top: " + r.sources[0].title : ""),
      status: "ok",
      timestamp_ms: t + 1,
      latency_ms: Math.round(durMs * 0.6),
      attrs: { sources: r.sources.map((s) => s.id), corpus: "data/sources.json" },
    });
    const s3 = db.ingestSpan({
      trace_id: traceId,
      parent_span_id: s2.span_id ?? undefined,
      name: "verdict",
      kind: "decision",
      status: "ok",
      timestamp_ms: t + 2,
      latency_ms: Math.round(durMs * 0.4),
      attrs: { verdict: r.verdict, confidence: r.confidence, reason: r.reason, replay_of: sourceTrace ?? null },
    });
    if (r.verdict === "NOT_ENOUGH" && r.handoff) {
      db.ingestSpan({
        trace_id: traceId,
        parent_span_id: s3.span_id ?? undefined,
        name: "handoff",
        kind: "agent.handoff",
        status: "ok",
        timestamp_ms: t + 3,
        latency_ms: 0,
        attrs: { handoff: r.handoff },
      });
    }
    try {
      await db.saveToIndexedDb("groundproof-trajectories", "runs");
    } catch {
      /* in-memory fallback: session-only store */
    }
    return traceId;
  } catch {
    return null;
  }
}

export async function listRuns(): Promise<RunSummary[]> {
  const db = await getDb();
  const spans = parseNdjson(db.exportNdjson());
  const byTrace = new Map<string, Record<string, any>[]>();
  for (const s of spans) {
    const k = String(s.trace_id);
    if (!byTrace.has(k)) byTrace.set(k, []);
    byTrace.get(k)!.push(s);
  }
  const runs: RunSummary[] = [];
  for (const [traceId, ss] of byTrace) {
    const parse = ss.find((x) => x.name === "parse-claim");
    const verdict = ss.find((x) => x.name === "verdict");
    runs.push({
      traceId,
      claim: String(parse?.attrs?.claim ?? ""),
      verdict: verdict?.attrs?.verdict,
      confidence: typeof verdict?.attrs?.confidence === "number" ? verdict.attrs.confidence : undefined,
      startedAt: Math.min(...ss.map((x) => Number(x.timestamp_ms) || 0)),
      spans: ss.length,
      replayOf: verdict?.attrs?.replay_of ? String(verdict.attrs.replay_of) : undefined,
    });
  }
  runs.sort((a, b) => b.startedAt - a.startedAt);
  return runs;
}

export async function runSpans(traceId: string): Promise<SpanRow[]> {
  const db = await getDb();
  const spans = parseNdjson(db.exportNdjson())
    .filter((s) => String(s.trace_id) === traceId)
    .sort((a, b) => (Number(a.timestamp_ms) || 0) - (Number(b.timestamp_ms) || 0));
  return spans.map((s) => ({
    spanId: String(s.span_id ?? ""),
    name: String(s.name ?? ""),
    kind: String(s.kind ?? ""),
    toolName: s.tool_name ? String(s.tool_name) : undefined,
    status: String(s.status ?? ""),
    timestampMs: Number(s.timestamp_ms) || 0,
    latencyMs: Number(s.latency_ms) || 0,
    attrs: s.attrs,
  }));
}

export async function dbStats(): Promise<DBStats> {
  const db = await getDb();
  const st = db.stats() || {};
  const bytes = db.exportSnapshot().length;
  return { traces: Number(st.traces ?? 0), spans: Number(st.spans ?? 0), bytes };
}

export async function exportBytes(): Promise<Uint8Array> {
  const db = await getDb();
  return db.exportSnapshot();
}
