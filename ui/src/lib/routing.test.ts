import {describe, expect, it} from "vitest"
import {pathForTab, tabFromPath} from "./routing.ts"

describe("Studio base-path routing", () => {
  it("resolves deep links relative to the configured base path", () => {
    expect(tabFromPath("/studio/resources", "/studio", ["resources", "debug"])).toBe("resources")
    expect(tabFromPath("/studio/diagnostics", "/studio", ["diagnostics", "resources"])).toBe("diagnostics")
    expect(tabFromPath("/admin/studio/debug", "/admin/studio", ["resources", "debug"])).toBe("debug")
    expect(tabFromPath("/studio/", "/studio", ["resources"])).toBeNull()
    expect(tabFromPath("/studio", "/studio", ["resources"])).toBeNull()
    expect(tabFromPath("/other/resources", "/studio", ["resources"])).toBeNull()
    expect(tabFromPath("/studio/unknown", "/studio", ["resources"])).toBeNull()
  })

  it("builds same-origin paths under the base path", () => {
    expect(pathForTab("/studio", "resources")).toBe("/studio/resources")
    expect(pathForTab("/admin/studio/", "debug")).toBe("/admin/studio/debug")
    expect(pathForTab("/studio", "overview")).toBe("/studio/")
    expect(pathForTab("", "overview")).toBe("/")
    expect(pathForTab("/", "resources")).toBe("/resources")
  })
})
