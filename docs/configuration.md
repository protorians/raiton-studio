# Configuration

**English** | [Français](./configuration.fr.md)

Studio is configured through `raiton-studio.config.json` (version 1), programmatically via `resolveStudioConfig()` or through `studio` in `raiton.config.ts`.

```json
{
  "version": 1,
  "studio": {
    "enabled": true,
    "basePath": "/studio",
    "auth": {"mode": "bearer"},
    "capabilities": {
      "crud": true,
      "dataExplorer": true,
      "inspectors": true,
      "playground": true,
      "agentConsole": false,
      "seeds": true,
      "pipelines": false,
      "debugTools": false,
      "observability": false,
      "database": false,
      "hub": false,
      "architecture": false
    },
    "observability": {"scrapeIntervalMs": 5000, "historyMinutes": 15},
    "database": {"source": "project-orm", "readOnly": true, "allowWrite": false, "maxRows": 1000, "timeoutMs": 5000},
    "debug": {"baseUrl": null},
    "architecture": {"rootDir": ".", "maxFiles": 4000},
    "ui": {"defaultLocale": "en", "locales": ["en", "zh-CN", "hi", "es", "fr"]},
    "assets": {"directory": "dist/ui"}
  }
}
```

## Environment variables

| Variable | Effect |
|---|---|
| `STUDIO_ENABLED` | Overrides `enabled` (`true`/`false`). |
| `STUDIO_BASE_PATH` | Overrides `basePath`. |
| `STUDIO_CAPABILITIES` | Comma-separated capability list; enables only the listed ids. |
| `STUDIO_AUTH_MODE` | Overrides `auth.mode` (`bearer` or `loopback`); `loopback` is refused in production. |
| `STUDIO_TOKEN` | Single bearer token for the built-in `EnvAuthAdapter` (never logged). |
| `STUDIO_SCOPES` | Optional comma-separated scopes for that token. |
| `STUDIO_ACTOR_ID`, `STUDIO_TENANT_ID` | Optional identity for the env token. |
| `STUDIO_PROJECT_NAME` | Label reported by `/api/hub/summary`. |

## Validation rules

- `basePath` starts with `/`, has no `//`, `.`/`..`, query, fragment or backslash.
- Unknown capabilities and disabled dependencies fail with `STUDIO_CAPABILITY_UNKNOWN` / `STUDIO_CAPABILITY_DEPENDENCY`.
- `auth.mode` is `bearer` or `loopback`; `loopback` is forbidden in production (whether configured directly or via `STUDIO_AUTH_MODE`). Explicit config takes precedence over the environment variable.
- `database.allowWrite = true` requires `database.readOnly = false`.
- `database.maxRows` is between 1 and 10 000; `database.timeoutMs` between 100 and 60 000.
- `ui.defaultLocale` must be listed in `ui.locales`; supported locales are `en`, `zh-CN`, `hi`, `es`, `fr`.
- `debug.baseUrl` is null or an absolute `http(s)` URL.
- `architecture.rootDir` is a relative directory inside the project (no `..`, absolute path or backslash); `architecture.maxFiles` is between 1 and 100 000.

## Architecture map

`architecture` enables the deterministic architecture mapper. See [architecture.md](./architecture.md) for the collection rules, outputs, CLI, HTTP API and Archify-compatible IR.

```json
{"studio": {"capabilities": {"architecture": true}, "architecture": {"rootDir": ".", "maxFiles": 4000}}}
```

## Capability dependencies

| Capability | Requires |
|---|---|
| `data-explorer` | `crud` |
| `inspectors` | `crud` |
| `playground` | `crud` |
| `agent-console` | `playground` |
| `seeds` | `crud` |
| `pipelines` | `crud` |
| `debug-tools` | `crud` |
| `observability` | `crud` |
| `database` | `crud` |
| `hub` | — |
| `architecture` | — |
