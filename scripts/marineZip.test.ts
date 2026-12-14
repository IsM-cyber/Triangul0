import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectMarineZipFiles,
  findMissingMarineZipEntries,
  shouldIncludeMarineZipEntry,
} from './marineZipLogic';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MARINE_DIR = path.join(ROOT_DIR, 'marine-preview');

test('shouldIncludeMarineZipEntry incluye archivos del prototipo y excluye artefactos', () => {
  assert.equal(shouldIncludeMarineZipEntry('index.html'), true);
  assert.equal(shouldIncludeMarineZipEntry('main.js'), true);
  assert.equal(shouldIncludeMarineZipEntry('marineRenderer.js'), true);
  assert.equal(shouldIncludeMarineZipEntry('marineLogic.js'), true);
  assert.equal(shouldIncludeMarineZipEntry('README.txt'), true);

  assert.equal(shouldIncludeMarineZipEntry('.DS_Store'), false);
  assert.equal(shouldIncludeMarineZipEntry('ColonialMarine_Preview.zip'), false);
  assert.equal(shouldIncludeMarineZipEntry('debug.log'), false);
});

test('collectMarineZipFiles contiene todos los archivos obligatorios del prototipo independiente', () => {
  const files = collectMarineZipFiles(MARINE_DIR);
  const missing = findMissingMarineZipEntries(files);
  assert.deepEqual(missing, []);
});

test('ColonialMarine_Preview.zip en disco es íntegro, autónomo (./main.js) y sin archivos de Triangul0', () => {
  const zipPath = path.join(ROOT_DIR, 'ColonialMarine_Preview.zip');
  assert.equal(fs.existsSync(zipPath), true);

  const inspectJson = execFileSync(
    'python3',
    [
      '-c',
      `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    bad = z.testzip()
    html = z.read('index.html').decode('utf-8')
    print(json.dumps({'bad': bad, 'names': z.namelist(), 'html': html}))
      `.trim(),
      zipPath,
    ],
    { encoding: 'utf8' }
  );

  const parsed = JSON.parse(inspectJson) as {
    bad: string | null;
    names: string[];
    html: string;
  };

  assert.equal(parsed.bad, null);
  assert.deepEqual(findMissingMarineZipEntries(parsed.names), []);
  assert.ok(parsed.html.includes('src="./main.js"'));
  assert.equal(parsed.html.includes('src="/marine-preview/main.js"'), false);

  const forbiddenPrefixes = ['public/', 'src/', 'tabla-maestra/', 'mapa-codigo/', 'multijugador/'];
  for (const name of parsed.names) {
    for (const prefix of forbiddenPrefixes) {
      assert.equal(name.startsWith(prefix), false, `No debe incluir archivos de Triangul0: ${name}`);
    }
    assert.notEqual(name, 'server.ts');
    assert.notEqual(name, 'Triangul0.zip');
  }
});
