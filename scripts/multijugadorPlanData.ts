export type MultiplayerModeId = 'coop-rooms' | 'persistent-world' | 'pvp-arena';
export type PhaseFilterId = 'all' | 'phase-0' | 'phase-1' | 'phase-2' | 'phase-3';

export interface MultiplayerModeOption {
  id: MultiplayerModeId;
  title: string;
  tag: string;
  recommended: boolean;
  accentHex: string;
  players: string;
  fitScore: string;
  summary: string;
  pros: string[];
  cons: string[];
  balanceImpact: string;
}

export interface ArchitectureRefactorTarget {
  id: string;
  area: string;
  currentFiles: string[];
  currentState: string;
  targetDesign: string;
  complexity: 'Alta' | 'Media';
  prerequisiteFor: string;
}

export interface RoadmapTask {
  id: string;
  phase: Exclude<PhaseFilterId, 'all'>;
  phaseLabel: string;
  title: string;
  detail: string;
  filesHint: string;
  safeTodayIn1P: boolean;
}

export interface SocketPacketSpec {
  direction: 'C→S' | 'S→C';
  event: string;
  rate: string;
  payloadSummary: string;
  purpose: string;
}

export interface CoopSynergyIdea {
  id: string;
  title: string;
  hook: string;
  mechanic: string;
}

export const MULTIPLAYER_MODES: MultiplayerModeOption[] = [
  {
    id: 'coop-rooms',
    title: 'Cooperativo por Salas (2–4 jugadores)',
    tag: 'Recomendado · Menor fricción',
    recommended: true,
    accentHex: '#10b981',
    players: '2 – 4',
    fitScore: 'Encaje 95%',
    summary:
      'Salas privadas por código corto sobre la misma semilla procedural. Todos exploran, rompen ladrillos, recargan en bases compartidas y enfrentan las mismas hordas.',
    pros: [
      'Conserva intacto el balance actual de las 7 armas (Contact a Minigun) contra las bestias.',
      'La mecánica de rescate ante encierro BFS, Turbo Negro y exonave transformada en nueva base brilla jugando en equipo.',
      'Permite iterar primero en memoria sin complicar el esquema actual de cuentas individuales.',
    ],
    cons: [
      'Requiere que al menos la simulación de enemigos, proyectiles y muros corra en el servidor (o host).',
      'Si el mapa crece con 4 jugadores muy separados, hay que activar la unión de sus regiones 5×5.',
    ],
    balanceImpact:
      'Ajustar levemente escalado de vida/cuota de Fucsias, Verdes y Violetas según cantidad de jugadores activos en la región.',
  },
  {
    id: 'persistent-world',
    title: 'Mundo Compartido Persistente',
    tag: 'Fase posterior · Alta ambición',
    recommended: false,
    accentHex: '#38bdf8',
    players: '4 – 16',
    fitScore: 'Encaje 70%',
    summary:
      'Un mapa infinito vivo donde cada jugador entra y sale cuando quiere, dejando su huella permanente en ladrillos destruidos, manchas, cadáveres y bases creadas.',
    pros: [
      'Aprovecha al máximo la persistencia de mundo que ya existe en saveRules.ts (semilla, regiones, manchas y extraBases).',
      'Sensación real de frontera explorada entre varios jugadores con historia visual acumulativa.',
    ],
    cons: [
      'Riesgo de saturación si un jugador deja cientos de bestias o manchas cerca del sector (1,1).',
      'Mayor consumo de CPU y ancho de banda al mantener múltiples zonas 3×3 vivas en simultáneo.',
    ],
    balanceImpact:
      'Necesita límites por sector (caps de manchas/cadáveres en servidor), respawn seguro lejos de bestias verdes y reglas anti-griefing en base.',
  },
  {
    id: 'pvp-arena',
    title: 'PvP / Supervivencia Competitiva',
    tag: 'Requiere rebalanceo completo',
    recommended: false,
    accentHex: '#f43f5e',
    players: '2 – 8',
    fitScore: 'Encaje 40%',
    summary:
      'Duelos o cacería entre jugadores dentro de un sector con bestias como peligro ambiental compartido.',
    pros: [
      'Alta adrenalina aprovechando el desvío en escombros, zonas lentas isSlow y patinaje violeta como trampas.',
      'El Turbo Dorado y los Sniper/Bazooka generan jugadas rápidas de alto riesgo.',
    ],
    cons: [
      'Sniper (28 daño), Bazooka (37+11) y Minigun (8 cada 22 ms) aniquilan a otro jugador de 99 HP casi sin reacción.',
      'La latencia importa muchísimo más (lag compensation obligatorio en rayos swept).',
    ],
    balanceImpact:
      'Exige tabla paralela de daño PvP, reducción de rango Sniper entre jugadores y tiempo de recarga/invulnerabilidad distinto al modo 1P.',
  },
];

