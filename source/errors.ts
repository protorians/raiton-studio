/**
 * Stable public error catalogue.
 *
 * Codes never vary with the existence of a resource, a tenant or a secret, and
 * are safe to expose to an API client. The HTTP status is aligned with the
 * Raiton error catalogue.
 */
export interface StudioErrorDefinition {
  code: string
  status: number
  message: string
  docsUrl?: string
}

const DOCS = "https://github.com/protorians/raiton-studio/blob/main/docs/errors.md"

function define(code: string, status: number, message: string): StudioErrorDefinition {
  return {code, status, message, docsUrl: `${DOCS}#${code.toLowerCase()}`}
}

export const STUDIO_ERRORS = {
  CONFIG_INVALID: define("STUDIO_CONFIG_INVALID", 500, "The Studio configuration is invalid."),
  CONTRACT_INCOMPATIBLE: define(
    "STUDIO_CONTRACT_INCOMPATIBLE",
    500,
    "The Studio contract is incompatible with this runtime version.",
  ),
  CAPABILITY_UNKNOWN: define("STUDIO_CAPABILITY_UNKNOWN", 500, "The requested capability is unknown."),
  CAPABILITY_DEPENDENCY: define("STUDIO_CAPABILITY_DEPENDENCY", 500, "A capability dependency is missing."),
  CAPABILITY_NOT_IMPLEMENTED: define(
    "STUDIO_CAPABILITY_NOT_IMPLEMENTED",
    501,
    "This capability is not implemented yet.",
  ),
  DISABLED: define("STUDIO_DISABLED", 404, "Studio is disabled."),
  CAPABILITY_DISABLED: define("STUDIO_CAPABILITY_DISABLED", 404, "This capability is disabled."),
  AUTH_REQUIRED: define("STUDIO_AUTH_REQUIRED", 401, "Authentication is required."),
  PERMISSION_DENIED: define("STUDIO_PERMISSION_DENIED", 403, "Permission denied."),
  TENANT_REQUIRED: define("STUDIO_TENANT_REQUIRED", 403, "A tenant is required."),
  TENANT_FORBIDDEN: define("STUDIO_TENANT_FORBIDDEN", 403, "Access denied."),
  VALIDATION: define("STUDIO_VALIDATION", 422, "The request input is invalid."),
  CONFLICT: define("STUDIO_CONFLICT", 409, "The operation conflicts with the current state."),
  ASSETS_MISSING: define("STUDIO_ASSETS_MISSING", 503, "The Studio UI assets are not built."),
  ASSETS_FORBIDDEN: define("STUDIO_ASSETS_FORBIDDEN", 403, "This asset cannot be served."),
  NOT_FOUND: define("STUDIO_NOT_FOUND", 404, "Resource not found."),
  METHOD_NOT_ALLOWED: define("STUDIO_METHOD_NOT_ALLOWED", 405, "Method not allowed."),
  RATE_LIMITED: define("STUDIO_RATE_LIMITED", 429, "The rate limit or quota is exceeded."),
  REPLAY_FAILED: define("STUDIO_REPLAY_FAILED", 500, "The operation could not be replayed."),
  REPLAY_UNSAFE: define("STUDIO_REPLAY_UNSAFE", 409, "This replay requires explicit confirmation."),
  PLAYGROUND_FAILED: define("STUDIO_PLAYGROUND_FAILED", 500, "The playground action failed."),
  DATABASE_FORBIDDEN: define("STUDIO_DATABASE_FORBIDDEN", 403, "This database operation is forbidden."),
  DATABASE_READ_ONLY: define("STUDIO_DB_READ_ONLY", 403, "The project database is read-only."),
  DATABASE_WRITE_FORBIDDEN: define("STUDIO_DB_WRITE_FORBIDDEN", 403, "The studio:db:write scope is required."),
  DATABASE_UNSAFE_QUERY: define("STUDIO_DB_UNSAFE_QUERY", 422, "The SQL statement is not allowed."),
  DATABASE_TIMEOUT: define("STUDIO_DATABASE_TIMEOUT", 504, "The database query timed out."),
  SECRET_MISSING: define("STUDIO_SECRET_MISSING", 500, "A required secret is missing from the environment."),
  HUB_UNAVAILABLE: define("STUDIO_HUB_UNAVAILABLE", 502, "The hub project is unavailable."),
  PORT_IN_USE: define("STUDIO_PORT_IN_USE", 409, "The requested port is already in use."),
  INTERNAL: define("STUDIO_INTERNAL", 500, "An internal Studio error occurred."),
} as const

export type StudioErrorCode = (typeof STUDIO_ERRORS)[keyof typeof STUDIO_ERRORS]["code"]

export interface StudioErrorDetails {
  [key: string]: unknown
}

export class StudioError extends Error {
  readonly code: string
  readonly status: number
  readonly details: StudioErrorDetails
  readonly docsUrl?: string

  constructor(definition: StudioErrorDefinition, details: StudioErrorDetails = {}) {
    const hint = details.hint ? ` ${String(details.hint)}` : ""
    super(`${definition.message}${hint}`)
    this.name = "StudioError"
    this.code = definition.code
    this.status = definition.status
    this.details = details
    this.docsUrl = definition.docsUrl
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      status: this.status,
      message: this.message,
      details: this.details,
      docsUrl: this.docsUrl,
    }
  }
}

export function isStudioError(error: unknown): error is StudioError {
  return error instanceof StudioError
}

export function toStudioError(error: unknown): StudioError {
  if (isStudioError(error)) return error
  const message = error instanceof Error ? error.message : String(error)
  return new StudioError(STUDIO_ERRORS.INTERNAL, {message})
}
