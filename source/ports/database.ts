import type {DatabaseInspection, DatabaseTable, StudioFilter, StudioSort} from "../types.ts"

export interface RowsInput {
  table: string
  limit: number
  offset: number
  sort?: StudioSort
  filters?: StudioFilter[]
}

export interface RowsPage {
  items: Array<Record<string, unknown>>
  total?: number
  limit: number
  offset: number
}

export interface QueryInput {
  sql: string
  params?: unknown[]
  maxRows?: number
  timeoutMs?: number
}

export interface QueryResult {
  columns: string[]
  rows: Array<Record<string, unknown>>
  rowCount: number
  durationMs: number
  mode: "read" | "write"
  maskedColumns?: string[]
}

export interface ExplainPlan {
  plan: string
  estimatedRows?: number
  durationMs?: number
}

export interface ProjectDatabaseInspector {
  detect(): Promise<DatabaseInspection> | DatabaseInspection
  tables(): Promise<DatabaseTable[]> | DatabaseTable[]
  rows(input: RowsInput): Promise<RowsPage> | RowsPage
  query(input: QueryInput): Promise<QueryResult> | QueryResult
  explain(input: QueryInput): Promise<ExplainPlan> | ExplainPlan
}
