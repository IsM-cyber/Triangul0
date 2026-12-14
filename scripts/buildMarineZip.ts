import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectMarineZipFiles,
  findMissingMarineZipEntries,
} from './marineZipLogic';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MARINE_DIR = path.join(ROOT_DIR, 'marine-preview');
const OUTPUT_ZIP = path.join(ROOT_DIR, 'ColonialMarine_Preview.zip');

const files = collectMarineZipFiles(MARINE_DIR);
const missing = findMissingMarineZipEntries(files);

if (missing.length > 0) {
  throw new Error(
    `Faltan archivos obligatorios para empacar ColonialMarine_Preview.zip: ${missing.join(', ')}`
  );
}

const pythonScript = `
import json, os, sys, zipfile

payload = json.loads(sys.stdin.read())
marine_dir = payload["marineDir"]
output_zip = payload["outputZip"]
files = payload["files"]

tmp_zip = output_zip + ".tmp"
with zipfile.ZipFile(tmp_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for rel_path in files:
        zf.write(os.path.join(marine_dir, rel_path), rel_path)

with zipfile.ZipFile(tmp_zip, "r") as zf:
    bad = zf.testzip()
    if bad is not None:
        raise RuntimeError(f"Zip corrupto en {bad}")
    names = set(zf.namelist())

os.replace(tmp_zip, output_zip)
print(f"ColonialMarine_Preview.zip listo ({len(names)} archivos independientes de Triangul0)")
`;

execFileSync('python3', ['-c', pythonScript], {
  cwd: ROOT_DIR,
  input: JSON.stringify({ marineDir: MARINE_DIR, outputZip: OUTPUT_ZIP, files }),
  stdio: ['pipe', 'inherit', 'inherit'],
});

if (!fs.existsSync(OUTPUT_ZIP)) {
  throw new Error('No se generó ColonialMarine_Preview.zip');
}
