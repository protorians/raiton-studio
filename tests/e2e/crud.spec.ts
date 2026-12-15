import {describe, expect, it} from "bun:test"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("e2e generated CRUD", () => {
  it("creates, filters, saves a view, exports and audits through the shared same-origin API", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})

    const created = await app.api("/resources/orders/order/items", {
      body: {reference: "ORD-1", amount: 42, status: "open"},
    })
    expect(created.status).toBe(201)
    const order = await created.json()

    const view = await app.api("/saved-views", {
      body: {
        resourceId: "orders.order",
        name: "Open orders",
        columns: ["id", "reference"],
        filters: [{field: "status", operator: "eq", value: "open"}],
        sort: [{field: "amount", direction: "desc"}],
      },
    })
    expect(view.status).toBe(201)

    const filter = encodeURIComponent(JSON.stringify([{field: "status", operator: "eq", value: "open"}]))
    const page = await (await app.api(`/resources/orders/order/items?filter=${filter}&sort=amount:desc`)).json()
    expect(page.total).toBe(1)
    expect(page.items[0].id).toBe(order.id)

    const exported = await app.api("/resources/orders/order/export", {body: {limit: 10}})
    expect(exported.status).toBe(200)
    expect((await exported.json()).items).toHaveLength(1)

    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "crud.create" && action.decision === "allow")).toBe(true)
    expect(actions.some((action) => action.action === "saved-view.create" && action.decision === "allow")).toBe(true)
  })
})
