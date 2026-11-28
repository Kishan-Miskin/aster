import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(
      () => (window.__deferredPwaPrompt as BeforeInstallPromptEvent | null) ?? null
    );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (window.__deferredPwaPrompt && !deferredPrompt) {
      setDeferredPrompt(window.__deferredPwaPrompt as BeforeInstallPromptEvent);
    }
    const checkStandalone = () => {
      const standaloneMedia = window.matchMedia(
        '(display-mode: standalone)'
      ).matches;
      const iosStandalone =
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
      setIsInstalled(standaloneMedia || iosStandalone);
    };

    checkStandalone();

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    const isSafari = /safari/.test(ua) && !/crios|fxios|android/.test(ua);
    setIsIos(iosDevice && isSafari);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__deferredPwaPrompt = e;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [deferredPrompt]);

  const promptAndroidInstall = async (): Promise<boolean> => {
    const promptEvt =
      deferredPrompt ||
      (window.__deferredPwaPrompt as BeforeInstallPromptEvent | null);
    if (!promptEvt) return false;
    await promptEvt.prompt();
    const choice = await promptEvt.userChoice;
    if (choice.outcome === 'accepted') {
      window.__deferredPwaPrompt = null;
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstalled,
    canInstallAndroid: !isInstalled && deferredPrompt !== null,
    isIos: !isInstalled && isIos,
    promptAndroidInstall,
  };
}
