import {STUDIO_ERRORS, StudioError} from "../../errors.ts"
import type {DebugAdapter, RequestFilter} from "../../ports/debug.ts"
import {redact} from "../../services/redaction.ts"
import type {RequestTrace} from "../../types.ts"

export class MemoryDebugAdapter implements DebugAdapter {
  private readonly traces = new Map<string, RequestTrace>()
  private readonly logLines: Array<Record<string, unknown>> = []

  constructor(
    fixture: RequestTrace[] = [],
    private readonly now: () => number = () => Date.now(),
  ) {
    for (const trace of fixture) this.traces.set(trace.requestId, structuredClone(trace))
  }

  record(trace: RequestTrace): RequestTrace {
    const safe = redact({...trace, redacted: true})
    this.traces.set(trace.requestId, structuredClone(safe))
    return structuredClone(safe)
  }

  addLog(line: Record<string, unknown>): void {
    this.logLines.push(redact(structuredClone(line)))
  }

  logs(): Array<Record<string, unknown>> {
    return this.logLines.map((line) => redact(structuredClone(line)))
  }

  requests(filter: RequestFilter = {}): RequestTrace[] {
    let traces = [...this.traces.values()]
    if (filter.route) traces = traces.filter((trace) => trace.route === filter.route)
    if (filter.status !== undefined) traces = traces.filter((trace) => trace.status === filter.status)
    if (filter.actorId) traces = traces.filter((trace) => trace.actorId === filter.actorId)
    if (filter.tenantId) traces = traces.filter((trace) => (trace.tenantId ?? null) === filter.tenantId)
    if (filter.correlationId) traces = traces.filter((trace) => trace.correlationId === filter.correlationId)
    if (filter.since) traces = traces.filter((trace) => (trace.timestamp ?? "") >= filter.since!)
    traces.sort((a, b) => ((a.timestamp ?? "") < (b.timestamp ?? "") ? 1 : -1))
    if (filter.limit !== undefined) traces = traces.slice(0, Math.max(0, filter.limit))
    return traces.map((trace) => redact(structuredClone(trace)))
  }

  request(id: string): RequestTrace | null {
    const trace = this.traces.get(id)
    return trace ? redact(structuredClone(trace)) : null
  }

  explain(id: string): RequestTrace {
    const trace = this.request(id)
    if (!trace) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "request", id})
    if (trace.rootCause) return trace
    const failedStep = [...(trace.timeline ?? [])].reverse().find((step) => step.status === "error")
    return {
      ...trace,
      rootCause:
        trace.rootCause ??
        (trace.status >= 400
          ? (failedStep?.detail ?? (trace.errorCode ? `Request failed with ${trace.errorCode}` : "Request failed"))
          : "No failure detected"),
      actions: trace.actions ?? (trace.status >= 400 ? ["Check the request input", "Inspect the failed step"] : []),
      redacted: true,
    }
  }

  replay(id: string, force: boolean): RequestTrace {
    const original = this.request(id)
    if (!original) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "request", id})
    if (!original.replayable && !force) {
      throw new StudioError(STUDIO_ERRORS.REPLAY_UNSAFE, {
        hint: "Set force=true to replay a non-idempotent request.",
      })
    }
    const replayId = `replay-${id}-${this.now()}`
    const replayed: RequestTrace = {
      ...original,
      requestId: replayId,
      timestamp: new Date(this.now()).toISOString(),
      correlationId: id,
      actions: [...(original.actions ?? []), "replayed"],
    }
    this.traces.set(replayId, structuredClone(replayed))
    return structuredClone(replayed)
  }
}
