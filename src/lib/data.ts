// Sign data from Statped's Tegnbanken, prebuilt by tools/build_data.py into public/data/signs.json

/** [word, video, photo, hand drawing, picture of the thing, group indexes] */
export type SignRow = [string, string, string, string, string, number[]]

export interface SignDb {
  groups: string[]
  signs: SignRow[]
  basis: number[]
}

export interface Sign {
  word: string
  video: string
  foto: string
  hend: string
  bilde: string
  groups: number[]
}

export type MediaKind = "video" | "foto" | "hend" | "bilde"

const MEDIA_BASE: Record<MediaKind, string> = {
  video: "https://www.minetegn.no/Tegnordbok-HTML/videos/",
  foto: "https://www.minetegn.no/Tegnbanken-2016/data/tegn_foto/",
  hend: "https://www.minetegn.no/Tegnbanken-2016/data/hendene/",
  bilde: "https://www.minetegn.no/Tegnbanken-2016/data/foto/",
}

export const mediaUrl = (kind: MediaKind, file: string) => MEDIA_BASE[kind] + encodeURIComponent(file)

export const toSign = (r: SignRow): Sign => ({
  word: r[0],
  video: r[1],
  foto: r[2],
  hend: r[3],
  bilde: r[4],
  groups: r[5],
})

/** URL for a file in public/, respecting Astro's base path */
export const assetUrl = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}/${path}`

let db: SignDb | null = null
let byWord = new Map<string, SignRow>()

export async function loadDb(): Promise<SignDb> {
  if (db) return db
  const res = await fetch(assetUrl("data/signs.json"))
  db = (await res.json()) as SignDb
  byWord = new Map(db.signs.map((r) => [r[0], r]))
  return db
}

export const getDb = () => db as SignDb
export const signRow = (word: string) => byWord.get(word)
export const getSign = (word: string) => {
  const r = byWord.get(word)
  return r ? toSign(r) : undefined
}
export const hasVideo = (word: string) => !!byWord.get(word)?.[1]

export const basisWords = () => getDb().basis.map((i) => getDb().signs[i][0])

export function groupStats() {
  const d = getDb()
  const stats = d.groups.map((name, i) => ({ name, i, words: [] as string[] }))
  for (const r of d.signs) for (const g of r[5]) stats[g].words.push(r[0])
  return stats.filter((g) => g.words.length).sort((a, b) => a.name.localeCompare(b.name, "nb"))
}

const baseOf = (w: string) =>
  w
    .toLowerCase()
    .replace(/\s+\(\d+\)$/, "")
    .replace(/\s+\d+$/, "")
    .trim()

/** Suggest signs for a word typed by the user, best matches first */
export function candidates(query: string): string[] {
  const q = query.toLowerCase().trim()
  if (!q) return []
  const exact: SignRow[] = []
  const near: SignRow[] = []
  const prefix: SignRow[] = []
  for (const r of getDb().signs) {
    const w = r[0].toLowerCase()
    const b = baseOf(r[0])
    const core = b.replace(/\s*\(.*?\)/g, "").split("/")[0].trim()
    if (w === q || b === q) exact.push(r)
    else if (core === q) near.push(r)
    else if (w.startsWith(q)) prefix.push(r)
  }
  const byVideo = (a: SignRow, b: SignRow) => Number(!!b[1]) - Number(!!a[1])
  return [...exact.sort(byVideo), ...near.sort(byVideo), ...prefix.slice(0, 4)].slice(0, 8).map((r) => r[0])
}
