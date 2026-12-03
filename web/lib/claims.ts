/** Claim checks and the content they were decided against, shaped for the evidence viewer. */

import type { AskOut, CheckResult, ChunkDetail, Claim, EvidenceOut, FieldCheck } from "./api";

const CANARY = /\n?Canary: AGCANARY-[0-9A-F]{12}/g;

/** The claim for each sentence, by index; null where the backend sent none (an older
 * backend, or a sentence it skipped). A missing claim is never shown as checked. */
export function claimsBySentence(answer: AskOut): (Claim | null)[] {
  const out: (Claim | null)[] = answer.sentences.map(() => null);
  for (const claim of answer.claims ?? []) {
    if (claim.sentence >= 0 && claim.sentence < out.length) out[claim.sentence] = claim;
  }
  return out;
}

const ids = new WeakMap<object, number>();
let lastId = 0;

/** A stable id for one answer object. Trace rows reuse their keys from one ask to the next,
 * so the viewer is keyed by this, and never carries one answer's state into another's. */
export function answerIdentity(answer: AskOut): number {
  let id = ids.get(answer);
  if (id === undefined) {
    id = ++lastId;
    ids.set(answer, id);
  }
  return id;
}

/** A chunk's text without the synthetic leak-test marker the fixtures plant in every chunk. */
export function chunkText(text: string): string {
  return text.replace(CANARY, "").trim();
}

/** A sheet row's cells ("Column: value; Column: value"), or null for a passage. The same rule
 * the backend reads rows with. */
export function rowCells(text: string): [string, string][] | null {
  const parts = chunkText(text).split("; ");
  if (parts.length < 2) return null;
  const cells: [string, string][] = [];
  for (const part of parts) {
    const match = /^\s*([^:;]{1,60}):\s*([\s\S]*?)\s*$/.exec(part);
    if (!match) return null;
    cells.push([match[1].trim(), match[2].trim()]);
  }
  return cells;
}

/** The columns of one assessed chunk that the backend's decision used, with the outcome: only
 * what the decision names, never a value that merely looks the same. */
export function cellMarks(checks: FieldCheck[], chunkId: string): Map<string, CheckResult> {
  const marks = new Map<string, CheckResult>();
  for (const check of checks) {
    if (check.chunk_id !== chunkId || check.cell === null || check.result === "unchecked") continue;
    // A column that matched one figure and differed on another shows as differing.
    if (marks.get(check.cell) !== "differs") marks.set(check.cell, check.result);
  }
  return marks;
}

/** The currency check that belongs to an amount check: the next check, same role and chunk. */
export function currencyFor(checks: FieldCheck[], index: number): FieldCheck | null {
  const amount = checks[index];
  const next = checks[index + 1];
  if (amount?.field !== "amount" || next?.field !== "currency") return null;
  return next.role === amount.role && next.chunk_id === amount.chunk_id ? next : null;
}

/** What the viewer knows now about one assessed chunk. */
export type EvidenceRead =
  | { state: "loading" }
  | { state: "found"; chunk: ChunkDetail }
  | { state: "changed" }
  | { state: "unavailable" }
  | { state: "failed"; status: number | null };

/** A response as a read of the revision that was asked for. Content is accepted only if it is
 * exactly that revision; anything else reads as changed, and is dropped. */
export function toRead(out: EvidenceOut, revision: string): EvidenceRead {
  if (out.status === "found") {
    return out.chunk.revision === revision ? { state: "found", chunk: out.chunk } : { state: "changed" };
  }
  return { state: out.status };
}

export type ShownResult = CheckResult | Exclude<EvidenceRead["state"], "found">;

/** What a check may show now. A check decided against a chunk shows that chunk's value and
 * the outcome only while the persona can open that exact revision: after an unshare or an
 * edit it shows why it cannot, and nothing the source held. A check decided on the sentence
 * alone (unchecked) shows as such. */
export function shownCheck(
  check: FieldCheck,
  readOf: (chunkId: string) => EvidenceRead,
): { found: string | null; result: ShownResult } {
  if (check.chunk_id === null) return { found: null, result: check.result };
  const read = readOf(check.chunk_id);
  if (read.state === "found") return { found: check.found, result: check.result };
  return { found: null, result: read.state };
}
