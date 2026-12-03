import { describe, expect, it } from "vitest";
import type { AskOut, Claim, FieldCheck } from "./api";
import {
  answerIdentity,
  cellMarks,
  chunkText,
  claimsBySentence,
  currencyFor,
  rowCells,
  shownCheck,
  toRead,
  type EvidenceRead,
} from "./claims";
import type { ChunkDetail } from "./api";

const ROW =
  "Unidad: 502; Piso: 5; Dormitorios: 2; Área m²: 78; Precio lista USD: 189,500; Estado: Separado\nCanary: AGCANARY-AACF7C9BB507";
const LIST = "cp-drive-mirador-price-list#3";
const PARKING = "cp-drive-mirador-parking-prices#1";

const check = (over: Partial<FieldCheck>): FieldCheck => ({
  field: "amount",
  role: "price",
  stated: "189500.00",
  found: "189500.00",
  result: "match",
  chunk_id: LIST,
  cell: "Precio lista USD",
  ...over,
});

const claim = (over: Partial<Claim> = {}): Claim => ({
  sentence: 0,
  kind: "price",
  status: "verified",
  checks: [],
  evidence: [],
  ...over,
});

const answer = (claims?: Claim[]): AskOut => ({
  text: "a b",
  sentences: [
    { text: "a", citations: ["x#1"] },
    { text: "b", citations: ["x#2"] },
  ],
  sources: [],
  not_found: false,
  language: "es",
  claims,
});

describe("rowCells", () => {
  it("reads a sheet row's cells and drops the canary", () => {
    expect(rowCells(ROW)?.map(([c]) => c)).toEqual([
      "Unidad",
      "Piso",
      "Dormitorios",
      "Área m²",
      "Precio lista USD",
      "Estado",
    ]);
  });

  it("leaves a passage as text", () => {
    const passage = "Recibido, Andrea. La separación del 502 queda registrada.";
    expect(rowCells(passage)).toBeNull();
    expect(chunkText(`${passage}\nCanary: AGCANARY-0C72385D8E37`)).toBe(passage);
  });
});

describe("cellMarks", () => {
  it("marks only the columns the decision used, on its own chunk", () => {
    const checks = [
      check({ field: "unit", role: null, stated: "502", found: "502", cell: "Unidad" }),
      check({}),
      check({ field: "currency", stated: "USD", found: "USD" }),
      // Decided on another chunk: never marked on this one, even if its value matched.
      check({ chunk_id: PARKING, cell: "Precio USD" }),
      // Not checked: nothing to mark.
      check({ role: "deposit", result: "unchecked", chunk_id: null, cell: null }),
    ];
    expect([...cellMarks(checks, LIST)]).toEqual([
      ["Unidad", "match"],
      ["Precio lista USD", "match"],
    ]);
  });

  it("does not mark a cell for holding the same value as a figure of another role", () => {
    // USD 3,000 stated as a price, against a register whose 3,000 is the deposit: unchecked.
    const checks = [check({ stated: "3000.00", found: null, result: "unchecked", cell: null })];
    expect(cellMarks(checks, "cp-drive-mirador-separations#2").size).toBe(0);
  });

  it("shows a differing figure as differing", () => {
    const checks = [check({ stated: "14000.00", result: "differs" }), check({ field: "currency" })];
    expect(cellMarks(checks, LIST).get("Precio lista USD")).toBe("differs");
  });
});

describe("currencyFor", () => {
  it("pairs each amount with its own currency check", () => {
    const checks = [
      check({ stated: "182000.00" }),
      check({ field: "currency", stated: "USD" }),
      check({ role: "deposit", stated: "3000.00", chunk_id: null, result: "unchecked" }),
      check({ field: "currency", role: "deposit", stated: "USD", chunk_id: null, result: "unchecked" }),
    ];
    expect(currencyFor(checks, 0)?.stated).toBe("USD");
    expect(currencyFor(checks, 2)?.role).toBe("deposit");
    expect(currencyFor(checks, 1)).toBeNull();
  });
});

describe("claimsBySentence", () => {
  it("puts each claim at its sentence", () => {
    const second = claim({ sentence: 1, status: "stale" });
    expect(claimsBySentence(answer([second]))).toEqual([null, second]);
  });

  it("shows nothing as checked when an older backend sends no claims", () => {
    expect(claimsBySentence(answer())).toEqual([null, null]);
  });
});

describe("answerIdentity", () => {
  it("tells answers apart even when they are equal, and keeps one answer's id", () => {
    const first = answer();
    const second = answer();
    expect(answerIdentity(first)).toBe(answerIdentity(first));
    expect(answerIdentity(first)).not.toBe(answerIdentity(second));
  });
});

const REVISION = "a".repeat(64);
const chunk = (over: Partial<ChunkDetail> = {}): ChunkDetail => ({
  chunk_id: LIST,
  item_id: "cp-drive-mirador-price-list",
  title: "Lista de precios Mirador del Parque",
  source: "drive",
  kind: "sheet",
  item_location: "Drive / Ventas / Mirador del Parque",
  location: "row 3",
  revision: REVISION,
  updated: "2026-10-01",
  series: "mirador-price-list",
  newer: null,
  text: ROW,
  ...over,
});

describe("toRead", () => {
  it("accepts content only at the revision asked for", () => {
    expect(toRead({ status: "found", chunk: chunk() }, REVISION).state).toBe("found");
    expect(toRead({ status: "found", chunk: chunk({ revision: "b".repeat(64) }) }, REVISION)).toEqual({
      state: "changed",
    });
    expect(toRead({ status: "unavailable", chunk: null }, REVISION)).toEqual({ state: "unavailable" });
    expect(toRead({ status: "changed", chunk: null }, REVISION)).toEqual({ state: "changed" });
  });
});

describe("shownCheck", () => {
  const differs = check({ stated: "14000.00", found: "189500.00", result: "differs" });
  const reads = (read: EvidenceRead) => () => read;

  it("shows the source's value and the outcome while the revision can be opened", () => {
    expect(shownCheck(differs, reads({ state: "found", chunk: chunk() }))).toEqual({
      found: "189500.00",
      result: "differs",
    });
  });

  it("shows nothing the source held once it is unavailable, changed or not yet read", () => {
    for (const state of ["unavailable", "changed", "loading"] as const) {
      expect(shownCheck(differs, reads({ state }))).toEqual({ found: null, result: state });
    }
  });

  it("shows an unchecked figure as unchecked, with no read needed", () => {
    const unchecked = check({ found: null, result: "unchecked", chunk_id: null, cell: null });
    expect(shownCheck(unchecked, reads({ state: "unavailable" }))).toEqual({
      found: null,
      result: "unchecked",
    });
  });
});