export const ARCHITECTURE_REFACTORS: ArchitectureRefactorTarget[] = [
  {
    id: 'ref_gamestate',
    area: '1. Desacoplar `gameState` único en `players[id]` + `world`',
    currentFiles: ['public/gameState.js', 'public/gameFunctions.js', 'public/main.js'],
    currentState:
      'El estado asume un único jugador global (`playerX`, `playerY`, `playerLives`, `blackTurbo`, `bluePlayerActive`, `isGrabbed`, `selectedWeapon`).',
    targetDesign:
      'Separar `worldState` (semilla, obstáculos, bestias, bases, manchas, cadáveres) de `players: Map<playerId, PlayerState>`, dejando cámara, mira local y HUD apuntando solo a `localPlayerId`.',
    complexity: 'Alta',
    prerequisiteFor: 'Todo modo multijugador',
  },
  {
    id: 'ref_authoritative',
    area: '2. Simulación Autoritativa Headless en Node (`server.ts`)',
    currentFiles: ['server.ts', 'public/collisionSystem.js', 'public/weaponSystem.js'],
    currentState:
      'Toda la física (60 FPS), generación de regiones y daño ocurre dentro del navegador cliente; Express solo atiende login y `/api/save`.',
    targetDesign:
      'Agregar servidor WebSocket (`ws`) en `server.ts` ejecutando un tick headless (20–30 Hz de red / 60 Hz internos) con física swept y combate autoritativo; el cliente pasa a enviar inputs y dibujar/interpolar.',
    complexity: 'Alta',
    prerequisiteFor: 'Evitar desincronización y trampas',
  },
  {
    id: 'ref_regions',
    area: '3. Regiones Activas por Unión de Jugadores',
    currentFiles: ['public/regionSystem.js', 'public/obstacleGrid.js', 'public/spatialHash.js'],
    currentState:
      'Carga un radio `5×5` (`LOAD_RADIUS = 2`) e IA `3×3` alrededor de un único par `(playerRegionX, playerRegionY)`.',
    targetDesign:
      'Calcular la unión de regiones `5×5` / `3×3` de todos los jugadores de la sala en el servidor y enviar a cada cliente únicamente las regiones visibles alrededor de su cámara.',
    complexity: 'Media',
    prerequisiteFor: 'Jugar separados en el mapa infinito',
  },
  {
    id: 'ref_dom_timers',
    area: '4. Limpiar DOM y `setTimeout`/`setInterval` del núcleo',
    currentFiles: ['public/directedCorpseSystem.js', 'public/brickSystem.js', 'public/tentacleSystem.js'],
    currentState:
      'Algunos indicadores flotantes de daño (`createElement`) y expiración de cadáveres usan DOM o timers desacoplados del `deltaTime`.',
    targetDesign:
      'Pasar temporizadores de cadáveres/ácido a contadores `remainingMs` dentro del step de simulación y emitir eventos puros para que solo el cliente cree textos flotantes o sonidos.',
    complexity: 'Media',
    prerequisiteFor: 'Correr la lógica en Node sin navegador',
  },
  {
    id: 'ref_audio_fx',
    area: '5. Eventos Visuales, Audio Espacial y Sincronía de Exonave',
    currentFiles: ['public/canvasRender.js', 'public/soundSystem.js', 'public/homeBaseLogic.js'],
    currentState:
      'Fogonazos, salpicaduras viscosas, `turbo_on` y la transformación de exonave en base escuchan únicamente al jugador local.',
    targetDesign:
      'Emitir eventos ligeros (`muzzle`, `splatter`, `base_created`, `black_turbo_sync`) a los clientes cercanos; atenuar volumen de disparos/bestias por distancia y replicar bases extra a todo el equipo.',
    complexity: 'Media',
    prerequisiteFor: 'Sensación pulida de escuadrón',
  },
];

