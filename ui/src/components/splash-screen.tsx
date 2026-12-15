import {useEffect, useState} from "react"
import {cn} from "../lib/utils.ts"
import {BrandLogo} from "./brand-logo.tsx"

interface SplashScreenProps {
  /** Announced to assistive technology while the application boots. */
  label: string
  /** Time the splash stays fully visible before it starts fading. */
  minDuration?: number
  /** Fade-out duration; the splash unmounts once it elapses. */
  fadeDuration?: number
}

type SplashPhase = "holding" | "leaving" | "gone"

/**
 * Brand splash shown while the Studio bundle boots. It is purely decorative: the application
 * renders underneath, so a slow network never hides a failure behind the overlay.
 */
export function SplashScreen({label, minDuration = 1100, fadeDuration = 460}: SplashScreenProps) {
  const [phase, setPhase] = useState<SplashPhase>("holding")

  useEffect(() => {
    const leaveTimer = window.setTimeout(() => setPhase("leaving"), minDuration)
    const goneTimer = window.setTimeout(() => setPhase("gone"), minDuration + fadeDuration)
    return () => {
      window.clearTimeout(leaveTimer)
      window.clearTimeout(goneTimer)
    }
  }, [minDuration, fadeDuration])

  if (phase === "gone") return null

  return (
    <div className={cn("studio-splash", phase === "leaving" && "is-leaving")} role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <div className="studio-splash-grid" aria-hidden="true" />
      <div className="studio-splash-inner">
        <div className="studio-splash-emblem" aria-hidden="true">
          <BrandLogo decorative className="studio-splash-logo" />
        </div>
        <div className="studio-splash-word" aria-hidden="true">
          Raiton <span>Studio</span>
        </div>
        <div className="studio-splash-scope" aria-hidden="true">
          @raiton/studio
        </div>
        <div className="studio-splash-track" aria-hidden="true">
          <span />
        </div>
      </div>
    </div>
  )
}
