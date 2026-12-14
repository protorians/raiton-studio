import type {DatabaseQueryRequest} from "../services/database.ts"
import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export class DatabaseController {
  constructor(private readonly services: StudioServices) {}

  schema(principal: StudioPrincipal) {
    return this.services.database.schema(principal)
  }

  rows(
    table: string,
    query: {limit?: number; offset?: number; sort?: string; filter?: string},
    principal: StudioPrincipal,
  ) {
    return this.services.database.rows(table, query, principal)
  }

  query(input: DatabaseQueryRequest, principal: StudioPrincipal, requestId?: string) {
    return this.services.database.query(input, principal, requestId)
  }

  explain(input: {sql: string}, principal: StudioPrincipal) {
    return this.services.database.explain(input, principal)
  }

  export(input: {table: string; limit?: number; format?: string}, principal: StudioPrincipal) {
    return this.services.database.export(input, principal)
  }
}
