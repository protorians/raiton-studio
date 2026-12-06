import {describe, expect, it} from "bun:test"
import * as studio from "../source/index.ts"

describe("@raiton/studio public exports", () => {
  it("exposes the version and contract metadata", () => {
    expect(studio.STUDIO_NAME).toBe("@raiton/studio")
    expect(studio.STUDIO_VERSION).toBe("0.1.0-beta.1")
    expect(studio.CONTRACT_VERSION).toBe("1.0.0")
    expect(studio.STUDIO_CONTRACT.name).toBe("@raiton/studio")
  })

  it("exposes the configuration and capability model", () => {
    expect(studio.CAPABILITIES).toHaveLength(11)
    expect(studio.CAPABILITY_DEFINITIONS.length).toBe(studio.CAPABILITIES.length)
    expect(studio.DEFAULT_BASE_PATH).toBe("/studio")
    expect(typeof studio.resolveStudioConfig).toBe("function")
    expect(typeof studio.loadStudioConfig).toBe("function")
    expect(typeof studio.writeStudioConfig).toBe("function")
  })

  it("exposes the kernel, plugin and CLI service", () => {
    expect(typeof studio.createStudioKernel).toBe("function")
    expect(typeof studio.studioHealth).toBe("function")
    expect(typeof studio.StudioCliService).toBe("function")
    expect(studio.StudioPlugin).toBeDefined()
  })

  it("exposes the stable error catalogue", () => {
    expect(studio.STUDIO_ERRORS.ASSETS_MISSING.code).toBe("STUDIO_ASSETS_MISSING")
    expect(typeof studio.StudioError).toBe("function")
  })
})
