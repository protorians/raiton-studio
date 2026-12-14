import {createHash} from "node:crypto"
import type {ContractDiff, SchemaChange} from "../types.ts"

export function hashContract(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex")
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  const record = value as Record<string, unknown>
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(",")}}`
}

function collectFields(schema: unknown, prefix = ""): Map<string, unknown> {
  const fields = new Map<string, unknown>()
  if (!schema || typeof schema !== "object") return fields
  const record = schema as Record<string, any>
  const properties = record.properties ?? record.fields
  if (properties && typeof properties === "object") {
    for (const [name, definition] of Object.entries(properties)) {
      const path = prefix ? `${prefix}.${name}` : name
      fields.set(path, definition)
      const nested = collectFields(definition, path)
      for (const [nestedPath, nestedDef] of nested) fields.set(nestedPath, nestedDef)
    }
  }
  return fields
}

function requiredFields(schema: unknown): Set<string> {
  const required = (schema as Record<string, any> | null)?.required
  return new Set(Array.isArray(required) ? required.map(String) : [])
}

/** Compares two contract schemas and flags removals/type changes of required fields as breaking. */
export function diffContracts(
  routeId: string,
  before: unknown,
  after: unknown,
  options: {inputSchema?: boolean} = {},
): ContractDiff {
  const beforeHash = hashContract(before)
  const afterHash = hashContract(after)
  const beforeFields = collectFields(before)
  const afterFields = collectFields(after)
  const beforeRequired = requiredFields(before)
  const afterRequired = requiredFields(after)
  const changes: SchemaChange[] = []

  for (const [path, definition] of beforeFields) {
    if (!afterFields.has(path)) {
      changes.push({
        path,
        kind: "removed",
        before: definition,
        breaking: options.inputSchema !== false ? true : true,
      })
      continue
    }
    const next = afterFields.get(path)
    const beforeType = (definition as Record<string, any>)?.type
    const afterType = (next as Record<string, any>)?.type
    if (JSON.stringify(definition) !== JSON.stringify(next)) {
      const typeChanged = beforeType !== afterType
      const requiredChanged = beforeRequired.has(path) !== afterRequired.has(path)
      changes.push({
        path,
        kind: "changed",
        before: definition,
        after: next,
        breaking: typeChanged || (requiredChanged && afterRequired.has(path)),
      })
    }
  }
  for (const [path, definition] of afterFields) {
    if (!beforeFields.has(path)) {
      changes.push({
        path,
        kind: "added",
        after: definition,
        breaking: !options.inputSchema && afterRequired.has(path),
      })
    }
  }

  return {
    routeId,
    beforeHash,
    afterHash,
    breaking: changes.some((change) => change.breaking) || (beforeHash !== afterHash && changes.length === 0 && false),
    changes,
  }
}
