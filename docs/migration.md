# Migration guide

**English** | [Français](./migration.fr.md)

## Contract compatibility

Studio exposes `CONTRACT_VERSION` (`1.0.0`). A major mismatch between the expected contract and the runtime contract is refused with `STUDIO_CONTRACT_INCOMPATIBLE`; the diagnostic names the migration guide. Version compatibility is checked at startup, in `kernel.health()` and in `doctor`.

## From 0.1.0-beta.1 / beta.2

- All capabilities are now implemented (`pipelines`, `debug-tools`, `observability`, `database`, `hub` included). They remain disabled by default except the core set; enable them explicitly in `capabilities`.
- Assets are served through `AssetsService`; the CLI preview server now mounts the full API under `{basePath}/api`. Existing `/api/health` preview continues to work.
- Register host integrations on `createStudioKernel(config, options)` using `auth`, `store`, `resourceRecords`, `inspectors`, `agents`, `debug`, `metrics`, `storage`, `database`, `manifest`, `pipelines`, `resources`, `seeds`.
- Register resources with `kernel.registerResource({resource, handlers?, sensitiveFields?})`. Default handlers use `${resource.id}.${action}` on the shared CQRS bus; REST, GraphQL, MCP, CLI and UI delegate to the same bus.
- Audit proofs now also feed the optional compliance hook when active.
- Existing error codes remain stable. New codes: `STUDIO_DISABLED`, `STUDIO_VALIDATION`, `STUDIO_CONFLICT`, `STUDIO_REPLAY_UNSAFE`, `STUDIO_DB_READ_ONLY`, `STUDIO_DB_WRITE_FORBIDDEN`, `STUDIO_DB_UNSAFE_QUERY`, `STUDIO_HUB_UNAVAILABLE`. `STUDIO_CAPABILITY_DISABLED` now returns 404 to match "a disabled capability mounts nothing".

## Upgrading a Studio configuration

1. Run `raiton studio doctor --json`.
2. Resolve every failing check (configuration, adapter completeness, migrations, providers, compatibility).
3. Review new capability flags; leave unused capabilities disabled.
4. For database writes, explicitly set `database.readOnly = false`, `database.allowWrite = true` and restrict `allowedWriteEnvironments`.
5. Re-run `bun run typecheck`, `bun test tests`, `bun run test:ui` and `bun run build:ui`.
