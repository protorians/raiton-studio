import {randomUUID} from "node:crypto"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioPrincipal} from "../types.ts"

export interface CqrsContext {
  actorId: string
  tenantId: string | null
  scopes: readonly string[]
  requestId: string
  principal: StudioPrincipal
}

export type CqrsHandler<TInput = any, TOutput = any> = (
  input: TInput,
  context: CqrsContext,
) => Promise<TOutput> | TOutput

export interface CqrsRequest<TInput = any> {
  action: string
  input: TInput
  principal: StudioPrincipal
  requestId?: string
}

export interface CqrsSurface {
  execute<TInput = any, TOutput = any>(request: CqrsRequest<TInput>): Promise<TOutput>
}

/** Single CQRS bus: REST, GraphQL, MCP, CLI and UI must all delegate here. */
export class CqrsBus implements CqrsSurface {
  private readonly handlers = new Map<string, CqrsHandler>()

  register(action: string, handler: CqrsHandler): void {
    this.handlers.set(action, handler)
  }

  has(action: string): boolean {
    return this.handlers.has(action)
  }

  actions(): string[] {
    return [...this.handlers.keys()]
  }

  async execute<TInput = any, TOutput = any>(request: CqrsRequest<TInput>): Promise<TOutput> {
    const handler = this.handlers.get(request.action)
    if (!handler) {
      throw new StudioError(STUDIO_ERRORS.NOT_FOUND, {action: request.action})
    }
    const requestId = request.requestId ?? randomUUID()
    const context: CqrsContext = {
      actorId: request.principal.actorId,
      tenantId: request.principal.tenantId ?? null,
      scopes: request.principal.scopes,
      requestId,
      principal: request.principal,
    }
    return (await handler(request.input, context)) as TOutput
  }
}
