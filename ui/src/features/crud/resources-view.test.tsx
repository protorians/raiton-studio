import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {ResourcesView} from "./resources-view.tsx"

const resource = {
  id: "orders.order",
  module: "orders",
  name: "order",
  label: "Order",
  readOnly: false,
  schema: {
    type: "object",
    properties: {
      id: {type: "string"},
      reference: {type: "string"},
      amount: {type: "number"},
      status: {type: "string"},
    },
  },
}

const savedView = {
  id: "view-1",
  resourceId: "orders.order",
  name: "Paid",
  columns: ["id", "reference"],
  filters: [{field: "status", operator: "eq", value: "paid"}],
  sort: [{field: "amount", direction: "desc"}],
  ownerId: "actor-test",
  shared: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
  window.history.replaceState(null, "", "/")
})

function mockApi() {
  const calls: Array<{url: string; method: string; body: any}> = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? "GET"
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({url, method, body})
    const respond = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}})
    if (url.includes("/saved-views") && method === "GET") return respond([savedView])
    if (url.includes("/saved-views") && method === "POST") return respond({...savedView, ...body, id: "view-2"}, 201)
    if (url.includes("/saved-views") && method === "DELETE") return new Response(null, {status: 204})
    if (url.includes("/resources") && !url.includes("/items") && method === "GET") return respond([resource])
    if (url.includes("/items") && method === "DELETE") return new Response(null, {status: 204})
    if (url.includes("/items") && method === "GET") {
      return respond({
        items: [{id: "o1", reference: "ORD-1", amount: 10, status: "open"}],
        total: 60,
        limit: 25,
        offset: 0,
      })
    }
    if (url.includes("/items") && method === "POST") return respond({id: "o2"}, 201)
    return respond({}, 404)
  })
  vi.stubGlobal("fetch", fetchMock)
  return calls
}

describe("data explorer UI", () => {
  it("applies filters, saved views, pagination and controlled delete confirmation", async () => {
    const calls = mockApi()
    render(<ResourcesView locale="en" />)
    fireEvent.click(await screen.findByRole("button", {name: "Order"}))
    expect(await screen.findByText("ORD-1")).toBeTruthy()

    fireEvent.change(screen.getByLabelText("Field"), {target: {value: "status"}})
    fireEvent.change(screen.getByLabelText("Value"), {target: {value: "open"}})
    fireEvent.click(screen.getByRole("button", {name: "Add"}))
    await waitFor(() => {
      expect(
        calls.some(
          (call) =>
            call.url.includes("/resources/orders/order/items") &&
            decodeURIComponent(call.url).includes('"field":"status"'),
        ),
      ).toBe(true)
    })
    expect(window.location.search).toContain("resource=orders.order")

    fireEvent.click(screen.getByRole("button", {name: "Paid"}))
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("sort=amount%3Adesc"))).toBe(true)
    })

    fireEvent.change(screen.getByLabelText("View name"), {target: {value: "My view"}})
    fireEvent.click(screen.getByRole("button", {name: "Save view"}))
    await waitFor(() => {
      const created = calls.find((call) => call.url.includes("/saved-views") && call.method === "POST")
      expect(created?.body.columns).toEqual(["id", "reference"])
      expect(created?.body.sort).toEqual([{field: "amount", direction: "desc"}])
    })

    fireEvent.click(screen.getByRole("button", {name: "Next"}))
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes("offset=25"))).toBe(true)
    })

    expect(screen.getByText(/26–26 of 60/)).toBeTruthy()

    fireEvent.click(screen.getByRole("button", {name: "Delete"}))
    expect(screen.getByRole("alertdialog")).toBeTruthy()
    expect(calls.some((call) => call.method === "DELETE")).toBe(false)
    fireEvent.click(screen.getByRole("button", {name: "Confirm delete"}))
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE" && call.url.includes("/items/o1"))).toBe(true)
    })
  })

  it("restores explorer state from the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/studio/resources?resource=orders.order&limit=10&sort=amount:desc&filter=%5B%7B%22field%22%3A%22status%22%2C%22operator%22%3A%22eq%22%2C%22value%22%3A%22paid%22%7D%5D",
    )
    const calls = mockApi()
    render(<ResourcesView locale="en" />)
    expect(await screen.findByText("ORD-1")).toBeTruthy()
    const call = calls.find((entry) => entry.url.includes("/resources/orders/order/items"))
    expect(call?.url).toContain("limit=10")
    expect(call?.url).toContain("sort=amount%3Adesc")
    expect(decodeURIComponent(call?.url ?? "")).toContain('"value":"paid"')
  })
})
