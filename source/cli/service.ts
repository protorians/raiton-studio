import fs from "node:fs"
import path from "node:path"
import {
  enabledCapabilities,
  loadStudioConfig,
  normalizeCapability,
  resolveAssetsDirectory,
  resolveStudioConfig,
  writeStudioConfig,
} from "../config.ts"
import {STUDIO_ERRORS, StudioError, toStudioError} from "../errors.ts"
import {StudioKernel, StudioRuntime} from "../kernel.ts"
import {
  CAPABILITY_DEFINITIONS,
  CAPABILITY_FLAGS,
  CONFIG_FILE,
  STUDIO_VERSION,
  type StudioCapabilityConfig,
  type StudioCapabilityId,
  type StudioConfigInput,
} from "../types.ts"

export interface CliResult {
  code: number
  message?: string
  data?: unknown
}

export interface ServeHandle {
  port: number
  host: string
  url: string
  basePath: string
}

function splitList(value: unknown): string[] | undefined {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value !== "string" || !value.trim()) return undefined
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
}

function failure(error: unknown): CliResult {
  const normalized = toStudioError(error)
  return {
    code: normalized.status >= 500 ? 2 : 1,
    message: `${normalized.code}: ${normalized.message}`,
    data: normalized.toJSON(),
  }
}

function capabilitiesFromList(values: string[]): Partial<StudioCapabilityConfig> {
  const capabilities: Partial<StudioCapabilityConfig> = {}
  for (const definition of CAPABILITY_DEFINITIONS) capabilities[definition.flag] = false
  for (const value of values) {
    const id: StudioCapabilityId = normalizeCapability(value)
    capabilities[CAPABILITY_FLAGS[id]] = true
  }
  return capabilities
}

function securityHeaders(): Record<string, string> {
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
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
  }
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
}

