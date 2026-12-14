import type {RequestTrace} from "../types.ts"

export interface RequestFilter {
  since?: string
  status?: number
  route?: string
  actorId?: string
  tenantId?: string
  correlationId?: string
  limit?: number
}

export interface DebugAdapter {
  requests(filter?: RequestFilter): Promise<RequestTrace[]> | RequestTrace[]
  request(id: string): Promise<RequestTrace | null> | RequestTrace | null
  explain(id: string): Promise<RequestTrace> | RequestTrace
  replay(id: string, force: boolean): Promise<RequestTrace> | RequestTrace
  logs?(): Promise<Array<Record<string, unknown>>> | Array<Record<string, unknown>>
}
