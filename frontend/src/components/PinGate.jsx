import { useState, useRef, useEffect, useCallback } from 'react';
import { Lock, Delete, ArrowRight, ShieldCheck, ScanFace } from 'lucide-react';
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { api } from '../services/api';

const PREFETCH_TTL_MS = 4 * 60 * 1000;

export default function PinGate({
  demoMode,
  staticDemo = false,
  hasPasskey = false,
  initialMessage,
  onAuthenticated,
}) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [error, setError] = useState(initialMessage || '');
  const inputRef = useRef(null);
  const prefetchedLoginRef = useRef(null);

  const canUseBiometric = !staticDemo && hasPasskey && browserSupportsWebAuthn();

  const prefetchLoginOptions = useCallback(async () => {
    if (!canUseBiometric) return;
    try {
      const data = await api.getPasskeyLoginOptions();
      prefetchedLoginRef.current = {
        challengeId: data.challengeId,
        options: data.options,
        fetchedAt: Date.now(),
      };
    } catch {
      // Silent pre-fetch; handleBiometricUnlock fetches on demand if unavailable.
    }
  }, [canUseBiometric]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (canUseBiometric) {
      prefetchLoginOptions();
    } else {
      prefetchedLoginRef.current = null;
    }
  }, [canUseBiometric, prefetchLoginOptions]);

  useEffect(() => {
    if (initialMessage) {
      setError(initialMessage);
    }
  }, [initialMessage]);

  async function submitPin(pinValue) {
    const trimmed = pinValue.trim();
    if (!trimmed) {
      setError('กรุณากรอกรหัส PIN');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await api.verifyPin(trimmed);
      onAuthenticated(result);
    } catch (err) {
      setError(err.message || 'รหัส PIN ไม่ถูกต้อง');
      setPin('');
      inputRef.current?.focus();
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitPin(pin);
  }

  function appendDigit(digit) {
    if (loading || pin.length >= 12) return;
    setError('');
    setPin((prev) => `${prev}${digit}`);
  }

  function handleBackspace() {
    if (loading) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }

  function handleClear() {
    if (loading || biometricLoading) return;
    setError('');
    setPin('');
    inputRef.current?.focus();
  }

  async function handleBiometricUnlock() {
    if (loading || biometricLoading) return;
    const cached = prefetchedLoginRef.current;
    const hasFreshCache = Boolean(cached && Date.now() - cached.fetchedAt < PREFETCH_TTL_MS);
    if (hasFreshCache) {
      prefetchedLoginRef.current = null;
    }

    setError('');
    setBiometricLoading(true);
    try {
      let challengeId;
      let options;
      if (hasFreshCache) {
        ({ challengeId, options } = cached);
      } else {
        ({ challengeId, options } = await api.getPasskeyLoginOptions());
      }
      const response = await startAuthentication({ optionsJSON: options });
      const result = await api.verifyPasskeyLogin({ challengeId, response });
      onAuthenticated(result);
    } catch (err) {
      prefetchLoginOptions();
      if (err?.name === 'NotAllowedError') {
        setError('ยกเลิกการสแกนหน้า / ลายนิ้วมือ สามารถกดลองใหม่หรือกรอกรหัส PIN ได้');
      } else {
        setError(err?.message || 'ไม่สามารถปลดล็อกด้วยสแกนหน้า / ลายนิ้วมือได้');
      }
    } finally {
      setBiometricLoading(false);
    }
  }

  const busy = loading || biometricLoading;
  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="min-h-screen bg-[#F7F6F3] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white border border-[#E7E5E0] rounded-2xl p-6 sm:p-8 shadow-sm animate-enter">
        <div className="flex flex-col items-center text-center">
          <div className="w-11 h-11 rounded-xl bg-[#0F766E]/10 border border-[#0F766E]/20 flex items-center justify-center text-[#0F766E] mb-4">
            <Lock className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <h1 className="text-xl font-semibold text-[#1C1917]">
            สมุดคุมเงินกู้
          </h1>
          <p className="text-sm text-[#57534E] mt-1">
            กรอกรหัส PIN เพื่อเข้าใช้งานระบบติดตามสินเชื่อ
          </p>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-6 space-y-4">
          {canUseBiometric && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleBiometricUnlock}
                disabled={busy}
                className="w-full h-11 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <ScanFace className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  {biometricLoading ? 'กำลังยืนยันตัวตน...' : 'ปลดล็อกด้วยสแกนหน้า / ลายนิ้วมือ'}
                </span>
              </button>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[#E7E5E0]" />
                <span className="text-xs text-[#78716C]">หรือกรอกรหัส PIN</span>
                <div className="h-px flex-1 bg-[#E7E5E0]" />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="pin-input" className="sr-only">
              รหัส PIN
            </label>
            <input
              ref={inputRef}
              id="pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              value={pin}
              onChange={(e) => {
                setError('');
                setPin(e.target.value.replace(/\s/g, ''));
              }}
              placeholder="กรอกรหัส PIN"
              disabled={busy}
              className="w-full h-12 px-4 text-center text-lg font-figure tracking-[0.3em] bg-[#FAFAF9] border border-[#E7E5E0] rounded-lg text-[#1C1917] placeholder:text-[#A8A29E] placeholder:tracking-normal placeholder:text-sm focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 transition-colors"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-center"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 pt-1" aria-label="แป้นตัวเลข">
            {keypadDigits.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                disabled={busy}
                className="h-11 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] active:bg-[#E7E5E0] text-[#1C1917] font-figure text-base font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={handleClear}
              disabled={busy}
              className="h-11 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-[#57534E] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              ล้าง
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              disabled={busy}
              className="h-11 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] active:bg-[#E7E5E0] text-[#1C1917] font-figure text-base font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              disabled={busy}
              aria-label="ลบตัวเลข"
              className="h-11 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-[#57534E] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
            >
              <Delete className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <button
            type="submit"
            disabled={busy || !pin}
            className={`w-full h-11 rounded-lg text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed ${
              canUseBiometric
                ? 'bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#1C1917]/40'
                : 'bg-[#0F766E] hover:bg-[#115E59] disabled:bg-[#0F766E]/40'
            }`}
          >
            <span>{loading ? 'กำลังตรวจสอบ...' : 'ปลดล็อกเข้าใช้งาน'}</span>
            {!loading && <ArrowRight className="w-4 h-4" strokeWidth={1.5} />}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#E7E5E0] flex items-center justify-center gap-2 text-xs text-[#78716C]">
          <ShieldCheck className="w-4 h-4 text-[#78716C]" strokeWidth={1.5} />
          <span>
            {staticDemo
              ? `โหมดทดลองบนเบราว์เซอร์ • รหัส PIN ทดลอง: ${import.meta.env.VITE_DEMO_PIN || '123456'}`
              : demoMode
                ? 'Demo Mode • ใช้รหัส APP_PIN จากไฟล์ .env'
                : 'ป้องกันด้วย PIN + JWT • Asia/Bangkok'}
          </span>
        </div>
      </div>
    </div>
  );
}
