import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {ProjectRegistryEntry} from "../types.ts"

export const HUB_REGISTRY_FILE = "studio.projects.json"

export interface HubRegistryDocument {
  version: number
  projects: ProjectRegistryEntry[]
}

const FORBIDDEN_CREDENTIAL_KEYS = /(token|secret|password|credential|authorization|apikey|api_key)/i

function validateEntry(raw: unknown): ProjectRegistryEntry {
  if (!raw || typeof raw !== "object") {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "projects", hint: "Invalid project entry."})
  }
  const entry = raw as Record<string, unknown>
  for (const key of Object.keys(entry)) {
    if (key === "tokenEnv") continue
    if (FORBIDDEN_CREDENTIAL_KEYS.test(key)) {
      throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
        field: key,
        hint: "The hub registry stores tokenEnv references, never credentials.",
      })
    }
  }
  if (typeof entry.id !== "string" || !entry.id.trim()) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "id", hint: "A project id is required."})
  }
  if (typeof entry.url !== "string") {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "url", hint: "A project url is required."})
  }
  let parsed: URL
  try {
    parsed = new URL(entry.url)
  } catch {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "url", hint: "Expected an absolute URL."})
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {field: "url", hint: "Expected an http(s) URL."})
  }
  if (parsed.username || parsed.password) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
      field: "url",
      hint: "Credentials in project URLs are forbidden; use tokenEnv.",
    })
  }
  if (
    entry.tokenEnv !== undefined &&
    (typeof entry.tokenEnv !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(entry.tokenEnv))
  ) {
    throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
      field: "tokenEnv",
      hint: "tokenEnv must be an environment variable name.",
    })
  }
  return {
    id: entry.id,
    name: typeof entry.name === "string" && entry.name.trim() ? entry.name : entry.id,
    url: entry.url,
    environment: typeof entry.environment === "string" ? entry.environment : "development",
    tokenEnv: typeof entry.tokenEnv === "string" ? entry.tokenEnv : undefined,
    tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
  }
}

export class HubRegistryService {
  constructor(private readonly workdir: string = process.cwd()) {}

  registryPath(): string {
    return path.resolve(this.workdir, HUB_REGISTRY_FILE)
  }

  load(): HubRegistryDocument {
    const file = this.registryPath()
    if (!fs.existsSync(file)) return {version: 1, projects: []}
    let raw: unknown
    try {
      raw = JSON.parse(fs.readFileSync(file, "utf8"))
    } catch (error) {
      throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
        file: HUB_REGISTRY_FILE,
        message: error instanceof Error ? error.message : String(error),
      })
    }
    const document = raw as Record<string, unknown>
    const projectsRaw = Array.isArray(document.projects) ? document.projects : []
    const projects = projectsRaw.map(validateEntry)
    const ids = new Set<string>()
    for (const project of projects) {
      if (ids.has(project.id)) {
        throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
          field: "id",
          hint: `Duplicate project id "${project.id}".`,
        })
      }
      ids.add(project.id)
    }
    return {version: typeof document.version === "number" ? document.version : 1, projects}
  }

  save(document: HubRegistryDocument): void {
    const projects = document.projects.map(validateEntry)
    const ids = new Set<string>()
    for (const project of projects) {
      if (ids.has(project.id)) {
        throw new StudioError(STUDIO_ERRORS.CONFIG_INVALID, {
          field: "id",
          hint: `Duplicate project id "${project.id}".`,
        })
      }
      ids.add(project.id)
    }
    const validated: HubRegistryDocument = {
      version: document.version ?? 1,
      projects,
    }
    fs.writeFileSync(this.registryPath(), `${JSON.stringify(validated, null, 2)}\n`, "utf8")
  }

  list(): ProjectRegistryEntry[] {
    return this.load().projects
  }

  get(id: string): ProjectRegistryEntry | null {
    return this.list().find((project) => project.id === id) ?? null
  }
}
