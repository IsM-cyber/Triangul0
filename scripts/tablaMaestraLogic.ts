import {
  CATALOG_COLUMNS,
  CATALOG_ITEMS,
  CATALOG_TABS,
  COMBINATOR_PRESETS,
  MATRICES,
  PROCEDURAL_GAPS,
  WORLD_RULES_SUMMARY,
  type CatalogCategory,
  type CatalogItem,
  type MatrixCell,
  type MatrixDefinition,
} from './tablaMaestraData.ts';

export type EntropyMode = 'direct' | 'decompression';

export interface RegionSimulationResult {
  distance: number;
  mode: EntropyMode;
  scaleFactor: number;
  blackSizeRangePx: [number, number];
  brickPrincipalLengthPx: [number, number];
  level: number;
  backgroundHex: string;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterCatalogItems(
  items: CatalogItem[],
  category: CatalogCategory | 'all',
  query: string
): CatalogItem[] {
  const q = normalizeText(query);
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.name,
      item.subtitle,
      item.special,
      ...Object.values(item.metrics),
    ]
      .map(normalizeText)
      .join(' ');
    return haystack.includes(q);
  });
}

export function getMatrixCell(
  matrix: MatrixDefinition,
  rowId: string,
  colId: string
): MatrixCell | null {
  return matrix.cells.find((c) => c.rowId === rowId && c.colId === colId) ?? null;
}

export function countMatrixTones(matrix: MatrixDefinition): Record<string, number> {
  const counts: Record<string, number> = {
    lethal: 0,
    damage: 0,
    control: 0,
    bypass: 0,
    blocked: 0,
    gap: 0,
    neutral: 0,
  };
  for (const cell of matrix.cells) {
    counts[cell.tone] = (counts[cell.tone] || 0) + 1;
  }
  return counts;
}

