# @raiton/studio — error catalogue

**English** | [Français](./errors.fr.md)

Every public failure exposes a stable `STUDIO_*` code, an HTTP status and a documentation anchor. Codes never reveal whether a resource, a tenant or a secret exists.

| Code | Status | Meaning |
|---|---|---|
| `STUDIO_CONFIG_INVALID` | 500 | The Studio configuration is invalid or incomplete. |
| `STUDIO_CONTRACT_INCOMPATIBLE` | 500 | The module contract is incompatible with the runtime version. |
| `STUDIO_CAPABILITY_UNKNOWN` | 500 | The requested capability does not exist. |
| `STUDIO_CAPABILITY_DEPENDENCY` | 500 | A capability dependency is disabled or missing. |
| `STUDIO_CAPABILITY_NOT_IMPLEMENTED` | 501 | The capability is declared but not implemented in this release. |
| `STUDIO_DISABLED` | 404 | Studio is disabled in this environment. |
| `STUDIO_CAPABILITY_DISABLED` | 404 | The capability is disabled by configuration; no route is mounted. |
| `STUDIO_AUTH_REQUIRED` | 401 | Authentication is required or the bearer token is invalid. |
| `STUDIO_PERMISSION_DENIED` | 403 | The actor lacks the required scope. |
| `STUDIO_TENANT_REQUIRED` | 403 | A tenant is required for this action. |
| `STUDIO_TENANT_FORBIDDEN` | 403 | Access to another tenant is refused. |
| `STUDIO_VALIDATION` | 422 | The request input is invalid. |
| `STUDIO_CONFLICT` | 409 | The operation conflicts with state or lacks explicit confirmation. |
| `STUDIO_ASSETS_MISSING` | 503 | The configured assets directory has no built UI. A normal install uses the SPA shipped in `@raiton/studio/dist/ui`; maintainers rebuild it with `bun run build:ui` before publishing. |
| `STUDIO_ASSETS_FORBIDDEN` | 403 | The requested asset escapes the asset root. |
| `STUDIO_NOT_FOUND` | 404 | The resource does not exist or is hidden. |
| `STUDIO_METHOD_NOT_ALLOWED` | 405 | The HTTP method is not allowed on this route. |
| `STUDIO_RATE_LIMITED` | 429 | The rate limit, budget or quota is exceeded. |
| `STUDIO_REPLAY_FAILED` | 500 | The operation could not be replayed. |
| `STUDIO_REPLAY_UNSAFE` | 409 | Replay requires explicit confirmation or `force`. |
| `STUDIO_PLAYGROUND_FAILED` | 500 | The playground action failed. |
| `STUDIO_DATABASE_FORBIDDEN` | 403 | The database operation is forbidden. |
| `STUDIO_DB_READ_ONLY` | 403 | The project database is read-only. |
| `STUDIO_DB_WRITE_FORBIDDEN` | 403 | The `studio:db:write` scope is required. |
| `STUDIO_DB_UNSAFE_QUERY` | 422 | Multi-statement SQL, forbidden keyword or unsafe write. |
| `STUDIO_DATABASE_TIMEOUT` | 504 | The database query timed out. |
| `STUDIO_HUB_UNAVAILABLE` | 502 | A hub project is unreachable. |
| `STUDIO_SECRET_MISSING` | 500 | A required secret is missing from the environment. |
| `STUDIO_PORT_IN_USE` | 409 | The requested port is already in use. |
| `STUDIO_INTERNAL` | 500 | An unexpected internal error occurred. |

## HTTP shape

```json
{
  "error": true,
  "code": "STUDIO_PERMISSION_DENIED",
  "status": 403,
  "message": "Permission denied.",
  "docsUrl": "https://github.com/protorians/raiton-studio/blob/main/docs/errors.md#studio_permission_denied",
  "details": {}
}
```

`StudioError.toJSON()` exposes `name`, `code`, `status`, `message`, `details` and `docsUrl`.

## Rules

- Never branch on the human message; branch on the code.
- Never include a token, a connection string, a secret or another tenant's identifier in `details`.
- Refusals are fail-closed: an unknown capability, a missing dependency or an incomplete adapter stops the action.
- Missing and foreign-tenant resources share the same refusal code and status.
