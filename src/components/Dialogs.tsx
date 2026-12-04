import * as React from "react"
import { PlayIcon, PlusIcon, ShareNetworkIcon, PencilSimpleIcon, TrashIcon, XIcon } from "@phosphor-icons/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SignMedia } from "@/components/SignMedia"
import { candidates, getDb, getSign, hasVideo } from "@/lib/data"
import { type DialogSpec, closeDialog, openDialog, useDialog } from "@/lib/dialog"
import { navigate } from "@/lib/router"
import {
  addWords,
  deleteList,
  getState,
  isAdded,
  listById,
  listLink,
  removeWord,
  saveList,
  useAppState,
} from "@/lib/store"

const kortPlural = (n: number) => `${n} kort`

export function AppDialog() {
  const spec = useDialog()
  return (
    <Dialog open={!!spec} onOpenChange={(o) => !o && closeDialog()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        {spec?.kind === "sign" && <SignDialog spec={spec} />}
        {spec?.kind === "deck" && <DeckDialog spec={spec} />}
        {spec?.kind === "list" && <ListDialog id={spec.id} />}
        {spec?.kind === "listEdit" && <ListEditor id={spec.id} />}
      </DialogContent>
    </Dialog>
  )
}

function SignDialog({ spec }: { spec: Extract<DialogSpec, { kind: "sign" }> }) {
  const s = useAppState()
  const sign = getSign(spec.word)
  if (!sign) return null
  const added = isAdded(s, sign.word)
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl first-letter:uppercase">{sign.word}</DialogTitle>
        {sign.groups.length > 0 && (
          <DialogDescription>{sign.groups.map((g) => getDb().groups[g]).join(" · ")}</DialogDescription>
        )}
      </DialogHeader>
      <SignMedia sign={sign} />
      <div className="flex flex-col gap-2">
        {added ? (
          <Button
            variant="outline"
            onClick={() => {
              removeWord(sign.word)
              toast(`«${sign.word}» fjernet`)
            }}
          >
            Fjern fra læring
          </Button>
        ) : (
          <Button
            onClick={() => {
              addWords([sign.word])
              toast.success(`«${sign.word}» lagt til`)
            }}
          >
            <PlusIcon /> Legg til i læring
          </Button>
        )}
        {spec.back && (
          <Button variant="ghost" onClick={() => openDialog(spec.back!)}>
            Tilbake
          </Button>
        )}
      </div>
    </>
  )
}

