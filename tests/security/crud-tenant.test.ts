import {describe, expect, it} from "bun:test"
import {resolveStudioConfig} from "../../source/config.ts"
import {createStudioFetchHandler} from "../../source/http/server.ts"
import {StudioKernel} from "../../source/kernel.ts"
import {TokenMapAuthAdapter} from "../../source/services/auth.ts"
import {ALL_STUDIO_SCOPES} from "../../source/types.ts"
import {ALL_CAPABILITIES, cleanup, sampleResource, tempDir} from "../helpers.ts"

function tenantApp() {
  const config = resolveStudioConfig({enabled: true, capabilities: ALL_CAPABILITIES}, {env: {NODE_ENV: "test"}})
  const auth = TokenMapAuthAdapter.fromEntries([
    ["token-alpha", {actorId: "alice", tenantId: "alpha", scopes: [...ALL_STUDIO_SCOPES]}],
    ["token-beta", {actorId: "bob", tenantId: "beta", scopes: [...ALL_STUDIO_SCOPES]}],
  ])
  const workdir = tempDir()
  const kernel = new StudioKernel(config, {
    workdir,
    auth,
    resources: [sampleResource() as any],
  })
  const fetch = createStudioFetchHandler(kernel)
  const call = (token: string, path: string, method = "GET", body?: unknown) =>
    fetch(
      new Request(`http://localhost/studio/api${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? {"Content-Type": "application/json"} : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }),
    )
  return {kernel, call, root: workdir}
}

describe("CRUD tenant isolation", () => {
  it("never exposes another tenant's item and returns the same refusal", async () => {
    const {call} = tenantApp()
    const created = await (
      await call("token-alpha", "/resources/orders/order/items", "POST", {reference: "A-1", amount: 10})
    ).json()
    const foreign = await call("token-beta", `/resources/orders/order/items/${created.id}`)
    expect(foreign.status).toBe(404)
    const unknown = await call("token-beta", "/resources/orders/order/items/does-not-exist")
    expect(unknown.status).toBe(404)
    expect((await foreign.json()).code).toBe((await unknown.json()).code)
    const betaList = await (await call("token-beta", "/resources/orders/order/items")).json()
    expect(betaList.total).toBe(0)
    const alphaList = await (await call("token-alpha", "/resources/orders/order/items")).json()
    expect(alphaList.total).toBe(1)
  })

  it("audits the denied cross-tenant access attempt", async () => {
    const {call, kernel} = tenantApp()
    const created = await (
      await call("token-alpha", "/resources/orders/order/items", "POST", {reference: "A-2", amount: 10})
    ).json()
    await call("token-beta", `/resources/orders/order/items/${created.id}`)
    const actions = await kernel.services.store.adminActions.list()
    const denial = actions.find((action) => action.decision === "deny" && action.actorId === "bob")
    expect(denial).toBeDefined()
    expect(denial?.target).toContain(created.id)
  })

  it("refuses updating an item from another tenant", async () => {
    const {call} = tenantApp()
    const created = await (
      await call("token-alpha", "/resources/orders/order/items", "POST", {reference: "A-3", amount: 10})
    ).json()
    const response = await call("token-beta", `/resources/orders/order/items/${created.id}`, "PATCH", {status: "paid"})
    expect(response.status).toBe(404)
  })
})
