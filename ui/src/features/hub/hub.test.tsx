import {fireEvent, render, screen, waitFor} from "@testing-library/react"
import {afterEach, describe, expect, it, vi} from "vitest"
import {HubView} from "./hub-view.tsx"

const projects = {
  projects: [
    {
      id: "commerce-dev",
      name: "Commerce (dev)",
      url: "http://localhost:5711/studio",
      environment: "development",
      health: "ok",
      reachable: true,
      version: "0.4.0",
      raitonVersion: "6.22.0-beta.48",
      capabilities: ["crud", "debug-tools"],
      tags: ["commerce", "payments"],
    },
    {
      id: "crm-staging",
      name: "CRM (staging)",
      url: "http://localhost:5712/studio",
      environment: "staging",
      health: "down",
      reachable: false,
      errorCode: "STUDIO_HUB_UNREACHABLE",
    },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function mockApi() {
  const calls: string[] = []
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      calls.push(url)
      const respond = (data: unknown, status = 200) =>
        new Response(JSON.stringify(data), {status, headers: {"Content-Type": "application/json"}})
      if (url.includes("/hub/projects")) return respond(projects)
      if (url.includes("/hub/summary")) {
        return respond({
          project: "raiton-studio",
          environment: "development",
          studioVersion: "0.4.0",
          raitonVersion: "6.22.0-beta.48",
          capabilities: ["crud", "debug-tools"],
          health: "ok",
        })
      }
      return respond({}, 404)
    }),
  )
  return calls
}

describe("hub view", () => {
  it("lists registered projects, health, versions and deep links", async () => {
    const calls = mockApi()
    render(<HubView locale="en" />)
    expect(await screen.findByText("Commerce (dev)")).toBeTruthy()
    expect(screen.getByText("CRM (staging)")).toBeTruthy()
    expect(screen.getByText("STUDIO_HUB_UNREACHABLE")).toBeTruthy()
    expect(screen.getByText(/commerce, payments/)).toBeTruthy()
    expect(screen.getByText("6.22.0-beta.48")).toBeTruthy()
    expect(screen.getByText("development")).toBeTruthy()

    const link = screen.getAllByRole("link", {name: /Open project/})[0]!
    expect(link.getAttribute("href")).toBe("http://localhost:5711/studio")
    expect(link.getAttribute("target")).toBe("_blank")

    fireEvent.click(screen.getByRole("button", {name: "Refresh"}))
    await waitFor(() => expect(calls.some((url) => url.includes("/hub/projects?force=true"))).toBe(true))
  })
})
