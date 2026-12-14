# Security model

**English** | [Français](./security.fr.md)

## Authentication and scopes

- Bearer tokens via `Authorization: Bearer <token>`.
- The UI stores the token in a module-scoped variable only; never `localStorage`, `sessionStorage`, cookies or URLs.
- Default adapter: `EnvAuthAdapter` reads `STUDIO_TOKEN` (no token configured = fail closed with 401).
- Host applications inject an `AuthAdapter` or `TokenMapAuthAdapter`; principals carry `actorId`, optional `tenantId` and `scopes`.
- Scopes: `studio:read`, `studio:query`, `studio:inspect`, `studio:playground`, `studio:replay`, `studio:seed`, `studio:admin`, `studio:db:read`, `studio:db:write`. `studio:admin` grants all Studio scopes.
- Loopback authentication is enabled explicitly with `auth.mode = "loopback"` or `STUDIO_AUTH_MODE=loopback`; it is development-only, requires a loopback `Host`, and is rejected in production by configuration validation. In loopback mode the UI connects automatically without a bearer token.

## Same-origin and headers

- No CORS headers; `Cross-Origin-Resource-Policy: same-origin`, `Cross-Origin-Opener-Policy: same-origin`.
- Strict CSP: `default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- `basePath` configurable (`/studio`, `/admin`, `/internal/studio`); `<base href>` injection keeps assets, API and deep links relative.
- Path traversal (`..`, encoded variants, null bytes, backslashes) is refused before any file access.

## Tenants and redaction

- Tenant isolation is server-side. Foreign-tenant reads/updates/deletes return the same `404 STUDIO_NOT_FOUND` as an unknown id and produce a denial audit.
- Sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `connectionString`, `apiKey`, …) and secret-looking values are redacted recursively before events, audit payloads, debug bodies, playground runs and inspector payloads.
- Connection strings never leave the server: database introspection exposes `connectionEnv` (the variable name) and a dialect only.

## Capabilities and fail-closed

- A disabled capability mounts no HTTP route, MCP tool effect, UI navigation entry or command effect; requests return `404 STUDIO_CAPABILITY_DISABLED`.
- Unknown configuration, missing dependency, incomplete adapter, incompatible contract major or production loopback bypass stops startup/diagnostics with a stable `STUDIO_*` code.
- Sensitive writes (replay, seeds, database writes) require a dedicated scope, explicit confirmation where applicable and an audit proof.
- Audit proofs go through the optional compliance hook when active.
