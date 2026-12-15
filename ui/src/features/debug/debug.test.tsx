import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {DebugView} from "./debug-view.tsx"

const trace = {
  requestId: "req-1",
  route: "POST /orders",
  status: 500,
  durationMs: 18,
  replayable: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function mockApi() {
  const calls: Array<{url: string; method: string; body?: unknown}> = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({url, method, body})
      const respond = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}})
      if (url.includes("/debug/requests")) return respond([trace])
      if (url.includes("/debug/logs")) return respond([{level: "error", message: "validation failed"}])
      if (url.includes("/debug/explain/req-1")) {
        return respond({
          ...trace,
          rootCause: "amount is required",
          expected: {amount: "number"},
          received: {},
          actions: ["Send amount", "Retry"],
          timeline: [{name: "validate", kind: "validation", durationMs: 2, status: "fail"}],
        })
      }
      if (url.includes("/debug/replay/req-1") && method === "POST") return respond({...trace, status: 200})
      return respond({}, 404)
    }),
  )
  return calls
}

describe("debug view", () => {
  it("filters requests, explains the failure and requires confirmation for replay", async () => {
    const calls = mockApi()
    render(<DebugView locale="en" />)
    expect(await screen.findByText("POST /orders")).toBeTruthy()
    expect(screen.getByText(/validation failed/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText("Route"), {target: {value: "orders"}})
    fireEvent.change(screen.getByLabelText("Status"), {target: {value: "500"}})
    fireEvent.click(screen.getByRole("button", {name: "Apply"}))
    await waitFor(() =>
      expect(calls.some((call) => call.url.includes("/debug/requests") && call.url.includes("route=orders"))).toBe(
        true,
      ),
    )

    fireEvent.click(screen.getByRole("button", {name: "Explain"}))
    expect(await screen.findByText("amount is required")).toBeTruthy()
    expect(screen.getByText(/Send amount/)).toBeTruthy()
    expect(screen.getByText(/validate \(validation\)/)).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Replay"}))
    expect(await screen.findByText("Explicit confirmation required")).toBeTruthy()
    expect(calls.some((call) => call.method === "POST")).toBe(false)

    fireEvent.click(screen.getByRole("checkbox", {name: "I confirm the replay"}))
    fireEvent.click(screen.getByRole("button", {name: "Replay"}))
    await waitFor(() => {
      const call = calls.find((entry) => entry.method === "POST" && entry.url.includes("/debug/replay/req-1"))
      expect(call?.body).toEqual({force: true})
    })
    expect(await screen.findByText("Replay sent")).toBeTruthy()
  })
})
