import type {ProjectDatabaseInspector} from "../../ports/database.ts"
import {loadOptionalPackage, OrmAdapterUnavailableError, SqlFallbackAdapter} from "./sql.ts"

export class SequelizeAdapter extends SqlFallbackAdapter {
  readonly orm = "sequelize" as const

  constructor(
    connectionEnv = "DATABASE_URL",
    readonly inspector?: ProjectDatabaseInspector,
  ) {
    super(connectionEnv, "other")
  }

  static async create(
    connectionEnv = "DATABASE_URL",
    inspector?: ProjectDatabaseInspector,
  ): Promise<{adapter: SequelizeAdapter; inspector: ProjectDatabaseInspector | null}> {
    if (inspector) return {adapter: new SequelizeAdapter(connectionEnv, inspector), inspector}
    const pkg = await loadOptionalPackage("sequelize")
    if (!pkg) throw new OrmAdapterUnavailableError("sequelize", "sequelize")
    return {adapter: new SequelizeAdapter(connectionEnv, inspector), inspector: inspector ?? null}
  }
}
