import en from "./catalogs/en.ts"
import es from "./catalogs/es.ts"
import fr from "./catalogs/fr.ts"
import hi from "./catalogs/hi.ts"
import zhCN from "./catalogs/zh-CN.ts"

export const LOCALES = ["en", "zh-CN", "hi", "es", "fr"] as const

export type StudioLocale = (typeof LOCALES)[number]
export type StudioMessageKey = keyof typeof en

export const CATALOGS: Record<StudioLocale, Record<StudioMessageKey, string>> = {
  en,
  "zh-CN": zhCN,
  hi,
  es,
  fr,
}

export const DEFAULT_LOCALE: StudioLocale = "en"

export function t(locale: StudioLocale, key: StudioMessageKey, params?: Record<string, string | number>): string {
  let message = CATALOGS[locale]?.[key] ?? en[key] ?? key
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      message = message.replace(new RegExp(`\\{${name}\\}`, "g"), String(value))
    }
  }
  return message
}

export function normalizeLocale(input?: string | null): StudioLocale {
  const raw = input?.trim()
  if (!raw) return DEFAULT_LOCALE
  const exact = LOCALES.find((locale) => locale.toLowerCase() === raw.toLowerCase())
  if (exact) return exact
  const base = raw.split("-")[0]?.toLowerCase()
  return LOCALES.find((locale) => locale.split("-")[0]?.toLowerCase() === base) ?? DEFAULT_LOCALE
}

export function storedLocale(): StudioLocale | null {
  if (typeof localStorage === "undefined") return null
  const value = localStorage.getItem("raiton-studio.locale")
  return value ? normalizeLocale(value) : null
}

export function detectLocale(): StudioLocale {
  const stored = storedLocale()
  if (stored) return stored
  if (typeof navigator === "undefined") return DEFAULT_LOCALE
  return normalizeLocale(navigator.language)
}
