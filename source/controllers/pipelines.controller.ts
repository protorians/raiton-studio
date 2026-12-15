import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class PipelinesController {
  constructor(private readonly services: StudioServices) {}

  manifest(principal: StudioPrincipal) {
    return this.services.pipelines.manifest(principal)
  }

  routes(principal: StudioPrincipal) {
    return this.services.pipelines.routes(principal)
  }

  route(routeId: string, principal: StudioPrincipal) {
    return this.services.pipelines.pipeline(routeId, principal)
  }

  timeline(routeId: string, principal: StudioPrincipal) {
    return {routeId, timeline: this.services.pipelines.timeline(routeId, principal)}
  }

  graph(principal: StudioPrincipal, query: {module?: string; kind?: string}) {
    return this.services.pipelines.graph(principal, query)
  }

  plugins(principal: StudioPrincipal) {
    return this.services.pipelines.plugins(principal)
  }

  ecosystem(principal: StudioPrincipal) {
    return this.services.pipelines.ecosystem(principal)
  }

  diff(principal: StudioPrincipal) {
    return this.services.pipelines.diff(principal)
  }

  snapshot(principal: StudioPrincipal, requestId?: string) {
    return this.services.pipelines.snapshot(principal, requestId)
  }
}
