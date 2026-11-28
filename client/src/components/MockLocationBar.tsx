import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, MapPin } from 'lucide-react';
import type { LatLng, LocationUpdate } from '@hunt/shared';

interface MockLocationBarProps {
  center: LatLng;
  radiusMeters: number;
  location: LocationUpdate | null;
  onChange: (loc: LocationUpdate) => void;
}

// ~10 metres in latitude degrees
const STEP_LAT = 0.00009;
const STEP_LNG = 0.00011;

export function MockLocationBar({
  center,
  radiusMeters,
  location,
  onChange,
}: MockLocationBarProps) {
  const current = location ?? {
    lat: center.lat,
    lng: center.lng,
    accuracy: 5,
    timestamp: Date.now(),
  };

  const nudge = (dLat: number, dLng: number) => {
    onChange({
      lat: current.lat + dLat,
      lng: current.lng + dLng,
      accuracy: 5,
      timestamp: Date.now(),
    });
  };

  const teleportOutside = () => {
    const outsideDeg = (radiusMeters + 80) / 111320;
    onChange({
      lat: center.lat + outsideDeg,
      lng: center.lng,
      accuracy: 5,
      timestamp: Date.now(),
    });
  };

  return (
    <div className="bg-amber-950/95 border-t border-amber-500/40 px-3 py-2 text-xs text-amber-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-amber-300">
          <MapPin className="h-3.5 w-3.5" />
          <span>MOCK GPS (tap map to teleport)</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => nudge(STEP_LAT, 0)}
            className="rounded bg-amber-800/80 p-1.5 hover:bg-amber-700"
            title="Move North ~10m"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => nudge(-STEP_LAT, 0)}
            className="rounded bg-amber-800/80 p-1.5 hover:bg-amber-700"
            title="Move South ~10m"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, -STEP_LNG)}
            className="rounded bg-amber-800/80 p-1.5 hover:bg-amber-700"
            title="Move West ~10m"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => nudge(0, STEP_LNG)}
            className="rounded bg-amber-800/80 p-1.5 hover:bg-amber-700"
            title="Move East ~10m"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                lat: center.lat,
                lng: center.lng,
                accuracy: 5,
                timestamp: Date.now(),
              })
            }
            className="ml-1 rounded bg-emerald-800 px-2 py-1 font-medium text-white hover:bg-emerald-700"
          >
            Center
          </button>
          <button
            type="button"
            onClick={teleportOutside}
            className="rounded bg-red-800 px-2 py-1 font-medium text-white hover:bg-red-700"
          >
            Outside
          </button>
        </div>
      </div>
    </div>
  );
}
