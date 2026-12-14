import type {DatabaseTable} from "../types.ts"

const SENSITIVE_COLUMN =
  /(password|passwd|secret|token|api[_-]?key|private[_-]?key|ssn|social_security|credit_card|card_number|cvv|connection_string|database_url)/i

export const MASK = "[MASKED]"

export function isSensitiveColumn(column: string): boolean {
  return SENSITIVE_COLUMN.test(column)
}

export function maskedColumnsFor(table: DatabaseTable): string[] {
  const declared = table.maskedColumns ?? []
  const detected = table.columns.map((column) => column.name).filter((name) => isSensitiveColumn(name))
  return [...new Set([...declared, ...detected])]
}

export function maskRow(row: Record<string, unknown>, maskedColumns: readonly string[]): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(row)) {
    output[key] = maskedColumns.includes(key) ? MASK : value
  }
  return output
}

export function maskRows(
  rows: Array<Record<string, unknown>>,
  maskedColumns: readonly string[],
): Array<Record<string, unknown>> {
  return rows.map((row) => maskRow(row, maskedColumns))
}
