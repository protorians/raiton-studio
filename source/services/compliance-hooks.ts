/**
 * Optional `@raiton/compliance` bridge: retention, DSR and evidence hooks.
 */
export interface ComplianceHooks {
  readonly name: string
  retentionPolicy?(resource: string): Promise<{days: number; action: string}> | {days: number; action: string}
  handleDsr?(input: {
    actorId: string
    subjectId: string
    type: "export" | "delete"
  }): Promise<Record<string, unknown>> | Record<string, unknown>
  recordEvidence?(entry: Record<string, unknown>): Promise<void> | void
}

export class NoopComplianceHooks implements ComplianceHooks {
  readonly name = "noop"

  recordEvidence(): void {
    // nothing to persist without the compliance module
  }
}

export class ComplianceHookRegistry {
  private hooks: ComplianceHooks = new NoopComplianceHooks()
  private readonly records: Array<Record<string, unknown>> = []

  use(hooks: ComplianceHooks): void {
    this.hooks = hooks
  }

  get active(): ComplianceHooks {
    return this.hooks
  }

  async evidence(entry: Record<string, unknown>): Promise<void> {
    const proof = {...entry, recordedAt: new Date().toISOString()}
    this.records.push(proof)
    await this.hooks.recordEvidence?.(proof)
  }

  listEvidence(): Array<Record<string, unknown>> {
    return this.records.map((entry) => ({...entry}))
  }
}
