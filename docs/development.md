# @raiton/studio — development guide

**English** | [Français](./development.fr.md)

## Prerequisites

- Bun ≥ 1.4
- Node.js 22 (npm publication and some tooling)
- A Raiton `6.20.1-beta.42` host application for integration testing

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
| `bun run lint` | Run Biome checks. |
| `bun run format` | Format with Biome. |
| `bun run prepack` | Build the UI before packing or publishing. |

## Stack

- **Server**: TypeScript strict, Bun, Raiton plugin and CLI primitives. Published as source, no build step.
- **UI**: React 19, Vite, Tailwind CSS v4. Built into `dist/ui`; the only packaging exception.
- **Server tests**: `bun test`.
- **UI tests**: Vitest, Testing Library, happy-dom.
- **Lint / format**: Biome.

Heavy UI libraries (TanStack Router/Query/Table/Form/Virtual, React Flow, uPlot, CodeMirror) are added with the feature that needs them, not before. This keeps the initial bundle and the dependency surface honest.

## Layout

```text
source/
  index.ts            Public barrel
  types.ts            Capabilities, configuration and health contracts
  errors.ts           Stable STUDIO_* catalogue
  config.ts           Defaults, validation, load/write
  contracts.ts        Contract metadata shared by REST/OpenAPI/MCP
  kernel.ts           StudioKernel, StudioRuntime and health
  plugin.ts           Idempotent Raiton plugin
  artifacts.ts        Artifacts exposed to the Raiton bridge
  cli/                CLI service and output
  commands/           `raiton studio ...` command definitions
  bin/                Standalone `raiton-studio` binary
ui/
  src/app.tsx         Shell
  src/i18n/           Five locale catalogs (en, zh-CN, hi, es, fr)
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
