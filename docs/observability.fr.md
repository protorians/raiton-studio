# Observabilité en mémoire

[English](./observability.md) | **Français**

La capacité `observability` lit les surfaces Raiton (`/metrics`, journal de requêtes, queues, cache, processus) et conserve un historique borné en mémoire. Aucun Prometheus, OTLP ni backend externe n'est requis.

## Performance

- `MetricsWindow` porte `requestsTotal`, `requestsPerSecond`, les percentiles de latence (`p50`, `p95`, `p99`), `errorRate`, `saturation` et les métriques par route.
- `parsePrometheus()` analyse le format texte Prometheus et les histogrammes ; `histogramQuantile()` interpole les percentiles.
- `MetricsWindowBuffer` conserve au plus `historyMinutes` (15 par défaut) et un nombre maximal de points ; les points sont élagués à l'ingestion.
- Lorsque l'observabilité hôte est `off` (`observabilityEnabled: false`), aucun scrape n'est fait et les vues renvoient des payloads vides sans coût sur le chemin chaud. Lorsque la capacité Studio est désactivée, les routes renvoient 404.

## Stockage

`StorageSnapshot` agrège :

- les tables de la base du projet (lignes et octets via l'inspecteur du projet) ;
- les queues (waiting, active, failed, DLQ) ;
- les compteurs de cache ;
- les statistiques de stockage fichiers optionnelles (hook `@raiton/storage`) ;
- la mémoire processus et l'uptime.

## Endpoints

| Méthode | Route | Notes |
|---|---|---|
| `GET` | `/api/observability/summary` | Résumé performance + stockage |
| `GET` | `/api/observability/metrics?range=5m\|15m` | Fenêtres bornées |
| `GET` | `/api/observability/storage` | Snapshot stockage |
| `GET` | `/api/observability/metrics/stream` | SSE `metric` + `heartbeat` |
| `GET` | `/api/observability/logs/stream` | SSE journaux masqués |

Les journaux et payloads sont masqués avant sérialisation ; aucun secret n'est émis.
