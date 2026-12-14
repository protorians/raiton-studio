import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS, StudioError} from "./errors.ts"
import {
  CAPABILITIES,
  CAPABILITY_BY_CODE,
  CAPABILITY_DEFINITIONS,
  CAPABILITY_FLAGS,
  CONFIG_FILE,
  CONFIG_VERSION,
  IMPLEMENTED_CAPABILITIES,
  LOCALES,
  type StudioAuthConfig,
  type StudioCapabilityConfig,
  type StudioCapabilityFlag,
  type StudioCapabilityId,
  type StudioConfig,
  type StudioConfigInput,
  type StudioLocale,
} from "./types.ts"

export const DEFAULT_BASE_PATH = "/studio"
export const DEFAULT_ASSETS_DIRECTORY = "dist/ui"

/**
 * Built UI assets shipped inside the npm package.
 *
 * `dist/ui` is the only built artifact: it is produced from `ui/` before
 * publishing and installed next to this source file. Consumers never have to
 * build the SPA themselves, and contributors run `bun run build:ui` in the
 * package repository.
 */
export const SHIPPED_ASSETS_DIRECTORY = path.resolve(import.meta.dir, "..", DEFAULT_ASSETS_DIRECTORY)

export const DEFAULT_STUDIO_CAPABILITIES: StudioCapabilityConfig = {
  crud: true,
  dataExplorer: true,
  inspectors: true,
  playground: true,
  agentConsole: false,
  seeds: true,
  pipelines: false,
  debugTools: false,
  observability: false,
  database: false,
  hub: false,
  architecture: false,
}

export function defaultStudioConfig(env: NodeJS.ProcessEnv = process.env): StudioConfig {
  return {
    enabled: env.NODE_ENV !== "production",
    basePath: DEFAULT_BASE_PATH,
    auth: {mode: "bearer"},
    capabilities: {...DEFAULT_STUDIO_CAPABILITIES},
    observability: {
      scrapeIntervalMs: 5_000,
      historyMinutes: 15,
    },
    database: {
      source: "project-orm",
      readOnly: true,
      allowWrite: false,
      maxRows: 1_000,
      timeoutMs: 5_000,
    },
    debug: {baseUrl: null},
    architecture: {rootDir: ".", maxFiles: 4_000},
    ui: {
      defaultLocale: "en",
      locales: [...LOCALES],
    },
    assets: {directory: DEFAULT_ASSETS_DIRECTORY},
  }
}

function invalid(field: string, value: unknown, hint?: string): never {
  throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field, value, hint})
}

function isPlainObject(value: unknown): value is Record<string, any> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function mergeDefined<T extends Record<string, any>>(base: T, patch?: Record<string, any>): T {
  const result: Record<string, any> = {...base}
  if (!patch) return result as T
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    if (isPlainObject(value) && isPlainObject(base[key])) {
      result[key] = mergeDefined(base[key], value)
    } else {
      result[key] = value
    }
  }
  return result as T
}

function parseBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined || value.trim() === "") return undefined
  const normalized = value.trim().toLowerCase()
  if (["1", "true", "yes", "on"].includes(normalized)) return true
  if (["0", "false", "no", "off"].includes(normalized)) return false
  return undefined
}

function assertInteger(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    invalid(field, value, `Expected an integer between ${min} and ${max}.`)
  }
  return value
}

export function normalizeCapability(input: unknown): StudioCapabilityId {
  const raw = String(input ?? "")
    .trim()
    .toLowerCase()
  if (!raw) throw new StudioError(STUDIO_ERRORS.CAPABILITY_UNKNOWN, {capability: input})
  const definition =
    CAPABILITY_BY_CODE[raw] ??
    CAPABILITY_DEFINITIONS.find((entry) => entry.aliases.some((alias) => alias.toLowerCase() === raw))
  if (!definition) {
    throw new StudioError(STUDIO_ERRORS.CAPABILITY_UNKNOWN, {
      capability: input,
      available: CAPABILITIES,
    })
  }
  return definition.id
}

export function normalizeBasePath(input: unknown): string {
  if (typeof input !== "string" || !input.trim()) invalid("basePath", input)
  let base = input.trim()
  if (!base.startsWith("/")) invalid("basePath", input, "The base path must start with '/'.")
  if (base.includes("?") || base.includes("#") || base.includes("\\")) {
    invalid("basePath", input, "The base path cannot contain a query, a fragment or a backslash.")
  }
  if (base.includes("//")) invalid("basePath", input, "The base path cannot contain an empty segment.")
  if (base.split("/").some((segment) => segment === ".." || segment === ".")) {
    invalid("basePath", input, "The base path cannot contain relative segments.")
  }
  while (base.length > 1 && base.endsWith("/")) base = base.slice(0, -1)
  return base
}

