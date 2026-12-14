# Modèle de sécurité

[English](./security.md) | **Français**

## Authentification et scopes

- Bearer tokens via `Authorization: Bearer <token>`.
- L'UI conserve le jeton uniquement dans une variable de module ; jamais dans `localStorage`, `sessionStorage`, un cookie ou une URL.
- Adaptateur par défaut : `EnvAuthAdapter` lit `STUDIO_TOKEN` (aucun jeton configuré = refus fail-closed 401).
- L'application hôte injecte un `AuthAdapter` ou `TokenMapAuthAdapter` ; un principal porte `actorId`, `tenantId` optionnel et `scopes`.
- Scopes : `studio:read`, `studio:query`, `studio:inspect`, `studio:playground`, `studio:replay`, `studio:seed`, `studio:admin`, `studio:db:read`, `studio:db:write`. `studio:admin` accorde tous les scopes Studio.
- L'authentification loopback s'active explicitement avec `auth.mode = "loopback"` ou `STUDIO_AUTH_MODE=loopback` ; elle est réservée au développement, exige un `Host` loopback et est refusée en production par la validation de configuration. En mode loopback, l'UI se connecte automatiquement sans jeton bearer.

## Same-origin et en-têtes

- Aucun en-tête CORS ; `Cross-Origin-Resource-Policy: same-origin`, `Cross-Origin-Opener-Policy: same-origin`.
- CSP stricte : `default-src 'self'`, `script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- `basePath` configurable (`/studio`, `/admin`, `/internal/studio`) ; l'injection de `<base href>` garde assets, API et deep links relatifs.
- Le path traversal (`..`, variantes encodées, octets nuls, backslash) est refusé avant tout accès fichier.

## Tenants et masquage

- L'isolation des tenants est côté serveur. Une lecture/mise à jour/suppression d'un autre tenant renvoie le même `404 STUDIO_NOT_FOUND` qu'un identifiant inconnu et produit un audit de refus.
- Les clés sensibles (`password`, `token`, `secret`, `authorization`, `cookie`, `connectionString`, `apiKey`, …) et les valeurs ressemblant à des secrets sont masquées récursivement avant événements, audit, corps de debug, runs de playground et payloads d'inspecteurs.
- Les chaînes de connexion ne quittent jamais le serveur : l'introspection DB expose `connectionEnv` (le nom de la variable) et un dialecte uniquement.

## Capacités et fail-closed

- Une capacité désactivée ne monte aucune route HTTP, effet d'outil MCP, entrée de navigation UI ou effet de commande ; les requêtes renvoient `404 STUDIO_CAPABILITY_DISABLED`.
- Une configuration inconnue, une dépendance manquante, un adaptateur incomplet, une incompatibilité majeure de contrat ou un bypass loopback en production arrête le démarrage/diagnostic avec un code stable `STUDIO_*`.
- Les écritures sensibles (replay, seeds, écritures DB) exigent un scope dédié, une confirmation explicite le cas échéant et une preuve d'audit.
- Les preuves d'audit passent par le hook compliance optionnel lorsqu'il est actif.
