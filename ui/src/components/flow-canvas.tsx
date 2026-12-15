import {Fullscreen, Maximize2, Minimize, Minimize2} from "lucide-react"
import {type ReactNode, type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState} from "react"
import {type StudioLocale, t} from "../i18n/index.ts"

export type FlowTone = "orange" | "green" | "blue" | "violet" | "amber" | "rose" | "cyan" | "slate"

/** A single artifact layer: a method with its signature, visibility, decorators and flags. */
export interface FlowNodeLayerModel {
  id: string
  name: string
  signature?: string
  visibility?: string
  decorators?: string[]
  parameters?: string[]
  flags?: string[]
  line?: number
}

export interface FlowNodeModel {
  id: string
  label: string
  eyebrow: string
  subtitle?: string
  badge?: string
  tone: FlowTone
  status?: "ok" | "warn" | "bad" | "idle"
  ariaLabel: string
  title?: string
  icon?: ReactNode
  /** Artifact layers (methods) superposed on the node in isometric views. */
  layers?: FlowNodeLayerModel[]
  /** Fallback height weight when a node has no artifact layers. */
  weight?: number
}

export interface FlowColumnModel {
  id: string
  label?: string
  nodes: FlowNodeModel[]
}

export interface FlowEdgeModel {
  id: string
  source: string
  target: string
  kind?: string
  label?: string
}

export interface FlowRootModel {
  title: string
  subtitle?: string
  icon?: ReactNode
  tone?: FlowTone
  stats: Array<{label: string; value: string | number}>
}

export type FlowCanvasMode = "map" | "isometric"

interface FlowCanvasProps {
  locale: StudioLocale
  ariaLabel: string
  columns: FlowColumnModel[]
  edges: FlowEdgeModel[]
  root?: FlowRootModel
  selectedId: string | null
  onSelect: (id: string | null) => void
  detail?: ReactNode
  emptyLabel: string
  mode?: FlowCanvasMode
  isometricHeightHint?: string
  isometricLinesHint?: string
}

const HUB_W = 236
const CARD_W = 244
const CARD_H = 86
const CAPTION_H = 26
const SLOT_H = 132
const COL_GAP = 54
const START_X = 34
const START_Y = 30
const HUB_GAP = 76

const ISO_COS = Math.cos(Math.PI / 6)
const ISO_SIN = 0.5
const ISO_PLANE_THICKNESS = 10
const ISO_X_STEP = 196
const ISO_Y_STEP = 150
const ISO_PAD_X = 58
const ISO_PAD_Y = 50
const ISO_PLANE_GAP_X = 54
const ISO_PLANE_GAP_Y = 44
const ISO_MARGIN = 88
const ISO_FLOOR_Z = -24
const ISO_FOOT_X = 38
const ISO_FOOT_Y = 26
const ISO_TOWER_BASE = 58
const ISO_TOWER_STEP = 18
const ISO_TOWER_MAX_LEVELS = 9
const ISO_GRID_STEP = 118

interface NodePosition {
  x: number
  wrapperY: number
  y: number
  w: number
  h: number
  column: number
  row: number
}

interface IsoNodePosition {
  cx: number
  cy: number
  x: number
  y: number
  w: number
  h: number
  column: number
  row: number
}

interface IsoPlane {
  id: string
  label?: string
  index: number
  tone: FlowTone
  count: number
  topPoints: string
  sides: string[]
  labelX: number
  labelY: number
  memberIds: string[]
}

interface IsoPoint {
  x: number
  y: number
}

interface IsoTowerLayer {
  id: string
  fraction: number
  points: string
  edge: string
}

interface IsoTower {
  id: string
  node: FlowNodeModel
  baseCenter: IsoPoint
  base: IsoPoint[]
  top: IsoPoint[]
  height: number
  layers: IsoTowerLayer[]
  hit: {x: number; y: number; w: number; h: number}
}

interface IsoRootSpire {
  baseCenter: IsoPoint
  base: IsoPoint[]
  top: IsoPoint[]
  height: number
}

interface IsoGridLine {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  major: boolean
}

interface IsoLayout {
  width: number
  height: number
  positions: Map<string, IsoNodePosition>
  towers: IsoTower[]
  planes: IsoPlane[]
  gridLines: IsoGridLine[]
  root?: {cx: number; cy: number}
  rootSpire?: IsoRootSpire
}

function metaParts(value: string): Array<{key: string; label: string}> {
  const seen = new Map<string, number>()
  return value
    .split(" · ")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((label) => {
      const count = seen.get(label) ?? 0
      seen.set(label, count + 1)
      return {key: `${label}:${count}`, label}
    })
}

function assignNodeRows(
  columns: FlowColumnModel[],
  edges: FlowEdgeModel[],
): {rows: Map<string, number>; maxRow: number} {
  const nodeColumn = new Map<string, number>()
  const rows = new Map<string, number>()
  let maxRows = 1
  columns.forEach((column, columnIndex) => {
    maxRows = Math.max(maxRows, column.nodes.length)
    column.nodes.forEach((node, nodeIndex) => {
      nodeColumn.set(node.id, columnIndex)
      rows.set(node.id, nodeIndex)
    })
  })
  if (columns.length <= 1) return {rows, maxRow: maxRows - 1}

  const neighbors = new Map<string, Set<string>>()
  for (const edge of edges) {
    if (edge.source === edge.target) continue
    if (!nodeColumn.has(edge.source) || !nodeColumn.has(edge.target)) continue
    let sourceNeighbors = neighbors.get(edge.source)
    if (!sourceNeighbors) {
      sourceNeighbors = new Set()
      neighbors.set(edge.source, sourceNeighbors)
    }
    sourceNeighbors.add(edge.target)
    let targetNeighbors = neighbors.get(edge.target)
    if (!targetNeighbors) {
      targetNeighbors = new Set()
      neighbors.set(edge.target, targetNeighbors)
    }
    targetNeighbors.add(edge.source)
  }

  const maxRowIndex = maxRows - 1
  for (let sweep = 0; sweep < 8; sweep += 1) {
    const columnOrder =
      sweep % 2 === 0
        ? columns.map((_, columnIndex) => columnIndex)
        : columns.map((_, columnIndex) => columns.length - 1 - columnIndex)
    let changed = false
    for (const columnIndex of columnOrder) {
      const column = columns[columnIndex]
      if (!column || column.nodes.length <= 1) continue
      const candidates = column.nodes.map((node, index) => {
        let target = rows.get(node.id) ?? index
        const related = neighbors.get(node.id)
        if (related && related.size > 0) {
          let sum = 0
          let count = 0
          for (const relatedId of related) {
            if (nodeColumn.get(relatedId) === columnIndex) continue
            const relatedRow = rows.get(relatedId)
            if (relatedRow === undefined) continue
            sum += relatedRow
            count += 1
          }
          if (count > 0) target = sum / count
        }
        return {node, index, target}
      })
      candidates.sort((left, right) => left.target - right.target || left.index - right.index)
      const used = new Set<number>()
      for (const candidate of candidates) {
        const desired = Math.max(0, Math.min(maxRowIndex, Math.round(candidate.target)))
        let bestRow = desired
        if (used.has(bestRow)) {
          let bestDistance = Number.POSITIVE_INFINITY
          for (let row = 0; row <= maxRowIndex; row += 1) {
            if (used.has(row)) continue
            const distance = Math.abs(row - candidate.target)
            if (distance < bestDistance) {
              bestDistance = distance
              bestRow = row
            }
          }
        }
        used.add(bestRow)
        const current = rows.get(candidate.node.id)
        if (current !== bestRow) {
          rows.set(candidate.node.id, bestRow)
          changed = true
        }
      }
    }
    if (!changed && sweep >= 1) break
  }

  let maxRow = 0
  for (const row of rows.values()) maxRow = Math.max(maxRow, row)
  return {rows, maxRow}
}

