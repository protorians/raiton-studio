import {act, render, screen} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {BrandLogo} from "./brand-logo.tsx"
import {SplashScreen} from "./splash-screen.tsx"

describe("brand identity", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("exposes an accessible name for the standalone logo", () => {
    render(<BrandLogo />)
    expect(screen.getByRole("img", {name: "Raiton Studio"})).toBeTruthy()
  })

  it("keeps the decorative logo out of the accessibility tree", () => {
    const {container} = render(<BrandLogo decorative />)
    const svg = container.querySelector("svg")
    expect(svg?.getAttribute("aria-hidden")).toBe("true")
    expect(screen.queryByRole("img")).toBeNull()
  })

  it("shows the splash, announces loading, then unmounts it", () => {
    vi.useFakeTimers()
    render(<SplashScreen label="Loading…" minDuration={200} fadeDuration={100} />)

    const splash = screen.getByRole("status")
    expect(splash.textContent).toContain("Loading…")

    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(screen.getByRole("status").className).toContain("is-leaving")

    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(screen.queryByRole("status")).toBeNull()
  })
})
