import * as React from "react"
import { ArrowsLeftRightIcon, EyeIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { SignMedia } from "@/components/SignMedia"
import { WordCard } from "@/components/views/Session"
import { getSign } from "@/lib/data"
import { addWords, isAdded, listById, useAppState } from "@/lib/store"

function shuffle<T>(a: T[]) {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

/** Free practice on a list: doesn't touch the spaced repetition schedule */
export function Drill({ id, runKey }: { id: string; runKey: string }) {
  const s = useAppState()
  const list = listById(s, id)
  const words = React.useMemo(() => (list?.words ?? []).filter((w) => getSign(w)), [list])
  const [queue, setQueue] = React.useState(() => shuffle(words))
  const [known, setKnown] = React.useState(0)
  const [dir, setDir] = React.useState<"p" | "g">("p")
  const [revealed, setRevealed] = React.useState(false)

  const restart = React.useCallback(() => {
    setQueue(shuffle(words))
    setKnown(0)
    setRevealed(false)
  }, [words])

  // A new "Øv på lista nå" click starts a fresh round
  React.useEffect(restart, [runKey, restart])

  const hit = () => {
    setQueue((q) => q.slice(1))
    setKnown((k) => k + 1)
    setRevealed(false)
  }
  const miss = () => {
    // Missed signs come back after a few cards
    setQueue((q) => {
      const [first, ...rest] = q
      rest.splice(Math.min(3, rest.length), 0, first)
      return rest
    })
    setRevealed(false)
  }

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, select, textarea") || document.querySelector("[role=dialog]")) return
      if ((e.key === " " || e.key === "Enter") && !revealed) {
        e.preventDefault()
        setRevealed(true)
      } else if (e.key === "1" && revealed) miss()
      else if (e.key === "2" && revealed) hit()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  if (!list) return <p className="text-muted-foreground">Fant ikke lista.</p>

  const total = words.length

  if (!queue.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center">
        <div className="text-5xl" aria-hidden>
          🙌
        </div>
        <h1 className="text-xl font-bold">Du kan alle {total}!</h1>
        <p className="text-muted-foreground">
          Øv gjerne litt igjen i morgen. Legg tegnene i daglig repetisjon for å huske dem lenge.
        </p>
        <div className="flex w-full flex-col gap-2">
          <Button size="lg" onClick={restart}>
            Øv en gang til
          </Button>
          {list.words.some((w) => !isAdded(s, w)) && (
            <Button
              variant="outline"
              onClick={() => {
                const n = addWords(list.words, { first: true })
                toast.success(`La til ${n} kort`)
              }}
            >
              Legg til i daglig repetisjon
            </Button>
          )}
          <Button variant="ghost" asChild>
            <a href="#/laer">Tilbake</a>
          </Button>
        </div>
      </div>
    )
  }

  const sign = getSign(queue[0])!

  return (
    <div className="flex min-h-[calc(100dvh-9.5rem)] flex-col gap-3">
      <div>
        <h1 className="text-lg font-bold tracking-tight">{list.name}</h1>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground tabular-nums">
            {known} av {total} kan du
          </span>
          <Button variant="outline" size="sm" onClick={() => setDir(dir === "p" ? "g" : "p")}>
            {dir === "p" ? "Ord → tegn" : "Tegn → ord"} <ArrowsLeftRightIcon />
          </Button>
        </div>
        <Progress value={(known / total) * 100} className="mt-2" />
      </div>

      {dir === "p" ? (
        <WordCard word={sign.word} hint={!revealed} />
      ) : (
        <>
          <p className="text-center text-xs font-medium tracking-wider text-muted-foreground uppercase">Hva betyr tegnet?</p>
          <SignMedia sign={sign} hideBilde />
        </>
      )}

      {revealed &&
        (dir === "p" ? (
          <SignMedia sign={sign} hideBilde />
        ) : (
          <div className="text-center text-3xl font-bold tracking-tight">{sign.word}</div>
        ))}

      <div className="flex-1" />
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] bg-surface pt-2 sm:bottom-4">
        {revealed ? (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={miss} className="flex h-14 flex-col items-center justify-center rounded-lg bg-again-soft font-semibold text-again active:scale-95">
              Øv mer<small className="text-[11px] font-normal text-muted-foreground">kommer igjen</small>
            </button>
            <button onClick={hit} className="flex h-14 flex-col items-center justify-center rounded-lg bg-good-soft font-semibold text-good active:scale-95">
              Kunne det<small className="text-[11px] font-normal text-muted-foreground">{queue.length - 1} igjen</small>
            </button>
          </div>
        ) : (
          <Button size="lg" className="h-12 w-full" onClick={() => setRevealed(true)}>
            <EyeIcon /> {dir === "p" ? "Vis tegnet" : "Vis svaret"}
          </Button>
        )}
      </div>
    </div>
  )
}
