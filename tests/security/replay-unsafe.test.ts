import {describe, expect, it} from "bun:test"
import {MemoryDebugAdapter} from "../../source/adapters/memory/debug.ts"
import {createTestApp} from "../helpers.ts"

describe("unsafe replay protection", () => {
  it("refuses to replay a non-idempotent request without explicit force and audits the denial", async () => {
    const adapter = new MemoryDebugAdapter([
      {
        requestId: "unsafe-1",
        route: "POST /payments",
        method: "POST",
        status: 500,
        durationMs: 50,
        timeline: [],
        replayable: false,
        redacted: true,
      },
    ])
    const app = createTestApp({}, {debug: adapter})
    const response = await app.api("/debug/replay/unsafe-1", {body: {confirmation: false}})
    expect(response.status).toBe(409)
    const payload = await response.json()
    expect(payload.code).toBe("STUDIO_REPLAY_UNSAFE")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "debug.replay" && action.decision === "deny")).toBe(true)
  })
})
