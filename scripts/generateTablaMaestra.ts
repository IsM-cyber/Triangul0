import fs from 'node:fs';
import path from 'node:path';
import { buildStandaloneHtmlExport } from './tablaMaestraLogic.ts';

const outDir = path.resolve(process.cwd(), 'tabla-maestra');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'index.html');
fs.writeFileSync(outFile, buildStandaloneHtmlExport(), 'utf8');
console.log(`[Tabla Maestra] Archivo autónomo generado en ${outFile}`);
