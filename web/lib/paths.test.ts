import { describe, expect, it } from "vitest";
import { docPath } from "./paths";

describe("docPath", () => {
  it("splits system, container and passages, keeping citation order without repeats", () => {
    const path = docPath([
      "Drive / Ventas / Mirador del Parque / row 2",
      "Drive / Ventas / Mirador del Parque / row 1",
      "Drive / Ventas / Mirador del Parque / row 2",
    ]);
    expect(path).toEqual({
      system: "drive",
      systemName: "Drive",
      container: ["Ventas", "Mirador del Parque"],
      passages: ["row 2", "row 1"],
    });
  });

  it("knows each source system and keeps an unknown one by name", () => {
    expect(docPath(["Gmail / ventas@casaprado.example (bandeja compartida) / message 1"])).toMatchObject({
      system: "gmail",
      container: ["ventas@casaprado.example (bandeja compartida)"],
      passages: ["message 1"],
    });
    expect(docPath(["Slack / #ventas / message 3"]).system).toBe("slack");
    expect(docPath(["HubSpot / Pipeline Preventa / part 1"]).system).toBe("hubspot");
    expect(docPath(["Notion / Wiki / part 1"])).toMatchObject({ system: "other", systemName: "Notion" });
  });

  it("treats a location without a passage as all container", () => {
    expect(docPath(["Drive / a"])).toEqual({
      system: "drive",
      systemName: "Drive",
      container: ["a"],
      passages: [],
    });
  });
});
