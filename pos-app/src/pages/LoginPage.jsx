import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Store, X } from 'lucide-react';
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
  if (code === 'auth/network-request-failed') {
    return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
  }
  return translateAppError(err, 'Không thể đăng nhập. Vui lòng thử lại.');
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
                {isShopScopedLogin
                  ? shopMetaLoading && !shopMeta
                    ? 'Đang tải cửa hàng...'
                    : resolvedShopName
                  : 'Đăng nhập bằng Google'}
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

            {error && (
              <div
                role="alert"
                className="border-l-2 border-red-600 pl-3 py-0.5 text-xs font-medium text-red-600 leading-relaxed"
              >
                {error}
              </div>
            )}

            <div className="space-y-2.5">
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
            </div>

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
