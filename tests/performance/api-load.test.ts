import {describe, expect, it} from "bun:test"
import {createTestApp, sampleResource} from "../helpers.ts"

describe("API list load", () => {
  it("serves paginated lists without unbounded payloads", async () => {
    const app = createTestApp({}, {resources: [sampleResource() as any]})
    for (let index = 0; index < 50; index += 1) {
      await app.api("/resources/orders/order/items", {body: {reference: `R-${index}`, amount: index}})
    }
    const durations: number[] = []
    for (let iteration = 0; iteration < 20; iteration += 1) {
      const started = performance.now()
      const response = await app.api("/resources/orders/order/items?limit=20")
      expect(response.status).toBe(200)
      const page = await response.json()
      expect(page.items).toHaveLength(20)
      expect(page.total).toBe(50)
      durations.push(performance.now() - started)
    }
    durations.sort((a, b) => a - b)
    const p95 = durations[Math.floor(durations.length * 0.95)]!
    expect(p95).toBeLessThan(500)
  })
})
