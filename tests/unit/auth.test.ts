import {describe, expect, it} from "bun:test"
import {STUDIO_ERRORS, StudioError} from "../../source/errors.ts"
import {
  AuthService,
  EnvAuthAdapter,
  extractBearerToken,
  hasScope,
  TokenMapAuthAdapter,
} from "../../source/services/auth.ts"
import {ALL_STUDIO_SCOPES, STUDIO_SCOPES} from "../../source/types.ts"

function request(token?: string, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/studio/api/session", {
    headers: {
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...headers,
    },
  })
}

describe("Studio bearer authentication", () => {
  it("extracts a bearer token and rejects other schemes", () => {
    expect(extractBearerToken(request("abc"))).toBe("abc")
    expect(extractBearerToken(new Request("http://localhost", {headers: {Authorization: "Basic abc"}}))).toBeNull()
    expect(extractBearerToken(new Request("http://localhost"))).toBeNull()
  })

  it("authenticates a mapped token and keeps scopes", async () => {
    const adapter = TokenMapAuthAdapter.fromEntries([
      ["fixture-token", {actorId: "alice", tenantId: "acme", scopes: [STUDIO_SCOPES.read]}],
    ])
    const auth = new AuthService(adapter)
    const principal = await auth.authenticate(request("fixture-token"))
    expect(principal.actorId).toBe("alice")
    expect(principal.tenantId).toBe("acme")
    expect(hasScope(principal, STUDIO_SCOPES.read)).toBe(true)
    expect(hasScope(principal, STUDIO_SCOPES.admin)).toBe(false)
  })

  it("fails closed without a valid token", async () => {
    const auth = new AuthService(TokenMapAuthAdapter.fromEntries([]))
    await expect(auth.authenticate(request("unknown"))).rejects.toMatchObject({
      code: STUDIO_ERRORS.AUTH_REQUIRED.code,
      status: 401,
    })
    await expect(auth.authenticate(request())).rejects.toBeInstanceOf(StudioError)
  })

  it("reads the environment token without persisting it in the principal", async () => {
    const adapter = new EnvAuthAdapter({STUDIO_TOKEN: "env-fixture-token"})
    const principal = await new AuthService(adapter).authenticate(request("env-fixture-token"))
    expect(principal.actorId).toBe("studio-operator")
    expect(principal.scopes).toEqual([...ALL_STUDIO_SCOPES])
    await expect(
      new AuthService(new EnvAuthAdapter({})).authenticate(request("env-fixture-token")),
    ).rejects.toMatchObject({
      code: STUDIO_ERRORS.AUTH_REQUIRED.code,
    })
  })

  it("accepts local loopback requests in loopback mode and rejects non-loopback hosts", async () => {
    const auth = new AuthService(TokenMapAuthAdapter.fromEntries([]), "loopback")
    const local = await auth.authenticate(
      new Request("http://localhost/studio/api/session", {headers: {host: "localhost:5711"}}),
    )
    expect(local.actorId).toBe("loopback")
    await expect(
      auth.authenticate(new Request("http://example.test/studio/api/session", {headers: {host: "example.test"}})),
    ).rejects.toMatchObject({code: STUDIO_ERRORS.AUTH_REQUIRED.code, status: 401})
    await expect(new AuthService(TokenMapAuthAdapter.fromEntries([])).authenticate(request())).rejects.toMatchObject({
      code: STUDIO_ERRORS.AUTH_REQUIRED.code,
    })
  })

  it("treats studio:admin as a wildcard scope", () => {
    expect(hasScope({actorId: "a", scopes: [STUDIO_SCOPES.admin]}, STUDIO_SCOPES.dbWrite)).toBe(true)
  })
})
