import Redis from 'ioredis';
import admin from 'firebase-admin';

const ALERT_TTL_MS = 5 * 60 * 1000; // 5 minutes rate-limit window

/**
 * Unified storage service providing:
 * 1. Rate-limit & ephemeral state via Redis (with automatic in-memory fallback).
 * 2. Durable alert logs & push subscriptions via Firebase Firestore (with in-memory fallback).
 */
class StorageService {
  constructor() {
    this.redis = null;
    this.redisReady = false;
    this.firestore = null;
    this.firestoreReady = false;

    // In-memory fallbacks for local/dev mode
    this.memoryRateLimits = new Map(); // key -> expiresAt timestamp
    this.memoryPushSubs = new Map(); // userId -> PushSubscription JSON
    this.memoryAlertLogs = []; // recent alert events
    this.users = new Map(); // userId -> { userId, socketId, lat, lng, updatedAt }
    this.ambulances = new Map(); // ambulanceId -> { ambulanceId, name, socketId, lat, lng, heading, speed, onDuty, updatedAt }
  }

  async init() {
    await this._initRedis();
    await this._initFirestore();
  }

  async _initRedis() {
    const redisUrl = process.env.REDIS_URL?.trim();
    if (!redisUrl) {
      console.log('[Storage] REDIS_URL not set — using in-memory store for rate limiting.');
      return;
    }

    try {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
        retryStrategy: (times) => (times > 3 ? null : Math.min(times * 250, 1000)),
      });

      this.redis.on('error', (err) => {
        if (this.redisReady) {
          console.warn('[Storage] Redis error, falling back to memory:', err.message);
        }
        this.redisReady = false;
      });

