# Ambulance Proximity Alert

Built for a hackathon around a simple annoyance: you hear an ambulance siren in traffic, have no clue how close it is or which direction it's coming from, and by the time you spot it everyone's already boxed in.

So we built a Google Maps-style web app paired with a driver PWA. When an on-duty ambulance gets within 1 km, nearby users get an alert banner + sound on the map and a browser push notification even if the tab is in the background.

## What's in here

Three small apps talking over Socket.io:

- `ambulance-app/` (port `5174`) — driver PWA with an On Duty toggle. Uses real GPS or a built-in Connaught Place route simulator so you can test it without actually driving around.
- `backend/` (port `4000`) — Express + Socket.io server. Checks Haversine distance on incoming location pings and triggers `web-push` alerts under 1 km (throttled to once every 5 minutes per ambulance so it doesn't spam). Redis and Firebase are wired up, but it falls back to in-memory Maps if you don't configure them.
- `frontend/` (port `5173`) — React + MapLibre GL JS + MapTiler tiles + OSRM driving directions + a service worker (`/sw.js`) for background push notifications.

## Running it locally

You just need Node 18+ and a free [MapTiler](https://cloud.maptiler.com/) API key. You don't need Redis, Firebase, or VAPID keys to run it locally — the server generates temporary VAPID keys on boot if none are set.

Start the backend:

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

Start the map frontend:

```bash
cd frontend
npm install
cp .env.example .env
# open frontend/.env and put your MapTiler key in VITE_MAPTILER_KEY
npm run dev
```

Start the driver PWA:

```bash
cd ambulance-app
npm install
cp .env.example .env
npm run dev
```

## Quick way to test the alert

1. Open `http://localhost:5173` and hit **Enable Push** in the sidebar.
2. Open `http://localhost:5174` in another window, pick **Route Simulator**, and toggle **GO ON DUTY & BROADCAST**.
3. The simulated ambulance starts at Connaught Place (`28.6285 -> 28.6185`) and drives toward the default map pin (`28.6139, 77.2090`). Once it crosses 1 km, the red marker starts pulsing, the alert card + sound fire, and the browser notification pops up.

## Env vars

Everything has working defaults except `VITE_MAPTILER_KEY`:

- `frontend/.env`: `VITE_MAPTILER_KEY`, `VITE_BACKEND_URL` (defaults to `http://localhost:4000`)
- `ambulance-app/.env`: `VITE_BACKEND_URL` (`http://localhost:4000`)
- `backend/.env`: `PORT` (`4000`), `CORS_ORIGINS`, `ALERT_RADIUS_METERS` (`1000`), plus optional `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`), `REDIS_URL`, and `FIREBASE_PROJECT_ID` / `FIREBASE_SERVICE_ACCOUNT_JSON`.

## Routes & socket events

HTTP (`backend/src/routes/api.js`):
- `GET /api/health`
- `GET /api/ambulances`
- `GET /api/push/vapid-public-key`
- `POST /api/push/subscribe`

Socket.io (`backend/src/socket/handlers.js`):
- `user:location` (`{ userId, lat, lng }`)
- `ambulance:location` (`{ ambulanceId, name, lat, lng, heading, speed, onDuty }`)
- `ambulance:off-duty` (`{ ambulanceId }`)
- `alert:ambulance-nearby` (sent when `< ALERT_RADIUS_METERS`, 5 min cooldown)
