import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {ALL_STUDIO_SCOPES, type StudioPrincipal, type StudioScope} from "../types.ts"

export interface AuthAdapter {
  authenticate(request: Request): Promise<StudioPrincipal | null> | StudioPrincipal | null
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization")
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  if (!match) return null
  const token = match[1]?.trim()
  return token ? token : null
}

export function isLoopbackRequest(request: Request): boolean {
  const host = request.headers.get("host") ?? ""
  const hostname = host.replace(/:\d+$/, "").toLowerCase()
  const isLocalName = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname === "::1"
  return isLocalName
}

/** Token map adapter used by tests and simple deployments. Tokens are never logged. */
export class TokenMapAuthAdapter implements AuthAdapter {
  constructor(private readonly tokens: Map<string, StudioPrincipal>) {}

  static fromEntries(
    entries: Iterable<[string, Omit<StudioPrincipal, "scopes"> & {scopes?: readonly string[]}]>,
  ): TokenMapAuthAdapter {
    const map = new Map<string, StudioPrincipal>()
    for (const [token, principal] of entries) {
      map.set(token, {
        actorId: principal.actorId,
        tenantId: principal.tenantId ?? null,
        scopes: principal.scopes ?? ALL_STUDIO_SCOPES,
        displayName: principal.displayName,
      })
    }
    return new TokenMapAuthAdapter(map)
  }

  authenticate(request: Request): StudioPrincipal | null {
    const token = extractBearerToken(request)
    if (!token) return null
    return this.tokens.get(token) ?? null
  }
}

/**
 * Reads a single bearer token from `STUDIO_TOKEN` (never logged). Without it,
 * bearer mode fails closed and every request is rejected with 401.
 */
export class EnvAuthAdapter implements AuthAdapter {
  constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

  authenticate(request: Request): StudioPrincipal | null {
    const expected = this.env.STUDIO_TOKEN
    if (!expected) return null
    const token = extractBearerToken(request)
    if (!token) return null
    if (!constantTimeEqual(token, expected)) return null
    const scopes = this.env.STUDIO_SCOPES
      ? this.env.STUDIO_SCOPES.split(",")
          .map((scope) => scope.trim())
          .filter(Boolean)
      : [...ALL_STUDIO_SCOPES]
    return {
      actorId: this.env.STUDIO_ACTOR_ID ?? "studio-operator",
      tenantId: this.env.STUDIO_TENANT_ID ?? null,
      scopes,
    }
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  }
  return diff === 0
}

/**
 * Development-only loopback bypass. The config validation forbids this mode in
 * production; the adapter still requires a loopback host.
 */
export class LoopbackAuthAdapter implements AuthAdapter {
  authenticate(request: Request): StudioPrincipal | null {
    if (!isLoopbackRequest(request)) return null
    return {
      actorId: request.headers.get("x-studio-actor") ?? "loopback",
      tenantId: request.headers.get("x-studio-tenant"),
      scopes: [...ALL_STUDIO_SCOPES],
    }
  }
}

export function hasScope(principal: StudioPrincipal, scope: StudioScope | string): boolean {
  return principal.scopes.includes(scope) || principal.scopes.includes("studio:admin") || principal.scopes.includes("*")
}

export function requireScope(principal: StudioPrincipal, scope: StudioScope | string): void {
  if (!hasScope(principal, scope)) {
    throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope})
  }
}

export function assertTenant(principal: StudioPrincipal, tenantId?: string | null): string | null {
  const principalTenant = principal.tenantId ?? null
  if (!tenantId) return principalTenant
  if (!principalTenant) {
    // Mono-tenant mode: explicit tenant is only accepted when the actor is unscoped.
    return tenantId
  }
  if (principalTenant !== tenantId) {
    throw new StudioError(STUDIO_ERRORS.TENANT_FORBIDDEN)
  }
  return principalTenant
}

export class AuthService {
  constructor(
    private readonly adapter: AuthAdapter,
    private readonly mode: "bearer" | "loopback" = "bearer",
  ) {}

  async authenticate(request: Request): Promise<StudioPrincipal> {
    const principal = await this.adapter.authenticate(request)
    if (principal) return principal
    if (this.mode === "loopback") {
      const fallback = new LoopbackAuthAdapter().authenticate(request)
      if (fallback) return fallback
    }
    throw new StudioError(STUDIO_ERRORS.AUTH_REQUIRED)
  }
}
