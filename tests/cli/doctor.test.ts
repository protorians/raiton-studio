import {afterEach, describe, expect, it} from "bun:test"
import {formatCliResult} from "../../source/cli/output.ts"
import {StudioCliService} from "../../source/cli/service.ts"
import {cleanup, tempDir} from "../helpers.ts"
import {registerSeedFixture} from "./seed-fixture.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("CLI JSON and exit codes", () => {
  it("formats stable JSON output with the exit code", () => {
    const line = formatCliResult({code: 0, message: "ok", data: {basePath: "/studio"}}, {json: true})
    const parsed = JSON.parse(line)
    expect(parsed.code).toBe(0)
    expect(parsed.basePath).toBe("/studio")
    const errorLine = formatCliResult(
      {code: 2, data: {code: "STUDIO_CONFIG_INVALID", status: 500, message: "bad"}},
      {ci: true},
    )
    expect(JSON.parse(errorLine).code).toBe("STUDIO_CONFIG_INVALID")
  })

  it("returns a documented non-zero exit code for an invalid configuration", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const cli = new StudioCliService(dir)
    const result = await cli.init({basePath: "relative"})
    expect(result.code).toBe(2)
    expect((result.data as any).code).toBe("STUDIO_CONFIG_INVALID")
  })

  it("refuses seed application in production without confirmation", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const cli = new StudioCliService(dir)
    await registerSeedFixture(cli, dir)
    const result = await cli.seed({pack: "demo", environment: "production"})
    expect(result.code).toBe(1)
    expect((result.data as any).code).toBe("STUDIO_CONFLICT")
  })
})
