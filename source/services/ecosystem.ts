export interface EcosystemSnapshot {
  generatedAt: string
  plugins: Array<Record<string, unknown>>
  hooks: string[]
  artifacts: Array<Record<string, unknown>>
  diagnostics: Array<Record<string, unknown>>
  modules: string[]
}

export function buildEcosystemSnapshot(input: {
  now?: () => number
  plugins?: Array<Record<string, unknown>>
  hooks?: string[]
  artifacts?: Array<Record<string, unknown>>
  diagnostics?: Array<Record<string, unknown>>
  modules?: string[]
}): EcosystemSnapshot {
  return {
    generatedAt: new Date((input.now ?? Date.now)()).toISOString(),
    plugins: input.plugins ?? [],
    hooks: input.hooks ?? [],
    artifacts: input.artifacts ?? [],
    diagnostics: input.diagnostics ?? [],
    modules: input.modules ?? [],
  }
}
