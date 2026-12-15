# AGENTS.md — @raiton/studio

## Mission

Maintain the contract-driven back office and developer console for the Raiton framework: generated CRUD, data explorer, queue and event inspectors, playground, agent console, seeds, pipelines, debug tools, in-memory observability, project database explorer, multi-project hub and deterministic architecture maps. Studio is embedded in a Raiton application and delegates every action to the host module's CQRS handlers and guards. It never reimplements the host runtime.

## Invariants

1. **Contracts are the source of truth.** Screens, REST routes, OpenAPI, MCP tools and CLI commands derive from module contracts. Never hand-write a second model.
2. **One handler per action.** REST, GraphQL, MCP, CLI and the UI delegate to the same CQRS handler and guards. No business rule in the browser.
3. **Capabilities gate everything.** A disabled capability mounts no route, table, command, MCP tool or UI view. Unknown capabilities and missing dependencies fail closed.
4. **Fail closed.** Invalid configuration, incomplete adapters, missing secrets and incompatible contracts throw a stable `STUDIO_*` error before serving traffic.
5. **No secret anywhere.** Tokens, connection strings and credentials never appear in logs, events, errors, audit contexts, prompts, fixtures or contract snapshots. The bearer token stays in memory in the browser.
6. **Same-origin only.** No CORS, no iframe (`frame-ancestors 'none'`), strict CSP, configurable `basePath`, no path traversal.
7. **Tenant isolation.** Resolve the tenant server-side. Never reveal whether a resource exists in another tenant; return the same refusal.
8. **ORM and provider agnostic.** The core imports no ORM, LLM provider or cloud SDK. Optional integrations live behind adapters and hooks.
9. **Auditable operations.** A sensitive action produces a typed event and an audit proof with actor, tenant, resource, decision and correlation id.
10. **Bilingual documentation.** English is the default (`README.md`, `docs/*.md`); the French translation (`README.fr.md`, `docs/*.fr.md`) ships in the same commit.
11. **Deterministic mapping, no AI.** Architecture maps derive only from scanned source artifacts, bridge bindings, dependency injection and manifests; no LLM, agent, network request or executed project code is involved.

## Layout

| Path | Purpose |
|---|---|
| `source/types.ts` | Capabilities, configuration, domain contracts and health. |
| `source/config.ts` | Defaults, capability resolution, fail-closed validation, load/write. |
| `source/errors.ts` | Stable `STUDIO_*` catalogue and `StudioError`. |
| `source/kernel.ts` | `StudioKernel`, `StudioRuntime`, services wiring, health and event sink. |
| `source/plugin.ts` | Idempotent Raiton plugin and `studioHealth`. |
| `source/contracts.ts` | Contract metadata shared by REST, OpenAPI and MCP. |
| `source/artifacts.ts` | Artifacts exposed to the Raiton bridge. |
| `source/ports/` | Store, debug, inspectors/agents, metrics/storage, database ports. |
| `source/adapters/memory/` | Deterministic in-memory adapters; `adapters/orm/` optional ORM metadata adapters. |
| `source/services/` | Auth, audit, redaction, security, assets, manifest, session, resources, saved views, CRUD, inspectors, playground, seeds, pipelines, architecture (deterministic scan + Archify-compatible IR + standalone HTML renderer), debug, observability, database, hub, hooks, diagnostics, openapi. |
| `source/cqrs/` | Shared CQRS bus. |
| `source/controllers/` | REST route definitions and per-family controllers. |
| `source/http/` | Helpers, error mapping and the fetch/HTTP server handler. |
| `source/mcp/` and `source/graphql/` | MCP tools + policy and optional GraphQL resolvers. |
| `source/cli/` + `source/commands/` + `source/bin/` | `raiton studio ...` CLI, JSON output and standalone binary. |
| `ui/` | React + Vite + Tailwind SPA built with overtrue/ui (ui.overtrue.xyz) admin components on Radix UI primitives and a sidebar shell; `ui/components.json` configures the `@overtrue` registry, vendored under `ui/src/components/overtrue/`; built into `dist/ui`. |
| `tests/` | Bun tests: unit, integration, contracts, security, performance, CLI. |
| `ui/src/**/*.test.tsx` | Vitest UI tests (do not place `*.test.tsx` under `ui/src/tests/`; Bun's `bun test tests` path filter would pick them up). |
| `docs/` | Bilingual guides (English default, `.fr.md` for French). |
| `specs/` | Local SpecKit programme; never versioned or published. |

## Commands

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test ./tests
bun run test:ui
bun run build:ui
bun run check:size
bun run lint
```

## Adding a capability

1. Read the relevant spec under `specs/` and add the capability to `source/types.ts`.
2. Add defaults and validation in `source/config.ts`; keep dependencies explicit.
3. Implement the service, the CQRS handler, the HTTP/MCP/GraphQL surfaces and the UI view.
4. Gate every surface behind the capability; a disabled capability must mount nothing.
5. Emit a typed event, write an audit entry and add a health check when relevant.
6. Add stable error codes and document them in both error catalogues.
7. Cover the happy path, each refusal, tenant isolation and the absence of secrets.
8. Update both READMEs, `llms.txt`, `CHANGELOG.md` and this file.

## Testing notes

- Use in-memory adapters and deterministic clocks (`createTestApp()` in `tests/helpers.ts`).
- Never assert on a real credential, a real database or a real LLM.
- Test the UI with Vitest + happy-dom; mock HTTP with fixtures that contain no secret.
- Run `bun run typecheck`, `bun run typecheck:ui`, `bun test ./tests`, `bun run test:ui`, `bun run build:ui` and `bun run check:size` before declaring a change complete.
- Keep `dist/ui` out of Git; the publish workflow rebuilds it and verifies `dist/ui/index.html`.
