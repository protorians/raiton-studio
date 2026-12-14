import {StudioApiController} from "../controllers/api.controller.ts"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioKernel} from "../kernel.ts"
import {securityHeaders} from "../services/security.ts"
import {errorResponse} from "./helpers.ts"

export type StudioFetchHandler = (request: Request) => Promise<Response>

/** Builds the complete Studio fetch handler: API + SPA assets under the configured base path. */
export function createStudioFetchHandler(kernel: StudioKernel): StudioFetchHandler {
  const api = new StudioApiController(kernel, kernel.services)
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    const base = kernel.config.basePath
    if (url.pathname !== base && !url.pathname.startsWith(`${base}/`)) {
      return errorResponse(new StudioError(STUDIO_ERRORS.NOT_FOUND))
    }
    const relative = url.pathname.slice(base.length).replace(/^\/+/, "")
    if (relative === "api" || relative.startsWith("api/")) {
      return api.handle(request)
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return errorResponse(new StudioError(STUDIO_ERRORS.METHOD_NOT_ALLOWED))
    }
    if (!kernel.config.enabled) {
      return errorResponse(new StudioError(STUDIO_ERRORS.DISABLED))
    }
    return kernel.services.assets.serve(relative)
  }
}

export interface StudioServerHandle {
  port: number
  host: string
  url: string
  basePath: string
  stop: () => void
  handler: StudioFetchHandler
}

export function startStudioServer(
  kernel: StudioKernel,
  options: {port?: number; host?: string} = {},
): StudioServerHandle {
  const port = options.port ?? 5711
  const host = options.host ?? "127.0.0.1"
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "port", value: port})
  }
  const handler = createStudioFetchHandler(kernel)
  let server: ReturnType<typeof Bun.serve>
  try {
    server = Bun.serve({
      port,
      hostname: host,
      development: false,
      fetch: (request) => handler(request),
    })
  } catch (error) {
    if (error instanceof Error && /EADDRINUSE|address already in use/i.test(error.message)) {
      throw new StudioError(STUDIO_ERRORS.PORT_IN_USE, {message: error.message})
    }
    throw error
  }
  const actualPort = server.port ?? port
  return {
    port: actualPort,
    host,
    url: `http://${host}:${actualPort}${kernel.config.basePath}`,
    basePath: kernel.config.basePath,
    stop: () => server.stop(true),
    handler,
  }
}

export {securityHeaders}
