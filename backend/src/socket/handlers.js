import { storage } from '../services/storage.js';
import {
  checkProximityForAmbulance,
  checkProximityForUser,
} from '../services/proximityService.js';

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    // Send current active ambulances immediately on connect
    socket.emit('ambulances:update', storage.getActiveAmbulances());

    /**
     * Regular map user registers/updates their live GPS location.
     */
    socket.on('user:location', async (payload = {}) => {
      const { userId, lat, lng } = payload;
      if (!userId || !isValidCoord(lat, lng)) return;

      const user = storage.upsertUser(userId, {
        socketId: socket.id,
        lat,
        lng,
      });

      await checkProximityForUser(io, user);
    });

    /**
     * Ambulance Driver PWA registers or updates live location while ON DUTY.
     */
    socket.on('ambulance:location', async (payload = {}) => {
      const { ambulanceId, name, lat, lng, heading = 0, speed = 0, onDuty = true } = payload;
      if (!ambulanceId || !isValidCoord(lat, lng)) return;

      const ambulance = storage.upsertAmbulance(ambulanceId, {
        name: name || ambulanceId,
        socketId: socket.id,
        lat,
        lng,
        heading,
        speed,
        onDuty: Boolean(onDuty),
      });

      // Broadcast updated active ambulance list to all connected map clients
      io.emit('ambulances:update', storage.getActiveAmbulances());

      if (ambulance.onDuty) {
        await checkProximityForAmbulance(io, ambulance);
      }
    });

    /**
     * Ambulance Driver toggles OFF DUTY.
     */
    socket.on('ambulance:off-duty', (payload = {}) => {
      const { ambulanceId } = payload;
      if (!ambulanceId) return;

      const existing = storage.ambulances.get(ambulanceId);
      if (existing) {
        existing.onDuty = false;
        existing.updatedAt = Date.now();
        io.emit('ambulances:update', storage.getActiveAmbulances());
      }
    });

    socket.on('disconnect', () => {
      storage.removeUserBySocketId(socket.id);
      const deactivated = storage.markAmbulanceOffDutyBySocketId(socket.id);
      if (deactivated) {
        io.emit('ambulances:update', storage.getActiveAmbulances());
      }
    });
  });
}
