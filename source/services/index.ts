import {MemoryDebugAdapter} from "../adapters/memory/debug.ts"
import {MemoryAgentAdapter, MemoryInspectorAdapter} from "../adapters/memory/inspectors.ts"
import {MemoryResourceRepository, MemoryStudioStore} from "../adapters/memory/store.ts"
import {resolveAssetsDirectory} from "../config.ts"
import type {CqrsBus} from "../cqrs/bus.ts"
import {CqrsBus as DefaultCqrsBus} from "../cqrs/bus.ts"
import type {ProjectDatabaseInspector} from "../ports/database.ts"
import type {DebugAdapter} from "../ports/debug.ts"
import type {AgentAdapter, InspectorAdapter} from "../ports/inspectors.ts"
import type {MetricsAdapter, StorageAdapter} from "../ports/metrics.ts"
import type {ResourceRecordRepository, StudioStore} from "../ports/store.ts"
import type {RoutePipeline} from "../types.ts"
import {STUDIO_VERSION, type StudioConfig, type StudioEventContext, type StudioPrincipal} from "../types.ts"
import {AgentsHookRegistry} from "./agents-hooks.ts"
import {ArchitectureMapService} from "./architecture.ts"
import {AssetsService} from "./assets.ts"
import {AuditService} from "./audit.ts"
import {type AuthAdapter, AuthService, EnvAuthAdapter} from "./auth.ts"
import {ComplianceHookRegistry} from "./compliance-hooks.ts"
import {CrudService} from "./crud.ts"
import {DatabaseService} from "./database.ts"
import {DebugService} from "./debug.ts"
import {type HubHealthOptions, HubHealthService} from "./hub-health.ts"
import {HubRegistryService} from "./hub-registry.ts"
import {InspectorsService} from "./inspectors.ts"
import {ManifestService, type ManifestSource} from "./manifest.ts"
import {ObservabilityService} from "./observability.ts"
import {PipelinesService} from "./pipelines.ts"
import {PlaygroundService} from "./playground.ts"
import {type ResourceRegistration, ResourceRegistry} from "./resources.ts"
import {SavedViewsService} from "./saved-views.ts"
import {type SeedPackDefinition, SeedsService} from "./seeds.ts"
import {SessionService} from "./session.ts"
import {VaultHookRegistry} from "./vault-hooks.ts"

export type StudioEmit = (name: string, payload: Record<string, unknown>, context?: StudioEventContext) => Promise<void>

export interface StudioServiceOptions {
  workdir?: string
  now?: () => number
  emit?: StudioEmit
  assetsDirectory?: string
  environment?: string
  allowedWriteEnvironments?: string[]
  auth?: AuthAdapter
  store?: StudioStore
  resourceRecords?: ResourceRecordRepository
  inspectors?: InspectorAdapter
  agents?: AgentAdapter
  debug?: DebugAdapter
  metrics?: MetricsAdapter | null
  storage?: StorageAdapter | null
  database?: ProjectDatabaseInspector | null
  manifest?: Partial<ManifestSource>
  pipelines?: RoutePipeline[]
  resources?: ResourceRegistration[]
  seeds?: SeedPackDefinition[]
  hubRegistry?: HubRegistryService
  hubHealth?: HubHealthOptions
  bus?: CqrsBus
  observabilityEnabled?: boolean
  frameworkVersion?: string
  fetchMetricsText?: () => Promise<string | null> | string | null
  architectureManifest?:
    | Record<string, any>
    | null
    | (() => Record<string, any> | null | Promise<Record<string, any> | null>)
}

export class StudioServices {
  readonly now: () => number
  readonly workdir: string
  readonly assetsDirectory: string
  readonly store: StudioStore
  readonly resourceRecords: ResourceRecordRepository
  readonly bus: CqrsBus
  readonly auth: AuthService
  readonly audit: AuditService
  readonly session: SessionService
  readonly manifest: ManifestService
  readonly assets: AssetsService
  readonly resources: ResourceRegistry
  readonly crud: CrudService
  readonly savedViews: SavedViewsService
  readonly inspectors: InspectorsService
  readonly playground: PlaygroundService
  readonly seeds: SeedsService
  readonly pipelinesSource: {pipelines: RoutePipeline[]}
  readonly pipelines: PipelinesService
  readonly architecture: ArchitectureMapService
  readonly debug: DebugService
  readonly debugAdapter: DebugAdapter
  readonly observability: ObservabilityService
  readonly database: DatabaseService
  readonly databaseInspector: ProjectDatabaseInspector | null
  readonly hubRegistry: HubRegistryService
  readonly hubHealth: HubHealthService
  readonly vault = new VaultHookRegistry()
  readonly compliance = new ComplianceHookRegistry()
  readonly agentsHooks = new AgentsHookRegistry()
  readonly frameworkVersion: string
  readonly environment: string

