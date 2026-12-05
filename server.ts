import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './src/server/app.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';

  const sendZipIfPresent = (_req: express.Request, res: express.Response) => {
    const zipPath = path.resolve(__dirname, 'Triangul0.zip');
    if (fs.existsSync(zipPath)) {
      res.download(zipPath, 'Triangul0.zip');
    } else {
      res.status(404).send('Archivo Triangul0.zip no encontrado');
    }
  };
  app.get(['/Triangul0.zip', '/triangul0.zip'], sendZipIfPresent);

  if (!isProd) {
    app.get(['/tabla-maestra', '/tabla-maestra/'], (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'tabla-maestra', 'index.html'));
    });
    app.use((req, _res, next) => {
      if (req.path === '/juego') {
        req.url = '/index.html';
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.get(['/tabla-maestra', '/tabla-maestra/'], (_req, res) => {
      const tablaPath = path.join(distDir, 'tabla-maestra', 'index.html');
      if (fs.existsSync(tablaPath)) {
        res.sendFile(tablaPath);
      } else {
        res.status(404).send('Tabla Maestra build not found');
      }
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const gamePath = path.join(distDir, 'index.html');
      if (fs.existsSync(gamePath)) {
        res.sendFile(gamePath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Triangul0] Servidor escuchando en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Triangul0] Error al iniciar servidor:', err);
  process.exit(1);
});
