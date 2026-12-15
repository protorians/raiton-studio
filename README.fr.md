# @raiton/studio — Back-office & DX

[English](./README.md) | **Français**

> CRUD admin piloté par les contrats, explorateur de données, inspecteurs queues/événements, playground, console d’agents, seeds, pipelines, outils de debug, observabilité en mémoire, explorateur de base de données du projet, hub multi-projets et cartographie d’architecture déterministe.

**Famille** : Application Services & DX  
**Framework cible** : Raiton `6.22.0-beta.48`  
**Statut** : `0.5.0` — les douze capacités sont implémentées (services serveur, surfaces REST/GraphQL/MCP/CLI, SPA React, documentation bilingue).

## Vue d'ensemble

`@raiton/studio` est la console de développement et le back-office générés depuis les contrats, OpenAPI, MCP et handlers CQRS. Il se monte sous un chemin de base configurable et same-origin (`/studio` par défaut), s'authentifie avec des bearer tokens et délègue chaque action au bus CQRS et aux gardes partagés. Une capacité désactivée ne monte aucune route, aucun effet d'outil MCP, aucune entrée de navigation UI ni effet de commande.

## Capacités

| Capacité | Description | Dépend de | Statut |
|---|---|---|---|
| `crud` | Écrans liste, détail, création, modification et suppression générés depuis les schémas de contrat. | — | Implémenté |
| `data-explorer` | Filtres, pagination/tri serveur, vues sauvegardées et export contrôlé. | `crud` | Implémenté |
| `inspectors` | Queues, jobs, événements, outbox, DLQ et rejeu audité. | `crud` | Implémenté |
| `playground` | Exécution bornée commande/requête/route/MCP avec budgets et historique. | `crud` | Implémenté |
| `agent-console` | Liste des runs, détail, rejeu et approbations. | `playground` | Implémenté |
| `seeds` | Packs de seeds versionnés avec garde d'environnement et confirmation. | `crud` | Implémenté |
| `pipelines` | Graphes contrats/routes/middleware/plugins, timelines, écosystème, diff de manifeste. | `crud` | Implémenté |
| `debug-tools` | Journal de requêtes, explain, rejeu confirmé, logs SSE masqués, diff de contrats. | `crud` | Implémenté |
| `observability` | Snapshots performance/stockage en mémoire, parser Prometheus, ring buffer, SSE. | `crud` | Implémenté |
| `database` | Introspection de l'ORM du projet, lignes, garde SQL, écritures gardées et auditées, plan, export. | `crud` | Implémenté |
| `hub` | Registre multi-projets, health checks avec timeout/cache, deep links, sans proxy. | — | Implémenté |
| `architecture` | Cartographie déterministe de l’architecture/fonctionnalités depuis les artefacts, liaisons et injection : graphe JSON, IR compatible Archify et HTML interactif autonome/CLI, sans IA. | — | Implémenté |

## Artifact Bridge

`package.json` déclare `"raiton": { "artifacts": "./source/artifacts.ts" }`. Le bridge découvre et monte `StudioPlugin`, le kernel, les contrôleurs, les outils MCP, les resolvers GraphQL, les contrats, événements et types publics. Le code applicatif ne monte aucune route à la main. Le plugin programmatique reste disponible via `@raiton/studio/plugin`.

## Surfaces

- **REST** : `{basePath}/api/...` — session, diagnostics, manifeste, CRUD ressources, vues sauvegardées, playground, inspecteurs, agents, pipelines, architecture, debug, observabilité, base de données, seeds, hub, pont MCP, GraphQL optionnel.
- **GraphQL** : resolvers optionnels déléguant aux mêmes handlers CQRS et gardes.
- **MCP** : `studio.resources`, `studio.query`, `studio.inspect`, `studio.playground`, `studio.pipeline`, `studio.architecture`, `studio.observe`, `studio.database`, `studio.replay` avec scopes, audit et limitation de débit.
- **CLI** : `raiton studio init | doctor | capabilities | serve | seed | hub | map`, sortie lisible et JSON, codes de sortie stables.
- **UI** : SPA React + Vite avec les composants d’administration overtrue/ui (ui.overtrue.xyz) sur primitives Radix UI, composants de données Arc (uiarc.dev) et disposition à barre latérale, livrée dans `dist/ui`, servie sous `studio.basePath` avec des liens profonds relatifs à la route de base, cinq langues (`en`, `zh-CN`, `hi`, `es`, `fr`), bearer token conservé uniquement en mémoire. Les composants overtrue/ui `PageHeader`, `SectionCard`, `MetricGroup`, `StatCard`, `StatusBadge`, `EmptyState`, `FilterTabs`, `SearchField`, `JsonViewer`, `LogStream`, `RunSteps`, `Sparkline`, `ResourceProgress` et `ServiceMap` portent les en-têtes, panneaux, métriques, statuts, états vides, filtres, inspection des charges utiles, journaux, traces d’agents et jauges de stockage ; l’anatomie de carte `ServiceMap` (tuile d’icône, pastille de statut pulsante, ligne de métadonnées avec séparateurs, anneaux de sélection et dégradé/indisponible) illustre les cartes de nœuds des graphes Architecture et Pipelines ; Arc `CodeBlock` affiche les plans SQL ; Arc `FilterToolbar` porte les pastilles de filtres actifs dans les vues ; Arc `TreeView` affiche l’arborescence des fichiers et dossiers analysés dans Architecture. Les filtres/tri/pagination/vues sauvegardées de l’explorateur de données persistent dans l’URL et les tables de ressources virtualisent les grands ensembles de résultats ; pipelines et architecture affichent une carte nodale en couches avec bascule carte/liste/fichiers, flux animés de la source vers la cible, zoom, modes pleine page et plein écran du graphe, barre de filtres et panneau de détails, aux côtés de la timeline, de l’écosystème et du diff de manifeste ; observabilité, debug, base de données, hub, traces d’agents et diagnostics (contrôles, migrations, compatibilité et remédiation) disposent de panneaux dédiés. La coque affiche la marque Protorians « Retro » recolorée, le favicon et un écran de démarrage pendant le chargement du bundle ; `DetailSheet` présente les détails de fiches, traces, jobs/événements, routes, nœuds et chronologies dans un panneau latéral droit responsive. Les colonnes de la cartographie d’architecture sont regroupées par type d’artefact, la recherche couvre tous les champs et métadonnées avec la casse exacte et la case **Afficher les blocs connectés** révèle les nœuds connectés.

