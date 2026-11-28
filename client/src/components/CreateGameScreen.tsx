import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { DEFAULT_HOST_SETTINGS, type HostSettings, type LocationUpdate } from '@hunt/shared';
import { GameMap } from './GameMap';

interface CreateGameScreenProps {
  initialName: string;
  myLocation: LocationUpdate | null;
  loading: boolean;
  error: string | null;
  onSubmit: (playerName: string, settings: HostSettings) => void;
  onBack: () => void;
}

export function CreateGameScreen({
  initialName,
  myLocation,
  loading,
  error,
  onSubmit,
  onBack,
}: CreateGameScreenProps) {
  const [name, setName] = useState(initialName);
  const [settings, setSettings] = useState<HostSettings>(() => ({
    ...DEFAULT_HOST_SETTINGS,
    center: myLocation
      ? { lat: myLocation.lat, lng: myLocation.lng }
      : DEFAULT_HOST_SETTINGS.center,
  }));
  const [limitPingRadius, setLimitPingRadius] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(name, {
      ...settings,
      pingRadiusMeters: limitPingRadius
        ? settings.pingRadiusMeters ?? 250
        : null,
    });
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-zinc-950 text-zinc-50">
      <header className="safe-top flex items-center gap-3 border-b border-zinc-800 px-4 pb-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-900 hover:text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold">Create Game</h1>
      </header>

      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-4 pb-8"
      >
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Your Name
          </label>
          <input
            type="text"
            required
            maxLength={24}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Alex"
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-base text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Play Area (tap map to move center)
            </label>
            <span className="text-sm font-bold text-white">
              {settings.radiusMeters >= 1000
                ? `${(settings.radiusMeters / 1000).toFixed(1)} km`
                : `${settings.radiusMeters} m`}
            </span>
          </div>
          <div className="mt-2 h-56 overflow-hidden rounded-2xl border border-zinc-800">
            <GameMap
              center={settings.center}
              radiusMeters={settings.radiusMeters}
              myLocation={myLocation}
              interactiveCenter
              onCenterChange={(center) =>
                setSettings((s) => ({ ...s, center }))
              }
            />
          </div>
          <input
            type="range"
            min={200}
            max={5000}
            step={50}
            value={settings.radiusMeters}
            onChange={(e) =>
              setSettings((s) => ({
                ...s,
                radiusMeters: Number(e.target.value),
              }))
            }
            className="mt-3 w-full accent-white"
          />
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Shrinking Zone
              </div>
              <div className="text-[11px] text-zinc-500">
                Gradually closes in to {settings.minRadiusMeters}m over match
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setSettings((s) => ({ ...s, shrinkZone: !s.shrinkZone }))
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                settings.shrinkZone
                  ? 'bg-white text-zinc-950'
                  : 'border border-zinc-700 bg-zinc-950 text-zinc-400'
              }`}
            >
              {settings.shrinkZone ? 'ON' : 'OFF'}
            </button>
          </div>
          {settings.shrinkZone && (
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Final zone radius</span>
                <span className="font-bold text-white">
                  {settings.minRadiusMeters} m
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={Math.min(1000, settings.radiusMeters)}
                step={15}
                value={settings.minRadiusMeters}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    minRadiusMeters: Number(e.target.value),
                  }))
                }
                className="mt-1 w-full accent-white"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">
              Game Duration (min)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={Math.round(settings.durationSeconds / 60)}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  durationSeconds: Math.max(1, Number(e.target.value)) * 60,
                }))
              }
              className="mt-1 w-full bg-transparent text-lg font-bold text-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">
              Head Start (sec)
            </label>
            <input
              type="number"
              min={0}
              max={300}
              step={10}
              value={settings.headStartSeconds}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  headStartSeconds: Math.max(0, Number(e.target.value)),
                }))
              }
              className="mt-1 w-full bg-transparent text-lg font-bold text-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">Hunters</label>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.hunterCount}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  hunterCount: Math.max(1, Number(e.target.value)),
                }))
              }
              className="mt-1 w-full bg-transparent text-lg font-bold text-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">
              Ping Cooldown (sec)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              step={5}
              value={settings.pingCooldownSeconds}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  pingCooldownSeconds: Math.max(5, Number(e.target.value)),
                }))
              }
              className="mt-1 w-full bg-transparent text-lg font-bold text-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">
              Tag Distance (m)
            </label>
            <input
              type="number"
              min={3}
              max={50}
              value={settings.tagDistanceMeters}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  tagDistanceMeters: Math.max(3, Number(e.target.value)),
                }))
              }
              className="mt-1 w-full bg-transparent text-lg font-bold text-white focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <label className="block text-xs text-zinc-400">
              Ping Reveal Range
            </label>
            <button
              type="button"
              onClick={() => setLimitPingRadius((v) => !v)}
              className="mt-1 text-left text-sm font-bold text-emerald-400"
            >
              {limitPingRadius
                ? `${settings.pingRadiusMeters ?? 250} m`
                : 'Whole Area'}
            </button>
          </div>
        </div>

        {limitPingRadius && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Reveal runners within</span>
              <span className="font-bold text-white">
                {settings.pingRadiusMeters ?? 250} m
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={2000}
              step={50}
              value={settings.pingRadiusMeters ?? 250}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  pingRadiusMeters: Number(e.target.value),
                }))
              }
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-auto w-full rounded-2xl bg-white py-4 text-lg font-bold text-zinc-950 active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Creating Room...' : 'Create Room'}
        </button>
      </form>
    </div>
  );
}
