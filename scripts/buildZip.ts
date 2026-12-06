import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  collectPackageZipFiles,
  findMissingRequiredZipEntries,
} from './packageZipLogic';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const OUTPUT_ZIP = path.join(ROOT_DIR, 'Triangul0.zip');

const files = collectPackageZipFiles(ROOT_DIR);
const missing = findMissingRequiredZipEntries(files);

if (missing.length > 0) {
  throw new Error(
    `Faltan archivos obligatorios para empacar Triangul0.zip: ${missing.join(', ')}`
  );
}

const pythonScript = `
import json, os, sys, zipfile

payload = json.loads(sys.stdin.read())
root_dir = payload["rootDir"]
output_zip = payload["outputZip"]
files = payload["files"]

tmp_zip = output_zip + ".tmp"
with zipfile.ZipFile(tmp_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for rel_path in files:
        zf.write(os.path.join(root_dir, rel_path), rel_path)

with zipfile.ZipFile(tmp_zip, "r") as zf:
    bad = zf.testzip()
    if bad is not None:
        raise RuntimeError(f"Zip corrupto en {bad}")
    names = set(zf.namelist())

os.replace(tmp_zip, output_zip)
print(f"Triangul0.zip listo ({len(names)} archivos, incluye juego, tabla-maestra y mapa-codigo)")
`;

execFileSync('python3', ['-c', pythonScript], {
  cwd: ROOT_DIR,
  input: JSON.stringify({ rootDir: ROOT_DIR, outputZip: OUTPUT_ZIP, files }),
  stdio: ['pipe', 'inherit', 'inherit'],
});

if (!fs.existsSync(OUTPUT_ZIP)) {
  throw new Error('No se generó Triangul0.zip');
}
