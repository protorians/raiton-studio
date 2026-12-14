# Installation et démarrage rapide

[English](./installation.md) | **Français**

## 1. Installer

```bash
bun add @raiton/studio
bun install
```

La SPA est livrée prébuildée dans `dist/ui` ; le consommateur ne construit pas l'UI.

## 2. Initialiser

```bash
bunx raiton-studio init --base-path /studio --capabilities crud,inspectors,playground,seeds
```

Cette commande écrit un `raiton-studio.config.json` versionnable avec des valeurs sûres :

- `auth.mode = "bearer"` par défaut ; `loopback` est réservé au développement local et interdit en production ;
- `database.readOnly = true`, `database.allowWrite = false` ;
- adaptateur mémoire déterministe pour les tests et le diagnostic local ;
- plan de migration inclus dans la sortie JSON.

## 3. Diagnostiquer

```bash
bunx raiton-studio doctor --json
```

Le diagnostic couvre la configuration, les assets, les capacités, les migrations, la complétude de l'adaptateur, les fournisseurs requis, les quotas et la compatibilité de contrat. Codes de sortie : `0` sain/dégradé, `1` refus d'usage, `2` échec de configuration ou d'exécution.

## 4. Servir

```bash
STUDIO_TOKEN="$(openssl rand -hex 24)" bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio
```

Ouvrez l'UI, collez le bearer token dans la barre d'authentification (il reste en mémoire, jamais dans `localStorage`), puis naviguez vers les capacités activées.

En développement local, vous pouvez désactiver explicitement l'authentification avec le mode loopback (jamais en production) :

```bash
STUDIO_AUTH_MODE=loopback bunx raiton-studio serve --port 5711
```

Ou définissez `"auth": {"mode": "loopback"}` dans `raiton-studio.config.json`. L'UI se connecte alors automatiquement sans demander de jeton ; les requêtes provenant d'hôtes non loopback restent refusées.

## 5. Intégration hôte

Exposez Studio via l'Artifact Bridge Raiton : `source/artifacts.ts` exporte `StudioPlugin`, `StudioKernel`, les réponses des contrôleurs, les outils MCP, les resolvers GraphQL et les contrats. Enregistrez les ressources et adaptateurs sur le kernel :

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

Les handlers CQRS personnalisés peuvent être enregistrés sur `kernel.services.bus` avec les noms `${resource.id}.${action}`.

## Health-check

`GET /studio/api/health` est public et renvoie le statut, les capacités, la disponibilité des assets et les contrôles. Il est conditionné à `enabled` : lorsque Studio est désactivé, toutes les routes renvoient `404 STUDIO_DISABLED`.
