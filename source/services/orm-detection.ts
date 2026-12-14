import type {DatabaseOrm} from "../types.ts"

export interface DetectedOrm {
  orm: DatabaseOrm | null
  connectionEnv: string
  dialect: "sqlite" | "postgres" | "mysql" | "other"
  directory?: string
}

export interface RaitonOrmSource {
  type?: string
  connectionStringEnv?: string
  directory?: string
}

const CONNECTION_ENV = /(DATABASE|DB)_?(URL|URI)|POSTGRES|MYSQL|SQLITE/i

function dialectFromUrl(value: string | undefined): "sqlite" | "postgres" | "mysql" | "other" {
  if (!value) return "other"
  const normalized = value.toLowerCase()
  if (normalized.startsWith("postgres") || normalized.startsWith("postgresql")) return "postgres"
  if (normalized.startsWith("mysql") || normalized.startsWith("mariadb")) return "mysql"
  if (normalized.startsWith("sqlite") || normalized.startsWith("file:")) return "sqlite"
  return "other"
}

/**
 * Detects the project ORM from the host `RaitonConfig` without importing any
 * ORM or returning the connection string value. Only the environment variable
 * name and dialect are exposed.
 */
export function detectOrmFromSource(
  source: RaitonOrmSource | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): DetectedOrm {
  const rawType = source?.type
  const orm: DatabaseOrm | null =
    rawType === "prisma" ||
    rawType === "drizzle" ||
    rawType === "typeorm" ||
    rawType === "kysely" ||
    rawType === "sequelize"
      ? rawType
      : null
  const connectionEnv = source?.connectionStringEnv || findConnectionEnv(env) || "DATABASE_URL"
  const dialect = dialectFromUrl(env[connectionEnv])
  return {orm, connectionEnv, dialect, directory: source?.directory}
}

function findConnectionEnv(env: NodeJS.ProcessEnv): string | null {
  for (const key of Object.keys(env)) {
    if (CONNECTION_ENV.test(key) && env[key]) return key
  }
  return null
}

export async function detectProjectOrm(env: NodeJS.ProcessEnv = process.env): Promise<DetectedOrm> {
  try {
    const {RaitonConfig} = await import("raiton/core")
    const orm = RaitonConfig.getOrm()
    return detectOrmFromSource(orm as RaitonOrmSource, env)
  } catch {
    return detectOrmFromSource(null, env)
  }
}

export function ormAdapterName(orm: DatabaseOrm | null): "sql" | DatabaseOrm {
  return orm ?? "sql"
}
