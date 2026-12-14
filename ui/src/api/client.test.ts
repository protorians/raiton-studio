import {beforeEach, describe, expect, it, vi} from "vitest"
import {ApiError, apiGet, clearAccessToken, getAccessToken, setAccessToken} from "./client.ts"

describe("API client", () => {
  beforeEach(() => {
    clearAccessToken()
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it("keeps the token in memory only", async () => {
    setAccessToken("fixture-token")
    expect(getAccessToken()).toBe("fixture-token")
    expect(localStorage.length).toBe(0)
    expect(JSON.stringify(localStorage)).not.toContain("fixture-token")
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ok: true}), {status: 200, headers: {"Content-Type": "application/json"}}),
    )
    vi.stubGlobal("fetch", fetchMock)
    await apiGet("/session")
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer fixture-token")
  })

  it("clears the token and raises a stable error on 401", async () => {
    setAccessToken("expired-token")
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: true,
              code: "STUDIO_AUTH_REQUIRED",
              status: 401,
              message: "Authentication is required.",
            }),
            {
              status: 401,
              headers: {"Content-Type": "application/json"},
            },
          ),
      ),
    )
    await expect(apiGet("/session")).rejects.toBeInstanceOf(ApiError)
    expect(getAccessToken()).toBeNull()
  })

  it("never puts the token in the URL or localStorage", async () => {
    setAccessToken("secret-fixture")
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({}), {status: 200, headers: {"Content-Type": "application/json"}}),
    )
    vi.stubGlobal("fetch", fetchMock)
    await apiGet("/session")
    const [url] = fetchMock.mock.calls[0] as unknown as [string]
    expect(url).not.toContain("secret-fixture")
    expect(JSON.stringify(localStorage)).not.toContain("secret-fixture")
  })
})
