import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {STUDIO_EVENTS} from "../events.ts"
import {STUDIO_SCOPES, type StudioConfig, type StudioLocale, type StudioPrincipal} from "../types.ts"
import {renderArchitectureHtml} from "./architecture-render.ts"
import type {AuditService} from "./audit.ts"
import {hasScope} from "./auth.ts"

export type ArchitectureNodeKind =
  | "route"
  | "controller"
  | "service"
  | "repository"
  | "plugin"
  | "middleware"
  | "hook"
  | "guard"
  | "event"
  | "subscriber"
  | "queue"
  | "processor"
  | "scheduler"
  | "command"
  | "query"
  | "handler"
  | "module"
  | "agent"
  | "kit"
  | "resource"
  | "socket"
  | "mcp"
  | "adapter"
  | "bridge"
  | "external"

export type ArchitectureLayer =
  | "entry"
  | "application"
  | "domain"
  | "messaging"
  | "infrastructure"
  | "module"
  | "binding"
  | "external"

export type ArchitectureEdgeKind =
  | "route"
  | "injects"
  | "imports"
  | "binds"
  | "handles"
  | "listens"
  | "queues"
  | "schedules"
  | "requires"
  | "exposes"
  | "hooks"
  | "uses"

export type ArchitectureOrigin = "scan" | "bridge" | "package" | "manifest"

export interface ArchitectureNode {
  id: string
  kind: ArchitectureNodeKind
  layer: ArchitectureLayer
  label: string
  name?: string
  file?: string
  origin?: ArchitectureOrigin
  package?: string
  metadata?: Record<string, unknown>
}

export interface ArchitectureEdge {
  id: string
  source: string
  target: string
  kind: ArchitectureEdgeKind
  label?: string
}

export interface ArchitectureBoundary {
  id: string
  label: string
  kind: "layer" | "origin" | "package" | "module"
  contains: string[]
}

export interface ArchitectureStats {
  nodes: number
  edges: number
  artifacts: number
  filesScanned: number
  injectionBindings: number
  truncated: boolean
  byKind: Record<string, number>
  byLayer: Record<string, number>
  byEdgeKind: Record<string, number>
}

export interface ArchitectureGraph {
  schemaVersion: "1.0.0"
  generatedAt: string
  source: "scan" | "manifest" | "hybrid"
  title: string
  project: {
    name?: string
    version?: string
    rootDir: string
    workdir: string
    framework?: {name?: string; version?: string}
  }
  stats: ArchitectureStats
  nodes: ArchitectureNode[]
  edges: ArchitectureEdge[]
  boundaries: ArchitectureBoundary[]
  warnings: string[]
}

export interface ArchifyDiagram {
  schema_version: 1
  diagram_type: "architecture"
  meta: {
    title: string
    subtitle?: string
    output: string
    quality_profile: "standard"
    locale?: string
  }
  components: Array<{
    id: string
    type: "frontend" | "backend" | "database" | "cloud" | "security" | "messagebus" | "external"
    label: string
    sublabel?: string
    tag?: string
    explanation?: string
    sources?: Array<{path: string; line?: number}>
    pos: [number, number]
    size: [number, number]
  }>
  boundaries: Array<{
    kind: "region" | "security-group"
    label: string
    wraps: string[]
  }>
  connections: Array<{
    id: string
    from: string
    to: string
    label?: string
    variant?: "default" | "emphasis" | "security" | "dashed"
  }>
  cards: Array<{
    dot: "cyan" | "emerald" | "violet" | "amber" | "rose" | "orange" | "slate"
    title: string
    items: string[]
  }>
}

export interface ArchitectureMapOptions {
  title?: string
  output?: string
  locale?: StudioLocale | string
  layer?: string
  kind?: string
  origin?: string
  rootDir?: string
  refresh?: boolean
}

export const ARCHITECTURE_LAYERS: readonly ArchitectureLayer[] = [
  "entry",
  "application",
  "domain",
  "messaging",
  "infrastructure",
  "module",
  "binding",
  "external",
]

const LAYER_LABELS: Record<ArchitectureLayer, string> = {
  entry: "Entry points",
  application: "Application",
  domain: "Domain",
  messaging: "Messaging & schedules",
  infrastructure: "Infrastructure",
  module: "Modules & kits",
  binding: "Bindings",
  external: "External",
}

const LAYER_BY_KIND: Record<ArchitectureNodeKind, ArchitectureLayer> = {
  route: "entry",
  controller: "entry",
  socket: "entry",
  mcp: "entry",
  service: "application",
  plugin: "application",
  middleware: "application",
  hook: "application",
  guard: "application",
  handler: "application",
  agent: "application",
  resource: "application",
  command: "messaging",
  query: "messaging",
  event: "messaging",
  subscriber: "messaging",
  queue: "messaging",
  processor: "messaging",
  scheduler: "messaging",
  repository: "infrastructure",
  adapter: "infrastructure",
  module: "module",
  kit: "module",
  bridge: "binding",
  external: "external",
}

const CLASS_KINDS = new Set<ArchitectureNodeKind>([
  "controller",
  "service",
  "repository",
  "plugin",
  "middleware",
  "hook",
  "guard",
  "subscriber",
  "processor",
  "scheduler",
  "handler",
  "module",
  "agent",
  "kit",
  "adapter",
  "socket",
  "mcp",
])

const ARTIFACT_TYPE_KINDS: Record<string, ArchitectureNodeKind> = {
  controller: "controller",
  plugin: "plugin",
  service: "service",
  repository: "repository",
  middleware: "middleware",
  hook: "hook",
  listener: "subscriber",
  subscriber: "subscriber",
  consumer: "subscriber",
  "event-handler": "subscriber",
  projector: "subscriber",
  event: "event",
  "event-contract": "event",
  queue: "queue",
  processor: "processor",
  scheduler: "scheduler",
  task: "scheduler",
  cron: "scheduler",
  job: "scheduler",
  "command-handler": "handler",
  "query-handler": "handler",
  "cqrs-handler": "handler",
  handler: "handler",
  module: "module",
  agent: "agent",
  kit: "kit",
  socket: "socket",
  mcp: "mcp",
  adapter: "adapter",
  provider: "adapter",
  strategy: "adapter",
  "use-case": "service",
  guard: "guard",
  resolver: "controller",
}

const DECORATOR_KINDS: Record<string, ArchitectureNodeKind> = {
  Controllable: "controller",
  Controller: "controller",
  Plugin: "plugin",
  RaitonPlugin: "plugin",
  EventSubscriber: "subscriber",
  CommandHandler: "handler",
  QueryHandler: "handler",
  Scheduler: "scheduler",
  McpServer: "mcp",
  Socket: "socket",
  HookFor: "hook",
  Module: "module",
  Agent: "agent",
  Kit: "kit",
  Injectable: "service",
}

const ARTIFACT_KIND_MAP: Record<string, ArchitectureNodeKind> = {
  controller: "controller",
  socket: "socket",
  mcp: "mcp",
  scheduler: "scheduler",
  event: "subscriber",
  di: "service",
  middleware: "middleware",
  hook: "hook",
  "artifact-hook": "hook",
  plugin: "plugin",
  module: "module",
  agent: "agent",
  kit: "kit",
}

const ROUTE_DECORATORS: Record<string, string> = {
  Get: "GET",
  Post: "POST",
  Put: "PUT",
  Patch: "PATCH",
  Delete: "DELETE",
  Head: "HEAD",
  Options: "OPTIONS",
  Trace: "TRACE",
}

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  ".next",
  ".turbo",
  ".cache",
  "specs",
  ".specify",
  ".archify",
  "tests",
  "test",
  "__tests__",
])

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs", ".mts", ".cts"])
const MAX_FILE_BYTES = 512 * 1024
const MAX_NODES = 500
const BUILTIN_PARAM_TYPES = new Set([
  "string",
  "number",
  "boolean",
  "object",
  "any",
  "unknown",
  "void",
  "never",
  "null",
  "undefined",
  "bigint",
  "symbol",
  "Date",
  "Promise",
  "Array",
  "Map",
  "Set",
  "Record",
  "Buffer",
  "Request",
  "Response",
  "URL",
  "Error",
  "Function",
  "Object",
])

