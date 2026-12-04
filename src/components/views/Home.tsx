import { PlayIcon, StarIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { basisWords } from "@/lib/data"
import { openDialog } from "@/lib/dialog"
import { cardWord, counts, isAdded, nextDueText, streak, todayLog, useAppState, addWords } from "@/lib/store"

function greeting() {
  const h = new Date().getHours()
  return h < 10 ? "God morgen" : h < 18 ? "Hei" : "God kveld"
}

export function Home() {
  const s = useAppState()
  const c = counts(s)
  const log = todayLog(s)
  const total = c.learn + c.due + c.new
  const words = new Set(Object.keys(s.cards).map(cardWord))
  const today = new Date().toLocaleDateString("nb", { weekday: "long", day: "numeric", month: "long" })

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
        <h1 className="text-2xl font-bold tracking-tight">
          {greeting()} <span aria-hidden>☀️</span>
        </h1>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2">
            <Stat value={c.new} label="Nye" className="bg-easy-soft text-easy" />
            <Stat value={c.learn} label="Lærer" className="bg-again-soft text-again" />
            <Stat value={c.due} label="Repetisjon" className="bg-good-soft text-good" />
          </div>
          {total > 0 ? (
            <Button size="lg" className="h-11" asChild>
              <a href="#/okt">
                <PlayIcon weight="fill" /> Start øving
              </a>
            </Button>
          ) : c.total > 0 ? (
            <p className="text-center text-sm text-muted-foreground">Ferdig for nå! {nextDueText(s)}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Du har ikke lagt til noen tegn ennå. Start med basisordforrådet – vanlige ord som brukes mye i tegn til tale.
            </p>
          )}
        </CardContent>
      </Card>

      {c.total === 0 && (
        <Button
          size="lg"
          className="h-11"
          onClick={() => {
            const n = addWords(basisWords())
            toast.success(`La til ${n} kort`)
          }}
        >
          Legg til basisordforråd ({basisWords().length} tegn)
        </Button>
      )}

      {s.lists.map((l) => {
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
      })}

      <Card>
        <CardContent>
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
            <dt className="text-muted-foreground">Tegn i læring</dt>
            <dd className="text-right font-semibold tabular-nums">{words.size}</dd>
          </dl>
        </CardContent>
      </Card>

      {c.total > 0 && c.newAvail === 0 && (
        <p className="text-sm text-muted-foreground">
          Alle tegnene dine er påbegynt.{" "}
          <a href="#/laer" className="text-primary underline underline-offset-2">
            Legg til flere tegn
          </a>{" "}
          for å lære nye.
        </p>
      )}

      <details className="group rounded-xl border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Slik fungerer det</summary>
        <div className="mt-3 flex flex-col gap-2 text-muted-foreground">
          <p>
            Appen bruker <i>spaced repetition</i>: tegn du kan godt, ser du sjeldnere, mens tegn du strever med kommer
            oftere igjen.
          </p>
          <p>
            <b className="text-foreground">Ord → tegn:</b> Du ser et ord. Gjør tegnet selv (gjerne med hendene!), og trykk
            «Vis tegnet» for å sjekke.
            <br />
            <b className="text-foreground">Tegn → ord:</b> Du ser tegnet. Hva betyr det?
          </p>
          <p>
            Vær ærlig når du vurderer deg selv: <b className="text-again">Igjen</b> = kunne det ikke,{" "}
            <b className="text-hard">Vanskelig</b> = kom på det med nød og neppe, <b className="text-good">Bra</b> = kunne
            det, <b className="text-easy">Lett</b> = helt uten å tenke.
          </p>
          <p>Litt hver dag gir best effekt. 10 nye tegn om dagen blir ~300 tegn i måneden.</p>
        </div>
      </details>
    </div>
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
