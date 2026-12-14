# Guide de migration

[English](./migration.md) | **Français**

## Compatibilité de contrat

Studio expose `CONTRACT_VERSION` (`1.0.0`). Une incompatibilité majeure entre le contrat attendu et le contrat du runtime est refusée avec `STUDIO_CONTRACT_INCOMPATIBLE` ; le diagnostic référence le guide de migration. La compatibilité est vérifiée au démarrage, dans `kernel.health()` et dans `doctor`.

## Depuis 0.1.0-beta.1 / beta.2

- Toutes les capacités sont désormais implémentées (`pipelines`, `debug-tools`, `observability`, `database`, `hub` incluses). Elles restent désactivées par défaut sauf le socle ; activez-les explicitement dans `capabilities`.
- Les assets sont servis par `AssetsService` ; le serveur de prévisualisation CLI monte l'API complète sous `{basePath}/api`. L'ancien aperçu `/api/health` continue de fonctionner.
- Enregistrez les intégrations hôtes sur `createStudioKernel(config, options)` via `auth`, `store`, `resourceRecords`, `inspectors`, `agents`, `debug`, `metrics`, `storage`, `database`, `manifest`, `pipelines`, `resources`, `seeds`.
- Enregistrez les ressources avec `kernel.registerResource({resource, handlers?, sensitiveFields?})`. Les handlers par défaut utilisent `${resource.id}.${action}` sur le bus CQRS partagé ; REST, GraphQL, MCP, CLI et UI délèguent au même bus.
- Les preuves d'audit alimentent aussi le hook compliance optionnel lorsqu'il est actif.
- Les codes d'erreur existants restent stables. Nouveaux codes : `STUDIO_DISABLED`, `STUDIO_VALIDATION`, `STUDIO_CONFLICT`, `STUDIO_REPLAY_UNSAFE`, `STUDIO_DB_READ_ONLY`, `STUDIO_DB_WRITE_FORBIDDEN`, `STUDIO_DB_UNSAFE_QUERY`, `STUDIO_HUB_UNAVAILABLE`. `STUDIO_CAPABILITY_DISABLED` renvoie désormais 404 pour respecter « une capacité désactivée ne monte rien ».

## Mettre à jour une configuration Studio

1. Exécutez `raiton studio doctor --json`.
2. Corrigez chaque contrôle en échec (configuration, complétude de l'adaptateur, migrations, fournisseurs, compatibilité).
3. Passez en revue les nouveaux drapeaux de capacité ; laissez désactivées les capacités inutilisées.
4. Pour les écritures DB, définissez explicitement `database.readOnly = false`, `database.allowWrite = true` et restreignez `allowedWriteEnvironments`.
5. Rejouez `bun run typecheck`, `bun test tests`, `bun run test:ui` et `bun run build:ui`.
