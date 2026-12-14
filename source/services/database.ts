import {createHash} from "node:crypto"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {
  ExplainPlan,
  ProjectDatabaseInspector,
  QueryInput,
  QueryResult,
  RowsInput,
  RowsPage,
} from "../ports/database.ts"
import type {Repository} from "../ports/store.ts"
import {
  type DatabaseInspection,
  type DatabaseQueryAudit,
  type DatabaseTable,
  type SeedRun,
  STUDIO_SCOPES,
  type StudioFilter,
  type StudioPrincipal,
} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {maskedColumnsFor, maskRows} from "./database-masking.ts"
import {redact} from "./redaction.ts"
import {guardSql} from "./sql-guard.ts"

export interface DatabaseQueryRequest {
  sql: string
  params?: unknown[]
  confirmation?: boolean
  environment?: string
  maxRows?: number
  timeoutMs?: number
}

export interface DatabaseWriteRequest extends DatabaseQueryRequest {
  confirmation: boolean
}

export interface DatabaseServiceConfig {
  readOnly: boolean
  allowWrite: boolean
  maxRows: number
  timeoutMs: number
  environment: string
  allowedWriteEnvironments?: string[]
  now?: () => number
}

function parseFilters(raw?: string): StudioFilter[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as StudioFilter[]) : []
  } catch {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "filter"})
  }
}

function parseSort(raw?: string): RowsInput["sort"] {
  if (!raw) return undefined
  const [field, direction] = raw.split(":")
  if (!field) return undefined
  return {field, direction: direction === "desc" ? "desc" : "asc"}
}

export function sqlHash(sql: string): string {
  return createHash("sha256").update(sql).digest("hex")
}

export class DatabaseService {
  constructor(
    private readonly inspector: ProjectDatabaseInspector | null,
    private readonly auditRepository: Repository<DatabaseQueryAudit>,
    private readonly audit: AuditService,
    private readonly config: DatabaseServiceConfig,
  ) {}

