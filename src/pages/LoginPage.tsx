import { Camera, Flame, Loader2, Lock, Mail, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallBanner';
import { useApp } from '../context/AppContext';

const HERO_IMG = '/src/assets/images/hero_login_athlete_1798431086836.jpg';

export function LoginPage() {
  const { signIn, signInWithEmail, authError } = useApp();
  const [busy, setBusy] = useState(false);
  const [showEmailLogin, setShowEmailLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);

  const handleLogin = async () => {
    setBusy(true);
    setEmailError(null);
    try {
      await signIn();
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setBusy(true);
    try {
      const res = await signInWithEmail(email, password);
      if (!res.ok) {
        setEmailError(res.message || 'Sign-in failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#090A0C] text-[#F4F6F8] grid grid-cols-1 lg:grid-cols-12">
      {/* Dramatic full-bleed athletic visual */}
      <div className="relative lg:col-span-6 min-h-[38dvh] lg:min-h-dvh overflow-hidden bg-[#12151A]">
        <img
          src={HERO_IMG}
          alt="Athlete hanging on a pull-up bar in dark gym chalk dust"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090A0C] via-[#090A0C]/35 to-[#090A0C]/30 lg:bg-gradient-to-r lg:from-transparent lg:via-[#090A0C]/20 lg:to-[#090A0C]" />
        <div className="relative z-10 h-full flex flex-col justify-between p-6 sm:p-10">
          <span className="font-display text-2xl font-extrabold tracking-widest text-[#F4F6F8]">
            REPMATES
          </span>
          <div className="hidden lg:block max-w-sm pb-4">
            <p className="text-sm font-medium text-[#F4F6F8]/90 leading-relaxed">
              Every challenge demands both friends finish before midnight in the creator&apos;s time zone. Miss once and the flame drops to zero.
            </p>
          </div>
        </div>
      </div>

      {/* Focused sign-in panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12 lg:p-16">
        <div className="w-full max-w-md space-y-7">
          <div className="space-y-3">
            <h1 className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight leading-[0.95] text-[#F4F6F8]">
              Hold the Line. Together.
            </h1>
            <p className="text-base text-[#8F98A6] leading-relaxed">
              Shared workout challenges with friends, live AI full-rep counting, sliced video proof, and dual streaks that only climb when both of you show up.
            </p>
          </div>

          <div className="space-y-4 border-y border-[#252A33] py-5">
            <div className="flex items-start gap-3.5">
              <Camera className="w-5 h-5 text-[#FF5A1F] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#F4F6F8]">AI Full-Rep Counter</p>
                <p className="text-xs text-[#8F98A6] mt-0.5">
                  MediaPipe Pose Landmarker checks your form, counts full reps with a beep, and slices one shared set into each friend&apos;s video.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <Flame className="w-5 h-5 text-[#C8F135] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#F4F6F8]">Dual Challenge Streaks</p>
                <p className="text-xs text-[#8F98A6] mt-0.5">
                  Run as many challenges as you want with friends. Targets climb automatically when both finish on time.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <Users className="w-5 h-5 text-[#F4F6F8] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[#F4F6F8]">Friend Code Circles & Activity</p>
                <p className="text-xs text-[#8F98A6] mt-0.5">
                  Add real friends with a private code, send videos through your phone&apos;s share menu, and track completed workouts in your friends activity feed.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {/* Device-aware install button (auto-hides when already installed) */}
            <PWAInstallButton className="w-full min-h-[48px] rounded-2xl bg-[#191D24] border border-[#C8F135]/45 hover:border-[#C8F135] text-[#C8F135] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors" />

            <button
              type="button"
              onClick={handleLogin}
              disabled={busy}
              className="w-full min-h-[54px] rounded-2xl bg-[#FF5A1F] hover:bg-[#FF7A3D] disabled:opacity-60 text-white font-bold text-base inline-flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              {busy && !showEmailLogin ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowEmailLogin((prev) => !prev);
                  setEmailError(null);
                }}
                className="text-xs font-semibold text-[#8F98A6] hover:text-[#F4F6F8] cursor-pointer transition-colors"
              >
                {showEmailLogin ? 'Hide email sign-in' : 'Already set a password? Sign in with email'}
              </button>
            </div>

            {showEmailLogin && (
              <form
                onSubmit={handleEmailLogin}
                className="bg-[#12151A] border border-[#252A33] rounded-2xl p-4 space-y-3"
              >
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8F98A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    aria-label="Email address"
                    className="w-full min-h-[46px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl pl-10 pr-4 text-sm text-[#F4F6F8] placeholder:text-[#8F98A6]/50"
                  />
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8F98A6] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    aria-label="Password"
                    className="w-full min-h-[46px] bg-[#090A0C] border border-[#252A33] focus:border-[#FF5A1F] focus:outline-none rounded-xl pl-10 pr-4 text-sm text-[#F4F6F8] placeholder:text-[#8F98A6]/50"
                  />
                </div>
                {emailError && <p className="text-xs text-[#FF7A3D]">{emailError}</p>}
                <button
                  type="submit"
                  disabled={busy || !email.trim() || !password}
                  className="w-full min-h-[46px] rounded-xl bg-[#F4F6F8] hover:bg-white disabled:opacity-50 text-[#090A0C] font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign In
                </button>
              </form>
            )}

            {authError && (
              <p className="text-sm text-[#FF7A3D] text-center">{authError}</p>
            )}
            <p className="text-xs text-[#8F98A6] flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Stay signed in while installed. Camera runs locally on-device.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
