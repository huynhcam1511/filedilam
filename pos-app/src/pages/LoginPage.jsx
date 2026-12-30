import React, { useEffect, useState } from 'react';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Store,
  X,
  Zap,
} from 'lucide-react';
import { applyAuthPersistence, auth, googleProvider } from '../firebase';
import { resolveShopCodeOrSlug } from '../services/posStore';
import { translateAppError } from '../services/errorMessages';

function mapFirebaseAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-login-credentials'
  ) {
    return 'Số điện thoại, Gmail hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ Gmail không đúng định dạng.';
  }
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
  if (code === 'auth/network-request-failed') {
    return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
  }
  return translateAppError(err, 'Không thể đăng nhập. Vui lòng thử lại.');
}

function normalizeLoginIdentifier(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return { kind: 'empty', value: '', primaryAuthEmail: '' };

  if (raw.includes('@')) {
    const email = raw.toLowerCase();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    return {
      kind: valid ? 'email' : 'invalid_email',
      value: email,
      primaryAuthEmail: valid ? email : '',
    };
  }

  const compact = raw.replace(/[\s.\-()]/g, '');
  const hadPlus84 = compact.startsWith('+84');
  let digits = compact.replace(/\D/g, '');
  if (digits.startsWith('0084')) {
    digits = digits.slice(4);
  } else if (hadPlus84 && digits.startsWith('84')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('84') && digits.length >= 11) {
    digits = digits.slice(2);
  }
  digits = digits.replace(/^00+/, '0');
  if (digits && !digits.startsWith('0') && digits.length === 9) {
    digits = `0${digits}`;
  }
  const validPhone = /^0\d{8,10}$/.test(digits);
  return {
    kind: validPhone ? 'phone' : 'invalid_phone',
    value: digits,
    primaryAuthEmail: validPhone ? `${digits}@phone.filedilam.vn` : '',
  };
}

async function resolveAuthEmailAlias(identifier) {
  try {
    const resp = await fetch('/api/webapp/resolve-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier }),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data?.ok && data?.authEmail) {
      return String(data.authEmail);
    }
    return '';
  } catch {
    return '';
  }
}

