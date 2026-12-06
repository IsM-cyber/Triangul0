import {
  CODE_FILES,
  CODE_LAYERS,
  LIFECYCLE_FLOWS,
  QUICK_CHANGE_GUIDE,
  type CodeFileEntry,
  type CodeLayerId,
  type QuickChangeTarget,
} from './mapaCodigoData.ts';

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterCodeFiles(
  files: CodeFileEntry[],
  layer: CodeLayerId | 'all',
  query: string
): CodeFileEntry[] {
  const q = normalizeText(query);
  return files.filter((file) => {
    if (!q && layer !== 'all' && file.layer !== layer) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      file.path,
      file.folder,
      file.role,
      ...file.uses,
      ...file.usedBy,
      ...file.blocks.flatMap((b) => [b.lines, b.title, b.description, ...b.symbols]),
    ]
      .map(normalizeText)
      .join(' ');
    return haystack.includes(q);
  });
}

export function filterQuickChangeTargets(
  targets: QuickChangeTarget[],
  query: string
): QuickChangeTarget[] {
  const q = normalizeText(query);
  if (!q) return targets;
  return targets.filter((t) => {
    const hay = [t.intent, t.category, t.primaryFile, t.blockHint, t.note, ...t.relatedFiles]
      .map(normalizeText)
      .join(' ');
    return hay.includes(q);
  });
}

export function groupFilesByFolder(files: CodeFileEntry[]): Array<{ folder: string; items: CodeFileEntry[] }> {
  const order: string[] = [];
  const map = new Map<string, CodeFileEntry[]>();
  for (const f of files) {
    if (!map.has(f.folder)) {
      order.push(f.folder);
      map.set(f.folder, []);
    }
    map.get(f.folder)!.push(f);
  }
  return order.map((folder) => ({ folder, items: map.get(folder)! }));
}

export function computeCodeSummary(files: CodeFileEntry[]) {
  let totalBlocks = 0;
  let totalLines = 0;
  for (const f of files) {
    totalBlocks += f.blocks.length;
    totalLines += f.lineCount;
  }
  return {
    totalEntries: files.length,
    totalBlocks,
    totalLines,
  };
}

