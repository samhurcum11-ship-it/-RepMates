import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type DeviceKind =
  | 'iphone'
  | 'ipad'
  | 'android_phone'
  | 'android_tablet'
  | 'chromeos'
  | 'windows'
  | 'mac'
  | 'linux'
  | 'other';

export type BrowserKind = 'chrome' | 'safari' | 'edge' | 'firefox' | 'other';

export interface InstallGuideInfo {
  device: DeviceKind;
  browser: BrowserKind;
  deviceLabel: string;
  buttonLabel: string;
  subtitle: string;
  steps: string[];
}

declare global {
  interface Window {
    __repmatesInstallPrompt?: BeforeInstallPromptEvent | null;
    __repmatesAppInstalled?: boolean;
  }
}

// ---------------------------------------------------------------------------
// Global singleton synced with the byte-0 listener in index.html so
// beforeinstallprompt is NEVER missed while the app bundle is loading.
// ---------------------------------------------------------------------------
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let initializedGlobalListeners = false;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function checkIsInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function ensureGlobalListeners() {
  if (typeof window === 'undefined' || initializedGlobalListeners) return;
  initializedGlobalListeners = true;

  sharedIsInstalled = Boolean(window.__repmatesAppInstalled) || checkIsStandalone();
  if (window.__repmatesInstallPrompt) {
    sharedDeferredPrompt = window.__repmatesInstallPrompt;
  }

  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener?.('change', (e: MediaQueryListEvent) => {
    if (e.matches) {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      window.__repmatesInstallPrompt = null;
      notifyListeners();
    }
  });

  const handlePrompt = (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    window.__repmatesInstallPrompt = sharedDeferredPrompt;
    notifyListeners();
  };

  const handleEarlyReady = () => {
    if (window.__repmatesInstallPrompt) {
      sharedDeferredPrompt = window.__repmatesInstallPrompt;
      notifyListeners();
    }
  };

  const handleInstalled = () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    window.__repmatesAppInstalled = true;
    window.__repmatesInstallPrompt = null;
    notifyListeners();
  };

  window.addEventListener('beforeinstallprompt', handlePrompt);
  window.addEventListener('repmates:install-ready', handleEarlyReady);
  window.addEventListener('appinstalled', handleInstalled);
  window.addEventListener('repmates:app-installed', handleInstalled);
}

// Attach immediately on module import so early browser events are never missed.
ensureGlobalListeners();

function detectDeviceAndBrowser(): { device: DeviceKind; browser: BrowserKind } {
  if (typeof navigator === 'undefined') {
    return { device: 'other', browser: 'other' };
  }
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.platform || '').toLowerCase();
  const touchPoints = navigator.maxTouchPoints || 0;

  let device: DeviceKind = 'other';
  if (/iphone|ipod/.test(ua)) {
    device = 'iphone';
  } else if (/ipad/.test(ua) || (platform === 'macintel' && touchPoints > 1)) {
    device = 'ipad';
  } else if (/android/.test(ua)) {
    device = /mobile/.test(ua) ? 'android_phone' : 'android_tablet';
  } else if (/cros/.test(ua)) {
    device = 'chromeos';
  } else if (/win/.test(ua)) {
    device = 'windows';
  } else if (/mac/.test(ua)) {
    device = 'mac';
  } else if (/linux/.test(ua)) {
    device = 'linux';
  }

  let browser: BrowserKind = 'other';
  if (/edg\//.test(ua) || /edga\//.test(ua) || /edgios\//.test(ua)) {
    browser = 'edge';
  } else if (/chrome|crios/.test(ua) && !/opr\//.test(ua)) {
    browser = 'chrome';
  } else if (/firefox|fxios/.test(ua)) {
    browser = 'firefox';
  } else if (/safari/.test(ua)) {
    browser = 'safari';
  }

  return { device, browser };
}

