import {randomUUID} from "node:crypto"
import {STUDIO_EVENTS} from "../events.ts"
import type {Repository} from "../ports/store.ts"
import type {AdminAction, StudioEventContext} from "../types.ts"
import type {ComplianceHookRegistry} from "./compliance-hooks.ts"
import {redact} from "./redaction.ts"

export type AuditEmitter = (
  name: string,
  payload: Record<string, unknown>,
  context?: StudioEventContext,
) => Promise<void> | void

export interface AuditInput {
  action: string
  target: string
  actorId: string
  tenantId?: string | null
  requestId?: string
  decision?: "allow" | "deny"
  before?: unknown
  after?: unknown
}

export class AuditService {
  constructor(
    private readonly actions: Repository<AdminAction>,
    private readonly emit: AuditEmitter,
    private readonly now: () => number = () => Date.now(),
    private readonly compliance?: ComplianceHookRegistry,
  ) {}

  async record(input: AuditInput): Promise<AdminAction> {
    const entry: AdminAction = {
      id: randomUUID(),
      actorId: input.actorId,
      tenantId: input.tenantId ?? null,
      action: input.action,
      target: input.target,
      before: input.before === undefined ? undefined : redact(input.before),
      after: input.after === undefined ? undefined : redact(input.after),
      decision: input.decision ?? "allow",
      requestId: input.requestId ?? randomUUID(),
      createdAt: new Date(this.now()).toISOString(),
    }
    await this.actions.put(entry)
    await this.compliance?.evidence({
      kind: "admin-action",
      auditId: entry.id,
      action: entry.action,
      target: entry.target,
      actorId: entry.actorId,
      tenantId: entry.tenantId ?? null,
      decision: entry.decision,
      requestId: entry.requestId,
    })
    await this.emit(
      STUDIO_EVENTS.ACTION,
      {
        action: entry.action,
        target: entry.target,
        decision: entry.decision,
        auditId: entry.id,
      },
      {actorId: entry.actorId, tenantId: entry.tenantId ?? undefined, correlationId: entry.requestId},
    )
    return entry
  }

  async emitEvent(name: string, payload: Record<string, unknown>, context?: StudioEventContext): Promise<void> {
    await this.emit(name, redact(payload), context)
  }

  list(): Promise<AdminAction[]> {
    return this.actions.list()
  }
}
