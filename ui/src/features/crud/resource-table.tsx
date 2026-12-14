export interface ResourceTableProps {
  columns: string[]
  rows: Array<Record<string, unknown>>
  onSelect?: (row: Record<string, unknown>) => void
  onDelete?: (row: Record<string, unknown>) => void
  selectLabel: string
  deleteLabel: string
}

export function ResourceTable({columns, rows, onSelect, onDelete, selectLabel, deleteLabel}: ResourceTableProps) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">—</p>
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-3 py-2 font-medium">
                {column}
              </th>
            ))}
            <th scope="col" className="px-3 py-2 font-medium">
              actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {rows.map((row, index) => (
            <tr key={String(row.id ?? index)}>
              {columns.map((column) => (
                <td key={column} className="max-w-xs truncate px-3 py-2 font-mono text-xs">
                  {formatCell(row[column])}
                </td>
              ))}
              <td className="whitespace-nowrap px-3 py-2">
                {onSelect ? (
                  <button type="button" className="mr-3 underline underline-offset-4" onClick={() => onSelect(row)}>
                    {selectLabel}
                  </button>
                ) : null}
                {onDelete ? (
                  <button
                    type="button"
                    className="text-rose-600 underline underline-offset-4"
                    onClick={() => onDelete(row)}
                  >
                    {deleteLabel}
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
