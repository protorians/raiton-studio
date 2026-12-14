import {describe, expect, it} from "bun:test"
import {STUDIO_EVENTS} from "../../source/events.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

function app(resource = sampleResource() as any, scopes?: string[]) {
  return createTestApp({}, {resources: [resource], scopes})
}

describe("US2 generated CRUD through CQRS", () => {
  it("lists, creates, reads, updates and deletes through the shared bus", async () => {
    const test = app()
    const created = await test.api("/resources/orders/order/items", {
      body: {reference: "ORD-1", amount: 42, status: "open"},
    })
    expect(created.status).toBe(201)
    const order = await created.json()
    expect(order.reference).toBe("ORD-1")
    expect(order.id).toBeDefined()

    const list = await test.api("/resources/orders/order/items?limit=10")
    const page = await list.json()
    expect(page.total).toBe(1)
    expect(page.items[0].id).toBe(order.id)

    const detail = await test.api(`/resources/orders/order/items/${order.id}`)
    expect((await detail.json()).reference).toBe("ORD-1")

    const updated = await test.api(`/resources/orders/order/items/${order.id}`, {
      method: "PATCH",
      body: {status: "paid"},
    })
    expect((await updated.json()).status).toBe("paid")

    const deleted = await test.api(`/resources/orders/order/items/${order.id}`, {method: "DELETE"})
    expect(deleted.status).toBe(204)
    const missing = await test.api(`/resources/orders/order/items/${order.id}`)
    expect(missing.status).toBe(404)
  })

  it("filters, sorts and paginates server-side", async () => {
    const test = app()
    for (const [reference, amount] of [
      ["A", 10],
      ["B", 30],
      ["C", 20],
    ] as const) {
      await test.api("/resources/orders/order/items", {body: {reference, amount, status: "open"}})
    }
    const sorted = await (await test.api("/resources/orders/order/items?sort=amount:desc&limit=2")).json()
    expect(sorted.items.map((item: any) => item.reference)).toEqual(["B", "C"])
    expect(sorted.nextCursor).toBe("2")
    const filtered = await (
      await test.api(
        `/resources/orders/order/items?filter=${encodeURIComponent(JSON.stringify([{field: "reference", operator: "eq", value: "A"}]))}`,
      )
    ).json()
    expect(filtered.total).toBe(1)
    expect(filtered.items[0].reference).toBe("A")
  })

  it("writes an audit proof and emits lifecycle events for each mutation", async () => {
    const test = app()
    const events: string[] = []
    test.kernel.on(STUDIO_EVENTS.CRUD_CREATED, (name) => {
      events.push(name)
    })
    test.kernel.on(STUDIO_EVENTS.ACTION, (name) => {
      events.push(name)
    })
    const created = await (
      await test.api("/resources/orders/order/items", {body: {reference: "AUD-1", amount: 1}})
    ).json()
    const actions = await test.kernel.services.store.adminActions.list()
    expect(
      actions.some(
        (action) => action.action === "crud.create" && action.after && (action.after as any).id === created.id,
      ),
    ).toBe(true)
    expect(events).toContain(STUDIO_EVENTS.CRUD_CREATED)
    expect(events).toContain(STUDIO_EVENTS.ACTION)
    expect(actions.every((action) => action.actorId === "actor-test")).toBe(true)
  })

  it("refuses writes without the required scope", async () => {
    const test = app(sampleResource(), ["studio:read"])
    const response = await test.api("/resources/orders/order/items", {
      body: {reference: "NOPE", amount: 1},
    })
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("STUDIO_PERMISSION_DENIED")
  })

  it("refuses writes on read-only resources", async () => {
    const test = app(sampleResource({readOnly: true}))
    const response = await test.api("/resources/orders/order/items", {body: {reference: "RO", amount: 1}})
    expect(response.status).toBe(403)
  })

  it("exports controlled data through the data explorer capability", async () => {
    const test = app()
    await test.api("/resources/orders/order/items", {body: {reference: "EXP", amount: 5}})
    const response = await test.api("/resources/orders/order/export", {body: {limit: 10}})
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.format).toBe("json")
    expect(payload.items).toHaveLength(1)
  })
})
