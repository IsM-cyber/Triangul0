// ========== SISTEMA DE SONIDO (Web Audio API) ==========
const SOUND_SYSTEM = {
    context: null,
    buffers: {},
    soundUrls: {},
    loadingPromises: {},
    pendingPlays: {},
    masterGain: null,

    init() {
        if (this.context) {
            this.ensureContextRunning();
            return;
        }
        // Inicializar el contexto cuando el usuario interactúe (click/tecla)
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.context = new AudioCtx();
        this.masterGain = this.context.createGain();
        this.masterGain.connect(this.context.destination);
        this.masterGain.gain.value = 0.5; // Volumen master
        
        // Pre-poblar el pool con algunos nodos iniciales
        for (let i = 0; i < 15; i++) {
            this.gainNodePool.push(this.context.createGain());
        }
        console.log("Sistema de sonido inicializado con Pool de Nodos.");
    },

    ensureContextRunning() {
        if (!this.context) return false;
        if (this.context.state === 'suspended' && typeof this.context.resume === 'function') {
            this.context.resume().catch(() => {});
        }
        return this.context.state === 'running';
    },

    getGainNode() {
        if (this.gainNodePool.length > 0) {
            return this.gainNodePool.pop();
        }
        return this.context.createGain();
    },

    releaseGainNode(gainNode) {
        if (!gainNode) return;
        try {
            gainNode.disconnect();
            if (this.gainNodePool.length < 48 && !this.gainNodePool.includes(gainNode)) {
                this.gainNodePool.push(gainNode);
            }
        } catch (e) {
            console.error("Error liberando GainNode al pool:", e);
        }
    },

    async load(name, url) {
        if (url) {
            this.soundUrls[name] = url;
        }
        if (this.buffers[name]) {
            return this.buffers[name];
        }
        if (this.loadingPromises[name]) {
            return this.loadingPromises[name];
        }
        const targetUrl = url || this.soundUrls[name];
        if (!targetUrl) return null;
        if (!this.context) {
            this.init();
        }
        if (!this.context) return null;

        const encodedUrl = encodeURI(targetUrl);
        const promise = (async () => {
            try {
                const response = await fetch(encodedUrl);
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`);
                }
                const arrayBuffer = await response.arrayBuffer();
                const audioBuffer = await this.context.decodeAudioData(arrayBuffer);
                this.buffers[name] = audioBuffer;
                return audioBuffer;
            } catch (e) {
                console.error(`Error cargando sonido ${name} (${targetUrl}):`, e);
                return null;
            } finally {
                delete this.loadingPromises[name];
            }
        })();

        this.loadingPromises[name] = promise;
        return promise;
    },

    ensureLoaded(soundsMap) {
        if (!soundsMap || typeof soundsMap !== 'object') return [];
        const tasks = [];
        Object.entries(soundsMap).forEach(([name, url]) => {
            this.soundUrls[name] = url;
            if (!this.buffers[name]) {
                tasks.push(this.load(name, url));
            }
        });
        return tasks;
    },

    activeSounds: {},
    activeInstances: new Set(),
    lastPlayedTimes: {},
    voiceCounts: {},
    gainNodePool: [],
    playEpoch: 0,
    
    // Prioridad: 2=High, 1=Medium, 0=Low
    priorities: {
        'shot_rifle': 2, 'shot_shotgun': 2, 'shot_machinegun': 2, 'shot_minigun': 2,
        'shot_sniper': 2, 'shot_bazooka': 2, 'shot_contact': 1,
        'player_damage': 2, 'spawn_start': 2, 'game_over': 2,
        'low_health_warn': 1, 'energy_recharge': 1, 'organic_explosion': 1,
        'beast_pain': 1, 'tentacle_hit': 1, 'tentacle_explosion': 1,
        'brick_hit': 1, 'brick_destroy': 1, 'ammo_pickup': 1,
        'level_up': 1, 'cooldown': 1, 'empty_click': 1,
        'ship_idle': 0, 'ship_move': 0,
        'debris_step': 0, 'click_menu': 0
    },
    
    maxGlobalVoices: 14,
    
    // Configuración de cooldowns (ms) para evitar saturación
    cooldowns: {
        'player_damage': 100,
        'debris_step': 250,
        'beast_pain': 150,
        'organic_explosion': 80,
        'empty_click': 200,
        'tentacle_hit': 50,
        'brick_hit': 40
    },

    // Límite de instancias simultáneas por sonido
    maxVoices: {
        'player_damage': 2,
        'organic_explosion': 3,
        'beast_pain': 2,
        'debris_step': 1,
        'tentacle_hit': 2,
        'brick_hit': 2,
        'shot_rifle': 5,
        'shot_shotgun': 2,
        'shot_sniper': 2,
        'shot_bazooka': 2,
        'low_health_warn': 1,
        'energy_recharge': 1,
        'ship_idle': 1,
        'ship_move': 1,
        'game_over': 1
    },
    defaultMaxVoices: 5,

    // Reproducir sonido: play(nombre, volumen=1, pitch=1, loop=false, forceStop=false)
    play(name, volume = 1, pitch = 1, loop = false, forceStop = false) {
        if (!this.context) {
            this.init();
        }
        if (!this.context) return null;
        this.ensureContextRunning();

        if (!this.buffers[name]) {
            if (this.loadingPromises[name]) {
                if (!loop && !this.pendingPlays[name]) {
                    const epochAtRequest = this.playEpoch;
                    this.pendingPlays[name] = true;
                    this.loadingPromises[name].then((buf) => {
                        delete this.pendingPlays[name];
                        if (buf && this.playEpoch === epochAtRequest) {
                            this.play(name, volume, pitch, false, forceStop);
                        }
                    });
                }
                return null;
            }
            if (this.soundUrls[name]) {
                this.load(name, this.soundUrls[name]);
            }
            console.warn(`Sonido no encontrado: ${name}`);
            return null;
        }

        // Detener instancia previa ANTES de contar voces activas para no fugar voiceCounts
        if (forceStop) {
            this.stop(name);
        }

        const now = Date.now();
        
        // 1. Aplicar Throttling (Cooldown)
        if (!forceStop && !loop && this.cooldowns[name]) {
            const lastPlayed = this.lastPlayedTimes[name] || 0;
            if (now - lastPlayed < this.cooldowns[name]) {
                return null;
            }
        }

        // 2. Aplicar Voice Limiting (Límite de voces)
        const currentVoices = this.voiceCounts[name] || 0;
        const maxAllowed = this.maxVoices[name] || this.defaultMaxVoices;
        if (!forceStop && currentVoices >= maxAllowed) {
            return null; // Demasiadas instancias sonando
        }

        // 3. Aplicar Priorización
        const totalActive = Object.values(this.voiceCounts).reduce((a, b) => a + b, 0);
        const incomingPriority = this.priorities[name] || 0;
        
        if (!forceStop && totalActive >= this.maxGlobalVoices) {
            // Si estamos al límite, solo dejamos pasar sonidos de alta prioridad (2)
            if (incomingPriority < 2) return null;
        }

        this.lastPlayedTimes[name] = now;
        this.voiceCounts[name] = currentVoices + 1;

        const source = this.context.createBufferSource();
        source.buffer = this.buffers[name];
        source.playbackRate.value = pitch;
        source.loop = loop;

        const gainNode = this.getGainNode();
        gainNode.gain.value = volume;

        source.connect(gainNode);
        gainNode.connect(this.masterGain);

        let cleanedUp = false;
        const instance = {
            name,
            source,
            gainNode,
            cleanup: () => {
                if (cleanedUp) return;
                cleanedUp = true;
                this.voiceCounts[name] = Math.max(0, (this.voiceCounts[name] || 1) - 1);
                if (this.activeSounds[name] && this.activeSounds[name].source === source) {
                    delete this.activeSounds[name];
                }
                this.activeInstances.delete(instance);
                this.releaseGainNode(gainNode);
            }
        };

        this.activeInstances.add(instance);
        this.activeSounds[name] = instance;
        source.onended = instance.cleanup;

        try {
            source.start();
        } catch (e) {
            instance.cleanup();
            console.error(`Error iniciando sonido ${name}:`, e);
            return null;
        }
        
        return { source, gainNode };
    },

    stop(name) {
        for (const instance of Array.from(this.activeInstances)) {
            if (instance.name !== name) continue;
            try {
                instance.source.stop();
            } catch (_) {}
            try {
                instance.source.disconnect();
            } catch (_) {}
            instance.cleanup();
        }
        const active = this.activeSounds[name];
        if (active) {
            try {
                active.source.stop();
            } catch (_) {}
            try {
                active.source.disconnect();
            } catch (_) {}
            active.cleanup();
        }
        delete this.activeSounds[name];
        this.voiceCounts[name] = 0;
        delete this.pendingPlays[name];
    },

    stopSource(source) {
        if (!source) return;
        for (const instance of Array.from(this.activeInstances)) {
            if (instance.source === source) {
                try {
                    instance.source.stop();
                } catch (_) {}
                try {
                    instance.source.disconnect();
                } catch (_) {}
                instance.cleanup();
                return;
            }
        }
        try {
            source.stop();
        } catch (_) {}
    },

    stopAll(options = {}) {
        const except = Array.isArray(options.except) ? new Set(options.except) : new Set();
        this.playEpoch += 1;
        this.pendingPlays = {};

        for (const instance of Array.from(this.activeInstances)) {
            if (except.has(instance.name)) continue;
            try {
                instance.source.stop();
            } catch (_) {}
            try {
                instance.source.disconnect();
            } catch (_) {}
            instance.cleanup();
        }

        Object.keys(this.activeSounds).forEach((key) => {
            if (!except.has(key)) {
                delete this.activeSounds[key];
            }
        });

        // Asegurar contadores limpios para evitar fugas tras muerte o reinicio
        Object.keys(this.voiceCounts).forEach((key) => {
            if (!except.has(key)) {
                this.voiceCounts[key] = 0;
            }
        });
        if (except.size === 0) {
            this.lastPlayedTimes = {};
        }
    }
};

// Exponer globalmente
window.SOUND_SYSTEM = SOUND_SYSTEM;
