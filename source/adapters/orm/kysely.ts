import type {ProjectDatabaseInspector} from "../../ports/database.ts"
import {loadOptionalPackage, OrmAdapterUnavailableError, SqlFallbackAdapter} from "./sql.ts"

export class KyselyAdapter extends SqlFallbackAdapter {
  readonly orm = "kysely" as const

  constructor(
    connectionEnv = "DATABASE_URL",
    readonly inspector?: ProjectDatabaseInspector,
  ) {
    super(connectionEnv, "other")
  }

  static async create(
    connectionEnv = "DATABASE_URL",
    inspector?: ProjectDatabaseInspector,
  ): Promise<{adapter: KyselyAdapter; inspector: ProjectDatabaseInspector | null}> {
    if (inspector) return {adapter: new KyselyAdapter(connectionEnv, inspector), inspector}
    const pkg = await loadOptionalPackage("kysely")
    if (!pkg) throw new OrmAdapterUnavailableError("kysely", "kysely")
    return {adapter: new KyselyAdapter(connectionEnv, inspector), inspector: inspector ?? null}
  }
}