export function interpolateWorldColor(levelInput: number): string {
  const level = Math.max(0, Math.min(32, Math.round(levelInput)));
  const t = level / 32;
  const start = [22, 33, 62]; // #16213e
  const end = [233, 69, 96]; // #e94560
  const r = Math.round(start[0] + (end[0] - start[0]) * t);
  const g = Math.round(start[1] + (end[1] - start[1]) * t);
  const b = Math.round(start[2] + (end[2] - start[2]) * t);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function simulateRegionScale(
  distanceInput: number,
  mode: EntropyMode,
  originBaseScale = 2.5,
  exploredRegionsCount = distanceInput
): RegionSimulationResult {
  const distance = Math.max(0, Math.min(32, Math.round(distanceInput)));
  const rawScale =
    mode === 'direct'
      ? 1 + 0.5 * distance
      : Math.max(0.4, originBaseScale / (1 + 0.05 * distance));
  const scaleFactor = Number(rawScale.toFixed(2));
  const level = Math.max(0, Math.min(32, Math.round(exploredRegionsCount)));

  return {
    distance,
    mode,
    scaleFactor,
    blackSizeRangePx: [Math.round(30 * scaleFactor), Math.round(75 * scaleFactor)],
    brickPrincipalLengthPx: [Math.round(80 * scaleFactor), Math.round(120 * scaleFactor)],
    level,
    backgroundHex: interpolateWorldColor(level),
  };
}

export function computeBlueBeastPreviewFactor(totalContacts: number): number {
  if (totalContacts <= 0) return 1.0;
  if (totalContacts === 1) return 0.52;
  return 0.36;
}

export function buildStandaloneHtmlExport(): string {
  const payload = JSON.stringify({
    matrices: MATRICES,
    catalogTabs: CATALOG_TABS,
    catalogColumns: CATALOG_COLUMNS,
    catalog: CATALOG_ITEMS,
    gaps: PROCEDURAL_GAPS,
    presets: COMBINATOR_PRESETS,
    worldRules: WORLD_RULES_SUMMARY,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Triangul0 · Tabla Maestra de Interacciones</title>
    <meta
      name="description"
      content="Referencia interactiva autónoma de entidades, matrices de colisión y reglas procedurales de Triangul0, lista para abrir offline o en navegador."
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..600&family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        color-scheme: dark;
        --bg: #0b1120;
        --surface: #111827;
        --surface-muted: #1e293b;
        --surface-hover: #172033;
        --border: #263244;
        --border-strong: #334155;
        --text: #f1f5f9;
        --text-secondary: #cbd5e1;
        --muted: #94a3b8;
        --muted-soft: #94a3b8;
        --accent: #3b82f6;
        --accent-hover: #2563eb;
      }

      * {
        box-sizing: border-box;
      }

      html {
        scroll-behavior: smooth;
        font-family: 'DM Sans', system-ui, -apple-system, 'Segoe UI', sans-serif;
      }

      @media (prefers-reduced-motion: reduce) {
        html {
          scroll-behavior: auto;
        }
      }

      body {
        margin: 0;
        background: var(--bg);
        color: var(--text);
        line-height: 1.5;
        -webkit-font-smoothing: antialiased;
      }

      h1, h2, h3, .font-display {
        font-family: 'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif;
        margin: 0;
      }

      .mono {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-variant-numeric: tabular-nums;
      }

      a {
        color: inherit;
        text-decoration: none;
      }

      button, input {
        font-family: inherit;
      }

      .container {
        max-width: 1340px;
        margin: 0 auto;
        padding-inline: 24px;
      }

      /* Top Bar (3 zones) */
      .topbar {
        position: sticky;
        top: 0;
        z-index: 30;
        background: rgba(11, 17, 32, 0.92);
        border-bottom: 1px solid var(--border);
        backdrop-filter: blur(8px);
      }

      .topbar-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 32px;
        padding-block: 14px;
      }

      .brand {
        font-size: 16px;
        font-weight: 700;
        letter-spacing: -0.01em;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .nav-links {
        display: none;
        align-items: center;
        gap: 24px;
        font-size: 14px;
        font-weight: 500;
        color: var(--muted);
      }

      @media (min-width: 768px) {
        .nav-links {
          display: flex;
        }
      }

      .nav-links a {
        white-space: nowrap;
        flex-shrink: 0;
        transition: color 0.15s ease;
      }

      .nav-links a:hover {
        color: var(--text);
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .btn-primary {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
        flex-shrink: 0;
        border: 0;
        border-radius: 8px;
        background: var(--accent);
        color: #ffffff;
        padding: 8px 16px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }

      .btn-primary:hover {
        background: var(--accent-hover);
      }

      .btn-primary:focus-visible,
      button:focus-visible,
      input:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }

      main {
        padding-top: 40px;
        padding-bottom: 72px;
      }

      .section-stack > * + * {
        margin-top: 56px;
      }

      section {
        scroll-margin-top: 76px;
      }

      /* Hero */
      .hero {
        border-bottom: 1px solid var(--border);
        padding-bottom: 32px;
      }

      .hero-row {
        display: flex;
        flex-direction: column;
        gap: 24px;
      }

      @media (min-width: 1024px) {
        .hero-row {
          flex-direction: row;
          align-items: flex-end;
          justify-content: space-between;
        }
      }

      .kicker {
        font-size: 12px;
        font-weight: 500;
        color: var(--muted-soft);
      }

      .hero h1 {
        margin-top: 8px;
        font-size: clamp(1.85rem, 3vw, 2.35rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        line-height: 1.15;
        text-wrap: balance;
        max-width: 720px;
      }

      .hero-desc {
        margin: 12px 0 0;
        max-width: 660px;
        font-size: 15px;
        color: var(--muted);
        line-height: 1.6;
      }

      .kpi-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 16px 20px;
        min-width: 310px;
      }

      .kpi-label {
        font-size: 11px;
        color: var(--muted-soft);
      }

      .kpi-value {
        margin-top: 2px;
        font-size: 20px;
        font-weight: 700;
      }

      .status-banner {
        margin-top: 18px;
        padding: 10px 14px;
        border-radius: 8px;
        border: 1px solid #065f46;
        background: #052e26;
        color: #a7f3d0;
        font-size: 12px;
        font-weight: 500;
      }

      .hidden {
        display: none !important;
      }

      /* Headings & Segmented Controls */
      .sec-title {
        font-size: 24px;
        font-weight: 600;
        letter-spacing: -0.015em;
      }

      .sec-subtitle {
        margin: 4px 0 0;
        max-width: 700px;
        font-size: 14px;
        color: var(--muted);
      }

      .segmented {
        display: inline-flex;
        flex-wrap: wrap;
        gap: 4px;
        background: var(--surface-muted);
        border: 1px solid var(--border);
        border-radius: 9px;
        padding: 4px;
      }

      .seg-btn {
        border: 0;
        background: transparent;
        color: var(--muted);
        border-radius: 6px;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        transition: color 0.15s ease, background-color 0.15s ease;
      }

      .seg-btn:hover {
        color: var(--text);
      }

      .seg-btn.active {
        background: var(--surface);
        color: var(--text);
        border: 1px solid var(--border-strong);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
      }

      /* Matrix Filter Row */
      .matrix-meta-row {
        margin-top: 20px;
        padding-bottom: 12px;
        border-bottom: 1px solid var(--border);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .filter-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .filter-btn {
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--muted);
        border-radius: 6px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
        flex-shrink: 0;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .filter-btn:hover {
        color: var(--text);
      }

      .filter-btn.active-all {
        background: #f1f5f9;
        border-color: #f1f5f9;
        color: #0f172a;
      }

      .filter-btn.active-tone {
        background: var(--accent);
        border-color: var(--accent);
        color: #ffffff;
      }

      /* Tables */
      .table-card {
        margin-top: 18px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow-x: auto;
      }

      table {
        width: 100%;
        border-collapse: collapse;
        text-align: left;
      }

      .matrix-table {
        font-size: 12px;
      }

      .matrix-table th,
      .matrix-table td {
        border-bottom: 1px solid var(--border);
        border-right: 1px solid var(--border);
      }

      .matrix-table tr:last-child th,
      .matrix-table tr:last-child td {
        border-bottom: 0;
      }

      .matrix-table th:last-child,
      .matrix-table td:last-child {
        border-right: 0;
      }

      .matrix-table thead th {
        background: var(--surface-hover);
        padding: 11px 10px;
        font-weight: 600;
        min-width: 130px;
        vertical-align: top;
      }

      .matrix-table .sticky-col {
        position: sticky;
        left: 0;
        z-index: 5;
        background: var(--surface);
        min-width: 155px;
        padding: 9px 12px;
      }

      .matrix-table thead .sticky-col {
        background: var(--surface-hover);
        z-index: 6;
      }

      .col-meta {
        margin-top: 2px;
        font-size: 11px;
        font-weight: 400;
        color: var(--muted-soft);
      }

      .matrix-table td {
        padding: 6px;
        vertical-align: top;
      }

      .cell-btn {
        width: 100%;
        text-align: left;
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 8px 10px;
        cursor: pointer;
        transition: opacity 0.15s ease, border-color 0.15s ease;
        background: #0f172a;
        color: var(--text);
      }

      .cell-btn.dimmed {
        opacity: 0.24;
      }

      .cell-btn.selected {
        outline: 2px solid #60a5fa;
        outline-offset: 1px;
      }

      .cell-title {
        font-weight: 600;
        line-height: 1.25;
      }

      .cell-short {
        margin-top: 4px;
        font-size: 11px;
        opacity: 0.88;
      }

      .tone-lethal { background: rgba(159, 18, 57, 0.28); border-color: rgba(251, 113, 133, 0.42); color: #ffe4e6; }
      .tone-damage { background: rgba(180, 83, 9, 0.26); border-color: rgba(251, 191, 36, 0.38); color: #fef3c7; }
      .tone-control { background: rgba(29, 78, 216, 0.28); border-color: rgba(96, 165, 250, 0.44); color: #dbeafe; }
      .tone-bypass { background: rgba(4, 120, 87, 0.28); border-color: rgba(52, 211, 153, 0.42); color: #d1fae5; }
      .tone-blocked { background: rgba(51, 65, 85, 0.44); border-color: rgba(148, 163, 184, 0.35); color: #e2e8f0; }
      .tone-gap { background: rgba(109, 40, 217, 0.28); border-color: rgba(192, 132, 252, 0.48); color: #f3e8ff; }
      .tone-neutral { background: rgba(30, 41, 59, 0.58); border-color: rgba(71, 85, 105, 0.5); color: #cbd5e1; }

      /* Inspector Bar */
      .inspector-card {
        margin-top: 16px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 20px 24px;
      }

      .inspector-grid {
        display: grid;
        grid-template-columns: 1fr;
        gap: 20px;
      }

      @media (min-width: 1024px) {
        .inspector-grid {
          grid-template-columns: minmax(240px, 320px) minmax(0, 1fr) minmax(240px, 340px);
          align-items: start;
        }
        .inspector-mid {
          border-inline: 1px solid var(--border);
          padding-inline: 24px;
        }
      }

      .badge-text-lethal { color: #fda4af; }
      .badge-text-damage { color: #fcd34d; }
      .badge-text-control { color: #93c5fd; }
      .badge-text-bypass { color: #6ee7b7; }
      .badge-text-blocked { color: #cbd5e1; }
      .badge-text-gap { color: #d8b4fe; }
      .badge-text-neutral { color: #94a3b8; }

      /* Catalog */
      .catalog-top {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      @media (min-width: 1024px) {
        .catalog-top {
          flex-direction: row;
          align-items: flex-end;
          justify-content: space-between;
        }
      }

      .search-box {
        position: relative;
        width: 100%;
        max-width: 360px;
      }

      .search-input {
        width: 100%;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        border-radius: 8px;
        padding: 8px 34px 8px 12px;
        font-size: 13px;
      }

      .clear-btn {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        border: 0;
        background: transparent;
        color: var(--muted-soft);
        cursor: pointer;
        font-size: 14px;
        padding: 4px;
      }

      .data-table {
        font-size: 13px;
      }

      .data-table thead th {
        background: var(--surface-hover);
        border-bottom: 1px solid var(--border);
        padding: 11px 14px;
        font-size: 12px;
        font-weight: 600;
        color: var(--text-secondary);
      }

      .data-table tbody td {
        border-bottom: 1px solid var(--border);
        padding: 12px 14px;
        vertical-align: top;
      }

      .data-table tbody tr:last-child td {
        border-bottom: 0;
      }

      .data-table tbody tr:hover {
        background: var(--surface-hover);
      }

      .text-right {
        text-align: right;
      }

      /* Procedural Lab */
      .world-grid {
        margin-top: 20px;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
        gap: 16px;
      }

      .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 18px 20px;
      }

      .sim-grid {
        margin-top: 24px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 24px;
      }

      @media (min-width: 1024px) {
        .sim-grid {
          grid-template-columns: 1fr 1fr;
        }
      }

      .slider-group {
        margin-top: 18px;
      }

      .slider-label-row {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        gap: 12px;
      }

      input[type="range"] {
        width: 100%;
        margin-top: 6px;
        accent-color: var(--accent);
      }

      .sim-metrics {
        margin-top: 20px;
        padding-top: 16px;
        border-top: 1px solid var(--border);
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }

      @media (min-width: 640px) {
        .sim-metrics {
          grid-template-columns: repeat(4, 1fr);
        }
      }

      .blue-metrics {
        margin-top: 20px;
        padding-block: 16px;
        border-top: 1px solid var(--border);
        border-bottom: 1px solid var(--border);
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
      }

      .swatch {
        display: inline-block;
        width: 16px;
        height: 16px;
        border-radius: 4px;
        border: 1px solid var(--border-strong);
        vertical-align: middle;
      }

      /* Gaps */
      .gaps-grid {
        margin-top: 20px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 16px;
      }

      @media (min-width: 768px) {
        .gaps-grid {
          grid-template-columns: repeat(2, 1fr);
        }
      }

      .sev-badge {
        font-size: 11px;
        font-weight: 600;
        padding: 2px 8px;
        border-radius: 5px;
        white-space: nowrap;
        flex-shrink: 0;
      }

      .sev-high { background: rgba(159, 18, 57, 0.32); border: 1px solid rgba(251, 113, 133, 0.35); color: #fecdd3; }
      .sev-med { background: rgba(180, 83, 9, 0.3); border: 1px solid rgba(251, 191, 36, 0.35); color: #fde68a; }

      footer {
        background: var(--surface);
        border-top: 1px solid var(--border);
      }

      .footer-inner {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding-block: 22px;
        font-size: 12px;
        color: var(--muted-soft);
      }

      .footer-actions {
        display: flex;
        align-items: center;
        gap: 14px;
      }

      .link-btn {
        border: 0;
        background: transparent;
        padding: 0;
        font-size: 12px;
        font-weight: 600;
        color: #60a5fa;
        cursor: pointer;
      }

      .link-btn:hover {
        text-decoration: underline;
      }
    </style>
  </head>
  <body>
    <header class="topbar">
      <div class="container topbar-inner">
        <a href="#top" class="font-display brand">Triangul0 · Tabla Maestra</a>
        <nav aria-label="Navegación principal" class="nav-links">
          <a href="#matrices">Matrices</a>
          <a href="#catalogo">Catálogo</a>
          <a href="#procedural">Procedural</a>
          <a href="#futuro">Huecos y Futuro</a>
        </nav>
        <div>
          <button type="button" id="download-html-top" class="btn-primary">
            Descargar HTML
          </button>
        </div>
      </div>
    </header>

    <main id="top" class="container section-stack">
      <section aria-labelledby="hero-heading" class="hero">
        <div class="hero-row">
          <div>
            <div class="kicker">Arquitectura de Reglas · Archivo Independiente del Juego</div>
            <h1 id="hero-heading">Tabla Maestra de Entidades e Interacciones Cruzadas</h1>
            <p class="hero-desc">
              Vista web autónoma de todo lo que existe en Triangul0 y cómo interactúa entre sí. Funciona tanto en línea como al abrir este archivo HTML directamente en el navegador, sin mezclar código del juego.
            </p>
          </div>
          <div class="kpi-strip">
            <div>
              <div class="kpi-label">Matrices</div>
              <div class="mono kpi-value" id="kpi-matrices">4</div>
            </div>
            <div>
              <div class="kpi-label">Entidades</div>
              <div class="mono kpi-value" id="kpi-entities">38</div>
            </div>
            <div>
              <div class="kpi-label">Huecos</div>
              <div class="mono kpi-value" id="kpi-gaps">5</div>
            </div>
          </div>
        </div>
        <div id="download-status" role="status" class="status-banner hidden"></div>
      </section>

      <section id="matrices" aria-labelledby="matrices-heading">
        <div>
          <h2 id="matrices-heading" class="sec-title">01. Matrices de Interacción Cruzada</h2>
          <p class="sec-subtitle">
            Selecciona una matriz y haz clic en cualquier cruce para inspeccionar la regla exacta del motor y su oportunidad de expansión procedural.
          </p>
        </div>
        <div style="margin-top: 16px;">
          <div id="matrix-tabs" class="segmented" role="tablist" aria-label="Selector de matriz cruzada"></div>
        </div>
        <div class="matrix-meta-row">
          <div id="matrix-subtitle" style="font-size: 14px; color: var(--text-secondary);"></div>
          <div id="tone-filters" class="filter-pills" aria-label="Filtro por tipo de interacción"></div>
        </div>
        <div class="table-card" id="matrix-table-wrap"></div>
        <aside class="inspector-card" id="matrix-inspector" data-testid="matrix-inspector" aria-live="polite"></aside>
      </section>

      <section id="catalogo" aria-labelledby="catalogo-heading">
        <div class="catalog-top">
          <div>
            <h2 id="catalogo-heading" class="sec-title">02. Catálogo Maestro de Entidades y Estadísticas</h2>
            <p class="sec-subtitle">
              Valores exactos del balance actual. Al escribir en el buscador se muestran coincidencias en las 5 categorías a la vez.
            </p>
          </div>
          <div class="search-box">
            <input
              type="search"
              id="catalog-search"
              class="search-input"
              placeholder="Buscar arma, bestia, daño, ácido..."
              aria-label="Buscar en el catálogo maestro"
            />
            <button type="button" id="catalog-clear" class="clear-btn hidden" aria-label="Limpiar búsqueda">×</button>
          </div>
        </div>

        <div style="margin-top: 18px;">
          <div id="catalog-tabs" class="segmented" role="tablist" aria-label="Categorías del catálogo"></div>
        </div>
        <div id="catalog-wrap" class="table-card"></div>
      </section>

      <section id="procedural" aria-labelledby="procedural-heading">
        <div>
          <h2 id="procedural-heading" class="sec-title">03. Reglas de Generación Procedural y Simulador</h2>
          <p class="sec-subtitle">
            Visualiza cómo escala la geometría de cada región entre Entropía Directa y Modo Descompresión, junto con los parámetros fijos del mundo infinito.
          </p>
        </div>

        <div id="world-rules-grid" class="world-grid"></div>

        <div class="sim-grid">
          <div class="card">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px;">
              <h3 style="font-size:16px; font-weight:600;">Simulador de Escala de Región y Color</h3>
              <div class="segmented" role="group" aria-label="Modo de entropía">
                <button type="button" class="seg-btn active" data-entropy="direct">Entropía Directa</button>
                <button type="button" class="seg-btn" data-entropy="decompression">Descompresión</button>
              </div>
            </div>

            <div class="slider-group">
              <div class="slider-label-row">
                <label for="dist-slider" style="font-weight:500; color:var(--text-secondary);">Distancia Manhattan desde origen (regiones)</label>
                <span class="mono" style="font-weight:600;" id="dist-value">4</span>
              </div>
              <input id="dist-slider" type="range" min="0" max="24" value="4" />
            </div>

            <div class="slider-group hidden" id="origin-scale-group">
              <div class="slider-label-row">
                <label for="origin-scale-slider" style="font-weight:500; color:var(--text-secondary);">Escala base al recoger Triángulo de Salida</label>
                <span class="mono" style="font-weight:600;" id="origin-scale-value">3.0×</span>
              </div>
              <input id="origin-scale-slider" type="range" min="1" max="6" step="0.5" value="3" />
            </div>

            <div class="slider-group">
              <div class="slider-label-row">
                <label for="level-slider" style="font-weight:500; color:var(--text-secondary);">Regiones exploradas (Nivel cromático 0–32)</label>
                <span class="mono" style="font-weight:600;" id="level-value">Nivel 12 · #652f4b</span>
              </div>
              <input id="level-slider" type="range" min="0" max="32" value="12" />
            </div>

            <div class="sim-metrics">
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">scaleFactor</div>
                <div class="mono" style="font-size:16px; font-weight:600;" id="sim-scale" data-testid="sim-scale">3×</div>
              </div>
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Bloques negros</div>
                <div class="mono" style="font-size:16px; font-weight:600;" id="sim-black">90–225 px</div>
              </div>
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Ladrillo principal</div>
                <div class="mono" style="font-size:16px; font-weight:600;" id="sim-brick">240–360 px</div>
              </div>
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Color de fondo</div>
                <div style="margin-top:3px; display:flex; align-items:center; gap:6px;">
                  <span class="swatch" id="sim-swatch" style="background:#652f4b;"></span>
                  <span class="mono" style="font-size:12px; font-weight:600;" id="sim-color" data-testid="sim-color">#652f4b</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <h3 style="font-size:16px; font-weight:600;">Dinámica de Doble Círculo de bestiAzul</h3>
            <p style="margin:6px 0 0; font-size:12px; color:var(--muted);">
              El núcleo sólido (<span class="mono">24 px</span>) resuelve colisiones reales; el aura celeste (<span class="mono">45 px</span>) aplica autopenalización de velocidad según contactos simultáneos (paredes, zonas azules, balas rozando 550 ms, jugador u otras bestias).
            </p>
            <div style="margin-top:16px; display:flex; flex-wrap:wrap; gap:6px;" id="aura-buttons" role="group" aria-label="Contactos simulados en el aura celeste">
              <button type="button" class="filter-btn" data-aura="0">0 contactos</button>
              <button type="button" class="filter-btn active-tone" data-aura="1">1 contacto</button>
              <button type="button" class="filter-btn" data-aura="2">2+ contactos</button>
              <button type="button" class="filter-btn" data-aura="3">3+ contactos</button>
            </div>
            <div class="blue-metrics">
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Factor de velocidad</div>
                <div class="mono" style="margin-top:2px; font-size:18px; font-weight:600;" id="blue-factor" data-testid="blue-factor">0.52×</div>
              </div>
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Persecución efectiva</div>
                <div class="mono" style="margin-top:2px; font-size:18px; font-weight:600;" id="blue-chase">3.22 px/f</div>
              </div>
              <div>
                <div style="font-size:11px; color:var(--muted-soft);">Embestida efectiva</div>
                <div class="mono" style="margin-top:2px; font-size:18px; font-weight:600;" id="blue-lunge">4.26 px/f</div>
              </div>
            </div>
            <p style="margin:14px 0 0; font-size:12px; color:var(--muted);">
              Separación mínima al spawnear entre las 10 bestias azules: <span class="mono" style="font-weight:600; color:var(--text);">520 px</span> entre pares y <span class="mono" style="font-weight:600; color:var(--text);">340 px</span> respecto al jugador dentro de las 25 regiones cargadas.
            </p>
          </div>
        </div>
      </section>

      <section id="futuro" aria-labelledby="futuro-heading">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:16px;">
          <div>
            <h2 id="futuro-heading" class="sec-title">04. Huecos Detectados y Combinaciones Procedurales</h2>
            <p class="sec-subtitle">
              Puntos de la matriz actual donde hoy no existe reacción cruzada y presets listos para implementar cuando retomemos el juego.
            </p>
          </div>
          <div id="gap-filters" class="segmented">
            <button type="button" class="seg-btn active" data-gap="all">Todos los huecos</button>
            <button type="button" class="seg-btn" data-gap="Alta">Prioridad Alta</button>
            <button type="button" class="seg-btn" data-gap="Media">Prioridad Media</button>
          </div>
        </div>

        <div id="gaps-grid" class="gaps-grid"></div>
        <div id="presets-wrap" class="table-card" style="margin-top: 28px;"></div>
      </section>
    </main>

    <footer>
      <div class="container footer-inner">
        <div>Triangul0 · Referencia visual independiente para diseño procedural.</div>
        <div class="footer-actions">
          <button type="button" id="download-html-footer" class="link-btn">Descargar HTML solo</button>
        </div>
      </div>
    </footer>

    <script>
      (function () {
        var CLEAN_DOCUMENT_HTML = '<!doctype html>\\n' + document.documentElement.outerHTML;
        var DATA = ${payload};

        var TONE_META = {
          lethal: { tag: 'Letal / Destruye', cell: 'tone-lethal', badge: 'badge-text-lethal' },
          damage: { tag: 'Daño directo', cell: 'tone-damage', badge: 'badge-text-damage' },
          control: { tag: 'Control / Frenado', cell: 'tone-control', badge: 'badge-text-control' },
          bypass: { tag: 'Atraviesa / Inmune', cell: 'tone-bypass', badge: 'badge-text-bypass' },
          blocked: { tag: 'Bloqueado / Rebote', cell: 'tone-blocked', badge: 'badge-text-blocked' },
          gap: { tag: 'Hueco de diseño', cell: 'tone-gap', badge: 'badge-text-gap' },
          neutral: { tag: 'Neutro / Secundario', cell: 'tone-neutral', badge: 'badge-text-neutral' }
        };

        var state = {
          matrixId: 'weapons_targets',
          toneFilter: 'all',
          selectedRowId: 'w4',
          selectedColId: 'c_brick',
          catalogCategory: 'weapons',
          searchQuery: '',
          entropyMode: 'direct',
          distance: 4,
          originBaseScale: 3.0,
          exploredLevel: 12,
          auraContacts: 1,
          gapFilter: 'all'
        };

        function esc(value) {
          return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
        }

        function norm(value) {
          return String(value)
            .normalize('NFD')
            .replace(/[\\u0300-\\u036f]/g, '')
            .toLowerCase()
            .trim();
        }

        function getActiveMatrix() {
          for (var i = 0; i < DATA.matrices.length; i++) {
            if (DATA.matrices[i].id === state.matrixId) return DATA.matrices[i];
          }
          return DATA.matrices[0];
        }

        function getCell(matrix, rowId, colId) {
          for (var i = 0; i < matrix.cells.length; i++) {
            var c = matrix.cells[i];
            if (c.rowId === rowId && c.colId === colId) return c;
          }
          return null;
        }

        function renderMatrixSection() {
          var matrix = getActiveMatrix();
          var tabsEl = document.getElementById('matrix-tabs');
          tabsEl.innerHTML = DATA.matrices.map(function (m) {
            var active = m.id === matrix.id;
            return '<button type="button" role="tab" aria-selected="' + active + '" class="seg-btn' + (active ? ' active' : '') + '" data-matrix-id="' + esc(m.id) + '">' + esc(m.title) + '</button>';
          }).join('');

          document.getElementById('matrix-subtitle').textContent = matrix.subtitle;

          var counts = {};
          for (var i = 0; i < matrix.cells.length; i++) {
            var t = matrix.cells[i].tone;
            counts[t] = (counts[t] || 0) + 1;
          }

          var filterHtml = '<button type="button" class="filter-btn' + (state.toneFilter === 'all' ? ' active-all' : '') + '" data-tone="all">Todas (' + matrix.cells.length + ')</button>';
          Object.keys(TONE_META).forEach(function (tone) {
            var cnt = counts[tone] || 0;
            if (!cnt) return;
            var active = state.toneFilter === tone;
            filterHtml += '<button type="button" class="filter-btn' + (active ? ' active-tone' : '') + '" data-tone="' + tone + '">' + esc(TONE_META[tone].tag) + ' (' + cnt + ')</button>';
          });
          document.getElementById('tone-filters').innerHTML = filterHtml;

          var html = '<table class="matrix-table"><thead><tr><th class="sticky-col">' + esc(matrix.rowHeaderLabel) + '</th>';
          matrix.columns.forEach(function (col) {
            html += '<th><div>' + esc(col.label) + '</div><div class="col-meta">' + esc(col.meta) + '</div></th>';
          });
          html += '</tr></thead><tbody>';

          var activeCell = getCell(matrix, state.selectedRowId, state.selectedColId) || matrix.cells[0];
          state.selectedRowId = activeCell.rowId;
          state.selectedColId = activeCell.colId;

          matrix.rows.forEach(function (row) {
            html += '<tr><th class="sticky-col"><div>' + esc(row.label) + '</div><div class="mono col-meta">' + esc(row.meta) + '</div></th>';
            matrix.columns.forEach(function (col) {
              var cell = getCell(matrix, row.id, col.id);
              if (!cell) {
                html += '<td>—</td>';
                return;
              }
              var toneInfo = TONE_META[cell.tone] || TONE_META.neutral;
              var isSelected = activeCell && activeCell.rowId === cell.rowId && activeCell.colId === cell.colId;
              var dimmed = state.toneFilter !== 'all' && cell.tone !== state.toneFilter;
              html += '<td><button type="button" class="cell-btn ' + toneInfo.cell + (isSelected ? ' selected' : '') + (dimmed ? ' dimmed' : '') + '" data-row="' + esc(row.id) + '" data-col="' + esc(col.id) + '" aria-label="' + esc(row.label + ' contra ' + col.label + ': ' + cell.label) + '" aria-pressed="' + Boolean(isSelected) + '"><div class="cell-title">' + esc(cell.label) + '</div><div class="mono cell-short">' + esc(cell.shortValue) + '</div></button></td>';
            });
            html += '</tr>';
          });
          html += '</tbody></table>';
          document.getElementById('matrix-table-wrap').innerHTML = html;

          var rowObj = matrix.rows.find(function (r) { return r.id === activeCell.rowId; });
          var colObj = matrix.columns.find(function (c) { return c.id === activeCell.colId; });
          var meta = TONE_META[activeCell.tone] || TONE_META.neutral;

          var rightBlock = activeCell.proceduralHook
            ? '<div><div style="font-size:12px;font-weight:600;color:#d8b4fe;">Oportunidad procedural</div><p style="margin:4px 0 0;font-size:14px;line-height:1.55;">' + esc(activeCell.proceduralHook) + '</p></div>'
            : '<div><div style="font-size:12px;font-weight:500;color:var(--muted-soft);">Estado de implementación</div><p style="margin:4px 0 0;font-size:12px;color:var(--muted);line-height:1.55;">Regla activa verificada en el código fuente. Usa los filtros superiores de tipo de interacción para localizar rápido los huecos de diseño.</p></div>';

          document.getElementById('matrix-inspector').innerHTML =
            '<div class="inspector-grid">' +
              '<div>' +
                '<div style="font-size:12px;color:var(--muted-soft);"><span>Inspector de Cruce</span> · <span class="' + meta.badge + '" style="font-weight:600;">' + esc(meta.tag) + '</span></div>' +
                '<h3 style="margin-top:6px;font-size:18px;font-weight:600;">' + esc(rowObj.label + ' × ' + colObj.label) + '</h3>' +
                '<div style="margin-top:6px;font-size:14px;color:var(--text-secondary);font-weight:500;">' + esc(activeCell.label) + ' — <span class="mono" style="color:var(--text);font-weight:600;">' + esc(activeCell.shortValue) + '</span></div>' +
              '</div>' +
              '<div class="inspector-mid">' +
                '<div style="font-size:12px;font-weight:500;color:var(--muted-soft);">Comportamiento en motor</div>' +
                '<p style="margin:4px 0 0;font-size:14px;line-height:1.55;">' + esc(activeCell.detail) + '</p>' +
              '</div>' +
              rightBlock +
            '</div>';
        }

        function renderCatalog() {
          var q = norm(state.searchQuery);
          var isSearching = q.length > 0;
          document.getElementById('catalog-clear').classList.toggle('hidden', !isSearching);

          document.getElementById('catalog-tabs').innerHTML = DATA.catalogTabs.map(function (tab) {
            var active = !isSearching && state.catalogCategory === tab.id;
            return '<button type="button" role="tab" aria-selected="' + active + '" class="seg-btn' + (active ? ' active' : '') + '" data-cat="' + esc(tab.id) + '">' + esc(tab.label + ' · ' + tab.countHint) + '</button>';
          }).join('');

          var filtered = DATA.catalog.filter(function (item) {
            if (!isSearching && item.category !== state.catalogCategory) return false;
            if (!q) return true;
            var hay = [item.name, item.subtitle, item.special].concat(Object.values(item.metrics)).map(norm).join(' ');
            return hay.indexOf(q) !== -1;
          });

          var wrap = document.getElementById('catalog-wrap');
          if (!filtered.length) {
            wrap.innerHTML =
              '<div style="padding:36px;text-align:center;">' +
                '<p style="margin:0;font-size:14px;font-weight:600;">No se encontraron elementos para “' + esc(state.searchQuery) + '”</p>' +
                '<p style="margin:6px 0 0;font-size:12px;color:var(--muted-soft);">Prueba con palabras como Sniper, bestiAzul, Turbo Negro, Ácido o Ladrillo.</p>' +
                '<button type="button" id="catalog-reset-empty" class="filter-btn" style="margin-top:14px;padding:8px 16px;">Mostrar todos</button>' +
              '</div>';
            document.getElementById('catalog-reset-empty').addEventListener('click', function () {
              state.searchQuery = '';
              document.getElementById('catalog-search').value = '';
              renderCatalog();
            });
            return;
          }

          if (!isSearching) {
            var cols = DATA.catalogColumns[state.catalogCategory] || [];
            var head = '<tr><th style="min-width:210px;">Elemento</th>';
            cols.forEach(function (c) {
              head += '<th style="min-width:110px;" class="' + (c.align === 'right' ? 'text-right' : '') + '">' + esc(c.label) + '</th>';
            });
            head += '<th style="min-width:290px;">Regla y Mecánica Especial</th></tr>';

            var body = filtered.map(function (item) {
              var row = '<tr><td><div style="font-weight:600;">' + esc(item.name) + '</div><div style="font-size:12px;color:var(--muted-soft);margin-top:2px;">' + esc(item.subtitle) + '</div></td>';
              cols.forEach(function (c) {
                row += '<td class="mono ' + (c.align === 'right' ? 'text-right' : '') + '" style="font-size:12px;">' + esc(item.metrics[c.key] || '—') + '</td>';
              });
              row += '<td style="font-size:12px;color:var(--text-secondary);line-height:1.55;">' + esc(item.special) + '</td></tr>';
              return row;
            }).join('');

            wrap.innerHTML = '<table class="data-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
          } else {
            var sBody = filtered.map(function (item) {
              var metrics = Object.keys(item.metrics).map(function (k) { return k + ': ' + item.metrics[k]; }).join(' · ');
              return '<tr>' +
                '<td><div style="font-weight:600;">' + esc(item.name) + '</div><div style="font-size:12px;color:var(--muted-soft);margin-top:2px;">' + esc(item.subtitle) + '</div></td>' +
                '<td class="mono" style="font-size:12px;color:var(--text-secondary);">' + esc(metrics) + '</td>' +
                '<td style="font-size:12px;color:var(--text-secondary);line-height:1.55;">' + esc(item.special) + '</td>' +
              '</tr>';
            }).join('');
            wrap.innerHTML = '<table class="data-table"><thead><tr><th style="min-width:220px;">Elemento encontrado (' + filtered.length + ')</th><th style="min-width:280px;">Métricas clave</th><th style="min-width:300px;">Regla y Mecánica Especial</th></tr></thead><tbody>' + sBody + '</tbody></table>';
          }
        }

        function interpolateColor(lvl) {
          var l = Math.max(0, Math.min(32, Math.round(lvl)));
          var t = l / 32;
          var r = Math.round(22 + (233 - 22) * t);
          var g = Math.round(33 + (69 - 33) * t);
          var b = Math.round(62 + (96 - 62) * t);
          function h(n) { var s = n.toString(16); return s.length < 2 ? '0' + s : s; }
          return '#' + h(r) + h(g) + h(b);
        }

        function renderSimulator() {
          var d = state.distance;
          var rawScale = state.entropyMode === 'direct'
            ? 1 + 0.5 * d
            : Math.max(0.4, state.originBaseScale / (1 + 0.05 * d));
          var scaleFactor = Number(rawScale.toFixed(2));
          var hex = interpolateColor(state.exploredLevel);

          document.querySelectorAll('[data-entropy]').forEach(function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-entropy') === state.entropyMode);
          });
          document.getElementById('origin-scale-group').classList.toggle('hidden', state.entropyMode !== 'decompression');
          document.getElementById('dist-value').textContent = String(d);
          document.getElementById('origin-scale-value').textContent = state.originBaseScale.toFixed(1) + '×';
          document.getElementById('level-value').textContent = 'Nivel ' + state.exploredLevel + ' · ' + hex;

          document.getElementById('sim-scale').textContent = scaleFactor + '×';
          document.getElementById('sim-black').textContent = Math.round(30 * scaleFactor) + '–' + Math.round(75 * scaleFactor) + ' px';
          document.getElementById('sim-brick').textContent = Math.round(80 * scaleFactor) + '–' + Math.round(120 * scaleFactor) + ' px';
          document.getElementById('sim-color').textContent = hex;
          document.getElementById('sim-swatch').style.backgroundColor = hex;

          var factor = state.auraContacts <= 0 ? 1.0 : (state.auraContacts === 1 ? 0.52 : 0.36);
          document.querySelectorAll('[data-aura]').forEach(function (btn) {
            btn.classList.toggle('active-tone', Number(btn.getAttribute('data-aura')) === state.auraContacts);
          });
          document.getElementById('blue-factor').textContent = factor.toFixed(2) + '×';
          document.getElementById('blue-chase').textContent = (6.2 * factor).toFixed(2) + ' px/f';
          document.getElementById('blue-lunge').textContent = (8.2 * factor).toFixed(2) + ' px/f';
        }

        function renderProceduralAndFuture() {
          document.getElementById('world-rules-grid').innerHTML = DATA.worldRules.map(function (r) {
            return '<div class="card">' +
              '<div style="font-size:12px;color:var(--muted-soft);">' + esc(r.label) + '</div>' +
              '<div class="mono" style="margin-top:4px;font-size:20px;font-weight:600;">' + esc(r.value) + '</div>' +
              '<div style="margin-top:4px;font-size:12px;color:var(--muted);">' + esc(r.note) + '</div>' +
            '</div>';
          }).join('');

          document.querySelectorAll('[data-gap]').forEach(function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-gap') === state.gapFilter);
          });

          var gaps = DATA.gaps.filter(function (g) {
            return state.gapFilter === 'all' || g.gapSeverity === state.gapFilter;
          });
          document.getElementById('gaps-grid').innerHTML = gaps.map(function (g) {
            var sevClass = g.gapSeverity === 'Alta' ? 'sev-high' : 'sev-med';
            return '<article class="card">' +
              '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">' +
                '<h3 style="font-size:16px;font-weight:600;">' + esc(g.area) + '</h3>' +
                '<span class="sev-badge ' + sevClass + '">Prioridad ' + esc(g.gapSeverity) + '</span>' +
              '</div>' +
              '<div style="margin-top:4px;font-size:12px;color:var(--muted-soft);">' + esc(g.axes.join(' · ')) + '</div>' +
              '<p style="margin:12px 0 0;font-size:12px;color:var(--muted);line-height:1.55;"><strong style="color:var(--text);">Hoy:</strong> ' + esc(g.currentState) + '</p>' +
              '<p style="margin:8px 0 0;font-size:14px;color:var(--text);line-height:1.55;"><strong>Propuesta:</strong> ' + esc(g.proposal) + '</p>' +
              '<p style="margin:10px 0 0;padding-top:8px;border-top:1px solid var(--surface-muted);font-size:12px;color:var(--muted-soft);">Validación sugerida: ' + esc(g.validationCheck) + '</p>' +
            '</article>';
          }).join('');

          var pBody = DATA.presets.map(function (p) {
            return '<tr>' +
              '<td style="font-weight:600;">' + esc(p.biome) + '</td>' +
              '<td>' + esc(p.prefix) + '</td>' +
              '<td>' + esc(p.elementalLink) + '</td>' +
              '<td><div style="font-weight:500;color:var(--text);">' + esc(p.playerLoop) + '</div><div style="margin-top:4px;color:var(--muted);">' + esc(p.description) + '</div></td>' +
            '</tr>';
          }).join('');
          document.getElementById('presets-wrap').innerHTML =
            '<table class="data-table"><thead><tr>' +
              '<th style="min-width:200px;">Bioma Espacial</th>' +
              '<th style="min-width:190px;">Prefijo Enemigo</th>' +
              '<th style="min-width:240px;">Reacción Terreno × Arma</th>' +
              '<th style="min-width:260px;">Ciclo Táctico Resultante</th>' +
            '</tr></thead><tbody>' + pBody + '</tbody></table>';
        }

        function downloadStandaloneCopy() {
          var blob = new Blob([CLEAN_DOCUMENT_HTML], { type: 'text/html;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'Triangul0_Tabla_Maestra.html';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          var statusEl = document.getElementById('download-status');
          statusEl.textContent = 'Descargado como Triangul0_Tabla_Maestra.html (archivo único autónomo sin código del juego).';
          statusEl.classList.remove('hidden');
        }

        /* Event bindings */
        document.getElementById('matrix-tabs').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-matrix-id]');
          if (!btn) return;
          state.matrixId = btn.getAttribute('data-matrix-id');
          state.toneFilter = 'all';
          var m = getActiveMatrix();
          state.selectedRowId = m.cells[0].rowId;
          state.selectedColId = m.cells[0].colId;
          renderMatrixSection();
        });

        document.getElementById('tone-filters').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-tone]');
          if (!btn) return;
          state.toneFilter = btn.getAttribute('data-tone');
          renderMatrixSection();
        });

        document.getElementById('matrix-table-wrap').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-row][data-col]');
          if (!btn) return;
          state.selectedRowId = btn.getAttribute('data-row');
          state.selectedColId = btn.getAttribute('data-col');
          renderMatrixSection();
        });

        document.getElementById('catalog-tabs').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-cat]');
          if (!btn) return;
          state.searchQuery = '';
          document.getElementById('catalog-search').value = '';
          state.catalogCategory = btn.getAttribute('data-cat');
          renderCatalog();
        });

        document.getElementById('catalog-search').addEventListener('input', function (e) {
          state.searchQuery = e.target.value;
          renderCatalog();
        });

        document.getElementById('catalog-clear').addEventListener('click', function () {
          state.searchQuery = '';
          document.getElementById('catalog-search').value = '';
          renderCatalog();
        });

        document.querySelectorAll('[data-entropy]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            state.entropyMode = btn.getAttribute('data-entropy');
            renderSimulator();
          });
        });

        document.getElementById('dist-slider').addEventListener('input', function (e) {
          state.distance = Number(e.target.value);
          renderSimulator();
        });

        document.getElementById('origin-scale-slider').addEventListener('input', function (e) {
          state.originBaseScale = Number(e.target.value);
          renderSimulator();
        });

        document.getElementById('level-slider').addEventListener('input', function (e) {
          state.exploredLevel = Number(e.target.value);
          renderSimulator();
        });

        document.getElementById('aura-buttons').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-aura]');
          if (!btn) return;
          state.auraContacts = Number(btn.getAttribute('data-aura'));
          renderSimulator();
        });

        document.getElementById('gap-filters').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-gap]');
          if (!btn) return;
          state.gapFilter = btn.getAttribute('data-gap');
          renderProceduralAndFuture();
        });

        document.getElementById('download-html-top').addEventListener('click', downloadStandaloneCopy);
        document.getElementById('download-html-footer').addEventListener('click', downloadStandaloneCopy);

        document.getElementById('kpi-matrices').textContent = String(DATA.matrices.length);
        document.getElementById('kpi-entities').textContent = String(DATA.catalog.length);
        document.getElementById('kpi-gaps').textContent = String(DATA.gaps.length);

        renderMatrixSection();
        renderCatalog();
        renderSimulator();
        renderProceduralAndFuture();
      })();
    </script>
  </body>
</html>`;
}
