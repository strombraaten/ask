// App state persisted in localStorage. The key and shape match the original vanilla app,
// so existing progress carries over unchanged.
import { useSyncExternalStore } from "react"
import { getSign, signRow } from "@/lib/data"
import { type Card, DAY, dayKey, dayStart, firstToday, inDeck, newCard, now, schedule } from "@/lib/srs"

const STORE_KEY = "tegnovning.v1"

export type Mode = "begge" | "prod" | "gjenk"
export type Dir = "p" | "g"

export interface WordList {
  id: string
  name: string
  words: string[]
}

export interface DayLog {
  n: number // new cards introduced
  r: number // cards practised (first answer of the day)
  ok?: number // cards known on the first try
}

export interface State {
  v: 1
  cards: Record<string, Card>
  log: Record<string, DayLog>
  settings: { newPerDay: number; mode: Mode; speed: number }
  seq: number
  lists: WordList[]
}

const defaults = (): State => ({
  v: 1,
  cards: {},
  log: {},
  settings: { newPerDay: 10, mode: "begge", speed: 1 },
  seq: 0,
  lists: [],
})

function load(): State {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null")
    if (s && s.v === 1) return { ...defaults(), ...s, settings: { ...defaults().settings, ...s.settings } }
  } catch {
    /* corrupt or unavailable storage: start fresh */
  }
  return defaults()
}

let state: State = typeof localStorage === "undefined" ? defaults() : load()
const listeners = new Set<() => void>()

export const getState = () => state

/** Mutate state via a draft copy, persist and notify subscribers */
export function update(fn: (s: State) => void) {
  const next: State = structuredClone(state)
  fn(next)
  state = next
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state))
  } catch {
    /* storage full or blocked; keep in-memory state */
  }
  listeners.forEach((l) => l())
}

export function replaceState(s: unknown): boolean {
  const data = s as State
  if (!data || data.v !== 1 || typeof data.cards !== "object") return false
  update((d) => Object.assign(d, defaults(), data, { settings: { ...defaults().settings, ...data.settings } }))
  return true
}

export const resetState = () => update((d) => Object.assign(d, defaults()))

export function useAppState() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
    () => state,
  )
}

// Card ids: "p|word" (word → sign) or "g|word" (sign → word)
export const cardWord = (id: string) => id.slice(2)
export const cardDir = (id: string) => id[0] as Dir

export const isAdded = (s: State, word: string) => !!(s.cards["p|" + word] || s.cards["g|" + word])
export const todayLog = (s: State): DayLog => s.log[dayKey()] ?? { n: 0, r: 0, ok: 0 }

function dirsForMode(mode: Mode): Dir[] {
  return mode === "prod" ? ["p"] : mode === "gjenk" ? ["g"] : ["p", "g"]
}

/** Drop cards for signs that no longer exist in the data set */
export function pruneMissing() {
  const stale = Object.keys(state.cards).filter((id) => !signRow(cardWord(id)))
  if (stale.length) update((d) => stale.forEach((id) => delete d.cards[id]))
}

/** Add words to learning. first=true puts them at the front of the new-card queue (used for lists). */
export function addWords(words: string[], { first = false } = {}): number {
  let added = 0
  update((d) => {
    const minOrder = Math.min(0, ...Object.values(d.cards).map((c) => c.order))
    const prio = (c: Card, w: string) => {
      if (first) c.order = minOrder - words.length + words.indexOf(w)
    }
    for (const w of words) {
      const s = getSign(w)
      if (!s) continue
      for (const dir of dirsForMode(d.settings.mode)) {
        const id = dir + "|" + w
        const existing = d.cards[id]
        if (existing) {
          if (existing.s === "new") prio(existing, w)
          continue
        }
        // Recognition cards need something to look at
        if (dir === "g" && !(s.video || s.foto || s.hend)) continue
        const c = newCard(++d.seq)
        prio(c, w)
        d.cards[id] = c
        added++
      }
    }
  })
  return added
}

export function removeWord(word: string) {
  update((d) => {
    delete d.cards["p|" + word]
    delete d.cards["g|" + word]
  })
}

function introducedToday(s: State) {
  const set = new Set<string>()
  const ds = dayStart()
  for (const [id, c] of Object.entries(s.cards)) if (c.intro && c.intro >= ds) set.add(cardWord(id))
  return set
}

export function counts(s: State, t = now()) {
  const end = dayStart(t) + DAY
  let learn = 0,
    due = 0,
    newAvail = 0,
    total = 0,
    mature = 0,
    young = 0,
    learning = 0
  const intro = introducedToday(s)
  for (const [id, c] of Object.entries(s.cards)) {
    total++
    if (c.s === "new") {
      // Don't show both directions of the same sign as new on the same day
      if (!intro.has(cardWord(id))) newAvail++
      continue
    }
    if (c.s === "learn" || c.s === "relearn") {
      learning++
      if (inDeck(c, t)) learn++
      continue
    }
    if (c.ivl >= 21) mature++
    else young++
    if (c.due < end) due++
  }
  const newLeft = Math.max(0, s.settings.newPerDay - todayLog(s).n)
  return { learn, due, new: Math.min(newLeft, newAvail), newAvail, total, mature, young, learning }
}

