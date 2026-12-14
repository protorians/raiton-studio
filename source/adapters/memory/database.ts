import {STUDIO_ERRORS, StudioError} from "../../errors.ts"
import type {
  ExplainPlan,
  ProjectDatabaseInspector,
  QueryInput,
  QueryResult,
  RowsInput,
  RowsPage,
} from "../../ports/database.ts"
import type {DatabaseInspection, DatabaseTable, StudioFilter, StudioSort} from "../../types.ts"

export interface MemoryDatabaseFixture {
  orm?: DatabaseInspection["orm"]
  connectionEnv?: string
  dialect?: DatabaseInspection["dialect"]
  schema?: string | null
  tables?: DatabaseTable[]
  rows?: Record<string, Array<Record<string, unknown>>>
}

function matchesFilter(row: Record<string, unknown>, filter: StudioFilter): boolean {
  const value = row[filter.field]
  switch (filter.operator) {
    case "eq":
      return value === filter.value
    case "neq":
      return value !== filter.value
    case "gt":
      return Number(value) > Number(filter.value)
    case "gte":
      return Number(value) >= Number(filter.value)
    case "lt":
      return Number(value) < Number(filter.value)
    case "lte":
      return Number(value) <= Number(filter.value)
    case "contains":
      return String(value ?? "").includes(String(filter.value ?? ""))
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(value)
    default:
      return true
  }
}

function applySort(rows: Array<Record<string, unknown>>, sort?: StudioSort): Array<Record<string, unknown>> {
  if (!sort) return rows
  const direction = sort.direction === "desc" ? -1 : 1
  return [...rows].sort((a, b) => {
    const left = a[sort.field]
    const right = b[sort.field]
    if (left === right) return 0
    if (left === null || left === undefined) return -1 * direction
    if (right === null || right === undefined) return direction
    return (left < right ? -1 : 1) * direction
  })
}

/** In-memory project database adapter for deterministic tests. */
export class MemoryDatabaseAdapter implements ProjectDatabaseInspector {
  private readonly data: Record<string, Array<Record<string, unknown>>>
  private readonly tableDefs: DatabaseTable[]
  readonly executed: QueryInput[] = []

  constructor(
    private readonly fixture: MemoryDatabaseFixture = {},
    private readonly now: () => number = () => Date.now(),
    private readonly executor?: (input: QueryInput) => QueryResult | Promise<QueryResult>,
  ) {
    this.data = Object.fromEntries(
      Object.entries(fixture.rows ?? {}).map(([table, rows]) => [table, rows.map((row) => structuredClone(row))]),
    )
    this.tableDefs = fixture.tables ?? this.inferTables()
  }

  private inferTables(): DatabaseTable[] {
    return Object.entries(this.data).map(([name, rows]) => {
      const columns = new Set<string>()
      for (const row of rows) for (const key of Object.keys(row)) columns.add(key)
      return {
        name,
        columns: [...columns].map((column) => ({name: column, type: "unknown", nullable: true})),
        primaryKey: rows[0] && "id" in rows[0] ? ["id"] : [],
        foreignKeys: [],
        indexes: [],
        rowCount: rows.length,
      }
    })
  }

  detect(): DatabaseInspection {
    return {
      orm: this.fixture.orm ?? "sql",
      connectionEnv: this.fixture.connectionEnv ?? "DATABASE_URL",
      dialect: this.fixture.dialect ?? "sqlite",
      schema: this.fixture.schema ?? null,
      tables: this.tables(),
      inspectedAt: new Date(this.now()).toISOString(),
    }
  }

  tables(): DatabaseTable[] {
    return this.tableDefs.map((table) => ({
      ...table,
      rowCount: this.data[table.name]?.length || table.rowCount,
      columns: table.columns.map((column) => ({...column})),
      foreignKeys: table.foreignKeys.map((fk) => ({...fk})),
      indexes: table.indexes.map((index) => ({...index, columns: [...index.columns]})),
    }))
  }

  rows(input: RowsInput): RowsPage {
    const source = this.data[input.table]
    if (!source) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "table", table: input.table})
    let rows = source.map((row) => structuredClone(row))
    for (const filter of input.filters ?? []) rows = rows.filter((row) => matchesFilter(row, filter))
    rows = applySort(rows, input.sort)
    const total = rows.length
    const limit = Math.max(0, input.limit)
    const offset = Math.max(0, input.offset)
    return {
      items: rows.slice(offset, offset + limit),
      total,
      limit,
      offset,
    }
  }

  explain(input: QueryInput): ExplainPlan {
    const started = this.now()
    return {
      plan: `MEMORY SCAN (${input.sql.slice(0, 60)})`,
      durationMs: Math.max(0, this.now() - started),
    }
  }

  async query(input: QueryInput): Promise<QueryResult> {
    const started = this.now()
    this.executed.push(input)
    if (this.executor) {
      const result = await this.executor(input)
      return {...result, durationMs: this.now() - started}
    }
    const match = /^\s*select\s+(.+?)\s+from\s+["`]?([a-z0-9_]+)["`]?(?:\s+limit\s+(\d+))?\s*;?\s*$/i.exec(input.sql)
    if (!match) {
      throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
        hint: "The memory adapter only executes simple SELECT statements without an executor.",
      })
    }
    const projection = match[1]!.trim()
    const table = match[2]!
    const limit = match[3] ? Number(match[3]) : (input.maxRows ?? 1_000)
    const source = this.data[table]
    if (!source) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "table", table})
    let rows: Array<Record<string, unknown>>
    if (/^count\(\*\)$/i.test(projection)) {
      rows = [{count: source.length}]
    } else if (projection === "*") {
      rows = source.slice(0, limit).map((row) => structuredClone(row))
    } else {
      const fields = projection.split(",").map((field) => field.trim().replace(/["`]/g, ""))
      rows = source.slice(0, limit).map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])))
    }
    return {
      columns: rows[0] ? Object.keys(rows[0]) : [],
      rows,
      rowCount: rows.length,
      durationMs: this.now() - started,
      mode: "read",
    }
  }
}
