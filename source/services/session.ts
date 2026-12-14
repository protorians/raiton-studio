import {enabledCapabilities} from "../config.ts"
import type {StudioConfig, StudioPrincipal, StudioSession} from "../types.ts"

export class SessionService {
  constructor(private readonly config: StudioConfig) {}

  build(principal: StudioPrincipal): StudioSession {
    return {
      actorId: principal.actorId,
      tenantId: principal.tenantId ?? null,
      scopes: [...principal.scopes],
      capabilities: enabledCapabilities(this.config),
      locale: this.config.ui.defaultLocale,
      basePath: this.config.basePath,
    }
  }
}
