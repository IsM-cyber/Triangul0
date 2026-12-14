import test from 'node:test';
import assert from 'node:assert/strict';
import { MULTIPLAYER_MODES, ROADMAP_TASKS } from './multijugadorPlanData.ts';
import {
  buildMultijugadorHtmlExport,
  computeRoadmapStats,
  filterRoadmapTasks,
  toggleTaskChecked,
} from './multijugadorPlanLogic.ts';

test('filterRoadmapTasks filters by phase cleanly', () => {
  const all = filterRoadmapTasks(ROADMAP_TASKS, 'all');
  assert.equal(all.length, ROADMAP_TASKS.length);

  const p0 = filterRoadmapTasks(ROADMAP_TASKS, 'phase-0');
  assert.ok(p0.length >= 2);
  assert.ok(p0.every((t) => t.phase === 'phase-0'));
});

test('toggleTaskChecked and computeRoadmapStats track progress accurately', () => {
  let checked = new Set<string>();
  const firstId = ROADMAP_TASKS[0].id;
  checked = toggleTaskChecked(checked, firstId);
  assert.equal(checked.has(firstId), true);

  const stats = computeRoadmapStats(ROADMAP_TASKS, checked);
  assert.equal(stats.completed, 1);
  assert.equal(stats.total, ROADMAP_TASKS.length);
  assert.ok(stats.percent > 0 && stats.percent < 100);

  checked = toggleTaskChecked(checked, firstId);
  assert.equal(checked.has(firstId), false);
});

test('buildMultijugadorHtmlExport produces standalone offline HTML without game runtime dependencies', () => {
  const html = buildMultijugadorHtmlExport();
  assert.ok(html.includes('<!doctype html>'));
  assert.ok(html.includes('Triangul0 · Blueprint Multijugador'));
  assert.ok(html.includes('Cooperativo por Salas'));
  assert.equal(html.includes('<script src="/weaponSystem.js'), false);
  assert.equal(html.includes('<script type="module"'), false);
  assert.equal(html.includes('/src/main.tsx'), false);
  assert.ok(MULTIPLAYER_MODES.some((m) => m.recommended));
});
