import * as React from "react"
import { Button } from "@/components/ui/button"
import { type State, addWords } from "@/lib/store"
import { dismissToday, dismissedToday, suggestCount, suggestWords } from "@/lib/suggest"

const ChooseYourself = () => (
  <a href="#/laer" className="text-primary underline underline-offset-2">
    velg selv
  </a>
)

/**
 * Shown on the done screen when every added sign is under way: offers a few
 * more, sized by how well practice has gone lately. Nothing is added unasked.
 */
export function MoreWords({ s, offer, onAdded }: { s: State; offer: boolean; onAdded: (n: number) => void }) {
  const [count] = React.useState(() => suggestCount(s))
  const [pool] = React.useState(() => (offer ? suggestWords(s) : []))
  const [offset, setOffset] = React.useState(0)
  const [skipped, setSkipped] = React.useState<Set<string>>(new Set())
  const [dismissed, setDismissed] = React.useState(dismissedToday)

  if (!offer || dismissed || !pool.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Alle tegnene dine er påbegynt.{" "}
        <a href="#/laer" className="text-primary underline underline-offset-2">
          Legg til flere tegn
        </a>{" "}
        for å lære nye.
      </p>
    )
  }

  if (count === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Det har vært en del «Igjen» den siste uka. Øv videre på tegnene du har, så foreslår vi flere når de sitter bedre –
        eller <ChooseYourself />.
      </p>
    )
  }

  const shown = pool.slice(offset, offset + count)
  const chosen = shown.filter((w) => !skipped.has(w))
  const toggle = (w: string) =>
    setSkipped((prev) => {
      const next = new Set(prev)
      if (next.has(w)) next.delete(w)
      else next.add(w)
      return next
    })

  return (
    <div className="mt-1 flex w-full flex-col gap-3 rounded-lg bg-muted/60 p-4 text-left">
      <div>
        <h2 className="font-semibold">Vil du lære noen flere?</h2>
        <p className="text-sm text-muted-foreground">Vanlige tegn i hverdagen. Trykk på et ord for å velge det bort.</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {shown.map((w) => (
          <button
            key={w}
            onClick={() => toggle(w)}
            aria-pressed={!skipped.has(w)}
            className={`rounded-full border px-3 py-1.5 text-sm ${
              skipped.has(w) ? "text-muted-foreground line-through" : "border-transparent bg-good-soft font-medium text-good"
            }`}
          >
            {w}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!chosen.length}
          onClick={() => {
            addWords(chosen, { first: true })
            onAdded(chosen.length)
          }}
        >
          Legg til {chosen.length} tegn
        </Button>
        {pool.length > count && (
          <Button
            variant="ghost"
            onClick={() => {
              setOffset((o) => (o + count >= pool.length ? 0 : o + count))
              setSkipped(new Set())
            }}
          >
            Andre forslag
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            dismissToday()
            setDismissed(true)
          }}
        >
          Nei takk
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Eller <ChooseYourself /> under Legg til.
      </p>
    </div>
  )
}
