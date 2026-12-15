# Architecture map

**English** | [Français](./architecture.fr.md)

The `architecture` capability maps the architecture or features of a Raiton project from its artifacts, artifact-bridge bindings and dependency injection. It is **fully deterministic**: no LLM, no AI agent and no network request are involved. The same project state always produces the same graph.

## What is collected

- **Static artifact scan** under `architecture.rootDir`: Raiton file suffix artifacts (`*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.plugin.ts`, `*.subscriber.ts`, `*.command-handler.ts`, `*.query-handler.ts`, `*.scheduler.ts`, `*.mcp.ts`, `*.module.ts`, `*.agent.ts`, `*.kit.ts`, `*.entity.ts`, `*.command.ts`, `*.query.ts`, `*.guard.ts`, `*.middleware.ts`, `*.resolver.ts`, `*.bridge.ts`, …) and decorated classes (`@Controllable`, `@Plugin`, `@Injectable`, `@EventSubscriber`, `@OnEvent`, `@CommandHandler`, `@QueryHandler`, `@Scheduler`, `@Cron`, `@Task`, `@McpServer`, `@Module`, `@Agent`, `@Kit`, `@HookFor`, `@Entity`, `@Resource`, `@UseGuards`, `@Roles`, `@Scopes`, `@HttpCode`, route decorators).
- **Rich node metadata**: source file and line, class heritage (`extends`/`implements`), constructor dependencies and detailed class methods (`methodDetails`: visibility, `static`/`async`/`abstract`/`override`/accessor modifiers, decorators, parameters with type/optional/rest/default value/parameter decorators, return type and source line), route guards/roles/scopes/interceptors/pipes/status code/headers, schedule expressions and names, MCP tools/prompts/resources, Socket events, plugin/agent/kit options and entity table names.
- **Injection and security edges** from constructor parameter types, `@Inject()` tokens, injected properties, `@UseGuards` targets, the Raiton `injection` manifest graph and static package imports (external package nodes linked with `uses`).
- **Bindings** from `artifacts.bridge.ts` imports/declarations and the `raiton.artifacts` entry in `package.json`.
- **Live Raiton manifest**, when available: routes (with middleware/guards/validation/contracts/roles/scopes), events/subscribers, queues/processors, CQRS commands/queries/handlers with schemas, hooks, modules, agents, kits, MCP servers, sockets and bridge diagnostics.
- **Studio manifest**: resources (with actions, permissions and schema fields), routes, plugins, injection, events, queues, hooks and CQRS data provided by the host.

The result is a typed graph (`ArchitectureGraph`) with nodes in layers (`entry`, `application`, `domain`, `messaging`, `infrastructure`, `module`, `binding`, `external`), typed edges (`route`, `injects`, `imports`, `binds`, `handles`, `listens`, `queues`, `schedules`, `requires`, `exposes`, `hooks`) and boundaries.

## Outputs

1. **Graph JSON** — `ArchitectureGraph` with nodes, edges, boundaries, stats and warnings.
2. **Archify-compatible architecture IR** — `schema_version: 1`, `diagram_type: "architecture"`, components, boundaries, connections, cards, portable `meta.output`. It can be exported and handed to an Archify-compatible renderer if desired.
3. **Standalone interactive HTML** — one offline, self-contained file with search across all fields and metadata, artifact-kind columns, a **Show connected** toggle, layer filter, node details, upstream/downstream reachability, legend, light/dark theme, zoom and SVG export. All data is embedded; no CDN, font, script or network request is used.

## CLI

Enable the capability, then write a map inside the project directory:

```bash
raiton studio init --capabilities crud,architecture --force
raiton studio map --out reports/architecture.html --title "Orders platform"
raiton studio map --format diagram --out reports/architecture.diagram.json
raiton studio map --format json --out reports/architecture.json
```

