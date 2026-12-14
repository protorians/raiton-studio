import fs from "node:fs"
import path from "node:path"
import type {StudioCliService} from "../../source/cli/service.ts"

export async function registerSeedFixture(_cli: StudioCliService, workdir: string): Promise<void> {
  fs.writeFileSync(
    path.join(workdir, "studio.seeds.json"),
    JSON.stringify({
      packs: [
        {
          id: "demo",
          version: "1.0.0",
          environments: ["development", "test", "production"],
          records: [{id: 1}, {id: 2}],
        },
      ],
    }),
    "utf8",
  )
}
