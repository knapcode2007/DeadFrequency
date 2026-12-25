import React, { useState } from 'react';
import { Loader2, AlertCircle, CheckCircle2, Shield, Music, VolumeX } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import { signInWithEmail, signUpWithEmail } from '../services/supabaseService';

interface AuthScreenProps {
  musicEnabled: boolean;
  onToggleMusic: () => void;
  onAuthSuccess: (user: User) => void;
  onContinueAsGuest: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  musicEnabled,
  onToggleMusic,
  onAuthSuccess,
  onContinueAsGuest,
}) => {
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (tab === 'signup' && username.trim().length < 2) {
      setErrorMsg('Please enter a callsign of at least 2 characters.');
      return;
    }

    setLoading(true);
    try {
      if (tab === 'signup') {
        const res = await signUpWithEmail({
          username: username.trim(),
          email,
          password,
        });

        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        if (res.needsConfirmation) {
          setInfoMsg('Account created. Check your inbox to confirm your email, then sign in.');
          setTab('signin');
          setPassword('');
          return;
        }
        if (res.user) {
          onAuthSuccess(res.user);
        }
      } else {
        const res = await signInWithEmail({ email, password });

        if (res.error) {
          setErrorMsg(res.error);
          return;
        }
        if (res.user) {
          onAuthSuccess(res.user);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center p-4 md:p-6 overflow-y-auto bg-gradient-to-b from-[#17110D]/76 via-[#17110D]/58 to-[#17110D]/86">
      <button
        type="button"
        onClick={onToggleMusic}
        className={`fixed top-4 right-4 z-50 px-3 py-1.5 rounded-md border text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-lg ${
          musicEnabled
            ? 'bg-[#17110D]/92 border-[#FB923C]/70 text-[#FDBA74] hover:border-[#FB923C]'
            : 'bg-[#17110D]/92 border-[#3D2E25] text-[#A8988B] hover:text-[#F5EDE6]'
        }`}
      >
        {musicEnabled ? (
          <Music className="w-3.5 h-3.5 text-[#FB923C]" />
        ) : (
          <VolumeX className="w-3.5 h-3.5" />
        )}
        <span>{musicEnabled ? 'Music: ON' : 'Music: OFF'}</span>
      </button>

      <div className="w-full max-w-md bg-[#17110D]/95 border border-[#3D2E25] rounded-lg p-7 md:p-8 shadow-2xl">
        {/* Title & Campaign Subtitle */}
        <div className="text-center border-b border-[#2E221B] pb-5">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#FB923C] mb-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>10-Sector Survival Campaign</span>
          </div>
          <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-[#F5EDE6] leading-none">
            DEAD FREQUENCY
          </h1>
          <p className="text-xs text-[#A8988B] mt-2">
            Sign in to sync your coins, armory unlocks, and high scores across runs.
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 gap-1.5 p-1 bg-[#221914] border border-[#3D2E25] rounded-md">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'signin'
                ? 'bg-[#FB923C] text-[#17110D] font-bold'
                : 'text-[#A8988B] hover:text-[#F5EDE6]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('signup');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-mono rounded-sm transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'signup'
                ? 'bg-[#FB923C] text-[#17110D] font-bold'
                : 'text-[#A8988B] hover:text-[#F5EDE6]'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {tab === 'signup' && (
            <div>
              <label
                htmlFor="auth-callsign"
                className="block text-xs font-mono text-[#D6C7B8] mb-1.5"
              >
                Callsign
              </label>
              <input
                id="auth-callsign"
                type="text"
                required
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Ghost-04"
                autoComplete="username"
                className="w-full bg-[#221914] border border-[#3D2E25] focus:border-[#FB923C] rounded-sm px-3.5 py-2.5 text-sm text-[#F5EDE6] placeholder:text-[#786557] outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-mono text-[#D6C7B8] mb-1.5">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="survivor@domain.com"
              autoComplete="email"
              className="w-full bg-[#221914] border border-[#3D2E25] focus:border-[#FB923C] rounded-sm px-3.5 py-2.5 text-sm text-[#F5EDE6] placeholder:text-[#786557] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-xs font-mono text-[#D6C7B8] mb-1.5"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
              className="w-full bg-[#221914] border border-[#3D2E25] focus:border-[#FB923C] rounded-sm px-3.5 py-2.5 text-sm text-[#F5EDE6] placeholder:text-[#786557] outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-[#EF4444]/15 border border-[#EF4444]/60 rounded-sm text-xs text-[#FCA5A5] flex items-start gap-2 leading-snug"
            >
              <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/60 rounded-sm text-xs text-[#A7F3D0] flex items-start gap-2 leading-snug">
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-[#FB923C] hover:bg-[#FDBA74] disabled:opacity-70 text-[#17110D] font-display text-xl font-bold tracking-wide rounded-md transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading
              ? tab === 'signup'
                ? 'CREATING ACCOUNT...'
                : 'SIGNING IN...'
              : tab === 'signup'
                ? 'CREATE ACCOUNT'
                : 'SIGN IN'}
          </button>
        </form>

        {/* Subtle Guest Fallback */}
        <div className="mt-5 pt-4 border-t border-[#2E221B] text-center">
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="text-xs font-mono text-[#A8988B] hover:text-[#FDBA74] underline underline-offset-4 transition-colors cursor-pointer"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </div>
  );
};
