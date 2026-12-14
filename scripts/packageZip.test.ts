import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectPackageZipFiles,
  findMissingRequiredZipEntries,
  shouldIncludeZipEntry,
} from './packageZipLogic';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

test('shouldIncludeZipEntry incluye juego, tabla-maestra y mapa-codigo pero excluye artefactos temporales', () => {
  assert.equal(shouldIncludeZipEntry('index.html'), true);
  assert.equal(shouldIncludeZipEntry('public/main.js'), true);
  assert.equal(shouldIncludeZipEntry('src/App.tsx'), true);
  assert.equal(shouldIncludeZipEntry('tabla-maestra/index.html'), true);
  assert.equal(shouldIncludeZipEntry('mapa-codigo/index.html'), true);
  assert.equal(shouldIncludeZipEntry('.env.example'), true);

  assert.equal(shouldIncludeZipEntry('.env'), false);
  assert.equal(shouldIncludeZipEntry('Triangul0.zip'), false);
  assert.equal(shouldIncludeZipEntry('node_modules/vite/index.js'), false);
  assert.equal(shouldIncludeZipEntry('.playwright-cli/snap.png'), false);
  assert.equal(shouldIncludeZipEntry('.data/users.json'), false);
  assert.equal(shouldIncludeZipEntry('dist/index.html'), false);
  assert.equal(shouldIncludeZipEntry('server.log'), false);
  assert.equal(shouldIncludeZipEntry('marine-preview/index.html'), false);
});

test('collectPackageZipFiles contiene todos los archivos obligatorios (juego + tabla-maestra + mapa-codigo)', () => {
  const files = collectPackageZipFiles(ROOT_DIR);
  const missing = findMissingRequiredZipEntries(files);
  assert.deepEqual(missing, []);
});

test('Triangul0.zip en disco existe y contiene juego, tabla-maestra y mapa-codigo', () => {
  const zipPath = path.join(ROOT_DIR, 'Triangul0.zip');
  assert.equal(fs.existsSync(zipPath), true);

  const listJson = execFileSync(
    'python3',
    [
      '-c',
      'import json, sys, zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps(z.namelist()))',
      zipPath,
    ],
    { encoding: 'utf8' }
  );

  const entries = JSON.parse(listJson) as string[];
  const missing = findMissingRequiredZipEntries(entries);
  assert.deepEqual(missing, []);
});
