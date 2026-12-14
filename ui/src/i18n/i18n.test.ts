import {describe, expect, it} from "vitest"
import {CATALOGS, LOCALES, normalizeLocale, t} from "./index.ts"

describe("i18n catalogs", () => {
  it("exposes the five mandated locales with English first", () => {
    expect(LOCALES).toEqual(["en", "zh-CN", "hi", "es", "fr"])
  })

  it("keeps identical keys across all catalogs", () => {
    const reference = Object.keys(CATALOGS.en).sort()
    for (const locale of LOCALES) {
      expect(Object.keys(CATALOGS[locale]).sort()).toEqual(reference)
      for (const key of reference) {
        expect(CATALOGS[locale][key as keyof typeof CATALOGS.en]?.length ?? 0).toBeGreaterThan(0)
      }
    }
  })

  it("falls back to English for unknown keys and interpolates parameters", () => {
    expect(t("fr", "auth.signedIn", {actor: "alice"})).toContain("alice")
    expect(t("en", "missing.key" as any)).toBe("missing.key")
    expect(t("zh-CN", "nav.resources")).toBe("资源")
  })

  it("normalizes browser locales", () => {
    expect(normalizeLocale("fr-CA")).toBe("fr")
    expect(normalizeLocale("zh-Hans")).toBe("zh-CN")
    expect(normalizeLocale("de-DE")).toBe("en")
    expect(normalizeLocale(null)).toBe("en")
  })
})
