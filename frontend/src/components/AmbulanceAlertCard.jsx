import React from 'react';
import { Siren, X, Navigation, Volume2, VolumeX } from 'lucide-react';

export default function AmbulanceAlertCard({
  alert,
  sidebarOpen,
  soundEnabled,
  onToggleSound,
  onFocusAmbulance,
  onDismiss,
}) {
  if (!alert) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`fixed bottom-5 z-30 transition-all duration-300 ${
        sidebarOpen ? 'left-4 md:left-[420px]' : 'left-4'
      } right-4 sm:right-auto sm:w-[390px]`}
    >
      <div className="animate-slide-up-alert bg-white rounded-2xl shadow-2xl border-2 border-red-600 overflow-hidden">
        {/* Emergency Red Header Bar */}
        <div className="bg-red-600 text-white px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-85" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-white" />
            </span>
            <Siren className="w-4 h-4" />
            <span className="text-xs font-bold tracking-wider uppercase">
              Emergency Proximity Alert
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
              className="p-1 rounded-full hover:bg-red-500/80 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss alert"
              className="p-1 rounded-full hover:bg-red-500/80 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* White Card Body */}
        <div className="p-4 bg-white">
          <p className="text-base font-bold text-red-700 leading-snug">
            {alert.message}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
            <span>
              Unit:{' '}
              <strong className="text-slate-900">
                {alert.ambulanceName || alert.ambulanceId}
              </strong>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold border border-red-200">
              {alert.distanceMeters}m away
            </span>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              Rate-limited: max 1 alert / 5 min per unit
            </span>
            <button
              type="button"
              onClick={() => onFocusAmbulance?.(alert.ambulanceLocation)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" />
              Locate on Map
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
