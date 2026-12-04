import fs from "node:fs"
import os from "node:os"
import path from "node:path"

export function tempDir(prefix = "raiton-studio-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

export function cleanup(directory: string): void {
  fs.rmSync(directory, {recursive: true, force: true})
}
