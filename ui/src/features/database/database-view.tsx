import {ChevronDown, Columns3, Database, Download, Filter, Layers, Shield, Terminal, Zap} from "lucide-react"
import {useEffect, useMemo, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {CodeBlock, FilterToolbar} from "../../components/arc/index.ts"
import {DetailSheet} from "../../components/detail-sheet.tsx"
import {EmptyState, JsonViewer, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {
  Alert,
  AlertDescription,
  Button,
  Checkbox,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Field,
  Input,
  Label,
  NativeSelect,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from "../../components/ui/index.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface Column {
  name: string
  type: string
  nullable: boolean
  primaryKey?: boolean
  unique?: boolean
}

interface ForeignKey {
  column: string
  referencesTable: string
  referencesColumn: string
}

interface Index {
  name: string
  columns: string[]
  unique: boolean
}

interface DatabaseTable {
  name: string
  columns: Column[]
  primaryKey?: string[]
  foreignKeys?: ForeignKey[]
  indexes?: Index[]
  rowCount?: number
  sizeBytes?: number
  maskedColumns?: string[]
}

interface RowsPage {
  items: Array<Record<string, unknown>>
  total?: number
  limit?: number
  offset?: number
}

interface QueryResult {
  columns: string[]
  rows: Array<Record<string, unknown>>
  rowCount: number
  durationMs: number
  mode: string
  maskedColumns?: string[]
}

interface ExplainPlan {
  plan: string
  estimatedRows?: number
  durationMs?: number
}

function formatBytes(value?: number): string {
  if (value === undefined) return "—"
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function DatabaseView({locale}: {locale: StudioLocale}) {
  const [tables, setTables] = useState<DatabaseTable[]>([])
  const [selectedTable, setSelectedTable] = useState<DatabaseTable | null>(null)
  const [rows, setRows] = useState<RowsPage>({items: [], total: 0})
  const [offset, setOffset] = useState(0)
  const [limit] = useState(25)
  const [sort, setSort] = useState("")
  const [filterField, setFilterField] = useState("")
  const [filterValue, setFilterValue] = useState("")
  const [sql, setSql] = useState("SELECT * FROM users LIMIT 10")
  const [result, setResult] = useState<QueryResult | null>(null)
  const [plan, setPlan] = useState<ExplainPlan | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [schemaError, setSchemaError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [schemaOpen, setSchemaOpen] = useState(false)
  const [selectedRow, setSelectedRow] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    apiGet<{tables: DatabaseTable[]}>("/database/schema")
      .then((schema) => setTables(schema.tables))
      .catch((caught) => setSchemaError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  useEffect(() => {
    if (!selectedTable) return
    let active = true
    const params = new URLSearchParams({limit: String(limit), offset: String(offset)})
    if (sort) params.set("sort", sort)
    if (filterField && filterValue.trim()) {
      params.set("filter", JSON.stringify([{field: filterField, operator: "contains", value: filterValue.trim()}]))
    }
    apiGet<RowsPage>(`/database/tables/${encodeURIComponent(selectedTable.name)}/rows?${params}`)
      .then((page) => {
        if (active) setRows(page)
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : String(caught))
      })
    return () => {
      active = false
    }
  }, [selectedTable, offset, limit, sort, filterField, filterValue])

  const relations = useMemo(
    () =>
      tables.flatMap((table) =>
        (table.foreignKeys ?? []).map((foreignKey) => ({
          from: table.name,
          column: foreignKey.column,
          to: foreignKey.referencesTable,
          targetColumn: foreignKey.referencesColumn,
        })),
      ),
    [tables],
  )

  function openTable(table: DatabaseTable) {
    setSelectedTable(table)
    setSelectedRow(null)
    setOffset(0)
    setSort("")
    setFilterField(table.columns[0]?.name ?? "")
    setFilterValue("")
    setError(null)
  }

  async function runQuery(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setPlan(null)
    try {
      const data = await apiPost<QueryResult>("/database/query", {sql, confirmation: confirmed})
      setResult(data)
      if (data.mode === "write") setConfirmed(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function explainQuery() {
    setError(null)
    try {
      setPlan(await apiPost<ExplainPlan>("/database/explain", {sql}))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  async function exportTable() {
    if (!selectedTable) return
    setError(null)
    try {
      const payload = await apiPost<Record<string, unknown>>("/database/export", {
        table: selectedTable.name,
        limit: 500,
        format: "json",
      })
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"})
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${selectedTable.name}-export.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage(t(locale, "database.exported"))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  const rowColumns = result?.columns?.length
    ? result.columns
    : rows.items[0]
      ? Object.keys(rows.items[0])
      : (selectedTable?.columns ?? []).map((column) => column.name)

  return (
    <section className="space-y-4">
      <Alert>
        <Shield className="size-4 text-primary-soft" aria-hidden="true" />
        <AlertDescription>{t(locale, "database.readOnly")}</AlertDescription>
      </Alert>
      {schemaError ? (
        <Alert variant="warning">
          <AlertDescription>{schemaError}</AlertDescription>
        </Alert>
      ) : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {message ? <p className="text-xs text-success">{message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SectionCard
          className="h-fit"
          title={
            <span className="inline-flex items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                <Database className="size-3.5" aria-hidden="true" />
              </span>
              {t(locale, "database.schemaTree")}
            </span>
          }
          contentClassName="space-y-2"
        >
          {tables.length === 0 ? (
            <EmptyState title={t(locale, "common.none")} description={t(locale, "database.schemaTree")} />
          ) : (
            <ul className="space-y-1.5">
              {tables.map((table) => (
                <li key={table.name}>
                  <button
                    type="button"
                    onClick={() => openTable(table)}
                    aria-pressed={selectedTable?.name === table.name}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left text-xs transition-colors ${
                      selectedTable?.name === table.name
                        ? "border-primary bg-primary/8"
                        : "border-border bg-secondary/30 hover:border-border-strong hover:bg-accent"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{table.name}</span>
                      <StatusBadge variant="neutral">{table.rowCount ?? 0}</StatusBadge>
                    </span>
                    <span className="mt-1 block truncate text-[10.5px] text-muted-foreground">
                      {table.columns.map((column) => column.name).join(", ")}
                    </span>
                  </button>
                  {table.maskedColumns && table.maskedColumns.length > 0 ? (
                    <p className="mt-1 px-2 text-[10px] text-warning">
                      {t(locale, "database.masked")}: {table.maskedColumns.join(", ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <div className="min-w-0 space-y-4">
          <SectionCard
            title={
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                  <Columns3 className="size-3.5" aria-hidden="true" />
                </span>
                {t(locale, "database.tables")}
                {selectedTable ? (
                  <span className="font-mono text-xs font-normal text-muted-foreground">{selectedTable.name}</span>
                ) : null}
              </span>
            }
            actions={
              selectedTable ? (
                <Button variant="outline" size="sm" onClick={() => void exportTable()}>
                  <Download className="size-3.5" />
                  {t(locale, "database.export")}
                </Button>
              ) : null
            }
            contentClassName="space-y-4"
          >
            {selectedTable ? (
              <>
                <FilterToolbar
                  label={t(locale, "database.filter")}
                  filters={
                    filterField && filterValue.trim()
                      ? [{id: filterField, label: filterField, value: filterValue.trim()}]
                      : []
                  }
                  onRemove={() => {
                    setOffset(0)
                    setFilterValue("")
                  }}
                  onClearAll={() => {
                    setOffset(0)
                    setFilterValue("")
                  }}
                  addFilter={{
                    label: t(locale, "filters.add"),
                    align: "start",
                    fields: selectedTable.columns
                      .map((column) => ({
                        id: column.name,
                        label: column.name,
                        options: [
                          ...new Set(
                            rows.items
                              .map((row) => row[column.name])
                              .filter((value) => value !== null && value !== undefined && value !== "")
                              .map((value) => String(value)),
                          ),
                        ].slice(0, 25),
                      }))
                      .filter((field) => field.options.length > 0),
                    onAdd: (chip) => {
                      setOffset(0)
                      setFilterField(chip.id)
                      setFilterValue(chip.value ?? "")
                    },
                  }}
                />
                <div className="flex flex-wrap items-end gap-3">
                  <Field className="w-40">
                    <Label htmlFor="db-filter-field">{t(locale, "database.filter")}</Label>
                    <NativeSelect
                      id="db-filter-field"
                      aria-label={t(locale, "database.filter")}
                      value={filterField}
                      onChange={(event) => setFilterField(event.target.value)}
                      className="h-8 text-xs"
                    >
                      {selectedTable.columns.map((column) => (
                        <option key={column.name} value={column.name}>
                          {column.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field className="w-40">
                    <Label htmlFor="db-filter-value">{t(locale, "database.filterValue")}</Label>
                    <Input
                      id="db-filter-value"
                      aria-label={t(locale, "database.filterValue")}
                      value={filterValue}
                      onChange={(event) => {
                        setOffset(0)
                        setFilterValue(event.target.value)
                      }}
                      className="h-8 text-xs"
                    />
                  </Field>
                  <Field className="w-40">
                    <Label htmlFor="db-sort">{t(locale, "database.sort")}</Label>
                    <NativeSelect
                      id="db-sort"
                      aria-label={t(locale, "database.sort")}
                      value={sort}
                      onChange={(event) => {
                        setOffset(0)
                        setSort(event.target.value)
                      }}
                      className="h-8 text-xs"
                    >
                      <option value="">{t(locale, "common.none")}</option>
                      {selectedTable.columns.flatMap((column) => [
                        <option key={`${column.name}:asc`} value={`${column.name}:asc`}>
                          {column.name} asc
                        </option>,
                        <option key={`${column.name}:desc`} value={`${column.name}:desc`}>
                          {column.name} desc
                        </option>,
                      ])}
                    </NativeSelect>
                  </Field>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      {rowColumns.map((column) => (
                        <TableHead key={column}>{column}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.items.map((row) => (
                      <TableRow key={JSON.stringify(row)}>
                        {rowColumns.map((column) => (
                          <TableCell key={column} className="font-mono text-[11.5px]">
                            {String(row[column] ?? "")}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={offset === 0}
                    onClick={() => setOffset(Math.max(0, offset - limit))}
                  >
                    {t(locale, "resources.previous")}
                  </Button>
                  <StatusBadge variant="neutral">
                    {t(locale, "database.page", {
                      start: (rows.total ?? 0) === 0 ? 0 : offset + 1,
                      end: offset + rows.items.length,
                      total: rows.total ?? rows.items.length,
                    })}
                  </StatusBadge>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={offset + limit >= (rows.total ?? 0)}
                    onClick={() => setOffset(offset + limit)}
                  >
                    {t(locale, "resources.next")}
                  </Button>
                </div>

                <Collapsible
                  open={schemaOpen}
                  onOpenChange={setSchemaOpen}
                  className="rounded-lg border border-border bg-secondary/30 p-4"
                >
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-medium text-foreground"
                    >
                      {t(locale, "database.schemaDetails")}
                      <ChevronDown
                        className={`size-3.5 text-muted-foreground transition-transform ${schemaOpen ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-3">
                    <div className="grid gap-4 text-xs md:grid-cols-3">
                      <div>
                        <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                          {t(locale, "database.columns")}
                        </h4>
                        <ul className="space-y-1">
                          {selectedTable.columns.map((column) => (
                            <li key={column.name}>
                              <span className="font-mono text-foreground">{column.name}</span>{" "}
                              <span className="text-[11px] text-muted-foreground">{column.type}</span>
                              {column.primaryKey ? (
                                <StatusBadge variant="info" className="ml-1">
                                  PK
                                </StatusBadge>
                              ) : (
                                ""
                              )}
                              {column.nullable ? (
                                ""
                              ) : (
                                <span className="text-[11px] text-muted-foreground"> not null</span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                          {t(locale, "database.relations")}
                        </h4>
                        {(selectedTable.foreignKeys ?? []).length === 0 ? (
                          <p className="text-[11px] text-muted-foreground">{t(locale, "database.noRelations")}</p>
                        ) : (
                          <ul className="space-y-1">
                            {(selectedTable.foreignKeys ?? []).map((foreignKey) => (
                              <li key={`${foreignKey.column}-${foreignKey.referencesTable}`}>
                                <span className="font-mono text-foreground">{foreignKey.column}</span> →{" "}
                                <span className="font-mono text-muted-foreground">
                                  {foreignKey.referencesTable}.{foreignKey.referencesColumn}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div>
                        <h4 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                          {t(locale, "database.indexes")}
                        </h4>
                        {(selectedTable.indexes ?? []).length === 0 ? (
                          <p className="text-[11px] text-muted-foreground">—</p>
                        ) : (
                          <ul className="space-y-1">
                            {(selectedTable.indexes ?? []).map((index) => (
                              <li key={index.name}>
                                {index.name} ({index.columns.join(", ")}){index.unique ? " unique" : ""}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                    <p className="mt-3 text-[11px] text-muted-foreground">
                      {t(locale, "database.size")}: {formatBytes(selectedTable.sizeBytes)} ·{" "}
                      {t(locale, "database.rowCount")}: {selectedTable.rowCount ?? 0}
                    </p>
                  </CollapsibleContent>
                </Collapsible>
              </>
            ) : (
              <EmptyState title={t(locale, "common.none")} description={t(locale, "database.selectTable")} />
            )}
          </SectionCard>

          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <Layers className="size-3.5" aria-hidden="true" />
                  </span>
                  {t(locale, "database.erd")}
                </span>
              }
            >
              {relations.length === 0 ? (
                <EmptyState title={t(locale, "common.none")} description={t(locale, "database.noRelations")} />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <svg
                    role="img"
                    aria-label={t(locale, "database.erd")}
                    width={Math.max(360, relations.length * 180 + 80)}
                    height={140}
                    viewBox={`0 0 ${Math.max(360, relations.length * 180 + 80)} 140`}
                  >
                    {relations.map((relation, index) => (
                      <g
                        key={`${relation.from}:${relation.column}->${relation.to}:${relation.targetColumn}`}
                        transform={`translate(${20 + index * 170}, 20)`}
                      >
                        <rect width="140" height="42" rx="8" className="fill-[#12121b] stroke-[#2e2e3d]" />
                        <text x="10" y="18" fontSize="9" className="fill-[#a7a7b4]">
                          {relation.from}.{relation.column}
                        </text>
                        <text x="10" y="33" fontSize="9" className="fill-[#f4f4f7]">
                          → {relation.to}.{relation.targetColumn}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              )}
            </SectionCard>

            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <Terminal className="size-3.5" aria-hidden="true" />
                  </span>
                  {t(locale, "database.query")}
                </span>
              }
            >
              <form onSubmit={runQuery} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="db-query" className="sr-only">
                    {t(locale, "database.query")}
                  </Label>
                  <Textarea
                    id="db-query"
                    aria-label={t(locale, "database.query")}
                    rows={4}
                    value={sql}
                    onChange={(event) => setSql(event.target.value)}
                    spellCheck={false}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="database-confirm-write"
                    checked={confirmed}
                    onCheckedChange={(checked) => setConfirmed(checked === true)}
                  />
                  <Label
                    htmlFor="database-confirm-write"
                    className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
                  >
                    {t(locale, "database.confirmWrite")}
                  </Label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm">
                    <Zap className="size-3.5" />
                    {t(locale, "database.execute")}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void explainQuery()}>
                    <Filter className="size-3.5" />
                    {t(locale, "database.explain")}
                  </Button>
                </div>
              </form>
            </SectionCard>
          </div>

          {plan ? (
            <SectionCard title={t(locale, "database.plan")} contentClassName="space-y-2">
              <CodeBlock code={plan.plan} filename="execution-plan.sql" language="sql" maxLines={12} />
              {plan.durationMs !== undefined ? (
                <p className="text-[11px] text-muted-foreground">{plan.durationMs}ms</p>
              ) : null}
            </SectionCard>
          ) : null}

          {result ? (
            <SectionCard
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
                    <Columns3 className="size-3.5" aria-hidden="true" />
                  </span>
                  {t(locale, "database.result")}
                  <span className="text-[11px] font-normal text-muted-foreground">
                    ({result.rowCount} {t(locale, "database.rowsLabel")} · {result.durationMs}ms · {result.mode})
                  </span>
                </span>
              }
              contentClassName="space-y-3"
            >
              {result.maskedColumns && result.maskedColumns.length > 0 ? (
                <p className="text-xs text-warning">
                  {t(locale, "database.masked")}: {result.maskedColumns.join(", ")}
                </p>
              ) : null}
              <Table>
                <TableHeader>
                  <TableRow>
                    {rowColumns.map((column) => (
                      <TableHead key={column}>{column}</TableHead>
                    ))}
                    <TableHead>actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.map((row) => (
                    <TableRow key={JSON.stringify(row)} className="cursor-pointer" onClick={() => setSelectedRow(row)}>
                      {rowColumns.map((column) => (
                        <TableCell key={column} className="font-mono text-[11.5px]">
                          {row[column] === null || row[column] === undefined ? "" : String(row[column])}
                        </TableCell>
                      ))}
                      <TableCell className="whitespace-nowrap">
                        <Button
                          type="button"
                          variant="link"
                          size="sm"
                          onClick={(event) => {
                            event.stopPropagation()
                            setSelectedRow(row)
                          }}
                        >
                          {t(locale, "common.open")}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </SectionCard>
          ) : null}
        </div>
      </div>

      <DetailSheet
        open={selectedRow !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedRow(null)
        }}
        title={t(locale, "database.rowDetail")}
        description={selectedTable?.name}
      >
        {selectedRow ? (
          <JsonViewer
            data={selectedRow}
            rootName={selectedTable?.name ?? "row"}
            title={t(locale, "database.rowDetail")}
            defaultExpandDepth={2}
            maxHeight={420}
          />
        ) : null}
      </DetailSheet>
    </section>
  )
}
