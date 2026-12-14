import fs from 'node:fs';
import path from 'node:path';
import { buildMultijugadorHtmlExport } from './multijugadorPlanLogic.ts';

const outDir = path.resolve(process.cwd(), 'multijugador');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'index.html');
fs.writeFileSync(outFile, buildMultijugadorHtmlExport(), 'utf8');
console.log(`[Blueprint Multijugador] Archivo autónomo generado en ${outFile}`);
