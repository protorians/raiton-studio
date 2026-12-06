# @raiton/studio — catalogue d'erreurs

[English](./errors.md) | **Français**

Chaque échec public expose un code stable `STUDIO_*`, un statut HTTP et une ancre de documentation. Un code ne révèle jamais l'existence d'une ressource, d'un tenant ou d'un secret.

| Code | Statut | Signification |
|---|---|---|
| `STUDIO_CONFIG_INVALID` | 500 | La configuration Studio est invalide ou incomplète. |
| `STUDIO_CONTRACT_INCOMPATIBLE` | 500 | Le contrat du module est incompatible avec la version du runtime. |
| `STUDIO_CAPABILITY_UNKNOWN` | 500 | La capacité demandée n'existe pas. |
| `STUDIO_CAPABILITY_DEPENDENCY` | 500 | Une dépendance de capacité est désactivée ou manquante. |
| `STUDIO_CAPABILITY_NOT_IMPLEMENTED` | 501 | La capacité est déclarée mais non implémentée dans cette version. |
| `STUDIO_CAPABILITY_DISABLED` | 403 | La capacité est désactivée par la configuration. |
| `STUDIO_AUTH_REQUIRED` | 401 | Une authentification est requise. |
| `STUDIO_PERMISSION_DENIED` | 403 | L'acteur n'a pas le scope requis. |
| `STUDIO_TENANT_REQUIRED` | 403 | Un tenant est requis pour cette action. |
| `STUDIO_TENANT_FORBIDDEN` | 403 | L'accès à un autre tenant est refusé. |
| `STUDIO_ASSETS_MISSING` | 503 | Le dossier d'assets configuré ne contient pas d'UI buildée. Une installation normale utilise la SPA livrée dans `@raiton/studio/dist/ui` ; les mainteneurs la rebâtissent avec `bun run build:ui` avant publication. |
| `STUDIO_ASSETS_FORBIDDEN` | 403 | L'asset demandé sort de la racine des assets. |
| `STUDIO_NOT_FOUND` | 404 | La ressource n'existe pas. |
| `STUDIO_METHOD_NOT_ALLOWED` | 405 | La méthode HTTP n'est pas autorisée sur cette route. |
| `STUDIO_RATE_LIMITED` | 429 | La limite de débit ou le quota est dépassé. |
| `STUDIO_REPLAY_FAILED` | 500 | L'opération n'a pas pu être rejouée. |
| `STUDIO_PLAYGROUND_FAILED` | 500 | L'action du playground a échoué. |
| `STUDIO_DATABASE_FORBIDDEN` | 403 | L'opération de base de données est interdite. |
| `STUDIO_DATABASE_TIMEOUT` | 504 | La requête de base de données a expiré. |
| `STUDIO_SECRET_MISSING` | 500 | Un secret requis est absent de l'environnement. |
| `STUDIO_PORT_IN_USE` | 409 | Le port demandé est déjà utilisé. |
| `STUDIO_INTERNAL` | 500 | Une erreur interne inattendue est survenue. |

## Forme

```json
{
  "name": "StudioError",
  "code": "STUDIO_PERMISSION_DENIED",
  "status": 403,
  "message": "Permission refusée.",
  "details": {},
  "docsUrl": "https://github.com/protorians/raiton-studio/blob/main/docs/errors.md#studio_permission_denied"
}
```

## Règles

- Ne jamais brancher sur le message humain ; brancher sur le code.
- Ne jamais inclure un token, une chaîne de connexion, un secret ou l'identifiant d'un autre tenant dans `details`.
- Les refus sont fail-closed : une capacité inconnue, une dépendance manquante ou un adaptateur incomplet arrête l'action.
