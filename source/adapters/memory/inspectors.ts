import {STUDIO_ERRORS, StudioError} from "../../errors.ts"
import type {AgentAdapter, InspectorAdapter} from "../../ports/inspectors.ts"
import type {AgentRun, EventRecord, JobRecord, QueueInfo} from "../../types.ts"

export interface InspectorFixture {
  jobs?: JobRecord[]
  events?: EventRecord[]
}

export class MemoryInspectorAdapter implements InspectorAdapter {
  private readonly jobsById = new Map<string, JobRecord>()
  private readonly eventsList: EventRecord[]
  private readonly queueNames = new Set<string>()

  constructor(
    fixture: InspectorFixture = {},
    private readonly now: () => number = () => Date.now(),
  ) {
    for (const job of fixture.jobs ?? []) {
      this.jobsById.set(job.id, structuredClone(job))
      this.queueNames.add(job.queue)
    }
    this.eventsList = (fixture.events ?? []).map((event) => structuredClone(event))
  }

  addJob(job: JobRecord): void {
    this.jobsById.set(job.id, structuredClone(job))
    this.queueNames.add(job.queue)
  }

  queues(): QueueInfo[] {
    const names = new Set<string>([...this.queueNames])
    for (const job of this.jobsById.values()) names.add(job.queue)
    return [...names].map((name) => {
      const jobs = [...this.jobsById.values()].filter((job) => job.queue === name)
      return {
        name,
        waiting: jobs.filter((job) => job.status === "waiting").length,
        active: jobs.filter((job) => job.status === "active").length,
        completed: jobs.filter((job) => job.status === "completed").length,
        failed: jobs.filter((job) => job.status === "failed").length,
        dlq: jobs.filter((job) => job.status === "dead-lettered").length,
      }
    })
  }

  jobs(queue: string, filter: {status?: string; limit?: number} = {}): JobRecord[] {
    let jobs = [...this.jobsById.values()].filter((job) => job.queue === queue)
    if (filter.status) jobs = jobs.filter((job) => job.status === filter.status)
    jobs.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0))
    if (filter.limit !== undefined) jobs = jobs.slice(0, Math.max(0, filter.limit))
    return jobs.map((job) => structuredClone(job))
  }

  job(id: string): JobRecord | null {
    const job = this.jobsById.get(id)
    return job ? structuredClone(job) : null
  }

  replayJob(id: string, options: {force: boolean; actorId: string}): JobRecord {
    const job = this.jobsById.get(id)
    if (!job) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "job", id})
    if (job.status !== "failed" && job.status !== "dead-lettered" && job.status !== "waiting" && !options.force) {
      throw new StudioError(STUDIO_ERRORS.REPLAY_UNSAFE, {
        hint: "Only failed or dead-lettered jobs can be replayed without confirmation.",
      })
    }
    const replay: JobRecord = {
      ...job,
      status: "waiting",
      attempts: 0,
      error: undefined,
      updatedAt: new Date(this.now()).toISOString(),
    }
    this.jobsById.set(id, replay)
    return structuredClone(replay)
  }

  events(): EventRecord[] {
    return this.eventsList.map((event) => structuredClone(event))
  }
}

export class MemoryAgentAdapter implements AgentAdapter {
  private readonly runsById = new Map<string, AgentRun>()

  constructor(
    fixture: AgentRun[] = [],
    private readonly now: () => number = () => Date.now(),
  ) {
    for (const run of fixture) this.runsById.set(run.id, structuredClone(run))
  }

  runs(): AgentRun[] {
    return [...this.runsById.values()].map((run) => structuredClone(run))
  }

  run(id: string): AgentRun | null {
    const run = this.runsById.get(id)
    return run ? structuredClone(run) : null
  }

  replay(id: string, options: {force: boolean; actorId: string}): AgentRun {
    const run = this.runsById.get(id)
    if (!run) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "agent-run", id})
    if (run.status === "running" && !options.force) {
      throw new StudioError(STUDIO_ERRORS.REPLAY_UNSAFE)
    }
    const next: AgentRun = {
      ...run,
      status: "running",
      output: undefined,
      finishedAt: undefined,
      startedAt: new Date(this.now()).toISOString(),
    }
    this.runsById.set(id, next)
    return structuredClone(next)
  }

  approve(id: string, options: {actorId: string; approved: boolean}): AgentRun {
    const run = this.runsById.get(id)
    if (!run) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "agent-run", id})
    const approvals = [
      ...(run.approvals ?? []),
      {
        actorId: options.actorId,
        approved: options.approved,
        decidedAt: new Date(this.now()).toISOString(),
      },
    ]
    const next: AgentRun = {
      ...run,
      approvals,
      status: options.approved ? "completed" : "failed",
      finishedAt: new Date(this.now()).toISOString(),
    }
    this.runsById.set(id, next)
    return structuredClone(next)
  }
}
