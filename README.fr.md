# @raiton/studio — Back-office & DX

[English](./README.md) | **Français**

> CRUD admin, data explorer, inspecteurs queues/events, playground et console d'agents.

**Famille** : Application Services & DX  
**Framework cible** : Raiton `6.20.1-beta.42`  
**Statut** : `0.1.0-beta.2` — initialisation du projet (kernel de configuration, CLI, shell UI et pipeline de publication). Les services de capacités sont livrés progressivement.

## Vue d'ensemble

`@raiton/studio` est la console de développement et le back-office généré depuis les contrats, OpenAPI, MCP et handlers CQRS. Il fournit le CRUD d'administration, l'explorateur de données, les inspecteurs de queues et d'événements, le playground, la console d'agents et les seeds. Il ne crée pas une seconde UI admin : les écrans restent pilotés par les contrats et les capacités des modules.

Le module est embarqué dans une application Raiton. Il se monte sous un chemin de base configurable et same-origin (`/studio` par défaut), s'authentifie avec des bearer tokens émis par `@raiton/auth`, et délègue chaque action au handler CQRS et aux gardes du module hôte. Un hub optionnel distinct peut lister plusieurs instances Studio et pointer vers elles ; il ne proxifie jamais les données ni les credentials des projets.

## Capacités

| Capacité | Description | Dépend de | Statut |
|---|---|---|---|
| `crud` | Écrans de liste, détail, création et édition générés depuis les contrats. | — | Socle |
| `data-explorer` | Exploration des ressources, filtres, relations et export contrôlé. | `crud` | Socle |
| `inspectors` | Inspection des queues, événements, outbox, jobs et erreurs. | `crud` | Socle |
| `playground` | Exécution de commandes, requêtes, routes et outils MCP avec contrats. | `crud` | Socle |
| `agent-console` | Lancement, inspection, replay et approbation d'agents. | `playground` | Socle |
| `seeds` | Jeux de données de démonstration, fixtures et réinitialisation contrôlée. | `crud` | Socle |
| `pipelines` | Graphes des contrats, routes, middleware, plugins et hooks. | `crud` | Prévu (spec 002) |
| `debug-tools` | Journal de requêtes, explain, replay, logs et diff de contrats. | `crud` | Prévu (spec 002) |
| `observability` | Vues performance et stockage en mémoire. | `crud` | Prévu (spec 003) |
| `database` | Inspection ORM du projet, client SQL, ERD et plan d'exécution. | `crud` | Prévu (spec 004) |
| `hub` | Catalogue multi-projets, santé et deep links. | — | Prévu (spec 005) |

Une capacité désactivée ne monte ni route, ni table, ni commande, ni outil MCP, ni vue UI. La validation de configuration est fail-closed : une capacité inconnue ou une dépendance manquante arrête le démarrage avec une erreur stable `STUDIO_*`.

## Artifact Bridge

Le Bolt se consomme via l'**Artifact Bridge** Raiton, chemin d'intégration par défaut. Son `package.json` déclare :

```json
"raiton": { "artifacts": "./source/artifacts.ts" }
```

Le bridge découvre et monte `StudioPlugin`, les contrats partagés, les événements et les types publics. Le code applicatif n'appelle pas `app.register(new StudioPlugin())` et ne monte aucune route à la main. Le plugin programmatique reste disponible via `@raiton/studio/plugin` pour les intégrations hors bridge.

## Surfaces

- **REST** : routes générées depuis les contrats schema-first.
- **GraphQL** : surface optionnelle déléguée aux mêmes handlers et gardes.
- **MCP** : `studio.resources`, `studio.query`, `studio.inspect`, `studio.playground`.
- **CLI** : `raiton studio init`, `doctor`, `capabilities`, `serve`.
- **UI** : SPA React livrée dans `dist/ui`, servie sous `studio.basePath` par le serveur de prévisualisation `raiton studio serve`.

## Dépendances

- **`@raiton/auth`** : authentification, scopes, tenants et masquage.
- **Tous les modules** : contrats, handlers, ressources et inspecteurs.
- **`@raiton/agents`** : console d'agents et approbations.
- **Raiton debug/MCP** : traces, replay, outils et manifeste.
- **`@raiton/compliance`** : audit, rétention et preuves.

Ces packages sont des peers npm optionnels. Le cœur n'importe jamais un ORM, un fournisseur LLM ou un coffre de credentials spécifique.

## Démarrage rapide

