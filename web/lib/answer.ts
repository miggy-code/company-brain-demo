/** An answer cites chunks; the page cites items. Items are numbered in the order the answer
 * first cites them, and each keeps the locations of its cited chunks. */

import type { AskOut } from "./api";

export type CitedItem = {
  n: number;
  itemId: string;
  title: string;
  updated: string;
  locations: string[];
};

export type Grouped = { sentences: { text: string; refs: number[] }[]; items: CitedItem[] };

export function groupSources(answer: AskOut): Grouped {
  const byChunk = new Map(answer.sources.map((s) => [s.chunk_id, s]));
  const items = new Map<string, CitedItem>();
  const sentences = answer.sentences.map((sentence) => {
    const refs: number[] = [];
    for (const chunkId of sentence.citations) {
      const source = byChunk.get(chunkId);
      if (!source) continue;
      let item = items.get(source.item_id);
      if (!item) {
        item = {
          n: items.size + 1,
          itemId: source.item_id,
          title: source.title,
          updated: source.updated,
          locations: [],
        };
        items.set(source.item_id, item);
      }
      if (!item.locations.includes(source.location)) item.locations.push(source.location);
      if (!refs.includes(item.n)) refs.push(item.n);
    }
    return { text: sentence.text, refs };
  });
  return { sentences, items: [...items.values()] };
}
