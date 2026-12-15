import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {InspectorsView} from "./inspectors-view.tsx"

const queues = [{name: "mail", waiting: 1, active: 0, completed: 3, failed: 2, dlq: 1}]
const events = [
  {
    id: "evt-1",
    name: "OrderCreated",
    payload: {email: "[redacted]"},
    consumers: ["mailer"],
    outboxStatus: "delivered",
  },
]
const jobs = [
  {
    id: "job-1",
    queue: "mail",
    name: "send-receipt",
    status: "failed",
    attempts: 1,
    maxAttempts: 3,
    payload: {to: "[redacted]"},
  },
  {id: "job-2", queue: "mail", name: "send-digest", status: "completed", attempts: 1},
]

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
      if (url.includes("/inspectors/queues/mail/jobs")) return respond({items: jobs})
      if (url.includes("/inspectors/jobs/job-1") && method === "GET") {
        return respond({...jobs[0], error: "SMTP unreachable", idempotencyKey: "receipt-1"})
      }
      if (url.includes("/inspectors/jobs/") && method === "POST") return respond({replayed: true})
      if (url.includes("/inspectors/queues")) return respond(queues)
      if (url.includes("/inspectors/events")) return respond(events)
      if (url.includes("/inspectors/outbox")) return respond(events)
      return respond({}, 404)
    }),
  )
  return calls
}

describe("inspectors view", () => {
  it("inspects a queue, job detail and replays a failed job", async () => {
    const calls = mockApi()
    render(<InspectorsView locale="en" />)
    const queueButton = await screen.findByRole("button", {name: /mail/})
    expect(screen.getAllByText("OrderCreated").length).toBeGreaterThan(0)
    expect(screen.getByText(/mailer/)).toBeTruthy()

    fireEvent.click(queueButton)
    expect(await screen.findByText("send-receipt")).toBeTruthy()

    fireEvent.click(screen.getAllByRole("button", {name: "Open"})[0]!)
    expect(await screen.findByText(/SMTP unreachable/)).toBeTruthy()
    expect(screen.getByText(/receipt-1/)).toBeTruthy()
    expect(screen.getAllByText(/redacted/).length).toBeGreaterThan(0)

    fireEvent.click(screen.getAllByRole("button", {name: "Replay"})[0]!)
    await waitFor(() =>
      expect(calls.some((call) => call.method === "POST" && call.url.includes("/inspectors/jobs/job-1/replay"))).toBe(
        true,
      ),
    )
    expect(await screen.findByText("Replay requested")).toBeTruthy()
  })

  it("requires explicit confirmation before replaying a completed job", async () => {
    const calls = mockApi()
    render(<InspectorsView locale="en" />)
    fireEvent.click(await screen.findByRole("button", {name: /mail/}))
    expect(await screen.findByText("send-digest")).toBeTruthy()

    fireEvent.click(screen.getAllByRole("button", {name: "Replay"})[1]!)
    expect(await screen.findByRole("alertdialog")).toBeTruthy()
    expect(calls.some((call) => call.method === "POST")).toBe(false)

    fireEvent.click(screen.getByRole("button", {name: "I confirm this operation"}))
    await waitFor(() => {
      const call = calls.find((entry) => entry.method === "POST" && entry.url.includes("/inspectors/jobs/job-2/replay"))
      expect(call?.body).toEqual({force: true})
    })
  })
})
