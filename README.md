# @raiton/studio — Back office & DX

**English** | [Français](./README.fr.md)

> Contract-driven admin CRUD, data explorer, queue and event inspectors, playground, agent console, seed packs, pipelines, debug tools, in-memory observability, project database explorer, multi-project hub and deterministic architecture maps.

**Family**: Application Services & DX  
**Target framework**: Raiton `6.22.0-beta.48`  
**Status**: `0.5.0` — all twelve capabilities implemented (server services, REST/GraphQL/MCP/CLI surfaces, React SPA, bilingual docs).

## Overview

`@raiton/studio` is the developer console and back office generated from contracts, OpenAPI, MCP and CQRS handlers. It mounts under a configurable, same-origin base path (`/studio` by default), authenticates with bearer tokens and delegates every action to the shared CQRS bus and guards. A disabled capability mounts no route, MCP tool effect, UI navigation entry or command effect.

## Capabilities

| Capability | Description | Depends on | Status |
|---|---|---|---|
| `crud` | List, detail, create, update, delete screens generated from contract schemas. | — | Implemented |
| `data-explorer` | Filters, server-side pagination/sort, saved views and controlled export. | `crud` | Implemented |
| `inspectors` | Queues, jobs, events, outbox, DLQ and audited replay. | `crud` | Implemented |
| `playground` | Bounded command/query/route/MCP execution with budgets and history. | `crud` | Implemented |
| `agent-console` | Run listing, detail, replay and approvals. | `playground` | Implemented |
| `seeds` | Versioned seed packs with environment guard and confirmation. | `crud` | Implemented |
| `pipelines` | Contract/route/middleware/plugin graphs, timelines, ecosystem, manifest diff. | `crud` | Implemented |
| `debug-tools` | Request journal, explain, confirmed replay, redacted SSE logs, contract diff. | `crud` | Implemented |
| `observability` | In-memory performance/storage snapshots, Prometheus parser, ring buffer, SSE. | `crud` | Implemented |
| `database` | Project ORM introspection, rows, SQL guard, writes guarded and audited, explain, export. | `crud` | Implemented |
| `hub` | Multi-project registry, health checks with timeout/cache, deep links, no proxy. | — | Implemented |
| `architecture` | Deterministic architecture/feature map from artifacts, bindings and injection: graph JSON, Archify-compatible IR and standalone interactive HTML/CLI, no AI. | — | Implemented |

## Artifact Bridge

`package.json` declares `"raiton": { "artifacts": "./source/artifacts.ts" }`. The bridge discovers and mounts `StudioPlugin`, the kernel, controllers, MCP tools, GraphQL resolvers, contracts, events and public types. Application code does not mount routes manually. The programmatic plugin stays available through `@raiton/studio/plugin`.

## Surfaces

- **REST**: `{basePath}/api/...` — session, diagnostics, manifest, resources CRUD, saved views, playground, inspectors, agents, pipelines, architecture, debug, observability, database, seeds, hub, MCP bridge, optional GraphQL.
- **GraphQL**: optional resolvers delegating to the same CQRS handlers and guards.
- **MCP**: `studio.resources`, `studio.query`, `studio.inspect`, `studio.playground`, `studio.pipeline`, `studio.architecture`, `studio.observe`, `studio.database`, `studio.replay` with scopes, audit and rate limiting.
- **CLI**: `raiton studio init | doctor | capabilities | serve | seed | hub | map`, readable and JSON output, stable exit codes.
- **UI**: React + Vite SPA with overtrue/ui admin components (ui.overtrue.xyz) on Radix UI primitives, Arc (uiarc.dev) data components and a sidebar layout, shipped in `dist/ui`, served under `studio.basePath` with base-path deep links, five locales (`en`, `zh-CN`, `hi`, `es`, `fr`), bearer token kept in memory only. overtrue/ui `PageHeader`, `SectionCard`, `MetricGroup`, `StatCard`, `StatusBadge`, `EmptyState`, `FilterTabs`, `SearchField`, `JsonViewer`, `LogStream`, `RunSteps`, `Sparkline`, `ResourceProgress` and `ServiceMap` back headers, panels, metrics, statuses, empty states, filters, payload inspection, logs, agent traces and storage gauges; the `ServiceMap` card anatomy (icon tile, status dot with pulse, metadata line with separators, selection and degraded/down rings) illustrates the graph node cards in Architecture and Pipelines; Arc `CodeBlock` renders SQL plans; Arc `FilterToolbar` backs active filter chips across views; Arc `TreeView` renders the scanned files and folders in Architecture. Data explorer filters/sort/pagination/saved views persist in the URL and resource tables virtualize large result sets; pipelines and architecture render a layered node map with map/list/files toggle, animated source-to-target edge flows, zoom, full-page and fullscreen graph modes, filter toolbar and a details drawer alongside timeline, ecosystem and manifest diff; observability, debug, database, hub, agent traces and diagnostics (checks, migrations, compatibility and remediation) render dedicated panels. The shell shows the recoloured Protorians "Retro" brand mark, favicon and a boot splash while the bundle loads; `DetailSheet` presents record, trace, job/event, route, node and timeline details in a responsive right-hand sheet. Architecture columns are grouped by artifact kind, search covers every node field and metadata with exact case, and a **Show connected** toggle reveals connected nodes.