  constructor(
    readonly config: StudioConfig,
    options: StudioServiceOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now())
    this.workdir = options.workdir ?? process.cwd()
    this.assetsDirectory = options.assetsDirectory ?? resolveAssetsDirectory(config, this.workdir)
    this.frameworkVersion = options.frameworkVersion ?? STUDIO_VERSION
    this.environment = options.environment ?? process.env.NODE_ENV ?? "development"
    const emit: StudioEmit = options.emit ?? (async () => {})

    this.store = options.store ?? new MemoryStudioStore()
    this.resourceRecords = options.resourceRecords ?? new MemoryResourceRepository()
    this.bus = options.bus ?? new DefaultCqrsBus()
    this.auth = new AuthService(options.auth ?? new EnvAuthAdapter(), config.auth.mode)
    this.session = new SessionService(config)
    this.audit = new AuditService(this.store.adminActions, emit, this.now, this.compliance)
    this.resources = new ResourceRegistry()
    this.manifest = new ManifestService(config, {
      resources: [],
      routes: [],
      plugins: [],
      ...(options.manifest ?? {}),
    })
    this.assets = new AssetsService(this.assetsDirectory, config.basePath)
    this.crud = new CrudService(this.bus, this.resources, this.resourceRecords, this.audit, this.now, this.vault)
    this.savedViews = new SavedViewsService(this.store.savedViews, this.audit, this.now)
    for (const registration of options.resources ?? []) {
      this.registerResource(registration)
    }
    const inspectorAdapter = options.inspectors ?? new MemoryInspectorAdapter({}, this.now)
    this.inspectors = new InspectorsService(
      inspectorAdapter,
      options.agents ?? new MemoryAgentAdapter([], this.now),
      this.store.inspectionSessions,
      this.audit,
      this.now,
    )
    this.playground = new PlaygroundService(this.bus, this.store.playgroundRuns, this.audit, this.now)
    this.seeds = new SeedsService(this.audit, this.environment, this.now)
    for (const seed of options.seeds ?? []) this.seeds.register(seed)
    this.pipelinesSource = {pipelines: options.pipelines ?? []}
    this.pipelines = new PipelinesService(
      this.pipelinesSource,
      () => this.manifest.build() as unknown as Record<string, any>,
      this.now,
      this.audit,
    )
    const architectureManifest = options.architectureManifest
    const liveManifest: (() => Record<string, any> | null | Promise<Record<string, any> | null>) | undefined =
      typeof architectureManifest === "function"
        ? (architectureManifest as () => Record<string, any> | null | Promise<Record<string, any> | null>)
        : architectureManifest
          ? () => architectureManifest
          : undefined
    this.architecture = new ArchitectureMapService({
      workdir: this.workdir,
      config,
      manifest: () => this.manifest.build() as unknown as Record<string, any>,
      liveManifest,
      now: this.now,
      audit: this.audit,
      emit,
    })
    this.debugAdapter = options.debug ?? new MemoryDebugAdapter([], this.now)
    this.debug = new DebugService(this.debugAdapter, this.audit)
    this.databaseInspector = options.database ?? null
    this.database = new DatabaseService(this.databaseInspector, this.store.queryAudits, this.audit, {
      readOnly: config.database.readOnly,
      allowWrite: config.database.allowWrite,
      maxRows: config.database.maxRows,
      timeoutMs: config.database.timeoutMs,
      environment: this.environment,
      allowedWriteEnvironments: options.allowedWriteEnvironments,
      now: this.now,
    })
    this.observability = new ObservabilityService(
      options.metrics ?? null,
      inspectorAdapter,
      this.databaseInspector,
      options.storage ?? null,
      {
        scrapeIntervalMs: config.observability.scrapeIntervalMs,
        historyMinutes: config.observability.historyMinutes,
        enabled: options.observabilityEnabled ?? true,
        now: this.now,
      },
      options.fetchMetricsText,
    )
    this.hubRegistry = options.hubRegistry ?? new HubRegistryService(this.workdir)
    this.hubHealth = new HubHealthService(this.hubRegistry, {
      now: this.now,
      ...(options.hubHealth ?? {}),
    })
  }

  registerResource(registration: ResourceRegistration): void {
    this.crud.registerResource(registration)
    this.manifest.setResources(this.resources.list())
  }

  registerSeed(definition: SeedPackDefinition): void {
    this.seeds.register(definition)
  }

  setPipelines(pipelines: RoutePipeline[]): void {
    this.pipelines.setPipelines(pipelines)
    this.manifest.setSource({
      routes: pipelines.map((pipeline) => ({
        id: pipeline.routeId,
        controller: pipeline.controller,
        handler: pipeline.handler,
        origin: pipeline.origin,
      })),
    })
  }

  async principal(request: Request): Promise<StudioPrincipal> {
    return this.auth.authenticate(request)
  }
}

export function createStudioServices(config: StudioConfig, options: StudioServiceOptions = {}): StudioServices {
  return new StudioServices(config, options)
}
