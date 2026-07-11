import { describe, expect, it } from "vitest";
import { trainingRecordings } from "../server/catalog";
import { createStatusWorkbookFile } from "../server/tools/trainingTools";

describe("training tools", () => {
  it("creates an Excel-compatible status file", () => {
    const workbook = createStatusWorkbookFile({
      name: "Asha",
      sapid: "123456",
      learnerType: "new_joiner",
      requirementSummary: "Smoke test",
      completedRecordingIds: ["TD-001"]
    });
    expect(workbook.filename).toContain("123456_Asha");
    expect(workbook.filename.endsWith(".xls")).toBe(true);
  });

  it("marks every SharePoint recording as common for all users", () => {
    expect(trainingRecordings()).toHaveLength(6);
    expect(trainingRecordings().every((recording) => recording.audience.includes("all"))).toBe(true);
  });
});
