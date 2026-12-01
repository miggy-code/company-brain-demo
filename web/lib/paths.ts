/** Where a cited document lives. A source's `location` is the item's location followed by the
 * passage, e.g. "Drive / Ventas / Mirador del Parque / row 2" or "Gmail / ventas@… / message 1".
 * The first segment is the source system; the last, the passage inside the document. */

export type SourceSystem = "drive" | "gmail" | "slack" | "hubspot" | "other";

export type DocPath = {
  system: SourceSystem;
  systemName: string;
  /** Folder, mailbox, channel or pipeline, outermost first. */
  container: string[];
  /** The cited passages, in citation order, without repeats. */
  passages: string[];
};

const SYSTEMS: Record<string, SourceSystem> = {
  drive: "drive",
  gmail: "gmail",
  slack: "slack",
  hubspot: "hubspot",
};

function split(location: string): string[] {
  return location
    .split(" / ")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function docPath(locations: string[]): DocPath {
  const first = split(locations[0] ?? "");
  const systemName = first[0] ?? "";
  const system = SYSTEMS[systemName.toLowerCase()] ?? "other";
  // A one-segment location has no passage part; keep it as the container.
  const container = first.length > 2 ? first.slice(1, -1) : first.slice(1);
  const passages: string[] = [];
  for (const location of locations) {
    const parts = split(location);
    if (parts.length < 3) continue;
    const passage = parts[parts.length - 1];
    if (!passages.includes(passage)) passages.push(passage);
  }
  return { system, systemName, container, passages };
}
