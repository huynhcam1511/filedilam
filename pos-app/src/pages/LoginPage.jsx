import React, { useState } from 'react';
import { signInWithEmailAndPassword, signInWithPopup } from 'firebase/auth';
import {
  Eye,
  EyeOff,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  ShoppingCart,
  Store,
  Zap,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import PricingSection from '../components/PricingSection';

function mapFirebaseAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email hoặc mật khẩu chưa chính xác. Vui lòng kiểm tra lại.';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ email không đúng định dạng.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.';
  }
  if (code === 'auth/user-disabled') {
    return 'Tài khoản này đang tạm khóa. Liên hệ hỗ trợ 0938.134.576.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
  }
  return err?.message || 'Không thể đăng nhập. Vui lòng thử lại.';
}

export default function LoginPage({
  shopSlug = '',
  onEnterGuestTrial,
  onSelectPostLoginTab,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const cleanShopSlug = String(shopSlug || '').trim();

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  };

  const handleEmailPasswordLogin = async (targetTab, e) => {
    if (e) e.preventDefault();
    const cleanEmail = String(email || '').trim();
    const cleanPass = String(password || '');

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!cleanPass || cleanPass.length < 6) {
      setError('Vui lòng nhập mật khẩu (tối thiểu 6 ký tự).');
      return;
    }

    setLoading(true);
    setError('');
    onSelectPostLoginTab?.(targetTab);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
      setLoading(false);
    }
  };

  if (cleanShopSlug) {
    return (
      <div className="min-h-screen bg-slate-50/70 flex items-center justify-center py-10 px-4">
        <div className="max-w-md w-full mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          {/* Store Login Header */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <img
                src="/assets/logo.jpg"
                alt="File Đi Làm"
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 shadow-xs shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-lg font-bold font-heading text-slate-900 tracking-tight truncate">
                  Đăng nhập Cửa hàng
                </h1>
                <p className="text-xs text-slate-500">
                  Vào thẳng quầy bán hàng hoặc màn hình quản lý
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 max-w-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0" />
              <Store className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span className="truncate font-mono text-[11px]">
                filedilam.web.app/?shop={cleanShopSlug}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed">
              {error}
            </div>
          )}

          {/* Email & Password Form */}
          <form
            onSubmit={(e) => handleEmailPasswordLogin('dashboard', e)}
            className="space-y-3.5"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="shop-login-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Email đăng nhập
              </label>
              <input
                id="shop-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="chu-shop@gmail.com"
                disabled={loading}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#059669] disabled:bg-slate-50"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="shop-login-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <input
                  id="shop-login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu (tối thiểu 6 ký tự)"
                  disabled={loading}
                  className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#059669] disabled:bg-slate-50"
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
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="submit"
                disabled={loading}
                className="h-10 rounded-lg bg-[#059669] hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
                <span>{loading ? 'Đang vào...' : 'Quản lý'}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => handleEmailPasswordLogin('pos')}
                className="h-10 rounded-lg border border-[#059669] bg-emerald-50/50 hover:bg-emerald-50 disabled:opacity-60 text-[#059669] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
              >
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                <span>Bán hàng</span>
              </button>
            </div>
          </form>

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 px-2.5 text-[11px] font-medium text-slate-400">
              Hoặc
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {/* Secondary Row */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
            >
              <Zap className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span>Đăng nhập Google</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onEnterGuestTrial?.()}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition"
            >
              <Store className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Xem thử</span>
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <a
              href="/"
              className="hover:text-slate-900 font-medium transition"
            >
              Về trang chủ File Đi Làm
            </a>
            <span>Hỗ trợ: 0938.134.576</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg border border-slate-200 p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-5">
            <img
              src="/assets/logo.jpg"
              alt="File Đi Làm"
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 shadow-sm"
            />
            <div>
              <h1 className="text-xl font-extrabold font-heading text-slate-900">
                File Đi Làm
              </h1>
              <p className="text-xs text-slate-500">
                Quản lý bán hàng, kho &amp; dòng tiền gọn nhẹ
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 mb-6 leading-relaxed">
            Mở trên điện thoại hoặc máy tính là bấm bán được ngay — không cần cài đặt, không cần sao chép Google Sheets phức tạp.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition"
            >
              <Zap className="w-4 h-4" />
              {loading ? 'Đang kết nối Google...' : 'Đăng nhập nhanh bằng Google (1 chạm)'}
            </button>

            {typeof onEnterGuestTrial === 'function' && (
              <button
                type="button"
                onClick={() => onEnterGuestTrial()}
                disabled={loading}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition"
              >
                Xem thử không cần đăng nhập
              </button>
            )}
          </div>

          <div className="mt-6 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Cam kết Bảo mật 3 KHÔNG</span>
            </div>
            <ul className="text-xs text-slate-600 space-y-1.5 pl-1">
              <li className="flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>
                  <strong>Không xem trộm dữ liệu shop:</strong> Dữ liệu hàng hóa &amp; doanh thu tách biệt tuyệt đối, hỗ trợ Mã hóa Riêng tư (Zero-Knowledge).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>
                  <strong>Không giữ chân bằng dữ liệu:</strong> Xuất toàn bộ ra Excel hoặc xóa sạch dữ liệu shop chỉ với 1 nút bấm.
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bảng phí công khai ngay trên trang chủ */}
        <section className="space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold font-heading text-slate-900">
              Bảng giá minh bạch — Đầy đủ tính năng ngay từ gói 0đ
            </h2>
            <p className="text-xs text-slate-500">
              Rẻ hơn 3–6 lần phần mềm truyền thống • Dùng thử miễn phí, chỉ nâng cấp khi cửa hàng đông đơn hoặc thêm nhân viên.
            </p>
          </div>
          <PricingSection onSelectFree={handleGoogleLogin} compact />
        </section>
      </div>
    </div>
  );
}
