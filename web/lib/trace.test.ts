import { describe, expect, it } from "vitest";
import type { AskOut, DemoEvent } from "./api";
import { initialTrace, reduce, type Trace } from "./trace";

const answer = (item: string): AskOut => ({
  text: "x",
  sentences: [{ text: "x", citations: [`${item}#1`] }],
  sources: [{ chunk_id: `${item}#1`, item_id: item, title: item, location: "Drive", updated: "2026-10-01" }],
  not_found: false,
  language: "es",
});

function run(trace: Trace, events: [number, DemoEvent][]): Trace {
  return events.reduce((t, [at, event]) => reduce(t, { type: "event", at, event }), trace);
}

describe("trace", () => {
  it("lays each persona's answer on one axis, the next starting where the last ended", () => {
    let trace = reduce(initialTrace, { type: "ask", at: 1000, personas: ["cp-rosa", "cp-lucia"] });
    expect(trace.rows).toEqual([{ kind: "pending", key: "p0", personaId: "cp-rosa", pipeline: null, start: 0 }]);

    trace = run(trace, [
      [2400, { kind: "answer", persona_id: "cp-rosa", status: "ok", answer: answer("list"), elapsed_ms: 1300 }],
      [3800, { kind: "answer", persona_id: "cp-lucia", status: "ok", answer: answer("list"), elapsed_ms: 1400 }],
      [3810, { kind: "done" }],
    ]);

    expect(trace.rows.map((r) => [r.kind, "start" in r ? r.start : null, "end" in r ? r.end : null])).toEqual([
      ["answer", 100, 1400],
      ["answer", 1400, 2800],
    ]);
    expect(trace.running).toBe(false);
  });

  it("answers persona by persona, once per pipeline, and keeps each answer's steps", () => {
    let trace = reduce(initialTrace, {
      type: "ask",
      at: 0,
      personas: ["cp-rosa", "cp-lucia"],
      pipelines: ["hybrid", "cascade"],
    });
    expect(trace.rows[0]).toMatchObject({ kind: "pending", personaId: "cp-rosa", pipeline: "hybrid" });
    expect(trace.queue).toEqual([
      { personaId: "cp-rosa", pipeline: "cascade" },
      { personaId: "cp-lucia", pipeline: "hybrid" },
      { personaId: "cp-lucia", pipeline: "cascade" },
    ]);
    const steps = [{ name: "keyword", ms: 12 }];
    trace = run(trace, [
      [500, { kind: "answer", persona_id: "cp-rosa", status: "ok", answer: answer("a"), elapsed_ms: 500, pipeline: "hybrid", steps }],
    ]);
    expect(trace.rows[0]).toMatchObject({ kind: "answer", pipeline: "hybrid", steps });
    expect(trace.rows[1]).toMatchObject({ kind: "pending", personaId: "cp-rosa", pipeline: "cascade" });
  });

  it("re-asks each persona who lost the item once per pipeline", () => {
    let trace = reduce(initialTrace, { type: "ask", at: 0, personas: ["cp-rosa", "cp-lucia"], pipelines: ["hybrid", "cascade"] });
    trace = run(trace, [[10, { kind: "done" }]]);
    trace = reduce(trace, { type: "unshare", at: 100, personas: ["cp-rosa", "cp-lucia"], itemId: "x", personaId: "cp-lucia" });
    trace = run(trace, [[200, { kind: "revoked", item_id: "x", title: "X", lost: [{ id: "cp-lucia", name: "Lucía" }] }]]);
    expect(trace.queue).toEqual([
      { personaId: "cp-lucia", pipeline: "hybrid" },
      { personaId: "cp-lucia", pipeline: "cascade" },
    ]);
  });

  it("an unshare strikes the lost personas' answers, times the forget and re-asks them", () => {
    let trace = reduce(initialTrace, { type: "ask", at: 0, personas: ["cp-rosa", "cp-lucia"] });
    trace = run(trace, [
      [1000, { kind: "answer", persona_id: "cp-rosa", status: "ok", answer: answer("list"), elapsed_ms: 1000 }],
      [2000, { kind: "answer", persona_id: "cp-lucia", status: "ok", answer: answer("list"), elapsed_ms: 1000 }],
      [2001, { kind: "done" }],
    ]);
    trace = reduce(trace, {
      type: "unshare",
      at: 5000,
      personas: ["cp-rosa", "cp-lucia"],
      itemId: "list",
      personaId: "cp-lucia",
    });
    trace = run(trace, [
      [5500, { kind: "revoked", item_id: "list", title: "Lista", lost: [{ id: "cp-diego", name: "Diego" }, { id: "cp-lucia", name: "Lucía" }] }],
      [5510, { kind: "forgotten", seconds: 0.25, applied_seconds: 0.24, poll_interval: 0.25, bound_seconds: 2.5 }],
      [6800, { kind: "answer", persona_id: "cp-lucia", status: "ok", answer: answer("list-v1"), elapsed_ms: 1200 }],
      [7000, { kind: "restored", items: 1 }],
      [7001, { kind: "done" }],
    ]);

    const answers = trace.rows.filter((r) => r.kind === "answer");
    expect(answers.map((r) => [r.personaId, r.phase, r.superseded])).toEqual([
      ["cp-rosa", "first", false],
      ["cp-lucia", "first", true],
      ["cp-lucia", "after", false],
    ]);
    const forget = trace.rows.find((r) => r.kind === "forget");
    // The unshare starts PAUSE_GAP after the last span (2000 + 400), whenever it was clicked.
    expect(trace.rows.find((r) => r.kind === "revoked")).toMatchObject({ at: 2900 });
    expect(forget).toMatchObject({ start: 2660, end: 2910, seconds: 0.25, bound: 2.5 });
    expect(trace.rows.at(-1)).toMatchObject({ kind: "restored", at: 4400, items: 1 });
    expect(trace.unshared).toEqual({ itemId: "list", title: "Lista", personaId: "cp-lucia" });
  });

  it("a wait for another visitor is its own span, and a refusal ends the run with a notice", () => {
    let trace = reduce(initialTrace, { type: "ask", at: 0, personas: ["cp-rosa"] });
    trace = run(trace, [[10, { kind: "queued" }]]);
    trace = run(trace, [[3000, { kind: "error", code: "busy" }]]);
    trace = run(trace, [[3001, { kind: "done" }]]);

    expect(trace.rows).toEqual([{ kind: "queued", key: "q1", start: 10, end: 3000 }]);
    expect(trace.notice).toEqual({ kind: "busy" });
    expect(trace.running).toBe(false);
  });

  it("a request refused before streaming leaves the previous trace and shows why", () => {
    const trace = reduce(reduce(initialTrace, { type: "ask", at: 0, personas: ["cp-rosa"] }), {
      type: "fail",
      notice: { kind: "rateLimited", retryAfter: 120 },
    });

    expect(trace.rows).toEqual([]);
    expect(trace.notice).toEqual({ kind: "rateLimited", retryAfter: 120 });
    expect(trace.running).toBe(false);
  });
});
