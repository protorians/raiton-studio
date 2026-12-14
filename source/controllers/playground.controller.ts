import type {StudioServices} from "../services/index.ts"
import type {PlaygroundRunInput} from "../services/playground.ts"
import type {StudioPrincipal} from "../types.ts"

export class PlaygroundController {
  constructor(private readonly services: StudioServices) {}

  run(input: PlaygroundRunInput, principal: StudioPrincipal, requestId?: string) {
    return this.services.playground.run(input, principal, requestId)
  }

  history(principal: StudioPrincipal) {
    return this.services.playground.history(principal)
  }
}
