# Hub multi-projets

[English](./hub.md) | **Français**

La capacité optionnelle `hub` liste les instances Studio, vérifie leur santé et pointe vers elles. Elle ne proxifie jamais les données du projet et ne stocke jamais de credentials.

## Registre

`studio.projects.json` (version 1) liste les entrées :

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

- Seul `tokenEnv` (nom de variable d'environnement) référence un jeton ; toute clé de credential directe (`token`, `secret`, `password`, …), tout credential embarqué dans une URL, toute URL invalide, tout nom `tokenEnv` invalide et tout identifiant dupliqué sont refusés au chargement/sauvegarde.
- Les jetons sont résolus côté serveur depuis l'environnement et envoyés uniquement en `Authorization: Bearer <token>` ; ils n'apparaissent jamais dans les résumés, journaux ou réponses.

## Vérifications de santé

- Chaque instance expose `GET /api/hub/summary` (protégé) et `GET /api/hub/health` (public).
- Le hub interroge `/api/hub/summary` avec un timeout de 2 s, une concurrence bornée (5) et un cache de 15 s (forçable avec `force=true`).
- Un projet arrêté passe en `health: "down"` avec `STUDIO_HUB_UNAVAILABLE` ; les autres restent disponibles.
- Les deep links s'ouvrent dans un nouvel onglet sans iframe.

## Endpoints et CLI

| Surface | Commande |
|---|---|
| `GET /api/hub/summary` | Résumé d'une instance pour le hub |
| `GET /api/hub/health` | Santé publique |
| `GET /api/hub/projects` | Projets enregistrés et santé en cache |
| `raiton studio hub [--force] [--json]` | Même catalogue depuis la CLI |
