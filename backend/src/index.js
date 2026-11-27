import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { storage } from './services/storage.js';
import { pushService } from './services/pushService.js';
import { apiRouter } from './routes/api.js';
import { registerSocketHandlers } from './socket/handlers.js';

const PORT = Number(process.env.PORT || 4000);
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'https://buildthon-maps-frontend.vercel.app',
  'https://buildthon-maps-frontend-jker4485-7969.vercel.app',
  'https://buildthon-ambulance-pwa.vercel.app',
  'https://buildthon-ambulance-pwa-jker4485-7969.vercel.app',
];

const ENV_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : [];

const ALLOW_ALL_ORIGINS = ENV_ORIGINS.includes('*');
const ALLOWED_ORIGINS = new Set([...DEFAULT_ALLOWED_ORIGINS, ...ENV_ORIGINS]);
const VERCEL_PREVIEW_PATTERN = /^https:\/\/buildthon-(maps-frontend|ambulance-pwa)(-[a-z0-9-]+)?\.vercel\.app$/;

function corsOriginValidator(origin, callback) {
  // Allow non-browser clients (curl, healthchecks, server-to-server)
  if (!origin || ALLOW_ALL_ORIGINS) {
    return callback(null, true);
  }
  if (ALLOWED_ORIGINS.has(origin) || VERCEL_PREVIEW_PATTERN.test(origin)) {
    return callback(null, true);
  }
  return callback(new Error(`Origin ${origin} not allowed by CORS`));
}

async function bootstrap() {
  await storage.init();
  pushService.init();

  const app = express();
  app.use(
    cors({
      origin: corsOriginValidator,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: corsOriginValidator,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  registerSocketHandlers(io);

  // Periodically prune expired rate-limit entries and stale offline ambulances
  const cleanupTimer = setInterval(() => {
    const changed = storage.pruneStaleEntries();
    if (changed) {
      io.emit('ambulances:update', storage.getActiveAmbulances());
    }
  }, 30_000);
  cleanupTimer.unref();

  server.listen(PORT, () => {
    console.log(`[Server] Ambulance Proximity Backend running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
