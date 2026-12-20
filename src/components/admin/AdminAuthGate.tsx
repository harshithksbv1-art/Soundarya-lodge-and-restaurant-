import { useState, type FormEvent } from 'react';
import { Lock, AlertCircle, X } from 'lucide-react';
import { setAdminToken } from '../../lib/adminSession.ts';
import type { AdminSessionStatus } from '../../shared/types.ts';

interface AdminAuthGateProps {
  status: AdminSessionStatus;
  targetLabel?: string;
  onAuthenticated: () => Promise<void>;
  onClose?: () => void;
}

export function AdminAuthGate({
  status,
  targetLabel,
  onAuthenticated,
  onClose,
}: AdminAuthGateProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Login state
  const [pinInput, setPinInput] = useState('');

  // First-time setup state
  const [adminLabel, setAdminLabel] = useState('SOUNDARYA ADMIN');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  async function handleLoginPin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = pinInput.trim();
    if (!/^\d{5}$/.test(cleaned)) {
      setError('Enter your 5-digit PIN.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleaned }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Incorrect PIN.');
        return;
      }
      setAdminToken(data.token);
      setPinInput('');
      await onAuthenticated();
    } catch {
      setError('Unable to verify PIN right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSetupPin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = newPin.trim();
    if (!/^\d{5}$/.test(cleaned)) {
      setError('Your PIN must be exactly 5 numbers.');
      return;
    }
    if (cleaned !== confirmPin.trim()) {
      setError('The two PINs do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/setup-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminDisplayName: adminLabel.trim().toUpperCase() || 'SOUNDARYA ADMIN',
          pin: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save your PIN.');
        return;
      }
      setAdminToken(data.token);
      await onAuthenticated();
    } catch {
      setError('Unable to save your PIN right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const isSetup = status.canSetupPin;

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F0E6] flex items-center justify-center p-5">
      <div className="w-full max-w-sm bg-[#171614] border border-[#39342C] p-8 space-y-6 relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Return to website"
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-[#B7B0A4] hover:text-[#F5F0E6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-full border border-[#C6A66B]/70 bg-[#101010] text-[#C6A66B] flex items-center justify-center mx-auto font-editorial text-xl">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-3xl text-[#F5F0E6]">Owner Access</h1>
          <p className="text-xs text-[#B7B0A4]">
            {isSetup
              ? 'Create your 5-digit PIN once to lock your website settings & dashboard.'
              : targetLabel
                ? `Enter your 5-digit PIN to access ${targetLabel}.`
                : 'Enter your 5-digit PIN to manage bookings, rooms & menu.'}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 text-xs text-red-300 bg-red-950/40 border border-red-800/60 p-3">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {isSetup ? (
          <form onSubmit={handleSetupPin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="owner-label" className="text-xs text-[#B7B0A4]">
                Admin Name (optional)
              </label>
              <input
                id="owner-label"
                type="text"
                value={adminLabel}
                onChange={(e) => setAdminLabel(e.target.value.toUpperCase())}
                className="w-full h-11 px-3 bg-[#101010] border border-[#39342C] text-sm font-mono uppercase text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setup-pin" className="text-xs text-[#B7B0A4]">
                Choose a 5-Digit PIN
              </label>
              <input
                id="setup-pin"
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={5}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="•••••"
                className="w-full h-12 px-4 text-center bg-[#101010] border border-[#39342C] text-xl font-mono tracking-[0.5em] text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="confirm-pin" className="text-xs text-[#B7B0A4]">
                Confirm 5-Digit PIN
              </label>
              <input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={5}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 5))}
                placeholder="•••••"
                className="w-full h-12 px-4 text-center bg-[#101010] border border-[#39342C] text-xl font-mono tracking-[0.5em] text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Saving…' : 'Save PIN & Open Dashboard'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginPin} className="space-y-4">
            <input
              type="password"
              inputMode="numeric"
              maxLength={5}
              autoFocus
              aria-label="5-digit admin PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
              placeholder="•••••"
              className="w-full h-14 px-4 text-center bg-[#101010] border border-[#39342C] text-2xl font-mono tracking-[0.55em] text-[#F5F0E6] focus:border-[#C6A66B] outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 bg-[#C6A66B] text-[#101010] text-sm font-medium hover:bg-[#d6b981] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Checking…' : 'Unlock'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
