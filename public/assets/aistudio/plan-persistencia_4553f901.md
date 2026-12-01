/home/solo/Desktop/rayoK/work/odd/tasks/plan-persistencia.md
# Plan de Acción: Sistema de Persistencia y Usuarios - Triangul0

## 1. Objetivo
Implementar un sistema de cuentas de usuario con persistencia en base de datos que permita mantener la continuidad del mundo explorado (Entropía Inversa/Escalas) y el estado de la partida (guardado manual).

## 2. Arquitectura (Stack Tecnológico)
- **Servidor**: Node.js con Express (Backend).
- **Base de Datos**: MongoDB (Ideal para guardar objetos complejos como el mapa de regiones).
- **Autenticación**: JWT (JSON Web Tokens) para sesiones seguras.
- **Frontend**: Integración en `gameState.js` para hidratar el estado desde la DB.

## 3. Modelo de Datos (Esquema de Usuario)
Cada usuario en la base de datos tendrá:
- **Auth**: `username` y `password` (encriptada con bcrypt).
- **Mundo Persistente (Logros de Exploración)**:
  - `seed`: La semilla aleatoria que generó ese universo.
  - `exploredRegions`: Un diccionario/objeto con las coordenadas y escalas de cada región visitada `{ "0,0": 1.0, "5,-2": 0.4, ... }`.
- **Estado de Partida (Save Slot)**:
  - `currentRun`:
    - `position`: `{ x, y }`
    - `score`: Puntos actuales.
    - `health`: Vidas restantes.
    - `inventory`: Municiones y armas desbloqueadas.
    - `activeTurbo`: Si el Turbo Negro estaba activo al guardar.

## 4. Flujos de Juego

### A. Inicio de Sesión
1. Pantalla de Login/Registro (UI Cyber-style).
2. Al loguear, el servidor devuelve el perfil del usuario.
3. El juego pregunta:
   - **[ CONTINUAR ]**: Carga `exploredRegions` + `currentRun`. El jugador aparece exactamente donde dejó.
   - **[ NUEVA PARTIDA ]**: Mantiene `username` pero genera una nueva `seed` y limpia `exploredRegions` y `currentRun`.

### B. Al Morir (Auto-Save de Mundo)
- Se activa automáticamente.
- Se guarda el estado actual de `exploredRegions` en la DB.
- Se limpia el `currentRun` (el jugador pierde municiones y armas).
- El siguiente inicio será un spawn limpio en `(0,0)` pero en el mismo mundo ya explorado.

### C. Guardar y Salir (ESC)
- Menú de pausa con opción "Guardar y Salir".
- Se envía una "foto" completa del `gameState` al servidor.
- Se confirma el guardado antes de cerrar la sesión.

## 5. Tareas Técnicas
1. **Servidor Express**: Crear la API para `/login`, `/register`, `/save` y `/load`.
2. **Capa de Persistencia**: Configurar MongoDB y los esquemas de datos.
3. **Refactorización de `gameState.js`**: Permitir que el estado inicial sea "inyectado" desde una respuesta JSON del servidor.
4. **UI de Interfaz**: Crear el modal de login y el menú de inicio de sesión sobre el canvas actual.
5. **Seguridad**: Implementar el hasheo de contraseñas y validación de tokens.

---
**Estado del Plan**: DISEÑO COMPLETADO - Pendiente de Implementación.
