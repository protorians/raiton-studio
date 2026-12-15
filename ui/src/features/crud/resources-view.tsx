import {ArrowRight, Check, Columns3, Download, Filter, Plus, Save, Sparkles, X} from "lucide-react"
import {useEffect, useMemo, useState} from "react"
import {apiDelete, apiGet, apiPatch, apiPost} from "../../api/client.ts"
import {FilterToolbar} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {EmptyState, JsonViewer, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Checkbox,
  Field,
  Input,
  Label,
  NativeSelect,
} from "../../components/ui/index.ts"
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
  limit?: number
  offset?: number
}

interface FilterRule {
  field: string
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "in"
  value: unknown
}

interface SortEntry {
  field: string
  direction: "asc" | "desc"
}

interface SavedView {
  id: string
  resourceId: string
  name: string
  columns: string[]
  filters: FilterRule[]
  sort: SortEntry[]
  ownerId: string
  shared: boolean
}

interface QueryState {
  limit: number
  offset: number
  sort: string
  filters: FilterRule[]
}

const OPERATORS: Array<FilterRule["operator"]> = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "in"]

function parseFiltersParam(raw: string | null): FilterRule[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as FilterRule[]) : []
  } catch {
    return []
  }
}

function initialQueryFromUrl(): QueryState {
  if (typeof window === "undefined") return {limit: 25, offset: 0, sort: "", filters: []}
  const params = new URLSearchParams(window.location.search)
  const limit = Math.min(Math.max(1, Number(params.get("limit") ?? 25) || 25), 500)
  const offset = Math.max(0, Number(params.get("offset") ?? 0) || 0)
  return {
    limit,
    offset,
    sort: params.get("sort") ?? "",
    filters: parseFiltersParam(params.get("filter")),
  }
}

function initialResourceFromUrl(): string | null {
  if (typeof window === "undefined") return null
  return new URLSearchParams(window.location.search).get("resource")
}

function updateUrl(resource: Resource | null, query: QueryState, columns: string[]) {
  if (typeof window === "undefined" || typeof window.history?.replaceState !== "function") return
  const url = new URL(window.location.href)
  if (resource) {
    url.searchParams.set("resource", resource.id)
    if (query.filters.length > 0) url.searchParams.set("filter", JSON.stringify(query.filters))
    else url.searchParams.delete("filter")
    if (query.sort) url.searchParams.set("sort", query.sort)
    else url.searchParams.delete("sort")
    if (query.limit !== 25) url.searchParams.set("limit", String(query.limit))
    else url.searchParams.delete("limit")
    if (query.offset > 0) url.searchParams.set("offset", String(query.offset))
    else url.searchParams.delete("offset")
    if (columns.length > 0) url.searchParams.set("columns", columns.join(","))
    else url.searchParams.delete("columns")
  } else {
    for (const key of ["resource", "filter", "sort", "limit", "offset", "columns"]) url.searchParams.delete(key)
  }
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
}

function fieldType(resource: Resource | null, field: string): string {
  const properties = (resource?.schema?.properties ?? {}) as Record<string, any>
  return String(properties[field]?.type ?? "string")
}

function coerceFilterValue(
  resource: Resource | null,
  field: string,
  operator: FilterRule["operator"],
  raw: string,
): unknown {
  if (operator === "in") {
    return raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => coerceScalar(resource, field, part))
  }
  return coerceScalar(resource, field, raw)
}

