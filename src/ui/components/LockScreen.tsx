import React, { useEffect, useState } from 'react';
import { Lock, Delete } from 'lucide-react';
import type { SecurityConfig } from '../../core/types';
import { verifySecretPBKDF2 } from '../../core/security/crypto';
import { BrandMark } from './BrandMark';

interface LockScreenProps {
  security: SecurityConfig;
  onUnlock: () => void;
  onFailedAttempt: (attempts: number, lockedUntil?: string) => Promise<void>;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export const LockScreen: React.FC<LockScreenProps> = ({ security, onUnlock, onFailedAttempt }) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    const update = () => {
      if (!security.lockedUntil) {
        setRemainingSec(0);
        return;
      }
      const diff = Math.ceil((new Date(security.lockedUntil).getTime() - Date.now()) / 1000);
      setRemainingSec(Math.max(0, diff));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [security.lockedUntil]);

  const handleSubmit = async (candidatePin: string) => {
    if (remainingSec > 0 || checking) return;
    if (!security.pinSalt || !security.pinHash) {
      onUnlock();
      return;
    }
    setChecking(true);
    setError('');
    const ok = await verifySecretPBKDF2(candidatePin, security.pinSalt, security.pinHash);
    setChecking(false);
    if (ok) {
      setPin('');
      onUnlock();
    } else {
      const nextAttempts = (security.failedAttempts ?? 0) + 1;
      let lockedUntil: string | undefined;
      if (nextAttempts >= MAX_ATTEMPTS) {
        lockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
        setError('Trop de tentatives. Accès temporairement suspendu pendant 30 secondes.');
      } else {
        setError(`PIN incorrect (${nextAttempts}/${MAX_ATTEMPTS}).`);
      }
      setPin('');
      await onFailedAttempt(nextAttempts >= MAX_ATTEMPTS ? 0 : nextAttempts, lockedUntil);
    }
  };

  const appendDigit = (d: string) => {
    if (remainingSec > 0 || pin.length >= 8) return;
    setError('');
    setPin((prev) => prev + d);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-100 dark:bg-[#070c16] p-4">
      <div className="lk-glass-strong rounded-3xl max-w-sm w-full p-7 text-center">
        <div className="flex justify-center mb-4">
          <BrandMark />
        </div>
        <div className="flex items-center justify-center gap-2 text-slate-600 dark:text-slate-300 mb-2">
          <Lock className="h-4 w-4" aria-hidden="true" />
          <span className="text-sm font-medium">Application verrouillée</span>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
          Saisissez votre code PIN personnel pour accéder à vos données locales.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pin.length >= 4) void handleSubmit(pin);
          }}
        >
          <label htmlFor="lk-unlock-pin" className="sr-only">
            Code PIN
          </label>
          <input
            id="lk-unlock-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            placeholder="••••"
            disabled={remainingSec > 0}
            className="w-full text-center font-mono text-2xl tracking-[0.45em] rounded-xl border border-slate-900/15 dark:border-white/15 bg-white/75 dark:bg-slate-900/75 py-3 px-4 text-slate-900 dark:text-white mb-4"
          />

          <div className="grid grid-cols-3 gap-2 mb-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <button
                key={n}
                type="button"
                disabled={remainingSec > 0}
                onClick={() => appendDigit(n)}
                className="h-12 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-800/60 hover:bg-white dark:hover:bg-slate-800 text-base font-medium text-slate-900 dark:text-white transition cursor-pointer"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPin('')}
              className="h-12 rounded-xl border border-slate-900/10 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Effacer
            </button>
            <button
              type="button"
              disabled={remainingSec > 0}
              onClick={() => appendDigit('0')}
              className="h-12 rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/60 dark:bg-slate-800/60 hover:bg-white dark:hover:bg-slate-800 text-base font-medium text-slate-900 dark:text-white transition cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              aria-label="Supprimer le dernier chiffre"
              onClick={() => setPin((p) => p.slice(0, -1))}
              className="h-12 rounded-xl border border-slate-900/10 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>

          {remainingSec > 0 && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mb-3">
              Nouvelle tentative possible dans {remainingSec} s.
            </p>
          )}
          {error && remainingSec === 0 && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mb-3">{error}</p>
          )}

          <button
            type="submit"
            disabled={pin.length < 4 || remainingSec > 0 || checking}
            className="w-full rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white py-3 text-sm font-semibold transition cursor-pointer"
          >
            {checking ? 'Vérification…' : 'Déverrouiller'}
          </button>
        </form>
      </div>
    </div>
  );
};
