import {useState} from "react"
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Field,
  FieldGroup,
  Input,
  Label,
  NativeSelect,
  Textarea,
} from "../../components/ui/index.ts"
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
      <FieldGroup className="grid gap-4 md:grid-cols-2">
        {fields.map((field) => (
          <FieldInput
            key={field.name}
            field={field}
            value={values[field.name]}
            onChange={(value) => setValues((current) => ({...current, [field.name]: value}))}
          />
        ))}
      </FieldGroup>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={busy}>
          {submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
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
  const id = `resource-field-${field.name}`
  const label = `${field.label}${field.required ? " *" : ""}`
  if (field.type === "boolean") {
    return (
      <Field className="pt-1">
        <div className="flex items-center gap-2">
          <Checkbox
            id={id}
            checked={Boolean(value)}
            disabled={field.readOnly}
            onCheckedChange={(checked) => onChange(checked === true)}
          />
          <Label htmlFor={id} className="cursor-pointer normal-case tracking-normal text-xs text-foreground">
            {label}
          </Label>
        </div>
      </Field>
    )
  }
  if (field.type === "enum" && field.options) {
    return (
      <Field>
        <Label htmlFor={id}>{label}</Label>
        <NativeSelect
          id={id}
          value={String(value ?? "")}
          disabled={field.readOnly}
          onChange={(event) => onChange(event.target.value)}
        >
          {field.options.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
    )
  }
  if (field.type === "array" || field.type === "object") {
    return (
      <Field className="md:col-span-2">
        <Label htmlFor={id}>{label}</Label>
        <Textarea
          id={id}
          rows={3}
          value={typeof value === "string" ? value : JSON.stringify(value ?? (field.type === "array" ? [] : {}))}
          disabled={field.readOnly}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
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
    <Field>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={inputType}
        value={String(value ?? "")}
        disabled={field.readOnly}
        required={field.required}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  )
}
