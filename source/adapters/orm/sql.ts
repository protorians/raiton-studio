import type {DatabaseOrm} from "../../types.ts"

/**
 * Base contract for optional ORM adapters. Studio never imports an ORM in its
 * core: host applications provide an inspector or the adapter resolves its
 * driver lazily. Connection strings always stay server-side.
 */
export interface OrmAdapterMetadata {
  readonly orm: DatabaseOrm
  readonly connectionEnv: string
}

export class SqlFallbackAdapter implements OrmAdapterMetadata {
  readonly orm: DatabaseOrm = "sql"

  constructor(
    readonly connectionEnv: string = "DATABASE_URL",
    readonly dialect: "sqlite" | "postgres" | "mysql" | "other" = "other",
  ) {}
}

export class OrmAdapterUnavailableError extends Error {
  constructor(
    readonly orm: DatabaseOrm,
    readonly packageName: string,
  ) {
    super(
      `The ${orm} adapter requires the optional "${packageName}" package or a host-provided DatabaseAdapter. Implement the ProjectDatabaseInspector port or install the package server-side.`,
    )
    this.name = "StudioOrmAdapterUnavailableError"
  }
}

/** Optional adapter resolver keeps the core free of ORM dependencies. */
export async function loadOptionalPackage(name: string): Promise<unknown | null> {
  try {
    return await import(name)
  } catch {
    return null
  }
}
