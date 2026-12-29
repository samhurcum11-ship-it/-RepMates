import { Download, Laptop, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallGuideModalProps {
  onClose: () => void;
  continueLabel?: string;
}

export function InstallGuideModal({ onClose, continueLabel = 'Continue in browser' }: InstallGuideModalProps) {
  const { isInstallable, guide, install } = usePWAInstall();
  const [installing, setInstalling] = useState(false);

  const isMobile =
    guide.device === 'iphone' ||
    guide.device === 'ipad' ||
    guide.device === 'android_phone' ||
    guide.device === 'android_tablet';
  const DeviceIcon = isMobile ? Smartphone : Laptop;

  const handleInstallClick = async () => {
    if (!isInstallable) return;
    setInstalling(true);
    try {
      const accepted = await install();
      if (accepted) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#090A0C]/92 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={guide.buttonLabel}
    >
      <div className="w-full max-w-md bg-[#12151A] border border-[#252A33] rounded-t-3xl sm:rounded-3xl p-6 space-y-5 animate-celebrate-pop">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="RepMates app icon"
              className="w-12 h-12 rounded-2xl border border-[#252A33] shrink-0"
            />
            <div>
              <p className="text-xs font-semibold text-[#C8F135] inline-flex items-center gap-1">
                <DeviceIcon className="w-3.5 h-3.5" />
                Detected: {guide.deviceLabel}
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-wide leading-none mt-0.5">
                Install RepMates
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install prompt"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#191D24] text-[#8F98A6] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#C7CDD6] leading-relaxed">{guide.subtitle}</p>

        <div className="bg-[#090A0C] border border-[#252A33] rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-semibold text-[#FF7A3D]">
            How to install on {guide.deviceLabel}
          </p>
          <ol className="space-y-2 text-sm text-[#F4F6F8]">
            {guide.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#191D24] border border-[#252A33] text-[11px] font-mono font-bold text-[#C8F135] flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <p className="text-xs text-[#8F98A6]">
          Once installed, sign in with Google and set your password — you&apos;ll stay logged in until you uninstall the app.
        </p>

        <div className="space-y-2.5">
          {isInstallable && (
            <button
              type="button"
              disabled={installing}
              onClick={handleInstallClick}
              className="w-full min-h-[50px] rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              {installing ? 'Opening installer...' : guide.buttonLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] rounded-2xl bg-[#191D24] border border-[#252A33] hover:bg-[#252A33] text-[#F4F6F8] font-semibold text-sm cursor-pointer transition-colors"
          >
            {isInstallable ? continueLabel : 'Got it, continue'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, guide, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ||
          (compact
            ? 'min-h-[38px] px-3 rounded-xl bg-[#FF5A1F]/15 border border-[#FF5A1F]/45 hover:bg-[#FF5A1F] text-[#FF7A3D] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[48px] px-5 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors')
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Install' : guide.buttonLabel}</span>
      </button>

      {showGuide && <InstallGuideModal onClose={() => setShowGuide(false)} />}
    </>
  );
}
