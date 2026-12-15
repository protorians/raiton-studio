import {Sprout} from "lucide-react"
import {useEffect, useState} from "react"
import {apiGet, apiPost} from "../../api/client.ts"
import {EmptyState, SectionCard, StatusBadge} from "../../components/overtrue/index.ts"
import {Alert, AlertDescription, Button, Checkbox, Label} from "../../components/ui/index.ts"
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
    <SectionCard
      title={
        <span className="inline-flex items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-secondary text-primary-soft">
            <Sprout className="size-3.5" aria-hidden="true" />
          </span>
          {t(locale, "seeds.title")}
        </span>
      }
      actions={<StatusBadge variant="neutral">{packs.length}</StatusBadge>}
      contentClassName="space-y-4"
    >
      <div className="flex items-center gap-2">
        <Checkbox
          id="seeds-confirm"
          checked={confirmed}
          onCheckedChange={(checked) => setConfirmed(checked === true)}
        />
        <Label
          htmlFor="seeds-confirm"
          className="cursor-pointer normal-case tracking-normal text-xs text-muted-foreground"
        >
          {t(locale, "common.confirm")}
        </Label>
      </div>

      {packs.length === 0 ? (
        <EmptyState title={t(locale, "common.none")} description={t(locale, "seeds.title")} />
      ) : (
        <ul className="space-y-2">
          {packs.map((pack) => (
            <li
              key={pack.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/30 px-3 py-2.5"
            >
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge variant="info">{pack.id}</StatusBadge>
                <span className="text-[11px] text-muted-foreground">{pack.version}</span>
                <span className="text-[11px] text-muted-foreground">· {pack.environments.join(", ")}</span>
              </span>
              <Button variant="outline" size="sm" onClick={() => void apply(pack)}>
                {t(locale, "seeds.apply")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {message ? <p className="text-xs text-success">{message}</p> : null}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </SectionCard>
  )
}
