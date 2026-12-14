import "reflect-metadata"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {resolveStudioConfig} from "../source/config.ts"
import {createStudioFetchHandler} from "../source/http/server.ts"
import {StudioKernel, type StudioKernelOptions} from "../source/kernel.ts"
import {TokenMapAuthAdapter} from "../source/services/auth.ts"
import {ALL_STUDIO_SCOPES, type StudioConfigInput, type StudioPrincipal} from "../source/types.ts"

export const TEST_TOKEN = "fixture-bearer-abc123"

export function tempDir(prefix = "raiton-studio-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function cleanup(directory: string): void {
  fs.rmSync(directory, {recursive: true, force: true})
}

export const ALL_CAPABILITIES = {
  crud: true,
  dataExplorer: true,
  inspectors: true,
  playground: true,
  agentConsole: true,
  seeds: true,
  pipelines: true,
  debugTools: true,
  observability: true,
  database: true,
  hub: true,
  architecture: true,
}

export interface TestAppOptions extends StudioKernelOptions {
  tenantId?: string | null
  scopes?: string[]
  env?: NodeJS.ProcessEnv
}

export interface TestApp {
  kernel: StudioKernel
  fetch: ReturnType<typeof createStudioFetchHandler>
  token: string
  principal: StudioPrincipal
  api: (
    path: string,
    init?: {method?: string; body?: unknown; headers?: Record<string, string>; token?: string | null},
  ) => Promise<Response>
}

export function createTestApp(input: StudioConfigInput = {}, options: TestAppOptions = {}): TestApp {
  const config = resolveStudioConfig(
    {
      enabled: true,
      capabilities: ALL_CAPABILITIES,
      ...input,
      ...(input.capabilities ? {capabilities: {...ALL_CAPABILITIES, ...input.capabilities}} : {}),
    },
    {env: options.env ?? {NODE_ENV: "test"}},
  )
  const principal: StudioPrincipal = {
    actorId: options.tenantId ? "actor-a" : "actor-test",
    tenantId: options.tenantId ?? null,
    scopes: options.scopes ?? [...ALL_STUDIO_SCOPES],
  }
  const auth = TokenMapAuthAdapter.fromEntries([[TEST_TOKEN, principal]])
  const kernel = new StudioKernel(config, {
    workdir: options.workdir ?? tempDir(),
    assetsDirectory: options.assetsDirectory,
    now: options.now,
    environment: options.environment ?? "test",
    auth,
    store: options.store,
    resourceRecords: options.resourceRecords,
    inspectors: options.inspectors,
    agents: options.agents,
    debug: options.debug,
    metrics: options.metrics,
    storage: options.storage,
    database: options.database,
    manifest: options.manifest,
    pipelines: options.pipelines,
    resources: options.resources,
    seeds: options.seeds,
    hubRegistry: options.hubRegistry,
    hubHealth: options.hubHealth,
    bus: options.bus,
    observabilityEnabled: options.observabilityEnabled,
    migrations: options.migrations,
    adapter: options.adapter,
    providers: options.providers,
    quotas: options.quotas,
    contractVersion: options.contractVersion,
    expectedContractVersion: options.expectedContractVersion,
    allowedWriteEnvironments: options.allowedWriteEnvironments,
    fetchMetricsText: options.fetchMetricsText,
    architectureManifest: options.architectureManifest,
  })
  const fetchHandler = createStudioFetchHandler(kernel)
  const basePath = config.basePath
  return {
    kernel,
    fetch: fetchHandler,
    token: TEST_TOKEN,
    principal,
    api: async (apiPath, init = {}) => {
      const headers: Record<string, string> = {
        Accept: "application/json",
        ...(init.headers ?? {}),
      }
      if (init.token !== null) {
        headers.Authorization = `Bearer ${init.token ?? TEST_TOKEN}`
      }
      if (init.body !== undefined) headers["Content-Type"] = "application/json"
      const normalized = apiPath.startsWith("/api")
        ? apiPath
        : `/api${apiPath.startsWith("/") ? apiPath : `/${apiPath}`}`
      return fetchHandler(
        new Request(`http://localhost${basePath}${normalized}`, {
          method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
          headers,
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        }),
      )
    },
  }
}

export function sampleResource(overrides: Record<string, unknown> = {}) {
  return {
    resource: {
      id: "orders.order",
      module: "orders",
      name: "order",
      label: "Order",
      readOnly: false,
      actions: [
        {name: "list", kind: "list" as const},
        {name: "read", kind: "read" as const},
        {name: "create", kind: "create" as const, scope: "studio:admin"},
        {name: "update", kind: "update" as const, scope: "studio:admin"},
        {name: "delete", kind: "delete" as const, scope: "studio:admin"},
      ],
      permissions: ["studio:read"],
      schema: {
        type: "object",
        properties: {
          id: {type: "string"},
          reference: {type: "string", title: "Reference"},
          amount: {type: "number", title: "Amount"},
          status: {type: "string", enum: ["open", "paid"]},
        },
        required: ["reference", "amount"],
      },
      ...overrides,
    },
  }
}

export async function json(response: Response): Promise<any> {
  return response.json()
}
