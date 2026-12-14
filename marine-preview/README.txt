USCM COLONIAL MARINE — VISTA PREVIA TOP-DOWN (1986)
====================================================
Prototipo independiente de Triangul0.

CÓMO PROBARLO EN TU PC
----------------------
Este proyecto usa módulos JavaScript estándar (<script type="module">), por lo que
no debe abrirse con doble clic como file:// (el navegador bloquea módulos locales).

1. Descomprimí el archivo ColonialMarine_Preview.zip en una carpeta.
2. Abrí una terminal dentro de esa carpeta y ejecutá cualquiera de estos comandos:

   - Con Python 3:
     python3 -m http.server 8080

   - Con Node.js:
     npx serve .

   (También podés usar la extensión "Live Server" de VS Code abriendo index.html).

3. Abrí en tu navegador:
   http://localhost:8080/

CONTROLES
---------
- W A S D / Flechas : Mover al marine (piernas orientadas a la marcha)
- Mouse             : Apuntar torso, cabeza y armas (360°)
- Click izquierdo   : Disparar
- 1 / 2 / 3         : Cambiar arma (M41A Pulse Rifle, M56 Smartgun, M240 Lanzallamas)
- R                 : Recargar
- F                 : Encender / apagar linterna táctica
- C                 : Alternar inclinación Cenital 3D / Cenital 90°
- X                 : Activar / pausar xenomorfos
- M                 : Activar / silenciar audio procedural
- Barra superior    : Cambiar zoom (1× Triangul0, 2× Táctico, 3× Detalle)

ARCHIVOS INCLUIDOS
------------------
- index.html          : Interfaz HUD, importmap y viewport WebGL 3D
- main.js             : Loop principal, controles y síntesis de sonido Web Audio
- marineRenderer.js   : Renderizador Three.js 3D cenital (iluminación, sombras y VFX)
- marineModels3d.js   : Modelos 3D procedurales (Marine, Xenomorfos y LV-426)
- marineTextures3d.js : Texturas PBR y sprites procedurales
- marineLogic.js      : Simulación pura (movimiento, colisiones, armas y Motion Tracker)
- marineLogic.test.ts : Pruebas unitarias de lógica (tsx --test marineLogic.test.ts)
- vendor/             : Módulos locales de Three.js (sin dependencias externas)
