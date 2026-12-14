import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class ObservabilityController {
  constructor(private readonly services: StudioServices) {}

  summary(principal: StudioPrincipal) {
    return this.services.observability.summary(principal)
  }

  metrics(range: string, principal: StudioPrincipal) {
    const minutes = range === "5m" ? 5 : 15
    return this.services.observability.metricsWindows(minutes, principal)
  }

  storage(principal: StudioPrincipal) {
    return this.services.observability.storage(principal)
  }

  logs(principal: StudioPrincipal) {
    return this.services.debug.logs(principal)
  }
}