function slugId(value: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[^\w-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
  const withPrefix = /^[A-Za-z]/.test(cleaned) ? cleaned : `n_${cleaned || "item"}`
  return withPrefix.slice(0, 72) || "node"
}

function normalizeName(value: string): string {
  return value.trim().toLowerCase()
}

function normalizeRoutePath(prefix: string, routePath: string): string {
  const joined = `/${prefix}/${routePath}`.replace(/\/+/g, "/")
  return joined.length > 1 && joined.endsWith("/") ? joined.slice(0, -1) : joined
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function stringOption(args: string, key: string): string | undefined {
  const match = new RegExp(`${escapeRegExp(key)}\\s*:\\s*['"\`]([^'"\`]+)['"\`]`).exec(args)
  return match?.[1]
}

function arrayOption(args: string, key: string): string[] {
  const match = new RegExp(`${escapeRegExp(key)}\\s*:\\s*\\[([^\\]]*)\\]`).exec(args)
  if (!match) return []
  const values: string[] = []
  for (const entry of match[1]!.matchAll(/['"]([^'"]+)['"]|([A-Za-z_][\w.-]*)/g)) {
    const value = entry[1] ?? entry[2]
    if (value) values.push(value)
  }
  return values
}

function firstStringArg(args: string): string | undefined {
  const match = /^\s*['"`]([^'"`]*)['"`]/.exec(args)
  if (match) return match[1]
  return stringOption(args, "name") ?? stringOption(args, "prefix") ?? stringOption(args, "path")
}

function firstIdentifierArg(args: string): string | undefined {
  const match = /^\s*([A-Za-z_][\w]*)/.exec(args)
  return match?.[1]
}

interface DecoratorToken {
  name: string
  args: string
  start: number
  end: number
}

function scanDecorators(content: string): DecoratorToken[] {
  const output: DecoratorToken[] = []
  let index = 0
  const length = content.length
  while (index < length) {
    const char = content[index]
    if (char === "/" && content[index + 1] === "/") {
      index = content.indexOf("\n", index + 2)
      if (index < 0) break
      continue
    }
    if (char === "/" && content[index + 1] === "*") {
      const end = content.indexOf("*/", index + 2)
      index = end < 0 ? length : end + 2
      continue
    }
    if (char === "'" || char === '"' || char === "`") {
      index = skipString(content, index)
      continue
    }
    if (char === "@") {
      const nameMatch = /^@([A-Za-z_][\w]*)/.exec(content.slice(index))
      if (!nameMatch) {
        index += 1
        continue
      }
      const start = index
      let cursor = index + nameMatch[0].length
      let args = ""
      if (content[cursor] === "(") {
        const end = findMatching(content, cursor, "(", ")")
        if (end > cursor) {
          args = content.slice(cursor + 1, end)
          cursor = end + 1
        }
      }
      output.push({name: nameMatch[1]!, args, start, end: cursor})
      index = cursor
      continue
    }
    index += 1
  }
  return output
}

function skipString(content: string, start: number): number {
  const quote = content[start]
  let index = start + 1
  while (index < content.length) {
    const char = content[index]
    if (char === "\\") {
      index += 2
      continue
    }
    if (char === quote) return index + 1
    index += 1
  }
  return content.length
}

function findMatching(content: string, start: number, open: string, close: string): number {
  let depth = 0
  let index = start
  while (index < content.length) {
    const char = content[index]
    if (char === "/" && content[index + 1] === "/") {
      index = content.indexOf("\n", index + 2)
      if (index < 0) return -1
      continue
    }
    if (char === "/" && content[index + 1] === "*") {
      const end = content.indexOf("*/", index + 2)
      index = end < 0 ? content.length : end + 2
      continue
    }
    if (char === "'" || char === '"' || char === "`") {
      index = skipString(content, index)
      continue
    }
    if (char === open) depth += 1
    else if (char === close) {
      depth -= 1
      if (depth === 0) return index
    }
    index += 1
  }
  return -1
}

function splitTopLevel(content: string, delimiter = ","): string[] {
  const output: string[] = []
  let depthParenthesis = 0
  let depthBrace = 0
  let depthBracket = 0
  let start = 0
  let index = 0
  while (index < content.length) {
    const char = content[index]
    if (char === "'" || char === '"' || char === "`") {
      index = skipString(content, index)
      continue
    }
    if (char === "(") depthParenthesis += 1
    else if (char === ")") depthParenthesis -= 1
    else if (char === "{") depthBrace += 1
    else if (char === "}") depthBrace -= 1
    else if (char === "[") depthBracket += 1
    else if (char === "]") depthBracket -= 1
    else if (char === delimiter && depthParenthesis === 0 && depthBrace === 0 && depthBracket === 0) {
      output.push(content.slice(start, index))
      start = index + 1
    }
    index += 1
  }
  output.push(content.slice(start))
  return output.map((part) => part.trim()).filter(Boolean)
}

function guessKind(name: string): ArchitectureNodeKind {
  const lower = name.toLowerCase()
  if (lower.endsWith("controller")) return "controller"
  if (lower.endsWith("middleware")) return "middleware"
  if (lower.endsWith("subscriber") || lower.endsWith("listener") || lower.endsWith("consumer")) return "subscriber"
  if (lower.endsWith("handler")) return "handler"
  if (lower.endsWith("plugin")) return "plugin"
  if (lower.endsWith("repository")) return "repository"
  if (lower.endsWith("scheduler")) return "scheduler"
  if (lower.endsWith("processor")) return "processor"
  if (lower.endsWith("module")) return "module"
  if (lower.endsWith("agent")) return "agent"
  if (lower.endsWith("kit")) return "kit"
  if (lower.endsWith("adapter") || lower.endsWith("provider") || lower.endsWith("strategy")) return "adapter"
  if (lower.endsWith("guard")) return "guard"
  if (lower.endsWith("hook")) return "hook"
  if (lower.endsWith("mcp") || lower.endsWith("mcpserver")) return "mcp"
  if (lower.endsWith("socket")) return "socket"
  return "service"
}

function fileArtifactKind(relative: string): ArchitectureNodeKind | undefined {
  const base = path.posix.basename(relative)
  const match = /^.+\.([a-zA-Z0-9-]+)\.(?:[cm]?[jt]sx?)$/.exec(base)
  if (!match) return undefined
  return ARTIFACT_TYPE_KINDS[match[1]!.toLowerCase()]
}

function decoratorKind(decorators: DecoratorToken[]): ArchitectureNodeKind | undefined {
  for (const decorator of decorators) {
    const kind = DECORATOR_KINDS[decorator.name]
    if (kind && kind !== "service") return kind
  }
  for (const decorator of decorators) {
    if (DECORATOR_KINDS[decorator.name]) return DECORATOR_KINDS[decorator.name]
  }
  return undefined
}

interface ScannedClass {
  name: string
  kind: ArchitectureNodeKind
  file: string
  relative: string
  decorators: DecoratorToken[]
  dependencies: string[]
  routes: Array<{method: string; path: string; handler: string}>
  events: string[]
  messages: Array<{kind: "command" | "query"; name: string}>
  metadata: Record<string, unknown>
  requires: string[]
  hookTarget?: string
  bridgeSymbols?: string[]
}

interface ScannedFile {
  relative: string
  absolute: string
  isBridge: boolean
  imports: Map<string, string>
  classes: ScannedClass[]
  importedFiles: Set<string>
  bridgeSymbols: string[]
}

function resolveImportFile(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null
  const base = path.resolve(path.dirname(fromFile), specifier)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    `${base}.cjs`,
    `${base}.mts`,
    `${base}.cts`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    path.join(base, "index.js"),
  ]
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
    } catch {
      // ignore unreadable candidates
    }
  }
  return null
}

function parseImportClause(clause: string): Array<{local: string; imported: string}> {
  const entries: Array<{local: string; imported: string}> = []
  const trimmed = clause.trim().replace(/^type\s+/, "")
  const braceIndex = trimmed.indexOf("{")
  const beforeBrace = (braceIndex >= 0 ? trimmed.slice(0, braceIndex) : trimmed)
    .replace(/,\s*$/, "")
    .replace(/^\*\s+as\s+.*$/, "")
    .trim()
  if (beforeBrace) {
    const local = beforeBrace.replace(/^type\s+/, "").trim()
    if (/^[A-Za-z_]\w*$/.test(local)) entries.push({local, imported: "default"})
  }
  if (braceIndex >= 0) {
    const end = trimmed.indexOf("}", braceIndex)
    if (end > braceIndex) {
      for (const raw of trimmed.slice(braceIndex + 1, end).split(",")) {
        const part = raw.trim().replace(/^type\s+/, "")
        if (!part) continue
        const [importedRaw, localRaw] = part.split(/\s+as\s+/)
        const imported = importedRaw?.trim()
        const local = (localRaw ?? importedRaw)?.trim()
        if (imported && local && /^[A-Za-z_]\w*$/.test(local)) entries.push({local, imported})
      }
    }
  }
  return entries
}

function parseImports(content: string, file: string): {imports: Map<string, string>; resolved: Set<string>} {
  const imports = new Map<string, string>()
  const resolved = new Set<string>()
  const patterns = [
    /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g,
    /export\s+(?:type\s+)?\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']/g,
  ]
  for (const pattern of patterns) {
    for (const match of content.matchAll(pattern)) {
      const clause = match[1] ?? ""
      const specifier = match[2] ?? ""
      const target = resolveImportFile(file, specifier)
      if (!target) continue
      resolved.add(target)
      for (const entry of parseImportClause(clause)) {
        imports.set(entry.local, target)
      }
    }
  }
  return {imports, resolved}
}