function edgePath(source: NodePosition, target: NodePosition): string {
  if (target.x > source.x + 20) {
    const x1 = source.x + source.w
    const y1 = source.y + source.h / 2
    const x2 = target.x
    const y2 = target.y + target.h / 2
    const offset = Math.max(44, (x2 - x1) * 0.46)
    return `M ${x1} ${y1} C ${x1 + offset} ${y1}, ${x2 - offset} ${y2}, ${x2} ${y2}`
  }
  if (Math.abs(target.x - source.x) <= 20) {
    const forward = target.y >= source.y
    const x1 = source.x + source.w
    const y1 = forward ? source.y + source.h : source.y
    const x2 = target.x + target.w
    const y2 = forward ? target.y : target.y + target.h
    const bulge = 46 + Math.min(120, Math.abs(target.row - source.row) * 12)
    return `M ${x1} ${y1} C ${x1 + bulge} ${y1}, ${x2 + bulge} ${y2}, ${x2} ${y2}`
  }
  const x1 = source.x
  const y1 = source.y + source.h / 2
  const x2 = target.x + target.w
  const y2 = target.y + target.h / 2
  const bend = Math.min(x1, x2) - 56
  return `M ${x1} ${y1} C ${bend} ${y1}, ${bend} ${y2}, ${x2} ${y2}`
}

function projectIso(x: number, y: number, z: number): {x: number; y: number} {
  return {x: (x - y) * ISO_COS, y: (x + y) * ISO_SIN - z}
}

/** Convert a screen offset on the base plane back to world coordinates (z = 0). */
function isoWorldForScreen(screenX: number, screenY: number): IsoPoint {
  const xMinusY = screenX / ISO_COS
  const xPlusY = screenY / ISO_SIN
  return {x: (xPlusY + xMinusY) / 2, y: (xPlusY - xMinusY) / 2}
}

function isoEdgePath(source: {cx: number; cy: number}, target: {cx: number; cy: number}): string {
  const dx = target.cx - source.cx
  const dy = target.cy - source.cy
  const lift = Math.max(24, Math.abs(dy) * 0.28)
  return `M ${source.cx} ${source.cy} C ${source.cx + dx * 0.28} ${source.cy + dy * 0.28 - lift}, ${
    target.cx - dx * 0.28
  } ${target.cy - dy * 0.28 + lift * 0.35}, ${target.cx} ${target.cy}`
}

function isoPoints(points: IsoPoint[]): string {
  return points.map((point) => `${point.x},${point.y}`).join(" ")
}

function isoFace(a: IsoPoint, b: IsoPoint, c: IsoPoint, d: IsoPoint): string {
  return isoPoints([a, b, c, d])
}

function isoFaces(base: IsoPoint[], top: IsoPoint[]): {left: string; right: string} {
  const b1 = base[1]
  const b2 = base[2]
  const b3 = base[3]
  const t1 = top[1]
  const t2 = top[2]
  const t3 = top[3]
  if (!b1 || !b2 || !b3 || !t1 || !t2 || !t3) return {left: "", right: ""}
  return {
    left: isoFace(b3, b2, t2, t3),
    right: isoFace(b2, b1, t1, t2),
  }
}

