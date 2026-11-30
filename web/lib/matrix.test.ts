import { describe, expect, it } from "vitest";
import type { AskOut } from "./api";
import { buildMatrix } from "./matrix";
import type { Row } from "./trace";

const src = (item: string, n: number) => ({
  chunk_id: `${item}#${n}`,
  item_id: item,
  title: item.toUpperCase(),
  location: `Drive / F / row ${n}`,
  updated: "2026-10-01",
});

const ok = (items: [string, number][]): AskOut => ({
  text: "x",
  not_found: false,
  language: "es",
  sentences: [{ text: "x", citations: items.map(([i, n]) => `${i}#${n}`) }],
  sources: items.map(([i, n]) => src(i, n)),
});

const row = (personaId: string, answer: AskOut | null, extra: Partial<Row> = {}): Row =>
  ({
    kind: "answer",
    key: personaId,
    personaId,
    start: 0,
    end: 1,
    status: answer ? "ok" : "error",
    answer,
    pipeline: null,
    steps: [],
    phase: "first",
    superseded: false,
    ...extra,
  }) as Row;

const notFound: AskOut = { text: "", not_found: true, language: "es", sentences: [], sources: [] };

describe("buildMatrix", () => {
  it("is null before any answer", () => {
    expect(buildMatrix([{ kind: "pending", key: "p", personaId: "a", pipeline: null, start: 0 }])).toBeNull();
  });

  it("marks cited, not cited, not found and failed, most-cited documents first", () => {
    const m = buildMatrix([
      row("rosa", ok([["list", 1], ["mail", 1]])),
      row("lucia", ok([["list", 2]])),
      row("martin", notFound),
      row("jorge", null),
    ])!;
    expect(m.columns.map((c) => c.personaId)).toEqual(["rosa", "lucia", "martin", "jorge"]);
    expect(m.docs.map((d) => d.itemId)).toEqual(["list", "mail"]);
    expect(m.docs[0].locations).toEqual(["Drive / F / row 1", "Drive / F / row 2"]);
    expect(m.cells.list).toEqual(["cited", "cited", "notFound", "failed"]);
    expect(m.cells.mail).toEqual(["cited", "notCited", "notFound", "failed"]);
  });

  it("keeps one column per pipeline when a persona answered through several", () => {
    const m = buildMatrix([
      row("lucia", ok([["list", 1]]), { pipeline: "hybrid", key: "a" }),
      row("lucia", ok([["mail", 1]]), { pipeline: "cascade", key: "b" }),
    ])!;
    expect(m.columns).toEqual([
      { personaId: "lucia", pipeline: "hybrid" },
      { personaId: "lucia", pipeline: "cascade" },
    ]);
    expect(m.cells.list).toEqual(["cited", "notCited"]);
    expect(m.cells.mail).toEqual(["notCited", "cited"]);
  });

  it("ignores the re-asked answers after an unshare", () => {
    const m = buildMatrix([
      row("lucia", ok([["list", 1]])),
      row("lucia", ok([["mail", 1]]), { phase: "after", key: "after" }),
    ])!;
    expect(m.columns).toEqual([{ personaId: "lucia", pipeline: null }]);
    expect(m.docs.map((d) => d.itemId)).toEqual(["list"]);
  });
});
