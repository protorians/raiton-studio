import type {MetricsWindow} from "../types.ts"

export interface MetricsAdapter {
  scrape(): Promise<MetricsWindow> | MetricsWindow
  history(minutes: number): Promise<MetricsWindow[]> | MetricsWindow[]
}

export interface StorageAdapter {
  stats(): Promise<import("../types.ts").FileStorageStats> | import("../types.ts").FileStorageStats
}
