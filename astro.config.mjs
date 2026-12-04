// @ts-check

import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"
import react from "@astrojs/react"
import AstroPWA from "@vite-pwa/astro"

// Served from GitHub Pages at strombraaten.github.io/ask (simenlager.no/tegn redirects there)
const base = "/ask"

// https://astro.build/config
export default defineConfig({
  site: "https://strombraaten.github.io",
  base,
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    react(),
    AstroPWA({
      registerType: "autoUpdate",
      base: `${base}/`,
      scope: `${base}/`,
      includeAssets: ["icons/*", "data/signs.json"],
      manifest: {
        name: "Tegnøving – lær tegn til tale",
        short_name: "Tegnøving",
        description: "Lær tegn til tale (ASK) med flashcards og spaced repetition.",
        lang: "nb",
        start_url: `${base}/#/ov`,
        scope: `${base}/`,
        display: "standalone",
        orientation: "portrait",
        background_color: "#f5f3f2",
        theme_color: "#0069a8",
        icons: [
          { src: "icons/icon.svg", sizes: "any", type: "image/svg+xml" },
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The plugin precaches the page as "/ask" (no trailing slash), so match that key
        navigateFallback: base,
        globPatterns: ["**/*.{html,js,css,svg,png,woff2,json}"],
        runtimeCaching: [
          {
            // Sign photos and drawings from Tegnbanken (videos stay network-only: no CORS)
            urlPattern: /^https:\/\/www\.minetegn\.no\/.*\.(?:jpe?g|png|gif)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "tegnbanken-images",
              expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
