const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving';

export const DEFAULT_USER_LOCATION = {
  lat: 28.6139,
  lng: 77.209,
  label: 'Connaught Place, New Delhi',
};

export const PRESET_PLACES = [
  {
    id: 'cp-delhi',
    name: 'Connaught Place',
    address: 'New Delhi, Delhi 110001',
    lat: 28.6315,
    lng: 77.2167,
    category: 'Landmark',
  },
  {
    id: 'india-gate',
    name: 'India Gate',
    address: 'Kartavya Path, New Delhi',
    lat: 28.6129,
    lng: 77.2295,
    category: 'Landmark',
  },
  {
    id: 'aiims-delhi',
    name: 'AIIMS Hospital',
    address: 'Sri Aurobindo Marg, Ansari Nagar, New Delhi',
    lat: 28.5672,
    lng: 77.21,
    category: 'Hospitals',
  },
  {
    id: 'lodhi-gardens',
    name: 'Lodhi Gardens',
    address: 'Lodhi Rd, New Delhi',
    lat: 28.5931,
    lng: 77.2197,
    category: 'Parks',
  },
  {
    id: 'khan-market',
    name: 'Khan Market',
    address: 'Rabindra Nagar, New Delhi',
    lat: 28.6001,
    lng: 77.227,
    category: 'Restaurants',
  },
];

/**
 * Parses "lat, lng" coordinate strings directly if entered by the user.
 */
export function parseCoordinateString(input) {
  const match = input
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    id: `coord-${lat}-${lng}`,
    name: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    address: 'Custom coordinates',
    lat,
    lng,
  };
}

/**
 * Searches places via OpenStreetMap Nominatim with local preset fallback.
 */
export async function searchPlaces(query) {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const directCoord = parseCoordinateString(trimmed);
  if (directCoord) return [directCoord];

  const localMatches = PRESET_PLACES.filter(
    (p) =>
      p.name.toLowerCase().includes(trimmed.toLowerCase()) ||
      p.address.toLowerCase().includes(trimmed.toLowerCase())
  );

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      trimmed
    )}&limit=6&addressdetails=1`;
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Geocoding unavailable');
    const results = await response.json();

    const mapped = results.map((item) => ({
      id: `osm-${item.place_id}`,
      name: item.display_name.split(',')[0],
      address: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      category: item.type || 'Place',
    }));

    return mapped.length > 0 ? mapped : localMatches;
  } catch {
    return localMatches;
  }
}

/**
 * Resolves a free-text input string or coordinate into { lat, lng, label }.
 */
export async function resolveLocationInput(input, userLocation) {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Location input cannot be empty.');

  if (
    trimmed.toLowerCase() === 'your location' ||
    trimmed.toLowerCase() === 'my location'
  ) {
    return {
      lat: userLocation.lat,
      lng: userLocation.lng,
      label: 'Your location',
    };
  }

  const directCoord = parseCoordinateString(trimmed);
  if (directCoord) {
    return {
      lat: directCoord.lat,
      lng: directCoord.lng,
      label: directCoord.name,
    };
  }

  const results = await searchPlaces(trimmed);
  if (!results.length) {
    throw new Error(`Could not find location: "${trimmed}"`);
  }

  return {
    lat: results[0].lat,
    lng: results[0].lng,
    label: results[0].name,
  };
}

/**
 * Calls OSRM Public Driving API and extracts route geometry, ETA, distance, and steps.
 */
export async function fetchRouteOSRM(start, end) {
  const coords = `${start.lng},${start.lat};${end.lng},${end.lat}`;
  const url = `${OSRM_BASE_URL}/${coords}?overview=full&geometries=geojson&steps=true`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`OSRM routing request failed (${response.status})`);
  }

  const data = await response.json();
  if (data.code !== 'Ok' || !data.routes?.length) {
    throw new Error(data.message || 'No driving route found between these points.');
  }

  const primary = data.routes[0];
  const steps = [];

  for (const leg of primary.legs || []) {
    for (const step of leg.steps || []) {
      const instruction = formatManeuver(step);
      steps.push({
        instruction,
        distanceMeters: Math.round(step.distance),
        durationSeconds: Math.round(step.duration),
        name: step.name || '',
      });
    }
  }

  return {
    geometry: primary.geometry,
    distanceMeters: primary.distance,
    durationSeconds: primary.duration,
    steps,
    start,
    end,
  };
}

function formatManeuver(step) {
  const type = step.maneuver?.type || 'continue';
  const modifier = step.maneuver?.modifier ? ` ${step.maneuver.modifier}` : '';
  const road = step.name ? ` onto ${step.name}` : '';

  if (type === 'depart') return `Head${modifier}${road}`;
  if (type === 'arrive') return 'Arrive at your destination';
  if (type === 'turn') return `Turn${modifier}${road}`;
  if (type === 'roundabout') return `Enter roundabout${road}`;
  return `${type.charAt(0).toUpperCase() + type.slice(1)}${modifier}${road}`;
}

export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatDuration(seconds) {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}
