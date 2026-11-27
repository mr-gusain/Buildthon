import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import MapView from './components/MapView';
import Sidebar from './components/Sidebar';
import TopCategoryPills from './components/TopCategoryPills';
import AmbulanceAlertCard from './components/AmbulanceAlertCard';
import { DEFAULT_USER_LOCATION } from './utils/geocoding';
import { setupWebPushNotifications } from './utils/pushClient';
import { playEmergencyChime } from './utils/sound';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:4000';

function getOrCreateUserId() {
  const key = 'maps_user_id';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `user-${crypto.randomUUID().slice(0, 8)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export default function App() {
  const [userId] = useState(getOrCreateUserId);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeCategory, setActiveCategory] = useState(null);
  const [userLocation, setUserLocation] = useState(DEFAULT_USER_LOCATION);
  const [pickLocationMode, setPickLocationMode] = useState(false);

  const [ambulances, setAmbulances] = useState([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [activeAlert, setActiveAlert] = useState(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [pushStatus, setPushStatus] = useState('idle');

  const [selectedPlace, setSelectedPlace] = useState(null);
  const [activeRoute, setActiveRoute] = useState(null);
  const [focusTarget, setFocusTarget] = useState(null);

  const [savedPlaces, setSavedPlaces] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('maps_saved_places') || '[]');
    } catch {
      return [];
    }
  });

  const [recentItems, setRecentItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('maps_recent_items') || '[]');
    } catch {
      return [];
    }
  });

  const socketRef = useRef(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Persist Saved & Recents
  useEffect(() => {
    localStorage.setItem('maps_saved_places', JSON.stringify(savedPlaces));
  }, [savedPlaces]);

  useEffect(() => {
    localStorage.setItem('maps_recent_items', JSON.stringify(recentItems));
  }, [recentItems]);

  // Fetch initial active ambulances via REST & connect Socket.io
  useEffect(() => {
    fetch(`${BACKEND_URL}/api/ambulances`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.ambulances) setAmbulances(data.ambulances);
      })
      .catch(() => {});

    const socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('user:location', {
        userId,
        lat: userLocation.lat,
        lng: userLocation.lng,
      });
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('ambulances:update', (list) => {
      if (Array.isArray(list)) {
        setAmbulances(list);
      }
    });

    socket.on('alert:ambulance-nearby', (payload) => {
      setActiveAlert(payload);
      if (soundEnabledRef.current) {
        playEmergencyChime();
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [userId]);

  // Watch browser GPS live location (unless user manually pinned a test location)
  useEffect(() => {
    if (!('geolocation' in navigator)) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setUserLocation((prev) => {
          if (prev.isManualTestPin) return prev;
          return {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: 'Your live location',
          };
        });
      },
      () => {
        // Fallback silently to DEFAULT_USER_LOCATION when permission denied
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Emit user's live location to backend whenever it updates
  useEffect(() => {
    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit('user:location', {
        userId,
        lat: userLocation.lat,
        lng: userLocation.lng,
      });
    }
  }, [userId, userLocation]);

  // Register Service Worker quietly on mount if permission is already granted
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'granted') {
      setupWebPushNotifications(userId, BACKEND_URL)
        .then((res) => setPushStatus(res.status))
        .catch(() => {});
    }
  }, [userId]);

  const handleEnablePush = async () => {
    try {
      const res = await setupWebPushNotifications(userId, BACKEND_URL);
      setPushStatus(res.status);
    } catch (err) {
      console.error('Push setup failed:', err);
      setPushStatus('error');
    }
  };

  const handleSavePlace = (place) => {
    setSavedPlaces((prev) => {
      const exists = prev.some(
        (p) => Math.abs(p.lat - place.lat) < 0.0001 && Math.abs(p.lng - place.lng) < 0.0001
      );
      return exists ? prev : [place, ...prev];
    });
  };

  const handleRemoveSaved = (place) => {
    setSavedPlaces((prev) =>
      prev.filter(
        (p) => !(Math.abs(p.lat - place.lat) < 0.0001 && Math.abs(p.lng - place.lng) < 0.0001)
      )
    );
  };

  const handleAddRecent = (item) => {
    setRecentItems((prev) => [item, ...prev.filter((r) => r.name !== item.name)].slice(0, 15));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-100">
      <MapView
        userLocation={userLocation}
        ambulances={ambulances}
        route={activeRoute}
        selectedPlace={selectedPlace}
        focusTarget={focusTarget}
        pickLocationMode={pickLocationMode}
        onPickUserLocation={(coords) => {
          setUserLocation({ ...coords, isManualTestPin: true });
          setPickLocationMode(false);
        }}
        sidebarOpen={sidebarOpen}
      />

      <Sidebar
        isOpen={sidebarOpen}
        onToggleOpen={() => setSidebarOpen((o) => !o)}
        userLocation={userLocation}
        ambulances={ambulances}
        savedPlaces={savedPlaces}
        recentItems={recentItems}
        onSavePlace={handleSavePlace}
        onRemoveSaved={handleRemoveSaved}
        onAddRecent={handleAddRecent}
        onSelectPlace={(place) => {
          setSelectedPlace(place);
          setActiveRoute(null);
        }}
        onRouteCalculated={(route) => {
          setActiveRoute(route);
          setSelectedPlace(null);
        }}
        activeRoute={activeRoute}
        onClearRoute={() => setActiveRoute(null)}
        pushStatus={pushStatus}
        onEnablePush={handleEnablePush}
        pickLocationMode={pickLocationMode}
        onTogglePickLocationMode={() => setPickLocationMode((m) => !m)}
        socketConnected={socketConnected}
      />

      <TopCategoryPills
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        sidebarOpen={sidebarOpen}
      />

      {/* Active Category UI Pill Feedback Toast */}
      {activeCategory && (
        <div
          className={`fixed top-16 z-10 transition-all duration-300 ${
            sidebarOpen ? 'left-4 md:left-[420px]' : 'left-16'
          }`}
        >
          <div className="bg-white/95 backdrop-blur-sm px-3.5 py-1.5 rounded-full shadow-md border border-slate-200 text-xs text-slate-700 font-medium">
            Showing <span className="capitalize font-semibold text-[#1a73e8]">{activeCategory}</span> filter view
          </div>
        </div>
      )}

      <AmbulanceAlertCard
        alert={activeAlert}
        sidebarOpen={sidebarOpen}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((s) => !s)}
        onFocusAmbulance={(coords) => coords && setFocusTarget({ ...coords, ts: Date.now() })}
        onDismiss={() => setActiveAlert(null)}
      />
    </div>
  );
}
