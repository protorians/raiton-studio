import {afterEach, describe, expect, it} from "bun:test"
import fs from "node:fs"
import path from "node:path"
import {StudioCliService} from "../../source/cli/service.ts"
import {resolveStudioConfig, writeStudioConfig} from "../../source/config.ts"
import {cleanup, createTestApp, tempDir} from "../helpers.ts"

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) cleanup(dir)
})

function fixtureProject(): string {
  const dir = tempDir("raiton-studio-architecture-")
  dirs.push(dir)
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({name: "demo-app", version: "1.2.3", raiton: {artifacts: "./source/artifacts.bridge.ts"}}),
  )
  fs.mkdirSync(path.join(dir, "source"), {recursive: true})
  fs.writeFileSync(
    path.join(dir, "source", "orders.repository.ts"),
    `@Injectable()\nexport class OrdersRepository {\n  all() { return [] }\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "orders.service.ts"),
    `@Injectable()\nexport class OrdersService {\n  constructor(private readonly repo: OrdersRepository) {}\n  find() { return this.repo.all() }\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "orders.controller.ts"),
    `@Controllable("/orders")\nexport class OrdersController {\n  constructor(private readonly orders: OrdersService) {}\n  @Get("/") list() { return this.orders.find() }\n  @Post("/") create() {}\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "orders.subscriber.ts"),
    `@EventSubscriber({name: "order-events", queue: "orders"})\nexport class OrderEventsSubscriber {\n  @OnEvent("OrderCreated")\n  async created() {}\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "orders.command-handler.ts"),
    `@CommandHandler("CreateOrder")\nexport class CreateOrderHandler {\n  async handle() {}\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "orders.scheduler.ts"),
    `@Scheduler({name: "orders-scheduler", queue: "emails"})\nexport class OrdersScheduler {\n  @Cron("0 * * * *", {name: "cleanup"})\n  async cleanup() {}\n}\n`,
  )
  fs.writeFileSync(
    path.join(dir, "source", "artifacts.bridge.ts"),
    `import {OrdersController} from "./orders.controller.ts"\nimport {OrdersService} from "./orders.service.ts"\nexport default {artifacts: [OrdersController, OrdersService]}\n`,
  )
  return dir
}

describe("architecture map capability", () => {
  it("scans artifacts, bindings and injection deterministically without AI", async () => {
    const dir = fixtureProject()
    const app = createTestApp({}, {workdir: dir})
    const graph = await app.kernel.services.architecture.map(app.principal, {title: "Demo map"})
    expect(graph.schemaVersion).toBe("1.0.0")
    expect(graph.source).toBe("scan")
    expect(graph.stats.nodes).toBeGreaterThan(0)
    expect(graph.stats.injectionBindings).toBeGreaterThanOrEqual(2)
    expect(graph.nodes.find((node) => node.label === "OrdersController")?.kind).toBe("controller")
    expect(graph.nodes.find((node) => node.label === "OrdersRepository")?.kind).toBe("repository")
    expect(graph.nodes.find((node) => node.label === "GET /orders")?.kind).toBe("route")
    expect(graph.edges.some((edge) => edge.kind === "injects" && edge.target.includes("OrdersService"))).toBe(true)
    expect(graph.edges.some((edge) => edge.kind === "binds")).toBe(true)
    expect(graph.edges.some((edge) => edge.kind === "listens")).toBe(true)
    expect(graph.edges.some((edge) => edge.kind === "handles")).toBe(true)
    expect(graph.edges.some((edge) => edge.kind === "schedules")).toBe(true)
    const first = JSON.stringify({...graph, generatedAt: "fixed"})
    const second = await app.kernel.services.architecture.map(app.principal, {title: "Demo map"})
    expect(JSON.stringify({...second, generatedAt: "fixed"})).toBe(first)
  })

  it("enriches scanned artifacts with routes, guards, metadata and external dependencies", async () => {
    const dir = fixtureProject()
    fs.writeFileSync(
      path.join(dir, "source", "orders.controller.ts"),
      `import {z} from "zod"
@Controllable("/orders")
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}
  @UseGuards(AuthGuard)
  @Roles("admin")
  @Get("/")
  list() { return this.orders.find() }
  @HttpCode(201)
  @Post("/")
  create() { return z.object({}) }
  @Inject("AUDIT")
  private async normalize(@Inject("LIMIT") limit: number = 10, ...tags: string[]): Promise<void> {}
}
`,
    )
    fs.writeFileSync(
      path.join(dir, "source", "orders.entity.ts"),
      `@Entity({table: "orders"})\nexport class OrderEntity {\n  id: string = ""\n}\n`,
    )
    const app = createTestApp({}, {workdir: dir})
    const graph = await app.kernel.services.architecture.map(app.principal)

    const route = graph.nodes.find((node) => node.label === "GET /orders")
    expect(route?.kind).toBe("route")
    expect(route?.file).toBe("source/orders.controller.ts")
    expect(route?.metadata).toMatchObject({
      method: "GET",
      path: "/orders",
      controller: "OrdersController",
      handler: "list",
      guards: ["AuthGuard"],
      roles: ["admin"],
    })
    expect(typeof route?.metadata?.line).toBe("number")
    const createRoute = graph.nodes.find((node) => node.label === "POST /orders")
    expect(createRoute?.metadata).toMatchObject({statusCode: 201})
    const controller = graph.nodes.find((node) => node.label === "OrdersController")
    expect(controller?.metadata).toMatchObject({
      prefix: "/orders",
      dependencies: ["OrdersService"],
      dependencyCount: 1,
      methods: ["list", "create", "normalize"],
      methodCount: 3,
    })
    expect(controller?.metadata?.methodDetails).toEqual([
      expect.objectContaining({name: "list", visibility: "public", decorators: ["UseGuards", "Roles", "Get"]}),
      expect.objectContaining({name: "create", visibility: "public", decorators: ["HttpCode", "Post"]}),
      expect.objectContaining({
        name: "normalize",
        visibility: "private",
        async: true,
        decorators: ["Inject"],
        returnType: "Promise<void>",
        parameters: [
          {name: "limit", type: "number", defaultValue: "10", decorators: ["Inject"]},
          {name: "tags", type: "string[]", rest: true},
        ],
      }),
    ])
    expect(Array.isArray(controller?.metadata?.routes)).toBe(true)
    expect(graph.nodes.some((node) => node.kind === "guard" && node.label === "AuthGuard")).toBe(true)
    expect(
      graph.edges.some(
        (edge) => edge.source === route?.id && edge.target.includes("AuthGuard") && edge.kind === "uses",
      ),
    ).toBe(true)
    const entity = graph.nodes.find((node) => node.label === "OrderEntity")
    expect(entity).toMatchObject({
      kind: "entity",
      layer: "domain",
      metadata: {table: "orders"},
    })
    const external = graph.nodes.find((node) => node.kind === "external" && node.label === "zod")
    expect(external?.metadata).toMatchObject({package: "zod", specifiers: ["zod"], imports: ["z"]})
    expect(
      graph.edges.some(
        (edge) => edge.source === controller?.id && edge.target === external?.id && edge.kind === "uses",
      ),
    ).toBe(true)
    const scheduler = graph.nodes.find((node) => node.label === "OrdersScheduler")
    expect(scheduler?.metadata?.schedules).toEqual([
      {kind: "cron", expression: "0 * * * *", name: "cleanup", queue: "emails"},
    ])
    expect(scheduler?.metadata?.queue).toBe("emails")
  })

  it("merges a live artifact manifest with injection, events, queues and CQRS", async () => {
    const dir = tempDir()
    dirs.push(dir)
    const app = createTestApp(
      {},
      {
        workdir: dir,
        architectureManifest: {
          routes: [
            {method: "GET", path: "/health", controller: "HealthController", handler: "health", origin: "bridge"},
          ],
          injection: {HealthController: ["HealthService"], HealthService: ["DatabasePool"]},
          events: {
            contracts: [{name: "UserCreated", version: 1}],
            subscribers: [{name: "WelcomeSubscriber", events: ["UserCreated"], queue: "emails"}],
          },
          cqrs: {
            commands: [
              {kind: "command", name: "CreateUser", version: 1, handler: "CreateUserHandler", method: "handle"},
            ],
            queries: [],
          },
          bridge: {
            file: "artifacts.bridge.ts",
            loaded: true,
            packages: ["@raiton/example"],
            artifacts: [{name: "HealthController", kind: "controller", origin: "package", package: "@raiton/example"}],
            unresolved: [{entry: "MissingService", reason: "not found", code: "BRIDGE_UNRESOLVED"}],
          },
        },
      },
    )
    const graph = await app.kernel.services.architecture.map(app.principal)
    expect(graph.source).toBe("manifest")
    expect(graph.stats.injectionBindings).toBe(2)
    expect(graph.nodes.some((node) => node.label === "GET /health" && node.origin === "bridge")).toBe(true)
    expect(graph.nodes.some((node) => node.kind === "subscriber" && node.label === "WelcomeSubscriber")).toBe(true)
    expect(graph.nodes.some((node) => node.kind === "command" && node.label === "CreateUser")).toBe(true)
    expect(
      graph.nodes.some(
        (node) => node.label === "HealthController" && node.package === "@raiton/example" && node.origin === "package",
      ),
    ).toBe(true)
    expect(graph.warnings.some((warning) => warning.includes("MissingService"))).toBe(true)
    expect(JSON.stringify(graph)).not.toContain("fixture-bearer")
  })

  it("returns a portable Archify-compatible architecture diagram IR", async () => {
    const dir = fixtureProject()
    const app = createTestApp({}, {workdir: dir})
    const diagram = await app.kernel.services.architecture.diagram(app.principal, {
      title: "Demo map",
      output: "reports/demo.html",
      locale: "fr",
    })
    expect(diagram.schema_version).toBe(1)
    expect(diagram.diagram_type).toBe("architecture")
    expect(diagram.meta.output).toBe("reports/demo.html")
    expect(diagram.meta.title).toBe("Demo map")
    expect(diagram.meta.locale).toBe("fr")
    expect(diagram.components.length).toBeGreaterThan(0)
    const ids = new Set(diagram.components.map((component) => component.id))
    for (const component of diagram.components) {
      expect(component.id).toMatch(/^[a-zA-Z][a-zA-Z0-9_-]*$/)
      expect(component.label.length).toBeGreaterThan(0)
      expect(["frontend", "backend", "database", "cloud", "security", "messagebus", "external"]).toContain(
        component.type,
      )
    }
    for (const boundary of diagram.boundaries) {
      for (const id of boundary.wraps) expect(ids.has(id)).toBe(true)
    }
    for (const connection of diagram.connections) {
      expect(ids.has(connection.from)).toBe(true)
      expect(ids.has(connection.to)).toBe(true)
    }
  })

  it("serves the map, summary, diagram and self-contained HTML export behind the capability", async () => {
    const dir = fixtureProject()
    const app = createTestApp({}, {workdir: dir})
    const mapResponse = await app.api("/architecture/map")
    expect(mapResponse.status).toBe(200)
    const map = await mapResponse.json()
    expect(map.stats.nodes).toBeGreaterThan(0)
    expect(JSON.stringify(map)).not.toContain(app.token)
    const summary = await (await app.api("/architecture/summary")).json()
    expect(summary.stats.nodes).toBe(map.stats.nodes)
    const diagram = await (await app.api("/architecture/diagram")).json()
    expect(diagram.diagram_type).toBe("architecture")
    const filtered = await (await app.api("/architecture/map?layer=entry")).json()
    expect(filtered.nodes.every((node: any) => node.layer === "entry")).toBe(true)
    expect((await app.api("/architecture/map?layer=unknown")).status).toBe(422)
    const exportResponse = await app.api("/architecture/export?format=html")
    expect(exportResponse.status).toBe(200)
    expect(exportResponse.headers.get("content-type")).toContain("text/html")
    expect(exportResponse.headers.get("content-disposition")).toContain("architecture-map.html")
    const csp = exportResponse.headers.get("content-security-policy") ?? ""
    const nonce = /'nonce-([a-f0-9]+)'/.exec(csp)?.[1]
    expect(nonce).toBeDefined()
    const html = await exportResponse.text()
    expect(html).toContain(`nonce="${nonce}"`)
    expect(html).toContain("OrdersController")
    expect(html).toContain("architecture-data")
    expect(html).toContain("ARTIFACT_LABELS")
    expect(html).toContain("Controllers")
    expect(html).toContain("show-connected")
    expect(html).not.toContain(".toLowerCase()")
    expect(html).not.toMatch(/<(?:script|link|img)[^>]+(?:src|href)=["']https?:/)
    expect(html).not.toContain("fetch(")
    const jsonExport = await app.api("/architecture/export?format=json")
    expect(jsonExport.headers.get("content-type")).toContain("application/json")
    const diagramExport = await app.api("/architecture/export?format=diagram")
    expect((await diagramExport.json()).diagram_type).toBe("architecture")
    expect((await app.api("/architecture/export?format=xml")).status).toBe(422)
    const audits = await app.kernel.services.audit.list()
    expect(audits.some((entry) => entry.action === "architecture.export")).toBe(true)
  })

  it("mounts nothing when the capability is disabled", async () => {
    const dir = fixtureProject()
    const app = createTestApp({capabilities: {architecture: false}}, {workdir: dir})
    expect((await app.api("/architecture/map")).status).toBe(404)
    expect((await app.api("/architecture/export?format=html")).status).toBe(404)
    const tools = await (await app.api("/mcp/tools")).json()
    expect(tools.tools.some((tool: any) => tool.name === "studio.architecture")).toBe(true)
    const mcp = await app.api("/mcp/call", {body: {name: "studio.architecture", input: {view: "map"}}})
    expect(mcp.status).toBe(404)
    expect((await mcp.json()).code).toBe("STUDIO_CAPABILITY_DISABLED")
  })

  it("requires the inspect or read scope and exposes MCP and GraphQL surfaces", async () => {
    const dir = fixtureProject()
    const app = createTestApp({}, {workdir: dir})
    const forbidden = createTestApp({}, {workdir: dir, scopes: []})
    expect((await forbidden.api("/architecture/map")).status).toBe(403)
    const mcp = await app.api("/mcp/call", {
      body: {name: "studio.architecture", input: {view: "summary"}},
    })
    expect(mcp.status).toBe(200)
    const mcpPayload = await mcp.json()
    expect(mcpPayload.content[0].json.stats.nodes).toBeGreaterThan(0)
    const graphql = await app.api("/graphql", {
      body: {query: "{ architecture }"},
    })
    expect(graphql.status).toBe(200)
    const graphqlPayload = await graphql.json()
    expect(graphqlPayload.data.architecture.stats.nodes).toBeGreaterThan(0)
    const disabled = createTestApp({capabilities: {architecture: false}}, {workdir: dir})
    const disabledGraphql = await disabled.api("/graphql", {body: {query: "{ architecture }"}})
    expect((await disabledGraphql.json()).code).toBe("STUDIO_CAPABILITY_DISABLED")
  })

  it("escapes untrusted labels in the standalone HTML", async () => {
    const dir = tempDir()
    dirs.push(dir)
    fs.mkdirSync(path.join(dir, "source"), {recursive: true})
    fs.writeFileSync(
      path.join(dir, "source", "evil.plugin.ts"),
      `@Plugin({name: "</script><script>alert(1)</script>"})\nexport class EvilPlugin {}\n`,
    )
    const app = createTestApp({}, {workdir: dir})
    const html = await app.kernel.services.architecture.html(app.principal, {
      title: "<img src=x onerror=alert(1)>",
    })
    expect(html).not.toContain("<img src=x")
    expect(html).not.toContain("</script><script>alert(1)</script>")
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;")
  })

  it("writes HTML, JSON and diagram files from the CLI with project-scoped paths", async () => {
    const dir = fixtureProject()
    writeStudioConfig(
      dir,
      resolveStudioConfig({
        capabilities: {
          crud: true,
          architecture: true,
        },
      }),
    )
    const cli = new StudioCliService(dir)
    const htmlResult = await cli.map({out: "reports/architecture.html", title: "CLI map"})
    expect(htmlResult.code).toBe(0)
    expect((htmlResult.data as any).format).toBe("html")
    expect(fs.existsSync(path.join(dir, "reports", "architecture.html"))).toBe(true)
    const jsonResult = await cli.map({out: "reports/map.json", format: "json"})
    expect(jsonResult.code).toBe(0)
    const graph = JSON.parse(fs.readFileSync(path.join(dir, "reports", "map.json"), "utf8"))
    expect(graph.stats.nodes).toBeGreaterThan(0)
    const diagramResult = await cli.map({out: "reports/map.diagram.json", format: "diagram"})
    expect(diagramResult.code).toBe(0)
    expect(JSON.parse(fs.readFileSync(path.join(dir, "reports", "map.diagram.json"), "utf8")).diagram_type).toBe(
      "architecture",
    )
    const escaped = await cli.map({out: "../outside.html"})
    expect(escaped.code).toBe(1)
    expect((escaped.data as any).code).toBe("STUDIO_VALIDATION")
    const invalidFormat = await cli.map({format: "pdf"})
    expect(invalidFormat.code).toBe(1)
    expect((invalidFormat.data as any).code).toBe("STUDIO_VALIDATION")
  })

  it("refuses the CLI map command when the capability is disabled", async () => {
    const dir = fixtureProject()
    const cli = new StudioCliService(dir)
    const result = await cli.map({})
    expect(result.code).toBe(1)
    expect((result.data as any).code).toBe("STUDIO_CAPABILITY_DISABLED")
  })
})
