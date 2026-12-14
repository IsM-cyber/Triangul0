import {
  ARCHITECTURE_REFACTORS,
  COOP_SYNERGIES,
  MULTIPLAYER_MODES,
  PHASE_FILTERS,
  ROADMAP_TASKS,
  SOCKET_PACKETS,
  type PhaseFilterId,
  type RoadmapTask,
} from './multijugadorPlanData.ts';

export function filterRoadmapTasks(
  tasks: RoadmapTask[],
  phase: PhaseFilterId
): RoadmapTask[] {
  if (phase === 'all') return tasks;
  return tasks.filter((t) => t.phase === phase);
}

export function computeRoadmapStats(
  tasks: RoadmapTask[],
  checkedIds: ReadonlySet<string> = new Set()
) {
  let completed = 0;
  let safeIn1P = 0;
  for (const task of tasks) {
    if (checkedIds.has(task.id)) completed += 1;
    if (task.safeTodayIn1P) safeIn1P += 1;
  }
  return {
    total: tasks.length,
    completed,
    safeIn1P,
    percent: tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0,
  };
}

export function toggleTaskChecked(
  checkedIds: ReadonlySet<string>,
  taskId: string
): Set<string> {
  const next = new Set(checkedIds);
  if (next.has(taskId)) {
    next.delete(taskId);
  } else {
    next.add(taskId);
  }
  return next;
}

