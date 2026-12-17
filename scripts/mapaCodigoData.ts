export type CodeLayerId = 'server-auth' | 'core-engine' | 'entities-fx' | 'shell-tools';

export interface CodeLayerInfo {
  id: CodeLayerId;
  title: string;
  shortTitle: string;
  description: string;
  accentHex: string;
}

export interface CodeBlockInfo {
  lines: string;
  title: string;
  symbols: string[];
  description: string;
}

export interface CodeFileEntry {
  id: string;
  path: string;
  folder: string;
  layer: CodeLayerId;
  lineCount: number;
  role: string;
  uses: string[];
  usedBy: string[];
  blocks: CodeBlockInfo[];
}

export interface LifecycleFlowStep {
  stepNumber: number;
  title: string;
  filePath: string;
  trigger: string;
  detail: string;
}

export interface LifecycleFlow {
  id: string;
  title: string;
  subtitle: string;
  steps: LifecycleFlowStep[];
}

export interface QuickChangeTarget {
  id: string;
  intent: string;
  category: string;
  primaryFile: string;
  blockHint: string;
  relatedFiles: string[];
  note: string;
}

export const CODE_LAYERS: CodeLayerInfo[] = [
  {
    id: 'server-auth',
    title: '1. Cuenta, Servidor y Guardado',
    shortTitle: 'Cuenta y Guardado',
    description: 'Servidor Express, autenticación con cookies/tokens, MongoDB o fallback local, reglas de sanitización y UI React del lobby.',
    accentHex: '#38bdf8',
  },
  {
    id: 'core-engine',
    title: '2. Motor Central y Bucle',
    shortTitle: 'Motor Central',
    description: 'Inicialización del juego, gameLoop a 60 FPS, movimiento del jugador, colisiones continuas, grillas espaciales y mundo infinito por regiones.',
    accentHex: '#f43f5e',
  },
  {
    id: 'entities-fx',
    title: '3. Entidades, Armas, Audio y Visual',
    shortTitle: 'Entidades y FX',
    description: 'Renderizado en Canvas, 7 armas y fogonazos, bestias (Azul/Violeta/Verde/Fucsia/Naranja), tentáculos, cadáveres, escombros, base y sonido Web Audio.',
    accentHex: '#a855f7',
  },
  {
    id: 'shell-tools',
    title: '4. Entrada, Boot, Config y Herramientas',
    shortTitle: 'Boot, UI y Tools',
    description: 'DOM principal, estilos CSS, joysticks táctiles, clamp de mira, configuración de Vite y generadores offline (Tabla Maestra y Mapa del Código).',
    accentHex: '#10b981',
  },
];

export const LIFECYCLE_FLOWS: LifecycleFlow[] = [
  {
    id: 'boot-auth-save',
    title: 'Arranque, Login y Guardado en la Nube',
    subtitle: 'Qué pasa desde que abrís la URL hasta que iniciás sesión, jugás y guardás con la tecla G o al morir.',
    steps: [
      {
        stepNumber: 1,
        title: 'Servidor HTTP y rutas estáticas',
        filePath: 'server.ts',
        trigger: 'npm run dev / start',
        detail: 'Monta la API Express (createApiApp), expone /tabla-maestra, /mapa-codigo y /Triangul0.zip, y delega el resto a Vite en desarrollo o a dist/ en producción.',
      },
      {
        stepNumber: 2,
        title: 'Carga del DOM y módulos del juego',
        filePath: 'index.html',
        trigger: 'GET / o /juego',
        detail: 'Renderiza el lobby, HUD, contenedores del mundo y carga en orden los scripts de public/*.js seguidos por el bundle React /src/main.tsx.',
      },
      {
        stepNumber: 3,
        title: 'Verificación de sesión y Lobby React',
        filePath: 'src/components/PersistenceShell.tsx',
        trigger: 'Montaje de App.tsx',
        detail: 'Llama a GET /api/session; si hay cookie válida hidrata al usuario y muestra el botón COMENZAR/CONTINUAR o procesa ?autostart=1 para pruebas.',
      },
      {
        stepNumber: 4,
        title: 'Login / Registro y Migración v2',
        filePath: 'src/server/app.ts',
        trigger: 'POST /api/login | /api/register',
        detail: 'Valida credenciales con scrypt/HMAC (auth.ts), lee o crea el perfil en MongoDB o .data/ (store.ts) y aplica migrateProfileToLatestSchema (saveRules.ts).',
      },
      {
        stepNumber: 5,
        title: 'Hidratación de partida en el motor',
        filePath: 'public/main.js',
        trigger: 'startWithProfile(hydratedSave)',
        detail: 'Pasa la semilla, regiones exploradas, ladrillos rotos, manchas permanentes, base inicial, munición y vida a initGame(), arrancando gameLoop().',
      },
      {
        stepNumber: 6,
        title: 'Guardado manual (G) o por Game Over',
        filePath: 'src/shared/saveRules.ts',
        trigger: 'POST /api/save',
        detail: 'getSavePayload() empaqueta el estado; buildSaveSnapshot (manual) guarda todo incluyendo spawn y municiones, mientras Game Over conserva mapa y manchas pero resetea run y balas.',
      },
    ],
  },
  {
    id: 'frame-loop',
    title: 'Un Frame del Juego (60 FPS)',
    subtitle: 'Orden exacto en que se calculan física, efectos de nave, armas, enemigos, sonido y renderizado en cada cuadro.',
    steps: [
      {
        stepNumber: 1,
        title: 'Delta de tiempo y pausa',
        filePath: 'public/main.js',
        trigger: 'requestAnimationFrame(gameLoop)',
        detail: 'Calcula deltaTime (con tope para evitar saltos tras cambiar de pestaña), salta si está pausado y ejecuta stepSimulationFrame() + WEAPON_SYSTEM.',
      },
      {
        stepNumber: 2,
        title: 'Movimiento, Turbo Negro, Zonas y Resbalón',
        filePath: 'public/gameFunctions.js',
        trigger: 'updatePlayerPosition(dt) + updateDetachedExoShip(dt)',
        detail: 'Lee WASD/táctil y mira, aplica velocidad direccional, Turbo Dorado/Negro (destrucción swept, sin desaparecer ante verdes), anima la exonave desacoplada hacia nueva base, zonas azules, aura violeta y patinaje sobre mugre.',
      },
      {
        stepNumber: 3,
        title: 'Efectos de Nave (Reposo, Estelas y Audio)',
        filePath: 'public/shipEffectsLogic.js',
        trigger: 'Dentro de updatePlayerPosition()',
        detail: 'Calcula flotación armónica en reposo (±0.68×0.76 px), resplandor rojo pulsante (2200 ms), propulsión trasera/lateral opuesta/retroceso, geometría de fuselaje/alas/cabina celeste, fases de transformación de exonave y alterna audio ship_idle (0.725) ↔ ship_move (1.09).',
      },
      {
        stepNumber: 4,
        title: 'Bases de Recarga, Armas y Proyectiles',
        filePath: 'public/weaponSystem.js',
        trigger: 'updateHomeBase() + updateProjectiles()',
        detail: 'Recarga vida al centrarse en cualquier base (base inicial o exonaves transformadas vía stepMultiHomeBaseRecharge, 1.03 HP/s), avanza balas con colisión continua (Sniper/Bazooka/Minigun) y fogonazos anclados a la punta (+8 px).',
      },
      {
        stepNumber: 5,
        title: 'IA de Bestias, Tentáculos, Ácido y Salpicaduras',
        filePath: 'public/gameFunctions.js',
        trigger: 'updateEnemies(dt) + updateAcidSpits()',
        detail: 'Actualiza solo bestias en 3×3 regiones activas (Naranja, Fucsia, Verde, bestiAzul, Bestia Violeta); al morir liberan gotas viscosas en arco parabólico que estampan manchas permanentes al caer y dejan cadáveres permanentes.',
      },
      {
        stepNumber: 6,
        title: 'Carga Dinámica de Regiones y Render Canvas',
        filePath: 'public/canvasRender.js',
        trigger: 'updateDynamicLoading() + CANVAS_RENDER.render()',
        detail: 'Carga/descarga regiones 5×5 según posición y dibuja por capas estrictas: suelo pétreo continuo, manchas en caché de tiles, cadáveres permanentes, zonas azules, todas las bases, paredes, granito (destellos encima), bestias, tentáculos, exonave en transformación, estelas y partículas 3D (z/sombra).',
      },
    ],
  },
  {
    id: 'world-and-events',
    title: 'Mundo Infinito, Colisiones y Eventos Especiales',
    subtitle: 'Cómo se genera el mapa infinito con semilla, se evitan encierros y se coordinan las cadenas de progresión.',
    steps: [
      {
        stepNumber: 1,
        title: 'Plantilla central y generación por semilla',
        filePath: 'public/regionSystem.js',
        trigger: 'loadRegion(rx, ry)',
        detail: 'A partir de centralRegionTemplate escala bloques negros, zonas azules y muros de ladrillo por distancia Manhattan (Entropía Directa o Modo Descompresión).',
      },
      {
        stepNumber: 2,
        title: 'Grillas rápidas O(1) para colisiones',
        filePath: 'public/obstacleGrid.js',
        trigger: 'Al crear/romper obstáculos y enemigos',
        detail: 'obstacleGrid indexa bloques y ladrillos por sectores de 200 px; spatialHash indexa enemigos para evitar colisiones O(N²).',
      },
      {
        stepNumber: 3,
        title: 'Colisión continua sin atravesar paredes',
        filePath: 'public/collisionSystem.js',
        trigger: 'sweepCircleAgainstObstacles()',
        detail: 'Evalúa el segmento completo del frame (prevX,prevY → x,y) contra AABBs para que ni Turbo ni Sniper atraviesen muros delgados.',
      },
      {
        stepNumber: 4,
        title: 'Evento Especial cada 25 impactos',
        filePath: 'public/gameFunctions.js',
        trigger: 'hits % 25 === 0 (sin Turbo Negro)',
        detail: 'Dispara startSpecialEvent(): reúne bestias naranjas hacia el centro, crea una onda destructiva de 150 px (rayoElectrico.js) y genera una bestia fucsia.',
      },
      {
        stepNumber: 5,
        title: 'Detección de aislamiento, Turbo Negro y Nueva Base',
        filePath: 'public/gameFunctions.js',
        trigger: 'detectIsolation() → triggerBubbleEvent() → ensureActiveExitTriangleAccessible() → startBlackTurbo()',
        detail: 'El BFS con chequeo de segmentos (<600 nodos) y findAccessibleExoSpawnPoint (20 px) garantizan que la Exonave nazca en suelo alcanzable y libre de bloques negros; al encastrar activa Turbo Negro según turbo_on (~86.1 s), libera la nave azul y transforma la exonave en Base Permanente.',
      },
    ],
  },
];

