# @raiton/studio — Back office & DX

**English** | [Français](./README.fr.md)

> Admin CRUD, data explorer, queue and event inspectors, playground and agent console.

**Family**: Application Services & DX  
**Target framework**: Raiton `6.20.1-beta.42`  
**Status**: `0.1.0-beta.2` — project initialization (configuration kernel, CLI, UI shell and publishing pipeline). Capability services are delivered incrementally.

## Overview

`@raiton/studio` is the developer console and back office generated from contracts, OpenAPI, MCP and CQRS handlers. It provides admin CRUD, a data explorer, queue and event inspectors, a playground, an agent console and seeds. It does not create a second admin UI: screens stay driven by module contracts and capabilities.

The module is embedded in a Raiton application. It mounts under a configurable, same-origin base path (`/studio` by default), authenticates with bearer tokens issued by `@raiton/auth`, and delegates every action to the host module's CQRS handler and guards. A separate optional hub can list several Studio instances and deep-link to them; it never proxies project data or credentials.

## Capabilities

| Capability | Description | Depends on | Status |
|---|---|---|---|
| `crud` | List, detail, create and edit screens generated from contracts. | — | Foundation |
| `data-explorer` | Resource exploration, filters, relations and controlled export. | `crud` | Foundation |
| `inspectors` | Queues, events, outbox, jobs and error inspection. | `crud` | Foundation |
| `playground` | Command, query, route and MCP tool execution with contracts. | `crud` | Foundation |
| `agent-console` | Run, inspect, replay and approve agents. | `playground` | Foundation |
| `seeds` | Demo data sets, fixtures and controlled reset. | `crud` | Foundation |
| `pipelines` | Contract, route, middleware, plugin and hook graphs. | `crud` | Planned (spec 002) |
| `debug-tools` | Request journal, explain, replay, logs and contract diff. | `crud` | Planned (spec 002) |
| `observability` | In-memory performance and storage views. | `crud` | Planned (spec 003) |
| `database` | Project ORM inspection, SQL client, ERD and execution plan. | `crud` | Planned (spec 004) |
| `hub` | Multi-project catalog, health and deep links. | — | Planned (spec 005) |

A disabled capability mounts no route, table, command, MCP tool or UI view. Configuration validation is fail-closed: an unknown capability or a missing dependency stops the startup with a stable `STUDIO_*` error.

## Artifact Bridge

The Bolt is consumed through the Raiton **Artifact Bridge**, the default integration path. Its `package.json` declares:

```json
"raiton": { "artifacts": "./source/artifacts.ts" }
```

The bridge discovers and mounts `StudioPlugin`, the shared contracts, events and public types. Application code does not call `app.register(new StudioPlugin())` or mount a route manually. The programmatic plugin stays available through `@raiton/studio/plugin` for integrations outside the bridge.

## Surfaces

- **REST**: routes generated from schema-first contracts.
- **GraphQL**: optional surface delegated to the same handlers and guards.
- **MCP**: `studio.resources`, `studio.query`, `studio.inspect`, `studio.playground`.
- **CLI**: `raiton studio init`, `doctor`, `capabilities`, `serve`.
- **UI**: React SPA shipped in `dist/ui`, served under `studio.basePath` by the `raiton studio serve` preview server.

## Dependencies

- **`@raiton/auth`**: authentication, scopes, tenants and masking.
- **All modules**: contracts, handlers, resources and inspectors.
- **`@raiton/agents`**: agent console and approvals.
- **Raiton debug/MCP**: traces, replay, tools and manifest.
- **`@raiton/compliance`**: audit, retention and evidence.

These packages are optional npm peers. The core never imports a specific ORM, LLM provider or credential store.

## Quick start

```bash
bun add @raiton/studio
bun install
```

Configure Studio in `raiton.config.ts`:

```ts
export default {
  studio: {
    enabled: true,
    basePath: "/studio",
    auth: {mode: "bearer"},
    capabilities: {
      crud: true,
      dataExplorer: true,
      inspectors: true,
      playground: true,
      agentConsole: false,
      seeds: true,
    },
    ui: {
      defaultLocale: "en",
      locales: ["en", "zh-CN", "hi", "es", "fr"],
    },
  },
}
```

Or initialize a standalone configuration and run the diagnostic:

```bash
bunx raiton-studio init --base-path /studio
bunx raiton-studio doctor --json
```

Preview the embedded UI:

```bash
bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio
```

The server publishes its TypeScript source without a build step. The React UI is the only built artifact: it is produced in `dist/ui`, included in the npm package and served by `raiton studio serve`. Consumers do not need to build it: when the configured `assets.directory` has no build, the default `dist/ui` resolves to the SPA shipped in the package. `bun run build:ui` is a contributor command that runs before publishing.

## Public API

```ts
import {
  StudioPlugin,
  StudioRuntime,
  createStudioKernel,
  resolveStudioConfig,
  studioHealth,
} from "@raiton/studio"

const config = resolveStudioConfig({
  basePath: "/admin/studio",
  capabilities: {crud: true, inspectors: true, database: false},
})

const kernel = createStudioKernel(config)
StudioRuntime.use(kernel)
await kernel.health()
```

## CLI

```bash
raiton studio init [--base-path /studio] [--capabilities crud,inspectors] [--dry-run] [--force]
raiton studio doctor [--json]
raiton studio capabilities [--json]
raiton studio serve [--port 5711] [--host 127.0.0.1] [--json]
```

Every command supports a stable JSON payload, documented exit codes and no secret output. Destructive operations require confirmation once implemented.

## Repository layout

```text
source/        Server source (plugin, config, kernel, services, CLI)
ui/            React + Vite + Tailwind SPA source
tests/         Bun tests (unit, integration, contracts, security)
docs/          Bilingual guides (English default, .fr.md for French)
examples/      Integration examples
dist/ui/       Built UI asset (generated, never committed)
specs/         Local SpecKit programme (never versioned)
```

## Documentation

| Guide | English | Français |
|---|---|---|
| Errors | [docs/errors.md](./docs/errors.md) | [docs/errors.fr.md](./docs/errors.fr.md) |
| Development | [docs/development.md](./docs/development.md) | [docs/development.fr.md](./docs/development.fr.md) |

## Tests

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test tests
bun run test:ui
bun run build:ui
```

## Deployment

- **One Studio instance per Raiton application and environment.** A single instance can serve several tenants: the tenant is resolved server-side.
- **Same-origin only.** No CORS, no iframe (`frame-ancestors 'none'`), configurable `basePath`, strict CSP.
- **Bearer tokens in memory.** The access token is never written to `localStorage`; refresh goes through `@raiton/auth`.
- **Disabled by default in production.** Enable Studio explicitly and protect it with scopes.
- **Optional hub.** Lists instances, checks health and deep-links; it stores token *references* (`tokenEnv`) and never tokens.

## Principles

- Contracts are the source of truth: one handler per action, shared by REST, GraphQL, MCP, CLI and UI.
- A disabled capability mounts nothing and costs nothing at runtime.
- Fail closed on unknown configuration, missing dependencies and incomplete adapters.
- No secret in any log, event, error, audit context or contract snapshot.
- The core stays ORM-agnostic and provider-agnostic; optional integrations live behind adapters and hooks.
- English is the default documentation language; every document ships with a French translation.

## License

MIT © [Protorians](https://github.com/protorians)