export interface Session {
  done: number
  lastId: string | null
  /** Cards answered "Igjen": the `done` count from which they may show up again */
  back: Record<string, number>
}

/** A missed card goes back in the deck, a few cards further down */
const REQUEUE = 3

export function nextCard(s: State, session: Session): string | null {
  const t = now()
  const end = dayStart(t) + DAY
  const backAt = (id: string) => session.back[id] ?? 0
  let missed: string | null = null,
    missedLater: string | null = null,
    review: string | null = null,
    fresh: string | null = null
  const intro = introducedToday(s)
  const n = Object.keys(s.cards).length
  for (const [id, c] of Object.entries(s.cards)) {
    if (id === session.lastId && n > 1) continue
    if (inDeck(c, t)) {
      if (backAt(id) <= session.done) {
        if (!missed || backAt(id) < backAt(missed)) missed = id
      } else if (!missedLater || backAt(id) < backAt(missedLater)) missedLater = id
    } else if (c.s === "review" && c.due < end) {
      if (!review || c.due < s.cards[review].due) review = id
    } else if (c.s === "new" && !intro.has(cardWord(id))) {
      if (!fresh || c.order < s.cards[fresh].order) fresh = id
    }
  }
  // A new word starts with recognition (sign → word) when that card exists
  if (fresh && cardDir(fresh) === "p" && s.cards["g|" + cardWord(fresh)]?.s === "new") fresh = "g|" + cardWord(fresh)
  if (s.settings.newPerDay - todayLog(s).n <= 0) fresh = null
  if (missed) return missed
  if (review && fresh) return session.done % 4 === 3 ? fresh : review
  if (review) return review
  if (fresh) return fresh
  // Only missed cards left: show them sooner
  if (missedLater) return missedLater
  // The only remaining card may be the one just answered
  const last = session.lastId ? s.cards[session.lastId] : undefined
  if (last && inDeck(last, t)) return session.lastId
  return null
}

/** Answer a card: "Kunne det" (knew) schedules it days ahead, "Igjen" puts it back in the deck */
export function answer(id: string, knew: boolean, session: Session) {
  const t = now()
  const c = getState().cards[id]
  update((d) => {
    const log = (d.log[dayKey(t)] ??= { n: 0, r: 0, ok: 0 })
    if (c.s === "new") log.n++
    if (firstToday(c, t)) {
      log.r++
      if (knew) log.ok = (log.ok ?? 0) + 1
    }
    const n = schedule(c, knew, t)
    if (c.s === "new") n.intro = t
    d.cards[id] = n
  })
  session.done++
  session.lastId = id
  if (knew) delete session.back[id]
  else session.back[id] = session.done + REQUEUE
}

export function streak(s: State) {
  let n = 0
  let t = now()
  if (!s.log[dayKey(t)]?.r) t -= DAY // today doesn't break the streak until it's over
  while (s.log[dayKey(t)]?.r) {
    n++
    t -= DAY
  }
  return n
}

/** Text describing when the next card is due, or "" if nothing is scheduled */
export function nextDueText(s: State) {
  let min = Infinity
  for (const c of Object.values(s.cards)) if (c.s !== "new" && c.due < min) min = c.due
  if (min === Infinity) return ""
  const d = Math.round((dayStart(min) - dayStart()) / DAY)
  if (d <= 0) return "Du har kort igjen i dag."
  return d === 1 ? "Neste repetisjon i morgen." : `Neste repetisjon om ${d} dager.`
}

// Lists
export const listById = (s: State, id: string) => s.lists.find((l) => l.id === id)

export function saveList(list: { id?: string; name: string; words: string[] }): string {
  const id = list.id ?? String(Date.now())
  update((d) => {
    const existing = d.lists.find((l) => l.id === id)
    if (existing) Object.assign(existing, { name: list.name, words: list.words })
    else d.lists.push({ id, name: list.name, words: list.words })
  })
  return id
}

/** Import a shared list by name, replacing a list with the same name */
export function importList(name: string, words: string[]): string {
  const existing = getState().lists.find((l) => l.name === name)
  return saveList({ id: existing?.id, name, words })
}

export const deleteList = (id: string) => update((d) => void (d.lists = d.lists.filter((l) => l.id !== id)))

export function listLink(l: WordList) {
  const base = `${location.origin}${location.pathname}`
  return `${base}#/liste?n=${encodeURIComponent(l.name)}&t=${l.words.map(encodeURIComponent).join("|")}`
}

export const setSetting = <K extends keyof State["settings"]>(k: K, v: State["settings"][K]) =>
  update((d) => void (d.settings[k] = v))
