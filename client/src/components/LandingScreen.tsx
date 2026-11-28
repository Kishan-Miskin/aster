import { useState } from 'react';
import { Download, Plus, Shield, Users, X } from 'lucide-react';
import { usePwaInstall } from '../lib/usePwaInstall';
import { HuntLogo } from './HuntLogo';

interface LandingScreenProps {
  onCreateClick: () => void;
  onJoinClick: () => void;
  onOpenPrivacy: () => void;
  mockMode: boolean;
  onToggleMockMode: () => void;
  offline: boolean;
}

export function LandingScreen({
  onCreateClick,
  onJoinClick,
  onOpenPrivacy,
  mockMode,
  onToggleMockMode,
  offline,
}: LandingScreenProps) {
  const { isInstalled, canInstallAndroid, isIos, promptAndroidInstall } =
    usePwaInstall();
  const [showDownloadModal, setShowDownloadModal] = useState(false);

  const showInstallButton = !isInstalled && (canInstallAndroid || isIos);

  const handleInstallClick = async () => {
    if (canInstallAndroid) {
      const accepted = await promptAndroidInstall();
      if (accepted) setShowDownloadModal(false);
    } else {
      setShowDownloadModal(true);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-zinc-950 px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-zinc-50">
      <div className="my-auto mx-auto w-full max-w-md space-y-7 py-4">
        {offline && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-950/60 px-4 py-3 text-center text-sm font-medium text-amber-200">
            You are offline. ASTER requires an internet connection to play.
          </div>
        )}

        <div className="pt-6 text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <HuntLogo className="h-16 w-16 shadow-xl" />
          </div>
          <h1 className="text-5xl font-black tracking-[0.22em] text-white">
            ASTER
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Real-world outdoor hide &amp; seek. Shrinking zone, 4s radar pings.
          </p>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={onCreateClick}
            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-lg font-bold text-zinc-950 shadow-lg active:scale-[0.98]"
          >
            <Plus className="h-6 w-6" />
            Create Game
          </button>

          <button
            type="button"
            onClick={onJoinClick}
            className="flex w-full items-center justify-center gap-3 rounded-2xl border border-zinc-700 bg-zinc-900 px-6 py-4 text-lg font-bold text-white active:scale-[0.98]"
          >
            <Users className="h-6 w-6" />
            Join Game
          </button>

          {showInstallButton && (
            <button
              type="button"
              onClick={handleInstallClick}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-950 px-6 py-3.5 text-base font-semibold text-zinc-200 active:scale-[0.98]"
            >
              <Download className="h-5 w-5" />
              Download App
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2 text-sm text-zinc-300">
          <div className="font-semibold text-white">How it works</div>
          <ul className="space-y-1 text-zinc-400">
            <li>
              • <span className="font-semibold text-emerald-400">Runners</span>{' '}
              hide inside the zone and stay out of reach.
            </li>
            <li>
              • <span className="font-semibold text-red-400">Hunters</span>{' '}
              tap <span className="font-semibold text-white">PING</span> to
              reveal runners for 4 seconds, then{' '}
              <span className="font-semibold text-white">TAG</span> within 10m.
            </li>
          </ul>
        </div>
      </div>

      <div className="mx-auto mt-6 flex w-full max-w-md flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-4 text-xs text-zinc-500">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleInstallClick}
            title="Download App"
            aria-label="Download App"
            className="flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-200 hover:border-zinc-600 hover:text-white active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download App</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivacy}
            className="flex items-center gap-1.5 text-zinc-400 hover:text-white"
          >
            <Shield className="h-4 w-4" />
            Privacy
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMockMode}
          className={`rounded-lg border px-2.5 py-1.5 font-medium ${
            mockMode
              ? 'border-amber-500 bg-amber-950/60 text-amber-300'
              : 'border-zinc-800 bg-zinc-900 text-zinc-400'
          }`}
        >
          {mockMode ? 'Mock GPS: ON' : 'Dev Mock GPS'}
        </button>
      </div>

      {showDownloadModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5 text-zinc-100 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <HuntLogo className="h-8 w-8" />
                <h2 className="text-lg font-bold">Download ASTER App</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                className="rounded-lg p-1 text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {isInstalled ? (
              <p className="mt-4 text-sm text-zinc-300">
                ASTER is already installed on your device and connected to the
                live game server.
              </p>
            ) : canInstallAndroid ? (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-zinc-300">
                  Install ASTER as a standalone app on your device for
                  full-screen play and quick access.
                </p>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-base font-bold text-zinc-950 active:scale-[0.98]"
                >
                  <Download className="h-5 w-5" />
                  Download App (PWA)
                </button>
              </div>
            ) : isIos ? (
              <ol className="mt-4 space-y-3 text-sm text-zinc-300">
                <li>
                  1. Tap the <strong className="text-white">Share</strong> button
                  at the bottom of Safari.
                </li>
                <li>
                  2. Scroll down and tap{' '}
                  <strong className="text-white">Add to Home Screen</strong>.
                </li>
                <li>
                  3. Tap <strong className="text-white">Add</strong> in the top
                  right corner.
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-zinc-300">
                <p>
                  To install ASTER as an app, open your browser menu (⋮ or
                  address bar install icon) and select{' '}
                  <strong className="text-white">Install ASTER</strong> or{' '}
                  <strong className="text-white">Add to Home Screen</strong>.
                </p>
                <p className="text-xs text-zinc-500">
                  Note: Direct one-tap PWA install requires HTTPS (or localhost)
                  in a supported browser like Chrome or Edge.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowDownloadModal(false)}
              className="mt-5 w-full rounded-xl border border-zinc-700 bg-zinc-950 py-3 text-sm font-semibold text-zinc-300"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
