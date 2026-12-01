import { describe, expect, it } from "vitest";
import { SCENARIOS } from "./scenarios";

const PEOPLE = ["cp-rosa", "cp-diego", "cp-lucia", "cp-martin", "cp-carla", "cp-jorge"];

describe("scenarios", () => {
  it("fit the backend's limits and name only demo personas", () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    for (const s of SCENARIOS) {
      expect(s.personas.length).toBeGreaterThan(1);
      expect(s.personas.length).toBeLessThanOrEqual(4);
      expect(s.ask.length).toBeGreaterThanOrEqual(3);
      expect(s.ask.length).toBeLessThanOrEqual(300);
      for (const p of s.personas) expect(PEOPLE).toContain(p.id);
      // Each one contrasts access: someone gets an answer and someone does not.
      expect(new Set(s.personas.map((p) => p.expect)).size).toBe(2);
    }
  });
});
