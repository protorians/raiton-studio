export interface CliContext {
  workdir: string
  appdir: string
  json: boolean
}

export function createCliContext(workdir: string = process.cwd(), appdir = ""): CliContext {
  return {workdir, appdir, json: false}
}