function coerceScalar(resource: Resource | null, field: string, raw: string): unknown {
  const type = fieldType(resource, field)
  if (type === "number" || type === "integer") {
    const value = Number(raw)
    return Number.isFinite(value) ? value : raw
  }
  if (type === "boolean") {
    if (raw === "true") return true
    if (raw === "false") return false
  }
  return raw
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ResourcesView({locale}: {locale: StudioLocale}) {
  const [resources, setResources] = useState<Resource[]>([])
  const [selected, setSelected] = useState<Resource | null>(null)
  const [page, setPage] = useState<Page>({items: [], total: 0})
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState<QueryState>(() => initialQueryFromUrl())
  const [pendingDelete, setPendingDelete] = useState<Record<string, unknown> | null>(null)
  const [savedViews, setSavedViews] = useState<SavedView[]>([])
  const [viewName, setViewName] = useState("")
  const [viewShared, setViewShared] = useState(false)
  const [columns, setColumns] = useState<string[]>(() => {
    if (typeof window === "undefined") return []
    const raw = new URLSearchParams(window.location.search).get("columns")
    return raw ? raw.split(",").filter(Boolean) : []
  })
  const [draftFilter, setDraftFilter] = useState<{field: string; operator: FilterRule["operator"]; value: string}>({
    field: "id",
    operator: "eq",
    value: "",
  })
  const [initialResourceId] = useState(() => initialResourceFromUrl())

  useEffect(() => {
    let active = true
    apiGet<Resource[]>("/resources")
      .then((items) => {
        if (!active) return
        setResources(items)
        if (initialResourceId) {
          const match = items.find((resource) => resource.id === initialResourceId)
          if (match) setSelected(match)
        }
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
  }, [initialResourceId])

  const fieldNames = useMemo(() => {
    const schemaFields = Object.keys((selected?.schema?.properties ?? {}) as Record<string, unknown>)
    const rowFields = page.items[0] ? Object.keys(page.items[0]) : []
    const names = [...new Set([...schemaFields, ...rowFields, "id"])]
    return names.slice(0, 12)
  }, [selected, page.items])

  useEffect(() => {
    if (!selected) return
    let active = true
    setError(null)
    const params = new URLSearchParams()
    params.set("limit", String(query.limit))
    params.set("offset", String(query.offset))
    if (query.sort) params.set("sort", query.sort)
    if (query.filters.length > 0) params.set("filter", JSON.stringify(query.filters))
    apiGet<Page>(`/resources/${selected.module}/${selected.name}/items?${params.toString()}`)
      .then((result) => {
        if (active) setPage(result)
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : String(caught))
      })
    return () => {
      active = false
    }
  }, [selected, query])

  useEffect(() => {
    if (!selected) {
      setSavedViews([])
      return
    }
    let active = true
    apiGet<SavedView[]>(`/saved-views?resourceId=${encodeURIComponent(selected.id)}`)
      .then((views) => {
        if (active) setSavedViews(views)
      })
      .catch(() => {
        if (active) setSavedViews([])
      })
    return () => {
      active = false
    }
  }, [selected])

  useEffect(() => {
    updateUrl(selected, query, columns)
  }, [selected, query, columns])

  useEffect(() => {
    if (!selected) return
    if (draftFilter.field && !fieldNames.includes(draftFilter.field)) {
      setDraftFilter((current) => ({...current, field: fieldNames[0] ?? "id"}))
    }
  }, [fieldNames, draftFilter.field, selected])

  function selectResource(resource: Resource) {
    setSelected(resource)
    setDetail(null)
    setCreating(false)
    setPendingDelete(null)
    setColumns([])
    setQuery({limit: 25, offset: 0, sort: "", filters: []})
    setDraftFilter({field: "id", operator: "eq", value: ""})
  }

  async function refreshSavedViews() {
    if (!selected) return
    try {
      setSavedViews(await apiGet<SavedView[]>(`/saved-views?resourceId=${encodeURIComponent(selected.id)}`))
    } catch {
      setSavedViews([])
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

  async function confirmRemoveRow() {
    if (!selected || !pendingDelete) return
    try {
      await apiDelete(`/resources/${selected.module}/${selected.name}/items/${String(pendingDelete.id)}`)
      setPendingDelete(null)
      if (detail && String(detail.id) === String(pendingDelete.id)) setDetail(null)
      setQuery((current) => ({...current}))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  function addFilter(event: React.FormEvent) {
    event.preventDefault()
    if (!draftFilter.field) return
    const filter: FilterRule = {
      field: draftFilter.field,
      operator: draftFilter.operator,
      value: coerceFilterValue(selected, draftFilter.field, draftFilter.operator, draftFilter.value),
    }
    setQuery((current) => ({...current, offset: 0, filters: [...current.filters, filter]}))
    setDraftFilter((current) => ({...current, value: ""}))
  }

  function removeFilter(index: number) {
    setQuery((current) => ({
      ...current,
      offset: 0,
      filters: current.filters.filter((_, position) => position !== index),
    }))
  }

  const visibleColumns = useMemo(() => {
    if (columns.length > 0) return columns
    if (page.items[0]) return Object.keys(page.items[0]).slice(0, 6)
    return fieldNames.slice(0, 6)
  }, [columns, fieldNames, page.items])

  async function saveView(event: React.FormEvent) {
    event.preventDefault()
    if (!selected || !viewName.trim()) return
    try {
      const sort = query.sort
        ? [
            {
              field: query.sort.split(":")[0] ?? "id",
              direction: (query.sort.endsWith(":desc") ? "desc" : "asc") as "asc" | "desc",
            },
          ]
        : []
      const derivedColumns = visibleColumns.length > 0 ? visibleColumns : fieldNames.slice(0, 6)
      await apiPost<SavedView>("/saved-views", {
        resourceId: selected.id,
        name: viewName.trim(),
        columns: derivedColumns,
        filters: query.filters,
        sort,
        shared: viewShared,
      })
      setViewName("")
      setViewShared(false)
      await refreshSavedViews()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  function applyView(view: SavedView) {
    setColumns(view.columns)
    const sort = view.sort[0]
    setQuery((current) => ({
      ...current,
      offset: 0,
      filters: view.filters,
      sort: sort ? `${sort.field}:${sort.direction}` : "",
    }))
  }

  async function deleteView(view: SavedView) {
    try {
      await apiDelete(`/saved-views/${encodeURIComponent(view.id)}`)
      await refreshSavedViews()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function exportItems() {
    if (!selected) return
    try {
      const payload = await apiPost<Record<string, unknown>>(`/resources/${selected.module}/${selected.name}/export`, {
        limit: Math.min(1000, Math.max(1, page.total || query.limit)),
        sort: query.sort || undefined,
        filter: query.filters.length > 0 ? JSON.stringify(query.filters) : undefined,
      })
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"})
      downloadBlob(blob, `${selected.name}-export.json`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  if (loading) return <p className="text-xs text-muted-foreground">{t(locale, "common.loading")}</p>
  if (resources.length === 0) {
    return <EmptyState title={t(locale, "common.none")} description={t(locale, "resources.empty")} />
  }

  const pageStart = page.total === 0 ? 0 : query.offset + 1
  const pageEnd = Math.min(query.offset + page.items.length, page.total)

  return (
    <section className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <SectionCard
        className="h-fit"
        title={
          <span className="inline-flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
              <Columns3 className="size-3.5" aria-hidden="true" />
            </span>
            {t(locale, "resources.title")}
          </span>
        }
        contentClassName="flex flex-col gap-1.5"
      >
        {resources.map((resource) => (
          <Button
            key={resource.id}
            type="button"
            variant={selected?.id === resource.id ? "default" : "outline"}
            size="sm"
            className="w-full justify-start"
            onClick={() => selectResource(resource)}
          >
            {resource.label}
          </Button>
        ))}
      </SectionCard>

      <div className="min-w-0 space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {!selected ? <EmptyState title={t(locale, "common.none")} description={t(locale, "resources.select")} /> : null}

        {selected ? (
          <>
            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <Sparkles className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      {selected.module} · {selected.name}
                    </span>
                    <span>
                      {t(locale, "resources.list")} — {selected.id}
                    </span>
                  </span>
                </span>
              }
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void exportItems()}>
                    <Download className="size-3.5" />
                    {t(locale, "resources.export")}
                  </Button>
                  {!selected.readOnly ? (
                    <Button type="button" size="sm" onClick={() => setCreating(true)}>
                      <Plus className="size-3.5" />
                      {t(locale, "resources.new")}
                    </Button>
                  ) : null}
                </div>
              }
              contentClassName="space-y-4"
            >
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Filter className="size-3.5 text-primary-soft" aria-hidden="true" />
                    {t(locale, "resources.filters")}
                  </h3>
                  <FilterToolbar
                    label={t(locale, "resources.filters")}
                    filters={query.filters.map((filter, index) => ({
                      id: String(index),
                      label: t(locale, "resources.field"),
                      value: `${filter.field} ${filter.operator} ${String(filter.value)}`,
                    }))}
                    onRemove={(id) => removeFilter(Number(id))}
                    onClearAll={() => setQuery((current) => ({...current, offset: 0, filters: []}))}
                  />
                  <form onSubmit={addFilter} className="flex flex-wrap items-end gap-2">
                    <Field className="w-28">
                      <Label htmlFor="resources-filter-field">{t(locale, "resources.field")}</Label>
                      <NativeSelect
                        id="resources-filter-field"
                        aria-label={t(locale, "resources.field")}
                        value={draftFilter.field}
                        onChange={(event) => setDraftFilter((current) => ({...current, field: event.target.value}))}
                        className="h-8 text-xs"
                      >
                        {fieldNames.map((field) => (
                          <option key={field} value={field}>
                            {field}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <Field className="w-24">
                      <Label htmlFor="resources-filter-operator">{t(locale, "resources.operator")}</Label>
                      <NativeSelect
                        id="resources-filter-operator"
                        aria-label={t(locale, "resources.operator")}
                        value={draftFilter.operator}
                        onChange={(event) =>
                          setDraftFilter((current) => ({
                            ...current,
                            operator: event.target.value as FilterRule["operator"],
                          }))
                        }
                        className="h-8 text-xs"
                      >
                        {OPERATORS.map((operator) => (
                          <option key={operator} value={operator}>
                            {operator}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <Field className="w-28">
                      <Label htmlFor="resources-filter-value">{t(locale, "resources.value")}</Label>
                      <Input
                        id="resources-filter-value"
                        aria-label={t(locale, "resources.value")}
                        value={draftFilter.value}
                        onChange={(event) => setDraftFilter((current) => ({...current, value: event.target.value}))}
                        className="h-8 text-xs"
                      />
                    </Field>
                    <Button type="submit" variant="outline" size="sm">
                      {t(locale, "resources.addFilter")}
                    </Button>
                  </form>
                </div>

                <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-foreground">
                    <Sparkles className="size-3.5 text-primary-soft" aria-hidden="true" />
                    {t(locale, "resources.savedViews")}
                  </h3>
                  {savedViews.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">{t(locale, "resources.noSavedViews")}</p>
                  ) : (
                    <ul className="flex flex-wrap gap-1.5">
                      {savedViews.map((view) => (
                        <li key={view.id}>
                          <StatusBadge variant="neutral" className="gap-1 pr-1">
                            <button
                              type="button"
                              onClick={() => applyView(view)}
                              className="cursor-pointer underline-offset-4 hover:underline"
                            >
                              {view.name}
                            </button>
                            <button
                              type="button"
                              aria-label={`${t(locale, "resources.deleteView")} ${view.name}`}
                              onClick={() => void deleteView(view)}
                              className="inline-flex cursor-pointer items-center justify-center rounded hover:text-destructive"
                            >
                              <X className="size-3" />
                            </button>
                          </StatusBadge>
                        </li>
                      ))}
                    </ul>
                  )}
                  <form onSubmit={saveView} className="flex flex-wrap items-end gap-2">
                    <Field className="w-36">
                      <Label htmlFor="resources-view-name">{t(locale, "resources.viewName")}</Label>
                      <Input
                        id="resources-view-name"
                        aria-label={t(locale, "resources.viewName")}
                        value={viewName}
                        onChange={(event) => setViewName(event.target.value)}
                        className="h-8 text-xs"
                      />
                    </Field>
                    <div className="flex items-center gap-2 pb-1.5">
                      <Checkbox
                        id="resources-view-shared"
                        checked={viewShared}
                        onCheckedChange={(checked) => setViewShared(checked === true)}
                      />
                      <Label
                        htmlFor="resources-view-shared"
                        className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
                      >
                        {t(locale, "resources.shared")}
                      </Label>
                    </div>
                    <Button type="submit" variant="outline" size="sm" disabled={!viewName.trim()}>
                      <Save className="size-3.5" />
                      {t(locale, "resources.saveView")}
                    </Button>
                  </form>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Label htmlFor="resources-sort" className="text-[10px]">
                    {t(locale, "resources.sort")}
                  </Label>
                  <NativeSelect
                    id="resources-sort"
                    aria-label={t(locale, "resources.sort")}
                    value={query.sort}
                    onChange={(event) => setQuery((current) => ({...current, offset: 0, sort: event.target.value}))}
                    className="h-8 w-44 text-xs"
                  >
                    <option value="">{t(locale, "resources.sortNone")}</option>
                    {visibleColumns.flatMap((column) => [
                      <option key={`${column}:asc`} value={`${column}:asc`}>
                        {column} {t(locale, "resources.asc")}
                      </option>,
                      <option key={`${column}:desc`} value={`${column}:desc`}>
                        {column} {t(locale, "resources.desc")}
                      </option>,
                    ])}
                  </NativeSelect>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={query.offset === 0}
                    onClick={() =>
                      setQuery((current) => ({
                        ...current,
                        offset: Math.max(0, current.offset - current.limit),
                      }))
                    }
                  >
                    {t(locale, "resources.previous")}
                  </Button>
                  <StatusBadge variant="neutral" aria-live="polite">
                    {t(locale, "resources.page", {start: pageStart, end: pageEnd, total: page.total})}
                  </StatusBadge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={query.offset + query.limit >= page.total}
                    onClick={() => setQuery((current) => ({...current, offset: current.offset + current.limit}))}
                  >
                    {t(locale, "resources.next")}
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              </div>

              <ResourceTable
                columns={visibleColumns}
                rows={page.items}
                selectLabel={t(locale, "common.open")}
                onSelect={selectRow}
                deleteLabel={selected.readOnly ? "" : t(locale, "common.delete")}
                onDelete={selected.readOnly ? undefined : (row) => setPendingDelete(row)}
              />
            </SectionCard>

            {detail && selected ? (
              <DetailSheet
                open={detail !== null}
                onOpenChange={(open) => {
                  if (!open) setDetail(null)
                }}
                title={t(locale, "resources.detail")}
                description={`${selected.label} · ${String(detail.id ?? "")}`}
              >
                <div className="space-y-5">
                  <JsonViewer
                    data={detail}
                    rootName="item"
                    title={t(locale, "resources.detail")}
                    defaultExpandDepth={2}
                    maxHeight={360}
                  />
                  {!selected.readOnly ? (
                    <section className="space-y-3 border-t border-border pt-4">
                      <h3 className="text-xs font-semibold text-foreground">{t(locale, "resources.form")}</h3>
                      <ResourceForm
                        schema={selected.schema}
                        initial={detail}
                        submitLabel={t(locale, "common.save")}
                        cancelLabel={t(locale, "common.cancel")}
                        onSubmit={async (data) => {
                          const updated = await apiPatch<Record<string, unknown>>(
                            `/resources/${selected.module}/${selected.name}/items/${String(detail.id)}`,
                            data,
                          )
                          setDetail((current) =>
                            current
                              ? {
                                  ...current,
                                  ...data,
                                  ...(updated && typeof updated === "object" ? updated : {}),
                                }
                              : current,
                          )
                          setQuery((current) => ({...current}))
                        }}
                        onCancel={() => setDetail(null)}
                      />
                    </section>
                  ) : null}
                </div>
              </DetailSheet>
            ) : null}

            {creating ? (
              <SectionCard
                title={
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                    </span>
                    {t(locale, "resources.new")}
                  </span>
                }
              >
                <ResourceForm
                  schema={selected.schema}
                  submitLabel={t(locale, "common.create")}
                  cancelLabel={t(locale, "common.cancel")}
                  onSubmit={async (data) => {
                    await apiPost(`/resources/${selected.module}/${selected.name}/items`, data)
                    setCreating(false)
                    setQuery((current) => ({...current, offset: current.offset}))
                  }}
                  onCancel={() => setCreating(false)}
                />
              </SectionCard>
            ) : null}

            <AlertDialog
              open={pendingDelete !== null}
              onOpenChange={(open) => {
                if (!open) setPendingDelete(null)
              }}
            >
              <AlertDialogContent aria-label={t(locale, "resources.confirmDelete")}>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    {t(locale, "resources.deletePrompt", {id: String(pendingDelete?.id ?? "")})}
                  </AlertDialogTitle>
                  <AlertDialogDescription>{t(locale, "common.confirm")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t(locale, "common.cancel")}</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive/15 text-destructive ring-1 ring-destructive/35 hover:bg-destructive/25"
                    onClick={() => void confirmRemoveRow()}
                  >
                    <Check className="size-3.5" />
                    {t(locale, "resources.confirmDelete")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        ) : null}
      </div>
    </section>
  )
}
