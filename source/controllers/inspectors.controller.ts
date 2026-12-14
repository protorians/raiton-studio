import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class InspectorsController {
  constructor(private readonly services: StudioServices) {}

  queues(principal: StudioPrincipal) {
    return this.services.inspectors.queues(principal)
  }

  jobs(queue: string, query: {status?: string; limit?: number}, principal: StudioPrincipal) {
    return this.services.inspectors.jobs(queue, query, principal)
  }

  job(id: string, principal: StudioPrincipal) {
    return this.services.inspectors.job(id, principal)
  }

  replayJob(id: string, input: {force?: boolean}, principal: StudioPrincipal, requestId?: string) {
    return this.services.inspectors.replayJob(id, input, principal, requestId)
  }

  events(principal: StudioPrincipal) {
    return this.services.inspectors.events(principal)
  }

  outbox(principal: StudioPrincipal) {
    return this.services.inspectors.outbox(principal)
  }

  agentRuns(principal: StudioPrincipal) {
    return this.services.inspectors.agentRuns(principal)
  }

  agentRun(id: string, principal: StudioPrincipal) {
    return this.services.inspectors.agentRun(id, principal)
  }

  replayAgent(id: string, input: {force?: boolean}, principal: StudioPrincipal, requestId?: string) {
    return this.services.inspectors.replayAgent(id, input, principal, requestId)
  }

  approveAgent(id: string, input: {approved?: boolean}, principal: StudioPrincipal, requestId?: string) {
    return this.services.inspectors.approveAgent(id, input, principal, requestId)
  }
}
