import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS, StudioError} from "../../source/errors.ts"
import {HUB_REGISTRY_FILE, HubRegistryService} from "../../source/services/hub-registry.ts"
import {cleanup, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function workdir(): string {
  const dir = tempDir()
  dirs.push(dir)
  return dir
}

describe("hub registry", () => {
  it("returns an empty registry when the file does not exist", () => {
    expect(new HubRegistryService(workdir()).list()).toEqual([])
  })

  it("loads and saves project entries without credentials", () => {
    const dir = workdir()
    const registry = new HubRegistryService(dir)
    registry.save({
      version: 1,
      projects: [
        {
          id: "commerce-dev",
          name: "Commerce (dev)",
          url: "http://localhost:5711/studio",
          environment: "development",
          tokenEnv: "STUDIO_COMMERCE_TOKEN",
          tags: ["commerce"],
        },
      ],
    })
    const file = path.join(dir, HUB_REGISTRY_FILE)
    expect(fs.existsSync(file)).toBe(true)
    const loaded = registry.list()
    expect(loaded).toHaveLength(1)
    expect(loaded[0]?.tokenEnv).toBe("STUDIO_COMMERCE_TOKEN")
    expect(fs.readFileSync(file, "utf8")).not.toContain("Bearer")
  })

  it("refuses credentials stored directly in the registry", () => {
    const dir = workdir()
    fs.writeFileSync(
      path.join(dir, HUB_REGISTRY_FILE),
      JSON.stringify({version: 1, projects: [{id: "p", url: "http://localhost", token: "leaked"}]}),
    )
    expect(() => new HubRegistryService(dir).list()).toThrow(StudioError)
    try {
      new HubRegistryService(dir).list()
    } catch (error) {
      expect((error as StudioError).code).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    }
  })

  it("refuses credentials embedded in URLs and duplicate ids", () => {
    const dir = workdir()
    const registry = new HubRegistryService(dir)
    expect(() =>
      registry.save({
        version: 1,
        projects: [{id: "p", name: "P", url: "http://user:pass@localhost/studio", environment: "test", tags: []}],
      }),
    ).toThrow(StudioError)
    expect(() =>
      registry.save({
        version: 1,
        projects: [
          {id: "p", name: "P", url: "http://localhost:1", environment: "test", tags: []},
          {id: "p", name: "P2", url: "http://localhost:2", environment: "test", tags: []},
        ],
      }),
    ).toThrow(StudioError)
  })
})