function buildInstallGuide(device: DeviceKind, browser: BrowserKind, isInIframe: boolean): InstallGuideInfo {
  const deviceNames: Record<DeviceKind, string> = {
    iphone: 'iPhone',
    ipad: 'iPad',
    android_phone: 'Android Phone',
    android_tablet: 'Android Tablet',
    chromeos: 'Chromebook',
    windows: 'Windows PC',
    mac: 'Mac',
    linux: 'Linux PC',
    other: 'Your Device',
  };

  const deviceLabel = deviceNames[device];
  const buttonLabel = `Install on ${deviceLabel}`;

  if (isInIframe) {
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: `Browsers block app installation inside a preview frame. Open RepMates in its own tab to install it on your ${deviceLabel}.`,
      steps: [
        'Tap "Open Full App to Install" below.',
        `Once it opens in its own tab, tap "${buttonLabel}" or use your browser menu to add it.`,
        'Open RepMates from your home screen or apps so you stay signed in.',
      ],
    };
  }

  if (device === 'iphone' || device === 'ipad') {
    if (browser === 'safari') {
      return {
        device,
        browser,
        deviceLabel,
        buttonLabel,
        subtitle: `Add RepMates to your ${deviceLabel} home screen to stay signed in every time you open it.`,
        steps: [
          'Tap the Share button (square with arrow up) at the bottom of Safari.',
          'Scroll down and tap "Add to Home Screen".',
          'Tap "Add" in the top right, then open RepMates from your home screen.',
        ],
      };
    }
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: `We detected ${deviceLabel}. Open RepMates in Safari or use Chrome's Share menu to install it.`,
      steps: [
        'Tap the Share icon at the top right of Chrome (or copy the link and open in Safari).',
        'Scroll down and tap "Add to Home Screen".',
        'Tap "Add", then open RepMates from your home screen so you stay logged in.',
      ],
    };
  }

  if (device === 'android_phone' || device === 'android_tablet') {
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: `Install RepMates on your ${deviceLabel} for one-tap launch and persistent sign-in.`,
      steps: [
        `Tap "${buttonLabel}" below if your browser shows the one-tap button.`,
        'Or tap the 3-dot menu (⋮) in Chrome and choose "Install app" or "Add to Home screen".',
        'Open RepMates from your home screen — it stays signed in until uninstalled.',
      ],
    };
  }

  if (device === 'mac' && browser === 'safari') {
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: 'Add RepMates to your Mac Dock so it opens like a native app and keeps you signed in.',
      steps: [
        'Click "File" in the Safari menu bar at the top.',
        'Select "Add to Dock...".',
        'Click "Add" and open RepMates from your Dock.',
      ],
    };
  }

  return {
    device,
    browser,
    deviceLabel,
    buttonLabel,
    subtitle: `Install RepMates on your ${deviceLabel} so it opens in its own window and keeps you signed in.`,
    steps: [
      `Click "${buttonLabel}" below when available to open the browser installer.`,
      'Or click the install icon (computer with arrow) on the right side of Chrome/Edge\'s address bar.',
      'Or open the browser 3-dot menu (⋮) → "Save and share" / "Cast, save, and share" → "Install page as app".',
    ],
  };
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable' | 'error';

export function usePWAInstall() {
  const [, setVersion] = useState(0);
  const [{ device, browser }] = useState(() => detectDeviceAndBrowser());
  const [isInIframe] = useState(() => checkIsInIframe());

  useEffect(() => {
    ensureGlobalListeners();
    const bump = () => setVersion((v) => v + 1);
    listeners.add(bump);
    // Sync immediately in case state changed between render and effect
    const latestStandalone = checkIsStandalone();
    if (latestStandalone && !sharedIsInstalled) {
      sharedIsInstalled = true;
      bump();
    }
    return () => {
      listeners.delete(bump);
    };
  }, []);

  const install = useCallback(async (): Promise<InstallOutcome> => {
    if (!sharedDeferredPrompt) {
      return 'unavailable';
    }
    try {
      await sharedDeferredPrompt.prompt();
      const { outcome } = await sharedDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        sharedIsInstalled = true;
        sharedDeferredPrompt = null;
        window.__repmatesAppInstalled = true;
        window.__repmatesInstallPrompt = null;
        notifyListeners();
        return 'accepted';
      }
      // Browser consumes the prompt event after use — clear so we don't call a stale prompt twice.
      sharedDeferredPrompt = null;
      window.__repmatesInstallPrompt = null;
      notifyListeners();
      return 'dismissed';
    } catch (err) {
      console.warn('Install prompt failed:', err);
      sharedDeferredPrompt = null;
      window.__repmatesInstallPrompt = null;
      notifyListeners();
      return 'error';
    }
  }, []);

  const guide = buildInstallGuide(device, browser, isInIframe);
  const isIOS = device === 'iphone' || device === 'ipad';

  return {
    isInstallable: Boolean(sharedDeferredPrompt),
    isInstalled: sharedIsInstalled,
    isInIframe,
    isIOS,
    guide,
    install,
  };
}
