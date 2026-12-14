import fs from "node:fs"
import path from "node:path"
import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import type {StudioKernel} from "../kernel.ts"
import type {StudioPrincipal} from "../types.ts"
import {hasScope} from "./auth.ts"

export interface StudioHealthCard {
  status: "ok" | "degraded" | "down"
  version: string
  raitonVersion: string
  capabilities: string[]
  basePath: string
  checks: Array<{name: string; status: string; message: string}>
}

export async function buildHealthCard(kernel: StudioKernel, principal: StudioPrincipal): Promise<StudioHealthCard> {
  if (!hasScope(principal, "studio:read") && !hasScope(principal, "studio:inspect")) {
    throw new StudioError(STUDIO_ERRORS.PERMISSION_DENIED, {scope: "studio:read"})
  }
  const report = await kernel.health()
  return {
    status: report.status === "healthy" ? "ok" : report.status === "degraded" ? "degraded" : "down",
    version: report.version,
    raitonVersion: kernel.frameworkVersion,
    capabilities: report.capabilities,
    basePath: report.basePath,
    checks: report.checks.map((check) => ({name: check.name, status: check.status, message: check.message})),
  }
}

export function checkAssets(assetsDirectory: string): boolean {
  return fs.existsSync(path.join(assetsDirectory, "index.html"))
}
