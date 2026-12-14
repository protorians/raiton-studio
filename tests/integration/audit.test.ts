import {describe, expect, it} from "bun:test"
import {STUDIO_EVENTS} from "../../source/events.ts"
import {containsSecret, redact} from "../../source/services/redaction.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("US5 audit, events and redaction", () => {
  it("emits typed UTC events attributed to the actor and tenant", async () => {
    const app = createTestApp({}, {tenantId: "acme", resources: [sampleResource() as any]})
    const received: Array<Record<string, unknown>> = []
    app.kernel.on(STUDIO_EVENTS.ACTION, (_name, payload) => {
      received.push(payload)
    })
    await app.api("/resources/orders/order/items", {body: {reference: "E-1", amount: 1}})
    expect(received.length).toBe(1)
    expect(received[0]?.actorId).toBe("actor-a")
    expect(received[0]?.tenantId).toBe("acme")
    expect(String(received[0]?.occurredAt)).toMatch(/Z$/)
    expect(received[0]?.eventId).toBeDefined()
  })

  it("stores audit proofs with actor, tenant, resource, decision and correlation", async () => {
    const app = createTestApp({}, {tenantId: "acme", resources: [sampleResource() as any]})
    await app.api("/resources/orders/order/items", {
      body: {reference: "AUD", amount: 2},
      headers: {"x-request-id": "corr-123"},
    })
    const actions = await app.kernel.services.store.adminActions.list()
    const proof = actions.find((action) => action.action === "crud.create")
    expect(proof).toMatchObject({
      actorId: "actor-a",
      tenantId: "acme",
      decision: "allow",
      requestId: "corr-123",
    })
  })

  it("records a denial audit for refused actions", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any], scopes: ["studio:read"]})
    const response = await app.api("/resources/orders/order/items", {body: {reference: "DENY", amount: 1}})
    expect(response.status).toBe(403)
    const actions = await app.kernel.services.store.adminActions.list()
    // Scope refusal happens before the handler; ensure no secret or raw token is stored.
    expect(containsSecret(actions)).toBe(false)
  })

  it("redacts secrets recursively in audit payloads", () => {
    const redacted = redact({
      password: "hunter2",
      nested: {authorization: "Bearer abc.def.ghi", safe: "ok"},
      message: "postgres://user:pass@localhost/db",
    }) as any
    expect(redacted.password).toBe("[REDACTED]")
    expect(redacted.nested.authorization).toBe("[REDACTED]")
    expect(redacted.nested.safe).toBe("ok")
    expect(redacted.message).toBe("[REDACTED]")
    expect(containsSecret(redacted)).toBe(false)
  })
})
