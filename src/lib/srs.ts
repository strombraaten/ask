// Spaced repetition scheduling (SM-2 / Anki-like). Ported 1:1 from the original vanilla app.

export const MIN = 60_000
export const DAY = 86_400_000
const DAY_START_HOUR = 4 // a new day starts at 04:00, like Anki
const LEARN_STEPS = [1, 10] // minutes
const RELEARN_STEPS = [10] // minutes
export const LEARN_AHEAD = 20 * MIN

export type CardState = "new" | "learn" | "review" | "relearn"
export type Grade = 1 | 2 | 3 | 4

export interface Card {
  s: CardState
  due: number
  ivl: number
  ease: number
  step: number
  reps: number
  lapses: number
  order: number
  /** Timestamp of first review, used to limit new cards per day */
  intro?: number
}

export const newCard = (order: number): Card => ({
  s: "new",
  due: 0,
  ivl: 0,
  ease: 2.5,
  step: 0,
  reps: 0,
  lapses: 0,
  order,
})

export const now = () => Date.now()

export function dayStart(t = now()) {
  const d = new Date(t - DAY_START_HOUR * 3600_000)
  d.setHours(0, 0, 0, 0)
  return d.getTime() + DAY_START_HOUR * 3600_000
}

export function dayKey(t = now()) {
  const d = new Date(dayStart(t))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function fuzz(ivl: number) {
  if (ivl < 3) return ivl
  const f = Math.max(1, Math.round(ivl * 0.05))
  return ivl + Math.round((Math.random() * 2 - 1) * f)
}

const reviewDue = (ivl: number, t: number) => dayStart(t) + ivl * DAY

/** Returns the card after answering with the given grade (1=Again, 2=Hard, 3=Good, 4=Easy) */
export function schedule(c: Card, grade: Grade, t = now(), withFuzz = true): Card {
  const n: Card = { ...c, reps: c.reps + 1 }
  const fz = withFuzz ? fuzz : (x: number) => x
  const graduate = (ivl: number) => {
    n.s = "review"
    n.ivl = Math.min(3650, ivl)
    n.step = 0
    n.due = reviewDue(n.ivl, t)
  }

  if (c.s === "new" || c.s === "learn") {
    n.s = "learn"
    if (grade === 1) {
      n.step = 0
      n.due = t + LEARN_STEPS[0] * MIN
    } else if (grade === 2) {
      const m =
        c.step === 0 && LEARN_STEPS.length > 1 ? (LEARN_STEPS[0] + LEARN_STEPS[1]) / 2 : LEARN_STEPS[c.step]
      n.due = t + m * MIN
    } else if (grade === 3) {
      n.step = c.step + 1
      if (n.step >= LEARN_STEPS.length) graduate(1)
      else n.due = t + LEARN_STEPS[n.step] * MIN
    } else graduate(4)
  } else if (c.s === "review") {
    if (grade === 1) {
      n.lapses = c.lapses + 1
      n.ease = Math.max(1.3, c.ease - 0.2)
      n.ivl = Math.max(1, Math.round(c.ivl * 0.5))
      n.s = "relearn"
      n.step = 0
      n.due = t + RELEARN_STEPS[0] * MIN
    } else if (grade === 2) {
      n.ease = Math.max(1.3, c.ease - 0.15)
      graduate(fz(Math.max(c.ivl + 1, Math.round(c.ivl * 1.2))))
    } else if (grade === 3) {
      graduate(fz(Math.max(c.ivl + 1, Math.round(c.ivl * c.ease))))
    } else {
      n.ease = c.ease + 0.15
      graduate(fz(Math.max(c.ivl + 2, Math.round(c.ivl * c.ease * 1.3))))
    }
  } else {
    // relearn
    if (grade === 1 || grade === 2) {
      n.step = 0
      n.due = t + RELEARN_STEPS[0] * MIN
    } else if (grade === 3) graduate(c.ivl)
    else graduate(c.ivl + 1)
  }
  return n
}

/** Human-readable time until the card is due again, e.g. "10 min", "4 d", "2 mnd" */
export function formatInterval(next: Card, t = now()) {
  if (next.s === "review") {
    const d = Math.round((next.due - dayStart(t)) / DAY)
    if (d < 31) return `${d} d`
    if (d < 365) return `${(d / 30.4).toFixed(d < 300 ? 0 : 1).replace(".", ",")} mnd`
    return `${(d / 365).toFixed(1).replace(".", ",")} år`
  }
  const m = Math.round((next.due - t) / MIN)
  return m < 60 ? `${m} min` : `${Math.round(m / 60)} t`
}
