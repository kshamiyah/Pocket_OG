// Safety gaps closed after the guideline audit. Each block names its source.

import { describe, it, expect } from "vitest"
import { computeAlerts } from "./wardAlerts.js"
import { addBedTask, currentOxytocin, declineAlert, fixAlert, fixLabel, obsProblem, recordObs, sameAsLastCTG, stampObs } from "./bedModel.js"
import { applyReviews, compareTriage, triageBed, triageWard } from "./triage.js"
import { generateHandover } from "./handoverText.js"
import { UNIT_DEFAULTS } from "../data/unitSettings.js"

const MIN  = 60 * 1000
const HOUR = 60 * MIN
const NOW  = new Date("2024-06-01T12:00:00Z").getTime()
const t = msAgo => new Date(NOW - msAgo).toISOString()
const ids = b => computeAlerts(b, NOW).map(a => a.id)
const sev = (b, id) => computeAlerts(b, NOW).find(a => a.id === id)?.severity

function bed(overrides = {}) {
  return {
    id: "b1", bedNumber: "1", parity: "Para 0", gestation: "39+2",
    labourStage: "Latent", analgesia: "None", riskFlags: [],
    ves: [], oxytocinLog: [], ctgLog: [],
    observations: { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastTemp: t(10 * MIN) },
    ...overrides,
  }
}
const active = (o = {}) => bed({
  labourStage: "Active first stage", activeFirstStageStartTime: t(HOUR),
  ves: [{ id: "v", time: t(30 * MIN), dilation: 5 }], ...o,
})
const ctg = (classification, minsAgo = 5, extra = {}) => ({ id: "c", time: t(minsAgo * MIN), classification, ...extra })

describe("CTG alerts in latent labour and induction (NG229)", () => {
  it("acts on a suspicious CTG logged in the latent phase", () => {
    expect(ids(bed({ ctgLog: [ctg("suspicious")] }))).toContain("ctg-suspicious")
  })
  it("acts on a pathological CTG logged in the latent phase", () => {
    expect(sev(bed({ ctgLog: [ctg("pathological")] }), "ctg-pathological")).toBe("urgent")
  })
  it("does not nag for a CTG in latent labour without oxytocin", () => {
    expect(ids(bed({ riskFlags: ["Previous LSCS"] }))).not.toContain("ctg-not-documented")
  })
  it("asks for a CTG once oxytocin is running, even before established labour", () => {
    const b = bed({ modeOfOnset: "Induced", oxytocinLog: [{ id: "o", startTime: t(HOUR), dose: 4, lastIncrementTime: t(10 * MIN) }] })
    expect(ids(b)).toContain("ctg-not-documented")
  })
})

describe("under 28+0 weeks", () => {
  const early = (g, o = {}) => active({ gestation: g, ves: [{ id: "v", time: t(5 * HOUR), dilation: 5 }], ...o })
  it("shows a scope note instead of going silent", () => {
    expect(ids(early("26+0"))).toContain("under-28")
  })
  it("still runs the preterm bundle (NG25)", () => {
    const a = ids(early("26+0"))
    expect(a).toContain("preterm-steroids")
    expect(a).toContain("preterm-mgso4")
    expect(a).toContain("iap-preterm")
  })
  it("still flags abnormal maternal observations", () => {
    expect(ids(early("26+0", { observations: { pulseValue: "130" } }))).toContain("tachycardia")
  })
  it("does not apply labour-progress or CTG rules", () => {
    const a = ids(early("26+0", { ctgLog: [ctg("pathological")] }))
    expect(a).not.toContain("ve-overdue")
    expect(a).not.toContain("ctg-pathological")
  })
  it("uses the NG25 'discuss' wording at 22 to 23 weeks", () => {
    const b = early("23+3")
    expect(sev(b, "preterm-steroids")).toBe("warning")
    expect(sev(b, "preterm-mgso4")).toBe("warning")
    expect(ids(b)).not.toContain("preterm-tocolysis")
  })
})

describe("after birth: maternal safety alerts continue", () => {
  const delivered = (o = {}) => bed({ delivery: { time: t(HOUR), mode: "SVD", ebl: 300 }, ...o })
  it("keeps quiet for a well woman and sits in the delivered list", () => {
    expect(ids(delivered())).toEqual([])
    expect(triageBed(delivered(), NOW).tier).toBe("delivered")
  })
  it("flags tachycardia and moves her back into 'needs you'", () => {
    const b = delivered({ observations: { pulseValue: "128" } })
    expect(ids(b)).toContain("tachycardia")
    expect(triageBed(b, NOW).tier).toBe("urgent")
  })
  it("flags major and minor PPH (RCOG GTG52)", () => {
    expect(sev(delivered({ delivery: { time: t(HOUR), mode: "SVD", ebl: 1200 } }), "pph")).toBe("urgent")
    expect(sev(delivered({ delivery: { time: t(HOUR), mode: "SVD", ebl: 600 } }), "pph")).toBe("warning")
  })
  it("PPH Reviewed is time-limited: quiet for an hour, then back", () => {
    const b = delivered({ delivery: { time: t(2 * HOUR), mode: "SVD", ebl: 1200 } })
    const soon = { ...b, ...fixAlert(b, "pph", t(20 * MIN)) }
    expect(triageBed(soon, NOW).alerts.find(a => a.id === "pph").severity).toBe("info")
    const later = { ...b, ...fixAlert(b, "pph", t(70 * MIN)) }
    expect(triageBed(later, NOW).alerts.find(a => a.id === "pph").severity).toBe("urgent")
  })
  it("drops labour rules, CTG and preterm prompts", () => {
    const b = delivered({ gestation: "30+0", riskFlags: ["GBS+"], ctgLog: [ctg("pathological")] })
    const a = ids(b)
    expect(a).not.toContain("ctg-pathological")
    expect(a).not.toContain("gbs-iap")
    expect(a).not.toContain("preterm-steroids")
  })
  it("puts postnatal alerts in the handover", () => {
    const b = delivered({ delivery: { time: t(HOUR), mode: "SVD", ebl: 1200 } })
    expect(generateHandover({ b1: b }, null, NOW, { detail: "full" })).toMatch(/!! Major PPH/)
    expect(generateHandover({ b1: b }, null, NOW)).toMatch(/Plan: !! PPH/)
  })
})

describe("observation values are never erased by a one-tap check", () => {
  const withBP = () => active({ observations: { lastPulse: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), lastBP: t(40 * MIN), bpSystolic: "165", bpDiastolic: "112", bpAt: t(40 * MIN) } })
  it("stamping obs done keeps a severe BP alerting", () => {
    const b = withBP()
    const after = { ...b, ...stampObs(b, t(0)) }
    expect(after.observations.bpSystolic).toBe("165")
    expect(ids(after)).toContain("bp-severe")
  })
  it("All normal also stamps BGL when she is diabetic", () => {
    const b = active({ riskFlags: ["Diabetic-GDM diet"], observations: {} })
    const after = { ...b, ...stampObs(b, t(0)) }
    expect(after.observations.lastBGL).toBe(t(0))
    expect(ids(after)).not.toContain("bgl-never")
    expect(ids(after)).not.toContain("bgl-due")
  })
  it("All normal does not invent a BGL stamp when she is not diabetic", () => {
    const after = { ...active({ observations: {} }), ...stampObs(active({ observations: {} }), t(0)) }
    expect(after.observations.lastBGL).toBeUndefined()
  })
  it("adds a VBG task onto the bed", () => {
    const b = active()
    const added = addBedTask(b, "VBG", t(0))
    expect(added.task.text).toBe("VBG")
    expect(added.updates.tasks).toHaveLength(1)
    expect(addBedTask(b, "  ")).toBeNull()
  })
  it("the alert says how old the reading is and asks for a recheck after 30 min (NG133 1.7.3)", () => {
    const a = computeAlerts(withBP(), NOW).find(x => x.id === "bp-severe")
    expect(a.title).toMatch(/40m ago/)
    expect(a.title).toMatch(/recheck now/)
  })
  it("a newer normal value replaces it", () => {
    const b = withBP()
    const after = { ...b, ...recordObs(b, t(0), { bp: ["138", "88"] }) }
    expect(ids(after)).not.toContain("bp-severe")
  })
  it("a backdated value does not overwrite a newer one", () => {
    const b = withBP()
    const after = { ...b, ...recordObs(b, t(60 * MIN), { bp: ["120", "80"] }) }
    expect(after.observations.bpSystolic).toBe("165")
  })
})