```bash
bun add @raiton/studio
bun install
```

Configurez Studio dans `raiton.config.ts` :

```ts
export default {
  studio: {
    enabled: true,
    basePath: "/studio",
    auth: {mode: "bearer"},
    capabilities: {
      crud: true,
      dataExplorer: true,
      inspectors: true,
      playground: true,
      agentConsole: false,
      seeds: true,
    },
    ui: {
      defaultLocale: "en",
      locales: ["en", "zh-CN", "hi", "es", "fr"],
    },
  },
}
```

Ou initialisez une configuration autonome et lancez le diagnostic :

```bash
bunx raiton-studio init --base-path /studio
bunx raiton-studio doctor --json
```

Prévisualisez l'UI embarquée :

```bash
bunx raiton-studio serve --port 5711
# http://127.0.0.1:5711/studio
```

Le serveur publie sa source TypeScript sans build. La SPA React est le seul artefact buildé : elle est produite dans `dist/ui`, incluse dans le paquet npm et servie par `raiton studio serve`. Les consommateurs n'ont pas à la builder : lorsque le `assets.directory` configuré ne contient pas de build, la valeur par défaut `dist/ui` résout vers la SPA livrée dans le paquet. `bun run build:ui` est une commande de maintaineur exécutée avant publication.

## API publique

```ts
import {
  StudioPlugin,
  StudioRuntime,
  createStudioKernel,
  resolveStudioConfig,
  studioHealth,
} from "@raiton/studio"

const config = resolveStudioConfig({
  basePath: "/admin/studio",
  capabilities: {crud: true, inspectors: true, database: false},
})

const kernel = createStudioKernel(config)
StudioRuntime.use(kernel)
await kernel.health()
```

## CLI

```bash
raiton studio init [--base-path /studio] [--capabilities crud,inspectors] [--dry-run] [--force]
raiton studio doctor [--json]
raiton studio capabilities [--json]
raiton studio serve [--port 5711] [--host 127.0.0.1] [--json]
```

Chaque commande produit un payload JSON stable, des codes de sortie documentés et aucune donnée secrète. Les opérations destructrices exigeront une confirmation dès leur implémentation.

## Arborescence du dépôt

```text
source/        Source serveur (plugin, config, kernel, services, CLI)
ui/            Source SPA React + Vite + Tailwind
tests/         Tests Bun (unit, intégration, contrats, sécurité)
docs/          Guides bilingues (anglais par défaut, .fr.md pour le français)
examples/      Exemples d'intégration
dist/ui/       Assets UI buildés (générés, jamais commités)
specs/         Programme SpecKit local (jamais versionné)
```

## Documentation

| Guide | Anglais | Français |
|---|---|---|
| Erreurs | [docs/errors.md](./docs/errors.md) | [docs/errors.fr.md](./docs/errors.fr.md) |
| Développement | [docs/development.md](./docs/development.md) | [docs/development.fr.md](./docs/development.fr.md) |

## Tests

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test tests
bun run test:ui
bun run build:ui
```

## Déploiement

- **Une instance Studio par application Raiton et par environnement.** Une seule instance peut servir plusieurs tenants : le tenant est résolu côté serveur.
- **Same-origin uniquement.** Pas de CORS, pas d'iframe (`frame-ancestors 'none'`), `basePath` configurable, CSP stricte.
- **Bearer tokens en mémoire.** Le jeton d'accès n'est jamais écrit dans `localStorage` ; le refresh passe par `@raiton/auth`.
- **Désactivé par défaut en production.** Activez Studio explicitement et protégez-le par des scopes.
- **Hub optionnel.** Liste les instances, vérifie la santé et deep-linke ; il stocke des *références* de tokens (`tokenEnv`), jamais les tokens.

## Principes

- Les contrats sont la source de vérité : un handler par action, partagé par REST, GraphQL, MCP, CLI et UI.
- Une capacité désactivée ne monte rien et ne coûte rien à l'exécution.
- Fail-closed sur une configuration inconnue, une dépendance manquante ou un adaptateur incomplet.
- Aucun secret dans un log, un événement, une erreur, un contexte d'audit ou un snapshot de contrat.
- Le cœur reste ORM-agnostique et fournisseur-agnostique ; les intégrations optionnelles vivent derrière des adaptateurs et des hooks.
- L'anglais est la langue de documentation par défaut ; chaque document est livré avec sa traduction française.

## Licence

MIT © [Protorians](https://github.com/protorians)
