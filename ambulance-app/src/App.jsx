import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import {
  Siren,
  Radio,
  MapPin,
  Gauge,
  Play,
  Square,
  Navigation,
  Wifi,
  WifiOff,
} from 'lucide-react';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000';

// Simulated route passing right through Connaught Place (default frontend user location: 28.6139, 77.2090)
const SIM_PATH = [
  { lat: 28.6285, lng: 77.2090, speed: 52, heading: 180 },
  { lat: 28.6250, lng: 77.2090, speed: 56, heading: 180 },
  { lat: 28.6215, lng: 77.2090, speed: 60, heading: 180 },
  { lat: 28.6185, lng: 77.2090, speed: 58, heading: 180 }, // ~510m from 28.6139 -> triggers <1km alert!
  { lat: 28.6155, lng: 77.2090, speed: 54, heading: 180 }, // ~180m
  { lat: 28.6125, lng: 77.2090, speed: 50, heading: 180 },
  { lat: 28.6090, lng: 77.2090, speed: 55, heading: 180 },
  { lat: 28.6050, lng: 77.2090, speed: 62, heading: 180 },
];

export default function App() {
  const [ambulanceId, setAmbulanceId] = useState('AMB-101');
  const [unitName, setUnitName] = useState('Apollo Emergency 101');
  const [onDuty, setOnDuty] = useState(false);
  const [mode, setMode] = useState('simulator'); // 'gps' | 'simulator'
  const [connected, setConnected] = useState(false);

  const [coords, setCoords] = useState({
    lat: SIM_PATH[0].lat,
    lng: SIM_PATH[0].lng,
    speed: 0,
    heading: 0,
  });
  const [broadcastCount, setBroadcastCount] = useState(0);
  const [lastSentAt, setLastSentAt] = useState(null);
  const [gpsError, setGpsError] = useState('');

  const socketRef = useRef(null);
  const simIndexRef = useRef(0);

  // Connect Socket.io
  useEffect(() => {
    const socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.disconnect();
    };
  }, []);

  const emitLocation = (nextCoords) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;

    socket.emit('ambulance:location', {
      ambulanceId: ambulanceId.trim() || 'AMB-101',
      name: unitName.trim() || ambulanceId.trim() || 'AMB-101',
      lat: nextCoords.lat,
      lng: nextCoords.lng,
      speed: nextCoords.speed ?? 0,
      heading: nextCoords.heading ?? 0,
      onDuty: true,
    });
    setBroadcastCount((c) => c + 1);
    setLastSentAt(new Date().toLocaleTimeString());
  };

  // Handle ON DUTY / OFF DUTY transitions and live GPS or Simulator intervals
  useEffect(() => {
    const socket = socketRef.current;

    if (!onDuty) {
      if (socket && socket.connected) {
        socket.emit('ambulance:off-duty', {
          ambulanceId: ambulanceId.trim() || 'AMB-101',
        });
      }
      return undefined;
    }

    setGpsError('');

    if (mode === 'gps') {
      if (!('geolocation' in navigator)) {
        setGpsError('Geolocation is not supported in this browser. Switch to Route Simulator.');
        return undefined;
      }

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const next = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            speed: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 45,
            heading: pos.coords.heading || 0,
          };
          setCoords(next);
          emitLocation(next);
        },
        (err) => {
          setGpsError(`GPS error: ${err.message}. You can use Route Simulator to test.`);
        },
        { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
      );

      // Keep heartbeat alive even if stationary
      const heartbeat = setInterval(() => {
        emitLocation(coords);
      }, 4000);

      return () => {
        navigator.geolocation.clearWatch(watchId);
        clearInterval(heartbeat);
      };
    }

    // Route Simulator mode: advances every 2 seconds
    const initial = SIM_PATH[simIndexRef.current];
    setCoords(initial);
    emitLocation(initial);

    const timer = setInterval(() => {
      simIndexRef.current = (simIndexRef.current + 1) % SIM_PATH.length;
      const next = SIM_PATH[simIndexRef.current];
      setCoords(next);
      emitLocation(next);
    }, 2000);

    return () => clearInterval(timer);
  }, [onDuty, mode, ambulanceId, unitName]);

  const handleToggleDuty = () => {
    setOnDuty((prev) => !prev);
  };

  const handleManualStep = () => {
    simIndexRef.current = (simIndexRef.current + 1) % SIM_PATH.length;
    const next = SIM_PATH[simIndexRef.current];
    setCoords(next);
    if (onDuty) emitLocation(next);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div
          className={`px-6 py-5 text-white transition-colors ${
            onDuty ? 'bg-red-600' : 'bg-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/15">
                <Siren className={`w-6 h-6 ${onDuty ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight">Ambulance Beacon</h1>
                <p className="text-xs text-white/80">Driver Emergency Dispatch PWA</p>
              </div>
            </div>

            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                connected ? 'bg-emerald-500/25 text-white' : 'bg-amber-500/30 text-amber-100'
              }`}
            >
              {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {connected ? 'Live' : 'Offline'}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Unit Details */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Unit ID
              </label>
              <input
                type="text"
                value={ambulanceId}
                disabled={onDuty}
                onChange={(e) => setAmbulanceId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-semibold border border-slate-200 rounded-xl bg-slate-50 disabled:opacity-60 focus:outline-none focus:border-red-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Callsign
              </label>
              <input
                type="text"
                value={unitName}
                disabled={onDuty}
                onChange={(e) => setUnitName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 disabled:opacity-60 focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          {/* Primary ON DUTY / OFF DUTY Button */}
          <button
            type="button"
            onClick={handleToggleDuty}
            className={`w-full py-4 px-6 rounded-2xl font-bold text-base shadow-lg flex items-center justify-center gap-3 transition-all active:scale-[0.99] ${
              onDuty
                ? 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/30'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25'
            }`}
          >
            {onDuty ? (
              <>
                <Square className="w-5 h-5 fill-current" />
                ON DUTY — TAP TO GO OFF DUTY
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                GO ON DUTY & BROADCAST
              </>
            )}
          </button>

          {/* Source Mode Selector */}
          <div className="bg-slate-50 p-1.5 rounded-xl border border-slate-200 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setMode('simulator')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'simulator'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 text-red-600" />
              Route Simulator
            </button>
            <button
              type="button"
              onClick={() => setMode('gps')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'gps'
                  ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600" />
              Real Device GPS
            </button>
          </div>

          {gpsError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {gpsError}
            </div>
          )}

          {/* Live Telemetry Card */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Live Telemetry
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  onDuty ? 'text-red-600' : 'text-slate-400'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${onDuty ? 'animate-ping' : ''}`} />
                {onDuty ? 'Broadcasting' : 'Standby'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-[11px] text-slate-500">Coordinates</div>
                <div className="font-mono text-xs font-semibold text-slate-800 mt-0.5">
                  {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                </div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Gauge className="w-3 h-3" /> Speed
                </div>
                <div className="text-sm font-bold text-slate-800 mt-0.5">
                  {coords.speed} km/h
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
              <span>Packets sent: {broadcastCount}</span>
              <span>{lastSentAt ? `Last: ${lastSentAt}` : 'Not sent yet'}</span>
            </div>

            {mode === 'simulator' && (
              <button
                type="button"
                onClick={handleManualStep}
                className="w-full py-2 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
              >
                Step Next Waypoint Now
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