export function buildMapaCodigoHtmlExport(): string {
  const summary = computeCodeSummary(CODE_FILES);
  const payload = JSON.stringify({
    layers: CODE_LAYERS,
    flows: LIFECYCLE_FLOWS,
    files: CODE_FILES,
    quickGuide: QUICK_CHANGE_GUIDE,
    summary,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Triangul0 · Mapa Completo del Código</title>
    <meta
      name="description"
      content="Guía arquitectónica autónoma de Triangul0: flujos de ejecución, árbol de archivos por capas, bloques con rangos de líneas y mapa rápido de edición."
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
        max-width: 1360px;
        margin: 0 auto;
        padding-inline: 24px;
      }

      /* Topbar */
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
        gap: 24px;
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
        padding-top: 38px;
        padding-bottom: 72px;
      }

      .section-stack > * + * {
        margin-top: 54px;
      }

      section {
        scroll-margin-top: 78px;
      }

      /* Hero */
      .hero {
        border-bottom: 1px solid var(--border);
        padding-bottom: 30px;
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
        color: var(--muted);
      }

      .hero h1 {
        margin-top: 8px;
        font-size: clamp(1.85rem, 3vw, 2.35rem);
        font-weight: 700;
        letter-spacing: -0.02em;
        line-height: 1.15;
        text-wrap: balance;
        max-width: 740px;
      }

      .hero-desc {
        margin: 12px 0 0;
        max-width: 680px;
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
        min-width: 320px;
      }

      .kpi-label {
        font-size: 11px;
        color: var(--muted);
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

      /* Headings & Controls */
      .sec-title {
        font-size: 24px;
        font-weight: 600;
        letter-spacing: -0.015em;
      }

      .sec-subtitle {
        margin: 4px 0 0;
        max-width: 720px;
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

      /* Flows */
      .flow-grid {
        margin-top: 18px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 16px;
      }

      @media (min-width: 640px) {
        .flow-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (min-width: 1024px) {
        .flow-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }

      .flow-card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        min-width: 0;
      }

      .flow-head {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }

      .flow-meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }

      .flow-num {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: 6px;
        background: rgba(59, 130, 246, 0.18);
        border: 1px solid rgba(96, 165, 250, 0.4);
        color: #93c5fd;
        font-size: 12px;
        font-weight: 700;
        flex-shrink: 0;
      }

      .flow-trigger {
        font-size: 11px;
        color: var(--muted);
        background: var(--surface-muted);
        border: 1px solid var(--border);
        border-radius: 5px;
        padding: 2px 8px;
        max-width: 100%;
        overflow-wrap: anywhere;
      }

      .flow-file-btn {
        align-self: flex-start;
        border: 1px solid rgba(96, 165, 250, 0.35);
        background: rgba(30, 41, 59, 0.7);
        color: #93c5fd;
        border-radius: 6px;
        padding: 3px 9px;
        font-size: 11px;
        cursor: pointer;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }

      .flow-file-btn:hover {
        background: rgba(59, 130, 246, 0.2);
        border-color: #60a5fa;
      }

      /* Tree + Inspector Explorer */
      .explorer-top {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      @media (min-width: 1024px) {
        .explorer-top {
          flex-direction: row;
          align-items: flex-end;
          justify-content: space-between;
        }
      }

      .search-box {
        position: relative;
        width: 100%;
        max-width: 390px;
      }

      .search-input {
        width: 100%;
        border: 1px solid var(--border);
        background: var(--surface);
        color: var(--text);
        border-radius: 8px;
        padding: 9px 34px 9px 12px;
        font-size: 13px;
      }

      .search-input::-webkit-search-cancel-button {
        -webkit-appearance: none;
        appearance: none;
        display: none;
      }

      .clear-btn {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        border: 0;
        background: transparent;
        color: var(--muted);
        cursor: pointer;
        font-size: 16px;
        padding: 4px;
      }

      .layer-desc-bar {
        margin-top: 12px;
        padding: 10px 14px;
        border-radius: 8px;
        border: 1px solid var(--border);
        background: var(--surface);
        font-size: 13px;
        color: var(--text-secondary);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
      }

      .explorer-layout {
        margin-top: 18px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 20px;
        align-items: start;
      }

      @media (min-width: 1024px) {
        .explorer-layout {
          grid-template-columns: minmax(310px, 380px) minmax(0, 1fr);
        }
      }

      .tree-panel {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow: hidden;
      }

      .tree-scroll {
        max-height: 720px;
        overflow-y: auto;
        padding: 10px;
      }

      .folder-group + .folder-group {
        margin-top: 14px;
      }

      .folder-label {
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--muted);
      }

      .file-item-btn {
        width: 100%;
        text-align: left;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text);
        border-radius: 8px;
        padding: 9px 10px;
        margin-top: 3px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 3px;
        transition: background-color 0.12s ease, border-color 0.12s ease;
      }

      .file-item-btn:hover {
        background: var(--surface-hover);
      }

      .file-item-btn.active {
        background: rgba(59, 130, 246, 0.16);
        border-color: rgba(96, 165, 250, 0.55);
      }

      .file-item-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .file-path {
        font-size: 12.5px;
        font-weight: 600;
        word-break: break-word;
      }

      .file-lines-badge {
        font-size: 11px;
        color: var(--muted);
        white-space: nowrap;
        flex-shrink: 0;
      }

      .file-meta-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 11px;
        color: var(--muted);
      }

      .layer-dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        flex-shrink: 0;
      }

      /* Detail Inspector */
      .inspector-panel {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 22px 24px;
      }

      .inspector-header {
        border-bottom: 1px solid var(--border);
        padding-bottom: 16px;
      }

      .inspector-badges {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-size: 12px;
      }

      .tag-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 2px 9px;
        border-radius: 6px;
        background: var(--surface-muted);
        border: 1px solid var(--border-strong);
        font-size: 11px;
        color: var(--text-secondary);
      }

      .deps-grid {
        margin-top: 16px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }

      @media (min-width: 768px) {
        .deps-grid {
          grid-template-columns: 1fr 1fr;
        }
      }

      .dep-box {
        background: #0d1526;
        border: 1px solid var(--border);
        border-radius: 9px;
        padding: 12px 14px;
      }

      .dep-list {
        margin-top: 6px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .blocks-heading {
        margin-top: 22px;
        font-size: 15px;
        font-weight: 600;
      }

      .blocks-list {
        margin-top: 12px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .block-card {
        background: #0d1526;
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 14px 16px;
      }

      .block-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .block-lines {
        font-size: 11px;
        font-weight: 600;
        color: #93c5fd;
        background: rgba(59, 130, 246, 0.14);
        border: 1px solid rgba(96, 165, 250, 0.3);
        border-radius: 5px;
        padding: 2px 8px;
        white-space: nowrap;
      }

      .symbols-row {
        margin-top: 8px;
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .symbol-chip {
        font-size: 11px;
        color: #e2e8f0;
        background: var(--surface-muted);
        border: 1px solid var(--border-strong);
        border-radius: 5px;
        padding: 2px 7px;
      }

      /* Quick Change Guide */
      .guide-grid {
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
        color: var(--muted);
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
        <a href="#top" class="font-display brand">Triangul0 · Mapa del Código</a>
        <nav aria-label="Navegación principal" class="nav-links">
          <a href="#flujos">Flujos de Vida</a>
          <a href="#explorador">Árbol y Bloques</a>
          <a href="#guia-edicion">Qué Tocar Si...</a>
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
            <div class="kicker">Arquitectura del Proyecto · Archivo Autónomo de Referencia</div>
            <h1 id="hero-heading">Mapa Completo del Código y Bloques de Ejecución</h1>
            <p class="hero-desc">
              Recorre Triangul0 por capas lógicas, inspecciona cada archivo dividido por bloques con sus rangos de líneas y ubica al instante dónde modificar cualquier mecánica o pantalla.
            </p>
          </div>
          <div class="kpi-strip">
            <div>
              <div class="kpi-label">Archivos / Grupos</div>
              <div class="mono kpi-value" id="kpi-files">${summary.totalEntries}</div>
            </div>
            <div>
              <div class="kpi-label">Bloques</div>
              <div class="mono kpi-value" id="kpi-blocks">${summary.totalBlocks}</div>
            </div>
            <div>
              <div class="kpi-label">Líneas mapeadas</div>
              <div class="mono kpi-value" id="kpi-lines">${summary.totalLines}</div>
            </div>
          </div>
        </div>
        <div id="download-status" role="status" class="status-banner hidden"></div>
      </section>

      <section id="flujos" aria-labelledby="flujos-heading">
        <div>
          <h2 id="flujos-heading" class="sec-title">01. Flujos de Ejecución (Del Arranque al Frame)</h2>
          <p class="sec-subtitle">
            Antes de entrar archivo por archivo, acá ves en qué orden se conectan los módulos durante el login, cada frame a 60 FPS y las reglas del mundo infinito.
          </p>
        </div>
        <div style="margin-top: 16px;">
          <div id="flow-tabs" class="segmented" role="tablist" aria-label="Selector de flujo de ejecución"></div>
        </div>
        <p id="flow-subtitle" style="margin: 12px 0 0; font-size: 14px; color: var(--text-secondary);"></p>
        <div id="flow-steps-grid" class="flow-grid"></div>
      </section>

      <section id="explorador" aria-labelledby="explorador-heading">
        <div class="explorer-top">
          <div>
            <h2 id="explorador-heading" class="sec-title">02. Árbol de Archivos y Bloques Internos</h2>
            <p class="sec-subtitle">
              Elige una capa o escribe en el buscador para filtrar archivos, funciones o bloques de líneas en todo el proyecto a la vez.
            </p>
          </div>
          <div class="search-box">
            <input
              type="search"
              id="code-search"
              class="search-input"
              placeholder="Buscar archivo, función, Bestia, saveRules..."
              aria-label="Buscar en el mapa del código"
            />
            <button type="button" id="code-search-clear" class="clear-btn hidden" aria-label="Limpiar búsqueda">×</button>
          </div>
        </div>

        <div style="margin-top: 16px;">
          <div id="layer-tabs" class="segmented" role="tablist" aria-label="Capas del proyecto"></div>
        </div>
        <div id="layer-desc-bar" class="layer-desc-bar"></div>

        <div class="explorer-layout">
          <aside class="tree-panel" aria-label="Árbol de archivos del proyecto">
            <div id="file-tree-scroll" class="tree-scroll"></div>
          </aside>
          <div id="file-inspector" class="inspector-panel" data-testid="file-inspector" aria-live="polite"></div>
        </div>
      </section>

      <section id="guia-edicion" aria-labelledby="guia-heading">
        <div>
          <h2 id="guia-heading" class="sec-title">03. Guía Rápida: Qué Tocar Si Querés Cambiar...</h2>
          <p class="sec-subtitle">
            Atajos directos por intención para ir sin rodeos al archivo y bloque exacto según lo que quieras ajustar.
          </p>
        </div>
        <div id="quick-guide-grid" class="guide-grid"></div>
      </section>
    </main>

    <footer>
      <div class="container footer-inner">
        <div>Triangul0 · Mapa de arquitectura y bloques de código para referencia diaria.</div>
        <div>
          <button type="button" id="download-html-footer" class="link-btn">Descargar HTML solo</button>
        </div>
      </div>
    </footer>

    <script>
      (function () {
        var CLEAN_DOCUMENT_HTML = '<!doctype html>\\n' + document.documentElement.outerHTML;
        var DATA = ${payload};

        var state = {
          flowId: DATA.flows[0].id,
          layer: 'all',
          searchQuery: '',
          selectedFileId: 'public_gameFunctions_js'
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

        function getLayerInfo(layerId) {
          for (var i = 0; i < DATA.layers.length; i++) {
            if (DATA.layers[i].id === layerId) return DATA.layers[i];
          }
          return DATA.layers[0];
        }

        function findFileByPathOrId(pathOrId) {
          for (var i = 0; i < DATA.files.length; i++) {
            var f = DATA.files[i];
            if (f.id === pathOrId || f.path === pathOrId || f.path.indexOf(pathOrId) !== -1) {
              return f;
            }
          }
          return null;
        }

        function jumpToFile(pathOrId) {
          var target = findFileByPathOrId(pathOrId);
          if (!target) return;
          state.searchQuery = '';
          document.getElementById('code-search').value = '';
          state.layer = target.layer;
          state.selectedFileId = target.id;
          renderExplorer();
          var el = document.getElementById('explorador');
          if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth' });
        }

        function renderFlows() {
          var tabsEl = document.getElementById('flow-tabs');
          tabsEl.innerHTML = DATA.flows.map(function (f) {
            var active = f.id === state.flowId;
            return '<button type="button" role="tab" aria-selected="' + active + '" class="seg-btn' + (active ? ' active' : '') + '" data-flow-id="' + esc(f.id) + '">' + esc(f.title) + '</button>';
          }).join('');

          var activeFlow = DATA.flows.find(function (f) { return f.id === state.flowId; }) || DATA.flows[0];
          document.getElementById('flow-subtitle').textContent = activeFlow.subtitle;

          document.getElementById('flow-steps-grid').innerHTML = activeFlow.steps.map(function (s) {
            return '<article class="flow-card">' +
              '<div class="flow-head">' +
                '<span class="mono flow-num">' + s.stepNumber + '</span>' +
                '<h3 style="font-size:15px;font-weight:600;line-height:1.3;">' + esc(s.title) + '</h3>' +
              '</div>' +
              '<div class="flow-meta">' +
                '<button type="button" class="mono flow-file-btn" data-jump-file="' + esc(s.filePath) + '" aria-label="Inspeccionar ' + esc(s.filePath) + '">' + esc(s.filePath) + '</button>' +
                '<span class="mono flow-trigger">' + esc(s.trigger) + '</span>' +
              '</div>' +
              '<p style="margin:0;font-size:13px;color:var(--text-secondary);line-height:1.55;">' + esc(s.detail) + '</p>' +
            '</article>';
          }).join('');
        }

        function renderExplorer() {
          var q = norm(state.searchQuery);
          var isSearching = q.length > 0;
          document.getElementById('code-search-clear').classList.toggle('hidden', !isSearching);

          var tabsHtml = '<button type="button" role="tab" aria-selected="' + (!isSearching && state.layer === 'all') + '" class="seg-btn' + (!isSearching && state.layer === 'all' ? ' active' : '') + '" data-layer="all">Todas las capas (' + DATA.files.length + ')</button>';
          tabsHtml += DATA.layers.map(function (l) {
            var count = DATA.files.filter(function (f) { return f.layer === l.id; }).length;
            var active = !isSearching && state.layer === l.id;
            return '<button type="button" role="tab" aria-selected="' + active + '" class="seg-btn' + (active ? ' active' : '') + '" data-layer="' + esc(l.id) + '">' + esc(l.shortTitle) + ' (' + count + ')</button>';
          }).join('');
          document.getElementById('layer-tabs').innerHTML = tabsHtml;

          var filtered = DATA.files.filter(function (f) {
            if (!isSearching && state.layer !== 'all' && f.layer !== state.layer) return false;
            if (!q) return true;
            var parts = [f.path, f.folder, f.role].concat(f.uses, f.usedBy);
            f.blocks.forEach(function (b) {
              parts.push(b.lines, b.title, b.description);
              parts = parts.concat(b.symbols);
            });
            return parts.map(norm).join(' ').indexOf(q) !== -1;
          });

          var descBar = document.getElementById('layer-desc-bar');
          if (isSearching) {
            descBar.innerHTML = '<span>Buscando en todo el repositorio: <strong>' + esc(state.searchQuery) + '</strong></span><span class="mono">' + filtered.length + ' coincidencia(s)</span>';
          } else if (state.layer === 'all') {
            descBar.innerHTML = '<span>Vista completa del árbol de archivos agrupada por carpetas reales del proyecto.</span><span class="mono">' + filtered.length + ' entradas</span>';
          } else {
            var lInfo = getLayerInfo(state.layer);
            descBar.innerHTML = '<span>' + esc(lInfo.description) + '</span><span class="mono">' + filtered.length + ' entradas</span>';
          }

          var treeEl = document.getElementById('file-tree-scroll');
          var inspectorEl = document.getElementById('file-inspector');

          if (!filtered.length) {
            treeEl.innerHTML = '<div style="padding:28px;text-align:center;font-size:13px;color:var(--muted);">No se encontraron archivos para “' + esc(state.searchQuery) + '”.</div>';
            inspectorEl.innerHTML = '<div style="padding:24px;text-align:center;"><p style="margin:0;font-size:14px;font-weight:600;">Sin coincidencias</p><p style="margin:6px 0 0;font-size:12px;color:var(--muted);">Probá con términos como shipEffectsLogic, saveRules, weaponSystem, violetBeast o regionSystem.</p><button type="button" id="reset-search-empty" class="btn-primary" style="margin-top:14px;">Ver todos los archivos</button></div>';
            document.getElementById('reset-search-empty').addEventListener('click', function () {
              state.searchQuery = '';
              document.getElementById('code-search').value = '';
              renderExplorer();
            });
            return;
          }

          var selected = filtered.find(function (f) { return f.id === state.selectedFileId; }) || filtered[0];
          state.selectedFileId = selected.id;

          var folderOrder = [];
          var byFolder = {};
          filtered.forEach(function (f) {
            if (!byFolder[f.folder]) {
              folderOrder.push(f.folder);
              byFolder[f.folder] = [];
            }
            byFolder[f.folder].push(f);
          });

          treeEl.innerHTML = folderOrder.map(function (folder) {
            var itemsHtml = byFolder[folder].map(function (f) {
              var lInfo = getLayerInfo(f.layer);
              var isAct = f.id === selected.id;
              return '<button type="button" class="file-item-btn' + (isAct ? ' active' : '') + '" data-file-id="' + esc(f.id) + '" aria-pressed="' + isAct + '">' +
                '<div class="file-item-top">' +
                  '<span class="mono file-path">' + esc(f.path) + '</span>' +
                  '<span class="mono file-lines-badge">' + f.lineCount + ' L</span>' +
                '</div>' +
                '<div class="file-meta-row">' +
                  '<span class="layer-dot" style="background:' + esc(lInfo.accentHex) + ';"></span>' +
                  '<span>' + esc(lInfo.shortTitle) + ' · ' + f.blocks.length + ' bloque(s)</span>' +
                '</div>' +
              '</button>';
            }).join('');
            return '<div class="folder-group"><div class="mono folder-label">' + esc(folder) + '</div>' + itemsHtml + '</div>';
          }).join('');

          var selLayer = getLayerInfo(selected.layer);
          var usesHtml = selected.uses.length
            ? selected.uses.map(function (u) { return '<span class="mono symbol-chip">' + esc(u) + '</span>'; }).join('')
            : '<span style="font-size:12px;color:var(--muted);">Sin dependencias internas</span>';
          var usedByHtml = selected.usedBy.length
            ? selected.usedBy.map(function (u) { return '<span class="mono symbol-chip">' + esc(u) + '</span>'; }).join('')
            : '<span style="font-size:12px;color:var(--muted);">Punto de entrada independiente</span>';

          var blocksHtml = selected.blocks.map(function (b) {
            var syms = b.symbols.map(function (sym) {
              return '<span class="mono symbol-chip">' + esc(sym) + '</span>';
            }).join('');
            return '<article class="block-card">' +
              '<div class="block-head">' +
                '<h4 style="margin:0;font-size:15px;font-weight:600;">' + esc(b.title) + '</h4>' +
                '<span class="mono block-lines">' + esc(b.lines) + '</span>' +
              '</div>' +
              '<p style="margin:8px 0 0;font-size:13.5px;color:var(--text-secondary);line-height:1.55;">' + esc(b.description) + '</p>' +
              '<div class="symbols-row">' + syms + '</div>' +
            '</article>';
          }).join('');

          inspectorEl.innerHTML =
            '<div class="inspector-header">' +
              '<div class="inspector-badges">' +
                '<span class="tag-chip"><span class="layer-dot" style="background:' + esc(selLayer.accentHex) + ';"></span>' + esc(selLayer.title) + '</span>' +
                '<span class="mono tag-chip">' + selected.lineCount + ' líneas</span>' +
                '<span class="mono tag-chip">' + selected.blocks.length + ' bloques</span>' +
              '</div>' +
              '<h3 class="mono" style="margin-top:10px;font-size:19px;font-weight:700;word-break:break-word;">' + esc(selected.path) + '</h3>' +
              '<p style="margin:8px 0 0;font-size:14px;color:var(--text-secondary);line-height:1.6;">' + esc(selected.role) + '</p>' +
            '</div>' +
            '<div class="deps-grid">' +
              '<div class="dep-box">' +
                '<div style="font-size:11px;font-weight:600;color:var(--muted);text-transform:uppercase;">Usa / Importa</div>' +
                '<div class="dep-list">' + usesHtml + '</div>' +
              '</div>' +
              '<div class="dep-box">' +
                '<div style="font-size:11px;font-weight:600;color:var(--muted);text-transform:uppercase;">Usado por</div>' +
                '<div class="dep-list">' + usedByHtml + '</div>' +
              '</div>' +
            '</div>' +
            '<h4 class="blocks-heading">Bloques Internos de Código</h4>' +
            '<div class="blocks-list">' + blocksHtml + '</div>';
        }

        function renderQuickGuide() {
          var q = norm(state.searchQuery);
          var list = !q ? DATA.quickGuide : DATA.quickGuide.filter(function (g) {
            var hay = [g.intent, g.category, g.primaryFile, g.blockHint, g.note].concat(g.relatedFiles).map(norm).join(' ');
            return hay.indexOf(q) !== -1;
          });

          if (!list.length) {
            document.getElementById('quick-guide-grid').innerHTML = '<div class="card" style="font-size:13px;color:var(--muted);">No hay atajos que coincidan con la búsqueda actual.</div>';
            return;
          }

          document.getElementById('quick-guide-grid').innerHTML = list.map(function (g) {
            var rels = g.relatedFiles.map(function (r) {
              return '<span class="mono symbol-chip">' + esc(r) + '</span>';
            }).join('');
            return '<article class="card">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
                '<span class="tag-chip">' + esc(g.category) + '</span>' +
                '<button type="button" class="mono flow-file-btn" data-jump-file="' + esc(g.primaryFile) + '">Ir a ' + esc(g.primaryFile) + '</button>' +
              '</div>' +
              '<h3 style="margin-top:10px;font-size:16px;font-weight:600;line-height:1.35;">' + esc(g.intent) + '</h3>' +
              '<div style="margin-top:8px;font-size:12px;color:#93c5fd;">Bloques clave: <span class="mono">' + esc(g.blockHint) + '</span></div>' +
              '<p style="margin:8px 0 0;font-size:13px;color:var(--text-secondary);line-height:1.55;">' + esc(g.note) + '</p>' +
              '<div class="symbols-row" style="margin-top:10px;">' + rels + '</div>' +
            '</article>';
          }).join('');
        }

        function downloadStandaloneCopy() {
          var blob = new Blob([CLEAN_DOCUMENT_HTML], { type: 'text/html;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'Triangul0_Mapa_Codigo.html';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          var statusEl = document.getElementById('download-status');
          statusEl.textContent = 'Descargado como Triangul0_Mapa_Codigo.html (archivo único autónomo offline).';
          statusEl.classList.remove('hidden');
        }

        document.getElementById('flow-tabs').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-flow-id]');
          if (!btn) return;
          state.flowId = btn.getAttribute('data-flow-id');
          renderFlows();
        });

        document.body.addEventListener('click', function (e) {
          var jumpBtn = e.target.closest('[data-jump-file]');
          if (jumpBtn) {
            jumpToFile(jumpBtn.getAttribute('data-jump-file'));
          }
        });

        document.getElementById('layer-tabs').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-layer]');
          if (!btn) return;
          state.searchQuery = '';
          document.getElementById('code-search').value = '';
          state.layer = btn.getAttribute('data-layer');
          renderExplorer();
          renderQuickGuide();
        });

        document.getElementById('file-tree-scroll').addEventListener('click', function (e) {
          var btn = e.target.closest('[data-file-id]');
          if (!btn) return;
          state.selectedFileId = btn.getAttribute('data-file-id');
          renderExplorer();
        });

        document.getElementById('code-search').addEventListener('input', function (e) {
          state.searchQuery = e.target.value;
          renderExplorer();
          renderQuickGuide();
        });

        document.getElementById('code-search-clear').addEventListener('click', function () {
          state.searchQuery = '';
          document.getElementById('code-search').value = '';
          renderExplorer();
          renderQuickGuide();
        });

        document.getElementById('download-html-top').addEventListener('click', downloadStandaloneCopy);
        document.getElementById('download-html-footer').addEventListener('click', downloadStandaloneCopy);

        renderFlows();
        renderExplorer();
        renderQuickGuide();
      })();
    </script>
  </body>
</html>`;
}
