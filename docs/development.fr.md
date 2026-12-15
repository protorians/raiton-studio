# @raiton/studio — guide de développement

[English](./development.md) | **Français**

## Prérequis

- Bun ≥ 1.4
- Node.js 22 (publication npm et certains outils)
- Une application Raiton `6.22.0-beta.48` pour tester l'intégration

## Installation

```bash
bun install
bun run typecheck
bun run typecheck:ui
bun test tests
bun run test:ui
```

## Scripts

| Script | Rôle |
|---|---|
| `bun run typecheck` | Typecheck la source serveur et les tests Bun. |
| `bun run typecheck:ui` | Typecheck la SPA React. |
| `bun test tests` | Exécute la suite de tests serveur. |
| `bun run test:ui` | Exécute la suite de tests UI (Vitest + happy-dom). |
| `bun run build:ui` | Build la SPA dans `dist/ui` (requis avant publication, pas pour les consommateurs). |
| `bun run check:size` | Vérifie que l'UI buildée respecte le budget gzip. |
| `bun run lint` | Lance les contrôles Biome. |
| `bun run format` | Formate avec Biome. |
| `bun run prepack` | Build l'UI avant le pack ou la publication. |

## Stack

- **Serveur** : TypeScript strict, Bun, primitives plugin et CLI de Raiton. Publié en source, sans étape de build.
- **UI** : React 19, Vite, Tailwind CSS v4, composants d’administration overtrue/ui (ui.overtrue.xyz) sur primitives shadcn/ui et Radix UI, composants de données Arc (uiarc.dev) (`motion`), icônes Lucide et Tabler. Le registre `@overtrue` est configuré dans `ui/components.json` ; les composants sont embarqués sous `src/components/overtrue/`. Buildée dans `dist/ui` ; c'est la seule exception de packaging.
- **Tests serveur** : `bun test` ; `tests/e2e/*.spec.ts` déroulent des parcours HTTP complets via le handler fetch avec les adaptateurs mémoire déterministes.
- **Tests UI** : Vitest, Testing Library, happy-dom (dont un test de virtualisation de 10 000 lignes et des tests par vue pour CRUD, inspecteurs, debug, observabilité, pipelines, base de données, hub et diagnostics).
- **Lint / format** : Biome.

Les bibliothèques UI lourdes (TanStack Router/Query/Table/Form/Virtual, React Flow, uPlot, CodeMirror) sont ajoutées avec la fonctionnalité qui les nécessite, pas avant. Cela garde le bundle initial et la surface de dépendances honnêtes.

## Arborescence

```text
source/
  index.ts            Baril public
  types.ts            Capacités, configuration, domaine et contrats de santé
  errors.ts           Catalogue stable STUDIO_*
  config.ts           Valeurs par défaut, validation, lecture/écriture
  contracts.ts        Métadonnées de contrat partagées REST/OpenAPI/MCP
  kernel.ts           StudioKernel, StudioRuntime, câblage des services et santé
  plugin.ts           Plugin Raiton idempotent
  artifacts.ts        Artefacts exposés au bridge Raiton
  ports/              Ports store, debug, inspecteurs/agents, métriques/stockage, DB
  adapters/           Adaptateurs mémoire et adaptateurs optionnels de métadonnées ORM
  services/           Auth, audit, CRUD, vues sauvegardées, inspecteurs, playground, seeds, pipelines, architecture,
                      debug, observabilité, base de données, hub, hooks, diagnostics, OpenAPI
  cqrs/               Bus CQRS partagé
  controllers/        Définitions de routes REST et contrôleurs par famille
  http/               Helpers et handler fetch/serveur
  mcp/ + graphql/     Outils/politique MCP et resolvers GraphQL optionnels
  cli/ + commands/    Service CLI, sortie JSON, commandes `raiton studio ...`
  bin/                Binaire autonome `raiton-studio`
ui/
  components.json     Configuration shadcn/ui + registre `@overtrue` (alias `@/*`, installation par URL)
  src/app.tsx         Shell avec navigation latérale et auth bearer en mémoire
  src/components/overtrue/ Composants de registre overtrue/ui embarqués (page header, section card, status badge, JSON viewer, log stream, service map, …)
  src/components/ui/  Primitives shadcn/ui partagées requises par overtrue/ui et le shell (button, card, dialog, sidebar, table, …)
  src/components/arc/ Composants Arc embarqués (code block, filter toolbar, tree view) et jetons de thème
  src/api/            Client fetch (jeton uniquement en mémoire)
  src/features/       CRUD, inspecteurs, playground, agents, seeds, pipelines, architecture,
                      debug, observabilité, base de données, hub, vue d'ensemble
  src/lib/            schemaToFields et parsing des filtres d'URL
  src/i18n/           Cinq catalogues de langue (en, zh-CN, hi, es, fr)
scripts/              Vérificateur de budget bundle check-size.ts
tests/                Suites de tests Bun
docs/                 Guides bilingues
```

## Ajouter une capacité

1. Ajoutez la capacité dans `CAPABILITIES`, `StudioCapabilityConfig` et `CAPABILITY_DEFINITIONS` dans `source/types.ts`.
2. Déclarez ses dépendances et son indicateur `implemented`.
3. Ajoutez les valeurs par défaut et la validation dans `source/config.ts`.
4. Implémentez le service, le handler CQRS, les surfaces REST/GraphQL/MCP et la vue UI.
5. Gatez chaque route, commande, outil MCP et vue UI derrière la capacité.
6. Ajoutez un événement d'audit, un contrôle de santé et un code d'erreur stable si pertinent.
7. Couvrez le parcours nominal, chaque refus et l'isolation tenant par des tests.
8. Mettez à jour les deux README, `llms.txt`, `AGENTS.md`, le catalogue d'erreurs et `CHANGELOG.md`.

## Cycle de branches et de publication

| Branche | Rôle | Dist-tag npm | Version |
|---|---|---|---|
| `alpha` | Prototypes précoces | `alpha` | `x.y.z-alpha.N` |
| `beta` | Branche de travail et de validation | `beta` | `x.y.z-beta.N` |
| `main` | Versions stables | `latest` | `x.y.z` |

Développez sur `beta`, validez-y, puis fusionnez sur `main`. Le workflow de publication exécute les typechecks, les deux suites de tests et le build UI. Il vérifie que la version correspond à la branche (`x.y.z-beta.N` sur `beta`, `x.y.z` sur `main`), stage la release sur npm avec provenance et vérifie que la version est bien live. Lorsque npm impose une release stagée, un mainteneur l'approuve avec 2FA dans l'onglet Staged Packages, puis relance le workflow pour créer le tag et la GitHub Release.

## Règles

- Ne jamais importer un chemin `@raiton/*` local, utiliser `workspace:*` ou contourner le registre npm.
- Ne jamais committer `specs/`, `.specify/`, `dist/`, `node_modules/` ou un secret.
- Ne jamais exposer un token, une chaîne de connexion ou les données d'un autre tenant dans un log, un événement ou une erreur.
- Garder l'anglais comme langue de documentation par défaut et mettre à jour la traduction française dans le même commit.
