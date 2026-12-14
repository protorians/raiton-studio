import {afterEach, describe, expect, it} from "bun:test"
import {HubHealthService} from "../../source/services/hub-health.ts"
import {HubRegistryService} from "../../source/services/hub-registry.ts"
import {cleanup, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function registryWithThree(): {registry: HubRegistryService; dir: string} {
  const dir = tempDir()
  dirs.push(dir)
  const registry = new HubRegistryService(dir)
  registry.save({
    version: 1,
    projects: [
      {id: "one", name: "One", url: "http://one.test/studio", environment: "development", tags: []},
      {id: "two", name: "Two", url: "http://two.test/studio", environment: "staging", tags: []},
      {
        id: "three",
        name: "Three",
        url: "http://three.test/studio",
        environment: "production",
        tokenEnv: "STUDIO_THREE_TOKEN",
        tags: [],
      },
    ],
  })
  return {registry, dir}
}

describe("hub health checks", () => {
  it("reports three projects and keeps others available when one is down", async () => {
    const {registry} = registryWithThree()
    const calls: Array<{url: string; auth?: string}> = []
    const health = new HubHealthService(registry, {
      env: {STUDIO_THREE_TOKEN: "fixture-token"},
      fetch: (async (url: RequestInfo | URL, init?: RequestInit) => {
        const target = String(url)
        calls.push({url: target, auth: (init?.headers as Record<string, string>)?.Authorization})
        if (target.startsWith("http://two.test")) {
          throw new Error("connection refused")
        }
        return new Response(
          JSON.stringify({
            project: target.includes("one") ? "One" : "Three",
            environment: "development",
            studioVersion: "0.1.0",
            raitonVersion: "6.20.1",
            capabilities: ["crud"],
            health: "ok",
          }),
          {status: 200, headers: {"Content-Type": "application/json"}},
        )
      }) as typeof fetch,
    })
    const results = await health.summary()
    expect(results).toHaveLength(3)
    expect(results.find((entry) => entry.id === "one")?.health).toBe("ok")
    expect(results.find((entry) => entry.id === "two")?.health).toBe("down")
    expect(results.find((entry) => entry.id === "two")?.reachable).toBe(false)
    expect(results.find((entry) => entry.id === "three")?.health).toBe("ok")
    expect(calls.find((call) => call.url.includes("three"))?.auth).toBe("Bearer fixture-token")
    expect(calls.find((call) => call.url.includes("one"))?.auth).toBeUndefined()
  })

  it("caches health results and supports force refresh", async () => {
    const {registry} = registryWithThree()
    let fetches = 0
    const now = () => 1_000_000
    const health = new HubHealthService(registry, {
      now,
      fetch: (async () => {
        fetches += 1
        return new Response(
          JSON.stringify({
            project: "P",
            environment: "test",
            studioVersion: "1",
            raitonVersion: "1",
            capabilities: [],
            health: "ok",
          }),
          {status: 200},
        )
      }) as unknown as typeof fetch,
    })
    await health.health()
    expect(fetches).toBe(3)
    const cached = await health.health()
    expect(fetches).toBe(3)
    expect(cached.every((entry) => entry.cached)).toBe(true)
    await health.health(true)
    expect(fetches).toBe(6)
  })

  it("bounds concurrency and applies a timeout", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const registry = new HubRegistryService(dir)
    registry.save({
      version: 1,
      projects: Array.from({length: 7}, (_, index) => ({
        id: `p${index}`,
        name: `P${index}`,
        url: `http://p${index}.test/studio`,
        environment: "test",
        tags: [],
      })),
    })
    let active = 0
    let maxActive = 0
    const health = new HubHealthService(registry, {
      concurrency: 2,
      timeoutMs: 20,
      fetch: (async (_url: RequestInfo | URL, init?: RequestInit) => {
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(resolve, 5)
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(timer)
            reject(new Error("aborted"))
          })
        })
        active -= 1
        return new Response(JSON.stringify({health: "ok"}), {status: 200})
      }) as typeof fetch,
    })
    const results = await health.health()
    expect(results).toHaveLength(7)
    expect(maxActive).toBeLessThanOrEqual(2)
  })
})
