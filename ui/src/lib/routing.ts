export function basePathFromDocument(doc: Pick<Document, "querySelector" | "baseURI"> = document): string {
  const href = doc.querySelector("base")?.getAttribute("href")
  if (href) {
    try {
      const pathname = new URL(href, doc.baseURI).pathname
      return pathname.replace(/\/+$/, "") || "/"
    } catch {
      // ignore invalid base href
    }
  }
  return ""
}

export function tabFromPath(pathname: string, basePath: string, allowed: readonly string[]): string | null {
  let relative = pathname
  if (basePath && basePath !== "/") {
    const base = basePath.replace(/\/+$/, "")
    if (relative === base || relative === `${base}/`) relative = "/"
    else if (relative.startsWith(`${base}/`)) relative = relative.slice(base.length)
    else return null
  }
  const first = relative
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean)[0]
  return first && allowed.includes(first) ? first : null
}

export function pathForTab(basePath: string, tab: string): string {
  const base = !basePath || basePath === "/" ? "" : basePath.replace(/\/+$/, "")
  return tab === "overview" ? `${base}/` || "/" : `${base}/${tab}`
}
