import { AlertTriangle, MapPin, ShieldCheck } from 'lucide-react';
import type { GpsPermissionState } from '../lib/useGeolocation';

interface PermissionsScreenProps {
  permissionState: GpsPermissionState;
  error: string | null;
  loading: boolean;
  onRequest: () => void;
  onBack: () => void;
}

export function PermissionsScreen({
  permissionState,
  error,
  loading,
  onRequest,
  onBack,
}: PermissionsScreenProps) {
  const isBlocked =
    permissionState === 'denied' || permissionState === 'unavailable';

  return (
    <div className="flex min-h-[100dvh] flex-col justify-center bg-zinc-950 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-zinc-50">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 space-y-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-white">
          <MapPin className="h-6 w-6" />
        </div>

        <div>
          <h2 className="text-2xl font-bold text-white">
            Location Access Required
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-zinc-300">
            ASTER shares your live location with the game server{' '}
            <strong className="text-white">only while you are in a game</strong>{' '}
            so hunters can ping and tag within 10 metres. Location history is
            never saved.
          </p>
        </div>

        <div className="flex items-start gap-3 rounded-xl bg-zinc-950/70 p-3.5 text-xs text-zinc-400">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
          <span>
            You can tap <strong>Leave game</strong> at any time to immediately
            stop GPS tracking.
          </span>
        </div>

        {(error || isBlocked) && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-950/40 p-3.5 text-sm text-red-200">
            <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
            <div className="space-y-1">
              <p className="font-semibold">
                {permissionState === 'unavailable'
                  ? 'Geolocation unavailable'
                  : 'Location permission needed'}
              </p>
              <p className="text-xs text-red-300">
                {error ||
                  'Open your browser site settings (lock icon near URL) and allow Location access, then tap Retry.'}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onRequest}
            className="w-full rounded-xl bg-white py-3.5 text-base font-bold text-zinc-950 disabled:opacity-50"
          >
            {loading
              ? 'Checking GPS...'
              : isBlocked
                ? 'Retry Location Access'
                : 'Allow Location & Continue'}
          </button>

          <button
            type="button"
            onClick={onBack}
            className="w-full rounded-xl border border-zinc-700 py-3 text-sm font-semibold text-zinc-300"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
}
