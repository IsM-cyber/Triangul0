// ========== SISTEMA DE VERIFICACIÓN DE SUPERPOSICIÓN ==========
const obstacleGrid = {
    cellSize: 60,
    grid: new Map(),
    
    clear() {
        this.grid.clear();
    },
    
    getCellKey(x, y) {
        const cellX = Math.floor(x / this.cellSize);
        const cellY = Math.floor(y / this.cellSize);
        return `${cellX},${cellY}`;
    },
    
    maxCellSpan: 24,

    addObstacle(obstacle) {
        if (!obstacle) return;
        const x = Number(obstacle.x);
        const y = Number(obstacle.y);
        const w = Number(obstacle.width);
        const h = Number(obstacle.height);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
            return;
        }
        const left = x - w / 2;
        const right = x + w / 2;
        const top = y - h / 2;
        const bottom = y + h / 2;
        
        const startCellX = Math.floor(left / this.cellSize);
        const endCellX = Math.min(startCellX + this.maxCellSpan, Math.floor(right / this.cellSize));
        const startCellY = Math.floor(top / this.cellSize);
        const endCellY = Math.min(startCellY + this.maxCellSpan, Math.floor(bottom / this.cellSize));
        
        for (let cellX = startCellX; cellX <= endCellX; cellX++) {
            for (let cellY = startCellY; cellY <= endCellY; cellY++) {
                const key = `${cellX},${cellY}`;
                if (!this.grid.has(key)) {
                    this.grid.set(key, []);
                }
                this.grid.get(key).push(obstacle);
            }
        }
    },

    // Devuelve los obstáculos en las celdas alrededor de un punto (radio en px).
    // Reemplaza el barrido completo O(N) por una búsqueda en celdas vecinas.
    getNearbyObstacles(x, y, radius, out) {
        const result = Array.isArray(out) ? out : [];
        result.length = 0;
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) return result;
        const safeRadius = Math.max(0, Math.min(radius, this.cellSize * this.maxCellSpan));
        const minCellX = Math.floor((x - safeRadius) / this.cellSize);
        const maxCellX = Math.floor((x + safeRadius) / this.cellSize);
        const minCellY = Math.floor((y - safeRadius) / this.cellSize);
        const maxCellY = Math.floor((y + safeRadius) / this.cellSize);
        
        for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
            for (let cellY = minCellY; cellY <= maxCellY; cellY++) {
                const cell = this.grid.get(`${cellX},${cellY}`);
                if (cell) {
                    for (let i = 0; i < cell.length; i++) {
                        result.push(cell[i]);
                    }
                }
            }
        }
        return result;
    },

    // Verifica si un punto está dentro de un obstáculo negro
    isBlocked(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
        const minCellX = Math.floor((x - 5) / this.cellSize);
        const maxCellX = Math.floor((x + 5) / this.cellSize);
        const minCellY = Math.floor((y - 5) / this.cellSize);
        const maxCellY = Math.floor((y + 5) / this.cellSize);
        
        for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
            for (let cellY = minCellY; cellY <= maxCellY; cellY++) {
                const cell = this.grid.get(`${cellX},${cellY}`);
                if (cell) {
                    for (let i = 0; i < cell.length; i++) {
                        const obs = cell[i];
                        if (obs.isBlack && x >= obs.left && x <= obs.right && y >= obs.top && y <= obs.bottom) {
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    },

    // Elimina un obstáculo del grid (necesario cuando se destruye un brick)
    removeObstacle(obstacle) {
        if (!obstacle) return;
        const x = Number(obstacle.x);
        const y = Number(obstacle.y);
        const w = Number(obstacle.width);
        const h = Number(obstacle.height);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
            return;
        }
        const left = x - w / 2;
        const right = x + w / 2;
        const top = y - h / 2;
        const bottom = y + h / 2;
        
        const startCellX = Math.floor(left / this.cellSize);
        const endCellX = Math.min(startCellX + this.maxCellSpan, Math.floor(right / this.cellSize));
        const startCellY = Math.floor(top / this.cellSize);
        const endCellY = Math.min(startCellY + this.maxCellSpan, Math.floor(bottom / this.cellSize));
        
        for (let cellX = startCellX; cellX <= endCellX; cellX++) {
            for (let cellY = startCellY; cellY <= endCellY; cellY++) {
                const key = `${cellX},${cellY}`;
                const cell = this.grid.get(key);
                if (cell) {
                    const idx = cell.indexOf(obstacle);
                    if (idx !== -1) {
                        cell.splice(idx, 1);
                    }
                }
            }
        }
    }
};