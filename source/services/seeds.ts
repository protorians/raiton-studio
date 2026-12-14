import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import {type SeedPack, STUDIO_SCOPES, type StudioPrincipal} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"

export interface SeedPackDefinition {
  pack: SeedPack
  apply: (context: {
    actorId: string
    tenantId: string | null
    dryRun: boolean
  }) => Promise<{inserted: number}> | {inserted: number}
}

export interface ApplySeedInput {
  confirmation?: boolean
  environment?: string
  dryRun?: boolean
}

export interface DeclarativeSeedPack {
  id: string
  version: string
  environments: string[]
  requires?: string[]
  checksum?: string
  records?: unknown[]
}

export function registerSeedPack(services: {seeds: SeedsService}, definition: SeedPackDefinition): void {
  services.seeds.register(definition)
}

export function registerDeclarativeSeedPacks(services: {seeds: SeedsService}, packs: DeclarativeSeedPack[]): void {
  for (const pack of packs) {
    services.seeds.register({
      pack: {
        id: pack.id,
        version: pack.version,
        environments: pack.environments,
        requires: pack.requires ?? [],
        checksum: pack.checksum ?? `${pack.id}@${pack.version}`,
        lastRun: null,
      },
      apply: () => ({inserted: pack.records?.length ?? 0}),
    })
  }
}

export class SeedsService {
  private readonly definitions = new Map<string, SeedPackDefinition>()

  constructor(
    private readonly audit: AuditService,
    private readonly environment: string = process.env.NODE_ENV ?? "development",
    private readonly now: () => number = () => Date.now(),
  ) {}

  register(definition: SeedPackDefinition): void {
    this.definitions.set(definition.pack.id, definition)
  }

  list(principal: StudioPrincipal): SeedPack[] {
    if (!hasScope(principal, STUDIO_SCOPES.read) && !hasScope(principal, STUDIO_SCOPES.seed)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.seed})
    }
    return [...this.definitions.values()].map((entry) => structuredClone(entry.pack))
  }

  async apply(
    id: string,
    input: ApplySeedInput,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<{pack: SeedPack; inserted: number; dryRun: boolean}> {
    if (!hasScope(principal, STUDIO_SCOPES.seed) && !hasScope(principal, STUDIO_SCOPES.admin)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.seed})
    }
    const definition = this.definitions.get(id)
    if (!definition) throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "seed", id})
    const environment = input.environment ?? this.environment
    const pack = definition.pack
    if (pack.environments.length > 0 && !pack.environments.includes(environment)) {
      await this.audit.record({
        action: "seeds.apply",
        target: id,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        decision: "deny",
      })
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {
        hint: `Seed pack "${id}" is not allowed in environment "${environment}".`,
      })
    }
    const destructive = environment === "production" || !input.dryRun
    if (environment === "production" && !destructive) {
      // unreachable, kept for clarity
    }
    if (environment === "production" && input.confirmation !== true) {
      throw new StudioError(STUDIO_ERRORS.CONFLICT, {
        hint: "Applying seeds in production requires explicit confirmation.",
      })
    }
    if (environment === "production" && input.dryRun !== true && input.confirmation !== true) {
      throw new StudioError(STUDIO_ERRORS.CONFLICT, {hint: "Confirmation required."})
    }
    if (input.confirmation === false) {
      throw new StudioError(STUDIO_ERRORS.CONFLICT, {hint: "Confirmation was refused."})
    }
    const startedAt = new Date(this.now()).toISOString()
    const result = await definition.apply({
      actorId: principal.actorId,
      tenantId: principal.tenantId ?? null,
      dryRun: Boolean(input.dryRun),
    })
    const run = {
      id: `seed-run-${this.now()}`,
      packId: id,
      actorId: principal.actorId,
      startedAt,
      finishedAt: new Date(this.now()).toISOString(),
      status: "success" as const,
      inserted: result.inserted,
    }
    definition.pack.lastRun = run
    await this.audit.record({
      action: "seeds.apply",
      target: id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {inserted: result.inserted, dryRun: Boolean(input.dryRun), environment},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.SEED_APPLIED,
      {id, inserted: result.inserted, dryRun: Boolean(input.dryRun), environment},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return {pack: structuredClone(definition.pack), inserted: result.inserted, dryRun: Boolean(input.dryRun)}
  }
}
