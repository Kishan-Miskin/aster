import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  LogOut,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  LatLng,
  LocationUpdate,
  PublicPlayer,
  PublicRoomState,
} from '@hunt/shared';
import { GameMap } from './GameMap';
import { MockLocationBar } from './MockLocationBar';
import { useWakeLock } from '../lib/useWakeLock';

interface RunnerScreenProps {
  room: PublicRoomState;
  me: PublicPlayer;
  myLocation: LocationUpdate | null;
  weakGps: boolean;
  pingAlertAt: number | null;
  outOfBounds: { outside: boolean; secondsRemaining: number | null };
  muted: boolean;
  onToggleMute: () => void;
  mockMode: boolean;
  onMockLocationChange: (loc: LocationUpdate) => void;
  onLeaveGame: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function RunnerScreen({
  room,
  me,
  myLocation,
  weakGps,
  pingAlertAt,
  outOfBounds,
  muted,
  onToggleMute,
  mockMode,
  onMockLocationChange,
  onLeaveGame,
}: RunnerScreenProps) {
  useWakeLock(true);

  const [secondsLeft, setSecondsLeft] = useState(() =>
    room.gameEndsAt
      ? Math.max(0, Math.ceil((room.gameEndsAt - Date.now()) / 1000))
      : 0
  );
  const [showRevealedBanner, setShowRevealedBanner] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (room.gameEndsAt) {
        setSecondsLeft(
          Math.max(0, Math.ceil((room.gameEndsAt - Date.now()) / 1000))
        );
      }
    }, 500);
    return () => clearInterval(id);
  }, [room.gameEndsAt]);

  useEffect(() => {
    if (!pingAlertAt) return;
    setShowRevealedBanner(true);
    const t = setTimeout(() => setShowRevealedBanner(false), 4000);
    return () => clearTimeout(t);
  }, [pingAlertAt]);

  const runnersLeft = room.players.filter(
    (p) => p.role === 'RUNNER' && p.status === 'HIDING'
  ).length;
  const totalRunners = room.players.filter((p) => p.role === 'RUNNER').length;
  const isCaught = me.status === 'CAUGHT';

  const handleTeleport = (pos: LatLng) => {
    onMockLocationChange({
      lat: pos.lat,
      lng: pos.lng,
      accuracy: 5,
      timestamp: Date.now(),
    });
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-zinc-950 text-zinc-50">
      {/* Top HUD */}
      <header className="safe-top z-20 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/95 px-3 pb-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`rounded-lg px-2.5 py-1 text-xs font-black uppercase tracking-wider ${
              isCaught
                ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
            }`}
          >
            {isCaught ? 'CAUGHT' : 'HIDING'}
          </span>
          <div className="font-mono text-xl font-black text-white">
            {formatTimer(secondsLeft)}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-zinc-900 px-2 py-1 text-xs font-semibold text-zinc-300">
            Zone {room.currentRadiusMeters}m
          </div>
          <div className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-semibold text-zinc-300">
            {runnersLeft}/{totalRunners} left
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300"
            title={muted ? 'Unmute sounds' : 'Mute sounds'}
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-zinc-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-emerald-400" />
            )}
          </button>
          <button
            type="button"
            onClick={onLeaveGame}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-300"
            title="Leave game"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Alerts Stack */}
      <div className="z-20 space-y-1 px-3 pt-2 empty:hidden">
        {!myLocation && (
          <div className="flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-950/80 px-3 py-2 text-xs font-semibold text-blue-200">
            <Radio className="h-4 w-4 animate-pulse" />
            Searching for GPS signal...
          </div>
        )}

        {weakGps && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/80 px-3 py-2 text-xs font-semibold text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Weak GPS (&gt;50m accuracy). Move to an open sky area.
          </div>
        )}

        {showRevealedBanner && !isCaught && (
          <div className="flex items-center gap-2 rounded-xl border-2 border-red-500 bg-red-600 px-3.5 py-2.5 text-sm font-black text-white shadow-lg">
            <Eye className="h-5 w-5 shrink-0" />
            <span>YOU WERE REVEALED! A hunter just pinged. Move!</span>
          </div>
        )}

        {outOfBounds.outside && !isCaught && (
          <div className="flex items-center justify-between rounded-xl border-2 border-amber-400 bg-amber-600 px-3.5 py-2.5 text-sm font-black text-zinc-950 shadow-lg">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              Outside play area! Return inside!
            </span>
            <span className="font-mono text-lg">
              {outOfBounds.secondsRemaining ?? 0}s
            </span>
          </div>
        )}
      </div>

      {/* Map */}
      <div className="relative flex-1">
        <GameMap
          center={room.settings.center}
          radiusMeters={room.currentRadiusMeters}
          initialRadiusMeters={room.settings.radiusMeters}
          myLocation={myLocation}
          myRole="RUNNER"
          mockMode={mockMode}
          onMockTeleport={handleTeleport}
        />

        {isCaught && (
          <div className="absolute inset-0 z-[500] flex items-center justify-center bg-black/70 p-6">
            <div className="w-full max-w-sm rounded-2xl border border-red-500/50 bg-zinc-900 p-6 text-center space-y-3">
              <div className="text-xs font-bold uppercase tracking-widest text-red-400">
                Eliminated
              </div>
              <h2 className="text-3xl font-black text-white">You were CAUGHT</h2>
              <p className="text-sm text-zinc-400">
                Wait for the round to finish or leave the game.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Wake Lock / Screen Notice */}
      <div className="safe-bottom border-t border-zinc-800 bg-zinc-900/90 px-4 pt-2 text-center text-xs font-medium text-zinc-400">
        Keep this screen open — GPS tracking pauses if your phone locks.
      </div>

      {mockMode && (
        <MockLocationBar
          center={room.settings.center}
          radiusMeters={room.settings.radiusMeters}
          location={myLocation}
          onChange={onMockLocationChange}
        />
      )}
    </div>
  );
}
