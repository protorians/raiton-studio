# Project database explorer

**English** | [Français](./database.fr.md)

The `database` capability inspects the **project's own database** through its ORM configuration (`RaitonConfig.getOrm()`); Studio never creates a database of its own.

## Adapters

The core stays ORM-agnostic: hosts provide a `ProjectDatabaseInspector` port or an optional adapter for Prisma, Drizzle, TypeORM, Kysely, Sequelize or the SQL fallback (`connectionStringEnv`). A deterministic `MemoryDatabaseAdapter` is provided for tests.

Detection reads `type`, `connectionStringEnv` and `directory`. Only the environment variable name and dialect are exposed, never its value.

## Read-only by default

- `database.readOnly = true` and `database.allowWrite = false` by default.
- Reads require `studio:db:read`.
- Writes require:
  1. `studio:db:write` scope (or `studio:admin`);
  2. `database.readOnly = false` and `database.allowWrite = true`;
  3. an allowed environment (`development`, `test` by default);
  4. explicit `confirmation: true`.
- Every query is audited (`sqlHash`, redacted `sqlPreview`, duration, row count, decision, actor, tenant) and exposes a lifecycle event.

## SQL guard

- Exactly one statement; trailing semicolon allowed.
- Comments are stripped; null bytes and backslashes rejected.
- Forbidden keywords: `DROP`, `ALTER`, `CREATE`, `TRUNCATE`, `GRANT`, `REVOKE`, `ATTACH`, `DETACH`, `PRAGMA`, `VACUUM`, `REINDEX`, `COPY`, `LOAD_FILE`, `INTO OUTFILE`, `pg_sleep`, `SLEEP`.
- Data-modifying CTEs are refused.
- `UPDATE` / `DELETE` require a `WHERE` clause.
- `LIMIT` is bounded by `database.maxRows`; execution is bounded by `database.timeoutMs`.

## Masking

Columns whose names look sensitive (`password`, `secret`, `token`, `api_key`, `private_key`, `ssn`, `credit_card`, `cvv`, `connection_string`, `database_url`, …) or declared in `table.maskedColumns` are replaced by `[MASKED]` in row pages, exports and query results.

## Endpoints

| Method | Path | Scope |
|---|---|---|
| `GET` | `/api/database/schema` | `studio:db:read` |
| `GET` | `/api/database/tables/:table/rows` | `studio:db:read` |
| `POST` | `/api/database/query` | `studio:db:read` / `studio:db:write` |
| `POST` | `/api/database/explain` | `studio:db:read` |
| `POST` | `/api/database/export` | `studio:db:read` |
