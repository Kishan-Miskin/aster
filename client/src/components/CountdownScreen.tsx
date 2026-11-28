import { useEffect, useState } from 'react';
import { EyeOff, LogOut, Timer } from 'lucide-react';
import type { LatLng, LocationUpdate, PublicRoomState, Role } from '@hunt/shared';
import { GameMap } from './GameMap';
import { MockLocationBar } from './MockLocationBar';

interface CountdownScreenProps {
  room: PublicRoomState;
  myRole: Role;
  myLocation: LocationUpdate | null;
  mockMode: boolean;
  onMockLocationChange: (loc: LocationUpdate) => void;
  onLeaveGame: () => void;
}

export function CountdownScreen({
  room,
  myRole,
  myLocation,
  mockMode,
  onMockLocationChange,
  onLeaveGame,
}: CountdownScreenProps) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    room.countdownEndsAt
      ? Math.max(0, Math.ceil((room.countdownEndsAt - Date.now()) / 1000))
      : 0
  );

  useEffect(() => {
    const id = setInterval(() => {
      if (room.countdownEndsAt) {
        setSecondsLeft(
          Math.max(0, Math.ceil((room.countdownEndsAt - Date.now()) / 1000))
        );
      }
    }, 250);
    return () => clearInterval(id);
  }, [room.countdownEndsAt]);

  const handleTeleport = (pos: LatLng) => {
    onMockLocationChange({
      lat: pos.lat,
      lng: pos.lng,
      accuracy: 5,
      timestamp: Date.now(),
    });
  };

  if (myRole === 'HUNTER') {
    return (
      <div className="flex h-[100dvh] flex-col justify-between bg-zinc-950 p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-zinc-50">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onLeaveGame}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300"
          >
            <LogOut className="h-4 w-4" />
            Leave
          </button>
        </div>

        <div className="mx-auto max-w-sm text-center space-y-5">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-500/15 border border-red-500/40 text-red-400">
            <EyeOff className="h-10 w-10" />
          </div>
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-red-400">
            You are a Hunter
          </div>
          <h1 className="text-3xl font-black text-white">
            Waiting for release
          </h1>
          <div className="font-mono text-7xl font-black text-red-500">
            {secondsLeft}s
          </div>
          <p className="text-sm text-zinc-400">
            Runners are getting a head start to hide. Stay put until the
            countdown hits zero.
          </p>
        </div>

        <div className="text-center text-xs text-zinc-600">
          Keep this screen open
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col bg-zinc-950 text-zinc-50">
      <div className="safe-top flex items-center justify-between border-b border-emerald-500/30 bg-emerald-950/60 px-4 pb-3">
        <div className="flex items-center gap-2.5">
          <Timer className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
              Head Start — Go Hide!
            </div>
            <div className="font-mono text-xl font-black text-white">
              Hunters release in {secondsLeft}s
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLeaveGame}
          className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300"
        >
          Leave
        </button>
      </div>

      <div className="relative flex-1">
        <GameMap
          center={room.settings.center}
          radiusMeters={room.settings.radiusMeters}
          myLocation={myLocation}
          myRole="RUNNER"
          mockMode={mockMode}
          onMockTeleport={handleTeleport}
        />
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
