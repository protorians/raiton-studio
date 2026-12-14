import {afterEach, describe, expect, it} from "bun:test"
import {StudioCliService} from "../../source/cli/service.ts"
import {cleanup, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

describe("migration diagnostics", () => {
  it("includes the migration plan in init and does not apply anything", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const cli = new StudioCliService(dir)
    const result = await cli.init({})
    const data = result.data as any
    expect(data.migrations).toBeDefined()
    expect(data.migrations.every((migration: any) => migration.pending === false)).toBe(true)
  })

  it("reports pending migrations in doctor", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const cli = new StudioCliService(dir)
    await cli.init({})
    const kernel = await cli.kernel()
    expect((await kernel.health()).checks.find((check) => check.name === "migrations")?.status).toBe("pass")
  })
})