describe("a repeat pulse confirms the first (NG235 1.8.20)", () => {
  it("recording twice keeps the earlier reading and turns red if both are over 120", () => {
    const b0 = active({ observations: { lastBP: t(5 * MIN), lastTemp: t(5 * MIN), lastRR: t(5 * MIN) } })
    const b1 = { ...b0, ...recordObs(b0, t(25 * MIN), { pulse: "126" }) }
    const b2 = { ...b1, ...recordObs(b1, t(5 * MIN), { pulse: "124" }) }
    expect(b2.observations.pulsePrev).toBe("126")
    expect(sev(b2, "tachycardia")).toBe("urgent")
  })
})

describe("respiratory rate (NG255 table 1; NG235 1.8.20)", () => {
  const rrBed = v => active({ observations: { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), rrValue: v, rrAt: t(10 * MIN) } })
  it("25 or more is urgent", () => expect(sev(rrBed("26"), "rr-high")).toBe("urgent"))
  it("21 to 24 is a warning", () => expect(sev(rrBed("22"), "rr-high")).toBe("warning"))
  it("under 9 is urgent", () => expect(sev(rrBed("8"), "rr-low")).toBe("urgent"))
  it("16 is not flagged", () => expect(ids(rrBed("16")).filter(i => i.startsWith("rr-"))).toEqual([]))
})

describe("oxytocin stop, hold and safety (NG235 1.8.54 to 1.8.56)", () => {
  const ox = (dose, minsAgo = 40, extra = {}) => ({ id: "o" + dose, startTime: t(minsAgo * MIN), dose, lastIncrementTime: t(minsAgo * MIN), ...extra })
  it("tells you to stop oxytocin when the CTG is pathological", () => {
    expect(sev(active({ oxytocinLog: [ox(6)], ctgLog: [ctg("pathological")] }), "oxytocin-stop-pathological")).toBe("urgent")
    // One alert for one problem: the review alert waits until the stop is logged.
    expect(ids(active({ oxytocinLog: [ox(6)], ctgLog: [ctg("pathological")] }))).not.toContain("ctg-pathological")
    expect(ids(active({ oxytocinLog: [ox(6), { ...ox(0), stopped: true }], ctgLog: [ctg("pathological")] }))).toContain("ctg-pathological")
  })
  it("no increment prompt while the CTG is suspicious", () => {
    expect(ids(active({ oxytocinLog: [ox(6)], ctgLog: [ctg("suspicious")] }))).not.toContain("oxytocin-increment")
  })
  it("no increment prompt with 5 or more contractions; says reduce or stop", () => {
    const b = active({ oxytocinLog: [ox(6)], ves: [{ id: "v", time: t(10 * MIN), dilation: 5, contractions: 5 }] })
    expect(ids(b)).not.toContain("oxytocin-increment")
    expect(computeAlerts(b, NOW).find(a => a.id === "hyperstim").title).toMatch(/reduce or stop oxytocin/)
  })
  it("no increment prompt while the dose is held", () => {
    const n = [ctg("normal", 10)]
    expect(ids(active({ oxytocinLog: [ox(6)], ctgLog: n }))).toContain("oxytocin-increment")
    expect(ids(active({ oxytocinLog: [ox(6)], ctgLog: n, oxytocinHeld: true }))).not.toContain("oxytocin-increment")
  })
  it("a stopped infusion is not running", () => {
    const b = active({ oxytocinLog: [ox(6, 90), ox(0, 30, { stopped: true })], ctgLog: [ctg("pathological")] })
    expect(currentOxytocin(b)).toBeNull()
    expect(ids(b)).not.toContain("oxytocin-stop-pathological")
    expect(ids(b)).not.toContain("oxytocin-increment")
  })
})

describe("low blood pressure and temperature (NICE NG255 table 1)", () => {
  const withObs = o => active({ observations: { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastTemp: t(10 * MIN), ...o } })
  it("systolic 90 or less is urgent", () => {
    expect(sev(withObs({ bpSystolic: "88", bpDiastolic: "50" }), "bp-low")).toBe("urgent")
  })
  it("systolic 91 to 100 is a warning", () => {
    expect(sev(withObs({ bpSystolic: "98", bpDiastolic: "60" }), "bp-low")).toBe("warning")
  })
  it("systolic 101 is not flagged", () => {
    expect(ids(withObs({ bpSystolic: "101", bpDiastolic: "60" }))).not.toContain("bp-low")
  })
  it("temperature under 36°C is a warning", () => {
    expect(sev(withObs({ tempValue: "35.8" }), "temp-low")).toBe("warning")
  })
})

describe("intrapartum antibiotics (NICE NG195 1.6.1, 1.6.4)", () => {
  it("prompts antibiotics for preterm labour without GBS", () => {
    expect(sev(active({ gestation: "34+2" }), "iap-preterm")).toBe("urgent")
  })
  it("uses the GBS prompt, not both, when she is also GBS+", () => {
    const a = ids(active({ gestation: "34+2", riskFlags: ["GBS+"] }))
    expect(a).toContain("gbs-iap")
    expect(a).not.toContain("iap-preterm")
  })
  it("one 'Given' clears either prompt", () => {
    const b = active({ gestation: "34+2" })
    expect(ids({ ...b, ...fixAlert(b, "iap-preterm", t(0)) })).not.toContain("iap-preterm")
  })
})

describe("PROM 24 hours: term only (NICE NG235 1.7.7)", () => {
  const prom = g => bed({ gestation: g, membranes: "SROM", membranesTime: t(25 * HOUR) })
  it("offers induction at term", () => {
    expect(ids(prom("39+0"))).toContain("prom-24h")
  })
  it("does not apply before 37+0", () => {
    expect(ids(prom("36+3"))).not.toContain("prom-24h")
  })
})

describe("ROM 48 hours: antibiotics (GL787, only when the unit switches it on)", () => {
  const ON = { ...UNIT_DEFAULTS, promAntibioticsOn: true }
  const rom = (h, o = {}) => bed({ gestation: "39+0", labourStage: "Active first stage", activeFirstStageStartTime: t(HOUR),
    ves: [{ id: "v", time: t(30 * MIN), dilation: 5 }], membranes: "SROM", membranesTime: t(h * HOUR), ...o })
  const on = b => computeAlerts(b, NOW, ON)
  it("fires at 48 hours when switched on, and is marked local", () => {
    const a = on(rom(48)).find(x => x.id === "prom-48h")
    expect(a.severity).toBe("urgent")
    expect(a.citation).toMatch(/local, not national/)
    expect(on(rom(47)).map(x => x.id)).not.toContain("prom-48h")
  })
  it("clears once antibiotics are given", () => {
    expect(on(rom(50, { gbsAntibioticsStarted: true })).map(x => x.id)).not.toContain("prom-48h")
  })
})

describe("unit settings change the local thresholds", () => {
  const U = o => ({ ...UNIT_DEFAULTS, ...o })
  const run = (b, o) => computeAlerts(b, NOW, U(o)).map(a => a.id)
  it("suspicious CTG recheck interval", () => {
    const b = bed({ ctgLog: [ctg("suspicious", 25)] })
    expect(run(b, {})).toContain("ctg-suspicious")
    expect(run(b, { suspiciousRecheckMin: 20 })).toContain("ctg-suspicious-overdue")
  })
  it("latent reassessment interval", () => {
    const b = bed({ admissionTime: t(5 * HOUR) })
    expect(run(b, {})).not.toContain("latent-reassess")
    expect(run(b, { latentReassessH: 4 })).toContain("latent-reassess")
  })
  it("ROM antibiotics: off by default (not national), hours editable when on", () => {
    const b = active({ membranes: "SROM", membranesTime: t(50 * HOUR) })
    expect(run(b, {})).not.toContain("prom-48h")
    expect(run(b, { promAntibioticsOn: true })).toContain("prom-48h")
    const b13 = active({ membranes: "SROM", membranesTime: t(13 * HOUR) })
    expect(run(b13, { promAntibioticsOn: true })).not.toContain("prom-48h")
    expect(run(b13, { promAntibioticsOn: true, promAntibioticH: 12 })).toContain("prom-48h")
  })
  it("neonatal team gestation", () => {
    const b = active({ gestation: "35+0" })
    expect(run(b, {})).not.toContain("preterm-neonatal")
    expect(run(b, { neonatalTeamUnderWk: 36 })).toContain("preterm-neonatal")
  })
  it("oxytocin maximum", () => {
    const b = active({ oxytocinLog: [{ id: "o", startTime: t(HOUR), dose: 16, lastIncrementTime: t(10 * MIN) }] })
    expect(run(b, {})).not.toContain("oxytocin-max")
    expect(run(b, { oxytocinMax: 16 })).toContain("oxytocin-max")
  })
  it("oliguria threshold", () => {
    const b = active({ observations: { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastTemp: t(10 * MIN), urineOutput: 35 } })
    expect(run(b, {})).not.toContain("oliguria")
    expect(run(b, { oliguriaMlH: 40 })).toContain("oliguria")
  })
  it("meconium wording follows the setting", () => {
    const b = active({ membranes: "SROM", membranesTime: t(HOUR), liquor: "Thin meconium" })
    const body = o => computeAlerts(b, NOW, U(o)).find(a => a.id === "mec-thin").body
    expect(body({})).toMatch(/mandatory/)
    expect(body({ meconiumCTGMandatory: false })).toMatch(/her choice/)
  })
})

