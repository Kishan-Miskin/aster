import { Shield, X } from 'lucide-react';

interface PrivacyModalProps {
  onClose: () => void;
}

export function PrivacyModal({ onClose }: PrivacyModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-6 text-zinc-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-400" />
            <h2 className="text-lg font-bold">Privacy &amp; Location</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
          <p>
            <strong className="text-white">Live use only:</strong> Your GPS
            coordinates are used solely during an active game to check play-area
            boundaries, verify tag distance, and respond to Hunter pings.
          </p>
          <p>
            <strong className="text-white">No history stored:</strong> The
            server keeps only your latest position in memory while the game is
            running. No location history is recorded or saved to any database.
          </p>
          <p>
            <strong className="text-white">Automatic deletion:</strong> All room
            and position data is wiped as soon as the game ends, when you tap{' '}
            <em>Leave game</em>, or after 30 minutes of inactivity.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-xl bg-emerald-500 py-3 font-bold text-zinc-950"
        >
          Close
        </button>
      </div>
    </div>
  );
}
