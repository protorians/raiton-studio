import type {ProjectDatabaseInspector} from "../../ports/database.ts"
import {loadOptionalPackage, OrmAdapterUnavailableError, SqlFallbackAdapter} from "./sql.ts"

export class TypeOrmAdapter extends SqlFallbackAdapter {
  readonly orm = "typeorm" as const

  constructor(
    connectionEnv = "DATABASE_URL",
    readonly inspector?: ProjectDatabaseInspector,
  ) {
    super(connectionEnv, "other")
  }

  static async create(
    connectionEnv = "DATABASE_URL",
    inspector?: ProjectDatabaseInspector,
  ): Promise<{adapter: TypeOrmAdapter; inspector: ProjectDatabaseInspector | null}> {
    if (inspector) return {adapter: new TypeOrmAdapter(connectionEnv, inspector), inspector}
    const pkg = await loadOptionalPackage("typeorm")
    if (!pkg) throw new OrmAdapterUnavailableError("typeorm", "typeorm")
    return {adapter: new TypeOrmAdapter(connectionEnv, inspector), inspector: inspector ?? null}
  }
}
