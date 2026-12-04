import * as React from "react"
import { ArrowCounterClockwiseIcon, EyeIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SignMedia, ThingPicture } from "@/components/SignMedia"
import { ListCards, Welcome } from "@/components/views/Overview"
import { preloadSign } from "@/lib/preload"
import { getSign } from "@/lib/data"
import { type Grade, formatInterval, now, schedule } from "@/lib/srs"
import {
  type Session as SessionState,
  type Undo,
  answer,
  applyUndo,
  cardDir,
  cardWord,
  counts,
  getState,
  nextCard,
  nextDueText,
  todayLog,
  useAppState,
} from "@/lib/store"

// Kept outside React so the session survives tab switches
const session: SessionState & { undo: Undo | null } = { done: 0, lastId: null, undo: null }

const GRADES: { g: Grade; label: string; cls: string }[] = [
  { g: 1, label: "Igjen", cls: "bg-again-soft text-again" },
  { g: 2, label: "Vanskelig", cls: "bg-hard-soft text-hard" },
  { g: 3, label: "Bra", cls: "bg-good-soft text-good" },
  { g: 4, label: "Lett", cls: "bg-easy-soft text-easy" },
]

export function Session() {
  const s = useAppState()
  const [id, setId] = React.useState(() => nextCard(getState(), session))
  const [revealed, setRevealed] = React.useState(false)

  const advance = React.useCallback(() => {
    const next = nextCard(getState(), session)
    setId(next)
    setRevealed(false)
    window.scrollTo(0, 0)
  }, [])

  const onAnswer = React.useCallback(
    (grade: Grade) => {
      if (!id) return
      session.undo = answer(id, grade)
      session.done++
      session.lastId = id
      advance()
    },
    [id, advance],
  )

  const onUndo = React.useCallback(() => {
    if (!session.undo) return
    applyUndo(session.undo)
    session.lastId = null
    session.done = Math.max(0, session.done - 1)
    const undoneId = session.undo.id
    session.undo = null
    setId(undoneId)
    setRevealed(false)
    toast("Angret")
  }, [])

  // Keyboard shortcuts for tablets/PC: space/enter to reveal, 1–4 to answer, u to undo
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, select, textarea") || document.querySelector("[role=dialog]")) return
      if ((e.key === " " || e.key === "Enter") && !revealed && id) {
        e.preventDefault()
        setRevealed(true)
      } else if (/^[1-4]$/.test(e.key) && revealed) onAnswer(Number(e.key) as Grade)
      else if (e.key === "u") onUndo()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [revealed, id, onAnswer, onUndo])

  // Preload the likely next card
  React.useEffect(() => {
    if (!id) return
    const t = setTimeout(() => {
      const next = nextCard(getState(), { ...session, lastId: id })
      if (next) preloadSign(getSign(cardWord(next)))
    }, 300)
    return () => clearTimeout(t)
  }, [id])

  const card = id ? s.cards[id] : undefined
  const sign = id ? getSign(cardWord(id)) : undefined

  // The current card was removed elsewhere (e.g. from a dialog): move on
  React.useEffect(() => {
    if (id && !card) advance()
  }, [id, card, advance])

  if (!id || !card || !sign) {
    const cnt = counts(s)
    if (cnt.total === 0) return <Welcome onAdded={advance} />
    const reviewed = todayLog(s).r
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card px-6 py-10 text-center">
          <div className="text-5xl" aria-hidden>
            🎉
          </div>
          <h1 className="text-xl font-bold">{reviewed ? "Bra jobba!" : "Ingen kort akkurat nå"}</h1>
          <p className="text-muted-foreground">
            {reviewed ? `Du har øvd på ${reviewed} kort i dag. ` : ""}
            {nextDueText(s)}
          </p>
          {cnt.newAvail === 0 && (
            <p className="text-sm text-muted-foreground">
              Alle tegnene dine er påbegynt.{" "}
              <a href="#/laer" className="text-primary underline underline-offset-2">
                Legg til flere tegn
              </a>{" "}
              for å lære nye.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {session.undo && (
              <Button variant="outline" onClick={onUndo}>
                Angre siste
              </Button>
            )}
            <Button variant="outline" asChild>
              <a href="#/statistikk">Se fremgang</a>
            </Button>
          </div>
        </div>
        {s.lists.length > 0 && <p className="text-sm text-muted-foreground">Vil du øve mer? Øv fritt på en liste:</p>}
        <ListCards s={s} />
      </div>
    )
  }

  const dir = cardDir(id)
  const cnt = counts(s)
  const t = now()

  return (
    <div className={CARD_COLUMN}>
      <div className="flex items-center justify-between">
        <Badge variant="secondary">
          {dir === "p" ? "Ord → tegn" : "Tegn → ord"}
          {card.s === "new" ? " · nytt" : ""}
        </Badge>
        <div className="flex items-center gap-1">
          <span className="flex gap-2 text-sm font-semibold tabular-nums" aria-label="Igjen i køen">
            <span className="text-easy" title="Nye">
              {cnt.new}
            </span>
            <span className="text-again" title="Lærer">
              {cnt.learn}
            </span>
            <span className="text-good" title="Repetisjon">
              {cnt.due}
            </span>
          </span>
          {session.undo && (
            <Button variant="ghost" size="icon" onClick={onUndo} aria-label="Angre forrige svar">
              <ArrowCounterClockwiseIcon />
            </Button>
          )}
        </div>
      </div>

      {dir === "p" ? (
        <WordCard word={sign.word} hint={!revealed}>
          {!revealed && <ThingPicture sign={sign} className="mt-3" />}
        </WordCard>
      ) : (
        <>
          <p className="text-center text-xs font-medium tracking-wider text-muted-foreground uppercase">Hva betyr tegnet?</p>
          <SignMedia sign={sign} hideBilde fit />
        </>
      )}

      {revealed &&
        (dir === "p" ? (
          <SignMedia sign={sign} hideBilde fit />
        ) : (
          <div className="text-center">
            <div className="text-3xl font-bold tracking-tight break-words">{sign.word}</div>
            <ThingPicture sign={sign} className="mt-2" />
          </div>
        ))}

      <div className="flex-1" />

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] bg-surface pt-2 sm:bottom-4">
        {revealed ? (
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Hvor godt kunne du det?">
            {GRADES.map(({ g, label, cls }) => (
              <button
                key={g}
                onClick={() => onAnswer(g)}
                className={`flex h-14 flex-col items-center justify-center rounded-lg text-sm font-semibold transition-transform active:scale-95 ${cls}`}
              >
                {label}
                <small className="text-[11px] font-normal text-muted-foreground">
                  {formatInterval(schedule(card, g, t, false), t)}
                </small>
              </button>
            ))}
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

/**
 * A practice card fills exactly the screen between the header and the bottom
 * tabs (the -mb cancels main's extra bottom padding), so the media can shrink
 * and the answer never ends up below the fold on small phones.
 */
export const CARD_COLUMN =
  "flex min-h-80 flex-col gap-3 h-[calc(100dvh-9.5rem-1px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] -mb-5 sm:mb-0 sm:h-[calc(100dvh-7.25rem-1px-env(safe-area-inset-top))]"

/** The word to sign, shown as a small "deck" of stacked cards */
export function WordCard({ word, hint, children }: { word: string; hint: boolean; children?: React.ReactNode }) {
  return (
    <div className="px-1 pb-4">
      <div className={`relative rounded-2xl border bg-card px-4 text-center ${hint ? "py-7" : "py-4"} shadow-[0_10px_0_-4px_var(--sun),0_20px_0_-8px_var(--easy-soft)]`}>
        <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">Hvordan tegner du</p>
        <div className="mt-1 text-4xl font-bold tracking-tight break-words">{word}</div>
        {hint && <p className="mt-2 text-sm text-muted-foreground">Gjør tegnet selv før du ser fasiten.</p>}
        {children}
      </div>
    </div>
  )
}
