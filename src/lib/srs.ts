// Spaced repetition, built around one short practice session a day.
// Two answers: "Igjen" puts the card back in today's deck until you get it,
// "Kunne det" schedules it a number of days ahead. Only the first answer of the
// day moves a card forward; repeats within a session just finish learning it.
// Card fields are the ones the original SM-2 app stored, so progress carries over.

export const DAY = 86_400_000
const DAY_START_HOUR = 4 // a new day starts at 04:00, like Anki
const MAX_EASE = 2.5

/**
 * new: not seen yet. learn: new card you missed, back in the deck until you get it.
 * review: scheduled days ahead. relearn: review card you missed today.
 */
export type CardState = "new" | "learn" | "review" | "relearn"

export interface Card {
  s: CardState
  due: number
  ivl: number
  ease: number
  /** 1 = recovering after a lapse: the next success returns straight to `ivl` */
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

/** In today's deck: answered "Igjen" and not yet cleared (also left over from an earlier day) */
export const inDeck = (c: Card, t = now()) => (c.s === "learn" || c.s === "relearn") && c.due < dayStart(t) + DAY

/** Whether this answer is the card's first today (repeats after "Igjen" are not) */
export const firstToday = (c: Card, t = now()) => c.s === "new" || c.s === "review" || c.due < dayStart(t)

/** Returns the card after answering "Kunne det" (knew = true) or "Igjen" (knew = false) */
export function schedule(c: Card, knew: boolean, t = now(), withFuzz = true): Card {
  const n: Card = { ...c, reps: c.reps + 1 }
  const fz = withFuzz ? fuzz : (x: number) => x
  const scheduleIn = (ivl: number, due = ivl) => {
    n.s = "review"
    n.ivl = Math.min(3650, ivl)
    n.due = reviewDue(due, t)
  }
  const backInDeck = (s: CardState) => {
    n.s = s
    n.step = 0
    n.due = t
  }

  if (c.s === "new" || c.s === "learn") {
    // A new sign always comes back tomorrow, however it went today
    if (knew) {
      n.step = 0
      scheduleIn(1)
    } else backInDeck("learn")
  } else if (c.s === "review") {
    if (knew) {
      if (c.step === 1) {
        // Got it the day after a lapse: back to half the interval it had
        n.step = 0
        scheduleIn(Math.max(2, c.ivl))
      } else {
        if (c.ease < MAX_EASE) n.ease = Math.min(MAX_EASE, c.ease + 0.05)
        scheduleIn(fz(Math.max(c.ivl + 1, Math.round(c.ivl * c.ease))))
      }
    } else {
      n.lapses = c.lapses + 1
      n.ease = Math.max(1.3, c.ease - 0.2)
      n.ivl = Math.max(1, Math.round(c.ivl * 0.5))
      backInDeck("relearn")
    }
  } else {
    // relearn: tomorrow first, then straight back to the halved interval
    if (knew) {
      n.step = c.ivl > 1 ? 1 : 0
      scheduleIn(c.ivl, 1)
    } else backInDeck("relearn")
  }
  return n
}

/** When a card answered "Kunne det" comes back, e.g. "i morgen", "8 dager", "2 mnd" */
export function formatInterval(next: Card, t = now()) {
  const d = Math.max(1, Math.round((next.due - dayStart(t)) / DAY))
  if (d === 1) return "i morgen"
  if (d < 31) return `${d} dager`
  if (d < 365) return `${(d / 30.4).toFixed(d < 300 ? 0 : 1).replace(".", ",")} mnd`
  return `${(d / 365).toFixed(1).replace(".", ",")} år`
}
