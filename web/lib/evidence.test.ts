import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { docLang, EVIDENCE, positions, RANKINGS } from "./evidence";

// The page's numbers must be the committed report's numbers, not a copy that drifted.
const report = JSON.parse(readFileSync(new URL("../../" + EVIDENCE.report, import.meta.url), "utf8"));
const rerun = JSON.parse(readFileSync(new URL("../../" + EVIDENCE.rerun.report, import.meta.url), "utf8"));

describe("recorded evidence", () => {
  it("matches the report it names", () => {
    expect(EVIDENCE.commit).toBe(report.meta.commit);
    expect(EVIDENCE.date).toBe(report.meta.date);
    for (const r of RANKINGS) {
      const want = report.rankings[r];
      const got = EVIDENCE.rankings[r];
      for (const m of ["recall_at_8", "mrr", "correctness", "citation_precision", "false_not_found"] as const)
        expect(got[m]).toEqual(want[m]);
      expect(got.search_p50_ms).toBe(want.counts.search_p50_ms);
      expect(got.usd_per_answer).toBe(want.counts.answer_usd_per_answer);
    }
    expect(EVIDENCE.rerun.mrr).toEqual(rerun.rankings.hybrid_rerank.mrr);
  });

  it("keeps each walked question's recorded top 8 for every ranking", () => {
    const rows = report.rows.retrieval as { question: string; ranking: string; items: string[] }[];
    for (const q of EVIDENCE.questions) {
      for (const r of RANKINGS) {
        const want = rows.find((row) => row.question === q.id && row.ranking === r)!;
        expect(q.results[r].items).toEqual(want.items);
      }
      for (const id of [...q.expected, ...RANKINGS.flatMap((r) => q.results[r].items)])
        expect(EVIDENCE.items[id]?.title).toBeTruthy();
    }
  });

  it("splits recall by question language from the report's own rows", () => {
    const golden = report.rows.retrieval as { question: string; ranking: string; recall: number }[];
    const answered = new Set(EVIDENCE.questions.map((q) => q.id));
    for (const r of RANKINGS) {
      const { same, cross } = EVIDENCE.by_language[r];
      // 64 questions have an answer; the split covers each once.
      expect(same.recall_at_8.n + cross.recall_at_8.n).toBe(64);
      const mean = (same.recall_at_8.mean * same.recall_at_8.n + cross.recall_at_8.mean * cross.recall_at_8.n) / 64;
      expect(mean).toBeCloseTo(report.rankings[r].recall_at_8.mean, 10);
      const fnf = (same.false_not_found.mean * 37 + cross.false_not_found.mean * 27) / 64;
      expect(fnf).toBeCloseTo(report.rankings[r].false_not_found.mean, 10);
      expect(golden.some((row) => row.ranking === r)).toBe(true);
    }
    expect(answered.has("g02")).toBe(true);
    // Keyword search can't match across languages; vectors can.
    expect(EVIDENCE.by_language.keyword.cross.recall_at_8.mean).toBeLessThan(0.7);
    expect(EVIDENCE.by_language.vector.cross.recall_at_8.mean).toBeGreaterThan(0.95);
  });

  it("knows each document's language", () => {
    expect(docLang("cp-drive-screening-cedros-302")).toBe("es");
    expect(docLang("cp-hubspot-note-cedros-302")).toBe("en");
    expect(docLang("nope")).toBeNull();
    expect(Object.values(EVIDENCE.languages).filter((l) => l === "en").length).toBe(9);
  });

  it("finds expected positions, null when outside the top 8", () => {
    const g02 = EVIDENCE.questions.find((q) => q.id === "g02")!;
    expect(positions(g02, "keyword")).toEqual([null]);
    expect(positions(g02, "vector")).toEqual([1]);
    expect(positions(g02, "hybrid")).toEqual([6]);
    expect(positions(g02, "hybrid_rerank")).toEqual([1]);
  });
});