export const CODE_FILES: CodeFileEntry[] = [
  // ======================== 1. CUENTA, SERVIDOR Y GUARDADO ========================
  {
    id: 'server_ts',
    path: 'server.ts',
    folder: 'root /',
    layer: 'server-auth',
    lineCount: 108,
    role: 'Punto de entrada principal del servidor Node/Express en el puerto 3000. Sirve la API, las herramientas HTML autónomas (/tabla-maestra, /mapa-codigo), las descargas directas (/Triangul0.zip, /Triangul0_Mapa_Codigo.html) y Vite (dev) o dist/ (prod).',
    uses: ['src/server/app.ts', 'vite.config.ts'],
    usedBy: ['package.json (dev / start)'],
    blocks: [
      {
        lines: 'L1–L47',
        title: 'Arranque de API y descargas directas (.zip y Mapa HTML)',
        symbols: ['startServer', 'createApiApp', 'sendZipIfPresent', 'sendMapaDownload'],
        description: 'Crea la aplicación Express con las rutas /api/* y expone /Triangul0.zip y /Triangul0_Mapa_Codigo.html (/mapa-codigo/download) para descarga directa.',
      },
      {
        lines: 'L49–L70',
        title: 'Modo desarrollo con Vite middleware',
        symbols: ['app.get(/tabla-maestra)', 'app.get(/mapa-codigo)', 'createViteServer'],
        description: 'Sirve tabla-maestra/index.html y mapa-codigo/index.html directo desde disco, reescribe /juego a /index.html y monta Vite en modo middleware.',
      },
      {
        lines: 'L71–L109',
        title: 'Modo producción (dist/) y listener',
        symbols: ['express.static(distDir)', 'app.listen(PORT)'],
        description: 'Sirve archivos compilados en dist/ incluyendo las vistas autónomas y abre el servidor en 0.0.0.0:3000.',
      },
    ],
  },
  {
    id: 'api_index_ts',
    path: 'api/index.ts',
    folder: 'api/',
    layer: 'server-auth',
    lineCount: 5,
    role: 'Adaptador mínimo para despliegue serverless en Vercel exportando directamente la app Express de src/server/app.ts.',
    uses: ['src/server/app.ts'],
    usedBy: ['vercel.json'],
    blocks: [
      {
        lines: 'L1–L5',
        title: 'Re-export de createApiApp()',
        symbols: ['createApiApp'],
        description: 'Instancia y exporta por defecto la aplicación Express para rutas /api/* en Vercel.',
      },
    ],
  },
  {
    id: 'src_server_app_ts',
    path: 'src/server/app.ts',
    folder: 'src/server/',
    layer: 'server-auth',
    lineCount: 354,
    role: 'Define todos los endpoints HTTP de cuentas, sesión, guardado/reseteo de partida y verificación de origen/autenticación.',
    uses: ['src/server/auth.ts', 'src/server/store.ts', 'src/shared/saveRules.ts'],
    usedBy: ['server.ts', 'api/index.ts'],
    blocks: [
      {
        lines: 'L1–L104',
        title: 'Cookies de sesión y protección CSRF básica',
        symbols: ['parseCookies', 'setSessionCookie', 'clearSessionCookie', 'verifyMutationOrigin'],
        description: 'Gestiona la cookie triangul0_session (HttpOnly, SameSite) y valida cabecera X-Requested-With / origen en mutaciones.',
      },
      {
        lines: 'L105–L158',
        title: 'Middleware de autenticación y migración automática',
        symbols: ['requireAuth', 'ensureMigratedUser'],
        description: 'Lee el token (cookie o Bearer), busca al usuario y migra perfiles viejos a schemaVersion 2 (migrando base inicial a región 1,1).',
      },
      {
        lines: 'L159–L250',
        title: 'Salud, Registro, Login y Logout',
        symbols: ['GET /api/health', 'POST /api/register', 'POST /api/login', 'POST /api/logout'],
        description: 'Valida usuario/contraseña, crea cuenta nueva o verifica hash scrypt, emite JWT propio y responde con el perfil sanitizado.',
      },
      {
        lines: 'L251–L354',
        title: 'Sesión actual, Guardado (manual/gameover) y Reset',
        symbols: ['GET /api/session', 'POST /api/save', 'POST /api/reset-world'],
        description: 'Devuelve sesión activa, aplica buildSaveSnapshot o buildGameOverWorldSave según el modo y persiste el mundo en store.ts.',
      },
    ],
  },
  {
    id: 'src_server_auth_ts',
    path: 'src/server/auth.ts',
    folder: 'src/server/',
    layer: 'server-auth',
    lineCount: 144,
    role: 'Criptografía sin dependencias externas: hashing seguro de contraseñas con scrypt y firma/verificación de tokens HMAC-SHA256.',
    uses: ['node:crypto'],
    usedBy: ['src/server/app.ts'],
    blocks: [
      {
        lines: 'L1–L63',
        title: 'Hash y verificación de contraseñas',
        symbols: ['hashPassword', 'verifyPassword', 'getJwtSecret'],
        description: 'Genera sal aleatoria de 16 bytes + scrypt y compara en tiempo constante con timingSafeEqual.',
      },
      {
        lines: 'L64–L144',
        title: 'Tokens de sesión HMAC con expiración (7 días)',
        symbols: ['signAuthToken', 'verifyAuthToken', 'base64UrlEncode'],
        description: 'Firma el payload { sub, username, exp } y valida firma y vigencia al recibir peticiones.',
      },
    ],
  },
  {
    id: 'src_server_store_ts',
    path: 'src/server/store.ts',
    folder: 'src/server/',
    layer: 'server-auth',
    lineCount: 233,
    role: 'Capa de persistencia dual: usa MongoDB Atlas si MONGODB_URI es válida o cae automáticamente a archivo JSON local (.data/triangul0-users.json).',
    uses: ['mongodb', 'src/shared/saveRules.ts'],
    usedBy: ['src/server/app.ts'],
    blocks: [
      {
        lines: 'L1–L101',
        title: 'Detección de modo (Atlas vs Local) y pool Mongo',
        symbols: ['getStorageMode', 'getMongoCollection', 'DuplicateUsernameError', 'DatabaseConfigError'],
        description: 'Cachea la conexión MongoClient e índices únicos de usernameNormalized para entorno dev y serverless.',
      },
      {
        lines: 'L102–L141',
        title: 'Fallback atómico en disco y sanitización de salida',
        symbols: ['readLocalUsers', 'writeLocalUsers', 'enqueueLocalMutation', 'sanitizePublicProfile'],
        description: 'Serializa escrituras locales con cola secuencial y elimina passwordHash antes de enviar el usuario al cliente.',
      },
      {
        lines: 'L142–L233',
        title: 'Operaciones CRUD de usuario',
        symbols: ['findUserByUsername', 'findUserById', 'createUserAccount', 'updateUserGameState'],
        description: 'Consultas y actualizaciones unificadas para ambos backends de almacenamiento.',
      },
    ],
  },
  {
    id: 'src_shared_saveRules_ts',
    path: 'src/shared/saveRules.ts',
    folder: 'src/shared/',
    layer: 'server-auth',
    lineCount: 1044,
    role: 'Contrato compartido cliente-servidor de guardado: tipos, validaciones, límites anti-corrupción, migración v1→v2, persistencia de bases extra (`extraBases`) y reglas de guardado manual vs Game Over.',
    uses: [],
    usedBy: ['src/server/app.ts', 'src/server/store.ts', 'src/components/PersistenceShell.tsx'],
    blocks: [
      {
        lines: 'L1–L148',
        title: 'Esquemas, constantes y expresiones de validación',
        symbols: ['PersistedWorldState', 'PersistedHomeBase', 'PersistedRunState', 'PersistedUserProfile', 'CURRENT_SAVE_SCHEMA_VERSION'],
        description: 'Define la estructura v2 de mundo (semilla, regiones, ladrillos rotos, manchas, homeBase y extraBases creadas por exonaves) y run (vida, armas, balas, score, estado azul).',
      },
      {
        lines: 'L149–L235',
        title: 'Validadores de cuenta y creadores de estado inicial',
        symbols: ['validateUsername', 'validatePassword', 'createEmptyRunState', 'createInitialWorldState', 'createInitialProfile'],
        description: 'Valida formato de usuario/clave y genera mundos frescos con semilla aleatoria.',
      },
      {
        lines: 'L236–L435',
        title: 'Sanitización estricta de datos guardados (manchas y extraBases)',
        symbols: ['sanitizeExploredRegions', 'sanitizeDestroyedBricks', 'sanitizePermanentStains', 'sanitizeExtraBases', 'sanitizeAmmoCount', 'sanitizeSpawnPoint'],
        description: 'Filtra y acota regiones, manchas (incl. gotas asentadas y mugre violeta), bases extra de exonave, municiones y coordenadas.',
      },
      {
        lines: 'L436–L585',
        title: 'Resolución segura de Base Inicial en región (1,1)',
        symbols: ['resolveSafeRegion11HomeBase', 'collectRegion11SolidRects', 'isClearOfRects'],
        description: 'Encuentra una posición libre de bloques negros y muros de ladrillo dentro de la región (1,1) para fijar o migrar la base blanca.',
      },
      {
        lines: 'L586–L916',
        title: 'Migración, Snapshots (G / Game Over) e Hidratación',
        symbols: ['sanitizeWorldState', 'migrateProfileToLatestSchema', 'buildSaveSnapshot', 'buildGameOverWorldSave', 'buildHydratedLoadState'],
        description: 'Separa qué persiste al apretar G (todo) frente a qué persiste al morir (mapa, manchas y extraBases permanentes; reseteando run y armas).',
      },
    ],
  },
  {
    id: 'src_components_PersistenceShell_tsx',
    path: 'src/components/PersistenceShell.tsx',
    folder: 'src/components/',
    layer: 'server-auth',
    lineCount: 657,
    role: 'Interfaz React superpuesta al motor vanilla: formularios de Login/Registro en el lobby, puente window.TRIANGUL0_PERSISTENCE, toasts de guardado, pausa y botón móvil/HUD.',
    uses: ['src/shared/saveRules.ts', 'window.TRIANGUL0_GAME'],
    usedBy: ['src/App.tsx', 'public/main.js', 'public/gameFunctions.js', 'public/touch-controls.js'],
    blocks: [
      {
        lines: 'L1–L97',
        title: 'Tipos globales del puente y telemetría DOM',
        symbols: ['PersistenceShell', 'apiFetch', 'syncLiveTelemetryFromDom', 'showToast'],
        description: 'Declara contratos window.TRIANGUL0_GAME y window.TRIANGUL0_PERSISTENCE, helper HTTP con token Bearer y lectura de dataset en body.',
      },
      {
        lines: 'L98–L270',
        title: 'Guardado manual/gameover y acciones de cuenta',
        symbols: ['saveGame', 'handleLogin', 'handleRegister', 'logout'],
        description: 'Evita colisiones entre guardados concurrentes (inFlightSaveRef), conecta con /api/* y refresca el perfil en memoria.',
      },
      {
        lines: 'L271–L420',
        title: 'Sincronización de ciclo de vida y autostart',
        symbols: ['checkSession', 'useEffect (bridge)', 'handleStartRequest', 'getActiveWorldForRespawn'],
        description: 'Expone callbacks para main.js/gameFunctions.js, soporta ?autostart=1 y sincroniza pausa, game over y cambio de nivel.',
      },
      {
        lines: 'L421–L657',
        title: 'Renderizado Portal en Lobby + Overlay de partida/pausa',
        symbols: ['createPortal(#auth-lobby-mount)', 'HUD pills', 'Toast'],
        description: 'Dibuja la tarjeta de cuenta dentro de #start-screen y la barra flotante de sesión/guardado durante la partida.',
      },
    ],
  },
  {
    id: 'src_App_tsx',
    path: 'src/App.tsx',
    folder: 'src/',
    layer: 'server-auth',
    lineCount: 5,
    role: 'Componente raíz mínimo de React que renderiza directamente PersistenceShell.',
    uses: ['src/components/PersistenceShell.tsx'],
    usedBy: ['src/main.tsx'],
    blocks: [
      {
        lines: 'L1–L6',
        title: 'Componente App',
        symbols: ['App'],
        description: 'Wrapper directo para montar la shell de cuenta y persistencia.',
      },
    ],
  },
  {
    id: 'src_main_tsx',
    path: 'src/main.tsx',
    folder: 'src/',
    layer: 'server-auth',
    lineCount: 5,
    role: 'Punto de entrada de Vite/React que monta <App /> en #root e importa los estilos base Tailwind de src/index.css.',
    uses: ['src/App.tsx', 'src/index.css'],
    usedBy: ['index.html'],
    blocks: [
      {
        lines: 'L1–L5',
        title: 'Bootstrap de React 19',
        symbols: ['createRoot'],
        description: 'Monta PersistenceShell sobre el div #root sin interferir con el canvas ni el DOM del juego.',
      },
    ],
  },

  // ======================== 2. MOTOR CENTRAL Y BUCLE ========================
  {
    id: 'public_main_js',
    path: 'public/main.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 1308,
    role: 'Orquestador principal del cliente del juego: caché DOM, initGame(), hidratación desde save (incl. extraBases y sincronía de audio/pausa en Turbo Negro), gameLoop(), listeners de teclado/ratón, catálogo de sonidos y puente TRIANGUL0_GAME.',
    uses: [
      'public/gameState.js',
      'public/gameFunctions.js',
      'public/canvasRender.js',
      'public/weaponSystem.js',
      'public/soundSystem.js',
      'public/regionSystem.js',
      'public/homeBaseLogic.js',
      'public/aimClamp.js',
    ],
    usedBy: ['index.html', 'src/components/PersistenceShell.tsx'],
    blocks: [
      {
        lines: 'L1–L93',
        title: 'Captura de errores, caché DOM y helpers de telemetría',
        symbols: ['syncBodyTelemetry', 'requestGameplayFullscreen', 'USE_CANVAS_RENDER'],
        description: 'Captura errores tempranos en localStorage, cachea nodos HUD y sincroniza atributos data-* del body (incl. bases e instancias activas).',
      },
      {
        lines: 'L94–L560',
        title: 'Inicialización e hidratación de partida (initGame)',
        symbols: ['initGame', 'toggleInstructions'],
        description: 'Resetea o restaura semilla, regiones exploradas, ladrillos rotos, manchas, base inicial (1,1) y bases extra de exonaves (`gameState.homeBases`), estado azul, bestias azules/violetas, Canvas y armas.',
      },
      {
        lines: 'L561–L665',
        title: 'Bucle principal a 60 FPS (gameLoop)',
        symbols: ['gameLoop', 'ensureActiveExitTriangleAccessible (400 ms)'],
        description: 'Calcula deltaTime estable, ejecuta stepSimulationFrame, valida aislamiento (3 s) y accesibilidad/colisión de la exonave activa cada 400 ms, actualiza balas/fogonazos y dispara CANVAS_RENDER.render(dt).',
      },
      {
        lines: 'L663–L905',
        title: 'Listeners de Teclado (WASD, 0-6, Espacio, G/R/P) y Mouse',
        symbols: ['clearActiveInputs', 'keydown/keyup', 'mousemove/mousedown'],
        description: 'Aplica clampAim en la mira, controla disparo continuo, activación de Turbo, pausa y atajos G (guardar), M (minimapa), R (respawn) y O (salir).',
      },
      {
        lines: 'L906–L965',
        title: 'Catálogo de 27 sonidos y desbloqueo de audio',
        symbols: ['SOUND_CATALOG', 'loadGameSounds', 'unlockAudioContext'],
        description: 'Mapea armas, impactos, recarga energética, nivel/nueva base (`level_up`, `spawn_start`), `turbo_on` (86.1 s) y loops de nave (`IDLE_40739431.mp3`), desbloqueando AudioContext al primer gesto.',
      },
      {
        lines: 'L966–L1272',
        title: 'Inicio/Pausa con reanudación de audio, Snapshot y Resize',
        symbols: ['startWithProfile', 'returnToTitle', 'setPaused', 'getSavePayload', 'handleResize', 'window.TRIANGUL0_GAME'],
        description: 'Escala #game-wrapper, pausa/reanuda `turbo_on` desde su offset exacto sin terminar el Turbo Negro prematuramente, serializa extraBases en /api/save y expone la API React.',
      },
    ],
  },
  {
    id: 'public_gameState_js',
    path: 'public/gameState.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 123,
    role: 'Objeto global mutable `gameState` que concentra todas las variables activas de la partida en curso.',
    uses: ['public/config.js'],
    usedBy: ['Todos los scripts en public/*.js'],
    blocks: [
      {
        lines: 'L1–L50',
        title: 'Estado del jugador, estadísticas y listas activas',
        symbols: ['playerX/Y', 'playerLives', 'turbo*', 'blackTurboTotalMs', 'detachedExoShip', 'preBlackTurboBlueActive', 'homeBases', 'enemies', 'obstacles', 'projectiles', 'stains'],
        description: 'Posición, vida (99), barra Turbo, duración sincronizada del Turbo Negro, exonave en transformación, estado previo para alternancia Rojo↔Azul, bases de recarga y entidades vivas.',
      },
      {
        lines: 'L51–L123',
        title: 'Regiones, ciclo cromático/entrópico, peligros y efectos de nave',
        symbols: ['exploredRegions', 'colorCycleDirection', 'contractionOrigin', 'contractionBaseScale', 'centralRegionTemplate', 'isOnRubble', 'isInVioletAura', 'shipVisualState'],
        description: 'Guarda semilla de plantilla central, estado reversible del ciclo cromático/entrópico, peligros ambientales y el estado interpolado de flotación y estelas de la nave.',
      },
    ],
  },
  {
    id: 'public_gameFunctions_js',
    path: 'public/gameFunctions.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 5701,
    role: 'Motor de simulación y reglas de juego (archivo más grande del repo). Organizado en 12 bloques: cámara/minimapa, manchas, plantilla central, spawn de especies, Evento Especial, colisiones swept, nave y audio, loop de jugador, daño y proyectiles, IA, fin de partida/aislamiento BFS anti-túnel y spawn accesible de exonave, y Turbo Negro sincronizado + nueva base.',
    uses: [
      'public/config.js',
      'public/gameState.js',
      'public/collisionSystem.js',
      'public/obstacleGrid.js',
      'public/spatialHash.js',
      'public/shipEffectsLogic.js',
      'public/blueBeastLogic.js',
      'public/violetBeastLogic.js',
      'public/homeBaseLogic.js',
      'public/tentacleSystem.js',
      'public/directedCorpseSystem.js',
      'public/brickSystem.js',
      'public/rubbleSystem.js',
      'public/rayoElectrico.js',
      'public/colorSystem.js',
      'public/canvasRender.js',
    ],
    usedBy: ['public/main.js', 'public/weaponSystem.js', 'public/regionSystem.js'],
    blocks: [
      {
        lines: 'L1–L305',
        title: '1. Velocidad direccional, HUD barras, Multi-Base y Cámara',
        symbols: ['calculateDirectionalSpeed', 'sweepEntityAgainstObstacles', 'updateHealthBar', 'updateHomeBase', 'updateTurbo', 'updateCamera'],
        description: 'Calcula avance/lateral/retroceso según la mira, recarga vida en cualquiera de las bases activas (`stepMultiHomeBaseRecharge`), gestiona barra de Turbo y mueve la cámara.',
      },
      {
        lines: 'L306–L625',
        title: '2. Minimapa Canvas cacheado (base más cercana + exonave remota) y regiones',
        symbols: ['ensureMinimapCanvas', 'updateMinimapCached', 'getNearestHomeBase', 'updateCurrentRegion'],
        description: 'Dibuja cada 66 ms regiones exploradas, bloques, ladrillos, bestias, todas las bases de recarga, flecha direccional hacia la base más cercana cuando está fuera del minimapa y marcador celeste en el borde para la exonave aunque supere 900 px.',
      },
      {
        lines: 'L546–L790',
        title: '3. Explosiones orgánicas y manchas permanentes',
        symbols: ['createCollisionEffect', 'createOrangeStain', 'restoreOrangeStain', 'createOrganicOrangeExplosion', 'cleanupOldStains'],
        description: 'Genera destellos texturizados encima de bloques negros, manchas persistentes y limpieza por antigüedad máxima.',
      },
      {
        lines: 'L791–L1090',
        title: '4. Plantilla de Región Central y escalado de obstáculos',
        symbols: ['createCentralRegionTemplate', 'createScaledObstacleFromTemplate'],
        description: 'Genera determinísticamente la plantilla de bloques negros, zonas azules y muros de ladrillo y la escala al cargar nuevas regiones.',
      },
      {
        lines: 'L1091–L1600',
        title: '5. Creación y cuotas de las 5 especies de Bestias',
        symbols: ['createEnemy', 'createGreenEnemy', 'createBlueEnemy', 'ensureBlueEnemiesPack', 'createVioletEnemyInRegion', 'ensureVioletEnemiesInFrontier'],
        description: 'Controla hitbox/aura, reglas de aparición de Naranja, Fucsia, Verde (5 tentáculos), bestiAzul (hasta 10 con sep. 520 px) y Bestia Violeta (hasta 4 en frontera 4–5).',
      },
      {
        lines: 'L1601–L2110',
        title: '6. Evento Especial (Fusión cada 25 hits y onda rayo)',
        symbols: ['applySpecialEventWaveDamage', 'generateSpecialEventBolts', 'startSpecialEvent', 'mergeEnemiesToCenter', 'finishSpecialEvent'],
        description: 'Suprimido durante Turbo Negro: atrae naranjas al centro, suma una fucsia, dibuja rayos de rayoElectrico y aplica onda destructiva de 150 px.',
      },
      {
        lines: 'L2111–L2780',
        title: '7. Frame de simulación, Zonas, Escombros y Colisiones Swept',
        symbols: ['stepSimulationFrame', 'detectSlowZones', 'detectAndApplyRubbleEffect', 'detectPlayerObstacleCollision', 'detectProjectileObstacleCollision'],
        description: 'Durante Turbo Negro destruye todo obstáculo en el barrido (`collectObstaclesHitAlongSegment`); fuera de él resuelve colisiones swept, separación entre núcleos azules, Spatial Hash y efectos de suelo.',
      },
      {
        lines: 'L2781–L3260',
        title: '8. Nave en Reposo, Estelas, Audio y Movimiento del Jugador',
        symbols: ['spawnShipExhaustMotes', 'updateShipAudioState', 'updatePlayerPosition'],
        description: 'Integra Turbo Dorado/Negro, patinaje sobre mugre violeta, escombros, munición, flotación, resplandor rojo, propulsión direccional y audio ship_idle/ship_move.',
      },
      {
        lines: 'L3261–L3620',
        title: '9. Loot, Daño a Bestias (`handleEnemyHit` con `forceDestroy`) y Proyectiles',
        symbols: ['spawnAmmoPickup', 'handleEnemyHit', 'updateProjectiles'],
        description: 'Maneja muerte (incl. aniquilación segura con `forceDestroy` en Turbo Negro para bestia Verde sin suicidar jugador) y avance/daño de proyectiles.',
      },
      {
        lines: 'L3621–L4520',
        title: '10. IA de Bestias, Aura Violeta y Sistema Ácido de bestiAzul',
        symbols: ['updateEnemyAI', 'updateVioletAuraAndEffects', 'spawnAcidPool', 'updateAcidSpits', 'updateEnemies'],
        description: 'Patrones de huida/patrulla/persecución/embestida, omisión segura de colisión letal en Turbo Negro, veneno/absorción violeta, escupidas triples y charcos.',
      },
      {
        lines: 'L4600–L5255',
        title: '11. Game Over, Color Global, Aislamiento BFS y Spawn Blindado de Exonave',
        symbols: ['shoot', 'endGame', 'toggleMinimap', 'updateWorldColorBasedOnLevel', 'getLoadedRegionWorldBounds', 'ensureNeighborRegionsLoadedForExo', 'detectIsolation', 'resolveAccessibleExoPosition', 'ensureActiveExitTriangleAccessible', 'triggerBubbleEvent'],
        description: 'Pinta globalmente todas las regiones visibles en ciclo azul↔rojo, precarga regiones vecinas ±1 para detectar bloques gigantes salientes, exige despeje ≥14–16 px + alcanzabilidad BFS para cada exonave (refrescando minimapa) y relocaliza si aparece un obstáculo.',
      },
      {
        lines: 'L5256–L5701',
        title: '12. Turbo Negro sincronizado, Alternancia Nave/Suelo y Nueva Base',
        symbols: ['emitWorldAnnouncement', 'finalizeTransformedExoBase', 'updateDetachedExoShip', 'getBlackTurboSoundDurationMs', 'playBlackTurboSoundSynced', 'finishBlackTurbo', 'startBlackTurbo'],
        description: 'Al acabar `turbo_on` (~86.1 s), alterna el color del suelo/barra (Azul↔Rojo) y la nave (Azul en 1º/impar → vuelve a Roja inicial #e94560 en 2º/par), reinvierte entropía de futuras regiones nuevas a contractiva y transforma la exonave en Base Permanente.',
      },
    ],
  },
  {
    id: 'public_collisionSystem_js',
    path: 'public/collisionSystem.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 404,
    role: 'Matemática pura de colisiones continuas (swept circle vs AABB + segmentos en barrido) para impedir que jugador o balas rápidas atraviesen muros y para destruir obstáculos en Turbo Negro.',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/weaponSystem.js'],
    blocks: [
      {
        lines: 'L1–L92',
        title: 'Geometría de cajas e intersección segmento-rectángulo',
        symbols: ['getObstacleBounds', 'segmentRectEnterTime'],
        description: 'Calcula límites exactos de bloques negros/ladrillos y el tiempo normalizado t de entrada de un segmento.',
      },
      {
        lines: 'L93–L243',
        title: 'Despenetración y barrido contra un obstáculo',
        symbols: ['resolveCirclePenetration', 'sweepCircleAgainstObstacle'],
        description: 'Separa círculos superpuestos y calcula el punto seguro de choque antes de penetrar.',
      },
      {
        lines: 'L244–L404',
        title: 'Solver multi-obstáculo con sliding + barrido destructivo',
        symbols: ['sweepCircleAgainstObstacles', 'solveSweptCollision', 'collectObstaclesHitAlongSegment', 'segmentHitsCircle'],
        description: 'Itera hasta 4 pasos de deslizamiento sin trabarse en esquinas y expone `collectObstaclesHitAlongSegment` para que Turbo Negro barra cualquier muro/bloque sin saltar ninguno.',
      },
    ],
  },
  {
    id: 'public_obstacleGrid_js',
    path: 'public/obstacleGrid.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 109,
    role: 'Grilla espacial de 200 px (`obstacleGrid`) para consultar rápidamente obstáculos cercanos a un punto o segmento sin recorrer todo el mapa.',
    uses: ['public/config.js'],
    usedBy: ['public/gameFunctions.js', 'public/regionSystem.js', 'public/weaponSystem.js', 'public/brickSystem.js'],
    blocks: [
      {
        lines: 'L1–L109',
        title: 'Índice espacial de obstáculos',
        symbols: ['clear', 'getCellKey', 'addObstacle', 'getNearbyObstacles', 'isBlocked', 'removeObstacle'],
        description: 'Inserta y retira bloques negros, zonas azules y ladrillos en todas las celdas que intersectan su área.',
      },
    ],
  },
  {
    id: 'public_spatialHash_js',
    path: 'public/spatialHash.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 87,
    role: 'Grilla espacial ligera (`SPATIAL_HASH`) que acelera la detección de colisión entre enemigos cercanos en las 9 regiones activas.',
    uses: [],
    usedBy: ['public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L87',
        title: 'Hash 2D para bestias activas',
        symbols: ['SPATIAL_HASH', 'clear', 'insert', 'getNearby', 'debugDraw'],
        description: 'Agrupa índices de enemigos por celda y devuelve vecinos de las 9 celdas alrededor.',
      },
    ],
  },
  {
    id: 'public_regionSystem_js',
    path: 'public/regionSystem.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 493,
    role: 'Generador y gestor de memoria del mundo infinito 5×5 (carga) y 3×3 (IA activa): crea regiones escaladas desde la plantilla central y descarga las lejanas.',
    uses: ['public/config.js', 'public/gameState.js', 'public/obstacleGrid.js', 'public/brickSystem.js', 'public/gameFunctions.js'],
    usedBy: ['public/main.js', 'public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L118',
        title: 'Conversión de coordenadas, scaleFactor reversible y chequeo de exonave',
        symbols: ['resetAllRegions', 'getRegionKey', 'getRegionFromWorldCoords', 'loadRegion', 'getScaleFactorForRegion'],
        description: 'Delega en `computeRegionScaleFactor` preservando escalas selladas de regiones ya exploradas y aplicando descompresión o nueva compresión solo a regiones nuevas; revalida `ensureActiveExitTriangleAccessible`.',
      },
      {
        lines: 'L108–L339',
        title: 'Poblado de obstáculos, muros y bestias por región',
        symbols: ['createRegionContent', 'createBrickWallFromDefinition', 'createRegionVisuals', 'createEnemyInRegion'],
        description: 'Instancia obstáculos escalados, omite ladrillos ya destruidos en partidas guardadas, suprime líneas punteadas de borde de región y respeta cuotas de bestias.',
      },
      {
        lines: 'L340–L478',
        title: 'Descarga por distancia y activación de IA 3×3',
        symbols: ['unloadRegion', 'unloadDistantRegions', 'updateDynamicLoading', 'updateEnemyActivity', 'getActiveEnemies'],
        description: 'Descarga regiones más allá de distancia 4, mantiene 25 cargadas (LOAD_RADIUS=2) y pausa bestias fuera del bloque 3×3.',
      },
    ],
  },
  {
    id: 'public_renderBatching_js',
    path: 'public/renderBatching.js',
    folder: 'public/',
    layer: 'core-engine',
    lineCount: 109,
    role: 'Cola de agrupación de mutaciones DOM (`RENDER_BATCH`) para aplicar estilos y clases de HUD en un único frame evitando reflows dispersos.',
    uses: [],
    usedBy: ['public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L109',
        title: 'Cola y helpers de batching DOM',
        symbols: ['RENDER_BATCH', 'add', 'flush', 'setStyle', 'setTransform', 'setPosition', 'addClass'],
        description: 'Acumula operaciones visuales y las ejecuta de forma síncrona al final del cuadro.',
      },
    ],
  },

  // ======================== 3. ENTIDADES, ARMAS, AUDIO Y VISUAL ========================
  {
    id: 'public_terrainTextures_js',
    path: 'public/terrainTextures.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 1241,
    role: 'Generador procedural de texturas en offscreen Canvas (`TERRAIN_TEXTURES`): sintetiza agua animada con ondulaciones tenues y orgánicamente caóticas (domain warping toroidal sin líneas), suelo pétreo mineral continuo translúcido sin bordes de grilla (preservando el color progresivo del nivel), granito oscuro cristalino y grano de mampostería/grietas de ladrillo.',
    uses: [],
    usedBy: ['public/canvasRender.js', 'public/terrainTextures.test.ts'],
    blocks: [
      {
        lines: 'L1–L150',
        title: 'Ruido periódico sin costuras, desplazamiento de agua y grietas de ladrillo',
        symbols: ['TEXTURE_SPEC', 'hash2D', 'tileableValueNoise', 'computeWaterWaveOffset', 'computeBrickCracks'],
        description: 'Calcula ruido toroidal que envuelve sin cortes en los bordes del mosaico, deriva de ondulaciones del agua y líneas fracturadas deterministas por daño.',
      },
      {
        lines: 'L151–L1241',
        title: 'Síntesis offscreen por píxel (ImageData) con suelo mineral fino caótico, domain warping y CanvasPattern',
        symbols: ['buildWaterBaseCanvas', 'buildWaterCausticsCanvas', 'buildGraniteCanvas', 'buildStoneGrainCanvas', 'sampleFloorMineralHeight', 'evaluateFloorSlabPixel', 'buildFloorSlabsCanvas', 'createPatternSet', 'setPatternWorldOffset'],
        description: 'Crea los patrones repetibles una sola vez por contexto (agua tenue caótica, suelo pétreo fino y caótico de alta frecuencia sin bordes ni rayas, granito, grano pétreo) y los alinea con coordenadas del mundo vía DOMMatrix.',
      },
    ],
  },
  {
    id: 'public_beastTextures_js',
    path: 'public/beastTextures.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 1438,
    role: 'Generador procedural de sprites y patrones en Canvas (`BEAST_TEXTURES`): sintetiza piel orgánica rugosa con úlceras craterizadas para las 5 especies (Naranja 10 px, Fucsia 20 px, bestiAzul núcleo 24 px, Violeta núcleo 40 px, Verde 80 px) + nódulos de tentáculos verdes y azules, patrones mucosos toroidales traslúcidos y cadáveres colapsados reventados para las 5 especies (`CORPSE_SKIN_SPEC`).',
    uses: [],
    usedBy: ['public/canvasRender.js', 'public/directedCorpseSystem.js', 'public/beastTextures.test.ts'],
    blocks: [
      {
        lines: 'L1–L240',
        title: 'Paletas por especie, tentáculos verdes/azules y ruido de piel rugosa',
        symbols: ['BEAST_SKIN_SPEC', 'GREEN_TENTACLE_SKIN_SPEC', 'BLUE_TENTACLE_SKIN_SPEC', 'isSupportedTexturedBeast', 'getEnemyVariantIndex', 'sampleRugoseSkinHeight'],
        description: 'Define escalas de relieve, colores para las 5 bestias + segmentos nodulares de tentáculos verdes y azules y ruido nodular con domain-warping.',
      },
      {
        lines: 'L241–L945',
        title: 'Cráteres ulcerosos, iluminación 3D y patrones mucosos violeta/celeste',
        symbols: ['generateBeastUlcers', 'evaluateUlcerField', 'renderBeastDiskPixels', 'buildBeastSpriteCanvas', 'buildGreenTentacleSegmentSprite', 'buildBlueTentacleSegmentSprite', 'evaluateVioletSlimePixel', 'evaluateBlueSlimePixel', 'createVioletSlimePattern', 'createBlueSlimePattern'],
        description: 'Ubica úlceras lobuladas con bordes inflamados, renderiza segmentos nodulares para tentáculos verdes y azules y sintetiza hebras mucosas traslúcidas para las aureolas violeta y bestiAzul.',
      },
      {
        lines: 'L946–L1438',
        title: 'Cadáveres colapsados texturizados (Naranja, Fucsia, Verde, Violeta y bestiAzul)',
        symbols: ['CORPSE_SKIN_SPEC', 'isSupportedTexturedCorpse', 'getCorpseVariantIndex', 'renderBeastCorpsePixels', 'buildBeastCorpseSpriteCanvas'],
        description: 'Sintetiza siluetas desinfladas irregulares con pliegues radiales, fisura central reventada exponiendo vísceras húmedas, úlceras rotas y faldón traslúcido de membrana.',
      },
    ],
  },
  {
    id: 'public_canvasRender_js',
    path: 'public/canvasRender.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 3284,
    role: 'Capa única de dibujo 2D en Canvas (`CANVAS_RENDER`): renderiza suelo pétreo mineral continuo, caché de manchas (y su estampado progresivo al caer gotas 3D), cadáveres activos y permanentes en el suelo, obstáculos texturizados (destellos por encima de bloques negros), todas las bases de recarga, metamorfosis de la exonave en base, las 5 bestias, tentáculos, ácido, nave espacial, estelas y partículas.',
    uses: ['public/gameState.js', 'public/terrainTextures.js', 'public/beastTextures.js', 'public/shipEffectsLogic.js', 'public/violetBeastLogic.js', 'public/homeBaseLogic.js', 'public/rayoElectrico.js'],
    usedBy: ['public/main.js', 'public/gameFunctions.js', 'public/weaponSystem.js'],
    blocks: [
      {
        lines: 'L1–L300',
        title: 'Inicialización, caché de patrones, mucosidad violeta/azul y sprites pre-renderizados',
        symbols: ['CANVAS_RENDER.init', '_ensurePatterns', '_ensureVioletSlimePattern', '_ensureBlueSlimePattern', '_getGreenTentacleSprite', '_getBlueTentacleSprite', '_ensureWaterLayer', 'getObstacleLayerRank', '_getEnemySprite', '_getCorpseSprite'],
        description: 'Crea el canvas principal, inicializa patrones procedurales (terreno, suelo mineral continuo y mucosidad violeta/celeste), sprites nodulares de tentáculos verdes/azules, cadáveres texturizados y buffers offscreen.',
      },
      {
        lines: 'L301–L1484',
        title: 'Renderizado de Bestias, Cadáveres activos/permanentes, Tentáculos, Ácido y Proyectiles',
        symbols: ['drawVioletBeast', 'drawBlueBeast', 'drawEnemy', 'drawCorpses', 'drawTentacles', 'drawAcidPools', 'drawAcidSpits', 'drawProjectile'],
        description: 'Dibuja las aureolas transparentes de Bestia Violeta y bestiAzul recortando mucosidad en doble deriva + filamentos + menisco, cadáveres activos y permanentes colapsados, y tentáculos verdes/azules.',
      },
      {
        lines: 'L1485–L2131',
        title: 'Obstáculos texturizados (destellos encima de bloques negros) y Manchas por Tiles',
        symbols: ['drawObstacle', 'drawSlowZones', 'drawObstacles', '_syncStainTileBuckets', 'drawStains'],
        description: 'Compone zonas de agua con superposición más oscura y ondulaciones tenues, dibuja paredes/granito biselado y reserva los destellos de colisión (`isImpactEffect`) para renderizarse sobre los bloques negros.',
      },
      {
        lines: 'L2132–L2807',
        title: 'Bases múltiples, Exonave encastrable → Nueva Base, Casco y Propulsión',
        symbols: ['_getHomeBasePlatformSprite', '_getExoShipSprite', 'drawHomeBase', 'drawExitTriangle', 'drawDetachedExoShip', '_getShipThrusterPalette', '_drawThrusterPlume', 'drawPlayerShip'],
        description: 'Dibuja todas las bases en `getAllHomeBases`, la exonave encastrable y la animación en 3 fases de la exonave desacoplada transformándose (frenado → rotación arriba → eyección de boosters y cristalización en plataforma blanca).',
      },
      {
        lines: 'L2808–L3284',
        title: 'Partículas 3D con caída que pintan manchas, Suelo continuo y loop render()',
        symbols: ['spawnParticle', 'drawParticles', 'drawFloorSlabs', 'render', 'start', 'stop'],
        description: 'Simula partículas parabólicas (z, vz, zGravity) con sombra en suelo y estampa mancha permanente exacta al aterrizar (`stampStainType`); dibuja suelo continuo, efectos sobre bloques negros y fogonazos followPlayer.',
      },
    ],
  },
  {
    id: 'public_weaponSystem_js',
    path: 'public/weaponSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 1705,
    role: 'Define las 7 armas (Contact 0 a Minigun 6), munición, enfriamiento, disparo automático, proyectiles, rayos de arco, fogonazos en la punta y explosión radial de Bazooka.',
    uses: ['public/gameState.js', 'public/cooldownSystem.js', 'public/soundSystem.js', 'public/canvasRender.js', 'public/gameFunctions.js'],
    usedBy: ['public/main.js', 'public/touch-controls.js', 'public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L269',
        title: 'Especificación de las 7 armas, cambio y HUD de munición',
        symbols: ['WEAPON_SYSTEM.CONTACT..MINIGUN', 'init', 'addAmmo', 'switchWeapon', 'updateWeaponDisplay', 'updateAmmoDisplay'],
        description: 'Guarda daño, velocidad, rango, dispersión, capacidad y recarga de cada arma y actualiza los indicadores del HUD.',
      },
      {
        lines: 'L270–L502',
        title: 'Armas automáticas: Machinegun y Minigun (spin-up + calor)',
        symbols: ['startMachinegun', 'stopMachinegun', 'shootMachinegun', 'startMinigun', 'stopMinigun', 'shootMinigun'],
        description: 'Controla el bucle de sonido de ametralladora y el calentamiento progresivo (0→1000) que abre el cono de 5° a 23° en la Minigun.',
      },
      {
        lines: 'L503–L685',
        title: 'Disparo y creación de proyectiles (shoot / createProjectile)',
        symbols: ['shoot', 'createProjectile'],
        description: 'Verifica munición/cooldown, calcula origen exacto en la punta del triángulo y despacha proyectiles únicos, abanico de 8 (Shotgun) o Sniper perforante.',
      },
      {
        lines: 'L686–L1113',
        title: 'Anclaje en punta y Fogonazos direccionales de las 7 armas',
        symbols: ['getMuzzleOrigin', 'createRifleMuzzleEffect', 'createMachinegunMuzzleFlash', 'createMinigunMuzzleEffect', 'createSniperMuzzleEffect', 'createBazookaMuzzleEffect', 'createShotgunRecoilEffect'],
        description: 'Emite fogonazos followPlayer pegados a la punta (+8 px) sin desfase al girar o moverse y chispas personalizadas por arma.',
      },
      {
        lines: 'L1114–L1692',
        title: 'Arco Contact (0) y Explosión de Área Bazooka (5)',
        symbols: ['updateProjectile', 'executeContactStrike', 'applyBazookaAreaDamage', 'createBazookaExplosion'],
        description: 'Ejecuta el cono eléctrico de 45° de Contact (acortado por bloques negros) y la esfera radial magenta-púrpura + onda de 60 px de Bazooka.',
      },
    ],
  },
  {
    id: 'public_shipEffectsLogic_js',
    path: 'public/shipEffectsLogic.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 1357,
    role: 'Módulo puro y testeable para la nave, alternancia post-Turbo Negro (`resolvePostBlackTurboShipState`), exonave encastrable, chequeo estricto de accesibilidad del spawn (≥14–16 px), ciclo entrópico reversible y transformación en base: geometría/paleta del casco, flotación, duración `turbo_on`, BFS `findAccessibleExoSpawnPoint`, `isExoPointReachableFromPlayer` y `computeRegionScaleFactor`.',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/canvasRender.js', 'public/regionSystem.js', 'public/shipEffectsLogic.test.ts'],
    blocks: [
      {
        lines: 'L1–L30',
        title: 'Especificación de amplitudes, ciclos y volúmenes',
        symbols: ['SHIP_EFFECTS_SPEC'],
        description: 'Fija hoverAmpX: 0.68, hoverAmpY: 0.76, glowCycleMs: 2200, idleAudioVolume: 0.725 y moveAudioVolume: 1.09.',
      },
      {
        lines: 'L31–L160',
        title: 'Estelas direccionales, flotación armónica y pulso rojo',
        symbols: ['computeShipLocalMove', 'computeDirectionalTrails', 'computeIdleHoverOffset', 'computeIdleRedGlow'],
        description: 'Proyecta WASD respecto a la mira para plumas direccionales y calcula el desplazamiento armónico + brillo rojo concéntrico en reposo.',
      },
      {
        lines: 'L161–L720',
        title: 'Geometría del casco, exonave, duración `turbo_on` y transformación en Base',
        symbols: ['SHIP_HULL_SPEC', 'EXO_BOOSTER_SPEC (blackTurboDurationMs: 86136, exoTransformDurationSec: 1.8)', 'getPlayerShipHullGeometry', 'buildExitTriangleExoShipCanvas', 'createDetachedExoShipState', 'stepDetachedExoShipState', 'resolveShipAudioMode'],
        description: 'Calcula vértices/paleta del casco, sprite 4× de exonave encastrable, duración base del audio `turbo_on` y las fases de desaceleración, giro hacia arriba (-PI/2) y transformación de exonave en nueva base.',
      },
      {
        lines: 'L721–L1357',
        title: 'Accesibilidad BFS blindada, Ciclo Entrópico y Alternancia Rojo↔Azul',
        symbols: ['EXO_SPAWN_SPEC (exoClearancePx: 16, minBlackClearancePx: 14, maxSearchNodes: 15000)', 'ENTROPY_CYCLE_SPEC', 'isPointClearForExoShip', 'isSegmentClearForExoPath', 'isExoPointReachableFromPlayer', 'findAccessibleExoSpawnPoint', 'computeRegionScaleFactor', 'createContractiveReversionState', 'resolvePostBlackTurboShipState'],
        description: 'Ejecuta BFS de alcanzabilidad anti-túnel con hasta 15.000 nodos y piso estricto ≥14 px contra bloques negros; calcula la reversión a entropía contractiva y alterna el color de la nave (Azul↔Rojo inicial) tras cada Turbo Negro.',
      },
    ],
  },
  {
    id: 'public_soundSystem_js',
    path: 'public/soundSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 441,
    role: 'Motor de audio Web Audio API (`SOUND_SYSTEM`) con pool de GainNodes, límite global de voces (14), prioridades (0–2), ducking en segundo plano, consulta de duración (`getDurationMs`), arranque con `offsetSec` y callback `onEnded` discriminando cierre manual.',
    uses: ['Web Audio API'],
    usedBy: ['public/main.js', 'public/gameFunctions.js', 'public/weaponSystem.js', 'public/brickSystem.js', 'public/tentacleSystem.js'],
    blocks: [
      {
        lines: 'L1–L130',
        title: 'Inicialización, pool de nodos, precarga y consulta de duración',
        symbols: ['SOUND_SYSTEM.init', 'ensureContextRunning', 'getGainNode', 'releaseGainNode', 'load', 'ensureLoaded', 'getDurationMs'],
        description: 'Crea AudioContext/masterGain, decodifica MP3 bajo demanda y expone `getDurationMs(soundName)` para sincronizar duraciones reales como `turbo_on`.',
      },
      {
        lines: 'L131–L350',
        title: 'Prioridades (0–2), ducking, offset de reanudación y `onEnded`',
        symbols: ['priorities', 'hasForegroundActivity', 'updateAmbientDucking', 'play (offsetSec, onEnded)'],
        description: 'Da prioridad 2 a disparos, daño y recarga; soporta reproducción sin loop con inicio en `offsetSec` y callback `onEnded` limpio para sincronía tras pausas.',
      },
      {
        lines: 'L351–L441',
        title: 'Limpieza sin fugas (stop, stopSource, stopAll con `_stoppedManually`)',
        symbols: ['stop', 'stopSource', 'stopAll'],
        description: 'Detiene bucles o fuentes individuales marcando `_stoppedManually` para evitar disparar `onEnded` al pausar o morir.',
      },
    ],
  },
  {
    id: 'public_homeBaseLogic_js',
    path: 'public/homeBaseLogic.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 389,
    role: 'Lógica multi-base y plataforma de las Bases de Recarga (inicial en (1,1) y bases creadas por exonave): vértices (+1 px), sprite blanco-titanio texturizado, balizas rojas (0.0065 rad/ms), audio de recarga (1.15), `getNearestHomeBase`, `stepMultiHomeBaseRecharge` y `createTransformedBaseRecord`.',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/canvasRender.js', 'public/main.js'],
    blocks: [
      {
        lines: 'L1–L50',
        title: 'Geometría, audio de recarga y detección de centrado en base',
        symbols: ['HOME_BASE_SPEC', 'getHomeBaseVertices', 'isPlayerOnHomeBase'],
        description: 'Define radio de recarga r <= 9 px, volumen prioritario de recarga (1.15) y los tres vértices donde titilan las balizas rojas.',
      },
      {
        lines: 'L51–L275',
        title: 'Recarga simple, búsqueda segura en (1,1) y textura de plataforma',
        symbols: ['stepHomeBaseRecharge', 'isPointClearOfSolidObstacles', 'ensureSafeHomeBaseInRegion11', 'buildHomeBasePlatformCanvas'],
        description: 'Recupera ~1.03 HP/s, garantiza posición libre en (1,1) y genera el sprite 4× de la plataforma blanco-titanio.',
      },
      {
        lines: 'L276–L389',
        title: 'Soporte multi-base, selección de base más cercana y registro',
        symbols: ['getAllHomeBases', 'getNearestHomeBase', 'stepMultiHomeBaseRecharge', 'createTransformedBaseRecord'],
        description: 'Combina base inicial y `extraBases`, resuelve la base más cercana para la flecha del minimapa, recarga al jugador al centrarse en cualquiera de ellas y evita duplicados cercanos al registrar nuevas bases.',
      },
    ],
  },
  {
    id: 'public_blueBeastLogic_js',
    path: 'public/blueBeastLogic.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 463,
    role: 'Reglas puras de bestiAzul: spawn en pack de 10 sobre 5×5 regiones, doble círculo (núcleo 24 px + aura 45 px), autopenalización de velocidad, predicción y salvas ácidas.',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/violetBeastLogic.test.ts'],
    blocks: [
      {
        lines: 'L1–L168',
        title: 'Especificación y selección de regiones separadas',
        symbols: ['BLUE_BEAST_SPEC', 'shouldSpawnBlueBeast', 'selectBlueBeastCandidateRegions', 'isBlueSpawnSeparated'],
        description: 'Habilita bestiAzul solo tras Jugador Azul y asegura separación mínima (520 px entre pares, 340 px al jugador).',
      },
      {
        lines: 'L169–L333',
        title: 'Doble círculo, separación de núcleos y velocidad predictiva',
        symbols: ['computeBlueBeastSpeedFactor', 'resolveBlueBeastCoreSeparation', 'segmentHitsRect', 'computeBlueBeastVelocity'],
        description: 'Reduce velocidad a 0.52× / 0.36× cuando el aura roza muros, zonas azules o balas, evitando detenerla por completo.',
      },
      {
        lines: 'L334–L463',
        title: 'Salva triple de escupida ácida y charcos permanentes',
        symbols: ['createAcidSpitVolley', 'createAcidPoolShape', 'createPermanentAcidStains'],
        description: 'Calcula los 3 proyectiles [-0.15, 0, +0.15] rad, la forma del charco temporal y las manchas ácidas guardables.',
      },
    ],
  },
  {
    id: 'public_violetBeastLogic_js',
    path: 'public/violetBeastLogic.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 607,
    role: 'Reglas puras de la Bestia Violeta: spawn en frontera 4–5, aura viscosa deformable de 72 rayos, absorción de hasta 8 bestias menores, 420 manchas al morir y física de patinaje.',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/canvasRender.js', 'public/violetBeastLogic.test.ts'],
    blocks: [
      {
        lines: 'L1–L105',
        title: 'Parámetros de especie, paletas y daño de núcleo (1/10 barra)',
        symbols: ['VIOLET_BEAST_SPEC', 'isVioletSpawnRegion', 'shouldSpawnVioletBeast', 'computeVioletCoreContactDamage'],
        description: 'Define núcleo de 40 px, aura base de 160 px, máximo 4 en mapa y daño exacto de 9.9 HP al choque.',
      },
      {
        lines: 'L106–L315',
        title: 'Raycasting de aura adaptable (72 rayos) alrededor de obstáculos',
        symbols: ['rayRectHitDistance', 'computeAdaptiveAuraPolygon', 'blendAdaptiveAuraRadii', 'isPointInsideAdaptiveAura'],
        description: 'Deforma el aura alrededor de bloques negros y muros permitiendo que se filtre por grietas sin atravesar paredes.',
      },
      {
        lines: 'L316–L477',
        title: 'Movimiento, absorción de enjambre y muerte con 420 manchas',
        symbols: ['computeVioletBeastVelocity', 'canVioletAbsorbEnemy', 'computeAbsorbedTargetStep', 'releaseAbsorbedBeastsForViolet', 'createVioletDeathStains'],
        description: 'Atrapa y orbita naranjas/fucsias dentro del aura, las suelta al morir y genera las 420 manchas permanentes de mugre violeta.',
      },
      {
        lines: 'L478–L585',
        title: 'Patinaje caótico del jugador sobre mugre violeta',
        symbols: ['isPlayerOnVioletStain', 'computeVioletSlipStep'],
        description: 'Reduce tracción al pisar mugre violeta acelerando hasta 7.8 px/frame con derrape lateral.',
      },
    ],
  },
  {
    id: 'public_tentacleSystem_js',
    path: 'public/tentacleSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 644,
    role: 'Sistema de tentáculos articulados (`TENTACLE_SYSTEM`) para Bestia Verde (5×6 segs) y bestiAzul (6×11 segs): ondas sinusoide, agarre (reseteado al entrar en Turbo Negro) y corte de subcadenas.',
    uses: ['public/gameState.js', 'public/soundSystem.js', 'public/canvasRender.js'],
    usedBy: ['public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L250',
        title: 'Creación y cinemática de segmentos articulados',
        symbols: ['createTentaclesForGreenEnemy', 'updateTentacles'],
        description: 'Construye tentáculos según tipo (Verde 60 px o Azul 145 px con reacción a 460 px) y ondula segmentos persiguiendo al jugador.',
      },
      {
        lines: 'L251–L350',
        title: 'Agarre, drenaje de vida y liberación segura en Turbo Negro',
        symbols: ['checkPlayerGrab', 'updateGrabEffect', 'applyGrabDamage'],
        description: 'Ralentiza al jugador a la mitad cuando un segmento lo alcanza, resta 2 HP cada 1000 ms y limpia agarres durante Turbo Negro.',
      },
      {
        lines: 'L351–L644',
        title: 'Daño a segmentos, corte de subcadena y limpieza',
        symbols: ['checkProjectileCollision', 'destroyTentacleSegment', 'createSegmentExplosion', 'removeAllTentaclesForEnemy'],
        description: 'Cada segmento tiene 10 HP; al destruirse corta todos los segmentos posteriores hacia la punta y otorga +150 score.',
      },
    ],
  },
  {
    id: 'public_directedCorpseSystem_js',
    path: 'public/directedCorpseSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 1128,
    role: 'Cadáveres colapsados permanentes y salpicadura viscosa en arco parabólico para las 5 especies (Naranja ligera, Fucsia intermedia, Verde/Azul/Violeta pesadas con mayor alcance y menor área de daño en Verde), estampando manchas permanentes justo donde aterriza cada gota.',
    uses: ['public/gameState.js', 'public/beastTextures.js', 'public/canvasRender.js'],
    usedBy: ['public/gameFunctions.js', 'public/canvasRender.js'],
    blocks: [
      {
        lines: 'L1–L252',
        title: 'Niveles de salpicadura por especie y emisor parabólico viscoso',
        symbols: ['_getTierConfig (orange/fuchsia/heavy)', '_spawnChaoticSplashDroplet', '_getStainType'],
        description: 'Elimina los bordes rectos de cono usando distribución acampanada + 32% caótico, gotas viscosas lentas con altura z/vz/gravedad y etiqueta de mancha para estampar el suelo al aterrizar.',
      },
      {
        lines: 'L253–L610',
        title: 'Transformación de bestia en cadáver, manchas centrales y ondas de goterones',
        symbols: ['transformEnemyToCorpse', 'transformEnemyVisual', 'createStaticStains', 'startDirectedParticleSystem'],
        description: 'Crea el cadáver tóxico temporal (11–30 s) y emite oleadas de goterones viscosos que pintan manchas progresivamente al caer.',
      },
      {
        lines: 'L611–L1128',
        title: 'Salpicadura inicial (área ×2.75 en Verde), pestilencia y persistencia en `permanentCorpses`',
        symbols: ['checkDirectedSplashDamage', 'checkContactDamage', 'removeOrganicCorpse', 'permanentCorpses (cap 500)', 'clearAllCorpses'],
        description: 'Aplica daño inicial de salpicadura + pestilencia y, al expirar la toxicidad, conserva el cadáver colapsado en `permanentCorpses` como marca visual permanente.',
      },
    ],
  },
  {
    id: 'public_brickSystem_js',
    path: 'public/brickSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 543,
    role: 'Sistema de muros de ladrillos destructibles (`BRICK_SYSTEM`, 5 HP): grietas visuales progresivas, demolición, escombros inestables y manchas de ladrillo roto.',
    uses: ['public/gameState.js', 'public/obstacleGrid.js', 'public/soundSystem.js', 'public/rubbleSystem.js'],
    usedBy: ['public/regionSystem.js', 'public/gameFunctions.js', 'public/weaponSystem.js'],
    blocks: [
      {
        lines: 'L1–L210',
        title: 'Definición de muros, escalado por región e impactos',
        symbols: ['createWallDefinition', 'createBricksFromWall', 'applyDamageVisual', 'createBrickImpactEffect'],
        description: 'Divide muros principales (80–120×4 px) o menores (30–50×2 px) en ladrillos individuales con clave única persistible.',
      },
      {
        lines: 'L211–L543',
        title: 'Destrucción, onda, escombros y manchas persistentes',
        symbols: ['destroyBrick', 'createPersistentBrickRubble', 'createBrickStain', 'createBrickFragmentRubble'],
        description: 'Registra brickKey en destroyedBricks para que siga roto al recargar partida, suma +20 score y crea escombros de suelo.',
      },
    ],
  },
  {
    id: 'public_rubbleSystem_js',
    path: 'public/rubbleSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 131,
    role: 'Inestabilidad por escombros (`RUBBLE_SYSTEM`): detecta si el jugador pisa ladrillos rotos y desvía levemente su trayectoria salvo en Turbo Dorado.',
    uses: ['public/gameState.js', 'public/soundSystem.js'],
    usedBy: ['public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L131',
        title: 'Sensor de 18 px y desvío aleatorio cada 300 ms',
        symbols: ['RUBBLE_SYSTEM', 'checkPlayerOnRubble', 'applyUnstableEffect', 'createRubbleEffectIndicator', 'reset'],
        description: 'Activa el borde gris #888888 (.unstable) y aplica un vector de desvío 0.3 cuando caminas sobre escombros.',
      },
    ],
  },
  {
    id: 'public_rayoElectrico_js',
    path: 'public/rayoElectrico.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 258,
    role: 'Generador y renderizador procedural de rayos eléctricos (`RAYO`) en Canvas para Contact y la onda de fusión del Evento Especial.',
    uses: [],
    usedBy: ['public/canvasRender.js', 'public/weaponSystem.js', 'public/gameFunctions.js'],
    blocks: [
      {
        lines: 'L1–L185',
        title: 'Generación fractal de segmentos de rayo y chispas',
        symbols: ['RAYO.crearBolt', 'crearChispas', 'generarArcoBolt', 'generarPuntosBolt'],
        description: 'Construye trayectorias quebradas con jitter y destellos iniciales/finales.',
      },
      {
        lines: 'L186–L258',
        title: 'Dibujo Canvas con doble capa (glow + núcleo blanco)',
        symbols: ['RAYO.dibujarBolt'],
        description: 'Renderiza los rayos optimizando culling fuera de pantalla.',
      },
    ],
  },
  {
    id: 'public_colorSystem_js',
    path: 'public/colorSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 263,
    role: 'Sistema cromático global reversible (`COLOR_SYSTEM`) para suelo y barra de exploración (`#level-bar`): interpola #16213e → #e94560 en 0–32 y tras Turbo Negro regresa paulatinamente de rojo al azul inicial (#16213e).',
    uses: ['public/gameState.js'],
    usedBy: ['public/gameFunctions.js', 'public/regionSystem.js', 'public/main.js'],
    blocks: [
      {
        lines: 'L1–L263',
        title: 'Ciclo cromático reversible Azul ↔ Rojo y barra HUD',
        symbols: ['COLOR_SYSTEM', 'getColorForLevel', 'getCycleProgress', 'getFloorColorForState', 'getLevelBarVisualState', 'advanceCycleOnBlackTurboFinish', 'updateVisualProgress', 'applyColorTransition'],
        description: 'Calcula el tono global del suelo y el gradiente de la barra de exploración tanto hacia rojo como en retorno de rojo hacia el azul inicial tras Turbo Negro.',
      },
    ],
  },
  {
    id: 'public_cooldownSystem_js',
    path: 'public/cooldownSystem.js',
    folder: 'public/',
    layer: 'entities-fx',
    lineCount: 132,
    role: 'Control de ráfagas y barra inferior de recarga por arma (`COOLDOWN_SYSTEM`), contando disparos antes del enfriamiento.',
    uses: ['public/gameState.js', 'public/soundSystem.js'],
    usedBy: ['public/weaponSystem.js', 'public/main.js'],
    blocks: [
      {
        lines: 'L1–L132',
        title: 'Conteo de tiros y temporizador de barra inferior',
        symbols: ['COOLDOWN_SYSTEM', 'getShots', 'incrementShots', 'startCooldown', 'endCooldown', 'reset'],
        description: 'Muestra #cooldown-indicator con progreso animado y dispara sonido cooldown cuando corresponde.',
      },
    ],
  },

  // ======================== 4. ENTRADA, BOOT, CONFIG Y HERRAMIENTAS ========================
  {
    id: 'index_html',
    path: 'index.html',
    folder: 'root /',
    layer: 'shell-tools',
    lineCount: 190,
    role: 'Documento HTML principal del juego: define pantalla de título, mount del lobby React, instrucciones, barras HUD, minimapa, contenedor del juego y carga ordenada de scripts (?v=...).',
    uses: ['public/styles.css', 'public/*.js', 'src/main.tsx'],
    usedBy: ['server.ts', 'vite.config.ts'],
    blocks: [
      {
        lines: 'L1–L96',
        title: 'Meta tags, pantalla de título (#start-screen) e instrucciones',
        symbols: ['#start-screen', '#auth-lobby-mount', '#instructions-box', '#start-button'],
        description: 'Contiene el título triangul0, el punto de montaje para Login/Registro de React y la guía de teclas.',
      },
      {
        lines: 'L97–L156',
        title: 'HUD fijo, Minimapa, Barra Cooldown y Contenedor del Mundo',
        symbols: ['#top-hud', '#minimap', '#cooldown-indicator', '#game-wrapper', '#player', '#game-over-screen'],
        description: 'Estructura visual fija del jugador, vida, turbo, nivel, arma/munición, puntaje y pantalla de Game Over.',
      },
      {
        lines: 'L157–L190',
        title: 'Carga ordenada de los scripts del motor y React',
        symbols: ['#root', 'script src=/*.js?v=...'],
        description: 'Carga soundSystem?v=9, shipEffectsLogic?v=18, colorSystem?v=8, gameState?v=9, regionSystem?v=9, canvasRender?v=40, directedCorpseSystem?v=25, homeBaseLogic?v=6, gameFunctions?v=46, main.js?v=36 y finalmente /src/main.tsx.',
      },
    ],
  },
  {
    id: 'public_config_js',
    path: 'public/config.js',
    folder: 'public/',
    layer: 'shell-tools',
    lineCount: 10,
    role: 'Constantes globales fundamentales del mundo y la física (tamaño de región 600×600, sector 200 px, vida máxima 99 y radio de carga 2).',
    uses: [],
    usedBy: ['public/gameFunctions.js', 'public/regionSystem.js', 'public/obstacleGrid.js', 'public/main.js'],
    blocks: [
      {
        lines: 'L1–L10',
        title: 'Constantes de mundo, región y vida',
        symbols: ['REGION_WIDTH (600)', 'REGION_HEIGHT (600)', 'SECTOR_WIDTH (200)', 'MAX_LIVES (99)', 'LOAD_RADIUS (2)', 'REGION_UNLOAD_DISTANCE (4)'],
        description: 'Valores maestros compartidos por generación de mapa, minimapa, colisiones y HUD.',
      },
    ],
  },
  {
    id: 'public_aimClamp_js',
    path: 'public/aimClamp.js',
    folder: 'public/',
    layer: 'shell-tools',
    lineCount: 58,
    role: 'Función pura `clampAim` para que la mira (ratón o joystick) quede siempre dentro del área visible de la ventana pese al zoom de #game-wrapper.',
    uses: [],
    usedBy: ['public/main.js', 'public/touch-controls.js'],
    blocks: [
      {
        lines: 'L1–L58',
        title: 'Cálculo de límites visibles y recorte de mira',
        symbols: ['calcularLimitesVisibles', 'clampAim'],
        description: 'Proyecta el rectángulo escalado al espacio lógico 600×600 y acota coordenadas (x, y).',
      },
    ],
  },
  {
    id: 'public_touch_controls_js',
    path: 'public/touch-controls.js',
    folder: 'public/',
    layer: 'shell-tools',
    lineCount: 1357,
    role: 'Sistema multitouch completo para móviles/tablets (`TouchControls`): joysticks duales (movimiento + mira), botones de disparo, cambio de arma, turbo, minimapa y guardado.',
    uses: ['public/gameState.js', 'public/weaponSystem.js', 'public/aimClamp.js', 'window.TRIANGUL0_PERSISTENCE'],
    usedBy: ['index.html'],
    blocks: [
      {
        lines: 'L1–L288',
        title: 'Detección táctil, creación DOM de joysticks y auto-test',
        symbols: ['TouchControls', 'detectTouchDevice', 'init', 'createElements', 'runSelfTest'],
        description: 'Construye la superposición táctil y expone métodos de verificación de geometría.',
      },
      {
        lines: 'L289–L561',
        title: 'Botones de acción y enlace de eventos Pointer/Touch',
        symbols: ['Fire button', 'Weapon cycle', 'Turbo', 'Minimap toggle', 'Cloud Save button', 'bindEvents'],
        description: 'Agrega botones alrededor de ambos joysticks incluyendo el botón directo de guardado en nube.',
      },
      {
        lines: 'L562–L1212',
        title: 'Handlers independientes por dedo (multitouch real)',
        symbols: ['onJoyStart/Move/End', 'onLookStart/Move/End', 'onFireStart/End', 'onWeaponSelect', 'onTurboStart/End', 'clampAimToVisibleScreen'],
        description: 'Rastrea touch identifiers por separado para mover, apuntar, disparar y activar turbo al mismo tiempo.',
      },
      {
        lines: 'L1213–L1357',
        title: 'Suite interna de pruebas táctiles simuladas',
        symbols: ['runAutomatedTest', 'createMockTouchEvent', 'getTestResults'],
        description: 'Permite validar eventos táctiles simulados sin hardware físico.',
      },
    ],
  },
  {
    id: 'public_styles_css',
    path: 'public/styles.css',
    folder: 'public/',
    layer: 'shell-tools',
    lineCount: 2072,
    role: 'Hoja de estilos principal del juego: pantalla inicial, HUD, #player triangular y sus estados visuales, anuncio flotante de nueva base/sector (`.exo-base-announcement`), minimapa, cursores, overlays táctiles y modo responsive.',
    uses: [],
    usedBy: ['index.html'],
    blocks: [
      {
        lines: 'L1–L580',
        title: 'Lobby, HUD barras y estilos base del triángulo (#player)',
        symbols: ['#start-screen', '#top-hud', '#player', '.unstable', '.pestilent', '.turbo-active'],
        description: 'Define la forma triangular CSS de 16 px, colores por estado (normal/turbo/escombros/pestilencia) y animaciones base.',
      },
      {
        lines: 'L581–L2072',
        title: 'Mira, Game Over, Minimapa, Joystick táctil, `.blue-player` y `.exo-base-announcement`',
        symbols: ['#cursor', '#minimap', '#game-over-screen', '#tc-*', '.blue-player', '.exo-base-announcement'],
        description: 'Estiliza todos los controles de pantalla, estados del Jugador Azul, el anuncio de transformación de exonave en nueva base y adaptaciones móviles.',
      },
    ],
  },
  {
    id: 'public_styles_v3_css',
    path: 'public/styles-v3.css',
    folder: 'public/',
    layer: 'shell-tools',
    lineCount: 1775,
    role: 'Versión anterior/respaldo histórico de la hoja de estilos del juego en public/ (index.html carga actualmente styles.css?v=10).',
    uses: [],
    usedBy: ['Respaldo histórico (sin carga activa en index.html)'],
    blocks: [
      {
        lines: 'L1–L1775',
        title: 'Estilos v3 heredados de UI, jugador y controles táctiles',
        symbols: ['#player', '#top-hud', '.minimap-region'],
        description: 'Conservada en public/ como referencia previa; si editas estilos del juego vivo debes usar public/styles.css.',
      },
    ],
  },
  {
    id: 'src_index_css',
    path: 'src/index.css',
    folder: 'src/',
    layer: 'shell-tools',
    lineCount: 233,
    role: 'Estilos Tailwind CSS v4 + clases personalizadas para los paneles de Login, Registro, HUD de sesión/guardado y mensajes toast de React.',
    uses: ['tailwindcss'],
    usedBy: ['src/main.tsx'],
    blocks: [
      {
        lines: 'L1–L233',
        title: 'Estilos de PersistenceShell',
        symbols: ['@import "tailwindcss"', 'lobby card', 'toast', 'pause overlay'],
        description: 'Da formato a la tarjeta de autenticación y a los controles flotantes sin pisar el CSS del juego.',
      },
    ],
  },
  {
    id: 'scripts_tabla_maestra',
    path: 'scripts/tablaMaestraData.ts + tablaMaestraLogic.ts + generateTablaMaestra.ts',
    folder: 'scripts/',
    layer: 'shell-tools',
    lineCount: 2511,
    role: 'Generador de la Tabla Maestra de reglas del juego (tabla-maestra/index.html): matrices cruzadas, catálogo de armas/bestias/estados, simulador procedural y huecos de diseño.',
    uses: [],
    usedBy: ['server.ts (/tabla-maestra)', 'vite.config.ts', 'scripts/tablaMaestra.test.ts'],
    blocks: [
      {
        lines: 'tablaMaestraData.ts (1032 L)',
        title: 'Datos de catálogo, 4 matrices, reglas de mundo y huecos',
        symbols: ['CATALOG_ITEMS', 'MATRICES', 'PROCEDURAL_GAPS', 'COMBINATOR_PRESETS', 'WORLD_RULES_SUMMARY'],
        description: 'Fuente única de estadísticas de las 7 armas, 5 especies, 9 estados, 10 sub-entidades, 7 elementos de mundo y reglas de nave/exonave.',
      },
      {
        lines: 'tablaMaestraLogic.ts (1470 L)',
        title: 'Filtros puros, simulador de escala/color y plantilla HTML',
        symbols: ['filterCatalogItems', 'simulateRegionScale', 'buildStandaloneHtmlExport'],
        description: 'Genera el HTML autónomo sin dependencias externas servido en /tabla-maestra y descargable offline.',
      },
      {
        lines: 'generateTablaMaestra.ts (9 L)',
        title: 'Script CLI generador',
        symbols: ['writeFileSync(tabla-maestra/index.html)'],
        description: 'Se ejecuta con tsx para actualizar el HTML estático tras cualquier cambio de reglas.',
      },
    ],
  },
  {
    id: 'scripts_mapa_codigo',
    path: 'scripts/mapaCodigoData.ts + mapaCodigoLogic.ts + generateMapaCodigo.ts',
    folder: 'scripts/',
    layer: 'shell-tools',
    lineCount: 2812,
    role: 'Este mismo Mapa del Código interactivo (mapa-codigo/index.html): índice de capas, árbol de archivos, bloques por líneas, flujos de ejecución y guía rápida de dónde editar.',
    uses: [],
    usedBy: ['server.ts (/mapa-codigo)', 'vite.config.ts', 'scripts/mapaCodigo.test.ts'],
    blocks: [
      {
        lines: 'mapaCodigoData.ts',
        title: 'Inventario estructurado del repositorio y flujos',
        symbols: ['CODE_LAYERS', 'LIFECYCLE_FLOWS', 'CODE_FILES', 'QUICK_CHANGE_GUIDE'],
        description: 'Describe cada archivo del proyecto por bloques con su rango de líneas y relaciones.',
      },
      {
        lines: 'mapaCodigoLogic.ts + generateMapaCodigo.ts',
        title: 'Buscador puro y compilador HTML autónomo',
        symbols: ['filterCodeFiles', 'groupFilesByFolder', 'buildMapaCodigoHtmlExport'],
        description: 'Genera mapa-codigo/index.html listo para abrir en /mapa-codigo o descargar en /Triangul0_Mapa_Codigo.html.',
      },
    ],
  },
  {
    id: 'scripts_pack_zip',
    path: 'scripts/packageZipLogic.ts + buildZip.ts + packageZip.test.ts',
    folder: 'scripts/',
    layer: 'shell-tools',
    lineCount: 181,
    role: 'Empaquetador oficial del archivo Triangul0.zip (npm run pack:zip): garantiza incluir el juego completo, tabla-maestra/index.html y mapa-codigo/index.html excluyendo node_modules y temporales.',
    uses: ['scripts/generateTablaMaestra.ts', 'scripts/generateMapaCodigo.ts'],
    usedBy: ['server.ts (/Triangul0.zip)', 'package.json (pack:zip)'],
    blocks: [
      {
        lines: 'packageZipLogic.ts + packageZip.test.ts',
        title: 'Reglas de manifiesto y validación de contenido',
        symbols: ['REQUIRED_ZIP_ENTRIES', 'collectPackageZipFiles', 'shouldIncludeZipEntry'],
        description: 'Valida que no falte el juego, la Tabla Maestra ni el Mapa del Código al armar el .zip.',
      },
      {
        lines: 'buildZip.ts',
        title: 'Generador verificado de Triangul0.zip',
        symbols: ['collectPackageZipFiles', 'zipfile.testzip'],
        description: 'Compila Triangul0.zip en raíz y verifica su integridad antes de reemplazar el archivo anterior.',
      },
    ],
  },
  {
    id: 'config_build_files',
    path: 'package.json + vite.config.ts + tsconfig.json + vercel.json + metadata.json',
    folder: 'root /',
    layer: 'shell-tools',
    lineCount: 138,
    role: 'Configuración de dependencias, compilación Vite/TypeScript, copia de vistas estáticas a dist/ y despliegue en Vercel.',
    uses: [],
    usedBy: ['Entorno Node / Vite / Vercel'],
    blocks: [
      {
        lines: 'package.json (39 L)',
        title: 'Scripts dev/build/start/lint y dependencias',
        symbols: ['dev: tsx server.ts', 'build: vite build', 'lint: tsc --noEmit', 'pack:zip'],
        description: 'Define React 19, Express, MongoDB, Tailwind v4 y tsx.',
      },
      {
        lines: 'vite.config.ts (54 L)',
        title: 'Plugins React/Tailwind y copia post-build',
        symbols: ['closeBundle', 'dist/tabla-maestra', 'dist/mapa-codigo'],
        description: 'Copia los HTML autónomos y assets dentro de dist/ al ejecutar npm run build.',
      },
      {
        lines: 'tsconfig.json / vercel.json / metadata.json',
        title: 'Opciones TypeScript, reescrituras de URL Vercel y metadatos',
        symbols: ['rewrites (/api -> api/index.ts, /juego -> /)'],
        description: 'Asegura compatibilidad en servidor local y despliegue serverless.',
      },
    ],
  },
];

