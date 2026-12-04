import {CONTRACT_VERSION} from "./types.ts"

/** Contract metadata shared by the manifest, OpenAPI and MCP surfaces. */
export const STUDIO_CONTRACT = {
  name: "@raiton/studio",
  version: CONTRACT_VERSION,
  routes: {
    health: "/api/health",
    summary: "/api/summary",
  },
} as const

export interface StudioHealthContract {
  status: "healthy" | "degraded" | "unhealthy"
  enabled: boolean
  version: string
  contractVersion: string
  basePath: string
  capabilities: string[]
  assets: {
    directory: string
    available: boolean
  }
}

export type StudioContract = typeof STUDIO_CONTRACT
