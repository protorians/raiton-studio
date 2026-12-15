import {describe, expect, it} from "bun:test"
import {STUDIO_EVENTS} from "../../source/events.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("saved data-explorer views", () => {
  it("creates, lists, updates and deletes a saved view with audit and events", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const events: string[] = []
    app.kernel.on(STUDIO_EVENTS.SAVED_VIEW_CREATED, (name) => {
      events.push(name)
    })
    const created = await app.api("/saved-views", {
      body: {
        resourceId: "orders.order",
        name: "Paid orders",
        columns: ["id", "reference", "amount"],
        filters: [{field: "status", operator: "eq", value: "paid"}],
        sort: [{field: "amount", direction: "desc"}],
        shared: true,
      },
    })
    expect(created.status).toBe(201)
    const view = await created.json()
    expect(view).toMatchObject({
      resourceId: "orders.order",
      name: "Paid orders",
      columns: ["id", "reference", "amount"],
      ownerId: "actor-test",
      shared: true,
    })
    expect(view.filters).toEqual([{field: "status", operator: "eq", value: "paid"}])
    expect(view.sort).toEqual([{field: "amount", direction: "desc"}])

    const list = await (await app.api("/saved-views?resourceId=orders.order")).json()
    expect(list).toHaveLength(1)
    expect(list[0].id).toBe(view.id)

    const updated = await app.api(`/saved-views/${view.id}`, {
      method: "PATCH",
      body: {name: "Large paid orders", filters: [{field: "amount", operator: "gte", value: 100}]},
    })
    expect(updated.status).toBe(200)
    expect((await updated.json()).name).toBe("Large paid orders")

    const removed = await app.api(`/saved-views/${view.id}`, {method: "DELETE"})
    expect(removed.status).toBe(204)
    expect((await app.api("/saved-views")).json()).resolves.toEqual([])

    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.map((action) => action.action)).toEqual(
      expect.arrayContaining(["saved-view.create", "saved-view.update", "saved-view.delete"]),
    )
    expect(events).toContain(STUDIO_EVENTS.SAVED_VIEW_CREATED)
  })

  it("validates saved view input", async () => {
    const app = createTestApp()
    for (const body of [
      {resourceId: "orders.order", name: ""},
      {resourceId: "../escape", name: "Bad"},
      {resourceId: "orders.order", name: "Bad filter", filters: [{field: "x", operator: "drop", value: 1}]},
      {resourceId: "orders.order", name: "Bad sort", sort: [{field: "x", direction: "sideways"}]},
    ]) {
      const response = await app.api("/saved-views", {body})
      expect(response.status).toBe(422)
      expect((await response.json()).code).toBe("STUDIO_VALIDATION")
    }
  })

  it("isolates saved views between tenants and hides foreign ids", async () => {
    const app = createTestApp({}, {tenantId: "acme"})
    const created = await (
      await app.api("/saved-views", {
        body: {resourceId: "orders.order", name: "Tenant view", shared: true},
      })
    ).json()
    expect(created.tenantId).toBe("acme")

    const other = createTestApp(
      {},
      {
        tenantId: "globex",
        store: app.kernel.services.store,
      },
    )
    expect(await (await other.api("/saved-views")).json()).toEqual([])
    expect((await other.api(`/saved-views/${created.id}`)).status).toBe(404)
    const patch = await other.api(`/saved-views/${created.id}`, {method: "PATCH", body: {name: "Hijacked"}})
    expect(patch.status).toBe(404)
    const removed = await other.api(`/saved-views/${created.id}`, {method: "DELETE"})
    expect(removed.status).toBe(404)
  })

  it("keeps private views hidden from other actors of the same tenant", async () => {
    const app = createTestApp({}, {tenantId: "acme"})
    const created = await (
      await app.api("/saved-views", {
        body: {resourceId: "orders.order", name: "Private", shared: false},
      })
    ).json()
    const sharedStore = app.kernel.services.store
    const {TokenMapAuthAdapter} = await import("../../source/services/auth.ts")
    const {StudioKernel} = await import("../../source/kernel.ts")
    const {resolveStudioConfig} = await import("../../source/config.ts")
    const {createStudioFetchHandler} = await import("../../source/http/server.ts")
    const config = resolveStudioConfig(
      {enabled: true, capabilities: {crud: true, dataExplorer: true}},
      {env: {NODE_ENV: "test"}},
    )
    const kernel = new StudioKernel(config, {
      workdir: app.kernel.workdir,
      environment: "test",
      store: sharedStore,
      auth: TokenMapAuthAdapter.fromEntries([
        ["other-token", {actorId: "actor-b", tenantId: "acme", scopes: ["studio:read"]}],
      ]),
    })
    const handler = createStudioFetchHandler(kernel)
    const request = (path: string, init: RequestInit = {}) =>
      handler(
        new Request(`http://localhost/studio/api${path}`, {
          ...init,
          headers: {Authorization: "Bearer other-token", "Content-Type": "application/json"},
        }),
      )
    const list = await (await request("/saved-views")).json()
    expect(list).toEqual([])
    expect((await request(`/saved-views/${created.id}`)).status).toBe(404)
    await request("/saved-views", {
      method: "POST",
      body: JSON.stringify({resourceId: "orders.order", name: "Shared by B", shared: true}),
    })
    const acmeList = await (await app.api("/saved-views")).json()
    expect(acmeList.some((view: any) => view.name === "Shared by B")).toBe(true)
  })

  it("mounts no saved-view route when data-explorer is disabled", async () => {
    const app = createTestApp({capabilities: {dataExplorer: false}})
    const response = await app.api("/saved-views")
    expect(response.status).toBe(404)
    expect((await response.json()).code).toBe("STUDIO_CAPABILITY_DISABLED")
  })
})
