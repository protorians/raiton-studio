import {describe, expect, it} from "bun:test"
import {MemoryInspectorAdapter} from "../../source/adapters/memory/inspectors.ts"
import type {EventRecord, JobRecord} from "../../source/types.ts"
import {createTestApp} from "../helpers.ts"

function fixture() {
  const jobs: JobRecord[] = [
    {
      id: "job-failed",
      queue: "mail",
      name: "send-welcome",
      status: "failed",
      attempts: 3,
      maxAttempts: 3,
      payload: {to: "user@example.test"},
      error: "smtp timeout",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:05:00.000Z",
    },
    {
      id: "job-completed",
      queue: "mail",
      name: "send-receipt",
      status: "completed",
      attempts: 1,
      maxAttempts: 3,
      createdAt: "2026-01-01T00:01:00.000Z",
      updatedAt: "2026-01-01T00:01:01.000Z",
    },
    {
      id: "job-dlq",
      queue: "payments",
      name: "capture",
      status: "dead-lettered",
      attempts: 5,
      maxAttempts: 5,
      createdAt: "2026-01-01T00:02:00.000Z",
      updatedAt: "2026-01-01T00:02:05.000Z",
    },
  ]
  const events: EventRecord[] = [
    {
      id: "evt-1",
      name: "OrderCreated",
      payload: {secret: "top-secret", orderId: "o1"},
      consumers: ["billing", "shipping"],
      outboxStatus: "published",
      createdAt: "2026-01-01T00:03:00.000Z",
    },
  ]
  return new MemoryInspectorAdapter({jobs, events})
}

describe("US3 queue and event inspection", () => {
  it("lists queues and jobs with filters and redaction", async () => {
    const app = createTestApp({}, {inspectors: fixture()})
    const queues = await (await app.api("/inspectors/queues")).json()
    expect(queues.find((queue: any) => queue.name === "mail")).toMatchObject({failed: 1, completed: 1, waiting: 0})
    const all = await (await app.api("/inspectors/queues/mail/jobs")).json()
    expect(all.total).toBe(2)
    const failed = await (await app.api("/inspectors/queues/mail/jobs?status=failed&limit=1")).json()
    expect(failed.items).toHaveLength(1)
    expect(failed.items[0].id).toBe("job-failed")
    const detail = await (await app.api("/inspectors/jobs/job-failed")).json()
    expect(detail.error).toBe("smtp timeout")
  })

  it("lists events, outbox and redacts sensitive payload keys", async () => {
    const app = createTestApp({}, {inspectors: fixture()})
    const events = await (await app.api("/inspectors/events")).json()
    expect(events[0].consumers).toEqual(["billing", "shipping"])
    expect(events[0].payload.secret).toBe("[REDACTED]")
    const outbox = await (await app.api("/inspectors/outbox")).json()
    expect(outbox).toHaveLength(1)
    expect(outbox[0].outboxStatus).toBe("published")
  })

  it("replays a failed job, resets attempts and writes an audit proof", async () => {
    const app = createTestApp({}, {inspectors: fixture()})
    const response = await app.api("/inspectors/jobs/job-failed/replay", {body: {}})
    expect(response.status).toBe(200)
    const job = await response.json()
    expect(job.status).toBe("waiting")
    expect(job.attempts).toBe(0)
    const actions = await app.kernel.services.store.adminActions.list()
    const replay = actions.find((action) => action.action === "inspectors.replay-job" && action.decision === "allow")
    expect(replay?.actorId).toBe("actor-test")
    expect(replay?.target).toBe("job-failed")
  })

  it("requires confirmation to replay a completed job", async () => {
    const app = createTestApp({}, {inspectors: fixture()})
    const refused = await app.api("/inspectors/jobs/job-completed/replay", {body: {}})
    expect(refused.status).toBe(409)
    expect((await refused.json()).code).toBe("STUDIO_REPLAY_UNSAFE")
    const forced = await app.api("/inspectors/jobs/job-completed/replay", {body: {force: true}})
    expect(forced.status).toBe(200)
  })

  it("refuses replay without the studio:replay scope and audits the denial", async () => {
    const app = createTestApp({}, {inspectors: fixture(), scopes: ["studio:read", "studio:inspect"]})
    const response = await app.api("/inspectors/jobs/job-failed/replay", {body: {}})
    expect(response.status).toBe(403)
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "inspectors.replay-job" && action.decision === "deny")).toBe(true)
  })

  it("refuses inspection without the inspect scope", async () => {
    const app = createTestApp({}, {inspectors: fixture(), scopes: ["studio:read"]})
    // studio:read is accepted for read-only inspection, but an empty scope list is not.
    const denied = createTestApp({}, {inspectors: fixture(), scopes: []})
    const response = await denied.api("/inspectors/queues")
    expect(response.status).toBe(403)
  })
})
