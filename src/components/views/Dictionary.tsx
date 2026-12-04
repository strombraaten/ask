import * as React from "react"
import { CaretRightIcon, MagnifyingGlassIcon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { getDb, groupStats } from "@/lib/data"
import { openDialog } from "@/lib/dialog"
import { isAdded, useAppState } from "@/lib/store"

// Survives tab switches
const dictState = { q: "", g: -1 }
const PAGE = 60

export function Dictionary() {
  const s = useAppState()
  const [q, setQ] = React.useState(dictState.q)
  const [g, setG] = React.useState(dictState.g)
  const [limit, setLimit] = React.useState(PAGE)
  const deferredQ = React.useDeferredValue(q)
  const groups = React.useMemo(() => groupStats(), [])

  React.useEffect(() => {
    dictState.q = q
    dictState.g = g
  }, [q, g])

  const rows = React.useMemo(() => {
    let r = getDb().signs
    if (g >= 0) r = r.filter((x) => x[5].includes(g))
    if (g === -2) r = r.filter((x) => isAdded(s, x[0]))
    const query = deferredQ.trim().toLowerCase()
    if (query) {
      const starts = [],
        has = []
      for (const x of r) {
        const w = x[0].toLowerCase()
        if (w.startsWith(query)) starts.push(x)
        else if (w.includes(query)) has.push(x)
      }
      r = starts.concat(has)
    }
    return r
  }, [deferredQ, g, s])

  const chip = (value: number, label: string) => (
    <button
      key={value}
      aria-pressed={g === value}
      onClick={() => {
        setG(value)
        setLimit(PAGE)
      }}
      className="shrink-0 rounded-full border bg-card px-3 py-1.5 text-sm whitespace-nowrap first-letter:uppercase aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
    >
      {label}
    </button>
  )

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Ordbok</h1>
      <div className="relative">
        <MagnifyingGlassIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setLimit(PAGE)
          }}
          placeholder={`Søk blant ${getDb().signs.length.toLocaleString("nb")} tegn`}
          aria-label="Søk etter tegn"
          className="h-11 bg-card pl-9"
          autoComplete="off"
        />
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {chip(-1, "Alle")}
        {chip(-2, "Mine tegn")}
        {groups.map((x) => chip(x.i, x.name))}
      </div>
      <p className="text-sm text-muted-foreground">{rows.length.toLocaleString("nb")} treff</p>
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {rows.slice(0, limit).map((r) => (
          <li key={r[0]}>
            <button
              onClick={() => openDialog({ kind: "sign", word: r[0] })}
              className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/60"
            >
              <div className="min-w-0 flex-1">
                <div className="font-medium break-words">{r[0]}</div>
                <div className="text-xs text-muted-foreground">
                  {[r[1] && "video", r[2] && "foto", r[3] && "tegning"].filter(Boolean).join(" · ")}
                </div>
              </div>
              {isAdded(s, r[0]) && (
                <Badge variant="secondary" className="bg-good-soft text-good">
                  I læring
                </Badge>
              )}
              <CaretRightIcon className="size-4 text-muted-foreground" />
            </button>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">Ingen treff.</li>}
      </ul>
      {rows.length > limit && (
        <Button variant="outline" onClick={() => setLimit(limit + 120)}>
          Vis flere
        </Button>
      )}
    </div>
  )
}
