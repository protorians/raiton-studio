# @raiton/studio — development guide

**English** | [Français](./development.fr.md)

## Prerequisites

- Bun ≥ 1.4
- Node.js 22 (npm publication and some tooling)
- A Raiton `6.22.0-beta.48` host application for integration testing

## Setup

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test tests
bun run test:ui
```

## Scripts

| Script | Purpose |
|---|---|
| `bun run typecheck` | Typecheck the server source and Bun tests. |
| `bun run typecheck:ui` | Typecheck the React SPA. |
| `bun test tests` | Run the server test suite. |
| `bun run test:ui` | Run the UI test suite (Vitest + happy-dom). |
| `bun run build:ui` | Build the SPA into `dist/ui` (required before publishing, not for consumers). |
| `bun run check:size` | Verify the built UI stays within the gzip budget. |
| `bun run lint` | Run Biome checks. |
| `bun run format` | Format with Biome. |
| `bun run prepack` | Build the UI before packing or publishing. |

## Stack

- **Server**: TypeScript strict, Bun, Raiton plugin and CLI primitives. Published as source, no build step.
- **UI**: React 19, Vite, Tailwind CSS v4, overtrue/ui admin components (ui.overtrue.xyz) on shadcn/ui primitives and Radix UI, Arc (uiarc.dev) data components (`motion`), Lucide and Tabler icons. The `@overtrue` registry is configured in `ui/components.json`; components are vendored under `src/components/overtrue/`. Built into `dist/ui`; the only packaging exception.
- **Server tests**: `bun test`; `tests/e2e/*.spec.ts` drive full HTTP flows through the fetch handler with deterministic in-memory adapters.
- **UI tests**: Vitest, Testing Library, happy-dom (including a 10,000-row virtualization test and per-view tests for CRUD, inspectors, debug, observability, pipelines, database, hub and diagnostics).
- **Lint / format**: Biome.

Heavy UI libraries (TanStack Router/Query/Table/Form/Virtual, React Flow, uPlot, CodeMirror) are added with the feature that needs them, not before. This keeps the initial bundle and the dependency surface honest.

## Layout

```text
source/
  index.ts            Public barrel
  types.ts            Capabilities, configuration, domain and health contracts
  errors.ts           Stable STUDIO_* catalogue
  config.ts           Defaults, validation, load/write
  contracts.ts        Contract metadata shared by REST/OpenAPI/MCP
  kernel.ts           StudioKernel, StudioRuntime, services wiring and health
  plugin.ts           Idempotent Raiton plugin
  artifacts.ts        Artifacts exposed to the Raiton bridge
  ports/              Store, debug, inspectors/agents, metrics/storage, database ports
  adapters/           Memory adapters and optional ORM metadata adapters
  services/           Auth, audit, CRUD, saved views, inspectors, playground, seeds, pipelines,
                      debug, observability, database, hub, hooks, diagnostics, OpenAPI
  cqrs/               Shared CQRS bus
  controllers/        REST route definitions and per-family controllers
  http/               Helpers and fetch/server handler
  mcp/ + graphql/     MCP tools/policy and optional GraphQL resolvers
  cli/ + commands/    CLI service, JSON output, `raiton studio ...` commands
  bin/                Standalone `raiton-studio` binary
ui/
  components.json     shadcn/ui + `@overtrue` registry configuration (aliases `@/*`, install by URL)
  src/app.tsx         Shell with sidebar navigation and in-memory bearer auth
  src/components/overtrue/ Vendored overtrue/ui registry components (page header, section card, status badge, JSON viewer, log stream, service map, …)
  src/components/ui/  Shared shadcn/ui primitives required by overtrue/ui and the shell (button, card, dialog, sidebar, table, …)
  src/components/arc/ Vendored Arc components (code block, filter toolbar, tree view) and theme tokens
  src/api/            Fetch client (token in memory only)
  src/features/       CRUD, inspectors, playground, agents, seeds, pipelines, architecture,
                      debug, observability, database, hub, overview
  src/lib/            schemaToFields and list query parsing
  src/i18n/           Five locale catalogs (en, zh-CN, hi, es, fr)
scripts/              check-size.ts bundle budget checker
tests/                Bun test suites
docs/                 Bilingual guides
```

## Adding a capability

1. Add the capability to `CAPABILITIES`, `StudioCapabilityConfig` and `CAPABILITY_DEFINITIONS` in `source/types.ts`.
2. Declare its dependencies and its `implemented` flag.
3. Add the configuration defaults and validation in `source/config.ts`.
4. Implement the service, the CQRS handler, the REST/GraphQL/MCP surfaces and the UI view.
5. Gate every route, command, MCP tool and UI view behind the capability.
6. Add an audit event, a health check and a stable error code when relevant.
7. Cover the happy path, each refusal and tenant isolation with tests.
8. Update both READMEs, `llms.txt`, `AGENTS.md`, the error catalogue and `CHANGELOG.md`.

## Branch and release flow

| Branch | Purpose | npm dist-tag | Version |
|---|---|---|---|
| `alpha` | Early prototypes | `alpha` | `x.y.z-alpha.N` |
| `beta` | Working and validation branch | `beta` | `x.y.z-beta.N` |
| `main` | Stable releases | `latest` | `x.y.z` |

Develop on `beta`, validate there, then merge to `main`. The publish workflow runs typechecks, both test suites and the UI build. It validates that the version matches the branch (`x.y.z-beta.N` on `beta`, `x.y.z` on `main`), stages the release on npm with provenance and verifies that the version is live. When npm requires a staged release, a maintainer approves it with 2FA in the Staged Packages tab, then re-runs the workflow to create the tag and GitHub release.

## Rules

- Never import a local `@raiton/*` path, use `workspace:*` or bypass the npm registry.
- Never commit `specs/`, `.specify/`, `dist/`, `node_modules/` or a secret.
- Never expose a token, a connection string or another tenant's data in a log, an event or an error.
- Keep English as the default documentation language and update the French translation in the same commit.
