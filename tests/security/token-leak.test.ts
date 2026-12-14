import {describe, expect, it} from "bun:test"
import {MemoryDebugAdapter} from "../../source/adapters/memory/debug.ts"
import {containsSecret} from "../../source/services/redaction.ts"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("bearer token non-leakage", () => {
  it("never includes the bearer token in audit proofs, events, errors or debug traces", async () => {
    const token = "fixture-bearer-secret-xyz"
    const adapter = new MemoryDebugAdapter([])
    const app = createTestApp({}, {resources: [sampleResource() as any], debug: adapter})
    const events: unknown[] = []
    app.kernel.on("*", (name, payload) => {
      events.push({name, payload})
    })
    const responses = [
      await app.api("/session", {token}),
      await app.api("/resources/orders/order/items", {method: "POST", body: {reference: "T-1", amount: 1}, token}),
      await app.api("/resources/orders/order/items?limit=10", {token}),
      await app.api("/session", {token: focusedWrongToken()}),
    ]
    const serialized = await Promise.all(responses.map((response) => response.text()))
    for (const text of serialized) {
      expect(text).not.toContain(token)
      expect(text.toLowerCase()).not.toContain("authorization")
    }
    const audit = await app.kernel.services.store.adminActions.list()
    expect(JSON.stringify(audit)).not.toContain(token)
    expect(JSON.stringify(events)).not.toContain(token)
    const traces = await adapter.requests()
    expect(JSON.stringify(traces)).not.toContain(token)
    expect(containsSecret(audit)).toBe(false)
  })

  it("does not put the token in URLs or HTML pages", async () => {
    const app = createTestApp({}, {assetsDirectory: "/definitely/missing"})
    const response = await app.fetch(new Request("http://localhost/studio/"))
    const html = await response.text()
    expect(html).not.toContain(app.token)
    expect(html).not.toContain("Bearer")
  })
})

function focusedWrongToken(): string {
  return "wrong-token-for-refusal"
}
