import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class CrudController {
  constructor(private readonly services: StudioServices) {}

  list(module: string, resource: string, query: Record<string, any>, principal: StudioPrincipal, requestId?: string) {
    if (!this.services.config.capabilities.crud) {
      return this.services.crud.list(module, resource, query, principal, requestId)
    }
    return this.services.crud.list(module, resource, query, principal, requestId)
  }

  get(module: string, resource: string, id: string, principal: StudioPrincipal, requestId?: string) {
    return this.services.crud.get(module, resource, id, principal, requestId)
  }

  create(
    module: string,
    resource: string,
    data: Record<string, unknown>,
    principal: StudioPrincipal,
    requestId?: string,
  ) {
    return this.services.crud.create(module, resource, data, principal, requestId)
  }

  update(
    module: string,
    resource: string,
    id: string,
    data: Record<string, unknown>,
    principal: StudioPrincipal,
    requestId?: string,
  ) {
    return this.services.crud.update(module, resource, id, data, principal, requestId)
  }

  delete(module: string, resource: string, id: string, principal: StudioPrincipal, requestId?: string) {
    return this.services.crud.delete(module, resource, id, principal, requestId)
  }

  export(module: string, resource: string, query: Record<string, any>, principal: StudioPrincipal, requestId?: string) {
    return this.services.crud.export(module, resource, query, principal, requestId)
  }
}
