import fs from 'node:fs';
import path from 'node:path';
import { buildMapaCodigoHtmlExport } from './mapaCodigoLogic.ts';

const outDir = path.resolve(process.cwd(), 'mapa-codigo');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'index.html');
fs.writeFileSync(outFile, buildMapaCodigoHtmlExport(), 'utf8');
console.log(`[Mapa del Código] Archivo autónomo generado en ${outFile}`);