  private requireInspector(): ProjectDatabaseInspector {
    if (!this.inspector) {
      throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {
        hint: "No project ORM configuration or database adapter is available.",
      })
    }
    return this.inspector
  }

  private requireRead(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.dbRead)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.dbRead})
    }
  }

  private now(): number {
    return (this.config.now ?? Date.now)()
  }

  async schema(principal: StudioPrincipal): Promise<DatabaseInspection> {
    this.requireRead(principal)
    const inspection = await this.requireInspector().detect()
    return {
      ...inspection,
      tables: inspection.tables.map((table) => ({
        ...table,
        maskedColumns: maskedColumnsFor(table),
      })),
    }
  }

  async rows(
    tableName: string,
    input: {limit?: number; offset?: number; sort?: string; filter?: string},
    principal: StudioPrincipal,
  ): Promise<RowsPage> {
    this.requireRead(principal)
    const inspector = this.requireInspector()
    const tables = await inspector.tables()
    const table = tables.find((entry) => entry.name === tableName)
    if (!table) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "table", table: tableName})
    const limit = Math.min(Math.max(1, Number(input.limit ?? 50)), Math.min(this.config.maxRows, 500))
    const offset = Math.max(0, Number(input.offset ?? 0))
    const page = await this.withTimeout(
      Promise.resolve(
        inspector.rows({
          table: tableName,
          limit,
          offset,
          sort: parseSort(input.sort),
          filters: parseFilters(input.filter),
        }),
      ),
    )
    const maskedColumns = maskedColumnsFor(table)
    await this.recordAudit({
      principal,
      sql: `SELECT * FROM ${tableName} LIMIT ${limit} OFFSET ${offset}`,
      mode: "read",
      decision: "allow",
      durationMs: 0,
      rowCount: page.items.length,
    })
    return {...page, items: maskRows(page.items, maskedColumns) as Array<Record<string, unknown>>}
  }

  private async withTimeout<T>(promise: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new StudioError(STUDIO_ERRORS.DATABASE_TIMEOUT, {timeoutMs: this.config.timeoutMs})),
            this.config.timeoutMs,
          )
        }),
      ])
    } finally {
      if (timer) clearTimeout(timer)
    }
  }

  private async recordAudit(input: {
    principal: StudioPrincipal
    sql: string
    mode: "read" | "write"
    decision: "allow" | "deny"
    durationMs: number
    rowCount: number
    requestId?: string
  }): Promise<DatabaseQueryAudit> {
    const entry: DatabaseQueryAudit = {
      id: `query-${this.now()}-${Math.random().toString(36).slice(2, 8)}`,
      actorId: input.principal.actorId,
      tenantId: input.principal.tenantId ?? null,
      sqlHash: sqlHash(input.sql),
      sqlPreview: String(redact(input.sql)).slice(0, 160),
      mode: input.mode,
      decision: input.decision,
      durationMs: input.durationMs,
      rowCount: input.rowCount,
      createdAt: new Date(this.now()).toISOString(),
    }
    await this.auditRepository.put(entry)
    await this.audit.record({
      action: input.mode === "read" ? "database.query" : "database.write",
      target: entry.sqlHash,
      actorId: input.principal.actorId,
      tenantId: input.principal.tenantId,
      requestId: input.requestId,
      decision: input.decision,
      after: {mode: entry.mode, rowCount: entry.rowCount, durationMs: entry.durationMs},
    })
    await this.audit.emitEvent(
      input.mode === "read" ? STUDIO_EVENTS.DATABASE_QUERIED : STUDIO_EVENTS.DATABASE_WRITTEN,
      {sqlHash: entry.sqlHash, decision: entry.decision, rowCount: entry.rowCount},
      {
        actorId: input.principal.actorId,
        tenantId: input.principal.tenantId ?? undefined,
        correlationId: input.requestId,
      },
    )
    return entry
  }

  async query(input: DatabaseQueryRequest, principal: StudioPrincipal, requestId?: string): Promise<QueryResult> {
    const inspector = this.requireInspector()
    const started = this.now()
    let guarded: ReturnType<typeof guardSql>
    try {
      guarded = guardSql(input.sql, {
        allowWrite: this.config.allowWrite && !this.config.readOnly,
        maxRows: this.config.maxRows,
      })
    } catch (error) {
      await this.recordAudit({
        principal,
        sql: String(input.sql ?? ""),
        mode: "read",
        decision: "deny",
        durationMs: 0,
        rowCount: 0,
        requestId,
      })
      throw error
    }

    if (guarded.mode === "write") {
      if (!hasScope(principal, STUDIO_SCOPES.dbWrite)) {
        await this.recordAudit({
          principal,
          sql: input.sql,
          mode: "write",
          decision: "deny",
          durationMs: 0,
          rowCount: 0,
          requestId,
        })
        throw new StudioError(STUDIO_ERRORS.DATABASE_WRITE_FORBIDDEN)
      }
      if (this.config.readOnly || !this.config.allowWrite) {
        await this.recordAudit({
          principal,
          sql: input.sql,
          mode: "write",
          decision: "deny",
          durationMs: 0,
          rowCount: 0,
          requestId,
        })
        throw new StudioError(STUDIO_ERRORS.DATABASE_READ_ONLY)
      }
      const environment = input.environment ?? this.config.environment
      const allowed = this.config.allowedWriteEnvironments ?? ["development", "test"]
      if (!allowed.includes(environment)) {
        await this.recordAudit({
          principal,
          sql: input.sql,
          mode: "write",
          decision: "deny",
          durationMs: 0,
          rowCount: 0,
          requestId,
        })
        throw new StudioError(STUDIO_ERRORS.DATABASE_FORBIDDEN, {
          hint: `Database writes are not allowed in environment "${environment}".`,
        })
      }
      if (input.confirmation !== true) {
        await this.recordAudit({
          principal,
          sql: input.sql,
          mode: "write",
          decision: "deny",
          durationMs: 0,
          rowCount: 0,
          requestId,
        })
        throw new StudioError(STUDIO_ERRORS.CONFLICT, {
          hint: "Database writes require explicit confirmation.",
        })
      }
    } else {
      this.requireRead(principal)
    }

    const maxRows = Math.min(Math.max(1, input.maxRows ?? guarded.limit ?? this.config.maxRows), this.config.maxRows)
    const timeoutMs = Math.min(Math.max(100, input.timeoutMs ?? this.config.timeoutMs), 60_000)
    try {
      const result = await this.withTimeout(
        Promise.resolve(
          inspector.query({
            sql: guarded.sql,
            params: input.params,
            maxRows,
            timeoutMs,
          } satisfies QueryInput),
        ),
      )
      const durationMs = this.now() - started
      const tables = await inspector.tables()
      const maskedColumns = new Set<string>()
      for (const table of tables) for (const column of maskedColumnsFor(table)) maskedColumns.add(column)
      const maskedRows = maskRows(result.rows.slice(0, maxRows), [...maskedColumns])
      const finalResult: QueryResult = {
        ...result,
        rows: maskedRows as Array<Record<string, unknown>>,
        rowCount: maskedRows.length,
        durationMs,
        mode: guarded.mode,
        maskedColumns: [...maskedColumns],
      }
      await this.recordAudit({
        principal,
        sql: guarded.sql,
        mode: guarded.mode,
        decision: "allow",
        durationMs,
        rowCount: finalResult.rowCount,
        requestId,
      })
      return finalResult
    } catch (error) {
      const durationMs = this.now() - started
      await this.recordAudit({
        principal,
        sql: guarded.sql,
        mode: guarded.mode,
        decision: "deny",
        durationMs,
        rowCount: 0,
        requestId,
      })
      throw error
    }
  }

  async explain(input: {sql: string}, principal: StudioPrincipal): Promise<ExplainPlan> {
    this.requireRead(principal)
    const inspector = this.requireInspector()
    const guarded = guardSql(input.sql, {
      allowWrite: false,
      maxRows: this.config.maxRows,
    })
    return inspector.explain({sql: guarded.sql, maxRows: this.config.maxRows, timeoutMs: this.config.timeoutMs})
  }

  async export(
    input: {table: string; limit?: number; format?: string},
    principal: StudioPrincipal,
  ): Promise<{table: string; format: string; rows: Array<Record<string, unknown>>; rowCount: number}> {
    const page = await this.rows(input.table, {limit: Math.min(input.limit ?? 500, 1_000), offset: 0}, principal)
    return {
      table: input.table,
      format: input.format ?? "json",
      rows: page.items as Array<Record<string, unknown>>,
      rowCount: page.items.length,
    }
  }

  async audits(): Promise<DatabaseQueryAudit[]> {
    return this.auditRepository.list()
  }
}

export type {DatabaseTable, SeedRun}
