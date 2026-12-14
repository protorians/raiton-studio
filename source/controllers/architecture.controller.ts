import type {ArchitectureMapOptions} from "../services/architecture.ts"
import type {StudioServices} from "../services/index.ts"
import type {StudioPrincipal} from "../types.ts"

export function architectureOptions(
  query: URLSearchParams,
  extra: Partial<ArchitectureMapOptions> = {},
): ArchitectureMapOptions {
  const output = query.get("output") ?? undefined
  return {
    title: query.get("title") ?? undefined,
    layer: query.get("layer") ?? undefined,
    kind: query.get("kind") ?? undefined,
    origin: query.get("origin") ?? undefined,
    locale: query.get("locale") ?? undefined,
    output: output && /^[A-Za-z0-9._/-]+\.html?$/.test(output) ? output : undefined,
    ...extra,
  }
}

export class ArchitectureController {
  constructor(private readonly services: StudioServices) {}

  map(principal: StudioPrincipal, options: ArchitectureMapOptions = {}) {
    return this.services.architecture.map(principal, options)
  }

  diagram(principal: StudioPrincipal, options: ArchitectureMapOptions = {}) {
    return this.services.architecture.diagram(principal, options)
  }

  summary(principal: StudioPrincipal, options: ArchitectureMapOptions = {}) {
    return this.services.architecture.summary(principal, options)
  }

  export(
    principal: StudioPrincipal,
    options: ArchitectureMapOptions & {format?: string; requestId?: string; nonce?: string},
  ) {
    return this.services.architecture.export(principal, options)
  }
}
