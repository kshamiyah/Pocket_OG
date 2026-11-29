import { describe, it, expect } from "vitest"
import { notifyId, plannedNotifications } from "./localNotify.js"
import { triageWard } from "./triage.js"

const MIN = 60 * 1000
const HOUR = 60 * MIN
const NOW = new Date("2024-06-01T12:00:00Z").getTime()
const t = msAgo => new Date(NOW - msAgo).toISOString()

function activeBed(overrides = {}) {
  return {
    id: "b1",
    bedNumber: "1",
    parity: "Para 0",
    gestation: "39+2",
    labourStage: "Active first stage",
    analgesia: "None",
    riskFlags: [],
    ves: [{ id: "v1", time: t(1 * HOUR), dilation: 5, station: -2 }],
    oxytocinLog: [],
    ctgLog: [{ id: "c1", time: t(20 * MIN), classification: "normal" }],
    observations: { lastPulse: t(30 * MIN), lastBP: t(30 * MIN), lastTemp: t(30 * MIN) },
    ...overrides,
  }
}

describe("plannedNotifications", () => {
  it("schedules the next due for a live woman, and skips delivered", () => {
    const rows = triageWard({
      a: activeBed({ id: "a", bedNumber: "1", ctgLog: [] }),
      d: activeBed({ id: "d", bedNumber: "4", delivery: { time: t(HOUR), mode: "SVD" } }),
    }, NOW)
    const plan = plannedNotifications(rows, NOW)
    expect(plan).toHaveLength(1)
    expect(plan[0].title).toBe("Bed 1")
    expect(plan[0].body).toMatch(/due$/)
    expect(plan[0].at).toBeGreaterThan(NOW)
    expect(plan[0].extra.bedId).toBe("a")
    expect(plan[0].id).toBe(notifyId("a"))
  })

  it("does not schedule a time that has already passed", () => {
    const rows = triageWard({ a: activeBed({ id: "a" }) }, NOW)
    const withPast = rows.map(r => ({ ...r, t: { ...r.t, next: r.t.next ? { ...r.t.next, at: NOW - MIN } : null } }))
    expect(plannedNotifications(withPast, NOW)).toEqual([])
  })

  it("gives a stable integer id for the same bed", () => {
    expect(notifyId("abc")).toBe(notifyId("abc"))
    expect(Number.isInteger(notifyId("abc"))).toBe(true)
    expect(notifyId("abc")).not.toBe(notifyId("abd"))
  })
})
