import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("e2e hub", () => {
  it("lists three projects, marks one down and keeps the others available without credentials", async () => {
    const dir = tempDir()
    dirs.push(dir)
    fs.writeFileSync(
      path.join(dir, "studio.projects.json"),
      JSON.stringify({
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
      }),
    )
    const app = createTestApp(
      {},
      {
        workdir: dir,
        hubHealth: {
          env: {STUDIO_THREE_TOKEN: "fixture-three-token"},
          fetch: (async (url: RequestInfo | URL) => {
            if (String(url).startsWith("http://two.test")) throw new Error("connection refused")
            return new Response(
              JSON.stringify({
                project: "Project",
                environment: "development",
                studioVersion: "0.4.0",
                raitonVersion: "6.22.0-beta.48",
                capabilities: ["crud"],
                health: "ok",
              }),
              {status: 200, headers: {"Content-Type": "application/json"}},
            )
          }) as typeof fetch,
        },
      },
    )

    const response = await app.api("/hub/projects")
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.projects).toHaveLength(3)
    expect(payload.projects.find((entry: any) => entry.id === "two")?.health).toBe("down")
    expect(payload.projects.find((entry: any) => entry.id === "one")?.health).toBe("ok")
    expect(payload.projects.find((entry: any) => entry.id === "three")?.health).toBe("ok")
    expect(JSON.stringify(payload)).not.toContain("fixture-three-token")
    expect(fs.readFileSync(path.join(dir, "studio.projects.json"), "utf8")).not.toContain("fixture-three-token")
  })
})
