import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class ManifestController {
  constructor(private readonly services: StudioServices) {}

  manifest(principal: StudioPrincipal) {
    return this.services.manifest.build(principal)
  }

  resources(principal: StudioPrincipal) {
    return this.services.manifest.build(principal).resources
  }

  resource(module: string, name: string, principal: StudioPrincipal) {
    const registration = this.services.resources.require(module, name)
    const manifest = this.services.manifest.build(principal)
    if (!manifest.resources.some((resource) => resource.id === registration.resource.id)) {
      return null
    }
    return registration.resource
  }
}
