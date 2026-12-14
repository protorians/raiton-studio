import {STUDIO_ERRORS, StudioError} from "../errors.ts"

/**
 * Reads a named environment variable without ever echoing its value. Used for
 * provider secrets and hub token references.
 */
export function requireEnvSecret(name: string, env: NodeJS.ProcessEnv = process.env): string {
  const value = env[name]
  if (!value) {
    throw new StudioError(STUDIO_ERRORS.SECRET_MISSING, {
      variable: name,
      hint: `Set ${name} in the server environment.`,
    })
  }
  return value
}

export function optionalEnvSecret(name: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env[name] || undefined
}
