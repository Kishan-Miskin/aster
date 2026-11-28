import { RotateCcw, Trophy } from 'lucide-react';
import type { GameEndSummary } from '@hunt/shared';

interface EndScreenProps {
  summary: GameEndSummary;
  isHost: boolean;
  onPlayAgain: () => void;
  onLeave: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export function EndScreen({
  summary,
  isHost,
  onPlayAgain,
  onLeave,
}: EndScreenProps) {
  const runnersWon = summary.winner === 'RUNNER';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-zinc-950 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-zinc-50">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6">
        <div
          className={`rounded-3xl border p-6 text-center ${
            runnersWon
              ? 'border-emerald-500/40 bg-emerald-950/40'
              : 'border-red-500/40 bg-red-950/40'
          }`}
        >
          <div
            className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
              runnersWon
                ? 'bg-emerald-500/20 text-emerald-400'
                : 'bg-red-500/20 text-red-400'
            }`}
          >
            <Trophy className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-black text-white">
            {runnersWon ? 'Runners Win!' : 'Hunters Win!'}
          </h1>
          <p className="mt-1 text-sm text-zinc-300">
            {summary.reason === 'ALL_CAUGHT'
              ? 'All runners were caught.'
              : 'Time expired with runners still hiding.'}
          </p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Match Duration: {formatDuration(summary.durationSeconds)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
          <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
            Match Stats
          </h2>
          <div className="space-y-2">
            {summary.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <div className="font-bold text-white">{p.name}</div>
                  <div
                    className={`text-xs font-semibold ${
                      p.role === 'HUNTER' ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {p.role} • {p.status}
                  </div>
                </div>
                <div className="text-right text-xs text-zinc-300">
                  {p.role === 'HUNTER' ? (
                    <>
                      <div>
                        <strong>{p.tagsCount}</strong> tags
                      </div>
                      <div className="text-zinc-500">{p.pingsUsed} pings</div>
                    </>
                  ) : (
                    <div>
                      Survived{' '}
                      <strong>{formatDuration(p.survivalTimeSeconds)}</strong>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-auto space-y-2.5">
          {isHost ? (
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-lg font-bold text-zinc-950"
            >
              <RotateCcw className="h-5 w-5" />
              Play Again
            </button>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 py-3.5 text-center text-sm text-zinc-400">
              Waiting for host to start another round...
            </div>
          )}

          <button
            type="button"
            onClick={onLeave}
            className="w-full rounded-2xl border border-zinc-700 py-3.5 text-sm font-semibold text-zinc-300"
          >
            Leave Game
          </button>
        </div>
      </div>
    </div>
  );
}