## Démarrage rapide

```bash
bun add @raiton/studio
bun install
bunx raiton-studio init --base-path /studio --capabilities crud,inspectors,playground,seeds
bunx raiton-studio doctor --json
STUDIO_TOKEN="$(openssl rand -hex 24)" bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio

# Développement local uniquement : désactiver l'authentification via la config ou l'environnement
STUDIO_AUTH_MODE=loopback bunx raiton-studio serve --port 5711
```

Voir [docs/installation.fr.md](./docs/installation.fr.md) pour l'intégration hôte et le câblage des adaptateurs du kernel.

## API publique

```ts
import {
  StudioPlugin,
  StudioRuntime,
  createStudioKernel,
  createStudioFetchHandler,
  resolveStudioConfig,
  studioHealth,
} from "@raiton/studio"

const config = resolveStudioConfig({
  basePath: "/admin/studio",
  capabilities: {crud: true, inspectors: true, database: false},
})

const kernel = createStudioKernel(config, {
  auth: myAuthAdapter,
  database: myProjectDatabaseInspector,
  inspectors: myQueueInspector,
})
StudioRuntime.use(kernel)
await kernel.health()
```

## Points forts sécurité

- Bearer tokens uniquement ; aucun jeton dans `localStorage`, cookie, URL ou journal.
- CSP stricte, `frame-ancestors 'none'`, aucun CORS, `basePath` configurable, protection path traversal.
- Tenant résolu côté serveur ; ressource étrangère et ressource inexistante partagent le même `404 STUDIO_NOT_FOUND`.
- Preuve d'audit pour chaque action d'administration ; le hook compliance reçoit la preuve ; masquage sur audit, événements, debug, playground et payloads d'inspecteurs.
- Base de données en lecture seule par défaut ; les écritures exigent `studio:db:write`, confirmation et environnement autorisé ; les chaînes de connexion ne quittent jamais le serveur.

## Documentation

| Guide | English | Français |
|---|---|---|
| Installation | [docs/installation.md](./docs/installation.md) | [docs/installation.fr.md](./docs/installation.fr.md) |
| Configuration | [docs/configuration.md](./docs/configuration.md) | [docs/configuration.fr.md](./docs/configuration.fr.md) |
| Sécurité | [docs/security.md](./docs/security.md) | [docs/security.fr.md](./docs/security.fr.md) |
| Base de données | [docs/database.md](./docs/database.md) | [docs/database.fr.md](./docs/database.fr.md) |
| Observabilité | [docs/observability.md](./docs/observability.md) | [docs/observability.fr.md](./docs/observability.fr.md) |
| Hub | [docs/hub.md](./docs/hub.md) | [docs/hub.fr.md](./docs/hub.fr.md) |
| Cartographie d’architecture | [docs/architecture.md](./docs/architecture.md) | [docs/architecture.fr.md](./docs/architecture.fr.md) |
| Migration | [docs/migration.md](./docs/migration.md) | [docs/migration.fr.md](./docs/migration.fr.md) |
| Erreurs | [docs/errors.md](./docs/errors.md) | [docs/errors.fr.md](./docs/errors.fr.md) |
| Développement | [docs/development.md](./docs/development.md) | [docs/development.fr.md](./docs/development.fr.md) |

## Tests

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test ./tests
bun run test:ui
bun run build:ui
bun run check:size
```

## Déploiement

- Une instance Studio par application Raiton et par environnement ; les tenants partagent une instance et sont résolus côté serveur.
- Désactivé par défaut en production ; activez explicitement et protégez par scopes.
- Le hub optionnel liste les instances, vérifie la santé et pointe vers elles ; il ne stocke que des références `tokenEnv` et ne proxifie jamais les données.
- La SPA est livrée prébuildée dans `dist/ui` ; les mainteneurs la reconstruisent avec `bun run build:ui` avant publication.

## Licence

MIT © [Protorians](https://github.com/protorians)
