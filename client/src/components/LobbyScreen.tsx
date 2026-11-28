import { useState } from 'react';
import { Check, Copy, LogOut, Play, QrCode, Shuffle, WifiOff } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type { PublicRoomState, Role } from '@hunt/shared';
import { HuntLogo } from './HuntLogo';

interface LobbyScreenProps {
  room: PublicRoomState;
  myPlayerId: string;
  error: string | null;
  onAssignRole: (targetPlayerId: string, role: Role) => void;
  onRandomizeRoles: () => void;
  onStartGame: () => void;
  onLeaveGame: () => void;
}

export function LobbyScreen({
  room,
  myPlayerId,
  error,
  onAssignRole,
  onRandomizeRoles,
  onStartGame,
  onLeaveGame,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  const isHost = room.hostId === myPlayerId;
  const shareUrl = `${window.location.origin}/?room=${room.code}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const hunterCount = room.players.filter((p) => p.role === 'HUNTER').length;
  const runnerCount = room.players.filter((p) => p.role === 'RUNNER').length;
  const canStart =
    room.players.length >= 2 && hunterCount >= 1 && runnerCount >= 1;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-zinc-950 text-zinc-50">
      <header className="safe-top flex items-center justify-between border-b border-zinc-800 px-4 pb-3">
        <div className="flex items-center gap-3">
          <HuntLogo className="h-10 w-10" />
          <div>
            <span className="text-[10px] uppercase tracking-wider text-zinc-400">
              Room Code
            </span>
            <div className="font-mono text-2xl font-black tracking-widest text-white leading-none">
              {room.code}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLeaveGame}
          className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-300"
        >
          <LogOut className="h-4 w-4" />
          Leave
        </button>
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4 pb-8">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-3 text-sm font-semibold text-white active:scale-[0.98]"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Share Link
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowQr((v) => !v)}
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm font-semibold text-white"
          >
            <QrCode className="h-4 w-4" />
            QR
          </button>
        </div>

        {showQr && (
          <div className="flex flex-col items-center rounded-2xl border border-zinc-800 bg-white p-5 text-zinc-950">
            <QRCodeSVG value={shareUrl} size={180} />
            <p className="mt-2 text-xs font-semibold text-zinc-600">
              Scan to open &amp; join room {room.code}
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">
              Players ({room.players.length})
            </h2>
            <div className="flex gap-2 text-xs font-bold">
              <span className="text-emerald-400">{runnerCount} Runners</span>
              <span className="text-zinc-600">•</span>
              <span className="text-red-400">{hunterCount} Hunters</span>
            </div>
          </div>

          <div className="space-y-2">
            {room.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">{p.name}</span>
                  {p.id === room.hostId && (
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                      Host
                    </span>
                  )}
                  {p.id === myPlayerId && (
                    <span className="text-xs text-zinc-500">(You)</span>
                  )}
                  {!p.connected && (
                    <WifiOff className="h-3.5 w-3.5 text-zinc-500" />
                  )}
                </div>

                {isHost ? (
                  <button
                    type="button"
                    onClick={() =>
                      onAssignRole(
                        p.id,
                        p.role === 'HUNTER' ? 'RUNNER' : 'HUNTER'
                      )
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                      p.role === 'HUNTER'
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                        : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    }`}
                  >
                    {p.role}
                  </button>
                ) : (
                  <span
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase ${
                      p.role === 'HUNTER'
                        ? 'bg-red-500/20 text-red-400'
                        : 'bg-emerald-500/20 text-emerald-400'
                    }`}
                  >
                    {p.role}
                  </span>
                )}
              </div>
            ))}
          </div>

          {isHost && (
            <button
              type="button"
              onClick={onRandomizeRoles}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-sm font-semibold text-zinc-200"
            >
              <Shuffle className="h-4 w-4" />
              Randomize Roles ({room.settings.hunterCount} Hunter
              {room.settings.hunterCount > 1 ? 's' : ''})
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3.5 text-xs text-zinc-400 grid grid-cols-2 gap-y-1.5">
          <span>
            Zone:{' '}
            <strong className="text-zinc-200">
              {room.settings.radiusMeters}m
            </strong>
          </span>
          <span>
            Duration:{' '}
            <strong className="text-zinc-200">
              {Math.round(room.settings.durationSeconds / 60)}m
            </strong>
          </span>
          <span>
            Head start:{' '}
            <strong className="text-zinc-200">
              {room.settings.headStartSeconds}s
            </strong>
          </span>
          <span>
            Ping cooldown:{' '}
            <strong className="text-zinc-200">
              {room.settings.pingCooldownSeconds}s
            </strong>
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {isHost ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={onStartGame}
            className="mt-auto flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-lg font-bold text-zinc-950 active:scale-[0.98] disabled:opacity-40"
          >
            <Play className="h-5 w-5 fill-current" />
            {canStart
              ? 'Start Game'
              : 'Need 2+ players (1 Hunter, 1 Runner)'}
          </button>
        ) : (
          <div className="mt-auto rounded-2xl border border-zinc-800 bg-zinc-900 py-4 text-center text-sm font-semibold text-zinc-400">
            Waiting for host to start...
          </div>
        )}
      </div>
    </div>
  );
}