describe("new risk flags", () => {
  const NICE = { ...UNIT_DEFAULTS, ctgForAll: false }
  const reasons = b => computeAlerts(b, NOW, NICE).find(a => a.id === "ctg-not-documented")?.body ?? ""
  it("a previous baby with GBS disease prompts antibiotics like GBS+ (NG195 1.6.1, GTG36 5.4)", () => {
    const a = computeAlerts(active({ riskFlags: ["GBS previous baby"] }), NOW).find(x => x.id === "gbs-iap")
    expect(a?.severity).toBe("urgent")
    expect(a.title).toMatch(/Previous baby with GBS disease/)
    // The older combined flag on saved boards behaves the same.
    expect(ids(active({ riskFlags: ["GBS previous"] }))).toContain("gbs-iap")
  })
  it("GBS in a previous pregnancy prompts antibiotics unless a 35 to 37 week swab was negative (NG195 1.6.1)", () => {
    expect(ids(active({ riskFlags: ["GBS previous pregnancy"] }))).toContain("gbs-iap")
    expect(ids(active({ riskFlags: ["GBS previous pregnancy", "GBS negative 35-37"] }))).not.toContain("gbs-iap")
    // A negative swab does not quiet a previous baby with GBS disease.
    expect(ids(active({ riskFlags: ["GBS previous baby", "GBS negative 35-37"] }))).toContain("gbs-iap")
  })
  it("GBS+ before 37+0 with waters broken but not in labour: antibiotics wait for labour (GTG36 8.1.1)", () => {
    const pprom = { gestation: "32+0", labourStage: "Latent", modeOfOnset: "PPROM", activeFirstStageStartTime: undefined,
      ves: [], membranes: "SROM", membranesTime: t(2 * HOUR), riskFlags: ["GBS+"] }
    expect(ids(bed(pprom))).not.toContain("gbs-iap")
    expect(ids(bed(pprom))).not.toContain("iap-preterm")
    expect(ids(active({ gestation: "32+0", riskFlags: ["GBS+"] }))).toContain("gbs-iap")
    // From 37+0 they start as soon as the waters break (GTG36 7.1).
    expect(ids(bed({ ...pprom, gestation: "37+1", modeOfOnset: "Spontaneous" }))).toContain("gbs-iap")
  })
  it("GBS pending no longer raises its own alert (GTG36 7.1: unknown is managed like negative)", () => {
    expect(ids(active({ riskFlags: ["GBS pending"], membranes: "SROM", membranesTime: t(2 * HOUR) })).some(id => id.startsWith("gbs"))).toBe(false)
  })
  it("suspected infection asks for antibiotics now and replaces the GBS prompt", () => {
    const a = ids(active({ riskFlags: ["GBS+", "Infection suspected"] }))
    expect(a).toContain("infection-suspected")
    expect(a).not.toContain("gbs-iap")
  })
  it("one Given clears the infection prompt", () => {
    const b = active({ riskFlags: ["Infection suspected"] })
    expect(ids({ ...b, ...fixAlert(b, "infection-suspected", t(0)) })).not.toContain("infection-suspected")
  })
  it("bleeding raises an urgent review that Reviewed clears", () => {
    const b = active({ riskFlags: ["APH"] })
    expect(sev(b, "aph")).toBe("urgent")
    expect(ids({ ...b, ...fixAlert(b, "aph", t(0)) })).not.toContain("aph")
  })
  it("baby and uterine risks count as CTG indications; diet-only GDM does not", () => {
    expect(reasons(active({ riskFlags: ["FGR"] }))).toMatch(/FGR/)
    expect(reasons(active({ riskFlags: ["Reduced fetal movements"] }))).toMatch(/Reduced movements/)
    expect(reasons(active({ riskFlags: ["Other uterine scar"] }))).toMatch(/Uterine scar/)
    expect(reasons(active({ riskFlags: ["Non-cephalic"], ves: [] }))).toMatch(/Non-cephalic/)
    expect(ids({ ...active({ riskFlags: ["Diabetic-GDM diet"] }) })).toContain("bgl-never")
    expect(computeAlerts(active({ riskFlags: ["Diabetic-GDM diet"] }), NOW, NICE).map(a => a.id)).not.toContain("ctg-not-documented")
  })
  it("pre-eclampsia gets hourly BP like hypertension", () => {
    const b = active({ riskFlags: ["Pre-eclampsia"], observations: { lastPulse: t(10 * MIN), lastBP: t(70 * MIN), lastTemp: t(10 * MIN) } })
    expect(sev(b, "bp-due")).toBe("urgent")
  })
  it("handover-only risks raise nothing", () => {
    const base = ids(active())
    expect(ids(active({ riskFlags: ["Twins", "BMI 40+", "My own note"] }))).toEqual(base)
  })
})

describe("the most dangerous problem comes first", () => {
  it("severe BP outranks the ROM review and an overdue VE", () => {
    const b = active({
      riskFlags: ["Pre-eclampsia"], membranes: "SROM", membranesTime: t(20 * HOUR),
      ves: [{ id: "v", time: t(5 * HOUR), dilation: 7 }],
      observations: { lastPulse: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), lastBP: t(10 * MIN), bpSystolic: "165", bpDiastolic: "112", bpAt: t(10 * MIN) },
    })
    expect(computeAlerts(b, NOW)[0].id).toBe("bp-severe")
  })
  it("a major PPH is not last in Needs you now", () => {
    const pph = bed({ id: "p", bedNumber: "2", delivery: { time: t(HOUR), mode: "SVD", ebl: 1200 } })
    const busy = active({ id: "x", bedNumber: "1", ves: [{ id: "v", time: t(5 * HOUR), dilation: 4 }], riskFlags: ["GBS+"] })
    const order = triageWard({ p: pph, x: busy }, NOW).map(r => r.bed.bedNumber)
    expect(order[0]).toBe("2")
  })
  it("a major PPH leads a busy ward of urgent women", () => {
    const pph = bed({ id: "p", bedNumber: "2", delivery: { time: t(HOUR), mode: "SVD", ebl: 1200 } })
    const sbp = active({ id: "s", bedNumber: "4", riskFlags: ["Pre-eclampsia"],
      observations: { lastPulse: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), lastBP: t(10 * MIN), bpSystolic: "165", bpDiastolic: "112", bpAt: t(10 * MIN) } })
    const path = active({ id: "c", bedNumber: "1", ctgLog: [ctg("pathological", 10, { baselineHR: 170 })] })
    const fever = active({ id: "f", bedNumber: "3", observations: { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastRR: t(10 * MIN), lastTemp: t(10 * MIN), temp: "38.2", tempAt: t(10 * MIN) } })
    const order = triageWard({ f: fever, s: sbp, c: path, p: pph }, NOW).map(r => r.bed.bedNumber)
    expect(order[0]).toBe("2")
    expect(order.indexOf("3")).toBeGreaterThan(order.indexOf("4"))
  })
  it("compareTriage is exported for the board", () => expect(typeof compareTriage).toBe("function"))
})

