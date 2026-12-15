# Changelog

All notable changes to `@raiton/studio` are documented here.

## 0.5.0 — 2026-12-15

### Added

- Brand identity: the Protorians "Retro" mark recoloured with the Studio orange palette (`BrandLogo`), a favicon and a boot splash (static `#boot-splash` in `index.html` followed by the animated `SplashScreen` with reduced-motion support) while the SPA bundle loads.
- Responsive right-hand `DetailSheet` for list and table details: agent run traces, resource records with an inline edit form, database rows, debug root cause, inspector jobs and events, observability routes, pipeline nodes/timeline and architecture nodes.
- Architecture views group node columns by artifact kind (routes, controllers, sockets, MCP, middleware, guards, hooks, handlers, services, plugins, agents, …) in order instead of by layer, in both the SPA and the standalone HTML export. Search matches every node field and metadata with exact case, and the new **Show connected** toggle expands the result to all connected nodes.
- Flow canvases align connected blocks on the same row across artifact columns with an iterative row-assignment sweep.
- New UI labels (`architecture.showConnected`, `database.rowDetail`, `observability.routeDetail`) across the five locale catalogs.

### Changed

- Resource detail and edit panels are consolidated into the detail sheet; the pipelines graph canvas is taller (`85vh`) and its route timeline opens in a sheet; selecting an architecture file no longer auto-selects its first entity.

## 0.4.0 — 2026-12-15

### Added

- Saved data-explorer views: tenant-scoped, owner/shared visibility, validation, audit and lifecycle events, exposed through `/api/saved-views` (`GET`, `POST`, `GET/:id`, `PATCH/:id`, `DELETE/:id`).
- Manifest/contract diff for pipelines: `GET /api/pipelines/diff`, `POST /api/pipelines/snapshot` and MCP `studio.pipeline` `view: "diff"` compare route schemas, plugins, resources, hooks and queues against the last baseline.
- `GET /api/debug/logs` returns redacted log lines alongside the existing SSE stream.
- Diagnostics API and UI: `GET /api/diagnostics` exposes the same report as `raiton studio doctor` (checks, adapter version, capabilities, pending migrations, contract compatibility and remediation); the sidebar gains a Diagnostics view with status, compatibility and migration panels. `StudioKernel.diagnostics()` shares the implementation with the CLI.
- Resource tables virtualize large datasets: only a bounded window of rows is rendered (over 200 rows) with keyboard-safe select/delete actions and scroll-driven window updates, covered by a 10,000-row UI test.
- UI data explorer gains URL-persisted filters/sort/pagination, saved views, controlled export and delete confirmation; pipelines gains an interactive graph, route timeline, ecosystem summary and manifest diff; observability gains metric cards, sparklines, range selector, route filtering and storage panels; debug gains filters, explain details, safe replay confirmation and logs; database gains schema tree, relations/ERD, pagination/filtering, explain/export and query results; hub and agents views expose health, versions, capabilities and execution traces.
- Graph canvases in Architecture and Pipelines can open as a full-page overlay or in native browser fullscreen, with toolbar toggles, `Escape` exit, body scroll lock and synchronized `fullscreenchange` state.
- Pipelines and architecture views now share a dark node-map canvas with a policy/project hub, grouped node cards, curved edges, map/list toggle, pill filters, zoom controls and a details drawer. Pipeline graph nodes expose route contracts, step durations/sources, controller ownership, trigger edges and manifest hooks/queues/events/modules/resources; architecture scanning detects entities, commands/queries, guards and middleware files, richer class/method/route metadata, security decorators, scheduled jobs and external package imports. Scanned artifact classes expose detailed members through `methodDetails` (visibility, static/async/abstract/override/accessor modifiers, decorators, parameters with type/optional/rest/default/parameter decorators, return type and line) rendered in the Architecture details drawer.
- UI reworked with overtrue/ui admin components (ui.overtrue.xyz) on Radix UI primitives while keeping the dark orange palette: `PageHeader`, `SectionCard`, `MetricGroup`, `StatCard`, `StatusBadge`, `EmptyState`, `FilterTabs`, `SearchField`, `JsonViewer`, `LogStream`, `RunSteps`, `Sparkline` and `ResourceProgress` replace the previous shadcn-style wrappers across every view; flat surfaces without glow, a collapsible sidebar shell with grouped navigation, reorganized card-based page layouts, and preserved graph zones (architecture/pipelines node map, ERD, observability sparklines).
- SPA deep links are relative to the configured `basePath` (`/studio/resources`, `/studio/debug`, `/studio/diagnostics`, …) and disabled-capability deep links fall back to the overview.

### Changed

- UI uses overtrue/ui `JsonViewer` for resource details, inspector payloads/events, debug expected/received payloads, agent tools/approvals/output, playground output and graph metadata, plus Arc (`uiarc.dev`) `CodeBlock` for SQL execution plans, `FilterToolbar` for active filter/search chips across resources, inspectors, debug, observability, pipelines, database and architecture and `TreeView` for the scanned files/folders tree in a new Architecture **Files** view. Arc tokens are mapped onto the Studio dark palette.
- Architecture and Pipelines graph node cards adopt the vendored overtrue/ui `ServiceMap` card anatomy: icon tile, label and status dot in the card head, dot-separated metadata line, pulsing degraded/down indicators and primary or status rings on selection; the map list cards and project hub use the same surface. Graph edges carry animated flow dashes that travel from source to target in both map and isometric modes, including root-to-layer edges, with reduced-motion support.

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
