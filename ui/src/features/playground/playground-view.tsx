import {useState} from "react"
import {apiPost} from "../../api/client.ts"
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
    <section className="space-y-4">
      <form onSubmit={run} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t(locale, "playground.kind")}</span>
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          >
            {["command", "query", "route", "mcp"].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t(locale, "playground.target")}</span>
          <input
            required
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t(locale, "playground.input")}</span>
          <textarea
            rows={5}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
        >
          {t(locale, "playground.run")}
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
      {output !== null ? (
        <div>
          <h2 className="mb-2 text-sm font-semibold">{t(locale, "playground.output")}</h2>
          <pre className="overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
            {JSON.stringify(output, null, 2)}
          </pre>
        </div>
      ) : null}
    </section>
  )
}
