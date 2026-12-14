import type {CrudRecord, Repository, ResourceRecordRepository, StudioStore} from "../../ports/store.ts"

class MemoryRepository<T extends {id: string}> implements Repository<T> {
  private readonly items = new Map<string, T>()

  async get(id: string): Promise<T | null> {
    const value = this.items.get(id)
    return value ? structuredClone(value) : null
  }

  async list(): Promise<T[]> {
    return [...this.items.values()].map((value) => structuredClone(value))
  }

  async put(entity: T): Promise<T> {
    this.items.set(entity.id, structuredClone(entity))
    return structuredClone(entity)
  }

  async delete(id: string): Promise<boolean> {
    return this.items.delete(id)
  }

  async clear(): Promise<void> {
    this.items.clear()
  }
}

export class MemoryStudioStore implements StudioStore {
  readonly savedViews = new MemoryRepository<import("../../types.ts").SavedView>()
  readonly playgroundRuns = new MemoryRepository<import("../../types.ts").PlaygroundRun>()
  readonly inspectionSessions = new MemoryRepository<import("../../types.ts").InspectionSession>()
  readonly adminActions = new MemoryRepository<import("../../types.ts").AdminAction>()
  readonly queryAudits = new MemoryRepository<import("../../types.ts").DatabaseQueryAudit>()

  async clear(): Promise<void> {
    await Promise.all([
      this.savedViews.clear(),
      this.playgroundRuns.clear(),
      this.inspectionSessions.clear(),
      this.adminActions.clear(),
      this.queryAudits.clear(),
    ])
  }
}

export class MemoryResourceRepository implements ResourceRecordRepository {
  private readonly records = new Map<string, Map<string, CrudRecord>>()

  private bucket(resourceId: string): Map<string, CrudRecord> {
    let bucket = this.records.get(resourceId)
    if (!bucket) {
      bucket = new Map()
      this.records.set(resourceId, bucket)
    }
    return bucket
  }

  async list(resourceId: string): Promise<CrudRecord[]> {
    return [...this.bucket(resourceId).values()].map((record) => structuredClone(record))
  }

  async get(resourceId: string, id: string): Promise<CrudRecord | null> {
    const record = this.bucket(resourceId).get(id)
    return record ? structuredClone(record) : null
  }

  async put(resourceId: string, record: CrudRecord): Promise<CrudRecord> {
    this.bucket(resourceId).set(record.id, structuredClone(record))
    return structuredClone(record)
  }

  async delete(resourceId: string, id: string): Promise<boolean> {
    return this.bucket(resourceId).delete(id)
  }
}