      await this.redis.connect();
      await this.redis.ping();
      this.redisReady = true;
      console.log('[Storage] Connected to Redis.');
    } catch (err) {
      console.warn('[Storage] Redis unavailable, using in-memory fallback:', err.message);
      this.redisReady = false;
      if (this.redis) {
        this.redis.disconnect();
        this.redis = null;
      }
    }
  }

  async _initFirestore() {
    const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    const projectId = process.env.FIREBASE_PROJECT_ID?.trim();

    if (!rawJson && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      console.log('[Storage] Firebase credentials not set — using in-memory store for Firestore logs.');
      return;
    }

    try {
      if (!admin.apps.length) {
        if (rawJson) {
          const serviceAccount = JSON.parse(rawJson);
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            projectId: projectId || serviceAccount.project_id,
          });
        } else {
          admin.initializeApp({
            credential: admin.credential.applicationDefault(),
            ...(projectId ? { projectId } : {}),
          });
        }
      }
      this.firestore = admin.firestore();
      this.firestoreReady = true;
      console.log('[Storage] Connected to Firebase Firestore.');
    } catch (err) {
      console.warn('[Storage] Firebase Firestore unavailable, using in-memory fallback:', err.message);
      this.firestoreReady = false;
    }
  }

  /**
   * Atomically checks and acquires the 5-minute alert rate-limit lock
   * for a given (userId, ambulanceId) pair.
   *
   * @param {string} userId
   * @param {string} ambulanceId
   * @returns {Promise<boolean>} true if alert is allowed, false if rate-limited
   */
  async tryAcquireAlertLock(userId, ambulanceId) {
    const key = `alert:ratelimit:${userId}:${ambulanceId}`;

    if (this.redisReady && this.redis) {
      try {
        const result = await this.redis.set(key, Date.now().toString(), 'PX', ALERT_TTL_MS, 'NX');
        return result === 'OK';
      } catch (err) {
        console.warn('[Storage] Redis rate-limit check failed, using memory:', err.message);
      }
    }

    const now = Date.now();
    const expiresAt = this.memoryRateLimits.get(key);
    if (expiresAt && expiresAt > now) {
      return false;
    }

    this.memoryRateLimits.set(key, now + ALERT_TTL_MS);
    return true;
  }

  async savePushSubscription(userId, subscription) {
    if (!userId || !subscription?.endpoint) return;
    this.memoryPushSubs.set(userId, subscription);

    if (this.firestoreReady && this.firestore) {
      try {
        await this.firestore.collection('push_subscriptions').doc(userId).set({
          userId,
          subscription,
          updatedAt: Date.now(),
        });
      } catch (err) {
        console.warn('[Storage] Failed to persist push subscription to Firestore:', err.message);
      }
    }
  }

  async removePushSubscription(userId) {
    if (!userId) return;
    this.memoryPushSubs.delete(userId);

    if (this.firestoreReady && this.firestore) {
      try {
        await this.firestore.collection('push_subscriptions').doc(userId).delete();
      } catch (err) {
        console.warn('[Storage] Failed to remove push subscription from Firestore:', err.message);
      }
    }
  }

  getPushSubscription(userId) {
    return this.memoryPushSubs.get(userId) || null;
  }

  async logAlert(alertEvent) {
    this.memoryAlertLogs.unshift(alertEvent);
    if (this.memoryAlertLogs.length > 100) {
      this.memoryAlertLogs.length = 100;
    }

    if (this.firestoreReady && this.firestore) {
      try {
        await this.firestore.collection('ambulance_alerts').add(alertEvent);
      } catch (err) {
        console.warn('[Storage] Failed to write alert log to Firestore:', err.message);
      }
    }
  }

  getRecentAlerts(limit = 20) {
    return this.memoryAlertLogs.slice(0, limit);
  }

  upsertUser(userId, data) {
    const existing = this.users.get(userId) || {};
    const record = {
      ...existing,
      ...data,
      userId,
      updatedAt: Date.now(),
    };
    this.users.set(userId, record);
    return record;
  }

  removeUserBySocketId(socketId) {
    for (const [userId, user] of this.users.entries()) {
      if (user.socketId === socketId) {
        this.users.delete(userId);
        return userId;
      }
    }
    return null;
  }

  upsertAmbulance(ambulanceId, data) {
    const existing = this.ambulances.get(ambulanceId) || {};
    const record = {
      ...existing,
      ...data,
      ambulanceId,
      updatedAt: Date.now(),
    };
    this.ambulances.set(ambulanceId, record);
    return record;
  }

  getActiveAmbulances() {
    const list = [];
    for (const amb of this.ambulances.values()) {
      if (amb.onDuty && typeof amb.lat === 'number' && typeof amb.lng === 'number') {
        list.push({
          ambulanceId: amb.ambulanceId,
          name: amb.name || amb.ambulanceId,
          lat: amb.lat,
          lng: amb.lng,
          heading: amb.heading ?? 0,
          speed: amb.speed ?? 0,
          onDuty: amb.onDuty,
          updatedAt: amb.updatedAt,
        });
      }
    }
    return list;
  }

  markAmbulanceOffDutyBySocketId(socketId) {
    for (const [ambulanceId, amb] of this.ambulances.entries()) {
      if (amb.socketId === socketId) {
        amb.onDuty = false;
        amb.updatedAt = Date.now();
        return amb;
      }
    }
    return null;
  }

  pruneStaleEntries(maxAmbulanceAgeMs = 2 * 60 * 1000) {
    const now = Date.now();
    let changed = false;

    for (const [key, expiresAt] of this.memoryRateLimits.entries()) {
      if (expiresAt <= now) {
        this.memoryRateLimits.delete(key);
      }
    }

    for (const [ambulanceId, amb] of this.ambulances.entries()) {
      if (amb.onDuty && now - amb.updatedAt > maxAmbulanceAgeMs) {
        amb.onDuty = false;
        changed = true;
      }
    }

    return changed;
  }

  getStatus() {
    return {
      redis: this.redisReady ? 'connected' : 'in-memory-fallback',
      firestore: this.firestoreReady ? 'connected' : 'in-memory-fallback',
      activeAmbulances: this.getActiveAmbulances().length,
      connectedUsers: this.users.size,
      pushSubscriptions: this.memoryPushSubs.size,
    };
  }
}

export const storage = new StorageService();
