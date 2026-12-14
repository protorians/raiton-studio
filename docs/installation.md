# Installation and quick start

**English** | [Français](./installation.fr.md)

## 1. Install

```bash
bun add @raiton/studio
bun install
```

The SPA is shipped prebuilt in `dist/ui`; consumers do not build the UI.

## 2. Initialize

```bash
bunx raiton-studio init --base-path /studio --capabilities crud,inspectors,playground,seeds
```

This writes a versionable `raiton-studio.config.json` with safe defaults:

- `auth.mode = "bearer"` by default; `loopback` is available for local development only and refused in production;
- `database.readOnly = true`, `database.allowWrite = false`;
- deterministic in-memory adapter for tests and local diagnostics;
- a migration plan included in the JSON output.

## 3. Diagnose

```bash
bunx raiton-studio doctor --json
```

The diagnostic covers configuration, assets, capabilities, migrations, adapter completeness, required providers, quotas and contract compatibility. Exit codes: `0` healthy/degraded, `1` usage refusal, `2` configuration or runtime failure.

## 4. Serve

```bash
STUDIO_TOKEN="$(openssl rand -hex 24)" bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio
```

Open the UI, paste the bearer token in the authentication bar (it stays in memory, never in `localStorage`), and navigate to the enabled capabilities.

For local development, you can disable authentication explicitly with loopback mode (never in production):

```bash
STUDIO_AUTH_MODE=loopback bunx raiton-studio serve --port 5711
```

Or set `"auth": {"mode": "loopback"}` in `raiton-studio.config.json`. The UI then connects automatically without asking for a token; requests from non-loopback hosts are still rejected.

## 5. Host integration

Expose Studio through the Raiton Artifact Bridge: `source/artifacts.ts` exports `StudioPlugin`, `StudioKernel`, controllers' handlers, MCP tools, GraphQL resolvers and contracts. Register resources and adapters on the kernel:

```ts
const kernel = createStudioKernel(config, {
  auth: myAuthAdapter,
  database: myProjectDatabaseInspector,
  inspectors: myQueueInspector,
  pipelines: myRoutePipelines,
})

kernel.registerResource({
  resource: {
    id: "orders.order",
    module: "orders",
    name: "order",
    label: "Order",
    readOnly: false,
    actions: [
      {name: "list", kind: "list"},
      {name: "create", kind: "create", scope: "studio:admin"},
    ],
    permissions: ["studio:read"],
    schema: orderSchema,
  },
})
```

Custom CQRS handlers can be registered on `kernel.services.bus` with the names `${resource.id}.${action}`.

## Health check

`GET /studio/api/health` is public and returns status, capabilities, assets availability and checks. It is gated by `enabled`: when Studio is disabled, every route returns a `404 STUDIO_DISABLED`.
