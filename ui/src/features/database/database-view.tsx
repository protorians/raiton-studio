import {useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface Table {
  name: string
  columns: Array<{name: string; type: string}>
  rowCount?: number
  maskedColumns?: string[]
}

export function DatabaseView({locale}: {locale: StudioLocale}) {
  const [tables, setTables] = useState<Table[]>([])
  const [selectedTable, setSelectedTable] = useState<string | null>(null)
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([])
  const [sql, setSql] = useState("SELECT * FROM users LIMIT 10")
  const [result, setResult] = useState<unknown>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [schemaError, setSchemaError] = useState<string | null>(null)

  useEffect(() => {
    apiGet<{tables: Table[]}>("/database/schema")
      .then((schema) => setTables(schema.tables))
      .catch((caught) => setSchemaError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  async function openTable(table: Table) {
    setSelectedTable(table.name)
    try {
      const page = await apiGet<{items: Array<Record<string, unknown>>}>(
        `/database/tables/${encodeURIComponent(table.name)}/rows?limit=50`,
      )
      setRows(page.items)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function runQuery(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    try {
      const data = await apiPost("/database/query", {sql, confirmation: confirmed})
      setResult(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="space-y-5">
      <p className="text-xs text-slate-500">{t(locale, "database.readOnly")}</p>
      {schemaError ? <p className="text-sm text-amber-700">{schemaError}</p> : null}
      <div>
        <h2 className="mb-2 text-sm font-semibold">{t(locale, "database.tables")}</h2>
        <div className="flex flex-wrap gap-2">
          {tables.map((table) => (
            <button
              key={table.name}
              type="button"
              onClick={() => openTable(table)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700"
            >
              {table.name} {table.rowCount !== undefined ? `(${table.rowCount})` : ""}
            </button>
          ))}
        </div>
      </div>
      {selectedTable ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 dark:bg-slate-900">
              <tr>
                {Object.keys(rows[0] ?? {}).map((column) => (
                  <th key={column} className="px-3 py-2">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id !== undefined ? String(row.id) : JSON.stringify(row)}
                  className="border-t border-slate-200 dark:border-slate-800"
                >
                  {Object.keys(rows[0] ?? {}).map((column) => (
                    <td key={column} className="px-3 py-1.5 font-mono">
                      {String(row[column] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <form onSubmit={runQuery} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span className="font-medium">{t(locale, "database.query")}</span>
          <textarea
            rows={4}
            value={sql}
            onChange={(event) => setSql(event.target.value)}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
          {t(locale, "common.confirm")}
        </label>
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
        >
          {t(locale, "playground.run")}
        </button>
      </form>
      {result !== null ? (
        <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800">
          {JSON.stringify(result, null, 2)}
        </pre>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
