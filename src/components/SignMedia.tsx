import * as React from "react"
import { type MediaKind, type Sign, mediaUrl } from "@/lib/data"
import { setSetting, useAppState } from "@/lib/store"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const LABELS: Record<MediaKind, string> = { video: "Video", foto: "Foto", hend: "Tegning", bilde: "Bilde" }

// Videos can't be cached offline, so start with a picture when there's no network
const preferred = (kinds: MediaKind[]) =>
  (!navigator.onLine && kinds.find((k) => k !== "video")) || kinds[0]
const SPEEDS = [1, 0.75, 0.5]

/**
 * Video / photo / drawing of a sign, with tabs and playback speed.
 * With `fit`, the media shrinks to fit a fixed-height flex column (practice
 * cards), so the answer and buttons stay on screen on small phones.
 */
export function SignMedia({ sign, hideBilde = false, fit = false }: { sign: Sign; hideBilde?: boolean; fit?: boolean }) {
  const { settings } = useAppState()
  const kinds = (["video", "foto", "hend", "bilde"] as MediaKind[]).filter(
    (k) => sign[k] && !(k === "bilde" && hideBilde),
  )
  const [kind, setKind] = React.useState<MediaKind | undefined>(() => preferred(kinds))
  const [failed, setFailed] = React.useState(false)
  const videoRef = React.useRef<HTMLVideoElement>(null)

  React.useEffect(() => {
    setKind(preferred(kinds))
    setFailed(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign.word])

  React.useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = settings.speed
  }, [settings.speed, kind])

  if (!kind) {
    return <div className="rounded-lg bg-muted px-4 py-10 text-center text-sm text-muted-foreground">Ingen illustrasjon</div>
  }

  const nextSpeed = () => setSetting("speed", SPEEDS[(SPEEDS.indexOf(settings.speed) + 1) % SPEEDS.length])

  return (
    <div className={cn("flex flex-col gap-2", fit && "min-h-0")}>
      <div
        className={cn(
          "overflow-hidden rounded-lg bg-black",
          fit && "relative h-[46vh] min-h-28 shrink",
          fit && kind !== "video" && !failed && "bg-white",
        )}
      >
        {failed ? (
          <div className="flex h-full items-center justify-center bg-muted px-4 py-10 text-center text-sm text-muted-foreground">
            Fikk ikke lastet {kind === "video" ? "video" : "bilde"}
            {typeof navigator !== "undefined" && !navigator.onLine ? " – du er frakoblet" : ""}.
          </div>
        ) : kind === "video" ? (
          <video
            ref={videoRef}
            key={sign.video}
            src={mediaUrl("video", sign.video)}
            muted
            autoPlay
            loop
            playsInline
            preload="auto"
            aria-label={`Video av tegnet «${sign.word}»`}
            className={cn("block w-full object-contain", fit ? "absolute inset-0 h-full" : "max-h-[46vh]")}
            onLoadedMetadata={(e) => (e.currentTarget.playbackRate = settings.speed)}
            onClick={(e) => (e.currentTarget.paused ? e.currentTarget.play() : e.currentTarget.pause())}
            onError={() => {
              // Fall back to a photo or drawing when the video won't load
              const fallback = kinds.find((k) => k !== "video")
              if (fallback) setKind(fallback)
              else setFailed(true)
            }}
          />
        ) : (
          <img
            key={kind}
            src={mediaUrl(kind, sign[kind])}
            alt={kind === "bilde" ? sign.word : `${kind === "hend" ? "Tegning" : "Foto"} av tegnet «${sign.word}»`}
            className={cn("block w-full bg-white object-contain", fit ? "absolute inset-0 h-full" : "max-h-[46vh]")}
            onError={() => setFailed(true)}
          />
        )}
      </div>
      <div className="flex items-center gap-2">
        <ToggleGroup
          type="single"
          value={kind}
          onValueChange={(v) => {
            if (v) {
              setKind(v as MediaKind)
              setFailed(false)
            }
          }}
          className="flex-1 rounded-lg bg-muted p-0.5"
          aria-label="Vis som"
        >
          {kinds.map((k) => (
            <ToggleGroupItem
              key={k}
              value={k}
              className="h-8 flex-1 rounded-md text-xs data-[state=on]:bg-card data-[state=on]:shadow-xs"
            >
              {LABELS[k]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {sign.video && (
          <Button variant="ghost" size="sm" onClick={nextSpeed} aria-label="Endre videohastighet" className="tabular-nums">
            {String(settings.speed).replace(".", ",")}×
          </Button>
        )}
      </div>
    </div>
  )
}

/** Small picture of the thing itself (e.g. a cucumber), when Tegnbanken has one */
export function ThingPicture({ sign, className = "" }: { sign: Sign; className?: string }) {
  if (!sign.bilde) return null
  return <img src={mediaUrl("bilde", sign.bilde)} alt="" className={`mx-auto max-h-[20vh] max-w-[65%] rounded-lg ${className}`} />
}
