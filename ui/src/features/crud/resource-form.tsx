import {useState} from "react"
import {coerceFieldValue, emptyValueForField, type GeneratedField, schemaToFields} from "../../lib/schema-to-fields.ts"

export interface ResourceFormProps {
  schema: unknown
  initial?: Record<string, unknown>
  submitLabel: string
  cancelLabel: string
  onSubmit: (data: Record<string, unknown>) => Promise<void> | void
  onCancel?: () => void
}

export function ResourceForm({schema, initial, submitLabel, cancelLabel, onSubmit, onCancel}: ResourceFormProps) {
  const fields = schemaToFields(schema)
  const [values, setValues] = useState<Record<string, unknown>>(() => {
    const initialValues: Record<string, unknown> = {}
    for (const field of fields) {
      initialValues[field.name] = initial && field.name in initial ? initial[field.name] : emptyValueForField(field)
    }
    return initialValues
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const payload: Record<string, unknown> = {}
      for (const field of fields) {
        if (field.readOnly) continue
        payload[field.name] = coerceFieldValue(field, values[field.name])
      }
      await onSubmit(payload)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {fields.map((field) => (
        <FieldInput
          key={field.name}
          field={field}
          value={values[field.name]}
          onChange={(value) => setValues((current) => ({...current, [field.name]: value}))}
        />
      ))}
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
        >
          {submitLabel}
        </button>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
          >
            {cancelLabel}
          </button>
        ) : null}
      </div>
    </form>
  )
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: GeneratedField
  value: unknown
  onChange: (value: unknown) => void
}) {
  const label = `${field.label}${field.required ? " *" : ""}`
  if (field.type === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(value)}
          disabled={field.readOnly}
          onChange={(event) => onChange(event.target.checked)}
        />
        {label}
      </label>
    )
  }
  if (field.type === "enum" && field.options) {
    return (
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{label}</span>
        <select
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          value={String(value ?? "")}
          disabled={field.readOnly}
          onChange={(event) => onChange(event.target.value)}
        >
          {field.options.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (field.type === "array" || field.type === "object") {
    return (
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{label}</span>
        <textarea
          rows={3}
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          value={typeof value === "string" ? value : JSON.stringify(value ?? (field.type === "array" ? [] : {}))}
          disabled={field.readOnly}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    )
  }
  const inputType =
    field.type === "number" || field.type === "integer"
      ? "number"
      : field.format === "date-time"
        ? "datetime-local"
        : field.format === "date"
          ? "date"
          : "text"
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium">{label}</span>
      <input
        type={inputType}
        className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
        value={String(value ?? "")}
        disabled={field.readOnly}
        required={field.required}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}
