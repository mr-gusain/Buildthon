import React, { useState } from 'react';
import {
  Search,
  Navigation,
  Sparkles,
  Bookmark,
  Clock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ArrowUpDown,
  X,
  Bell,
  BellRing,
  Crosshair,
  Siren,
  Trash2,
} from 'lucide-react';
import {
  PRESET_PLACES,
  searchPlaces,
  resolveLocationInput,
  fetchRouteOSRM,
  formatDistance,
  formatDuration,
} from '../utils/geocoding';

const TABS = [
  { id: 'search', label: 'Search', icon: Search },
  { id: 'directions', label: 'Directions', icon: Navigation },
  { id: 'ask', label: 'Ask Maps', icon: Sparkles },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'recents', label: 'Recents', icon: Clock },
];

export default function Sidebar({
  isOpen,
  onToggleOpen,
  userLocation,
  ambulances,
  savedPlaces,
  recentItems,
  onSavePlace,
  onRemoveSaved,
  onAddRecent,
  onSelectPlace,
  onRouteCalculated,
  activeRoute,
  onClearRoute,
  pushStatus,
  onEnablePush,
  pickLocationMode,
  onTogglePickLocationMode,
  socketConnected,
}) {
  const [activeTab, setActiveTab] = useState('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Directions state
  const [startInput, setStartInput] = useState('Your location');
  const [endInput, setEndInput] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState('');

  // Ask Maps state
  const [askInput, setAskInput] = useState('');
  const [askMessages, setAskMessages] = useState([
    {
      role: 'assistant',
      text: 'Ask about nearby hospitals, traffic routes, or active ambulances within range.',
    },
  ]);

  const handleSearchSubmit = async (e) => {
    e?.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const results = await searchPlaces(searchQuery);
      setSearchResults(results);
      setActiveTab('search');
    } finally {
      setSearching(false);
    }
  };

  const handlePickPlace = (place) => {
    onSelectPlace(place);
    onAddRecent({
      id: place.id || `${place.lat}-${place.lng}`,
      name: place.name,
      address: place.address || '',
      lat: place.lat,
      lng: place.lng,
      timestamp: Date.now(),
    });
  };

  const handleStartDirectionsTo = (place) => {
    setStartInput('Your location');
    setEndInput(place.name || `${place.lat}, ${place.lng}`);
    setActiveTab('directions');
  };

  const handleGetDirections = async (e) => {
    e?.preventDefault();
    setRouteError('');
    setRouteLoading(true);
    try {
      const start = await resolveLocationInput(startInput, userLocation);
      const end = await resolveLocationInput(endInput, userLocation);
      const route = await fetchRouteOSRM(start, end);
      onRouteCalculated(route);
      onAddRecent({
        id: `route-${Date.now()}`,
        name: `Route: ${start.label} → ${end.label}`,
        address: `${formatDistance(route.distanceMeters)} • ${formatDuration(
          route.durationSeconds
        )}`,
        lat: end.lat,
        lng: end.lng,
        timestamp: Date.now(),
      });
    } catch (err) {
      setRouteError(err.message || 'Unable to compute route.');
    } finally {
      setRouteLoading(false);
    }
  };

  const handleSwapEndpoints = () => {
    setStartInput(endInput);
    setEndInput(startInput);
  };

  const handleAskSubmit = (e) => {
    e.preventDefault();
    const q = askInput.trim();
    if (!q) return;

    let reply =
      'Try searching for a landmark, or switch to Directions to calculate an OSRM driving route.';
    const lower = q.toLowerCase();

    if (lower.includes('ambulance') || lower.includes('emergency')) {
      reply =
        ambulances.length > 0
          ? `There are currently ${ambulances.length} active ON-DUTY ambulance(s) on the map. You will automatically receive a red proximity alert when any comes within 1 km.`
          : 'No active ambulances are currently on duty. Start the Ambulance Driver PWA and toggle ON DUTY to test live proximity alerts.';
    } else if (lower.includes('hospital')) {
      reply =
        'AIIMS Hospital (28.5672, 77.2100) is available in quick places. Click it in the Search tab to navigate there.';
    } else if (lower.includes('push') || lower.includes('notification')) {
      reply = `Web Push status is currently "${pushStatus}". Click Enable Alerts below if notifications are not yet active.`;
    }

    setAskMessages((prev) => [
      ...prev,
      { role: 'user', text: q },
      { role: 'assistant', text: reply },
    ]);
    setAskInput('');
  };

  const isSaved = (place) =>
    savedPlaces.some(
      (s) =>
        Math.abs(s.lat - place.lat) < 0.0001 &&
        Math.abs(s.lng - place.lng) < 0.0001
    );

  return (
    <>
      {/* Fixed 400px White Left Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full w-full sm:w-[400px] bg-white z-20 shadow-2xl border-r border-slate-200 flex flex-col transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Floating-style Search Header inside Sidebar */}
        <div className="p-3.5 pb-2 border-b border-slate-100">
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-2 bg-white border border-slate-200 rounded-full px-3.5 py-2 shadow-sm focus-within:shadow-md focus-within:border-[#1a73e8] transition-all"
          >
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Google Maps"
              className="flex-1 text-sm text-slate-800 placeholder-slate-400 outline-none bg-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="h-5 w-px bg-slate-200" />
            <button
              type="button"
              title="Directions"
              onClick={() => setActiveTab('directions')}
              className="p-1.5 rounded-full text-[#1a73e8] hover:bg-blue-50 transition-colors"
            >
              <Navigation className="w-4 h-4" />
            </button>
          </form>

          {/* Navigation Tabs */}
          <div className="mt-3 flex items-center justify-between gap-1">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg text-[11px] font-medium transition-colors ${
                    active
                      ? 'text-[#1a73e8] bg-blue-50/80'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Live Telemetry & Web Push Status Strip */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span
              className={`w-2 h-2 rounded-full ${
                socketConnected ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>
              {ambulances.length} active ambulance{ambulances.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePickLocationMode}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                pickLocationMode
                  ? 'bg-blue-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Click on the map to set your test location"
            >
              <Crosshair className="w-3 h-3" />
              {pickLocationMode ? 'Picking...' : 'Pin Me'}
            </button>

            <button
              type="button"
              onClick={onEnablePush}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                pushStatus === 'subscribed'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100'
              }`}
            >
              {pushStatus === 'subscribed' ? (
                <BellRing className="w-3 h-3" />
              ) : (
                <Bell className="w-3 h-3" />
              )}
              {pushStatus === 'subscribed' ? 'Push On' : 'Enable Push'}
            </button>
          </div>
        </div>

        {/* Main Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto sidebar-scroll p-4">
          {activeTab === 'search' && (
            <div className="space-y-4">
              {searching && (
                <p className="text-xs text-slate-500">Searching places...</p>
              )}

              {searchResults.length > 0 ? (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Search Results
                  </h3>
                  {searchResults.map((place) => (
                    <PlaceRow
                      key={place.id}
                      place={place}
                      saved={isSaved(place)}
                      onSelect={() => handlePickPlace(place)}
                      onDirections={() => handleStartDirectionsTo(place)}
                      onToggleSave={() =>
                        isSaved(place) ? onRemoveSaved(place) : onSavePlace(place)
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Quick Places
                  </h3>
                  {PRESET_PLACES.map((place) => (
                    <PlaceRow
                      key={place.id}
                      place={place}
                      saved={isSaved(place)}
                      onSelect={() => handlePickPlace(place)}
                      onDirections={() => handleStartDirectionsTo(place)}
                      onToggleSave={() =>
                        isSaved(place) ? onRemoveSaved(place) : onSavePlace(place)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'directions' && (
            <div className="space-y-4">
              <form onSubmit={handleGetDirections} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex-1 space-y-2">
                    <input
                      type="text"
                      value={startInput}
                      onChange={(e) => setStartInput(e.target.value)}
                      placeholder="Choose starting point (or 'Your location')"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1a73e8]"
                    />
                    <input
                      type="text"
                      value={endInput}
                      onChange={(e) => setEndInput(e.target.value)}
                      placeholder="Choose destination (e.g. India Gate, AIIMS)"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#1a73e8]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSwapEndpoints}
                    title="Swap start and destination"
                    className="p-2 rounded-full hover:bg-slate-100 text-slate-600"
                  >
                    <ArrowUpDown className="w-4 h-4" />
                  </button>
                </div>

                {routeError && (
                  <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {routeError}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={routeLoading || !endInput.trim()}
                    className="flex-1 py-2 px-4 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] disabled:opacity-50 text-white text-sm font-medium transition-colors"
                  >
                    {routeLoading ? 'Calculating...' : 'Get Directions'}
                  </button>
                  {activeRoute && (
                    <button
                      type="button"
                      onClick={onClearRoute}
                      className="py-2 px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 text-sm"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </form>

              {activeRoute && (
                <div className="border border-slate-200 rounded-xl p-3.5 bg-blue-50/40 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-lg font-bold text-[#1a73e8]">
                      {formatDuration(activeRoute.durationSeconds)}
                    </span>
                    <span className="text-sm font-medium text-slate-600">
                      {formatDistance(activeRoute.distanceMeters)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Fastest driving route via OSRM
                  </div>

                  <div className="max-h-64 overflow-y-auto sidebar-scroll divide-y divide-slate-200/70 pt-1">
                    {activeRoute.steps.map((step, idx) => (
                      <div key={idx} className="py-2 flex items-start justify-between gap-2 text-xs">
                        <span className="text-slate-700">{step.instruction}</span>
                        <span className="text-slate-400 whitespace-nowrap">
                          {formatDistance(step.distanceMeters)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'ask' && (
            <div className="flex flex-col h-full justify-between gap-3">
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    <Sparkles className="w-4 h-4 text-[#1a73e8]" />
                    Ask Maps Assistant
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Check live ambulance status, push notification readiness, or nearby landmarks.
                  </p>
                </div>

                <div className="space-y-2">
                  {askMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#1a73e8] text-white ml-8'
                          : 'bg-slate-100 text-slate-800 mr-6'
                      }`}
                    >
                      {msg.text}
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAskSubmit} className="flex items-center gap-2 pt-2">
                <input
                  type="text"
                  value={askInput}
                  onChange={(e) => setAskInput(e.target.value)}
                  placeholder="Ask about ambulances or routes..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-full focus:outline-none focus:border-[#1a73e8]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-full bg-[#1a73e8] text-white text-xs font-medium hover:bg-[#1557b0]"
                >
                  Ask
                </button>
              </form>
            </div>
          )}

          {activeTab === 'saved' && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Saved Places ({savedPlaces.length})
              </h3>
              {savedPlaces.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No saved places yet. Bookmark any place from Search to save it here.
                </p>
              ) : (
                savedPlaces.map((place) => (
                  <div
                    key={place.id}
                    className="p-3 rounded-xl border border-slate-200 hover:border-slate-300 flex items-start justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => handlePickPlace(place)}
                      className="text-left flex-1"
                    >
                      <div className="text-sm font-medium text-slate-800">{place.name}</div>
                      <div className="text-xs text-slate-500 line-clamp-1">{place.address}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(place)}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="Remove saved place"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'recents' && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Activity ({recentItems.length})
              </h3>
              {recentItems.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Your recent searches and directions will appear here.
                </p>
              ) : (
                recentItems.map((item) => (
                  <button
                    key={item.id + item.timestamp}
                    type="button"
                    onClick={() => handlePickPlace(item)}
                    className="w-full text-left p-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-start gap-2.5"
                  >
                    <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-sm font-medium text-slate-800">{item.name}</div>
                      <div className="text-xs text-slate-500 line-clamp-1">{item.address}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer Emergency Monitor Pill */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-white flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Siren className="w-3.5 h-3.5 text-red-600" />
            <span>1km Proximity Alert Active</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)}
          </span>
        </div>
      </aside>

      {/* Collapse / Expand Sidebar Handle (Google Maps Style) */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        className={`fixed top-1/2 -translate-y-1/2 z-20 w-6 h-12 bg-white border border-slate-200 shadow-md rounded-r-lg flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-all duration-300 ${
          isOpen ? 'left-[400px] hidden sm:flex' : 'left-0 flex'
        }`}
      >
        {isOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>
    </>
  );
}

function PlaceRow({ place, saved, onSelect, onDirections, onToggleSave }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200/90 hover:border-blue-300 hover:bg-blue-50/20 transition-all">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onSelect} className="flex items-start gap-2.5 text-left flex-1">
          <MapPin className="w-4 h-4 text-[#ea4335] mt-0.5 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-slate-800">{place.name}</div>
            <div className="text-xs text-slate-500 line-clamp-2">{place.address}</div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSave}
            title={saved ? 'Saved' : 'Save place'}
            className={`p-1.5 rounded-full hover:bg-slate-100 ${
              saved ? 'text-[#1a73e8]' : 'text-slate-400'
            }`}
          >
            <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={onDirections}
            title="Directions"
            className="p-1.5 rounded-full text-[#1a73e8] hover:bg-blue-50"
          >
            <Navigation className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
