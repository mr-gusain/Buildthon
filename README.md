# Google Maps Clone with Live Ambulance Proximity Alert

A full-stack, 100% free-tier web application replicating the Google Maps UI/UX with **MapLibre GL JS**, **MapTiler Cloud**, **OSRM Routing**, **Socket.io**, **Web Push Notifications (Service Worker)**, and a dedicated **Ambulance Driver PWA**.

---

## Project Structure

```text
Buildthon2/
├── backend/          # Node.js + Express + Socket.io + web-push + Redis/Firestore (fallback in-memory)
├── frontend/         # React + Vite + TailwindCSS + MapLibre GL JS + Service Worker (/sw.js)
├── ambulance-app/    # Ambulance Driver PWA (ON DUTY beacon + GPS & Route Simulator)
└── README.md
```

---

## Step 1: Get a Free MapTiler API Key (100k tile loads/month)

1. Go to [https://cloud.maptiler.com/](https://cloud.maptiler.com/) and create a free account (no credit card required).
2. Open **Account -> API Keys** in the MapTiler Cloud dashboard.
3. Click **New Key** (or copy your default key).
4. Paste it into `frontend/.env`:
   ```env
   VITE_MAPTILER_KEY=YOUR_MAPTILER_KEY
   VITE_BACKEND_URL=http://localhost:4000
   ```
   *(The frontend uses the MapTiler Streets v2 raster tile format: `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=YOUR_MAPTILER_KEY`.)*

---

## Step 2: Configure & Run the Backend (`backend/`)

```bash
cd backend
npm install
# Optional: copy .env.example to .env and add Redis / Firebase Firestore / VAPID keys
npm run dev
```

- Runs on `http://localhost:4000`.
- **Automatic Dev Fallbacks**:
  - If `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` are omitted, ephemeral VAPID keys are generated automatically on boot. For persistent keys, run `npx web-push generate-vapid-keys`.
  - If `REDIS_URL` is omitted, a TTL-backed in-memory Map enforces the **5-minute per-user per-ambulance alert rate limit**.
  - If Firebase credentials are omitted, alert logs and push subscriptions fall back to in-memory storage.

### Backend Endpoints & Socket Events
- `GET /api/health` — Server & storage status
- `GET /api/ambulances` — Active ON-DUTY ambulances for map markers
- `GET /api/push/vapid-public-key` — VAPID public key for Service Worker subscription
- `POST /api/push/subscribe` — Register browser PushSubscription
- `Socket.io`:
  - `user:location` -> `{ userId, lat, lng }`
  - `ambulance:location` -> `{ ambulanceId, name, lat, lng, heading, speed, onDuty }`
  - `ambulance:off-duty` -> `{ ambulanceId }`
  - `alert:ambulance-nearby` -> Emitted when Haversine distance `< 1000m` (rate-limited to 1 per 5 min per `(userId, ambulanceId)`).

---

## Step 3: Run the Main Maps Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

- Opens at `http://localhost:5173`.
- Click **Enable Push** in the sidebar status strip to grant Notification permission and subscribe via `public/sw.js`.
- Use **Directions** in the left sidebar to compute driving routes with the **OSRM Public API**.

---

## Step 4: Run the Ambulance Driver PWA (`ambulance-app/`)

```bash
cd ambulance-app
npm install
npm run dev
```

- Opens at `http://localhost:5174`.
- Toggle **GO ON DUTY & BROADCAST** using **Route Simulator** mode.
- The simulated ambulance drives down Connaught Place (`28.6285 -> 28.6185 -> ...`), entering within 1km of the default frontend user location (`28.6139, 77.2090`).
- Within seconds, the main map shows the red pulsing ambulance marker, pops up the Red/White **"🚑 Ambulance Nearby (...m). Please give way."** card at the bottom-left, and dispatches a Service Worker Web Push notification.
