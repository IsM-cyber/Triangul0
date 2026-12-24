// ========== SISTEMA DE ARMAS (GitHub completo + Touch) ==========
    const WEAPON_SYSTEM = {
        // ============================================
        // ARMA 0: CONTACT (rayo eléctrico con cono)
        // ============================================
        CONTACT: {
            id: 0,
            name: "CONTACT",
            type: "contact",
            damagePerShot: 2,          // ← daño 2
            range: 25,                 // ← alcance 25px
            coneAngle: 45 * (Math.PI / 180),  // ← cono de 45° total
            cooldownDuration: 200
        },
    
        RIFLE: {
            id: 1,
            name: "RIFLE",
            type: "rifle",
            damagePerShot: 1,
            projectileCount: 1,
            speed: 24,
            maxDistance: 333,
            spreadAngle: 0,
            projectileClass: "bullet",
            projectileSize: 2,
            projectileColor: "#222222",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 0,
            cooldownShots: 15,
            cooldownDuration: 2000
        },
    
        SHOTGUN: {
            id: 2,
            name: "ESCOPETA",
            type: "shotgun",
            damagePerShot: 1,
            projectileCount: 8,
            speed: 18,
            maxDistance: 166,
            spreadAngle: 35 * (Math.PI / 180),
            projectileClass: "pellet",
            projectileSize: 3,
            projectileColor: "#ffcc00",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 0,
            cooldownShots: 4,
            cooldownDuration: 6000
        },
    
        MACHINEGUN: {
            id: 3,
            name: "AMETRALLADORA",
            type: "machinegun",
            damagePerShot: 1,
            projectileCount: 1,
            speed: 22,
            maxDistance: 300,
            spreadAngle: 2 * (Math.PI / 180),
            projectileClass: "machinegun-bullet",
            projectileSize: 2,
            projectileWidth: 2,
            projectileHeight: 4,
            projectileColor: "#ff3333",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 200,
            cooldownShots: 30,
            cooldownDuration: 3000
        },
    
        SNIPER: {
            id: 4,
            name: "SNIPER",
            type: "sniper",
            damagePerShot: 28,
            penetrationLoss: 7,
            projectileCount: 1,
            speed: 50,
            maxDistance: 2400,
            spreadAngle: 0,
            projectileClass: "sniper-bullet",
            projectileSize: 1,
            projectileLength: 12,
            projectileColor: "#00ff00",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 0,
            cooldownShots: 1,
            cooldownDuration: 12000
        },
    
        BAZOOKA: {
            id: 5,
            name: "BAZOOKA",
            type: "bazooka",
            damagePerShot: 37,
            areaDamage: 11,
            explosionRadius: 60,
            projectileCount: 1,
            speed: 16,
            maxDistance: 260,
            spreadAngle: 0,
            projectileClass: "bazooka-rocket",
            projectileSize: 8,
            projectileWidth: 8,
            projectileHeight: 4,
            projectileColor: "#ff00ff",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 0,
            cooldownShots: 1,
            cooldownDuration: 6000
        },
    
        MINIGUN: {
            id: 6,
            name: "MINIGUN",
            type: "minigun",
            damagePerShot: 8,
            projectileCount: 1,
            speed: 30,
            maxDistance: 600,
            baseSpreadAngle: 5 * (Math.PI / 180),
            maxSpreadAngle: 23 * (Math.PI / 180),
            projectileClass: "minigun-bullet",
            projectileSize: 3,
            projectileWidth: 3,
            projectileHeight: 6,
            projectileColor: "#ff00ff",
            cooldownFactor: 1,
            usesPerShot: 1,
            fireRate: 22,
            cooldownShots: 500,
            cooldownDuration: 33000,
            heatPerShot: 2,
            maxHeat: 1000,
            heatDecayRate: 5,
            spinUpTime: 300
        },
    
        currentWeapon: null,
        rifleShots: 0,
        shotgunShots: 0,
        machinegunShots: 0,
        minigunShots: 0,
        sniperShots: 0,
        bazookaShots: 0,
        isMouseDown: false,
        machinegunInterval: null,
        minigunInterval: null,
        minigunSpinTimer: null,
        minigunCoolInterval: null,
        minigunSpinning: false,
        minigunHeat: 0,
        lastMachinegunShot: 0,
        lastMinigunShot: 0,
        lastContactShot: 0,
    
        init() {
            this.stopMachinegun();
            this.stopMinigun();
            this.isMouseDown = false;
            this.currentWeapon = this.CONTACT;
            this.minigunHeat = 0;
            this.updateWeaponDisplay();
            this.updateAmmoDisplay();
        },

        addAmmo(weaponType, amount) {
            if (!window.gameState || !window.gameState.ammoCount) return;
            if (window.gameState.ammoCount[weaponType] === undefined) return;
            window.gameState.ammoCount[weaponType] += amount;
            this.updateAmmoDisplay();
        },

        switchWeapon(weaponId) {
            // Limpiar siempre cualquier estado o temporizador pendiente de armas automáticas
            this.stopMachinegun();
            this.stopMinigun();
    
            // IDs: 0=CONTACT, 1=RIFLE, 2=SHOTGUN, 3=MACHINEGUN, 4=SNIPER, 5=BAZOOKA, 6=MINIGUN
            if (weaponId === 0) this.currentWeapon = this.CONTACT;
            else if (weaponId === 1) this.currentWeapon = this.RIFLE;
            else if (weaponId === 2) this.currentWeapon = this.SHOTGUN;
            else if (weaponId === 3) this.currentWeapon = this.MACHINEGUN;
            else if (weaponId === 4) this.currentWeapon = this.SNIPER;
            else if (weaponId === 5) this.currentWeapon = this.BAZOOKA;
            else if (weaponId === 6) this.currentWeapon = this.MINIGUN;
            
            // SONIDO: Cambio de arma
            if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('click_menu', 0.4, 1.0);
    
            this.updateWeaponDisplay();
            this.updateAmmoDisplay();
        },
    
        updateWeaponDisplay() {
            const weaponIcon = document.getElementById('weapon-icon');
            const weaponName = document.getElementById('weapon-name');
            if (weaponIcon && weaponName) {
                weaponIcon.className = 'weapon-icon';
                weaponIcon.classList.add(this.currentWeapon.type);
                weaponName.textContent = this.currentWeapon.name;
    
                let color = '#0cc0df';
                if (this.currentWeapon.type === 'shotgun') color = '#ff9900';
                if (this.currentWeapon.type === 'machinegun') color = '#ff3333';
                if (this.currentWeapon.type === 'sniper') color = '#00ff00';
                if (this.currentWeapon.type === 'bazooka') color = '#ff00ff';
                if (this.currentWeapon.type === 'minigun') color = '#00ffff';
                if (this.currentWeapon.type === 'contact') color = '#00ffcc';
    
                weaponIcon.style.borderColor = color;
                weaponName.style.color = color;
                weaponIcon.style.transform = 'scale(1.2)';
                setTimeout(() => weaponIcon.style.transform = 'scale(1)', 200);
            }
    
            // Update touch weapon button
            if (this.weaponButton && window.TouchControls) {
                const tc = window.TouchControls;
                const names = ['CT', 'R', 'S', 'M', 'SN', 'BZ', 'MG'];
                const colors = ['#00ffcc', '#222', '#ffaa00', '#ff4444', '#00ffff', '#ff00ff', '#ff8800'];
                if (tc.weaponButton) {
                    tc.weaponButton.textContent = names[this.currentWeapon.id];
                    tc.weaponButton.style.background = colors[this.currentWeapon.id];
                }
            }
        },
    
        updateAmmoDisplay() {
            const ammoContainer = document.getElementById('ammo-container');
            const ammoIndicator = document.getElementById('ammo-indicator');
            const ammoBar = document.getElementById('ammo-bar');
            if (!ammoContainer || !ammoIndicator || !ammoBar) return;
    
            const weapon = this.currentWeapon;
            const hasAmmo = ['shotgun', 'machinegun', 'sniper', 'bazooka', 'minigun'].includes(weapon.type);
    
            if (hasAmmo) {
                ammoContainer.style.display = 'flex';
                const currentAmmo = window.gameState?.ammoCount?.[weapon.type] ?? 0;
                const ammoPercent = (currentAmmo / weapon.cooldownShots) * 100;
                ammoIndicator.innerHTML = `<span id="current-ammo">${currentAmmo}</span>/<span id="max-ammo">${weapon.cooldownShots}</span>`;
                ammoBar.style.width = `${ammoPercent}%`;
    
                let color;
                if (weapon.type === 'shotgun') color = ['#ff9900', '#ffcc00'];
                else if (weapon.type === 'machinegun') color = ['#ff3333', '#ff6666'];
                else if (weapon.type === 'sniper') color = ['#00ff00', '#66ff66'];
                else if (weapon.type === 'bazooka') color = ['#ff00ff', '#ff66ff'];
                else if (weapon.type === 'minigun') color = ['#ff00ff', '#cc00cc'];
    
                if (ammoPercent > 50) ammoBar.style.background = `linear-gradient(to right, ${color[0]}, ${color[1]})`;
                else if (ammoPercent > 20) ammoBar.style.background = `linear-gradient(to right, ${color[1]}, ${color[0]})`;
                else {
                    ammoBar.style.background = `linear-gradient(to right, ${color[0]}, ${color[1]})`;
                    if (ammoPercent < 10 && Date.now() % 500 < 250) ammoBar.style.opacity = '0.5';
                    else ammoBar.style.opacity = '1';
                }
            } else {
                ammoContainer.style.display = 'none';
            }
        },
    
        startMachinegun() {
            if (!this.currentWeapon || this.currentWeapon.type !== 'machinegun') return;
            if (!window.gameState || !gameState.gameStarted || !gameState.gameActive || gameState.isPaused || gameState.mergingEnemies || !gameState.canShoot) return;
            if (this.machinegunInterval) return;
            
            // Verificar munición antes de arrancar
            const ammo = window.gameState?.ammoCount?.machinegun ?? 0;
            if (ammo <= 0) {
                // SONIDO: Arma vacía
                if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('empty_click', 0.5, 1.0);
                return;
            }

            // SONIDO: Iniciar bucle de ametralladora
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('shot_machinegun', 0.5, 1.0, true, true);
            }
            
            // Disparo inicial garantizado
            this.shootMachinegun();
            this.lastMachinegunShot = Date.now();
            
            this.machinegunInterval = setInterval(() => {
                // Verificar que siga equipada la ametralladora y el juego activo
                if (
                    !this.isMouseDown ||
                    !this.currentWeapon ||
                    this.currentWeapon.type !== 'machinegun' ||
                    !window.gameState ||
                    !gameState.gameStarted ||
                    !gameState.gameActive ||
                    gameState.isPaused ||
                    gameState.mergingEnemies ||
                    !gameState.canShoot
                ) {
                    this.stopMachinegun();
                    return;
                }
                this.shootMachinegun();
            }, this.MACHINEGUN.fireRate);
        },
    
        stopMachinegun() {
            if (this.machinegunInterval) {
                clearInterval(this.machinegunInterval);
                this.machinegunInterval = null;
            }
            // Detener el sonido de la ametralladora inmediatamente
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.stop('shot_machinegun');
            }
        },
    
        shootMachinegun() {
                if (
                    !this.currentWeapon ||
                    this.currentWeapon.type !== 'machinegun' ||
                    !window.gameState ||
                    !gameState.gameStarted ||
                    !gameState.gameActive ||
                    gameState.isPaused ||
                    gameState.mergingEnemies ||
                    !gameState.canShoot
                ) {
                    this.stopMachinegun();
                    return;
                }
                const now = Date.now();
                if (now - this.lastMachinegunShot < this.MACHINEGUN.fireRate) return;
                
                const projectiles = this.shoot(
                    gameState.playerX, gameState.playerY,
                    gameState.mouseX + gameState.cameraX,
                    gameState.mouseY + gameState.cameraY
                );
                
                // Si no hay munición, detenemos la ametralladora
                if (!projectiles || projectiles.length === 0) {
                    this.stopMachinegun();
                    return;
                }
                
                this.lastMachinegunShot = now;
                gameState.projectiles.push(...projectiles);
                
                // El sonido se maneja en bucle en startMachinegun/stopMachinegun
                
                const weapon = this.currentWeapon;
                if (window.COOLDOWN_SYSTEM) COOLDOWN_SYSTEM.incrementShots(weapon.type);
            },
    
        startMinigun() {
            if (!this.currentWeapon || this.currentWeapon.type !== 'minigun') return;
            if (!window.gameState || !gameState.gameStarted || !gameState.gameActive || gameState.isPaused || gameState.mergingEnemies || !gameState.canShoot) return;
            // Evitar múltiples ciclos de preparación si ya está girando o disparando
            if (this.minigunInterval || this.minigunSpinning || this.minigunSpinTimer) return;
            
            // Verificar munición antes de arrancar
            const ammo = window.gameState?.ammoCount?.minigun ?? 0;
            if (ammo <= 0) {
                // SONIDO: Arma vacía
                if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('empty_click', 0.5, 1.0);
                return;
            }

            if (this.minigunCoolInterval) {
                clearInterval(this.minigunCoolInterval);
                this.minigunCoolInterval = null;
            }

            this.minigunSpinning = true;
            this.minigunHeat = 0;
            
            // SONIDO: Iniciar bucle de minigun
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('shot_minigun', 0.5, 1.0, true, true);
            }
            
            this.minigunSpinTimer = setTimeout(() => {
                this.minigunSpinTimer = null;
                if (
                    !this.minigunSpinning ||
                    !this.isMouseDown ||
                    !this.currentWeapon ||
                    this.currentWeapon.type !== 'minigun' ||
                    !window.gameState ||
                    !gameState.gameStarted ||
                    !gameState.gameActive ||
                    gameState.isPaused ||
                    gameState.mergingEnemies ||
                    !gameState.canShoot
                ) {
                    this.stopMinigun();
                    return;
                }
                if (this.minigunInterval) {
                    clearInterval(this.minigunInterval);
                    this.minigunInterval = null;
                }
                this.minigunInterval = setInterval(() => {
                    if (
                        !this.minigunSpinning ||
                        !this.isMouseDown ||
                        !this.currentWeapon ||
                        this.currentWeapon.type !== 'minigun' ||
                        !window.gameState ||
                        !gameState.gameStarted ||
                        !gameState.gameActive ||
                        gameState.isPaused ||
                        gameState.mergingEnemies ||
                        !gameState.canShoot ||
                        this.minigunHeat >= this.MINIGUN.maxHeat
                    ) {
                        this.stopMinigun();
                        return;
                    }
                    this.minigunHeat += this.MINIGUN.heatPerShot;
                    this.shootMinigun();
                    this.updateAmmoDisplay();
                }, this.MINIGUN.fireRate);
            }, this.MINIGUN.spinUpTime);
        },
    
        stopMinigun() {
            this.minigunSpinning = false;
            if (this.minigunSpinTimer) {
                clearTimeout(this.minigunSpinTimer);
                this.minigunSpinTimer = null;
            }
            if (this.minigunInterval) {
                clearInterval(this.minigunInterval);
                this.minigunInterval = null;
            }
            // Detener el sonido de la minigun inmediatamente
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.stop('shot_minigun');
            }
            if (this.minigunCoolInterval) {
                clearInterval(this.minigunCoolInterval);
                this.minigunCoolInterval = null;
            }
            if (this.minigunHeat > 0) {
                this.minigunCoolInterval = setInterval(() => {
                    this.minigunHeat = Math.max(0, this.minigunHeat - this.MINIGUN.heatDecayRate);
                    if (this.minigunHeat <= 0) {
                        clearInterval(this.minigunCoolInterval);
                        this.minigunCoolInterval = null;
                    }
                }, 100);
            }
        },
    
        shootMinigun() {
                if (
                    !this.minigunSpinning ||
                    !this.isMouseDown ||
                    !this.currentWeapon ||
                    this.currentWeapon.type !== 'minigun' ||
                    !window.gameState ||
                    !gameState.gameStarted ||
                    !gameState.gameActive ||
                    gameState.isPaused ||
                    gameState.mergingEnemies ||
                    !gameState.canShoot
                ) {
                    this.stopMinigun();
                    return;
                }
                const now = Date.now();
                if (now - this.lastMinigunShot < this.MINIGUN.fireRate) return;
                const currentMinigunAmmo = window.gameState?.ammoCount?.minigun ?? 0;
                if (currentMinigunAmmo <= 0) {
                    // SONIDO: Arma vacía
                    if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('empty_click', 0.5, 1.0);
                    this.stopMinigun();
                    return;
                }
                this.lastMinigunShot = now;
                const spread = this.minigunHeat / this.MINIGUN.maxHeat;
                const currentSpread = this.MINIGUN.baseSpreadAngle + spread * (this.MINIGUN.maxSpreadAngle - this.MINIGUN.baseSpreadAngle);
                const baseAngle = Math.atan2(gameState.mouseY + gameState.cameraY - gameState.playerY, gameState.mouseX + gameState.cameraX - gameState.playerX);
                const finalAngle = baseAngle + (Math.random() - 0.5) * currentSpread;
                const projectile = this.createProjectile(gameState.playerX, gameState.playerY, finalAngle, this.MINIGUN, 0);
                gameState.projectiles.push(projectile);
                window.gameState.ammoCount.minigun--;
                
                // El sonido se maneja en bucle en startMinigun/stopMinigun
                
                if (window.COOLDOWN_SYSTEM) COOLDOWN_SYSTEM.incrementShots('minigun');
                this.updateAmmoDisplay();
                this.createMinigunMuzzleEffect(gameState.playerX, gameState.playerY, baseAngle, spread);
                if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendMuzzleFx === 'function') {
                    window.MULTIPLAYER_CLIENT.sendMuzzleFx({
                        weaponType: 'minigun',
                        x: gameState.playerX,
                        y: gameState.playerY,
                        angle: finalAngle,
                        speed: this.MINIGUN.speed,
                        maxDistance: this.MINIGUN.maxDistance,
                        color: this.MINIGUN.projectileColor,
                    });
                }
            },
    
        shoot(fromX, fromY, targetX, targetY) {
            const weapon = this.currentWeapon;
            const projectiles = [];

            const ammoWeapons = ['rifle', 'shotgun', 'machinegun', 'sniper', 'bazooka', 'minigun'];
            if (ammoWeapons.includes(weapon.type)) {
                const currentAmmo = window.gameState?.ammoCount?.[weapon.type] ?? 0;
                if (currentAmmo <= 0) {
                    // SONIDO: Arma vacía
                    if (window.SOUND_SYSTEM) SOUND_SYSTEM.play('empty_click', 0.5, 1.0);
                    return [];
                }
            }

            if (weapon.type === "rifle") this.rifleShots++;
            else if (weapon.type === "shotgun") this.shotgunShots++;
            else if (weapon.type === "machinegun") this.machinegunShots++;
            else if (weapon.type === "sniper") this.sniperShots++;
            else if (weapon.type === "bazooka") this.bazookaShots++;
            else if (weapon.type === "minigun") this.minigunShots++;
            else if (weapon.type === "contact") {
                this.executeContactStrike();
                return [];
            }
    
            if (weapon.type === "rifle" || weapon.type === "machinegun" || weapon.type === "sniper" || weapon.type === "bazooka" || weapon.type === "minigun") {
                const angle = Math.atan2(targetY - fromY, targetX - fromX);
                let finalAngle = angle;
                if (weapon.type === "machinegun" && weapon.spreadAngle > 0) {
                    const spread = (Math.random() - 0.5) * weapon.spreadAngle;
                    finalAngle = angle + spread;
                }
                const projectile = this.createProjectile(fromX, fromY, finalAngle, weapon, 0);
                projectiles.push(projectile);
                if (weapon.type === "rifle") {
                    this.createRifleMuzzleEffect(fromX, fromY, angle);
                } else if (weapon.type === "machinegun") {
                    this.createMachinegunMuzzleFlash(fromX, fromY, angle);
                } else if (weapon.type === "sniper") {
                    this.createSniperMuzzleEffect(fromX, fromY, angle);
                } else if (weapon.type === "bazooka") {
                    this.createBazookaMuzzleEffect(fromX, fromY, angle);
                } else if (weapon.type === "minigun") {
                    this.createMinigunMuzzleEffect(fromX, fromY, angle, (this.minigunHeat || 0) / (this.MINIGUN.maxHeat || 1000));
                }
            } else if (weapon.type === "shotgun") {
                const baseAngle = Math.atan2(targetY - fromY, targetX - fromX);
                const angleStep = weapon.spreadAngle / (weapon.projectileCount - 1);
                const startAngle = baseAngle - (weapon.spreadAngle / 2);
                for (let i = 0; i < weapon.projectileCount; i++) {
                    const angle = startAngle + (angleStep * i);
                    const randomOffset = (Math.random() - 0.5) * (weapon.spreadAngle / 8);
                    const finalAngle = angle + randomOffset;
                    const projectile = this.createProjectile(fromX, fromY, finalAngle, weapon, i);
                    projectiles.push(projectile);
                }
                this.createShotgunRecoilEffect(fromX, fromY, baseAngle);
            }
            if (ammoWeapons.includes(weapon.type)) {
                window.gameState.ammoCount[weapon.type]--;
            }
            this.updateAmmoDisplay();

            // SONIDO: Disparo
            if (window.SOUND_SYSTEM && weapon.type !== 'contact' && weapon.type !== 'machinegun' && weapon.type !== 'minigun') {
                const pitch = 0.9 + Math.random() * 0.2;
                SOUND_SYSTEM.play('shot_' + weapon.type, 0.5, pitch);
            }

            if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendMuzzleFx === 'function' && projectiles.length > 0) {
                const fxPayload = {
                    weaponType: weapon.type,
                    x: fromX,
                    y: fromY,
                    angle: projectiles[0].originalAngle,
                    speed: weapon.speed,
                    maxDistance: weapon.maxDistance,
                    color: weapon.projectileColor,
                };
                if (weapon.type === 'shotgun') {
                    fxPayload.pellets = projectiles.map((p) => p.originalAngle);
                }
                window.MULTIPLAYER_CLIENT.sendMuzzleFx(fxPayload);
            }

            return projectiles;
        },
    
        createProjectile(x, y, angle, weapon, index) {
            const useCanvas = (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER);
            let projectile = null;
            const sizeVariation = weapon.type === "shotgun" ? (0.8 + Math.random() * 0.4) : 1;

            if (!useCanvas) {
                projectile = document.createElement('div');
                projectile.className = weapon.projectileClass;

                if (weapon.type === "machinegun") {
                    projectile.style.cssText = `
                        width:${weapon.projectileWidth}px;
                        height:${weapon.projectileHeight}px;
                        background-color:${weapon.projectileColor};
                        left:${x}px;
                        top:${y}px;
                        position:absolute;
                        border-radius:1px;
                        z-index:5;
                        pointer-events:none;
                        transform:translate(-50%, -50%) rotate(${angle}rad);
                        box-shadow:0 0 4px rgba(255,51,51,0.8);
                    `;
                } else if (weapon.type === "sniper") {
                    projectile.style.cssText = `
                        width:${weapon.projectileSize}px;
                        height:${weapon.projectileLength}px;
                        background-color:${weapon.projectileColor};
                        left:${x}px;
                        top:${y}px;
                        position:absolute;
                        border-radius:0;
                        z-index:6;
                        pointer-events:none;
                        transform:translate(-50%, -50%) rotate(${angle}rad);
                        box-shadow:0 0 6px #00ff00, 0 0 12px #00ff00;
                        animation: sniperTrail 0.5s linear forwards;
                    `;
                } else if (weapon.type === "bazooka") {
                    projectile.style.cssText = `
                        width:${weapon.projectileWidth}px;
                        height:${weapon.projectileHeight}px;
                        background-color:${weapon.projectileColor};
                        left:${x}px;
                        top:${y}px;
                        position:absolute;
                        border-radius:2px;
                        z-index:6;
                        pointer-events:none;
                        transform:translate(-50%, -50%) rotate(${angle}rad);
                        box-shadow:0 0 8px #ff00ff, 0 0 16px #ff00ff;
                        animation: rocketTrail 0.3s linear forwards;
                    `;
                } else if (weapon.type === "minigun") {
                    projectile.style.cssText = `
                        width:${weapon.projectileWidth}px;
                        height:${weapon.projectileHeight}px;
                        background-color:${weapon.projectileColor};
                        left:${x}px;
                        top:${y}px;
                        position:absolute;
                        border-radius:1px;
                        z-index:5;
                        pointer-events:none;
                        transform:translate(-50%, -50%) rotate(${angle}rad);
                        box-shadow:0 0 6px rgba(255,0,255,0.9);
                    `;
                } else {
                    projectile.style.cssText = `
                        width:${weapon.projectileSize}px;
                        height:${weapon.projectileSize}px;
                        background-color:${weapon.projectileColor};
                        left:${x}px;
                        top:${y}px;
                        position:absolute;
                        border-radius:50%;
                        z-index:5;
                        pointer-events:none;
                        transform:translate(-50%, -50%);
                    `;
                    if (weapon.type === "shotgun") {
                        projectile.style.boxShadow = '0 0 4px rgba(255,204,0,0.8)';
                        projectile.style.width = `${weapon.projectileSize * sizeVariation}px`;
                        projectile.style.height = `${weapon.projectileSize * sizeVariation}px`;
                    }
                }

                const worldEl = document.getElementById('world-container');
                if (worldEl) worldEl.appendChild(projectile);
            }

            return {
                element: projectile,
                x: x,
                y: y,
                speedX: Math.cos(angle) * weapon.speed,
                speedY: Math.sin(angle) * weapon.speed,
                distanceTraveled: 0,
                maxDistance: weapon.maxDistance,
                weaponType: weapon.type,
                damage: weapon.damagePerShot,
                originalAngle: angle,
                sizeVariation: weapon.type === "shotgun" ? (sizeVariation - 0.8) / 0.4 : 0.5,
                tintVariant: weapon.type === 'minigun' ? (((this._minigunTintSeq = (this._minigunTintSeq || 0) + 1)) % 2) : 0,
                areaDamage: weapon.areaDamage || 0,
                explosionRadius: weapon.explosionRadius || 0,
                penetrating: weapon.type === 'sniper',
                penetrationLoss: weapon.penetrationLoss || 0,
                hitEnemies: weapon.type === 'sniper' ? new Set() : null
            };
        },
    
        getMuzzleOrigin(x, y, angle, forwardOffset = 8) {
            const ox = typeof gameState !== 'undefined' && gameState && Number.isFinite(gameState.playerVisualOffsetX)
                ? gameState.playerVisualOffsetX
                : 0;
            const oy = typeof gameState !== 'undefined' && gameState && Number.isFinite(gameState.playerVisualOffsetY)
                ? gameState.playerVisualOffsetY
                : 0;
            return {
                x: x + ox + Math.cos(angle) * forwardOffset,
                y: y + oy + Math.sin(angle) * forwardOffset,
            };
        },

        getMuzzleRotation(angle) {
            if (typeof gameState !== 'undefined' && gameState) {
                if (!gameState.turboActive) {
                    const aimRot = angle * (180 / Math.PI) + 90;
                    gameState.playerRotation = aimRot;
                    return aimRot;
                }
                if (Number.isFinite(gameState.playerRotation)) {
                    return gameState.playerRotation;
                }
            }
            return angle * (180 / Math.PI) + 90;
        },

        createRifleMuzzleEffect(x, y, angle) {
            const muzzleOffset = 8;
            const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                const rot = this.getMuzzleRotation(angle);
                CANVAS_RENDER.spawnParticle({
                    x: muzzle.x,
                    y: muzzle.y,
                    life: 0.065,
                    shape: 'muzzle-flash',
                    angle,
                    length: 14,
                    width: 6,
                    spikes: 3,
                    spread: 0.42,
                    color: '#ffdd66',
                    coreColor: '#ffffff',
                    alphaDecay: 0.95,
                    followPlayer: true,
                    muzzleOffset,
                    spawnPlayerX: x,
                    spawnPlayerY: y,
                    spawnPlayerRot: rot
                });
                for (let i = 0; i < 2; i++) {
                    const sparkAng = angle + (Math.random() - 0.5) * 0.5;
                    const sparkSpd = 90 + Math.random() * 45;
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        vx: Math.cos(sparkAng) * sparkSpd,
                        vy: Math.sin(sparkAng) * sparkSpd,
                        life: 0.09,
                        size: 1.8,
                        color: '#fff2aa',
                        shape: 'shard',
                        angle: sparkAng,
                        alphaDecay: 0.9
                    });
                }
                return;
            }
            const flash = document.createElement('div');
            flash.style.cssText = `
                position: absolute;
                left: ${muzzle.x}px;
                top: ${muzzle.y}px;
                width: 10px;
                height: 4px;
                background: #ffdd66;
                border-radius: 50%;
                opacity: 0.9;
                z-index: 5;
                transform: translate(-50%, -50%) rotate(${angle}rad);
            `;
            const worldEl = document.getElementById('world-container');
            if (worldEl) worldEl.appendChild(flash);
            setTimeout(() => { if (flash.parentNode) flash.remove(); }, 70);
        },

        createMachinegunMuzzleFlash(x, y, angle) {
                const muzzleOffset = 8;
                const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
                if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                    const rot = this.getMuzzleRotation(angle);
                    const jitterLen = 13.5 + Math.random() * 3.5;
                    const jitterW = 7.5 + Math.random() * 2;
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        life: 0.06,
                        shape: 'muzzle-flash',
                        angle,
                        length: jitterLen,
                        width: jitterW,
                        spikes: 3,
                        spread: 0.48,
                        color: '#ff4422',
                        coreColor: '#ffe680',
                        alphaDecay: 0.95,
                        followPlayer: true,
                        muzzleOffset,
                        spawnPlayerX: x,
                        spawnPlayerY: y,
                        spawnPlayerRot: rot
                    });
                    for (let i = 0; i < 2; i++) {
                        const flashAngle = angle + (Math.random() - 0.5) * 0.55;
                        const flashSpeed = 95 + Math.random() * 55;
                        CANVAS_RENDER.spawnParticle({
                            x: muzzle.x,
                            y: muzzle.y,
                            vx: Math.cos(flashAngle) * flashSpeed,
                            vy: Math.sin(flashAngle) * flashSpeed,
                            life: 0.08,
                            size: 1.9,
                            color: '#ff7733',
                            shape: 'shard',
                            angle: flashAngle,
                            alphaDecay: 0.9
                        });
                    }
                    return;
                }
                for (let i = 0; i < 3; i++) {
                    const flash = document.createElement('div');
                flash.className = 'explosion-particle';
                flash.style.cssText = `
                    left:${muzzle.x}px;
                    top:${muzzle.y}px;
                    width:${Math.random() * 3 + 2}px;
                    height:${Math.random() * 3 + 2}px;
                    background-color: #ff4422;
                    border-radius: 50%;
                    opacity: 0.7;
                    position: absolute;
                    z-index: 4;
                `;
                const flashAngle = angle + (Math.random() - 0.5) * 0.3;
                const flashSpeed = Math.random() * 1 + 0.5;
                const tx = Math.cos(flashAngle) * flashSpeed * 5;
                const ty = Math.sin(flashAngle) * flashSpeed * 5;
                flash.style.setProperty('--tx', `${tx}px`);
                flash.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(flash);
                setTimeout(() => { if (flash.parentNode) flash.remove(); }, 300);
            }
            const playerElement = document.getElementById('player');
            if (playerElement) {
                playerElement.style.transform = `translate(-50%, -50%) rotate(${gameState.playerRotation}deg) translate(${Math.cos(angle + Math.PI) * 1}px, ${Math.sin(angle + Math.PI) * 1}px)`;
                setTimeout(() => { playerElement.style.transform = `translate(-50%, -50%) rotate(${gameState.playerRotation}deg)`; }, 50);
            }
        },

        createMinigunMuzzleEffect(x, y, angle, heatRatio = 0) {
            const muzzleOffset = 8;
            const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
            const clampedHeat = Math.max(0, Math.min(1, heatRatio || 0));
            const useAlt = (this.minigunShots % 2) === 1;
            const flashColor = useAlt ? '#33ffff' : '#ff33ff';
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                const rot = this.getMuzzleRotation(angle);
                CANVAS_RENDER.spawnParticle({
                    x: muzzle.x,
                    y: muzzle.y,
                    life: 0.055,
                    shape: 'muzzle-flash',
                    angle,
                    length: 16 + Math.random() * 4 + clampedHeat * 5,
                    width: 9 + clampedHeat * 5.5,
                    spikes: 3,
                    spread: 0.48 + clampedHeat * 0.18,
                    color: flashColor,
                    coreColor: '#ffffff',
                    alphaDecay: 0.94,
                    followPlayer: true,
                    muzzleOffset,
                    spawnPlayerX: x,
                    spawnPlayerY: y,
                    spawnPlayerRot: rot
                });
                const sparkCount = clampedHeat > 0.5 ? 2 : 1;
                for (let i = 0; i < sparkCount; i++) {
                    const sparkAng = angle + (Math.random() - 0.5) * (0.45 + clampedHeat * 0.35);
                    const sparkSpd = 120 + Math.random() * 60;
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        vx: Math.cos(sparkAng) * sparkSpd,
                        vy: Math.sin(sparkAng) * sparkSpd,
                        life: 0.07,
                        size: 1.85,
                        color: flashColor,
                        shape: 'shard',
                        angle: sparkAng,
                        alphaDecay: 0.92
                    });
                }
                return;
            }
            this.createMachinegunMuzzleFlash(x, y, angle);
        },
    
        createSniperMuzzleEffect(x, y, angle) {
            const muzzleOffset = 8;
            const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                const rot = this.getMuzzleRotation(angle);
                CANVAS_RENDER.spawnParticle({
                    x: muzzle.x,
                    y: muzzle.y,
                    life: 0.1,
                    shape: 'muzzle-flash',
                    angle,
                    length: 26,
                    width: 8,
                    spikes: 1,
                    spread: 0.25,
                    color: '#00ff55',
                    coreColor: '#eafff0',
                    ringRadius: 11,
                    alphaDecay: 0.98,
                    followPlayer: true,
                    muzzleOffset,
                    spawnPlayerX: x,
                    spawnPlayerY: y,
                    spawnPlayerRot: rot
                });
                for (let i = 0; i < 3; i++) {
                    const sparkAng = angle + (i - 1) * 0.18;
                    const sparkSpd = 160 + Math.random() * 60;
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        vx: Math.cos(sparkAng) * sparkSpd,
                        vy: Math.sin(sparkAng) * sparkSpd,
                        life: 0.11,
                        size: 2.3,
                        color: '#00ff66',
                        shape: 'shard',
                        angle: sparkAng,
                        alphaDecay: 0.95
                    });
                }
                return;
            }
            const flash = document.createElement('div');
            flash.style.cssText = `
                position: absolute;
                left: ${muzzle.x}px;
                top: ${muzzle.y}px;
                width: 4px;
                height: 30px;
                background: linear-gradient(to bottom, #00ff00, transparent);
                border-radius: 2px;
                opacity: 0.9;
                z-index: 6;
                transform: translate(-50%, -50%) rotate(${angle}rad);
            `;
            document.getElementById('world-container').appendChild(flash);
            setTimeout(() => { if (flash.parentNode) flash.remove(); }, 100);
        },
    
        createBazookaMuzzleEffect(x, y, angle) {
            const muzzleOffset = 8;
            const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
            const back = this.getMuzzleOrigin(x, y, angle, -10);
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                const rot = this.getMuzzleRotation(angle);
                // Fogonazo frontal pesado magenta-naranja + anillo de presión
                CANVAS_RENDER.spawnParticle({
                    x: muzzle.x,
                    y: muzzle.y,
                    life: 0.11,
                    shape: 'muzzle-flash',
                    angle,
                    length: 22,
                    width: 14,
                    spikes: 4,
                    spread: 0.55,
                    color: '#ff33cc',
                    coreColor: '#ffbb55',
                    ringRadius: 14,
                    alphaDecay: 0.95,
                    followPlayer: true,
                    muzzleOffset,
                    spawnPlayerX: x,
                    spawnPlayerY: y,
                    spawnPlayerRot: rot
                });
                for (let i = 0; i < 4; i++) {
                    const flashAngle = angle + (Math.random() - 0.5) * 0.5;
                    const flashSpeed = 95 + Math.random() * 65;
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        vx: Math.cos(flashAngle) * flashSpeed,
                        vy: Math.sin(flashAngle) * flashSpeed,
                        life: 0.13,
                        size: 2.2,
                        color: i % 2 === 0 ? '#ff55ff' : '#ff9900',
                        shape: 'shard',
                        angle: flashAngle,
                        alphaDecay: 0.9
                    });
                }
                // Retroceso de gases/chispas por la parte trasera del lanzacohetes
                for (let i = 0; i < 5; i++) {
                    const backAngle = angle + Math.PI + (Math.random() - 0.5) * 0.85;
                    const backSpeed = 65 + Math.random() * 60;
                    CANVAS_RENDER.spawnParticle({
                        x: back.x,
                        y: back.y,
                        vx: Math.cos(backAngle) * backSpeed,
                        vy: Math.sin(backAngle) * backSpeed,
                        life: 0.18 + Math.random() * 0.08,
                        size: 2.4 + Math.random() * 1.4,
                        color: i < 2 ? '#ff8833' : '#aaaaaa',
                        alphaDecay: 0.72
                    });
                }
                return;
            }
            for (let i = 0; i < 5; i++) {
                const flash = document.createElement('div');
                flash.className = 'explosion-particle';
                flash.style.cssText = `
                    left:${muzzle.x}px;
                    top:${muzzle.y}px;
                    width:${Math.random() * 6 + 4}px;
                    height:${Math.random() * 6 + 4}px;
                    background-color: #ff8800;
                    border-radius: 50%;
                    opacity: 0.8;
                    position: absolute;
                    z-index: 4;
                `;
                const flashAngle = angle + (Math.random() - 0.5) * 0.4;
                const flashSpeed = Math.random() * 2 + 1;
                const tx = Math.cos(flashAngle) * flashSpeed * 8;
                const ty = Math.sin(flashAngle) * flashSpeed * 8;
                flash.style.setProperty('--tx', `${tx}px`);
                flash.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(flash);
                setTimeout(() => { if (flash.parentNode) flash.remove(); }, 400);
            }
        },
    
        createShotgunRecoilEffect(x, y, angle) {
                const muzzleOffset = 8;
                const muzzle = this.getMuzzleOrigin(x, y, angle, muzzleOffset);
                if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                    const rot = this.getMuzzleRotation(angle);
                    CANVAS_RENDER.spawnParticle({
                        x: muzzle.x,
                        y: muzzle.y,
                        life: 0.09,
                        shape: 'muzzle-flash',
                        angle,
                        length: 19,
                        width: 15,
                        spikes: 5,
                        spread: 0.62,
                        color: '#ff8800',
                        coreColor: '#fff5cc',
                        alphaDecay: 0.95,
                        followPlayer: true,
                        muzzleOffset,
                        spawnPlayerX: x,
                        spawnPlayerY: y,
                        spawnPlayerRot: rot
                    });
                    for (let i = 0; i < 5; i++) {
                        const sparkAngle = angle + (Math.random() - 0.5) * 0.84;
                        const sparkSpeed = 110 + Math.random() * 60;
                        CANVAS_RENDER.spawnParticle({
                            x: muzzle.x,
                            y: muzzle.y,
                            vx: Math.cos(sparkAngle) * sparkSpeed,
                            vy: Math.sin(sparkAngle) * sparkSpeed,
                            life: 0.12,
                            size: 2.1,
                            color: i % 2 === 0 ? '#ffcc00' : '#ff6600',
                            shape: 'shard',
                            angle: sparkAngle,
                            alphaDecay: 0.9
                        });
                    }
                    return;
                }
                for (let i = 0; i < 5; i++) {
                const smoke = document.createElement('div');
                smoke.className = 'explosion-particle';
                smoke.style.cssText = `
                    left:${muzzle.x}px;
                    top:${muzzle.y}px;
                    width:${Math.random() * 3 + 2}px;
                    height:${Math.random() * 3 + 2}px;
                    background-color: #ff9900;
                    border-radius: 50%;
                    opacity: 0.7;
                    position: absolute;
                    z-index: 4;
                `;
                const smokeAngle = angle + (Math.random() - 0.5) * 0.6;
                const smokeSpeed = Math.random() * 1 + 0.5;
                const tx = Math.cos(smokeAngle) * smokeSpeed * 5;
                const ty = Math.sin(smokeAngle) * smokeSpeed * 5;
                smoke.style.setProperty('--tx', `${tx}px`);
                smoke.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(smoke);
                setTimeout(() => { if (smoke.parentNode) smoke.remove(); }, 300);
            }
            const playerElement = document.getElementById('player');
            if (playerElement) {
                const recoilAngle = angle + Math.PI;
                playerElement.style.transform = `translate(-50%, -50%) rotate(${gameState.playerRotation}deg) translate(${Math.cos(recoilAngle) * 2}px, ${Math.sin(recoilAngle) * 2}px)`;
                setTimeout(() => { playerElement.style.transform = `translate(-50%, -50%) rotate(${gameState.playerRotation}deg)`; }, 80);
            }
        },
    
        updateProjectile(projectile) {
            if (!projectile) return true;
    
            projectile.x += projectile.speedX;
            projectile.y += projectile.speedY;
            projectile.distanceTraveled += Math.sqrt(
                projectile.speedX * projectile.speedX +
                projectile.speedY * projectile.speedY
            );
    
            const useCanvas = (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER);
            if (!useCanvas) {
                if (projectile.element && projectile.element.parentNode) {
                    projectile.element.style.left = `${projectile.x}px`;
                    projectile.element.style.top = `${projectile.y}px`;
                }

                if (projectile.weaponType === "machinegun" || projectile.weaponType === "minigun") {
                    const angle = Math.atan2(projectile.speedY, projectile.speedX);
                    if (projectile.element) projectile.element.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
                    const fadeStart = projectile.maxDistance * 0.7;
                    if (projectile.distanceTraveled > fadeStart && projectile.element) {
                        const fadeAmount = (projectile.distanceTraveled - fadeStart) / (projectile.maxDistance - fadeStart);
                        projectile.element.style.opacity = (1 - fadeAmount * 0.8).toString();
                    }
                } else if (projectile.weaponType === "shotgun") {
                    const fadeStart = projectile.maxDistance * 0.7;
                    if (projectile.distanceTraveled > fadeStart && projectile.element) {
                        const fadeAmount = (projectile.distanceTraveled - fadeStart) / (projectile.maxDistance - fadeStart);
                        projectile.element.style.opacity = (1 - fadeAmount * 0.8).toString();
                    }
                } else if (projectile.weaponType === "sniper") {
                    const angle = Math.atan2(projectile.speedY, projectile.speedX);
                    if (projectile.element) projectile.element.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
                    const fadeStart = projectile.maxDistance * 0.9;
                    if (projectile.distanceTraveled > fadeStart && projectile.element) {
                        const fadeAmount = (projectile.distanceTraveled - fadeStart) / (projectile.maxDistance - fadeStart);
                        projectile.element.style.opacity = (1 - fadeAmount * 0.5).toString();
                    }
                } else if (projectile.weaponType === "bazooka") {
                    const angle = Math.atan2(projectile.speedY, projectile.speedX);
                    if (projectile.element) projectile.element.style.transform = `translate(-50%, -50%) rotate(${angle}rad)`;
                    if (Math.random() < 0.3) {
                        const trail = document.createElement('div');
                        trail.className = 'explosion-particle';
                        trail.style.cssText = `
                            left:${projectile.x}px;
                            top:${projectile.y}px;
                            width:${Math.random() * 3 + 2}px;
                            height:${Math.random() * 3 + 2}px;
                            background-color: #ff66ff;
                            border-radius: 50%;
                            opacity: 0.6;
                            position: absolute;
                            z-index: 4;
                        `;
                        document.getElementById('world-container').appendChild(trail);
                        setTimeout(() => { if (trail.parentNode) trail.remove(); }, 200);
                    }
                }
            } else if (projectile.weaponType === "bazooka" && Math.random() < 0.45) {
                CANVAS_RENDER.spawnParticle({
                    x: projectile.x - Math.cos(projectile.originalAngle || 0) * 6,
                    y: projectile.y - Math.sin(projectile.originalAngle || 0) * 6,
                    vx: -projectile.speedX * 1.4 + (Math.random() - 0.5) * 18,
                    vy: -projectile.speedY * 1.4 + (Math.random() - 0.5) * 18,
                    life: 0.28,
                    size: 2.2 + Math.random() * 1.6,
                    color: Math.random() > 0.35 ? 'rgba(220, 145, 255, 0.72)' : 'rgba(255, 102, 255, 0.75)',
                    shape: 'smoke',
                    drag: 3.2,
                    alphaDecay: 0.82
                });
            }
    
            if (projectile.distanceTraveled >= projectile.maxDistance) {
                if (projectile.weaponType === "bazooka") {
                    this.applyBazookaAreaDamage(projectile.x, projectile.y, projectile.explosionRadius, projectile.areaDamage, {
                        triggerSpecialEvent: !projectile.fromBaseDefense,
                        fromBaseDefense: Boolean(projectile.fromBaseDefense)
                    });
                }
                return true;
            }
    
            return false;
        },
    
        removeProjectile(projectile) {
            if (projectile.element && projectile.element.parentNode) {
                projectile.element.remove();
            }
            return true;
        },
    
        // ============================================
        // executeContactStrike: rayo + cono de daño de 45°
        //  - Alcance: 25px
        //  - Daño: 2 puntos
        //  - Cono: 45° total (22.5° a cada lado del rayo)
        //  - Aplica a TODO dentro del cono: enemigos y bricks
        //  - El rayo visual es un arco voltaico (zigzag + ramas)
        // ============================================
        executeContactStrike() {
            const now = Date.now();
            if (now - (this.lastContactShot || 0) < this.currentWeapon.cooldownDuration) return;
            this.lastContactShot = now;

            // SONIDO: Contacto
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('shot_contact', 0.3, 1.0, false); // no loop
            }

            const angle = Math.atan2(
                gameState.mouseY + gameState.cameraY - gameState.playerY,
                gameState.mouseX + gameState.cameraX - gameState.playerX
            );

            // Origen: punta del triángulo (a 15px del jugador)
            const originX = gameState.playerX + Math.cos(angle) * 15;
            const originY = gameState.playerY + Math.sin(angle) * 15;

            const range = this.currentWeapon.range || 25;
            const halfCone = (this.currentWeapon.coneAngle || 45 * Math.PI / 180) / 2;

            // Destino visual del rayo: hasta el alcance máximo
            const endX = originX + Math.cos(angle) * range;
            const endY = originY + Math.sin(angle) * range;

            // 1) Colisión visual con obstáculos: acortar el rayo si choca con pared
            let visualEndX = endX;
            let visualEndY = endY;
            if (typeof obstacleGrid !== 'undefined' && typeof isSolidObstacle === 'function') {
                const midX = (originX + endX) / 2;
                const midY = (originY + endY) / 2;
                const obstacles = obstacleGrid.getNearbyObstacles(midX, midY, range + 20);
                let closestT = 1.0;
                for (const obs of obstacles) {
                    if (!isSolidObstacle(obs)) continue;
                    if (typeof segmentRectEnterTime === 'function') {
                        const t = segmentRectEnterTime(
                            originX, originY, endX, endY,
                            obs.left, obs.top, obs.right, obs.bottom
                        );
                        if (t >= 0 && t < closestT) closestT = t;
                    }
                }
                if (closestT < 1.0) {
                    visualEndX = originX + (endX - originX) * closestT;
                    visualEndY = originY + (endY - originY) * closestT;
                }
            }

            // 2) Crear destello eléctrico en punta + bolt visual (arco voltaico)
            if (window.CANVAS_RENDER) {
                const muzzleOffset = 8;
                const muzzle = this.getMuzzleOrigin(gameState.playerX, gameState.playerY, angle, muzzleOffset);
                const rot = this.getMuzzleRotation(angle);
                CANVAS_RENDER.spawnParticle({
                    x: muzzle.x,
                    y: muzzle.y,
                    life: 0.06,
                    shape: 'muzzle-flash',
                    angle,
                    length: 8,
                    width: 4,
                    spikes: 3,
                    spread: 0.45,
                    color: '#00ffcc',
                    coreColor: '#ffffff',
                    alphaDecay: 0.9,
                    followPlayer: true,
                    muzzleOffset,
                    spawnPlayerX: gameState.playerX,
                    spawnPlayerY: gameState.playerY,
                    spawnPlayerRot: rot
                });
            }
            if (typeof RAYO !== 'undefined' && window.CANVAS_RENDER) {
                const bolt = RAYO.crearBolt(originX, originY, visualEndX, visualEndY, { VIDA: 0.18 });
                CANVAS_RENDER.spawnParticle(bolt);

                // Chispas en el punto de impacto visual
                if (RAYO.crearChispas) {
                    const chispas = RAYO.crearChispas(
                        visualEndX, visualEndY,
                        Math.cos(angle), Math.sin(angle),
                        5,
                        { VIDA: 0.18 }
                    );
                    for (const c of chispas) CANVAS_RENDER.spawnParticle(c);
                }
            }

            if (window.MULTIPLAYER_CLIENT && typeof window.MULTIPLAYER_CLIENT.sendMuzzleFx === 'function') {
                window.MULTIPLAYER_CLIENT.sendMuzzleFx({
                    weaponType: 'contact',
                    x: gameState.playerX,
                    y: gameState.playerY,
                    angle,
                    muzzleX: originX,
                    muzzleY: originY,
                    visualEndX,
                    visualEndY,
                    color: '#00ffcc',
                });
            }

            // 3) Aplicar daño en CONO de 45° (22.5° a cada lado)
            //    - Enemigos dentro del cono reciben 2 de daño
            //    - Bricks dentro del cono reciben 2 de daño (y pueden destruirse)
            const damage = this.currentWeapon.damagePerShot || 2;
            const cosHalf = Math.cos(halfCone);

            // 3a) Enemigos
            if (window.handleEnemyHit && gameState.enemies) {
                for (let i = gameState.enemies.length - 1; i >= 0; i--) {
                    const enemy = gameState.enemies[i];
                    if (!enemy.active) continue;
                    const dx = enemy.x - originX;
                    const dy = enemy.y - originY;
                    const dist = Math.hypot(dx, dy);
                    const hitR = typeof getEnemyCollisionRadius === 'function'
                        ? getEnemyCollisionRadius(enemy)
                        : ((typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius)
                            ? BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius(enemy)
                            : (enemy.radius || 10));
                    const outerR = typeof getEnemyOuterRadius === 'function'
                        ? getEnemyOuterRadius(enemy)
                        : ((typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastOuterRadius)
                            ? BLUE_BEAST_LOGIC.getBlueBeastOuterRadius(enemy)
                            : (enemy.radius || 10));
                    if (dist > range + outerR) continue;
                    // Ángulo entre el vector enemigo y la dirección del rayo
                    const dot = (dx * Math.cos(angle) + dy * Math.sin(angle)) / (dist || 1);
                    if (dot < cosHalf) continue; // fuera del cono
                    if (dist <= range + hitR) {
                        if (window.handleEnemyHit(enemy, damage, angle)) {
                            gameState.enemies.splice(i, 1);
                            gameState.currentEnemyCount = Math.max(0, gameState.currentEnemyCount - 1);
                        }
                    } else if (enemy.type === 'blue') {
                        enemy.auraSlowUntil = Math.max(enemy.auraSlowUntil || 0, Date.now() + 550);
                        enemy.auraSlowed = true;
                    }
                }
            }

            // 3b) Bricks (paredes destructibles)
            if (gameState.obstacles) {
                const maxBrickRange = range + 60;
                const useBrickGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';
                const brickCandidates = useBrickGrid
                    ? obstacleGrid.getNearbyObstacles(originX, originY, maxBrickRange)
                    : gameState.obstacles;
                const seenBricks = useBrickGrid ? new Set() : null;
                for (let i = brickCandidates.length - 1; i >= 0; i--) {
                    const obs = brickCandidates[i];
                    if (!obs || !obs.isBrick) continue;
                    if (seenBricks) {
                        if (seenBricks.has(obs)) continue;
                        seenBricks.add(obs);
                    }
                    if (Math.abs(obs.x - originX) > maxBrickRange || Math.abs(obs.y - originY) > maxBrickRange) continue;
                    // Punto más cercano del rectángulo al origen
                    const closestX = Math.max(obs.left, Math.min(originX, obs.right));
                    const closestY = Math.max(obs.top, Math.min(originY, obs.bottom));
                    const dx = closestX - originX;
                    const dy = closestY - originY;
                    const distSq = dx * dx + dy * dy;
                    if (distSq > (range + 2) * (range + 2)) continue;
                    const dist = Math.sqrt(distSq);
                    // Ángulo desde el origen al punto más cercano del brick
                    const dot = (dx * Math.cos(angle) + dy * Math.sin(angle)) / (dist || 1);
                    if (dot < cosHalf) continue; // fuera del cono
                    // Aplicar daño
                    obs.health -= damage;
                    if (typeof BRICK_SYSTEM !== 'undefined') {
                        const dmgLevel = BRICK_SYSTEM.BRICK_HEALTH - obs.health;
                        BRICK_SYSTEM.createBrickImpactEffect(obs.x, obs.y, dmgLevel);
                        BRICK_SYSTEM.applyDamageVisual(obs.element, dmgLevel);
                        if (obs.health <= 0) {
                            BRICK_SYSTEM.destroyBrick(obs, -1);
                        } else if (typeof BRICK_SYSTEM.syncBrickDamage === 'function') {
                            BRICK_SYSTEM.syncBrickDamage(obs, obs.x, obs.y);
                        }
                    }
                }
            }
        },
    
        applyBazookaAreaDamage(x, y, radius, areaDamage, options = null) {
            this.createBazookaExplosion(x, y, radius);
    
            const maxExplosionBox = radius + 60;
            const useBazookaGrid = typeof obstacleGrid !== 'undefined' && obstacleGrid && typeof obstacleGrid.getNearbyObstacles === 'function';
            const areaCandidates = useBazookaGrid
                ? obstacleGrid.getNearbyObstacles(x, y, maxExplosionBox)
                : (gameState.obstacles || []);
            const seenArea = useBazookaGrid ? new Set() : null;

            for (let i = areaCandidates.length - 1; i >= 0; i--) {
                const obstacle = areaCandidates[i];
                if (!obstacle || !obstacle.isDestructible) continue;
                if (seenArea) {
                    if (seenArea.has(obstacle)) continue;
                    seenArea.add(obstacle);
                }
                
                const dx = obstacle.x - x;
                if (dx > maxExplosionBox || dx < -maxExplosionBox) continue;
                const dy = obstacle.y - y;
                if (dy > maxExplosionBox || dy < -maxExplosionBox) continue;
                const halfSize = Math.max(obstacle.width || 8, obstacle.height || 8) / 2;
                const hitRadius = radius + halfSize;
                
                if (dx * dx + dy * dy < hitRadius * hitRadius) {
                    obstacle.health -= areaDamage;
                    BRICK_SYSTEM.createBrickImpactEffect(obstacle.x, obstacle.y, BRICK_SYSTEM.BRICK_HEALTH - obstacle.health);
                    BRICK_SYSTEM.applyDamageVisual(obstacle.element, BRICK_SYSTEM.BRICK_HEALTH - obstacle.health);
                    if (obstacle.health <= 0) {
                        BRICK_SYSTEM.destroyBrick(obstacle, -1);
                    } else if (typeof BRICK_SYSTEM.syncBrickDamage === 'function') {
                        BRICK_SYSTEM.syncBrickDamage(obstacle, obstacle.x, obstacle.y);
                    }
                }
            }
    
            for (let i = gameState.enemies.length - 1; i >= 0; i--) {
                const enemy = gameState.enemies[i];
                const dx = enemy.x - x;
                const dy = enemy.y - y;
                const distance = Math.sqrt(dx * dx + dy * dy);
    
                const hitR = typeof getEnemyCollisionRadius === 'function'
                    ? getEnemyCollisionRadius(enemy)
                    : ((typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius)
                        ? BLUE_BEAST_LOGIC.getBlueBeastCollisionRadius(enemy)
                        : enemy.radius);
                const outerR = typeof getEnemyOuterRadius === 'function'
                    ? getEnemyOuterRadius(enemy)
                    : ((typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.getBlueBeastOuterRadius)
                        ? BLUE_BEAST_LOGIC.getBlueBeastOuterRadius(enemy)
                        : enemy.radius);

                if (distance < radius + hitR) {
                    const impactAngle = Math.atan2(enemy.y - y, enemy.x - x);
                    this.createAreaDamageEffect(enemy.x, enemy.y);
                    if (handleEnemyHit(enemy, areaDamage, impactAngle, options)) {
                        gameState.enemies.splice(i, 1);
                        gameState.currentEnemyCount--;
                    }
                } else if (enemy.type === 'blue' && distance < radius + outerR) {
                    enemy.auraSlowUntil = Math.max(enemy.auraSlowUntil || 0, Date.now() + 550);
                    enemy.auraSlowed = true;
                }
            }
        },
    
        createBazookaExplosion(x, y, radius) {
            if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                // Esfera radial magenta/púrpura idéntica a .bazooka-explosion + halo suave exterior
                CANVAS_RENDER.spawnParticle({
                    x, y,
                    life: 0.8,
                    size: radius,
                    color: '#ff00ff',
                    shape: 'glow',
                    alphaDecay: 1,
                    expandFrom: radius * 0.1,
                    expandTo: radius * 2.5,
                    holdUntil: 0.7,
                    gradientStops: [
                        [0, 'rgba(255, 0, 255, 1)'],
                        [0.24, 'rgba(204, 0, 204, 0.9)'],
                        [0.48, 'rgba(153, 0, 153, 0.6)'],
                        [0.72, 'rgba(255, 0, 255, 0.22)'],
                        [1, 'rgba(255, 0, 255, 0)']
                    ]
                });
                // Onda de choque magenta (.bazooka-shockwave)
                CANVAS_RENDER.spawnParticle({
                    x, y,
                    life: 1.0,
                    size: radius * 0.5,
                    color: 'rgba(255, 0, 255, 0.8)',
                    shape: 'shockwave',
                    alphaDecay: 1,
                    expandFrom: radius * 0.05,
                    expandTo: radius * 1.5,
                    startLineWidth: 5,
                    endLineWidth: 1
                });
                // Anillo naranja (explode-ring)
                CANVAS_RENDER.spawnParticle({
                    x, y,
                    life: 0.5,
                    size: radius * 0.4,
                    color: '#ff8800',
                    shape: 'shockwave',
                    alphaDecay: 0.95,
                    expandFrom: 4,
                    expandTo: radius * 1.25,
                    startLineWidth: 4,
                    endLineWidth: 1
                });
                // 20 partículas plasma magenta/púrpura
                for (let i = 0; i < 20; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = (Math.random() * 4 + 2) * 16;
                    CANVAS_RENDER.spawnParticle({
                        x, y,
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        life: 0.78 + Math.random() * 0.32,
                        size: 1.6 + Math.random() * 1.8,
                        color: Math.random() > 0.5 ? '#ff00ff' : '#cc00cc',
                        coreColor: '#ffe0ff',
                        shape: 'ember',
                        drag: 2.4,
                        alphaDecay: 0.92
                    });
                }
                // 30 chispas/ascuas de fuego naranja grandes
                const orangeColors = ['#ff8800', '#ffaa00', '#ff4400', '#ff6600'];
                for (let i = 0; i < 30; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = (Math.random() * 3 + 1) * 20;
                    CANVAS_RENDER.spawnParticle({
                        x, y,
                        vx: Math.cos(ang) * spd,
                        vy: Math.sin(ang) * spd,
                        life: 0.58 + Math.random() * 0.24,
                        size: 3.0 + Math.random() * 1.2,
                        color: orangeColors[i % orangeColors.length],
                        coreColor: '#fff6cc',
                        shape: 'ember',
                        drag: 2.8,
                        alphaDecay: 0.95
                    });
                }
                return null;
            }
            const explosion = document.createElement('div');
            explosion.className = 'bazooka-explosion';
            explosion.style.cssText = `
                left:${x}px;
                top:${y}px;
                width:${radius * 2}px;
                height:${radius * 2}px;
            `;
            document.getElementById('world-container').appendChild(explosion);
    
            const shockwave = document.createElement('div');
            shockwave.className = 'bazooka-shockwave';
            shockwave.style.cssText = `
                left:${x}px;
                top:${y}px;
                width:${radius}px;
                height:${radius}px;
            `;
            document.getElementById('world-container').appendChild(shockwave);
    
            for (let i = 0; i < 20; i++) {
                const particle = document.createElement('div');
                particle.className = 'explosion-particle';
                particle.style.cssText = `
                    left:${x}px;
                    top:${y}px;
                    width:${Math.random() * 4 + 2}px;
                    height:${Math.random() * 4 + 2}px;
                    background-color: ${Math.random() > 0.5 ? '#ff00ff' : '#cc00cc'};
                    border-radius: 50%;
                    opacity: 0.9;
                `;
                const angle = Math.random() * Math.PI * 2;
                const speed = Math.random() * 4 + 2;
                const tx = Math.cos(angle) * speed * 10;
                const ty = Math.sin(angle) * speed * 10;
                particle.style.setProperty('--tx', `${tx}px`);
                particle.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(particle);
                setTimeout(() => { if (particle.parentNode) particle.remove(); }, 1200);
            }
    
            const colors = ['#ff8800', '#ffaa00', '#ff4400', '#ff6600'];
            const ring = document.createElement('div');
            ring.style.cssText = `
                position: absolute;
                left: ${x}px;
                top: ${y}px;
                width: 0;
                height: 0;
                border: 4px solid ${colors[0]};
                border-radius: 50%;
                pointer-events: none;
                z-index: 100;
                transform: translate(-50%, -50%);
                animation: explode-ring 0.5s ease-out forwards;
            `;
            document.getElementById('world-container').appendChild(ring);
    
            for (let i = 0; i < 30; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = Math.random() * 3 + 1;
                const tx = Math.cos(angle) * speed * 12;
                const ty = Math.sin(angle) * speed * 12;
                const particle = document.createElement('div');
                particle.style.cssText = `
                    position: absolute;
                    left: ${x}px;
                    top: ${y}px;
                    width: 8px;
                    height: 8px;
                    background: ${colors[Math.floor(Math.random() * colors.length)]};
                    border-radius: 50%;
                    pointer-events: none;
                    z-index: 80;
                `;
                particle.style.setProperty('--tx', `${tx}px`);
                particle.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(particle);
                setTimeout(() => { if (particle.parentNode) particle.remove(); }, 800);
            }
            setTimeout(() => { if (ring.parentNode) ring.remove(); }, 1000);
        },
    
        createAreaDamageEffect(x, y) {
                if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
                    CANVAS_RENDER.spawnParticle({
                        x, y,
                        life: 0.4,
                        size: 13,
                        color: '#00ff00',
                        shape: 'shockwave',
                        alphaDecay: 0.9
                    });
                    for (let i = 0; i < 5; i++) {
                        const flashAngle = Math.random() * Math.PI * 2;
                        const flashSpeed = (Math.random() * 2 + 1) * 8 * 3.5;
                        CANVAS_RENDER.spawnParticle({
                            x, y,
                            vx: Math.cos(flashAngle) * flashSpeed,
                            vy: Math.sin(flashAngle) * flashSpeed,
                            life: 0.4,
                            size: Math.random() * 3.5 + 2.5,
                            color: '#00ff00',
                            coreColor: '#eaffea',
                            shape: 'ember',
                            drag: 2.5,
                            alphaDecay: 0.85
                        });
                    }
                    return;
                }
                for (let i = 0; i < 5; i++) {
                    const flash = document.createElement('div');
                flash.className = 'explosion-particle';
                flash.style.cssText = `
                    left:${x}px;
                    top:${y}px;
                    width:${Math.random() * 4 + 3}px;
                    height:${Math.random() * 4 + 3}px;
                    background-color: #00ff00;
                    border-radius: 50%;
                    opacity: 0.8;
                    position: absolute;
                    z-index: 4;
                `;
                const flashAngle = Math.random() * Math.PI * 2;
                const flashSpeed = Math.random() * 2 + 1;
                const tx = Math.cos(flashAngle) * flashSpeed * 8;
                const ty = Math.sin(flashAngle) * flashSpeed * 8;
                flash.style.setProperty('--tx', `${tx}px`);
                flash.style.setProperty('--ty', `${ty}px`);
                document.getElementById('world-container').appendChild(flash);
                setTimeout(() => { if (flash.parentNode) flash.remove(); }, 400);
            }
            const shockwave = document.createElement('div');
            shockwave.className = 'brick-shockwave';
            shockwave.style.cssText = `
                left:${x}px;
                top:${y}px;
                width:40px;
                height:40px;
                border-color: #00ff00;
                position: absolute;
                z-index: 3;
            `;
            document.getElementById('world-container').appendChild(shockwave);
            setTimeout(() => { if (shockwave.parentNode) shockwave.remove(); }, 400);
        },
    
        spawnRemoteWeaponShot(msg) {
            if (!msg || !window.gameState || !gameState.gameStarted || !gameState.gameActive) return;
            const weaponMap = {
                contact: this.CONTACT,
                rifle: this.RIFLE,
                shotgun: this.SHOTGUN,
                machinegun: this.MACHINEGUN,
                sniper: this.SNIPER,
                bazooka: this.BAZOOKA,
                minigun: this.MINIGUN,
            };
            const baseDef = weaponMap[msg.weaponType] || this.RIFLE;
            const isTurret = Boolean(msg.fromBaseDefense);
            const weaponDef = isTurret
                ? {
                    ...baseDef,
                    speed: Number.isFinite(Number(msg.speed)) ? Number(msg.speed) : baseDef.speed,
                    maxDistance: Number.isFinite(Number(msg.maxDistance)) ? Number(msg.maxDistance) : baseDef.maxDistance,
                    explosionRadius: Number.isFinite(Number(msg.explosionRadius)) && Number(msg.explosionRadius) > 0
                        ? Number(msg.explosionRadius)
                        : baseDef.explosionRadius,
                }
                : baseDef;
            const x = Number(msg.x);
            const y = Number(msg.y);
            const angle = Number(msg.angle);
            if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(angle)) return;

            if (isTurret && typeof window.pulseNearestBaseTurretVisual === 'function') {
                window.pulseNearestBaseTurretVisual(x, y, angle, weaponDef.id);
            }

            const dist = Math.hypot(x - (gameState.playerX || 0), y - (gameState.playerY || 0));
            const soundRange = isTurret ? 560 : 950;
            if (dist <= soundRange && window.SOUND_SYSTEM) {
                const skipAutoLoop = isTurret && (weaponDef.id === 3 || weaponDef.id === 6);
                if (!skipAutoLoop) {
                    const vol = isTurret
                        ? Math.max(0.06, 0.24 * (1 - dist / soundRange))
                        : Math.max(0.06, 0.34 * (1 - dist / soundRange));
                    SOUND_SYSTEM.play('shot_' + weaponDef.type, vol, 0.95 + Math.random() * 0.14);
                }
            }

            if (dist > 1400) return;

            if (weaponDef.type === 'contact') {
                const originX = Number.isFinite(msg.muzzleX) ? msg.muzzleX : (x + Math.cos(angle) * (isTurret ? 0 : 15));
                const originY = Number.isFinite(msg.muzzleY) ? msg.muzzleY : (y + Math.sin(angle) * (isTurret ? 0 : 15));
                const endX = Number.isFinite(msg.visualEndX) ? msg.visualEndX : (originX + Math.cos(angle) * 25);
                const endY = Number.isFinite(msg.visualEndY) ? msg.visualEndY : (originY + Math.sin(angle) * 25);
                if (typeof RAYO !== 'undefined' && window.CANVAS_RENDER) {
                    if (!isTurret) {
                        CANVAS_RENDER.spawnParticle({
                            x: x + Math.cos(angle) * 8,
                            y: y + Math.sin(angle) * 8,
                            life: 0.06,
                            shape: 'muzzle-flash',
                            angle,
                            length: 8,
                            width: 4,
                            spikes: 3,
                            spread: 0.45,
                            color: '#00ffcc',
                            coreColor: '#ffffff',
                            alphaDecay: 0.9,
                            followPlayer: false,
                        });
                    }
                    const bolt = RAYO.crearBolt(originX, originY, endX, endY, isTurret ? { VIDA: 0.16, ESPESOR: 0.55 } : { VIDA: 0.18 });
                    CANVAS_RENDER.spawnParticle(bolt);
                    if (isTurret && typeof RAYO.crearChispas === 'function') {
                        const chispas = RAYO.crearChispas(endX, endY, Math.cos(angle), Math.sin(angle), 4, { VIDA: 0.15 });
                        for (let c = 0; c < chispas.length; c++) CANVAS_RENDER.spawnParticle(chispas[c]);
                    }
                }
                return;
            }

            if (window.CANVAS_RENDER) {
                if (isTurret) {
                    const sparkCount = weaponDef.id === 5 || weaponDef.id === 4 ? 4 : 2;
                    for (let s = 0; s < sparkCount; s++) {
                        const sang = angle + (Math.random() - 0.5) * 0.65;
                        const sspd = 70 + Math.random() * 55;
                        CANVAS_RENDER.spawnParticle({
                            x,
                            y,
                            vx: Math.cos(sang) * sspd,
                            vy: Math.sin(sang) * sspd,
                            life: 0.08 + Math.random() * 0.05,
                            size: 1.5 + Math.random() * 0.8,
                            color: msg.color || weaponDef.projectileColor || '#ffdd88',
                            shape: 'shard',
                            angle: sang,
                            alphaDecay: 0.9,
                        });
                    }
                } else {
                    CANVAS_RENDER.spawnParticle({
                        x: x + Math.cos(angle) * 8,
                        y: y + Math.sin(angle) * 8,
                        life: 0.07,
                        shape: 'muzzle-flash',
                        angle,
                        length: weaponDef.type === 'bazooka' ? 18 : 13,
                        width: weaponDef.type === 'bazooka' ? 12 : 6,
                        spikes: 3,
                        spread: 0.45,
                        color: weaponDef.projectileColor || '#ffdd66',
                        coreColor: '#ffffff',
                        alphaDecay: 0.92,
                        followPlayer: false,
                    });
                }
            }

            if (weaponDef.type === 'shotgun' && Array.isArray(msg.pellets) && msg.pellets.length > 0) {
                msg.pellets.forEach((pAngle, i) => {
                    const proj = this.createProjectile(x, y, pAngle, weaponDef, i);
                    proj.isRemote = true;
                    proj.fromBaseDefense = isTurret;
                    gameState.projectiles.push(proj);
                });
            } else {
                const proj = this.createProjectile(x, y, angle, weaponDef, 0);
                proj.isRemote = true;
                proj.fromBaseDefense = isTurret;
                gameState.projectiles.push(proj);
            }
        },

        getCurrentWeapon() {
            return this.currentWeapon;
        },

        resetStats() {
            this.rifleShots = 0;
            this.shotgunShots = 0;
            this.machinegunShots = 0;
            this.minigunShots = 0;
            this.sniperShots = 0;
            this.bazookaShots = 0;
            this.lastContactShot = 0;
            this.stopMachinegun();
            this.stopMinigun();
            this.isMouseDown = false;
            this.minigunHeat = 0;
        }
    };

    window.WEAPON_SYSTEM = WEAPON_SYSTEM;