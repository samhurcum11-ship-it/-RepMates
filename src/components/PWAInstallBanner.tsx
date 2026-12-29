import { Download, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isInIframe, isIOS, guide, install } = usePWAInstall();
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    if (isInstallable) {
      setHint(null);
    }
  }, [isInstallable]);

  if (isInstalled) {
    return null;
  }

  const appUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleClick = async () => {
    setHint(null);
    if (isInstallable) {
      setBusy(true);
      try {
        const outcome = await install();
        if (outcome === 'accepted') return;
        if (outcome === 'dismissed') {
          setHint('Install cancelled — tap again anytime.');
          return;
        }
      } finally {
        setBusy(false);
      }
    }

    if (isIOS) {
      setHint('Tap Share → Add to Home Screen to install.');
    } else if (guide.device === 'mac' && guide.browser === 'safari') {
      setHint('Click File → Add to Dock to install.');
    } else if (!isInIframe) {
      setHint('Use the install icon in your address bar (or ⋮ → Install RepMates).');
    }
  };

  // Inside an iframe, browsers block one-tap install — link directly to the standalone tab.
  if (isInIframe && !isInstallable && appUrl) {
    return (
      <a
        href={appUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={
          className ||
          (compact
            ? 'min-h-[38px] px-3 rounded-xl bg-[#FF5A1F]/15 border border-[#FF5A1F]/45 hover:bg-[#FF5A1F] text-[#FF7A3D] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[48px] px-5 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors')
        }
      >
        <ExternalLink className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Install' : guide.buttonLabel}</span>
      </a>
    );
  }

  return (
    <div className={compact ? 'inline-flex flex-col items-end' : 'w-full space-y-2'}>
      <button
        type="button"
        disabled={busy}
        onClick={handleClick}
        className={
          className ||
          (compact
            ? 'min-h-[38px] px-3 rounded-xl bg-[#FF5A1F]/15 border border-[#FF5A1F]/45 hover:bg-[#FF5A1F] disabled:opacity-60 text-[#FF7A3D] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0'
            : 'min-h-[48px] px-5 rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors')
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{busy ? 'Installing...' : compact ? 'Install' : guide.buttonLabel}</span>
      </button>

      {hint && !compact && (
        <p className="text-xs text-[#C7CDD6] text-center">{hint}</p>
      )}
    </div>
  );
}
