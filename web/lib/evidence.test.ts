import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EVIDENCE, positions, RANKINGS } from "./evidence";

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

  it("finds expected positions, null when outside the top 8", () => {
    const g02 = EVIDENCE.questions.find((q) => q.id === "g02")!;
    expect(positions(g02, "keyword")).toEqual([null]);
    expect(positions(g02, "vector")).toEqual([1]);
    expect(positions(g02, "hybrid")).toEqual([6]);
    expect(positions(g02, "hybrid_rerank")).toEqual([1]);
  });
});
