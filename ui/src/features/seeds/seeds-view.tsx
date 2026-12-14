import {useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {type StudioLocale, t} from "../../i18n/index.ts"

interface SeedPack {
  id: string
  version: string
  environments: string[]
  checksum: string
}

export function SeedsView({locale}: {locale: StudioLocale}) {
  const [packs, setPacks] = useState<SeedPack[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiGet<SeedPack[]>("/seeds")
      .then(setPacks)
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
  }, [])

  async function apply(pack: SeedPack) {
    setError(null)
    try {
      const result = await apiPost<{inserted: number}>(`/seeds/${encodeURIComponent(pack.id)}/apply`, {
        confirmation: confirmed,
      })
      setMessage(`${pack.id}: ${result.inserted}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught))
    }
  }

  return (
    <section className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        {t(locale, "common.confirm")}
      </label>
      {packs.length === 0 ? <p className="text-sm text-slate-500">{t(locale, "common.none")}</p> : null}
      <ul className="space-y-2">
        {packs.map((pack) => (
          <li
            key={pack.id}
            className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm dark:border-slate-800"
          >
            <span>
              <span className="font-medium">{pack.id}</span> · {pack.version} · {pack.environments.join(", ")}
            </span>
            <button type="button" className="underline underline-offset-4" onClick={() => apply(pack)}>
              {t(locale, "seeds.apply")}
            </button>
          </li>
        ))}
      </ul>
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      ) : null}
    </section>
  )
}