function hashString(value: string): number {
  let hash = 2166136261
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

interface IsoWindowRow {
  x1: number
  y1: number
  x2: number
  y2: number
  dash: string
  opacity: number
}

const ISO_WINDOW_PATTERNS = ["2 7 5 9", "3 6 2 8 4 7", "4 8 3 10", "1.5 6 5 8 2 6", "3 5 2 9 6 8"]

function isoWindowRows(tower: IsoTower, face: "left" | "right"): IsoWindowRow[] {
  const from = face === "left" ? tower.base[3] : tower.base[2]
  const to = face === "left" ? tower.base[2] : tower.base[1]
  if (!from || !to) return []
  const rows: IsoWindowRow[] = []
  for (let offset = 13; offset < tower.height - 7; offset += 15) {
    const seed = hashString(`${tower.id}:${face}:${offset}`)
    rows.push({
      x1: from.x,
      y1: from.y - offset,
      x2: to.x,
      y2: to.y - offset,
      dash: ISO_WINDOW_PATTERNS[seed % ISO_WINDOW_PATTERNS.length] ?? "2 7 5 9",
      opacity: 0.32 + (seed % 48) / 100,
    })
  }
  return rows
}

function isoFitTransform(
  viewportWidth: number,
  viewportHeight: number,
  layoutWidth: number,
  layoutHeight: number,
): {zoom: number; pan: {x: number; y: number}} | null {
  if (viewportWidth <= 0 || viewportHeight <= 0 || layoutWidth <= 0 || layoutHeight <= 0) return null
  const padding = 48
  const scale = Math.min(
    1.15,
    Math.max(0.3, Math.min((viewportWidth - padding) / layoutWidth, (viewportHeight - padding) / layoutHeight)),
  )
  const zoom = Math.round(scale * 100) / 100
  return {
    zoom,
    pan: {
      x: Math.round((viewportWidth - layoutWidth * zoom) / 2),
      y: Math.round((viewportHeight - layoutHeight * zoom) / 2),
    },
  }
}

function isoTopInset(top: IsoPoint[], factor: number): string {
  if (top.length === 0) return ""
  const center = top.reduce(
    (accumulator, point) => ({x: accumulator.x + point.x / top.length, y: accumulator.y + point.y / top.length}),
    {x: 0, y: 0},
  )
  return top
    .map((point) => `${center.x + (point.x - center.x) * factor},${center.y + (point.y - center.y) * factor}`)
    .join(" ")
}

export function FlowCanvas({
  locale,
  ariaLabel,
  columns,
  edges,
  root,
  selectedId,
  onSelect,
  detail,
  emptyLabel,
  mode = "map",
  isometricHeightHint,
  isometricLinesHint,
}: FlowCanvasProps) {
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({x: 0, y: 0})
  const [dragging, setDragging] = useState(false)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [fullPage, setFullPage] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [fullscreenSupported, setFullscreenSupported] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const suppressClickRef = useRef(false)
  const visibilityKeyRef = useRef("")

  const nonEmptyColumns = useMemo(() => columns.filter((column) => column.nodes.length > 0), [columns])
  const rowAssignment = useMemo(() => assignNodeRows(nonEmptyColumns, edges), [nonEmptyColumns, edges])
  const orderedColumns = useMemo(
    () =>
      nonEmptyColumns.map((column) => ({
        ...column,
        nodes: [...column.nodes].sort(
          (left, right) => (rowAssignment.rows.get(left.id) ?? 0) - (rowAssignment.rows.get(right.id) ?? 0),
        ),
      })),
    [nonEmptyColumns, rowAssignment],
  )
  const layout = useMemo(() => {
    const leftBase = root ? START_X + HUB_W + HUB_GAP : START_X
    const positions = new Map<string, NodePosition>()
    const maxRows = rowAssignment.maxRow + 1
    nonEmptyColumns.forEach((column, columnIndex) => {
      column.nodes.forEach((node) => {
        const rowIndex = rowAssignment.rows.get(node.id) ?? 0
        const wrapperY = START_Y + rowIndex * SLOT_H
        positions.set(node.id, {
          x: leftBase + columnIndex * (CARD_W + COL_GAP),
          wrapperY,
          y: wrapperY + CAPTION_H,
          w: CARD_W,
          h: CARD_H,
          column: columnIndex,
          row: rowIndex,
        })
      })
    })
    const hubHeight = root ? 176 + root.stats.length * 32 : 0
    const height = Math.max(root ? hubHeight + 80 : 300, START_Y + maxRows * SLOT_H + 34)
    const visibleHeight = Math.min(height, 540)
    const hubY = root ? Math.max(START_Y + 6, Math.round((visibleHeight - hubHeight) / 2)) : 0
    const width = Math.max(
      720,
      nonEmptyColumns.length > 0
        ? leftBase + nonEmptyColumns.length * CARD_W + (nonEmptyColumns.length - 1) * COL_GAP + 34
        : leftBase + 320,
    )
    return {width, height, leftBase, positions, hub: {x: START_X, y: hubY, w: HUB_W, h: hubHeight}}
  }, [nonEmptyColumns, root, rowAssignment])

  const isoLayout = useMemo<IsoLayout>(() => {
    if (orderedColumns.length === 0 && !root) {
      return {width: 720, height: 420, positions: new Map(), towers: [], planes: [], gridLines: []}
    }

    const maxNodes = Math.max(1, ...orderedColumns.map((column) => column.nodes.length))
    const gridCols = maxNodes <= 1 ? 1 : maxNodes <= 4 ? 2 : maxNodes <= 9 ? 3 : 4
    const maxRows = Math.ceil(maxNodes / gridCols)
    const halfW = ((gridCols - 1) * ISO_X_STEP) / 2 + ISO_PAD_X
    const halfD = ((maxRows - 1) * ISO_Y_STEP) / 2 + ISO_PAD_Y
    const layerCount = orderedColumns.length + (root ? 1 : 0)

    // All architectural layers share the same z level and flow in order from
    // start to end, laid out like reading rows on the isometric base plane.
    const planeSpan = halfW + halfD
    const planeWidth = 2 * planeSpan * ISO_COS
    const planeHeight = planeSpan
    const spacingX = planeWidth + ISO_PLANE_GAP_X
    const spacingY = planeHeight + ISO_PLANE_GAP_Y
    let gridLayerCols = 1
    let bestFootprint = Number.POSITIVE_INFINITY
    for (let candidateCols = 1; candidateCols <= layerCount; candidateCols += 1) {
      const candidateRows = Math.ceil(layerCount / candidateCols)
      const width = (candidateCols - 1) * spacingX + planeWidth
      const height = (candidateRows - 1) * spacingY + planeHeight
      const footprint = Math.max(width, height) + Math.min(width, height) * 0.12
      if (footprint < bestFootprint - 0.001) {
        bestFootprint = footprint
        gridLayerCols = candidateCols
      }
    }
    const gridLayerRows = Math.ceil(layerCount / gridLayerCols)
    const layerCenter = (slotIndex: number): IsoPoint => {
      const gridColumn = slotIndex % gridLayerCols
      const gridRow = Math.floor(slotIndex / gridLayerCols)
      const itemsInRow = gridRow === gridLayerRows - 1 ? layerCount - gridRow * gridLayerCols : gridLayerCols
      const screenX = (gridColumn - (itemsInRow - 1) / 2) * spacingX
      const screenY = (gridRow - (gridLayerRows - 1) / 2) * spacingY
      return isoWorldForScreen(screenX, screenY)
    }
    let worldMinX = Number.POSITIVE_INFINITY
    let worldMaxX = Number.NEGATIVE_INFINITY
    let worldMinY = Number.POSITIVE_INFINITY
    let worldMaxY = Number.NEGATIVE_INFINITY
    const includePlaneBounds = (center: IsoPoint) => {
      worldMinX = Math.min(worldMinX, center.x - halfW)
      worldMaxX = Math.max(worldMaxX, center.x + halfW)
      worldMinY = Math.min(worldMinY, center.y - halfD)
      worldMaxY = Math.max(worldMaxY, center.y + halfD)
    }

    interface RawPlane {
      id: string
      label?: string
      index: number
      tone: FlowTone
      count: number
      memberIds: string[]
      top: IsoPoint[]
      bottom: IsoPoint[]
    }
    interface RawTower {
      id: string
      node: FlowNodeModel
      baseCenter: IsoPoint
      base: IsoPoint[]
      top: IsoPoint[]
      height: number
      layers: IsoTowerLayer[]
      hit: {x: number; y: number; w: number; h: number}
      column: number
      row: number
    }

    const rawPlanes: RawPlane[] = []
    const rawTowers: RawTower[] = []
    let rawRoot: IsoPoint | undefined
    let rawRootSpire: IsoRootSpire | undefined
    const columnStart = root ? 1 : 0

    const planeCorners = [
      [-halfW, -halfD],
      [halfW, -halfD],
      [halfW, halfD],
      [-halfW, halfD],
    ] as const

    if (root) {
      const center = layerCenter(0)
      const top = planeCorners.map(([x, y]) => projectIso(center.x + x, center.y + y, 0))
      const bottom = planeCorners.map(([x, y]) => projectIso(center.x + x, center.y + y, -ISO_PLANE_THICKNESS))
      rawPlanes.push({
        id: "flow-root",
        label: root.title,
        index: 0,
        tone: root.tone ?? "green",
        count: 0,
        memberIds: [],
        top,
        bottom,
      })
      includePlaneBounds(center)
      rawRoot = projectIso(center.x, center.y, 0)
      const spireHeight = ISO_TOWER_BASE + ISO_TOWER_STEP * 3
      const spireBase = [
        [-34, -24],
        [34, -24],
        [34, 24],
        [-34, 24],
      ] as const
      const base = spireBase.map(([x, y]) => projectIso(center.x + x, center.y + y, 0))
      const spireTop = base.map((point) => ({x: point.x, y: point.y - spireHeight}))
      rawRootSpire = {baseCenter: rawRoot, base, top: spireTop, height: spireHeight}
    }

    orderedColumns.forEach((column, columnIndex) => {
      const layerIndex = columnStart + columnIndex
      const center = layerCenter(layerIndex)
      const top = planeCorners.map(([x, y]) => projectIso(center.x + x, center.y + y, 0))
      const bottom = planeCorners.map(([x, y]) => projectIso(center.x + x, center.y + y, -ISO_PLANE_THICKNESS))
      includePlaneBounds(center)
      const memberIds = column.nodes.map((node) => node.id)
      rawPlanes.push({
        id: column.id,
        label: column.label,
        index: layerIndex,
        tone: column.nodes[0]?.tone ?? "slate",
        count: column.nodes.length,
        memberIds,
        top,
        bottom,
      })
      const columnRows = Math.max(1, Math.ceil(column.nodes.length / gridCols))
      column.nodes.forEach((node, nodeIndex) => {
        const gridColumn = nodeIndex % gridCols
        const gridRow = Math.floor(nodeIndex / gridCols)
        const wx = (gridColumn - (gridCols - 1) / 2) * ISO_X_STEP
        const wy = (gridRow - (columnRows - 1) / 2) * ISO_Y_STEP
        const worldX = center.x + wx
        const worldY = center.y + wy
        const baseCenter = projectIso(worldX, worldY, 0)
        const layerModels = node.layers ?? []
        const levelCount =
          layerModels.length > 0 ? layerModels.length : Math.max(1, Math.min(node.weight ?? 1, ISO_TOWER_MAX_LEVELS))
        const towerHeight = ISO_TOWER_BASE + (Math.min(levelCount, ISO_TOWER_MAX_LEVELS) - 1) * ISO_TOWER_STEP
        const base = [
          projectIso(worldX - ISO_FOOT_X, worldY - ISO_FOOT_Y, 0),
          projectIso(worldX + ISO_FOOT_X, worldY - ISO_FOOT_Y, 0),
          projectIso(worldX + ISO_FOOT_X, worldY + ISO_FOOT_Y, 0),
          projectIso(worldX - ISO_FOOT_X, worldY + ISO_FOOT_Y, 0),
        ]
        const towerTop = base.map((point) => ({x: point.x, y: point.y - towerHeight}))
        const plates: IsoTowerLayer[] = layerModels.slice(0, 12).map((layer, layerIndexModel) => {
          const fraction = (layerIndexModel + 1) / (Math.min(layerModels.length, 12) + 1)
          const plateZ = towerHeight * fraction
          const plateA = projectIso(worldX - ISO_FOOT_X * 1.16, worldY - ISO_FOOT_Y * 1.16, plateZ)
          const plateB = projectIso(worldX + ISO_FOOT_X * 1.16, worldY - ISO_FOOT_Y * 1.16, plateZ)
          const plateC = projectIso(worldX + ISO_FOOT_X * 1.16, worldY + ISO_FOOT_Y * 1.16, plateZ)
          const plateD = projectIso(worldX - ISO_FOOT_X * 1.16, worldY + ISO_FOOT_Y * 1.16, plateZ)
          return {
            id: layer.id,
            fraction,
            points: isoPoints([plateA, plateB, plateC, plateD]),
            edge: isoPoints([plateD, plateC, plateB]),
          }
        })
        const allPoints = [...base, ...towerTop]
        const minX = Math.min(...allPoints.map((point) => point.x)) - 8
        const maxX = Math.max(...allPoints.map((point) => point.x)) + 8
        const minY = Math.min(...allPoints.map((point) => point.y)) - 6
        const maxY = Math.max(...allPoints.map((point) => point.y)) + 6
        rawTowers.push({
          id: node.id,
          node,
          baseCenter,
          base,
          top: towerTop,
          height: towerHeight,
          layers: plates,
          hit: {x: minX, y: minY, w: maxX - minX, h: maxY - minY},
          column: columnIndex,
          row: gridRow,
        })
      })
    })

    const floorZ = ISO_FLOOR_Z
    const gridPad = ISO_GRID_STEP * 5
    const gridMinX = Math.floor((worldMinX - gridPad) / ISO_GRID_STEP) * ISO_GRID_STEP
    const gridMaxX = Math.ceil((worldMaxX + gridPad) / ISO_GRID_STEP) * ISO_GRID_STEP
    const gridMinY = Math.floor((worldMinY - gridPad) / ISO_GRID_STEP) * ISO_GRID_STEP
    const gridMaxY = Math.ceil((worldMaxY + gridPad) / ISO_GRID_STEP) * ISO_GRID_STEP
    const rawGrid: IsoGridLine[] = []
    for (let gx = gridMinX; gx <= gridMaxX + 0.001; gx += ISO_GRID_STEP) {
      const index = Math.round(gx / ISO_GRID_STEP)
      const start = projectIso(gx, gridMinY, floorZ)
      const end = projectIso(gx, gridMaxY, floorZ)
      rawGrid.push({id: `gx-${index}`, x1: start.x, y1: start.y, x2: end.x, y2: end.y, major: index % 4 === 0})
    }
    for (let gy = gridMinY; gy <= gridMaxY + 0.001; gy += ISO_GRID_STEP) {
      const index = Math.round(gy / ISO_GRID_STEP)
      const start = projectIso(gridMinX, gy, floorZ)
      const end = projectIso(gridMaxX, gy, floorZ)
      rawGrid.push({id: `gy-${index}`, x1: start.x, y1: start.y, x2: end.x, y2: end.y, major: index % 4 === 0})
    }

    const xs: number[] = []
    const ys: number[] = []
    for (const plane of rawPlanes) {
      for (const point of [...plane.top, ...plane.bottom]) {
        xs.push(point.x)
        ys.push(point.y)
      }
    }
    for (const tower of rawTowers) {
      for (const point of [...tower.base, ...tower.top]) {
        xs.push(point.x)
        ys.push(point.y)
      }
    }
    if (rawRoot) {
      xs.push(rawRoot.x - 110, rawRoot.x + 110)
      ys.push(rawRoot.y - 120, rawRoot.y + 80)
    }
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const offsetX = ISO_MARGIN - minX
    const offsetY = ISO_MARGIN - minY
    const shiftPoint = (point: IsoPoint): IsoPoint => ({x: point.x + offsetX, y: point.y + offsetY})

    const positions = new Map<string, IsoNodePosition>()
    for (const tower of rawTowers) {
      positions.set(tower.id, {
        cx: tower.baseCenter.x + offsetX,
        cy: tower.baseCenter.y + offsetY,
        x: tower.hit.x + offsetX,
        y: tower.hit.y + offsetY,
        w: tower.hit.w,
        h: tower.hit.h,
        column: tower.column,
        row: tower.row,
      })
    }

    const towers: IsoTower[] = rawTowers.map((tower) => ({
      id: tower.id,
      node: tower.node,
      baseCenter: shiftPoint(tower.baseCenter),
      base: tower.base.map(shiftPoint),
      top: tower.top.map(shiftPoint),
      height: tower.height,
      layers: tower.layers,
      hit: {
        x: tower.hit.x + offsetX,
        y: tower.hit.y + offsetY,
        w: tower.hit.w,
        h: tower.hit.h,
      },
    }))

    const gridLines: IsoGridLine[] = rawGrid.map((line) => ({
      id: line.id,
      x1: line.x1 + offsetX,
      y1: line.y1 + offsetY,
      x2: line.x2 + offsetX,
      y2: line.y2 + offsetY,
      major: line.major,
    }))

    const planes: IsoPlane[] = rawPlanes.map((plane, planeIndex) => {
      const topShifted = plane.top.map(shiftPoint)
      const bottomShifted = plane.bottom.map(shiftPoint)
      const sides = topShifted.map((point, index) => {
        const nextTop = topShifted[(index + 1) % topShifted.length]
        const nextBottom = bottomShifted[(index + 1) % bottomShifted.length]
        const currentBottom = bottomShifted[index]
        if (!nextTop || !nextBottom || !currentBottom) return ""
        return `${point.x},${point.y} ${nextTop.x},${nextTop.y} ${nextBottom.x},${nextBottom.y} ${currentBottom.x},${currentBottom.y}`
      })
      const labelPoint = topShifted[3] ?? topShifted[0] ?? {x: 0, y: 0}
      return {
        id: plane.id,
        label: plane.label,
        index: planeIndex,
        tone: plane.tone,
        count: plane.count,
        topPoints: isoPoints(topShifted),
        sides,
        labelX: labelPoint.x,
        labelY: labelPoint.y,
        memberIds: plane.memberIds,
      }
    })

    const rootSpire: IsoRootSpire | undefined = rawRootSpire
      ? {
          baseCenter: shiftPoint(rawRootSpire.baseCenter),
          base: rawRootSpire.base.map(shiftPoint),
          top: rawRootSpire.top.map(shiftPoint),
          height: rawRootSpire.height,
        }
      : undefined

    return {
      width: maxX - minX + ISO_MARGIN * 2,
      height: maxY - minY + ISO_MARGIN * 2,
      positions,
      towers,
      planes,
      gridLines,
      root: rawRoot ? {cx: rawRoot.x + offsetX, cy: rawRoot.y + offsetY} : undefined,
      rootSpire,
    }
  }, [orderedColumns, root])

  const activePositions = mode === "isometric" ? isoLayout.positions : layout.positions
  const activeWidth = mode === "isometric" ? isoLayout.width : layout.width
  const activeHeight = mode === "isometric" ? isoLayout.height : layout.height

  const isoScene = useMemo(() => {
    const items: Array<
      {key: string; kind: "tower"; tower: IsoTower} | {key: string; kind: "root"; spire: IsoRootSpire}
    > = isoLayout.towers.map((tower) => ({key: `tower:${tower.id}`, kind: "tower" as const, tower}))
    if (isoLayout.rootSpire) {
      items.push({key: "root-spire", kind: "root" as const, spire: isoLayout.rootSpire})
    }
    return items.sort((left, right) => {
      const leftY = left.kind === "tower" ? left.tower.baseCenter.y : left.spire.baseCenter.y
      const rightY = right.kind === "tower" ? right.tower.baseCenter.y : right.spire.baseCenter.y
      return leftY - rightY
    })
  }, [isoLayout])

  const activeTower = useMemo(() => {
    const activeId = selectedId ?? hoveredId
    if (!activeId) return null
    return isoLayout.towers.find((tower) => tower.id === activeId) ?? null
  }, [hoveredId, isoLayout.towers, selectedId])

  useEffect(() => {
    const element = shellRef.current
    const doc = element?.ownerDocument
    if (!element || !doc) return
    setFullscreenSupported(typeof element.requestFullscreen === "function" && doc.fullscreenEnabled !== false)
    const syncFullscreen = () => setFullscreen(doc.fullscreenElement === element)
    syncFullscreen()
    doc.addEventListener("fullscreenchange", syncFullscreen)
    return () => doc.removeEventListener("fullscreenchange", syncFullscreen)
  }, [])

  useEffect(() => {
    if (!fullPage) return
    const doc = shellRef.current?.ownerDocument ?? document
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || doc.fullscreenElement) return
      setFullPage(false)
    }
    doc.addEventListener("keydown", onKeyDown)
    const previousOverflow = doc.body.style.overflow
    doc.body.style.overflow = "hidden"
    return () => {
      doc.removeEventListener("keydown", onKeyDown)
      doc.body.style.overflow = previousOverflow
    }
  }, [fullPage])

  async function toggleFullscreen() {
    const element = shellRef.current
    if (!element) return
    const doc = element.ownerDocument
    try {
      if (doc.fullscreenElement === element) {
        if (typeof doc.exitFullscreen === "function") await doc.exitFullscreen()
      } else if (typeof element.requestFullscreen === "function") {
        await element.requestFullscreen()
      }
    } catch {
      setFullscreen(doc.fullscreenElement === element)
    }
  }

  useEffect(() => {
    const key = `${selectedId ?? ""}|${mode}|${detail ? "detail" : "plain"}`
    if (visibilityKeyRef.current === key) return
    visibilityKeyRef.current = key
    if (!selectedId) return
    const viewport = viewportRef.current
    const position = activePositions.get(selectedId)
    if (!viewport || !position || viewport.clientWidth <= 0 || viewport.clientHeight <= 0) return
    const padding = 24
    const mapPosition = position as Partial<NodePosition>
    const topOffset = mode === "isometric" ? position.y : (mapPosition.wrapperY ?? position.y)
    const nodeHeight = (mode === "isometric" ? position.h : position.h + CAPTION_H) * zoom
    const left = pan.x + position.x * zoom
    const top = pan.y + topOffset * zoom
    const nodeWidth = position.w * zoom
    let nextX = pan.x
    let nextY = pan.y
    if (left < padding) nextX += padding - left
    else if (left + nodeWidth > viewport.clientWidth - padding) {
      nextX -= left + nodeWidth - (viewport.clientWidth - padding)
    }
    if (top < padding) nextY += padding - top
    else if (top + nodeHeight > viewport.clientHeight - padding) {
      nextY -= top + nodeHeight - (viewport.clientHeight - padding)
    }
    if (nextX !== pan.x || nextY !== pan.y) setPan({x: nextX, y: nextY})
  }, [activePositions, detail, mode, pan, selectedId, zoom])

  const visibleEdgeIds = useMemo(() => {
    const ids = new Set<string>()
    for (const edge of edges) {
      if (activePositions.has(edge.source) && activePositions.has(edge.target)) ids.add(edge.id)
    }
    return ids
  }, [activePositions, edges])

  const selectedNeighbors = useMemo(() => {
    if (!selectedId) return null
    const ids = new Set<string>([selectedId])
    for (const edge of edges) {
      if (!visibleEdgeIds.has(edge.id)) continue
      if (edge.source === selectedId) ids.add(edge.target)
      if (edge.target === selectedId) ids.add(edge.source)
    }
    return ids
  }, [edges, selectedId, visibleEdgeIds])

  const activePlaneIds = useMemo(() => {
    if (!selectedId) return null
    const ids = new Set<string>()
    for (const plane of isoLayout.planes) {
      if (plane.memberIds.some((id) => selectedNeighbors?.has(id))) ids.add(plane.id)
    }
    return ids
  }, [isoLayout.planes, selectedId, selectedNeighbors])

  function fitIsometricView() {
    const viewport = viewportRef.current
    if (!viewport) return false
    const fit = isoFitTransform(viewport.clientWidth, viewport.clientHeight, isoLayout.width, isoLayout.height)
    if (!fit) return false
    setZoom(fit.zoom)
    setPan(fit.pan)
    return true
  }

  useEffect(() => {
    if (mode !== "isometric") return
    const viewport = viewportRef.current
    if (!viewport) return
    const fit = isoFitTransform(viewport.clientWidth, viewport.clientHeight, isoLayout.width, isoLayout.height)
    if (fit) {
      setZoom(fit.zoom)
      setPan(fit.pan)
    }
    if (typeof ResizeObserver === "undefined") return
    let lastWidth = viewport.clientWidth
    let lastHeight = viewport.clientHeight
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      const width = rect?.width ?? viewport.clientWidth
      const height = rect?.height ?? viewport.clientHeight
      if (width === lastWidth && height === lastHeight) return
      lastWidth = width
      lastHeight = height
      const next = isoFitTransform(width, height, isoLayout.width, isoLayout.height)
      if (!next) return
      setZoom(next.zoom)
      setPan(next.pan)
    })
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [mode, isoLayout.width, isoLayout.height])

  function adjustZoom(delta: number) {
    const next = Math.min(1.5, Math.max(0.3, Math.round((zoom + delta) * 100) / 100))
    if (next === zoom) return
    const viewport = viewportRef.current
    if (viewport && viewport.clientWidth > 0 && viewport.clientHeight > 0) {
      const centerX = viewport.clientWidth / 2
      const centerY = viewport.clientHeight / 2
      const ratio = next / zoom
      setPan({
        x: centerX - (centerX - pan.x) * ratio,
        y: centerY - (centerY - pan.y) * ratio,
      })
    }
    setZoom(next)
  }

  function resetView() {
    if (mode === "isometric" && fitIsometricView()) return
    setZoom(1)
    setPan({x: 0, y: 0})
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    suppressClickRef.current = false
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const state = dragRef.current
    if (!state) return
    const dx = event.clientX - state.startX
    const dy = event.clientY - state.startY
    if (!state.moved && Math.hypot(dx, dy) < 4) return
    if (!state.moved) {
      state.moved = true
      setDragging(true)
      // Capture only once a drag actually starts: capturing on pointerdown retargets
      // pointerup to the viewport, so the browser dispatches click there instead of
      // on the node button and node selection/details never fire.
      try {
        event.currentTarget.setPointerCapture?.(state.pointerId)
      } catch {
        // Pointer capture is unavailable in some embedded/test environments.
      }
    }
    setPan({x: state.originX + dx, y: state.originY + dy})
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    const state = dragRef.current
    if (!state) return
    if (state.moved) suppressClickRef.current = true
    dragRef.current = null
    setDragging(false)
    try {
      if (event.currentTarget.hasPointerCapture?.(state.pointerId)) {
        event.currentTarget.releasePointerCapture?.(state.pointerId)
      }
    } catch {
      // Ignore release failures when capture never succeeded.
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 96 : 40
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      setPan((current) => ({...current, x: current.x + step}))
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      setPan((current) => ({...current, x: current.x - step}))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setPan((current) => ({...current, y: current.y + step}))
    } else if (event.key === "ArrowDown") {
      event.preventDefault()
      setPan((current) => ({...current, y: current.y - step}))
    } else if (event.key === "0") {
      event.preventDefault()
      resetView()
    }
  }

  const firstColumnNodes = nonEmptyColumns[0]?.nodes ?? []
  const rootX = layout.hub.x + layout.hub.w
  const rootY = layout.hub.y + layout.hub.h / 2
  const hasContent = nonEmptyColumns.length > 0
  const isoRootPoint = isoLayout.root
  const isoHeightHint = isometricHeightHint ?? t(locale, "graph.legendHeight")
  const isoLinesHint = isometricLinesHint ?? t(locale, "graph.legendLines")
  const calloutWidth = 286
  const viewportWidth = viewportRef.current?.clientWidth || isoLayout.width
  const viewportHeight = viewportRef.current?.clientHeight || isoLayout.height
  let calloutLeft = 12
  let calloutTop = 58
  if (activeTower) {
    const towerLeft = pan.x + activeTower.hit.x * zoom
    const towerTop = pan.y + activeTower.hit.y * zoom
    const towerRight = towerLeft + activeTower.hit.w * zoom
    let candidate = towerRight + 14
    if (candidate + calloutWidth > viewportWidth - 12) candidate = towerLeft - calloutWidth - 14
    calloutLeft = Math.min(Math.max(12, candidate), Math.max(12, viewportWidth - calloutWidth - 12))
    calloutTop = Math.min(Math.max(root ? 58 : 12, towerTop + 4), Math.max(58, viewportHeight - 250))
  }

  return (
    <div
      ref={shellRef}
      className={`flow-shell mode-${mode} ${detail ? "has-detail" : ""} ${fullPage ? "is-fullpage" : ""} ${
        fullscreen ? "is-fullscreen" : ""
      }`}
    >
      <div className="flow-stage">
        <section
          ref={viewportRef}
          className={`flow-viewport ${dragging ? "is-dragging" : ""}`}
          role="application"
          aria-label={ariaLabel}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the graph viewport is an interactive pan surface.
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          onClickCapture={(event) => {
            if (!suppressClickRef.current) return
            suppressClickRef.current = false
            event.stopPropagation()
            event.preventDefault()
          }}
          onKeyDown={handleKeyDown}
        >
          <div
            className="flow-zoom-frame"
            style={{
              width: activeWidth,
              height: activeHeight,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            }}
          >
            <div
              className="flow-canvas-inner"
              style={{
                width: activeWidth,
                height: activeHeight,
              }}
            >
              {mode === "isometric" ? (
                <>
                  <svg
                    aria-hidden="true"
                    className="flow-edges iso-svg"
                    width={isoLayout.width}
                    height={isoLayout.height}
                    viewBox={`0 0 ${isoLayout.width} ${isoLayout.height}`}
                  >
                    <g className="iso-grid">
                      {isoLayout.gridLines.map((line) => (
                        <line
                          key={line.id}
                          x1={line.x1}
                          y1={line.y1}
                          x2={line.x2}
                          y2={line.y2}
                          className={`iso-grid-line ${line.major ? "is-major" : ""}`}
                        />
                      ))}
                    </g>
                    {[...isoLayout.planes].reverse().map((plane) => {
                      const active = Boolean(activePlaneIds?.has(plane.id))
                      const dimmed = Boolean(activePlaneIds) && !active && plane.id !== "flow-root"
                      return (
                        <g
                          key={plane.id}
                          className={`iso-plane tone-${plane.tone} ${active ? "is-active" : ""} ${
                            dimmed ? "is-dimmed" : ""
                          }`}
                        >
                          {plane.sides.map((points) =>
                            points ? (
                              <polygon key={`${plane.id}-side-${points}`} points={points} className="iso-plane-side" />
                            ) : null,
                          )}
                          <polygon points={plane.topPoints} className="iso-plane-top" />
                        </g>
                      )
                    })}
                    {root && isoRootPoint
                      ? firstColumnNodes.map((node) => {
                          const target = isoLayout.positions.get(node.id)
                          if (!target) return null
                          const dimmed = Boolean(selectedNeighbors) && !selectedNeighbors?.has(node.id)
                          const active = selectedId === node.id
                          const path = isoEdgePath(isoRootPoint, {cx: target.cx, cy: target.cy})
                          return (
                            <g key={`iso-root-${node.id}`}>
                              <path
                                d={path}
                                className={`flow-edge flow-edge-root iso-edge ${active ? "is-active" : ""} ${
                                  dimmed ? "is-dimmed" : ""
                                }`}
                              />
                              <path
                                d={path}
                                pathLength={100}
                                className={`flow-edge-flow iso-edge ${active ? "is-active" : ""} ${
                                  dimmed ? "is-dimmed" : ""
                                }`}
                                style={{
                                  animationDelay: `-${((hashString(`iso-root:${node.id}`) % 12) * 0.11).toFixed(2)}s`,
                                }}
                              />
                            </g>
                          )
                        })
                      : null}
                    {edges.map((edge) => {
                      if (!visibleEdgeIds.has(edge.id)) return null
                      const source = isoLayout.positions.get(edge.source)
                      const target = isoLayout.positions.get(edge.target)
                      if (!source || !target) return null
                      const active = selectedId === edge.source || selectedId === edge.target
                      const dimmed = Boolean(selectedId) && !active
                      const path = isoEdgePath({cx: source.cx, cy: source.cy}, {cx: target.cx, cy: target.cy})
                      return (
                        <g key={edge.id}>
                          <path
                            d={path}
                            className={`flow-edge iso-edge edge-${edge.kind ?? "default"} ${
                              active ? "is-active" : ""
                            } ${dimmed ? "is-dimmed" : ""}`}
                          >
                            <title>{`${edge.source} → ${edge.target}${edge.label ? ` (${edge.label})` : ""}`}</title>
                          </path>
                          <path
                            d={path}
                            pathLength={100}
                            className={`flow-edge-flow iso-edge ${active ? "is-active" : ""} ${
                              dimmed ? "is-dimmed" : ""
                            }`}
                            style={{animationDelay: `-${((hashString(edge.id) % 12) * 0.11).toFixed(2)}s`}}
                          />
                        </g>
                      )
                    })}
                    {isoScene.map((item) => {
                      if (item.kind === "root") {
                        const spire = item.spire
                        const spireFaces = isoFaces(spire.base, spire.top)
                        return (
                          <g key={item.key} className={`iso-tower iso-root-spire tone-${root?.tone ?? "violet"}`}>
                            <polygon points={spireFaces.left} className="iso-tower-face iso-tower-face-left" />
                            <polygon points={spireFaces.right} className="iso-tower-face iso-tower-face-right" />
                            <polygon points={isoPoints(spire.top)} className="iso-tower-roof" />
                            <polygon points={isoTopInset(spire.top, 0.5)} className="iso-tower-roof-glow" />
                          </g>
                        )
                      }
                      const tower = item.tower
                      const node = tower.node
                      const towerFaces = isoFaces(tower.base, tower.top)
                      const active = selectedId === tower.id
                      const hovered = hoveredId === tower.id
                      const dimmed = Boolean(selectedNeighbors) && !selectedNeighbors?.has(tower.id)
                      const leftWindows = isoWindowRows(tower, "left")
                      const rightWindows = isoWindowRows(tower, "right")
                      return (
                        <g
                          key={item.key}
                          className={`iso-tower tone-${node.tone} status-${node.status ?? "ok"} ${
                            active ? "is-selected" : ""
                          } ${hovered ? "is-hovered" : ""} ${dimmed ? "is-dimmed" : ""}`}
                        >
                          <polygon points={towerFaces.left} className="iso-tower-face iso-tower-face-left" />
                          <polygon points={towerFaces.right} className="iso-tower-face iso-tower-face-right" />
                          {leftWindows.map((row) => (
                            <line
                              key={`lw-${tower.id}-${row.y1}`}
                              x1={row.x1}
                              y1={row.y1}
                              x2={row.x2}
                              y2={row.y2}
                              strokeDasharray={row.dash}
                              strokeOpacity={row.opacity}
                              className="iso-tower-window"
                            />
                          ))}
                          {rightWindows.map((row) => (
                            <line
                              key={`rw-${tower.id}-${row.y1}`}
                              x1={row.x1}
                              y1={row.y1}
                              x2={row.x2}
                              y2={row.y2}
                              strokeDasharray={row.dash}
                              strokeOpacity={row.opacity}
                              className="iso-tower-window"
                            />
                          ))}
                          {tower.layers.map((layer) => (
                            <g key={`${tower.id}-layer-${layer.id}`} className="iso-artifact-layer-group">
                              <polygon points={layer.points} className="iso-artifact-layer" />
                              <polyline points={layer.edge} className="iso-artifact-layer-edge" />
                            </g>
                          ))}
                          <polygon points={isoPoints(tower.top)} className="iso-tower-roof" />
                          <polygon points={isoTopInset(tower.top, 0.5)} className="iso-tower-roof-glow" />
                          {(node.layers?.length ?? 0) > 0 ? (
                            <circle
                              cx={tower.baseCenter.x}
                              cy={tower.baseCenter.y - tower.height - 12}
                              r={4.5}
                              className="iso-tower-beacon"
                            />
                          ) : null}
                        </g>
                      )
                    })}
                  </svg>

                  {isoLayout.planes.map((plane) => (
                    <div
                      key={`label-${plane.id}`}
                      className={`iso-plane-label tone-${plane.tone} ${activePlaneIds?.has(plane.id) ? "is-active" : ""}`}
                      style={{left: plane.labelX, top: plane.labelY}}
                    >
                      <span className="flow-node-caption-dot" aria-hidden="true" />
                      <span>{plane.label ?? plane.id}</span>
                      {plane.count > 0 ? <span className="iso-plane-count">{plane.count}</span> : null}
                    </div>
                  ))}

                  {!hasContent ? (
                    <div className="flow-empty" style={{left: ISO_MARGIN, top: ISO_MARGIN + 24}}>
                      {emptyLabel}
                    </div>
                  ) : null}

                  {nonEmptyColumns.map((column) =>
                    column.nodes.map((node) => {
                      const position = isoLayout.positions.get(node.id)
                      if (!position) return null
                      const active = selectedId === node.id
                      const dimmed = Boolean(selectedNeighbors) && !selectedNeighbors?.has(node.id)
                      return (
                        <button
                          key={node.id}
                          type="button"
                          className={`flow-node iso-node tone-${node.tone} status-${node.status ?? "ok"} ${
                            active ? "is-selected" : ""
                          } ${dimmed ? "is-dimmed" : ""}`}
                          style={{
                            left: position.x,
                            top: position.y,
                            width: position.w,
                            height: position.h,
                            zIndex: 5 + Math.round(position.cy / 10),
                          }}
                          aria-label={node.ariaLabel}
                          aria-pressed={active}
                          title={node.title ?? `${node.label} — ${node.eyebrow}`}
                          onMouseEnter={() => setHoveredId(node.id)}
                          onMouseLeave={() => setHoveredId((current) => (current === node.id ? null : current))}
                          onFocus={() => setHoveredId(node.id)}
                          onBlur={() => setHoveredId((current) => (current === node.id ? null : current))}
                          onClick={() => onSelect(active ? null : node.id)}
                        >
                          <span className="iso-node-tag">
                            <span className={`iso-node-status status-${node.status ?? "ok"}`} aria-hidden="true" />
                            {node.label}
                          </span>
                        </button>
                      )
                    }),
                  )}
                </>
              ) : (
                <>
                  <svg
                    aria-hidden="true"
                    className="flow-edges"
                    width={layout.width}
                    height={layout.height}
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                  >
                    {root
                      ? firstColumnNodes.map((node) => {
                          const target = layout.positions.get(node.id)
                          if (!target) return null
                          const x2 = target.x
                          const y2 = target.y + target.h / 2
                          const offset = Math.max(46, (x2 - rootX) * 0.5)
                          const path = `M ${rootX} ${rootY} C ${rootX + offset} ${rootY}, ${x2 - offset} ${y2}, ${x2} ${y2}`
                          const dimmed = Boolean(selectedNeighbors) && !selectedNeighbors?.has(node.id)
                          const active = selectedId === node.id
                          return (
                            <g key={`root-${node.id}`}>
                              <path
                                d={path}
                                className={`flow-edge flow-edge-root ${active ? "is-active" : ""} ${
                                  dimmed ? "is-dimmed" : ""
                                }`}
                              />
                              <path
                                d={path}
                                pathLength={100}
                                className={`flow-edge-flow ${active ? "is-active" : ""} ${dimmed ? "is-dimmed" : ""}`}
                                style={{
                                  animationDelay: `-${((hashString(`root:${node.id}`) % 12) * 0.11).toFixed(2)}s`,
                                }}
                              />
                            </g>
                          )
                        })
                      : null}
                    {edges.map((edge) => {
                      if (!visibleEdgeIds.has(edge.id)) return null
                      const source = layout.positions.get(edge.source)
                      const target = layout.positions.get(edge.target)
                      if (!source || !target) return null
                      const active = selectedId === edge.source || selectedId === edge.target
                      const dimmed = Boolean(selectedId) && !active
                      const path = edgePath(source, target)
                      return (
                        <g key={edge.id}>
                          <path
                            d={path}
                            className={`flow-edge edge-${edge.kind ?? "default"} ${active ? "is-active" : ""} ${
                              dimmed ? "is-dimmed" : ""
                            }`}
                          >
                            <title>{`${edge.source} → ${edge.target}${edge.label ? ` (${edge.label})` : ""}`}</title>
                          </path>
                          <path
                            d={path}
                            pathLength={100}
                            className={`flow-edge-flow ${active ? "is-active" : ""} ${dimmed ? "is-dimmed" : ""}`}
                            style={{animationDelay: `-${((hashString(edge.id) % 12) * 0.11).toFixed(2)}s`}}
                          />
                        </g>
                      )
                    })}
                  </svg>

                  {root ? (
                    <div
                      className={`flow-hub tone-${root.tone ?? "green"}`}
                      style={{left: layout.hub.x, top: layout.hub.y, width: layout.hub.w}}
                    >
                      <div className="flow-hub-orb" aria-hidden="true">
                        {root.icon}
                      </div>
                      <div className="flow-hub-card" style={{minHeight: layout.hub.h - 58}}>
                        <h3 className="flow-hub-title">{root.title}</h3>
                        {root.subtitle ? <p className="flow-hub-subtitle">{root.subtitle}</p> : null}
                        <dl className="flow-hub-stats">
                          {root.stats.map((stat) => (
                            <div key={stat.label} className="flow-hub-stat">
                              <dt>{stat.label}</dt>
                              <dd>{stat.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </div>
                  ) : null}

                  {!hasContent ? (
                    <div className="flow-empty" style={{left: root ? layout.leftBase : START_X, top: START_Y + 24}}>
                      {emptyLabel}
                    </div>
                  ) : null}

                  {nonEmptyColumns.map((column) =>
                    column.nodes.map((node) => {
                      const position = layout.positions.get(node.id)
                      if (!position) return null
                      const active = selectedId === node.id
                      const dimmed = Boolean(selectedNeighbors) && !selectedNeighbors?.has(node.id)
                      const status = node.status ?? "ok"
                      const meta = node.subtitle ? metaParts(node.subtitle) : []
                      return (
                        <button
                          key={node.id}
                          type="button"
                          className={`flow-node tone-${node.tone} status-${status} ${active ? "is-selected" : ""} ${
                            dimmed ? "is-dimmed" : ""
                          }`}
                          style={{left: position.x, top: position.wrapperY, width: CARD_W}}
                          aria-label={node.ariaLabel}
                          aria-pressed={active}
                          title={node.title ?? `${node.label} — ${node.eyebrow}`}
                          onClick={() => onSelect(active ? null : node.id)}
                        >
                          <span className="flow-node-caption">
                            <span className="flow-node-caption-dot" aria-hidden="true" />
                            <span className="flow-node-caption-label">{node.eyebrow}</span>
                            <span className="flow-node-caption-icon" aria-hidden="true">
                              ↗
                            </span>
                          </span>
                          <span className="flow-node-card">
                            {status === "bad" ? <span className="flow-node-card-ring" aria-hidden="true" /> : null}
                            <span className="flow-node-card-head">
                              <span className="flow-node-icon" aria-hidden="true">
                                {node.icon ?? node.label.slice(0, 1).toUpperCase()}
                              </span>
                              <span className="flow-node-label">{node.label}</span>
                              <span
                                className={`flow-node-status status-${status}`}
                                data-status={status}
                                aria-hidden="true"
                              />
                            </span>
                            {meta.length > 0 || node.badge ? (
                              <span className="flow-node-meta">
                                {meta.flatMap((part, index) =>
                                  index === 0
                                    ? [
                                        <span key={part.key} className="flow-node-meta-part">
                                          {part.label}
                                        </span>,
                                      ]
                                    : [
                                        <span key={`sep-${part.key}`} className="flow-node-meta-sep" aria-hidden="true">
                                          ·
                                        </span>,
                                        <span key={part.key} className="flow-node-meta-part">
                                          {part.label}
                                        </span>,
                                      ],
                                )}
                                {node.badge ? <span className="flow-node-badge">{node.badge}</span> : null}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      )
                    }),
                  )}
                </>
              )}
            </div>
          </div>
          {mode === "isometric" ? (
            <div className="iso-overlay">
              {root ? (
                <div className={`iso-hud tone-${root.tone ?? "violet"}`} title={root.subtitle}>
                  <span className="iso-hud-beacon" aria-hidden="true" />
                  <span className="iso-hud-title">{root.title}</span>
                  {root.stats.slice(0, 2).map((stat) => (
                    <span key={stat.label} className="iso-hud-metric">
                      {stat.value} {stat.label.toLowerCase()}
                    </span>
                  ))}
                </div>
              ) : null}
              {activeTower ? (
                <div
                  className={`iso-callout tone-${activeTower.node.tone} status-${activeTower.node.status ?? "ok"}`}
                  style={{left: calloutLeft, top: calloutTop, width: calloutWidth}}
                >
                  <div className="iso-callout-head">
                    <span className="iso-callout-signal" aria-hidden="true" />
                    <div className="iso-callout-copy">
                      <span className="iso-callout-eyebrow">{activeTower.node.eyebrow}</span>
                      <span className="iso-callout-title">{activeTower.node.label}</span>
                      {activeTower.node.subtitle ? (
                        <span className="iso-callout-subtitle">{activeTower.node.subtitle}</span>
                      ) : null}
                    </div>
                  </div>
                  {activeTower.node.layers?.length ? (
                    <div className="iso-callout-layers">
                      <div className="iso-callout-layers-head">
                        <span>{t(locale, "graph.artifactLayers")}</span>
                        <span className="iso-callout-layers-count">{activeTower.node.layers.length}</span>
                      </div>
                      <ul className="iso-artifact-list">
                        {activeTower.node.layers.slice(0, 3).map((layer) => (
                          <li key={layer.id} className="iso-artifact-item">
                            <div className="iso-artifact-item-head">
                              {layer.visibility ? (
                                <span className={`iso-visibility vis-${layer.visibility}`}>{layer.visibility}</span>
                              ) : null}
                              {layer.flags?.map((flag) => (
                                <span key={flag} className="iso-method-flag">
                                  {flag}
                                </span>
                              ))}
                              {layer.decorators?.map((decorator) => (
                                <span key={decorator} className="iso-decorator">
                                  @{decorator}
                                </span>
                              ))}
                            </div>
                            <code className="iso-artifact-signature">{layer.signature ?? layer.name}</code>
                          </li>
                        ))}
                      </ul>
                      {activeTower.node.layers.length > 3 ? (
                        <span className="iso-callout-more">
                          +{activeTower.node.layers.length - 3} {t(locale, "graph.artifactLayers")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="iso-legend">
                <span className="iso-legend-row">
                  <span className="iso-legend-swatch swatch-tower" aria-hidden="true" />
                  {isoHeightHint}
                </span>
                <span className="iso-legend-row">
                  <span className="iso-legend-swatch swatch-line" aria-hidden="true" />
                  {isoLinesHint}
                </span>
              </div>
            </div>
          ) : null}
        </section>

        <div className="flow-controls">
          <fieldset className="flow-zoom" aria-label={t(locale, "graph.zoomReset")}>
            <button
              type="button"
              className="flow-zoom-btn"
              aria-label={t(locale, "graph.zoomIn")}
              onClick={() => adjustZoom(0.1)}
            >
              +
            </button>
            <button
              type="button"
              className="flow-zoom-btn flow-zoom-reset"
              aria-label={t(locale, "graph.zoomReset")}
              onClick={resetView}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              className="flow-zoom-btn"
              aria-label={t(locale, "graph.zoomOut")}
              onClick={() => adjustZoom(-0.1)}
            >
              −
            </button>
          </fieldset>
          <fieldset className="flow-view-actions" aria-label={t(locale, "graph.display")}>
            <button
              type="button"
              className={`flow-zoom-btn flow-action-btn ${fullPage ? "is-active" : ""}`}
              aria-label={t(locale, fullPage ? "graph.exitFullPage" : "graph.fullPage")}
              aria-pressed={fullPage}
              title={t(locale, fullPage ? "graph.exitFullPage" : "graph.fullPage")}
              onClick={() => setFullPage((value) => !value)}
            >
              {fullPage ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
            {fullscreenSupported ? (
              <button
                type="button"
                className={`flow-zoom-btn flow-action-btn ${fullscreen ? "is-active" : ""}`}
                aria-label={t(locale, fullscreen ? "graph.exitFullscreen" : "graph.fullscreen")}
                aria-pressed={fullscreen}
                title={t(locale, fullscreen ? "graph.exitFullscreen" : "graph.fullscreen")}
                onClick={() => void toggleFullscreen()}
              >
                {fullscreen ? <Minimize className="size-4" /> : <Fullscreen className="size-4" />}
              </button>
            ) : null}
          </fieldset>
        </div>
      </div>

      {detail ? <aside className="flow-detail">{detail}</aside> : null}
    </div>
  )
}