function resolveCapabilities(input?: Partial<StudioCapabilityConfig>, env?: NodeJS.ProcessEnv): StudioCapabilityConfig {
  if (input !== undefined && !isPlainObject(input)) invalid("capabilities", input)
  const knownFlags = new Set<StudioCapabilityFlag>(Object.values(CAPABILITY_FLAGS))
  for (const key of Object.keys(input ?? {})) {
    if (!knownFlags.has(key as StudioCapabilityFlag)) {
      throw new StudioError(STUDIO_ERRORS.CAPABILITY_UNKNOWN, {capability: key, available: [...knownFlags]})
    }
  }

  const capabilities: StudioCapabilityConfig = {...DEFAULT_STUDIO_CAPABILITIES, ...(input ?? {})}

  const envValue = env?.STUDIO_CAPABILITIES?.trim()
  if (envValue) {
    for (const flag of knownFlags) capabilities[flag] = false
    for (const entry of envValue
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)) {
      const id = normalizeCapability(entry)
      capabilities[CAPABILITY_FLAGS[id]] = true
    }
  }

  for (const definition of CAPABILITY_DEFINITIONS) {
    if (!capabilities[definition.flag]) continue
    for (const dependency of definition.requires) {
      if (!capabilities[CAPABILITY_FLAGS[dependency]]) {
        throw new StudioError(STUDIO_ERRORS.CAPABILITY_DEPENDENCY, {
          capability: definition.id,
          missing: dependency,
          hint: `Enable "${dependency}" before "${definition.id}".`,
        })
      }
    }
  }

  return capabilities
}

export function enabledCapabilities(config: StudioConfig): StudioCapabilityId[] {
  return CAPABILITIES.filter((capability) => config.capabilities[CAPABILITY_FLAGS[capability]])
}

export function capabilityEnabled(config: StudioConfig, capability: StudioCapabilityId | string): boolean {
  const id = normalizeCapability(capability)
  return config.capabilities[CAPABILITY_FLAGS[id]]
}

export function resolveStudioConfig(
  input: StudioConfigInput = {},
  options: {env?: NodeJS.ProcessEnv} = {},
): StudioConfig {
  if (!isPlainObject(input)) invalid("config", input)
  const env = options.env ?? process.env
  const defaults = defaultStudioConfig(env)

  const enabled = input.enabled ?? parseBoolean(env.STUDIO_ENABLED) ?? defaults.enabled
  if (typeof enabled !== "boolean") invalid("enabled", enabled)

  const basePath = normalizeBasePath(input.basePath ?? env.STUDIO_BASE_PATH ?? defaults.basePath)

  const envAuthMode = env.STUDIO_AUTH_MODE?.trim().toLowerCase()
  const auth = mergeDefined(defaults.auth, {
    ...(input.auth?.mode === undefined && envAuthMode ? {mode: envAuthMode as StudioAuthConfig["mode"]} : {}),
    ...(input.auth ?? {}),
  })
  if (auth.mode !== "bearer" && auth.mode !== "loopback") invalid("auth.mode", auth.mode)
  if (auth.mode === "loopback" && env.NODE_ENV === "production") {
    invalid("auth.mode", auth.mode, "The loopback auth bypass is forbidden in production.")
  }

  const capabilities = resolveCapabilities(input.capabilities, env)

  const observability = mergeDefined(defaults.observability, input.observability)
  assertInteger(observability.scrapeIntervalMs, "observability.scrapeIntervalMs", 1_000, 60_000)
  assertInteger(observability.historyMinutes, "observability.historyMinutes", 1, 1_440)

  const database = mergeDefined(defaults.database, input.database)
  if (database.source !== "project-orm") invalid("database.source", database.source)
  if (typeof database.readOnly !== "boolean") invalid("database.readOnly", database.readOnly)
  if (typeof database.allowWrite !== "boolean") invalid("database.allowWrite", database.allowWrite)
  if (database.allowWrite && database.readOnly) {
    invalid("database.allowWrite", database.allowWrite, "Writes require database.readOnly = false.")
  }
  assertInteger(database.maxRows, "database.maxRows", 1, 10_000)
  assertInteger(database.timeoutMs, "database.timeoutMs", 100, 60_000)

  const debug = mergeDefined(defaults.debug, input.debug)
  if (debug.baseUrl !== null) {
    if (typeof debug.baseUrl !== "string" || !debug.baseUrl.trim()) invalid("debug.baseUrl", debug.baseUrl)
    try {
      const parsed = new URL(debug.baseUrl)
      if (!["http:", "https:"].includes(parsed.protocol)) invalid("debug.baseUrl", debug.baseUrl)
    } catch {
      invalid("debug.baseUrl", debug.baseUrl, "Expected an absolute http(s) URL.")
    }
  }

  const architecture = mergeDefined(defaults.architecture, input.architecture)
  if (
    typeof architecture.rootDir !== "string" ||
    !architecture.rootDir.trim() ||
    architecture.rootDir.includes("\0") ||
    architecture.rootDir.includes("\\") ||
    path.isAbsolute(architecture.rootDir)
  ) {
    invalid("architecture.rootDir", architecture.rootDir, "Expected a relative directory inside the project.")
  }
  const rootSegments = architecture.rootDir.replace(/\\/g, "/").split("/")
  if (rootSegments.some((segment) => segment === "..")) {
    invalid("architecture.rootDir", architecture.rootDir, "The directory cannot escape the project root.")
  }
  assertInteger(architecture.maxFiles, "architecture.maxFiles", 1, 100_000)

  const ui = mergeDefined(defaults.ui, input.ui)
  if (!Array.isArray(ui.locales) || ui.locales.length === 0) invalid("ui.locales", ui.locales)
  const locales: StudioLocale[] = []
  for (const locale of ui.locales) {
    if (!(LOCALES as readonly string[]).includes(locale)) invalid("ui.locales", locale)
    if (!locales.includes(locale)) locales.push(locale)
  }
  if (!(LOCALES as readonly string[]).includes(ui.defaultLocale) || !locales.includes(ui.defaultLocale)) {
    invalid("ui.defaultLocale", ui.defaultLocale, "The default locale must be listed in ui.locales.")
  }

  const assets = mergeDefined(defaults.assets, input.assets)
  if (typeof assets.directory !== "string" || !assets.directory.trim() || assets.directory.includes("\0")) {
    invalid("assets.directory", assets.directory)
  }

  return {
    enabled,
    basePath,
    auth,
    capabilities,
    observability,
    database,
    debug,
    architecture: {rootDir: architecture.rootDir, maxFiles: architecture.maxFiles},
    ui: {defaultLocale: ui.defaultLocale, locales},
    assets: {directory: assets.directory},
  }
}

