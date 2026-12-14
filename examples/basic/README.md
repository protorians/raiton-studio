# Basic example — @raiton/studio

**English** | [Français](./README.fr.md)

Mount Studio in an empty Raiton application.

```ts
// raiton.config.ts
export default {
  studio: {
    enabled: true,
    basePath: "/studio",
    auth: {mode: "bearer"},
    capabilities: {
      crud: true,
      inspectors: true,
      playground: true,
      seeds: true,
    },
    ui: {
      defaultLocale: "en",
      locales: ["en", "fr"],
    },
  },
}
```

Studio is discovered through the Raiton Artifact Bridge declared in `@raiton/studio`'s `package.json` (`"raiton": { "artifacts": "./source/artifacts.ts" }`). `main.ts` stays neutral: do not register `StudioPlugin` manually.

```bash
bun run dev
# http://localhost:5711/studio
```

The UI loads `dist/ui`. In development, build it with `bun run build:ui` from the package. A missing build returns an actionable 503 page instead of a blank screen.

The example uses no secret. Authentication is provided by the host application through `@raiton/auth`.
