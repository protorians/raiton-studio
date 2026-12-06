/**
 * Public domain model for `@raiton/studio`.
 *
 * The module is contract-driven: capabilities gate every route, command, MCP
 * tool and UI view. A capability that is disabled mounts nothing.
 */

export const STUDIO_NAME = "@raiton/studio"
export const STUDIO_VERSION = "0.1.0-beta.1"
export const CONTRACT_VERSION = "1.0.0"
export const CONFIG_VERSION = 1
export const CONFIG_FILE = "raiton-studio.config.json"

export const CAPABILITIES = [
  "crud",
  "data-explorer",
  "inspectors",
  "playground",
  "agent-console",
  "seeds",
  "pipelines",
  "debug-tools",
  "observability",
  "database",
  "hub",
] as const

export type StudioCapabilityId = (typeof CAPABILITIES)[number]

export type StudioLocale = "en" | "zh-CN" | "hi" | "es" | "fr"

export const LOCALES: readonly StudioLocale[] = ["en", "zh-CN", "hi", "es", "fr"]

export type StudioAuthMode = "bearer" | "loopback"

export interface StudioCapabilityConfig {
  crud: boolean
  dataExplorer: boolean
  inspectors: boolean
  playground: boolean
  agentConsole: boolean
  seeds: boolean
  pipelines: boolean
  debugTools: boolean
  observability: boolean
  database: boolean
  hub: boolean
}

export type StudioCapabilityFlag = keyof StudioCapabilityConfig

export const CAPABILITY_FLAGS: Record<StudioCapabilityId, StudioCapabilityFlag> = {
  crud: "crud",
  "data-explorer": "dataExplorer",
  inspectors: "inspectors",
  playground: "playground",
  "agent-console": "agentConsole",
  seeds: "seeds",
  pipelines: "pipelines",
  "debug-tools": "debugTools",
  observability: "observability",
  database: "database",
  hub: "hub",
}

export interface StudioCapabilityDefinition {
  id: StudioCapabilityId
  code: string
  flag: StudioCapabilityFlag
  label: string
  requires: readonly StudioCapabilityId[]
  implemented: boolean
  aliases: readonly string[]
}

export const CAPABILITY_DEFINITIONS: readonly StudioCapabilityDefinition[] = [
  {
    id: "crud",
    code: "crud",
    flag: "crud",
    label: "Generated CRUD",
    requires: [],
    implemented: true,
    aliases: ["admin", "resources"],
  },
  {
    id: "data-explorer",
    code: "data-explorer",
    flag: "dataExplorer",
    label: "Data explorer",
    requires: ["crud"],
    implemented: true,
    aliases: ["dataExplorer", "data_explorer", "explorer"],
  },
  {
    id: "inspectors",
    code: "inspectors",
    flag: "inspectors",
    label: "Queue and event inspectors",
    requires: ["crud"],
    implemented: true,
    aliases: ["queues", "events"],
  },
  {
    id: "playground",
    code: "playground",
    flag: "playground",
    label: "Command and route playground",
    requires: ["crud"],
    implemented: true,
    aliases: ["console"],
  },
  {
    id: "agent-console",
    code: "agent-console",
    flag: "agentConsole",
    label: "Agent console",
    requires: ["playground"],
    implemented: true,
    aliases: ["agentConsole", "agent_console", "agents"],
  },
  {
    id: "seeds",
    code: "seeds",
    flag: "seeds",
    label: "Seed data sets",
    requires: ["crud"],
    implemented: true,
    aliases: ["fixtures", "demo"],
  },
  {
    id: "pipelines",
    code: "pipelines",
    flag: "pipelines",
    label: "Contract and request pipelines",
    requires: ["crud"],
    implemented: false,
    aliases: ["graph", "routes"],
  },
  {
    id: "debug-tools",
    code: "debug-tools",
    flag: "debugTools",
    label: "Visual debug tools",
    requires: ["crud"],
    implemented: false,
    aliases: ["debugTools", "debug_tools", "debug"],
  },
  {
    id: "observability",
    code: "observability",
    flag: "observability",
    label: "In-memory observability",
    requires: ["crud"],
    implemented: false,
    aliases: ["metrics", "performance"],
  },
  {
    id: "database",
    code: "database",
    flag: "database",
    label: "Project database explorer",
    requires: ["crud"],
    implemented: false,
    aliases: ["sql", "db"],
  },
  {
    id: "hub",
    code: "hub",
    flag: "hub",
    label: "Multi-project hub",
    requires: [],
    implemented: false,
    aliases: ["projects", "catalog"],
  },
]

export const CAPABILITY_BY_ID: Record<StudioCapabilityId, StudioCapabilityDefinition> = Object.fromEntries(
  CAPABILITY_DEFINITIONS.map((definition) => [definition.id, definition]),
) as Record<StudioCapabilityId, StudioCapabilityDefinition>

export const CAPABILITY_BY_CODE: Record<string, StudioCapabilityDefinition> = Object.fromEntries(
  CAPABILITY_DEFINITIONS.flatMap((definition) => [
    [definition.code, definition],
    [definition.id, definition],
    ...definition.aliases.map((alias) => [alias.toLowerCase(), definition]),
  ]),
)

/**
 * Capabilities whose foundation contract is delivered by this release. A
 * capability listed as implemented can still gain views and actions over time;
 * an unimplemented capability is rejected unless planning mode is explicit.
 */
export const IMPLEMENTED_CAPABILITIES: readonly StudioCapabilityId[] = CAPABILITY_DEFINITIONS.filter(
  (definition) => definition.implemented,
).map((definition) => definition.id)

export interface StudioObservabilityConfig {
  scrapeIntervalMs: number
  historyMinutes: number
}

export interface StudioDatabaseConfig {
  source: "project-orm"
  readOnly: boolean
  allowWrite: boolean
  maxRows: number
  timeoutMs: number
}

export interface StudioDebugConfig {
  baseUrl: string | null
}

export interface StudioUiConfig {
  defaultLocale: StudioLocale
  locales: StudioLocale[]
}

export interface StudioAssetsConfig {
  directory: string
}

export interface StudioAuthConfig {
  mode: StudioAuthMode
}

export interface StudioConfig {
  enabled: boolean
  basePath: string
  auth: StudioAuthConfig
  capabilities: StudioCapabilityConfig
  observability: StudioObservabilityConfig
  database: StudioDatabaseConfig
  debug: StudioDebugConfig
  ui: StudioUiConfig
  assets: StudioAssetsConfig
}

export interface StudioConfigInput {
  enabled?: boolean
  basePath?: string
  auth?: Partial<StudioAuthConfig>
  capabilities?: Partial<StudioCapabilityConfig>
  observability?: Partial<StudioObservabilityConfig>
  database?: Partial<StudioDatabaseConfig>
  debug?: Partial<StudioDebugConfig>
  ui?: Partial<Omit<StudioUiConfig, "locales">> & {locales?: StudioLocale[]}
  assets?: Partial<StudioAssetsConfig>
}

export type StudioCheckStatus = "pass" | "warn" | "fail"

export interface StudioCheck {
  name: string
  status: StudioCheckStatus
  message: string
  remediation?: string
}

export interface StudioHealthReport {
  status: "healthy" | "degraded" | "unhealthy"
  enabled: boolean
  version: string
  contractVersion: string
  basePath: string
  capabilities: StudioCapabilityId[]
  assets: {
    directory: string
    available: boolean
  }
  checks: StudioCheck[]
}

export interface StudioEventContext {
  tenantId?: string
  actorId?: string
  correlationId?: string
}
