import {Play, Terminal} from "lucide-react"
import {useState} from "react"
import {apiPost} from "../../api/client.ts"
import {EmptyState, JsonViewer, SectionCard} from "../../components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  Button,
  Field,
  Input,
  Label,
  NativeSelect,
  Textarea,
} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

export function PlaygroundView({locale}: {locale: StudioLocale}) {
  const [kind, setKind] = useState("command")
  const [target, setTarget] = useState("")
  const [input, setInput] = useState("{}")
  const [output, setOutput] = useState<unknown>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      const parsed = input.trim() ? JSON.parse(input) : {}
      const result = await apiPost("/playground/run", {kind, target, input: parsed})
      setOutput(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Terminal className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "playground.title")}
          </span>
        }
      >
        <form onSubmit={run} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label htmlFor="playground-kind">{t(locale, "playground.kind")}</Label>
              <NativeSelect id="playground-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
                {["command", "query", "route", "mcp"].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <Label htmlFor="playground-target">{t(locale, "playground.target")}</Label>
              <Input
                id="playground-target"
                required
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="orders.create"
              />
            </Field>
          </div>
          <Field>
            <Label htmlFor="playground-input">{t(locale, "playground.input")}</Label>
            <Textarea
              id="playground-input"
              rows={9}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              spellCheck={false}
            />
          </Field>
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <Button type="submit">
            <Play className="size-3.5" />
            {t(locale, "playground.run")}
          </Button>
        </form>
      </SectionCard>

      <SectionCard
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Terminal className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "playground.output")}
          </span>
        }
      >
        {output !== null ? (
          <JsonViewer
            data={output}
            rootName="output"
            title={t(locale, "playground.output")}
            defaultExpandDepth={2}
            maxHeight={416}
          />
        ) : (
          <EmptyState title={t(locale, "common.none")} description={t(locale, "playground.output")} />
        )}
      </SectionCard>
    </section>
  )
}
