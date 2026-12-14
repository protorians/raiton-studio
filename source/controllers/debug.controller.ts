import type {RequestFilter} from "../ports/debug.ts"
import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class DebugController {
  constructor(private readonly services: StudioServices) {}

  requests(filter: RequestFilter, principal: StudioPrincipal) {
    return this.services.debug.requests(filter, principal)
  }

  request(id: string, principal: StudioPrincipal) {
    return this.services.debug.request(id, principal)
  }

  explain(id: string, principal: StudioPrincipal) {
    return this.services.debug.explain(id, principal)
  }

  replay(id: string, input: {force?: boolean}, principal: StudioPrincipal, requestId?: string) {
    return this.services.debug.replay(id, input, principal, requestId)
  }

  logs(principal: StudioPrincipal) {
    return this.services.debug.logs(principal)
  }
}
