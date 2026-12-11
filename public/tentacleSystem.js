// ========== SISTEMA DE TENTÁCULOS PARA BESTIA VERDE ==========
const TENTACLE_SYSTEM = {
    TENTACLE_COUNT: 5,
    SEGMENTS_PER_TENTACLE: 6,
    BASE_SEGMENT_SIZE: 10,
    TIP_SEGMENT_SIZE: 4,
    TENTACLE_LENGTH: 60,
    WAVE_SPEED: 4.5,
    WAVE_AMPLITUDE: 13,
    SEGMENT_FOLLOW_SPEED: 0.32,
    
    GRAB_DAMAGE: 2,
    GRAB_DAMAGE_INTERVAL: 1000,
    GRAB_SLOW_FACTOR: 0.5,
    SEGMENT_HEALTH: 10,
    SEGMENT_DESTROY_SCORE: 150,
    
    activeTentacles: new Map(),
    tentacleDamageTotal: 0,
    tentaclesDestroyed: 0,
    
    createTentaclesForGreenEnemy(enemy) {
        const tentacles = [];
        const isBlue = enemy.type === 'blue';
        const baseRadius = (isBlue ? (enemy.coreRadius || 24) : enemy.radius) * 0.72;
        const blueCfg = (typeof BLUE_BEAST_LOGIC !== 'undefined' && BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC)
            ? BLUE_BEAST_LOGIC.BLUE_BEAST_SPEC.tentacles
            : null;
        const tentacleCount = isBlue ? (blueCfg ? blueCfg.count : 6) : this.TENTACLE_COUNT;
        const segmentsPerTentacle = isBlue ? (blueCfg ? blueCfg.segments : 11) : this.SEGMENTS_PER_TENTACLE;
        const tentacleLength = isBlue ? (blueCfg ? blueCfg.length : 145) : this.TENTACLE_LENGTH;
        const baseSegmentSize = isBlue ? (blueCfg ? blueCfg.baseSize : 11) : this.BASE_SEGMENT_SIZE;
        const tipSegmentSize = isBlue ? (blueCfg ? blueCfg.tipSize : 4) : this.TIP_SEGMENT_SIZE;
        const waveSpeed = isBlue ? (blueCfg ? blueCfg.waveSpeed : 5.8) : this.WAVE_SPEED;
        const waveAmplitude = isBlue ? (blueCfg ? blueCfg.waveAmplitude : 18) : this.WAVE_AMPLITUDE;
        const followSpeed = isBlue ? (blueCfg ? blueCfg.followSpeed : 0.38) : this.SEGMENT_FOLLOW_SPEED;
        const reactionDistance = isBlue ? (blueCfg ? blueCfg.reactionDistance : 460) : 300;
        const trackingRate = isBlue ? (blueCfg ? blueCfg.trackingRate : 0.085) : 0.05;
        
        for (let i = 0; i < tentacleCount; i++) {
            const angle = (i / tentacleCount) * Math.PI * 2;
            const tentacle = {
                enemyId: enemy.id,
                enemyType: enemy.type,
                index: i,
                angle: angle,
                baseAngle: angle,
                targetAngle: angle,
                length: tentacleLength,
                waveSpeed: waveSpeed,
                waveAmplitude: waveAmplitude,
                followSpeed: followSpeed,
                reactionDistance: reactionDistance,
                trackingRate: trackingRate,
                segments: [],
                wavePhase: Math.random() * Math.PI * 2,
                isGrabbing: false,
                grabTarget: null,
                lastGrabDamage: 0,
                segmentHealths: []
            };
            
            const perpAngle = angle + Math.PI / 2;
            const cosA = Math.cos(angle);
            const sinA = Math.sin(angle);
            const cosP = Math.cos(perpAngle);
            const sinP = Math.sin(perpAngle);

            const useCanvas = typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER;
            for (let j = 0; j < segmentsPerTentacle; j++) {
                const segmentSize = baseSegmentSize - 
                    (baseSegmentSize - tipSegmentSize) * 
                    (j / (segmentsPerTentacle - 1));
                const t = segmentsPerTentacle > 1 ? j / (segmentsPerTentacle - 1) : 1;
                const segDist = baseRadius + tentacleLength * t;
                const initWave = Math.sin(tentacle.wavePhase - j * 0.75) * waveAmplitude * (0.25 + 0.75 * t);
                const initX = enemy.x + cosA * segDist + cosP * initWave;
                const initY = enemy.y + sinA * segDist + sinP * initWave;
                let segment = null;
                if (!useCanvas) {
                    segment = document.createElement('div');
                    segment.className = isBlue ? 'tentacle-segment blue' : 'tentacle-segment';
                    if (j === 0) segment.classList.add('base');
                    else if (j < segmentsPerTentacle - 1) segment.classList.add('middle');
                    else segment.classList.add('tip');
                    
                    segment.style.width = `${segmentSize}px`;
                    segment.style.height = `${segmentSize}px`;
                    segment.style.position = 'absolute';
                    segment.style.zIndex = '29';
                    segment.style.left = `${initX - segmentSize / 2}px`;
                    segment.style.top = `${initY - segmentSize / 2}px`;
                    
                    document.getElementById('world-container').appendChild(segment);
                }
                
                const segmentData = {
                    element: segment,
                    size: segmentSize,
                    x: initX,
                    y: initY,
                    targetX: initX,
                    targetY: initY,
                    index: j,
                    health: this.SEGMENT_HEALTH
                };
                
                tentacle.segments.push(segmentData);
                tentacle.segmentHealths.push(this.SEGMENT_HEALTH);
            }
            
            tentacles.push(tentacle);
        }
        
        this.activeTentacles.set(enemy.id, tentacles);
        return tentacles;
    },
    
    createTentaclesForEnemy(enemy) {
        return this.createTentaclesForGreenEnemy(enemy);
    },
    
    updateTentacles(enemy, deltaTime) {
        const tentacles = this.activeTentacles.get(enemy.id);
        if (!tentacles || !enemy.active) return;
        
        const playerDx = gameState.playerX - enemy.x;
        const playerDy = gameState.playerY - enemy.y;
        const playerDistance = Math.sqrt(playerDx * playerDx + playerDy * playerDy);
        const playerAngle = Math.atan2(playerDy, playerDx);
        
        for (let tentacleIndex = tentacles.length - 1; tentacleIndex >= 0; tentacleIndex--) {
            const tentacle = tentacles[tentacleIndex];
            if (!tentacle || !tentacle.segments) continue;

            const reactionDistance = tentacle.reactionDistance || 300;
            const trackingRate = tentacle.trackingRate || 0.05;
            const waveSpeed = tentacle.waveSpeed || this.WAVE_SPEED;
            const waveAmplitude = tentacle.waveAmplitude || this.WAVE_AMPLITUDE;
            const tentacleLength = tentacle.length || this.TENTACLE_LENGTH;
            const segFollowSpeed = tentacle.followSpeed || this.SEGMENT_FOLLOW_SPEED;
            const tentacleCount = Math.max(1, tentacles.length);

            if (playerDistance < reactionDistance) {
                const optimalAngle = playerAngle + 
                    (tentacleIndex / tentacleCount - 0.5) * Math.PI * 0.7;
                
                let angleDiff = optimalAngle - tentacle.targetAngle;
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                
                tentacle.targetAngle += angleDiff * trackingRate;
            } else {
                const baseAngle = tentacle.baseAngle + enemy.tentacleWavePhase;
                let angleDiff = baseAngle - tentacle.targetAngle;
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                
                tentacle.targetAngle += angleDiff * 0.03;
            }
            
            let currentAngleDiff = tentacle.targetAngle - tentacle.angle;
            while (currentAngleDiff > Math.PI) currentAngleDiff -= Math.PI * 2;
            while (currentAngleDiff < -Math.PI) currentAngleDiff += Math.PI * 2;
            
            tentacle.angle += currentAngleDiff * (enemy.type === 'blue' ? 0.14 : 0.1);
            tentacle.wavePhase += waveSpeed * deltaTime;
            
            const baseX = enemy.x;
            const baseY = enemy.y;
            const baseRadius = (enemy.type === 'blue' ? (enemy.coreRadius || 24) : enemy.radius) * 0.72;
            
            const follow = deltaTime <= 0
                ? 1
                : 1 - Math.pow(1 - segFollowSpeed, Math.min(deltaTime, 0.05) * 60);
            const segCount = tentacle.segments.length;
            const perpAngle = tentacle.angle + Math.PI / 2;
            const cosAngle = Math.cos(tentacle.angle);
            const sinAngle = Math.sin(tentacle.angle);
            const cosPerp = Math.cos(perpAngle);
            const sinPerp = Math.sin(perpAngle);

            const invulnerable = this.isPlayerInvulnerable();
            if (invulnerable && enemy.tentacleSlowApplied) {
                enemy.tentacleSlowApplied = false;
                gameState.playerSpeed = (gameState.playerSpeed || 3.75) / this.GRAB_SLOW_FACTOR;
                if (!Number.isFinite(gameState.playerSpeed) || gameState.playerSpeed <= 0) {
                    gameState.playerSpeed = 3.75;
                }
            }
            if (invulnerable && tentacle.isGrabbing) {
                tentacle.isGrabbing = false;
                tentacle.grabTarget = null;
            }

            for (let i = 0; i < segCount; i++) {
                const segment = tentacle.segments[i];
                if (!segment) continue;
                const t = segCount > 1 ? i / (segCount - 1) : 1;
                
                const segmentDistance = baseRadius + tentacleLength * t;
                const waveOffset = Math.sin(tentacle.wavePhase - i * 0.75) * 
                    waveAmplitude * (0.25 + 0.75 * t);
                
                const targetX = baseX + cosAngle * segmentDistance + cosPerp * waveOffset;
                const targetY = baseY + sinAngle * segmentDistance + sinPerp * waveOffset;
                
                segment.targetX = targetX;
                segment.targetY = targetY;
                
                segment.x += (targetX - segment.x) * follow;
                segment.y += (targetY - segment.y) * follow;
                
                if (segment.element) {
                    segment.element.style.left = `${segment.x - segment.size / 2}px`;
                    segment.element.style.top = `${segment.y - segment.size / 2}px`;
                }
                
                if (!invulnerable && !tentacle.isGrabbing) {
                    this.checkPlayerGrab(segment, enemy, tentacle);
                }
                
                if (!invulnerable && tentacle.isGrabbing) {
                    this.updateGrabEffect(tentacle, segment, i, deltaTime);
                } else if (segment.element) {
                    segment.element.classList.remove('grabbing');
                }
            }

            // Verificar colisión con proyectiles en orden inverso para que destruir
            // segmentos (splice) nunca desfase índices ni deje `segment` undefined.
            for (let i = tentacle.segments.length - 1; i >= 0; i--) {
                const segment = tentacle.segments[i];
                if (!segment) continue;
                this.checkProjectileCollision(segment, enemy, tentacle, i);
            }
            
            if (!invulnerable && tentacle.isGrabbing && tentacle.grabTarget === 'player' && tentacle.segments.length > 0) {
                this.applyGrabDamage(enemy, tentacle);
            }
        }
        
        if (!enemy.tentacleWavePhase) enemy.tentacleWavePhase = 0;
        enemy.tentacleWavePhase += (enemy.type === 'blue' ? 1.9 : 1.4) * deltaTime;
    },

    isPlayerInvulnerable() {
        if (typeof gameState === 'undefined' || !gameState || !gameState.gameActive || gameState.playerLives <= 0) {
            return true;
        }
        if (gameState.blackTurboActive) return true;
        if (gameState.spawnInvulnerableUntil && Date.now() < gameState.spawnInvulnerableUntil) {
            return true;
        }
        return false;
    },

    releaseAllPlayerGrabs() {
        this.activeTentacles.forEach((tentacles) => {
            if (!Array.isArray(tentacles)) return;
            for (let i = 0; i < tentacles.length; i++) {
                const t = tentacles[i];
                if (!t) continue;
                t.isGrabbing = false;
                t.grabTarget = null;
                if (Array.isArray(t.segments)) {
                    for (let j = 0; j < t.segments.length; j++) {
                        const seg = t.segments[j];
                        if (seg && seg.element) seg.element.classList.remove('grabbing');
                    }
                }
            }
        });
        if (typeof gameState !== 'undefined' && gameState) {
            if (Array.isArray(gameState.enemies)) {
                for (let i = 0; i < gameState.enemies.length; i++) {
                    const enemy = gameState.enemies[i];
                    if (enemy && enemy.tentacleSlowApplied) {
                        enemy.tentacleSlowApplied = false;
                    }
                }
            }
            gameState.playerSpeed = 3.75;
        }
    },
    
    checkPlayerGrab(segment, enemy, tentacle) {
        if (this.isPlayerInvulnerable()) return;
        
        const dx = gameState.playerX - segment.x;
        const dy = gameState.playerY - segment.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const grabRadius = segment.size / 2 + 10;
        
        if (distance < grabRadius) {
            tentacle.isGrabbing = true;
            tentacle.grabTarget = 'player';
            tentacle.lastGrabDamage = Date.now();
            
            if (segment.element) segment.element.classList.add('grabbing');
            
            if (!enemy.tentacleSlowApplied) {
                gameState.playerSpeed *= this.GRAB_SLOW_FACTOR;
                enemy.tentacleSlowApplied = true;
            }
        }
    },
    
    updateGrabEffect(tentacle, segment, segmentIndex, deltaTime) {
        if (tentacle.grabTarget === 'player') {
            const dx = gameState.playerX - segment.x;
            const dy = gameState.playerY - segment.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance > segment.size / 2) {
                segment.x += (dx / distance) * 2;
                segment.y += (dy / distance) * 2;
            }
            
            if (segment.element && segmentIndex === tentacle.segments.length - 1) {
                const pulse = Math.sin(Date.now() * 0.01) * 0.1 + 1;
                segment.element.style.transform = `scale(${pulse})`;
            }
        }
    },
    
    applyGrabDamage(enemy, tentacle) {
        if (this.isPlayerInvulnerable()) return;
        const now = Date.now();
        if (now - tentacle.lastGrabDamage >= this.GRAB_DAMAGE_INTERVAL) {
            gameState.playerLives -= this.GRAB_DAMAGE;
            
            // SONIDO: Daño
            if (window.SOUND_SYSTEM) {
                SOUND_SYSTEM.play('player_damage', 0.5, 0.9 + Math.random() * 0.2);
            }
            this.tentacleDamageTotal += this.GRAB_DAMAGE;
            
            updateHealthBar();
            
            this.createGrabDamageEffect(gameState.playerX, gameState.playerY);
            
            tentacle.lastGrabDamage = now;
            
            if (gameState.playerLives <= 0) {
                endGame();
            }
        }
    },
    
    createGrabDamageEffect(x, y) {
        const indicator = document.createElement('div');
        indicator.className = 'tentacle-damage-indicator';
        indicator.textContent = `-${this.GRAB_DAMAGE}`;
        indicator.style.cssText = `
            left:${x}px;
            top:${y - 20}px;
            color:#ff3300;
            font-size:10px;
            font-weight:bold;
            text-shadow:0 0 3px #000;
            position:absolute;
            pointer-events:none;
            z-index:30;
        `;
        document.getElementById('world-container').appendChild(indicator);
        
        setTimeout(() => {
            if (indicator.parentNode) {
                indicator.remove();
            }
        }, 1000);
    },
    
    checkProjectileCollision(segment, enemy, tentacle, segmentIndex) {
        for (let i = gameState.projectiles.length - 1; i >= 0; i--) {
            const projectile = gameState.projectiles[i];
            const dx = projectile.x - segment.x;
            const dy = projectile.y - segment.y;
            const collisionDistance = (projectile.weaponType === "shotgun" ? 1.5 : 0.5) + segment.size / 2;
            
            if (dx * dx + dy * dy < collisionDistance * collisionDistance) {
                tentacle.segmentHealths[segmentIndex] -= projectile.damage;
                
                this.createSegmentHitEffect(segment.x, segment.y, projectile.weaponType);
                
                if (projectile.penetrating) {
                    if (!projectile.hitTentacleSegments) projectile.hitTentacleSegments = new Set();
                    if (projectile.hitTentacleSegments.has(segment)) continue;
                    projectile.hitTentacleSegments.add(segment);
                    projectile.damage -= projectile.penetrationLoss || 0;
                    if (projectile.damage <= 0) {
                        if (typeof WEAPON_SYSTEM !== 'undefined' && WEAPON_SYSTEM.removeProjectile) {
                            WEAPON_SYSTEM.removeProjectile(projectile);
                        } else if (projectile.element) {
                            projectile.element.remove();
                        }
                        gameState.projectiles.splice(i, 1);
                    }
                } else {
                    if (typeof WEAPON_SYSTEM !== 'undefined' && WEAPON_SYSTEM.removeProjectile) {
                        WEAPON_SYSTEM.removeProjectile(projectile);
                    } else if (projectile.element) {
                        projectile.element.remove();
                    }
                    gameState.projectiles.splice(i, 1);
                }
                
                if (tentacle.segmentHealths[segmentIndex] <= 0) {
                    this.destroyTentacleSegment(enemy, tentacle, segmentIndex);
                }
                
                break;
            }
        }
    },
    
    createSegmentHitEffect(x, y, weaponType) {
        // SONIDO: Impacto
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('tentacle_hit', 0.4, 0.9 + Math.random() * 0.2);
        }
        const color = weaponType === "shotgun" ? "#ffcc00" : 
                     weaponType === "machinegun" ? "#ff3333" : 
                     weaponType === "minigun" ? "#ff00ff" : "#00ff00";
        const count = weaponType === "shotgun" ? 3 : 5;

        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            for (let i = 0; i < count; i++) {
                const ang = Math.random() * Math.PI * 2;
                const spd = 20 + Math.random() * 30;
                CANVAS_RENDER.spawnParticle({
                    x: x + (Math.random() - 0.5) * 10,
                    y: y + (Math.random() - 0.5) * 10,
                    vx: Math.cos(ang) * spd,
                    vy: Math.sin(ang) * spd,
                    life: 0.35,
                    size: Math.random() * 2 + 1,
                    drag: 2.4,
                    shape: 'droplet',
                    color
                });
            }
            return;
        }
        
        for (let i = 0; i < count; i++) {
            const particle = document.createElement('div');
            particle.className = 'impact-particle';
            particle.style.cssText = `
                left:${x + (Math.random() - 0.5) * 10}px;
                top:${y + (Math.random() - 0.5) * 10}px;
                width:${Math.random() * 2 + 1}px;
                height:${Math.random() * 2 + 1}px;
                background-color: ${color};
                border-radius: 50%;
                position: absolute;
                pointer-events: none;
                z-index: 5;
                opacity: 0.8;
            `;
            
            document.getElementById('world-container').appendChild(particle);
            
            setTimeout(() => {
                if (particle.parentNode) {
                    particle.style.opacity = '0';
                    particle.style.transform = `translate(${(Math.random() - 0.5) * 15}px, ${(Math.random() - 0.5) * 15}px)`;
                    setTimeout(() => {
                        if (particle.parentNode) {
                            particle.remove();
                        }
                    }, 300);
                }
            }, 50);
        }
    },
    
    destroyTentacleSegment(enemy, tentacle, segmentIndex) {
        const segment = tentacle.segments[segmentIndex];
        
        if (!segment) return;
        
        this.createSegmentExplosion(segment.x, segment.y, segment.size, enemy.type);
        
        if (segment.element && segment.element.parentNode) {
            segment.element.remove();
        }
        
        tentacle.segments.splice(segmentIndex, 1);
        tentacle.segmentHealths.splice(segmentIndex, 1);
        
        gameState.score += this.SEGMENT_DESTROY_SCORE;
        updateScoreDisplay();
        this.tentaclesDestroyed++;
        
        if (tentacle.segments.length === 0) {
            this.removeTentacle(enemy.id, tentacle.index);
        }
        
        const tentacles = this.activeTentacles.get(enemy.id);
        if (tentacles && tentacles.length === 0) {
            this.onAllTentaclesDestroyed(enemy);
        }
    },
    
    createSegmentExplosion(x, y, size, enemyType = 'green') {
        const expColor = enemyType === 'blue' ? '#1e90ff' : '#00ff00';
        // SONIDO: Explosión
        if (window.SOUND_SYSTEM) {
            SOUND_SYSTEM.play('tentacle_explosion', 0.5, 0.9 + Math.random() * 0.2);
        }
        if (typeof USE_CANVAS_RENDER !== 'undefined' && USE_CANVAS_RENDER && window.CANVAS_RENDER) {
            CANVAS_RENDER.spawnParticle({ x, y, life: 0.5, size: size * 1.4, color: expColor, shape: 'shockwave' });
            for (let i = 0; i < 10; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (Math.random() * 3 + 1) * 18;
                CANVAS_RENDER.spawnParticle({
                    x, y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    life: 0.68,
                    size: Math.random() * 2.8 + 1.8,
                    drag: 2.0,
                    shape: 'droplet',
                    color: expColor
                });
            }
            return;
        }
        const explosion = document.createElement('div');
        explosion.className = enemyType === 'blue' ? 'explosion blue-explosion' : 'explosion green-explosion';
        explosion.style.cssText = `left:${x}px;top:${y}px;width:${size * 3}px;height:${size * 3}px`;
        document.getElementById('world-container').appendChild(explosion);
        
        for (let i = 0; i < 12; i++) {
            const particle = document.createElement('div');
            particle.className = 'explosion-particle';
            particle.style.cssText = `
                left:${x}px;
                top:${y}px;
                width:${Math.random() * 4 + 2}px;
                height:${Math.random() * 4 + 2}px;
                background-color: ${expColor};
                border-radius: 50%;
            `;
            
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 3 + 1;
            const tx = Math.cos(angle) * speed * 15;
            const ty = Math.sin(angle) * speed * 15;
            
            particle.style.setProperty('--tx', `${tx}px`);
            particle.style.setProperty('--ty', `${ty}px`);
            
            document.getElementById('world-container').appendChild(particle);
            setTimeout(() => particle.remove(), 1200);
        }
        
        setTimeout(() => {
            if (explosion.parentNode) {
                explosion.remove();
            }
        }, 800);
    },
    
    onAllTentaclesDestroyed(enemy) {
        enemy.speedX *= 0.7;
        enemy.speedY *= 0.7;
        
        gameState.score += 1000;
        updateScoreDisplay();
        
        const isBlue = enemy.type === 'blue';
        const notification = document.createElement('div');
        notification.className = 'special-event-notification';
        notification.textContent = isBlue ? '¡BESTIA AZUL DEBILITADA!' : '¡BESTIA DEBILITADA!';
        notification.style.cssText = `
            left:${enemy.x}px;
            top:${enemy.y - 50}px;
            opacity:1;
            color:${isBlue ? '#00c3ff' : '#00ff00'};
            font-size:24px;
        `;
        document.getElementById('world-container').appendChild(notification);
        
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.remove();
                }
            }, 1000);
        }, 2000);
    },
    
    removeTentacle(enemyId, tentacleIndex) {
        const tentacles = this.activeTentacles.get(enemyId);
        if (!tentacles) return;
        
        const tentacle = tentacles.find(t => t.index === tentacleIndex);
        if (!tentacle) return;
        
        tentacle.segments.forEach(segment => {
            if (segment.element && segment.element.parentNode) {
                segment.element.remove();
            }
        });
        
        const index = tentacles.indexOf(tentacle);
        if (index !== -1) {
            tentacles.splice(index, 1);
        }
    },
    
    removeAllTentaclesForEnemy(enemyId) {
        const tentacles = this.activeTentacles.get(enemyId);
        if (!tentacles) return;
        
        tentacles.forEach(tentacle => {
            tentacle.segments.forEach(segment => {
                if (segment.element && segment.element.parentNode) {
                    segment.element.remove();
                }
            });
        });
        
        this.activeTentacles.delete(enemyId);
        
        const enemy = gameState.enemies.find(e => e.id === enemyId);
        if (enemy && enemy.tentacleSlowApplied) {
            enemy.tentacleSlowApplied = false;
            gameState.playerSpeed /= TENTACLE_SYSTEM.GRAB_SLOW_FACTOR;
        }
    },
    
    clearAllTentacles() {
        this.activeTentacles.forEach((tentacles, enemyId) => {
            this.removeAllTentaclesForEnemy(enemyId);
        });
        this.activeTentacles.clear();
        this.tentacleDamageTotal = 0;
        this.tentaclesDestroyed = 0;
    }
};