import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {StudioCliService} from "../source/cli/service.ts"
import {resolveStudioConfig, writeStudioConfig} from "../source/config.ts"
import {STUDIO_ERRORS} from "../source/errors.ts"
import {cleanup, tempDir} from "./helpers.ts"

describe("Studio CLI service", () => {
  const directories: string[] = []

  afterEach(() => {
    for (const directory of directories.splice(0)) cleanup(directory)
  })

  function service(): {directory: string; cli: StudioCliService} {
    const directory = tempDir()
    directories.push(directory)
    return {directory, cli: new StudioCliService(directory)}
  }

  it("initializes a configuration file", async () => {
    const {directory, cli} = service()
    const result = await cli.init({force: true})
    expect(result.code).toBe(0)
    expect(fs.existsSync(path.join(directory, "raiton-studio.config.json"))).toBe(true)
    expect((result.data as any).capabilities).toContain("crud")
  })

  it("supports a dry run", async () => {
    const {directory, cli} = service()
    const result = await cli.init({dryRun: true})
    expect(result.code).toBe(0)
    expect(fs.existsSync(path.join(directory, "raiton-studio.config.json"))).toBe(false)
  })

  it("reports a degraded installation when the configured assets are absent", async () => {
    const {directory, cli} = service()
    writeStudioConfig(directory, resolveStudioConfig({assets: {directory: "./missing-ui"}}))
    const result = await cli.doctor({})
    expect(result.code).toBe(0)
    expect((result.data as any).status).toBe("degraded")
    expect((result.data as any).assets.available).toBe(false)
  })

  it("lists capabilities with their availability", async () => {
    const {cli} = service()
    const result = await cli.capabilities({})
    expect(result.code).toBe(0)
    const entries = result.data as Array<{id: string; enabled: boolean; implemented: boolean}>
    expect(entries.find((entry) => entry.id === "crud")?.enabled).toBe(true)
    expect(entries.find((entry) => entry.id === "pipelines")?.implemented).toBe(false)
  })

  it("returns a stable error code for an invalid base path", async () => {
    const {cli} = service()
    const result = await cli.init({basePath: "studio"})
    expect(result.code).toBe(2)
    expect((result.data as any).code).toBe(STUDIO_ERRORS.CONFIG_INVALID.code)
  })
})
