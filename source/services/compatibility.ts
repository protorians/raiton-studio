import {STUDIO_ERRORS, StudioError} from "../errors.ts"
import {CONTRACT_VERSION, STUDIO_VERSION} from "../types.ts"

export interface CompatibilityReport {
  compatible: boolean
  studioVersion: string
  contractVersion: string
  expectedMajor: number
  actualMajor: number
  message: string
  migrationGuide: string
}

export function parseMajor(version: string): number {
  const major = Number(String(version).split(".")[0])
  return Number.isFinite(major) ? major : 0
}

export const MIGRATION_GUIDE_URL = "https://github.com/protorians/raiton-studio/blob/main/docs/migration.md"

export function checkCompatibility(
  expectedContractVersion: string = CONTRACT_VERSION,
  actualContractVersion: string = CONTRACT_VERSION,
): CompatibilityReport {
  const expectedMajor = parseMajor(expectedContractVersion)
  const actualMajor = parseMajor(actualContractVersion)
  const compatible = expectedMajor === actualMajor
  const message = compatible
    ? `Studio ${STUDIO_VERSION} is compatible with contract ${actualContractVersion}.`
    : `Studio contract ${actualContractVersion} is incompatible with expected major ${expectedMajor}. See ${MIGRATION_GUIDE_URL}.`
  return {
    compatible,
    studioVersion: STUDIO_VERSION,
    contractVersion: actualContractVersion,
    expectedMajor,
    actualMajor,
    message,
    migrationGuide: MIGRATION_GUIDE_URL,
  }
}

export function assertCompatibility(
  expectedContractVersion?: string,
  actualContractVersion?: string,
): CompatibilityReport {
  const report = checkCompatibility(expectedContractVersion, actualContractVersion)
  if (!report.compatible) {
    throw new StudioError(STUDIO_ERRORS.CONTRACT_INCOMPATIBLE, {
      hint: report.message,
      migrationGuide: MIGRATION_GUIDE_URL,
    })
  }
  return report
}