describe("Reviewed: urgent alerts can be acknowledged", () => {
  const path = (minsAgo = 10) => active({ ctgLog: [ctg("pathological", minsAgo, { baselineHR: 170 })] })
  it("offers Reviewed on a pathological CTG", () => {
    expect(fixAlert(path(), "ctg-pathological", t(0), "Dr S").reviews["ctg-pathological"]).toEqual({ at: t(0), by: "Dr S" })
  })
  it("quietens it for 30 minutes, out of Needs you now", () => {
    const b = { ...path(), ...fixAlert(path(), "ctg-pathological", t(5 * MIN), "Dr S") }
    const r = triageBed(b, NOW)
    const a = r.alerts.find(x => x.id === "ctg-pathological")
    expect(a.severity).toBe("info")
    expect(a.reviewed.by).toBe("Dr S")
    expect(r.tier).not.toBe("urgent")
  })
  it("comes back after the window if still present", () => {
    const b = { ...path(60), ...fixAlert(path(60), "ctg-pathological", t(40 * MIN)) }
    expect(applyReviews(computeAlerts(b, NOW), b, NOW).find(x => x.id === "ctg-pathological").severity).toBe("urgent")
  })
  it("comes back at once when a newer pathological CTG is logged", () => {
    const b0 = path(30)
    const b = { ...b0, ...fixAlert(b0, "ctg-pathological", t(20 * MIN)), ctgLog: [...b0.ctgLog, { id: "c2", time: t(5 * MIN), classification: "pathological" }] }
    expect(applyReviews(computeAlerts(b, NOW), b, NOW).find(x => x.id === "ctg-pathological").severity).toBe("urgent")
  })
  it("the handover says it was reviewed", () => {
    const b = { ...path(), ...fixAlert(path(), "ctg-pathological", t(5 * MIN), "Dr S") }
    expect(generateHandover({ b1: b }, null, NOW)).toMatch(/reviewed .* by Dr S/)
  })
})

describe("fever and the infection pathway (NG195 1.6.1, 1.6.4; NG25 1.8.1)", () => {
  const febrile = o => bed({ gestation: "33+2", labourStage: "Latent", observations: { lastTemp: t(10 * MIN), tempValue: "38.2", tempAt: t(10 * MIN) }, ...o })
  it("38.2°C raises the infection prompt", () => expect(sev(febrile(), "infection-suspected")).toBe("urgent"))
  it("GBS prophylaxis given does not silence it", () => expect(ids(febrile({ gbsAntibioticsStarted: true }))).toContain("infection-suspected"))
  it("tocolysis prompt warns that infection may contraindicate it", () => {
    expect(computeAlerts(febrile(), NOW).find(a => a.id === "preterm-tocolysis").title).toMatch(/infection may contraindicate/)
  })
})

describe("magnesium sulfate in severe pre-eclampsia or eclampsia (NG133 1.8)", () => {
  const severe = { lastPulse: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), lastBP: t(10 * MIN), bpSystolic: "165", bpDiastolic: "105", bpAt: t(10 * MIN) }
  it("pre-eclampsia with severe BP prompts 'consider magnesium sulfate'", () => {
    const b = active({ riskFlags: ["Pre-eclampsia"], observations: severe })
    expect(sev(b, "mgso4-severe-pet")).toBe("urgent")
  })
  it("severe BP without pre-eclampsia ticked does not", () => {
    expect(ids(active({ observations: severe }))).not.toContain("mgso4-severe-pet")
  })
  it("pre-eclampsia with low urine output prompts too", () => {
    const b = active({ riskFlags: ["Pre-eclampsia"], observations: { ...severe, bpSystolic: "140", bpDiastolic: "90", urineOutput: 20 } })
    expect(ids(b)).toContain("mgso4-severe-pet")
  })
  it("clears with Assessed, or when magnesium is already running", () => {
    const b = active({ riskFlags: ["Pre-eclampsia"], observations: severe })
    expect(ids({ ...b, ...fixAlert(b, "mgso4-severe-pet", t(0)) })).not.toContain("mgso4-severe-pet")
    expect(ids({ ...b, mgso4Given: true })).not.toContain("mgso4-severe-pet")
  })
  it("eclampsia prompts 'give' even after birth, and outranks severe BP", () => {
    const b = bed({ riskFlags: ["Eclampsia"], delivery: { time: t(HOUR), mode: "SVD" }, observations: severe })
    const a = computeAlerts(b, NOW)
    expect(a[0].id).toBe("mgso4-eclampsia")
    expect(ids({ ...b, ...fixAlert(b, "mgso4-eclampsia", t(0)) })).not.toContain("mgso4-eclampsia")
  })
})

describe("GBS positive with ruptured membranes: offer immediate birth (NG207 1.2.12, 1.2.16)", () => {
  const rom = (o = {}) => bed({ labourStage: "Latent", gestation: "38+0", riskFlags: ["GBS+"], membranes: "SROM", membranesTime: t(30 * MIN), ...o })
  it("fires as soon as the waters break, not at 24 hours", () => expect(sev(rom(), "gbs-prom-birth")).toBe("urgent"))
  it("also from 34+0 preterm", () => expect(ids(rom({ gestation: "34+2" }))).toContain("gbs-prom-birth"))
  it("not under 34+0", () => expect(ids(rom({ gestation: "33+6" }))).not.toContain("gbs-prom-birth"))
  it("not for GBS in a previous pregnancy only (NICE: positive test this pregnancy)", () =>
    expect(ids(rom({ riskFlags: ["GBS previous pregnancy"] }))).not.toContain("gbs-prom-birth"))
  it("not once in established labour, or with an induction under way", () => {
    expect(ids(rom({ labourStage: "Active first stage", activeFirstStageStartTime: t(10 * MIN) }))).not.toContain("gbs-prom-birth")
    expect(ids(rom({ modeOfOnset: "Induced", inductionStartTime: t(10 * MIN) }))).not.toContain("gbs-prom-birth")
  })
  it("clears with Offered", () => {
    const b = rom()
    expect(ids({ ...b, ...fixAlert(b, "gbs-prom-birth", t(0)) })).not.toContain("gbs-prom-birth")
  })
})

describe("handover detail", () => {
  it("shows when a treatment was given, the CTG trend, and why oxytocin stopped", () => {
    const b = active({
      id: "h", bedNumber: "5", riskFlags: ["GBS+"],
      ...fixAlert(active(), "gbs-iap", t(90 * MIN), "Dr S"),
      ctgLog: [ctg("normal", 120), ctg("suspicious", 60), { ...ctg("pathological", 10), comment: "Discussed with reg" }],
      oxytocinLog: [{ id: "o1", startTime: t(3 * HOUR), dose: 6, lastIncrementTime: t(2 * HOUR) }, { id: "o2", startTime: t(10 * MIN), dose: 0, stopped: true, stopReason: "Pathological CTG" }],
    })
    const text = generateHandover({ h: b }, null, NOW, { detail: "full" })
    expect(text).toMatch(/Intrapartum antibiotics given 10:30 ✓/)
    expect(text).toMatch(/CTG: normal 10:00 > suspicious 11:00 > pathological 11:50 \(Discussed with reg\)/)
    expect(text).toMatch(/Oxytocin stopped 11:50: Pathological CTG/)
  })
})


describe("fixes from the second shift test", () => {
  it("stop-oxytocin alert is an action, not a snooze", () => {
    expect(fixLabel("oxytocin-stop-pathological")).toBe("Stop oxytocin")
  })
  it("a severe BP keeps the magnesium prompt up after a lower repeat, until Assessed", () => {
    const b0 = active({ riskFlags: ["Pre-eclampsia"], observations: { lastPulse: t(5 * MIN), lastTemp: t(5 * MIN), lastRR: t(5 * MIN) } })
    const b1 = { ...b0, ...recordObs(b0, t(40 * MIN), { bp: ["165", "110"] }) }
    const b2 = { ...b1, ...recordObs(b1, t(5 * MIN), { bp: ["150", "100"] }) }
    expect(ids(b2)).toContain("mgso4-severe-pet")
    expect(b2.observations.bpWorst).toMatchObject({ sys: 165, dia: 110 })
    expect(ids({ ...b2, ...fixAlert(b2, "mgso4-severe-pet", t(0)) })).not.toContain("mgso4-severe-pet")
  })
  it("consider prompts can be answered Not given, and the handover says so", () => {
    const b = active({ gestation: "30+2" })
    const after = { ...b, ...declineAlert("preterm-mgso4", t(0), "Dr S") }
    expect(ids(after)).not.toContain("preterm-mgso4")
    expect(generateHandover({ x: { ...after, id: "x", bedNumber: "1" } }, null, NOW)).toMatch(/MgSO4 \(neuroprotection\): not given/)
  })
  it("implausible obs are refused", () => {
    expect(obsProblem("temp", "383")).toMatch(/looks wrong/)
    expect(obsProblem("rr", "220")).toMatch(/looks wrong/)
    expect(obsProblem("bp", ["80", "120"])).toMatch(/higher than diastolic/)
    expect(obsProblem("pulse", "88")).toBeNull()
  })
})

