import {useState} from "react"
import {EmptyState} from "../../components/overtrue/index.ts"
import {Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "../../components/ui/index.ts"

const VIRTUALIZE_THRESHOLD = 200
const DEFAULT_ROW_HEIGHT = 44
const DEFAULT_VIEWPORT_HEIGHT = 480
const OVERSCAN = 5

export interface ResourceTableProps {
  columns: string[]
  rows: Array<Record<string, unknown>>
  onSelect?: (row: Record<string, unknown>) => void
  onDelete?: (row: Record<string, unknown>) => void
  selectLabel: string
  deleteLabel: string
  virtualize?: boolean
  rowHeight?: number
  viewportHeight?: number
}

export function ResourceTable({
  columns,
  rows,
  onSelect,
  onDelete,
  selectLabel,
  deleteLabel,
  virtualize,
  rowHeight = DEFAULT_ROW_HEIGHT,
  viewportHeight = DEFAULT_VIEWPORT_HEIGHT,
}: ResourceTableProps) {
  const [scrollTop, setScrollTop] = useState(0)

  if (rows.length === 0) {
    return <EmptyState title="—" description="" />
  }

  const shouldVirtualize = virtualize ?? rows.length > VIRTUALIZE_THRESHOLD
  const columnCount = columns.length + 1
  const start = shouldVirtualize ? Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN) : 0
  const end = shouldVirtualize
    ? Math.min(rows.length, Math.ceil((scrollTop + viewportHeight) / rowHeight) + OVERSCAN)
    : rows.length
  const visibleRows = rows.slice(start, end)
  const topSpacer = start * rowHeight
  const bottomSpacer = (rows.length - end) * rowHeight

  const table = (
    <Table aria-rowcount={shouldVirtualize ? rows.length + 1 : undefined} data-virtualized={shouldVirtualize}>
      <TableHeader>
        <TableRow>
          {columns.map((column) => (
            <TableHead key={column} scope="col">
              {column}
            </TableHead>
          ))}
          <TableHead scope="col">actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {shouldVirtualize && topSpacer > 0 ? (
          <tr data-spacer="top" style={{height: topSpacer}}>
            <td colSpan={columnCount} style={{padding: 0, border: 0}} />
          </tr>
        ) : null}
        {visibleRows.map((row, offset) => {
          const index = start + offset
          return (
            <TableRow
              key={String(row.id ?? index)}
              data-row-index={index}
              style={shouldVirtualize ? {height: rowHeight} : undefined}
            >
              {columns.map((column) => (
                <TableCell key={column} className="max-w-xs truncate font-mono text-[11.5px]">
                  {formatCell(row[column])}
                </TableCell>
              ))}
              <TableCell className="whitespace-nowrap">
                <div className="flex items-center gap-2">
                  {onSelect ? (
                    <Button type="button" variant="link" size="sm" onClick={() => onSelect(row)}>
                      {selectLabel}
                    </Button>
                  ) : null}
                  {onDelete ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="text-destructive"
                      onClick={() => onDelete(row)}
                    >
                      {deleteLabel}
                    </Button>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          )
        })}
        {shouldVirtualize && bottomSpacer > 0 ? (
          <tr data-spacer="bottom" style={{height: bottomSpacer}}>
            <td colSpan={columnCount} style={{padding: 0, border: 0}} />
          </tr>
        ) : null}
      </TableBody>
    </Table>
  )

  if (!shouldVirtualize) return table

  return (
    <div
      data-testid="virtualized-table-viewport"
      className="overflow-y-auto rounded-lg"
      style={{maxHeight: viewportHeight}}
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
    >
      {table}
    </div>
  )
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return "—"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
