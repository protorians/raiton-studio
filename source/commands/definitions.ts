import type {Command} from "commander"
import {RaitonCommand} from "raiton/core"
import {emitCliResult} from "../cli/output.ts"
import {StudioCliService} from "../cli/service.ts"
import {STUDIO_VERSION} from "../types.ts"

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

  private async done(
    result: Awaited<ReturnType<StudioCliService["init"]>> | Promise<Awaited<ReturnType<StudioCliService["init"]>>>,
    options: Record<string, any> = {},
  ): Promise<void> {
    emitCliResult(await result, options)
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

    this.define(studio, "doctor", "Diagnose configuration, assets, adapter and capabilities", (command) => {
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

    this.define(studio, "serve", "Serve the built Studio UI and API for a local preview", (command) => {
      command
        .option("--port <port>", "HTTP port", "5711")
        .option("--host <host>", "HTTP host", "127.0.0.1")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.serve(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "seed", "Apply a seed pack with environment guard and confirmation", (command) => {
      command
        .option("--pack <id>", "Seed pack identifier")
        .option("--environment <name>", "Target environment")
        .option("--dry-run", "Plan without writing")
        .option("--confirm", "Explicitly confirm the operation")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.seed(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "map", "Map the architecture or features from artifacts, bindings and injection", (command) => {
      command
        .option("--out <file>", "Output file inside the project")
        .option("--format <format>", "Output format: html, json or diagram", "html")
        .option("--title <title>", "Diagram title")
        .option("--root <dir>", "Source directory to scan, relative to the project")
        .option("--actor <id>", "Actor identifier for the audit log")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.map(this.options(cmd)), this.options(cmd)))
    })

    this.define(studio, "hub", "List registered Studio projects and their health", (command) => {
      command
        .option("--force", "Bypass the health cache")
        .option("--json", "JSON output")
        .action((cmd: Command) => this.done(this.service.hub(this.options(cmd)), this.options(cmd)))
    })
  }
}
