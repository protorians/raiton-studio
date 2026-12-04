export const STUDIO_EVENTS = {
  STARTED: "StudioStarted",
  INITIALIZED: "StudioInitialized",
  CAPABILITY_DISABLED: "StudioCapabilityDisabled",
  ACTION: "StudioAction",
} as const

export type StudioEventName = (typeof STUDIO_EVENTS)[keyof typeof STUDIO_EVENTS]
