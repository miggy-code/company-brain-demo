import { describe, expect, it } from "vitest";
import { groupSources } from "./answer";
import type { AskOut } from "./api";

const answer: AskOut = {
  text: "",
  not_found: false,
  language: "es",
  sentences: [
    { text: "Precio 238,500.", citations: ["list#5", "list#6"] },
    { text: "En julio, 229,000.", citations: ["v1#5"] },
    { text: "Otra vez la lista.", citations: ["list#7"] },
  ],
  sources: [
    { chunk_id: "list#5", item_id: "list", title: "Lista", location: "Drive / a", updated: "2026-10-01" },
    { chunk_id: "list#6", item_id: "list", title: "Lista", location: "Drive / b", updated: "2026-10-01" },
    { chunk_id: "v1#5", item_id: "v1", title: "Lista julio", location: "Drive / c", updated: "2026-07-01" },
    { chunk_id: "list#7", item_id: "list", title: "Lista", location: "Drive / d", updated: "2026-10-01" },
  ],
};

describe("groupSources", () => {
  it("numbers items by first citation and maps each sentence to item numbers", () => {
    const grouped = groupSources(answer);

    expect(grouped.items.map((i) => [i.n, i.itemId, i.locations.length])).toEqual([
      [1, "list", 3],
      [2, "v1", 1],
    ]);
    expect(grouped.sentences.map((s) => s.refs)).toEqual([[1], [2], [1]]);
  });

  it("ignores a citation with no matching source", () => {
    const grouped = groupSources({
      ...answer,
      sentences: [{ text: "x", citations: ["missing#1"] }],
    });

    expect(grouped.sentences[0].refs).toEqual([]);
  });
});
