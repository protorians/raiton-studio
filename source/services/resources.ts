import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioResource} from "../types.ts"

export interface ResourceRegistration {
  resource: StudioResource
  /** Optional explicit CQRS handler names; defaults to `${id}.${action}`. */
  handlers?: Partial<Record<"list" | "read" | "create" | "update" | "delete", string>>
  /** Fields classified sensitive; encrypted through the vault hook when active. */
  sensitiveFields?: string[]
}

export class ResourceRegistry {
  private readonly resources = new Map<string, ResourceRegistration>()

  register(registration: ResourceRegistration): void {
    const key = `${registration.resource.module}.${registration.resource.name}`
    this.resources.set(key, registration)
  }

  remove(module: string, name: string): boolean {
    return this.resources.delete(`${module}.${name}`)
  }

  list(): StudioResource[] {
    return [...this.resources.values()].map((entry) => structuredClone(entry.resource))
  }

  registrations(): ResourceRegistration[] {
    return [...this.resources.values()]
  }

  get(module: string, name: string): ResourceRegistration | null {
    return this.resources.get(`${module}.${name}`) ?? null
  }

  require(module: string, name: string): ResourceRegistration {
    const registration = this.get(module, name)
    if (!registration) {
      throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {resource: `${module}.${name}`})
    }
    return registration
  }
}
