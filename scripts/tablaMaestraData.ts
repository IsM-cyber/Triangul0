export type CatalogCategory = 'states' | 'weapons' | 'enemies' | 'subentities' | 'world';

export interface CatalogColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
}

export interface CatalogItem {
  id: string;
  category: CatalogCategory;
  name: string;
  subtitle: string;
  accentHex: string;
  metrics: Record<string, string>;
  special: string;
}

export type InteractionTone = 'lethal' | 'damage' | 'control' | 'bypass' | 'blocked' | 'gap' | 'neutral';

export interface MatrixCell {
  rowId: string;
  colId: string;
  label: string;
  shortValue: string;
  tone: InteractionTone;
  detail: string;
  proceduralHook?: string;
}

export interface MatrixDefinition {
  id: 'weapons_targets' | 'states_hazards' | 'enemies_world' | 'subsystems_chains';
  title: string;
  subtitle: string;
  rowHeaderLabel: string;
  rows: Array<{ id: string; label: string; meta: string; accentHex: string }>;
  columns: Array<{ id: string; label: string; meta: string }>;
  cells: MatrixCell[];
}

export interface ProceduralGapItem {
  id: string;
  area: string;
  currentState: string;
  gapSeverity: 'Alta' | 'Media';
  axes: string[];
  proposal: string;
  validationCheck: string;
}

export interface CombinatorPreset {
  id: string;
  biome: string;
  prefix: string;
  elementalLink: string;
  playerLoop: string;
  description: string;
}

export const CATALOG_TABS: Array<{ id: CatalogCategory; label: string; countHint: string }> = [
  { id: 'weapons', label: 'Armamento', countHint: '7 armas' },
  { id: 'enemies', label: 'Bestias', countHint: '5 especies' },
  { id: 'states', label: 'Jugador y Estados', countHint: '9 estados' },
  { id: 'subentities', label: 'Sub-entidades y Restos', countHint: '10 elementos' },
  { id: 'world', label: 'Terreno, Pickups y Eventos', countHint: '7 sistemas' },
];

export const CATALOG_COLUMNS: Record<CatalogCategory, CatalogColumn[]> = {
  weapons: [
    { key: 'slot', label: 'Tecla', align: 'left' },
    { key: 'damage', label: 'Daño', align: 'right' },
    { key: 'range', label: 'Alcance', align: 'right' },
    { key: 'speed', label: 'Vel.', align: 'right' },
    { key: 'spread', label: 'Cono / Disp.', align: 'right' },
    { key: 'cooldown', label: 'Enfriamiento', align: 'right' },
  ],
  enemies: [
    { key: 'radius', label: 'Radio / Aura', align: 'right' },
    { key: 'hp', label: 'Vida (hits)', align: 'right' },
    { key: 'speed', label: 'Velocidad', align: 'right' },
    { key: 'damage', label: 'Daño', align: 'right' },
    { key: 'score', label: 'Score', align: 'right' },
    { key: 'loot', label: 'Munición', align: 'left' },
  ],
  states: [
    { key: 'hitbox', label: 'Radio / Hitbox', align: 'right' },
    { key: 'speed', label: 'Velocidad', align: 'right' },
    { key: 'defense', label: 'Defensa / Vida', align: 'left' },
    { key: 'duration', label: 'Duración / Barra', align: 'right' },
    { key: 'trigger', label: 'Activación', align: 'left' },
  ],
  subentities: [
    { key: 'origin', label: 'Origen', align: 'left' },
    { key: 'size', label: 'Radio / Tamaño', align: 'right' },
    { key: 'life', label: 'HP / Duración', align: 'right' },
    { key: 'damage', label: 'Daño / Cadencia', align: 'right' },
  ],
  world: [
    { key: 'density', label: 'Por Región', align: 'right' },
    { key: 'size', label: 'Dimensiones Base', align: 'left' },
    { key: 'health', label: 'Salud / Ciclo', align: 'right' },
    { key: 'solid', label: 'Colisión', align: 'left' },
  ],
};

