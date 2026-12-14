import {describe, expect, it} from "bun:test"
import {
  coerceFieldValue,
  emptyValueForField,
  parseListQuery,
  schemaToFields,
} from "../../ui/src/lib/schema-to-fields.ts"

const schema = {
  type: "object",
  required: ["reference", "amount"],
  properties: {
    id: {type: "string"},
    reference: {type: "string", title: "Reference", description: "Order reference"},
    amount: {type: "number", title: "Amount"},
    status: {type: "string", enum: ["open", "paid"], default: "open"},
    paid: {type: ["boolean", "null"]},
    tags: {type: "array", items: {type: "string"}},
    metadata: {type: "object"},
    createdAt: {type: "string", format: "date-time"},
  },
}

describe("schemaToFields", () => {
  it("maps JSON Schema properties to generated form fields", () => {
    const fields = schemaToFields(schema)
    expect(fields.map((field) => field.name)).toEqual([
      "id",
      "reference",
      "amount",
      "status",
      "paid",
      "tags",
      "metadata",
      "createdAt",
    ])
    const reference = fields.find((field) => field.name === "reference")!
    expect(reference).toMatchObject({label: "Reference", type: "string", required: true, readOnly: false})
    expect(reference.description).toBe("Order reference")
    expect(fields.find((field) => field.name === "id")?.readOnly).toBe(true)
    const status = fields.find((field) => field.name === "status")!
    expect(status.type).toBe("enum")
    expect(status.options).toEqual([
      {value: "open", label: "open"},
      {value: "paid", label: "paid"},
    ])
    const paid = fields.find((field) => field.name === "paid")!
    expect(paid.type).toBe("boolean")
    expect(paid.nullable).toBe(true)
    expect(fields.find((field) => field.name === "createdAt")?.format).toBe("date-time")
  })

  it("handles missing or malformed schemas without inventing fields", () => {
    expect(schemaToFields(null)).toEqual([])
    expect(schemaToFields({})).toEqual([])
    expect(schemaToFields({type: "object", properties: {}})).toEqual([])
    expect(schemaToFields("nope")).toEqual([])
  })

  it("provides defaults and coerces submitted values", () => {
    const fields = schemaToFields(schema)
    const amount = fields.find((field) => field.name === "amount")!
    expect(emptyValueForField(amount)).toBe("")
    expect(coerceFieldValue(amount, "12.5")).toBe(12.5)
    const status = fields.find((field) => field.name === "status")!
    expect(emptyValueForField(status)).toBe("open")
    const paid = fields.find((field) => field.name === "paid")!
    expect(coerceFieldValue(paid, true)).toBe(true)
    const tags = fields.find((field) => field.name === "tags")!
    expect(coerceFieldValue(tags, '["a","b"]')).toEqual(["a", "b"])
    const reference = fields.find((field) => field.name === "reference")!
    expect(coerceFieldValue(reference, "")).toBe("")
    const optionalDate = {name: "endedAt", label: "Ended At", type: "string", required: false, readOnly: false}
    expect(coerceFieldValue(optionalDate, "")).toBeNull()
  })

  it("parses URL list filters and sort", () => {
    const params = new URLSearchParams({
      filter: JSON.stringify([{field: "status", operator: "eq", value: "open"}]),
      sort: "amount:desc",
    })
    const parsed = parseListQuery(params)
    expect(parsed.filters).toHaveLength(1)
    expect(parsed.sort).toEqual({field: "amount", direction: "desc"})
    const invalid = parseListQuery(new URLSearchParams({filter: "not-json"}))
    expect(invalid.filters).toEqual([])
  })
})
