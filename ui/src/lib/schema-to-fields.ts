export interface StudioFilter {
  field: string
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "in"
  value: unknown
}

export interface StudioSort {
  field: string
  direction: "asc" | "desc"
}

export interface GeneratedField {
  name: string
  label: string
  type: string
  required: boolean
  readOnly: boolean
  description?: string
  options?: Array<{value: string | number | boolean; label: string}>
  format?: string
  nullable?: boolean
}

export function schemaToFields(schema: unknown): GeneratedField[] {
  if (!schema || typeof schema !== "object") return []
  const record = schema as Record<string, any>
  const properties = record.properties
  if (!properties || typeof properties !== "object") return []
  const required = new Set<string>(Array.isArray(record.required) ? record.required.map(String) : [])
  const fields: GeneratedField[] = []
  for (const [name, rawDefinition] of Object.entries(properties)) {
    const definition = (rawDefinition && typeof rawDefinition === "object" ? rawDefinition : {}) as Record<string, any>
    const rawType = Array.isArray(definition.type) ? definition.type : [definition.type]
    const nullable = rawType.includes("null")
    const type = rawType.find((value: unknown) => value !== "null") ?? "unknown"
    const options = Array.isArray(definition.enum)
      ? definition.enum.map((value: unknown) => ({value: value as any, label: String(value)}))
      : undefined
    fields.push({
      name,
      label: typeof definition.title === "string" ? definition.title : humanize(name),
      type: Array.isArray(definition.enum) ? "enum" : String(type),
      required: required.has(name),
      readOnly: definition.readOnly === true || name === "id",
      description: typeof definition.description === "string" ? definition.description : undefined,
      options,
      format: typeof definition.format === "string" ? definition.format : undefined,
      nullable,
    })
  }
  return fields
}

function humanize(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (character) => character.toUpperCase())
}

export function emptyValueForField(field: GeneratedField): unknown {
  if (field.type === "boolean") return false
  if (field.type === "number" || field.type === "integer") return ""
  if (field.options && field.options.length > 0) return field.options[0]!.value
  return ""
}

export function coerceFieldValue(field: GeneratedField, raw: unknown): unknown {
  if (raw === "" && !field.required) return null
  if (field.type === "boolean") return raw === true || raw === "true"
  if (field.type === "number" || field.type === "integer") {
    const value = Number(raw)
    return Number.isFinite(value) ? value : raw
  }
  if (field.type === "array") {
    if (Array.isArray(raw)) return raw
    if (typeof raw === "string" && raw.trim()) {
      try {
        return JSON.parse(raw)
      } catch {
        return raw.split(",").map((entry) => entry.trim())
      }
    }
    return []
  }
  if (field.type === "object") {
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw)
      } catch {
        return raw
      }
    }
    return raw
  }
  return raw
}

export interface FilterParseResult {
  filters: StudioFilter[]
  sort?: StudioSort
}

export function parseListQuery(params: URLSearchParams): FilterParseResult {
  const filters: StudioFilter[] = []
  const filterRaw = params.get("filter")
  if (filterRaw) {
    try {
      const parsed = JSON.parse(filterRaw)
      if (Array.isArray(parsed)) filters.push(...(parsed as StudioFilter[]))
    } catch {
      // Invalid URL filters are ignored; the server remains the authority.
    }
  }
  const sortRaw = params.get("sort")
  let sort: StudioSort | undefined
  if (sortRaw) {
    const [field, direction] = sortRaw.split(":")
    if (field) sort = {field, direction: direction === "desc" ? "desc" : "asc"}
  }
  return {filters, sort}
}
