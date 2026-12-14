import {describe, expect, it} from "bun:test"
import {detectOrmFromSource, detectProjectOrm, ormAdapterName} from "../../source/services/orm-detection.ts"

describe("ORM detection", () => {
  it("maps the Raiton ORM configuration without exposing connection values", () => {
    const detected = detectOrmFromSource(
      {type: "prisma", connectionStringEnv: "DATABASE_URL", directory: "source/orm"},
      {DATABASE_URL: "postgres://user:secret@localhost/db"},
    )
    expect(detected.orm).toBe("prisma")
    expect(detected.dialect).toBe("postgres")
    expect(detected.connectionEnv).toBe("DATABASE_URL")
    expect(JSON.stringify(detected)).not.toContain("secret")
    expect(JSON.stringify(detected)).not.toContain("postgres://")
  })

  it("supports every Raiton ORM type and falls back to SQL", () => {
    for (const type of ["prisma", "drizzle", "typeorm", "kysely", "sequelize"]) {
      expect(detectOrmFromSource({type}).orm).toBe(type as any)
    }
    expect(detectOrmFromSource({type: "unknown"}).orm).toBeNull()
    expect(ormAdapterName(null)).toBe("sql")
  })

  it("detects dialect from environment variables and identifies the env name", () => {
    expect(detectOrmFromSource(null, {DATABASE_URL: "mysql://root@localhost/db"}).dialect).toBe("mysql")
    expect(detectOrmFromSource(null, {DATABASE_URL: "sqlite://./app.db"}).dialect).toBe("sqlite")
    expect(detectOrmFromSource(null, {MYSQL_URL: "mysql://root@localhost/db"}).connectionEnv).toBe("MYSQL_URL")
    expect(detectOrmFromSource(null, {}).dialect).toBe("other")
  })

  it("tolerates a missing Raiton configuration", async () => {
    const detected = await detectProjectOrm({})
    expect(detected.orm).toBeNull()
    expect(detected.connectionEnv).toBe("DATABASE_URL")
  })
})
