/** The page's model: one trace per visit. Every persona answer, wait and unshare is a span on
 * a single time axis (ms since the first question), placed as its event arrives. */

import type { AskOut, DemoEvent, Status, Step } from "./api";

export type Notice =
  | { kind: "busy" }
  | { kind: "itemNotFound" }
  | { kind: "error" }
  | { kind: "offline" }
  | { kind: "rateLimited"; retryAfter: number | null };

/** One answer to come: a persona, through a pipeline (null: the backend's default). */
export type Turn = { personaId: string; pipeline: string | null };

export type Row =
  | { kind: "pending"; key: string; personaId: string | null; pipeline: string | null; start: number }
  | { kind: "queued"; key: string; start: number; end: number | null }
  | {
      kind: "answer";
      key: string;
      personaId: string;
      start: number;
      end: number;
      status: Status;
      answer: AskOut | null;
      pipeline: string | null;
      steps: Step[];
      phase: "first" | "after";
      superseded: boolean;
    }
  | { kind: "revoked"; key: string; at: number; title: string; lost: { id: string; name: string }[] }
  | {
      kind: "forget";
      key: string;
      start: number;
      end: number;
      seconds: number | null;
      applied: number | null;
      bound: number;
    }
  | { kind: "restored"; key: string; at: number; items: number };

export type Trace = {
  t0: number | null;
  rows: Row[];
  running: boolean;
  /** Answers still to come in this request, in order. */
  queue: Turn[];
  /** The request's shown personas (an unshare re-asks those among them who lost the item). */
  shown: string[];
  /** The pipelines asked for; empty means the backend's default. */
  pipelines: string[];
  phase: "first" | "after";
  notice: Notice | null;
  unshared: { itemId: string; title: string; personaId: string } | null;
  seq: number;
};

export type Action =
  | { type: "ask"; at: number; personas: string[]; pipelines?: string[] }
  | {
      type: "unshare";
      at: number;
      personas: string[];
      pipelines?: string[];
      itemId: string;
      personaId: string;
    }
  | { type: "event"; at: number; event: DemoEvent }
  | { type: "fail"; notice: Notice };

export const initialTrace: Trace = {
  t0: null,
  rows: [],
  running: false,
  queue: [],
  shown: [],
  pipelines: [],
  phase: "first",
  notice: null,
  unshared: null,
  seq: 0,
};

/** The gap drawn between the last span and an unshare that the visitor started later. */
export const PAUSE_GAP = 400;

function lastEnd(rows: Row[]): number {
  let end = 0;
  for (const row of rows) {
    if (row.kind === "answer" || row.kind === "forget") end = Math.max(end, row.end);
    else if (row.kind === "queued") end = Math.max(end, row.end ?? row.start);
    else if (row.kind === "revoked" || row.kind === "restored") end = Math.max(end, row.at);
  }
  return end;
}

const withoutPending = (rows: Row[]) => rows.filter((r) => r.kind !== "pending");

/** The backend answers persona by persona, each once per pipeline. */
export function turns(personas: string[], pipelines: string[]): Turn[] {
  const each: (string | null)[] = pipelines.length > 0 ? pipelines : [null];
  return personas.flatMap((personaId) => each.map((pipeline) => ({ personaId, pipeline })));
}

function pendingRow(key: string, turn: Turn | undefined, start: number): Row[] {
  return turn ? [{ kind: "pending", key, personaId: turn.personaId, pipeline: turn.pipeline, start }] : [];
}

export function reduce(trace: Trace, action: Action): Trace {
  switch (action.type) {
    case "ask": {
      const pipelines = action.pipelines ?? [];
      const [first, ...rest] = turns(action.personas, pipelines);
      return {
        ...initialTrace,
        t0: action.at,
        running: true,
        queue: rest,
        shown: action.personas,
        pipelines,
        rows: pendingRow("p0", first, 0),
        seq: 1,
      };
    }
    case "unshare": {
      // The visitor's pause before unsharing is not the system's time: the episode starts a
      // short gap after the last span, so the axis keeps the earlier spans readable.
      const t0 = action.at - (lastEnd(trace.rows) + PAUSE_GAP);
      const key = `p${trace.seq}`;
      return {
        ...trace,
        t0,
        running: true,
        notice: null,
        queue: [],
        shown: action.personas,
        pipelines: action.pipelines ?? trace.pipelines,
        phase: "after",
        unshared: { itemId: action.itemId, title: "", personaId: action.personaId },
        rows: [
          ...trace.rows,
          { kind: "pending", key, personaId: null, pipeline: null, start: action.at - t0 },
        ],
        seq: trace.seq + 1,
      };
    }
    case "fail": {
      const rows = withoutPending(trace.rows);
      const kept = trace.phase === "first" && rows.every((r) => r.kind !== "answer") ? [] : rows;
      return { ...trace, rows: kept, running: false, notice: action.notice };
    }
    case "event":
      return onEvent(trace, action.at - (trace.t0 ?? action.at), action.event);
  }
}

