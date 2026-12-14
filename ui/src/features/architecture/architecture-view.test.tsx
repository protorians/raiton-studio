import {fireEvent, render, screen} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {ArchitectureView} from "./architecture-view.tsx"

const graph = {
  title: "Demo map",
  source: "scan",
  generatedAt: "2026-01-01T00:00:00.000Z",
  stats: {
    nodes: 3,
    edges: 2,
    artifacts: 2,
    filesScanned: 2,
    injectionBindings: 1,
    byLayer: {entry: 1, application: 1, infrastructure: 1},
    byKind: {controller: 1, service: 1, repository: 1},
    byEdgeKind: {injects: 1, route: 1},
  },
  nodes: [
    {
      id: "controller_Orders",
      kind: "controller",
      layer: "entry",
      label: "OrdersController",
      file: "orders.controller.ts",
    },
    {id: "service_Orders", kind: "service", layer: "application", label: "OrdersService", file: "orders.service.ts"},
    {
      id: "repository_Orders",
      kind: "repository",
      layer: "infrastructure",
      label: "OrdersRepository",
      file: "orders.repository.ts",
    },
  ],
  edges: [
    {id: "route", source: "controller_Orders", target: "service_Orders", kind: "injects", label: "injects"},
    {id: "injects", source: "service_Orders", target: "repository_Orders", kind: "injects", label: "injects"},
  ],
  boundaries: [],
  warnings: ["Example warning"],
}

describe("ArchitectureView", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("renders the deterministic graph and inspects a node", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    expect(await screen.findByText("Architecture map")).toBeTruthy()
    const node = await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(node)
    expect(await screen.findByText("injects → OrdersService")).toBeTruthy()
    expect(screen.getByText("Outgoing")).toBeTruthy()
    expect(screen.getByText("Incoming")).toBeTruthy()
    expect(screen.getByText("Example warning")).toBeTruthy()
  })

  it("filters nodes by layer and search", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="fr" />)
    expect(await screen.findByText("Cartographie d’architecture")).toBeTruthy()
    const search = screen.getByLabelText(/Rechercher/)
    fireEvent.change(search, {target: {value: "Repository"}})
    expect(screen.getByRole("button", {name: "OrdersRepository, repository"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "OrdersController, controller"})).toBeNull()
    fireEvent.change(screen.getByLabelText("Couche"), {target: {value: "entry"}})
    expect(screen.queryByRole("button", {name: "OrdersRepository, repository"})).toBeNull()
  })
})
