import { CaretRightIcon, PlusIcon, StarIcon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { basisWords, groupStats } from "@/lib/data"
import { openDialog } from "@/lib/dialog"
import { type State, isAdded, useAppState } from "@/lib/store"

export const BASIS_NAME = "Basisordforråd for ASK"
export const BASIS_DESC =
  "Vanlige kjerneord som brukes mye i tegn til tale: ja, nei, mer, ferdig, spise, drikke, mamma, pappa, følelser, farger, tall, ukedager m.m."

export function Learn() {
  const s = useAppState()
  const basis = basisWords()
  const groups = groupStats()

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold tracking-tight">Legg til tegn</h1>
      <p className="text-sm text-muted-foreground">
        Velg hva du vil lære. Tegnene legges i køen og introduseres med {s.settings.newPerDay} nye om dagen (kan endres
        under Fremgang).
      </p>

      <SectionLabel>Mine lister</SectionLabel>
      {s.lists.length > 0 ? (
        <RowList>
          {s.lists.map((l) => (
            <DeckRow
              key={l.id}
              s={s}
              name={l.name}
              words={l.words}
              sub="Egen liste"
              icon={<StarIcon weight="fill" className="size-5 text-sun-strong" />}
              onClick={() => openDialog({ kind: "list", id: l.id })}
            />
          ))}
        </RowList>
      ) : (
        <p className="text-sm text-muted-foreground">
          Lag en liste med tegn du vil øve på, for eksempel «Månedens tegn» fra barnehagen.
        </p>
      )}
      <Button variant="outline" className="mt-1 h-10" onClick={() => openDialog({ kind: "listEdit" })}>
        <PlusIcon /> Ny liste
      </Button>

      <SectionLabel>Anbefalt start</SectionLabel>
      <RowList>
        <DeckRow
          s={s}
          name={BASIS_NAME}
          words={basis}
          sub="Kjerneord for hverdagen"
          onClick={() => openDialog({ kind: "deck", name: BASIS_NAME, words: basis, desc: BASIS_DESC })}
        />
      </RowList>

      <SectionLabel>Kategorier fra Tegnbanken</SectionLabel>
      <RowList>
        {groups.map((g) => (
          <DeckRow
            key={g.i}
            s={s}
            name={g.name}
            words={g.words}
            onClick={() => openDialog({ kind: "deck", name: g.name, words: g.words })}
          />
        ))}
      </RowList>
      <p className="mt-2 text-sm text-muted-foreground">
        Du kan også legge til enkelttegn fra{" "}
        <a href="#/ordbok" className="text-primary underline underline-offset-2">
          Ordboka
        </a>
        .
      </p>
    </div>
  )
}

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-4 flex items-center gap-3 text-[11px] font-medium tracking-widest text-muted-foreground uppercase after:h-px after:flex-1 after:bg-border">
      {children}
    </h2>
  )
}

export function RowList({ children }: { children: React.ReactNode }) {
  return <ul className="divide-y overflow-hidden rounded-xl border bg-card">{children}</ul>
}

function DeckRow({
  s,
  name,
  words,
  sub,
  icon,
  onClick,
}: {
  s: State
  name: string
  words: string[]
  sub?: string
  icon?: React.ReactNode
  onClick: () => void
}) {
  const n = words.filter((w) => isAdded(s, w)).length
  const all = n === words.length
  return (
    <li>
      <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/60">
        {icon}
        <div className="min-w-0 flex-1">
          <div className="font-medium first-letter:uppercase">{name}</div>
          <div className="text-xs text-muted-foreground">
            {sub ? `${sub} · ` : ""}
            {n} av {words.length} lagt til
          </div>
          <Progress value={(n / words.length) * 100} className="mt-2" />
        </div>
        {all ? (
          <span className="rounded-full bg-good-soft px-2 py-0.5 text-xs font-medium text-good">Alle</span>
        ) : (
          <CaretRightIcon className="size-4 text-muted-foreground" />
        )}
      </button>
    </li>
  )
}
