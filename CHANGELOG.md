# Changelog

All notable changes to `@raiton/studio` are documented here.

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