export function resolveAssetsDirectory(config: StudioConfig, workdir: string = process.cwd()): string {
  if (path.isAbsolute(config.assets.directory)) return config.assets.directory

  const resolved = path.resolve(workdir, config.assets.directory)
  if (hasBuiltAssets(resolved)) return resolved

  // The default value is the package's own build output. When the working
  // directory has no custom build, fall back to the SPA shipped in the npm
  // package instead of reporting the consumer's project as broken.
  if (config.assets.directory === DEFAULT_ASSETS_DIRECTORY) return SHIPPED_ASSETS_DIRECTORY

  return resolved
}

function hasBuiltAssets(directory: string): boolean {
  return fs.existsSync(path.join(directory, "index.html"))
}

export function loadStudioConfig(workdir: string = process.cwd(), env: NodeJS.ProcessEnv = process.env): StudioConfig {
  const target = path.resolve(workdir, CONFIG_FILE)
  if (!fs.existsSync(target)) return resolveStudioConfig({}, {env})
  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(target, "utf8"))
  } catch (error) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
      file: CONFIG_FILE,
      message: error instanceof Error ? error.message : String(error),
      hint: "Fix the JSON syntax or remove the file.",
    })
  }
  const payload = isPlainObject(raw) && isPlainObject(raw.studio) ? raw.studio : raw
  if (!isPlainObject(payload)) invalid(CONFIG_FILE, payload)
  return resolveStudioConfig(payload as StudioConfigInput, {env})
}

export interface WriteStudioConfigOptions {
  force?: boolean
  dryRun?: boolean
}

export function writeStudioConfig(
  workdir: string,
  config: StudioConfig,
  options: WriteStudioConfigOptions = {},
): string {
  const target = path.resolve(workdir, CONFIG_FILE)
  if (fs.existsSync(target) && !options.force) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
      file: CONFIG_FILE,
      hint: "Use --force to replace the existing configuration.",
    })
  }
  if (options.dryRun) return target
  fs.mkdirSync(path.dirname(target), {recursive: true})
  fs.writeFileSync(target, `${JSON.stringify({version: CONFIG_VERSION, studio: config}, null, 2)}\n`, "utf8")
  return target
}

export {CONFIG_FILE, CONFIG_VERSION, IMPLEMENTED_CAPABILITIES}
