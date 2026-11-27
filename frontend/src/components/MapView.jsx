import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import { Plus, Minus, Crosshair } from 'lucide-react';

const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY || '';

function createAmbulanceSvgElement(ambulance) {
  const wrapper = document.createElement('div');
  wrapper.className = 'ambulance-marker-wrapper';
  wrapper.title = `${ambulance.name || ambulance.ambulanceId} (ON DUTY)`;

  const ring = document.createElement('div');
  ring.className = 'ambulance-marker-ring';
  wrapper.appendChild(ring);

  const iconBox = document.createElement('div');
  iconBox.innerHTML = `
    <svg width="36" height="36" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.35));">
      <circle cx="20" cy="20" r="18" fill="#DC2626" stroke="#FFFFFF" stroke-width="2.5"/>
      <rect x="17" y="10" width="6" height="20" rx="1.5" fill="#FFFFFF"/>
      <rect x="10" y="17" width="20" height="6" rx="1.5" fill="#FFFFFF"/>
    </svg>
  `;
  wrapper.appendChild(iconBox);
  return wrapper;
}

export default function MapView({
  userLocation,
  ambulances,
  route,
  selectedPlace,
  focusTarget,
  pickLocationMode,
  onPickUserLocation,
  sidebarOpen,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const userMarkerRef = useRef(null);
  const placeMarkerRef = useRef(null);
  const routeMarkersRef = useRef([]);
  const ambulanceMarkersRef = useRef(new Map());
  const pickModeRef = useRef(pickLocationMode);
  const onPickRef = useRef(onPickUserLocation);

  pickModeRef.current = pickLocationMode;
  onPickRef.current = onPickUserLocation;

  // Initialize MapLibre GL JS with MapTiler Cloud streets-v2 raster tiles
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const mapStyle = {
      version: 8,
      sources: {
        maptiler: {
          type: 'raster',
          tiles: [
            `https://api.maptiler.com/maps/streets-v2/256/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`,
          ],
          tileSize: 256,
          attribution: '© MapTiler © OpenStreetMap',
        },
      },
      layers: [
        {
          id: 'maptiler-streets-layer',
          type: 'raster',
          source: 'maptiler',
          minzoom: 0,
          maxzoom: 20,
        },
      ],
    };

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: mapStyle,
      center: [userLocation.lng, userLocation.lat],
      zoom: 14,
      attributionControl: false,
    });

    map.on('load', () => {
      map.addSource('osrm-route', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });

      map.addLayer({
        id: 'osrm-route-casing',
        type: 'line',
        source: 'osrm-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#1557b0',
          'line-width': 9,
          'line-opacity': 0.9,
        },
      });

      map.addLayer({
        id: 'osrm-route-line',
        type: 'line',
        source: 'osrm-route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#1a73e8',
          'line-width': 5.5,
          'line-opacity': 1,
        },
      });
    });

    map.on('click', (e) => {
      if (pickModeRef.current && onPickRef.current) {
        onPickRef.current({
          lat: Number(e.lngLat.lat.toFixed(6)),
          lng: Number(e.lngLat.lng.toFixed(6)),
          label: 'Custom pinned location',
        });
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update cursor when picking location on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickLocationMode ? 'crosshair' : '';
  }, [pickLocationMode]);

  // Update User Location Blue Pulsing Dot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;

    if (!userMarkerRef.current) {
      const el = document.createElement('div');
      el.className = 'user-location-marker';
      el.innerHTML = `
        <div class="user-location-pulse"></div>
        <div class="user-location-dot"></div>
      `;
      userMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
  }, [userLocation]);

  // Update Active Ambulance Markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(ambulances.map((a) => a.ambulanceId));

    // Remove markers for ambulances no longer active
    for (const [id, marker] of ambulanceMarkersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        ambulanceMarkersRef.current.delete(id);
      }
    }

    // Add or update active ambulance markers
    for (const amb of ambulances) {
      const existing = ambulanceMarkersRef.current.get(amb.ambulanceId);
      const popupHtml = `
        <div style="font-family: Inter, sans-serif; padding: 2px 4px;">
          <div style="font-weight: 700; color: #dc2626; font-size: 13px;">🚑 ${amb.name || amb.ambulanceId}</div>
          <div style="font-size: 11px; color: #475569; margin-top: 2px;">Status: <strong>ON DUTY</strong></div>
          <div style="font-size: 11px; color: #475569;">Speed: ${Math.round(amb.speed || 0)} km/h</div>
        </div>
      `;

      if (existing) {
        existing.setLngLat([amb.lng, amb.lat]);
        existing.getPopup()?.setHTML(popupHtml);
      } else {
        const el = createAmbulanceSvgElement(amb);
        const popup = new maplibregl.Popup({ offset: 22 }).setHTML(popupHtml);
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([amb.lng, amb.lat])
          .setPopup(popup)
          .addTo(map);
        ambulanceMarkersRef.current.set(amb.ambulanceId, marker);
      }
    }
  }, [ambulances]);

  // Draw or clear OSRM Route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const updateRouteLayer = () => {
      const source = map.getSource('osrm-route');
      if (!source) return;

      // Clear previous start/end route markers
      routeMarkersRef.current.forEach((m) => m.remove());
      routeMarkersRef.current = [];

      if (!route?.geometry) {
        source.setData({ type: 'FeatureCollection', features: [] });
        return;
      }

      source.setData({
        type: 'Feature',
        properties: {},
        geometry: route.geometry,
      });

      const startMarker = new maplibregl.Marker({ color: '#16a34a' })
        .setLngLat([route.start.lng, route.start.lat])
        .setPopup(new maplibregl.Popup({ offset: 20 }).setText(`Start: ${route.start.label}`))
        .addTo(map);

      const endMarker = new maplibregl.Marker({ color: '#ea4335' })
        .setLngLat([route.end.lng, route.end.lat])
        .setPopup(new maplibregl.Popup({ offset: 20 }).setText(`Destination: ${route.end.label}`))
        .addTo(map);

      routeMarkersRef.current = [startMarker, endMarker];

      const coords = route.geometry.coordinates;
      if (coords?.length) {
        const bounds = coords.reduce(
          (b, coord) => b.extend(coord),
          new maplibregl.LngLatBounds(coords[0], coords[0])
        );
        map.fitBounds(bounds, {
          padding: {
            top: 90,
            bottom: 90,
            right: 70,
            left: sidebarOpen ? 440 : 70,
          },
          duration: 800,
        });
      }
    };

    if (map.isStyleLoaded()) {
      updateRouteLayer();
    } else {
      map.once('load', updateRouteLayer);
    }
  }, [route, sidebarOpen]);

  // Selected Place Pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (placeMarkerRef.current) {
      placeMarkerRef.current.remove();
      placeMarkerRef.current = null;
    }

    if (selectedPlace) {
      placeMarkerRef.current = new maplibregl.Marker({ color: '#ea4335' })
        .setLngLat([selectedPlace.lng, selectedPlace.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 24 }).setHTML(
            `<div style="font-family: Inter, sans-serif;">
               <strong style="font-size:13px;">${selectedPlace.name}</strong>
               <div style="font-size:11px;color:#64748b;">${selectedPlace.address || ''}</div>
             </div>`
          )
        )
        .addTo(map);

      map.flyTo({
        center: [selectedPlace.lng, selectedPlace.lat],
        zoom: 15,
        duration: 800,
      });
    }
  }, [selectedPlace]);

  // Fly to external focusTarget (e.g., "Locate on Map" from alert card)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo({
      center: [focusTarget.lng, focusTarget.lat],
      zoom: 15.5,
      duration: 750,
    });
  }, [focusTarget]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleRecenter = () => {
    if (!mapRef.current || !userLocation) return;
    mapRef.current.flyTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: 15,
      duration: 650,
    });
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />

      {/* Map Pick Mode Banner */}
      {pickLocationMode && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 bg-slate-900 text-white text-xs font-medium px-4 py-2 rounded-full shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-blue-400 animate-ping" />
          Click anywhere on the map to move your live user location
        </div>
      )}

      {/* Bottom Right Controls: Locate Me, Zoom (+/-), and Attribution */}
      <div className="fixed bottom-4 right-4 z-10 flex flex-col items-end gap-2.5">
        <button
          type="button"
          onClick={handleRecenter}
          title="Center on my location"
          className="w-10 h-10 bg-white hover:bg-slate-50 text-slate-700 rounded-lg shadow-md border border-slate-200 flex items-center justify-center transition-colors"
        >
          <Crosshair className="w-5 h-5 text-[#1a73e8]" />
        </button>

        <div className="bg-white rounded-lg shadow-md border border-slate-200 flex flex-col overflow-hidden">
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="w-10 h-10 hover:bg-slate-50 text-slate-700 flex items-center justify-center border-b border-slate-200 transition-colors"
          >
            <Plus className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="w-10 h-10 hover:bg-slate-50 text-slate-700 flex items-center justify-center transition-colors"
          >
            <Minus className="w-5 h-5" />
          </button>
        </div>

        <div className="bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded shadow-sm border border-slate-200/80 text-[11px] text-slate-600">
          ©{' '}
          <a
            href="https://www.maptiler.com/copyright/"
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            MapTiler
          </a>{' '}
          ©{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            OpenStreetMap
          </a>
        </div>
      </div>
    </div>
  );
}