function missingAssetsPage(basePath: string, assetsDirectory: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Studio assets missing</title></head>
<body>
  <main>
    <h1>Studio UI assets are missing</h1>
    <p>The configured assets directory does not contain an <code>index.html</code>:</p>
    <p><code>${assetsDirectory}</code></p>
    <p><code>@raiton/studio</code> ships its built SPA in the package's own <code>dist/ui</code>
    directory. A normal install needs no build step. If the file is missing, reinstall the
    package, or run <code>bun run build:ui</code> from the <code>@raiton/studio</code> package
    repository before publishing.</p>
    <p>Run <code>raiton studio doctor</code> for a full diagnostic.</p>
    <p>Expected route: <code>${basePath}</code></p>
  </main>
</body>
</html>`
}

export class StudioCliService {
  constructor(private readonly workdir: string = process.cwd()) {}

  async config(): Promise<ReturnType<typeof resolveStudioConfig>> {
    return loadStudioConfig(this.workdir)
  }

  async kernel(input?: StudioConfigInput): Promise<StudioKernel> {
    const config = resolveStudioConfig(input ?? (await this.config()))
    const kernel = new StudioKernel(config, {workdir: this.workdir})
    StudioRuntime.use(kernel)
    return kernel
  }

  async init(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const list = splitList(options.capabilities)
      const input: StudioConfigInput = {
        ...(options.basePath ? {basePath: String(options.basePath)} : {}),
        ...(list ? {capabilities: capabilitiesFromList(list)} : {}),
      }
      const config = resolveStudioConfig(input)
      const target = writeStudioConfig(this.workdir, config, {
        force: Boolean(options.force),
        dryRun: Boolean(options.dryRun),
      })
      const assets = resolveAssetsDirectory(config, this.workdir)
      return {
        code: 0,
        message: options.dryRun
          ? `Configuration ready (${enabledCapabilities(config).join(", ")}), nothing written.`
          : `@raiton/studio initialized at ${path.relative(this.workdir, target) || CONFIG_FILE}.`,
        data: {
          config: CONFIG_FILE,
          basePath: config.basePath,
          capabilities: enabledCapabilities(config),
          assets: {directory: assets, available: fs.existsSync(path.join(assets, "index.html"))},
          files: options.dryRun ? [] : [target],
          dryRun: Boolean(options.dryRun),
        },
      }
    } catch (error) {
      return failure(error)
    }
  }

  async doctor(_options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const health = await kernel.health()
      const failed = health.checks.filter((check) => check.status === "fail")
      return {
        code: failed.length === 0 ? 0 : 2,
        message:
          failed.length === 0
            ? `Studio is ${health.status} (${health.capabilities.length} capability(ies) enabled).`
            : `Diagnostic failed: ${failed.map((check) => check.name).join(", ")}.`,
        data: health,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async capabilities(_options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const config = await this.config()
      const enabled = new Set(enabledCapabilities(config))
      const data = CAPABILITY_DEFINITIONS.map((definition) => ({
        id: definition.id,
        code: definition.code,
        label: definition.label,
        requires: definition.requires,
        implemented: definition.implemented,
        enabled: enabled.has(definition.id),
      }))
      return {code: 0, data}
    } catch (error) {
      return failure(error)
    }
  }

  async serve(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const config = await this.config()
      const kernel = new StudioKernel(config, {workdir: this.workdir})
      StudioRuntime.use(kernel)
      const port = options.port === undefined ? 5711 : Number(options.port)
      if (!Number.isInteger(port) || port < 1 || port > 65_535) {
        throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "port", value: options.port})
      }
      const host = String(options.host ?? "127.0.0.1")
      const assetsDirectory = resolveAssetsDirectory(config, this.workdir)
      const basePath = config.basePath

      const serveAsset = (relative: string): Response => {
        const root = path.resolve(assetsDirectory)
        const requested = path.resolve(root, relative || "index.html")
        if (requested !== root && !requested.startsWith(`${root}${path.sep}`)) {
          return new Response("Forbidden", {status: 403, headers: securityHeaders()})
        }
        let target = requested
        if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) target = path.join(root, "index.html")
        if (!fs.existsSync(target)) {
          return new Response(missingAssetsPage(basePath, assetsDirectory), {
            status: 503,
            headers: {"Content-Type": "text/html; charset=utf-8", ...securityHeaders()},
          })
        }
        const extension = path.extname(target).toLowerCase()
        const indexFile = path.join(root, "index.html")
        const immutable = target !== indexFile
        const headers = {
          "Content-Type": CONTENT_TYPES[extension] ?? "application/octet-stream",
          "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
          ...securityHeaders(),
        }
        if (target === indexFile) {
          // Injecting <base> keeps deep links and lazy chunks relative to the
          // configured base path without rebuilding the SPA.
          const html = fs.readFileSync(target, "utf8")
          const baseHref = basePath === "/" ? "/" : `${basePath}/`
          const tag = `<base href="${baseHref}">`
          const injected = /<head>/i.test(html) ? html.replace(/<head>/i, `<head>${tag}`) : `${tag}${html}`
          return new Response(injected, {headers})
        }
        return new Response(Bun.file(target), {headers})
      }

      const server = Bun.serve({
        port,
        hostname: host,
        development: false,
        fetch: async (request) => {
          const url = new URL(request.url)
          if (request.method !== "GET" && request.method !== "HEAD") {
            return new Response("Method not allowed", {
              status: 405,
              headers: {"Content-Type": "text/plain; charset=utf-8", ...securityHeaders()},
            })
          }
          let pathname: string
          try {
            pathname = decodeURIComponent(url.pathname)
          } catch {
            return new Response("Bad request", {status: 400, headers: securityHeaders()})
          }
          if (pathname !== basePath && !pathname.startsWith(`${basePath}/`)) {
            return new Response(`Not found. Studio is mounted at ${basePath}.`, {
              status: 404,
              headers: {"Content-Type": "text/plain; charset=utf-8", ...securityHeaders()},
            })
          }
          const relative = pathname.slice(basePath.length).replace(/^\/+/, "")
          if (relative === "api/health" || relative === "api/health/") {
            return new Response(JSON.stringify(await kernel.health()), {
              status: 200,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
                ...securityHeaders(),
              },
            })
          }
          return serveAsset(relative)
        },
      })

      const data: ServeHandle = {
        port: server.port ?? port,
        host,
        url: `http://${host}:${server.port ?? port}${basePath}`,
        basePath,
      }
      return {
        code: 0,
        message: `Studio is available at ${data.url}`,
        data,
      }
    } catch (error) {
      if (error instanceof Error && /EADDRINUSE|address already in use/i.test(error.message)) {
        return failure(new StudioError(STUDIO_ERRORS.PORT_IN_USE, {message: error.message}))
      }
      return failure(error)
    }
  }
}

export {STUDIO_VERSION}
