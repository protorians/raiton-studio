import {describe, expect, it} from "bun:test"
import {createTestApp} from "../helpers.ts"

function seedApp(environment = "test") {
  const app = createTestApp({}, {environment})
  let applied = 0
  app.kernel.registerSeed({
    pack: {
      id: "demo",
      version: "1.2.0",
      environments: ["development", "test", "production"],
      requires: [],
      checksum: "demo-1.2.0",
      lastRun: null,
    },
    apply: () => {
      applied += 1
      return {inserted: 7}
    },
  })
  app.kernel.registerSeed({
    pack: {
      id: "dev-only",
      version: "1.0.0",
      environments: ["development"],
      requires: [],
      checksum: "dev-only",
      lastRun: null,
    },
    apply: () => ({inserted: 1}),
  })
  return {app, appliedCount: () => applied}
}

describe("seeds capability", () => {
  it("lists seed packs and applies them with an audit proof", async () => {
    const {app, appliedCount} = seedApp()
    const packs = await (await app.api("/seeds")).json()
    expect(packs.map((pack: any) => pack.id)).toEqual(["demo", "dev-only"])
    const response = await app.api("/seeds/demo/apply", {body: {}})
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.inserted).toBe(7)
    expect(appliedCount()).toBe(1)
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "seeds.apply" && action.decision === "allow")).toBe(true)
  })

  it("refuses a pack not allowed in the current environment", async () => {
    const {app} = seedApp()
    const response = await app.api("/seeds/dev-only/apply", {body: {}})
    expect(response.status).toBe(403)
  })

  it("refuses production seeds without explicit confirmation (SC-005)", async () => {
    const {app, appliedCount} = seedApp("production")
    const refused = await app.api("/seeds/demo/apply", {body: {environment: "production"}})
    expect(refused.status).toBe(409)
    expect(appliedCount()).toBe(0)
    const applied = await app.api("/seeds/demo/apply", {body: {environment: "production", confirmation: true}})
    expect(applied.status).toBe(200)
    expect(appliedCount()).toBe(1)
  })

  it("supports dry-run", async () => {
    const {app} = seedApp()
    const response = await app.api("/seeds/demo/apply", {body: {dryRun: true}})
    const payload = await response.json()
    expect(payload.dryRun).toBe(true)
  })

  it("requires the studio:seed scope", async () => {
    const app = createTestApp({}, {scopes: ["studio:read"]})
    app.kernel.registerSeed({
      pack: {id: "demo", version: "1.0.0", environments: ["test"], requires: [], checksum: "x", lastRun: null},
      apply: () => ({inserted: 1}),
    })
    const response = await app.api("/seeds/demo/apply", {body: {}})
    expect(response.status).toBe(403)
  })
})
