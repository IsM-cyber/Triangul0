import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './src/server/app.ts';
import { attachRoomWebSocketServer, RoomManager } from './src/server/rooms.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer(): Promise<void> {
  const roomManager = new RoomManager();
  const app = createApiApp(roomManager);
  const httpServer = http.createServer(app);
  attachRoomWebSocketServer(httpServer, roomManager);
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

  const sendMarineZipIfPresent = (_req: express.Request, res: express.Response) => {
    const marineZipPath = path.resolve(__dirname, 'ColonialMarine_Preview.zip');
    if (fs.existsSync(marineZipPath)) {
      res.download(marineZipPath, 'ColonialMarine_Preview.zip');
    } else {
      res.status(404).send('Archivo ColonialMarine_Preview.zip no encontrado');
    }
  };
  app.get(
    ['/ColonialMarine_Preview.zip', '/marine-preview.zip', '/marine-preview/download'],
    sendMarineZipIfPresent
  );

  const resolveDistOrRootFile = (...segments: string[]) => {
    const distCandidate = path.resolve(__dirname, 'dist', ...segments);
    if (fs.existsSync(distCandidate)) {
      return distCandidate;
    }
    return path.resolve(__dirname, ...segments);
  };

  const sendMapaDownload = (_req: express.Request, res: express.Response) => {
    const mapaPath = isProd
      ? resolveDistOrRootFile('mapa-codigo', 'index.html')
      : path.resolve(__dirname, 'mapa-codigo', 'index.html');
    if (fs.existsSync(mapaPath)) {
      res.download(mapaPath, 'Triangul0_Mapa_Codigo.html');
    } else {
      res.status(404).send('Archivo Triangul0_Mapa_Codigo.html no encontrado');
    }
  };
  app.get(
    ['/Triangul0_Mapa_Codigo.html', '/mapa-codigo/download', '/mapa-codigo.html'],
    sendMapaDownload
  );

  const sendMultijugadorDownload = (_req: express.Request, res: express.Response) => {
    const mpPath = isProd
      ? resolveDistOrRootFile('multijugador', 'index.html')
      : path.resolve(__dirname, 'multijugador', 'index.html');
    if (fs.existsSync(mpPath)) {
      res.download(mpPath, 'Triangul0_Multijugador.html');
    } else {
      res.status(404).send('Archivo Triangul0_Multijugador.html no encontrado');
    }
  };
  app.get(
    ['/Triangul0_Multijugador.html', '/multijugador/download', '/multijugador.html'],
    sendMultijugadorDownload
  );

  if (!isProd) {
    app.get(['/tabla-maestra', '/tabla-maestra/'], (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'tabla-maestra', 'index.html'));
    });
    app.get(['/mapa-codigo', '/mapa-codigo/'], (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'mapa-codigo', 'index.html'));
    });
    app.get(['/multijugador', '/multijugador/'], (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'multijugador', 'index.html'));
    });
    app.get(['/marine-preview', '/marine-preview/'], (req, res) => {
      if (req.path === '/marine-preview') {
        res.redirect(301, '/marine-preview/');
        return;
      }
      res.sendFile(path.resolve(__dirname, 'marine-preview', 'index.html'));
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
    app.get(['/mapa-codigo', '/mapa-codigo/'], (_req, res) => {
      const mapaPath = path.join(distDir, 'mapa-codigo', 'index.html');
      if (fs.existsSync(mapaPath)) {
        res.sendFile(mapaPath);
      } else {
        res.status(404).send('Mapa del Código build not found');
      }
    });
    app.get(['/multijugador', '/multijugador/'], (_req, res) => {
      const mpPath = path.join(distDir, 'multijugador', 'index.html');
      if (fs.existsSync(mpPath)) {
        res.sendFile(mpPath);
      } else {
        res.status(404).send('Blueprint Multijugador build not found');
      }
    });
    app.get(['/marine-preview', '/marine-preview/'], (req, res) => {
      if (req.path === '/marine-preview') {
        res.redirect(301, '/marine-preview/');
        return;
      }
      const previewPath = path.join(distDir, 'marine-preview', 'index.html');
      if (fs.existsSync(previewPath)) {
        res.sendFile(previewPath);
      } else {
        res.status(404).send('Colonial Marine Preview build not found');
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

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Triangul0] Servidor escuchando en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Triangul0] Error al iniciar servidor:', err);
  process.exit(1);
});