export function buildMultijugadorHtmlExport(): string {
  const payload = JSON.stringify({
    modes: MULTIPLAYER_MODES,
    refactors: ARCHITECTURE_REFACTORS,
    phaseFilters: PHASE_FILTERS,
    tasks: ROADMAP_TASKS,
    packets: SOCKET_PACKETS,
    synergies: COOP_SYNERGIES,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Triangul0 · Blueprint Multijugador</title>
    <meta
      name="description"
      content="Documento técnico y de diseño autónomo para el futuro modo multijugador de Triangul0: comparativa de modos, refactors del motor, fases y protocolo WebSocket."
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
        --emerald: #10b981;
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
        line-height: 1.55;
        -webkit-font-smoothing: antialiased;
        overflow-x: hidden;
      }

      h1, h2, h3, .font-display {
        font-family: 'Outfit', system-ui, -apple-system, 'Segoe UI', sans-serif;
        margin: 0;
      }

      .mono {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-variant-numeric: tabular-nums;
      }

      code.inline-code {
        font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.9em;
        background: var(--surface-muted);
        border: 1px solid var(--border-strong);
        border-radius: 5px;
        padding: 1px 5px;
        color: #93c5fd;
        overflow-wrap: anywhere;
      }

      a {
        color: inherit;
        text-decoration: none;
      }

      button, input {
        font-family: inherit;
      }

      .container {
        max-width: 1320px;
        margin: 0 auto;
        padding-inline: 16px;
      }

      @media (min-width: 640px) {
        .container {
          padding-inline: 24px;
        }
      }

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
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px 16px;
        padding-block: 12px;
      }

      .brand {
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.01em;
        min-width: 0;
      }

      @media (min-width: 640px) {
        .brand {
          font-size: 16px;
        }
      }

      .nav-links {
        display: none;
        align-items: center;
        gap: 22px;
        font-size: 14px;
        font-weight: 500;
        color: var(--muted);
      }

      @media (min-width: 860px) {
        .nav-links {
          display: flex;
        }
      }

      .nav-links a {
        white-space: nowrap;
        transition: color 0.15s ease;
      }

      .nav-links a:hover {
        color: var(--text);
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .btn-primary,
      .btn-secondary {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
        flex-shrink: 0;
        border-radius: 8px;
        padding: 8px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.15s ease, border-color 0.15s ease;
      }

      .btn-primary {
        border: 0;
        background: var(--accent);
        color: #ffffff;
      }

      .btn-primary:hover {
        background: var(--accent-hover);
      }

      .btn-secondary {
        border: 1px solid var(--border-strong);
        background: var(--surface-muted);
        color: var(--text-secondary);
      }

      .btn-secondary:hover {
        background: var(--surface-hover);
        color: var(--text);
      }

      button:focus-visible,
      a:focus-visible,
      input:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }

      main {
        padding-top: 38px;
        padding-bottom: 72px;
      }

      .section-stack > * + * {
        margin-top: 52px;
      }

      section {
        scroll-margin-top: 80px;
      }

      .hero {
        border-bottom: 1px solid var(--border);
        padding-bottom: 28px;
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
        font-weight: 600;
        color: #60a5fa;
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
        max-width: 680px;
        font-size: 15px;
        color: var(--muted);
      }

      .kpi-strip {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 12px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 14px 16px;
        width: 100%;
        min-width: 0;
      }

      @media (min-width: 1024px) {
        .kpi-strip {
          width: auto;
          min-width: 340px;
          gap: 16px;
          padding: 16px 20px;
        }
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

      .sec-head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
      }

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

      /* Modes grid */
      .modes-grid {
        margin-top: 18px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 16px;
      }

      @media (min-width: 920px) {
        .modes-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }

      .card {
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 18px 20px;
        min-width: 0;
      }

      .card-recommended {
        border-color: rgba(16, 185, 129, 0.55);
        background: linear-gradient(180deg, rgba(16, 185, 129, 0.08) 0%, var(--surface) 45%);
      }

      .mode-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 10px;
      }

      .mode-tag {
        font-size: 11px;
        font-weight: 600;
        color: #94a3b8;
        margin-bottom: 4px;
      }

      .card-recommended .mode-tag {
        color: #34d399;
      }

      .mode-title {
        font-size: 18px;
        font-weight: 600;
        line-height: 1.25;
      }

      .mode-metrics {
        margin-top: 10px;
        display: flex;
        gap: 14px;
        font-size: 12px;
        color: var(--text-secondary);
      }

      .mode-summary {
        margin: 12px 0 0;
        font-size: 13.5px;
        color: var(--text-secondary);
      }

      .sub-label {
        margin: 14px 0 6px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: var(--muted);
      }

      .compact-list {
        margin: 0;
        padding-left: 16px;
        font-size: 13px;
        color: var(--text-secondary);
      }

      .compact-list li + li {
        margin-top: 4px;
      }

      .balance-note {
        margin-top: 14px;
        padding-top: 10px;
        border-top: 1px solid var(--border);
        font-size: 12.5px;
        color: var(--muted);
      }

      /* Refactors */
      .refactor-list {
        margin-top: 18px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }

      @media (min-width: 900px) {
        .refactor-list {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      .refactor-top {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
      }

      .refactor-title {
        font-size: 16px;
        font-weight: 600;
      }

      .complexity {
        font-size: 11px;
        font-weight: 600;
        color: #fbbf24;
        flex-shrink: 0;
      }

      .complexity.media {
        color: #60a5fa;
      }

      .file-strip {
        margin-top: 8px;
        font-size: 11.5px;
        color: #93c5fd;
        overflow-wrap: anywhere;
      }

      .compare-cols {
        margin-top: 12px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 10px;
      }

      .state-box {
        background: var(--surface-muted);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 10px 12px;
        font-size: 12.5px;
        color: var(--text-secondary);
      }

      .state-box strong {
        display: block;
        font-size: 11px;
        color: var(--muted);
        margin-bottom: 3px;
      }

      /* Phase tabs & interactive checklist */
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
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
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
      }

      .tasks-grid {
        margin-top: 16px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 12px;
      }

      .task-item {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 10px;
        padding: 14px 16px;
        transition: border-color 0.15s ease, opacity 0.15s ease;
      }

      .task-item.done {
        border-color: rgba(16, 185, 129, 0.45);
        opacity: 0.78;
      }

      .task-checkbox {
        margin-top: 3px;
        width: 18px;
        height: 18px;
        accent-color: var(--emerald);
        cursor: pointer;
        flex-shrink: 0;
      }

      .task-label {
        cursor: pointer;
        display: block;
        flex: 1;
        min-width: 0;
      }

      .task-meta {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        font-size: 11px;
        color: var(--muted);
        margin-bottom: 3px;
      }

      .task-phase {
        color: #60a5fa;
        font-weight: 600;
      }

      .task-safe {
        color: #34d399;
        font-weight: 600;
      }

      .task-title {
        font-size: 15px;
        font-weight: 600;
        color: var(--text);
      }

      .task-item.done .task-title {
        text-decoration: line-through;
        color: var(--muted);
      }

      .task-detail {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--text-secondary);
      }

      .task-files {
        margin-top: 6px;
        font-size: 11.5px;
        color: var(--muted);
      }

      /* Table */
      .table-wrap {
        margin-top: 16px;
        border: 1px solid var(--border);
        border-radius: 12px;
        overflow-x: auto;
        background: var(--surface);
      }

      table {
        width: 100%;
        border-collapse: collapse;
        min-width: 680px;
        font-size: 13px;
      }

      th, td {
        text-align: left;
        padding: 12px 14px;
        border-bottom: 1px solid var(--border);
        vertical-align: top;
      }

      th {
        background: var(--surface-muted);
        font-size: 11.5px;
        font-weight: 600;
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }

      tr:last-child td {
        border-bottom: 0;
      }

      .dir-in {
        color: #93c5fd;
        font-weight: 600;
      }

      .dir-out {
        color: #34d399;
        font-weight: 600;
      }

      /* Synergies */
      .synergy-grid {
        margin-top: 18px;
        display: grid;
        grid-template-columns: 1fr;
        gap: 14px;
      }

      @media (min-width: 720px) {
        .synergy-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      .syn-hook {
        margin-top: 4px;
        font-size: 12px;
        font-weight: 600;
        color: #60a5fa;
      }

      .syn-text {
        margin: 8px 0 0;
        font-size: 13px;
        color: var(--text-secondary);
      }

      footer {
        margin-top: 56px;
        padding-top: 20px;
        border-top: 1px solid var(--border);
        font-size: 12.5px;
        color: var(--muted);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 12px;
      }
    </style>
  </head>
  <body>
    <header class="topbar">
      <div class="container topbar-inner">
        <div class="brand">Triangul0 · Blueprint Multijugador</div>
        <nav class="nav-links" aria-label="Secciones">
          <a href="#modos">Modos</a>
          <a href="#arquitectura">Arquitectura</a>
          <a href="#fases">Fases</a>
          <a href="#protocolo">Protocolo Red</a>
          <a href="#sinergias">Sinergias Co-op</a>
        </nav>
        <button id="btn-download" class="btn-primary" type="button">
          Descargar HTML
        </button>
      </div>
    </header>

    <main class="container section-stack">
      <section class="hero">
        <div class="hero-row">
          <div>
            <div class="kicker">Hoja de Ruta Reservada · Single-Player First</div>
            <h1>Diseño e Ingeniería para llevar Triangul0 a Multijugador</h1>
            <p class="hero-desc">
              Documento autónomo para consultar más adelante cuando termines de pulir la experiencia individual.
              Mapea los cambios reales sobre tu código actual, la comparativa de modos y un checklist interactivo paso a paso.
            </p>
          </div>
          <div class="kpi-strip" aria-label="Resumen de plan">
            <div>
              <div class="kpi-label">Enfoque elegido</div>
              <div class="kpi-value">Co-op 2–4</div>
            </div>
            <div>
              <div class="kpi-label">Prep. sin romper 1P</div>
              <div id="kpi-safe" class="kpi-value mono">2 tareas</div>
            </div>
            <div>
              <div class="kpi-label">Checklist guardado</div>
              <div id="kpi-progress" class="kpi-value mono">0%</div>
            </div>
          </div>
        </div>
      </section>

      <section id="modos">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">1. Comparativa de Modos de Juego</h2>
            <p class="sec-subtitle">
              Evaluación de cómo encaja cada formato con las armas actuales, el mapa infinito por regiones 600×600 y la nueva Base de Recarga de Exonaves.
            </p>
          </div>
        </div>
        <div id="modes-grid" class="modes-grid"></div>
      </section>

      <section id="arquitectura">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">2. Cambios Reales Necesarios en el Código</h2>
            <p class="sec-subtitle">
              Mapeo exacto entre el estado actual de un solo jugador y la arquitectura desacoplada cliente-servidor.
            </p>
          </div>
        </div>
        <div id="refactor-list" class="refactor-list"></div>
      </section>

      <section id="fases">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">3. Plan por Fases (Checklist Interactivo)</h2>
            <p class="sec-subtitle">
              Podés ir marcando tareas cuando decidas arrancarlo; tu progreso se guarda localmente en este navegador.
            </p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
            <div id="phase-tabs" class="segmented" role="tablist" aria-label="Filtrar por fase"></div>
            <button id="btn-reset-checks" class="btn-secondary" type="button">
              Reiniciar marcas
            </button>
          </div>
        </div>
        <div id="tasks-grid" class="tasks-grid"></div>
      </section>

      <section id="protocolo">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">4. Protocolo WebSocket Propuesto</h2>
            <p class="sec-subtitle">
              Mensajes mínimos entre cliente y servidor para mantener el juego ágil a 60 FPS visuales sin saturar red.
            </p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dir.</th>
                <th>Evento</th>
                <th>Frecuencia</th>
                <th>Payload Clave</th>
                <th>Propósito</th>
              </tr>
            </thead>
            <tbody id="packets-tbody"></tbody>
          </table>
        </div>
      </section>

      <section id="sinergias">
        <div class="sec-head">
          <div>
            <h2 class="sec-title">5. Ideas de Jugabilidad Exclusivas Co-op</h2>
            <p class="sec-subtitle">
              Mecánicas que nacen de cruzar las bestias, el aislamiento BFS, la exonave y las bases múltiples en equipo.
            </p>
          </div>
        </div>
        <div id="synergy-grid" class="synergy-grid"></div>
      </section>

      <footer>
        <span>Triangul0 · Blueprint Multijugador (Documento Autónomo Offline)</span>
        <span>Modo individual intacto mientras se mantenga en reserva</span>
      </footer>
    </main>

    <script id="mp-plan-data" type="application/json">${payload}</script>
    <script>
      (function () {
        var STORAGE_KEY = 'triangul0_mp_plan_v1';
        var raw = document.getElementById('mp-plan-data').textContent;
        var data = JSON.parse(raw);

        var activePhase = 'all';
        var checkedSet = new Set();
        try {
          var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
          if (Array.isArray(saved)) {
            saved.forEach(function (id) { checkedSet.add(String(id)); });
          }
        } catch (_err) {}

        function persistChecks() {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(checkedSet)));
          } catch (_err) {}
        }

        function esc(value) {
          return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
        }

        function fmt(value) {
          return esc(value).replace(new RegExp('\\x60([^\\x60]+)\\x60', 'g'), '<code class="inline-code">$1</code>');
        }

        function renderModes() {
          var el = document.getElementById('modes-grid');
          el.innerHTML = data.modes.map(function (m) {
            return '<article class="card ' + (m.recommended ? 'card-recommended' : '') + '">' +
              '<div class="mode-tag">' + fmt(m.tag) + '</div>' +
              '<div class="mode-header">' +
                '<h3 class="mode-title">' + fmt(m.title) + '</h3>' +
              '</div>' +
              '<div class="mode-metrics mono">' +
                '<span>Jugadores: ' + esc(m.players) + '</span>' +
                '<span>' + esc(m.fitScore) + '</span>' +
              '</div>' +
              '<p class="mode-summary">' + fmt(m.summary) + '</p>' +
              '<div class="sub-label">A favor</div>' +
              '<ul class="compact-list">' + m.pros.map(function (p) { return '<li>' + fmt(p) + '</li>'; }).join('') + '</ul>' +
              '<div class="sub-label">Consideraciones</div>' +
              '<ul class="compact-list">' + m.cons.map(function (c) { return '<li>' + fmt(c) + '</li>'; }).join('') + '</ul>' +
              '<div class="balance-note"><strong>Balance:</strong> ' + fmt(m.balanceImpact) + '</div>' +
            '</article>';
          }).join('');
        }

        function renderRefactors() {
          var el = document.getElementById('refactor-list');
          el.innerHTML = data.refactors.map(function (r) {
            return '<article class="card">' +
              '<div class="refactor-top">' +
                '<h3 class="refactor-title">' + fmt(r.area) + '</h3>' +
                '<span class="complexity ' + (r.complexity === 'Media' ? 'media' : '') + '">' + esc(r.complexity) + '</span>' +
              '</div>' +
              '<div class="file-strip mono">' + esc(r.currentFiles.join(' · ')) + '</div>' +
              '<div class="compare-cols">' +
                '<div class="state-box"><strong>Estado actual</strong>' + fmt(r.currentState) + '</div>' +
                '<div class="state-box"><strong>Diseño objetivo</strong>' + fmt(r.targetDesign) + '</div>' +
              '</div>' +
            '</article>';
          }).join('');
        }

        function renderPhaseTabs() {
          var tabs = document.getElementById('phase-tabs');
          tabs.innerHTML = data.phaseFilters.map(function (pf) {
            var cls = pf.id === activePhase ? 'seg-btn active' : 'seg-btn';
            var sel = pf.id === activePhase ? 'true' : 'false';
            return '<button type="button" role="tab" aria-selected="' + sel + '" class="' + cls + '" data-phase="' + esc(pf.id) + '">' + esc(pf.label) + '</button>';
          }).join('');
          tabs.querySelectorAll('button').forEach(function (btn) {
            btn.addEventListener('click', function () {
              activePhase = btn.getAttribute('data-phase') || 'all';
              renderPhaseTabs();
              renderTasks();
            });
          });
        }

        function updateKpis() {
          var safeCount = data.tasks.filter(function (t) { return t.safeTodayIn1P; }).length;
          var pct = data.tasks.length ? Math.round((checkedSet.size / data.tasks.length) * 100) : 0;
          document.getElementById('kpi-safe').textContent = safeCount + ' tareas';
          document.getElementById('kpi-progress').textContent = pct + '% (' + checkedSet.size + '/' + data.tasks.length + ')';
        }

        function renderTasks() {
          var grid = document.getElementById('tasks-grid');
          var visible = activePhase === 'all'
            ? data.tasks
            : data.tasks.filter(function (t) { return t.phase === activePhase; });
          grid.innerHTML = visible.map(function (t) {
            var checked = checkedSet.has(t.id);
            var cid = 'chk_' + t.id;
            return '<div class="task-item ' + (checked ? 'done' : '') + '">' +
              '<input id="' + esc(cid) + '" type="checkbox" class="task-checkbox" data-task="' + esc(t.id) + '"' + (checked ? ' checked' : '') + ' />' +
              '<label class="task-label" for="' + esc(cid) + '">' +
                '<div class="task-meta">' +
                  '<span class="task-phase">' + esc(t.phaseLabel) + '</span>' +
                  (t.safeTodayIn1P ? '<span class="task-safe">Compatible hoy en 1P</span>' : '') +
                '</div>' +
                '<div class="task-title">' + fmt(t.title) + '</div>' +
                '<p class="task-detail">' + fmt(t.detail) + '</p>' +
                '<div class="task-files mono">' + esc(t.filesHint) + '</div>' +
              '</label>' +
            '</div>';
          }).join('');

          grid.querySelectorAll('.task-checkbox').forEach(function (box) {
            box.addEventListener('change', function () {
              var id = box.getAttribute('data-task');
              if (!id) return;
              if (box.checked) checkedSet.add(id);
              else checkedSet.delete(id);
              persistChecks();
              updateKpis();
              var row = box.closest('.task-item');
              if (row) row.classList.toggle('done', box.checked);
            });
          });
        }

        function renderPackets() {
          var tbody = document.getElementById('packets-tbody');
          tbody.innerHTML = data.packets.map(function (p) {
            var dirCls = p.direction === 'C→S' ? 'dir-in' : 'dir-out';
            return '<tr>' +
              '<td class="mono ' + dirCls + '">' + esc(p.direction) + '</td>' +
              '<td class="mono">' + esc(p.event) + '</td>' +
              '<td class="mono">' + esc(p.rate) + '</td>' +
              '<td class="mono">' + esc(p.payloadSummary) + '</td>' +
              '<td>' + fmt(p.purpose) + '</td>' +
            '</tr>';
          }).join('');
        }

        function renderSynergies() {
          var grid = document.getElementById('synergy-grid');
          grid.innerHTML = data.synergies.map(function (s) {
            return '<article class="card">' +
              '<h3 class="mode-title">' + esc(s.title) + '</h3>' +
              '<div class="syn-hook">' + esc(s.hook) + '</div>' +
              '<p class="syn-text">' + esc(s.mechanic) + '</p>' +
            '</article>';
          }).join('');
        }

        document.getElementById('btn-reset-checks').addEventListener('click', function () {
          checkedSet.clear();
          persistChecks();
          updateKpis();
          renderTasks();
        });

        document.getElementById('btn-download').addEventListener('click', function () {
          var htmlContent = '<!doctype html>\\n' + document.documentElement.outerHTML;
          var blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'Triangul0_Multijugador.html';
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
        });

        renderModes();
        renderRefactors();
        renderPhaseTabs();
        updateKpis();
        renderTasks();
        renderPackets();
        renderSynergies();
      })();
    </script>
  </body>
</html>
`;
}
