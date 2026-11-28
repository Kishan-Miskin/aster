import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';

interface JoinGameScreenProps {
  initialName: string;
  initialCode: string;
  loading: boolean;
  error: string | null;
  onSubmit: (playerName: string, roomCode: string) => void;
  onBack: () => void;
}

export function JoinGameScreen({
  initialName,
  initialCode,
  loading,
  error,
  onSubmit,
  onBack,
}: JoinGameScreenProps) {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(initialCode.toUpperCase());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(name, code.trim().toUpperCase());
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
        <h1 className="text-lg font-bold">Join Game</h1>
      </header>

      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-5"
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
            placeholder="e.g. Sam"
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3.5 text-base text-white focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
            6-Character Room Code
          </label>
          <input
            type="text"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            className="mt-1.5 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3.5 text-center font-mono text-2xl font-bold tracking-[0.3em] text-white uppercase focus:border-emerald-500 focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || code.trim().length < 6}
          className="mt-4 w-full rounded-2xl bg-white py-4 text-lg font-bold text-zinc-950 active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? 'Joining...' : 'Join Lobby'}
        </button>
      </form>
    </div>
  );
}
