// Suggesting a few more signs once everything you've added is under way.
import { basisWords, getDb, getSign } from "@/lib/data"
import { type State, cardWord, isAdded } from "@/lib/store"
import { DAY, dayKey, now } from "@/lib/srs"

const DISMISS_KEY = "tegnovning.forslag"

/**
 * How many new signs to offer, from how often you knew your cards on the first
 * try over the last week: more when it goes well, none when you're struggling.
 */
export function suggestCount(s: State): number {
  const since = dayKey(now() - 6 * DAY)
  let r = 0,
    ok = 0
  for (const [k, l] of Object.entries(s.log)) {
    if (k < since) continue
    r += l.r
    ok += l.ok ?? 0
  }
  if (r < 15) return 3
  const rate = ok / r
  return rate >= 0.85 ? 5 : rate >= 0.7 ? 3 : rate >= 0.55 ? 2 : 0
}

/**
 * Signs to suggest, best first: Tegnbanken's basic vocabulary (common everyday
 * signs) you haven't added, with signs sharing a theme with yours first. When
 * that runs out, other single-word signs from your themes.
 */
export function suggestWords(s: State, limit = 30): string[] {
  const db = getDb()
  const theme = new Map<number, number>()
  for (const id of Object.keys(s.cards)) for (const g of getSign(cardWord(id))?.groups ?? []) theme.set(g, (theme.get(g) ?? 0) + 1)
  const score = (w: string) => (getSign(w)?.groups ?? []).reduce((a, g) => a + (theme.get(g) ?? 0), 0)
  const fits = (w: string) => !isAdded(s, w) && !!getSign(w)?.video

  const basis = basisWords().filter(fits)
  const byTheme = (ws: string[]) =>
    ws
      .map((w, i) => ({ w, i, sc: score(w) }))
      .sort((a, b) => b.sc - a.sc || a.i - b.i)
      .map((x) => x.w)
  const out = byTheme(basis)
  if (out.length < limit) {
    const inBasis = new Set(basis)
    const more = db.signs
      .map((r) => r[0])
      .filter((w) => !inBasis.has(w) && fits(w) && score(w) > 0 && /^\p{L}+( \d)?$/u.test(w))
    out.push(...byTheme(more))
  }
  return out.slice(0, limit)
}

export const dismissedToday = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === dayKey()
  } catch {
    return false
  }
}

export const dismissToday = () => {
  try {
    localStorage.setItem(DISMISS_KEY, dayKey())
  } catch {
    /* storage blocked: the offer just shows again */
  }
}
