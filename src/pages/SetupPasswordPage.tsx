import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';

const FIREBASE_AUTH_PROVIDERS_URL =
  'https://console.firebase.google.com/project/gen-lang-client-0336057183/authentication/providers';

interface SetupPasswordPageProps {
  onComplete: () => void;
  onDeferWhenDisabled: () => void;
}

export function SetupPasswordPage({ onComplete, onDeferWhenDisabled }: SetupPasswordPageProps) {
  const { firebaseUser, profile, setAccountPassword, signOutUser } = useApp();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [providerDisabled, setProviderDisabled] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const result = await setAccountPassword(password);
      if (result.ok) {
        setPassword('');
        setConfirmPassword('');
        onComplete();
        return;
      }
      if (result.errorCode === 'auth/operation-not-allowed') {
        setProviderDisabled(true);
        setErrorMsg(
          'Email/Password sign-in is not turned on yet for this Firebase project. Enable it in Firebase Console to save your password.',
        );
      } else {
        setErrorMsg(result.message || 'Could not save your password. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#090A0C] text-[#F4F6F8] flex items-center justify-center p-6 sm:p-10">
      <div className="w-full max-w-md space-y-7">
        <div className="text-center space-y-2">
          <span className="font-display text-2xl font-extrabold tracking-widest text-[#F4F6F8]">
            REPMATES
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none">
            Create Your Password
          </h1>
          <p className="text-sm text-[#8F98A6] leading-relaxed">
            One last step after Google sign-in. Set a password for your account — once done, you stay logged in while RepMates is installed.
          </p>
        </div>

        {/* Connected Google account card */}
        <div className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4 flex items-center gap-3.5">
          <Avatar
            src={profile?.photoURL || firebaseUser?.photoURL || ''}
            name={profile?.displayName || firebaseUser?.displayName || 'Athlete'}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#F4F6F8] truncate">
              {profile?.displayName || firebaseUser?.displayName || 'Google Account'}
            </p>
            <p className="text-xs text-[#8F98A6] truncate">{firebaseUser?.email || ''}</p>
          </div>
          <span className="text-[11px] font-mono font-bold text-[#C8F135] shrink-0">
            Connected
          </span>
        </div>

        <form onSubmit={handleSubmit} className="bg-[#12151A] border border-[#252A33] rounded-3xl p-5 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6]">New Password</span>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8F98A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="At least 6 characters"
                className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl pl-10 pr-11 text-sm text-[#F4F6F8] placeholder:text-[#8F98A6]/50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#8F98A6] hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#8F98A6]">Confirm Password</span>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8F98A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Re-enter your password"
                className="w-full min-h-[48px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl pl-10 pr-4 text-sm text-[#F4F6F8] placeholder:text-[#8F98A6]/50"
              />
            </div>
          </label>

          {errorMsg && (
            <div className="bg-[#FF5A1F]/10 border border-[#FF5A1F]/40 rounded-2xl p-4 flex items-start gap-2.5 text-xs text-[#FF7A3D] leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-semibold">{errorMsg}</p>
                {providerDisabled && (
                  <ol className="list-decimal list-inside space-y-1 text-[#C7CDD6]">
                    <li>
                      Open{' '}
                      <a
                        href={FIREBASE_AUTH_PROVIDERS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline text-[#C8F135] hover:text-white"
                      >
                        Firebase Authentication → Sign-in method
                      </a>
                    </li>
                    <li>Click <strong>Email/Password</strong>, toggle <strong>Enable</strong> on, and hit <strong>Save</strong>.</li>
                    <li>Come back here and click <strong>Save Password</strong> again.</li>
                  </ol>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || password.length < 6 || confirmPassword.length < 6}
            className="w-full min-h-[52px] rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Password & Enter RepMates
          </button>

          <button
            type="button"
            onClick={onDeferWhenDisabled}
            className="w-full min-h-[46px] rounded-2xl bg-[#191D24] border border-[#252A33] hover:bg-[#252A33] text-[#F4F6F8] font-semibold text-sm cursor-pointer transition-colors"
          >
            {providerDisabled ? 'Enter RepMates now (skip for now)' : 'Skip for now & enter RepMates'}
          </button>
        </form>

        <div className="space-y-3 text-center">
          <p className="text-xs text-[#8F98A6] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#C8F135]" />
            Secured directly by Firebase Auth — never stored in plain text.
          </p>
          <button
            type="button"
            onClick={signOutUser}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8F98A6] hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Use a different Google account
          </button>
        </div>
      </div>
    </div>
  );
}
