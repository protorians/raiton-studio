import type {StudioKernel} from "../kernel.ts"
import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class HubController {
  constructor(
    private readonly services: StudioServices,
    private readonly kernel: StudioKernel,
  ) {}

  async summary(principal: StudioPrincipal) {
    const health = await this.kernel.health()
    return {
      project: process.env.STUDIO_PROJECT_NAME ?? "raiton-studio",
      environment: this.services.environment,
      studioVersion: health.version,
      raitonVersion: this.services.frameworkVersion,
      capabilities: health.capabilities,
      health: health.status === "healthy" ? "ok" : health.status === "degraded" ? "degraded" : "down",
      lastSeen: new Date(this.services.now()).toISOString(),
    }
  }

  async health() {
    const report = await this.kernel.health()
    return {
      status: report.status === "healthy" ? "ok" : report.status === "degraded" ? "degraded" : "down",
      version: report.version,
    }
  }

  projects(force = false) {
    return this.services.hubHealth.summary(force)
  }
}
