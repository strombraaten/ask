import { StarIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { basisWords } from "@/lib/data"
import { openDialog } from "@/lib/dialog"
import { type State, addWords, counts, isAdded, streak, todayLog } from "@/lib/store"

/** Today's queue and activity, shown under Fremgang */
export function TodayCard({ s }: { s: State }) {
  const c = counts(s)
  const log = todayLog(s)
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2">
          <Stat value={c.new} label="Nye" className="bg-easy-soft text-easy" />
          <Stat value={c.learn} label="Igjen i dag" className="bg-again-soft text-again" />
          <Stat value={c.due} label="Repetisjon" className="bg-good-soft text-good" />
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm">
          <dt className="text-muted-foreground">Øvd i dag</dt>
          <dd className="text-right font-semibold tabular-nums">{log.r} kort</dd>
          <dt className="text-muted-foreground">Nye tegn i dag</dt>
          <dd className="text-right font-semibold tabular-nums">
            {log.n} / {s.settings.newPerDay}
          </dd>
          <dt className="text-muted-foreground">Dager på rad</dt>
          <dd className="text-right font-semibold tabular-nums">
            {streak(s) > 0 && <span aria-hidden>🔥 </span>}
            {streak(s)}
          </dd>
        </dl>
      </CardContent>
    </Card>
  )
}

function Stat({ value, label, className }: { value: number; label: string; className: string }) {
  return (
    <div className={`rounded-lg px-3 py-2.5 ${className}`}>
      <b className="block text-2xl font-bold tabular-nums">{value}</b>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

/** The user's own lists (e.g. «Månedens tegn») as highlighted cards */
export function ListCards({ s }: { s: State }) {
  return s.lists.map((l) => {
    const added = l.words.filter((w) => isAdded(s, w)).length
    return (
      <button
        key={l.id}
        onClick={() => openDialog({ kind: "list", id: l.id })}
        className="flex items-center gap-3 rounded-xl bg-sun p-4 text-left transition-transform active:scale-[.99]"
      >
        <StarIcon weight="fill" className="size-5 shrink-0 text-sun-strong" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{l.name}</div>
          <Progress value={(added / l.words.length) * 100} className="mt-2 bg-background/60 [&>div]:bg-sun-strong" />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {added}/{l.words.length}
        </span>
      </button>
    )
  })
}

/** First visit: nothing added yet */
export function Welcome({ onAdded }: { onAdded: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Velkommen <span aria-hidden>👋</span>
          </h1>
          <p className="mt-1 text-muted-foreground">
            Lær tegn til tale med flashcards, litt hver dag. Start med basisordforrådet – vanlige ord som brukes mye i tegn
            til tale.
          </p>
        </div>
        <Button
          size="lg"
          className="h-11"
          onClick={() => {
            const n = addWords(basisWords())
            toast.success(`La til ${n} kort`)
            onAdded()
          }}
        >
          Legg til basisordforråd ({basisWords().length} tegn)
        </Button>
        <Button variant="outline" asChild>
          <a href="#/laer">Velg tegn selv</a>
        </Button>
      </CardContent>
    </Card>
  )
}

export function HowItWorks() {
  return (
    <details className="group rounded-xl border bg-card p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Slik fungerer det</summary>
      <div className="mt-3 flex flex-col gap-2 text-muted-foreground">
        <p>
          Appen bruker <i>spaced repetition</i>: tegn du kan godt, ser du sjeldnere, mens tegn du strever med kommer oftere
          igjen.
        </p>
        <p>
          <b className="text-foreground">Tegn → ord:</b> Du ser tegnet. Hva betyr det? Nye tegn starter alltid slik.
          <br />
          <b className="text-foreground">Ord → tegn:</b> Du ser et ord. Gjør tegnet selv (gjerne med hendene!), og trykk
          «Vis tegnet» for å sjekke.
        </p>
        <p>
          Vær ærlig når du vurderer deg selv: <b className="text-again">Igjen</b> = kunne det ikke,{" "}
          <b className="text-hard">Vanskelig</b> = kom på det med nød og neppe, <b className="text-good">Bra</b> = kunne
          det, <b className="text-easy">Lett</b> = helt uten å tenke.
        </p>
        <p>Litt hver dag gir best effekt. 10 nye tegn om dagen blir ~300 tegn i måneden.</p>
      </div>
    </details>
  )
}
