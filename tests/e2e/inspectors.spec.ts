import {describe, expect, it} from "bun:test"
import {MemoryInspectorAdapter} from "../../source/adapters/memory/inspectors.ts"
import {createTestApp} from "../helpers.ts"

describe("e2e inspectors", () => {
  it("finds a failed job, inspects the event and replays the job", async () => {
    const adapter = new MemoryInspectorAdapter({
      jobs: [
        {
          id: "job-failed",
          queue: "mail",
          name: "send-welcome",
          status: "failed",
          attempts: 3,
          maxAttempts: 3,
          payload: {to: "user@example.test", token: "fixture-token"},
          error: "smtp timeout",
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:05:00.000Z",
        },
      ],
      events: [
        {
          id: "evt-1",
          name: "OrderCreated",
          payload: {secret: "fixture-secret", orderId: "o1"},
          consumers: ["billing"],
          outboxStatus: "published",
          createdAt: "2026-01-01T00:03:00.000Z",
        },
      ],
    })
    const app = createTestApp({}, {inspectors: adapter})

    const queues = await (await app.api("/inspectors/queues")).json()
    expect(queues.find((queue: any) => queue.name === "mail")?.failed).toBe(1)

    const failed = await (await app.api("/inspectors/queues/mail/jobs?status=failed")).json()
    expect(failed.items[0].id).toBe("job-failed")
    const detail = await (await app.api("/inspectors/jobs/job-failed")).json()
    expect(JSON.stringify(detail)).not.toContain("fixture-token")

    const events = await (await app.api("/inspectors/events")).json()
    expect(JSON.stringify(events)).not.toContain("fixture-secret")

    const replayed = await app.api("/inspectors/jobs/job-failed/replay", {body: {}})
    expect(replayed.status).toBe(200)
    expect((await replayed.json()).status).toBe("waiting")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "inspectors.replay-job" && action.decision === "allow")).toBe(
      true,
    )
  })
})
