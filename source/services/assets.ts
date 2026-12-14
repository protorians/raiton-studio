import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS} from "../errors.ts"
import {jsonHeaders, securityHeaders} from "./security.ts"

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

export function missingAssetsPage(basePath: string, assetsDirectory: string): string {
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

export class AssetsService {
  constructor(
    private readonly directory: string,
    private readonly basePath: string,
  ) {}

  get available(): boolean {
    return fs.existsSync(path.join(this.directory, "index.html"))
  }

  /**
   * Serves an asset relative to the asset root. Unknown extensions under a
   * deep link fall back to the SPA index; missing builds return 503.
   */
  serve(relative: string, options: {html?: boolean} = {}): Response {
    const root = path.resolve(this.directory)
    let decoded: string
    try {
      decoded = decodeURIComponent(relative)
    } catch {
      return new Response("Bad request", {status: 400, headers: securityHeaders()})
    }
    if (decoded.includes("\0") || decoded.includes("\\")) {
      return new Response("Forbidden", {status: 403, headers: securityHeaders()})
    }
    const requested = path.resolve(root, decoded || "index.html")
    if (requested !== root && !requested.startsWith(`${root}${path.sep}`)) {
      return new Response(
        JSON.stringify({
          error: true,
          code: STUDIO_ERRORS.ASSETS_FORBIDDEN.code,
          status: 403,
          message: STUDIO_ERRORS.ASSETS_FORBIDDEN.message,
        }),
        {status: 403, headers: jsonHeaders()},
      )
    }
    const indexFile = path.join(root, "index.html")
    if (!fs.existsSync(indexFile)) {
      return new Response(missingAssetsPage(this.basePath, this.directory), {
        status: 503,
        headers: {"Content-Type": "text/html; charset=utf-8", ...securityHeaders()},
      })
    }
    let target = requested
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = indexFile
    }
    const extension = path.extname(target).toLowerCase()
    const isIndex = target === indexFile
    const headers: Record<string, string> = {
      "Content-Type": CONTENT_TYPES[extension] ?? "application/octet-stream",
      "Cache-Control": isIndex ? "no-cache" : "public, max-age=31536000, immutable",
      ...securityHeaders(),
    }
    if (isIndex) {
      const html = fs.readFileSync(target, "utf8")
      const baseHref = this.basePath === "/" ? "/" : `${this.basePath}/`
      const tag = `<base href="${baseHref}">`
      const injected = /<head>/i.test(html) ? html.replace(/<head>/i, `<head>${tag}`) : `${tag}${html}`
      return new Response(injected, {headers})
    }
    return new Response(Bun.file(target), {headers})
  }
}
