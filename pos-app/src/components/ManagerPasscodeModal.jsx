import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Delete, Eye, EyeOff, KeyRound, Lock, Mail, X } from 'lucide-react';
import {
  hashManagerPasscode,
  isValidSixDigitPasscode,
  verifyManagerPasscode,
} from '../services/crypto';
import {
  clearPasscodeLockoutState,
  loadPasscodeLockoutState,
  savePasscodeLockoutState,
  SECURITY_NAV_LABELS,
} from '../services/auditLog';

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function focusDigitInputAtEnd(inputEl) {
  if (!inputEl || inputEl.disabled) return;
  try {
    inputEl.focus({ preventScroll: true });
    const len = String(inputEl.value || '').length;
    if (typeof inputEl.setSelectionRange === 'function') {
      inputEl.setSelectionRange(len, len);
    }
  } catch {}
}

function PinDigitField({
  label = '',
  value = '',
  onChangeDigits,
  inputRef,
  disabled = false,
  focused = false,
  onFocus,
  onBlur,
  onEnter,
  showDigits = false,
  ariaLabel = 'Passcode 6 chữ số',
  onSelectField,
}) {
  const cleanValue = String(value || '').replace(/\D/g, '').slice(0, 6);

  const handleActivateField = () => {
    onSelectField?.();
    if (!disabled) {
      focusDigitInputAtEnd(inputRef?.current);
    }
  };

  return (
    <div className="space-y-1.5" onClick={handleActivateField}>
      {label && (
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-800">{label}</span>
          <span className="font-mono text-[11px] font-light text-slate-900 tabular-nums">
            {cleanValue.length}/6
          </span>
        </div>
      )}
      <div className="relative">
        <div className="grid grid-cols-6 gap-2" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < cleanValue.length;
            const isActiveSlot =
              focused && !disabled && idx === Math.min(cleanValue.length, 5);
            return (
              <div
                key={idx}
                className={`h-11 rounded-lg border flex items-center justify-center transition-colors ${
                  disabled
                    ? 'border-slate-200 bg-slate-50 text-slate-400'
                    : isActiveSlot
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                      : filled
                        ? 'border-slate-300 bg-white'
                        : 'border-slate-200 bg-white'
                }`}
              >
                {filled ? (
                  showDigits ? (
                    <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                      {cleanValue[idx]}
                    </span>
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                  )
                ) : focused && !disabled && idx === cleanValue.length ? (
                  <span className="w-0.5 h-5 bg-[var(--fdl-primary)] animate-pulse" />
                ) : null}
              </div>
            );
          })}
        </div>
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          autoComplete="one-time-code"
          aria-label={ariaLabel}
          disabled={disabled}
          value={cleanValue}
          onFocus={(e) => {
            onSelectField?.();
            onFocus?.();
            focusDigitInputAtEnd(e.currentTarget);
          }}
          onClick={(e) => {
            focusDigitInputAtEnd(e.currentTarget);
          }}
          onBlur={() => onBlur?.()}
          onPaste={(e) => {
            const pasted = e.clipboardData?.getData('text') || '';
            const next = String(pasted).replace(/\D/g, '').slice(0, 6);
            if (next) {
              e.preventDefault();
              onChangeDigits?.(next);
            }
          }}
          onChange={(e) => {
            const next = String(e.target.value || '').replace(/\D/g, '').slice(0, 6);
            onChangeDigits?.(next);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              onEnter?.();
              return;
            }
            if (e.key === 'Backspace' && cleanValue.length > 0) {
              e.preventDefault();
              onChangeDigits?.(cleanValue.slice(0, -1));
            }
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base md:text-sm caret-transparent disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
}

