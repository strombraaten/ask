import { type Sign, mediaUrl } from "@/lib/data"

// Holds a reference so the preloading video isn't garbage collected
const held: { video?: HTMLVideoElement } = {}

/** Warm the browser cache for the next card's media */
export function preloadSign(sign: Sign | undefined) {
  if (!sign) return
  if (sign.video) {
    const v = document.createElement("video")
    v.preload = "auto"
    v.muted = true
    v.src = mediaUrl("video", sign.video)
    held.video = v
  }
  if (sign.foto) new Image().src = mediaUrl("foto", sign.foto)
}
