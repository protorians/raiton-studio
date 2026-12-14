import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {DebugAdapter, RequestFilter} from "../ports/debug.ts"
import {type RequestTrace, STUDIO_SCOPES, type StudioPrincipal} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {redact} from "./redaction.ts"

export class DebugService {
  constructor(
    private readonly adapter: DebugAdapter,
    private readonly audit: AuditService,
  ) {}

  private require(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.inspect) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.inspect})
    }
  }

  async requests(filter: RequestFilter, principal: StudioPrincipal): Promise<RequestTrace[]> {
    this.require(principal)
    const traces = await this.adapter.requests({
      ...filter,
      tenantId: principal.tenantId ?? filter.tenantId,
    })
    return traces.map((trace) => redact(trace))
  }

  async request(id: string, principal: StudioPrincipal): Promise<RequestTrace> {
    this.require(principal)
    const trace = await this.adapter.request(id)
    if (!trace || (principal.tenantId && trace.tenantId && trace.tenantId !== principal.tenantId)) {
      throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "request", id})
    }
    return redact(trace)
  }

  async explain(id: string, principal: StudioPrincipal): Promise<RequestTrace> {
    await this.request(id, principal)
    return redact(await this.adapter.explain(id))
  }

  async replay(
    id: string,
    input: {force?: boolean},
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<RequestTrace> {
    if (!hasScope(principal, STUDIO_SCOPES.replay)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.replay})
    }
    try {
      const trace = await this.adapter.replay(id, Boolean(input.force))
      await this.audit.record({
        action: "debug.replay",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        after: {replayId: trace.requestId},
      })
      await this.audit.emitEvent(
        STUDIO_EVENTS.REPLAYED,
        {kind: "request", id, replayId: trace.requestId, force: Boolean(input.force)},
        {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
      )
      return redact(trace)
    } catch (error) {
      await this.audit.record({
        action: "debug.replay",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        decision: "deny",
      })
      throw error
    }
  }

  async logs(principal: StudioPrincipal): Promise<Array<Record<string, unknown>>> {
    this.require(principal)
    const lines = this.adapter.logs ? await this.adapter.logs() : []
    return lines.map((line) => redact(line))
  }
}
