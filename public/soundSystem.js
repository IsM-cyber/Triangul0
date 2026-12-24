// ========== SISTEMA DE SONIDO (Web Audio API) ==========
const SOUND_SYSTEM = {
    context: null,
    buffers: {},
    soundUrls: {},
    loadingPromises: {},
    urlLoadPromises: {},
    decodedByUrl: {},
    loadQueue: [],
    activeLoadCount: 0,
    maxConcurrentLoads: 4,
    maxLoadRetries: 2,
    retryBackoffMs: [250, 600],
    retryCooldownMs: 5000,
    failedRetryAfter: {},
    lastMissingWarnAt: {},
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
            if (gainNode.gain && typeof gainNode.gain.cancelScheduledValues === 'function' && this.context && Number.isFinite(this.context.currentTime)) {
                gainNode.gain.cancelScheduledValues(this.context.currentTime);
            }
            gainNode.disconnect();
            if (this.gainNodePool.length < 48 && !this.gainNodePool.includes(gainNode)) {
                this.gainNodePool.push(gainNode);
            }
        } catch (e) {
            console.error("Error liberando GainNode al pool:", e);
        }
    },

    resolveSoundUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return '';
        const trimmed = rawUrl.trim();
        if (!trimmed) return '';
        if (/^(?:https?:)?\/\//i.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
            return encodeURI(trimmed);
        }
        const pathname = (typeof window !== 'undefined' && window.location && typeof window.location.pathname === 'string')
            ? window.location.pathname
            : '';
        const isNestedPath = Boolean(pathname && pathname !== '/' && pathname !== '/index.html');
        if (isNestedPath) {
            return encodeURI('/' + trimmed.replace(/^\.?\//, ''));
        }
        return encodeURI(trimmed);
    },

    isRetryableLoadError(err) {
        if (!err) return false;
        if (err.retryable === true) return true;
        return err.name === 'TypeError' || /failed to fetch|networkerror|load failed/i.test(String(err.message || ''));
    },

    waitLoadBackoff(delayMs) {
        if (!delayMs || delayMs <= 0 || typeof setTimeout !== 'function') {
            return Promise.resolve();
        }
        return new Promise((resolve) => setTimeout(resolve, delayMs));
    },

    enqueueLoadTask(fn, priority = 0) {
        return new Promise((resolve, reject) => {
            const task = { fn, priority, resolve, reject };
            let inserted = false;
            for (let i = 0; i < this.loadQueue.length; i++) {
                if (priority > this.loadQueue[i].priority) {
                    this.loadQueue.splice(i, 0, task);
                    inserted = true;
                    break;
                }
            }
            if (!inserted) {
                this.loadQueue.push(task);
            }
            this.drainLoadQueue();
        });
    },

    drainLoadQueue() {
        const limit = Math.max(1, this.maxConcurrentLoads || 4);
        while (this.activeLoadCount < limit && this.loadQueue.length > 0) {
            const task = this.loadQueue.shift();
            this.activeLoadCount += 1;
            Promise.resolve()
                .then(task.fn)
                .then(task.resolve, task.reject)
                .finally(() => {
                    this.activeLoadCount = Math.max(0, this.activeLoadCount - 1);
                    this.drainLoadQueue();
                });
        }
    },

    async fetchAndDecodeUrl(encodedUrl, rawUrl) {
        if (this.decodedByUrl[encodedUrl]) {
            return this.decodedByUrl[encodedUrl];
        }
        if (this.urlLoadPromises[encodedUrl]) {
            return this.urlLoadPromises[encodedUrl];
        }

        const isRelative = Boolean(
            rawUrl &&
            !/^(?:https?:)?\/\//i.test(rawUrl) &&
            !rawUrl.startsWith('/') &&
            !rawUrl.startsWith('data:') &&
            !rawUrl.startsWith('blob:')
        );
        const rootFallbackUrl = isRelative ? encodeURI('/' + rawUrl.trim().replace(/^\.?\//, '')) : null;
        const maxRetries = Math.max(0, this.maxLoadRetries || 0);

        const promise = (async () => {
            try {
                let lastError = null;
                let activeUrl = encodedUrl;
                for (let attempt = 0; attempt <= maxRetries; attempt++) {
                    try {
                        const response = await fetch(activeUrl);
                        if (!response.ok) {
                            const httpErr = new Error(`HTTP ${response.status}`);
                            httpErr.status = response.status;
                            httpErr.retryable = response.status === 408 || response.status === 429 || response.status >= 500;
                            if (response.status === 404 && rootFallbackUrl && activeUrl !== rootFallbackUrl) {
                                activeUrl = rootFallbackUrl;
                                httpErr.retryable = true;
                            }
                            throw httpErr;
                        }
                        const arrayBuffer = await response.arrayBuffer();
                        const audioBuffer = await this.context.decodeAudioData(arrayBuffer);
                        this.decodedByUrl[encodedUrl] = audioBuffer;
                        if (activeUrl !== encodedUrl) {
                            this.decodedByUrl[activeUrl] = audioBuffer;
                        }
                        return audioBuffer;
                    } catch (err) {
                        lastError = err;
                        if (rootFallbackUrl && activeUrl !== rootFallbackUrl && this.isRetryableLoadError(err)) {
                            activeUrl = rootFallbackUrl;
                        }
                        if (attempt >= maxRetries || !this.isRetryableLoadError(err)) {
                            throw lastError;
                        }
                        const delays = Array.isArray(this.retryBackoffMs) ? this.retryBackoffMs : [250, 600];
                        const delay = delays[Math.min(attempt, delays.length - 1)] || 250;
                        await this.waitLoadBackoff(delay);
                    }
                }
                throw lastError;
            } finally {
                delete this.urlLoadPromises[encodedUrl];
            }
        })();

        this.urlLoadPromises[encodedUrl] = promise;
        return promise;
    },

    load(name, url, options = null) {
        if (url) {
            this.soundUrls[name] = url;
        }
        if (this.buffers[name]) {
            return Promise.resolve(this.buffers[name]);
        }
        if (this.loadingPromises[name]) {
            return this.loadingPromises[name];
        }
        if (options && options.fromPlay && (this.failedRetryAfter[name] || 0) > Date.now()) {
            return Promise.resolve(null);
        }
        const targetUrl = url || this.soundUrls[name];
        if (!targetUrl) return Promise.resolve(null);
        if (!this.context) {
            this.init();
        }
        if (!this.context) return Promise.resolve(null);

        const encodedUrl = this.resolveSoundUrl(targetUrl);
        if (this.decodedByUrl[encodedUrl]) {
            this.buffers[name] = this.decodedByUrl[encodedUrl];
            delete this.failedRetryAfter[name];
            delete this.lastMissingWarnAt[name];
            return Promise.resolve(this.buffers[name]);
        }

        const priority = typeof (this.priorities && this.priorities[name]) === 'number'
            ? this.priorities[name]
            : 0;

        const promise = this.enqueueLoadTask(async () => {
            try {
                const audioBuffer = await this.fetchAndDecodeUrl(encodedUrl, targetUrl);
                if (audioBuffer) {
                    this.buffers[name] = audioBuffer;
                    delete this.failedRetryAfter[name];
                    delete this.lastMissingWarnAt[name];
                }
                return audioBuffer || null;
            } catch (e) {
                this.failedRetryAfter[name] = Date.now() + (this.retryCooldownMs || 5000);
                console.warn(`No se pudo cargar sonido ${name} (${encodedUrl}):`, e);
                return null;
            } finally {
                delete this.loadingPromises[name];
            }
        }, priority);

        this.loadingPromises[name] = promise;
        return promise;
    },

    ensureLoaded(soundsMap) {
        if (!soundsMap || typeof soundsMap !== 'object') return [];
        const entries = Object.entries(soundsMap).sort(([nameA], [nameB]) => {
            const pA = this.priorities && typeof this.priorities[nameA] === 'number' ? this.priorities[nameA] : 0;
            const pB = this.priorities && typeof this.priorities[nameB] === 'number' ? this.priorities[nameB] : 0;
            return pB - pA;
        });
        const tasks = [];
        entries.forEach(([name, url]) => {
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
    lastForegroundEventTime: 0,
    duckHoldMs: 550,
    ambientDuckScale: 0.22,
    ambientSounds: {
        'ship_idle': true,
        'ship_move': true
    },

    // Prioridad: 2=High, 1=Medium, 0=Low
    priorities: {
        'shot_rifle': 2, 'shot_shotgun': 2, 'shot_machinegun': 2, 'shot_minigun': 2,
        'shot_sniper': 2, 'shot_bazooka': 2, 'shot_contact': 1,
        'player_damage': 2, 'spawn_start': 2, 'game_over': 2, 'energy_recharge': 2,
        'low_health_warn': 1, 'turbo_on': 1, 'organic_explosion': 1,
        'beast_pain': 1, 'tentacle_hit': 1, 'tentacle_explosion': 1,
        'brick_hit': 1, 'brick_destroy': 1, 'ammo_pickup': 1,
        'level_up': 1, 'cooldown': 1, 'empty_click': 1,
        'ship_idle': 0, 'ship_move': 0,
        'debris_step': 0, 'click_menu': 0
    },

    maxGlobalVoices: 14,

    hasForegroundActivity(now = Date.now()) {
        for (const instance of this.activeInstances) {
            if (!instance.isAmbient && (this.priorities[instance.name] || 0) >= 1) {
                return true;
            }
        }
        return (now - (this.lastForegroundEventTime || 0)) < this.duckHoldMs;
    },

    getAmbientDuckMultiplier(now = Date.now()) {
        return this.hasForegroundActivity(now) ? this.ambientDuckScale : 1.0;
    },

    updateAmbientDucking(now = Date.now()) {
        const ducked = this.hasForegroundActivity(now);
        const scale = ducked ? this.ambientDuckScale : 1.0;
        const timeConst = ducked ? 0.05 : 0.28;
        const ctxTime = this.context && Number.isFinite(this.context.currentTime) ? this.context.currentTime : null;

        for (const instance of this.activeInstances) {
            if (!instance.isAmbient || !instance.gainNode || !instance.gainNode.gain) continue;
            const target = instance.baseVolume * scale;
            if (ctxTime !== null && typeof instance.gainNode.gain.setTargetAtTime === 'function') {
                instance.gainNode.gain.setTargetAtTime(target, ctxTime, timeConst);
            } else {
                instance.gainNode.gain.value = target;
            }
        }
        return scale;
    },
    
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

    getDurationMs(name) {
        const buf = this.buffers && this.buffers[name];
        if (!buf || !Number.isFinite(buf.duration) || buf.duration <= 0) {
            return null;
        }
        return Math.round(buf.duration * 1000);
    },

    // Reproducir sonido: play(nombre, volumen=1, pitch=1, loop=false, forceStop=false, options={ offsetSec, onEnded })
    play(name, volume = 1, pitch = 1, loop = false, forceStop = false, options = null) {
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
            const nowMs = Date.now();
            if (this.soundUrls[name] && (this.failedRetryAfter[name] || 0) <= nowMs) {
                this.load(name, this.soundUrls[name], { fromPlay: true });
            }
            if ((this.lastMissingWarnAt[name] || 0) <= nowMs) {
                this.lastMissingWarnAt[name] = nowMs + (this.retryCooldownMs || 5000);
                console.warn(`Sonido no encontrado: ${name}`);
            }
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

        const isAmbient = Boolean(this.ambientSounds && this.ambientSounds[name]);
        if (!isAmbient && incomingPriority >= 1) {
            this.lastForegroundEventTime = now;
        }

        this.lastPlayedTimes[name] = now;
        this.voiceCounts[name] = currentVoices + 1;

        const source = this.context.createBufferSource();
        source.buffer = this.buffers[name];
        source.playbackRate.value = pitch;
        source.loop = loop;

        const gainNode = this.getGainNode();
        const initialScale = isAmbient ? this.getAmbientDuckMultiplier(now) : 1.0;
        gainNode.gain.value = volume * initialScale;

        source.connect(gainNode);
        gainNode.connect(this.masterGain);

        const offsetSec = (options && Number.isFinite(options.offsetSec) && options.offsetSec > 0 && source.buffer && Number.isFinite(source.buffer.duration))
            ? Math.min(Math.max(0, source.buffer.duration - 0.02), options.offsetSec)
            : 0;
        const onEnded = options && typeof options.onEnded === 'function' ? options.onEnded : null;

        let cleanedUp = false;
        const instance = {
            name,
            source,
            gainNode,
            baseVolume: volume,
            isAmbient,
            _stoppedManually: false,
            onEnded,
            cleanup: () => {
                if (cleanedUp) return;
                cleanedUp = true;
                this.voiceCounts[name] = Math.max(0, (this.voiceCounts[name] || 1) - 1);
                if (this.activeSounds[name] && this.activeSounds[name].source === source) {
                    delete this.activeSounds[name];
                }
                this.activeInstances.delete(instance);
                this.releaseGainNode(gainNode);
                this.updateAmbientDucking();
            }
        };

        this.activeInstances.add(instance);
        this.activeSounds[name] = instance;
        source.onended = () => {
            const shouldFireEnded = !instance._stoppedManually && typeof instance.onEnded === 'function';
            instance.cleanup();
            if (shouldFireEnded) {
                try {
                    instance.onEnded();
                } catch (e) {
                    console.error(`Error en onEnded de sonido ${name}:`, e);
                }
            }
        };

        try {
            if (offsetSec > 0) {
                source.start(0, offsetSec);
            } else {
                source.start();
            }
        } catch (e) {
            instance._stoppedManually = true;
            instance.cleanup();
            console.error(`Error iniciando sonido ${name}:`, e);
            return null;
        }

        if (!isAmbient && incomingPriority >= 1) {
            this.updateAmbientDucking(now);
        }

        const durationMs = source.buffer && Number.isFinite(source.buffer.duration)
            ? Math.round(source.buffer.duration * 1000)
            : null;
        return { source, gainNode, durationMs };
    },

    stop(name) {
        for (const instance of Array.from(this.activeInstances)) {
            if (instance.name !== name) continue;
            instance._stoppedManually = true;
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
            active._stoppedManually = true;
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
                instance._stoppedManually = true;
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
            instance._stoppedManually = true;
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
            this.lastForegroundEventTime = 0;
        }
        this.updateAmbientDucking();
    },

    _ensureSynthReady() {
        if (!this.context) return false;
        if (this.context.state === 'suspended') {
            this.ensureContextRunning();
        }
        return this.context.state === 'running' && Boolean(this.masterGain);
    },

    playWormRumble(durationSec = 1.2) {
        if (!this._ensureSynthReady()) return;
        const ctx = this.context;
        const now = ctx.currentTime;
        const dur = Math.max(0.4, Math.min(2.6, durationSec));
        try {
            const osc = ctx.createOscillator();
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            const gain = ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(42, now);
            osc.frequency.exponentialRampToValueAtTime(28, now + dur);

            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(115, now);
            filter.frequency.linearRampToValueAtTime(75, now + dur);

            lfo.type = 'sine';
            lfo.frequency.setValueAtTime(14, now);
            lfoGain.gain.setValueAtTime(9, now);
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.28, now + 0.18);
            gain.gain.linearRampToValueAtTime(0.22, now + dur * 0.72);
            gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            lfo.start(now);
            osc.stop(now + dur + 0.05);
            lfo.stop(now + dur + 0.05);
        } catch (_) {}
    },

    playWormSlam() {
        if (!this._ensureSynthReady()) return;
        const ctx = this.context;
        const now = ctx.currentTime;
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(98, now);
            osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
            gain.gain.setValueAtTime(0.46, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.62);

            const bufLen = Math.floor(ctx.sampleRate * 0.42);
            const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufLen; i++) {
                data[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
            }
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(320, now);
            filter.Q.setValueAtTime(0.8, now);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.32, now);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
            noise.connect(filter);
            filter.connect(nGain);
            nGain.connect(this.masterGain);
            noise.start(now);
            noise.stop(now + 0.44);
        } catch (_) {}
    },

    playWormSpit() {
        if (!this._ensureSynthReady()) return;
        const ctx = this.context;
        const now = ctx.currentTime;
        try {
            const bufLen = Math.floor(ctx.sampleRate * 0.24);
            const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < bufLen; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI);
            }
            const noise = ctx.createBufferSource();
            noise.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1400, now);
            filter.frequency.exponentialRampToValueAtTime(420, now + 0.22);
            filter.Q.setValueAtTime(2.4, now);
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.24, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.masterGain);
            noise.start(now);
            noise.stop(now + 0.26);
        } catch (_) {}
    },

    playMiniWormBite() {
        if (!this._ensureSynthReady()) return;
        const ctx = this.context;
        const now = ctx.currentTime;
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(340, now);
            osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
            gain.gain.setValueAtTime(0.16, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
            osc.connect(gain);
            gain.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.11);
        } catch (_) {}
    }
};

// Exponer globalmente
window.SOUND_SYSTEM = SOUND_SYSTEM;
