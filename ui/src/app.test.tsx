import {fireEvent, render, screen} from "@testing-library/react"
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {clearAccessToken} from "./api/client.ts"
import {App} from "./app.tsx"

describe("Studio shell", () => {
  beforeEach(() => {
    clearAccessToken()
    localStorage.clear()
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify(
              String(url).includes("/session")
                ? {actorId: "alice", tenantId: "acme", scopes: ["studio:read"], capabilities: ["crud"]}
                : {status: "healthy", capabilities: ["crud"], checks: []},
            ),
            {
              status: 200,
              headers: {"Content-Type": "application/json"},
            },
          ),
      ),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearAccessToken()
  })

  it("renders the title and the resolved health", async () => {
    render(<App />)
    expect(screen.getByRole("heading", {name: "Raiton Studio"})).toBeTruthy()
    expect(await screen.findByText("Healthy")).toBeTruthy()
    expect(screen.getAllByText("crud").length).toBeGreaterThan(0)
  })

  it("switches the interface language", async () => {
    render(<App />)
    const select = screen.getByLabelText("Language") as HTMLSelectElement
    fireEvent.change(select, {target: {value: "fr"}})
    expect(await screen.findByText("Opérationnel")).toBeTruthy()
    expect(await screen.findByText("Vue d’ensemble")).toBeTruthy()
  })

  it("shows only navigation entries allowed by active capabilities", async () => {
    render(<App />)
    expect(await screen.findByRole("button", {name: "Resources"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "Database"})).toBeNull()
    expect(screen.queryByRole("button", {name: "Hub"})).toBeNull()
  })

  it("connects automatically in loopback mode without a token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify(
              String(url).includes("/session")
                ? {actorId: "loopback", tenantId: null, scopes: ["studio:admin"], capabilities: ["crud"]}
                : {status: "healthy", auth: {mode: "loopback"}, capabilities: ["crud"], checks: []},
            ),
            {status: 200, headers: {"Content-Type": "application/json"}},
          ),
      ),
    )
    render(<App />)
    expect(await screen.findByText(/Signed in as loopback/)).toBeTruthy()
    expect(screen.getByText(/Loopback authentication is enabled/)).toBeTruthy()
    expect(screen.queryByLabelText("Bearer token")).toBeNull()
    expect(screen.queryByRole("button", {name: "Disconnect"})).toBeNull()
  })

  it("keeps the bearer token in memory and never in localStorage", async () => {
    render(<App />)
    const input = screen.getByLabelText("Bearer token") as HTMLInputElement
    fireEvent.change(input, {target: {value: "fixture-session-token"}})
    fireEvent.click(screen.getByRole("button", {name: "Connect"}))
    expect(await screen.findByText(/Signed in as alice/)).toBeTruthy()
    expect(JSON.stringify(localStorage)).not.toContain("fixture-session-token")
    fireEvent.click(screen.getByRole("button", {name: "Disconnect"}))
    expect(screen.queryByText(/Signed in as alice/)).toBeNull()
  })
})
