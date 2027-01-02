import React, { useEffect, useState } from 'react';
import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { Eye, EyeOff, Mail, Store, User, X } from 'lucide-react';
import { applyAuthPersistence, auth, googleProvider } from '../firebase';
import { resolveShopCodeOrSlug } from '../services/posStore';
import { buildThemeCssVars } from '../services/shopTheme';
import { translateAppError } from '../services/errorMessages';

function mapFirebaseAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  if (code === 'auth/too-many-requests') {
    return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/user-disabled') {
    return 'Tài khoản này đang tạm khóa. Liên hệ hỗ trợ 0938.134.576.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Bạn đã đóng cửa sổ đăng nhập Google.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Gmail này đã có tài khoản riêng — hãy đăng nhập Google để vào đúng shop.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Gmail hoặc mật khẩu chưa đúng. Nếu tài khoản tạo bằng Google chưa đặt mật khẩu, hãy bấm "Tiếp tục với Google" hoặc "Quên mật khẩu?".';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ Gmail không hợp lệ. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
    return 'Link đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng. Vui lòng gửi lại yêu cầu mới.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Gmail này đã có tài khoản. Vui lòng chuyển sang Đăng nhập hoặc bấm "Quên mật khẩu?".';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu mới cần tối thiểu 6–8 ký tự để đảm bảo an toàn.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
  }
  return translateAppError(err, 'Không thể đăng nhập. Vui lòng thử lại.');
}

