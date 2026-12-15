import {randomUUID} from "node:crypto"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import type {Repository} from "../ports/store.ts"
import {type SavedView, STUDIO_SCOPES, type StudioFilter, type StudioPrincipal, type StudioSort} from "../types.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"

const FILTER_OPERATORS = new Set<StudioFilter["operator"]>(["eq", "neq", "gt", "gte", "lt", "lte", "contains", "in"])

export interface SavedViewInput {
  resourceId: string
  name: string
  columns?: unknown
  filters?: unknown
  sort?: unknown
  shared?: unknown
}

export interface SavedViewListFilter {
  resourceId?: string
  shared?: boolean
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function parseColumns(input: unknown): string[] {
  if (input === undefined) return []
  if (!Array.isArray(input)) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "columns", hint: "Expected an array of column names."})
  }
  return input.map((column) => {
    if (typeof column !== "string" || !column.trim()) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "columns", hint: "Columns must be non-empty strings."})
    }
    return column.trim()
  })
}

function parseFilters(input: unknown): StudioFilter[] {
  if (input === undefined) return []
  if (!Array.isArray(input)) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "filters", hint: "Expected an array of filters."})
  }
  return input.map((entry) => {
    if (!isObject(entry) || typeof entry.field !== "string" || !entry.field.trim()) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "filters", hint: "Each filter needs a field."})
    }
    if (typeof entry.operator !== "string" || !FILTER_OPERATORS.has(entry.operator as StudioFilter["operator"])) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {
        field: "filters",
        value: entry.operator,
        hint: `Allowed operators: ${[...FILTER_OPERATORS].join(", ")}.`,
      })
    }
    return {
      field: entry.field.trim(),
      operator: entry.operator as StudioFilter["operator"],
      value: entry.value,
    }
  })
}

function parseSort(input: unknown): StudioSort[] {
  if (input === undefined) return []
  if (!Array.isArray(input)) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "sort", hint: "Expected an array of sort entries."})
  }
  return input.map((entry) => {
    if (!isObject(entry) || typeof entry.field !== "string" || !entry.field.trim()) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "sort", hint: "Each sort entry needs a field."})
    }
    if (entry.direction !== "asc" && entry.direction !== "desc") {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {
        field: "sort",
        value: entry.direction,
        hint: "Direction must be asc or desc.",
      })
    }
    return {field: entry.field.trim(), direction: entry.direction}
  })
}

function parseShared(input: unknown): boolean {
  if (input === undefined) return false
  if (typeof input !== "boolean") {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "shared"})
  }
  return input
}

function parseName(input: unknown): string {
  if (typeof input !== "string" || !input.trim()) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "name", hint: "A view name is required."})
  }
  const name = input.trim()
  if (name.length > 120) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "name", hint: "The view name is too long."})
  }
  return name
}

function parseResourceId(input: unknown): string {
  if (typeof input !== "string" || !input.trim() || !/^[a-zA-Z0-9_.:-]+$/.test(input.trim())) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {
      field: "resourceId",
      hint: "Expected a resource identifier such as orders.order.",
    })
  }
  return input.trim()
}

/**
 * Saved data-explorer views. Views are tenant-scoped, private to their owner
 * unless shared, and mutated only by their owner or a Studio administrator.
 */
