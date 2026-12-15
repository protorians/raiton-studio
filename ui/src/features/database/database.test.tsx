import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {DatabaseView} from "./database-view.tsx"

const schema = {
  tables: [
    {
      name: "users",
      columns: [
        {name: "id", type: "text", nullable: false, primaryKey: true},
        {name: "email", type: "text", nullable: false},
      ],
      primaryKey: ["id"],
      foreignKeys: [],
      indexes: [{name: "users_email_idx", columns: ["email"], unique: true}],
      rowCount: 42,
      sizeBytes: 2048,
    },
    {
      name: "orders",
      columns: [
        {name: "id", type: "text", nullable: false, primaryKey: true},
        {name: "user_id", type: "text", nullable: false},
        {name: "card_token", type: "text", nullable: false},
      ],
      primaryKey: ["id"],
      foreignKeys: [{column: "user_id", referencesTable: "users", referencesColumn: "id"}],
      indexes: [],
      rowCount: 10,
      sizeBytes: 1024,
      maskedColumns: ["card_token"],
    },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function mockApi() {
  const calls: Array<{url: string; method: string; body?: any}> = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      const body = init?.body ? JSON.parse(String(init.body)) : undefined
      calls.push({url, method, body})
      const respond = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}})
      if (url.includes("/database/schema")) return respond(schema)
      if (url.includes("/database/tables/users/rows")) {
        return respond({items: [{id: "u1", email: "alice@example.test"}], total: 60, limit: 25, offset: 0})
      }
      if (url.includes("/database/query")) {
        return respond({
          columns: ["id", "email"],
          rows: [{id: "u1", email: "alice@example.test"}],
          rowCount: 1,
          durationMs: 3,
          mode: "read",
        })
      }
      if (url.includes("/database/explain")) {
        return respond({plan: "Seq Scan on users", estimatedRows: 42, durationMs: 1})
      }
      return respond({}, 404)
    }),
  )
  return calls
}

describe("database view", () => {
  it("browses schema, paginates rows, runs a query and explains it", async () => {
    const calls = mockApi()
    render(<DatabaseView locale="en" />)
    expect(await screen.findByText(/Read-only mode/)).toBeTruthy()
    expect(screen.getAllByText(/card_token/).length).toBeGreaterThan(0)

    fireEvent.click(await screen.findByRole("button", {name: /users/}))
    expect(await screen.findByText("alice@example.test")).toBeTruthy()

    fireEvent.change(screen.getByLabelText("Filter value"), {target: {value: "alice"}})
    await waitFor(() =>
      expect(
        calls.some((call) => call.url.includes("/database/tables/users/rows") && call.url.includes("filter=")),
      ).toBe(true),
    )

    fireEvent.click(screen.getByRole("button", {name: "Next"}))
    await waitFor(() => expect(calls.some((call) => call.url.includes("offset=25"))).toBe(true))
    expect(screen.getByText(/26–26 of 60/)).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Run"}))
    await waitFor(() =>
      expect(calls.some((call) => call.url.includes("/database/query") && call.body?.sql.includes("SELECT"))).toBe(
        true,
      ),
    )
    expect(await screen.findByText(/1 rows/)).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Explain"}))
    expect(await screen.findByText("Seq Scan on users")).toBeTruthy()
    expect(calls.some((call) => call.url.includes("/database/explain"))).toBe(true)
  })

  it("renders relations and masked columns", async () => {
    mockApi()
    render(<DatabaseView locale="en" />)
    expect(await screen.findByText(/Masked columns: card_token/)).toBeTruthy()
    expect(screen.getByRole("img", {name: "ERD"})).toBeTruthy()
    expect(screen.getAllByText(/user_id/).length).toBeGreaterThan(0)
  })
})
