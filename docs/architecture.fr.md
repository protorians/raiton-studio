# Cartographie d’architecture

[English](./architecture.md) | **Français**

La capacité `architecture` cartographie l’architecture ou les fonctionnalités d’un projet Raiton à partir de ses artefacts, de ses liaisons Artifact Bridge et de l’injection de dépendances. Elle est **entièrement déterministe** : aucun LLM, aucun agent IA et aucune requête réseau ne sont utilisés. Le même état de projet produit toujours le même graphe.

## Ce qui est collecté

- **Analyse statique des artefacts** sous `architecture.rootDir` : artefacts Raiton par suffixe de fichier (`*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.plugin.ts`, `*.subscriber.ts`, `*.command-handler.ts`, `*.query-handler.ts`, `*.scheduler.ts`, `*.mcp.ts`, `*.module.ts`, `*.agent.ts`, `*.kit.ts`, `*.entity.ts`, `*.command.ts`, `*.query.ts`, `*.guard.ts`, `*.middleware.ts`, `*.resolver.ts`, `*.bridge.ts`, …) et classes décorées (`@Controllable`, `@Plugin`, `@Injectable`, `@EventSubscriber`, `@OnEvent`, `@CommandHandler`, `@QueryHandler`, `@Scheduler`, `@Cron`, `@Task`, `@McpServer`, `@Module`, `@Agent`, `@Kit`, `@HookFor`, `@Entity`, `@Resource`, `@UseGuards`, `@Roles`, `@Scopes`, `@HttpCode`, décorateurs de route).
- **Métadonnées riches par nœud** : fichier et ligne source, héritage de classe (`extends`/`implements`), dépendances du constructeur et méthodes détaillées de la classe (`methodDetails` : visibilité, modificateurs `static`/`async`/`abstract`/`override`/accesseur, décorateurs, paramètres avec type/optionnel/rest/valeur par défaut/décorateurs de paramètre, type de retour et ligne source), gardes/rôles/scopes/intercepteurs/pipes/code HTTP/en-têtes de route, expressions et noms de planification, outils/prompts/ressources MCP, événements Socket, options plugin/agent/kit et tables d’entités.
- **Liaisons d’injection et de sécurité** déduites des types des paramètres du constructeur, des jetons `@Inject()`, des propriétés injectées, des cibles `@UseGuards`, du graphe `injection` du manifeste Raiton et des imports de paquets statiques (nœuds de paquets externes reliés par `uses`).
- **Liaisons** depuis les imports/déclarations de `artifacts.bridge.ts` et l’entrée `raiton.artifacts` de `package.json`.
- **Manifeste Raiton vivant**, lorsqu’il est disponible : routes (avec middleware/gardes/validation/contrats/rôles/scopes), événements/abonnés, files/processeurs, commandes/requêtes/handlers CQRS avec schémas, hooks, modules, agents, kits, serveurs MCP, sockets et diagnostics du bridge.
- **Manifeste Studio** : ressources (avec actions, permissions et champs de schéma), routes, plugins, injection, événements, files, hooks et données CQRS fournies par l’hôte.

Le résultat est un graphe typé (`ArchitectureGraph`) dont les nœuds sont répartis par couche (`entry`, `application`, `domain`, `messaging`, `infrastructure`, `module`, `binding`, `external`), avec des arêtes typées (`route`, `injects`, `imports`, `binds`, `handles`, `listens`, `queues`, `schedules`, `requires`, `exposes`, `hooks`) et des frontières.

## Sorties

1. **Graphe JSON** — `ArchitectureGraph` avec nœuds, arêtes, frontières, statistiques et avertissements.
2. **IR d’architecture compatible Archify** — `schema_version: 1`, `diagram_type: "architecture"`, composants, frontières, connexions, cartes et `meta.output` portable. Il peut être exporté et remis à un moteur de rendu compatible Archify si besoin.
3. **HTML interactif autonome** — un seul fichier hors ligne et autonome avec recherche sur tous les champs et métadonnées, colonnes par type d’artefact, bascule **Afficher les blocs connectés**, filtre par couche, détail des nœuds, parcours amont/aval, légende, thème clair/sombre, zoom et export SVG. Toutes les données sont embarquées ; aucun CDN, police, script ou appel réseau n’est utilisé.

## CLI

Activez la capacité, puis écrivez une carte dans le dossier du projet :

```bash
raiton studio init --capabilities crud,architecture --force
raiton studio map --out reports/architecture.html --title "Plateforme commandes"
raiton studio map --format diagram --out reports/architecture.diagram.json
raiton studio map --format json --out reports/architecture.json
```

