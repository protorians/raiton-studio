import {STUDIO_ERRORS, StudioError, toStudioError} from "../errors.ts"
import {jsonHeaders} from "../services/security.ts"

export function jsonResponse(data: unknown, init: ResponseInit = {}): Response {
  if (init.status === 204) return new Response(null, {status: 204, headers: {"Cache-Control": "no-store"}})
  const headers = {...jsonHeaders(), ...(init.headers as Record<string, string> | undefined)}
  return new Response(JSON.stringify(data), {...init, headers})
}

export function errorResponse(error: unknown): Response {
  const normalized = toStudioError(error)
  const body: Record<string, unknown> = {
    error: true,
    code: normalized.code,
    status: normalized.status,
    message: normalized.message,
    docsUrl: normalized.docsUrl,
  }
  if (normalized.details && Object.keys(normalized.details).length > 0) {
    body.details = normalized.details
  }
  return new Response(JSON.stringify(body), {
    status: normalized.status,
    headers: jsonHeaders(),
  })
}

export function notFound(code = STUDIO_ERRORS.NOT_FOUND): Response {
  return errorResponse(new StudioError(code))
}

export async function readJsonBody(request: Request): Promise<Record<string, any>> {
  const text = await request.text().catch(() => "")
  if (!text.trim()) return {}
  try {
    const parsed = JSON.parse(text)
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "body", hint: "Expected a JSON object."})
    }
    return parsed as Record<string, any>
  } catch (error) {
    if (error instanceof StudioError) throw error
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "body", hint: "Invalid JSON body."})
  }
}

export function queryParam(url: URL, name: string): string | undefined {
  const value = url.searchParams.get(name)
  return value === null ? undefined : value
}

export function intParam(url: URL, name: string, fallback?: number): number | undefined {
  const raw = url.searchParams.get(name)
  if (raw === null || raw === "") return fallback
  const value = Number(raw)
  if (!Number.isInteger(value)) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: name, value: raw, hint: "Expected an integer."})
  }
  return value
}

export function sseResponse(
  request: Request,
  options: {
    events: Array<{event: string; data: unknown}> | (() => AsyncIterable<{event: string; data: unknown}>)
    heartbeatMs?: number
  },
): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      }
      try {
        if (typeof options.events === "function") {
          const iterator = options.events()
          for await (const item of iterator) send(item.event, item.data)
        } else {
          for (const item of options.events) send(item.event, item.data)
        }
        send("heartbeat", {timestamp: new Date().toISOString()})
      } catch {
        send("heartbeat", {timestamp: new Date().toISOString()})
      }
      const timer = setInterval(() => {
        try {
          send("heartbeat", {timestamp: new Date().toISOString()})
        } catch {
          clearInterval(timer)
        }
      }, options.heartbeatMs ?? 15_000)
      request.signal.addEventListener("abort", () => {
        clearInterval(timer)
        try {
          controller.close()
        } catch {
          // already closed
        }
      })
    },
  })
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      ...jsonHeaders(),
    },
  })
}
