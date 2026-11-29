import { describe, expect, it } from "vitest";
import { canAddCustomRisk, isAdmitPhraseText, pickBestRisk, searchRiskFlags } from "./riskSearch";

describe("searchRiskFlags", () => {
  it("maps common abbreviations", () => {
    expect(searchRiskFlags("gdm").map(r => r.value)).toContain("Diabetic-GDM");
    expect(searchRiskFlags("gdm").map(r => r.value)).toContain("Diabetic-GDM diet");
    expect(searchRiskFlags("pih")[0]?.value).toBe("Hypertensive");
    expect(searchRiskFlags("pet")[0]?.value).toBe("Pre-eclampsia");
    expect(searchRiskFlags("iugr")[0]?.value).toBe("FGR");
    expect(searchRiskFlags("t1dm")[0]?.value).toBe("Diabetic-T1");
  });

  it("omits already selected", () => {
    expect(searchRiskFlags("pet", ["Pre-eclampsia"])).toHaveLength(0);
  });

  it("pickBestRisk resolves unambiguous tokens", () => {
    expect(pickBestRisk("pet")).toBe("Pre-eclampsia");
    expect(pickBestRisk("pih")).toBe("Hypertensive");
    expect(pickBestRisk("fgr")).toBe("FGR");
  });

  it("pickBestRisk returns null when gdm is ambiguous", () => {
    expect(pickBestRisk("gdm")).toBe(null);
  });

  it("canAddCustomRisk allows handover-only text, not catalogue matches", () => {
    expect(canAddCustomRisk("ICP", [])).toBe(true);
    expect(canAddCustomRisk("pet", [])).toBe(false);
    expect(canAddCustomRisk("gdm", [])).toBe(false);
    expect(canAddCustomRisk("ICP", ["ICP"])).toBe(false);
  });

  it("rejects admit-style lines (use phrase parse on quick admit)", () => {
    expect(canAddCustomRisk("P1 36+4 spont 5cm 1200 no synto 6/10 epi", [])).toBe(false);
  });

  it("does not treat catalogue flags as leftover admit phrases, even with spaces", () => {
    expect(isAdmitPhraseText("Diabetic-GDM diet")).toBe(false);
    expect(isAdmitPhraseText("GBS previous baby")).toBe(false);
    expect(isAdmitPhraseText("P1 36+4 spont 5cm")).toBe(true);
  });
});