import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ShieldCheck, Lock, FileSpreadsheet, Zap } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import PricingSection from '../components/PricingSection';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err?.message || 'Không thể đăng nhập Google. Vui lòng thử lại.');
      setLoading(false);
    }
  };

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
              <h1 className="text-xl font-extrabold text-slate-900">File Đi Làm</h1>
              <p className="text-xs text-slate-500">Quản lý bán hàng, kho &amp; dòng tiền gọn nhẹ</p>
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

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition"
          >
            <Zap className="w-4 h-4" />
            {loading ? 'Đang kết nối Google...' : 'Đăng nhập nhanh bằng Google (1 chạm)'}
          </button>

          <div className="mt-6 p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Cam kết Bảo mật 3 KHÔNG</span>
            </div>
            <ul className="text-xs text-slate-600 space-y-1.5 pl-1">
              <li className="flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span><strong>Không xem trộm dữ liệu shop:</strong> Dữ liệu hàng hóa &amp; doanh thu tách biệt tuyệt đối, hỗ trợ Mã hóa Riêng tư (Zero-Knowledge).</span>
              </li>
              <li className="flex items-start gap-2">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span><strong>Không giữ chân bằng dữ liệu:</strong> Xuất toàn bộ ra Excel hoặc xóa sạch dữ liệu shop chỉ với 1 nút bấm.</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bảng phí công khai ngay trên trang chủ */}
        <section className="space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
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