function onEvent(trace: Trace, now: number, event: DemoEvent): Trace {
  const next = (prefix: string) => `${prefix}${trace.seq}`;
  const rows = closeQueued(trace.rows, now);
  switch (event.kind) {
    case "queued":
      return {
        ...trace,
        rows: [...rows, { kind: "queued", key: next("q"), start: now, end: null }],
        seq: trace.seq + 1,
      };
    case "answer": {
      const pending = rows.find((r) => r.kind === "pending");
      const floor = pending?.start ?? now;
      const answered: Row = {
        kind: "answer",
        key: next("a"),
        personaId: event.persona_id,
        start: Math.max(floor, now - event.elapsed_ms),
        end: now,
        status: event.status,
        answer: event.answer,
        pipeline: event.pipeline ?? pending?.pipeline ?? null,
        steps: event.steps ?? [],
        phase: trace.phase,
        superseded: false,
      };
      const [nextTurn, ...rest] = trace.queue;
      const after = pendingRow(`p${trace.seq + 1}`, nextTurn, now);
      return {
        ...trace,
        rows: [...withoutPending(rows), answered, ...after],
        queue: rest,
        seq: trace.seq + 2,
      };
    }
    case "revoked": {
      const lost = new Set(event.lost.map((p) => p.id));
      const struck = withoutPending(rows).map((r) =>
        r.kind === "answer" && lost.has(r.personaId) ? { ...r, superseded: true } : r,
      );
      return {
        ...trace,
        rows: [
          ...struck,
          { kind: "revoked", key: next("r"), at: now, title: event.title, lost: event.lost },
        ],
        queue: turns(
          trace.shown.filter((id) => lost.has(id)),
          trace.pipelines,
        ),
        unshared: trace.unshared && { ...trace.unshared, title: event.title },
        seq: trace.seq + 1,
      };
    }
    case "forgotten": {
      const bound = event.bound_seconds;
      const revokedAt = [...rows].reverse().find((r) => r.kind === "revoked");
      const start =
        event.seconds !== null
          ? Math.max(0, now - event.seconds * 1000)
          : revokedAt?.kind === "revoked"
            ? revokedAt.at
            : now;
      const forget: Row = {
        kind: "forget",
        key: next("f"),
        start,
        end: event.seconds !== null ? now : start + bound * 1000,
        seconds: event.seconds,
        applied: event.applied_seconds,
        bound,
      };
      const [first, ...rest] = trace.queue;
      const after = pendingRow(`p${trace.seq + 1}`, first, now);
      return { ...trace, rows: [...rows, forget, ...after], queue: rest, seq: trace.seq + 2 };
    }
    case "restored":
      return {
        ...trace,
        rows: [
          ...withoutPending(rows),
          { kind: "restored", key: next("s"), at: now, items: event.items },
        ],
        seq: trace.seq + 1,
      };
    case "error": {
      const notice: Notice =
        event.code === "busy"
          ? { kind: "busy" }
          : event.code === "not_found"
            ? { kind: "itemNotFound" }
            : { kind: "error" };
      return { ...trace, rows: withoutPending(rows), notice };
    }
    case "done":
      return { ...trace, rows: withoutPending(rows), running: false, queue: [] };
  }
}

function closeQueued(rows: Row[], now: number): Row[] {
  return rows.map((r) => (r.kind === "queued" && r.end === null ? { ...r, end: now } : r));
}

/** The axis's extent: the furthest span end, or `now` while something is still running. */
export function extent(trace: Trace, now: number): number {
  let max = 0;
  for (const row of trace.rows) {
    if (row.kind === "answer" || row.kind === "forget") max = Math.max(max, row.end);
    else if (row.kind === "queued") max = Math.max(max, row.end ?? now);
    else if (row.kind === "pending") max = Math.max(max, now);
    else max = Math.max(max, row.at);
  }
  return Math.max(max, 1000);
}
