import type {ProjectDatabaseInspector} from "../../ports/database.ts"
import {loadOptionalPackage, OrmAdapterUnavailableError, SqlFallbackAdapter} from "./sql.ts"

export class PrismaAdapter extends SqlFallbackAdapter {
  readonly orm = "prisma" as const

  constructor(
    connectionEnv = "DATABASE_URL",
    private readonly inspector?: ProjectDatabaseInspector,
  ) {
    super(connectionEnv, "other")
  }

  static async create(
    connectionEnv = "DATABASE_URL",
    inspector?: ProjectDatabaseInspector,
  ): Promise<{adapter: PrismaAdapter; inspector: ProjectDatabaseInspector | null}> {
    if (inspector) return {adapter: new PrismaAdapter(connectionEnv, inspector), inspector}
    const pkg = await loadOptionalPackage("@prisma/client")
    if (!pkg) throw new OrmAdapterUnavailableError("prisma", "@prisma/client")
    return {adapter: new PrismaAdapter(connectionEnv, inspector), inspector: inspector ?? null}
  }
}