describe("CTG unchanged (one tap after a normal graded review)", () => {
  const graded = (cls = "normal", o = {}) => ({ id: "g1", time: t(60 * MIN), classification: cls, baselineHR: 140, variability: "5-25", decelerations: "none", accelerations: true, contractionsPerTen: 3, ...o })
  it("copies the last graded features to a new time and grades it normal", () => {
    const e = sameAsLastCTG(active({ ctgLog: [graded()] }), t(0), 2)
    expect(e).toMatchObject({ classification: "normal", baselineHR: 140, contractionsPerTen: 2, time: t(0), sameAsLast: true })
  })
  it("never carries the contraction count over (Mrs A: 3 in 10 copied would hide the oxytocin dose review)", () => {
    expect(sameAsLastCTG(active({ ctgLog: [graded()] }), t(0)).contractionsPerTen).toBeUndefined()
    const b = active({
      ves: [{ id: "v", time: t(70 * MIN), dilation: 5, contractions: 2, membranes: "AROM" }],
      ctgLog: [graded("normal", { time: t(71 * MIN) })],
      oxytocinLog: [{ id: "o", startTime: t(35 * MIN), dose: 2, lastIncrementTime: t(35 * MIN) }],
    })
    const after = { ...b, ctgLog: [...b.ctgLog, sameAsLastCTG(b, t(0), 2)] }
    expect(ids(after)).toContain("oxytocin-increment")
    const atTarget = { ...b, ctgLog: [...b.ctgLog, sameAsLastCTG(b, t(0), 4)] }
    expect(ids(atTarget)).not.toContain("oxytocin-increment")
  })
  it("is not offered with no graded review, or after a suspicious one, or after a clinician override", () => {
    expect(sameAsLastCTG(active({ ctgLog: [] }), t(0))).toBeNull()
    expect(sameAsLastCTG(active({ ctgLog: [graded("suspicious")] }), t(0))).toBeNull()
    expect(sameAsLastCTG(active({ ctgLog: [graded("normal", { clinicianOverride: true })] }), t(0))).toBeNull()
  })
  it("is not offered when the copy would no longer grade normal (20 bpm rise in the active second stage)", () => {
    const b = active({ labourStage: "Active second stage", ctgLog: [graded("normal", { id: "a", baselineHR: 125, time: t(3 * HOUR) }), graded("normal", { id: "b", baselineHR: 145 })] })
    expect(sameAsLastCTG(b, t(0))).toBeNull()
  })
})

describe("delay in the first stage: suspected, diagnosed, confirmed (NG235 1.8.42 to 1.8.50)", () => {
  const ve = (id, hAgo, cm, o = {}) => ({ id, time: t(hAgo * HOUR), dilation: cm, membranes: "Intact", ...o })
  const lab = (ves, o = {}) => active({ activeFirstStageStartTime: t(9 * HOUR), ves, ...o })
  const title = b => computeAlerts(b, NOW).find(a => a.id === "slow-progress")?.title
  it("under 2 cm in 4 hours: suspected", () => {
    expect(title(lab([ve("a", 4, 4), ve("b", 0, 5)]))).toMatch(/Delay suspected/)
  })
  it("under 1 cm at the VE 2 hours after suspicion: diagnosed, with amniotomy if intact", () => {
    const b = lab([ve("a", 6, 4), ve("b", 2, 5), ve("c", 0, 5.5)])
    expect(title(b)).toMatch(/Delay diagnosed/)
    expect(computeAlerts(b, NOW).find(a => a.id === "slow-progress").body).toMatch(/Consider amniotomy/)
  })
  it("Mrs A: no progress 2 hours after ARM is confirmed delay, obstetric review and oxytocin", () => {
    const b = lab([
      ve("1", 6 + 5 / 60, 4), ve("2", 2 + 5 / 60, 5), ve("3", 2, 5, { membranes: "AROM", membranesTime: t(2 * HOUR) }),
      ve("4", 0, 5, { membranes: "AROM", membranesTime: t(2 * HOUR) }),
    ], { armTime: t(2 * HOUR) })
    const a = computeAlerts(b, NOW).find(x => x.id === "slow-progress")
    expect(a.title).toMatch(/Delay confirmed after amniotomy/)
    expect(a.body).toMatch(/consideration of oxytocin/)
  })
})

describe("progress on oxytocin (NG235 1.8.58, 1.8.59)", () => {
  // Mrs A: delay confirmed at the last VE, oxytocin started 10 minutes later.
  // h = hours from that VE; the test clock runs at VE + h.
  const at = h => NOW - 10 * HOUR + h * HOUR
  const iso = h => new Date(at(h)).toISOString()
  const AROM = { membranes: "AROM", membranesTime: iso(-2) }
  const mrsA = (extraVEs = [], oxy) => bed({
    labourStage: "Active first stage", activeFirstStageStartTime: iso(-9), armTime: iso(-2),
    ves: [
      { id: "1", time: iso(-6 - 5 / 60), dilation: 4, membranes: "Intact" },
      { id: "2", time: iso(-2 - 5 / 60), dilation: 5, membranes: "Intact" },
      { id: "3", time: iso(-2), dilation: 5, ...AROM },
      { id: "4", time: iso(0), dilation: 5, ...AROM },
      ...extraVEs,
    ],
    ctgLog: [{ id: "c", time: iso(0), classification: "normal" }],
    oxytocinLog: oxy ?? [{ id: "o1", startTime: iso(1 / 6), dose: 2, lastIncrementTime: iso(1 / 6) }],
  })
  const has = (b, h, id) => computeAlerts(b, at(h)).some(a => a.id === id)

  it("VE is not due 2 hours after the confirming VE once oxytocin is running", () => {
    expect(has(mrsA(), 2.5, "ve-due")).toBe(false)
    expect(has(mrsA(), 2.5, "ve-overdue")).toBe(false)
  })
  it("VE falls due 4 hours after oxytocin started", () => {
    expect(has(mrsA(), 4.1, "ve-due")).toBe(false)
    const a = computeAlerts(mrsA(), at(4.2)).find(x => x.id === "ve-due")
    expect(a.citation).toMatch(/1\.8\.58/)
  })
  it("under 2 cm at the 4 hour VE on oxytocin: obstetric review about caesarean birth", () => {
    const b = mrsA([{ id: "5", time: iso(4.2), dilation: 6, ...AROM }])
    const a = computeAlerts(b, at(4.3)).find(x => x.id === "oxytocin-poor-progress")
    expect(a.severity).toBe("urgent")
    expect(a.body).toMatch(/caesarean/)
    // The delay steps no longer judge VEs taken on oxytocin.
    expect(has(b, 4.3, "slow-progress")).toBe(false)
  })
  it("2 cm or more on oxytocin: no review, then 4-hourly VEs", () => {
    const b = mrsA([{ id: "5", time: iso(4.2), dilation: 7, ...AROM }])
    expect(has(b, 4.3, "oxytocin-poor-progress")).toBe(false)
    expect(has(b, 4.3, "slow-progress")).toBe(false)
    expect(has(b, 6.3, "ve-due")).toBe(false)
    expect(has(b, 8.3, "ve-due")).toBe(true)
  })
  it("an early VE on oxytocin is not judged until 4 hours in", () => {
    const b = mrsA([{ id: "5", time: iso(2.2), dilation: 5, ...AROM }])
    expect(has(b, 2.3, "oxytocin-poor-progress")).toBe(false)
    expect(has(b, 2.3, "slow-progress")).toBe(false)
  })
  it("stopping oxytocin after the 4 hour VE keeps that VE judged as on oxytocin", () => {
    const oxy = [
      { id: "o1", startTime: iso(1 / 6), dose: 2, lastIncrementTime: iso(1 / 6) },
      { id: "o2", startTime: iso(4.5), dose: 0, stopped: true, lastIncrementTime: iso(4.5), stopReason: "Pathological CTG" },
    ]
    const b = mrsA([{ id: "5", time: iso(4.2), dilation: 6, ...AROM }], oxy)
    expect(has(b, 4.6, "oxytocin-poor-progress")).toBe(true)
    expect(has(b, 4.6, "slow-progress")).toBe(false)
  })
  it("restarted oxytocin: the VE note points to clinical assessment", () => {
    const oxy = [
      { id: "o1", startTime: iso(1 / 6), dose: 2, lastIncrementTime: iso(1 / 6) },
      { id: "o2", startTime: iso(0.5), dose: 0, stopped: true, lastIncrementTime: iso(0.5) },
      { id: "o3", startTime: iso(1), dose: 2, lastIncrementTime: iso(1) },
    ]
    const a = computeAlerts(mrsA([], oxy), at(5.1)).find(x => x.id === "ve-due")
    expect(a.citation).toMatch(/1\.8\.59/)
    expect(has(mrsA([], oxy), 4.9, "ve-due")).toBe(false)
  })
})

