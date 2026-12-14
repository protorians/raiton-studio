import {describe, expect, it} from "bun:test"
import {normalizeBasePath} from "../../source/config.ts"
import {createTestApp} from "../helpers.ts"

describe("base path validation and traversal protection", () => {
  it("rejects non-normalized base paths", () => {
    for (const value of ["studio", "/a/../b", "/a//b", "/a?x=1", "/a#frag", "/a\\b"]) {
      expect(() => normalizeBasePath(value)).toThrow()
    }
    expect(normalizeBasePath("/internal/studio/")).toBe("/internal/studio")
    expect(normalizeBasePath("/")).toBe("/")
  })

  it("mounts assets and API only under the configured nested base path", async () => {
    const app = createTestApp({basePath: "/internal/studio"})
    expect((await app.api("/session")).status).toBe(200)
    const wrongPrefix = await app.fetch(
      new Request("http://localhost/studio/api/session", {headers: {Authorization: `Bearer ${app.token}`}}),
    )
    expect(wrongPrefix.status).toBe(404)
    const nestedApi = await app.fetch(
      new Request("http://localhost/internal/studio/api/session", {headers: {Authorization: `Bearer ${app.token}`}}),
    )
    expect(nestedApi.status).toBe(200)
    const traversal = await app.fetch(new Request("http://localhost/internal/studio/api/../../package.json"))
    expect([400, 403, 404]).toContain(traversal.status)
  })
})
