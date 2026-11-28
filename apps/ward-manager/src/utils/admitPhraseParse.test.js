import { describe, expect, it } from "vitest";
import { applyPhraseToCard, parseAdmitPhrase, recoverBedIfPhraseMistake, shouldTryPhraseParse } from "./admitPhraseParse";
import { emptyCard } from "./quickHandover";

describe("shouldTryPhraseParse", () => {
  it("allows multi-token and gest shorthand", () => {
    expect(shouldTryPhraseParse("gdm")).toBe(false);
    expect(shouldTryPhraseParse("p1 36+4")).toBe(true);
    expect(shouldTryPhraseParse("364")).toBe(true);
  });
});

describe("parseAdmitPhrase", () => {
  it("parses a typical handover line", () => {
    const { actions } = parseAdmitPhrase("p1 svd 36+4 spont 5cm 1200 no synto 6/10 epidural gdm", { flags: [] });
    expect(actions.some(a => a.type === "parity" && a.value === "Para 1")).toBe(true);
    expect(actions.some(a => a.type === "gest" && a.digits === "364")).toBe(true);
    expect(actions.some(a => a.type === "onset" && a.value === "Spontaneous")).toBe(true);
    expect(actions.some(a => a.type === "ve" && a.dil === 5 && a.hhmm === "1200")).toBe(true);
    expect(actions.some(a => a.type === "synto" && a.on === false)).toBe(true);
    expect(actions.some(a => a.type === "contractions" && a.n === 6)).toBe(true);
    expect(actions.some(a => a.type === "cmd" && a.id === "epidural")).toBe(true);
    expect(actions.some(a => a.type === "risk" && a.value.startsWith("Diabetic-GDM"))).toBe(true);
  });

  it("parses epi shorthand as epidural", () => {
    const { actions } = parseAdmitPhrase("p1 36+4 spont 5cm 1200 no synto 6/10 epi", { flags: [] });
    expect(actions.some(a => a.type === "cmd" && a.id === "epidural")).toBe(true);
  });
});

describe("recoverBedIfPhraseMistake", () => {
  const NOW = new Date("2025-06-15T14:00:00").getTime();

  it("re-parses a handover line stored as a custom risk", () => {
    const line = "P1 36+4 spont 5cm 1200 no synto 6/10 epi";
    const bed = {
      id: "b1",
      bedNumber: "4",
      riskFlags: [line],
      ves: [],
      ctgLog: [],
      observations: {},
    };
    const fixed = recoverBedIfPhraseMistake(bed, NOW);
    expect(fixed.parity).toBe("Para 1");
    expect(fixed.gestation).toBe("36+4");
    expect(fixed.riskFlags).not.toContain(line);
    expect(fixed.ves?.[0]?.dilation).toBe(5);
    expect(fixed.analgesia).toBe("Epidural");
    expect(fixed.labourStage).toBe("Active first stage");
  });
});

describe("applyPhraseToCard", () => {
  it("fills card from actions", () => {
    const { actions } = parseAdmitPhrase("p0 403 no synto 4/10", { flags: [] });
    const { card } = applyPhraseToCard(emptyCard(), actions);
    expect(card.parity).toBe("Para 0");
    expect(card.gestDigits).toBe("403");
    expect(card.contractions).toBe(4);
    expect(card.oxy.on).toBe(false);
  });
});