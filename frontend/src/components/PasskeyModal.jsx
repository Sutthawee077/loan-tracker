import { useState, useEffect, useCallback, useRef } from 'react';
import { ScanFace, Plus, Trash2, X } from 'lucide-react';
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser';
import { api } from '../services/api';
import { formatBangkokDateTime } from '../utils/format';

const PREFETCH_TTL_MS = 4 * 60 * 1000;

function isIosDevice() {
  return typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
}

function isIosInAppBrowser() {
  return (
    isIosDevice() &&
    /\b(GSA|Line|FBAN|FBAV|Instagram|MicroMessenger)\b/i.test(navigator.userAgent || '')
  );
}

function detectDeviceName() {
  if (typeof navigator === 'undefined') return 'อุปกรณ์นี้';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID / Touch ID)';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac (Touch ID)';
  if (/Windows/i.test(ua)) return 'Windows (Windows Hello)';
  return 'อุปกรณ์นี้';
}

export default function PasskeyModal({ open, onClose, onPasskeysChanged }) {
  const [passkeys, setPasskeys] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deviceName, setDeviceName] = useState('อุปกรณ์นี้');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const prefetchedRef = useRef(null);

  const supported = browserSupportsWebAuthn();
  const inAppIos = isIosInAppBrowser();

  const prefetchRegisterOptions = useCallback(async () => {
    if (!supported) return;
    try {
      const data = await api.getPasskeyRegisterOptions();
      prefetchedRef.current = {
        challengeId: data.challengeId,
        options: data.options,
        fetchedAt: Date.now(),
      };
    } catch {
      // Silent pre-fetch; handleRegister fetches on demand if unavailable.
    }
  }, [supported]);

  const loadPasskeys = useCallback(async () => {
    setLoadingList(true);
    setError('');
    try {
      const data = await api.listPasskeys();
      const list = data.passkeys || [];
      setPasskeys(list);
      onPasskeysChanged?.(list.length > 0);
    } catch (err) {
      setError(err.message || 'ไม่สามารถโหลดรายการอุปกรณ์ได้');
    } finally {
      setLoadingList(false);
    }
  }, [onPasskeysChanged]);

  useEffect(() => {
    if (!open) {
      prefetchedRef.current = null;
      return;
    }
    setDeviceName(detectDeviceName());
    setSuccessMsg('');
    loadPasskeys();
    prefetchRegisterOptions();
  }, [open, loadPasskeys, prefetchRegisterOptions]);

  useEffect(() => {
    if (!open || registering || deletingId) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, registering, deletingId, onClose]);

  if (!open) return null;

  async function handleRegister() {
    const cached = prefetchedRef.current;
    const hasFreshCache = Boolean(cached && Date.now() - cached.fetchedAt < PREFETCH_TTL_MS);
    if (hasFreshCache) {
      prefetchedRef.current = null;
    }

    setError('');
    setSuccessMsg('');
    setRegistering(true);
    try {
      let challengeId;
      let options;
      if (hasFreshCache) {
        ({ challengeId, options } = cached);
      } else {
        ({ challengeId, options } = await api.getPasskeyRegisterOptions());
      }
      const response = await startRegistration({ optionsJSON: options });
      const result = await api.verifyPasskeyRegister({
        challengeId,
        response,
        deviceName: deviceName.trim() || detectDeviceName(),
      });
      const list = result.passkeys || [];
      setPasskeys(list);
      onPasskeysChanged?.(list.length > 0);
      setSuccessMsg('เพิ่มสแกนหน้า / ลายนิ้วมือสำหรับอุปกรณ์นี้แล้ว');
      prefetchRegisterOptions();
    } catch (err) {
      prefetchRegisterOptions();
      if (err?.name === 'NotAllowedError') {
        if (inAppIos) {
          setError('เบราว์เซอร์ในแอปนี้บน iPhone บล็อก Face ID กรุณาเปิดลิงก์ใน Safari หรือ Chrome แทน');
        } else if (isIosDevice()) {
          setError('ยกเลิกการยืนยันตัวตนหรือหมดเวลา กรุณาลองกดอีกครั้ง (บน iPhone ต้องเปิด iCloud พวงกุญแจ / Passwords ไว้ด้วย)');
        } else {
          setError('ยกเลิกการยืนยันตัวตนหรือหมดเวลา กรุณาลองใหม่อีกครั้ง');
        }
      } else if (err?.name === 'InvalidStateError') {
        setError('อุปกรณ์นี้ถูกเพิ่มสแกนหน้าไว้ในระบบแล้ว');
      } else {
        setError(err?.message || 'ไม่สามารถเพิ่มสแกนหน้า / ลายนิ้วมือได้');
      }
    } finally {
      setRegistering(false);
    }
  }

  async function handleDelete(credentialId) {
    setError('');
    setSuccessMsg('');
    setDeletingId(credentialId);
    try {
      const result = await api.deletePasskey(credentialId);
      const list = result.passkeys || [];
      setPasskeys(list);
      onPasskeysChanged?.(list.length > 0);
      setSuccessMsg('ลบอุปกรณ์ออกจากระบบแล้ว');
    } catch (err) {
      setError(err?.message || 'ไม่สามารถลบอุปกรณ์ได้');
    } finally {
      setDeletingId(null);
    }
  }

  const busy = registering || Boolean(deletingId);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passkey-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md bg-white border border-[#E7E5E0] rounded-2xl p-6 shadow-lg animate-enter my-auto space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20 flex items-center justify-center shrink-0">
              <ScanFace className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <h2 id="passkey-modal-title" className="text-base font-semibold text-[#1C1917]">
                สแกนหน้า / ลายนิ้วมือ (Passkey)
              </h2>
              <p className="mt-0.5 text-xs text-[#57534E] leading-relaxed">
                ใช้ Face ID, Touch ID หรือสแกนนิ้วของเครื่องนี้เพื่อปลดล็อกแทนรหัส PIN
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="ปิดหน้าต่างตั้งค่าสแกนหน้า"
            className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Register current device */}
        <div className="bg-[#F7F6F3] border border-[#E7E5E0] rounded-lg p-4 space-y-3">
          <div>
            <label htmlFor="passkey_device_name" className="block text-xs font-medium text-[#57534E] mb-1">
              ชื่ออุปกรณ์สำหรับจำง่าย
            </label>
            <input
              id="passkey_device_name"
              type="text"
              maxLength={150}
              value={deviceName}
              disabled={busy || !supported}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="เช่น iPhone ของฉัน"
              className="w-full h-9 px-3 text-sm bg-white border border-[#E7E5E0] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#0F766E] transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={handleRegister}
            disabled={busy || !supported}
            className="w-full h-10 px-4 rounded-lg bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>
              {registering
                ? 'กำลังรอการยืนยันตัวตน...'
                : 'เพิ่มสแกนหน้า / ลายนิ้วมือบนเครื่องนี้'}
            </span>
          </button>

          {!supported && (
            <p className="text-xs text-[#B45309]">
              เบราว์เซอร์นี้ไม่รองรับ WebAuthn หรือไม่ได้เปิดผ่าน HTTPS
            </p>
          )}
          {supported && inAppIos && (
            <p className="text-xs text-[#B45309]">
              ตรวจพบการเปิดผ่านเบราว์เซอร์ในแอปบน iPhone ซึ่งระบบไม่รองรับ Face ID แนะนำเปิดลิงก์นี้ใน Safari หรือ Chrome โดยตรง
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="text-xs text-[#B91C1C] bg-red-50 border border-red-200 rounded-lg px-3 py-2"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div className="text-xs text-[#0F766E] bg-teal-50 border border-[#0F766E]/25 rounded-lg px-3 py-2">
            {successMsg}
          </div>
        )}

        {/* Registered devices list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-[#57534E]">
            <span className="font-medium">อุปกรณ์ที่ผูกไว้</span>
            <span className="font-figure text-[#78716C]">{passkeys.length} เครื่อง</span>
          </div>

          {loadingList ? (
            <div className="border border-[#E7E5E0] rounded-lg p-4 text-center text-xs text-[#78716C]">
              กำลังโหลดรายการอุปกรณ์...
            </div>
          ) : passkeys.length === 0 ? (
            <div className="border border-[#E7E5E0] rounded-lg p-4 text-center text-xs text-[#78716C]">
              ยังไม่มีอุปกรณ์ที่ผูกสแกนหน้า / ลายนิ้วมือไว้ (ยังใช้รหัส PIN ได้ตามปกติ)
            </div>
          ) : (
            <div className="border border-[#E7E5E0] rounded-lg divide-y divide-[#E7E5E0] max-h-52 overflow-y-auto">
              {passkeys.map((item) => (
                <div
                  key={item.credential_id}
                  className="px-3 py-3 flex items-center justify-between gap-3 bg-white"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1C1917] truncate">
                      {item.device_name}
                    </p>
                    <p className="text-xs text-[#78716C] font-figure mt-0.5">
                      {item.last_used_at
                        ? `ใช้ล่าสุด ${formatBangkokDateTime(item.last_used_at)}`
                        : `เพิ่มเมื่อ ${formatBangkokDateTime(item.created_at)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(item.credential_id)}
                    className="h-8 px-2 rounded-lg border border-[#E7E5E0] bg-white hover:bg-red-50 hover:border-red-200 text-xs font-medium text-[#57534E] hover:text-[#B91C1C] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                    title="ลบอุปกรณ์นี้"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    <span>{deletingId === item.credential_id ? 'กำลังลบ...' : 'ลบ'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end border-t border-[#E7E5E0]">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-9 px-4 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-sm font-medium text-[#1C1917] transition-colors cursor-pointer"
          >
            ปิด
          </button>
        </div>
      </div>
    </div>
  );
}
