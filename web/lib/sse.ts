/** Server-Sent Events from a POST response. EventSource only does GET, so the page reads the
 * stream with fetch and parses it here: an event ends at a blank line, `:` lines are comments
 * (the backend's keep-alives), and `data` is JSON. */

export type RawEvent = { event: string; data: unknown };

export class SseParser {
  private buffer = "";

  push(chunk: string): RawEvent[] {
    this.buffer += chunk.replace(/\r\n?/g, "\n");
    const events: RawEvent[] = [];
    let end = this.buffer.indexOf("\n\n");
    while (end !== -1) {
      const block = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 2);
      const event = parseBlock(block);
      if (event) events.push(event);
      end = this.buffer.indexOf("\n\n");
    }
    return events;
  }
}

function parseBlock(block: string): RawEvent | null {
  let event = "";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (line === "" || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  }
  if (!event) return null;
  return { event, data: data.length ? JSON.parse(data.join("\n")) : null };
}
