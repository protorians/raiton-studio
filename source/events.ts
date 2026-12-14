export const STUDIO_EVENTS = {
  STARTED: "StudioStarted",
  INITIALIZED: "StudioInitialized",
  CAPABILITY_DISABLED: "StudioCapabilityDisabled",
  ACTION: "StudioAction",
  ADMIN_ACTION: "StudioAdminAction",
  CRUD_CREATED: "StudioCrudCreated",
  CRUD_UPDATED: "StudioCrudUpdated",
  CRUD_DELETED: "StudioCrudDeleted",
  REPLAYED: "StudioReplayed",
  PLAYGROUND_RUN: "StudioPlaygroundRun",
  SEED_APPLIED: "StudioSeedApplied",
  DATABASE_QUERIED: "StudioDatabaseQueried",
  DATABASE_WRITTEN: "StudioDatabaseWritten",
  AGENT_APPROVED: "StudioAgentApproved",
  HUB_CONTACTED: "StudioHubContacted",
  ARCHITECTURE_MAPPED: "StudioArchitectureMapped",
  ARCHITECTURE_EXPORTED: "StudioArchitectureExported",
  CONFIG_INVALID: "StudioConfigInvalid",
} as const

export type StudioEventName = (typeof STUDIO_EVENTS)[keyof typeof STUDIO_EVENTS]
