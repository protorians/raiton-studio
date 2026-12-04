import {createStudioKernel, StudioRuntime} from "../../source/index.ts"

/**
 * Minimal end-to-end example.
 *
 * Run with: bun examples/basic/basic.ts
 *
 * The UI assets are built separately with `bun run build:ui`; without them the
 * health report is degraded, which is the expected local state.
 */
const kernel = createStudioKernel({
  basePath: "/studio",
  capabilities: {
    crud: true,
    inspectors: true,
    playground: true,
    seeds: true,
  },
})

StudioRuntime.use(kernel)

const health = await kernel.health()
console.log(`Studio ${health.version} — ${health.status}`)
console.log(`Capabilities: ${health.capabilities.join(", ")}`)
console.log(`Base path: ${health.basePath}`)
console.log(`UI assets: ${health.assets.available ? "available" : "missing"}`)
