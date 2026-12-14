# Exemple basique — @raiton/studio

[English](./README.md) | **Français**

Monte Studio dans une application Raiton vide.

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

Studio est découvert via l'Artifact Bridge Raiton déclaré dans le `package.json` de `@raiton/studio` (`"raiton": { "artifacts": "./source/artifacts.ts" }`). `main.ts` reste neutre : n'enregistrez pas `StudioPlugin` à la main.

```bash
bun run dev
# http://localhost:5711/studio
```

L'UI charge `dist/ui`. En développement, buildez-la avec `bun run build:ui` depuis le package. Un build absent renvoie une page 503 actionnable au lieu d'un écran vide.

L'exemple n'utilise aucun secret. L'authentification est fournie par l'application hôte via `@raiton/auth`.
