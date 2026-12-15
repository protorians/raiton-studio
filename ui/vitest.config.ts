import {fileURLToPath} from "node:url"
import react from "@vitejs/plugin-react"
import {defineConfig} from "vitest/config"

const root = fileURLToPath(new URL(".", import.meta.url))
const source = fileURLToPath(new URL("./src", import.meta.url))

export default defineConfig({
  root,
  plugins: [react()],
  resolve: {
    alias: {
      "@": source,
    },
  },
  test: {
    environment: "happy-dom",
    setupFiles: ["./src/tests/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
  },
})
