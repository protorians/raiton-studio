import en from "./catalogs/en.ts"
import es from "./catalogs/es.ts"
import fr from "./catalogs/fr.ts"
import hi from "./catalogs/hi.ts"
import zhCN from "./catalogs/zh-CN.ts"

export const LOCALES = ["en", "zh-CN", "hi", "es", "fr"] as const

export type StudioLocale = (typeof LOCALES)[number]
export type StudioMessageKey = keyof typeof en

const CATALOGS: Record<StudioLocale, Partial<Record<StudioMessageKey, string>>> = {
  en,
  "zh-CN": zhCN,
  hi,
  es,
  fr,
}

export const DEFAULT_LOCALE: StudioLocale = "en"

export function t(locale: StudioLocale, key: StudioMessageKey): string {
  return CATALOGS[locale]?.[key] ?? en[key] ?? key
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
