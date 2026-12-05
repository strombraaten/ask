import * as React from "react"
import { ArrowCounterClockwiseIcon, ArrowRightIcon, EyeIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SignMedia, ThingPicture } from "@/components/SignMedia"
import { MoreWords } from "@/components/views/MoreWords"
import { ListCards, Welcome } from "@/components/views/Overview"
import { preloadSign } from "@/lib/preload"
import { getSign } from "@/lib/data"
import {
  type Session as SessionState,
  answer,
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
const session: SessionState = { done: 0, lastId: null, back: {} }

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
    (knew: boolean) => {
      if (!id) return
      answer(id, knew, session)
      advance()
    },
    [id, advance],
  )

  const onMoreAdded = React.useCallback(
    (n: number) => {
      advance()
      if (nextCard(getState(), session)) toast.success(`La til ${n} tegn`)
      else toast.success(`La til ${n} tegn – de kommer i morgen`)
    },
    [advance],
  )

  // Keyboard shortcuts for tablets/PC: space/enter to reveal, 1 = Igjen, 2 = Kunne det
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input, select, textarea") || document.querySelector("[role=dialog]")) return
      if ((e.key === " " || e.key === "Enter") && !revealed && id) {
        e.preventDefault()
        setRevealed(true)
      } else if ((e.key === "1" || e.key === "2") && revealed) onAnswer(e.key === "2")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [revealed, id, onAnswer])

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
          {!Object.values(s.cards).some((c) => c.s === "new") && (
            <MoreWords s={s} offer={reviewed > 0} onAdded={onMoreAdded} />
          )}
          <div className="flex flex-wrap justify-center gap-2">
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

  return (
    <div className={CARD_COLUMN}>
      <div className="flex items-center justify-between">
        <Badge variant="secondary">
          {dir === "p" ? "Ord → tegn" : "Tegn → ord"}
          {card.s === "new" ? " · nytt" : ""}
        </Badge>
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
          <AnswerButtons againLabel="Igjen" onAgain={() => onAnswer(false)} onKnew={() => onAnswer(true)} />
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

const ANSWER_BUTTON =
  "flex h-14 items-center justify-center gap-2 rounded-xl border text-lg font-semibold transition-all active:translate-y-[3px] active:shadow-none [&_svg]:size-5"

/**
 * The two answer buttons. A coloured edge and a "lip" underneath make them
 * read as pressable; the icons show what happens: the card comes back, or
 * you move on.
 */
export function AnswerButtons({ againLabel, onAgain, onKnew }: { againLabel: string; onAgain: () => void; onKnew: () => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 pb-[3px]" role="group" aria-label="Kunne du det?">
      <button
        onClick={onAgain}
        className={`${ANSWER_BUTTON} border-again/40 bg-again-soft text-again shadow-[0_3px_0_0_color-mix(in_oklch,var(--again)_45%,transparent)]`}
      >
        <ArrowCounterClockwiseIcon weight="bold" />
        {againLabel}
      </button>
      <button
        onClick={onKnew}
        className={`${ANSWER_BUTTON} border-good/40 bg-good-soft text-good shadow-[0_3px_0_0_color-mix(in_oklch,var(--good)_45%,transparent)]`}
      >
        Kunne det
        <ArrowRightIcon weight="bold" />
      </button>
    </div>
  )
}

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
