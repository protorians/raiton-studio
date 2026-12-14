import {describe, expect, it} from "bun:test"
import {MemoryAgentAdapter} from "../../source/adapters/memory/inspectors.ts"
import {createTestApp} from "../helpers.ts"

function agentApp() {
  const agents = new MemoryAgentAdapter([
    {
      id: "run-1",
      agentId: "support-agent",
      status: "failed",
      input: {ticket: "T-1"},
      tools: [{name: "orders.lookup", durationMs: 10}],
      timeline: [{name: "receive", kind: "step", startMs: 0, durationMs: 2, status: "ok"}],
      cost: 0.12,
      approvals: [],
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:05.000Z",
    },
    {
      id: "run-2",
      agentId: "support-agent",
      status: "awaiting-approval",
      input: {ticket: "T-2"},
      approvals: [],
      startedAt: "2026-01-01T00:10:00.000Z",
    },
  ])
  return createTestApp({}, {agents})
}

describe("agent console", () => {
  it("lists runs and returns timeline, tools, cost and approvals", async () => {
    const app = agentApp()
    const list = await (await app.api("/agents/runs")).json()
    expect(list.total).toBe(2)
    const run = await (await app.api("/agents/runs/run-1")).json()
    expect(run.tools[0].name).toBe("orders.lookup")
    expect(run.cost).toBe(0.12)
    expect(run.timeline).toHaveLength(1)
    expect(run.approvals).toEqual([])
  })

  it("replays a run and audits it", async () => {
    const app = agentApp()
    const response = await app.api("/agents/runs/run-1/replay", {body: {}})
    expect(response.status).toBe(200)
    expect((await response.json()).status).toBe("running")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.some((action) => action.action === "agents.replay")).toBe(true)
  })

  it("approves and refuses runs with an audit trail", async () => {
    const app = agentApp()
    const approved = await (await app.api("/agents/runs/run-2/approve", {body: {approved: true}})).json()
    expect(approved.status).toBe("completed")
    expect(approved.approvals[0].actorId).toBe("actor-test")
    const rejected = await (await app.api("/agents/runs/run-2/approve", {body: {approved: false}})).json()
    expect(rejected.status).toBe("failed")
    const actions = await app.kernel.services.store.adminActions.list()
    expect(actions.filter((action) => action.action === "agents.approve")).toHaveLength(2)
  })

  it("returns 404 for an unknown run", async () => {
    const app = agentApp()
    const response = await app.api("/agents/runs/missing")
    expect(response.status).toBe(404)
  })
})
