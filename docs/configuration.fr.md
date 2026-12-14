# Configuration

[English](./configuration.md) | **Français**

Studio se configure via `raiton-studio.config.json` (version 1), par programme avec `resolveStudioConfig()` ou via `studio` dans `raiton.config.ts`.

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

## Variables d'environnement

| Variable | Effet |
|---|---|
| `STUDIO_ENABLED` | Remplace `enabled` (`true`/`false`). |
| `STUDIO_BASE_PATH` | Remplace `basePath`. |
| `STUDIO_CAPABILITIES` | Liste séparée par des virgules ; n'active que les identifiants listés. |
| `STUDIO_AUTH_MODE` | Remplace `auth.mode` (`bearer` ou `loopback`) ; `loopback` est refusé en production. |
| `STUDIO_TOKEN` | Jeton bearer unique pour `EnvAuthAdapter` (jamais journalisé). |
| `STUDIO_SCOPES` | Scopes séparés par des virgules pour ce jeton. |
| `STUDIO_ACTOR_ID`, `STUDIO_TENANT_ID` | Identité optionnelle du jeton d'environnement. |
| `STUDIO_PROJECT_NAME` | Libellé renvoyé par `/api/hub/summary`. |

## Règles de validation

- `basePath` commence par `/`, sans `//`, `.`/`..`, query, fragment ni backslash.
- Une capacité inconnue ou une dépendance désactivée échoue avec `STUDIO_CAPABILITY_UNKNOWN` / `STUDIO_CAPABILITY_DEPENDENCY`.
- `auth.mode` vaut `bearer` ou `loopback` ; `loopback` est interdit en production (configuré directement ou via `STUDIO_AUTH_MODE`). La configuration explicite prime sur la variable d'environnement.
- `database.allowWrite = true` exige `database.readOnly = false`.
- `database.maxRows` est entre 1 et 10 000 ; `database.timeoutMs` entre 100 et 60 000.
- `ui.defaultLocale` doit figurer dans `ui.locales` ; langues supportées : `en`, `zh-CN`, `hi`, `es`, `fr`.
- `debug.baseUrl` est null ou une URL absolue `http(s)`.
- `architecture.rootDir` est un dossier relatif à l’intérieur du projet (ni `..`, ni chemin absolu, ni backslash) ; `architecture.maxFiles` est compris entre 1 et 100 000.

## Cartographie d’architecture

`architecture` active la cartographie déterministe d’architecture. Voir [architecture.fr.md](./architecture.fr.md) pour les règles de collecte, les sorties, la CLI, l’API HTTP et l’IR compatible Archify.

```json
{"studio": {"capabilities": {"architecture": true}, "architecture": {"rootDir": ".", "maxFiles": 4000}}}
```

## Dépendances des capacités

| Capacité | Requiert |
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
