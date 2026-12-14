import {STUDIO_ERRORS, StudioError} from "../errors.ts"

export interface SqlGuardOptions {
  allowWrite?: boolean
  maxLength?: number
  maxRows?: number
}

export interface GuardedSql {
  sql: string
  statement: string
  mode: "read" | "write"
  limit?: number
}

const FORBIDDEN_KEYWORDS =
  /\b(drop|alter|create|truncate|grant|revoke|attach|detach|pragma|vacuum|reindex|copy|load_file|into\s+(outfile|dumpfile)|pg_sleep|sleep)\b/i

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/--[^\n\r]*/g, " ")
    .replace(/#[^\n\r]*/g, " ")
}

/** Normalizes and validates one SQL statement. Read-only unless writes are explicitly allowed. */
export function guardSql(input: unknown, options: SqlGuardOptions = {}): GuardedSql {
  if (typeof input !== "string" || !input.trim()) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "sql", hint: "A SQL statement is required."})
  }
  const maxLength = options.maxLength ?? 20_000
  if (input.length > maxLength) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {hint: "SQL statement exceeds the maximum length."})
  }
  if (input.includes("\0")) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {hint: "Null bytes are forbidden in SQL."})
  }
  const stripped = stripSqlComments(input).trim()
  const withoutTrailing = stripped.replace(/;+\s*$/, "")
  if (withoutTrailing.includes(";")) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
      hint: "Only a single SQL statement is allowed.",
    })
  }
  if (FORBIDDEN_KEYWORDS.test(withoutTrailing)) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
      hint: "This SQL keyword is not allowed.",
    })
  }
  const first = /^([a-zA-Z]+)/.exec(withoutTrailing)?.[1]?.toUpperCase()
  if (!first) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {hint: "Unrecognized SQL statement."})
  }
  const readStatements = new Set(["SELECT", "WITH", "EXPLAIN", "VALUES", "SHOW", "DESCRIBE"])
  const writeStatements = new Set(["INSERT", "UPDATE", "DELETE"])
  const mode = readStatements.has(first) ? "read" : writeStatements.has(first) ? "write" : null
  if (!mode) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {hint: `Statement "${first}" is not allowed.`})
  }
  if (mode === "read" && first === "WITH" && /\b(insert|update|delete)\b/i.test(withoutTrailing)) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
      hint: "Data-modifying CTEs are not allowed.",
    })
  }
  if (mode === "write") {
    if (!options.allowWrite) {
      throw new StudioError(STUDIO_ERRORS.DATABASE_READ_ONLY, {hint: "The project database is read-only."})
    }
    if ((first === "UPDATE" || first === "DELETE") && !/\bwhere\b/i.test(withoutTrailing)) {
      throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
        hint: "UPDATE and DELETE require a WHERE clause.",
      })
    }
  }
  let limit: number | undefined
  const limitMatch = /\blimit\s+(\d+)\b/i.exec(withoutTrailing)
  if (limitMatch) limit = Number(limitMatch[1])
  if (limit !== undefined && limit > (options.maxRows ?? 1_000)) {
    throw new StudioError(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY, {
      hint: `LIMIT cannot exceed ${options.maxRows ?? 1_000}.`,
    })
  }
  return {sql: withoutTrailing, statement: first, mode, limit}
}
