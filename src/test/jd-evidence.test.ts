// @vitest-environment node
import { describe, expect, it } from "vitest";
import { auditRequirements, containsTerm, safeRewrites, applySafeRewrites, weightedOverall } from "../../supabase/functions/_shared/jd-evidence";
import { parseCV } from "../../supabase/functions/_shared/ats-parser";

describe("JD scoring and candidate-only customisation", () => {
  it("does not mistake a pipe-separated contact line for a table", () => {
    expect(parseCV("Paris | student@example.test | +33 6 12 34 56 78\nSkills\nExcel | Python | Tableau").formatting.hasTables).toBe(false);
    expect(parseCV("A | B | C\nD | E | F\nG | H | I").formatting.hasTables).toBe(true);
  });
  it("does not treat JavaScript as Java or C++ as C", () => {
    expect(containsTerm("JavaScript C++ C#", "Java")).toBe(false);
    expect(containsTerm("JavaScript C++ C#", "C")).toBe(false);
    expect(containsTerm("C++ developer", "C++")).toBe(true);
  });
  it("does not conflate JavaScript with TypeScript or SQL with MySQL", () => {
    expect(containsTerm("JavaScript and MySQL", "TypeScript")).toBe(false);
    expect(containsTerm("JavaScript and MySQL", "SQL")).toBe(false);
  });
  it("gives an evidenced semantic match 75% credit", () => {
    const result = auditRequirements("Managed budgets for events.", "Budget management required.", [{ keyword: "Budget management", jdQuote: "Budget management required.", cvQuote: "Managed budgets for events.", matchType: "semantic" }]);
    expect(result.score).toBe(75);
  });
  it("rejects a made-up CV citation", () => {
    expect(auditRequirements("Organised events.", "Python required.", [{ keyword: "Python", jdQuote: "Python required.", cvQuote: "Built Python models.", matchType: "semantic" }]).score).toBe(0);
  });
  it("retains genuine evidence when a model mislabels semantic wording as exact", () => {
    expect(auditRequirements("Prepared weekly campaign reports using Excel.", "Prepare weekly campaign reports required.", [{ keyword: "Prepare weekly campaign reports", jdQuote: "Prepare weekly campaign reports required.", cvQuote: "Prepared weekly campaign reports using Excel.", matchType: "exact" }]).score).toBe(75);
  });
  it("weights required skills above preferred skills", () => {
    const result = auditRequirements("Used Excel for reporting.", "Python required. Excel preferred.", [
      { keyword: "Python", jdQuote: "Python required.", cvQuote: "", matchType: "missing" },
      { keyword: "Excel", jdQuote: "Excel preferred.", cvQuote: "Used Excel for reporting.", matchType: "exact", importance: "critical" },
    ]);
    expect(result.score).toBe(25);
  });
  it("does not give keyword stuffing full proficiency credit", () => {
    expect(auditRequirements("Skills: Python", "Python required.", [{ keyword: "Python", jdQuote: "Python required.", cvQuote: "", matchType: "exact" }]).score).toBe(25);
  });
  it("excludes invented requirements", () => {
    expect(auditRequirements("Used Excel for reporting.", "Excel required.", [{ keyword: "Python", jdQuote: "Python required.", matchType: "missing" }]).score).toBeNull();
  });
  it("resolves model disagreement conservatively", () => {
    const row = { keyword: "Excel", jdQuote: "Excel required.", cvQuote: "Used Excel for reporting." };
    expect(auditRequirements("Used Excel for reporting.", "Excel required.", [{ ...row, matchType: "exact" }, { ...row, matchType: "transferable" }]).score).toBe(40);
  });
  it("recomputes overall after JD matching using 35/20/20/15/10 weights", () => {
    expect(weightedOverall({ keywordMatch: 0, atsCompatibility: 100, recruiterAppeal: 100, impactClarity: 100, formatScore: 100 })).toBe(65);
  });
  it("rejects fabricated metrics, placeholders and missing JD skills in rewrites", () => {
    const cv = "Created Excel reports for weekly reviews.";
    const rows = ["Created Python reports for weekly reviews.", "Created Excel reports and saved 20%.", "Created Excel reports and saved [X%]."].map(after => ({ context: "Experience", before: cv, after }));
    expect(safeRewrites(cv, rows, ["Python"])).toEqual([]);
  });
  it("keeps candidate facts and applies only exact original excerpts", () => {
    const cv = "Assisted with Excel reporting for 12 events.\nEducation: SKEMA";
    const rewrites = safeRewrites(cv, [{ context: "Experience — prioritise reporting", before: "Assisted with Excel reporting for 12 events.", after: "Supported Excel reporting across 12 events." }]);
    expect(applySafeRewrites(cv, rewrites)).toBe("Supported Excel reporting across 12 events.\nEducation: SKEMA");
  });
});