const SENSITIVE_KEY =
  /(password|passwd|secret|token|authorization|cookie|api[-_]?key|private[-_]?key|connection[-_]?string|database[-_]?url|dsn|credential)/i

const SENSITIVE_VALUE =
  /(bearer\s+[a-z0-9._~+/-]+=*|postgres(?:ql)?:\/\/[^\s]+|mysql:\/\/[^\s]+|mongodb(?:\+srv)?:\/\/[^\s]+|sk-[a-z0-9]{12,})/gi

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key)
}

export const REDACTED = "[REDACTED]"

/** Recursively redacts sensitive keys and secret-looking values. Never mutates the input. */
export function redact<T>(value: T, depth = 0): T {
  if (depth > 12) return REDACTED as unknown as T
  if (value === null || value === undefined) return value
  if (typeof value === "string") {
    return value.replace(SENSITIVE_VALUE, REDACTED) as unknown as T
  }
  if (Array.isArray(value)) {
    return value.map((entry) => redact(entry, depth + 1)) as unknown as T
  }
  if (typeof value === "object") {
    const output: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveKey(key)) {
        output[key] = REDACTED
      } else if (key === "headers" && entry && typeof entry === "object") {
        output[key] = redactHeaders(entry as Record<string, unknown>)
      } else {
        output[key] = redact(entry, depth + 1)
      }
    }
    return output as T
  }
  return value
}

export function redactHeaders(headers: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(headers)) {
    output[key] = /authorization|cookie|set-cookie|x-api-key/i.test(key) ? REDACTED : value
  }
  return output
}

export function containsSecret(value: unknown): boolean {
  if (typeof value === "string") {
    SENSITIVE_VALUE.lastIndex = 0
    return SENSITIVE_VALUE.test(value)
  }
  if (Array.isArray(value)) return value.some(containsSecret)
  if (value && typeof value === "object") return Object.values(value as Record<string, unknown>).some(containsSecret)
  return false
}