describe("PPH wording follows GTG52", () => {
  const d = ebl => bed({ labourStage: "Active first stage", admissionTime: t(HOUR), delivery: { mode: "SVD", time: t(30 * MIN), ebl } })
  const body = ebl => computeAlerts(d(ebl), NOW).find(a => a.id === "pph").body
  it("minor: who to alert and the first measures", () => {
    expect(body(700)).toMatch(/midwife in charge/)
    expect(body(700)).toMatch(/14-gauge/)
    expect(body(700)).toMatch(/fibrinogen/)
  })
  it("major: senior team; over 1500 mL an incident review", () => {
    expect(body(1200)).toMatch(/multidisciplinary team/)
    expect(body(1200)).not.toMatch(/incident review/)
    expect(body(1600)).toMatch(/incident review/)
  })
})

describe("after birth", () => {
  it("a fever is framed as sepsis assessment, not intrauterine infection (NG255 1.5.1)", () => {
    const b = bed({ labourStage: "Active first stage", delivery: { mode: "Em LSCS", time: t(HOUR), ebl: 300 },
      observations: { lastTemp: t(5 * MIN), tempValue: "38.3", tempAt: t(5 * MIN) } })
    const a = computeAlerts(b, NOW).find(x => x.id === "temp-38")
    expect(a.title).toMatch(/after birth: assess for sepsis/)
    expect(a.body).not.toMatch(/CTG|chorioamnionitis/)
    expect(a.citation).toMatch(/NG255/)
  })
})

describe("hourly CTG review turns amber, then red, once overdue (local)", () => {
  const b = minsAgo => active({ ctgLog: [{ id: "c", time: t(minsAgo * MIN), classification: "normal" }] })
  it("grey when due, amber at 15 minutes over, red at 30", () => {
    expect(sev(b(65), "ctg-review-due")).toBe("info")
    expect(sev(b(76), "ctg-review-due")).toBe("warning")
    expect(sev(b(91), "ctg-review-due")).toBe("urgent")
  })
  it("follows the unit settings", () => {
    const unit = { ...UNIT_DEFAULTS, ctgReviewAmberMin: 30, ctgReviewRedMin: 60 }
    expect(computeAlerts(b(91), NOW, unit).find(a => a.id === "ctg-review-due").severity).toBe("warning")
  })
})

describe("is she still here? (local)", () => {
  const stale = (o = {}) => bed({ labourStage: "Latent", admissionTime: t(4 * HOUR), observations: { lastPulse: t(4 * HOUR) }, ...o })
  it("asks after 3 hours with no entry", () => {
    expect(ids(stale())).toContain("bed-stale")
    expect(ids(stale({ admissionTime: t(2 * HOUR) }))).not.toContain("bed-stale")
  })
  it("any edit, or Still here, restarts the clock", () => {
    expect(ids(stale({ updatedAt: t(10 * MIN) }))).not.toContain("bed-stale")
    const b = stale()
    expect(fixLabel("bed-stale")).toBe("Still here")
    expect(ids({ ...b, ...fixAlert(b, "bed-stale", t(0)) })).not.toContain("bed-stale")
  })
  it("applies to delivered women too", () => {
    expect(ids(stale({ delivery: { mode: "SVD", time: t(4 * HOUR), ebl: 200 } }))).toContain("bed-stale")
  })
})

describe("PPH after a caesarean (GTG52, unit setting)", () => {
  const cs = (ebl, mode = "Em LSCS") => bed({ labourStage: "Active first stage", admissionTime: t(HOUR), delivery: { mode, time: t(30 * MIN), ebl } })
  it("defaults to 500 mL after any birth, as GTG52", () => {
    expect(sev(cs(600), "pph")).toBe("warning")
  })
  it("a unit can start at 1000 mL after caesarean only", () => {
    const unit = { ...UNIT_DEFAULTS, pphCsMl: 1000 }
    const has = (b, id) => computeAlerts(b, NOW, unit).some(a => a.id === id)
    expect(has(cs(600), "pph")).toBe(false)
    expect(has(cs(600, "SVD"), "pph")).toBe(true)
    expect(computeAlerts(cs(1200), NOW, unit).find(a => a.id === "pph")).toMatchObject({ severity: "urgent" })
    expect(computeAlerts(cs(1000), NOW, unit).find(a => a.id === "pph").citation).toMatch(/1000 mL after caesarean is local/)
  })
})

describe("PPROM oral antibiotics (GL787; NICE NG25 1.4.1)", () => {
  const pprom = (o = {}) => bed({ gestation: "31+0", labourStage: "Latent", modeOfOnset: "PPROM",
    membranes: "SROM", membranesTime: t(HOUR), ...o })
  it("prompts oral antibiotics before labour, citing GL787 and NG25", () => {
    const a = computeAlerts(pprom(), NOW).find(x => x.id === "pprom-antibiotics")
    expect(a.severity).toBe("urgent")
    expect(a.body).toMatch(/amoxicillin/)
    expect(a.citation).toMatch(/GL787.*NG25 1\.4\.1/)
  })
  it("not at term, not in established labour, not with suspected infection", () => {
    expect(ids(pprom({ gestation: "37+2" }))).not.toContain("pprom-antibiotics")
    expect(ids(pprom({ labourStage: "Active first stage", activeFirstStageStartTime: t(10 * MIN) }))).not.toContain("pprom-antibiotics")
    expect(ids(pprom({ riskFlags: ["Infection suspected"] }))).not.toContain("pprom-antibiotics")
    expect(ids(pprom({ membranes: "Intact", membranesTime: undefined }))).not.toContain("pprom-antibiotics")
  })
  it("clears with Antibiotics given or Not given", () => {
    const b = pprom()
    expect(fixLabel("pprom-antibiotics")).toBe("Antibiotics given")
    expect(ids({ ...b, ...fixAlert(b, "pprom-antibiotics", t(0)) })).not.toContain("pprom-antibiotics")
    expect(ids({ ...b, ...declineAlert("pprom-antibiotics", t(0)) })).not.toContain("pprom-antibiotics")
  })
})

describe("national, not local, wording (NG195 table 1, GTG36 9.4, 9.5; NG235 1.7.11)", () => {
  it("GBS antibiotics give the national penicillin-allergy choice, not teicoplanin", () => {
    const a = computeAlerts(active({ riskFlags: ["GBS+"] }), NOW).find(x => x.id === "gbs-iap")
    expect(a.body).toMatch(/cephalosporin/)
    expect(a.body).toMatch(/vancomycin/)
    expect(a.body).not.toMatch(/teicoplanin/)
    expect(a.citation).not.toMatch(/GL787/)
  })
  it("absent liquor no longer raises an alert", () => {
    expect(ids(active({ ves: [{ id: "v", time: t(30 * MIN), dilation: 5, membranes: "AROM", liquor: "Absent" }] }))).not.toContain("liquor-absent")
  })
  it("a previous baby with GBS disease: offer immediate birth from 37+0 when the waters break", () => {
    const rom = g => bed({ gestation: g, labourStage: "Latent", membranes: "SROM", membranesTime: t(HOUR), riskFlags: ["GBS previous baby"] })
    const a = computeAlerts(rom("38+0"), NOW).find(x => x.id === "gbs-prom-birth")
    expect(a.citation).toMatch(/NG235 1\.7\.11/)
    expect(a.body).toMatch(/previous baby/)
    expect(ids(rom("35+0"))).not.toContain("gbs-prom-birth")
  })
})

