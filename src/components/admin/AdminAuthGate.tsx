import { useState, type FormEvent } from 'react';
import { ShieldCheck, Lock, LogOut, AlertCircle, X } from 'lucide-react';
import { authFetch, logOut, signInWithGoogle } from '../../lib/firebase.ts';
import type { AdminSessionStatus } from '../../shared/types.ts';

interface AdminAuthGateProps {
  status: AdminSessionStatus;
  pinVerified: boolean;
  onRefreshStatus: () => Promise<void>;
  onPinVerified: () => void;
  onClose?: () => void;
}

export function AdminAuthGate({
  status,
  pinVerified,
  onRefreshStatus,
  onPinVerified,
  onClose,
}: AdminAuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminLabel, setAdminLabel] = useState('SOUNDARYA ADMIN');
  const [setupPin, setSetupPin] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);

  async function handleGoogleSignIn() {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
      await onRefreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    } finally {
      setSigningIn(false);
    }
  }

  async function handleClaimOwner(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (setupPin && !/^\d{5}$/.test(setupPin)) {
      setError('Optional secondary PIN must be exactly 5 digits.');
      return;
    }
    setClaiming(true);
    try {
      const res = await authFetch('/api/auth/claim-owner', {
        method: 'POST',
        body: JSON.stringify({
          adminDisplayName: adminLabel.trim().toUpperCase(),
          optionalPin: setupPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Owner setup failed.');
        return;
      }
      await onRefreshStatus();
      onPinVerified();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete setup.');
    } finally {
      setClaiming(false);
    }
  }

  async function handleVerifyPin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!/^\d{5}$/.test(pinInput.trim())) {
      setError('Enter your 5-digit secondary security PIN.');
      return;
    }
    setVerifyingPin(true);
    try {
      const res = await authFetch('/api/admin/security/verify-pin', {
        method: 'POST',
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Incorrect PIN.');
        return;
      }
      onPinVerified();
    } catch {
      setError('Unable to verify PIN right now.');
    } finally {
      setVerifyingPin(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F0E6] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-[#171614] border border-[#39342C] p-8 sm:p-10 space-y-7 relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Return to website"
            className="absolute top-5 right-5 w-8 h-8 flex items-center justify-center text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-full border border-[#C6A66B]/70 bg-[#101010] text-[#C6A66B] flex items-center justify-center mx-auto font-editorial text-xl">
            G
          </div>
          <h1 className="font-editorial text-3xl text-[#F5F0E6]">Soundarya Control Centre</h1>
          <p className="text-xs text-[#B7B0A4]">
            Protected owner administration · Server-verified authentication
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-red-300 bg-red-950/40 border border-red-800/60 p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!status.authenticated && (
          <div className="space-y-4">
            <p className="text-xs text-[#B7B0A4] text-center leading-relaxed">
              Sign in with your authorized owner Google account to access reservations, room operations, menu management, and business analytics.
            </p>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingIn}
              className="w-full py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {signingIn ? 'Opening Sign-In…' : 'Sign In with Google'}
            </button>
          </div>
        )}

        {status.authenticated && status.canClaimOwner && (
          <form onSubmit={handleClaimOwner} className="space-y-4">
            <div className="p-3 bg-[#101010] border border-[#C6A66B]/40 text-xs text-[#B7B0A4] space-y-1">
              <p className="text-[#C6A66B] font-medium flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                One-Time Owner Initialization
              </p>
              <p>Signed in as {status.email}. Claim ownership once to lock this Control Centre to your account.</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="owner-label" className="text-xs text-[#B7B0A4]">
                Administrator Name (auto-uppercase)
              </label>
              <input
                id="owner-label"
                type="text"
                required
                value={adminLabel}
                onChange={(e) => setAdminLabel(e.target.value.toUpperCase())}
                className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm font-mono uppercase text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="owner-pin" className="text-xs text-[#B7B0A4]">
                Optional 5-Digit Secondary PIN (added lock inside your session)
              </label>
              <input
                id="owner-pin"
                type="password"
                inputMode="numeric"
                maxLength={5}
                value={setupPin}
                onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="Optional (e.g. 5 digits)"
                className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm font-mono tracking-[0.3em] text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={claiming}
              className="w-full py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
            >
              {claiming ? 'Initializing…' : 'Complete Owner Setup'}
            </button>
          </form>
        )}

        {status.authenticated && status.isAuthorizedAdmin && status.pinEnabled && !pinVerified && (
          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div className="text-center space-y-1">
              <Lock className="w-5 h-5 text-[#C6A66B] mx-auto" />
              <p className="text-xs text-[#B7B0A4]">
                Enter your 5-digit secondary security PIN for <span className="text-[#F5F0E6]">{status.displayName}</span>
              </p>
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={5}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="•••••"
              className="w-full h-12 px-4 text-center bg-[#101010] border border-[#39342C] text-xl font-mono tracking-[0.5em] text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
            />
            <button
              type="submit"
              disabled={verifyingPin}
              className="w-full py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors cursor-pointer"
            >
              {verifyingPin ? 'Verifying…' : 'Unlock Control Centre'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logOut();
                await onRefreshStatus();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-xs text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </form>
        )}

        {status.authenticated && !status.isAuthorizedAdmin && !status.canClaimOwner && (
          <div className="space-y-4 text-center">
            <p className="text-sm text-[#F5F0E6]">Unauthorized Account</p>
            <p className="text-xs text-[#B7B0A4] leading-relaxed">
              <strong className="text-[#F5F0E6]">{status.email}</strong> does not have permission to access Soundarya Control Centre.
            </p>
            <button
              type="button"
              onClick={async () => {
                await logOut();
                await onRefreshStatus();
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#39342C] text-xs text-[#F5F0E6] hover:border-[#C6A66B] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Switch Account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
