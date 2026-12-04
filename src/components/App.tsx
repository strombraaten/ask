import * as React from "react"
import { CardsIcon, ChartBarIcon, MagnifyingGlassIcon, PlusIcon, type Icon } from "@phosphor-icons/react"
import { Toaster } from "@/components/ui/sonner"
import { ModeToggle } from "@/components/ModeToggle"
import { AppDialog } from "@/components/Dialogs"
import { Home } from "@/components/views/Home"
import { Session } from "@/components/views/Session"
import { Learn } from "@/components/views/Learn"
import { Drill } from "@/components/views/Drill"
import { Dictionary } from "@/components/views/Dictionary"
import { Stats } from "@/components/views/Stats"
import { getSign, loadDb } from "@/lib/data"
import { openDialog } from "@/lib/dialog"
import { replaceRoute, useRoute } from "@/lib/router"
import { importList, pruneMissing } from "@/lib/store"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

const TABS: { tab: string; href: string; label: string; icon: Icon }[] = [
  { tab: "ov", href: "#/ov", label: "Øv", icon: CardsIcon },
  { tab: "laer", href: "#/laer", label: "Legg til", icon: PlusIcon },
  { tab: "ordbok", href: "#/ordbok", label: "Ordbok", icon: MagnifyingGlassIcon },
  { tab: "statistikk", href: "#/statistikk", label: "Fremgang", icon: ChartBarIcon },
]

const TAB_FOR_ROUTE: Record<string, string> = { okt: "ov", liste: "laer", gjennomgang: "laer" }

export function App() {
  const [ready, setReady] = React.useState<"loading" | "ok" | "error">("loading")
  const route = useRoute()
  const online = useOnline()

  React.useEffect(() => {
    loadDb()
      .then(() => {
        pruneMissing()
        setReady("ok")
      })
      .catch(() => setReady("error"))
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  // Shared list links: #/liste?n=Name&t=word1|word2
  React.useEffect(() => {
    if (ready !== "ok" || route.name !== "liste") return
    const name = (route.query.get("n") || "Delt liste").slice(0, 80)
    const words = (route.query.get("t") || "").split("|").filter((w) => getSign(w))
    replaceRoute("#/laer")
    if (!words.length) return
    const id = importList(name, words)
    toast.success(`Lista «${name}» er lagt til`)
    openDialog({ kind: "list", id })
  }, [ready, route])

  const activeTab = TAB_FOR_ROUTE[route.name] ?? route.name

  let view: React.ReactNode
  if (ready === "loading") view = <p className="mt-[30vh] text-center text-muted-foreground">Laster tegn …</p>
  else if (ready === "error")
    view = (
      <p className="mt-[30vh] text-center text-muted-foreground">
        Klarte ikke å laste tegnene. Sjekk nettforbindelsen og prøv igjen.
      </p>
    )
  else if (route.name === "okt") view = <Session />
  else if (route.name === "laer" || route.name === "liste") view = <Learn />
  else if (route.name === "gjennomgang") view = <Drill id={route.params[0]} runKey={route.query.get("ny") ?? ""} />
  else if (route.name === "ordbok") view = <Dictionary />
  else if (route.name === "statistikk") view = <Stats />
  else view = <Home />

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-card pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4 sm:px-6">
          <a href="#/ov" className="text-sm font-semibold tracking-tight text-foreground transition-colors hover:text-primary">
            Tegnøving
          </a>
          <nav className="flex items-center gap-1" aria-label="Hovedmeny">
            {TABS.map((t) => (
              <a
                key={t.tab}
                href={t.href}
                aria-current={activeTab === t.tab ? "page" : undefined}
                className={cn(
                  "hidden rounded-md px-3 py-1.5 text-sm font-medium transition-colors sm:block",
                  activeTab === t.tab
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {t.label}
              </a>
            ))}
            {!online && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">Frakoblet</span>
            )}
            <ModeToggle />
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-10">
        {view}
      </main>

      {/* Bottom tabs on phones; the top bar holds the same links on larger screens */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 gap-1 border-t bg-card px-2 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:hidden"
        aria-label="Hovedmeny"
      >
        {TABS.map(({ tab, href, label, icon: TabIcon }) => (
          <a
            key={tab}
            href={href}
            aria-current={activeTab === tab ? "page" : undefined}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-lg py-1.5 text-[11px] transition-colors",
              activeTab === tab ? "bg-muted font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            <TabIcon className="size-5" weight={activeTab === tab ? "fill" : "regular"} />
            {label}
          </a>
        ))}
      </nav>

      <AppDialog />
      <Toaster position="top-center" />
    </div>
  )
}

function useOnline() {
  const [online, setOnline] = React.useState(true)
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    update()
    window.addEventListener("online", update)
    window.addEventListener("offline", update)
    return () => {
      window.removeEventListener("online", update)
      window.removeEventListener("offline", update)
    }
  }, [])
  return online
}
