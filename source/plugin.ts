import "reflect-metadata"
import type {PluginScope} from "raiton/core"
import {RaitonConfig} from "raiton/core"
import {Plugin} from "raiton/framework"
import {resolveStudioConfig} from "./config.ts"
import {STUDIO_EVENTS} from "./events.ts"
import {StudioKernel, StudioRuntime} from "./kernel.ts"
import {CONTRACT_VERSION, STUDIO_VERSION, type StudioConfigInput, type StudioHealthReport} from "./types.ts"

let lastKernel: StudioKernel | null = null

export function getStudioKernel(): StudioKernel | null {
  return lastKernel
}

function moduleConfig(project: Record<string, any>): StudioConfigInput {
  const studio = project.studio
  if (studio && typeof studio === "object" && !Array.isArray(studio)) return studio as StudioConfigInput
  const nested = project.studioModule
  if (nested && typeof nested === "object" && !Array.isArray(nested)) return nested as StudioConfigInput
  return {}
}

/** Idempotent module plugin: resolves the configuration and publishes lifecycle events. */
@Plugin({name: "raiton-studio"})
export class StudioPlugin {
  async setup(scope: PluginScope): Promise<void> {
    const project = RaitonConfig.toObject() as Record<string, any>
    const config = resolveStudioConfig(moduleConfig(project))
    const kernel = new StudioKernel(config)
    lastKernel = kernel
    StudioRuntime.use(kernel)

    scope.addHook("onStart", async () => {
      await kernel.emit(STUDIO_EVENTS.STARTED, {
        capabilities: kernel.capabilities,
        basePath: config.basePath,
        version: STUDIO_VERSION,
        contractVersion: CONTRACT_VERSION,
      })
    })
  }
}

export async function studioHealth(kernel: StudioKernel | null = StudioRuntime.current): Promise<StudioHealthReport> {
  if (!kernel) {
    return {
      status: "unhealthy",
      enabled: false,
      version: STUDIO_VERSION,
      contractVersion: CONTRACT_VERSION,
      basePath: "/studio",
      auth: {mode: "bearer"},
      capabilities: [],
      assets: {directory: "dist/ui", available: false},
      checks: [
        {
          name: "kernel",
          status: "fail",
          message: "Studio kernel is not configured",
          remediation: "Mount StudioPlugin or call StudioRuntime.use(kernel).",
        },
      ],
    }
  }
  return kernel.health()
}
