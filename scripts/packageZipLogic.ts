import fs from 'node:fs';
import path from 'node:path';

export const ZIP_EXCLUDED_DIRS = new Set([
  'node_modules',
  'dist',
  '.data',
  '.playwright-cli',
  '.aistudio',
  '.git',
  'build',
  'coverage',
  'marine-preview',
]);

export const REQUIRED_ZIP_ENTRIES = [
  'index.html',
  'server.ts',
  'package.json',
  'public/main.js',
  'src/App.tsx',
  'tabla-maestra/index.html',
  'mapa-codigo/index.html',
  'multijugador/index.html',
] as const;

export function normalizeZipEntryPath(relativePath: string): string {
  return relativePath.split(path.sep).join('/').replace(/^\.\//, '');
}

export function shouldIncludeZipEntry(relativePath: string): boolean {
  const normalized = normalizeZipEntryPath(relativePath);
  if (!normalized) return false;

  const segments = normalized.split('/');
  for (let i = 0; i < segments.length - 1; i++) {
    if (ZIP_EXCLUDED_DIRS.has(segments[i])) {
      return false;
    }
  }

  const baseName = segments[segments.length - 1];
  if (!baseName) return false;
  if (ZIP_EXCLUDED_DIRS.has(baseName)) return false;
  if (baseName === '.env') return false;
  if (baseName.endsWith('.zip') || baseName.endsWith('.log')) return false;

  return true;
}

export function collectPackageZipFiles(rootDir: string): string[] {
  const results: string[] = [];

  function walk(currentDir: string, relPrefix: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!ZIP_EXCLUDED_DIRS.has(entry.name)) {
          walk(path.join(currentDir, entry.name), relPath);
        }
      } else if (entry.isFile() && shouldIncludeZipEntry(relPath)) {
        results.push(relPath);
      }
    }
  }

  walk(rootDir, '');
  return results;
}

export function findMissingRequiredZipEntries(files: readonly string[]): string[] {
  const fileSet = new Set(files.map(normalizeZipEntryPath));
  return REQUIRED_ZIP_ENTRIES.filter((required) => !fileSet.has(required));
}
