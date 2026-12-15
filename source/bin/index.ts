#!/usr/bin/env node
import "reflect-metadata"
import {Command} from "commander"
import {RaitonCommands, RaitonConfig} from "raiton/core"
import StudioCommand from "../commands/definitions.ts"
import {STUDIO_VERSION} from "../types.ts"

const cli = new Command().name("raiton-studio").version(STUDIO_VERSION)

try {
  await RaitonConfig.sync(process.cwd())
} catch {
  // The standalone binary remains usable outside a Raiton project; commands
  // report a clear prerequisite error instead of crashing.
}

const appdir = new URL("../..", import.meta.url).pathname
const harvester = new RaitonCommands(cli, appdir, process.cwd())
await harvester.harvest()
const studioCommand = cli.commands.find((command) => command.name() === "studio")
if (!studioCommand?.commands.some((command) => command.name() === "init")) {
  const command = new StudioCommand(cli, process.cwd(), appdir)
  command.register()
}
cli.parse(process.argv)
