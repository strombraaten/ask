import { DownloadSimpleIcon, UploadSimpleIcon, TrashIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SectionLabel } from "@/components/views/Learn"
import { HowItWorks, ListCards, TodayCard } from "@/components/views/Overview"
import { DAY, dayKey, dayStart, now } from "@/lib/srs"
import {
  type Mode,
  addWords,
  cardWord,
  counts,
  replaceState,
  resetState,
  setSetting,
  useAppState,
} from "@/lib/store"

export function Stats() {
  const s = useAppState()
  const c = counts(s)
  const ds = dayStart()

  // Reviews due over the next 7 days
  const forecast = Array<number>(7).fill(0)
  for (const card of Object.values(s.cards)) {
    if (card.s === "new") continue
    const d = card.s === "review" ? Math.max(0, Math.round((dayStart(card.due) - ds) / DAY)) : 0
    if (d < 7) forecast[d]++
  }
  const max = Math.max(1, ...forecast)
  const dayLabels = ["I dag", "I morgen", ...[2, 3, 4, 5, 6].map((i) => new Date(ds + i * DAY).toLocaleDateString("nb", { weekday: "short" }))]

  const last30 = Object.entries(s.log).filter(([k]) => k >= dayKey(now() - 29 * DAY))
  const rev30 = last30.reduce((a, [, l]) => a + l.r, 0)
  const ok30 = last30.reduce((a, [, l]) => a + (l.ok ?? 0), 0)
  const words = new Set(Object.keys(s.cards).map(cardWord))

  const exportData = () => {
    const blob = new Blob([JSON.stringify(s)], { type: "application/json" })
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `tegnovning-${dayKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const importData = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      if (!confirm(`Erstatte fremgangen på denne enheten med filen (${Object.keys(data.cards ?? {}).length} kort)?`)) return
      if (!replaceState(data)) throw new Error("invalid")
      toast.success("Importert")
    } catch {
      toast.error("Ugyldig fil")
    }
  }

  const rows: [string, string | number][] = [
    ["Tegn i læring", words.size],
    ["Kort totalt", c.total],
    ["Ikke påbegynt", c.total - c.mature - c.young - c.learning],
    ["Lærer nå", c.learning],
    ["Unge (intervall < 3 uker)", c.young],
    ["Modne (intervall ≥ 3 uker)", c.mature],
    ["Kort øvd siste 30 dager", rev30],
    ["Kunne det første gang, 30 dager", rev30 ? `${Math.round((ok30 / rev30) * 100)} %` : "–"],
  ]

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold tracking-tight">Fremgang</h1>

      <SectionLabel>I dag</SectionLabel>
      <TodayCard s={s} />
      <ListCards s={s} />

      <SectionLabel>Totalt</SectionLabel>

      <Card>
        <CardContent>
          <dl className="grid grid-cols-[1fr_auto] gap-2 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <p className="text-sm font-semibold">Repetisjoner neste 7 dager</p>
          <div className="mt-3 flex h-32 items-end gap-1.5">
            {forecast.map((n, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1 text-[11px] text-muted-foreground">
                <b className="font-semibold text-foreground tabular-nums">{n}</b>
                <i className="block w-full rounded-t bg-primary" style={{ height: `${Math.max(2, (n / max) * 80)}%` }} />
                <span className="first-letter:uppercase">{dayLabels[i]}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <SectionLabel>Innstillinger</SectionLabel>
      <Card className="py-0">
        <CardContent className="divide-y px-4">
          <label className="flex items-center justify-between gap-3 py-3 text-sm">
            <span>Nye tegn per dag</span>
            <Input
              type="number"
              min={0}
              max={100}
              defaultValue={s.settings.newPerDay}
              className="w-20"
              onBlur={(e) => {
                setSetting("newPerDay", Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                toast("Lagret")
              }}
            />
          </label>
          <div className="flex items-center justify-between gap-3 py-3 text-sm">
            <span>Korttyper for nye tegn</span>
            <Select
              value={s.settings.mode}
              onValueChange={(v) => {
                setSetting("mode", v as Mode)
                if (v === "begge") {
                  // Add missing sibling cards for signs already in learning
                  const n = addWords([...words])
                  toast(n ? `Lagret – la til ${n} kort for den andre retningen` : "Lagret")
                } else toast("Lagret – gjelder tegn du legger til fra nå")
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="begge">Begge retninger</SelectItem>
                <SelectItem value="prod">Ord → tegn</SelectItem>
                <SelectItem value="gjenk">Tegn → ord</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between gap-3 py-3 text-sm">
            <span>Videohastighet</span>
            <Select value={String(s.settings.speed)} onValueChange={(v) => setSetting("speed", Number(v))}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[1, 0.75, 0.5].map((v) => (
                  <SelectItem key={v} value={String(v)}>
                    {String(v).replace(".", ",")}×
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <SectionLabel>Sikkerhetskopi</SectionLabel>
      <Card>
        <CardContent className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Fremgangen lagres bare på denne enheten. Ta en sikkerhetskopi innimellom, eller for å flytte til en annen enhet.
          </p>
          <Button variant="outline" onClick={exportData}>
            <DownloadSimpleIcon /> Eksporter fremgang
          </Button>
          <Button variant="outline" asChild>
            <label className="cursor-pointer">
              <UploadSimpleIcon /> Importer fremgang
              <input type="file" accept="application/json,.json" hidden onChange={(e) => importData(e.target.files?.[0])} />
            </label>
          </Button>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => {
              if (!confirm("Slette all fremgang og alle tegn i læring? Dette kan ikke angres.")) return
              resetState()
              toast("Nullstilt")
            }}
          >
            <TrashIcon /> Nullstill alt
          </Button>
        </CardContent>
      </Card>

      <HowItWorks />

      <footer className="mt-4 flex flex-col gap-1 text-center text-xs text-muted-foreground">
        <p>
          Tegn, foto og video tilhører{" "}
          <a href="https://www.minetegn.no/Tegnbanken-2016/" target="_blank" rel="noopener" className="underline underline-offset-2">
            Statped – Tegnbanken
          </a>{" "}
          og hentes direkte derfra. Video krever nett.
        </p>
        <p>
          Et av flere prosjekter{" "}
          <a href="https://simenlager.no/" className="underline underline-offset-2">
            Simen lager
          </a>
          .
        </p>
      </footer>
    </div>
  )
}
