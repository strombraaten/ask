// Global dialog state: one dialog at a time, opened from anywhere in the app.
import { useSyncExternalStore } from "react"

export type DialogSpec =
  | { kind: "sign"; word: string; back?: DialogSpec }
  | { kind: "deck"; name: string; words: string[]; desc?: string }
  | { kind: "list"; id: string }
  | { kind: "listEdit"; id?: string }

let current: DialogSpec | null = null
const listeners = new Set<() => void>()

export function openDialog(spec: DialogSpec | null) {
  current = spec
  listeners.forEach((l) => l())
}
export const closeDialog = () => openDialog(null)

export function useDialog() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => current,
  )
}
