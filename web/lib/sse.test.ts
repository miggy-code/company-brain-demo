import { describe, expect, it } from "vitest";
import { SseParser } from "./sse";

describe("SseParser", () => {
  it("yields each event once its blank line arrives, across chunk boundaries", () => {
    const parser = new SseParser();
    expect(parser.push('event: answer\ndata: {"persona_id"')).toEqual([]);
    expect(parser.push(': "cp-rosa"}\n\nevent: done\n')).toEqual([
      { event: "answer", data: { persona_id: "cp-rosa" } },
    ]);
    expect(parser.push("data: {}\n\n")).toEqual([{ event: "done", data: {} }]);
  });

  it("skips keep-alive comments and accepts CRLF line ends", () => {
    const parser = new SseParser();
    expect(parser.push(": keep-alive\r\n\r\nevent: queued\r\ndata: {}\r\n\r\n")).toEqual([
      { event: "queued", data: {} },
    ]);
  });

  it("joins multi-line data with newlines", () => {
    const parser = new SseParser();
    expect(parser.push('event: x\ndata: {"a":\ndata: 1}\n\n')).toEqual([
      { event: "x", data: { a: 1 } },
    ]);
  });
});
