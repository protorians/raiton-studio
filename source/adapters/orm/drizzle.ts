import type {ProjectDatabaseInspector} from "../../ports/database.ts"
import {loadOptionalPackage, OrmAdapterUnavailableError, SqlFallbackAdapter} from "./sql.ts"

export class DrizzleAdapter extends SqlFallbackAdapter {
  readonly orm = "drizzle" as const

  constructor(
    connectionEnv = "DATABASE_URL",
    readonly inspector?: ProjectDatabaseInspector,
  ) {
    super(connectionEnv, "other")
  }

  static async create(
    connectionEnv = "DATABASE_URL",
    inspector?: ProjectDatabaseInspector,
  ): Promise<{adapter: DrizzleAdapter; inspector: ProjectDatabaseInspector | null}> {
    if (inspector) return {adapter: new DrizzleAdapter(connectionEnv, inspector), inspector}
    const pkg = await loadOptionalPackage("drizzle-orm")
    if (!pkg) throw new OrmAdapterUnavailableError("drizzle", "drizzle-orm")
    return {adapter: new DrizzleAdapter(connectionEnv, inspector), inspector: inspector ?? null}
  }
}
