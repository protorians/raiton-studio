import fs from "node:fs"
import path from "node:path"
import {MemoryDatabaseAdapter} from "../adapters/memory/database.ts"
import {
  enabledCapabilities,
  loadStudioConfig,
  normalizeCapability,
  resolveAssetsDirectory,
  resolveStudioConfig,
  writeStudioConfig,
} from "../config.ts"
import {STUDIO_ERRORS, StudioError, toStudioError} from "../errors.ts"
import {type StudioServerHandle, startStudioServer} from "../http/server.ts"
import {StudioKernel, StudioRuntime} from "../kernel.ts"
import {renderArchitectureHtml} from "../services/architecture-render.ts"
import {runDiagnostics} from "../services/diagnostics.ts"
import {detectProjectOrm} from "../services/orm-detection.ts"
import {
  ALL_STUDIO_SCOPES,
  CAPABILITY_DEFINITIONS,
  CAPABILITY_FLAGS,
  CONFIG_FILE,
  STUDIO_VERSION,
  type StudioCapabilityConfig,
  type StudioCapabilityId,
  type StudioConfigInput,
  type StudioPrincipal,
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
  stop?: () => void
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

function cliPrincipal(actorId = "cli"): StudioPrincipal {
  return {actorId, tenantId: null, scopes: [...ALL_STUDIO_SCOPES]}
}

export class StudioCliService {
  constructor(private readonly workdir: string = process.cwd()) {}

  async config(): Promise<ReturnType<typeof resolveStudioConfig>> {
    return loadStudioConfig(this.workdir)
  }

  async kernel(input?: StudioConfigInput, options: {database?: boolean} = {}): Promise<StudioKernel> {
    const config = resolveStudioConfig(input ?? (await this.config()))
    const detected = await detectProjectOrm()
    const database =
      options.database === false
        ? null
        : new MemoryDatabaseAdapter({
            orm: detected.orm ?? "sql",
            connectionEnv: detected.connectionEnv,
            dialect: detected.dialect,
            tables: [],
            rows: {},
          })
    const kernel = new StudioKernel(config, {
      workdir: this.workdir,
      database,
      architectureManifest: async () => {
        try {
          const {generateManifest} = await import("raiton/manifest")
          return generateManifest({workdir: this.workdir, refresh: true}) as unknown as Record<string, any>
        } catch {
          return null
        }
      },
    })
    this.loadDeclarativeSeeds(kernel)
    StudioRuntime.use(kernel)
    return kernel
  }

  private loadDeclarativeSeeds(kernel: StudioKernel): void {
    const file = path.resolve(this.workdir, "studio.seeds.json")
    if (!fs.existsSync(file)) return
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8")) as {packs?: Array<Record<string, any>>}
      const packs = Array.isArray(raw.packs) ? raw.packs : []
      for (const pack of packs) {
        if (typeof pack.id !== "string" || !pack.id) continue
        kernel.registerSeed({
          pack: {
            id: pack.id,
            version: typeof pack.version === "string" ? pack.version : "1.0.0",
            environments: Array.isArray(pack.environments) ? pack.environments.map(String) : ["development", "test"],
            requires: Array.isArray(pack.requires) ? pack.requires.map(String) : [],
            checksum: typeof pack.checksum === "string" ? pack.checksum : `${pack.id}@${pack.version ?? "1.0.0"}`,
            lastRun: null,
          },
          apply: () => ({inserted: Array.isArray(pack.records) ? pack.records.length : 0}),
        })
      }
    } catch (error) {
      throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
        file: "studio.seeds.json",
        message: error instanceof Error ? error.message : String(error),
      })
    }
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
      const migrationPlan = [
        {
          id: "001",
          name: "studio-foundation",
          pending: false,
        },
      ]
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
          migrations: migrationPlan,
          adapter: {name: "memory", version: STUDIO_VERSION},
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
      const diagnostics = runDiagnostics({
        health,
        environment: kernel.services.environment,
        adapter: {name: "memory", version: STUDIO_VERSION},
      })
      return {
        code: diagnostics.healthy ? 0 : 2,
        message: diagnostics.healthy
          ? `Studio is ${diagnostics.status} (${diagnostics.activeCapabilities.length} capability(ies) enabled).`
          : `Diagnostic failed: ${diagnostics.checks
              .filter((check) => check.status === "fail")
              .map((check) => check.name)
              .join(", ")}.`,
        data: {
          ...health,
          diagnostics,
        },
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
      const kernel = await this.kernel()
      const handle = startStudioServer(kernel, {
        port: options.port === undefined ? 5711 : Number(options.port),
        host: options.host === undefined ? "127.0.0.1" : String(options.host),
      })
      const data: ServeHandle = {
        port: handle.port,
        host: handle.host,
        url: handle.url,
        basePath: handle.basePath,
        stop: handle.stop,
      }
      return {
        code: 0,
        message: `Studio is available at ${data.url}`,
        data,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async seed(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const pack = options.pack ?? options.id
      if (!pack) {
        return {
          code: 1,
          message: "A seed pack is required (--pack <id>).",
        }
      }
      const result = await kernel.services.seeds.apply(
        String(pack),
        {
          confirmation: Boolean(options.confirm) || Boolean(options.confirmation),
          environment: options.environment ? String(options.environment) : undefined,
          dryRun: Boolean(options.dryRun),
        },
        cliPrincipal(options.actor ? String(options.actor) : "cli"),
      )
      return {
        code: 0,
        message: `${result.dryRun ? "Dry-run" : "Applied"} seed pack ${pack} (${result.inserted} record(s)).`,
        data: result,
      }
    } catch (error) {
      return failure(error)
    }
  }

  async map(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      if (!kernel.config.capabilities.architecture) {
        throw new StudioError(STUDIO_ERRORS.CAPABILITY_DISABLED, {capability: "architecture"})
      }
      const principal = cliPrincipal(options.actor ? String(options.actor) : "cli")
      const format = String(options.format ?? "html").toLowerCase()
      if (!["html", "json", "diagram"].includes(format)) {
        throw new StudioError(STUDIO_ERRORS.VALIDATION, {
          field: "format",
          value: format,
          hint: "Expected html, json or diagram.",
        })
      }
      const rootDir = options.root ? String(options.root) : undefined
      const title = options.title ? String(options.title) : undefined
      const outputDefault =
        format === "html"
          ? "architecture-map.html"
          : format === "diagram"
            ? "architecture.diagram.json"
            : "architecture-map.json"
      const relativeOutput = options.out ? String(options.out) : outputDefault
      const outputPath = path.resolve(this.workdir, relativeOutput)
      const base = path.resolve(this.workdir)
      if (outputPath !== base && !outputPath.startsWith(`${base}${path.sep}`)) {
        throw new StudioError(STUDIO_ERRORS.VALIDATION, {
          field: "out",
          value: relativeOutput,
          hint: "The output path must stay inside the project directory.",
        })
      }
      const graph = await kernel.services.architecture.map(principal, {title, rootDir})
      let content: string
      if (format === "html") {
        content = renderArchitectureHtml(graph, {
          title,
          output: path.basename(outputPath),
        })
        await kernel.services.audit.record({
          action: "architecture.export",
          target: "html",
          actorId: principal.actorId,
          after: {format, nodes: graph.stats.nodes, edges: graph.stats.edges, source: graph.source},
        })
      } else if (format === "diagram") {
        content = `${JSON.stringify(
          await kernel.services.architecture.diagram(principal, {title, rootDir, output: path.basename(outputPath)}),
          null,
          2,
        )}\n`
        await kernel.services.audit.record({
          action: "architecture.export",
          target: "diagram",
          actorId: principal.actorId,
          after: {format, nodes: graph.stats.nodes, edges: graph.stats.edges, source: graph.source},
        })
      } else {
        content = `${JSON.stringify(graph, null, 2)}\n`
        await kernel.services.audit.record({
          action: "architecture.export",
          target: "json",
          actorId: principal.actorId,
          after: {format, nodes: graph.stats.nodes, edges: graph.stats.edges, source: graph.source},
        })
      }
      fs.mkdirSync(path.dirname(outputPath), {recursive: true})
      fs.writeFileSync(outputPath, content, "utf8")
      const relative = path.relative(this.workdir, outputPath).split(path.sep).join("/")
      return {
        code: 0,
        message: `Architecture map written to ${relative} (${graph.stats.nodes} node(s), ${graph.stats.edges} edge(s)).`,
        data: {
          format,
          output: relative,
          stats: graph.stats,
          source: graph.source,
          title: graph.title,
          warnings: graph.warnings,
        },
      }
    } catch (error) {
      return failure(error)
    }
  }

  async hub(options: Record<string, any> = {}): Promise<CliResult> {
    try {
      const kernel = await this.kernel()
      const summary = await kernel.services.hubHealth.summary(Boolean(options.force))
      return {
        code: 0,
        message: `${summary.length} project(s) registered.`,
        data: {projects: summary},
      }
    } catch (error) {
      return failure(error)
    }
  }
}

export {STUDIO_VERSION}
