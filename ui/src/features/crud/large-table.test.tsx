import {fireEvent, render, screen} from "@testing-library/react"
import {describe, expect, it} from "vitest"
import {ResourceTable} from "./resource-table.tsx"

describe("virtualized resource table", () => {
  const rows = Array.from({length: 10_000}, (_, index) => ({id: `row-${index}`, reference: `R-${index}`}))

  it("renders only a bounded window of a 10k-row table", () => {
    render(<ResourceTable columns={["id", "reference"]} rows={rows} selectLabel="Open" deleteLabel="Delete" />)
    const renderedRows = screen.getAllByRole("row")
    expect(renderedRows.length).toBeLessThan(40)
    expect(screen.getByText("R-0")).toBeTruthy()
    expect(screen.queryByText("R-9999")).toBeNull()
    expect(screen.getByRole("table").getAttribute("aria-rowcount")).toBe("10001")
  })

  it("updates the visible window when scrolled", () => {
    render(
      <ResourceTable
        columns={["id", "reference"]}
        rows={rows}
        selectLabel="Open"
        deleteLabel="Delete"
        rowHeight={40}
        viewportHeight={400}
      />,
    )
    const viewport = screen.getByTestId("virtualized-table-viewport")
    viewport.scrollTop = 4000
    fireEvent.scroll(viewport)
    expect(screen.getByText("R-100")).toBeTruthy()
    expect(screen.queryByText("R-0")).toBeNull()
    expect(screen.queryByText("R-9999")).toBeNull()
  })
})
