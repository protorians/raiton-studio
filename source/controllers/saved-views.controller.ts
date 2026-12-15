import type {StudioServices} from "../services/index.ts"
import type {SavedViewInput, SavedViewListFilter} from "../services/saved-views.ts"
import type {StudioPrincipal} from "../types.ts"

export class SavedViewsController {
  constructor(private readonly services: StudioServices) {}

  list(filter: SavedViewListFilter, principal: StudioPrincipal) {
    return this.services.savedViews.list(filter, principal)
  }

  get(id: string, principal: StudioPrincipal) {
    return this.services.savedViews.get(id, principal)
  }

  create(input: SavedViewInput, principal: StudioPrincipal, requestId?: string) {
    return this.services.savedViews.create(input, principal, requestId)
  }

  update(id: string, input: Partial<SavedViewInput>, principal: StudioPrincipal, requestId?: string) {
    return this.services.savedViews.update(id, input, principal, requestId)
  }

  delete(id: string, principal: StudioPrincipal, requestId?: string) {
    return this.services.savedViews.delete(id, principal, requestId)
  }
}
