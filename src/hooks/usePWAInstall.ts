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

function buildInstallGuide(device: DeviceKind, browser: BrowserKind): InstallGuideInfo {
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

  if (device === 'iphone' || device === 'ipad') {
    if (browser === 'safari') {
      return {
        device,
        browser,
        deviceLabel,
        buttonLabel,
        subtitle: `Add RepMates to your ${deviceLabel} home screen to stay signed in every time you open it.`,
        steps: [
          'Tap the Share button at the bottom of Safari.',
          'Scroll down and tap "Add to Home Screen".',
          'Tap "Add" in the top corner, then open RepMates from your home screen.',
        ],
      };
    }
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: `We detected ${deviceLabel}. For full app install, open this page in Safari or use Chrome's share menu.`,
      steps: [
        'Tap the Share icon at the top right of Chrome (or open this link in Safari).',
        'Scroll down and tap "Add to Home Screen".',
        'Tap "Add", then launch RepMates from your home screen so you stay logged in.',
      ],
    };
  }

  if (device === 'android_phone' || device === 'android_tablet') {
    return {
      device,
      browser,
      deviceLabel,
      buttonLabel,
      subtitle: `Install RepMates on your ${deviceLabel} for one-tap launch and permanent sign-in.`,
      steps: [
        'Tap "Install on ' + deviceLabel + '" below when available.',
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
      `Click "${buttonLabel}" below to trigger the browser install prompt.`,
      'Or click the install icon in your browser address bar (or menu → Install RepMates).',
      'Launch RepMates from your apps or desktop — you stay logged in until you uninstall it.',
    ],
  };
}

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => checkIsStandalone());
  const [{ device, browser }] = useState(() => detectDeviceAndBrowser());

  useEffect(() => {
    setIsInstalled(checkIsStandalone());

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = (e: MediaQueryListEvent) => {
      if (e.matches) setIsInstalled(true);
    };
    mq.addEventListener?.('change', handleDisplayChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      mq.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  }, [deferredPrompt]);

  const guide = buildInstallGuide(device, browser);
  const isIOS = device === 'iphone' || device === 'ipad';

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    guide,
    install,
  };
}