function parseConstructorDependencies(body: string, injectProperties: boolean): string[] {
  const dependencies: string[] = []
  const constructorMatch = /\bconstructor\s*\(/.exec(body)
  if (constructorMatch) {
    const open = body.indexOf("(", constructorMatch.index)
    const close = findMatching(body, open, "(", ")")
    if (close > open) {
      const parameters = splitTopLevel(body.slice(open + 1, close))
      for (const parameter of parameters) {
        const injectMatch = /@Inject\s*\(([^)]*)\)/.exec(parameter)
        let token: string | undefined
        if (injectMatch) {
          const raw = injectMatch[1]!.trim()
          token = /^['"`]([^'"`]+)['"`]$/.exec(raw)?.[1] ?? firstIdentifierArg(raw)
        }
        if (!token) {
          const cleaned = parameter.replace(/@[A-Za-z_]\w*(?:\([^)]*\))?/g, " ").trim()
          const typeMatch = /:\s*([A-Za-z_][\w.]*)/.exec(cleaned)
          const type = typeMatch?.[1]
          if (type && !BUILTIN_PARAM_TYPES.has(type) && /^[A-Za-z_]\w*$/.test(type)) token = type
        }
        if (token && /^[A-Za-z_][\w.-]*$/.test(token) && !dependencies.includes(token)) dependencies.push(token)
      }
    }
  }
  if (injectProperties) {
    const propertyPattern =
      /@Inject\s*\(([^)]*)\)\s*(?:(?:public|private|protected|readonly|declare|override)\s+)*([A-Za-z_]\w*)\s*:\s*([A-Za-z_][\w.]*)/g
    for (const match of body.matchAll(propertyPattern)) {
      const raw = match[1]!.trim()
      const token =
        /^['"`]([^'"`]+)['"`]$/.exec(raw)?.[1] ??
        firstIdentifierArg(raw) ??
        (/^[A-Za-z_]\w*$/.test(match[3]!) ? match[3]! : undefined)
      if (token && /^[A-Za-z_][\w.-]*$/.test(token) && !dependencies.includes(token)) dependencies.push(token)
    }
  }
  return dependencies
}

function decoratorsAttachedTo(
  decorators: DecoratorToken[],
  content: string,
  declarationStart: number,
): DecoratorToken[] {
  const before = decorators.filter((decorator) => decorator.end <= declarationStart)
  const selected: DecoratorToken[] = []
  let cursor = declarationStart
  for (let index = before.length - 1; index >= 0; index -= 1) {
    const decorator = before[index]!
    const gap = content.slice(decorator.end, cursor)
    if (!/^[\s]*(?:(?:export|default|abstract|declare)\s+)*$/.test(gap)) break
    selected.unshift(decorator)
    cursor = decorator.start
    if (selected.length >= 24) break
  }
  return selected
}

function parseMethodNameAfter(content: string, decoratorEnd: number): string | undefined {
  const match =
    /^\s*(?:(?:public|private|protected|static|async|override|readonly|get|set)\s+)*([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(/.exec(
      content.slice(decoratorEnd, decoratorEnd + 600),
    )
  return match?.[1]
}

function scanSourceFile(absolute: string, relative: string): ScannedFile | null {
  let content: string
  try {
    const stat = fs.statSync(absolute)
    if (stat.size > MAX_FILE_BYTES) return null
    content = fs.readFileSync(absolute, "utf8")
  } catch {
    return null
  }
  const isBridge = /(^|[\\/])artifacts\.bridge\.[cm]?[jt]s$/.test(relative)
  const kindHint = fileArtifactKind(relative)
  const decorated =
    /@(?:Controllable|Controller|Plugin|RaitonPlugin|EventSubscriber|CommandHandler|QueryHandler|Scheduler|McpServer|Socket|HookFor|Module|Agent|Kit|Injectable)\b/.test(
      content,
    )
  if (!isBridge && !kindHint && !decorated) return null

  const {imports, resolved} = parseImports(content, absolute)
  const decorators = scanDecorators(content)
  const classes: ScannedClass[] = []

  for (const match of content.matchAll(/(?:^|[^\w])class\s+([A-Za-z_][\w]*)/g)) {
    const name = match[1]!
    const classKeywordStart = (match.index ?? 0) + match[0].lastIndexOf("class")
    const braceIndex = content.indexOf("{", classKeywordStart)
    if (braceIndex < 0) continue
    const bodyEnd = findMatching(content, braceIndex, "{", "}")
    if (bodyEnd < 0) continue
    const body = content.slice(braceIndex + 1, bodyEnd)
    const classDecorators = decoratorsAttachedTo(decorators, content, classKeywordStart)
    const decoratedKind = decoratorKind(classDecorators)
    const kind =
      decoratedKind && decoratedKind !== "service" ? decoratedKind : (kindHint ?? decoratedKind ?? guessKind(name))
    const metadata: Record<string, unknown> = {}
    const routes: Array<{method: string; path: string; handler: string}> = []
    const events: string[] = []
    const messages: Array<{kind: "command" | "query"; name: string}> = []
    const requires: string[] = []
    let hookTarget: string | undefined

    let prefix = ""
    for (const decorator of classDecorators) {
      if (decorator.name === "Controllable" || decorator.name === "Controller") {
        prefix = firstStringArg(decorator.args) ?? stringOption(decorator.args, "prefix") ?? ""
      } else if (
        decorator.name === "Plugin" ||
        decorator.name === "RaitonPlugin" ||
        decorator.name === "Agent" ||
        decorator.name === "Kit" ||
        decorator.name === "Module" ||
        decorator.name === "McpServer" ||
        decorator.name === "Scheduler" ||
        decorator.name === "EventSubscriber"
      ) {
        const optionName = firstStringArg(decorator.args)
        if (optionName) metadata.decoratorName = optionName
        const description = stringOption(decorator.args, "description")
        if (description) metadata.description = description
        const queue = stringOption(decorator.args, "queue")
        if (queue) metadata.queue = queue
        const routePath = decorator.name === "McpServer" ? stringOption(decorator.args, "path") : undefined
        if (routePath) metadata.path = routePath
        const transport = stringOption(decorator.args, "transport")
        if (transport) metadata.transport = transport
        const model = stringOption(decorator.args, "model")
        if (model) metadata.model = model
        const provider = stringOption(decorator.args, "provider")
        if (provider) metadata.provider = provider
        requires.push(...arrayOption(decorator.args, "requires"))
      } else if (decorator.name === "CommandHandler" || decorator.name === "QueryHandler") {
        const reference = firstStringArg(decorator.args) ?? firstIdentifierArg(decorator.args)
        if (reference) {
          messages.push({kind: decorator.name === "CommandHandler" ? "command" : "query", name: reference})
        }
      } else if (decorator.name === "HookFor") {
        hookTarget = firstIdentifierArg(decorator.args)
      } else if (decorator.name === "Socket") {
        const namespace = firstStringArg(decorator.args)
        if (namespace) metadata.namespace = namespace
      }
    }

    for (const decorator of decorators) {
      if (decorator.start <= braceIndex || decorator.end >= bodyEnd) continue
      if (ROUTE_DECORATORS[decorator.name]) {
        const handler = parseMethodNameAfter(content, decorator.end)
        if (!handler) continue
        const routePath = firstStringArg(decorator.args) ?? ""
        routes.push({
          method: ROUTE_DECORATORS[decorator.name]!,
          path: normalizeRoutePath(prefix, routePath),
          handler,
        })
      } else if (decorator.name === "OnEvent" || decorator.name === "EventHandler") {
        const eventName = firstStringArg(decorator.args) ?? firstIdentifierArg(decorator.args)
        if (eventName) events.push(eventName)
      } else if (
        decorator.name === "Cron" ||
        decorator.name === "Every" ||
        decorator.name === "Interval" ||
        decorator.name === "Timeout" ||
        decorator.name === "Task"
      ) {
        const jobs = Array.isArray(metadata.jobs) ? (metadata.jobs as unknown[]) : []
        const label =
          decorator.name === "Task"
            ? (firstStringArg(decorator.args) ?? "task")
            : decorator.name === "Cron"
              ? `cron ${firstStringArg(decorator.args) ?? ""}`.trim()
              : decorator.name === "Timeout"
                ? `timeout ${firstStringArg(decorator.args) ?? ""}`.trim()
                : `${decorator.name.toLowerCase()} ${firstStringArg(decorator.args) ?? ""}`.trim()
        jobs.push(label)
        metadata.jobs = jobs
        const queue = stringOption(decorator.args, "queue")
        if (queue) metadata.queue = queue
      } else if (
        decorator.name === "McpTool" ||
        decorator.name === "McpPrompt" ||
        decorator.name === "McpResource" ||
        decorator.name === "McpResourceTemplate"
      ) {
        const elements = Array.isArray(metadata.elements) ? (metadata.elements as unknown[]) : []
        const elementName = firstStringArg(decorator.args) ?? parseMethodNameAfter(content, decorator.end)
        if (elementName) {
          elements.push(
            `${decorator.name.startsWith("McpPrompt") ? "prompt" : decorator.name.startsWith("McpResource") ? "resource" : "tool"}:${elementName}`,
          )
        }
        metadata.elements = elements
      } else if (decorator.name === "AgentTool") {
        const tools = Array.isArray(metadata.tools) ? (metadata.tools as unknown[]) : []
        const toolName = parseMethodNameAfter(content, decorator.end)
        if (toolName) tools.push(toolName)
        metadata.tools = tools
      } else if (decorator.name === "OnSocketEvent" || decorator.name === "OnSocketMessage") {
        const socketEvents = Array.isArray(metadata.socketEvents) ? (metadata.socketEvents as unknown[]) : []
        const eventName = firstStringArg(decorator.args) ?? parseMethodNameAfter(content, decorator.end)
        if (eventName) socketEvents.push(eventName)
        metadata.socketEvents = socketEvents
      }
    }

    const dependencies = parseConstructorDependencies(body, true)
    if (routes.length > 0) metadata.routes = routes
    if (events.length > 0) metadata.events = events
    if (messages.length > 0) metadata.messages = messages

    classes.push({
      name,
      kind,
      file: absolute,
      relative,
      decorators: classDecorators,
      dependencies,
      routes,
      events,
      messages,
      metadata,
      requires,
      hookTarget,
    })
  }

  if (classes.length === 0 && kindHint) {
    classes.push({
      name: path.posix.basename(relative).replace(/\.[^.]+$/, ""),
      kind: kindHint,
      file: absolute,
      relative,
      decorators: [],
      dependencies: [],
      routes: [],
      events: [],
      messages: [],
      metadata: {},
      requires: [],
    })
  }

  const bridgeSymbols: string[] = []
  let fileClasses = classes
  if (isBridge) {
    const arrayPatterns = [
      /defineArtifactBridge\s*\(\s*\{[\s\S]*?artifacts\s*:\s*\[([\s\S]*?)\]/g,
      /artifacts\s*:\s*\[([\s\S]*?)\]/g,
      /export\s+(?:const|let|var)\s+artifacts\s*=\s*\[([\s\S]*?)\]/g,
    ]
    for (const pattern of arrayPatterns) {
      for (const match of content.matchAll(pattern)) {
        for (const token of match[1]!.matchAll(/[A-Za-z_][\w]*/g)) {
          const value = token[0]
          if (value === "as" || value === "type" || value === "true" || value === "false") continue
          if (!bridgeSymbols.includes(value)) bridgeSymbols.push(value)
        }
      }
    }
    if (fileClasses.length === 0) {
      fileClasses = []
    }
  }

  return {
    relative,
    absolute,
    isBridge,
    imports,
    classes: fileClasses,
    importedFiles: resolved,
    bridgeSymbols,
  }
}

function walkSourceFiles(
  root: string,
  maxFiles: number,
): {files: Array<{absolute: string; relative: string; isBridge: boolean}>; scanned: number; truncated: boolean} {
  const files: Array<{absolute: string; relative: string; isBridge: boolean}> = []
  let scanned = 0
  let truncated = false
  if (!fs.existsSync(root)) return {files, scanned, truncated}

  const visit = (directory: string) => {
    if (truncated) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(directory, {withFileTypes: true})
    } catch {
      return
    }
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (truncated) return
      const absolute = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        if (EXCLUDED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue
        visit(absolute)
        continue
      }
      if (!entry.isFile()) continue
      const extension = path.extname(entry.name).toLowerCase()
      if (!SOURCE_EXTENSIONS.has(extension)) continue
      if (/\.d\.[cm]?[jt]s$/.test(entry.name)) continue
      if (/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(entry.name)) continue
      if (scanned >= maxFiles) {
        truncated = true
        return
      }
      scanned += 1
      files.push({
        absolute,
        relative: path.relative(root, absolute).split(path.sep).join("/"),
        isBridge: /(^|[\\/])artifacts\.bridge\.[cm]?[jt]s$/.test(entry.name),
      })
    }
  }
  visit(root)
  return {files, scanned, truncated}
}

interface BuilderOptions {
  now: () => number
  manifest: () => Record<string, any>
  liveManifest?: () => Record<string, any> | null | Promise<Record<string, any> | null>
  workdir: string
  config: StudioConfig
}

class GraphBuilder {
  readonly nodes = new Map<string, ArchitectureNode>()
  readonly edges = new Map<string, ArchitectureEdge>()
  readonly warnings: string[] = []
  private readonly classIndex = new Map<string, string>()
  private readonly aliasIndex = new Map<string, string>()
  private readonly entityIndex = new Map<string, string>()
  private readonly usedIds = new Set<string>()
  private readonly edgeKeys = new Set<string>()
  private readonly origins = new Map<string, ArchitectureOrigin>()
  private truncated = false
  private injectionBindings = 0
  private artifacts = 0
  private usedManifest = false
  private usedScan = false
  private projectName: string | undefined
  private projectVersion: string | undefined
  private framework: {name?: string; version?: string} | undefined

  constructor(readonly options: BuilderOptions) {}

  private uniqueId(base: string): string {
    if (!this.usedIds.has(base)) {
      this.usedIds.add(base)
      return base
    }
    let counter = 2
    while (this.usedIds.has(`${base}_${counter}`)) counter += 1
    const id = `${base}_${counter}`
    this.usedIds.add(id)
    return id
  }

  private lookup(kind: ArchitectureNodeKind, name: string): string | undefined {
    const normalized = normalizeName(name)
    if (CLASS_KINDS.has(kind)) {
      return this.classIndex.get(normalized) ?? this.aliasIndex.get(normalized)
    }
    return this.entityIndex.get(`${kind}:${normalized}`)
  }

  ensure(
    kind: ArchitectureNodeKind,
    name: string,
    options: {
      label?: string
      file?: string
      origin?: ArchitectureOrigin
      package?: string
      metadata?: Record<string, unknown>
      alias?: string[]
      idHint?: string
    } = {},
  ): string | null {
    const label = (options.label ?? name).trim() || name
    const existing = this.lookup(kind, name) ?? (CLASS_KINDS.has(kind) ? this.lookup(kind, label) : undefined)
    if (existing) {
      const node = this.nodes.get(existing)
      if (node) {
        if (options.file && !node.file) node.file = options.file
        if (options.origin && (options.origin === "package" || !node.origin || node.origin === "manifest")) {
          node.origin = options.origin
        }
        if (options.package && !node.package) node.package = options.package
        if (options.metadata) {
          node.metadata = {...(node.metadata ?? {}), ...prune(options.metadata)}
        }
        for (const alias of options.alias ?? []) {
          if (alias) this.aliasIndex.set(normalizeName(alias), existing)
        }
      }
      return existing
    }
    if (this.nodes.size >= MAX_NODES) {
      if (!this.truncated) {
        this.truncated = true
        this.warnings.push(`Architecture graph truncated at ${MAX_NODES} nodes.`)
      }
      return null
    }
    const id = this.uniqueId(options.idHint ?? slugId(`${kind}_${name}`))
    const node: ArchitectureNode = {
      id,
      kind,
      layer: LAYER_BY_KIND[kind],
      label,
      name,
      ...(options.file ? {file: options.file} : {}),
      ...(options.origin ? {origin: options.origin} : {}),
      ...(options.package ? {package: options.package} : {}),
      ...(options.metadata && Object.keys(prune(options.metadata)).length > 0
        ? {metadata: prune(options.metadata)}
        : {}),
    }
    this.nodes.set(id, node)
    if (CLASS_KINDS.has(kind)) this.classIndex.set(normalizeName(name), id)
    else this.entityIndex.set(`${kind}:${normalizeName(name)}`, id)
    if (CLASS_KINDS.has(kind)) this.aliasIndex.set(normalizeName(label), id)
    for (const alias of options.alias ?? []) {
      if (alias) this.aliasIndex.set(normalizeName(alias), id)
    }
    if (options.origin) this.origins.set(id, options.origin)
    return id
  }

  alias(name: string, id: string): void {
    if (name) this.aliasIndex.set(normalizeName(name), id)
  }

  addEdge(
    source: string | null | undefined,
    target: string | null | undefined,
    kind: ArchitectureEdgeKind,
    label?: string,
  ): void {
    if (!source || !target || source === target) return
    if (!this.nodes.has(source) || !this.nodes.has(target)) return
    if (kind === "imports" && this.hasPair(source, target, ["injects", "imports", "handles", "listens", "binds"]))
      return
    const key = `${source}|${target}|${kind}|${label ?? ""}`
    if (this.edgeKeys.has(key)) return
    this.edgeKeys.add(key)
    const id = this.uniqueId(slugId(`${kind}_${source}_${target}`))
    this.edges.set(id, {id, source, target, kind, ...(label ? {label: label.slice(0, 160)} : {})})
  }

  private hasPair(source: string, target: string, kinds: string[]): boolean {
    for (const edge of this.edges.values()) {
      if (edge.source === source && edge.target === target && kinds.includes(edge.kind)) return true
    }
    return false
  }

  countInjection(source: string | null, target: string | null): void {
    if (source && target && source !== target) this.injectionBindings += 1
  }

  markManifest(): void {
    this.usedManifest = true
  }

  markScan(): void {
    this.usedScan = true
  }

  countArtifact(): void {
    this.artifacts += 1
  }

  setProject(patch: {name?: string; version?: string; framework?: {name?: string; version?: string}}): void {
    if (patch.name && !this.projectName) this.projectName = patch.name
    if (patch.version && !this.projectVersion) this.projectVersion = patch.version
    if (patch.framework) this.framework = {...this.framework, ...patch.framework}
  }

  ingestScan(scanned: ScannedFile[], filesScanned: number, scanTruncated: boolean, rootDir: string): void {
    if (scanTruncated)
      this.warnings.push(`Source scan stopped after ${this.options.config.architecture.maxFiles} files.`)
    const filePrimaryClass = new Map<string, string>()
    const classesByName = new Map<string, string>()
    for (const file of scanned) {
      if (file.classes.length === 0) continue
      this.markScan()
      for (let classIndex = 0; classIndex < file.classes.length; classIndex += 1) {
        const entry = file.classes[classIndex]!
        const id = this.ensure(entry.kind, entry.name, {
          file: entry.relative,
          origin: "scan",
          metadata: {
            ...entry.metadata,
            ...(entry.relative ? {file: entry.relative} : {}),
            ...(classIndex === 0 ? {} : {secondary: true}),
          },
          alias: typeof entry.metadata.decoratorName === "string" ? [entry.metadata.decoratorName] : [],
        })
        if (!id) continue
        this.countArtifact()
        if (classIndex === 0) filePrimaryClass.set(file.absolute, id)
        classesByName.set(normalizeName(entry.name), id)
        if (typeof entry.metadata.decoratorName === "string")
          classesByName.set(normalizeName(entry.metadata.decoratorName), id)

        for (const dependency of entry.dependencies) {
          const target = this.ensure(guessKind(dependency), dependency, {origin: "scan"})
          this.addEdge(id, target, "injects", "injects")
          this.countInjection(id, target)
        }
        for (const message of entry.messages) {
          const target = this.ensure(message.kind, message.name, {origin: "scan"})
          this.addEdge(id, target, "handles", message.kind)
        }
        for (const eventName of entry.events) {
          const target = this.ensure("event", eventName, {origin: "scan"})
          this.addEdge(id, target, "listens", "listens")
        }
        for (const route of entry.routes) {
          const routeNode = this.ensure("route", `${route.method} ${route.path}`, {
            label: `${route.method} ${route.path}`,
            origin: "scan",
            metadata: {
              method: route.method,
              path: route.path,
              controller: entry.name,
              handler: route.handler,
              file: entry.relative,
            },
          })
          this.addEdge(routeNode, id, "route", route.handler)
        }
        const queueName = typeof entry.metadata.queue === "string" ? entry.metadata.queue : undefined
        if (queueName) {
          const queueNode = this.ensure("queue", queueName, {origin: "scan"})
          this.addEdge(id, queueNode, entry.kind === "scheduler" ? "schedules" : "queues", "queue")
        }
        for (const required of entry.requires) {
          const target = this.ensure(guessKind(required), required, {origin: "scan"})
          this.addEdge(id, target, "requires", "requires")
        }
        if (entry.hookTarget) {
          const target =
            this.lookup(guessKind(entry.hookTarget), entry.hookTarget) ??
            this.ensure(guessKind(entry.hookTarget), entry.hookTarget, {origin: "scan"})
          this.addEdge(id, target, "hooks", "hooks")
        }
      }
    }

    // Resolve static imports between artifact classes after all nodes exist.
    for (const file of scanned) {
      const source = filePrimaryClass.get(file.absolute)
      if (!source) continue
      for (const [local, targetFile] of file.imports) {
        const target = filePrimaryClass.get(targetFile)
        if (!target) continue
        const node = this.findByImportClass(local, targetFile)
        const resolved = node ?? target
        if (resolved) this.addEdge(source, resolved, "imports", "imports")
      }
    }

    // Bridge file linkage: explicit bindings to imported artifacts.
    for (const file of scanned) {
      if (!file.isBridge) continue
      this.markScan()
      const bridgeId = this.ensure("bridge", `bridge:${file.relative}`, {
        label: "Artifact Bridge",
        file: file.relative,
        origin: "scan",
        metadata: {bridgeFile: file.relative},
      })
      if (!bridgeId) continue
      const symbols = file.bridgeSymbols
      for (const symbol of symbols) {
        if (
          symbol === "artifacts" ||
          symbol === "defineArtifactBridge" ||
          symbol === "middleware" ||
          symbol === "hook" ||
          symbol === "plugin"
        )
          continue
        const targetFile = file.imports.get(symbol)
        const targetId = targetFile
          ? (filePrimaryClass.get(targetFile) ?? this.findByImportClass(symbol, targetFile))
          : classesByName.get(normalizeName(symbol))
        if (targetId) {
          this.addEdge(bridgeId, targetId, "binds", "binds")
        } else if (/^[A-Z_][\w]*$/.test(symbol) || /^[A-Za-z_]\w*$/.test(symbol)) {
          const target = this.ensure(guessKind(symbol), symbol, {origin: "scan"})
          if (target) this.addEdge(bridgeId, target, "binds", "binds")
        }
      }
      for (const [local, targetFile] of file.imports) {
        const targetId = filePrimaryClass.get(targetFile) ?? this.findByImportClass(local, targetFile)
        if (
          targetId &&
          symbols.some((symbol) => symbol === local || symbol.toLowerCase().includes(local.toLowerCase()))
        ) {
          this.addEdge(bridgeId, targetId, "binds", "binds")
        }
      }
    }

    // Package manifest artifact bridge entry point.
    const packageJsonPath = path.join(this.options.workdir, "package.json")
    if (fs.existsSync(packageJsonPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(packageJsonPath, "utf8")) as Record<string, any>
        this.setProject({
          name: typeof pkg.name === "string" ? pkg.name : undefined,
          version: typeof pkg.version === "string" ? pkg.version : undefined,
        })
        const entry = pkg.raiton?.artifacts
        if (typeof entry === "string" && entry.trim()) {
          this.markScan()
          const bridgeId = this.ensure("bridge", `package:${pkg.name ?? "package"}`, {
            label: `${pkg.name ?? "package"} artifacts`,
            file: entry,
            origin: "package",
            metadata: {artifacts: entry},
          })
          void bridgeId
        }
      } catch {
        // Malformed package.json is reported by the CLI doctor, not the map.
      }
    }
    void filesScanned
    void rootDir
  }

  private findByImportClass(local: string, targetFile: string): string | undefined {
    const fileClasses = new Map<string, string>()
    void fileClasses
    return this.aliasIndex.get(normalizeName(local)) ?? this.lookup(guessKind(local), local)
  }

  ingestManifest(manifest: Record<string, any> | null | undefined, origin: ArchitectureOrigin = "manifest"): void {
    if (!manifest || typeof manifest !== "object") return
    const beforeNodes = this.nodes.size
    const beforeEdges = this.edges.size
    if (manifest.project && typeof manifest.project === "object") {
      this.setProject({
        name: typeof manifest.project.name === "string" ? manifest.project.name : undefined,
        framework:
          manifest.framework && typeof manifest.framework === "object"
            ? {
                name: typeof manifest.framework.name === "string" ? manifest.framework.name : undefined,
                version: typeof manifest.framework.version === "string" ? manifest.framework.version : undefined,
              }
            : undefined,
      })
    }
    // Routes / controllers
    if (Array.isArray(manifest.routes)) {
      for (const route of manifest.routes) {
        if (!route || typeof route !== "object") continue
        const controllerName = typeof route.controller === "string" && route.controller ? route.controller : undefined
        const handlerName = typeof route.handler === "string" && route.handler ? route.handler : undefined
        const method = typeof route.method === "string" ? route.method.toUpperCase() : undefined
        const routePath = typeof route.path === "string" ? route.path : undefined
        const routeId =
          typeof route.id === "string" ? route.id : typeof route.routeId === "string" ? route.routeId : undefined
        const fallbackLabel = routeId ?? ([controllerName, handlerName].filter(Boolean).join(".") || "route")
        const label = method && routePath ? `${method} ${routePath}` : fallbackLabel
        const routeNode = this.ensure("route", label, {
          label,
          origin: route.origin === "bridge" || route.origin === "package" ? route.origin : origin,
          file: typeof route.file === "string" && route.file ? route.file : undefined,
          metadata: {
            method,
            path: routePath,
            controller: controllerName,
            handler: handlerName,
            line: typeof route.line === "number" ? route.line : undefined,
            input: typeof route.input === "string" ? route.input : undefined,
            output: typeof route.output === "string" ? route.output : undefined,
            module: typeof route.module === "string" ? route.module : undefined,
          },
        })
        if (controllerName) {
          const controllerNode = this.ensure("controller", controllerName, {
            origin: route.origin === "bridge" || route.origin === "package" ? route.origin : origin,
            file: typeof route.file === "string" && route.file ? route.file : undefined,
            package: typeof route.package === "string" && route.package ? route.package : undefined,
          })
          this.addEdge(routeNode, controllerNode, "route", handlerName)
        }
      }
    }

    // Dependency injection graph: { [consumer]: [dependencies] }
    if (manifest.injection && typeof manifest.injection === "object" && !Array.isArray(manifest.injection)) {
      for (const [consumer, rawDependencies] of Object.entries(manifest.injection)) {
        const dependencies = Array.isArray(rawDependencies)
          ? rawDependencies.map(String)
          : typeof rawDependencies === "string"
            ? [rawDependencies]
            : []
        const consumerId = this.ensure(guessKind(consumer), consumer, {origin})
        for (const dependency of dependencies) {
          if (!dependency || dependency === "undefined" || dependency === "Object") continue
          const dependencyId = this.ensure(guessKind(dependency), dependency, {origin})
          this.addEdge(consumerId, dependencyId, "injects", "injects")
          this.countInjection(consumerId, dependencyId)
        }
      }
    }

    // Resources and modules
    if (Array.isArray(manifest.resources)) {
      for (const resource of manifest.resources) {
        if (!resource || typeof resource !== "object") continue
        const moduleName = typeof resource.module === "string" ? resource.module : "app"
        const name = typeof resource.name === "string" ? resource.name : String(resource.id ?? "resource")
        const label = typeof resource.label === "string" && resource.label ? resource.label : `${moduleName}.${name}`
        const moduleId = this.ensure("module", moduleName, {origin})
        const resourceId = this.ensure("resource", String(resource.id ?? `${moduleName}.${name}`), {
          label,
          origin,
          metadata: {
            module: moduleName,
            actions: Array.isArray(resource.actions)
              ? resource.actions
                  .map((action: any) => (typeof action === "string" ? action : action?.name))
                  .filter(Boolean)
              : undefined,
            permissions: Array.isArray(resource.permissions) ? resource.permissions : undefined,
          },
        })
        this.addEdge(moduleId, resourceId, "exposes", "resource")
      }
    }

    // Plugins
    if (Array.isArray(manifest.plugins)) {
      for (const plugin of manifest.plugins) {
        const name =
          typeof plugin === "string"
            ? plugin
            : typeof plugin?.name === "string"
              ? plugin.name
              : typeof plugin?.id === "string"
                ? plugin.id
                : "plugin"
        const pluginOrigin =
          typeof plugin === "object" && (plugin.origin === "bridge" || plugin.origin === "package")
            ? plugin.origin
            : origin
        this.ensure("plugin", name, {
          origin: pluginOrigin,
          metadata: typeof plugin === "object" ? {...plugin} : undefined,
        })
      }
    }

    // Events: either a plain list or the Raiton live manifest shape.
    if (Array.isArray(manifest.events)) {
      for (const event of manifest.events) {
        const name = typeof event === "string" ? event : typeof event?.name === "string" ? event.name : undefined
        if (!name) continue
        this.ensure("event", name, {origin, metadata: typeof event === "object" ? {...event} : undefined})
      }
    } else if (manifest.events && typeof manifest.events === "object") {
      const events = manifest.events as Record<string, any>
      for (const contract of Array.isArray(events.contracts) ? events.contracts : []) {
        if (!contract || typeof contract !== "object") continue
        const name = typeof contract.name === "string" ? contract.name : undefined
        if (!name) continue
        this.ensure("event", name, {
          origin,
          file: typeof contract.file === "string" ? contract.file : undefined,
          metadata: {version: contract.version, description: contract.description},
        })
      }
      for (const subscriber of Array.isArray(events.subscribers) ? events.subscribers : []) {
        if (!subscriber || typeof subscriber !== "object") continue
        const name = typeof subscriber.name === "string" ? subscriber.name : "subscriber"
        const subscriberId = this.ensure("subscriber", name, {
          origin,
          file: typeof subscriber.file === "string" ? subscriber.file : undefined,
          metadata: {
            events: subscriber.events,
            transport: subscriber.transport,
            queue: subscriber.queue,
            group: subscriber.group,
            status: subscriber.status,
          },
        })
        for (const eventName of Array.isArray(subscriber.events) ? subscriber.events : []) {
          if (typeof eventName !== "string") continue
          const eventId = this.ensure("event", eventName, {origin})
          this.addEdge(subscriberId, eventId, "listens", "listens")
        }
        if (typeof subscriber.queue === "string" && subscriber.queue) {
          const queueId = this.ensure("queue", subscriber.queue, {origin})
          this.addEdge(subscriberId, queueId, "queues", "queue")
        }
      }
    }
    if (Array.isArray(manifest.subscribers)) {
      this.ingestManifest({events: {subscribers: manifest.subscribers}}, origin)
    }

    // Queues and processors
    if (Array.isArray(manifest.queues)) {
      for (const queue of manifest.queues) {
        const name = typeof queue === "string" ? queue : typeof queue?.name === "string" ? queue.name : undefined
        if (!name) continue
        this.ensure("queue", name, {origin, metadata: typeof queue === "object" ? {...queue} : undefined})
      }
    } else if (manifest.queues && typeof manifest.queues === "object") {
      const queues = manifest.queues as Record<string, any>
      const queueNames: string[] = Array.isArray(queues.queues)
        ? queues.queues.map((entry: any) => (typeof entry === "string" ? entry : entry?.name)).filter(Boolean)
        : queues.queues && typeof queues.queues === "object"
          ? Object.keys(queues.queues)
          : []
      for (const queueName of queueNames) {
        this.ensure("queue", queueName, {origin})
      }
      for (const processor of Array.isArray(queues.processors) ? queues.processors : []) {
        if (!processor || typeof processor !== "object") continue
        const name = typeof processor.name === "string" ? processor.name : "processor"
        const processorId = this.ensure("processor", name, {
          origin,
          metadata: {queue: processor.queue, jobs: processor.jobs, events: processor.events},
        })
        if (typeof processor.queue === "string" && processor.queue) {
          const queueId = this.ensure("queue", processor.queue, {origin})
          this.addEdge(processorId, queueId, "queues", "queue")
        }
      }
    }

    // CQRS commands and queries
    if (manifest.cqrs && typeof manifest.cqrs === "object" && !Array.isArray(manifest.cqrs)) {
      const cqrs = manifest.cqrs as Record<string, any>
      const entries: Array<{kind: "command" | "query"; entry: any}> = []
      for (const entry of Array.isArray(cqrs.commands) ? cqrs.commands : []) entries.push({kind: "command", entry})
      for (const entry of Array.isArray(cqrs.queries) ? cqrs.queries : []) entries.push({kind: "query", entry})
      for (const entry of Array.isArray(cqrs.handlers) ? cqrs.handlers : []) {
        entries.push({kind: entry?.kind === "query" ? "query" : "command", entry})
      }
      for (const {kind, entry} of entries) {
        if (!entry || typeof entry !== "object") continue
        const name = typeof entry.name === "string" ? entry.name : undefined
        if (!name) continue
        const messageId = this.ensure(kind, name, {
          origin,
          metadata: {version: entry.version, roles: entry.roles, scopes: entry.scopes},
        })
        if (typeof entry.handler === "string" && entry.handler) {
          const handlerId = this.ensure("handler", entry.handler, {
            origin,
            metadata: {kind, message: name, method: entry.method, version: entry.version},
          })
          this.addEdge(handlerId, messageId, "handles", entry.method ?? kind)
        }
      }
    }

    // Hooks
    if (Array.isArray(manifest.hooks)) {
      for (const hook of manifest.hooks) {
        const name =
          typeof hook === "string"
            ? hook
            : typeof hook?.name === "string"
              ? hook.name
              : typeof hook?.phase === "string"
                ? hook.phase
                : undefined
        if (!name) continue
        this.ensure("hook", name, {origin, metadata: typeof hook === "object" ? {...hook} : undefined})
      }
    } else if (manifest.hooks && typeof manifest.hooks === "object") {
      const hooks = manifest.hooks as Record<string, any>
      for (const hook of Array.isArray(hooks.lifecycle) ? hooks.lifecycle : []) {
        if (!hook || typeof hook !== "object") continue
        const phase = typeof hook.phase === "string" ? hook.phase : undefined
        if (!phase) continue
        const name = typeof hook.name === "string" && hook.name ? hook.name : `lifecycle:${phase}`
        this.ensure("hook", name, {
          origin,
          metadata: {phase, priority: hook.priority, order: hook.order},
        })
      }
      for (const hook of Array.isArray(hooks.artifacts) ? hooks.artifacts : []) {
        if (!hook || typeof hook !== "object") continue
        const name = typeof hook.name === "string" ? hook.name : "artifact-hook"
        const hookId = this.ensure("hook", name, {
          origin,
          file: typeof hook.file === "string" ? hook.file : undefined,
          metadata: {target: hook.targetName, phases: hook.phases},
        })
        const targetName = typeof hook.targetName === "string" ? hook.targetName : undefined
        if (targetName) {
          const targetId = this.ensure(guessKind(targetName), targetName, {origin})
          this.addEdge(hookId, targetId, "hooks", "hooks")
        }
      }
    }

    // Modules, agents, kits
    if (Array.isArray(manifest.modules)) {
      for (const moduleEntry of manifest.modules) {
        if (!moduleEntry || typeof moduleEntry !== "object") continue
        const name = typeof moduleEntry.name === "string" ? moduleEntry.name : "module"
        const moduleId = this.ensure("module", name, {
          origin,
          metadata: {
            status: moduleEntry.status,
            version: moduleEntry.version,
            description: moduleEntry.description,
            provides: moduleEntry.provides,
          },
        })
        for (const required of [
          ...(Array.isArray(moduleEntry.requires) ? moduleEntry.requires : []),
          ...(Array.isArray(moduleEntry.optionalRequires) ? moduleEntry.optionalRequires : []),
        ]) {
          if (typeof required !== "string") continue
          const target = this.ensure("module", required, {origin})
          this.addEdge(moduleId, target, "requires", "requires")
        }
      }
    }
    if (Array.isArray(manifest.agents)) {
      for (const agent of manifest.agents) {
        if (!agent || typeof agent !== "object") continue
        const name = typeof agent.name === "string" ? agent.name : "agent"
        this.ensure("agent", name, {
          origin,
          metadata: {
            description: agent.description,
            model: agent.model,
            provider: agent.provider,
            maxSteps: agent.maxSteps,
            tools: agent.tools,
            guardrails: agent.guardrails,
          },
        })
      }
    }
    if (Array.isArray(manifest.kits)) {
      for (const kit of manifest.kits) {
        if (!kit || typeof kit !== "object") continue
        const name = typeof kit.name === "string" ? kit.name : "kit"
        const kitId = this.ensure("kit", name, {
          origin,
          metadata: {
            version: kit.version,
            description: kit.description,
            resources: kit.resources,
            compliance: kit.compliance,
          },
        })
        for (const required of Array.isArray(kit.requires) ? kit.requires : []) {
          if (typeof required !== "string") continue
          const target = this.ensure(guessKind(required), required, {origin})
          this.addEdge(kitId, target, "requires", "requires")
        }
      }
    }

    // MCP servers
    if (Array.isArray(manifest.mcp)) {
      for (const server of manifest.mcp) {
        if (!server || typeof server !== "object") continue
        const name =
          typeof server.server === "string" ? server.server : typeof server.name === "string" ? server.name : "mcp"
        this.ensure("mcp", name, {
          origin,
          metadata: {
            path: server.path,
            version: server.version,
            description: server.description,
            tools: Array.isArray(server.tools)
              ? server.tools.map((tool: any) => (typeof tool === "string" ? tool : tool?.name)).filter(Boolean)
              : undefined,
            prompts: Array.isArray(server.prompts)
              ? server.prompts.map((prompt: any) => prompt?.name).filter(Boolean)
              : undefined,
            resources: Array.isArray(server.resources)
              ? server.resources.map((resource: any) => resource?.name ?? resource?.uri).filter(Boolean)
              : undefined,
          },
        })
      }
    }

    // GraphQL operations become entry nodes linked to their resolver class.
    if (manifest.graphql && typeof manifest.graphql === "object" && manifest.graphql.enabled) {
      for (const operation of Array.isArray(manifest.graphql.operations) ? manifest.graphql.operations : []) {
        if (!operation || typeof operation !== "object") continue
        const name = typeof operation.name === "string" ? operation.name : undefined
        if (!name) continue
        const label = `GraphQL ${operation.type ?? "query"} ${name}`
        const routeId = this.ensure("route", label, {
          label,
          origin,
          metadata: {
            graphql: true,
            operationType: operation.type,
            resolver: operation.resolver,
            propertyKey: operation.propertyKey,
            args: operation.args,
            roles: operation.roles,
            scopes: operation.scopes,
          },
        })
        if (typeof operation.resolver === "string" && operation.resolver) {
          const resolverId = this.ensure("controller", operation.resolver, {origin})
          this.addEdge(
            routeId,
            resolverId,
            "route",
            typeof operation.propertyKey === "string" ? operation.propertyKey : "resolver",
          )
        }
      }
    }

    // Bridge diagnostics and resolved artifacts.
    if (manifest.bridge && typeof manifest.bridge === "object") {
      const bridge = manifest.bridge as Record<string, any>
      const bridgeId = this.ensure("bridge", "Artifact Bridge", {
        label: "Artifact Bridge",
        origin: "bridge",
        file: typeof bridge.file === "string" ? bridge.file : undefined,
        metadata: {
          loaded: bridge.loaded,
          packages: bridge.packages,
          unresolved: Array.isArray(bridge.unresolved) ? bridge.unresolved.length : 0,
        },
      })
      for (const unresolved of Array.isArray(bridge.unresolved) ? bridge.unresolved : []) {
        if (!unresolved || typeof unresolved !== "object") continue
        const entry = typeof unresolved.entry === "string" ? unresolved.entry : "artifact"
        this.warnings.push(
          `Unresolved bridge artifact: ${entry} (${unresolved.code ?? unresolved.reason ?? "unknown"}).`,
        )
      }
      for (const artifact of Array.isArray(bridge.artifacts) ? bridge.artifacts : []) {
        if (!artifact || typeof artifact !== "object") continue
        const name = typeof artifact.name === "string" ? artifact.name : "artifact"
        const kind = ARTIFACT_KIND_MAP[String(artifact.kind)] ?? guessKind(name)
        const artifactOrigin: ArchitectureOrigin = artifact.origin === "bridge" ? "bridge" : "package"
        const artifactId = this.ensure(kind, name, {
          origin: artifactOrigin,
          file: typeof artifact.file === "string" ? artifact.file : undefined,
          package: typeof artifact.package === "string" ? artifact.package : undefined,
          metadata: {
            artifactKind: artifact.kind,
            module: artifact.module,
          },
        })
        this.addEdge(bridgeId, artifactId, "binds", String(artifact.kind ?? "artifact"))
      }
    }
    if (this.nodes.size > beforeNodes || this.edges.size > beforeEdges) this.markManifest()
  }

  build(title: string, rootDir: string, filesScanned: number): ArchitectureGraph {
    const manifest = this.options.manifest() as Record<string, any>
    this.ingestManifest(manifest, "manifest")

    const orderedNodes = [...this.nodes.values()]
      .map((node, index) => ({node, index}))
      .sort((left, right) => {
        const layerDiff = ARCHITECTURE_LAYERS.indexOf(left.node.layer) - ARCHITECTURE_LAYERS.indexOf(right.node.layer)
        if (layerDiff !== 0) return layerDiff
        const kindDiff = left.node.kind.localeCompare(right.node.kind)
        if (kindDiff !== 0) return kindDiff
        const labelDiff = left.node.label.localeCompare(right.node.label)
        if (labelDiff !== 0) return labelDiff
        return left.index - right.index
      })
      .map((entry) => entry.node)
    const nodeIds = new Set(orderedNodes.map((node) => node.id))
    const orderedEdges = [...this.edges.values()]
      .filter((edge) => nodeIds.has(edge.source) && nodeIds.has(edge.target))
      .sort((left, right) => {
        const sourceDiff = left.source.localeCompare(right.source)
        if (sourceDiff !== 0) return sourceDiff
        const targetDiff = left.target.localeCompare(right.target)
        if (targetDiff !== 0) return targetDiff
        const kindDiff = left.kind.localeCompare(right.kind)
        if (kindDiff !== 0) return kindDiff
        return (left.label ?? "").localeCompare(right.label ?? "")
      })

    const byKind: Record<string, number> = {}
    const byLayer: Record<string, number> = {}
    const byEdgeKind: Record<string, number> = {}
    for (const node of orderedNodes) {
      byKind[node.kind] = (byKind[node.kind] ?? 0) + 1
      byLayer[node.layer] = (byLayer[node.layer] ?? 0) + 1
    }
    for (const edge of orderedEdges) {
      byEdgeKind[edge.kind] = (byEdgeKind[edge.kind] ?? 0) + 1
    }

    const boundaries: ArchitectureBoundary[] = []
    for (const layer of ARCHITECTURE_LAYERS) {
      const contains = orderedNodes.filter((node) => node.layer === layer).map((node) => node.id)
      if (contains.length === 0) continue
      boundaries.push({id: `layer_${layer}`, label: LAYER_LABELS[layer], kind: "layer", contains})
    }
    const byOrigin = new Map<string, string[]>()
    for (const node of orderedNodes) {
      if (!node.origin) continue
      const list = byOrigin.get(node.origin) ?? []
      list.push(node.id)
      byOrigin.set(node.origin, list)
    }
    for (const origin of [...byOrigin.keys()].sort()) {
      boundaries.push({
        id: `origin_${slugId(origin)}`,
        label: `Origin: ${origin}`,
        kind: "origin",
        contains: byOrigin.get(origin)!,
      })
    }
    const byPackage = new Map<string, string[]>()
    for (const node of orderedNodes) {
      if (!node.package) continue
      const list = byPackage.get(node.package) ?? []
      list.push(node.id)
      byPackage.set(node.package, list)
    }
    for (const packageName of [...byPackage.keys()].sort()) {
      boundaries.push({
        id: `package_${slugId(packageName)}`,
        label: packageName,
        kind: "package",
        contains: byPackage.get(packageName)!,
      })
    }

    const source: ArchitectureGraph["source"] =
      this.usedManifest && this.usedScan ? "hybrid" : this.usedManifest ? "manifest" : "scan"

    return {
      schemaVersion: "1.0.0",
      generatedAt: new Date(this.options.now()).toISOString(),
      source,
      title: title.trim() || "Architecture map",
      project: {
        ...(this.projectName ? {name: this.projectName} : {}),
        ...(this.projectVersion ? {version: this.projectVersion} : {}),
        rootDir: this.options.config.architecture.rootDir,
        workdir: this.options.workdir,
        ...(this.framework ? {framework: this.framework} : {}),
      },
      stats: {
        nodes: orderedNodes.length,
        edges: orderedEdges.length,
        artifacts: this.artifacts,
        filesScanned,
        injectionBindings: this.injectionBindings,
        truncated: this.truncated || this.warnings.some((warning) => warning.startsWith("Source scan stopped")),
        byKind,
        byLayer,
        byEdgeKind,
      },
      nodes: orderedNodes,
      edges: orderedEdges,
      boundaries,
      warnings: [...new Set(this.warnings)],
    }
  }
}

function prune(record: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || typeof value === "function" || typeof value === "symbol") continue
    output[key] = value
  }
  return output
}

function filterGraph(graph: ArchitectureGraph, options: ArchitectureMapOptions, warnings: string[]): ArchitectureGraph {
  const layer = options.layer?.trim()
  const kind = options.kind?.trim()
  const origin = options.origin?.trim()
  if (!layer && !kind && !origin) return {...graph, warnings: [...warnings]}
  if (layer && !ARCHITECTURE_LAYERS.includes(layer as ArchitectureLayer)) {
    throw new StudioError(STUDIO_ERRORS.VALIDATION, {
      field: "layer",
      value: layer,
      hint: `Expected one of: ${ARCHITECTURE_LAYERS.join(", ")}.`,
    })
  }
  const nodes = graph.nodes.filter(
    (node) => (!layer || node.layer === layer) && (!kind || node.kind === kind) && (!origin || node.origin === origin),
  )
  const ids = new Set(nodes.map((node) => node.id))
  const edges = graph.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target))
  const byKind: Record<string, number> = {}
  const byLayer: Record<string, number> = {}
  const byEdgeKind: Record<string, number> = {}
  for (const node of nodes) {
    byKind[node.kind] = (byKind[node.kind] ?? 0) + 1
    byLayer[node.layer] = (byLayer[node.layer] ?? 0) + 1
  }
  for (const edge of edges) byEdgeKind[edge.kind] = (byEdgeKind[edge.kind] ?? 0) + 1
  return {
    ...graph,
    nodes,
    edges,
    boundaries: graph.boundaries
      .map((boundary) => ({...boundary, contains: boundary.contains.filter((id) => ids.has(id))}))
      .filter((boundary) => boundary.contains.length > 0),
    stats: {...graph.stats, nodes: nodes.length, edges: edges.length, byKind, byLayer, byEdgeKind},
    warnings: [...warnings],
  }
}

function componentTypeFor(node: ArchitectureNode): ArchifyDiagram["components"][number]["type"] {
  switch (node.kind) {
    case "route":
    case "socket":
    case "mcp":
      return "frontend"
    case "repository":
    case "adapter":
      return "database"
    case "event":
    case "subscriber":
    case "queue":
    case "processor":
    case "scheduler":
      return "messagebus"
    case "guard":
      return "security"
    case "bridge":
      return "cloud"
    case "external":
      return "external"
    default:
      return "backend"
  }
}

function portableOutput(value: string | undefined): string {
  const fallback = "architecture-map.html"
  if (!value) return fallback
  const normalized = value.trim().replace(/\\/g, "/")
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.split("/").some((segment) => !segment || segment === "." || segment === "..") ||
    !/\.html?$/i.test(normalized)
  ) {
    return fallback
  }
  return normalized
}

export function toArchifyDiagram(graph: ArchitectureGraph, options: ArchitectureMapOptions = {}): ArchifyDiagram {
  const layersWithNodes = ARCHITECTURE_LAYERS.filter((layer) => graph.nodes.some((node) => node.layer === layer))
  const positions = new Map<string, {pos: [number, number]; size: [number, number]}>()
  for (const [layerIndex, layer] of layersWithNodes.entries()) {
    const inLayer = graph.nodes.filter((node) => node.layer === layer)
    for (const [rowIndex, node] of inLayer.entries()) {
      positions.set(node.id, {
        pos: [40 + layerIndex * 300, 80 + rowIndex * 88],
        size: [232, 64],
      })
    }
  }
  const components: ArchifyDiagram["components"] = graph.nodes.map((node) => {
    const position = positions.get(node.id) ?? {pos: [40, 80], size: [232, 64]}
    const explanationParts: string[] = []
    if (node.kind) explanationParts.push(`${node.kind} in ${node.layer} layer`)
    if (node.file) explanationParts.push(`source: ${node.file}`)
    if (node.origin) explanationParts.push(`origin: ${node.origin}`)
    if (node.package) explanationParts.push(`package: ${node.package}`)
    if (node.metadata && Object.keys(node.metadata).length > 0) {
      const summary = Object.entries(node.metadata)
        .slice(0, 6)
        .map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`)
        .join("; ")
      if (summary) explanationParts.push(summary)
    }
    const explanation = explanationParts.join(" · ").slice(0, 1200)
    const sourcePath = node.file && node.file.length <= 240 ? node.file : undefined
    return {
      id: node.id,
      type: componentTypeFor(node),
      label: node.label.slice(0, 120),
      sublabel: node.kind,
      ...(node.layer ? {tag: node.layer} : {}),
      ...(explanation ? {explanation} : {}),
      ...(sourcePath ? {sources: [{path: sourcePath}]} : {}),
      pos: position.pos,
      size: position.size,
    }
  })
  const boundaries: ArchifyDiagram["boundaries"] = layersWithNodes
    .map((layer) => ({
      kind: "region" as const,
      label: LAYER_LABELS[layer],
      wraps: graph.nodes.filter((node) => node.layer === layer).map((node) => node.id),
    }))
    .filter((boundary) => boundary.wraps.length > 0)
  const connections: ArchifyDiagram["connections"] = graph.edges.map((edge) => ({
    id: edge.id,
    from: edge.source,
    to: edge.target,
    ...(edge.label ? {label: edge.label.slice(0, 80)} : {}),
    variant:
      edge.kind === "injects"
        ? "dashed"
        : edge.kind === "route"
          ? "emphasis"
          : edge.kind === "hooks" || edge.kind === "binds"
            ? "security"
            : "default",
  }))
  const locale = options.locale && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(options.locale) ? options.locale : undefined
  const cards: ArchifyDiagram["cards"] = [
    {
      dot: "cyan",
      title: "Inventory",
      items: [
        `${graph.stats.nodes} node(s), ${graph.stats.edges} edge(s)`,
        `${graph.stats.artifacts} scanned artifact(s), ${graph.stats.filesScanned} file(s) read`,
        `${graph.stats.injectionBindings} injection binding(s)`,
      ],
    },
    {
      dot: "emerald",
      title: "Layers",
      items: layersWithNodes.map(
        (layer) => `${LAYER_LABELS[layer]}: ${graph.nodes.filter((node) => node.layer === layer).length}`,
      ),
    },
    {
      dot: "amber",
      title: "Sources",
      items: [
        `source: ${graph.source}`,
        `root: ${graph.project.rootDir}`,
        ...(graph.project.name
          ? [`project: ${graph.project.name}${graph.project.version ? `@${graph.project.version}` : ""}`]
          : []),
      ],
    },
    ...(graph.warnings.length > 0
      ? [
          {
            dot: "rose" as const,
            title: "Warnings",
            items: graph.warnings.slice(0, 6).map((warning) => warning.slice(0, 160)),
          },
        ]
      : []),
  ]
  return {
    schema_version: 1,
    diagram_type: "architecture",
    meta: {
      title: (options.title ?? graph.title).trim().slice(0, 120) || "Architecture map",
      subtitle: `Deterministic map generated from artifacts and dependency injection (${graph.source}).`,
      output: portableOutput(options.output),
      quality_profile: "standard",
      ...(locale ? {locale} : {}),
    },
    components,
    boundaries,
    connections,
    cards,
  }
}

function summarize(graph: ArchitectureGraph) {
  return {
    generatedAt: graph.generatedAt,
    source: graph.source,
    title: graph.title,
    project: graph.project,
    stats: graph.stats,
    layers: ARCHITECTURE_LAYERS.filter((layer) => graph.stats.byLayer[layer]).map((layer) => ({
      id: layer,
      label: LAYER_LABELS[layer],
      count: graph.stats.byLayer[layer] ?? 0,
    })),
    warnings: graph.warnings,
    topNodes: graph.nodes
      .map((node) => ({
        node,
        degree: graph.edges.filter((edge) => edge.source === node.id || edge.target === node.id).length,
      }))
      .sort((left, right) => right.degree - left.degree || left.node.label.localeCompare(right.node.label))
      .slice(0, 12)
      .map((entry) => ({
        id: entry.node.id,
        label: entry.node.label,
        kind: entry.node.kind,
        layer: entry.node.layer,
        degree: entry.degree,
      })),
  }
}

export interface ArchitectureServiceOptions {
  workdir: string
  config: StudioConfig
  manifest: () => Record<string, any>
  liveManifest?: () => Record<string, any> | null | Promise<Record<string, any> | null>
  now: () => number
  audit: AuditService
  emit?: (
    name: string,
    payload: Record<string, unknown>,
    context?: {actorId?: string; correlationId?: string},
  ) => Promise<void>
}

export class ArchitectureMapService {
  constructor(private readonly options: ArchitectureServiceOptions) {}

  private require(principal: StudioPrincipal): void {
    if (!hasScope(principal, STUDIO_SCOPES.inspect) && !hasScope(principal, STUDIO_SCOPES.read)) {
      throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: STUDIO_SCOPES.inspect})
    }
  }

  private resolveRootDir(override?: string): string {
    const rootDir = override?.trim() || this.options.config.architecture.rootDir
    if (!rootDir || path.isAbsolute(rootDir) || rootDir.includes("\0") || rootDir.includes("\\")) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "rootDir", value: rootDir})
    }
    const segments = rootDir.replace(/\\/g, "/").split("/")
    if (segments.some((segment) => segment === "..")) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "rootDir", value: rootDir})
    }
    const resolved = path.resolve(this.options.workdir, rootDir)
    const base = path.resolve(this.options.workdir)
    if (resolved !== base && !resolved.startsWith(`${base}${path.sep}`)) {
      throw new StudioError(STUDIO_ERRORS.VALIDATION, {field: "rootDir", value: rootDir})
    }
    return resolved
  }

  async map(principal: StudioPrincipal, options: ArchitectureMapOptions = {}): Promise<ArchitectureGraph> {
    this.require(principal)
    const rootDir = options.rootDir?.trim() || this.options.config.architecture.rootDir
    const scanRoot = this.resolveRootDir(rootDir)
    const {files, scanned, truncated} = walkSourceFiles(scanRoot, this.options.config.architecture.maxFiles)
    const scannedFiles: ScannedFile[] = []
    for (const file of files) {
      const result = scanSourceFile(file.absolute, file.relative)
      if (result) scannedFiles.push(result)
    }
    const builder = new GraphBuilder({
      now: this.options.now,
      manifest: this.options.manifest,
      workdir: this.options.workdir,
      config: this.options.config,
    })
    builder.ingestScan(scannedFiles, scanned, truncated, rootDir)
    if (this.options.liveManifest) {
      try {
        const live = await this.options.liveManifest()
        if (live) builder.ingestManifest(live, "bridge")
      } catch {
        builder.warnings.push("Live Raiton manifest could not be loaded; using static scan and Studio manifest only.")
      }
    }
    const graph = builder.build(options.title ?? "Architecture map", rootDir, scanned)
    if (!fs.existsSync(scanRoot)) {
      graph.warnings.unshift(`Architecture root directory not found: ${this.options.config.architecture.rootDir}.`)
    }
    const filtered = filterGraph(graph, options, graph.warnings)
    await this.options.emit?.(
      STUDIO_EVENTS.ARCHITECTURE_MAPPED,
      {nodes: filtered.stats.nodes, edges: filtered.stats.edges, source: filtered.source, actorId: principal.actorId},
      {actorId: principal.actorId},
    )
    return filtered
  }

  async diagram(principal: StudioPrincipal, options: ArchitectureMapOptions = {}): Promise<ArchifyDiagram> {
    const graph = await this.map(principal, options)
    return toArchifyDiagram(graph, options)
  }

  async html(principal: StudioPrincipal, options: ArchitectureMapOptions = {}): Promise<string> {
    const graph = await this.map(principal, options)
    return renderArchitectureHtml(graph, {
      title: options.title,
      locale: options.locale,
      output: options.output,
      nonce: (options as ArchitectureMapOptions & {nonce?: string}).nonce,
    })
  }

  async summary(principal: StudioPrincipal, options: ArchitectureMapOptions = {}) {
    const graph = await this.map(principal, options)
    return summarize(graph)
  }

  async export(
    principal: StudioPrincipal,
    options: ArchitectureMapOptions & {format?: string; requestId?: string; nonce?: string} = {},
  ): Promise<{graph: ArchitectureGraph; diagram: ArchifyDiagram; html: string; filename: string; contentType: string}> {
    const format = (options.format ?? "html").toLowerCase()
    const graph = await this.map(principal, options)
    const diagram = toArchifyDiagram(graph, options)
    if (format === "html") {
      const html = renderArchitectureHtml(graph, {
        title: options.title,
        locale: options.locale,
        output: options.output,
        nonce: options.nonce,
      })
      await this.recordExport(principal, options.requestId, "html", graph)
      return {
        graph,
        diagram,
        html,
        filename: path.posix.basename(portableOutput(options.output)),
        contentType: "text/html; charset=utf-8",
      }
    }
    await this.recordExport(principal, options.requestId, format, graph)
    return {
      graph,
      diagram,
      html: "",
      filename: format === "diagram" ? "architecture.diagram.json" : "architecture-map.json",
      contentType: "application/json; charset=utf-8",
    }
  }

  private async recordExport(
    principal: StudioPrincipal,
    requestId: string | undefined,
    format: string,
    graph: ArchitectureGraph,
  ): Promise<void> {
    await this.options.audit.record({
      action: "architecture.export",
      target: format,
      actorId: principal.actorId,
      tenantId: principal.tenantId,
      requestId,
      after: {format, nodes: graph.stats.nodes, edges: graph.stats.edges, source: graph.source},
    })
    await this.options.emit?.(
      STUDIO_EVENTS.ARCHITECTURE_EXPORTED,
      {format, nodes: graph.stats.nodes, edges: graph.stats.edges, actorId: principal.actorId},
      {actorId: principal.actorId, correlationId: requestId},
    )
  }
}

export {LAYER_LABELS, summarize as summarizeArchitectureGraph}
