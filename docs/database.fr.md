# Explorateur de la base de données du projet

[English](./database.md) | **Français**

La capacité `database` inspecte la **base de données du projet hôte** via sa configuration ORM (`RaitonConfig.getOrm()`) ; Studio ne crée jamais sa propre base.

## Adaptateurs

Le cœur reste ORM-agnostique : l'hôte fournit un port `ProjectDatabaseInspector` ou un adaptateur optionnel Prisma, Drizzle, TypeORM, Kysely, Sequelize ou le fallback SQL (`connectionStringEnv`). Un `MemoryDatabaseAdapter` déterministe est fourni pour les tests.

La détection lit `type`, `connectionStringEnv` et `directory`. Seuls le nom de la variable d'environnement et le dialecte sont exposés, jamais sa valeur.

## Lecture seule par défaut

- `database.readOnly = true` et `database.allowWrite = false` par défaut.
- Les lectures exigent `studio:db:read`.
- Les écritures exigent :
  1. le scope `studio:db:write` (ou `studio:admin`) ;
  2. `database.readOnly = false` et `database.allowWrite = true` ;
  3. un environnement autorisé (`development`, `test` par défaut) ;
  4. une `confirmation: true` explicite.
- Chaque requête est auditée (`sqlHash`, `sqlPreview` masqué, durée, nombre de lignes, décision, acteur, tenant) et émet un événement de cycle de vie.

## Garde SQL

- Une seule instruction ; point-virgule final autorisé.
- Commentaires retirés ; octets nuls et backslash refusés.
- Mots-clés interdits : `DROP`, `ALTER`, `CREATE`, `TRUNCATE`, `GRANT`, `REVOKE`, `ATTACH`, `DETACH`, `PRAGMA`, `VACUUM`, `REINDEX`, `COPY`, `LOAD_FILE`, `INTO OUTFILE`, `pg_sleep`, `SLEEP`.
- Les CTE modifiant les données sont refusées.
- `UPDATE` / `DELETE` exigent une clause `WHERE`.
- `LIMIT` est borné par `database.maxRows` ; l'exécution est bornée par `database.timeoutMs`.

## Masquage

Les colonnes dont le nom évoque une donnée sensible (`password`, `secret`, `token`, `api_key`, `private_key`, `ssn`, `credit_card`, `cvv`, `connection_string`, `database_url`, …) ou déclarées dans `table.maskedColumns` sont remplacées par `[MASKED]` dans les pages, exports et résultats de requête.

## Endpoints

| Méthode | Route | Scope |
|---|---|---|
| `GET` | `/api/database/schema` | `studio:db:read` |
| `GET` | `/api/database/tables/:table/rows` | `studio:db:read` |
| `POST` | `/api/database/query` | `studio:db:read` / `studio:db:write` |
| `POST` | `/api/database/explain` | `studio:db:read` |
| `POST` | `/api/database/export` | `studio:db:read` |