export const PHASE_FILTERS: Array<{ id: PhaseFilterId; label: string }> = [
  { id: 'all', label: 'Todas las fases' },
  { id: 'phase-0', label: 'Fase 0 · Prep. 1P' },
  { id: 'phase-1', label: 'Fase 1 · Co-op Salas' },
  { id: 'phase-2', label: 'Fase 2 · Mundo Compartido' },
  { id: 'phase-3', label: 'Fase 3 · Pulido y Red' },
];

export const ROADMAP_TASKS: RoadmapTask[] = [
  {
    id: 'task_p0_player_model',
    phase: 'phase-0',
    phaseLabel: 'Fase 0 · Preparación (compatible con 1P)',
    title: 'Encapsular estado del jugador en una estructura `createPlayerState(id)`',
    detail:
      'Sin cambiar reglas ni red todavía, agrupar posición, vida, armas, turbo, tentáculos y colores en un objeto jugador dentro de `gameState` para facilitar varios jugadores luego.',
    filesHint: 'public/gameState.js · public/main.js',
    safeTodayIn1P: true,
  },
  {
    id: 'task_p0_headless_timers',
    phase: 'phase-0',
    phaseLabel: 'Fase 0 · Preparación (compatible con 1P)',
    title: 'Migrar expiración de cadáveres y daños flotantes a eventos + `dt`',
    detail:
      'Reemplazar `setTimeout`/`setInterval` y nodos DOM en `directedCorpseSystem.js` por contadores actualizados por frame y callbacks visuales.',
    filesHint: 'public/directedCorpseSystem.js · public/canvasRender.js',
    safeTodayIn1P: true,
  },
  {
    id: 'task_p1_ws_server',
    phase: 'phase-1',
    phaseLabel: 'Fase 1 · Salas Co-op Básicas',
    title: 'Montar servidor WebSocket y sistema de salas con código',
    detail:
      'Crear salas en memoria en `server.ts` (ej. código de 4 caracteres o link directo) con lobby simple para crear o unirse manteniendo la sesión actual.',
    filesHint: 'server.ts · src/server/',
    safeTodayIn1P: false,
  },
  {
    id: 'task_p1_player_sync',
    phase: 'phase-1',
    phaseLabel: 'Fase 1 · Salas Co-op Básicas',
    title: 'Sincronizar movimiento, rotación y estelas de 2–4 naves',
    detail:
      'Enviar inputs WASD/ángulo a 20–30 Hz e interpolar el casco, color (normal/dorado/negro/azul) y propulsión de los compañeros en `CANVAS_RENDER`.',
    filesHint: 'public/canvasRender.js · public/shipEffectsLogic.js',
    safeTodayIn1P: false,
  },
  {
    id: 'task_p2_shared_world',
    phase: 'phase-2',
    phaseLabel: 'Fase 2 · Combate, Regiones y Bases en Equipo',
    title: 'Unión de regiones `5×5`/`3×3`, bestias e impactos autoritativos',
    detail:
      'Correr `regionSystem`, `collisionSystem` y bestias en servidor para que muros rotos, salpicaduras, manchas y bajas tengan una sola verdad para toda la sala.',
    filesHint: 'public/regionSystem.js · public/gameFunctions.js',
    safeTodayIn1P: false,
  },
  {
    id: 'task_p2_exo_coop',
    phase: 'phase-2',
    phaseLabel: 'Fase 2 · Combate, Regiones y Bases en Equipo',
    title: 'Compartir `extraBases` y aviso de nueva base de exonave en tiempo real',
    detail:
      'Cuando un jugador termina Turbo Negro y su exonave se cristaliza en base, agregarla al mundo de todos y reflejarla en el minimapa de equipo.',
    filesHint: 'public/homeBaseLogic.js · public/gameFunctions.js',
    safeTodayIn1P: false,
  },
  {
    id: 'task_p3_prediction',
    phase: 'phase-3',
    phaseLabel: 'Fase 3 · Red, Minimap y Persistencia',
    title: 'Predicción local + reconciliación suave y punteros en minimapa',
    detail:
      'Evitar que el jugador local sienta lag al moverse/girar, dibujar marcadores de compañeros en minimapa/borde de pantalla y guardar progreso cooperativo en DB.',
    filesHint: 'public/gameFunctions.js · src/shared/saveRules.ts',
    safeTodayIn1P: false,
  },
  {
    id: 'task_p3_reconnect',
    phase: 'phase-3',
    phaseLabel: 'Fase 3 · Red, Minimap y Persistencia',
    title: 'Reconexión limpia, ping visual discreto y rescate entre aliados',
    detail:
      'Permitir reingresar a una sala activa tras corte de red y sumar mecánica opcional de reanimación cerca de un compañero o base.',
    filesHint: 'src/components/PersistenceShell.tsx · server.ts',
    safeTodayIn1P: false,
  },
];

