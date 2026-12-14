import {HubHealthService} from "../services/hub-health.ts"
import {HUB_REGISTRY_FILE, HubRegistryService} from "../services/hub-registry.ts"

export {HUB_REGISTRY_FILE, HubHealthService, HubRegistryService}

export async function runHubSummary(workdir: string, options: {force?: boolean; env?: NodeJS.ProcessEnv} = {}) {
  const registry = new HubRegistryService(workdir)
  const health = new HubHealthService(registry, {env: options.env ?? process.env})
  return health.summary(Boolean(options.force))
}
