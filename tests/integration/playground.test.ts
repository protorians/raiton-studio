import {describe, expect, it} from "bun:test"
import {createTestApp} from "../helpers.ts"

describe("playground execution", () => {
  it("runs a command through the shared CQRS bus and stores a run", async () => {
    const app = createTestApp()
    app.kernel.services.bus.register("orders.echo", (input) => ({echoed: input, ok: true}))
    const response = await app.api("/playground/run", {
      body: {kind: "command", target: "orders.echo", input: {hello: "world"}},
    })
    expect(response.status).toBe(200)
    const payload = await response.json()
    expect(payload.output).toEqual({echoed: {hello: "world"}, ok: true})
    expect(payload.run.status).toBe("success")
    expect(payload.run.actorId).toBe("actor-test")
    const history = await (await app.api("/playground/runs")).json()
    expect(history).toHaveLength(1)
  })

  it("bounds execution with a timeout and records the failure", async () => {
    const app = createTestApp()
    app.kernel.services.bus.register(
      "orders.slow",
      () => new Promise((resolve) => setTimeout(() => resolve("late"), 100)),
    )
    const payload = await (
      await app.api("/playground/run", {body: {kind: "command", target: "orders.slow", timeoutMs: 5}})
    ).json()
    expect(payload.run.status).toBe("timeout")
    expect(app.kernel.services.bus.has("orders.slow")).toBe(true)
  })

  it("refuses an over-budget call", async () => {
    const app = createTestApp()
    app.kernel.services.bus.register("orders.expensive", () => ({ok: true}))
    const response = await app.api("/playground/run", {
      body: {kind: "command", target: "orders.expensive", maxCost: 1, cost: 5},
    })
    expect(response.status).toBe(429)
    expect((await response.json()).code).toBe("STUDIO_RATE_LIMITED")
  })

  it("redacts sensitive input and output", async () => {
    const app = createTestApp()
    app.kernel.services.bus.register("orders.secret", (input) => ({password: "out-secret", received: input}))
    const payload = await (
      await app.api("/playground/run", {body: {kind: "command", target: "orders.secret", input: {token: "in-secret"}}})
    ).json()
    expect(payload.output.password).toBe("[REDACTED]")
    expect(payload.run.input.token).toBe("[REDACTED]")
  })

  it("requires the playground scope", async () => {
    const app = createTestApp({}, {scopes: ["studio:read"]})
    const response = await app.api("/playground/run", {body: {kind: "command", target: "x"}})
    expect(response.status).toBe(403)
  })
})
