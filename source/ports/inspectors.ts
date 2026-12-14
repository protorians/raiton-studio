import type {AgentRun, EventRecord, JobRecord, QueueInfo} from "../types.ts"

export interface InspectorAdapter {
  queues(): Promise<QueueInfo[]> | QueueInfo[]
  jobs(queue: string, filter?: {status?: string; limit?: number}): Promise<JobRecord[]> | JobRecord[]
  job(id: string): Promise<JobRecord | null> | JobRecord | null
  replayJob(id: string, options: {force: boolean; actorId: string}): Promise<JobRecord> | JobRecord
  events(): Promise<EventRecord[]> | EventRecord[]
}

export interface AgentAdapter {
  runs(): Promise<AgentRun[]> | AgentRun[]
  run(id: string): Promise<AgentRun | null> | AgentRun | null
  replay(id: string, options: {force: boolean; actorId: string}): Promise<AgentRun> | AgentRun
  approve(id: string, options: {actorId: string; approved: boolean}): Promise<AgentRun> | AgentRun
}
