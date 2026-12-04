import {fireEvent, render, screen} from "@testing-library/react"
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {App} from "./app.tsx"

describe("Studio shell", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({status: "healthy", capabilities: ["crud"]}), {
            status: 200,
            headers: {"Content-Type": "application/json"},
          }),
      ),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders the title and the resolved health", async () => {
    render(<App />)
    expect(screen.getByRole("heading", {name: "Raiton Studio"})).toBeTruthy()
    expect(await screen.findByText("Healthy")).toBeTruthy()
    expect(screen.getByText("crud")).toBeTruthy()
  })

  it("switches the interface language", async () => {
    render(<App />)
    const select = screen.getByLabelText("Language") as HTMLSelectElement
    fireEvent.change(select, {target: {value: "fr"}})
    expect(await screen.findByText("Santé")).toBeTruthy()
  })
})
