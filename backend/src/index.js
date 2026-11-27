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
const ALLOWED_ORIGINS = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
  : ['http://localhost:5173', 'http://localhost:5174', 'http://127.0.0.1:5173', 'http://127.0.0.1:5174'];

async function bootstrap() {
  await storage.init();
  pushService.init();

  const app = express();
  app.use(
    cors({
      origin: ALLOWED_ORIGINS,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: ALLOWED_ORIGINS,
      methods: ['GET', 'POST'],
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
