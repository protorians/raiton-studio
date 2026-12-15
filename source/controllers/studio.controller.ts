import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioKernel} from "../kernel.ts"
import {hasScope} from "../services/auth.ts"
import {buildHealthCard} from "../services/health.ts"
import type {StudioServices} from "../services/index.ts"
import {CAPABILITY_DEFINITIONS, type StudioPrincipal} from "../types.ts"

export class StudioController {
  constructor(
    private readonly services: StudioServices,
    private readonly kernel: StudioKernel,
  ) {}

  session(principal: StudioPrincipal) {
    return this.services.session.build(principal)
  }

  capabilities(principal: StudioPrincipal) {
    const enabled = new Set(this.services.session.build(principal).capabilities)
    return CAPABILITY_DEFINITIONS.map((definition) => ({
      name: definition.id,
      enabled: enabled.has(definition.id),
      dependsOn: [...definition.requires],
      reason: enabled.has(definition.id) ? null : "Capability disabled by configuration.",
      implemented: definition.implemented,
    }))
  }

  async health() {
    return this.kernel.health()
  }

  async healthCard(principal: StudioPrincipal) {
    return buildHealthCard(this.kernel, principal)
  }

  async diagnostics(principal: StudioPrincipal) {
    if (!hasScope(principal, "studio:read") && !hasScope(principal, "studio:inspect")) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: "studio:read"})
    }
    return this.kernel.diagnostics()
  }
}
