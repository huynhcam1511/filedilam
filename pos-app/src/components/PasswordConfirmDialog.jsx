import React, { useEffect, useRef, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { formatUserIdentity } from '../services/quota';
import { translateAppError } from '../services/errorMessages';

function mapAuthError(err) {
  const code = String(err?.code || '');
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Mật khẩu không chính xác. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn đã thử sai quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Cửa sổ xác thực Google đã bị đóng trước khi hoàn tất.';
  }
  if (code === 'auth/user-mismatch') {
    return 'Vui lòng chọn đúng tài khoản Google đang đăng nhập.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Phiên đăng nhập đã cũ. Vui lòng xác thực lại để tiếp tục.';
  }
  return translateAppError(err, 'Không thể xác thực tài khoản lúc này.');
}

export default function PasswordConfirmDialog({
  open,
  title = 'Xác nhận mật khẩu',
  description = '',
  user = null,
  staffSession = null,
  isDemoMode = false,
  onVerified,
  onCancel,
}) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onCancelRef = useRef(onCancel);
  const busyRef = useRef(busy);
  onCancelRef.current = onCancel;
  busyRef.current = busy;

  useEffect(() => {
    if (!open) return undefined;
    setPassword('');
    setShowPassword(false);
    setBusy(false);
    setError('');
    const onKey = (e) => {
      if (e.key === 'Escape' && !busyRef.current) onCancelRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  const currentUser = auth.currentUser || user;
  const isAuthenticated = Boolean(user && currentUser);
  const providers = Array.isArray(currentUser?.providerData)
    ? currentUser.providerData.map((p) => p?.providerId).filter(Boolean)
    : [];
  const hasPasswordProvider = providers.includes('password');
  const hasGoogleProvider = providers.includes('google.com');
  const isGoogleOnly = isAuthenticated && hasGoogleProvider && !hasPasswordProvider;
  const displayIdentity =
    formatUserIdentity(staffSession?.loginEmail || currentUser?.email || user?.email) ||
    staffSession?.name ||
    currentUser?.displayName ||
    '';

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!isAuthenticated) {
      await onVerified?.();
      return;
    }
    const cleanPwd = String(password || '');
    if (!cleanPwd) {
      setError('Vui lòng nhập mật khẩu đăng nhập hiện tại.');
      return;
    }
    const targetEmail = String(currentUser?.email || '').trim();
    if (!targetEmail) {
      setError('Không tìm thấy thông tin tài khoản để xác thực.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const cred = EmailAuthProvider.credential(targetEmail, cleanPwd);
      await reauthenticateWithCredential(currentUser, cred);
      await onVerified?.();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleReauth = async () => {
    if (busy || !currentUser) return;
    setBusy(true);
    setError('');
    try {
      await reauthenticateWithPopup(currentUser, googleProvider);
      await onVerified?.();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in"
      onClick={() => {
        if (!busy) onCancel?.();
      }}
    >
      <div
        className="w-full max-w-sm rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-popover-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Lock className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
            <h3 className="text-[13px] font-semibold font-heading text-slate-900 truncate">{title}</h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel?.()}
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handlePasswordSubmit}>
          <div className="px-4 py-4 space-y-3">
            {description && (
              <p className="text-xs font-light text-slate-900 leading-relaxed">{description}</p>
            )}

            {!isAuthenticated ? (
              <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 leading-relaxed">
                Khóa mật khẩu chỉ áp dụng sau khi đăng nhập tài khoản.
                {isDemoMode ? ' Bạn đang ở chế độ dùng thử nên có thể tiếp tục trực tiếp.' : ''}
              </div>
            ) : (
              <>
                {displayIdentity && (
                  <div className="text-xs text-slate-900 flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-light text-slate-600">Tài khoản</span>
                    <span className="font-medium truncate max-w-[210px]">{displayIdentity}</span>
                  </div>
                )}

                {isGoogleOnly ? (
                  <div className="space-y-2.5">
                    <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs text-slate-900 leading-relaxed">
                      Tài khoản đang đăng nhập bằng Google. Bấm nút bên dưới để xác thực lại nhanh qua Google, hoặc vào mục Tài khoản để đặt mật khẩu đăng nhập riêng.
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-800">
                      Mật khẩu tài khoản
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (error) setError('');
                        }}
                        autoFocus
                        autoComplete="current-password"
                        placeholder="Nhập mật khẩu để tiếp tục"
                        disabled={busy}
                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-900"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {error && (
              <div className="border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs text-rose-600 leading-snug">
                {error}
              </div>
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onCancel?.()}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition disabled:opacity-50"
            >
              Hủy
            </button>
            {isGoogleOnly ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleReauth}
                className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {busy ? 'Đang xác thực...' : 'Xác thực bằng Google'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-60"
              >
                {busy ? 'Đang kiểm tra...' : isAuthenticated ? 'Xác nhận' : 'Tiếp tục'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
