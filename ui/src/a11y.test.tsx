import {render, screen} from "@testing-library/react"
import {describe, expect, it} from "vitest"
import {ResourceForm} from "./features/crud/resource-form.tsx"

describe("accessibility baseline", () => {
  it("associates every generated form field with a label", () => {
    render(
      <ResourceForm
        schema={{
          type: "object",
          required: ["reference"],
          properties: {
            reference: {type: "string", title: "Reference"},
            amount: {type: "number", title: "Amount"},
            active: {type: "boolean", title: "Active"},
            status: {type: "string", enum: ["open", "paid"], title: "Status"},
          },
        }}
        submitLabel="Create"
        cancelLabel="Cancel"
        onSubmit={() => {}}
      />,
    )
    expect(screen.getByLabelText("Reference *")).toBeTruthy()
    expect(screen.getByLabelText("Amount")).toBeTruthy()
    expect(screen.getByLabelText("Active")).toBeTruthy()
    expect(screen.getByLabelText("Status")).toBeTruthy()
    expect(screen.getByRole("button", {name: "Create"})).toBeTruthy()
  })
})