describe("shift-test safety fixes", () => {
  it("MgSO4 neuroprotection waits for established labour (NG25 1.10.2), so Not given in threatened labour cannot hide it", () => {
    const threatened = bed({ gestation: "26+4", labourStage: "Latent" })
    expect(ids(threatened)).not.toContain("preterm-mgso4")
    expect(ids(active({ gestation: "26+4" }))).toContain("preterm-mgso4")
  })
  it("pre-eclampsia Assessed comes back with a new severe BP or low urine output (NG133 1.8.3)", () => {
    const pet = { riskFlags: ["Pre-eclampsia"], mgso4PETAssessed: true, mgso4PETAssessedAt: t(60 * MIN) }
    const before = active({ ...pet, observations: { bpSystolic: "162", bpDiastolic: "112", bpAt: t(90 * MIN), bpSevereAt: t(90 * MIN) } })
    expect(ids(before)).not.toContain("mgso4-severe-pet")
    const newBP = active({ ...pet, observations: { bpSystolic: "168", bpDiastolic: "114", bpAt: t(10 * MIN), bpSevereAt: t(10 * MIN) } })
    expect(ids(newBP)).toContain("mgso4-severe-pet")
    const urine = active({ ...pet, observations: { bpSystolic: "150", bpDiastolic: "95", bpAt: t(10 * MIN), bpSevereAt: t(90 * MIN), urineOutput: 15, lastUrineCheck: t(5 * MIN) } })
    expect(ids(urine)).toContain("mgso4-severe-pet")
  })
  it("two temperatures of 37.5 or more about an hour apart are pyrexia (NG235 1.8.20)", () => {
    let b = active()
    b = { ...b, ...recordObs(b, t(70 * MIN), { temp: "37.8" }) }
    expect(sev(b, "temp-375")).toBe("warning")
    b = { ...b, ...recordObs(b, t(5 * MIN), { temp: "37.6" }) }
    expect(sev(b, "temp-375")).toBe("urgent")
    expect(computeAlerts(b, NOW).find(a => a.id === "temp-375").title).toMatch(/Pyrexia/)
  })
  it("a single 37.8 asks for a recheck after an hour", () => {
    const b = { ...active(), ...recordObs(active(), t(65 * MIN), { temp: "37.8" }) }
    expect(computeAlerts(b, NOW).find(a => a.id === "temp-375").title).toMatch(/Recheck temperature/)
  })
  it("a VE after oxytocin was stopped is not sent back through the delay steps", () => {
    const b = active({
      activeFirstStageStartTime: t(8 * HOUR),
      ves: [{ id: "a", time: t(7 * HOUR), dilation: 4 }, { id: "b", time: t(3.5 * HOUR), dilation: 5 }, { id: "c", time: t(0), dilation: 5 }],
      oxytocinLog: [{ id: "o1", startTime: t(3.25 * HOUR), dose: 2, lastIncrementTime: t(3.25 * HOUR) },
        { id: "o2", startTime: t(30 * MIN), dose: 0, stopped: true, lastIncrementTime: t(30 * MIN) }],
    })
    expect(ids(b)).not.toContain("slow-progress")
  })
  it("glucose prompts cannot be ticked off without a value", () => {
    expect(fixLabel("bgl-due")).toBeNull()
    expect(fixLabel("bgl-never")).toBeNull()
  })
  it("a VE in the latent phase restarts the reassessment clock", () => {
    const b = bed({ labourStage: "Latent", admissionTime: t(7 * HOUR), ves: [{ id: "v", time: t(HOUR), dilation: 2 }] })
    expect(ids(b)).not.toContain("latent-reassess")
  })
  it("recordObs keeps the highest pulse and temperature with times", () => {
    let b = active()
    b = { ...b, ...recordObs(b, t(60 * MIN), { pulse: "128", temp: "38.4" }) }
    b = { ...b, ...recordObs(b, t(10 * MIN), { pulse: "96", temp: "37.1" }) }
    expect(b.observations.pulseWorst).toEqual({ value: 128, at: t(60 * MIN) })
    expect(b.observations.tempWorst).toEqual({ value: 38.4, at: t(60 * MIN) })
  })
})

describe("reviewed problems stay visible (Reviewed, watching)", () => {
  it("a reviewed pathological CTG is 'watching', not on track", () => {
    const b0 = active({ ctgLog: [ctg("pathological", 5)] })
    const b = { ...b0, ...fixAlert(b0, "ctg-pathological", t(2 * MIN), "Dr S") }
    const tr = triageBed(b, NOW)
    expect(tr.tier).toBe("watching")
    expect(tr.top.id).toBe("ctg-pathological")
  })
  it("a delivered woman with a reviewed PPH is watching, not folded into delivered", () => {
    const b0 = bed({ labourStage: "Active first stage", admissionTime: t(HOUR), delivery: { mode: "SVD", time: t(30 * MIN), ebl: 1600 } })
    const b = { ...b0, ...fixAlert(b0, "pph", t(5 * MIN), "Dr S") }
    expect(triageBed(b, NOW).tier).toBe("watching")
  })
  it("watching ranks below due soon and above on track", () => {
    const watch = { bed: { bedNumber: "1" }, t: { tier: "watching", urgent: 0, warning: 0 } }
    const ok = { bed: { bedNumber: "2" }, t: { tier: "ok", urgent: 0, warning: 0 } }
    const due = { bed: { bedNumber: "3" }, t: { tier: "warning", urgent: 0, warning: 1 } }
    expect([ok, watch, due].sort(compareTriage).map(r => r.t.tier)).toEqual(["warning", "watching", "ok"])
  })
})

describe("handover: priority order, times and timeline", () => {
  const calm = active({ id: "c", bedNumber: "1" })
  const sick = active({ id: "s", bedNumber: "2", ctgLog: [ctg("normal", 120), ctg("pathological", 10)],
    oxytocinLog: [{ id: "o1", startTime: t(3 * HOUR), dose: 4, lastIncrementTime: t(HOUR) }] })
  const text = generateHandover({ c: calm, s: sick }, null, NOW, { detail: "full" })
  it("lists the sickest woman first and tags her", () => {
    expect(text.indexOf("BED 2")).toBeLessThan(text.indexOf("BED 1"))
    expect(text).toMatch(/BED 2 .*\[NEEDS YOU\]/)
  })
  it("gives a timestamped timeline and oxytocin start and last change", () => {
    expect(text).toMatch(/Timeline:/)
    expect(text).toMatch(/09:00 Oxytocin started 4 mU\/min/)
    expect(text).toMatch(/11:50 CTG normal to pathological/)
    expect(text).toMatch(/Oxytocin 4 mU\/min · started 09:00 · last change 11:00/)
  })
  it("puts the time against each observation", () => {
    const b = active({ observations: { pulseValue: "88", pulseAt: t(30 * MIN), lastPulse: t(30 * MIN) } })
    expect(generateHandover({ b }, null, NOW, { detail: "full" })).toMatch(/P 88 11:30/)
  })
  it("lists women who left the board this shift, and the IOL queue with waiting time", () => {
    const gone = { ...active({ id: "g", bedNumber: "4" }), delivery: { mode: "Em LSCS", time: t(2 * HOUR), ebl: 900 } }
    const shift = { doctorName: "O", shiftType: "night", shiftStart: t(10 * HOUR), shiftEnd: t(-2 * HOUR) }
    const out = generateHandover({ c: calm }, shift, NOW, {
      removed: [{ at: t(HOUR), bed: gone }],
      iolQueue: [{ id: "i", initials: "JB", gestWeeks: 41, gestDays: 3, indications: ["Post-dates 41+"], addedAt: t(13 * HOUR) }],
    })
    expect(out).toMatch(/LEFT THE BOARD THIS SHIFT \(1\)/)
    expect(out).toMatch(/Bed 4 .*Em LSCS 10:00, EBL 900 mL · removed 11:00/)
    expect(out).toMatch(/IOL QUEUE \(1\)/)
    expect(out).toMatch(/JB 41\+3 · Post-dates 41\+ · waiting 13h/)
  })
})

