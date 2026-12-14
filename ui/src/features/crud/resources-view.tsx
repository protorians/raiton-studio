import {useEffect, useState} from "react"
import {apiDelete, apiGet, apiPatch, apiPost} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"
import {ResourceForm} from "./resource-form.tsx"
import {ResourceTable} from "./resource-table.tsx"

interface Resource {
  id: string
  module: string
  name: string
  label: string
  readOnly: boolean
  schema?: Record<string, unknown>
}

interface Page {
  items: Array<Record<string, unknown>>
  total: number
}

export function ResourcesView({locale}: {locale: StudioLocale}) {
  const [resources, setResources] = useState<Resource[]>([])
  const [selected, setSelected] = useState<Resource | null>(null)
  const [page, setPage] = useState<Page>({items: [], total: 0})
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    apiGet<Resource[]>("/resources")
      .then((items) => {
        if (active) setResources(items)
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : String(caught))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function loadItems(resource: Resource) {
    setSelected(resource)
    setDetail(null)
    setCreating(false)
    setError(null)
    try {
      const result = await apiGet<Page>(`/resources/${resource.module}/${resource.name}/items?limit=50`)
      setPage(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function selectRow(row: Record<string, unknown>) {
    if (!selected) return
    try {
      const item = await apiGet<Record<string, unknown>>(
        `/resources/${selected.module}/${selected.name}/items/${String(row.id)}`,
      )
      setDetail(item)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function removeRow(row: Record<string, unknown>) {
    if (!selected) return
    try {
      await apiDelete(`/resources/${selected.module}/${selected.name}/items/${String(row.id)}`)
      await loadItems(selected)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  if (loading) return <p className="text-sm text-slate-500">{t(locale, "common.loading")}</p>
  if (resources.length === 0) return <p className="text-sm text-slate-500">{t(locale, "resources.empty")}</p>

  const columns = page.items[0] ? Object.keys(page.items[0]).slice(0, 6) : ["id"]

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {resources.map((resource) => (
          <button
            key={resource.id}
            type="button"
            onClick={() => loadItems(resource)}
            className={`rounded-md border px-3 py-1.5 text-sm ${
              selected?.id === resource.id
                ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100"
                : "border-slate-300 dark:border-slate-700"
            }`}
          >
            {resource.label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
      {!selected ? <p className="text-sm text-slate-500">{t(locale, "resources.select")}</p> : null}
      {selected ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {t(locale, "resources.list")} — {selected.id}
            </h2>
            {!selected.readOnly ? (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white dark:bg-slate-100 dark:text-slate-900"
              >
                {t(locale, "resources.new")}
              </button>
            ) : null}
          </div>
          <ResourceTable
            columns={columns}
            rows={page.items}
            selectLabel={t(locale, "common.open")}
            onSelect={selectRow}
            deleteLabel={selected.readOnly ? "" : t(locale, "common.delete")}
            onDelete={selected.readOnly ? undefined : removeRow}
          />
          {detail ? (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t(locale, "resources.detail")}
              </h3>
              <pre className="overflow-x-auto text-xs">{JSON.stringify(detail, null, 2)}</pre>
            </div>
          ) : null}
          {creating ? (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t(locale, "resources.new")}
              </h3>
              <ResourceForm
                schema={selected.schema}
                submitLabel={t(locale, "common.create")}
                cancelLabel={t(locale, "common.cancel")}
                onSubmit={async (data) => {
                  await apiPost(`/resources/${selected.module}/${selected.name}/items`, data)
                  setCreating(false)
                  await loadItems(selected)
                }}
                onCancel={() => setCreating(false)}
              />
            </div>
          ) : null}
          {detail && !selected.readOnly ? (
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t(locale, "common.save")}
              </h3>
              <ResourceForm
                schema={selected.schema}
                initial={detail}
                submitLabel={t(locale, "common.save")}
                cancelLabel={t(locale, "common.cancel")}
                onSubmit={async (data) => {
                  await apiPatch(`/resources/${selected.module}/${selected.name}/items/${String(detail.id)}`, data)
                  await loadItems(selected)
                }}
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
