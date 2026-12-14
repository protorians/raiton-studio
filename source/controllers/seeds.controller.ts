import type {StudioServices} from "../services/index.ts"
import type {ApplySeedInput} from "../services/seeds.ts"
import type {StudioPrincipal} from "../types.ts"

export class SeedsController {
  constructor(private readonly services: StudioServices) {}

  list(principal: StudioPrincipal) {
    return this.services.seeds.list(principal)
  }

  apply(id: string, input: ApplySeedInput, principal: StudioPrincipal, requestId?: string) {
    return this.services.seeds.apply(id, input, principal, requestId)
  }
}
