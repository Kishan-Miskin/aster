import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  LogOut,
  Radio,
  Radar,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  LatLng,
  LocationUpdate,
  PingResult,
  PublicPlayer,
  PublicRoomState,
} from '@hunt/shared';
import { GameMap } from './GameMap';
import { MockLocationBar } from './MockLocationBar';
import { useWakeLock } from '../lib/useWakeLock';

interface HunterScreenProps {
  room: PublicRoomState;
  me: PublicPlayer;
  myLocation: LocationUpdate | null;
  weakGps: boolean;
  tagAvailable: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPing: () => Promise<PingResult | null>;
  onTag: () => Promise<void>;
  mockMode: boolean;
  onMockLocationChange: (loc: LocationUpdate) => void;
  onLeaveGame: () => void;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HunterScreen({
  room,
  me,
  myLocation,
  weakGps,
  tagAvailable,
  muted,
  onToggleMute,
  onPing,
  onTag,
  mockMode,
  onMockLocationChange,
  onLeaveGame,
}: HunterScreenProps) {
  useWakeLock(true);

  const [secondsLeft, setSecondsLeft] = useState(() =>
    room.gameEndsAt
      ? Math.max(0, Math.ceil((room.gameEndsAt - Date.now()) / 1000))
      : 0
  );
  const [pingSnapshot, setPingSnapshot] = useState<PingResult | null>(null);
  const [pingRevealMsLeft, setPingRevealMsLeft] = useState(0);
  const [cooldownEndsAt, setCooldownEndsAt] = useState<number>(0);
  const [cooldownSecLeft, setCooldownSecLeft] = useState(0);
  const [pingBusy, setPingBusy] = useState(false);
  const [tagBusy, setTagBusy] = useState(false);

  // Game timer & cooldown countdown
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      if (room.gameEndsAt) {
        setSecondsLeft(Math.max(0, Math.ceil((room.gameEndsAt - now) / 1000)));
      }
      if (cooldownEndsAt > now) {
        setCooldownSecLeft(Math.ceil((cooldownEndsAt - now) / 1000));
      } else {
        setCooldownSecLeft(0);
      }
    }, 200);
    return () => clearInterval(id);
  }, [room.gameEndsAt, cooldownEndsAt]);

  // Exact 4-second ping reveal window, then wipe pingSnapshot from client state
  useEffect(() => {
    if (!pingSnapshot) {
      setPingRevealMsLeft(0);
      return;
    }

    const update = () => {
      const remaining = pingSnapshot.expiresAt - Date.now();
      if (remaining <= 0) {
        setPingSnapshot(null); // Wipe runner positions from client state
        setPingRevealMsLeft(0);
      } else {
        setPingRevealMsLeft(remaining);
      }
    };

    update();
    const id = setInterval(update, 50);
    return () => clearInterval(id);
  }, [pingSnapshot]);

  const handlePingClick = async () => {
    if (pingBusy || cooldownSecLeft > 0) return;
    setPingBusy(true);
    try {
      const res = await onPing();
      if (res) {
        setPingSnapshot(res);
        setCooldownEndsAt(res.cooldownEndsAt);
      }
    } finally {
      setPingBusy(false);
    }
  };

  const handleTagClick = async () => {
    if (tagBusy || !tagAvailable) return;
    setTagBusy(true);
    try {
      await onTag();
    } finally {
      setTagBusy(false);
    }
  };

  const runnersLeft = room.players.filter(
    (p) => p.role === 'RUNNER' && p.status === 'HIDING'
  ).length;
  const totalRunners = room.players.filter((p) => p.role === 'RUNNER').length;

  const totalCooldown = room.settings.pingCooldownSeconds;
  const cooldownProgress =
    cooldownSecLeft > 0
      ? Math.max(0, Math.min(1, 1 - cooldownSecLeft / totalCooldown))
      : 1;
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashoffset = ringCircumference * (1 - cooldownProgress);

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
          <span className="rounded-lg border border-red-500/40 bg-red-500/20 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-red-400">
            HUNTER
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
            {runnersLeft}/{totalRunners} left • {me.pingsUsed}p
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
              <Volume2 className="h-4 w-4 text-red-400" />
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

      {/* Status & 4-second Ping Countdown Bar */}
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
            Weak GPS (&gt;50m). Tagging disabled until signal improves.
          </div>
        )}

        {pingSnapshot && (
          <div className="rounded-xl border border-red-500 bg-zinc-900/95 p-2.5 shadow-lg">
            <div className="flex items-center justify-between text-xs font-bold text-red-400">
              <span>
                PING ACTIVE — {pingSnapshot.runners.length} runner
                {pingSnapshot.runners.length === 1 ? '' : 's'} revealed
              </span>
              <span className="font-mono text-white">
                {(pingRevealMsLeft / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full bg-red-500 transition-[width] duration-75"
                style={{
                  width: `${Math.max(0, Math.min(100, (pingRevealMsLeft / 4000) * 100))}%`,
                }}
              />
            </div>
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
          myRole="HUNTER"
          pingRunners={pingSnapshot?.runners ?? null}
          mockMode={mockMode}
          onMockTeleport={handleTeleport}
        />
      </div>

      {/* Action Controls: PING + TAG */}
      <div className="safe-bottom z-20 border-t border-zinc-800 bg-zinc-950 px-4 pt-3">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <button
            type="button"
            disabled={pingBusy || cooldownSecLeft > 0}
            onClick={handlePingClick}
            className="relative flex flex-1 items-center justify-center gap-3 rounded-2xl bg-red-600 py-4 text-lg font-black text-white shadow-lg shadow-red-600/25 active:scale-[0.98] disabled:bg-zinc-800 disabled:text-zinc-400 disabled:shadow-none"
          >
            <div className="relative flex h-14 w-14 items-center justify-center">
              <svg className="h-14 w-14 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.2"
                  strokeWidth="5"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashoffset}
                  strokeLinecap="round"
                />
              </svg>
              <Radar className="absolute h-6 w-6" />
            </div>
            <div className="text-left">
              <div className="leading-none">PING</div>
              <div className="mt-1 text-xs font-semibold opacity-85">
                {cooldownSecLeft > 0
                  ? `Cooldown ${cooldownSecLeft}s`
                  : 'Reveal 4s'}
              </div>
            </div>
          </button>

          <button
            type="button"
            disabled={!tagAvailable || tagBusy || weakGps}
            onClick={handleTagClick}
            className={`flex h-[88px] w-32 flex-col items-center justify-center rounded-2xl font-black transition active:scale-[0.97] ${
              tagAvailable && !weakGps
                ? 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/30 animate-pulse'
                : 'border border-zinc-800 bg-zinc-900 text-zinc-500'
            }`}
          >
            <Crosshair className="h-6 w-6" />
            <span className="mt-1 text-base">TAG</span>
            <span className="text-[10px] font-semibold">
              {tagAvailable ? 'In range!' : `< ${room.settings.tagDistanceMeters}m`}
            </span>
          </button>
        </div>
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