function DeckDialog({ spec }: { spec: Extract<DialogSpec, { kind: "deck" }> }) {
  const s = useAppState()
  const { words, name, desc } = spec
  const withVideo = words.filter(hasVideo)
  const notAdded = words.filter((w) => !isAdded(s, w))
  const notAddedVideo = notAdded.filter(hasVideo)
  const add = (list: string[]) => {
    const n = addWords(list)
    closeDialog()
    toast.success(`La til ${list.length} tegn (${kortPlural(n)})`)
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl first-letter:uppercase">{name}</DialogTitle>
        <DialogDescription>
          {desc ? `${desc} ` : ""}
          {words.length} tegn, {withVideo.length} med video.{" "}
          {notAdded.length ? `${notAdded.length} er ikke lagt til ennå.` : "Alle er lagt til."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        {notAddedVideo.length > 0 && (
          <Button size="lg" onClick={() => add(notAddedVideo)}>
            Legg til {notAddedVideo.length} tegn med video
          </Button>
        )}
        {notAdded.length > notAddedVideo.length && (
          <Button variant="outline" onClick={() => add(notAdded)}>
            Legg til alle {notAdded.length} (også de uten video)
          </Button>
        )}
        {notAdded.length > 20 && (
          <Button variant="outline" onClick={() => add((notAddedVideo.length >= 20 ? notAddedVideo : notAdded).slice(0, 20))}>
            Legg til 20 første
          </Button>
        )}
      </div>
      <div>
        <p className="mb-2 text-[11px] font-medium tracking-widest text-muted-foreground uppercase">Tegn</p>
        <div className="flex flex-wrap gap-1.5">
          {words.slice(0, 400).map((w) => (
            <button
              key={w}
              onClick={() => openDialog({ kind: "sign", word: w, back: spec })}
              className={`rounded-full border px-2.5 py-1 text-xs ${isAdded(s, w) ? "border-transparent bg-good-soft font-medium text-good" : "text-muted-foreground hover:bg-muted"}`}
            >
              {w}
            </button>
          ))}
          {words.length > 400 && <span className="text-xs text-muted-foreground">…</span>}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Grønne tegn er allerede lagt til.</p>
      </div>
    </>
  )
}

function ListDialog({ id }: { id: string }) {
  const s = useAppState()
  const l = listById(s, id)
  if (!l) return null
  const words = l.words.filter((w) => getSign(w))
  const notAdded = words.filter((w) => !isAdded(s, w))
  const share = async () => {
    const link = listLink(l)
    try {
      if (navigator.share) await navigator.share({ title: l.name, text: `Øv på «${l.name}» i Tegnøving`, url: link })
      else {
        await navigator.clipboard.writeText(link)
        toast.success("Lenke kopiert")
      }
    } catch {
      /* share sheet dismissed */
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">{l.name}</DialogTitle>
        <DialogDescription>
          {words.length} tegn.{" "}
          {notAdded.length
            ? `${notAdded.length} er ikke lagt til i repetisjonen ennå.`
            : "Alle er lagt til i repetisjonen."}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          onClick={() => {
            closeDialog()
            navigate(`#/gjennomgang/${l.id}?ny=${Date.now()}`)
          }}
        >
          <PlayIcon weight="fill" /> Øv på lista nå
        </Button>
        {notAdded.length > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              const n = addWords(words, { first: true })
              toast.success(`La til ${kortPlural(n)} først i køen`)
            }}
          >
            <PlusIcon /> Legg til i daglig repetisjon
          </Button>
        )}
        <p className="text-xs text-muted-foreground">
          «Øv på lista nå» er fri øving som ikke påvirker repetisjonsplanen. Legg tegnene til i daglig repetisjon for å
          huske dem på lang sikt.
        </p>
      </div>
      <ul className="divide-y overflow-hidden rounded-xl border">
        {words.map((w) => (
          <li key={w}>
            <button
              onClick={() => openDialog({ kind: "sign", word: w, back: { kind: "list", id } })}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-muted/60"
            >
              <span className="font-medium">{w}</span>
              {isAdded(s, w) && (
                <Badge variant="secondary" className="bg-good-soft text-good">
                  I læring
                </Badge>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-3 gap-2">
        <Button variant="outline" onClick={share}>
          <ShareNetworkIcon /> Del
        </Button>
        <Button variant="outline" onClick={() => openDialog({ kind: "listEdit", id })}>
          <PencilSimpleIcon /> Rediger
        </Button>
        <Button
          variant="outline"
          className="text-destructive"
          onClick={() => {
            if (!confirm(`Slette lista «${l.name}»? Tegnene blir værende i repetisjonen.`)) return
            deleteList(id)
            closeDialog()
          }}
        >
          <TrashIcon /> Slett
        </Button>
      </div>
    </>
  )
}

interface Pick {
  q: string
  opts: string[]
  sel: string | null
}

function ListEditor({ id }: { id?: string }) {
  const existing = id ? listById(getState(), id) : undefined
  const [name, setName] = React.useState(existing?.name ?? "")
  const [text, setText] = React.useState("")
  const [picks, setPicks] = React.useState<Pick[]>(
    () => existing?.words.map((w) => ({ q: w, opts: [w], sel: w })) ?? [],
  )
  const [preview, setPreview] = React.useState<number | null>(null)

  const find = () => {
    const found = text
      .split(/[,\n;]+/)
      .map((x) => x.trim())
      .filter(Boolean)
      .map((q) => {
        const opts = candidates(q)
        return { q, opts, sel: opts[0] ?? null }
      })
    setPicks((p) => [...p, ...found])
    setText("")
  }

  const save = () => {
    const words = [...new Set(picks.map((p) => p.sel).filter((w): w is string => !!w))]
    if (!words.length) {
      toast.error("Legg til minst ett tegn")
      return
    }
    const listId = saveList({ id, name: name.trim() || "Min liste", words })
    openDialog({ kind: "list", id: listId })
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">{existing ? "Rediger liste" : "Ny liste"}</DialogTitle>
        <DialogDescription>Skriv inn ordene, så finner appen tegnene. Velg riktig variant der det er flere.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Navn
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="F.eks. Månedens tegn – desember" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Ord (skill med komma eller ny linje)
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="hei, ha det, glad, lei seg" />
        </label>
        <Button variant="outline" onClick={find} disabled={!text.trim()}>
          Finn tegn
        </Button>
        {picks.map((p, i) => (
          <div key={`${p.q}-${i}`} className="rounded-xl border bg-card p-3">
            <div className="flex items-center justify-between gap-2">
              <b className="font-semibold">{p.q}</b>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Fjern ${p.q}`}
                onClick={() => setPicks((ps) => ps.filter((_, j) => j !== i))}
              >
                <XIcon />
              </Button>
            </div>
            {p.opts.length ? (
              <>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.opts.map((o) => (
                    <button
                      key={o}
                      aria-pressed={o === p.sel}
                      onClick={() => setPicks((ps) => ps.map((x, j) => (j === i ? { ...x, sel: o } : x)))}
                      className="rounded-full border px-2.5 py-1 text-xs aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-semibold aria-pressed:text-primary"
                    >
                      {o}
                      {hasVideo(o) ? "" : " (uten video)"}
                    </button>
                  ))}
                </div>
                <button
                  className="mt-2 text-xs text-primary underline underline-offset-2"
                  onClick={() => setPreview(preview === i ? null : i)}
                >
                  {preview === i ? "Skjul tegnet" : "Se valgt tegn"}
                </button>
                {preview === i && p.sel && getSign(p.sel) && (
                  <div className="mt-2">
                    <SignMedia sign={getSign(p.sel)!} />
                  </div>
                )}
              </>
            ) : (
              <p className="mt-1 text-xs text-muted-foreground">
                Fant ikke noe tegn. Prøv et annet ord eller søk i Ordboka.
              </p>
            )}
          </div>
        ))}
        <Button size="lg" onClick={save}>
          Lagre lista
        </Button>
      </div>
    </>
  )
}
