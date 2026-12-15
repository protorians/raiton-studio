import {describe, expect, it} from "bun:test"
import {MemoryDebugAdapter} from "../../source/adapters/memory/debug.ts"
import type {RequestTrace} from "../../source/types.ts"
import {createTestApp} from "../helpers.ts"

const trace: RequestTrace = {
  requestId: "req-failed",
  route: "POST /orders",
  method: "POST",
  status: 422,
  durationMs: 12,
  requestBody: {password: "fixture-password", amount: "abc"},
  responseBody: {error: true},
  timeline: [{name: "validation", kind: "validation", startMs: 0, durationMs: 5, status: "error"}],
  rootCause: "amount must be a number",
  expected: {amount: "number"},
  received: {amount: "string"},
  actions: ["Fix amount"],
  replayable: false,
  redacted: true,
  errorCode: "STUDIO_VALIDATION",
}

describe("e2e debug", () => {
  it("finds a failed request, explains it, requires confirmation to replay and returns redacted logs", async () => {
    const adapter = new MemoryDebugAdapter([trace])
    adapter.addLog({level: "error", message: "validation failed", token: "fixture-log-secret"})
    const app = createTestApp({}, {debug: adapter})

    const journal = await (await app.api("/debug/requests?status=422&route=POST%20/orders")).json()
    expect(journal).toHaveLength(1)
    expect(JSON.stringify(journal)).not.toContain("fixture-password")

    const explained = await (await app.api("/debug/explain/req-failed")).json()
    expect(explained.rootCause).toBe("amount must be a number")
    expect(explained.actions).toContain("Fix amount")

    const refused = await app.api("/debug/replay/req-failed", {body: {}})
    expect(refused.status).toBe(409)
    const forced = await app.api("/debug/replay/req-failed", {body: {force: true}})
    expect(forced.status).toBe(200)

    const logs = await (await app.api("/debug/logs")).json()
    expect(JSON.stringify(logs)).not.toContain("fixture-log-secret")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "debug.replay" && action.decision === "allow")).toBe(true)
  })
})