## Quick start

```bash
bun add @raiton/studio
bun install
bunx raiton-studio init --base-path /studio --capabilities crud,inspectors,playground,seeds
bunx raiton-studio doctor --json
STUDIO_TOKEN="$(openssl rand -hex 24)" bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio

# Local development only: disable authentication from config or environment
STUDIO_AUTH_MODE=loopback bunx raiton-studio serve --port 5711
```

See [docs/installation.md](./docs/installation.md) for host integration and kernel adapter wiring.

## Public API

```ts
import {
  StudioPlugin,
  StudioRuntime,
  createStudioKernel,
  createStudioFetchHandler,
  resolveStudioConfig,
  studioHealth,
} from "@raiton/studio"

const config = resolveStudioConfig({
  basePath: "/admin/studio",
  capabilities: {crud: true, inspectors: true, database: false},
})

const kernel = createStudioKernel(config, {
  auth: myAuthAdapter,
  database: myProjectDatabaseInspector,
  inspectors: myQueueInspector,
})
StudioRuntime.use(kernel)
await kernel.health()
```

## Security highlights

- Bearer tokens only; no token in `localStorage`, cookies, URLs or logs.
- Strict CSP, `frame-ancestors 'none'`, no CORS, configurable `basePath`, path traversal protection.
- Tenant resolved server-side; foreign and missing resources share the same `404 STUDIO_NOT_FOUND`.
- Audit proof for every administration action; compliance hook receives evidence; redaction on audit, events, debug, playground and inspector payloads.
- Database read-only by default; writes require `studio:db:write`, confirmation and an allowed environment; connection strings never leave the server.

## Documentation

| Guide | English | Français |
|---|---|---|
| Installation | [docs/installation.md](./docs/installation.md) | [docs/installation.fr.md](./docs/installation.fr.md) |
| Configuration | [docs/configuration.md](./docs/configuration.md) | [docs/configuration.fr.md](./docs/configuration.fr.md) |
| Security | [docs/security.md](./docs/security.md) | [docs/security.fr.md](./docs/security.fr.md) |
| Database | [docs/database.md](./docs/database.md) | [docs/database.fr.md](./docs/database.fr.md) |
| Observability | [docs/observability.md](./docs/observability.md) | [docs/observability.fr.md](./docs/observability.fr.md) |
| Hub | [docs/hub.md](./docs/hub.md) | [docs/hub.fr.md](./docs/hub.fr.md) |
| Architecture map | [docs/architecture.md](./docs/architecture.md) | [docs/architecture.fr.md](./docs/architecture.fr.md) |
| Migration | [docs/migration.md](./docs/migration.md) | [docs/migration.fr.md](./docs/migration.fr.md) |
| Errors | [docs/errors.md](./docs/errors.md) | [docs/errors.fr.md](./docs/errors.fr.md) |
| Development | [docs/development.md](./docs/development.md) | [docs/development.fr.md](./docs/development.fr.md) |

## Tests

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test ./tests
bun run test:ui
bun run build:ui
bun run check:size
```

## Deployment

- One Studio instance per Raiton application and environment; tenants share one instance and are resolved server-side.
- Disabled by default in production; enable explicitly and protect with scopes.
- The optional hub lists instances, checks health and deep-links; it stores `tokenEnv` references only and never proxies data.
- The SPA ships prebuilt in `dist/ui`; maintainers rebuild it with `bun run build:ui` before publishing.

## License

MIT © [Protorians](https://github.com/protorians)
