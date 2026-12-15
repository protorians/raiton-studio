import {fireEvent, render, screen, waitFor, within} from "@testing-library/react"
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

  it("renders nodes with the overtrue Service map card anatomy", async () => {
    const deprecated = {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.id === "controller_Orders"
          ? {...node, metadata: {deprecated: true, guards: ["AuthGuard"], description: "Orders API"}}
          : node,
      ),
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(deprecated), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    const node = await screen.findByRole("button", {name: "OrdersController, controller"})
    const card = node.querySelector(".flow-node-card") as HTMLElement
    expect(card).toBeTruthy()
    expect(card.querySelector(".flow-node-card-head .flow-node-icon")).toBeTruthy()
    expect(card.querySelector(".flow-node-status")?.getAttribute("data-status")).toBe("warn")
    expect(card.querySelectorAll(".flow-node-meta-part").length).toBeGreaterThan(1)
    expect(card.querySelector(".flow-node-meta-sep")?.textContent).toBe("·")
  })

  it("animates edge flows in the source-to-target direction", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    const {container} = render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    const flows = container.querySelectorAll<SVGPathElement>(".flow-edge-flow")
    expect(flows.length).toBe(3)
    for (const flow of flows) {
      const base = flow.previousElementSibling as SVGPathElement | null
      expect(base?.getAttribute("d")).toBe(flow.getAttribute("d"))
      expect(flow.getAttribute("pathLength")).toBe("100")
      expect(flow.style.animationDelay).not.toBe("")
    }
    fireEvent.click(screen.getByRole("button", {name: "Isometric"}))
    expect(container.querySelectorAll(".flow-edge-flow").length).toBe(3)
  })

  it("keeps node clicks interactive by capturing the pointer only once a drag starts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    const {container} = render(<ArchitectureView locale="en" />)
    const node = await screen.findByRole("button", {name: "OrdersController, controller"})
    const viewport = container.querySelector(".flow-viewport") as HTMLElement
    const capture = vi.fn()
    Object.defineProperty(viewport, "setPointerCapture", {value: capture, configurable: true})

    fireEvent.pointerDown(node, {pointerId: 1, button: 0, clientX: 20, clientY: 20})
    expect(capture).not.toHaveBeenCalled()
    fireEvent.pointerUp(node, {pointerId: 1, clientX: 20, clientY: 20})
    fireEvent.click(node)
    expect(await screen.findByText("injects → OrdersService")).toBeTruthy()

    fireEvent.pointerDown(node, {pointerId: 2, button: 0, clientX: 20, clientY: 20})
    fireEvent.pointerMove(node, {pointerId: 2, clientX: 60, clientY: 40})
    expect(capture).toHaveBeenCalledWith(2)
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
    fireEvent.click(screen.getByRole("button", {name: "Ajouter un filtre"}))
    fireEvent.click(await screen.findByRole("menuitem", {name: /Couche/}))
    fireEvent.click(await screen.findByRole("menuitemradio", {name: /Entry/}))
    expect(screen.queryByRole("button", {name: "OrdersRepository, repository"})).toBeNull()
  })

  it("groups columns by artifact kind rather than architecture layer", async () => {
    const artifacts = {
      ...graph,
      nodes: [
        {
          id: "controller_Orders",
          kind: "controller",
          layer: "entry",
          label: "OrdersController",
          file: "orders.controller.ts",
        },
        {
          id: "route_GET_orders",
          kind: "route",
          layer: "entry",
          label: "GET /orders",
          file: "routes.ts",
          metadata: {controller: "OrdersController", handler: "list"},
        },
        {
          id: "service_Orders",
          kind: "service",
          layer: "application",
          label: "OrdersService",
          file: "orders.service.ts",
        },
      ],
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(artifacts), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(screen.getByRole("button", {name: "List"}))
    expect(screen.getByRole("heading", {name: /Routes/})).toBeTruthy()
    expect(screen.getByRole("heading", {name: /Controllers/})).toBeTruthy()
    expect(screen.getByRole("heading", {name: /Services/})).toBeTruthy()
    expect(screen.queryByRole("heading", {name: /^Entry/})).toBeNull()
    expect(screen.queryByRole("heading", {name: /^Application/})).toBeNull()
  })

  it("searches case-sensitively across every available node field and metadata", async () => {
    const enriched = {
      ...graph,
      nodes: [
        ...graph.nodes.map((node) =>
          node.id === "controller_Orders"
            ? {...node, metadata: {guards: ["AuthGuard"], routes: [{method: "GET", path: "/orders"}]}}
            : node,
        ),
        {
          id: "route_GET_orders",
          kind: "route",
          layer: "entry",
          label: "GET /orders",
          file: "routes.ts",
          metadata: {controller: "OrdersController", handler: "list", method: "GET", path: "/orders"},
        },
        {
          id: "hook_OrdersHook",
          kind: "hook",
          layer: "application",
          label: "OrdersHook",
          metadata: {phase: "beforeCreate", priority: 10},
        },
      ],
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(enriched), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    const search = screen.getByLabelText("Search")

    fireEvent.change(search, {target: {value: "ordersrepository"}})
    expect(screen.queryByRole("button", {name: "OrdersRepository, repository"})).toBeNull()
    fireEvent.change(search, {target: {value: "OrdersRepository"}})
    expect(screen.getByRole("button", {name: "OrdersRepository, repository"})).toBeTruthy()

    fireEvent.change(search, {target: {value: "AuthGuard"}})
    expect(screen.getByRole("button", {name: "OrdersController, controller"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "OrdersRepository, repository"})).toBeNull()
    fireEvent.change(search, {target: {value: "authguard"}})
    expect(screen.queryByRole("button", {name: "OrdersController, controller"})).toBeNull()

    fireEvent.change(search, {target: {value: "beforeCreate"}})
    expect(screen.getByRole("button", {name: "OrdersHook, hook"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "OrdersController, controller"})).toBeNull()

    fireEvent.change(search, {target: {value: "route_GET_orders"}})
    expect(screen.getByRole("button", {name: "GET /orders, route"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "OrdersHook, hook"})).toBeNull()
  })

  it("aligns connected blocks on the same row across artifact columns", async () => {
    const connected = {
      ...graph,
      nodes: [
        {id: "route_A", kind: "route", layer: "entry", label: "Route A", file: "routes.ts"},
        {id: "route_B", kind: "route", layer: "entry", label: "Route B", file: "routes.ts"},
        {
          id: "controller_B",
          kind: "controller",
          layer: "entry",
          label: "Controller B",
          file: "orders.controller.ts",
        },
        {
          id: "controller_A",
          kind: "controller",
          layer: "entry",
          label: "Controller A",
          file: "orders.controller.ts",
        },
      ],
      edges: [
        {id: "edge_a", source: "route_A", target: "controller_A", kind: "handles"},
        {id: "edge_b", source: "route_B", target: "controller_B", kind: "handles"},
      ],
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(connected), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    const routeA = (await screen.findByRole("button", {name: "Route A, route"})) as HTMLElement
    const routeB = screen.getByRole("button", {name: "Route B, route"}) as HTMLElement
    const controllerA = screen.getByRole("button", {name: "Controller A, controller"}) as HTMLElement
    const controllerB = screen.getByRole("button", {name: "Controller B, controller"}) as HTMLElement
    expect(routeA.style.top).toBe(controllerA.style.top)
    expect(routeB.style.top).toBe(controllerB.style.top)
    expect(routeA.style.top).not.toBe(routeB.style.top)
  })

  it("shows connected blocks on demand when searching", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    const search = screen.getByLabelText("Search")
    const toggle = screen.getByRole("checkbox", {name: "Show connected"}) as HTMLButtonElement
    expect(toggle.disabled).toBe(true)
    fireEvent.change(search, {target: {value: "OrdersRepository"}})
    expect(screen.getByRole("button", {name: "OrdersRepository, repository"})).toBeTruthy()
    expect(screen.queryByRole("button", {name: "OrdersController, controller"})).toBeNull()
    expect(toggle.disabled).toBe(false)
    fireEvent.click(toggle)
    expect(screen.getByRole("button", {name: "OrdersController, controller"})).toBeTruthy()
    expect(screen.getByRole("button", {name: "OrdersService, service"})).toBeTruthy()
    expect(screen.getByRole("button", {name: "OrdersRepository, repository"})).toBeTruthy()
    fireEvent.click(toggle)
    expect(screen.queryByRole("button", {name: "OrdersController, controller"})).toBeNull()
  })

  it("switches between map and list, zooms and shows enriched metadata", async () => {
    const enriched = {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.id === "controller_Orders"
          ? {
              ...node,
              metadata: {
                prefix: "/orders",
                guards: ["AuthGuard"],
                methods: ["list", "create"],
                methodDetails: [
                  {
                    name: "list",
                    visibility: "public",
                    decorators: ["Get"],
                    parameters: [],
                    returnType: "Order[]",
                    line: 14,
                  },
                  {
                    name: "create",
                    visibility: "private",
                    async: true,
                    decorators: ["Post"],
                    parameters: [
                      {name: "input", type: "CreateOrder", optional: false},
                      {name: "tags", type: "string[]", rest: true},
                    ],
                    returnType: "Promise<Order>",
                    line: 18,
                  },
                ],
                line: 12,
              },
            }
          : node,
      ),
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(enriched), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    const mapNode = await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(await screen.findByRole("button", {name: "Zoom in"}))
    expect(screen.getByRole("button", {name: "Reset zoom"}).textContent).toContain("110%")
    fireEvent.click(screen.getByRole("button", {name: "List"}))
    const listNode = screen.getByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(listNode)
    expect(await screen.findByText("prefix")).toBeTruthy()
    expect(screen.getByText(/"AuthGuard"/)).toBeTruthy()
    expect(screen.getByText(/"\/orders"/)).toBeTruthy()
    expect(screen.getByText("Methods")).toBeTruthy()
    expect(screen.getByText("list(): Order[]")).toBeTruthy()
    expect(screen.getByText("create(input: CreateOrder, ...tags: string[]): Promise<Order>")).toBeTruthy()
    expect(screen.getAllByText("private").length).toBeGreaterThan(0)
    expect(screen.getByText("@Post")).toBeTruthy()
    fireEvent.click(screen.getByRole("button", {name: "Map"}))
    expect(screen.getByRole("button", {name: "OrdersController, controller"})).toBeTruthy()
    expect(mapNode).toBeTruthy()
  })

  it("renders stacked layers in isometric mode and pans freely", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    const {container} = render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(screen.getByRole("button", {name: "Isometric"}))
    const isoNode = screen.getByRole("button", {name: "OrdersController, controller"})
    expect(container.querySelectorAll(".iso-plane").length).toBe(4)
    fireEvent.click(isoNode)
    expect(await screen.findByText("injects → OrdersService")).toBeTruthy()

    const viewport = container.querySelector(".flow-viewport") as HTMLElement
    const frame = container.querySelector(".flow-zoom-frame") as HTMLElement
    fireEvent.pointerDown(viewport, {pointerId: 1, button: 0, clientX: 20, clientY: 20})
    fireEvent.pointerMove(viewport, {pointerId: 1, clientX: 75, clientY: 55})
    fireEvent.pointerUp(viewport, {pointerId: 1, clientX: 75, clientY: 55})
    expect(frame.style.transform).toContain("translate(55px, 35px)")

    fireEvent.click(screen.getByRole("button", {name: "Reset zoom"}))
    expect(frame.style.transform).toContain("translate(0px, 0px)")
  })
  it("superposes artifact layers (methods) on isometric towers and in the callout", async () => {
    const enriched = {
      ...graph,
      nodes: graph.nodes.map((node) =>
        node.id === "controller_Orders"
          ? {
              ...node,
              metadata: {
                methodDetails: [
                  {
                    name: "list",
                    visibility: "public",
                    decorators: ["Get"],
                    parameters: [],
                    returnType: "Order[]",
                    line: 14,
                  },
                  {
                    name: "create",
                    visibility: "private",
                    async: true,
                    decorators: ["Post"],
                    parameters: [{name: "input", type: "CreateOrder"}],
                    returnType: "Promise<Order>",
                    line: 18,
                  },
                ],
              },
            }
          : node,
      ),
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify(enriched), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    const {container} = render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(screen.getByRole("button", {name: "Isometric"}))
    expect(container.querySelectorAll(".iso-artifact-layer-group").length).toBe(2)

    fireEvent.click(screen.getByRole("button", {name: "OrdersController, controller"}))
    const callout = container.querySelector(".iso-callout") as HTMLElement
    expect(callout).toBeTruthy()
    expect(within(callout).getByText("Artifact layers")).toBeTruthy()
    expect(within(callout).getByText("private")).toBeTruthy()
    expect(within(callout).getByText("@Post")).toBeTruthy()
    expect(within(callout).getByText("create(input: CreateOrder): Promise<Order>")).toBeTruthy()
  })

  it("opens the graph as a full page overlay and exits with Escape", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    const {container} = render(<ArchitectureView locale="fr" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    const shell = container.querySelector(".flow-shell") as HTMLElement

    fireEvent.click(screen.getByRole("button", {name: "Pleine page"}))
    expect(shell.classList.contains("is-fullpage")).toBe(true)
    expect(screen.getByRole("button", {name: "Quitter la pleine page"}).getAttribute("aria-pressed")).toBe("true")

    fireEvent.keyDown(document, {key: "Escape"})
    expect(shell.classList.contains("is-fullpage")).toBe(false)
    expect(screen.getByRole("button", {name: "Pleine page"})).toBeTruthy()
  })

  it("toggles native fullscreen when the Fullscreen API is available", async () => {
    const requestFullscreen = vi.fn(function (this: HTMLElement) {
      Object.defineProperty(document, "fullscreenElement", {configurable: true, value: this})
      document.dispatchEvent(new Event("fullscreenchange"))
      return Promise.resolve()
    })
    const exitFullscreen = vi.fn(() => {
      Object.defineProperty(document, "fullscreenElement", {configurable: true, value: null})
      document.dispatchEvent(new Event("fullscreenchange"))
      return Promise.resolve()
    })
    Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
      configurable: true,
      writable: true,
      value: requestFullscreen,
    })
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      writable: true,
      value: exitFullscreen,
    })
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async () => new Response(JSON.stringify(graph), {status: 200, headers: {"Content-Type": "application/json"}}),
        ),
      )
      const {container} = render(<ArchitectureView locale="en" />)
      await screen.findByRole("button", {name: "OrdersController, controller"})
      const shell = container.querySelector(".flow-shell") as HTMLElement

      const fullscreenButton = await screen.findByRole("button", {name: "Fullscreen"})
      fireEvent.click(fullscreenButton)
      await waitFor(() => expect(requestFullscreen).toHaveBeenCalledTimes(1))
      expect(requestFullscreen.mock.contexts[0]).toBe(shell)
      await waitFor(() => expect(shell.classList.contains("is-fullscreen")).toBe(true))

      fireEvent.click(screen.getByRole("button", {name: "Exit fullscreen"}))
      await waitFor(() => expect(exitFullscreen).toHaveBeenCalledTimes(1))
      await waitFor(() => expect(shell.classList.contains("is-fullscreen")).toBe(false))
    } finally {
      delete (HTMLElement.prototype as {requestFullscreen?: unknown}).requestFullscreen
      delete (document as {exitFullscreen?: unknown}).exitFullscreen
      delete (document as {fullscreenElement?: unknown}).fullscreenElement
    }
  })

  it("shows the scanned files as a folder tree and inspects a selected file", async () => {
    const nested = {
      ...graph,
      project: {rootDir: "/app"},
      nodes: graph.nodes.map((node, index) => ({
        ...node,
        file: [
          "/app/src/orders/orders.controller.ts",
          "/app/src/orders/orders.service.ts",
          "/app/src/orders/orders.repository.ts",
        ][index],
      })),
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify(nested), {status: 200, headers: {"Content-Type": "application/json"}}),
      ),
    )
    render(<ArchitectureView locale="en" />)
    await screen.findByRole("button", {name: "OrdersController, controller"})
    fireEvent.click(screen.getByRole("button", {name: "Files"}))

    const tree = screen.getByRole("tree", {name: "Files and folders"})
    expect(within(tree).getByRole("treeitem", {name: "src"})).toBeTruthy()
    expect(within(tree).getByRole("treeitem", {name: "orders"})).toBeTruthy()
    fireEvent.click(within(tree).getByRole("treeitem", {name: "orders.controller.ts"}))

    expect(await screen.findByText("src/orders/orders.controller.ts")).toBeTruthy()
    expect(screen.getByRole("button", {name: /OrdersController/})).toBeTruthy()
  })
})
