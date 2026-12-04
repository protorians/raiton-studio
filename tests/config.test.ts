import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {
  DEFAULT_STUDIO_CAPABILITIES,
  enabledCapabilities,
  loadStudioConfig,
  normalizeBasePath,
  resolveStudioConfig,
  writeStudioConfig,
} from "../source/config.ts"
import {STUDIO_ERRORS, StudioError} from "../source/errors.ts"
import {cleanup, tempDir} from "./helpers.ts"

function expectStudioError(action: () => unknown, code: string): void {
  try {
    action()
  } catch (error) {
    expect(error).toBeInstanceOf(StudioError)
    expect((error as StudioError).code).toBe(code)
    return
  }
  throw new Error(`Expected ${code}`)
}

describe("Studio configuration", () => {
  const directories: string[] = []

  afterEach(() => {
    for (const directory of directories.splice(0)) cleanup(directory)
  })

  it("provides safe defaults with the base capabilities", () => {
    const config = resolveStudioConfig({}, {env: {NODE_ENV: "development"}})
    expect(config.enabled).toBe(true)
    expect(config.basePath).toBe("/studio")
    expect(config.auth.mode).toBe("bearer")
    expect(enabledCapabilities(config)).toEqual(["crud", "data-explorer", "inspectors", "playground", "seeds"])
  })

  it("is disabled by default in production", () => {
    const config = resolveStudioConfig({}, {env: {NODE_ENV: "production"}})
    expect(config.enabled).toBe(false)
  })

  it("normalizes and validates the base path", () => {
    expect(normalizeBasePath("/admin/studio/")).toBe("/admin/studio")
    expect(normalizeBasePath("/")).toBe("/")
    expectStudioError(() => normalizeBasePath("studio"), STUDIO_ERRORS.CONFIG_INVALID.code)
    expectStudioError(() => normalizeBasePath("/admin/../studio"), STUDIO_ERRORS.CONFIG_INVALID.code)
    expectStudioError(() => normalizeBasePath("/admin//studio"), STUDIO_ERRORS.CONFIG_INVALID.code)
  })

  it("rejects an unknown capability", () => {
    expectStudioError(
      () => resolveStudioConfig({capabilities: {unknown: true} as any}),
      STUDIO_ERRORS.CAPABILITY_UNKNOWN.code,
    )
  })

  it("enforces capability dependencies", () => {
    expectStudioError(
      () => resolveStudioConfig({capabilities: {crud: false, dataExplorer: true}}),
      STUDIO_ERRORS.CAPABILITY_DEPENDENCY.code,
    )
  })

  it("enables only the capabilities listed in the environment", () => {
    const config = resolveStudioConfig({}, {env: {STUDIO_CAPABILITIES: "crud, inspectors"}})
    expect(enabledCapabilities(config)).toEqual(["crud", "inspectors"])
  })

  it("refuses writes while the database is read-only", () => {
    expectStudioError(
      () => resolveStudioConfig({database: {readOnly: true, allowWrite: true}}),
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("requires the default locale to be listed", () => {
    expectStudioError(
      () => resolveStudioConfig({ui: {defaultLocale: "de", locales: ["en"]} as any}),
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("writes and reloads a versionable configuration", () => {
    const directory = tempDir()
    directories.push(directory)
    const config = resolveStudioConfig({basePath: "/admin/studio"})
    const target = writeStudioConfig(directory, config)
    expect(fs.existsSync(target)).toBe(true)
    const loaded = loadStudioConfig(directory)
    expect(loaded.basePath).toBe("/admin/studio")
    expect(loaded.capabilities).toEqual(DEFAULT_STUDIO_CAPABILITIES)
    expectStudioError(() => writeStudioConfig(directory, config), STUDIO_ERRORS.CONFIG_INVALID.code)
  })

  it("rejects an invalid configuration file", () => {
    const directory = tempDir()
    directories.push(directory)
    fs.writeFileSync(path.join(directory, "raiton-studio.config.json"), "{not json", "utf8")
    expectStudioError(() => loadStudioConfig(directory), STUDIO_ERRORS.CONFIG_INVALID.code)
  })
})
