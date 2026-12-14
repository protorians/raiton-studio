/**
 * Optional `@raiton/vault` bridge. The core never imports the vault package;
 * host applications provide an adapter when the module is active.
 */
export interface VaultHooks {
  readonly name: string
  encrypt?(value: unknown, context: {field: string; tenantId?: string | null}): Promise<unknown> | unknown
  decrypt?(value: unknown, context: {field: string; tenantId?: string | null}): Promise<unknown> | unknown
  sign?(value: unknown): Promise<string> | string
  blindIndex?(value: string): Promise<string> | string
}

export class NoopVaultHooks implements VaultHooks {
  readonly name = "noop"

  encrypt(value: unknown): unknown {
    return value
  }

  decrypt(value: unknown): unknown {
    return value
  }
}

export class VaultHookRegistry {
  private hooks: VaultHooks = new NoopVaultHooks()

  use(hooks: VaultHooks): void {
    this.hooks = hooks
  }

  get active(): VaultHooks {
    return this.hooks
  }

  async encryptFields(
    data: Record<string, unknown>,
    sensitiveFields: readonly string[],
    tenantId?: string | null,
  ): Promise<Record<string, unknown>> {
    const output = {...data}
    for (const field of sensitiveFields) {
      if (field in output) {
        output[field] = await this.hooks.encrypt?.(output[field], {field, tenantId})
      }
    }
    return output
  }

  async decryptFields(
    data: Record<string, unknown>,
    sensitiveFields: readonly string[],
    tenantId?: string | null,
  ): Promise<Record<string, unknown>> {
    const output = {...data}
    for (const field of sensitiveFields) {
      if (field in output) {
        output[field] = await this.hooks.decrypt?.(output[field], {field, tenantId})
      }
    }
    return output
  }
}