export const QUICK_CHANGE_GUIDE: QuickChangeTarget[] = [
  {
    id: 'chg_ship_effects',
    intent: 'Cambiar flotación en reposo, pulso rojo, Turbo Negro, exonave → nueva base o volumen de la nave',
    category: 'Nave y Audio',
    primaryFile: 'public/shipEffectsLogic.js',
    blockHint: 'SHIP_EFFECTS_SPEC, EXO_BOOSTER_SPEC, EXO_SPAWN_SPEC, findAccessibleExoSpawnPoint, stepDetachedExoShipState, resolvePostBlackTurboShipState',
    relatedFiles: ['public/gameFunctions.js (L4820–L5701)', 'public/canvasRender.js (L2142–L2807)', 'public/soundSystem.js', 'public/main.js'],
    note: 'findAccessibleExoSpawnPoint + ensureNeighborRegionsLoadedForExo + isExoPointReachableFromPlayer garantizan despeje ≥14–16 px; resolvePostBlackTurboShipState alterna Nave Azul ↔ Roja (#e94560) cada vez que finaliza Turbo Negro (~86136 ms).',
  },
  {
    id: 'chg_weapons',
    intent: 'Ajustar daño, alcance, cadencia, calor o fogonazos de cualquiera de las 7 armas',
    category: 'Combate',
    primaryFile: 'public/weaponSystem.js',
    blockHint: 'WEAPON_SYSTEM.CONTACT..MINIGUN, shoot, create*MuzzleEffect, createBazookaExplosion',
    relatedFiles: ['public/cooldownSystem.js', 'public/canvasRender.js', 'public/rayoElectrico.js'],
    note: 'Las estadísticas base están al inicio de weaponSystem.js y cada arma tiene su método dedicado de fogonazo anclado en punta.',
  },
  {
    id: 'chg_beasts',
    intent: 'Modificar aspecto rugoso/úlceras, salpicaduras viscosas, manchas al caer o comportamiento de Naranja, Fucsia, Verde, bestiAzul o Violeta',
    category: 'Enemigos / IA',
    primaryFile: 'public/directedCorpseSystem.js',
    blockHint: '_getTierConfig, _spawnChaoticSplashDroplet, permanentCorpses / Bloque 5 y 10 de gameFunctions.js',
    relatedFiles: ['public/beastTextures.js', 'public/blueBeastLogic.js', 'public/violetBeastLogic.js', 'public/tentacleSystem.js', 'public/canvasRender.js (drawParticles)'],
    note: 'Las gotas viscosas pintan manchas permanentes al impactar el suelo en drawParticles (canvasRender.js) y los cadáveres quedan en `permanentCorpses`.',
  },
  {
    id: 'chg_world_regions',
    intent: 'Cambiar generación de regiones infinitas, muros de ladrillos o progresión de color',
    category: 'Mapa Procedural',
    primaryFile: 'public/regionSystem.js',
    blockHint: 'getScaleFactorForRegion, createRegionContent, updateDynamicLoading',
    relatedFiles: ['public/gameFunctions.js (L791–L1090, L4694–L4755, L5300–L5395)', 'public/brickSystem.js', 'public/colorSystem.js', 'public/shipEffectsLogic.js'],
    note: 'La plantilla base se escala según getScaleFactorForRegion (sellada tras visitar) y el color global + barra #level-bar alternan #16213e ↔ #e94560 por cada ciclo completado.',
  },
  {
    id: 'chg_home_base',
    intent: 'Ajustar Bases de Recarga (inicial + exonaves transformadas), velocidad de curación, balizas rojas, su audio o la flecha del minimapa',
    category: 'Bases de Recarga',
    primaryFile: 'public/homeBaseLogic.js',
    blockHint: 'HOME_BASE_SPEC, getAllHomeBases, getNearestHomeBase, stepMultiHomeBaseRecharge, createTransformedBaseRecord',
    relatedFiles: ['public/canvasRender.js (L2132–L2450)', 'public/gameFunctions.js (L153–L625, L5000–L5255)', 'src/shared/saveRules.ts'],
    note: 'Las bases adicionales generadas por exonaves se agregan en `gameState.homeBases` (y `world.extraBases`); updateMinimapCached apunta la flecha del borde a getNearestHomeBase() y marca la exonave aunque esté fuera de rango.',
  },
  {
    id: 'chg_save_auth',
    intent: 'Cambiar qué se guarda con la tecla G vs Game Over, o la pantalla de Login/Lobby',
    category: 'Cuenta y Nube',
    primaryFile: 'src/shared/saveRules.ts',
    blockHint: 'buildSaveSnapshot, buildGameOverWorldSave, sanitizeExtraBases, buildHydratedLoadState',
    relatedFiles: ['src/components/PersistenceShell.tsx', 'src/server/app.ts', 'src/server/store.ts', 'public/main.js'],
    note: 'Cualquier campo nuevo persistible debe agregarse en getSavePayload() (main.js) + saveRules.ts + hidratación en initGame().',
  },
  {
    id: 'chg_controls_hud',
    intent: 'Editar teclas, botones táctiles, zoom responsive, barras HUD o anuncios de sector/base',
    category: 'Controles y UI',
    primaryFile: 'public/main.js',
    blockHint: 'L663–L905 (Teclado/Mouse) y L1175–L1272 (handleResize / pause / audio)',
    relatedFiles: ['index.html', 'public/styles.css', 'public/touch-controls.js', 'public/aimClamp.js'],
    note: 'Recordá actualizar index.html (?v=...) al modificar public/styles.css o scripts JS en public/.',
  },
  {
    id: 'chg_offline_docs',
    intent: 'Actualizar la Tabla Maestra de mecánicas o este Mapa del Código tras cambios grandes',
    category: 'Documentación Viva',
    primaryFile: 'scripts/tablaMaestraData.ts',
    blockHint: 'CATALOG_ITEMS, MATRICES, WORLD_RULES_SUMMARY / scripts/mapaCodigoData.ts',
    relatedFiles: ['scripts/generateTablaMaestra.ts', 'scripts/generateMapaCodigo.ts', 'scripts/buildZip.ts'],
    note: 'Corré generateTablaMaestra.ts, generateMapaCodigo.ts y npm run pack:zip para regenerar ambos HTML autónomos y Triangul0.zip.',
  },
];
