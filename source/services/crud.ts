import {randomUUID} from "node:crypto"
import type {CqrsBus, CqrsContext} from "../cqrs/bus.ts"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {ResourceRecordRepository} from "../ports/store.ts"
import {STUDIO_SCOPES, type StudioFilter, type StudioPrincipal, type StudioResource, type StudioSort} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"
import {redact} from "./redaction.ts"
import type {ResourceRegistration, ResourceRegistry} from "./resources.ts"
import type {VaultHookRegistry} from "./vault-hooks.ts"

export interface CrudListInput {
  limit?: number
  offset?: number
  cursor?: string
  sort?: string
  filter?: string
}

export interface CrudPage {
  items: Array<Record<string, unknown>>
  total: number
  limit: number
  offset: number
  nextCursor: string | null
}

function parseFilters(raw?: string): StudioFilter[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (entry) => entry && typeof entry.field === "string" && typeof entry.operator === "string",
    ) as StudioFilter[]
  } catch {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "filter", hint: "Expected JSON filter array."})
  }
}

function parseSort(raw?: string): StudioSort | undefined {
  if (!raw) return undefined
  const [field, direction] = raw.split(":")
  if (!field) return undefined
  return {field, direction: direction === "desc" ? "desc" : "asc"}
}

function matches(record: Record<string, unknown>, filter: StudioFilter): boolean {
  const value = record[filter.field]
  switch (filter.operator) {
    case "eq":
      return value === filter.value
    case "neq":
      return value !== filter.value
    case "gt":
      return Number(value) > Number(filter.value)
    case "gte":
      return Number(value) >= Number(filter.value)
    case "lt":
      return Number(value) < Number(filter.value)
    case "lte":
      return Number(value) <= Number(filter.value)
    case "contains":
      return String(value ?? "").includes(String(filter.value ?? ""))
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(value)
    default:
      return true
  }
}

function applyFilters(
  records: Array<Record<string, unknown>>,
  filters: StudioFilter[],
): Array<Record<string, unknown>> {
  return filters.reduce((acc, filter) => acc.filter((record) => matches(record, filter)), records)
}

function applySort(records: Array<Record<string, unknown>>, sort?: StudioSort): Array<Record<string, unknown>> {
  if (!sort) return records
  const direction = sort.direction === "desc" ? -1 : 1
  return [...records].sort((a, b) => {
    const left = a[sort.field]
    const right = b[sort.field]
    if (left === right) return 0
    if (left === null || left === undefined) return -1 * direction
    if (right === null || right === undefined) return direction
    return (left < right ? -1 : 1) * direction
  })
}

export class CrudService {
  constructor(
    private readonly bus: CqrsBus,
    private readonly registry: ResourceRegistry,
    private readonly records: ResourceRecordRepository,
    private readonly audit: AuditService,
    private readonly now: () => number = () => Date.now(),
    private readonly vault?: VaultHookRegistry,
  ) {}

  private sensitiveFields(registration: ResourceRegistration): string[] {
    if (registration.sensitiveFields) return registration.sensitiveFields
    const properties = (registration.resource.schema as any)?.properties ?? {}
    return Object.keys(properties).filter(
      (name) => (properties[name] as any)?.format === "password" || /(password|secret|token|api[_-]?key)/i.test(name),
    )
  }

  private handlerName(
    registration: ResourceRegistration,
    action: "list" | "read" | "create" | "update" | "delete",
  ): string {
    return registration.handlers?.[action] ?? `${registration.resource.id}.${action}`
  }