export const CATALOG_ITEMS: CatalogItem[] = [
  // Jugador y Estados
  {
    id: 'state_normal',
    category: 'states',
    name: 'Jugador Normal',
    subtitle: 'Estado base #e94560',
    accentHex: '#e94560',
    metrics: {
      hitbox: '8 px (12+R)',
      speed: '3.75 base (dir.)',
      defense: '99 vida máx.',
      duration: 'Permanente',
      trigger: 'Inicio / sin buff',
    },
    special: 'Velocidad direccional: frente +50%, lateral -50%, retroceso -25%. Dibujada en Canvas como nave triangular: fuselaje central con degradé desde la línea media hacia afuera, alas planas en los triángulos rectos de los extremos de la base y cabina elíptica celeste desplazada hacia la base. En reposo flota sutilmente (±0.68×0.76 px) con resplandor rojo pulsante (2200 ms); al moverse activa propulsión trasera/lateral opuesta/retroceso. Audio IDLE_40739431 reducido 50% (0.725 ↔ 1.09) con atenuación (×0.22) cuando hay eventos activos.',
  },
  {
    id: 'state_spawn_invuln',
    category: 'states',
    name: 'Invulnerabilidad de Spawn',
    subtitle: 'Protección inicial',
    accentHex: '#0cc0df',
    metrics: {
      hitbox: '8 px',
      speed: 'Normal',
      defense: 'Inmune contacto/ácido',
      duration: '2500 ms',
      trigger: 'Al iniciar o reaparecer',
    },
    special: 'Evita pérdida inmediata de vida al spawnear entre enemigos o ácido.',
  },
  {
    id: 'state_turbo_gold',
    category: 'states',
    name: 'Turbo Dorado',
    subtitle: 'Impulso rectilíneo hacia la mira',
    accentHex: '#d97706',
    metrics: {
      hitbox: '8 px',
      speed: '×6 velocidad',
      defense: 'Sin invulnerabilidad',
      duration: 'Barra 12.0 (-0.5/s)',
      trigger: 'Espacio (recarga +0.25/s)',
    },
    special: 'Ignora desvío por escombros (rubbleDeviation = 0). Se interrumpe al chocar con bloque negro o muro de ladrillos.',
  },
  {
    id: 'state_black_turbo',
    category: 'states',
    name: 'Turbo Negro',
    subtitle: 'Ruptura de aislamiento + Nueva Base',
    accentHex: '#0f172a',
    metrics: {
      hitbox: '15 px letal (swept)',
      speed: '×3.0 base (×18 c/Turbo)',
      defense: 'Inmunidad total',
      duration: 'Según turbo_on (~86.1 s)',
      trigger: 'Recoger exitTriangle',
    },
    special: 'Duración exacta ligada a turbo_on (sin loop; pausa/reanuda en el offset exacto y finaliza por onEnded). Pulveriza bloques negros y ladrillos (barrido continuo), aniquila cualquier bestia (incl. Verde sin desaparecer), libera agarre de tentáculos, suprime Evento Especial y activa Modo Descompresión. Al terminar, suelta la nave hacia adelante con breve invulnerabilidad, reinvierte la entropía de regiones nuevas a modo contractivo (sin tocar zonas ya exploradas), invierte el suelo global y la barra de exploración (Azul ↔ Rojo) e intercambia también el color de la nave en cada ciclo: al finalizar el 1º pasa a Nave Azul (piso rojo→azul), al finalizar el 2º vuelve al Rojo inicial (#e94560, piso azul→rojo) y así alternadamente, mientras cristaliza la exonave en una nueva Base Permanente.',
  },
  {
    id: 'state_blue_player',
    category: 'states',
    name: 'Alternancia de Nave (Azul ↔ Roja)',
    subtitle: 'Tras Turbo Negro impar/par (#16213e ↔ #e94560)',
    accentHex: '#1d4ed8',
    metrics: {
      hitbox: '8 px',
      speed: '100% en zonas azules (Azul) · normal (Roja)',
      defense: 'Inmune a isSlow solo en fase Azul',
      duration: 'Hasta el próximo Turbo Negro o Game Over',
      trigger: 'Al finalizar cada Turbo Negro (resolvePostBlackTurboShipState)',
    },
    special: 'En Turbo Negro impar (1º, 3º…, suelo yendo a azul) activa Nave Azul (#16213e): anula zonas azules (isSlow) y habilita manada de hasta 10 bestiAzul. En Turbo Negro par (2º, 4º…, suelo volviendo hacia rojo) devuelve la nave al color Rojo inicial (#e94560), restablece efecto de zonas azules y detiene nuevos spawns de bestiAzul.',
  },
  {
    id: 'state_slowed',
    category: 'states',
    name: 'Ralentizado (slowed / slowed2)',
    subtitle: 'Penalización exponencial',
    accentHex: '#2563eb',
    metrics: {
      hitbox: '8 px',
      speed: '0.5^n (mín. 12.5%)',
      defense: 'Normal',
      duration: 'Mientras pise isSlow',
      trigger: '1 a 3+ zonas azules',
    },
    special: 'Cap de 3 acumulaciones para impedir inmovilización total. Ignorado por Jugador Azul.',
  },
  {
    id: 'state_rubble',
    category: 'states',
    name: 'En Escombros (unstable)',
    subtitle: 'Terreno fracturado #888888',
    accentHex: '#64748b',
    metrics: {
      hitbox: 'Sensor 18 px',
      speed: 'Desvío 0.3 / 300 ms',
      defense: 'Normal',
      duration: 'Mientras pise restos',
      trigger: 'Pisar ladrillo roto sin Turbo',
    },
    special: 'Desestabiliza el vector de movimiento del jugador salvo cuando tiene Turbo Dorado activo.',
  },
  {
    id: 'state_corpse',
    category: 'states',
    name: 'En Cadáver (pestilencia)',
    subtitle: 'Área tóxica orgánica',
    accentHex: '#be185d',
    metrics: {
      hitbox: 'Radio del cadáver',
      speed: 'Normal',
      defense: '2 a 3 daño / tick',
      duration: 'Mientras permanezca',
      trigger: 'Superposición con cadáver',
    },
    special: 'Tiñe el borde del jugador (#ff6b9d) y aplica daño acumulativo por pestilencia.',
  },
  {
    id: 'state_violet_slip',
    category: 'states',
    name: 'En Mugre Violeta (patinaje)',
    subtitle: 'Patinaje caótico sin tracción',
    accentHex: '#7b2cbf',
    metrics: {
      hitbox: 'Núcleo vs 420 manchas',
      speed: '×1.75 (pico 7.8) + desvío',
      defense: 'Normal (0 daño directo)',
      duration: 'Mientras pise manchas violetas',
      trigger: 'Restos de Bestia Violeta',
    },
    special: 'Tracción 0.11 y derrape lateral caótico al moverse sobre mugre violeta; recupera control inmediato al salir con teclas presionadas.',
  },

  // Armamento
  {
    id: 'weapon_contact',
    category: 'weapons',
    name: '0. Contact',
    subtitle: 'Arco voltaico inicial',
    accentHex: '#0284c7',
    metrics: {
      slot: '0',
      damage: '2',
      range: '25 px (+15 punta)',
      speed: 'Instantáneo',
      spread: 'Cono 45°',
      cooldown: '200 ms · ∞ munición',
    },
    special: 'Daña enemigos y ladrillos dentro del cono y emite destello eléctrico cian en la punta exacta (+8 px). Si solo roza el aura celeste de bestiAzul, la ralentiza 550 ms. Los bloques negros acortan el rayo.',
  },
  {
    id: 'weapon_rifle',
    category: 'weapons',
    name: '1. Rifle',
    subtitle: 'Proyectil único preciso',
    accentHex: '#ca8a04',
    metrics: {
      slot: '1',
      damage: '1',
      range: '333 px',
      speed: '24',
      spread: '0°',
      cooldown: '15 tiros / 2000 ms',
    },
    special: 'Sin dispersión ni penetración, con fogonazo dorado de 3 puntas y chispas anclado a la punta del triángulo. Bloqueado por bloques negros y muros de ladrillo.',
  },
  {
    id: 'weapon_shotgun',
    category: 'weapons',
    name: '2. Shotgun',
    subtitle: 'Abanico de 8 perdigones',
    accentHex: '#ea580c',
    metrics: {
      slot: '2',
      damage: '1 × 8 (8 máx)',
      range: '166 px',
      speed: '18',
      spread: '35°',
      cooldown: '4 tiros / 6000 ms',
    },
    special: 'Alta densidad a corto alcance con fogonazo naranja de 5 puntas y chispas en la punta. Cada perdigón que roza el aura celeste ralentiza a la bestiAzul 550 ms.',
  },
  {
    id: 'weapon_machinegun',
    category: 'weapons',
    name: '3. Machinegun',
    subtitle: 'Fuego automático rápido',
    accentHex: '#dc2626',
    metrics: {
      slot: '3',
      damage: '1',
      range: '300 px',
      speed: '22',
      spread: '2°',
      cooldown: '30 tiros / 3000 ms (200 ms)',
    },
    special: 'Disparo continuo con fogonazo rojo-naranja anclado a la punta exacta (followPlayer, sin desfase al girar ni moverse) y sonido en bucle.',
  },
  {
    id: 'weapon_sniper',
    category: 'weapons',
    name: '4. Sniper',
    subtitle: 'Láser perforante swept',
    accentHex: '#16a34a',
    metrics: {
      slot: '4',
      damage: '28 (-7 / impacto)',
      range: '2400 px',
      speed: '50',
      spread: '0°',
      cooldown: '1 tiro / 12000 ms',
    },
    special: 'Detección continua por segmento (evita tunneling) y fogonazo láser verde con anillo de presión en la punta. Atraviesa ladrillos y enemigos restando 7 de daño por objetivo; solo lo detiene el bloque negro.',
  },
  {
    id: 'weapon_bazooka',
    category: 'weapons',
    name: '5. Bazooka',
    subtitle: 'Cohete explosivo de área',
    accentHex: '#9333ea',
    metrics: {
      slot: '5',
      damage: '37 + 11 área',
      range: '260 px (radio 60)',
      speed: '16',
      spread: '0°',
      cooldown: '1 tiro / 6000 ms',
    },
    special: 'Fogonazo frontal magenta-naranja con retroceso trasero de humo/chispas en la punta. Detona al impactar o a los 260 px con esfera radial magenta-púrpura, doble onda expansiva y 50 partículas; aplica 11 de área en 60 px y frena aura celeste.',
  },
  {
    id: 'weapon_minigun',
    category: 'weapons',
    name: '6. Minigun',
    subtitle: 'Ráfaga pesada con calor',
    accentHex: '#c026d3',
    metrics: {
      slot: '6',
      damage: '8',
      range: '600 px',
      speed: '30',
      spread: '5° → 23°',
      cooldown: '500 tiros / 33 s (22 ms)',
    },
    special: 'Spin-up 300 ms, +2 calor/bala (máx 1000), enfriamiento -5/100ms. Fogonazo alternante magenta/cian en la punta que crece con el calor; a mayor calor, mayor dispersión.',
  },

  // Bestias
  {
    id: 'enemy_orange',
    category: 'enemies',
    name: 'Bestia Naranja (orange)',
    subtitle: 'Enjambre evasivo',
    accentHex: '#ea580c',
    metrics: {
      radius: '10 px',
      hp: '1',
      speed: 'Huye 6.0 / vaga 2.0',
      damage: '3 vidas (explosión suicida)',
      score: '100',
      loot: 'Rifle (15) + Shotgun (4)',
    },
    special: 'Textura procedural en Canvas con piel rugosa ámbar/carmín y 3–4 úlceras oscuras marcadas. Huye si el jugador está a menos de 250 px. Es la que menos salpica: arco viscoso corto/bajo (14 goterones) cuyas gotas estampan manchas al caer y dejan su cadáver colapsado permanente (11 s tóxico + resto visual). Cada 25 impactos se fusionan en el Evento Especial.',
  },
  {
    id: 'enemy_fuchsia',
    category: 'enemies',
    name: 'Bestia Fucsia (fuchsia)',
    subtitle: 'Patrulla caótica multiplicadora',
    accentHex: '#db2777',
    metrics: {
      radius: '20 px',
      hp: '25',
      speed: '0.5 – 3.5',
      damage: '7 vidas + cadáver tóxico (respawnea)',
      score: '500',
      loot: 'Machinegun (30) + Sniper (1)',
    },
    special: 'Textura procedural en Canvas con tejido nodular magenta, 5–7 úlceras purulentas y pústulas satélite. Salpicadura intermedia: arco parabólico viscoso (105 gotas iniciales + oleadas) que pintan manchas permanentes al tocar el suelo; al morir por proyectil se divide en 2 nuevas fucsias y deja cadáver colapsado permanente (20 s tóxico + resto visual). Al chocar con el jugador resta 7 vidas, activa el cadáver tóxico y respawnea.',
  },
  {
    id: 'enemy_green',
    category: 'enemies',
    name: 'Bestia Verde (green)',
    subtitle: 'Depredador letal con 5 tentáculos',
    accentHex: '#15803d',
    metrics: {
      radius: '80 px',
      hp: '100',
      speed: '5.0 directa',
      damage: 'Muerte instantánea',
      score: '2000',
      loot: 'Bazooka (1) + Minigun (500)',
    },
    special: 'Textura procedural de cuero verrugoso verde tóxico con 10–12 cráteres ulcerosos multi-escala y pus chartreuse. Spawnea si hay >= 3 fucsias, 0 verdes, dist. Manhattan >= 2 (10% prob.). Posee 5 tentáculos de 6 segmentos (60 px). Salpicadura pesada de gran alcance con gotas más distantes y área de daño inicial ligeramente acotada (×2.75), generando 2 fucsias + cadáver colapsado permanente (30 s tóxico + resto visual).',
  },
  {
    id: 'enemy_blue',
    category: 'enemies',
    name: 'bestiAzul (blue)',
    subtitle: 'Doble círculo · Tentáculos + Ácido',
    accentHex: '#1d4ed8',
    metrics: {
      radius: '24 px / Aura 45 px',
      hp: '65',
      speed: '6.2 + embestida 8.2',
      damage: '15 / 700ms + KB 26px',
      score: '1500',
      loot: 'Sniper (1) + Bazooka (1) + Minigun (500)',
    },
    special: 'Solo aparece tras Jugador Azul (hasta 10 repartidas en 5×5 regiones, sep. 520 px). Núcleo cobalto texturizado rugoso con 5–7 úlceras purulentas cian y aureola celeste transparente que emula viscosidad (patrón mucoso toroidal, filamentos radiales, vacuolas y doble menisco) frenándola (0.52 / 0.36) sin detenerla en zonas azules. Tiene 6 tentáculos (145 px), escupida triple ácida, salpicadura pesada igualada con Verde/Violeta y cadáver colapsado permanente (25 s tóxico + resto visual).',
  },
  {
    id: 'enemy_violet',
    category: 'enemies',
    name: 'Bestia Violeta (violet)',
    subtitle: 'Aura deformable · Absorción · Mugre',
    accentHex: '#7b2cbf',
    metrics: {
      radius: 'Núcleo 40 px / Aura 160 px',
      hp: '50',
      speed: '0.72 (0.80 / 0.70 en isSlow)',
      damage: '9.9 (1/10 barra) + KB / aura 1/500ms',
      score: '1200',
      loot: 'Sniper (1) + Bazooka (1) + Minigun (500)',
    },
    special: 'Máx. 4 en regiones Manhattan 4–5. Núcleo texturizado rugoso violeta-morado con 7–9 úlceras purulentas y aureola transparente de 72 rayos que rodea obstáculos emulando viscosidad con patrón mucoso toroidal en deriva, filamentos radiales, vacuolas y doble menisco; frena (×0.58), intoxica (1/500ms), absorbe hasta 8 naranjas/fucsias y libera salpicadura pesada viscosa + 420 manchas resbaladizas + cadáver colapsado permanente (24 s tóxico + resto visual).',
  },
  {
    id: 'enemy_dune_worm',
    category: 'enemies',
    name: 'Gusano de Arena (dune-worm)',
    subtitle: 'Superposición azul · 16 segmentos acorazados',
    accentHex: '#2fa8a0',
    metrics: {
      radius: 'Radio 22–52 px · Largo 4.5×',
      hp: '35 impactos (retirada)',
      speed: 'Emerge en 5 fases (telegraph→retreat)',
      damage: '75% barra energía (invuln. 1.1 s)',
      score: '2500 (al forzar retirada)',
      loot: 'Escupe 10–15 mini-gusanos por oleada',
    },
    special: 'Se desbloquea al completar el 3.er Turbo Negro (máx. 2 activos, radio de búsqueda 960 px). Emerge pesado y lento desde superposiciones de zonas azules en tonos azul-verdoso texturados per-pixel fBM (cero colores planos ni líneas sólidas) con 16 anillos quitinosos, mandíbulas pétalo y colmillos porosos. Atacable por armas del jugador y torretas de base.',
  },
  {
    id: 'enemy_mini_worm',
    category: 'enemies',
    name: 'Mini-Gusanos / Filamentos (mini-worm)',
    subtitle: 'Enjambre rápido escupido por gusano grande',
    accentHex: '#48c6bd',
    metrics: {
      radius: '2.0 px (escala filamento)',
      hp: '1',
      speed: '4.55 ± 0.47 (×0.9 en agua)',
      damage: '2 HP por contacto',
      score: '35',
      loot: 'Ninguno',
    },
    special: 'Escupidos en abanico abierto de 10–15 unidades por vómito del Gusano de Arena (máx. 38 activos). Persecución frenética zigzagueante con fuerte repulsión mutua (r=34 px) para mantenerse legibles y separados sin colapsar en bola. Renderizados con textura moteada azul-verdosa sin líneas sólidas.',
  },

  // Sub-entidades
  {
    id: 'sub_tentacle_green',
    category: 'subentities',
    name: 'Tentáculos Verdes (5×6)',
    subtitle: '30 segmentos articulados',
    accentHex: '#16a34a',
    metrics: {
      origin: 'Bestia Verde',
      size: '10 → 4 px (60 px)',
      life: '10 HP / seg.',
      damage: '2 / 1000ms + ×0.5 vel.',
    },
    special: 'Renderizado en sintonía con la Bestia Verde mediante tallo muscular cónico continuo con vena dorsal y nódulos rugosos con pequeñas úlceras/pústulas (y tono inflamado al agarrar). Reaccionan a 300 px; destruir un segmento (+150 score) corta la subcadena hacia la punta.',
  },
  {
    id: 'sub_tentacle_blue',
    category: 'subentities',
    name: 'Tentáculos Azules (6×11)',
    subtitle: '66 segmentos articulados',
    accentHex: '#0284c7',
    metrics: {
      origin: 'bestiAzul',
      size: '11 → 4 px (145 px)',
      life: '10 HP / seg.',
      damage: '2 / 1000ms + ×0.5 vel.',
    },
    special: 'Alcance extendido (reacción 460 px, onda 5.8) siguiendo la posición predicha del jugador, ahora renderizados con tallo muscular azul eléctrico, vena dorsal cian y nódulos rugosos con úlceras/pústulas en sintonía con la bestiAzul (manteniendo sus colores y largo de 145 px).',
  },
  {
    id: 'sub_acid_spit',
    category: 'subentities',
    name: 'Escupida Ácida (Salvo ×3)',
    subtitle: 'Proyectil corrosivo triple',
    accentHex: '#65a30d',
    metrics: {
      origin: 'bestiAzul (2–2.8 s)',
      size: '6 px / 4.5 px',
      life: 'Rango 560 px (alc. 480)',
      damage: '4 centro / 3 lateral',
    },
    special: 'Dispara a [-0.15, 0, +0.15] rad (vel. 11.2 / 10.4). Destruye ladrillos al impactar y genera siempre un Charco Ácido.',
  },
  {
    id: 'sub_acid_pool',
    category: 'subentities',
    name: 'Charco Ácido',
    subtitle: 'Zona corrosiva temporal',
    accentHex: '#84cc16',
    metrics: {
      origin: 'Impacto / fin escupida',
      size: 'Radio 22 px',
      life: '3200 ms',
      damage: '2 / 550 ms',
    },
    special: 'Corroe ladrillos cada 220 ms en radio 20 px, emite partículas orgánicas y deja manchas permanentes.',
  },
  {
    id: 'sub_corpse_fuchsia',
    category: 'subentities',
    name: 'Cadáver Fucsia',
    subtitle: 'Salpicadura viscosa intermedia + resto permanente',
    accentHex: '#ec4899',
    metrics: {
      origin: 'Muerte fuchsia',
      size: '20 px / goterones hasta ~8.4 px',
      life: '20 s tóxico + resto permanente',
      damage: '2 base + KB 8 px',
    },
    special: 'Lanza 105 gotas iniciales + oleadas en arco parabólico lento (z, vz, gravedad) sin borde de cono recto; cada gota pinta su mancha permanente al caer al suelo y el cuerpo queda fijo como resto visual liviano.',
  },
  {
    id: 'sub_corpse_blue',
    category: 'subentities',
    name: 'Cadáver Azul',
    subtitle: 'Salpicadura viscosa pesada (bestiAzul)',
    accentHex: '#2563eb',
    metrics: {
      origin: 'Muerte bestiAzul',
      size: '45 px / goterones hasta ~12.2 px',
      life: '25 s tóxico + resto permanente',
      damage: 'Pestilencia media',
    },
    special: 'Comparte el nivel pesado de salpicadura con Verde/Violeta: 250–260 goterones con elevación y caída lenta que dejan manchas permanentes progresivas al aterrizar, más cadáver permanente en memoria (cap 500).',
  },
  {
    id: 'sub_corpse_green',
    category: 'subentities',
    name: 'Cadáver Verde',
    subtitle: 'Gran explosión viscosa de largo alcance',
    accentHex: '#15803d',
    metrics: {
      origin: 'Muerte green',
      size: '80 px / salp. daño ×2.75',
      life: '30 s tóxico + resto permanente',
      damage: '3 base + KB 12 px',
    },
    special: '250–260 gotas viscosas pesadas con menor drag/gravedad (llegan más lejos con goterones grandes) que pintan manchas progresivamente al caer y reducen levemente el área inicial de daño de salpicadura (de ×3 a ×2.75); cuerpo queda permanente.',
  },
  {
    id: 'sub_rubble',
    category: 'subentities',
    name: 'Escombros (rubble)',
    subtitle: 'Fragmentos de ladrillo',
    accentHex: '#64748b',
    metrics: {
      origin: 'Muro destruido',
      size: 'Sensor 18 px',
      life: 'Permanente en partida',
      damage: 'Desvío 0.3 (0 daño)',
    },
    special: 'Desvían al jugador cada 300 ms al pisarlos sin Turbo Dorado.',
  },
  {
    id: 'sub_stains',
    category: 'subentities',
    name: 'Manchas Permanentes',
    subtitle: 'Pintado progresivo al caer gotas',
    accentHex: '#475569',
    metrics: {
      origin: 'Aterrizaje de gotas / Ácido',
      size: 'Proporcional al goterón (1.5–12.2 px)',
      life: '50 min (3.000.000 ms)',
      damage: 'Visual (salvo violeta)',
    },
    special: 'Se generan progresivamente en el punto exacto donde cae cada gota parabólica (salvo núcleo central), agrupadas por tiles en Canvas y persistidas junto a los cadáveres permanentes.',
  },
  {
    id: 'sub_violet_slime',
    category: 'subentities',
    name: 'Mugre Violeta Resbaladiza',
    subtitle: '420 manchas tras muerte violeta',
    accentHex: '#5a189a',
    metrics: {
      origin: 'Muerte Bestia Violeta',
      size: '420 manchas · radio 185 px',
      life: 'Permanente (persiste en save)',
      damage: '0 daño · patinaje 7.8 px/f',
    },
    special: 'Combina salpicadura viscosa pesada con 420 manchas violetas oscuras que generan deslizamiento incontrolable y persisten en guardados manuales y tras Game Over junto a violetHits.',
  },

  // Mundo y Terreno
  {
    id: 'world_black',
    category: 'world',
    name: 'Bloque Negro (isBlack)',
    subtitle: 'Pared estructural indestructible',
    accentHex: '#0f172a',
    metrics: {
      density: '7 – 11',
      size: '(30–75) × (30–75) px × escala',
      health: 'Solo Turbo Negro',
      solid: 'Sí (total)',
    },
    special: 'Capa superior de obstáculos (suelo pétreo mineral continuo por nivel → agua → paredes → granito). Renderizado procedural como granito oscuro cristalino biselado; detiene jugador, bestias, balas (incl. Sniper) y ácido; los destellos de impacto se dibujan encima.',
  },
  {
    id: 'world_slow',
    category: 'world',
    name: 'Zona Azul (isSlow)',
    subtitle: 'Agua / campo de fricción',
    accentHex: '#2563eb',
    metrics: {
      density: '3 – 7',
      size: '(30–75) × (30–75) px × escala',
      health: 'Indestructible',
      solid: 'No (transitable)',
    },
    special: 'Agua procedural con ondulaciones tonales tenues y caóticas (sin líneas) y oscurecimiento progresivo al superponerse dos o más zonas; dibujada sobre suelo pétreo mineral continuo por nivel y bajo paredes/granito. Reduce velocidad 0.5^n (cap 3), frena sin inmovilizar a bestiAzul/Violeta y es ignorada por Jugador Azul.',
  },
  {
    id: 'world_brick',
    category: 'world',
    name: 'Muro de Ladrillos (isBrick)',
    subtitle: 'Cobertura destructible',
    accentHex: '#b45309',
    metrics: {
      density: '10 – 15',
      size: 'Princ: 80–120×4px · Menor: 30–50×2px',
      health: '5 HP (+20 score)',
      solid: 'Sí hasta romperse',
    },
    special: 'Mampostería con grano pétreo, juntas de mortero y grietas progresivas por daño. Se rompe con armas, ácido o Turbo Negro dejando escombros inestables.',
  },
  {
    id: 'world_pickup',
    category: 'world',
    name: 'Pickup de Munición',
    subtitle: 'Recarga específica por especie',
    accentHex: '#059669',
    metrics: {
      density: '1 / muerte',
      size: '8 × 8 px (salto 20–120 px)',
      health: 'Hasta recogida',
      solid: 'Recoge < 24 px',
    },
    special: 'Busca punto libre de bloques negros para caer. Cada color de bestia recarga armas distintas.',
  },
  {
    id: 'world_exit',
    category: 'world',
    name: 'Triángulo de Salida (Exonave)',
    subtitle: 'Propulsor auxiliar encastrable → Nueva Base',
    accentHex: '#0f172a',
    metrics: {
      density: '1 en 1P · N = jugadores en sala Co-op',
      size: '32 × 32 px (cuna 16 px)',
      health: 'Se transforma en Base al terminar',
      solid: 'No',
    },
    special: 'Aparece cuando el BFS de aislamiento (<600 nodos a 40 px) detecta encierro sin atravesar segmentos bloqueados. En salas Co-op cualquier jugador puede disparar el evento (sin duplicación autoritativa en servidor) y aparecen N exonaves en formación compacta (escuadrón) alrededor del punto de disparo compartiendo el mismo ángulo de lanzamiento; cada exonave se consume de a una hasta agotarse. Valida alcance real desde el jugador por BFS fino (20 px) con despeje ≥14 px (respaldo 8 px en pasillos estrechos) evitando bloques negros. Al encastrar activa Turbo Negro según turbo_on y luego evoluciona en Base Permanente.',
  },
  {
    id: 'world_event',
    category: 'world',
    name: 'Evento Especial (Fusión)',
    subtitle: 'Onda expansiva cada 25 impactos',
    accentHex: '#e11d48',
    metrics: {
      density: 'hits % 25 === 0',
      size: 'Radio 150 px',
      health: 'Instantáneo',
      solid: 'Onda 22 daño',
    },
    special: 'Suprimido en Turbo Negro. Reúne naranjas activas al centro, suma 1 fucsia y dispara onda equivalente a 2× Bazooka.',
  },
  {
    id: 'world_home_base',
    category: 'world',
    name: 'Base Inicial de Recarga',
    subtitle: 'Gemelo blanco + 3 balizas rojas (y bases extra)',
    accentHex: '#ffffff',
    metrics: {
      density: '(1,1) + Exonaves transformadas',
      size: '16×16 + 1px · r precisión 9 px',
      health: '1.03 HP/s (pulso baliza)',
      solid: 'No (zona de recarga)',
    },
    special: 'Plataforma blanco-titanio texturizada (bahía triangular rebajada, grano cepillado, conductos radiales y núcleo receptor central) manteniendo intactas las 3 balizas rojas lentas (0.0065 rad/ms) en sus vértices +1px y el indicador direccional en el minimapa (apunta a la base más cercana vía getNearestHomeBase cuando queda fuera de rango, mientras la exonave activa también se señala en el borde con contorno celeste). Al centrarse (r <= 9 px) en la base (1,1) o en cualquier base creada por exonave (`extraBases`, persistida con `defenseLevel` en guardado manual y Game Over), recarga energía con partículas rojas y audio recargaEnergetica de prioridad alta (vol. 1.15).',
  },
  {
    id: 'world_base_defense',
    category: 'world',
    name: 'Defensas de Base (Torretas 0–6+)',
    subtitle: '3 posiciones entre balizas · Autónomas',
    accentHex: '#38bdf8',
    metrics: {
      density: '3 torretas por base (defenseLevel ≥ 1)',
      size: 'Pedestal 5.6 px · Cañón 7.4–9.2 px',
      health: 'Sin munición del jugador · CD propio',
      solid: 'No (no bloquea acoplamiento)',
    },
    special: 'La base inicial (1,1) nace desarmada (`defenseLevel = 0`). Cada exonave transformada tras completar el Turbo Negro #N dispara una onda expansiva progresiva de 300 px (barrido por frame con tope de obstáculos/enemigos para no congelar PCs lentas) que despeja muros destructibles, ácido, bestias (farmeo gratuito normal) y hace retirarse a los gusanos emergidos, respetando bloques negros y zonas azules. Al mismo tiempo levanta un campo de energía protector de 200 px durante 20 s donde no penetran enemigos, salpicaduras, ácido, aura violeta ni gusanos. Nace fija con `defenseLevel = N`: N1=Contacto(0)..N7=Minigun(6), N8=Minigun(6)+Contacto(0) (`floor((N-1)/7)` Miniguns + `(N-1)%7`). Sprites texturados per-pixel fBM pre-horneados (cero colores planos ni líneas sólidas).',
  },
];