export default function LoginPage({
  shopCode = '',
  shopSlug = '',
  initialMode = 'login', // 'login' | 'register'
  initialResetOobCode = '',
  onClearResetOobCode,
  onEnterGuestTrial,
  onSelectPostLoginTab,
  onBackToHome,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [step, setStep] = useState(() =>
    initialResetOobCode ? 'reset' : initialMode === 'register' ? 'register' : 'email'
  ); // 'email' | 'password' | 'register' | 'forgot' | 'reset'
  const [fullNameInput, setFullNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmRegisterPassword, setConfirmRegisterPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showConfirmRegisterPassword, setShowConfirmRegisterPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [resetOobCode, setResetOobCode] = useState(() => String(initialResetOobCode || '').trim());
  const [resetEmail, setResetEmail] = useState('');
  const [resetVerifying, setResetVerifying] = useState(Boolean(initialResetOobCode));
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  useEffect(() => {
    let code = String(initialResetOobCode || '').trim();
    if (!code && typeof window !== 'undefined') {
      try {
        const sp = new URLSearchParams(window.location.search || '');
        if (sp.get('mode') === 'resetPassword' && sp.get('oobCode')) {
          code = String(sp.get('oobCode')).trim();
        }
      } catch {}
    }
    if (!code) return undefined;
    setResetOobCode(code);
    setStep('reset');
    setResetVerifying(true);
    setError('');
    let cancelled = false;
    verifyPasswordResetCode(auth, code)
      .then((email) => {
        if (!cancelled) {
          setResetEmail(String(email || '').trim());
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(mapFirebaseAuthError(err));
        }
      })
      .finally(() => {
        if (!cancelled) setResetVerifying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialResetOobCode]);

  const cleanShopCode = String(shopCode || '').trim();
  const cleanShopSlug = String(shopSlug || '').trim();
  const isShopScopedLogin = Boolean(cleanShopCode || cleanShopSlug);
  const [shopMeta, setShopMeta] = useState(null);
  const [shopMetaLoading, setShopMetaLoading] = useState(false);

  useEffect(() => {
    if (!cleanShopCode && !cleanShopSlug) {
      setShopMeta(null);
      setShopMetaLoading(false);
      return undefined;
    }
    let cancelled = false;
    setShopMetaLoading(true);
    resolveShopCodeOrSlug({ shopCode: cleanShopCode, shopSlug: cleanShopSlug })
      .then((res) => {
        if (!cancelled) {
          setShopMeta(res || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setShopMeta(
            cleanShopCode
              ? { found: false, kind: 'code', expired: true }
              : { found: false, kind: 'slug' }
          );
        }
      })
      .finally(() => {
        if (!cancelled) setShopMetaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cleanShopCode, cleanShopSlug]);

  const commitPostLoginPos = () => {
    try {
      sessionStorage.setItem('fdl_post_login_portal', 'pos');
    } catch {}
    onSelectPostLoginTab?.('pos');
    return 'pos';
  };

  const handleEmailContinue = (e) => {
    e?.preventDefault?.();
    const cleanEmail = String(emailInput || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Vui lòng nhập địa chỉ Gmail hợp lệ.');
      return;
    }
    setError('');
    setNotice('');
    setEmailInput(cleanEmail);
    setStep('password');
  };

  const handleEmailPasswordLogin = async (e) => {
    e?.preventDefault?.();
    const cleanEmail = String(emailInput || '').trim().toLowerCase();
    if (!cleanEmail) {
      setStep('email');
      return;
    }
    if (!passwordInput) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    commitPostLoginPos();
    try {
      await applyAuthPersistence(true);
      await signInWithEmailAndPassword(auth, cleanEmail, passwordInput);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e?.preventDefault?.();
    const cleanName = String(fullNameInput || '').trim();
    const cleanEmail = String(emailInput || '').trim().toLowerCase();
    if (!cleanName) {
      setError('Vui lòng nhập tên của bạn.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Vui lòng nhập địa chỉ Gmail hợp lệ.');
      return;
    }
    if (String(passwordInput || '').length < 8) {
      setError('Mật khẩu cần tối thiểu 8 ký tự.');
      return;
    }
    if (passwordInput !== confirmRegisterPassword) {
      setError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    if (!agreeTerms) {
      setError('Vui lòng đồng ý với Điều khoản sử dụng & Chính sách bảo mật.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    commitPostLoginPos();
    try {
      await applyAuthPersistence(true);
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, passwordInput);
      if (cred?.user && cleanName) {
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetEmail = async (e) => {
    e?.preventDefault?.();
    const targetEmail = String(emailInput || '').trim().toLowerCase();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setError('Vui lòng nhập địa chỉ Gmail hợp lệ để nhận link đặt lại mật khẩu.');
      return;
    }
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const continueUrl =
        typeof window !== 'undefined' && window.location?.origin
          ? `${window.location.origin}/`
          : 'https://filedilam.web.app/';
      await sendPasswordResetEmail(auth, targetEmail, {
        url: continueUrl,
        handleCodeInApp: false,
      });
      setNotice(
        `Đã gửi link đặt lại mật khẩu tới ${targetEmail}. Vui lòng mở hộp thư (hoặc thư rác) và bấm vào nút trong email.`
      );
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e) => {
    e?.preventDefault?.();
    if (!resetOobCode) {
      setError('Thiếu mã xác thực đặt lại mật khẩu.');
      return;
    }
    if (String(newPassword || '').length < 8) {
      setError('Mật khẩu mới cần tối thiểu 8 ký tự.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await confirmPasswordReset(auth, resetOobCode, newPassword);
      if (typeof window !== 'undefined' && window.history?.replaceState) {
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('mode');
          url.searchParams.delete('oobCode');
          url.searchParams.delete('apiKey');
          url.searchParams.delete('lang');
          window.history.replaceState({}, '', url.pathname + url.search);
        } catch {}
      }
      onClearResetOobCode?.();
      if (resetEmail) setEmailInput(resetEmail);
      setPasswordInput('');
      setNewPassword('');
      setConfirmNewPassword('');
      setStep('password');
      setNotice('Đã đổi mật khẩu thành công. Bạn có thể đăng nhập ngay bằng mật khẩu mới.');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    commitPostLoginPos();
    try {
      await applyAuthPersistence(true);
      const cred = await signInWithPopup(auth, googleProvider);
      const signedUser = cred?.user;
      if (signedUser) {
        try {
          const token = await signedUser.getIdToken();
          const resp = await fetch('/api/webapp/sync-profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              email: signedUser.email || '',
              displayName: signedUser.displayName || '',
              photoURL: signedUser.photoURL || '',
            }),
          });
          const data = await resp.json().catch(() => null);
          if (
            data?.conflict === true ||
            data?.error === 'GMAIL_LINKED_TO_OTHER_UID' ||
            resp.status === 409
          ) {
            await signOut(auth).catch(() => {});
            setError('Gmail này đang liên kết với một tài khoản khác. Vui lòng liên hệ hỗ trợ 0938.134.576.');
            setLoading(false);
          }
        } catch {}
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  };

  const displayOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://filedilam.web.app';
  const displayLink = cleanShopCode
    ? `${displayOrigin}/?s=${cleanShopCode}`
    : `${displayOrigin}/?shop=${cleanShopSlug}`;
  const resolvedShopName =
    isShopScopedLogin && shopMeta?.found && shopMeta?.shopName
      ? shopMeta.shopName
      : isShopScopedLogin
        ? 'Đăng nhập Cửa hàng'
        : 'File Đi Làm';
  const resolvedTagline =
    isShopScopedLogin && shopMeta?.found && shopMeta?.tagline
      ? shopMeta.tagline
      : isShopScopedLogin
        ? 'Đăng nhập bằng Gmail được cấp quyền để vào thẳng cửa hàng'
        : 'Bán hàng nhanh, kiểm kho và xem Lãi / Lỗ thực tế.';
  const resolvedLogoUrl =
    (isShopScopedLogin && shopMeta?.found && shopMeta?.logoUrl) || '/assets/logo.jpg';
  const isExpiredCode = Boolean(
    isShopScopedLogin && cleanShopCode && shopMeta && shopMeta.found === false && shopMeta.expired === true
  );

  const handleCloseToHome = (e) => {
    if (typeof onBackToHome === 'function') {
      if (e) e.preventDefault();
      onBackToHome();
    } else if (typeof window !== 'undefined') {
      if (e) e.preventDefault();
      window.location.assign('/');
    }
  };

  const defaultMintVars = !isShopScopedLogin
    ? buildThemeCssVars('mint')
    : undefined;

  return (
    <div style={defaultMintVars} className="min-h-screen bg-white flex flex-col">
      <header className="h-14 px-5 sm:px-8 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
        <a
          href="/"
          onClick={handleCloseToHome}
          className="inline-flex items-center gap-2.5 min-w-0"
        >
          <img
            src={resolvedLogoUrl}
            onError={(e) => {
              if (!e.currentTarget.src.endsWith('/assets/logo.jpg')) {
                e.currentTarget.src = '/assets/logo.jpg';
              }
            }}
            alt={resolvedShopName}
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 shrink-0"
          />
          <span className="text-sm font-bold font-heading text-slate-900 truncate">
            {shopMetaLoading && !shopMeta ? 'Đang tải...' : resolvedShopName}
          </span>
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-600" aria-label="Điều hướng chính">
          <a
            href="/"
            onClick={handleCloseToHome}
            className="hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap"
          >
            Trang chủ
          </a>
          <a
            href="/ecom"
            className="hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap"
          >
            Mẫu File Đi Làm
          </a>
          <a
            href="/custom.html"
            className="hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap"
          >
            Thiết kế riêng
          </a>
        </nav>

        <button
          type="button"
          onClick={handleCloseToHome}
          aria-label="Về trang chủ File Đi Làm"
          title="Về trang chủ File Đi Làm"
          className="w-9 h-9 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-7 py-8 sm:py-10 md:py-12">
        <div className="max-w-[1200px] w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-11 items-center">
          <div className="max-w-[420px] w-full mx-auto space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[24px] font-bold font-heading text-slate-900 tracking-tight min-w-0">
                {step === 'reset'
                  ? 'Đặt mật khẩu mới'
                  : step === 'forgot'
                  ? 'Quên mật khẩu'
                  : step === 'register'
                  ? 'Đăng ký miễn phí'
                  : isShopScopedLogin
                  ? shopMetaLoading && !shopMeta
                    ? 'Đang tải cửa hàng...'
                    : resolvedShopName
                  : 'Đăng nhập File Đi Làm'}
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                {step === 'reset'
                  ? resetEmail
                    ? `Tạo mật khẩu mới cho tài khoản ${resetEmail}`
                    : 'Nhập mật khẩu mới tối thiểu 8 ký tự cho tài khoản của bạn.'
                  : step === 'forgot'
                  ? 'Nhập Gmail tài khoản của bạn để nhận link đặt lại mật khẩu mới.'
                  : step === 'register'
                  ? 'Tặng 7 ngày trải nghiệm đầy đủ tính năng — sau đó tiếp tục dùng gói Miễn phí 0đ.'
                  : resolvedTagline}
              </p>

              {isShopScopedLogin && (
                <div className="inline-flex items-center gap-2 pt-1 text-xs font-medium text-[var(--fdl-primary-text)] max-w-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                  <Store className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                  <span className="truncate font-mono text-[11px]">{displayLink}</span>
                </div>
              )}

              {isExpiredCode && (
                <div
                  role="status"
                  className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 leading-relaxed"
                >
                  Link đăng nhập cửa hàng này đã thay đổi hoặc hết hạn. Vui lòng hỏi Chủ cửa hàng để nhận link mới.
                </div>
              )}
            </div>

            {notice && (
              <div
                role="status"
                className="border-l-2 border-emerald-600 pl-3 py-0.5 text-xs font-medium text-emerald-700 leading-relaxed" // semantic-status
              >
                {notice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600 leading-relaxed"
              >
                {error}
              </div>
            )}

            {step === 'reset' ? (
              <form onSubmit={handleConfirmPasswordReset} className="space-y-3.5">
                {resetVerifying ? (
                  <div className="text-xs text-slate-600 py-2">Đang kiểm tra link đặt lại mật khẩu...</div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="login-new-password" className="block text-xs font-medium text-slate-900">
                        Mật khẩu mới
                      </label>
                      <div className="relative">
                        <input
                          id="login-new-password"
                          type={showNewPassword ? 'text' : 'password'}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          autoComplete="new-password"
                          className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword((v) => !v)}
                          aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="text-[11px] font-light text-slate-600">
                        Tối thiểu 8 ký tự, nên kết hợp chữ và số.
                      </p>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="login-confirm-password" className="block text-xs font-medium text-slate-900">
                        Nhập lại mật khẩu
                      </label>
                      <div className="relative">
                        <input
                          id="login-confirm-password"
                          type={showConfirmNewPassword ? 'text' : 'password'}
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          autoComplete="new-password"
                          className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmNewPassword((v) => !v)}
                          aria-label={showConfirmNewPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showConfirmNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full h-11 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center whitespace-nowrap transition"
                    >
                      {loading ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    onClearResetOobCode?.();
                    setStep('email');
                  }}
                  className="w-full h-9 text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                >
                  Quay lại đăng nhập
                </button>
              </form>
            ) : step === 'forgot' ? (
              <form onSubmit={handleSendResetEmail} className="space-y-3.5">
                <div className="space-y-1">
                  <label htmlFor="login-forgot-email" className="block text-xs font-medium text-slate-900">
                    Gmail tài khoản
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="login-forgot-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      autoComplete="email"
                      className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center whitespace-nowrap transition"
                >
                  {loading ? 'Đang gửi...' : 'Gửi link đặt lại mật khẩu'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setStep(emailInput ? 'password' : 'email');
                  }}
                  className="w-full h-9 text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                >
                  Quay lại đăng nhập
                </button>
              </form>
            ) : step === 'password' ? (
              <form onSubmit={handleEmailPasswordLogin} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-900 truncate">{emailInput}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setPasswordInput('');
                      setStep('email');
                    }}
                    className="font-semibold text-[var(--fdl-primary-text)] hover:underline shrink-0"
                  >
                    Không phải bạn?
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="login-password" className="block text-xs font-medium text-slate-900">
                      Mật khẩu
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setStep('forgot');
                      }}
                      className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      autoComplete="current-password"
                      autoFocus
                      className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center whitespace-nowrap transition"
                >
                  {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
                </button>
              </form>
            ) : step === 'register' ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center gap-2.5 whitespace-nowrap shadow-xs transition"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span>{loading ? 'Đang kết nối Google...' : 'Đăng ký nhanh với Google'}</span>
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-2.5 text-[11px] font-light text-slate-500">hoặc tạo bằng Gmail</span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                <form onSubmit={handleRegisterSubmit} className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor="register-fullname" className="block text-xs font-medium text-slate-900">
                      Tên của bạn
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-fullname"
                        type="text"
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                        autoComplete="name"
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="register-email" className="block text-xs font-medium text-slate-900">
                      Gmail
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="register-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        autoComplete="email"
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label htmlFor="register-password" className="block text-xs font-medium text-slate-900">
                        Mật khẩu
                      </label>
                      <div className="relative">
                        <input
                          id="register-password"
                          type={showRegisterPassword ? 'text' : 'password'}
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          autoComplete="new-password"
                          className="w-full h-10 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegisterPassword((v) => !v)}
                          aria-label={showRegisterPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="register-confirm-password" className="block text-xs font-medium text-slate-900">
                        Nhập lại mật khẩu
                      </label>
                      <div className="relative">
                        <input
                          id="register-confirm-password"
                          type={showConfirmRegisterPassword ? 'text' : 'password'}
                          value={confirmRegisterPassword}
                          onChange={(e) => setConfirmRegisterPassword(e.target.value)}
                          autoComplete="new-password"
                          className="w-full h-10 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmRegisterPassword((v) => !v)}
                          aria-label={showConfirmRegisterPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                        >
                          {showConfirmRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] font-light text-slate-600">
                    Mật khẩu tối thiểu 8 ký tự.
                  </p>

                  <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 accent-[var(--fdl-primary)]"
                    />
                    <span className="leading-snug">
                      Tôi đồng ý với{' '}
                      <a href="/chinh-sach.html#dieu-khoan-su-dung" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--fdl-primary-text)] hover:underline">
                        Điều khoản sử dụng
                      </a>{' '}
                      &amp;{' '}
                      <a href="/chinh-sach.html#bao-mat-thong-tin" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--fdl-primary-text)] hover:underline">
                        Chính sách bảo mật
                      </a>
                      .
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-11 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center whitespace-nowrap transition"
                  >
                    {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản miễn phí'}
                  </button>
                </form>

                <div className="text-center text-xs text-slate-700 pt-1">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setPasswordInput('');
                      setConfirmRegisterPassword('');
                      setStep('email');
                    }}
                    className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                  >
                    Đăng nhập
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <form onSubmit={handleEmailContinue} className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor="login-email" className="block text-xs font-medium text-slate-900">
                      Gmail
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        autoComplete="email"
                        className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center whitespace-nowrap transition"
                  >
                    Tiếp tục
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-2.5 text-[11px] font-light text-slate-500">hoặc</span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  className="w-full h-11 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-[13px] inline-flex items-center justify-center gap-2.5 whitespace-nowrap shadow-xs transition"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z" />
                    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                  </svg>
                  <span>{loading ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}</span>
                </button>

                {typeof onEnterGuestTrial === 'function' && (
                  <button
                    type="button"
                    onClick={() => onEnterGuestTrial()}
                    disabled={loading}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 inline-flex items-center justify-center whitespace-nowrap transition"
                  >
                    <span>Dùng thử miễn phí</span>
                  </button>
                )}

                {!isShopScopedLogin && (
                  <div className="text-center text-xs text-slate-700 pt-1">
                    Chưa có tài khoản?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setPasswordInput('');
                        setConfirmRegisterPassword('');
                        setStep('register');
                      }}
                      className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      Đăng ký miễn phí
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 flex-nowrap text-xs text-slate-900">
                <span className="font-medium whitespace-nowrap">Cần hỗ trợ?</span>
                <a
                  href="https://zalo.me/0938134576"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap shrink-0"
                >
                  Nhắn Zalo 0938.134.576
                </a>
              </div>
            </div>
          </div>

          <div className="hidden lg:block relative w-full h-[min(560px,calc(100dvh-116px))] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
            <img
              src="/assets/hero-slide-ecom.jpg"
              alt="Bán hàng 0 giây, kiểm soát Lãi / Lỗ cùng File Đi Làm"
              className="w-full h-full object-cover object-[72%_20%] block"
            />
            <div
              className="absolute inset-0 flex flex-col justify-end items-center text-center px-8 py-10 text-white"
              style={{
                background:
                  'linear-gradient(180deg, rgba(15, 23, 42, 0.12) 0%, rgba(15, 23, 42, 0.42) 45%, rgba(2, 44, 34, 0.88) 100%)',
              }}
            >
              <div className="text-[28px] font-bold font-heading leading-tight tracking-tight mb-2.5">
                Bán hàng 0 giây
                <br />
                Kiểm soát Lãi / Lỗ
              </div>
              <p className="text-sm text-slate-100/90 leading-relaxed max-w-[390px]">
                Đồng bộ dữ liệu thời gian thực giữa quầy thu ngân, kho nguyên liệu và sổ thu chi trên mọi thiết bị.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