| Option | Effet |
|---|---|
| `--out <file>` | Chemin de sortie résolu dans le dossier du projet (un chemin qui sort du projet est refusé avec `STUDIO_VALIDATION`). |
| `--format <format>` | `html` (défaut), `json` (graphe) ou `diagram` (IR compatible Archify). |
| `--title <title>` | Titre du diagramme. |
| `--root <dir>` | Dossier source relatif à analyser, qui remplace `architecture.rootDir`. |
| `--actor <id>` | Acteur enregistré dans le journal d’audit. |
| `--json` | Sortie CLI JSON. |

## HTTP et API

Toutes les routes exigent la capacité `architecture` et le scope `studio:inspect` ou `studio:read`.

| Route | Résultat |
|---|---|
| `GET {basePath}/api/architecture/map` | Graphe JSON. Filtres optionnels `title`, `layer`, `kind`, `origin`. |
| `GET {basePath}/api/architecture/diagram` | IR d’architecture compatible Archify. |
| `GET {basePath}/api/architecture/summary` | Compteurs, couches, avertissements et nœuds les plus connectés. |
| `GET {basePath}/api/architecture/export?format=html\|json\|diagram` | Pièce jointe téléchargeable. Le HTML est servi avec un nonce CSP par réponse. |

- **MCP** : `studio.architecture` avec `view: "map" | "diagram" | "summary"` et filtres optionnels.
- **GraphQL** : `{ architecture(layer: "...", kind: "...", origin: "...") }`.
- **UI** : la vue **Architecture** affiche une carte nodale sombre organisée en colonnes par type d’artefact (routes, contrôleurs, sockets, MCP, middlewares, gardes, hooks, handlers, services, plugins, agents, …) avec un hub projet, des arêtes courbes, un basculement carte/liste/fichiers, une recherche sensible à la casse sur tous les champs et métadonnées avec la bascule **Afficher les blocs connectés**, une barre de filtres (couche et type), le zoom, des modes plein écran natif et pleine page du graphe (boutons dédiés, sortie par `Échap`, état plein écran synchronisé), un panneau de détails (métadonnées rendues avec le visualiseur JSON Arc, liaisons sortantes/entrantes) et un bouton **Télécharger le HTML**. Sa vue **Fichiers** affiche les fichiers et dossiers analysés sous forme d’arborescence navigable au clavier (Arc `TreeView`) à côté des entités du fichier sélectionné. La vue **Pipelines** reprend ce paradigme pour les routes, middlewares, gardes, validation, cache, handlers, contrôleurs, événements, jobs, plugins, hooks, files, modules et ressources, avec des métadonnées de nœuds enrichies et les panneaux chronologie/écosystème/diff.

```ts
const graph = await kernel.services.architecture.map(principal, {title: "Plateforme commandes"})
const diagram = await kernel.services.architecture.diagram(principal)
const html = await kernel.services.architecture.html(principal)
```

## Configuration

```json
{
  "studio": {
    "capabilities": {"architecture": true},
    "architecture": {"rootDir": ".", "maxFiles": 4000}
  }
}
```

- `architecture.rootDir` est un dossier relatif à l’intérieur du projet (ni `..`, ni chemin absolu, ni backslash).
- `architecture.maxFiles` borne l’analyse statique entre 1 et 100 000 fichiers ; une troncature apparaît dans `warnings` et `stats.truncated`.
- Les dossiers générés (`node_modules`, `dist`, `build`, `coverage`, `tests`, `specs`, `.git`, …) et les fichiers de test sont ignorés.

## IR compatible Archify

```json
{
  "schema_version": 1,
  "diagram_type": "architecture",
  "meta": {
    "title": "Plateforme commandes",
    "subtitle": "Deterministic map generated from artifacts and dependency injection (hybrid).",
    "output": "architecture-map.html",
    "quality_profile": "standard"
  },
  "components": [{"id": "controller_OrdersController", "type": "backend", "label": "OrdersController", "sublabel": "controller", "tag": "entry", "pos": [40, 80], "size": [232, 64]}],
  "boundaries": [{"kind": "region", "label": "Entry points", "wraps": ["controller_OrdersController"]}],
  "connections": [{"id": "injects_1", "from": "controller_OrdersController", "to": "service_OrdersService", "label": "injects", "variant": "dashed"}],
  "cards": [{"dot": "cyan", "title": "Inventory", "items": ["2 node(s), 1 edge(s)"]}]
}
```

## Sécurité et déterminisme

- Les exports sont audités (`architecture.export`) et la génération émet `StudioArchitectureMapped`.
- Jamais de lecture de secrets depuis les variables d’environnement ; seule la structure des dépendances, routes, événements et artefacts est collectée.
- Les libellés HTML sont échappés, le JSON embarqué échappe `<`/`>`, et la réponse API porte une CSP stricte avec nonce.
- L’analyse statique est une inspection bornée et déterministe de la source ; elle n’exécute pas le code du projet et n’appelle aucun service externe.
