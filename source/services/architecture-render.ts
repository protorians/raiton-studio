import type {ArchitectureGraph} from "./architecture.ts"

export interface RenderArchitectureOptions {
  title?: string
  locale?: string
  output?: string
  nonce?: string
}

function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029")
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
}

/**
 * Deterministic, self-contained interactive architecture page.
 *
 * The output mirrors Archify's delivery model (one offline HTML file with
 * node focus, reachability, search, legend, details and SVG export) while
 * being produced entirely from the collected artifact graph, without any AI
 * or external network request.
 */
export function renderArchitectureHtml(graph: ArchitectureGraph, options: RenderArchitectureOptions = {}): string {
  const title = (options.title ?? graph.title ?? "Architecture map").trim().slice(0, 160) || "Architecture map"
  const locale = options.locale && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(options.locale) ? options.locale : "en"
  const nonceAttr = options.nonce ? ` nonce="${escapeHtml(options.nonce)}"` : ""
  const data = safeJsonForScript({
    graph,
    title,
    locale,
    generatedBy: "@raiton/studio",
  })
  const summaryRows = graph.nodes
    .slice(0, 200)
    .map(
      (node) =>
        `<li><strong>${escapeHtml(node.label)}</strong> <span>${escapeHtml(node.kind)}</span> <code>${escapeHtml(node.layer)}</code></li>`,
    )
    .join("")
  const warningItems = graph.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")
  const fileBase = slug(title) || "architecture-map"

  return `<!doctype html>
<html lang="${escapeHtml(locale)}" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)} — Architecture map</title>
<style>
:root {
  --bg: #f8fafc;
  --panel: #ffffff;
  --panel-2: #f1f5f9;
  --line: #cbd5e1;
  --muted: #64748b;
  --text: #0f172a;
  --accent: #0d9488;
  --accent-2: #0f766e;
  --shadow: 0 1px 2px rgba(15, 23, 42, .06), 0 8px 24px rgba(15, 23, 42, .06);
  --edge: #94a3b8;
  --edge-strong: #0f766e;
  --node-bg: #ffffff;
  --node-border: #cbd5e1;
  --danger: #e11d48;
  --warn: #d97706;
}
[data-theme="dark"] {
  --bg: #0b1120;
  --panel: #111827;
  --panel-2: #0f172a;
  --line: #334155;
  --muted: #94a3b8;
  --text: #e2e8f0;
  --accent: #2dd4bf;
  --accent-2: #14b8a6;
  --shadow: 0 1px 2px rgba(0, 0, 0, .35), 0 12px 32px rgba(0, 0, 0, .3);
  --edge: #475569;
  --edge-strong: #2dd4bf;
  --node-bg: #111827;
  --node-border: #334155;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
}
header.top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 18px;
  padding: 14px 18px;
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  position: sticky;
  top: 0;
  z-index: 20;
  box-shadow: var(--shadow);
}
header.top h1 { font-size: 16px; margin: 0; letter-spacing: -.01em; }
header.top .subtitle { font-size: 12px; color: var(--muted); margin: 2px 0 0; }
.brand { min-width: 220px; flex: 1 1 260px; }
.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.toolbar label { font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
input[type="search"], select {
  background: var(--panel-2);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 13px;
  min-height: 34px;
}
input[type="search"] { width: 190px; }
button {
  font: inherit;
  font-size: 12px;
  color: var(--text);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 7px 10px;
  cursor: pointer;
  min-height: 34px;
  transition: background .15s, border-color .15s, color .15s;
}
button:hover { border-color: var(--accent); color: var(--accent-2); }
button:focus-visible, input:focus-visible, select:focus-visible, .node:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
button.primary { background: var(--accent); border-color: var(--accent); color: #06201d; font-weight: 600; }
[data-theme="dark"] button.primary { color: #042f2e; }
button.active { border-color: var(--accent); color: var(--accent-2); box-shadow: inset 0 0 0 1px var(--accent); }
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 0;
  min-height: calc(100vh - 70px);
}
.stage-wrap {
  overflow: auto;
  padding: 18px;
  background:
    radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--line) 55%, transparent) 1px, transparent 0) 0 0 / 22px 22px,
    var(--bg);
}
.stage-wrap svg { display: block; width: 100%; height: auto; max-width: none; }
aside.details {
  border-left: 1px solid var(--line);
  background: var(--panel);
  padding: 18px;
  overflow: auto;
  max-height: calc(100vh - 70px);
  position: sticky;
  top: 70px;
}
aside h2 { font-size: 15px; margin: 0 0 4px; overflow-wrap: anywhere; }
aside h3 { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 18px 0 8px; }
.badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  color: var(--muted);
  margin: 0 4px 4px 0;
}
.badge.kind { color: var(--accent-2); border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
.meta { font-size: 12px; color: var(--muted); margin: 8px 0; overflow-wrap: anywhere; }
.meta code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; }
.stats-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 12px; }
.stat { background: var(--panel-2); border: 1px solid var(--line); border-radius: 10px; padding: 10px; }
.stat .value { font-size: 20px; font-weight: 650; letter-spacing: -.02em; }
.stat .label { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; }
.actions { display: flex; gap: 6px; flex-wrap: wrap; margin: 10px 0; }
ul.edge-list, ul.plain { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
ul.edge-list li button { width: 100%; text-align: left; display: flex; flex-direction: column; gap: 2px; }
ul.edge-list .edge-kind { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
pre.metadata {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 10px;
  overflow: auto;
  max-height: 220px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.legend { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 18px 0; font-size: 11px; color: var(--muted); }
.legend .key { display: inline-flex; align-items: center; gap: 5px; }
.legend .swatch { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.warning { color: var(--warn); }
svg text { user-select: none; }
.layer-bg { fill: color-mix(in srgb, var(--panel) 55%, transparent); stroke: var(--line); stroke-width: 1; stroke-dasharray: 4 4; }
.layer-title { fill: var(--muted); font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; }
.layer-count { fill: var(--muted); font-size: 10px; }
.edge { fill: none; stroke: var(--edge); stroke-width: 1.4; opacity: .78; pointer-events: stroke; }
.edge-injects { stroke-dasharray: 5 4; }
.edge-route { stroke: var(--accent-2); stroke-width: 1.9; }
.edge-binds, .edge-hooks { stroke: #7c3aed; stroke-dasharray: 3 3; }
.edge-listens, .edge-queues, .edge-schedules { stroke: #d97706; }
.edge-handles { stroke: #2563eb; }
.edge-requires { stroke: #be185d; }
.edge-label { fill: var(--muted); font-size: 9px; opacity: .85; paint-order: stroke; stroke: var(--bg); stroke-width: 3; }
.node { cursor: pointer; }
.node rect.card { fill: var(--node-bg); stroke: var(--node-border); stroke-width: 1.2; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .08)); }
.node:hover rect.card { stroke: var(--accent); }
.node.selected rect.card { stroke: var(--accent); stroke-width: 2.4; }
.node.dimmed { opacity: .18; }
.node.reached rect.card { stroke: var(--accent); stroke-width: 1.8; }
.node .accent { fill: var(--accent); }
.node.kind-controller .accent, .node.kind-route .accent, .node.kind-socket .accent, .node.kind-mcp .accent { fill: #0ea5e9; }
.node.kind-service .accent, .node.kind-plugin .accent, .node.kind-module .accent, .node.kind-kit .accent, .node.kind-agent .accent, .node.kind-resource .accent, .node.kind-middleware .accent, .node.kind-hook .accent, .node.kind-handler .accent { fill: #10b981; }
.node.kind-event .accent, .node.kind-subscriber .accent, .node.kind-queue .accent, .node.kind-processor .accent, .node.kind-scheduler .accent, .node.kind-command .accent, .node.kind-query .accent { fill: #f59e0b; }
.node.kind-repository .accent, .node.kind-adapter .accent { fill: #8b5cf6; }
.node.kind-entity .accent { fill: #f97316; }
.node.kind-bridge .accent { fill: #ec4899; }
.node.kind-guard .accent { fill: #ef4444; }
.node.kind-external .accent { fill: #64748b; }
.node .kind-label { fill: var(--muted); font-size: 9px; text-transform: uppercase; letter-spacing: .07em; }
.node .node-label { fill: var(--text); font-size: 12px; font-weight: 600; }
.node .node-origin { fill: var(--muted); font-size: 9px; }
.edge.incident { stroke: var(--edge-strong); opacity: 1; stroke-width: 2; }
.edge.dimmed { opacity: .08; }
.edge-label.dimmed { opacity: .05; }
.empty { fill: var(--muted); font-size: 14px; }
noscript { display: block; padding: 18px; }
footer.foot { padding: 8px 18px; color: var(--muted); font-size: 11px; border-top: 1px solid var(--line); }
@media (max-width: 980px) {
  .layout { grid-template-columns: 1fr; }
  aside.details { position: static; max-height: none; border-left: 0; border-top: 1px solid var(--line); }
}
@media print {
  header.top, aside.details, .legend, footer.foot { display: none !important; }
  .layout { display: block; }
  .stage-wrap { overflow: visible; padding: 0; background: #fff; }
  .stage-wrap svg { width: 100% !important; height: auto !important; }
  body { background: #fff; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
</style>
</head>
<body>
<header class="top">
  <div class="brand">
    <h1>${escapeHtml(title)}</h1>
    <p class="subtitle">Deterministic map from artifacts, bindings and injection · ${escapeHtml(graph.source)} · ${escapeHtml(graph.generatedAt)}</p>
  </div>
  <div class="toolbar" role="toolbar" aria-label="Diagram controls">
    <label>Search <input id="search" type="search" placeholder="Node, kind, file, metadata…" autocomplete="off"></label>
    <label><input id="show-connected" type="checkbox" autocomplete="off"> Show connected</label>
    <label>Layer <select id="layer-filter" aria-label="Filter by layer"></select></label>
    <button type="button" id="zoom-out" aria-label="Zoom out">−</button>
    <button type="button" id="zoom-reset" aria-label="Reset zoom">100%</button>
    <button type="button" id="zoom-in" aria-label="Zoom in">+</button>
    <button type="button" id="theme-toggle" aria-label="Toggle color theme">Theme</button>
    <button type="button" id="export-svg" aria-label="Export SVG">Export SVG</button>
    <button type="button" id="print-page" aria-label="Print">Print</button>
  </div>
</header>
<div class="legend" id="legend" aria-label="Legend"></div>
<div class="layout">
  <main class="stage-wrap" id="stage-wrap">
    <svg id="diagram" role="img" aria-label="${escapeHtml(title)} architecture diagram" xmlns="http://www.w3.org/2000/svg"></svg>
    <noscript>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(graph.stats.nodes)} node(s), ${escapeHtml(graph.stats.edges)} edge(s). Interactive controls require JavaScript.</p>
      ${warningItems ? `<ul>${warningItems}</ul>` : ""}
      <ul>${summaryRows}</ul>
    </noscript>
  </main>
  <aside class="details" id="details" aria-live="polite"></aside>
</div>
<footer class="foot">Generated deterministically by @raiton/studio without AI agents. File: ${escapeHtml(fileBase)}</footer>
<script id="architecture-data" type="application/json"${nonceAttr}>${data}</script>
<script${nonceAttr}>
(function () {
  "use strict";
  var payload = JSON.parse(document.getElementById("architecture-data").textContent || "{}");
  var graph = payload.graph || {nodes: [], edges: [], warnings: [], stats: {}};
  var SVG_NS = "http://www.w3.org/2000/svg";
  var LAYERS = ["entry", "application", "domain", "messaging", "infrastructure", "module", "binding", "external"];
  var LAYER_LABELS = {
    entry: "Entry points",
    application: "Application",
    domain: "Domain",
    messaging: "Messaging & schedules",
    infrastructure: "Infrastructure",
    module: "Modules & kits",
    binding: "Bindings",
    external: "External"
  };
  var ARTIFACT_ORDER = [
    "route", "controller", "socket", "mcp", "middleware", "guard", "hook", "handler",
    "service", "plugin", "agent", "resource", "entity", "command", "query", "event",
    "subscriber", "queue", "processor", "scheduler", "repository", "adapter", "module",
    "kit", "bridge", "external"
  ];
  var ARTIFACT_LABELS = {
    route: "Routes",
    controller: "Controllers",
    socket: "Sockets",
    mcp: "MCP",
    middleware: "Middleware",
    guard: "Guards",
    hook: "Hooks",
    handler: "Handlers",
    service: "Services",
    plugin: "Plugins",
    agent: "Agents",
    resource: "Resources",
    entity: "Entities",
    command: "Commands",
    query: "Queries",
    event: "Events",
    subscriber: "Subscribers",
    queue: "Queues",
    processor: "Processors",
    scheduler: "Schedulers",
    repository: "Repositories",
    adapter: "Adapters",
    module: "Modules",
    kit: "Kits",
    bridge: "Bridges",
    external: "External"
  };
  var LEGEND = [
    { id: "controller", label: "Controllers / entry", color: "#0ea5e9" },
    { id: "service", label: "Services / plugins / modules", color: "#10b981" },
    { id: "event", label: "Events / queues / messages", color: "#f59e0b" },
    { id: "repository", label: "Repositories / adapters", color: "#8b5cf6" },
    { id: "bridge", label: "Bindings", color: "#ec4899" },
    { id: "guard", label: "Guards", color: "#ef4444" }
  ];
  var nodeById = new Map(graph.nodes.map(function (node) { return [node.id, node]; }));
  var state = {
    layer: "all",
    search: "",
    showConnected: false,
    selected: null,
    reach: null,
    zoom: 1
  };
  var currentSvg = null;
  var nodeElements = new Map();
  var edgeElements = [];

  function el(tag, options, text) {
    var element = document.createElement(tag);
    options = options || {};
    if (options.className) element.className = options.className;
    if (options.attrs) {
      Object.keys(options.attrs).forEach(function (key) {
        if (options.attrs[key] !== undefined && options.attrs[key] !== null) element.setAttribute(key, String(options.attrs[key]));
      });
    }
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }
  function svgEl(tag, attrs, text) {
    var element = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (attrs[key] !== undefined && attrs[key] !== null) element.setAttribute(key, String(attrs[key]));
      });
    }
    if (text !== undefined && text !== null) element.textContent = String(text);
    return element;
  }
  function truncate(value, max) {
    value = String(value || "");
    return value.length > max ? value.slice(0, max - 1) + "…" : value;
  }
  function matchesSearch(node) {
    var query = (state.search || "").trim();
    if (!query) return true;
    var haystack = [
      node.id || "",
      node.name || "",
      node.label || "",
      node.kind || "",
      node.layer || "",
      node.file || "",
      node.package || "",
      node.origin || "",
      JSON.stringify(node.metadata || {})
    ].join("\\n");
    return haystack.indexOf(query) !== -1;
  }
  function filteredNodes() {
    return graph.nodes.filter(function (node) {
      return state.layer === "all" || node.layer === state.layer;
    });
  }
  function searchMatches() {
    var query = (state.search || "").trim();
    if (!query) return null;
    var visible = filteredNodes();
    var matches = new Set();
    visible.forEach(function (node) {
      if (matchesSearch(node)) matches.add(node.id);
    });
    if (!state.showConnected || matches.size === 0) return matches;
    var allowed = new Set(visible.map(function (node) { return node.id; }));
    var adjacency = new Map();
    graph.edges.forEach(function (edge) {
      if (!allowed.has(edge.source) || !allowed.has(edge.target)) return;
      if (!adjacency.has(edge.source)) adjacency.set(edge.source, []);
      if (!adjacency.has(edge.target)) adjacency.set(edge.target, []);
      adjacency.get(edge.source).push(edge.target);
      adjacency.get(edge.target).push(edge.source);
    });
    var queue = Array.from(matches);
    for (var index = 0; index < queue.length; index += 1) {
      var current = queue[index];
      (adjacency.get(current) || []).forEach(function (related) {
        if (matches.has(related)) return;
        matches.add(related);
        queue.push(related);
      });
    }
    return matches;
  }
  function layout(nodes) {
    var groups = new Map();
    var kinds = ARTIFACT_ORDER.slice();
    nodes.forEach(function (node) {
      if (kinds.indexOf(node.kind) === -1) kinds.push(node.kind);
      if (!groups.has(node.kind)) groups.set(node.kind, []);
      groups.get(node.kind).push(node);
    });
    var activeKinds = kinds.filter(function (kind) { return (groups.get(kind) || []).length > 0; });
    var nodeW = 236;
    var nodeH = 64;
    var gapY = 20;
    var startX = 42;
    var startY = 122;
    var colGap = 304;
    var maxRows = 1;
    activeKinds.forEach(function (kind) {
      maxRows = Math.max(maxRows, groups.get(kind).length);
    });
    var width = Math.max(980, startX + activeKinds.length * colGap + 30);
    var height = Math.max(440, startY + maxRows * (nodeH + gapY) + 70);
    var positions = new Map();
    activeKinds.forEach(function (kind, kindIndex) {
      var column = groups.get(kind) || [];
      column.forEach(function (node, rowIndex) {
        positions.set(node.id, {
          x: startX + kindIndex * colGap,
          y: startY + rowIndex * (nodeH + gapY),
          w: nodeW,
          h: nodeH,
          kind: kind
        });
      });
    });
    return { width: width, height: height, kinds: activeKinds, groups: groups, positions: positions };
  }
  function renderLegend() {
    var legend = document.getElementById("legend");
    legend.textContent = "";
    LEGEND.forEach(function (entry) {
      var key = el("span", { className: "key" });
      var swatch = el("span", { className: "swatch" });
      swatch.style.background = entry.color;
      key.appendChild(swatch);
      key.appendChild(document.createTextNode(entry.label));
      legend.appendChild(key);
    });
    var warningKey = el("span", { className: "key warning" }, "Warnings: " + (graph.warnings || []).length);
    legend.appendChild(warningKey);
  }
  function buildLayerFilter() {
    var select = document.getElementById("layer-filter");
    select.textContent = "";
    select.appendChild(el("option", { attrs: { value: "all" } }, "All layers"));
    LAYERS.forEach(function (layer) {
      var count = (graph.stats.byLayer || {})[layer] || 0;
      if (!count) return;
      select.appendChild(el("option", { attrs: { value: layer } }, LAYER_LABELS[layer] + " (" + count + ")"));
    });
    select.addEventListener("change", function () {
      state.layer = select.value;
      renderCanvas();
      updateHighlight();
      renderDetails();
    });
  }
  function renderCanvas() {
    var svg = document.getElementById("diagram");
    svg.textContent = "";
    nodeElements.clear();
    edgeElements = [];
    var nodes = filteredNodes();
    var nodeIds = new Set(nodes.map(function (node) { return node.id; }));
    var edges = graph.edges.filter(function (edge) {
      return nodeIds.has(edge.source) && nodeIds.has(edge.target);
    });
    var model = layout(nodes);
    svg.setAttribute("viewBox", "0 0 " + model.width + " " + model.height);
    svg.setAttribute("width", String(model.width));
    svg.setAttribute("height", String(model.height));
    svg.style.width = model.width * state.zoom + "px";
    svg.style.height = model.height * state.zoom + "px";

    var defs = svgEl("defs");
    var marker = svgEl("marker", {
      id: "arrow",
      viewBox: "0 0 10 10",
      refX: "9",
      refY: "5",
      markerWidth: "7",
      markerHeight: "7",
      orient: "auto-start-reverse"
    });
    marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "currentColor" }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    model.kinds.forEach(function (kind, kindIndex) {
      var column = model.groups.get(kind) || [];
      var x = 42 + kindIndex * 304;
      var top = 50;
      var bottom = model.height - 28;
      svg.appendChild(svgEl("rect", {
        x: x - 16,
        y: top,
        width: 268,
        height: Math.max(120, bottom - top),
        rx: 14,
        class: "layer-bg"
      }));
      svg.appendChild(svgEl("text", { x: x - 2, y: top + 24, class: "layer-title" }, ARTIFACT_LABELS[kind] || kind));
      svg.appendChild(svgEl("text", {
        x: x - 2,
        y: top + 40,
        class: "layer-count"
      }, column.length + " node(s)"));
    });

    if (nodes.length === 0) {
      svg.appendChild(svgEl("text", { x: 80, y: 140, class: "empty" }, "No artifact matches the current filter."));
      currentSvg = svg;
      return;
    }

    var edgeLayer = svgEl("g", { class: "edges" });
    edges.forEach(function (edge) {
      var source = model.positions.get(edge.source);
      var target = model.positions.get(edge.target);
      if (!source || !target) return;
      var pathData;
      var labelX;
      var labelY;
      if (target.x > source.x + 10) {
        var x1 = source.x + source.w;
        var y1 = source.y + source.h / 2;
        var x2 = target.x;
        var y2 = target.y + target.h / 2;
        var midX = (x1 + x2) / 2;
        pathData = "M " + x1 + " " + y1 + " C " + midX + " " + y1 + ", " + midX + " " + y2 + ", " + x2 + " " + y2;
        labelX = midX;
        labelY = (y1 + y2) / 2 - 5;
      } else {
        var x1v = source.x + source.w / 2;
        var y1v = target.y >= source.y ? source.y + source.h : source.y;
        var x2v = target.x + target.w / 2;
        var y2v = target.y >= source.y ? target.y : target.y + target.h;
        var bend = target.y >= source.y ? 54 : -54;
        pathData = "M " + x1v + " " + y1v + " C " + x1v + " " + (y1v + bend) + ", " + x2v + " " + (y2v - bend) + ", " + x2v + " " + y2v;
        labelX = (x1v + x2v) / 2 + 6;
        labelY = (y1v + y2v) / 2;
      }
      var sourceLabel = (nodeById.get(edge.source) || {}).label || edge.source;
      var targetLabel = (nodeById.get(edge.target) || {}).label || edge.target;
      var edgeGroup = svgEl("g", { "data-edge": edge.id });
      var path = svgEl("path", {
        d: pathData,
        class: "edge edge-" + edge.kind,
        "marker-end": "url(#arrow)"
      });
      path.style.color = "var(--edge)";
      path.appendChild(svgEl("title", null, sourceLabel + " → " + targetLabel + (edge.label ? " (" + edge.label + ")" : "") + " [" + edge.kind + "]"));
      path.addEventListener("click", function (event) {
        event.stopPropagation();
        selectNode(edge.source);
      });
      edgeGroup.appendChild(path);
      var labelText = edge.label ? truncate(edge.label, 24) : "";
      if (labelText) {
        var text = svgEl("text", { x: labelX, y: labelY, class: "edge-label", "text-anchor": "middle" }, labelText);
        edgeGroup.appendChild(text);
        edgeElements.push({ edge: edge, path: path, label: text });
      } else {
        edgeElements.push({ edge: edge, path: path, label: null });
      }
      edgeLayer.appendChild(edgeGroup);
    });
    svg.appendChild(edgeLayer);

    var nodeLayer = svgEl("g", { class: "nodes" });
    nodes.forEach(function (node) {
      var position = model.positions.get(node.id);
      if (!position) return;
      var group = svgEl("g", {
        class: "node kind-" + node.kind,
        transform: "translate(" + position.x + "," + position.y + ")",
        tabindex: "0",
        role: "button",
        "aria-label": node.label + ", " + node.kind + ", " + (LAYER_LABELS[node.layer] || node.layer),
        "data-id": node.id
      });
      group.appendChild(svgEl("title", null, node.label + " · " + node.kind + " · " + node.layer));
      group.appendChild(svgEl("rect", { class: "card", x: 0, y: 0, width: position.w, height: position.h, rx: 11 }));
      group.appendChild(svgEl("rect", { class: "accent", x: 0, y: 10, width: 4, height: position.h - 20, rx: 2 }));
      group.appendChild(svgEl("text", { class: "kind-label", x: 16, y: 20 }, truncate(node.kind, 26)));
      group.appendChild(svgEl("text", { class: "node-label", x: 16, y: 40 }, truncate(node.label, 30)));
      var originText = node.origin || (node.file ? "source" : "manifest");
      if (node.file) originText += " · " + truncate(node.file.split("/").pop() || node.file, 22);
      group.appendChild(svgEl("text", { class: "node-origin", x: 16, y: 54 }, truncate(originText, 36)));
      group.addEventListener("click", function () { selectNode(node.id); });
      group.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectNode(node.id);
        }
      });
      nodeElements.set(node.id, group);
      nodeLayer.appendChild(group);
    });
    svg.appendChild(nodeLayer);
    currentSvg = svg;
    updateHighlight();
  }
  function computeReach(startId, direction) {
    var reached = new Set([startId]);
    var queue = [startId];
    while (queue.length > 0) {
      var current = queue.shift();
      graph.edges.forEach(function (edge) {
        var next = null;
        if (direction === "downstream" && edge.source === current) next = edge.target;
        if (direction === "upstream" && edge.target === current) next = edge.source;
        if (next && !reached.has(next) && nodeElements.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      });
    }
    return reached;
  }
  function updateHighlight() {
    var reachSet = null;
    if (state.selected && state.reach) reachSet = computeReach(state.selected, state.reach);
    var matches = searchMatches();
    nodeElements.forEach(function (element, id) {
      element.classList.toggle("selected", state.selected === id);
      element.classList.toggle("reached", Boolean(reachSet && reachSet.has(id) && id !== state.selected));
      var dimmed = false;
      if (matches && !matches.has(id)) dimmed = true;
      if (reachSet && !reachSet.has(id)) dimmed = true;
      element.classList.toggle("dimmed", dimmed);
    });
    edgeElements.forEach(function (entry) {
      var incident = state.selected && (entry.edge.source === state.selected || entry.edge.target === state.selected);
      var dimmed = false;
      if (reachSet && !(reachSet.has(entry.edge.source) && reachSet.has(entry.edge.target))) dimmed = true;
      if (matches && (!matches.has(entry.edge.source) || !matches.has(entry.edge.target))) dimmed = true;
      entry.path.classList.toggle("incident", Boolean(incident));
      entry.path.classList.toggle("dimmed", dimmed);
      if (entry.label) entry.label.classList.toggle("dimmed", dimmed);
    });
  }
  function selectNode(id) {
    if (!nodeById.has(id)) return;
    state.selected = id;
    state.reach = null;
    updateHighlight();
    renderDetails();
  }
  function edgeList(title, items, direction) {
    var section = document.createDocumentFragment();
    section.appendChild(el("h3", null, title));
    if (items.length === 0) {
      section.appendChild(el("p", { className: "meta" }, "None"));
      return section;
    }
    var list = el("ul", { className: "edge-list" });
    items.slice(0, 40).forEach(function (edge) {
      var otherId = direction === "outgoing" ? edge.target : edge.source;
      var other = nodeById.get(otherId);
      var button = el("button", { attrs: { type: "button" } });
      button.appendChild(el("span", { className: "edge-kind" }, edge.kind + (edge.label ? " · " + edge.label : "")));
      button.appendChild(document.createTextNode(other ? other.label : otherId));
      button.addEventListener("click", function () { selectNode(otherId); });
      var item = el("li");
      item.appendChild(button);
      list.appendChild(item);
    });
    section.appendChild(list);
    return section;
  }
  function renderDetails() {
    var container = document.getElementById("details");
    container.textContent = "";
    var node = state.selected ? nodeById.get(state.selected) : null;
    if (!node) {
      container.appendChild(el("h2", null, graph.title || payload.title || "Architecture map"));
      container.appendChild(el("p", { className: "meta" }, "Click a node to inspect its artifacts, injection bindings and connections."));
      var stats = el("div", { className: "stats-grid" });
      [
        ["Nodes", graph.stats.nodes],
        ["Edges", graph.stats.edges],
        ["Artifacts", graph.stats.artifacts],
        ["Files scanned", graph.stats.filesScanned],
        ["Injection bindings", graph.stats.injectionBindings],
        ["Source", graph.source]
      ].forEach(function (pair) {
        var card = el("div", { className: "stat" });
        card.appendChild(el("div", { className: "value" }, pair[1]));
        card.appendChild(el("div", { className: "label" }, pair[0]));
        stats.appendChild(card);
      });
      container.appendChild(stats);
      if ((graph.warnings || []).length > 0) {
        container.appendChild(el("h3", null, "Warnings"));
        var warnings = el("ul", { className: "plain warning" });
        graph.warnings.slice(0, 20).forEach(function (warning) {
          warnings.appendChild(el("li", null, warning));
        });
        container.appendChild(warnings);
      }
      container.appendChild(el("h3", null, "Controls"));
      var tips = el("ul", { className: "plain meta" });
      ["Search dims non-matching nodes.", "Layer filters the canvas.", "Select a node, then walk upstream or downstream.", "Export SVG keeps the current diagram vector output."].forEach(function (tip) {
        tips.appendChild(el("li", null, tip));
      });
      container.appendChild(tips);
      return;
    }
    container.appendChild(el("h2", null, node.label));
    var badges = el("div");
    badges.appendChild(el("span", { className: "badge kind" }, node.kind));
    badges.appendChild(el("span", { className: "badge" }, LAYER_LABELS[node.layer] || node.layer));
    if (node.origin) badges.appendChild(el("span", { className: "badge" }, "origin: " + node.origin));
    if (node.package) badges.appendChild(el("span", { className: "badge" }, "package: " + node.package));
    container.appendChild(badges);
    if (node.file) container.appendChild(el("p", { className: "meta" }, "Source: " + node.file));
    var actions = el("div", { className: "actions" });
    var up = el("button", { attrs: { type: "button" } }, "Upstream");
    var down = el("button", { attrs: { type: "button" } }, "Downstream");
    var clear = el("button", { attrs: { type: "button" } }, "Clear reach");
    var close = el("button", { attrs: { type: "button" } }, "Close");
    up.addEventListener("click", function () { state.reach = "upstream"; updateHighlight(); });
    down.addEventListener("click", function () { state.reach = "downstream"; updateHighlight(); });
    clear.addEventListener("click", function () { state.reach = null; updateHighlight(); });
    close.addEventListener("click", function () { state.selected = null; state.reach = null; updateHighlight(); renderDetails(); });
    actions.appendChild(up);
    actions.appendChild(down);
    actions.appendChild(clear);
    actions.appendChild(close);
    container.appendChild(actions);
    var outgoing = graph.edges.filter(function (edge) { return edge.source === node.id; });
    var incoming = graph.edges.filter(function (edge) { return edge.target === node.id; });
    container.appendChild(edgeList("Outgoing (" + outgoing.length + ")", outgoing, "outgoing"));
    container.appendChild(edgeList("Incoming (" + incoming.length + ")", incoming, "incoming"));
    if (node.metadata && Object.keys(node.metadata).length > 0) {
      container.appendChild(el("h3", null, "Metadata"));
      container.appendChild(el("pre", { className: "metadata" }, JSON.stringify(node.metadata, null, 2)));
    }
  }
  function applyZoom() {
    if (!currentSvg) return;
    var width = Number(currentSvg.getAttribute("width") || 980);
    var height = Number(currentSvg.getAttribute("height") || 440);
    currentSvg.style.width = width * state.zoom + "px";
    currentSvg.style.height = height * state.zoom + "px";
    document.getElementById("zoom-reset").textContent = Math.round(state.zoom * 100) + "%";
  }
  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("raiton-architecture-theme", theme); } catch (error) { /* ignore */ }
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("raiton-architecture-theme"); } catch (error) { /* ignore */ }
    if (saved === "dark" || saved === "light") {
      setTheme(saved);
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      setTheme("dark");
    }
  }
  function exportSvg() {
    if (!currentSvg) return;
    var clone = currentSvg.cloneNode(true);
    clone.setAttribute("xmlns", SVG_NS);
    var style = document.createElementNS(SVG_NS, "style");
    style.textContent = "text{font-family:ui-sans-serif,system-ui,sans-serif} .node rect.card{fill:#fff;stroke:#94a3b8} .node .node-label{fill:#0f172a;font-weight:600;font-size:12px} .node .kind-label,.node .node-origin,.layer-title,.layer-count,.edge-label{fill:#64748b;font-size:9px} .layer-bg{fill:none;stroke:#cbd5e1;stroke-dasharray:4 4} .edge{fill:none;stroke:#94a3b8;stroke-width:1.4} .edge-route{stroke:#0f766e} .edge-injects{stroke-dasharray:5 4}";
    clone.insertBefore(style, clone.firstChild);
    var source = new XMLSerializer().serializeToString(clone);
    var blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "${escapeHtml(fileBase)}.svg";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  initTheme();
  renderLegend();
  buildLayerFilter();
  renderCanvas();
  renderDetails();

  document.getElementById("search").addEventListener("input", function (event) {
    state.search = event.target.value || "";
    updateHighlight();
  });
  document.getElementById("show-connected").addEventListener("change", function (event) {
    state.showConnected = Boolean(event.target.checked);
    updateHighlight();
  });
  document.getElementById("search").addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      var query = (state.search || "").trim();
      if (!query) return;
      var first = graph.nodes.find(function (node) { return matchesSearch(node); });
      if (first) {
        if (state.layer !== "all" && first.layer !== state.layer) {
          state.layer = "all";
          document.getElementById("layer-filter").value = "all";
          renderCanvas();
        }
        selectNode(first.id);
        var element = nodeElements.get(first.id);
        if (element && element.scrollIntoView) element.scrollIntoView({ block: "center", inline: "center" });
      }
    } else if (event.key === "Escape") {
      state.search = "";
      event.target.value = "";
      updateHighlight();
    }
  });
  document.getElementById("zoom-in").addEventListener("click", function () {
    state.zoom = Math.min(2.5, Math.round((state.zoom + 0.1) * 10) / 10);
    applyZoom();
  });
  document.getElementById("zoom-out").addEventListener("click", function () {
    state.zoom = Math.max(0.4, Math.round((state.zoom - 0.1) * 10) / 10);
    applyZoom();
  });
  document.getElementById("zoom-reset").addEventListener("click", function () {
    state.zoom = 1;
    applyZoom();
  });
  document.getElementById("theme-toggle").addEventListener("click", function () {
    var current = document.documentElement.getAttribute("data-theme");
    setTheme(current === "dark" ? "light" : "dark");
  });
  document.getElementById("export-svg").addEventListener("click", exportSvg);
  document.getElementById("print-page").addEventListener("click", function () { window.print(); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "/" && document.activeElement && document.activeElement.tagName !== "INPUT") {
      event.preventDefault();
      document.getElementById("search").focus();
    }
    if (event.key === "Escape") {
      state.selected = null;
      state.reach = null;
      updateHighlight();
      renderDetails();
    }
  });
})();
</script>
</body>
</html>
`
}
