/**
 * Strict same-origin security headers.
 *
 * Studio never allows framing, cross-origin connections or inline scripts.
 * `style-src-attr 'unsafe-inline'` is required by React inline style props but
 * no script is ever inline.
 */
export function securityHeaders(options: {nonce?: string} = {}): Record<string, string> {
  const scriptSrc = options.nonce ? `'self' 'nonce-${options.nonce}'` : "'self'"
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline'",
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  }
}

export function jsonHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...securityHeaders(),
    ...extra,
  }
}

/** Rejects paths that aim to escape the asset root. */
export function isSafeRelativePath(relative: string): boolean {
  if (!relative || relative.includes("\0")) return false
  let decoded: string
  try {
    decoded = decodeURIComponent(relative)
  } catch {
    return false
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return false
  const segments = decoded.split("/")
  return !segments.some((segment) => segment === ".." || segment === "." || segment === "")
}

export function resolveWithinRoot(root: string, relative: string): string | null {
  if (!isSafeRelativePath(relative)) return null
  const base = root.endsWith("/") ? root : `${root}/`
  const resolved = new URL(relative, `file://${base}`)
  const decoded = decodeURIComponent(resolved.pathname)
  const basePath = decodeURIComponent(new URL(`file://${base}`).pathname)
  if (!decoded.startsWith(basePath)) return null
  return decoded
}