describe("handover: short by default, said the way handover is given", () => {
  const b = active({ id: "s", bedNumber: "2", riskFlags: ["Pre-eclampsia", "GBS+"], analgesia: "Epidural",
    modeOfOnset: "Induced", iolReasons: ["Pre-eclampsia / hypertension"], inductionMethod: "Dinoprostone",
    ...fixAlert(active(), "gbs-iap", t(4 * HOUR), "Dr S"),
    ctgLog: [ctg("normal", 120), ctg("pathological", 20)],
    oxytocinLog: [{ id: "o1", startTime: t(150 * MIN), dose: 6, lastIncrementTime: t(HOUR) }, { id: "o2", startTime: t(15 * MIN), dose: 0, stopped: true, stopReason: "Pathological CTG" }],
    observations: { bpSystolic: "150", bpDiastolic: "95", bpAt: t(30 * MIN), lastBP: t(30 * MIN), bpWorst: { sys: 168, dia: 114, at: t(4 * HOUR) } },
    tasks: [{ id: "x", text: "FBC", done: false }] })
  const text = generateHandover({ s: b }, null, NOW)
  it("opens with one spoken line: bed, parity, gestation, why induced, risks, analgesia, where she is", () => {
    expect(text).not.toMatch(/SBAR|\nS: |\nB: |Background:/)
    expect(text).toMatch(/\nBed 2, P0, 39\+2, induced for pre-eclampsia \/ hypertension \(Dinoprostone\), PET, GBS\+, Epidural, in active labour since 11:00, 5 cm at 11:30 {2}\[NEEDS YOU\]/)
  })
  it("then events with times (treatments included), now, and plan", () => {
    expect(text).toMatch(/\[NEEDS YOU\]\n {2}08:00 Intrapartum antibiotics given \(Dr S\)\n {2}09:30 Oxytocin started 6 mU\/min\n {2}11:40 CTG normal to pathological\n {2}11:45 Oxytocin stopped: Pathological CTG\nNow: /)
    expect(text).toMatch(/\nNow: CTG pathological 11:40 · obs: highest BP 168\/114 at 08:00/)
    expect(text).toMatch(/\nPlan: !! Pathological CTG.*to do: FBC/)
  })
  it("leaves out the timeline and routine obs", () => {
    expect(text).not.toMatch(/Timeline:/)
    const now = { lastPulse: t(30 * MIN), lastBP: t(30 * MIN), lastTemp: t(30 * MIN), lastRR: t(30 * MIN), pulseValue: "84" }
    expect(generateHandover({ c: active({ observations: now }) }, null, NOW)).toMatch(/obs normal \(last 11:30\)/)
  })
  it("never says obs normal when they are low, out of date or missing", () => {
    const low = { lastPulse: t(10 * MIN), lastBP: t(10 * MIN), lastTemp: t(10 * MIN), lastRR: t(10 * MIN), bpSystolic: "82", bpDiastolic: "45", bpAt: t(10 * MIN), tempValue: "35.4", tempAt: t(10 * MIN) }
    expect(generateHandover({ c: active({ observations: low }) }, null, NOW)).toMatch(/obs: BP 82\/45 at 11:50, temp 35.4°C at 11:50/)
    const stale = { lastPulse: t(5 * MIN), lastBP: t(9 * HOUR), lastTemp: t(9 * HOUR), lastRR: t(9 * HOUR) }
    expect(generateHandover({ c: active({ observations: stale }) }, null, NOW)).toMatch(/obs: BP, Temp, Resp rate due/)
    expect(generateHandover({ c: active({ observations: {} }) }, null, NOW)).toMatch(/obs: Pulse, BP, Temp, Resp rate due/)
  })
})

describe("handover plan always gives the next VE in established labour", () => {
  it("shows the next VE even when a CTG review comes first", () => {
    const b = active({ ves: [{ id: "v", time: t(30 * MIN), dilation: 5 }], ctgLog: [ctg("normal", 50)] })
    const text = generateHandover({ b }, null, NOW)
    expect(text).toMatch(/Plan: .*next VE 15:30/)
    expect(text).toMatch(/next CTG review 12:10/)
  })
})

describe("QA round: pitfalls fixed", () => {
  it("a reviewed minor PPH comes back at once when it becomes major", () => {
    const d = ebl => bed({ labourStage: "Active first stage", admissionTime: t(HOUR), delivery: { mode: "SVD", time: t(30 * MIN), ebl } })
    const b0 = d(600)
    const shown = computeAlerts(b0, NOW).find(a => a.id === "pph")
    const reviewed = { ...b0, ...fixAlert(b0, "pph", t(5 * MIN), "Dr S", shown) }
    expect(applyReviews(computeAlerts(reviewed, NOW), reviewed, NOW).find(a => a.id === "pph").severity).toBe("info")
    const worse = { ...reviewed, delivery: { ...reviewed.delivery, ebl: 1800 } }
    expect(applyReviews(computeAlerts(worse, NOW), worse, NOW).find(a => a.id === "pph").severity).toBe("urgent")
  })
  it("a reviewed 'delay suspected' comes back when delay is diagnosed", () => {
    const ve = (id, h, cm) => ({ id, time: t(h * HOUR), dilation: cm })
    const b0 = active({ activeFirstStageStartTime: t(9 * HOUR), ves: [ve("a", 6, 4), ve("b", 2, 5)] })
    const shown = computeAlerts(b0, NOW).find(a => a.id === "slow-progress")
    const reviewed = { ...b0, ...fixAlert(b0, "slow-progress", t(HOUR), "Dr S", shown) }
    const later = { ...reviewed, ves: [...reviewed.ves, ve("c", 0, 5.5)] }
    const a = applyReviews(computeAlerts(later, NOW), later, NOW).find(x => x.id === "slow-progress")
    expect(a.title).toMatch(/Delay diagnosed/)
    expect(a.severity).toBe("urgent")
  })
  it("pyrexia is confirmed by frequent rechecks and by a backdated reading", () => {
    let b = active()
    for (const [m, v] of [[60, "37.6"], [30, "37.7"], [0, "37.8"]]) b = { ...b, ...recordObs(b, t(m * MIN), { temp: v }) }
    expect(sev(b, "temp-375")).toBe("urgent")
    let c = active()
    c = { ...c, ...recordObs(c, t(0), { temp: "37.8" }) }
    c = { ...c, ...recordObs(c, t(60 * MIN), { temp: "37.6" }) }
    expect(sev(c, "temp-375")).toBe("urgent")
  })
  it("a temperature of 38 keeps the infection prompt after a lower reading, until treated or declined", () => {
    let b = active()
    b = { ...b, ...recordObs(b, t(60 * MIN), { temp: "38.2" }) }
    b = { ...b, ...recordObs(b, t(5 * MIN), { temp: "37.2" }) }
    expect(ids(b)).toContain("infection-suspected")
    expect(ids({ ...b, ...declineAlert("infection-suspected", t(0)) })).not.toContain("infection-suspected")
  })
  it("oxytocin that ran 18 minutes does not trigger the 4 hour rule", () => {
    const b = active({
      activeFirstStageStartTime: t(9 * HOUR),
      ves: [{ id: "a", time: t(5 * HOUR), dilation: 5 }, { id: "b", time: t(0), dilation: 5.5 }],
      oxytocinLog: [{ id: "o1", startTime: t(4.6 * HOUR), dose: 2, lastIncrementTime: t(4.6 * HOUR) },
        { id: "o2", startTime: t(4.3 * HOUR), dose: 0, stopped: true, lastIncrementTime: t(4.3 * HOUR) }],
    })
    expect(ids(b)).not.toContain("oxytocin-poor-progress")
  })
  it("GBS+ PPROM at 35 weeks gets one antibiotic message (immediate birth), not two", () => {
    const b = bed({ gestation: "35+0", labourStage: "Latent", modeOfOnset: "PPROM", membranes: "SROM", membranesTime: t(HOUR), riskFlags: ["GBS+"] })
    expect(ids(b)).toContain("gbs-prom-birth")
    expect(ids(b)).not.toContain("pprom-antibiotics")
  })
  it("after birth with pre-eclampsia, BP is due 6 hours after the last (NG133 1.5.16)", () => {
    const b = bed({ riskFlags: ["Pre-eclampsia"], delivery: { mode: "SVD", time: t(8 * HOUR), ebl: 300 }, observations: { lastBP: t(7 * HOUR), bpSystolic: "140", bpDiastolic: "90" } })
    expect(ids(b)).toContain("bp-due")
  })
})
