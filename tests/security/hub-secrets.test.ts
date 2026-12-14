import {afterEach, describe, expect, it} from "bun:test"
import {HubHealthService} from "../../source/services/hub-health.ts"
import {HubRegistryService} from "../../source/services/hub-registry.ts"
import {cleanup, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("hub credential safety", () => {
  it("never exposes tokenEnv values or bearer tokens in summaries or health payloads", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const registry = new HubRegistryService(dir)
    registry.save({
      version: 1,
      projects: [
        {
          id: "secure",
          name: "Secure",
          url: "http://secure.test/studio",
          environment: "production",
          tokenEnv: "STUDIO_SECURE_TOKEN",
          tags: [],
        },
      ],
    })
    const seenHeaders: Array<Record<string, string>> = []
    const health = new HubHealthService(registry, {
      env: {STUDIO_SECURE_TOKEN: "super-secret-fixture-token"},
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        seenHeaders.push((init?.headers ?? {}) as Record<string, string>)
        // A compromised project must not be able to leak a token back.
        return new Response(
          JSON.stringify({
            project: "Secure",
            environment: "production",
            studioVersion: "0.1.0",
            raitonVersion: "6.20.1",
            capabilities: ["crud"],
            health: "ok",
            token: "super-secret-fixture-token",
          }),
          {status: 200},
        )
      }) as typeof fetch,
    })
    const summary = await health.summary()
    expect(seenHeaders[0]?.Authorization).toBe("Bearer super-secret-fixture-token")
    expect(JSON.stringify(summary)).not.toContain("super-secret-fixture-token")
    expect(JSON.stringify(summary)).not.toContain("STUDIO_SECURE_TOKEN")
    expect(seenHeaders[0]?.Authorization).not.toBe(summary[0])
  })
})
