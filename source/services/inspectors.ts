import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {AgentAdapter, InspectorAdapter} from "../ports/inspectors.ts"
import type {Repository} from "../ports/store.ts"
import {
  type AgentRun,
  type EventRecord,
  type InspectionSession,
  type JobRecord,
  type QueueInfo,
  STUDIO_SCOPES,
  type StudioPrincipal,
} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {redact} from "./redaction.ts"
import type {ReviewSubject} from "./types.ts"

export class InspectorsService {
  constructor(
    private readonly adapter: InspectorAdapter,
    private readonly agents: AgentAdapter,
    private readonly sessions: Repository<InspectionSession>,
    private readonly audit: AuditService,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private requireInspect(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.inspect) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.inspect})
    }
  }

  private async openSession(
    principal: StudioPrincipal,
    kind: InspectionSession["kind"],
    target: string,
  ): Promise<InspectionSession> {
    const session: InspectionSession = {
      id: `inspect-${kind}-${target}-${this.now()}`,
      kind,
      target,
      filters: [],
      actorId: principal.actorId,
      tenantId: principal.tenantId ?? null,
      expiresAt: new Date(this.now() + 15 * 60_000).toISOString(),
    }
    await this.sessions.put(session)
    return session
  }

  async queues(principal: StudioPrincipal): Promise<QueueInfo[]> {
    this.requireInspect(principal)
    return this.adapter.queues()
  }

  async jobs(
    queue: string,
    filter: {status?: string; limit?: number},
    principal: StudioPrincipal,
  ): Promise<{items: JobRecord[]; total: number}> {
    this.requireInspect(principal)
    const jobs = await this.adapter.jobs(queue, filter)
    await this.audit.record({
      action: "inspectors.jobs",
      target: queue,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      after: {count: jobs.length},
    })
    return {items: jobs.map((job) => redact(job)), total: jobs.length}
  }

  async job(id: string, principal: StudioPrincipal): Promise<JobRecord> {
    this.requireInspect(principal)
    const job = await this.adapter.job(id)
    if (!job) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "job", id})
    return redact(job)
  }

  async replayJob(
    id: string,
    input: {force?: boolean},
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<JobRecord> {
    if (!hasScope(principal, STUDIO_SCOPES.replay)) {
      await this.audit.record({
        action: "inspectors.replay-job",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        decision: "deny",
      })
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.replay})
    }
    try {
      const job = await this.adapter.replayJob(id, {force: Boolean(input.force), actorId: principal.actorId})
      await this.audit.record({
        action: "inspectors.replay-job",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        after: {status: job.status, attempts: job.attempts},
      })
      await this.audit.emitEvent(
        STUDIO_EVENTS.REPLAYED,
        {kind: "job", id, force: Boolean(input.force)},
        {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
      )
      return redact(job)
    } catch (error) {
      await this.audit.record({
        action: "inspectors.replay-job",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        decision: "deny",
      })
      throw error
    }
  }

  async events(principal: StudioPrincipal): Promise<EventRecord[]> {
    this.requireInspect(principal)
    const events = await this.adapter.events()
    return events.map((event) => redact(event))
  }

  async outbox(principal: StudioPrincipal): Promise<EventRecord[]> {
    const events = await this.events(principal)
    return events.filter((event) => event.outboxStatus !== undefined)
  }

  async agentRuns(principal: StudioPrincipal): Promise<{items: AgentRun[]; total: number}> {
    this.requireInspect(principal)
    const runs = await this.agents.runs()
    return {items: runs.map((run) => redact(run)), total: runs.length}
  }

  async agentRun(id: string, principal: StudioPrincipal): Promise<AgentRun> {
    this.requireInspect(principal)
    const run = await this.agents.run(id)
    if (!run) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "agent-run", id})
    return redact(run)
  }

  async replayAgent(
    id: string,
    input: {force?: boolean},
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<AgentRun> {
    if (!hasScope(principal, STUDIO_SCOPES.replay)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.replay})
    }
    const run = await this.agents.replay(id, {force: Boolean(input.force), actorId: principal.actorId})
    await this.audit.record({
      action: "agents.replay",
      target: id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {status: run.status},
    })
    return redact(run)
  }

  async approveAgent(
    id: string,
    input: {approved?: boolean},
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<AgentRun> {
    if (!hasScope(principal, STUDIO_SCOPES.admin) && !hasScope(principal, STUDIO_SCOPES.playground)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.admin})
    }
    const run = await this.agents.approve(id, {actorId: principal.actorId, approved: input.approved !== false})
    await this.audit.record({
      action: "agents.approve",
      target: id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {status: run.status, approved: input.approved !== false},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.AGENT_APPROVED,
      {id, approved: input.approved !== false},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return redact(run)
  }

  async open(principal: StudioPrincipal, kind: InspectionSession["kind"], target: string): Promise<InspectionSession> {
    this.requireInspect(principal)
    return this.openSession(principal, kind, target)
  }
}

export type {ReviewSubject}
