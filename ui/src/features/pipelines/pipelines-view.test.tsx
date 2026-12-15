import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {PipelinesView} from "./pipelines-view.tsx"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("pipelines view", () => {
  it("renders routes, graph, timeline, ecosystem and manifest diff", async () => {
    const calls: Array<{url: string; method: string}> = []
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        const method = init?.method ?? "GET"
        calls.push({url, method})
        const respond = (data: unknown) =>
          new Response(JSON.stringify(data), {status: 200, headers: {"Content-Type": "application/json"}})
        if (url.includes("/pipelines/routes/") && url.includes("/timeline")) {
          return respond({
            routeId: "GET /orders",
            timeline: [
              {name: "auth", kind: "guard", durationMs: 2, status: "ok"},
              {name: "list", kind: "handler", durationMs: 5, status: "ok"},
            ],
          })
        }
        if (url.includes("/pipelines/routes")) {
          return respond([
            {
              routeId: "GET /orders",
              controller: "OrdersController",
              handler: "list",
              middleware: [{name: "requestId"}],
              guards: [{name: "auth"}],
              validation: [],
              events: [],
              jobs: [],
              origin: "scan",
            },
          ])
        }
        if (url.includes("/pipelines/graph")) {
          return respond({
            nodes: [
              {id: "route:1", type: "route", label: "GET /orders"},
              {id: "handler:1", type: "handler", label: "OrdersController.list"},
              {id: "plugin:1", type: "plugin", label: "orders-plugin"},
            ],
            edges: [{id: "e1", source: "route:1", target: "handler:1"}],
          })
        }
        if (url.includes("/pipelines/ecosystem")) {
          return respond({
            plugins: [{name: "orders-plugin"}],
            hooks: ["onStart"],
            events: ["OrderCreated"],
            queues: ["mail"],
          })
        }
        if (url.includes("/pipelines/diff")) {
          return respond({
            baselineAt: "2026-01-01T00:00:00.000Z",
            currentAt: "2026-01-01T00:05:00.000Z",
            breaking: true,
            contracts: [
              {
                routeId: "GET /orders",
                direction: "input",
                breaking: true,
                changes: [{path: "id", kind: "changed", breaking: true}],
              },
            ],
            routes: {added: ["POST /orders"], removed: [], changed: ["GET /orders"]},
            plugins: {added: ["billing"], removed: []},
            resources: {added: [], removed: []},
            hooks: {added: [], removed: []},
            queues: {added: [], removed: []},
          })
        }
        if (url.includes("/pipelines/snapshot")) return respond({capturedAt: "2026-01-01T00:05:00.000Z"})
        return respond({})
      }),
    )
    render(<PipelinesView locale="en" />)
    expect(await screen.findByText("OrdersController.list")).toBeTruthy()
    expect(screen.getAllByText("orders-plugin").length).toBeGreaterThan(0)
    expect(screen.getByText("Breaking change", {selector: "p"})).toBeTruthy()
    expect(screen.getByText(/POST \/orders/)).toBeTruthy()
    expect(screen.getByText(/changed id!/)).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Timeline"}))
    expect(
      await screen.findByText(
        (_, element) => element?.tagName === "SPAN" && element.textContent?.includes("guard · auth") === true,
      ),
    ).toBeTruthy()
    expect(
      screen.getByText(
        (_, element) => element?.tagName === "SPAN" && element.textContent?.includes("handler · list") === true,
      ),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Capture baseline"}))
    await waitFor(() =>
      expect(calls.some((call) => call.method === "POST" && call.url.includes("/pipelines/snapshot"))).toBe(true),
    )
    expect(await screen.findByText("Baseline captured")).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "List"}))
    expect(screen.getByRole("button", {name: "GET /orders, route"})).toBeTruthy()
    expect(screen.getByRole("button", {name: "OrdersController.list, handler"})).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Isometric"}))
    expect(screen.getByRole("button", {name: "GET /orders, route"})).toBeTruthy()
    expect(screen.getByRole("button", {name: "OrdersController.list, handler"})).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Full page"}))
    expect(document.querySelector(".flow-shell")?.classList.contains("is-fullpage")).toBe(true)
    fireEvent.click(screen.getByRole("button", {name: "Exit full page"}))
    expect(document.querySelector(".flow-shell")?.classList.contains("is-fullpage")).toBe(false)
  })
})
