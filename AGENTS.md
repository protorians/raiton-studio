# AGENTS.md — @raiton/studio

## Mission

Maintain the contract-driven back office and developer console for the Raiton framework: generated CRUD, data explorer, queue and event inspectors, playground, agent console and seeds. Studio is embedded in a Raiton application and delegates every action to the host module's CQRS handlers and guards. It never reimplements the host runtime.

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

## Layout

| Path | Purpose |
|---|---|
| `source/types.ts` | Capabilities, configuration, health and event contracts. |
| `source/config.ts` | Defaults, capability resolution, fail-closed validation, load/write. |
| `source/errors.ts` | Stable `STUDIO_*` catalogue and `StudioError`. |
| `source/kernel.ts` | `StudioKernel`, `StudioRuntime`, health and event sink. |
| `source/plugin.ts` | Idempotent Raiton plugin and `studioHealth`. |
| `source/contracts.ts` | Contract metadata shared by REST, OpenAPI and MCP. |
| `source/artifacts.ts` | Artifacts exposed to the Raiton bridge. |
| `source/cli/` + `source/commands/` + `source/bin/` | `raiton studio ...` CLI and standalone binary. |
| `ui/` | React + Vite + Tailwind SPA; built into `dist/ui`. |
| `tests/` | Bun tests: exports, configuration, errors, CLI, integration, contracts, security. |
| `docs/` | Bilingual error and development guides. |
| `specs/` | Local SpecKit programme; never versioned or published. |

## Commands

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test tests
bun run test:ui
bun run build:ui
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

## Testing

- Use in-memory adapters and deterministic clocks.
- Never assert on a real credential, a real database or a real LLM.
- Test the UI with Vitest + happy-dom; mock HTTP with fixtures that contain no secret.
- Run `bun run typecheck`, `bun run typecheck:ui`, `bun test tests`, `bun run test:ui` and `bun run build:ui` before declaring a change complete.
- Keep `dist/ui` out of Git; the publish workflow rebuilds it and verifies `dist/ui/index.html`.
