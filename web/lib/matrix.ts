/** The documents behind one round of answers, against the people who asked. Built only from
 * what the answers returned: a cell says whether that person's answer cited the document, not
 * whether they could open it. A document no answer cited does not appear. */

import { groupSources } from "./answer";
import type { Row, Turn } from "./trace";

export type Cell = "cited" | "notCited" | "notFound" | "failed";

export type MatrixDoc = { itemId: string; title: string; locations: string[] };

/** One column per answer: a persona, and the pipeline when the request compared several. */
export type Matrix = { columns: Turn[]; docs: MatrixDoc[]; cells: Record<string, Cell[]> };

type Answer = Extract<Row, { kind: "answer" }>;

export function buildMatrix(rows: Row[]): Matrix | null {
  const answers = rows.filter((r): r is Answer => r.kind === "answer" && r.phase === "first");
  if (answers.length === 0) return null;
  const columns = answers.map((a) => ({ personaId: a.personaId, pipeline: a.pipeline }));
  const docs = new Map<string, MatrixDoc>();
  const citedBy = answers.map((a) => {
    const ids = new Set<string>();
    if (a.status !== "ok" || !a.answer || a.answer.not_found) return ids;
    for (const item of groupSources(a.answer).items) {
      ids.add(item.itemId);
      const doc = docs.get(item.itemId);
      if (!doc) docs.set(item.itemId, { itemId: item.itemId, title: item.title, locations: [...item.locations] });
      else for (const l of item.locations) if (!doc.locations.includes(l)) doc.locations.push(l);
    }
    return ids;
  });
  const cells: Record<string, Cell[]> = {};
  for (const doc of docs.values()) {
    cells[doc.itemId] = answers.map((a, i): Cell => {
      if (a.status !== "ok" || !a.answer) return "failed";
      if (a.answer.not_found) return "notFound";
      return citedBy[i].has(doc.itemId) ? "cited" : "notCited";
    });
  }
  // Most widely cited first, so the shared documents lead and the exclusive ones follow.
  const order = [...docs.values()].sort(
    (a, b) =>
      cells[b.itemId].filter((c) => c === "cited").length -
      cells[a.itemId].filter((c) => c === "cited").length,
  );
  return { columns, docs: order, cells };
}
