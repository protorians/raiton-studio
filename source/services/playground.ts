import {randomUUID} from "node:crypto"
import type {CqrsBus} from "../cqrs/bus.ts"
import {STUDIO_ERRORS, StudioError, toStudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {Repository} from "../ports/store.ts"
import {type PlaygroundRun, STUDIO_SCOPES, type StudioPrincipal} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {redact} from "./redaction.ts"

export interface PlaygroundRunInput {
  kind: PlaygroundRun["kind"]
  target: string
  input?: unknown
  timeoutMs?: number
  maxCost?: number
  cost?: number
}

export interface PlaygroundResult {
  run: PlaygroundRun
  output?: unknown
}

const DEFAULT_TIMEOUT_MS = 5_000

export class PlaygroundService {
  constructor(
    private readonly bus: CqrsBus,
    private readonly runs: Repository<PlaygroundRun>,
    private readonly audit: AuditService,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async run(input: PlaygroundRunInput, principal: StudioPrincipal, requestId?: string): Promise<PlaygroundResult> {
    if (!hasScope(principal, STUDIO_SCOPES.playground)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.playground})
    }
    if (input.maxCost !== undefined && input.cost !== undefined && input.cost > input.maxCost) {
      throw new StudioError(STUDIO_ERRORS.RATE_LIMITED, {dimension: "cost", limit: input.maxCost})
    }
    const timeoutMs = Math.min(Math.max(1, input.timeoutMs ?? DEFAULT_TIMEOUT_MS), 30_000)
    const started = this.now()
    const id = randomUUID()
    const base: PlaygroundRun = {
      id,
      kind: input.kind,
      target: input.target,
      input: redact(input.input),
      status: "success",
      durationMs: 0,
      cost: input.cost,
      actorId: principal.actorId,
      tenantId: principal.tenantId ?? null,
      requestId: requestId ?? randomUUID(),
      createdAt: new Date(this.now()).toISOString(),
    }

    let output: unknown
    let status: PlaygroundRun["status"] = "success"
    try {
      const action = input.target
      const execution = Promise.resolve().then(() =>
        this.bus.execute({
          action,
          input: input.input,
          principal,
          requestId: base.requestId,
        }),
      )
      output = await withTimeout(execution, timeoutMs)
    } catch (error) {
      if (error instanceof StudioError && error.code === STUDIO_ERRORS.RATE_LIMITED.code) throw error
      if (error instanceof TimeoutError) {
        status = "timeout"
        output = {error: STUDIO_ERRORS.DATABASE_TIMEOUT.code}
      } else {
        status = "error"
        const normalized = toStudioError(error)
        output = {error: normalized.code, message: normalized.message}
      }
    }

    const run: PlaygroundRun = {
      ...base,
      status,
      output: redact(output),
      durationMs: this.now() - started,
    }
    await this.runs.put(run)
    await this.audit.record({
      action: "playground.run",
      target: `${input.kind}:${input.target}`,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId: base.requestId,
      decision: status === "success" ? "allow" : "deny",
      before: run.input,
      after: {status: run.status, durationMs: run.durationMs},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.PLAYGROUND_RUN,
      {kind: input.kind, target: input.target, status: run.status, durationMs: run.durationMs},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: base.requestId},
    )
    if (status === "success") return {run, output: run.output}
    return {run, output: run.output}
  }

  async history(principal: StudioPrincipal): Promise<PlaygroundRun[]> {
    if (!hasScope(principal, STUDIO_SCOPES.playground) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.playground})
    }
    const all = await this.runs.list()
    return all.filter((run) => !principal.tenantId || run.tenantId === principal.tenantId).map((run) => redact(run))
  }
}

class TimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError("timeout")), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}
