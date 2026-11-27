import { haversineDistanceMeters, formatDistanceLabel } from '../utils/haversine.js';
import { storage } from './storage.js';
import { pushService } from './pushService.js';

const PROXIMITY_THRESHOLD_METERS = Number(process.env.ALERT_RADIUS_METERS || 1000);

/**
 * Evaluates all active ambulances against a single user, or a single ambulance
 * against all tracked users, enforcing the 5-minute rate limit per
 * (userId, ambulanceId) pair.
 */
export async function checkProximityForAmbulance(io, ambulance) {
  if (!ambulance?.onDuty || typeof ambulance.lat !== 'number' || typeof ambulance.lng !== 'number') {
    return;
  }

  const evaluations = [];
  for (const user of storage.users.values()) {
    if (typeof user.lat !== 'number' || typeof user.lng !== 'number') continue;
    evaluations.push(evaluatePair(io, user, ambulance));
  }

  await Promise.all(evaluations);
}

export async function checkProximityForUser(io, user) {
  if (!user || typeof user.lat !== 'number' || typeof user.lng !== 'number') {
    return;
  }

  const activeAmbulances = storage.getActiveAmbulances();
  await Promise.all(activeAmbulances.map((ambulance) => evaluatePair(io, user, ambulance)));
}

async function evaluatePair(io, user, ambulance) {
  const distanceMeters = haversineDistanceMeters(user.lat, user.lng, ambulance.lat, ambulance.lng);

  if (distanceMeters >= PROXIMITY_THRESHOLD_METERS) {
    return;
  }

  const allowed = await storage.tryAcquireAlertLock(user.userId, ambulance.ambulanceId);
  if (!allowed) {
    return;
  }

  const distanceLabel = formatDistanceLabel(distanceMeters);
  const message = `🚑 Ambulance Nearby (${distanceLabel}). Please give way.`;
  const timestamp = Date.now();

  const alertPayload = {
    ambulanceId: ambulance.ambulanceId,
    ambulanceName: ambulance.name || ambulance.ambulanceId,
    distanceMeters: Math.round(distanceMeters),
    distanceLabel,
    message,
    timestamp,
    ambulanceLocation: {
      lat: ambulance.lat,
      lng: ambulance.lng,
      heading: ambulance.heading ?? 0,
      speed: ambulance.speed ?? 0,
    },
  };

  // 1. Real-time Socket.io alert to the user
  if (user.socketId) {
    io.to(user.socketId).emit('alert:ambulance-nearby', alertPayload);
  }

  // 2. Web Push Notification via Service Worker
  let pushStatus = 'no-subscription';
  const subscription = storage.getPushSubscription(user.userId);
  if (subscription) {
    const result = await pushService.sendEmergencyAlert(subscription, alertPayload);
    if (result.sent) {
      pushStatus = 'sent';
    } else if (result.expired) {
      pushStatus = 'expired-removed';
      await storage.removePushSubscription(user.userId);
    } else {
      pushStatus = `failed: ${result.error}`;
    }
  }

  await storage.logAlert({
    userId: user.userId,
    ...alertPayload,
    pushStatus,
  });

  console.log(
    `[Alert] User=${user.userId} Ambulance=${ambulance.ambulanceId} Dist=${distanceLabel} Push=${pushStatus}`
  );
}