export const SOCKET_PACKETS: SocketPacketSpec[] = [
  {
    direction: 'C→S',
    event: 'room:join',
    rate: 'Al entrar',
    payloadSummary: '{ roomCode, sessionToken, mode }',
    purpose: 'Valida sesión, asigna `playerId` en la sala y envía semilla + bases iniciales.',
  },
  {
    direction: 'C→S',
    event: 'player:input',
    rate: '20–30 Hz / cambio',
    payloadSummary: '{ seq, keysBitmask, aimAngle, turboHeld, weaponId, firing }',
    purpose: 'Envía intención del jugador con número de secuencia para reconciliación sin latencia percibida.',
  },
  {
    direction: 'S→C',
    event: 'world:snapshot',
    rate: '20 Hz',
    payloadSummary: '{ serverTick, players[], nearbyEnemies[], spits[], projectiles[] }',
    purpose: 'Estado compacto solo de entidades cercanas al jugador para interpolar suavemente en Canvas.',
  },
  {
    direction: 'S→C',
    event: 'world:delta',
    rate: 'Por evento',
    payloadSummary: '{ destroyedBricks[], newStains[], newCorpses[], newBases[] }',
    purpose: 'Evita reenviar miles de manchas o ladrillos en cada frame; solo sincroniza lo que cambia.',
  },
  {
    direction: 'S→C',
    event: 'fx:broadcast',
    rate: 'Por evento',
    payloadSummary: '{ type: muzzle|splatter|special|exo_base, x, y, angle, variant }',
    purpose: 'Dispara fogonazos, gotas parabólicas y sonidos espaciales en clientes dentro del rango audible.',
  },
];

export const COOP_SYNERGIES: CoopSynergyIdea[] = [
  {
    id: 'syn_beacon_revive',
    title: 'Reanimación en Base o Señal de Auxilio',
    hook: 'Evita que un aliado caído mire sin jugar 10 minutos',
    mechanic:
      'Al quedar en 0 HP entra en estado de baliza caída (15 s) o reaparece tras cooldown en la Base de Recarga más cercana creada por el equipo.',
  },
  {
    id: 'syn_crossfire',
    title: 'Cruce Táctico contra Auras y Tentáculos',
    hook: 'Aprovecha la asimetría de las 7 armas actuales',
    mechanic:
      'Un jugador con Contact/Shotgun ralentiza el aura celeste de bestiAzul o atrae los 5 tentáculos verdes mientras otro limpia desde atrás con Sniper perforante o Bazooka.',
  },
  {
    id: 'syn_exo_checkpoint',
    title: 'Exonave como Checkpoint de Escuadrón',
    hook: 'Extiende la novedad de la nueva base al juego en grupo',
    mechanic:
      'Si alguien queda encerrado en sectores altos (Manhattan 4+) y logra activar Turbo Negro, la base blanca resultante funciona como punto de reagrupe y recarga para todos.',
  },
  {
    id: 'syn_compass',
    title: 'Flechas de Compañeros en Borde + Minimapa',
    hook: 'Nunca perderse en un mapa infinito',
    mechanic:
      'El minimapa y el borde del viewport muestran flechas pequeñas con el color de cada aliado indicando distancia y estado (normal, azul, turbo negro o herido).',
  },
];