| Option | Effect |
|---|---|
| `--out <file>` | Output path, resolved inside the project directory (paths escaping the project are refused with `STUDIO_VALIDATION`). |
| `--format <format>` | `html` (default), `json` (graph) or `diagram` (Archify-compatible IR). |
| `--title <title>` | Diagram title. |
| `--root <dir>` | Relative source directory to scan, overriding `architecture.rootDir`. |
| `--actor <id>` | Actor recorded in the audit log. |
| `--json` | JSON CLI output. |

## HTTP and API

All routes require the `architecture` capability and the `studio:inspect` or `studio:read` scope.

| Route | Result |
|---|---|
| `GET {basePath}/api/architecture/map` | Graph JSON. Optional `title`, `layer`, `kind`, `origin` query filters. |
| `GET {basePath}/api/architecture/diagram` | Archify-compatible architecture IR. |
| `GET {basePath}/api/architecture/summary` | Counts, layers, warnings and top-connected nodes. |
| `GET {basePath}/api/architecture/export?format=html\|json\|diagram` | Download attachment. HTML is served with a per-response CSP nonce. |

- **MCP**: `studio.architecture` with `view: "map" | "diagram" | "summary"` and optional filters.
- **GraphQL**: `{ architecture(layer: "...", kind: "...", origin: "...") }`.
- **UI**: the **Architecture** view renders a dark node map grouped into artifact-kind columns (routes, controllers, sockets, MCP, middleware, guards, hooks, handlers, services, plugins, agents, …) with a project hub, curved dependency edges, map/list/files toggle, exact-case search across every node field and metadata with a **Show connected** toggle, filter toolbar (layer and kind), zoom controls, full-page and native fullscreen graph modes (toolbar toggles, `Escape` exit and synchronized fullscreen state), a details sheet (metadata rendered with the Arc JSON viewer, outgoing/incoming links) and a **Download HTML** button. Its **Files** view renders the scanned files and folders as a keyboard-navigable tree (Arc `TreeView`) next to the entities of the selected file. The **Pipelines** view uses the same map paradigm for routes, middleware, guards, validation, cache, handlers, controllers, events, jobs, plugins, hooks, queues, modules and resources, with enriched node metadata and route timeline/ecosystem/diff panels.

```ts
const graph = await kernel.services.architecture.map(principal, {title: "Orders platform"})
const diagram = await kernel.services.architecture.diagram(principal)
const html = await kernel.services.architecture.html(principal)
```

## Configuration

```json
{
  "studio": {
    "capabilities": {"architecture": true},
    "architecture": {"rootDir": ".", "maxFiles": 4000}
  }
}
```

- `architecture.rootDir` is a relative directory inside the project (no `..`, absolute path or backslash).
- `architecture.maxFiles` bounds the static scan between 1 and 100,000 files; truncation is reported in `warnings` and `stats.truncated`.
- Generated folders (`node_modules`, `dist`, `build`, `coverage`, `tests`, `specs`, `.git`, …) and test files are ignored.

## Archify-compatible IR

```json
{
  "schema_version": 1,
  "diagram_type": "architecture",
  "meta": {
    "title": "Orders platform",
    "subtitle": "Deterministic map generated from artifacts and dependency injection (hybrid).",
    "output": "architecture-map.html",
    "quality_profile": "standard"
  },
  "components": [{"id": "controller_OrdersController", "type": "backend", "label": "OrdersController", "sublabel": "controller", "tag": "entry", "pos": [40, 80], "size": [232, 64]}],
  "boundaries": [{"kind": "region", "label": "Entry points", "wraps": ["controller_OrdersController"]}],
  "connections": [{"id": "injects_1", "from": "controller_OrdersController", "to": "service_OrdersService", "label": "injects", "variant": "dashed"}],
  "cards": [{"dot": "cyan", "title": "Inventory", "items": ["2 node(s), 1 edge(s)"]}]
}
```

## Security and determinism

- Exports are audited (`architecture.export`) and mapping emits `StudioArchitectureMapped`.
- Secrets are never read from environment values; only dependency, route, event and artifact structure is collected.
- HTML labels are escaped, JSON is embedded with `<`/`>` escaped, and the API response carries a strict CSP with a nonce.
- Static scanning is a deterministic, bounded source inspection; it does not execute project code or call any external service.
