import { Router } from 'express';
import { storage } from '../services/storage.js';
import { pushService } from '../services/pushService.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'maps-ambulance-backend',
    timestamp: new Date().toISOString(),
    ...storage.getStatus(),
  });
});

/**
 * GET /api/ambulances
 * Returns all currently ON-DUTY ambulances for rendering map markers.
 */
apiRouter.get('/ambulances', (_req, res) => {
  const ambulances = storage.getActiveAmbulances();
  res.json({
    count: ambulances.length,
    ambulances,
  });
});

/**
 * GET /api/push/vapid-public-key
 * Provides the VAPID public key needed by the browser Service Worker PushManager.
 */
apiRouter.get('/push/vapid-public-key', (_req, res) => {
  res.json({
    publicKey: pushService.getPublicKey(),
  });
});

/**
 * POST /api/push/subscribe
 * Registers a user's browser PushSubscription for background alerts.
 */
apiRouter.post('/push/subscribe', async (req, res) => {
  const { userId, subscription } = req.body || {};

  if (!userId || !subscription?.endpoint) {
    return res.status(400).json({
      error: 'Both userId and a valid Web Push subscription are required.',
    });
  }

  await storage.savePushSubscription(userId, subscription);
  return res.status(201).json({ ok: true, userId });
});

/**
 * POST /api/push/unsubscribe
 * Removes a user's browser PushSubscription.
 */
apiRouter.post('/push/unsubscribe', async (req, res) => {
  const { userId } = req.body || {};
  if (!userId) {
    return res.status(400).json({ error: 'userId is required.' });
  }

  await storage.removePushSubscription(userId);
  return res.json({ ok: true });
});

/**
 * GET /api/alerts/recent
 * Returns recent triggered proximity alerts (for debugging / monitoring).
 */
apiRouter.get('/alerts/recent', (_req, res) => {
  res.json({
    alerts: storage.getRecentAlerts(25),
  });
});
