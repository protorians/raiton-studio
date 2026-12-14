# Changelog

All notable changes to `@raiton/studio` are documented here.

## 0.3.0 — 2026-12-14

### Added

- `STUDIO_AUTH_MODE` environment override (`bearer` or `loopback`) for `studio.auth.mode`; explicit config takes precedence and `loopback` remains refused in production.
- Health reports expose the resolved `auth.mode`; the UI connects automatically without a token in loopback mode.

### Fixed

- `.env.example` now documents `STUDIO_TOKEN` (the variable read by `EnvAuthAdapter`) instead of the non-existent `STUDIO_BEARER_TOKEN`.

## 0.2.0 — 2026-12-14

First stable release for `main`, promoting the `0.1.0-beta.3` feature line to a stable SemVer version (`0.1.0` already owns its slot on npm).

### Added

- `architecture` capability: deterministic architecture/feature map from source artifacts, artifact-bridge bindings, dependency injection, live Raiton manifest and Studio manifest. Produces a typed `ArchitectureGraph`, an Archify-compatible `architecture` JSON IR and a self-contained interactive HTML page (search, layer filter, node details, upstream/downstream reach, legend, light/dark theme, zoom, SVG export) with no AI or network dependency. Exposed through `GET /api/architecture/{map,diagram,summary,export}`, MCP `studio.architecture`, GraphQL `architecture`, CLI `raiton studio map`, a Studio UI view and `architecture.rootDir` / `architecture.maxFiles` configuration.
- Full server implementation of all twelve capabilities: CRUD through the shared CQRS bus, data explorer, inspectors with audited replay, playground, agent console, seed packs, pipelines/ecosystem/contract diff, visual debug journal/explain/replay, in-memory observability with Prometheus parsing, project database explorer with SQL guard/masking/writes, and multi-project hub.
- Bearer auth service (env/token-map/loopback dev adapters), scopes, tenant isolation, audit service with compliance hook evidence, centralized redaction and strict security headers.
- Complete REST API under `{basePath}/api` with capability gating, public health routes, SSE streams, MCP bridge routes and optional GraphQL resolvers.
- MCP tools with scopes, audit, rate limiting and capability gating (`studio.resources`, `studio.query`, `studio.inspect`, `studio.playground`, `studio.pipeline`, `studio.architecture`, `studio.observe`, `studio.database`, `studio.replay`).
- CLI commands `seed`, `hub` and `map`, JSON output helper, diagnostics with adapter/migration/provider/quota/compatibility checks.
- Deterministic memory adapters for store, resources, inspectors, agents, debug, metrics and database; optional ORM adapter metadata bridges (Prisma, Drizzle, TypeORM, Kysely, Sequelize, SQL fallback).
- Functional React SPA shell: authentication with in-memory token, capability-driven navigation, overview, resources CRUD, inspectors, playground, agents, seeds, pipelines, debug, observability, database and hub views with five complete locale catalogs.
- Bilingual documentation: installation, configuration, security, database, observability, hub, migration; updated error catalogues, READMEs, `llms.txt` and `AGENTS.md`.
- Extensive test suites (unit, integration, contracts with snapshots, security, performance, CLI) and `bun run check:size`.

### Changed

- `STUDIO_CAPABILITY_DISABLED` now returns HTTP 404 to match "a disabled capability mounts nothing".
- All capabilities are marked implemented; defaults remain conservative (extended capabilities off by default).
- `package.json` `test` script uses `bun test ./tests`.

## 0.1.0-beta.2 — 2026-12-06

### Fixed

- `resolveAssetsDirectory()` now falls back to the SPA shipped in the package's own `dist/ui` when the configured default `dist/ui` does not exist in the working directory. Consumers no longer have to build the UI or duplicate its path in `raiton-studio.config.json`; `raiton studio doctor` and `raiton studio serve` work after a plain install.
- The `503` missing-assets page names the resolved directory and clarifies that `bun run build:ui` is a maintainer command run before publishing, not a consumer prerequisite.

## 0.1.0-beta.1 — 2026-12-06

### Added

- Initialization of the `@raiton/studio` package and the `protorians/raiton-studio` repository.
- Capability model for `crud`, `data-explorer`, `inspectors`, `playground`, `agent-console`, `seeds` and planned extensions (`pipelines`, `debug-tools`, `observability`, `database`, `hub`).
- Fail-closed configuration resolution with environment overrides, base path validation, locale validation and capability dependency checks.
- `StudioKernel`, `StudioRuntime`, health checks and a typed event sink.
- Idempotent Raiton plugin and artifacts.
- Stable `STUDIO_*` error catalogue and bilingual error guide.
- `raiton studio` CLI: `init`, `doctor`, `capabilities`, `serve`, with JSON output and stable exit codes.
- React + Vite + Tailwind UI shell with five locale catalogs (`en`, `zh-CN`, `hi`, `es`, `fr`) and a health panel.
- Bun tests (exports, errors, configuration, CLI) and Vitest UI tests.
- npm publish workflow for `main`, `beta` and `alpha`, with UI build verification, provenance, tag and GitHub release creation.
- Bilingual README, development guide, `AGENTS.md` and `llms.txt`.

### Fixed

- The publish workflow now validates that `beta` and `alpha` only ship `x.y.z-beta.N` / `x.y.z-alpha.N` prereleases and that `main` only ships stable versions, instead of inventing a `-beta.<run>` tag.
- Staged npm releases are detected and reported. The tag and GitHub release are only created once the version is actually installable; a warning points to the 2FA approval step in the npm Staged Packages tab.
