import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {AuditService} from "../services/audit.ts"
import {hasScope} from "../services/auth.ts"
import type {StudioPrincipal} from "../types.ts"

export interface McpPolicyOptions {
  maxCallsPerMinute?: number
  audit?: AuditService
  now?: () => number
}

export class McpPolicy {
  private readonly calls = new Map<string, number[]>()
  private readonly maxCallsPerMinute: number
  private readonly now: () => number

  constructor(private readonly options: McpPolicyOptions = {}) {
    this.maxCallsPerMinute = options.maxCallsPerMinute ?? 120
    this.now = options.now ?? (() => Date.now())
  }

  async authorize(
    tool: string,
    scopes: readonly string[],
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<void> {
    const allowed = scopes.some((scope) => hasScope(principal, scope))
    if (!allowed) {
      await this.options.audit?.record({
        action: `mcp:${tool}`,
        target: tool,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        decision: "deny",
      })
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {tool, requiredScopes: scopes})
    }
  }

  rateLimit(tool: string, principal: StudioPrincipal, requestId?: string): Promise<void> | void {
    const key = `${principal.actorId}:${tool}`
    const now = this.now()
    const windowStart = now - 60_000
    const calls = (this.calls.get(key) ?? []).filter((timestamp) => timestamp > windowStart)
    if (calls.length >= this.maxCallsPerMinute) {
      return Promise.resolve(
        this.options.audit?.record({
          action: `mcp:${tool}`,
          target: tool,
          actorId: principal.actorId,
          tenantId: principal.tenantId,
          requestId,
          decision: "deny",
        }),
      ).then(() => {
        throw new StudioError(STUDIO_ERRORS.RATE_LIMITED, {tool, limit: this.maxCallsPerMinute})
      })
    }
    calls.push(now)
    this.calls.set(key, calls)
  }
}
