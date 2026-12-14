import type {CliResult} from "./service.ts"

export function formatCliResult(result: CliResult, options: Record<string, any> = {}): string {
  if (options.json || options.ci) {
    let payload: Record<string, unknown>
    if (Array.isArray(result.data)) {
      payload = {code: result.code, data: result.data}
    } else if (result.data && typeof result.data === "object") {
      payload = {code: result.code, ...(result.data as Record<string, unknown>)}
    } else if (result.data !== undefined) {
      payload = {code: result.code, result: result.data}
    } else {
      payload = {code: result.code, message: result.message}
    }
    return `${JSON.stringify(payload)}\n`
  }
  if (result.message) return `${result.message}\n`
  if (result.data !== undefined) return `${JSON.stringify(result.data, null, 2)}\n`
  return ""
}

export function emitCliResult(result: CliResult, options: Record<string, any> = {}): void {
  process.stdout.write(formatCliResult(result, options))
  process.exitCode = result.code
}
