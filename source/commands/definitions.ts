import type {Command} from "commander"
import {RaitonCommand} from "raiton/core"
import {type CliResult, StudioCliService} from "../cli/service.ts"
import {STUDIO_VERSION} from "../types.ts"

function emit(result: CliResult, options: Record<string, any> = {}): void {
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
    process.stdout.write(`${JSON.stringify(payload)}\n`)
  } else if (result.message) {
    process.stdout.write(`${result.message}\n`)
  } else if (result.data !== undefined) {
    process.stdout.write(`${JSON.stringify(result.data, null, 2)}\n`)
  }
  process.exitCode = result.code
}

export default class StudioCommand extends RaitonCommand {
  readonly name = "studio"
  readonly description = "Back office and developer console (@raiton/studio)"
  readonly version = STUDIO_VERSION

  private readonly service: StudioCliService

  constructor(cli: Command, workdir: string, appdir = "") {
    super(cli, workdir, appdir)
    this.service = new StudioCliService(workdir)
  }

  private get studioParent(): Command {
    const existing = this.cli.commands.find((command) => command.name() === "studio")
    if (existing) return existing
    return this.cli.command("studio").description("Back office and developer console (@raiton/studio)")
  }

  private define(parent: Command, name: string, description: string, configure: (command: Command) => void): Command {
    const existing = parent.commands.find((command) => command.name() === name)
    if (existing) {
      if ((existing as any).__raitonStudioCommand) return existing
      const index = parent.commands.indexOf(existing)
      if (index >= 0) (parent.commands as Command[]).splice(index, 1)
    }
    const command = parent.command(name).description(description)
    ;(command as any).__raitonStudioCommand = true
    configure(command)
    return command
  }

  private options(command: any): Record<string, any> {
    if (command && typeof command.opts === "function") return command.opts()
    return command && typeof command === "object" ? command : {}
  }

  private async done(result: CliResult | Promise<CliResult>, options: Record<string, any> = {}): Promise<void> {
    emit(await result, options)
  }

  register(): void {
    const studio = this.studioParent

    this.define(studio, "init", "Initialize @raiton/studio in a Raiton application", (command) => {
      command
        .option("--base-path <path>", "Studio base path", "/studio")
        .option("--capabilities <list>", "Comma-separated capability list")
        .option("--dry-run", "Do not write anything")
        .option("--force", "Replace an existing configuration")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.init(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "doctor", "Diagnose configuration, assets and capabilities", (command) => {
      command
        .option("--json", "JSON output")
        .option("--ci", "CI output")
        .action((cmd: Command) => this.done(this.service.doctor(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "capabilities", "List capabilities and their availability", (command) => {
      command
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.capabilities(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "serve", "Serve the built Studio UI for a local preview", (command) => {
      command
        .option("--port <port>", "HTTP port", "5711")
        .option("--host <host>", "HTTP host", "127.0.0.1")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.serve(this.options(cmd)), this.options(cmd)))
    })
  }
}