export default function LoginPage({
  shopCode = '',
  shopSlug = '',
  onEnterGuestTrial,
  onSelectPostLoginTab,
  onBackToHome,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      const stored = localStorage.getItem('fdl_remember_login');
      if (stored === '0') return false;
      if (stored === '1') return true;
      return true;
    } catch {
      return true;
    }
  });
  const [identifier, setIdentifier] = useState(() => {
    try {
      if (localStorage.getItem('fdl_remember_login') === '0') return '';
      return localStorage.getItem('fdl_saved_login_id') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [viewMode, setViewMode] = useState('login'); // 'login' | 'forgot'
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotResult, setForgotResult] = useState(null); // { method, maskedEmail }

  const [supportPhone, setSupportPhone] = useState('');
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState(null); // { type: 'success' | 'error', text: string }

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

  const openForgotView = () => {
    setError('');
    setForgotError('');
    setForgotResult(null);
    if (!forgotIdentifier && identifier.trim()) {
      setForgotIdentifier(identifier.trim());
    }
    setViewMode('forgot');
  };

  const backToLoginView = () => {
    setForgotError('');
    setForgotResult(null);
    setViewMode('login');
  };

  const handleToggleRememberMe = (checked) => {
    const next = Boolean(checked);
    setRememberMe(next);
    try {
      localStorage.setItem('fdl_remember_login', next ? '1' : '0');
      if (!next) {
        localStorage.removeItem('fdl_saved_login_id');
      }
    } catch {}
  };

  const commitPostLoginPos = () => {
    try {
      sessionStorage.setItem('fdl_post_login_portal', 'pos');
    } catch {}
    onSelectPostLoginTab?.('pos');
    return 'pos';
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      localStorage.setItem('fdl_remember_login', rememberMe ? '1' : '0');
    } catch {}
    commitPostLoginPos();
    try {
      await applyAuthPersistence(rememberMe);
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
            setError('Gmail này đã có tài khoản riêng — hãy đăng nhập Google để vào đúng shop.');
            setLoading(false);
          }
        } catch {}
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  };

  const handleHybridLogin = async (e) => {
    if (e) e.preventDefault();
    const parsed = normalizeLoginIdentifier(identifier);
    const cleanPass = String(password || '');

    if (
      parsed.kind === 'empty' ||
      parsed.kind === 'invalid_phone' ||
      parsed.kind === 'invalid_email'
    ) {
      setError('Vui lòng nhập Số điện thoại (bắt đầu bằng 0 hoặc +84) hoặc Gmail hợp lệ.');
      return;
    }
    if (!cleanPass || cleanPass.length < 6) {
      setError('Vui lòng nhập mật khẩu (tối thiểu 6 ký tự).');
      return;
    }

    setLoading(true);
    setError('');
    commitPostLoginPos();

    try {
      localStorage.setItem('fdl_remember_login', rememberMe ? '1' : '0');
      if (rememberMe) {
        localStorage.setItem('fdl_saved_login_id', String(identifier || '').trim());
      } else {
        localStorage.removeItem('fdl_saved_login_id');
      }
    } catch {}

    try {
      await applyAuthPersistence(rememberMe);
      await signInWithEmailAndPassword(auth, parsed.primaryAuthEmail, cleanPass);
    } catch (err) {
      const code = String(err?.code || '').toLowerCase();
      if (
        code === 'auth/user-not-found' ||
        code === 'auth/invalid-credential' ||
        code === 'auth/invalid-login-credentials'
      ) {
        const resolvedEmail = await resolveAuthEmailAlias(parsed.value);
        if (
          resolvedEmail &&
          resolvedEmail.toLowerCase() !== parsed.primaryAuthEmail.toLowerCase()
        ) {
          try {
            await signInWithEmailAndPassword(auth, resolvedEmail, cleanPass);
            return;
          } catch (retryErr) {
            setError(mapFirebaseAuthError(retryErr));
            setLoading(false);
            return;
          }
        }
      }
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    if (e) e.preventDefault();
    setForgotError('');
    setForgotResult(null);
    const parsed = normalizeLoginIdentifier(forgotIdentifier);
    if (
      parsed.kind === 'empty' ||
      parsed.kind === 'invalid_phone' ||
      parsed.kind === 'invalid_email'
    ) {
      setForgotError('Vui lòng nhập Số điện thoại hoặc Gmail hợp lệ.');
      return;
    }

    setForgotLoading(true);
    try {
      const resp = await fetch('/api/webapp/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: parsed.value }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.ok === false) {
        const errCode = String(data?.error || '').toUpperCase();
        if (errCode === 'ACCOUNT_NOT_FOUND' || errCode === 'USER_NOT_FOUND') {
          setForgotError('Không tìm thấy tài khoản tương ứng với Số điện thoại hoặc Gmail này.');
        } else if (errCode === 'INVALID_IDENTIFIER') {
          setForgotError('Số điện thoại hoặc Gmail chưa đúng định dạng.');
        } else {
          setForgotError(
            translateAppError(
              { code: data?.error, message: data?.message, status: resp.status },
              'Không thể xử lý yêu cầu đặt lại mật khẩu. Vui lòng thử lại.'
            )
          );
        }
        return;
      }
      if (data.method === 'email_sent' || data.method === 'zalo_owner_reset') {
        setForgotResult({
          method: data.method,
          maskedEmail: data.maskedEmail || '',
        });
      } else {
        setForgotError('Không xác định được phương thức khôi phục mật khẩu. Vui lòng liên hệ 0938.134.576.');
      }
    } catch {
      setForgotError('Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleSupportSubmit = async () => {
    setSupportFeedback(null);
    const parsed = normalizeLoginIdentifier(supportPhone);
    if (parsed.kind !== 'phone') {
      setSupportFeedback({
        type: 'error',
        text: 'Vui lòng nhập số điện thoại Việt Nam hợp lệ (bắt đầu bằng 0 hoặc +84).',
      });
      return;
    }

    setSupportLoading(true);
    try {
      const resp = await fetch('/api/webapp/support-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: parsed.value, source: 'login_page' }),
      });
      const contentType = resp.headers?.get?.('content-type') || '';
      if (!contentType.includes('application/json')) {
        await resp.text().catch(() => '');
        setSupportFeedback({
          type: 'error',
          text: 'Hệ thống gửi yêu cầu tự động chưa sẵn sàng trên môi trường này. Vui lòng nhắn Zalo 0938.134.576 để được hỗ trợ ngay.',
        });
        return;
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.ok === false) {
        setSupportFeedback({
          type: 'error',
          text: translateAppError(
            { code: data?.error, message: data?.message, status: resp.status },
            'Không thể gửi yêu cầu lúc này. Vui lòng nhắn Zalo 0938.134.576.'
          ),
        });
        return;
      }
      setSupportPhone('');
      setSupportFeedback({
        type: 'success',
        text: `Đã nhận SĐT ${parsed.value}. CSKH File Đi Làm sẽ gọi lại hỗ trợ bạn sớm nhất!`,
      });
    } catch {
      setSupportFeedback({
        type: 'error',
        text: 'Lỗi kết nối mạng. Vui lòng nhắn trực tiếp Zalo 0938.134.576 để được hỗ trợ ngay.',
      });
    } finally {
      setSupportLoading(false);
    }
  };

  const renderSupportCallbackBlock = (idPrefix) => (
    <div className="pt-3 border-t border-slate-100 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-900">
        <span className="font-medium">
          Bạn gặp khó khăn? Để lại SĐT để được hỗ trợ hoặc nhắn Zalo
        </span>
        <a
          href="https://zalo.me/0938134576"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap shrink-0"
        >
          Zalo 0938.134.576
        </a>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={`${idPrefix}-support-phone`}
          type="tel"
          autoComplete="tel"
          value={supportPhone}
          onChange={(e) => setSupportPhone(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleSupportSubmit();
            }
          }}
          placeholder="Nhập SĐT để CSKH gọi lại"
          disabled={supportLoading}
          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50"
        />
        <button
          type="button"
          onClick={handleSupportSubmit}
          disabled={supportLoading}
          className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-60 text-[var(--fdl-primary-text)] text-xs font-semibold whitespace-nowrap shrink-0 transition"
        >
          {supportLoading ? 'Đang gửi...' : 'Gửi yêu cầu'}
        </button>
      </div>
      {supportFeedback?.text && (
        <div
          role="status"
          className={
            supportFeedback.type === 'error'
              ? 'border-l-2 border-red-600 pl-2.5 py-0.5 text-xs font-medium text-red-600 leading-relaxed'
              : 'border-l-2 border-[var(--fdl-primary)] pl-2.5 py-0.5 text-xs font-medium text-slate-900 leading-relaxed'
          }
        >
          {supportFeedback.text}
        </div>
      )}
    </div>
  );

  const renderForgotInlineView = () => (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-base font-bold font-heading text-slate-900">
          Quên mật khẩu
        </h2>
        <p className="text-xs font-light text-slate-900 leading-relaxed">
          Nhập số điện thoại hoặc Gmail đã liên kết để nhận hướng dẫn đặt lại mật khẩu.
        </p>
      </div>

      {forgotError && (
        <div
          role="alert"
          className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600 leading-relaxed"
        >
          {forgotError}
        </div>
      )}

      {forgotResult?.method === 'email_sent' && (
        <div
          role="status"
          className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-medium text-slate-900 leading-relaxed"
        >
          Đã gửi liên kết đặt lại mật khẩu về Gmail (<strong>{forgotResult.maskedEmail}</strong>). Vui lòng kiểm tra hộp thư (kể cả Spam).
        </div>
      )}

      {forgotResult?.method === 'zalo_owner_reset' && (
        <div
          role="status"
          className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-light text-slate-900 leading-relaxed space-y-1.5"
        >
          <div className="font-semibold text-slate-900">
            Tài khoản này chưa liên kết Gmail để đặt lại qua email:
          </div>
          <div>
            &bull; <strong>Chủ cửa hàng:</strong> Nhắn{' '}
            <a
              href="https://zalo.me/0938134576"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
            >
              Zalo 0938.134.576
            </a>{' '}
            hoặc gọi Hotline <strong>0938.134.576</strong> để Admin hỗ trợ cấp lại mật khẩu nhanh.
          </div>
          <div>
            &bull; <strong>Nhân viên:</strong> Liên hệ <strong>Chủ cửa hàng</strong> đặt lại mật khẩu trực tiếp trong mục <strong>Nhân sự</strong>.
          </div>
        </div>
      )}

      <form onSubmit={handleForgotSubmit} className="space-y-3.5" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="fdl-forgot-identifier"
            className="block text-xs font-medium text-slate-900"
          >
            Số điện thoại hoặc Gmail
          </label>
          <input
            id="fdl-forgot-identifier"
            type="text"
            autoComplete="username"
            value={forgotIdentifier}
            onChange={(e) => setForgotIdentifier(e.target.value)}
            placeholder="0938 134 576 hoặc ten@gmail.com"
            disabled={forgotLoading}
            className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50"
          />
        </div>

        <button
          type="submit"
          disabled={forgotLoading}
          className="w-full h-10 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center transition"
        >
          {forgotLoading ? 'Đang kiểm tra...' : 'Gửi yêu cầu đặt lại mật khẩu'}
        </button>

        <button
          type="button"
          onClick={backToLoginView}
          className="w-full h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Quay lại đăng nhập</span>
        </button>
      </form>
    </div>
  );

  const renderHybridCredentialsFields = (idPrefix) => (
    <>
      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-identifier`}
          className="block text-xs font-medium text-slate-900"
        >
          Số điện thoại hoặc Gmail
        </label>
        <input
          id={`${idPrefix}-identifier`}
          type="text"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="0938 134 576 hoặc ten@gmail.com"
          disabled={loading}
          className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={`${idPrefix}-password`}
            className="block text-xs font-medium text-slate-900"
          >
            Mật khẩu
          </label>
          <button
            type="button"
            onClick={openForgotView}
            className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
          >
            Quên mật khẩu?
          </button>
        </div>
        <div className="relative">
          <input
            id={`${idPrefix}-password`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Nhập mật khẩu"
            disabled={loading}
            className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-base md:text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] disabled:bg-slate-50 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="w-8 h-8 rounded-md text-slate-400 hover:text-slate-700 inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>
        </div>
        <label className="inline-flex items-center gap-2 pt-0.5 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => handleToggleRememberMe(e.target.checked)}
            disabled={loading}
            className="w-3.5 h-3.5 rounded accent-[var(--fdl-primary)]"
          />
          <span>Ghi nhớ đăng nhập trên thiết bị này</span>
        </label>
      </div>
    </>
  );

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
        ? 'Vào thẳng quầy bán hàng hoặc màn hình quản lý'
        : 'Truy cập gian hàng để bán hàng, kiểm kho và theo dõi báo cáo Lãi / Lỗ thực tế.';
  const resolvedLogoUrl =
    (isShopScopedLogin && shopMeta?.found && shopMeta?.logoUrl) || '/assets/logo.jpg';
  const isExpiredCode = Boolean(
    isShopScopedLogin && cleanShopCode && shopMeta && shopMeta.found === false && shopMeta.expired === true
  );
  const idPrefix = isShopScopedLogin ? 'shop-login' : 'main-login';

  const handleCloseToHome = (e) => {
    if (typeof onBackToHome === 'function') {
      if (e) e.preventDefault();
      onBackToHome();
    } else if (typeof window !== 'undefined') {
      if (e) e.preventDefault();
      window.location.assign('/');
    }
  };

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Top Bar matching Wizard 2-column layout */}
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

      {/* Main 2-Column Editorial Body */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-8 py-6 sm:py-10">
        <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-center">
          {/* Left Column: Clean Form */}
          <div className="max-w-[440px] w-full mx-auto space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[26px] font-bold font-heading text-slate-900 tracking-tight">
                {isShopScopedLogin
                  ? shopMetaLoading && !shopMeta
                    ? 'Đang tải cửa hàng...'
                    : resolvedShopName
                  : 'Đăng nhập tài khoản'}
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                {resolvedTagline}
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

            {viewMode === 'forgot' ? (
              renderForgotInlineView()
            ) : (
              <>
                {error && (
                  <div
                    role="alert"
                    className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600 leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                <form
                  onSubmit={handleHybridLogin}
                  className="space-y-3.5"
                  noValidate
                >
                  {renderHybridCredentialsFields(idPrefix)}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-10 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center transition"
                  >
                    {loading ? 'Đang đăng nhập...' : 'Đăng nhập vào Quầy Thu tiền (POS)'}
                  </button>
                </form>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="shrink-0 px-2.5 text-[11px] font-light text-slate-900">
                    Hoặc
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <div className={typeof onEnterGuestTrial === 'function' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'space-y-2.5'}>
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={loading}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-semibold text-xs inline-flex items-center justify-center gap-2 transition"
                  >
                    <Zap className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                    <span>{loading ? 'Đang kết nối...' : 'Đăng nhập Google'}</span>
                  </button>

                  {typeof onEnterGuestTrial === 'function' && (
                    <button
                      type="button"
                      onClick={() => onEnterGuestTrial()}
                      disabled={loading}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <Store className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Dùng thử miễn phí</span>
                    </button>
                  )}
                </div>

                {renderSupportCallbackBlock(idPrefix)}
              </>
            )}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] font-light text-slate-900">
              <a
                href="/"
                onClick={handleCloseToHome}
                className="inline-flex items-center gap-1 hover:underline font-medium transition"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Về trang chủ File Đi Làm</span>
              </a>
              <span>Hỗ trợ: 0938.134.576</span>
            </div>
          </div>

          {/* Right Column: Visual Showcase (Desktop) */}
          <div className="hidden lg:block relative h-[min(560px,calc(100dvh-120px))] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200">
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
