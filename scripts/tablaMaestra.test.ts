import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_ITEMS, MATRICES } from './tablaMaestraData.ts';
import {
  buildStandaloneHtmlExport,
  computeBlueBeastPreviewFactor,
  countMatrixTones,
  filterCatalogItems,
  getMatrixCell,
  interpolateWorldColor,
  simulateRegionScale,
} from './tablaMaestraLogic.ts';

test('filterCatalogItems filters by category and accent-insensitive query', () => {
  const weapons = filterCatalogItems(CATALOG_ITEMS, 'weapons', '');
  assert.equal(weapons.length, 7);

  const blueHits = filterCatalogItems(CATALOG_ITEMS, 'all', 'acido');
  assert.ok(blueHits.some((item) => item.id === 'sub_acid_spit'));
  assert.ok(blueHits.some((item) => item.id === 'enemy_blue'));

  const empty = filterCatalogItems(CATALOG_ITEMS, 'enemies', 'xyznonexistent');
  assert.equal(empty.length, 0);
});

test('getMatrixCell resolves sniper vs brick wall and contact vs blue aura', () => {
  const weaponsMatrix = MATRICES.find((m) => m.id === 'weapons_targets');
  assert.ok(weaponsMatrix);

  const sniperBrick = getMatrixCell(weaponsMatrix, 'w4', 'c_brick');
  assert.ok(sniperBrick);
  assert.equal(sniperBrick.tone, 'bypass');

  const contactAura = getMatrixCell(weaponsMatrix, 'w0', 'c_blue_aura');
  assert.ok(contactAura);
  assert.equal(contactAura.tone, 'control');

  const tones = countMatrixTones(weaponsMatrix);
  assert.equal(tones.gap, 2);
});

test('simulateRegionScale computes direct entropy and decompression bounds accurately', () => {
  const d0 = simulateRegionScale(0, 'direct', 2.5, 0);
  assert.equal(d0.scaleFactor, 1);
  assert.equal(d0.backgroundHex, '#16213e');

  const d4 = simulateRegionScale(4, 'direct', 2.5, 32);
  assert.equal(d4.scaleFactor, 3);
  assert.equal(d4.backgroundHex, '#e94560');
  assert.deepEqual(d4.blackSizeRangePx, [90, 225]);

  const decompFar = simulateRegionScale(100, 'decompression', 2.5, 10);
  assert.equal(decompFar.distance, 32);
  assert.ok(decompFar.scaleFactor >= 0.4 && decompFar.scaleFactor < 2.5);
  assert.equal(interpolateWorldColor(0), '#16213e');
  assert.equal(interpolateWorldColor(99), '#e94560');
});

test('computeBlueBeastPreviewFactor matches blue beast aura tiers', () => {
  assert.equal(computeBlueBeastPreviewFactor(0), 1.0);
  assert.equal(computeBlueBeastPreviewFactor(1), 0.52);
  assert.equal(computeBlueBeastPreviewFactor(2), 0.36);
  assert.equal(computeBlueBeastPreviewFactor(5), 0.36);
});

test('buildStandaloneHtmlExport generates offline-ready dark mode HTML without module or game scripts', () => {
  const html = buildStandaloneHtmlExport();
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('Triangul0 · Tabla Maestra de Interacciones'));
  assert.ok(html.includes('--bg: #0b1120'));
  assert.equal(html.includes('href="/juego"'), false);
  assert.equal(html.includes('type="module"'), false);
  assert.equal(html.includes('main.tsx'), false);
  assert.equal(html.includes('weaponSystem.js'), false);
  assert.equal(html.includes('gameFunctions.js'), false);
  assert.equal(html.includes('PersistenceShell'), false);
  assert.ok(html.includes('Bestia Violeta'));
  assert.ok(html.includes('Base Inicial de Recarga'));
  assert.ok(html.includes('followPlayer'));
  assert.ok(html.includes('esfera radial magenta-púrpura'));
  assert.ok(html.includes('Alineación Punta / Fogonazos'));
  assert.ok(html.includes('Nave, Casco y Propulsión'));
  assert.ok(html.includes('cabina celeste'));
  assert.ok(html.includes('IDLE_40739431'));
  assert.ok(CATALOG_ITEMS.some((item) => item.id === 'enemy_violet'));
  assert.ok(CATALOG_ITEMS.some((item) => item.id === 'world_home_base'));
});
