import {describe, expect, it} from "bun:test"
import {hashContract} from "../../source/services/contract-diff.ts"
import {buildOpenApiDocument} from "../../source/services/openapi.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("contract snapshots", () => {
  it("keeps the OpenAPI document stable", () => {
    const document = buildOpenApiDocument("/studio")
    expect(
      hashContract({
        openapi: document.openapi,
        info: document.info,
        servers: document.servers,
        paths: Object.keys(document.paths).sort(),
        schemas: Object.keys(document.components.schemas as Record<string, unknown>).sort(),
      }),
    ).toMatchSnapshot()
  })

  it("keeps the filtered manifest stable", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    const manifest = await (await app.api("/manifest")).json()
    const shape = {
      schemaVersion: manifest.schemaVersion,
      capabilities: manifest.capabilities,
      resources: manifest.resources.map((resource: any) => resource.id),
      routes: manifest.routes,
      pluginCount: manifest.plugins.length,
    }
    expect(shape).toMatchSnapshot()
  })
})