export default function ManagerPasscodeModal({
  open = false,
  wsId = 'demo',
  managerPasscodeHash = '',
  initialMode = 'verify',
  roleMode = 'owner',
  user = null,
  title = 'Nhập Passcode Quản lý',
  subtitle = '',
  setupTitle = 'Tạo Passcode 6 số bảo vệ Quầy',
  setupSubtitle = 'Thiết lập mã 6 số lần đầu để khóa màn hình Quản lý (Báo cáo, Kho, Nhân sự, Cài đặt) trước khi giao quầy POS cho nhân viên.',
  onVerified,
  onClose,
  onLockoutAudit,
  onResetPasscode,
}) {
  const [mode, setMode] = useState(initialMode === 'setup' ? 'setup' : 'verify'); // 'verify' | 'reset' | 'setup' | 'otp_email' | 'otp_verify'
  const [digits, setDigits] = useState('');
  const [newCode, setNewCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [activeResetField, setActiveResetField] = useState('new'); // 'new' | 'confirm'
  const [focusedField, setFocusedField] = useState('verify'); // 'verify' | 'new' | 'confirm' | ''
  const [showDigits, setShowDigits] = useState(false);
  const [error, setError] = useState('');
  const [forgotNotice, setForgotNotice] = useState(false);
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpConfirmEmail, setOtpConfirmEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpPreviewLoading, setOtpPreviewLoading] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpInfoMsg, setOtpInfoMsg] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [savingReset, setSavingReset] = useState(false);
  const [lockoutState, setLockoutState] = useState({ attempts: 0, cooldownUntilMs: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const verifyInputRef = useRef(null);
  const newInputRef = useRef(null);
  const confirmInputRef = useRef(null);

  const openRef = useRef(open);
  const verifyingRef = useRef(false);
  const savingResetRef = useRef(false);
  const onCloseRef = useRef(onClose);

  openRef.current = open;
  onCloseRef.current = onClose;

  const remainingSeconds =
    lockoutState.cooldownUntilMs > nowMs
      ? Math.ceil((lockoutState.cooldownUntilMs - nowMs) / 1000)
      : 0;
  const isLockedOut = remainingSeconds > 0;

  useEffect(() => {
    if (!open) return undefined;
    const now = Date.now();
    const startMode = initialMode === 'setup' ? 'setup' : 'verify';
    setMode(startMode);
    setDigits('');
    setNewCode('');
    setConfirmCode('');
    setActiveResetField('new');
    setFocusedField(startMode === 'setup' ? 'new' : 'verify');
    setShowDigits(false);
    setError('');
    setForgotNotice(false);
    setOtpMaskedEmail('');
    setOtpConfirmEmail('');
    setOtpCode('');
    setOtpPreviewLoading(false);
    setOtpSending(false);
    setOtpVerifying(false);
    setOtpInfoMsg('');
    setVerifying(false);
    setSavingReset(false);
    verifyingRef.current = false;
    savingResetRef.current = false;
    setLockoutState(loadPasscodeLockoutState(wsId, now));
    setNowMs(now);

    const focusTarget = () => {
      if (startMode === 'setup') focusDigitInputAtEnd(newInputRef.current);
      else focusDigitInputAtEnd(verifyInputRef.current);
    };
    const rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(focusTarget) : 0;
    const focusTimer = setTimeout(focusTarget, 60);

    const onKey = (e) => {
      if (
        e.key === 'Escape' &&
        !verifyingRef.current &&
        !savingResetRef.current
      ) {
        onCloseRef.current?.();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, wsId, initialMode]);

  useEffect(() => {
    if (!open || lockoutState.cooldownUntilMs <= Date.now()) return undefined;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= lockoutState.cooldownUntilMs) {
        setLockoutState(loadPasscodeLockoutState(wsId, now));
        setFocusedField('verify');
        setTimeout(() => focusDigitInputAtEnd(verifyInputRef.current), 30);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [open, wsId, lockoutState.cooldownUntilMs]);

  const runVerify = useCallback(
    async (candidate) => {
      if (!openRef.current || verifyingRef.current) return;
      const clean = String(candidate || '').replace(/\D/g, '').slice(0, 6);
      if (!isValidSixDigitPasscode(clean)) return;

      const now = Date.now();
      const currentLockout = loadPasscodeLockoutState(wsId, now);
      if (currentLockout.cooldownUntilMs > now) {
        setLockoutState(currentLockout);
        setNowMs(now);
        setDigits('');
        return;
      }

      verifyingRef.current = true;
      setVerifying(true);
      setError('');
      try {
        const ok = await verifyManagerPasscode(clean, wsId, managerPasscodeHash);
        if (!openRef.current) return;
        if (ok) {
          clearPasscodeLockoutState(wsId);
          setLockoutState({ attempts: 0, cooldownUntilMs: 0 });
          setDigits('');
          setError('');
          onVerified?.();
        } else {
          const nextAttempts = (currentLockout.attempts || 0) + 1;
          if (nextAttempts >= 5) {
            const cooldownUntilMs = Date.now() + 60000;
            const nextState = savePasscodeLockoutState(wsId, {
              attempts: 5,
              cooldownUntilMs,
            });
            setLockoutState(nextState);
            setNowMs(Date.now());
            setDigits('');
            setError('');
            onLockoutAudit?.();
          } else {
            const nextState = savePasscodeLockoutState(wsId, {
              attempts: nextAttempts,
              cooldownUntilMs: 0,
            });
            setLockoutState(nextState);
            setDigits('');
            setError(`Passcode không chính xác. Còn ${5 - nextAttempts} lần thử.`);
            setTimeout(() => verifyInputRef.current?.focus(), 20);
          }
        }
      } catch {
        if (!openRef.current) return;
        setDigits('');
        setError('Không thể kiểm tra Passcode lúc này. Vui lòng thử lại.');
      } finally {
        verifyingRef.current = false;
        setVerifying(false);
      }
    },
    [wsId, managerPasscodeHash, onVerified, onLockoutAudit]
  );

  const handleVerifyDigitsChange = (nextRaw) => {
    if (isLockedOut || verifying) return;
    const next = String(nextRaw || '').replace(/\D/g, '').slice(0, 6);
    setDigits(next);
    if (error) setError('');
    if (forgotNotice) setForgotNotice(false);
    if (next.length === 6) {
      runVerify(next);
    }
  };

  const handleNewCodeChange = (nextRaw) => {
    if (savingReset) return;
    const next = String(nextRaw || '').replace(/\D/g, '').slice(0, 6);
    setNewCode(next);
    if (error) setError('');
    if (next.length === 6) {
      setActiveResetField('confirm');
      setFocusedField('confirm');
      setTimeout(() => confirmInputRef.current?.focus(), 20);
    }
  };

  const handleConfirmCodeChange = (nextRaw) => {
    if (savingReset) return;
    const next = String(nextRaw || '').replace(/\D/g, '').slice(0, 6);
    setConfirmCode(next);
    if (error) setError('');
  };

  const focusActiveResetOrVerifyField = (targetField = '') => {
    if (mode === 'verify') {
      setFocusedField('verify');
      setTimeout(() => focusDigitInputAtEnd(verifyInputRef.current), 0);
      return;
    }
    const field = targetField || activeResetField;
    setFocusedField(field);
    setTimeout(() => {
      focusDigitInputAtEnd(field === 'confirm' ? confirmInputRef.current : newInputRef.current);
    }, 0);
  };

  const handleKeypadDigit = (digit) => {
    if (mode === 'verify') {
      if (isLockedOut || verifying || digits.length >= 6) return;
      handleVerifyDigitsChange(digits + digit);
      focusActiveResetOrVerifyField('verify');
      return;
    }
    if (savingReset) return;
    if (activeResetField === 'new') {
      if (newCode.length >= 6) return;
      const nextNew = newCode + digit;
      handleNewCodeChange(nextNew);
      focusActiveResetOrVerifyField(nextNew.length >= 6 ? 'confirm' : 'new');
    } else {
      if (confirmCode.length >= 6) return;
      handleConfirmCodeChange(confirmCode + digit);
      focusActiveResetOrVerifyField('confirm');
    }
  };

  const handleKeypadBackspace = () => {
    if (mode === 'verify') {
      if (isLockedOut || verifying) return;
      if (digits.length > 0) handleVerifyDigitsChange(digits.slice(0, -1));
      focusActiveResetOrVerifyField('verify');
      return;
    }
    if (savingReset) return;
    if (activeResetField === 'confirm') {
      if (confirmCode.length > 0) {
        handleConfirmCodeChange(confirmCode.slice(0, -1));
        focusActiveResetOrVerifyField('confirm');
      } else {
        setActiveResetField('new');
        focusActiveResetOrVerifyField('new');
      }
    } else {
      if (newCode.length > 0) handleNewCodeChange(newCode.slice(0, -1));
      focusActiveResetOrVerifyField('new');
    }
  };

  const handleKeypadClear = () => {
    if (mode === 'verify') {
      if (isLockedOut || verifying) return;
      setDigits('');
      setError('');
      focusActiveResetOrVerifyField('verify');
      return;
    }
    if (savingReset) return;
    if (activeResetField === 'confirm') {
      setConfirmCode('');
      focusActiveResetOrVerifyField('confirm');
    } else {
      setNewCode('');
      focusActiveResetOrVerifyField('new');
    }
    setError('');
  };

  const handleSaveResetPasscode = async (e) => {
    e?.preventDefault?.();
    if (savingResetRef.current) return;
    if (!isValidSixDigitPasscode(newCode)) {
      setError('Passcode mới phải gồm đúng 6 chữ số.');
      setActiveResetField('new');
      setFocusedField('new');
      newInputRef.current?.focus();
      return;
    }
    if (newCode !== confirmCode) {
      setError('Passcode xác nhận chưa khớp. Vui lòng nhập lại.');
      setActiveResetField('confirm');
      setFocusedField('confirm');
      confirmInputRef.current?.focus();
      return;
    }

    savingResetRef.current = true;
    setSavingReset(true);
    setError('');
    try {
      const newHash = await hashManagerPasscode(newCode, wsId);
      if (typeof onResetPasscode === 'function') {
        await onResetPasscode(newHash);
      }
      clearPasscodeLockoutState(wsId);
      setLockoutState({ attempts: 0, cooldownUntilMs: 0 });
      setMode('verify');
      setDigits('');
      setNewCode('');
      setConfirmCode('');
      onVerified?.();
    } catch (err) {
      setError(err?.message || 'Không thể lưu Passcode mới. Vui lòng thử lại.');
    } finally {
      savingResetRef.current = false;
      setSavingReset(false);
    }
  };

  const handleForgotClick = async () => {
    if (verifying || otpSending || otpVerifying) return;
    if (roleMode !== 'owner') {
      setForgotNotice(true);
      return;
    }
    setError('');
    setForgotNotice(false);
    setOtpInfoMsg('');
    setOtpCode('');
    setOtpConfirmEmail('');
    setNewCode('');
    setConfirmCode('');
    if (!user?.uid) {
      setMode('reset');
      setActiveResetField('new');
      setFocusedField('new');
      setTimeout(() => newInputRef.current?.focus(), 30);
      return;
    }
    setMode('otp_email');
    setOtpMaskedEmail('');
    setOtpPreviewLoading(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/send-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ wsId, action: 'preview' }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'OWNER_EMAIL_REQUIRED') {
          setError('Tài khoản Chủ cửa hàng chưa có Email/Gmail thật để nhận OTP. Hãy cập nhật Email tại mục Tài khoản hoặc liên hệ Zalo 0938.134.576.');
        } else {
          setError(data?.message || 'Không thể kiểm tra Email Chủ cửa hàng lúc này.');
        }
        return;
      }
      setOtpMaskedEmail(String(data?.maskedEmail || ''));
    } catch {
      setError('Lỗi kết nối mạng. Không thể tải thông tin Email Chủ cửa hàng.');
    } finally {
      setOtpPreviewLoading(false);
    }
  };

  const handleSendPasscodeOtp = async (e) => {
    e?.preventDefault?.();
    if (otpSending || !user?.uid) return;
    const cleanEmail = String(otpConfirmEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Vui lòng nhập đầy đủ Email / Gmail của Chủ cửa hàng để xác nhận.');
      return;
    }
    setOtpSending(true);
    setError('');
    setOtpInfoMsg('');
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/send-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ wsId, confirmEmail: cleanEmail }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'EMAIL_MISMATCH') {
          setError('Email xác nhận chưa khớp với Email Chủ cửa hàng.');
        } else if (code === 'RATE_LIMITED') {
          setError('Bạn vừa gửi yêu cầu. Vui lòng đợi 60 giây trước khi gửi lại mã OTP.');
        } else if (code === 'SMTP_NOT_CONFIGURED') {
          setError('Hệ thống tạm chưa gửi được email OTP tự động. Vui lòng liên hệ Zalo 0938.134.576 để được hỗ trợ.');
        } else if (code === 'OWNER_EMAIL_REQUIRED') {
          setError('Tài khoản Chủ cửa hàng chưa có Email thật để nhận OTP.');
        } else {
          setError(data?.message || 'Không thể gửi mã OTP lúc này. Vui lòng thử lại.');
        }
        return;
      }
      const masked = String(data?.maskedEmail || otpMaskedEmail || cleanEmail);
      setOtpMaskedEmail(masked);
      setOtpInfoMsg(`Đã gửi mã OTP 6 chữ số tới ${masked} (hiệu lực 10 phút).`);
      setOtpCode('');
      setNewCode('');
      setConfirmCode('');
      setActiveResetField('new');
      setFocusedField('new');
      setMode('otp_verify');
    } catch {
      setError('Lỗi kết nối mạng. Không thể gửi mã OTP lúc này.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtpAndSave = async (e) => {
    e?.preventDefault?.();
    if (otpVerifying || !user?.uid) return;
    const cleanOtp = String(otpCode || '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Vui lòng nhập đủ 6 chữ số mã OTP đã gửi về Email.');
      return;
    }
    if (!isValidSixDigitPasscode(newCode)) {
      setError('Passcode mới phải gồm đúng 6 chữ số.');
      return;
    }
    if (newCode !== confirmCode) {
      setError('Passcode xác nhận chưa khớp. Vui lòng nhập lại.');
      return;
    }
    setOtpVerifying(true);
    setError('');
    try {
      const newHash = await hashManagerPasscode(newCode, wsId);
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/verify-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          wsId,
          otp: cleanOtp,
          newPasscodeHash: newHash,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'INVALID_OTP') {
          const rem = Number(data?.remainingAttempts);
          setError(
            Number.isFinite(rem)
              ? `Mã OTP không chính xác. Còn ${rem} lần thử.`
              : 'Mã OTP không chính xác.'
          );
        } else if (code === 'OTP_EXPIRED') {
          setError('Mã OTP đã hết hạn 10 phút. Vui lòng quay lại và gửi mã mới.');
        } else if (code === 'OTP_ALREADY_USED') {
          setError('Mã OTP này đã được sử dụng. Vui lòng gửi mã mới.');
        } else if (code === 'OTP_TOO_MANY_ATTEMPTS') {
          setError('Đã nhập sai OTP quá 5 lần. Vui lòng quay lại và gửi mã OTP mới.');
        } else if (code === 'OTP_NOT_FOUND') {
          setError('Chưa có mã OTP hợp lệ. Vui lòng gửi mã OTP trước.');
        } else {
          setError(data?.message || 'Không thể xác thực OTP. Vui lòng thử lại.');
        }
        return;
      }
      if (typeof onResetPasscode === 'function') {
        await onResetPasscode(newHash);
      }
      clearPasscodeLockoutState(wsId);
      setLockoutState({ attempts: 0, cooldownUntilMs: 0 });
      setMode('verify');
      setDigits('');
      setOtpCode('');
      setNewCode('');
      setConfirmCode('');
      onVerified?.();
    } catch (err) {
      setError(err?.message || 'Không thể cập nhật Passcode mới. Vui lòng thử lại.');
    } finally {
      setOtpVerifying(false);
    }
  };

  if (!open) return null;

  const isSetupMode = mode === 'setup';
  const isOtpEmailMode = mode === 'otp_email';
  const isOtpVerifyMode = mode === 'otp_verify';
  const isOtpMode = isOtpEmailMode || isOtpVerifyMode;
  const isResetMode = mode === 'reset' || isSetupMode;
  const keypadDisabled = isResetMode ? savingReset : isLockedOut || verifying;
  const busy = verifying || savingReset || otpSending || otpVerifying;

  return (
    <>
      <div
        className="fixed inset-0 z-[95] bg-white flex items-center justify-center p-4 animate-fade-in"
        onClick={() => {
          if (!busy) onClose?.();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="fdl-passcode-modal-title"
          className="w-full max-w-sm rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-popover-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {isOtpEmailMode ? (
                <Mail className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
              ) : isResetMode || isOtpVerifyMode ? (
                <KeyRound className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
              )}
              <h3
                id="fdl-passcode-modal-title"
                className="text-[13px] font-semibold font-heading text-slate-900 truncate"
              >
                {isSetupMode
                  ? setupTitle
                  : isOtpEmailMode
                    ? 'Quên Passcode — Xác nhận Email'
                    : isOtpVerifyMode
                      ? 'Nhập mã OTP & Passcode mới'
                      : isResetMode
                        ? 'Đặt lại Passcode 6 số mới'
                        : title}
              </h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {!isOtpEmailMode && (
                <button
                  type="button"
                  onClick={() => setShowDigits((v) => !v)}
                  aria-label={showDigits ? 'Ẩn chữ số Passcode' : 'Hiện chữ số Passcode'}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                >
                  {showDigits ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onClose?.()}
                aria-label="Đóng"
                className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-4 py-4 space-y-3.5">
            {isOtpEmailMode ? (
              <form id="fdl-otp-email-form" onSubmit={handleSendPasscodeOtp} className="space-y-3">
                <p className="text-xs font-light text-slate-900 leading-relaxed">
                  {otpPreviewLoading
                    ? 'Đang kiểm tra Email Chủ cửa hàng...'
                    : otpMaskedEmail
                      ? <>Nhập đúng địa chỉ Email Chủ cửa hàng (<strong className="font-mono font-semibold">{otpMaskedEmail}</strong>) để nhận mã OTP 6 số.</>
                      : 'Nhập đúng địa chỉ Email Chủ cửa hàng để nhận mã OTP 6 số đặt lại Passcode.'}
                </p>

                {error && (
                  <div
                    role="alert"
                    className="border-l-2 border-rose-600 pl-3 py-1 text-xs text-rose-600 leading-snug"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="fdl-otp-confirm-email" className="block text-xs font-medium text-slate-800">
                    Email Chủ cửa hàng
                  </label>
                  <input
                    id="fdl-otp-confirm-email"
                    type="email"
                    autoFocus
                    disabled={otpPreviewLoading || otpSending}
                    value={otpConfirmEmail}
                    onChange={(e) => {
                      setOtpConfirmEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="ten@gmail.com"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50"
                  />
                </div>
              </form>
            ) : isOtpVerifyMode ? (
              <form id="fdl-otp-verify-form" onSubmit={handleVerifyOtpAndSave} className="space-y-3">
                {otpInfoMsg && (
                  <div
                    role="status"
                    className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 leading-snug"
                  >
                    {otpInfoMsg}
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="border-l-2 border-rose-600 pl-3 py-1 text-xs text-rose-600 leading-snug"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="fdl-otp-code-input" className="block text-xs font-medium text-slate-800">
                    Mã OTP 6 chữ số (trong Email)
                  </label>
                  <input
                    id="fdl-otp-code-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoFocus
                    disabled={otpVerifying}
                    value={otpCode}
                    onChange={(e) => {
                      setOtpCode(String(e.target.value || '').replace(/\D/g, '').slice(0, 6));
                      if (error) setError('');
                    }}
                    placeholder="000000"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white font-mono text-base tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <PinDigitField
                  label="Passcode mới"
                  value={newCode}
                  onChangeDigits={handleNewCodeChange}
                  inputRef={newInputRef}
                  disabled={otpVerifying}
                  focused={focusedField === 'new' || activeResetField === 'new'}
                  onFocus={() => {
                    setActiveResetField('new');
                    setFocusedField('new');
                  }}
                  onBlur={() => setFocusedField('')}
                  onSelectField={() => setActiveResetField('new')}
                  showDigits={showDigits}
                  ariaLabel="Passcode mới 6 chữ số"
                />

                <PinDigitField
                  label="Xác nhận Passcode mới"
                  value={confirmCode}
                  onChangeDigits={handleConfirmCodeChange}
                  inputRef={confirmInputRef}
                  disabled={otpVerifying}
                  focused={focusedField === 'confirm' || activeResetField === 'confirm'}
                  onFocus={() => {
                    setActiveResetField('confirm');
                    setFocusedField('confirm');
                  }}
                  onBlur={() => setFocusedField('')}
                  onSelectField={() => setActiveResetField('confirm')}
                  onEnter={handleVerifyOtpAndSave}
                  showDigits={showDigits}
                  ariaLabel="Xác nhận Passcode mới 6 chữ số"
                />
              </form>
            ) : !isResetMode ? (
              <>
                {subtitle && (
                  <p className="text-xs font-light text-slate-900 leading-relaxed">{subtitle}</p>
                )}

                {isLockedOut && (
                  <div
                    role="alert"
                    className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600 leading-snug"
                  >
                    Tạm khóa {remainingSeconds}s do nhập sai 5 lần
                  </div>
                )}

                {!isLockedOut && error && (
                  <div
                    role="alert"
                    className="border-l-2 border-rose-600 pl-3 py-1 text-xs text-rose-600 leading-snug"
                  >
                    {error}
                  </div>
                )}

                <PinDigitField
                  value={digits}
                  onChangeDigits={handleVerifyDigitsChange}
                  inputRef={verifyInputRef}
                  disabled={isLockedOut || verifying}
                  focused={focusedField === 'verify'}
                  onFocus={() => setFocusedField('verify')}
                  onBlur={() => setFocusedField('')}
                  showDigits={showDigits}
                  ariaLabel="Nhập Passcode Quản lý 6 chữ số"
                />

                {verifying && (
                  <p className="text-xs font-light text-slate-900 text-center">
                    Đang kiểm tra Passcode...
                  </p>
                )}
              </>
            ) : (
              <form id="fdl-reset-passcode-form" onSubmit={handleSaveResetPasscode} className="space-y-3">
                <p className="text-xs font-light text-slate-900 leading-relaxed">
                  {isSetupMode
                    ? setupSubtitle
                    : 'Nhập và xác nhận mã Passcode Quản lý gồm 6 chữ số mới cho cửa hàng.'}
                </p>

                {error && (
                  <div
                    role="alert"
                    className="border-l-2 border-rose-600 pl-3 py-1 text-xs text-rose-600 leading-snug"
                  >
                    {error}
                  </div>
                )}

                <PinDigitField
                  label="Passcode mới"
                  value={newCode}
                  onChangeDigits={handleNewCodeChange}
                  inputRef={newInputRef}
                  disabled={savingReset}
                  focused={focusedField === 'new' || activeResetField === 'new'}
                  onFocus={() => {
                    setActiveResetField('new');
                    setFocusedField('new');
                  }}
                  onBlur={() => setFocusedField('')}
                  onSelectField={() => setActiveResetField('new')}
                  showDigits={showDigits}
                  ariaLabel="Passcode mới 6 chữ số"
                />

                <PinDigitField
                  label="Xác nhận Passcode mới"
                  value={confirmCode}
                  onChangeDigits={handleConfirmCodeChange}
                  inputRef={confirmInputRef}
                  disabled={savingReset}
                  focused={focusedField === 'confirm' || activeResetField === 'confirm'}
                  onFocus={() => {
                    setActiveResetField('confirm');
                    setFocusedField('confirm');
                  }}
                  onBlur={() => setFocusedField('')}
                  onSelectField={() => setActiveResetField('confirm')}
                  onEnter={handleSaveResetPasscode}
                  showDigits={showDigits}
                  ariaLabel="Xác nhận Passcode mới 6 chữ số"
                />
              </form>
            )}

            {!isOtpMode && (
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                {KEYPAD_DIGITS.map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={keypadDisabled}
                    onClick={() => handleKeypadDigit(digit)}
                    className="min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 font-mono text-base font-semibold text-slate-900 tabular-nums transition flex items-center justify-center disabled:opacity-45 disabled:pointer-events-none"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={keypadDisabled}
                  onClick={handleKeypadClear}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-xs font-medium text-slate-700 transition flex items-center justify-center disabled:opacity-45 disabled:pointer-events-none"
                >
                  Xóa
                </button>
                <button
                  type="button"
                  disabled={keypadDisabled}
                  onClick={() => handleKeypadDigit('0')}
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 font-mono text-base font-semibold text-slate-900 tabular-nums transition flex items-center justify-center disabled:opacity-45 disabled:pointer-events-none"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={keypadDisabled}
                  onClick={handleKeypadBackspace}
                  aria-label="Xóa một số"
                  className="min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-700 transition flex items-center justify-center disabled:opacity-45 disabled:pointer-events-none"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            )}

            {!isResetMode && !isOtpMode && forgotNotice && roleMode !== 'owner' && (
              <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 leading-relaxed">
                Vui lòng nhờ Chủ cửa hàng xác thực để đặt lại Passcode.
              </div>
            )}

            {!isResetMode && !isOtpMode && (
              <p className="text-[11px] font-light text-slate-900 text-center leading-relaxed">
                Chủ quán có thể tắt Passcode tại {SECURITY_NAV_LABELS.settingsLabel}
                <ChevronRight className="w-3 h-3 inline mx-0.5 align-text-bottom" />
                {SECURITY_NAV_LABELS.securityLabel}
              </p>
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
            {isOtpEmailMode ? (
              <>
                <button
                  type="button"
                  disabled={otpSending}
                  onClick={() => {
                    setMode('verify');
                    setError('');
                    setTimeout(() => verifyInputRef.current?.focus(), 20);
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại</span>
                </button>
                <button
                  type="submit"
                  form="fdl-otp-email-form"
                  disabled={otpPreviewLoading || otpSending || !otpConfirmEmail.trim()}
                  className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-55"
                >
                  {otpSending ? 'Đang gửi OTP...' : 'Gửi mã OTP'}
                </button>
              </>
            ) : isOtpVerifyMode ? (
              <>
                <button
                  type="button"
                  disabled={otpVerifying}
                  onClick={() => {
                    setMode('otp_email');
                    setError('');
                    setOtpInfoMsg('');
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Gửi lại mã</span>
                </button>
                <button
                  type="submit"
                  form="fdl-otp-verify-form"
                  disabled={otpVerifying || otpCode.length < 6 || newCode.length < 6 || confirmCode.length < 6}
                  className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-55"
                >
                  {otpVerifying ? 'Đang xác nhận...' : 'Lưu Passcode mới'}
                </button>
              </>
            ) : !isResetMode ? (
              <>
                <button
                  type="button"
                  disabled={verifying}
                  onClick={handleForgotClick}
                  className="text-xs font-medium text-[var(--fdl-primary-text)] hover:underline disabled:opacity-50"
                >
                  Quên Passcode?
                </button>
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => onClose?.()}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition disabled:opacity-50"
                >
                  Đóng
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={savingReset}
                  onClick={() => {
                    if (isSetupMode) {
                      onClose?.();
                      return;
                    }
                    setMode('verify');
                    setError('');
                    setNewCode('');
                    setConfirmCode('');
                    setTimeout(() => verifyInputRef.current?.focus(), 20);
                  }}
                  className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  {!isSetupMode && <ArrowLeft className="w-3.5 h-3.5" />}
                  {isSetupMode ? 'Hủy' : 'Quay lại'}
                </button>
                <button
                  type="submit"
                  form="fdl-reset-passcode-form"
                  disabled={savingReset || newCode.length < 6 || confirmCode.length < 6}
                  className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-55"
                >
                  {savingReset ? 'Đang lưu...' : isSetupMode ? 'Lưu & Vào Quản lý' : 'Lưu Passcode mới'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