export class SavedViewsService {
  constructor(
    private readonly repository: Repository<SavedView>,
    private readonly audit: AuditService,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private requireRead(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.read) && !hasScope(principal, STUDIO_SCOPES.query)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.read})
    }
  }

  private requireWrite(principal: StudioPrincipal): void {
    if (
      !hasScope(principal, STUDIO_SCOPES.admin) &&
      !hasScope(principal, STUDIO_SCOPES.query) &&
      !hasScope(principal, STUDIO_SCOPES.read)
    ) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.admin})
    }
  }

  private sameTenant(view: SavedView, principal: StudioPrincipal): boolean {
    return (view.tenantId ?? null) === (principal.tenantId ?? null)
  }

  private visible(view: SavedView, principal: StudioPrincipal): boolean {
    if (!this.sameTenant(view, principal)) return false
    if (view.ownerId === principal.actorId) return true
    if (view.shared) return true
    return hasScope(principal, STUDIO_SCOPES.admin)
  }

  private requireVisible(id: string, principal: StudioPrincipal): Promise<SavedView> {
    return this.repository.get(id).then((view) => {
      if (!view || !this.visible(view, principal)) {
        throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: "saved-view", id})
      }
      return view
    })
  }

  async list(filter: SavedViewListFilter, principal: StudioPrincipal): Promise<SavedView[]> {
    this.requireRead(principal)
    const views = await this.repository.list()
    return views
      .filter((view) => this.visible(view, principal))
      .filter((view) => !filter.resourceId || view.resourceId === filter.resourceId)
      .filter((view) => filter.shared === undefined || view.shared === filter.shared)
      .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
      .map((view) => structuredClone(view))
  }

  async get(id: string, principal: StudioPrincipal): Promise<SavedView> {
    this.requireRead(principal)
    return structuredClone(await this.requireVisible(id, principal))
  }

  async create(input: SavedViewInput, principal: StudioPrincipal, requestId?: string): Promise<SavedView> {
    this.requireWrite(principal)
    const view: SavedView = {
      id: `view-${randomUUID()}`,
      resourceId: parseResourceId(input.resourceId),
      name: parseName(input.name),
      columns: parseColumns(input.columns),
      filters: parseFilters(input.filters),
      sort: parseSort(input.sort),
      ownerId: principal.actorId,
      tenantId: principal.tenantId ?? null,
      shared: parseShared(input.shared),
      createdAt: new Date(this.now()).toISOString(),
    }
    await this.repository.put(view)
    await this.audit.record({
      action: "saved-view.create",
      target: view.id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {resourceId: view.resourceId, name: view.name, shared: view.shared},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.SAVED_VIEW_CREATED,
      {id: view.id, resourceId: view.resourceId, name: view.name, shared: view.shared},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return structuredClone(view)
  }

  async update(
    id: string,
    input: Partial<SavedViewInput>,
    principal: StudioPrincipal,
    requestId?: string,
  ): Promise<SavedView> {
    this.requireWrite(principal)
    const existing = await this.requireVisible(id, principal)
    if (existing.ownerId !== principal.actorId && !hasScope(principal, STUDIO_SCOPES.admin)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.admin})
    }
    const next: SavedView = {
      ...existing,
      resourceId: input.resourceId === undefined ? existing.resourceId : parseResourceId(input.resourceId),
      name: input.name === undefined ? existing.name : parseName(input.name),
      columns: input.columns === undefined ? existing.columns : parseColumns(input.columns),
      filters: input.filters === undefined ? existing.filters : parseFilters(input.filters),
      sort: input.sort === undefined ? existing.sort : parseSort(input.sort),
      shared: input.shared === undefined ? existing.shared : parseShared(input.shared),
    }
    await this.repository.put(next)
    await this.audit.record({
      action: "saved-view.update",
      target: id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      before: {name: existing.name, shared: existing.shared},
      after: {name: next.name, shared: next.shared},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.SAVED_VIEW_UPDATED,
      {id, resourceId: next.resourceId, name: next.name, shared: next.shared},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return structuredClone(next)
  }

  async delete(id: string, principal: StudioPrincipal, requestId?: string): Promise<{id: string; deleted: boolean}> {
    this.requireWrite(principal)
    const existing = await this.requireVisible(id, principal)
    if (existing.ownerId !== principal.actorId && !hasScope(principal, STUDIO_SCOPES.admin)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.admin})
    }
    await this.repository.delete(id)
    await this.audit.record({
      action: "saved-view.delete",
      target: id,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      before: {resourceId: existing.resourceId, name: existing.name},
    })
    await this.audit.emitEvent(
      STUDIO_EVENTS.SAVED_VIEW_DELETED,
      {id, resourceId: existing.resourceId, name: existing.name},
      {actorId: principal.actorId, tenantId: principal.tenantId ?? undefined, correlationId: requestId},
    )
    return {id, deleted: true}
  }
}
