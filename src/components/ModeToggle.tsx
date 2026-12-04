import * as React from "react"
import { Sun, Moon } from "@phosphor-icons/react"
import { Button } from "@/components/ui/button"

export function ModeToggle() {
  // The pre-paint script in the layout has already set the class
  const [theme, setTheme] = React.useState<"light" | "dark">(() =>
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  )

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark")
  }, [theme])

  // Only store an explicit choice, so the system setting is followed until then
  function toggle() {
    const next = theme === "dark" ? "light" : "dark"
    localStorage.setItem("theme", next)
    setTheme(next)
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label="Bytt mellom lyst og mørkt tema"
      className="text-muted-foreground hover:text-foreground"
    >
      {/* Sun: visible in light mode, hidden in dark */}
      <Sun
        size={18}
        className="scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90 absolute"
      />
      {/* Moon: hidden in light mode, visible in dark */}
      <Moon
        size={18}
        className="scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0 absolute"
      />
    </Button>
  )
}
