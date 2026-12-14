# Project hub

**English** | [Français](./hub.fr.md)

The optional `hub` capability lists Studio instances, checks their health and deep-links to them. It never proxies project data and never stores credentials.

## Registry

`studio.projects.json` (version 1) lists entries:

```json
{
  "version": 1,
  "projects": [
    {
      "id": "commerce-dev",
      "name": "Commerce (dev)",
      "url": "http://localhost:5711/studio",
      "environment": "development",
      "tokenEnv": "STUDIO_COMMERCE_TOKEN",
      "tags": ["commerce"]
    }
  ]
}
```

- Only `tokenEnv` (an environment variable name) references a token; any direct credential key (`token`, `secret`, `password`, …), credentials embedded in a URL, invalid URLs, invalid `tokenEnv` names and duplicate ids are refused on load/save.
- Tokens are resolved server-side from environment variables and sent only as `Authorization: Bearer <token>`; they never appear in summaries, logs or responses.

## Health checks

- Each instance exposes `GET /api/hub/summary` (protected) and `GET /api/hub/health` (public).
- The hub checks `/api/hub/summary` with a 2 s timeout, bounded concurrency (5) and a 15 s cache (forceable with `force=true`).
- A down project becomes `health: "down"` with `STUDIO_HUB_UNAVAILABLE`; other projects stay available.
- Deep links open in a new tab without iframes.

## Endpoints and CLI

| Surface | Command |
|---|---|
| `GET /api/hub/summary` | Instance summary for the hub |
| `GET /api/hub/health` | Public health |
| `GET /api/hub/projects` | Registered projects and cached health |
| `raiton studio hub [--force] [--json]` | Same catalog from the CLI |
