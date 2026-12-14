/**
 * Studio API client.
 *
 * The bearer token is kept in a module-scoped variable (memory only). It is
 * never written to localStorage, sessionStorage, cookies or the URL.
 */
let accessToken: string | null = null

export interface ApiErrorPayload {
  error?: boolean
  code?: string
  status?: number
  message?: string
  docsUrl?: string
  details?: Record<string, unknown>
}

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly details?: Record<string, unknown>

  constructor(payload: ApiErrorPayload, status: number) {
    super(payload.message ?? `Request failed with status ${status}`)
    this.name = "ApiError"
    this.code = payload.code ?? "STUDIO_INTERNAL"
    this.status = payload.status ?? status
    this.details = payload.details
  }
}

export function setAccessToken(token: string | null): void {
  accessToken = token && token.trim() ? token.trim() : null
}

export function getAccessToken(): string | null {
  return accessToken
}

export function clearAccessToken(): void {
  accessToken = null
}

export function resolveApiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`
  const base = typeof document !== "undefined" && document.baseURI ? document.baseURI : "http://localhost/studio/"
  if (typeof URL !== "undefined") {
    try {
      return new URL(`./api${normalized}`, base).toString()
    } catch {
      // fall back to relative path
    }
  }
  return `./api${normalized}`
}

export interface ApiRequestOptions {
  method?: string
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  token?: string | null
}

export async function apiRequest<T = unknown>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  }
  const token = options.token === undefined ? accessToken : options.token
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers["Content-Type"] = "application/json"
  const response = await fetch(resolveApiUrl(path), {
    method: options.method ?? (options.body !== undefined ? "POST" : "GET"),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  })
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get("content-type") ?? ""
  const payload = contentType.includes("application/json") ? await response.json().catch(() => ({})) : {}
  if (!response.ok) {
    if (response.status === 401 && options.token === undefined) clearAccessToken()
    throw new ApiError(payload as ApiErrorPayload, response.status)
  }
  return payload as T
}

export function apiGet<T = unknown>(path: string, signal?: AbortSignal): Promise<T> {
  return apiRequest<T>(path, {signal})
}

export function apiPost<T = unknown>(path: string, body: unknown = {}): Promise<T> {
  return apiRequest<T>(path, {method: "POST", body})
}

export function apiPatch<T = unknown>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>(path, {method: "PATCH", body})
}

export function apiDelete<T = unknown>(path: string): Promise<T> {
  return apiRequest<T>(path, {method: "DELETE"})
}

export async function apiDownload(path: string): Promise<Blob> {
  const headers: Record<string, string> = {Accept: "*/*"}
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  const response = await fetch(resolveApiUrl(path), {headers})
  if (!response.ok) {
    const contentType = response.headers.get("content-type") ?? ""
    const payload = contentType.includes("application/json") ? await response.json().catch(() => ({})) : {}
    if (response.status === 401) clearAccessToken()
    throw new ApiError(payload as ApiErrorPayload, response.status)
  }
  return response.blob()
}
