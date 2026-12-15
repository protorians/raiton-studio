import {fireEvent, render, screen, within} from "@testing-library/react"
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
    expect(within(screen.getByRole("banner")).getByText("Raiton Studio")).toBeTruthy()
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
    await screen.findByRole("button", {name: "Workspace"})
    expect(await screen.findByRole("menuitem", {name: "Resources"})).toBeTruthy()
    expect(screen.queryByRole("menuitem", {name: "Database"})).toBeNull()
    expect(screen.queryByRole("button", {name: "Hub"})).toBeNull()
  })

  it("groups navigation into at most three top-level entries with submenus open by default", async () => {
    const capabilities = [
      "crud",
      "inspectors",
      "playground",
      "agent-console",
      "seeds",
      "pipelines",
      "architecture",
      "debug-tools",
      "observability",
      "database",
      "hub",
    ]
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async (url: string) =>
          new Response(
            JSON.stringify(
              String(url).includes("/session")
                ? {actorId: "alice", tenantId: "acme", scopes: ["studio:admin"], capabilities}
                : {status: "healthy", capabilities, checks: []},
            ),
            {status: 200, headers: {"Content-Type": "application/json"}},
          ),
      ),
    )
    render(<App />)
    const nav = await screen.findByRole("navigation", {name: "Studio"})
    await screen.findByRole("button", {name: "Operations"})
    expect(
      within(nav)
        .getAllByRole("button")
        .map((button) => button.textContent?.trim()),
    ).toEqual(["Overview", "Workspace", "Operations"])

    const workspace = within(nav).getByRole("button", {name: "Workspace"})
    const operations = within(nav).getByRole("button", {name: "Operations"})
    expect(workspace.getAttribute("aria-expanded")).toBe("true")
    expect(operations.getAttribute("aria-expanded")).toBe("true")
    expect(within(nav).getByRole("menuitem", {name: "Resources"})).toBeTruthy()
    expect(within(nav).getByRole("menuitem", {name: "Architecture"})).toBeTruthy()
    expect(within(nav).getByRole("menuitem", {name: "Database"})).toBeTruthy()
    expect(within(nav).getByRole("menuitem", {name: "Diagnostics"})).toBeTruthy()

    fireEvent.click(workspace)
    expect(workspace.getAttribute("aria-expanded")).toBe("false")
    expect(within(nav).queryByRole("menuitem", {name: "Resources"})).toBeNull()
    expect(within(nav).getByRole("menuitem", {name: "Database"})).toBeTruthy()

    fireEvent.click(workspace)
    expect(workspace.getAttribute("aria-expanded")).toBe("true")
    expect(within(nav).getByRole("menuitem", {name: "Resources"})).toBeTruthy()

    fireEvent.click(within(nav).getByRole("menuitem", {name: "Database"}))
    expect(within(nav).getByRole("menuitem", {name: "Database"})).toBeTruthy()
    expect(within(nav).getByRole("button", {name: "Operations"}).className).toContain("is-active")

    fireEvent.keyDown(document, {key: "Escape"})
    expect(within(nav).queryByRole("menu")).toBeNull()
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
