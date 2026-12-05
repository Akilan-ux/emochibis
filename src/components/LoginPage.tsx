import React, { useState } from 'react';
import { AuthUser } from '../types';
import { Check, Copy, Link2, Loader2, LogIn, Sparkles, UserPlus } from 'lucide-react';

interface LoginPageProps {
  onAuthSuccess: (token: string, user: AuthUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onAuthSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedDemo, setCopiedDemo] = useState(false);

  const demoUrl = `${window.location.origin}/?demo=aki`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login' ? { email, password } : { name, email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
        return;
      }
      onAuthSuccess(data.token, data.user);
    } catch {
      setError('Could not connect to Emochibis server.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.token && data.user) {
        onAuthSuccess(data.token, data.user);
      } else {
        setError('Failed to start demo session.');
      }
    } catch {
      setError('Could not connect to Emochibis server.');
    } finally {
      setLoading(false);
    }
  };

  const copyDemoLink = async () => {
    try {
      await navigator.clipboard.writeText(demoUrl);
      setCopiedDemo(true);
      setTimeout(() => setCopiedDemo(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      style={{
        backgroundImage:
          "linear-gradient(180deg, rgba(22, 30, 74, 0.3) 0%, rgba(28, 38, 86, 0.18) 60%, rgba(42, 26, 72, 0.4) 100%), url('/bg-twilight-moon.png')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
    >
      {/* Decorative Sky Sparkles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60 text-white">
        <span className="absolute top-14 left-[12%] text-amber-200 text-xl">✦</span>
        <span className="absolute top-28 right-[15%] text-white text-sm">✦</span>
        <span className="absolute bottom-24 left-[18%] text-sky-100 text-xl">✧</span>
        <span className="absolute bottom-20 right-[14%] text-amber-100 text-lg">✦</span>
      </div>

      {/* Header */}
      <div className="relative z-10 text-center mb-6">
        <div className="flex items-center justify-center gap-3 mb-2">
          <img
            src="/characters/sunny.png"
            alt="Sunny"
            className="w-12 h-12 object-contain animate-cloud-float [mask-image:radial-gradient(closest-side,black_76%,transparent_100%)]"
          />
          <h1 className="font-chibi text-5xl font-bold text-white tracking-tight drop-shadow-sm">
            Emochibis
          </h1>
          <img
            src="/characters/moderator.png"
            alt="Moderator-Chibi"
            className="w-12 h-12 object-contain animate-cloud-float-slow [mask-image:radial-gradient(closest-side,black_76%,transparent_100%)]"
          />
        </div>
        <p className="text-white/90 text-sm sm:text-base font-medium">
          Context-aware AI companions that remember your journey
        </p>
      </div>

      {/* Auth Card */}
      <div className="relative z-10 w-full max-w-md rounded-3xl bg-white/95 backdrop-blur-md shadow-2xl border border-white/70 p-6 sm:p-7 text-stone-800">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-100 p-1 mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500 hover:text-stone-800'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Your Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aki"
                className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6B90B5]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aki@emochibis.demo"
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6B90B5]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Password
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#6B90B5]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[#547AA0] hover:bg-[#476B8F] text-white text-sm font-semibold flex items-center justify-center gap-2 transition shadow-md cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : mode === 'login' ? (
              <LogIn className="w-4 h-4" />
            ) : (
              <UserPlus className="w-4 h-4" />
            )}
            <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
          </button>
        </form>

        {/* Demo Account Quick Access */}
        <div className="mt-5 pt-5 border-t border-stone-200/80 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-stone-500">
            <span className="font-semibold uppercase tracking-wider">Instant Demo Access</span>
            <span>aki@emochibis.demo · demo1234</span>
          </div>

          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-100 hover:bg-amber-200/80 border border-amber-300 text-amber-950 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-700" />
            <span>Continue as Demo User (Aki)</span>
          </button>

          <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 border border-stone-200 px-3 py-2 text-[11px] text-stone-600">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              <a
                href="/?demo=aki"
                className="truncate font-mono text-[#476B8F] hover:underline"
              >
                {demoUrl}
              </a>
            </div>
            <button
              type="button"
              onClick={copyDemoLink}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-stone-200 text-[10px] font-semibold text-stone-700 hover:bg-stone-100 shrink-0 cursor-pointer"
            >
              {copiedDemo ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{copiedDemo ? 'Copied' : 'Copy Link'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