export const MATRICES: MatrixDefinition[] = [
  {
    id: 'weapons_targets',
    title: 'Armamento × Objetivos y Terreno',
    subtitle: 'Cruce exacto de daño, penetración, área y frenado de aura celeste por cada una de las 7 armas.',
    rowHeaderLabel: 'Arma',
    rows: [
      { id: 'w0', label: '0. Contact', meta: 'Arco 45° · 25px', accentHex: '#0284c7' },
      { id: 'w1', label: '1. Rifle', meta: '1 daño · 333px', accentHex: '#ca8a04' },
      { id: 'w2', label: '2. Shotgun', meta: '8×1 · 166px', accentHex: '#ea580c' },
      { id: 'w3', label: '3. Machinegun', meta: '1/200ms · 300px', accentHex: '#dc2626' },
      { id: 'w4', label: '4. Sniper', meta: '28 perf. · 2400px', accentHex: '#16a34a' },
      { id: 'w5', label: '5. Bazooka', meta: '37 + 11 área', accentHex: '#9333ea' },
      { id: 'w6', label: '6. Minigun', meta: '8/22ms · calor', accentHex: '#c026d3' },
    ],
    columns: [
      { id: 'c_std', label: 'Bestias Naranja/Fucsia/Verde', meta: 'Impacto directo' },
      { id: 'c_blue_core', label: 'bestiAzul (Núcleo 24px)', meta: 'Cuerpo sólido' },
      { id: 'c_blue_aura', label: 'bestiAzul (Aura 45px)', meta: 'Círculo celeste' },
      { id: 'c_tentacle', label: 'Tentáculos (10 HP)', meta: 'Verde y Azul' },
      { id: 'c_brick', label: 'Muro Ladrillo (5 HP)', meta: 'Destructible' },
      { id: 'c_black', label: 'Bloque Negro', meta: 'Sólido' },
    ],
    cells: [
      { rowId: 'w0', colId: 'c_std', label: 'Daño en cono', shortValue: '2 dmg (45°)', tone: 'damage', detail: 'Aplica 2 de daño a toda bestia dentro de los 25 px desde la punta y ±22.5° de la mira.' },
      { rowId: 'w0', colId: 'c_blue_core', label: 'Impacto arco', shortValue: '2 dmg', tone: 'damage', detail: 'Daña al núcleo si distancia <= 25 + 24 px dentro del cono de 45°.' },
      { rowId: 'w0', colId: 'c_blue_aura', label: 'Ralentiza aura', shortValue: 'Frena 550ms', tone: 'control', detail: 'Si el rayo toca el aura exterior sin alcanzar el núcleo, activa auraSlowUntil por 550 ms.' },
      { rowId: 'w0', colId: 'c_tentacle', label: 'Sin efecto directo', shortValue: 'Hueco actual', tone: 'gap', detail: 'executeContactStrike recorre enemigos y bricks, pero aún no evalúa segmentos de tentáculos.', proceduralHook: 'Oportunidad: hacer que Contact corte tentáculos al paso en su cono.' },
      { rowId: 'w0', colId: 'c_brick', label: 'Rompe ladrillo', shortValue: '2 dmg / golpe', tone: 'damage', detail: '3 golpes de Contact destruyen cualquier muro de ladrillos dentro del cono.' },
      { rowId: 'w0', colId: 'c_black', label: 'Bloqueado', shortValue: 'Acorta rayo', tone: 'blocked', detail: 'segmentRectEnterTime recorta visualmente el arco voltaico al primer bloque sólido.' },

      { rowId: 'w1', colId: 'c_std', label: 'Bala única', shortValue: '1 dmg', tone: 'damage', detail: '1 impacto, desaparece la bala.' },
      { rowId: 'w1', colId: 'c_blue_core', label: 'Bala única', shortValue: '1 dmg', tone: 'damage', detail: 'Requiere 65 tiros de rifle para abatir a bestiAzul.' },
      { rowId: 'w1', colId: 'c_blue_aura', label: 'Roce ralentiza', shortValue: 'Pasa + 550ms', tone: 'control', detail: 'No detiene la bala; registra auraGrazed y aplica ralentización de 550 ms.' },
      { rowId: 'w1', colId: 'c_tentacle', label: 'Daña segmento', shortValue: '1 dmg', tone: 'damage', detail: '10 impactos rompen un segmento de tentáculo.' },
      { rowId: 'w1', colId: 'c_brick', label: 'Daña muro', shortValue: '1 dmg (5 tiros)', tone: 'damage', detail: '5 balas destruyen el ladrillo.' },
      { rowId: 'w1', colId: 'c_black', label: 'Detenida', shortValue: 'Se destruye', tone: 'blocked', detail: 'Colisión por segmento bloquea y elimina la bala.' },

      { rowId: 'w2', colId: 'c_std', label: 'Abanico', shortValue: '1×8 (hasta 8)', tone: 'damage', detail: '8 perdigones en cono de 35° (pad 1.5 px).' },
      { rowId: 'w2', colId: 'c_blue_core', label: 'Ráfaga corta', shortValue: 'Hasta 8 dmg', tone: 'damage', detail: 'Muy efectiva si se dispara a quemarropa contra el núcleo.' },
      { rowId: 'w2', colId: 'c_blue_aura', label: 'Roce múltiple', shortValue: 'Pasa + 550ms', tone: 'control', detail: 'Cualquier perdigón que roce el aura celeste refresca la ralentización.' },
      { rowId: 'w2', colId: 'c_tentacle', label: 'Daña segmentos', shortValue: '1 dmg / perd.', tone: 'damage', detail: 'Varios perdigones pueden romper segmentos cercanos.' },
      { rowId: 'w2', colId: 'c_brick', label: 'Rompe muro', shortValue: '1 dmg / perd.', tone: 'damage', detail: '5 perdigones simultáneos derriban un ladrillo en un disparo.' },
      { rowId: 'w2', colId: 'c_black', label: 'Detenida', shortValue: 'Se destruye', tone: 'blocked', detail: 'Cada perdigón se frena individualmente en bloques negros.' },

      { rowId: 'w3', colId: 'c_std', label: 'Automática', shortValue: '1 / 200ms', tone: 'damage', detail: 'Cadencia estable con 2° de dispersión.' },
      { rowId: 'w3', colId: 'c_blue_core', label: 'Fuego sostenido', shortValue: '1 / 200ms', tone: 'damage', detail: 'Presión constante sobre el núcleo.' },
      { rowId: 'w3', colId: 'c_blue_aura', label: 'Control continuo', shortValue: 'Frena 550ms', tone: 'control', detail: 'Balas que fallan el núcleo igualmente reducen su velocidad por rozar el aura.' },
      { rowId: 'w3', colId: 'c_tentacle', label: 'Daña segmentos', shortValue: '1 dmg / bala', tone: 'damage', detail: 'Desgasta segmentos de forma constante.' },
      { rowId: 'w3', colId: 'c_brick', label: 'Daña muro', shortValue: '1 dmg / bala', tone: 'damage', detail: 'Destruye ladrillo en ~1 segundo.' },
      { rowId: 'w3', colId: 'c_black', label: 'Detenida', shortValue: 'Se destruye', tone: 'blocked', detail: 'Bloqueada por geometría negra.' },

      { rowId: 'w4', colId: 'c_std', label: 'Perforante swept', shortValue: '28 (-7 c/u)', tone: 'lethal', detail: 'Usa detección continua segmento-círculo y Set hitEnemies para no golpear doble.' },
      { rowId: 'w4', colId: 'c_blue_core', label: 'Perforante', shortValue: '28 (-7)', tone: 'lethal', detail: 'Quita más del 40% de la vida de bestiAzul de un disparo y sigue.' },
      { rowId: 'w4', colId: 'c_blue_aura', label: 'Roce rápido', shortValue: 'Pasa + 550ms', tone: 'control', detail: 'Si pasa junto al núcleo sin tocarlo, marca ralentización por 550 ms.' },
      { rowId: 'w4', colId: 'c_tentacle', label: 'Corte limpio', shortValue: '28 (rompe seg.)', tone: 'lethal', detail: 'Supera los 10 HP del segmento y desconecta el extremo del tentáculo.' },
      { rowId: 'w4', colId: 'c_brick', label: 'Atraviesa muro', shortValue: 'Rompe y sigue (-7)', tone: 'bypass', detail: 'Destruye el ladrillo de un golpe, resta 7 de daño y continúa hasta 4 muros.' },
      { rowId: 'w4', colId: 'c_black', label: 'Detenida', shortValue: 'Único freno', tone: 'blocked', detail: 'El bloque negro es lo único capaz de frenar un proyectil de Sniper.' },

      { rowId: 'w5', colId: 'c_std', label: 'Impacto + Área', shortValue: '37 + 11 (60px)', tone: 'lethal', detail: '37 al blanco directo + 11 de onda expansiva en radio 60 px.' },
      { rowId: 'w5', colId: 'c_blue_core', label: 'Impacto + Área', shortValue: '37 + 11', tone: 'lethal', detail: 'Gran golpe concentrado + onda expansiva.' },
      { rowId: 'w5', colId: 'c_blue_aura', label: 'Onda frena aura', shortValue: 'Frena 550ms', tone: 'control', detail: 'Aunque la explosión no alcance el núcleo, si toca el aura la frena 550 ms.' },
      { rowId: 'w5', colId: 'c_tentacle', label: 'Sin daño de área', shortValue: 'Hueco actual', tone: 'gap', detail: 'applyBazookaAreaDamage daña bricks y enemigos, pero aún no limpia segmentos.', proceduralHook: 'Oportunidad: que la explosión arranque segmentos dentro de 60 px.' },
      { rowId: 'w5', colId: 'c_brick', label: 'Demolición área', shortValue: '11 dmg (60px)', tone: 'lethal', detail: 'Destruye múltiples muros de ladrillo dentro de 60 px.' },
      { rowId: 'w5', colId: 'c_black', label: 'Detona al choque', shortValue: 'Explota intacto', tone: 'blocked', detail: 'El bloque negro sobrevive, pero la onda de 60 px afecta al otro lado.' },

      { rowId: 'w6', colId: 'c_std', label: 'Ráfaga pesada', shortValue: '8 cada 22ms', tone: 'lethal', detail: 'DPS masivo tras 300 ms de spin-up.' },
      { rowId: 'w6', colId: 'c_blue_core', label: 'Ráfaga pesada', shortValue: '8 cada 22ms', tone: 'lethal', detail: 'Abate a bestiAzul en menos de 0.3 s si conecta.' },
      { rowId: 'w6', colId: 'c_blue_aura', label: 'Saturación aura', shortValue: 'Frena continuo', tone: 'control', detail: 'La dispersión creciente (5°→23°) asegura roces constantes sobre el aura.' },
      { rowId: 'w6', colId: 'c_tentacle', label: 'Destruye segs.', shortValue: '8 dmg (2 balas)', tone: 'lethal', detail: 'Deshace tentáculos en cuestión de frames.' },
      { rowId: 'w6', colId: 'c_brick', label: 'Pulveriza muro', shortValue: '8 dmg (1 bala)', tone: 'lethal', detail: 'Cada bala rompe instantáneamente un muro de 5 HP.' },
      { rowId: 'w6', colId: 'c_black', label: 'Detenida', shortValue: 'Se destruye', tone: 'blocked', detail: 'Bloqueada por bloques negros.' },
    ],
  },
  {
    id: 'states_hazards',
    title: 'Estados del Jugador × Mundo y Peligros',
    subtitle: 'Cómo cambian la colisión, la inmunidad y la velocidad según el estado activo del triángulo.',
    rowHeaderLabel: 'Estado',
    rows: [
      { id: 's_norm', label: 'Normal', meta: '#e94560 · base', accentHex: '#e94560' },
      { id: 's_inv', label: 'Invuln. Spawn', meta: '2500 ms', accentHex: '#0cc0df' },
      { id: 's_turbo', label: 'Turbo Dorado', meta: '×6 velocidad', accentHex: '#d97706' },
      { id: 's_black', label: 'Turbo Negro', meta: 'Audio turbo_on · ×3 base', accentHex: '#0f172a' },
      { id: 's_blue', label: 'Jugador Azul', meta: '#16213e', accentHex: '#1d4ed8' },
    ],
    columns: [
      { id: 'h_black', label: 'Bloque Negro', meta: 'Sólido' },
      { id: 'h_brick', label: 'Muro Ladrillo', meta: '5 HP' },
      { id: 'h_slow', label: 'Zona Azul (isSlow)', meta: 'Fricción' },
      { id: 'h_rubble', label: 'Escombros', meta: 'Desvío' },
      { id: 'h_beast', label: 'Contacto Bestia', meta: 'Naranja/Fucsia/Verde/Azul' },
      { id: 'h_acid', label: 'Ácido (Salvo/Charco)', meta: 'Corrosivo' },
      { id: 'h_tent', label: 'Tentáculos', meta: 'Agarre' },
    ],
    cells: [
      { rowId: 's_norm', colId: 'h_black', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Impide el paso del jugador y resuelve sliding.' },
      { rowId: 's_norm', colId: 'h_brick', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Actúa como pared sólida hasta ser destruido.' },
      { rowId: 's_norm', colId: 'h_slow', label: 'Ralentiza', shortValue: '0.5^n (cap 3)', tone: 'control', detail: '1 zona: 50%, 2 zonas: 25%, 3+: 12.5%.' },
      { rowId: 's_norm', colId: 'h_rubble', label: 'Desvía', shortValue: '0.3 / 300ms', tone: 'control', detail: 'Desestabiliza trayectoria y cambia borde a #888888.' },
      { rowId: 's_norm', colId: 'h_beast', label: 'Daño recibido', shortValue: '3 / 7 / ∞ / 15 / 9.9', tone: 'lethal', detail: 'Naranja quita 3 + explosión orgánica; Fucsia quita 7 + activa cadáver tóxico; Verde mata al instante; bestiAzul hace 15 + KB 26 px; Bestia Violeta rechaza núcleo quitando 1/10 barra (9.9).' },
      { rowId: 's_norm', colId: 'h_acid', label: 'Daño ácido', shortValue: '4/3 o 2/550ms', tone: 'damage', detail: 'Escupida resta 4 ó 3 al impacto; charco resta 2 cada 550 ms.' },
      { rowId: 's_norm', colId: 'h_tent', label: 'Agarre', shortValue: '×0.5 + 2/1s', tone: 'damage', detail: 'Reduce velocidad a la mitad y drena 2 de vida cada segundo.' },

      { rowId: 's_inv', colId: 'h_black', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Mantiene física normal con muros.' },
      { rowId: 's_inv', colId: 'h_brick', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Mantiene física normal con ladrillos.' },
      { rowId: 's_inv', colId: 'h_slow', label: 'Ralentiza', shortValue: 'Normal', tone: 'control', detail: 'La protección de spawn no anula zonas azules.' },
      { rowId: 's_inv', colId: 'h_rubble', label: 'Desvía', shortValue: 'Normal', tone: 'control', detail: 'Mantiene desvío estándar.' },
      { rowId: 's_inv', colId: 'h_beast', label: 'Inmune', shortValue: 'Sin daño', tone: 'bypass', detail: 'El jugador atraviesa enemigos durante 2500 ms sin daño.' },
      { rowId: 's_inv', colId: 'h_acid', label: 'Inmune', shortValue: 'Sin daño', tone: 'bypass', detail: 'updateAcidHazards ignora escupidas y charcos mientras dura.' },
      { rowId: 's_inv', colId: 'h_tent', label: 'Protegido', shortValue: 'Sin daño', tone: 'bypass', detail: 'Protegido de contacto hostil.' },

      { rowId: 's_turbo', colId: 'h_black', label: 'Corta Turbo', shortValue: 'Detiene dash', tone: 'blocked', detail: 'Al chocar contra pared negra se apaga el Turbo y suena efecto.' },
      { rowId: 's_turbo', colId: 'h_brick', label: 'Corta Turbo', shortValue: 'Detiene dash', tone: 'blocked', detail: 'No rompe ladrillos en Turbo Dorado; interrumpe el impulso.' },
      { rowId: 's_turbo', colId: 'h_slow', label: 'Frena Turbo', shortValue: '×0.5^n a dash', tone: 'control', detail: 'Multiplica la velocidad antes del ×6 del Turbo.' },
      { rowId: 's_turbo', colId: 'h_rubble', label: 'Ignora desvío', shortValue: '0 desvío', tone: 'bypass', detail: 'rubbleDeviation se fuerza a 0 mientras el Turbo esté activo.' },
      { rowId: 's_turbo', colId: 'h_beast', label: 'Daño normal', shortValue: 'Sin inmunidad', tone: 'lethal', detail: 'Turbo Dorado no vuelve invulnerable frente a enemigos.' },
      { rowId: 's_turbo', colId: 'h_acid', label: 'Daño normal', shortValue: 'Sin inmunidad', tone: 'damage', detail: 'Puede atravesar charcos más rápido para recibir menos ticks.' },
      { rowId: 's_turbo', colId: 'h_tent', label: 'Puede atrapar', shortValue: 'Sin inmunidad', tone: 'damage', detail: 'Un tentáculo puede aplicar slowdown si intercepta.' },

      { rowId: 's_black', colId: 'h_black', label: 'Destruye bloque', shortValue: 'Rompe y pasa (swept)', tone: 'lethal', detail: 'collectObstaclesHitAlongSegment + tryDestroyObstacle pulverizan cualquier bloque negro en el trayecto sin frenar ni desaparecer.' },
      { rowId: 's_black', colId: 'h_brick', label: 'Destruye muro', shortValue: 'Rompe y pasa (swept)', tone: 'lethal', detail: 'Pulveriza muros de ladrillo en todo el segmento de barrido sin frenar.' },
      { rowId: 's_black', colId: 'h_slow', label: 'Atraviesa', shortValue: 'A ×3 base', tone: 'bypass', detail: 'Pasa sobre zonas azules a gran velocidad.' },
      { rowId: 's_black', colId: 'h_rubble', label: 'Sin impacto', shortValue: 'Despreciable', tone: 'bypass', detail: 'La velocidad ×3/×18 supera cualquier perturbación.' },
      { rowId: 's_black', colId: 'h_beast', label: 'Aniquila', shortValue: 'forceDestroy (incl. Verde)', tone: 'lethal', detail: 'Elimina cualquier bestia al tocarla (radius 15) con forceDestroy sin perder vidas ni activar Evento Especial.' },
      { rowId: 's_black', colId: 'h_acid', label: 'Inmune', shortValue: '0 daño', tone: 'bypass', detail: 'Inmune a escupidas y charcos durante toda la duración de turbo_on.' },
      { rowId: 's_black', colId: 'h_tent', label: 'Limpia agarre', shortValue: '0 daño / libera', tone: 'bypass', detail: 'Suprime y libera agarres previos (isGrabbed) y atraviesa tentáculos sin daño.' },

      { rowId: 's_blue', colId: 'h_black', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Vuelve a colisionar normalmente contra paredes negras.' },
      { rowId: 's_blue', colId: 'h_brick', label: 'Bloqueado', shortValue: 'Colisión sólida', tone: 'blocked', detail: 'Requiere armas para romper ladrillos.' },
      { rowId: 's_blue', colId: 'h_slow', label: 'INMUNE', shortValue: '100% velocidad', tone: 'bypass', detail: 'detectSlowZones omite isSlow cuando bluePlayerActive es true.' },
      { rowId: 's_blue', colId: 'h_rubble', label: 'Desvía', shortValue: 'Normal', tone: 'control', detail: 'Escombros siguen desestabilizando si camina sin Turbo.' },
      { rowId: 's_blue', colId: 'h_beast', label: 'Habilita Azules', shortValue: 'Activa 10 azules', tone: 'control', detail: 'Desbloquea spawn de bestiAzul y recibe daño normal de todas.' },
      { rowId: 's_blue', colId: 'h_acid', label: 'Daño ácido', shortValue: 'Vulnerable', tone: 'damage', detail: 'Debe esquivar escupidas y charcos de bestiAzul.' },
      { rowId: 's_blue', colId: 'h_tent', label: 'Agarre normal', shortValue: '×0.5 + 2/1s', tone: 'damage', detail: 'Vulnerable a los 6 tentáculos de bestiAzul y a los de la verde.' },
    ],
  },
  {
    id: 'enemies_world',
    title: 'Bestias × Entorno y Jugador',
    subtitle: 'Cómo navega, colisiona, ataca y reacciona cada especie frente al mapa y otras especies.',
    rowHeaderLabel: 'Especie',
    rows: [
      { id: 'e_orange', label: 'Naranja', meta: '1 HP · 10px', accentHex: '#ea580c' },
      { id: 'e_fuchsia', label: 'Fucsia', meta: '25 HP · 20px', accentHex: '#db2777' },
      { id: 'e_green', label: 'Verde', meta: '100 HP · 80px', accentHex: '#15803d' },
      { id: 'e_blue', label: 'bestiAzul', meta: '65 HP · 24/45px', accentHex: '#1d4ed8' },
      { id: 'e_violet', label: 'Bestia Violeta', meta: '50 HP · 40/160px', accentHex: '#7b2cbf' },
    ],
    columns: [
      { id: 'ew_black', label: 'Bloque Negro', meta: 'Pared' },
      { id: 'ew_brick', label: 'Muro Ladrillos', meta: 'Destructible' },
      { id: 'ew_slow', label: 'Zona Azul', meta: 'isSlow' },
      { id: 'ew_rubble', label: 'Escombros / Cadáver', meta: 'Restos' },
      { id: 'ew_other', label: 'Otras Bestias', meta: 'Spatial Hash' },
      { id: 'ew_player', label: 'Jugador', meta: 'Interacción' },
    ],
    cells: [
      { rowId: 'e_orange', colId: 'ew_black', label: 'Rebota', shortValue: 'Desliza / rebota', tone: 'blocked', detail: 'No atraviesa paredes negras.' },
      { rowId: 'e_orange', colId: 'ew_brick', label: 'Rebota', shortValue: 'Sin daño a muro', tone: 'blocked', detail: 'Desliza alrededor de ladrillos.' },
      { rowId: 'e_orange', colId: 'ew_slow', label: 'Frenada', shortValue: '0.5^n', tone: 'control', detail: 'Misma ralentización por acumulación de zonas azules.' },
      { rowId: 'e_orange', colId: 'ew_rubble', label: 'Ignora', shortValue: 'Hueco actual', tone: 'gap', detail: 'Los enemigos aún no reaccionan a escombros ni cadáveres.', proceduralHook: 'Oportunidad: que escombros o cadáveres alteren a las naranjas.' },
      { rowId: 'e_orange', colId: 'ew_other', label: 'Se separa', shortValue: 'Empuje suave', tone: 'neutral', detail: 'Resolución estándar de colisión entre enemigos.' },
      { rowId: 'e_orange', colId: 'ew_player', label: 'Huye / -3 + cadáver', shortValue: '-3 y explosión', tone: 'damage', detail: 'Evasiva (<250px); al chocar resta 3 de vida y detona explosión orgánica con manchas permanentes igual que por proyectil.' },

      { rowId: 'e_fuchsia', colId: 'ew_black', label: 'Rebota', shortValue: 'Patrulla rebote', tone: 'blocked', detail: 'Cambia ángulo al chocar con bloque negro.' },
      { rowId: 'e_fuchsia', colId: 'ew_brick', label: 'Rebota', shortValue: 'Sin daño a muro', tone: 'blocked', detail: 'Contorneada por ladrillos.' },
      { rowId: 'e_fuchsia', colId: 'ew_slow', label: 'Frenada', shortValue: '0.5^n', tone: 'control', detail: 'Ralentizada al pasar por zonas azules.' },
      { rowId: 'e_fuchsia', colId: 'ew_rubble', label: 'Ignora', shortValue: 'Hueco actual', tone: 'gap', detail: 'Pasa por encima sin efectos.', proceduralHook: 'Oportunidad: regeneración o mutación al absorber cadáveres.' },
      { rowId: 'e_fuchsia', colId: 'ew_other', label: 'Se separa', shortValue: 'Separación normal', tone: 'neutral', detail: 'Colisión mutua en grillas 3×3.' },
      { rowId: 'e_fuchsia', colId: 'ew_player', label: 'Choque -7 + cadáver', shortValue: '-7 y cadáver', tone: 'damage', detail: 'Al chocar resta 7 vidas, activa su cadáver dirigido tóxico (20 s) igual que al morir por proyectil y respawnea.' },

      { rowId: 'e_green', colId: 'ew_black', label: 'Rebota', shortValue: 'Desliza (80px)', tone: 'blocked', detail: 'Su gran radio facilita atascarla en pasillos estrechos.' },
      { rowId: 'e_green', colId: 'ew_brick', label: 'Rebota', shortValue: 'No rompe ladrillo', tone: 'blocked', detail: 'Los ladrillos protegen temporalmente contra su persecución.' },
      { rowId: 'e_green', colId: 'ew_slow', label: 'Frenada', shortValue: '0.5^n', tone: 'control', detail: 'Atraerla a zonas azules reduce drásticamente su velocidad.' },
      { rowId: 'e_green', colId: 'ew_rubble', label: 'Ignora', shortValue: 'Hueco actual', tone: 'gap', detail: 'Camina sobre restos sin fricción.', proceduralHook: 'Oportunidad: dejar rastro de escombros al aplastar muros o tropiezo.' },
      { rowId: 'e_green', colId: 'ew_other', label: 'Empuja', shortValue: 'Radio 80 px', tone: 'neutral', detail: 'Desplaza enemigos menores en colisión.' },
      { rowId: 'e_green', colId: 'ew_player', label: 'Letal + Tentáculos', shortValue: 'Muerte instant.', tone: 'lethal', detail: 'Persecución directa, 5 tentáculos y muerte inmediata al contacto.' },

      { rowId: 'e_blue', colId: 'ew_black', label: 'Núcleo + Aura', shortValue: 'Núcleo 24 / Aura 45', tone: 'control', detail: 'Núcleo rebota; si el aura celeste roza un bloque negro, se autorralentiza (0.52 / 0.36).' },
      { rowId: 'e_blue', colId: 'ew_brick', label: 'Aura frena / Ácido rompe', shortValue: 'Aura + Corrosión', tone: 'control', detail: 'Su aura se frena al rozar ladrillos, pero sus escupidas ácidas los destruyen.' },
      { rowId: 'e_blue', colId: 'ew_slow', label: 'Frenada en aura', shortValue: '0.52 / 0.36', tone: 'control', detail: 'Tanto el núcleo como el aura celeste atraviesan zonas azules con ralentización acumulativa, sin detenerse por completo.' },
      { rowId: 'e_blue', colId: 'ew_rubble', label: 'Ignora restos', shortValue: 'Hueco actual', tone: 'gap', detail: 'Sin reacción con escombros ni otros cadáveres.', proceduralHook: 'Oportunidad: su ácido puede fusionar escombros en vidrio/cristal peligroso.' },
      { rowId: 'e_blue', colId: 'ew_other', label: 'Sep. azul + Aura', shortValue: 'Frena al rozar', tone: 'control', detail: 'Núcleos blue-blue se separan; tocar con su aura a cualquier bestia la ralentiza.' },
      { rowId: 'e_blue', colId: 'ew_player', label: 'Embestida + Ácido', shortValue: '15 dmg + KB + 6 tent.', tone: 'lethal', detail: 'Persigue con predicción, embiste (<380px), escupe ácido triple y frena si el aura toca al jugador.' },

      { rowId: 'e_violet', colId: 'ew_black', label: 'Núcleo + Aura fluida', shortValue: 'Adapta 72 rayos', tone: 'control', detail: 'El núcleo de 40 px colisiona; su aura de 160 px se deforma viscosamente rodeando bloques negros sin traspasarlos.' },
      { rowId: 'e_violet', colId: 'ew_brick', label: 'Aura rodea muro', shortValue: 'Se filtra por grietas', tone: 'control', detail: 'El aura comprime contra ladrillos y se filtra lentamente por huecos entre muros.' },
      { rowId: 'e_violet', colId: 'ew_slow', label: 'Frenada suave', shortValue: '0.80× / 0.70×', tone: 'control', detail: 'Zonas azules reducen su marcha lenta (0.72 px/f) sin impedir que su aura mantenga forma.' },
      { rowId: 'e_violet', colId: 'ew_rubble', label: 'Crea mugre al morir', shortValue: '420 manchas (save)', tone: 'lethal', detail: 'Al morir explota dejando 420 manchas violetas oscuras que provocan patinaje caótico al jugador.' },
      { rowId: 'e_violet', colId: 'ew_other', label: 'Absorbe en aura', shortValue: 'Máx 8 Naranja/Fucsia', tone: 'control', detail: 'Arrastra bestias naranjas y fucsias orbitando dentro de su aura y las libera al morir.' },
      { rowId: 'e_violet', colId: 'ew_player', label: 'Rechazo 1/10 + Veneno', shortValue: '-9.9 KB + aura ×0.58', tone: 'lethal', detail: 'El núcleo rechaza al jugador quitando exacto 1/10 de la barra total (9.9); el aura frena a ×0.58 e intoxica 1/500ms.' },
    ],
  },
  {
    id: 'subsystems_chains',
    title: 'Sub-sistemas × Reacciones en Cadena',
    subtitle: 'Cruces entre sistemas secundarios para mapear qué reacciona hoy y qué falta conectar proceduralmente.',
    rowHeaderLabel: 'Sistema Origen',
    rows: [
      { id: 'sub_aura', label: 'Aura Celeste (45px)', meta: 'bestiAzul', accentHex: '#0284c7' },
      { id: 'sub_acid', label: 'Escupida / Charco Ácido', meta: 'bestiAzul', accentHex: '#65a30d' },
      { id: 'sub_brick', label: 'Muro Ladrillo Roto', meta: 'Destructible', accentHex: '#b45309' },
      { id: 'sub_event', label: 'Evento Especial', meta: 'Cada 25 hits', accentHex: '#e11d48' },
      { id: 'sub_isol', label: 'Aislamiento BFS', meta: '<600 nodos', accentHex: '#0f172a' },
      { id: 'sub_home', label: 'Bases de Recarga (r=9px)', meta: '1.03 HP/s · audio', accentHex: '#e2e8f0' },
    ],
    columns: [
      { id: 'sc_brick', label: 'Ladrillos / Escombros', meta: 'Física' },
      { id: 'sc_slow', label: 'Zonas Azules', meta: 'Terreno' },
      { id: 'sc_corpse', label: 'Cadáveres / Manchas', meta: 'Biología' },
      { id: 'sc_beast', label: 'Otras Bestias', meta: 'Enemigos' },
      { id: 'sc_player', label: 'Jugador', meta: 'Estado' },
    ],
    cells: [
      { rowId: 'sub_aura', colId: 'sc_brick', label: 'Autopenalización', shortValue: '0.52 / 0.36 vel.', tone: 'control', detail: 'Cada pared dentro de los 45 px suma un contacto en auraSlowContacts.' },
      { rowId: 'sub_aura', colId: 'sc_slow', label: 'Suma slow', shortValue: 'Cuenta en aura', tone: 'control', detail: 'Cualquier zona azul bajo el radio 45 px frena a bestiAzul.' },
      { rowId: 'sub_aura', colId: 'sc_corpse', label: 'Sin vínculo', shortValue: 'Hueco actual', tone: 'gap', detail: 'El aura no interactúa con cadáveres ni manchas.', proceduralHook: 'Idea: absorber manchas ácidas para acelerar embestida.' },
      { rowId: 'sub_aura', colId: 'sc_beast', label: 'Frena al tocar', shortValue: '+1 contacto', tone: 'control', detail: 'Tocar el núcleo de otra bestia con su aura también la frena.' },
      { rowId: 'sub_aura', colId: 'sc_player', label: 'Frena al tocar', shortValue: '+1 contacto', tone: 'control', detail: 'Si el jugador roza el aura sin tocar el núcleo, bestiAzul pierde velocidad.' },

      { rowId: 'sub_acid', colId: 'sc_brick', label: 'Corrosión directa', shortValue: 'Destruye ladrillo', tone: 'lethal', detail: 'Impacto de escupida rompe al instante; charco corroe cada 220 ms.' },
      { rowId: 'sub_acid', colId: 'sc_slow', label: 'Sin reacción', shortValue: 'Hueco actual', tone: 'gap', detail: 'Charcos sobre zonas azules no se diluyen ni electrifican.', proceduralHook: 'Idea: Ácido + Zona Azul crea campo conductivo o hielo.' },
      { rowId: 'sub_acid', colId: 'sc_corpse', label: 'Deja mancha', shortValue: 'Manchas ácido', tone: 'neutral', detail: 'Genera manchas ácidas permanentes en el canvas.' },
      { rowId: 'sub_acid', colId: 'sc_beast', label: 'Sin fuego amigo', shortValue: 'Hueco actual', tone: 'gap', detail: 'Actualmente el ácido no daña ni muta a bestias naranjas o fucsias.', proceduralHook: 'Idea: Ácido sobre naranjas las convierte en mini-ácidas.' },
      { rowId: 'sub_acid', colId: 'sc_player', label: 'Daño directo', shortValue: '4/3 + 2/550ms', tone: 'damage', detail: 'Daña salvo invulnerabilidad de spawn o Turbo Negro.' },

      { rowId: 'sub_brick', colId: 'sc_brick', label: 'Genera escombros', shortValue: 'Rubble 18px', tone: 'neutral', detail: 'Convierte la pared rota en zona de escombros inestable.' },
      { rowId: 'sub_brick', colId: 'sc_slow', label: 'Independientes', shortValue: 'Se superponen', tone: 'neutral', detail: 'Pueden coexistir sobre el mismo sector espacial.' },
      { rowId: 'sub_brick', colId: 'sc_corpse', label: 'Sin vínculo', shortValue: 'Hueco actual', tone: 'gap', detail: 'Escombros y cadáveres no se mezclan.', proceduralHook: 'Idea: escombros impregnados de pestilencia.' },
      { rowId: 'sub_brick', colId: 'sc_beast', label: 'Solo jugador', shortValue: 'No afecta IA', tone: 'gap', detail: 'Las bestias no pierden estabilidad en escombros.' },
      { rowId: 'sub_brick', colId: 'sc_player', label: 'Inestabilidad', shortValue: 'Desvío 0.3', tone: 'control', detail: 'Afecta trayectoria del jugador salvo en Turbo Dorado.' },

      { rowId: 'sub_event', colId: 'sc_brick', label: 'Onda expansiva', shortValue: '22 daño área', tone: 'lethal', detail: 'La onda de 150 px daña obstáculos destructibles alrededor.' },
      { rowId: 'sub_event', colId: 'sc_slow', label: 'Sin efecto', shortValue: '—', tone: 'neutral', detail: 'No altera zonas azules.' },
      { rowId: 'sub_event', colId: 'sc_corpse', label: 'Fusión deja restos', shortValue: 'Onda visual', tone: 'neutral', detail: 'Relámpago marca el cierre de la fusión.' },
      { rowId: 'sub_event', colId: 'sc_beast', label: 'Fusión + Fucsia', shortValue: 'Une naranjas + 1 fucsia', tone: 'control', detail: 'Atrae naranjas activas al jugador y añade una fucsia.' },
      { rowId: 'sub_event', colId: 'sc_player', label: 'Bloqueado en T.Negro', shortValue: 'Suprimido', tone: 'bypass', detail: 'No dispara durante Turbo Negro.' },

      { rowId: 'sub_isol', colId: 'sc_brick', label: 'Mide cierre y despeje ≥14 px', shortValue: 'Precarga vecina + ≥14 px', tone: 'control', detail: 'El BFS anti-túnel verifica segmentos contra bloques negros (r=8 px). Antes de fijar o revalidar cualquier exonave (incl. 2ª+ en escalas contractivas), precarga las regiones vecinas ±1 (ensureNeighborRegionsLoadedForExo), exige al menos 14–16 px libres respecto a cualquier bloque negro y revalida alcanzabilidad cada 400 ms.' },
      { rowId: 'sub_isol', colId: 'sc_slow', label: 'Preferencia suave', shortValue: 'Nunca empuja a negro', tone: 'control', detail: 'Se evita zona azul si hay piso despejado, pero jamás empuja ni falla sobre un bloque negro.' },
      { rowId: 'sub_isol', colId: 'sc_corpse', label: 'No afecta', shortValue: '—', tone: 'neutral', detail: 'El BFS no bloquea nodos por manchas o cadáveres.' },
      { rowId: 'sub_isol', colId: 'sc_beast', label: 'Cadena a Azul/Rojo + Base', shortValue: 'Turbo Negro → Azul↔Rojo + Base', tone: 'lethal', detail: 'Turbo Negro (según turbo_on) → Alterna Nave (Azul en 1º/impar con spawn de 10 bestiAzul, vuelve a Roja inicial #e94560 en 2º/par) + Descompresión reversible + Exonave convertida en Nueva Base.' },
      { rowId: 'sub_isol', colId: 'sc_player', label: 'Exonave visible & Alternancia', shortValue: 'Alcance BFS + Color ↔', tone: 'bypass', detail: 'Coloca la exonave solo en celdas alcanzables con ≥14 px libres de bloques negros y la marca siempre en el minimapa. Al terminar Turbo Negro alterna el color del suelo y la nave en sentidos opuestos (piso azul→rojo con Nave Roja #e94560; piso rojo→azul con Nave Azul #16213e) y funda Base Permanente.' },

      { rowId: 'sub_home', colId: 'sc_brick', label: 'Migración (1,1) + Extras', shortValue: 'Base (1,1) + extraBases', tone: 'neutral', detail: 'Base inicial en punto libre de (1,1) más cualquier base extra de exonave guardada en world.extraBases (persiste incluso tras Game Over).' },
      { rowId: 'sub_home', colId: 'sc_slow', label: 'Independiente', shortValue: 'No afecta recarga', tone: 'neutral', detail: 'No altera el ritmo de parpadeo ni de recuperación.' },
      { rowId: 'sub_home', colId: 'sc_corpse', label: 'Sin conflicto', shortValue: '—', tone: 'neutral', detail: 'La recarga funciona salvo si el jugador ya murió (0 vida).' },
      { rowId: 'sub_home', colId: 'sc_beast', label: 'Sin inmunidad', shortValue: 'Peligro activo', tone: 'damage', detail: 'La base recarga energía pero no vuelve inmune frente a bestias cercanas.' },
      { rowId: 'sub_home', colId: 'sc_player', label: 'Recarga multi-base', shortValue: '1.03 HP/s + audio', tone: 'bypass', detail: 'Al centrarse (r <= 9 px) en cualquier base recarga al ritmo de balizas con partículas rojas y bucle recargaEnergetica (vol. 1.15, prio 2); el minimapa apunta a la más cercana.' },
    ],
  },
];

export const PROCEDURAL_GAPS: ProceduralGapItem[] = [
  {
    id: 'gap_contact_bazooka_tentacles',
    area: 'Armas × Tentáculos',
    currentState: 'Contact (arco 45°) y la onda de 60 px de Bazooka dañan bestias y ladrillos, pero omiten segmentos de tentáculos.',
    gapSeverity: 'Alta',
    axes: ['Combate', 'Sub-entidades'],
    proposal: 'Permitir que el arco de Contact corte segmentos de tentáculo en su cono y que la explosión de Bazooka arranque segmentos dentro de 60 px.',
    validationCheck: 'Probar con bestia Verde y bestiAzul sin desfasar índices en activeTentacles.',
  },
  {
    id: 'gap_enemies_rubble_corpses',
    area: 'Enemigos × Escombros y Cadáveres',
    currentState: 'Solo el jugador sufre desvío sobre escombros y daño por cadáveres; los enemigos caminan encima sin cambios.',
    gapSeverity: 'Alta',
    axes: ['Terreno', 'IA Enemiga'],
    proposal: 'Hacer que bestias rápidas tropiecen brevemente en escombros o que las fucsias/naranjas ganen velocidad o muten al absorber cadáveres.',
    validationCheck: 'Verificar que el spatial hash y el costo de CPU en 9 regiones activas sigan bajo 2 ms/frame.',
  },
  {
    id: 'gap_acid_synergy',
    area: 'Ácido × Zonas Azules y Enemigos',
    currentState: 'El ácido solo daña al jugador y corroe ladrillos; ignora zonas azules y bestias aliadas/enemigas.',
    gapSeverity: 'Media',
    axes: ['Reacciones Elementales', 'Biomas'],
    proposal: 'Cruce elemental: Charco Ácido sobre Zona Azul genera vapor/campo ralentizante ampliado; ácido sobre Naranjas genera variante volátil.',
    validationCheck: 'Asegurar tope máximo de instancias ácidas y charcos en las 25 regiones cargadas.',
  },
  {
    id: 'gap_region_biomes',
    area: 'Plantilla Única de Región',
    currentState: 'Todas las regiones copian centralRegionTemplate escalado por distancia Manhattan (1 + 0.5*dist o Descompresión).',
    gapSeverity: 'Alta',
    axes: ['Biomas Espaciales', 'Entropía'],
    proposal: 'Introducir arquetipos procedurales por coordenadas/semilla (Región Fracturada, Eléctrica, Corrosiva, Monolítica) con mezcla distinta de obstáculos.',
    validationCheck: 'Garantizar despeje mínimo en spawn y detección de aislamiento coherente.',
  },
  {
    id: 'gap_heat_synergy',
    area: 'Calor de Minigun y Aura de Contacto',
    currentState: 'El calor (0–1000) solo abre la dispersión (5°→23°); no tiene efecto cruzado con el entorno o el cuerpo a cuerpo.',
    gapSeverity: 'Media',
    axes: ['Riesgo / Recompensa', 'Armas'],
    proposal: 'Sobre 750 de calor: encender escombros/cadáveres cercanos o liberar descarga térmica al cambiar a Contact.',
    validationCheck: 'Mantener equilibrio frente al cooldown largo de 33 s de Minigun.',
  },
];

export const COMBINATOR_PRESETS: CombinatorPreset[] = [
  {
    id: 'comb_electric_marsh',
    biome: 'Región Conductiva (alta densidad de Zonas Azules)',
    prefix: 'Bestias Blindadas (resisten balas de 1 daño)',
    elementalLink: 'Contact sobre Zona Azul encadena arco a todas las bestias en contacto con la misma zona',
    playerLoop: 'Obliga al Jugador Azul a usar zonas azules como trampa conductora en lugar de evitarlas',
    description: 'Convierte una desventaja clásica de movilidad (isSlow) en un multiplicador ofensivo para el arma inicial.',
  },
  {
    id: 'comb_fracture_shrapnel',
    biome: 'Región Fracturada (muros menores de 2 px densos + escombros)',
    prefix: 'Bestias Volátiles (explotan al morir)',
    elementalLink: 'Bazooka sobre Escombros proyecta 6 esquirlas penetrantes de corto alcance',
    playerLoop: 'Los restos de muros destruidos pasan de ser solo estorbo a munición ambiental táctica',
    description: 'Cierra el ciclo entre destructibilidad de ladrillos, escombros y combate con explosivos.',
  },
  {
    id: 'comb_acid_symbiosis',
    biome: 'Región Corrosiva (Descompresión post-bestiAzul)',
    prefix: 'Naranjas Simbióticas (absorben charcos y cadáveres)',
    elementalLink: 'Ácido + Cadáver expande nube tóxica temporal que disuelve tentáculos si un disparo la detona',
    playerLoop: 'Conecta el ecosistema de bestiAzul con las especies tempranas (naranja/fucsia)',
    description: 'Evita que naranjas y fucsias pierdan relevancia táctica cuando aparece la manada azul.',
  },
  {
    id: 'comb_monolith_overdrive',
    biome: 'Región Monolítica (bloques negros escalados >= 2.5×)',
    prefix: 'Bestias Repulsivas (aura exterior desvía proyectiles lentos)',
    elementalLink: 'Sniper perfora auras repulsivas; Turbo Dorado sobre chispas carga barra más rápido',
    playerLoop: 'Crea un puente claro entre encierros BFS, salida con Turbo Negro y combate contra auras',
    description: 'Da protagonismo al Sniper y al posicionamiento entre pasillos estrechos antes del Turbo Negro.',
  },
];

export const WORLD_RULES_SUMMARY = [
  { label: 'Tamaño de Región', value: '600 × 600 px', note: 'Unidad base de generación (rx, ry).' },
  { label: 'Orden de Obstáculos', value: 'Suelo plano → Agua → Pared → Granito', note: 'Capas estrictas; agua con ondulaciones tenues y superposición más oscura, chispas encima del granito.' },
  { label: 'Spatial Hash (Sector)', value: '200 px', note: 'Grilla rápida para obstáculos y colisiones.' },
  { label: 'Regiones en Memoria', value: '5 × 5 (25)', note: 'LOAD_RADIUS = 2; descarga si dist > 4.' },
  { label: 'Regiones Activas (IA)', value: '3 × 3 (9)', note: 'Bestias fuera de 3×3 quedan pausadas.' },
  { label: 'Spawn de bestiAzul', value: '10 máx · 520 px sep.', note: 'Distribuidas en 25 regiones cuando Jugador Azul está activo.' },
  { label: 'Spawn Bestia Violeta', value: '4 máx · dist. 4–5', note: 'Núcleo 40 px / Aura deformable 160 px; empuje 1/10 barra.' },
  { label: 'Bases de Recarga (1,1 + Exonaves)', value: 'r ≤ 9 px · 1.03 HP/s', note: 'Gemelo blanco +1px, 3 balizas lentas, partículas rojas, audio prio 2 (vol. 1.15) y persistencia de bases creadas por exonave con defenseLevel.' },
  { label: 'Torretas Defensivas de Base', value: '3 nodos · N1..N7 (0–6) · N8 (6+0)', note: 'Entre las 3 balizas rojas, autónomas, sin gastar munición del jugador, con cooldown propio y sprites texturados per-pixel fBM. Atacan bestias y gusanos.' },
  { label: 'Onda Expansiva de Despliegue', value: '300 px · barrido progresivo', note: 'Avanza por deltaTime (máx. 5 obstáculos / 3 bestias por frame) evitando freezes en PCs viejas. Respeta bloques negros y zonas azules; farmeo gratuito normal.' },
  { label: 'Campo de Energía de Base', value: '200 px · 20 s (tras Turbo Negro)', note: 'Impide entrada de enemigos, respawns, ácido, salpicaduras de cadáver, aura violeta y gusanos mientras te reparas. Sprite fBM cacheado con parpadeo final (3.5 s).' },
  { label: 'Gusanos de Arena (3.er Turbo Negro)', value: '2 máx · 10–15 mini-gusanos', note: 'Emergen desde superposiciones de zonas azules; estética azul-verdosa texturada fBM sin colores planos ni líneas sólidas.' },
  { label: 'Alineación Punta / Fogonazos', value: '600 × 600 · +8 px', note: 'content-box exacto, rotación sin transición y followPlayer en 7 armas.' },
  { label: 'Nave, Casco y Propulsión', value: 'Fuselaje + alas + cabina celeste', note: 'Degradé central de fuselaje, triángulos rectos planos laterales y cabina celeste; flotación ±0.68×0.76 px y audio prio 0 (0.725 → 1.09) con ducking ×0.22.' },
  { label: 'Progresión Cromática y Entropía', value: 'Ciclo #16213e ↔ #e94560', note: '0→32 azul inicial → rojo global; Turbo Negro descomprime y al terminar reinvierte a contractiva (solo regiones nuevas) devolviendo suelo y barra del rojo al azul inicial en 32 regiones.' },
  { label: 'Salas Co-op en Línea (2–4)', value: 'WS 20–30 Hz · Código 4 chars', note: 'Semilla compartida (?room=XXXX), interpolación de naves, trazadoras, ladrillos, bases extra (con defenseLevel replicado) y escuadrón de exonaves (N = jugadores, mismo ángulo, sin duplicación). Mini-fortaleza: la primera base fijada en `exo:anchor` ancla el punto de reunión (slots ≥68 px); naves más lentas reinician `turbo_on` hasta llegar y cada una levanta su propia base global con onda de 300 px y escudo de 200 px / 20 s. Respawn en la última base construida; evento especial disparado solo por kills del jugador (nunca por torretas ni ondas); escalado de bloques/zonas/muros acotado (≤3.5×, ≤312 px bloque, ≤510 px muro, ≤24 celdas en grid).' },
];
