import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {DoctorView} from "./doctor.tsx"

const report = {
  status: "degraded",
  healthy: true,
  checks: [
    {name: "config", status: "pass", message: "Base path /studio"},
    {
      name: "adapter",
      status: "warn",
      message: "Adapter memory is incomplete.",
      remediation: "Implement the missing adapter operations before serving traffic.",
    },
  ],
  activeCapabilities: ["crud", "diagnostics"],
  adapterVersion: "0.4.0",
  pendingMigrations: [{id: "004", name: "add-views"}],
  compatibility: {
    compatible: true,
    studioVersion: "0.4.0",
    contractVersion: "1.0.0",
    expectedMajor: 1,
    actualMajor: 1,
    message: "Studio 0.4.0 is compatible with contract 1.0.0.",
    migrationGuide: "https://example.test/migration.md",
  },
  generatedAt: "2026-01-01T00:00:00.000Z",
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function mockReport(payload: unknown) {
  const fetchMock = vi.fn(
    async (_input: RequestInfo | URL) =>
      new Response(JSON.stringify(payload), {status: 200, headers: {"Content-Type": "application/json"}}),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

describe("doctor view", () => {
  it("renders health, capabilities, migrations, compatibility and remediation", async () => {
    const fetchMock = mockReport(report)
    render(<DoctorView locale="en" />)
    expect(await screen.findByText("Health and diagnostics")).toBeTruthy()
    expect(await screen.findByText("Studio 0.4.0 is compatible with contract 1.0.0.")).toBeTruthy()
    expect(screen.getByText("degraded")).toBeTruthy()
    expect(screen.getByText("0.4.0")).toBeTruthy()
    expect(screen.getByText("diagnostics")).toBeTruthy()
    expect(screen.getByText("add-views")).toBeTruthy()
    expect(screen.getByText("Base path /studio")).toBeTruthy()
    expect(screen.getByText(/Implement the missing adapter operations/)).toBeTruthy()
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/diagnostics")

    fireEvent.click(screen.getByRole("button", {name: "Refresh"}))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })

  it("links the migration guide when contracts are incompatible", async () => {
    mockReport({
      ...report,
      status: "unhealthy",
      healthy: false,
      pendingMigrations: [],
      compatibility: {
        ...report.compatibility,
        compatible: false,
        message: "Studio contract 2.0.0 is incompatible with expected major 1.",
      },
    })
    render(<DoctorView locale="fr" />)
    expect(await screen.findByText("Santé et diagnostics")).toBeTruthy()
    expect((await screen.findAllByText(/incompatible/)).length).toBeGreaterThan(0)
    expect(screen.getByText("Aucune migration en attente")).toBeTruthy()
    const link = screen.getByRole("link", {name: "Documentation"})
    expect(link.getAttribute("href")).toContain("migration.md")
  })
})
