import {describe, expect, it} from "bun:test"
import {MemoryInspectorAdapter} from "../../source/adapters/memory/inspectors.ts"
import {createTestApp} from "../helpers.ts"

describe("job replay idempotence", () => {
  it("uses the job idempotency key and preserves it across replay", async () => {
    const adapter = new MemoryInspectorAdapter({
      jobs: [
        {
          id: "job-idem",
          queue: "billing",
          name: "invoice",
          status: "failed",
          attempts: 2,
          maxAttempts: 3,
          idempotencyKey: "invoice:42",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:01:00.000Z",
        },
      ],
    })
    const app = createTestApp({}, {inspectors: adapter})
    const first = await (await app.api("/inspectors/jobs/job-idem/replay", {body: {}})).json()
    expect(first.idempotencyKey).toBe("invoice:42")
    expect(first.status).toBe("waiting")
    // A job that is already waiting is safe to replay again without force.
    const second = await (await app.api("/inspectors/jobs/job-idem/replay", {body: {}})).json()
    expect(second.idempotencyKey).toBe("invoice:42")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.filter((action) => action.action === "inspectors.replay-job")).toHaveLength(2)
  })

  it("returns the same refusal code for an unknown job", async () => {
    const app = createTestApp({}, {inspectors: new MemoryInspectorAdapter()})
    const response = await app.api("/inspectors/jobs/missing/replay", {body: {}})
    expect(response.status).toBe(404)
    const payload = await response.json()
    expect(payload.code).toBe("STUDIO_NOT_FOUND")
    expect(JSON.stringify(payload)).not.toContain("stack")
  })
})
