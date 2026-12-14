import {describe, expect, it} from "bun:test"
import {resolveStudioConfig} from "../../source/config.ts"
import {STUDIO_ERRORS, StudioError} from "../../source/errors.ts"

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    if (error instanceof StudioError) return error.code
    throw error
  }
  throw new Error("expected a StudioError")
}

describe("Studio fail-closed configuration", () => {
  it("refuses unknown capabilities and missing dependencies", () => {
    expect(codeOf(() => resolveStudioConfig({capabilities: {teleport: true} as any}))).toBe(
      STUDIO_ERRORS.CAPABILITY_UNKNOWN.code,
    )
    expect(codeOf(() => resolveStudioConfig({capabilities: {crud: false, inspectors: true}}))).toBe(
      STUDIO_ERRORS.CAPABILITY_DEPENDENCY.code,
    )
    expect(codeOf(() => resolveStudioConfig({capabilities: {crud: false, playground: true}}))).toBe(
      STUDIO_ERRORS.CAPABILITY_DEPENDENCY.code,
    )
  })

  it("refuses a loopback bypass in production", () => {
    expect(codeOf(() => resolveStudioConfig({auth: {mode: "loopback"}}, {env: {NODE_ENV: "production"}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
    expect(codeOf(() => resolveStudioConfig({}, {env: {NODE_ENV: "production", STUDIO_AUTH_MODE: "loopback"}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("validates STUDIO_AUTH_MODE", () => {
    expect(codeOf(() => resolveStudioConfig({}, {env: {NODE_ENV: "development", STUDIO_AUTH_MODE: "magic"}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("validates numeric bounds and debug URLs", () => {
    expect(codeOf(() => resolveStudioConfig({observability: {scrapeIntervalMs: 10}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
    expect(codeOf(() => resolveStudioConfig({database: {maxRows: 0}}))).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    expect(codeOf(() => resolveStudioConfig({debug: {baseUrl: "ftp://example.test"}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("validates base paths and locales", () => {
    expect(codeOf(() => resolveStudioConfig({basePath: "/admin?x=1"}))).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    expect(codeOf(() => resolveStudioConfig({basePath: "/admin/../studio"}))).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    expect(codeOf(() => resolveStudioConfig({ui: {defaultLocale: "en", locales: ["fr"]}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })

  it("validates the architecture map configuration", () => {
    expect(codeOf(() => resolveStudioConfig({architecture: {rootDir: "../outside"}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
    expect(codeOf(() => resolveStudioConfig({architecture: {rootDir: "/etc"}}))).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    expect(codeOf(() => resolveStudioConfig({architecture: {maxFiles: 0}}))).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
    const config = resolveStudioConfig({architecture: {rootDir: "source", maxFiles: 120}})
    expect(config.architecture).toEqual({rootDir: "source", maxFiles: 120})
  })

  it("refuses writes by default at the config level", () => {
    const config = resolveStudioConfig({})
    expect(config.database.readOnly).toBe(true)
    expect(config.database.allowWrite).toBe(false)
    expect(codeOf(() => resolveStudioConfig({database: {readOnly: true, allowWrite: true}}))).toBe(
      STUDIO_ERRORS.CONFIG_INVALID.code,
    )
  })
})
