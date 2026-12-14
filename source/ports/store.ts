import type {AdminAction, DatabaseQueryAudit, InspectionSession, PlaygroundRun, SavedView} from "../types.ts"

export interface Repository<T extends {id: string}> {
  get(id: string): Promise<T | null>
  list(): Promise<T[]>
  put(entity: T): Promise<T>
  delete(id: string): Promise<boolean>
  clear(): Promise<void>
}

export interface StudioStore {
  savedViews: Repository<SavedView>
  playgroundRuns: Repository<PlaygroundRun>
  inspectionSessions: Repository<InspectionSession>
  adminActions: Repository<AdminAction>
  queryAudits: Repository<DatabaseQueryAudit>
}

export interface CrudRecord {
  id: string
  tenantId?: string | null
  [key: string]: unknown
}

export interface ResourceRecordRepository {
  list(resourceId: string): Promise<CrudRecord[]>
  get(resourceId: string, id: string): Promise<CrudRecord | null>
  put(resourceId: string, record: CrudRecord): Promise<CrudRecord>
  delete(resourceId: string, id: string): Promise<boolean>
}

export interface AuthPort {
  authenticate(request: Request): Promise<import("../types.ts").StudioPrincipal | null>
}
