// Tiny hash router. Hash routes keep old shared links (#/liste?n=…&t=…) working.
import { useSyncExternalStore } from "react"

export interface Route {
  name: string
  params: string[]
  query: URLSearchParams
}

function parse(): Route {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?")
  const [name = "ov", ...params] = path.split("/")
  return { name: name || "ov", params: params.map(decodeURIComponent), query: new URLSearchParams(query) }
}

let current: Route = typeof location === "undefined" ? { name: "ov", params: [], query: new URLSearchParams() } : parse()
const listeners = new Set<() => void>()

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    current = parse()
    listeners.forEach((l) => l())
    window.scrollTo(0, 0)
  })
}

export function useRoute() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => current,
  )
}

export const navigate = (hash: string) => {
  location.hash = hash
}

/** Change the URL without adding a history entry, then re-render */
export function replaceRoute(hash: string) {
  history.replaceState(null, "", hash)
  current = parse()
  listeners.forEach((l) => l())
}
