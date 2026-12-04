import {describe, expect, it} from "bun:test"
import {STUDIO_ERRORS, StudioError, toStudioError} from "../source/errors.ts"

describe("Studio errors", () => {
  it("exposes a stable code, status and documentation URL", () => {
    const definition = STUDIO_ERRORS.ASSETS_MISSING
    expect(definition.code).toBe("STUDIO_ASSETS_MISSING")
    expect(definition.status).toBe(503)
    expect(definition.docsUrl).toContain("docs/errors.md#studio_assets_missing")
  })

  it("serializes without leaking internal state", () => {
    const error = new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {hint: "Requires studio:crud:write."})
    const payload = error.toJSON()
    expect(payload.code).toBe("STUDIO_PERMISSION_DENIED")
    expect(payload.status).toBe(403)
    expect(payload.message).toContain("Permission denied")
    expect(payload.docsUrl).toContain("studio_permission_denied")
  })

  it("normalizes unknown errors into STUDIO_INTERNAL", () => {
    const error = toStudioError(new Error("boom"))
    expect(error.code).toBe("STUDIO_INTERNAL")
    expect(error.details.message).toBe("boom")
  })
})
