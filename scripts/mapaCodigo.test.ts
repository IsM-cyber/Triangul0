import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CODE_FILES, CODE_LAYERS, LIFECYCLE_FLOWS, QUICK_CHANGE_GUIDE } from './mapaCodigoData.ts';
import {
  buildMapaCodigoHtmlExport,
  computeCodeSummary,
  filterCodeFiles,
  filterQuickChangeTargets,
  groupFilesByFolder,
} from './mapaCodigoLogic.ts';

test('CODE_FILES covers all 4 architectural layers and matches real files on disk', () => {
  const layerIds = new Set(CODE_FILES.map((f) => f.layer));
  for (const layer of CODE_LAYERS) {
    assert.ok(layerIds.has(layer.id), `Missing layer ${layer.id}`);
  }
  assert.ok(CODE_FILES.length >= 25);
  assert.ok(LIFECYCLE_FLOWS.length === 3);
  assert.ok(QUICK_CHANGE_GUIDE.length >= 6);

  for (const entry of CODE_FILES) {
    assert.ok(entry.blocks.length >= 1, `${entry.path} must have at least one block`);
    if (!entry.path.includes('+')) {
      const full = path.resolve(process.cwd(), entry.path);
      assert.ok(fs.existsSync(full), `File listed in mapaCodigoData does not exist: ${entry.path}`);
    }
  }
});

test('filterCodeFiles and filterQuickChangeTargets perform accent-insensitive search across symbols and blocks', () => {
  const coreOnly = filterCodeFiles(CODE_FILES, 'core-engine', '');
  assert.ok(coreOnly.some((f) => f.id === 'public_gameFunctions_js'));
  assert.equal(coreOnly.some((f) => f.id === 'src_server_app_ts'), false);

  const shipHits = filterCodeFiles(CODE_FILES, 'all', 'flotacion');
  assert.ok(shipHits.some((f) => f.id === 'public_shipEffectsLogic_js'));
  assert.ok(shipHits.some((f) => f.id === 'public_gameFunctions_js'));

  const guideHits = filterQuickChangeTargets(QUICK_CHANGE_GUIDE, 'bazooka');
  assert.ok(guideHits.some((g) => g.id === 'chg_weapons'));
});

test('groupFilesByFolder and computeCodeSummary aggregate folders and block totals accurately', () => {
  const groups = groupFilesByFolder(CODE_FILES);
  assert.ok(groups.some((g) => g.folder === 'public/'));
  assert.ok(groups.some((g) => g.folder === 'src/server/'));

  const summary = computeCodeSummary(CODE_FILES);
  assert.equal(summary.totalEntries, CODE_FILES.length);
  assert.ok(summary.totalBlocks > 60);
  assert.ok(summary.totalLines > 20000);
});

test('buildMapaCodigoHtmlExport builds offline-ready standalone HTML without game runtime scripts', () => {
  const html = buildMapaCodigoHtmlExport();
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('Triangul0 · Mapa Completo del Código'));
  assert.ok(html.includes('Triangul0_Mapa_Codigo.html'));
  assert.ok(html.includes('public/gameFunctions.js'));
  assert.ok(html.includes('public/shipEffectsLogic.js'));
  assert.ok(html.includes('src/shared/saveRules.ts'));
  assert.equal(html.includes('<script src="/weaponSystem.js'), false);
  assert.equal(html.includes('<script type="module"'), false);
});
