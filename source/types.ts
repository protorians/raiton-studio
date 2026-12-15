/**
 * Public domain model for `@raiton/studio`.
 *
 * The module is contract-driven: capabilities gate every route, command, MCP
 * tool and UI view. A capability that is disabled mounts nothing.
 */

export const STUDIO_NAME = "@raiton/studio"
export const STUDIO_VERSION = "0.4.0"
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
  "architecture",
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
  architecture: boolean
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
  architecture: "architecture",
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
    implemented: true,
    aliases: ["graph", "routes"],
  },
  {
    id: "debug-tools",
    code: "debug-tools",
    flag: "debugTools",
    label: "Visual debug tools",
    requires: ["crud"],
    implemented: true,
    aliases: ["debugTools", "debug_tools", "debug"],
  },
  {
    id: "observability",
    code: "observability",
    flag: "observability",
    label: "In-memory observability",
    requires: ["crud"],
    implemented: true,
    aliases: ["metrics", "performance"],
  },
  {
    id: "database",
    code: "database",
    flag: "database",
    label: "Project database explorer",
    requires: ["crud"],
    implemented: true,
    aliases: ["sql", "db"],
  },
  {
    id: "hub",
    code: "hub",
    flag: "hub",
    label: "Multi-project hub",
    requires: [],
    implemented: true,
    aliases: ["projects", "catalog"],
  },
  {
    id: "architecture",
    code: "architecture",
    flag: "architecture",
    label: "Architecture map",
    requires: [],
    implemented: true,
    aliases: ["architecture-map", "archify", "mapper", "map", "arch"],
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

export interface StudioArchitectureConfig {
  rootDir: string
  maxFiles: number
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
  architecture: StudioArchitectureConfig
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
  architecture?: Partial<StudioArchitectureConfig>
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
  auth: StudioAuthConfig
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

/** Stable permission scopes exposed by Studio. */
export const STUDIO_SCOPES = {
  read: "studio:read",
  query: "studio:query",
  inspect: "studio:inspect",
  playground: "studio:playground",
  replay: "studio:replay",
  seed: "studio:seed",
  admin: "studio:admin",
  dbRead: "studio:db:read",
  dbWrite: "studio:db:write",
} as const

export type StudioScope = (typeof STUDIO_SCOPES)[keyof typeof STUDIO_SCOPES]

export const ALL_STUDIO_SCOPES: readonly StudioScope[] = Object.values(STUDIO_SCOPES)

export interface StudioPrincipal {
  actorId: string
  tenantId?: string | null
  scopes: readonly string[]
  displayName?: string
}

export interface StudioSession {
  actorId: string
  tenantId: string | null
  scopes: string[]
  capabilities: StudioCapabilityId[]
  locale: StudioLocale
  basePath: string
}

export interface StudioFilter {
  field: string
  operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "in"
  value: unknown
}

export interface StudioSort {
  field: string
  direction: "asc" | "desc"
}

export interface SavedView {
  id: string
  resourceId: string
  name: string
  columns: string[]
  filters: StudioFilter[]
  sort: StudioSort[]
  ownerId: string
  tenantId?: string | null
  shared: boolean
  createdAt: string
}

export interface ResourceAction {
  name: string
  kind: "list" | "read" | "create" | "update" | "delete" | "custom"
  label?: string
  scope?: string
  handler?: string
}

export interface StudioResource {
  id: string
  module: string
  name: string
  label: string
  readOnly: boolean
  actions: ResourceAction[]
  permissions: string[]
  schema?: Record<string, any>
}

export interface StudioManifest {
  schemaVersion: string
  framework?: Record<string, unknown>
  resources: StudioResource[]
  routes: Array<Record<string, any>>
  plugins: Array<Record<string, any>>
  capabilities: StudioCapabilityId[]
  contracts?: Record<string, unknown>
  injection?: Record<string, unknown>
  events?: string[]
  cqrs?: Record<string, unknown>
  queues?: string[]
  hooks?: string[]
}

export interface InspectionSession {
  id: string
  kind: "queue" | "event" | "outbox" | "agent"
  target: string
  filters: StudioFilter[]
  actorId: string
  tenantId?: string | null
  expiresAt: string
}

export interface PlaygroundRun {
  id: string
  kind: "command" | "query" | "route" | "mcp"
  target: string
  input: unknown
  output?: unknown
  status: "success" | "error" | "timeout"
  durationMs: number
  cost?: number
  actorId: string
  tenantId?: string | null
  requestId: string
  createdAt: string
}

export interface SeedRun {
  id: string
  packId: string
  actorId: string
  startedAt: string
  finishedAt?: string
  status: "running" | "success" | "error"
  inserted: number
  error?: string
}

export interface SeedPack {
  id: string
  version: string
  environments: string[]
  requires: string[]
  checksum: string
  lastRun?: SeedRun | null
}

export interface AdminAction {
  id: string
  actorId: string
  tenantId?: string | null
  action: string
  target: string
  before?: unknown
  after?: unknown
  decision: "allow" | "deny"
  requestId: string
  createdAt: string
}

export interface PipelineStep {
  name: string
  kind: "middleware" | "guard" | "validation" | "cache" | "handler" | "event" | "job"
  durationMs?: number
  source?: string
  metadata?: Record<string, unknown>
}

export interface RoutePipeline {
  routeId: string
  controller: string
  handler: string
  source?: string
  inputSchema?: unknown
  outputSchema?: unknown
  middleware: PipelineStep[]
  guards: PipelineStep[]
  validation: PipelineStep[]
  cache?: PipelineStep
  events: string[]
  jobs: string[]
  origin: "scan" | "bridge" | "package"
}

export interface TimelineStep {
  name: string
  kind: string
  startMs: number
  durationMs: number
  status?: "ok" | "error" | "skipped"
  detail?: string
}

export interface RequestTrace {
  requestId: string
  route: string
  method?: string
  status: number
  durationMs: number
  actorId?: string | null
  tenantId?: string | null
  correlationId?: string | null
  timestamp?: string
  requestBody?: unknown
  responseBody?: unknown
  timeline: TimelineStep[]
  rootCause?: string
  expected?: unknown
  received?: unknown
  actions?: string[]
  replayable: boolean
  redacted: boolean
  errorCode?: string
}

export interface SchemaChange {
  path: string
  kind: "added" | "removed" | "changed"
  before?: unknown
  after?: unknown
  breaking: boolean
}

export interface ContractDiff {
  routeId: string
  direction?: "input" | "output"
  beforeHash: string
  afterHash: string
  breaking: boolean
  changes: SchemaChange[]
}

export interface ManifestDiff {
  baselineAt: string
  currentAt: string
  breaking: boolean
  contracts: ContractDiff[]
  routes: {
    added: string[]
    removed: string[]
    changed: string[]
  }
  plugins: {
    added: string[]
    removed: string[]
  }
  resources: {
    added: string[]
    removed: string[]
  }
  hooks: {
    added: string[]
    removed: string[]
  }
  queues: {
    added: string[]
    removed: string[]
  }
}

export interface RouteMetric {
  route: string
  requests: number
  errors: number
  p50: number
  p95: number
  p99: number
}

export interface MetricsWindow {
  timestamp: string
  requestsTotal: number
  requestsPerSecond: number
  latencyP50: number
  latencyP95: number
  latencyP99: number
  errorRate: number
  saturation: number
  routes: RouteMetric[]
}

export interface DatabaseSize {
  table: string
  bytes?: number
  rows?: number
}

export interface QueueBacklog {
  queue: string
  waiting: number
  active: number
  failed: number
  dlq: number
}

export interface CacheStats {
  hits: number
  misses: number
  keys: number
}

export interface FileStorageStats {
  files: number
  bytes: number
  quota?: number
}

export interface ProcessStats {
  memoryBytes: number
  cpuPercent: number
  uptimeSeconds: number
  diskFreeBytes?: number
}

export interface StorageSnapshot {
  timestamp: string
  database: DatabaseSize[]
  queues: QueueBacklog[]
  cache: CacheStats
  files?: FileStorageStats
  process: ProcessStats
}

export type DatabaseOrm = "prisma" | "drizzle" | "typeorm" | "kysely" | "sequelize" | "sql"

export interface DatabaseColumn {
  name: string
  type: string
  nullable: boolean
  primaryKey?: boolean
  unique?: boolean
  default?: unknown
  enumValues?: string[]
}

export interface ForeignKey {
  column: string
  referencesTable: string
  referencesColumn: string
}

export interface DatabaseIndex {
  name: string
  columns: string[]
  unique: boolean
}

export interface DatabaseTable {
  name: string
  columns: DatabaseColumn[]
  primaryKey: string[]
  foreignKeys: ForeignKey[]
  indexes: DatabaseIndex[]
  rowCount?: number
  sizeBytes?: number
  maskedColumns?: string[]
}

export interface DatabaseInspection {
  orm: DatabaseOrm
  connectionEnv: string
  dialect: "sqlite" | "postgres" | "mysql" | "other"
  schema?: string | null
  tables: DatabaseTable[]
  inspectedAt: string
}

export interface DatabaseQueryAudit {
  id: string
  actorId: string
  tenantId?: string | null
  sqlHash: string
  sqlPreview: string
  mode: "read" | "write"
  decision: "allow" | "deny"
  durationMs: number
  rowCount: number
  createdAt: string
}

export interface ProjectRegistryEntry {
  id: string
  name: string
  url: string
  environment: string
  tokenEnv?: string
  tags: string[]
}

export interface ProjectSummary {
  project: string
  environment: string
  studioVersion: string
  raitonVersion: string
  capabilities: string[]
  health: "ok" | "degraded" | "down"
  lastSeen?: string | null
}

export interface QueueInfo {
  name: string
  waiting: number
  active: number
  completed: number
  failed: number
  dlq: number
}

export interface JobRecord {
  id: string
  queue: string
  name: string
  status: "waiting" | "active" | "completed" | "failed" | "dead-lettered"
  attempts: number
  maxAttempts: number
  payload?: unknown
  error?: string
  idempotencyKey?: string
  createdAt: string
  updatedAt: string
}

export interface EventRecord {
  id: string
  name: string
  payload?: unknown
  tenantId?: string | null
  actorId?: string | null
  consumers?: string[]
  outboxStatus?: "pending" | "published" | "failed"
  createdAt: string
}

export interface AgentRun {
  id: string
  agentId: string
  status: "running" | "completed" | "failed" | "awaiting-approval"
  input?: unknown
  output?: unknown
  tools?: Array<Record<string, unknown>>
  timeline?: TimelineStep[]
  cost?: number
  approvals?: Array<Record<string, unknown>>
  startedAt: string
  finishedAt?: string
}
