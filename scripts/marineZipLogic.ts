import fs from 'node:fs';
import path from 'node:path';

export const MARINE_ZIP_EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.playwright-cli',
]);

export const REQUIRED_MARINE_ZIP_ENTRIES = [
  'index.html',
  'main.js',
  'marineRenderer.js',
  'marineLogic.js',
  'marineLogic.test.ts',
  'README.txt',
] as const;

export function shouldIncludeMarineZipEntry(relativePath: string): boolean {
  const normalized = relativePath.split(path.sep).join('/').replace(/^\.\//, '');
  if (!normalized) return false;

  const segments = normalized.split('/');
  for (let i = 0; i < segments.length - 1; i++) {
    if (MARINE_ZIP_EXCLUDED_DIRS.has(segments[i])) {
      return false;
    }
  }

  const baseName = segments[segments.length - 1];
  if (!baseName) return false;
  if (baseName === '.DS_Store') return false;
  if (baseName.endsWith('.zip') || baseName.endsWith('.log')) return false;

  return true;
}

export function collectMarineZipFiles(marineDir: string): string[] {
  const results: string[] = [];

  function walk(currentDir: string, relPrefix: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!MARINE_ZIP_EXCLUDED_DIRS.has(entry.name)) {
          walk(path.join(currentDir, entry.name), relPath);
        }
      } else if (entry.isFile() && shouldIncludeMarineZipEntry(relPath)) {
        results.push(relPath);
      }
    }
  }

  walk(marineDir, '');
  return results;
}

export function findMissingMarineZipEntries(files: readonly string[]): string[] {
  const fileSet = new Set(
    files.map((item) => item.split(path.sep).join('/').replace(/^\.\//, ''))
  );
  return REQUIRED_MARINE_ZIP_ENTRIES.filter((required) => !fileSet.has(required));
}
