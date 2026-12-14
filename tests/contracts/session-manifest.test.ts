import {describe, expect, it} from "bun:test"
import {buildOpenApiDocument} from "../../source/services/openapi.ts"
import {CONTRACT_VERSION} from "../../source/types.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("session and manifest contracts", () => {
  it("returns the session shape", async () => {
    const app = createTestApp({}, {tenantId: "acme", resources: [sampleResource() as any]})
    const response = await app.api("/session")
    expect(response.status).toBe(200)
    const session = await response.json()
    expect(session).toMatchObject({
      actorId: "actor-a",
      tenantId: "acme",
      basePath: "/studio",
      locale: "en",
    })
    expect(Array.isArray(session.scopes)).toBe(true)
    expect(session.capabilities).toContain("crud")
    expect(JSON.stringify(session)).not.toContain(app.token)
  })

  it("returns a schema-versioned manifest filtered by scopes", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any], scopes: ["studio:read"]})
    const response = await app.api("/manifest")
    const manifest = await response.json()
    expect(manifest.schemaVersion).toBe(CONTRACT_VERSION)
    expect(manifest.capabilities).toContain("crud")
    expect(manifest.resources.map((resource: any) => resource.id)).toEqual(["orders.order"])
    expect(JSON.stringify(manifest)).not.toContain("fixture-bearer")
  })

  it("hides resources the actor cannot read", async () => {
    const app = createTestApp(
      {},
      {
        scopes: [],
        resources: [sampleResource({permissions: ["studio:read"]}) as any],
      },
    )
    const manifest = await (await app.api("/manifest")).json()
    expect(manifest.resources).toHaveLength(0)
  })

  it("hides disabled capability routes with a 404", async () => {
    const app = createTestApp({capabilities: {inspectors: false, dataExplorer: false}})
    const response = await app.api("/inspectors/queues")
    expect(response.status).toBe(404)
    const payload = await response.json()
    expect(payload.code).toBe("STUDIO_CAPABILITY_DISABLED")
  })

  it("requires authentication except for public health routes", async () => {
    const app = createTestApp()
    expect((await app.api("/session", {token: null})).status).toBe(401)
    expect((await app.api("/health", {token: null})).status).toBe(200)
    expect((await app.api("/hub/health", {token: null})).status).toBe(200)
  })

  it("generates the OpenAPI document from the same contracts", () => {
    const doc = buildOpenApiDocument("/studio")
    expect(doc.openapi).toBe("3.1.0")
    expect(doc.servers[0]?.variables?.basePath).toBeDefined()
    expect(doc.paths["/session"]?.get).toBeDefined()
    expect(doc.paths["/database/query"]?.post).toBeDefined()
    expect(doc.components?.securitySchemes).toBeDefined()
  })
})
