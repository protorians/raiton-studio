import {describe, expect, it} from "bun:test"
import {STUDIO_ERRORS, StudioError} from "../../source/errors.ts"
import {guardSql} from "../../source/services/sql-guard.ts"

function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (error) {
    if (error instanceof StudioError) return error.code
    throw error
  }
  throw new Error("expected StudioError")
}

describe("SQL guard", () => {
  it("allows a single read statement", () => {
    const guarded = guardSql("SELECT * FROM users;")
    expect(guarded.mode).toBe("read")
    expect(guarded.statement).toBe("SELECT")
    expect(guarded.sql).toBe("SELECT * FROM users")
  })

  it("refuses multiple statements, comments and unsafe keywords", () => {
    expect(codeOf(() => guardSql("SELECT 1; DROP TABLE users"))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
    expect(codeOf(() => guardSql("DROP TABLE users"))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
    expect(codeOf(() => guardSql("ALTER TABLE users ADD COLUMN x int"))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
    expect(codeOf(() => guardSql("SELECT * FROM users; -- comment\n DELETE FROM users"))).toBe(
      STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code,
    )
    expect(codeOf(() => guardSql("SELECT pg_sleep(10)"))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
    expect(codeOf(() => guardSql("WITH x AS (DELETE FROM users RETURNING *) SELECT * FROM x"))).toBe(
      STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code,
    )
  })

  it("refuses writes unless explicitly allowed and requires WHERE", () => {
    expect(codeOf(() => guardSql("UPDATE users SET email = 'x'"))).toBe(STUDIO_ERRORS.DATABASE_READ_ONLY.code)
    expect(guardSql("DELETE FROM users WHERE id = 1", {allowWrite: true}).mode).toBe("write")
    expect(codeOf(() => guardSql("DELETE FROM users", {allowWrite: true}))).toBe(
      STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code,
    )
    expect(codeOf(() => guardSql("UPDATE users SET admin = true", {allowWrite: true}))).toBe(
      STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code,
    )
  })

  it("enforces maximum length, parameter type and row limit", () => {
    expect(codeOf(() => guardSql("SELECT 1", {maxLength: 4}))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
    expect(codeOf(() => guardSql(""))).toBe(STUDIO_ERRORS.VALIDATION.code)
    expect(codeOf(() => guardSql("SELECT * FROM users LIMIT 5000", {maxRows: 1_000}))).toBe(
      STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code,
    )
    expect(guardSql("SELECT * FROM users LIMIT 5", {maxRows: 10}).limit).toBe(5)
  })

  it("rejects null bytes", () => {
    expect(codeOf(() => guardSql("SELECT * FROM users\u0000"))).toBe(STUDIO_ERRORS.DATABASE_UNSAFE_QUERY.code)
  })
})
