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
| `STUDIO_CAPABILITY_DISABLED` | 403 | The capability is disabled by configuration. |
| `STUDIO_AUTH_REQUIRED` | 401 | Authentication is required. |
| `STUDIO_PERMISSION_DENIED` | 403 | The actor lacks the required scope. |
| `STUDIO_TENANT_REQUIRED` | 403 | A tenant is required for this action. |
| `STUDIO_TENANT_FORBIDDEN` | 403 | Access to another tenant is refused. |
| `STUDIO_ASSETS_MISSING` | 503 | The configured assets directory has no built UI. A normal install uses the SPA shipped in `@raiton/studio/dist/ui`; maintainers rebuild it with `bun run build:ui` before publishing. |
| `STUDIO_ASSETS_FORBIDDEN` | 403 | The requested asset escapes the asset root. |
| `STUDIO_NOT_FOUND` | 404 | The resource does not exist. |
| `STUDIO_METHOD_NOT_ALLOWED` | 405 | The HTTP method is not allowed on this route. |
| `STUDIO_RATE_LIMITED` | 429 | The rate limit or quota is exceeded. |
| `STUDIO_REPLAY_FAILED` | 500 | The operation could not be replayed. |
| `STUDIO_PLAYGROUND_FAILED` | 500 | The playground action failed. |
| `STUDIO_DATABASE_FORBIDDEN` | 403 | The database operation is forbidden. |
| `STUDIO_DATABASE_TIMEOUT` | 504 | The database query timed out. |
| `STUDIO_SECRET_MISSING` | 500 | A required secret is missing from the environment. |
| `STUDIO_PORT_IN_USE` | 409 | The requested port is already in use. |
| `STUDIO_INTERNAL` | 500 | An unexpected internal error occurred. |

## Shape

```json
{
  "name": "StudioError",
  "code": "STUDIO_PERMISSION_DENIED",
  "status": 403,
  "message": "Permission denied.",
  "details": {},
  "docsUrl": "https://github.com/protorians/raiton-studio/blob/main/docs/errors.md#studio_permission_denied"
}
```

## Rules

- Never branch on the human message; branch on the code.
- Never include a token, a connection string, a secret or another tenant's identifier in `details`.
- Refusals are fail-closed: an unknown capability, a missing dependency or an incomplete adapter stops the action.
