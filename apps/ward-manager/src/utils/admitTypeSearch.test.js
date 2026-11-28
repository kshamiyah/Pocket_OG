import { describe, expect, it } from "vitest";
import { pickBestAdmit, searchAdmitSuggestions } from "./admitTypeSearch";

describe("searchAdmitSuggestions", () => {
  const ctx = { flags: [], epidural: false, rom: { on: false } };

  it("finds risks and extras in one list", () => {
    expect(searchAdmitSuggestions("pet", ctx)[0]?.kind).toBe("risk");
    expect(searchAdmitSuggestions("epidural", ctx).some(h => h.id === "epidural")).toBe(true);
    expect(searchAdmitSuggestions("rom", ctx).some(h => h.id === "srom")).toBe(true);
    expect(searchAdmitSuggestions("meconium", ctx).some(h => h.id === "liquor-Thick meconium")).toBe(true);
  });

  it("pickBestAdmit resolves epidural and PET", () => {
    expect(pickBestAdmit("epidural", ctx)?.id).toBe("epidural");
    expect(pickBestAdmit("pet", ctx)?.value).toBe("Pre-eclampsia");
  });
});