  /** Registers default in-memory handlers when the host has not provided one. */
  registerResource(registration: ResourceRegistration): void {
    this.registry.register(registration)
    const resource = registration.resource
    const actionMap = ["list", "read", "create", "update", "delete"] as const
    for (const action of actionMap) {
      const name = this.handlerName(registration, action)
      if (this.bus.has(name)) continue
      const sensitiveFields = this.sensitiveFields(registration)
      const encrypt = async (data: Record<string, unknown>, context: CqrsContext) => {
        if (!this.vault || sensitiveFields.length === 0) return data
        return this.vault.encryptFields(data, sensitiveFields, context.tenantId)
      }
      const decrypt = async (record: Record<string, unknown>, context: CqrsContext) => {
        if (!this.vault || sensitiveFields.length === 0) return record
        return this.vault!.decryptFields(record, sensitiveFields, context.tenantId)
      }
      this.bus.register(name, async (input: any, context: CqrsContext) => {
        switch (action) {
          case "list": {
            const all = await this.records.list(resource.id)
            const visible = this.filterTenant(all, context)
            const filters = parseFilters(input?.filter)
            const filtered = applyFilters(visible, filters)
            const sorted = applySort(filtered, parseSort(input?.sort))
            const limit = Math.min(Math.max(1, Number(input?.limit ?? 50)), 500)
            const offset = Math.max(0, Number(input?.offset ?? 0))
            const items = await Promise.all(
              sorted.slice(offset, offset + limit).map(async (item) => structuredClone(await decrypt(item, context))),
            )
            return {
              items,
              total: sorted.length,
              limit,
              offset,
              nextCursor: offset + limit < sorted.length ? String(offset + limit) : null,
            } satisfies CrudPage
          }
          case "read": {
            const record = await this.records.get(resource.id, String(input.id))
            if (!record || !this.visible(record, context)) {
              throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: resource.id})
            }
            return structuredClone(await decrypt(record, context))
          }
          case "create": {
            const id = typeof input?.data?.id === "string" ? input.data.id : randomUUID()
            const record = {
              ...(await encrypt(input.data, context)),
              id,
              tenantId: context.tenantId,
            }
            return structuredClone(await decrypt(await this.records.put(resource.id, record), context))
          }
          case "update": {
            const existing = await this.records.get(resource.id, String(input.id))
            if (!existing || !this.visible(existing, context)) {
              throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: resource.id})
            }
            const next = {
              ...existing,
              ...(await encrypt(input.data, context)),
              id: existing.id,
              tenantId: existing.tenantId ?? context.tenantId,
            }
            return structuredClone(await decrypt(await this.records.put(resource.id, next), context))
          }
          case "delete": {
            const existing = await this.records.get(resource.id, String(input.id))
            if (!existing || !this.visible(existing, context)) {
              throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: resource.id})
            }
            await this.records.delete(resource.id, existing.id)
            return {id: existing.id, deleted: true}
          }
        }
      })
    }
  }

  private filterTenant(records: Array<Record<string, unknown>>, context: CqrsContext): Array<Record<string, unknown>> {
    if (!context.tenantId) return records
    return records.filter((record) => record.tenantId === context.tenantId)
  }

  private visible(record: Record<string, unknown>, context: CqrsContext): boolean {
    if (!context.tenantId) return true
    return record.tenantId === context.tenantId
  }

  private requireScope(principal: StudioPrincipal, scope: string | undefined, fallback: string): void {
    const required = scope ?? fallback
    if (!hasScope(principal, required)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: required})
    }
  }

  private actionScope(resource: StudioResource, kind: string, fallback: string): string {
    return resource.actions.find((action) => action.kind === kind)?.scope ?? fallback
  }

  async list(
    module: string,
    name: string,
    input: CrudListInput,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<CrudPage> {
    const registration = this.registry.require(module, name)
    const resource = registration.resource
    const scope = this.actionScope(resource, "list", STUDIO_SCOPES.read)
    this.requireScope(principal, scope, STUDIO_SCOPES.read)
    const page = await this.bus.execute<CrudListInput, CrudPage>({
      action: this.handlerName(registration, "list"),
      input,
      principal,
      requestId,
    })
    await this.audit.record({
      action: "crud.list",
      target: resource.id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {total: page.total, limit: page.limit, offset: page.offset},
    })
    return page
  }

  async get(
    module: string,
    name: string,
    id: string,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<Record<string, unknown>> {
    const registration = this.registry.require(module, name)
    const resource = registration.resource
    this.requireScope(principal, this.actionScope(resource, "read", STUDIO_SCOPES.read), STUDIO_SCOPES.read)
    try {
      const record = await this.bus.execute<{id: string}, Record<string, unknown>>({
        action: this.handlerName(registration, "read"),
        input: {id},
        principal,
        requestId,
      })
      await this.audit.record({
        action: "crud.read",
        target: `${resource.id}/${id}`,
        actorId: principal.actorId,
        tenantId: principal.tenantId,
        requestId,
        after: record,
      })
      return structuredClone(record)
    } catch (error) {
      if (error instanceof StudioError && error.code === STUDIO_ERRORS.NOT_FOUND.code) {
        await this.audit.record({
          action: "crud.read",
          target: `${resource.id}/${id}`,
          actorId: principal.actorId,
          tenantId: principal.tenantId,
          requestId,
          decision: "deny",
        })
      }
      throw error
    }
  }

  async create(
    module: string,
    name: string,
    data: Record<string, unknown>,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<Record<string, unknown>> {
    const registration = this.registry.require(module, name)
    const resource = registration.resource
    if (resource.readOnly) throw new StudioError(STUDIO_ERRORS.DATABASE_FORBIDDEN, {resource: resource.id})
    this.requireScope(principal, this.actionScope(resource, "create", STUDIO_SCOPES.admin), STUDIO_SCOPES.admin)
    const created = await this.bus.execute<{data: Record<string, unknown>}, Record<string, unknown>>({
      action: this.handlerName(registration, "create"),
      input: {data},
      principal,
      requestId,
    })
    await this.audit.record({
      action: "crud.create",
      target: resource.id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: created,
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.CRUD_CREATED,
      {resource: resource.id, id: created.id},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return structuredClone(created)
  }

  async update(
    module: string,
    name: string,
    id: string,
    data: Record<string, unknown>,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<Record<string, unknown>> {
    const registration = this.registry.require(module, name)
    const resource = registration.resource
    if (resource.readOnly) throw new StudioError(STUDIO_ERRORS.DATABASE_FORBIDDEN, {resource: resource.id})
    this.requireScope(principal, this.actionScope(resource, "update", STUDIO_SCOPES.admin), STUDIO_SCOPES.admin)
    const before = await this.bus.execute<{id: string}, Record<string, unknown>>({
      action: this.handlerName(registration, "read"),
      input: {id},
      principal,
      requestId,
    })
    const updated = await this.bus.execute<{id: string; data: Record<string, unknown>}, Record<string, unknown>>({
      action: this.handlerName(registration, "update"),
      input: {id, data},
      principal,
      requestId,
    })
    await this.audit.record({
      action: "crud.update",
      target: `${resource.id}/${id}`,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      before,
      after: updated,
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.CRUD_UPDATED,
      {resource: resource.id, id},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return structuredClone(updated)
  }

  async delete(
    module: string,
    name: string,
    id: string,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<{id: string; deleted: boolean}> {
    const registration = this.registry.require(module, name)
    const resource = registration.resource
    if (resource.readOnly) throw new StudioError(STUDIO_ERRORS.DATABASE_FORBIDDEN, {resource: resource.id})
    this.requireScope(principal, this.actionScope(resource, "delete", STUDIO_SCOPES.admin), STUDIO_SCOPES.admin)
    const before = await this.bus.execute<{id: string}, Record<string, unknown>>({
      action: this.handlerName(registration, "read"),
      input: {id},
      principal,
      requestId,
    })
    const result = await this.bus.execute<{id: string}, {id: string; deleted: boolean}>({
      action: this.handlerName(registration, "delete"),
      input: {id},
      principal,
      requestId,
    })
    await this.audit.record({
      action: "crud.delete",
      target: `${resource.id}/${id}`,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      before,
      after: result,
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.CRUD_DELETED,
      {resource: resource.id, id},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return result
  }

  async export(
    module: string,
    name: string,
    input: CrudListInput,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<{format: string; items: Array<Record<string, unknown>>; total: number}> {
    const page = await this.list(
      module,
      name,
      {...input, limit: Math.min(input.limit ?? 500, 1_000), offset: 0},
      principal,
      requestId,
    )
    await this.audit.record({
      action: "crud.export",
      target: `${module}.${name}`,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {count: page.items.length},
    })
    return {format: "json", items: page.items, total: page.total}
  }

  get nowMs(): number {
    return this.now()
  }
}
