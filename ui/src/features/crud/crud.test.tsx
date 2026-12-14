import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {ResourceForm} from "./resource-form.tsx"
import {ResourceTable} from "./resource-table.tsx"

const schema = {
  type: "object",
  required: ["reference", "amount"],
  properties: {
    id: {type: "string"},
    reference: {type: "string", title: "Reference"},
    amount: {type: "number", title: "Amount"},
    status: {type: "string", enum: ["open", "paid"]},
  },
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("generated CRUD UI", () => {
  it("renders fields from the contract schema and submits coerced values", async () => {
    const onSubmit = vi.fn()
    render(<ResourceForm schema={schema} submitLabel="Create" cancelLabel="Cancel" onSubmit={onSubmit} />)
    expect(screen.getByLabelText("Reference *")).toBeTruthy()
    expect(screen.getByLabelText("Amount *")).toBeTruthy()
    fireEvent.change(screen.getByLabelText("Reference *"), {target: {value: "ORD-9"}})
    fireEvent.change(screen.getByLabelText("Amount *"), {target: {value: "12.5"}})
    fireEvent.submit(screen.getByRole("button", {name: "Create"}).closest("form")!)
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit).toHaveBeenCalledWith({reference: "ORD-9", amount: 12.5, status: "open"})
  })

  it("renders a virtual-friendly table with select and delete actions", () => {
    const onSelect = vi.fn()
    const onDelete = vi.fn()
    const rows = Array.from({length: 50}, (_, index) => ({id: `row-${index}`, reference: `R-${index}`}))
    render(
      <ResourceTable
        columns={["id", "reference"]}
        rows={rows}
        onSelect={onSelect}
        onDelete={onDelete}
        selectLabel="Open"
        deleteLabel="Delete"
      />,
    )
    expect(screen.getAllByRole("row")).toHaveLength(51)
    fireEvent.click(screen.getAllByRole("button", {name: "Open"})[0]!)
    expect(onSelect).toHaveBeenCalledWith({id: "row-0", reference: "R-0"})
    fireEvent.click(screen.getAllByRole("button", {name: "Delete"})[1]!)
    expect(onDelete).toHaveBeenCalledWith({id: "row-1", reference: "R-1"})
  })

  it("shows validation errors returned by the server", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("STUDIO_VALIDATION: amount must be a number")
    })
    render(<ResourceForm schema={schema} submitLabel="Save" cancelLabel="Cancel" onSubmit={onSubmit} />)
    fireEvent.change(screen.getByLabelText("Reference *"), {target: {value: "X"}})
    fireEvent.change(screen.getByLabelText("Amount *"), {target: {value: "1"}})
    fireEvent.submit(screen.getByRole("button", {name: "Save"}).closest("form")!)
    expect((await screen.findByRole("alert")).textContent).toContain("STUDIO_VALIDATION")
  })
})
