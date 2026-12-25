import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, ChevronUp, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getIndustryPreset } from '../services/industryPresets';

const BANK_CODE = 'TPB';
const BANK_NAME = 'TPBank';
const BANK_ACC = '59215112002';
const BANK_OWNER = 'HUYNH KIEN CAM';

const PLAN_PRICES = {
  go: { monthly: 19000, yearly: 190000 },
  plus: { monthly: 39000, yearly: 390000 },
  pro: { monthly: 49000, yearly: 490000 },
};

function formatVnd(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`;
}

export default function PricingSection({
  currentTier = '',
  industryId = '',
  user = null,
  coreVersion = 'v1.2.0',
  industryVersion = 'v1.2.0',
  onSelectFree,
  onRequireLogin,
  onUpgradeSuccess,
}) {
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [showCompare, setShowCompare] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  const isYear = billingCycle === 'yearly';
  const normCur = String(currentTier || '').toLowerCase();
  const industryLabel = getIndustryPreset(industryId || 'retail_fnb')?.name || 'Đa ngành';

  // Lắng nghe trạng thái thanh toán real-time khi đã tạo mã VietQR
  useEffect(() => {
    if (!activeOrder?.order_id) return undefined;
    const unsub = onSnapshot(doc(db, 'orders', activeOrder.order_id), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() || {};
      if (String(d.status || '').toUpperCase() === 'PAID') {
        setPaidSuccess(true);
        if (typeof onUpgradeSuccess === 'function') {
          onUpgradeSuccess(d);
        }
      }
    });
    return () => unsub();
  }, [activeOrder?.order_id, onUpgradeSuccess]);

  const tiers = [
    {
      id: 'free',
      tierKey: 'free',
      name: 'Free',
      badge: '',
      price: '0đ',
      unit: '/ mãi mãi',
      subPrice: '',
      desc: 'Trải nghiệm đủ 8 phân hệ lõi cho 1 chủ tiệm làm quen.',
      bullets: [
        'Mở Full 8 Core vận hành',
        '100 sản phẩm • 300 đơn/tháng (80/tuần)',
        '1 Chủ tiệm • 1 Chi nhánh • 1 thiết bị',
        '15 lượt/tháng tiện ích mở rộng',
      ],
      cta: 'Tiếp tục dùng 0đ',
      highlight: false,
    },
    {
      id: isYear ? 'go_yearly' : 'go',
      tierKey: 'go',
      name: 'Go',
      badge: '',
      price: isYear ? '190k' : '19k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Tiết kiệm 38.000đ / năm' : '',
      desc: 'Gọn nhẹ cho 1 chủ tiệm bán nhỏ, lên đơn & thu chi mỗi ngày.',
      bullets: [
        'Full 8 Core vận hành',
        '300 sản phẩm • 1.500 đơn/tháng (400/tuần)',
        '1 Chủ + 2 Nhân viên Gmail • 3 thiết bị',
        '10 lượt/tháng tiện ích mở rộng',
      ],
      cta: isYear ? 'Chọn Go 190k/năm' : 'Chọn gói Go',
      highlight: false,
    },
    {
      id: isYear ? 'plus_yearly' : 'plus',
      tierKey: 'plus',
      name: 'Plus',
      badge: '',
      price: isYear ? '390k' : '39k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Tiết kiệm 78.000đ / năm' : '',
      desc: 'Phù hợp 1 cửa hàng chạy đều, nhiều mã hàng & đối soát COD.',
      bullets: [
        'Full 8 Core: BOM, đối soát COD, Excel',
        '1.000 sản phẩm • 2.500 đơn/tháng (700/tuần)',
        '1 Quản lý + 4 Nhân viên Gmail • 6 thiết bị',
        '20 lượt/tháng tiện ích mở rộng',
      ],
      cta: isYear ? 'Chọn Plus 390k/năm' : 'Chọn gói Plus',
      highlight: false,
    },
    {
      id: isYear ? 'pro_yearly' : 'pro',
      tierKey: 'pro',
      name: 'Pro',
      badge: isYear ? 'Tiết kiệm 98k' : 'Phổ biến nhất',
      price: isYear ? '490k' : '49k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Chỉ ~40.800đ / tháng' : 'Tối ưu nhất khi có nhân viên',
      desc: 'Chỉ thêm 10k mở toàn bộ phân quyền nhân viên & đa chi nhánh.',
      bullets: [
        'Không giới hạn sản phẩm & đơn hàng*',
        'Tới 5 Chi nhánh • 5 Quản lý & 15 Nhân viên Gmail',
        'Không giới hạn thiết bị • Khóa GPS & Nhật ký',
        'Không giới hạn tiện ích mở rộng',
      ],
      cta: isYear ? 'Nâng cấp Pro 490k/năm' : 'Nâng cấp Pro 49k',
      highlight: true,
    },
  ];

  const compareRows = [
    { label: 'Full 8 phân hệ lõi', vals: ['Đầy đủ', 'Đầy đủ', 'Đầy đủ', 'Đầy đủ'] },
    { label: 'Số lượng sản phẩm', vals: ['100 SP', '300 SP', '1.000 SP', 'Không giới hạn*'] },
    { label: 'Đơn hàng / tháng', vals: ['300 đơn', '1.500 đơn', '2.500 đơn', 'Không giới hạn*'] },
    { label: 'Số chi nhánh', vals: ['1 Chi nhánh', '1 Chi nhánh', '1 Chi nhánh', 'Tới 5 Chi nhánh'] },
    { label: 'Tài khoản Gmail nhân sự', vals: ['1 Chủ tiệm', '+2 Nhân viên', '+1 QL & 4 NV', '+5 QL & 15 NV'] },
    { label: 'Thiết bị đồng thời & Bảo mật', vals: ['1 thiết bị', '3 thiết bị', '6 thiết bị', 'Không giới hạn • GPS'] },
  ];

  const handleSelectTier = (tierObj) => {
    if (tierObj.tierKey === 'free') {
      if (typeof onSelectFree === 'function') onSelectFree();
      return;
    }
    const rawAmount = PLAN_PRICES[tierObj.tierKey]?.[isYear ? 'yearly' : 'monthly'] || 19000;
    setSelectedPlan({
      sku: `webapp_plan_${tierObj.id}`,
      tierKey: tierObj.tierKey,
      name: `Gói ${tierObj.name} — ${isYear ? '1 Năm (Tiết kiệm 2 tháng)' : '1 Tháng'}`,
      shortName: tierObj.name,
      cycle: isYear ? 'yearly' : 'monthly',
      amount: rawAmount,
      bullets: tierObj.bullets,
      highlight: tierObj.highlight,
    });
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const handleCreateInAppOrder = async () => {
    if (!selectedPlan || !user) return;
    setCreatingOrder(true);
    setOrderError('');
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const cleanPhone = String(phoneInput || '').replace(/\D/g, '');
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          product_id: selectedPlan.sku,
          product_name: selectedPlan.name,
          product_type: 'web_app',
          amount: selectedPlan.amount,
          customer_email: user.email || '',
          customer_name: user.displayName || '',
          customer_phone: cleanPhone,
          webapp_industry: industryId || 'retail_fnb',
          webapp_version: industryVersion || 'v1.2.0',
          webapp_core_version: coreVersion || 'v1.2.0',
          order_source: 'in_app_modal',
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.order_id) {
        throw new Error(json.error || 'Không thể khởi tạo đơn thanh toán. Vui lòng thử lại.');
      }
      setActiveOrder(json);
    } catch (err) {
      setOrderError(err?.message || 'Lỗi kết nối máy chủ thanh toán.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleCopy = (label, text) => {
    try {
      navigator.clipboard.writeText(String(text || ''));
      setCopiedField(label);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {}
  };

  // BƯỚC 2: THANH TOÁN VIETQR NGAY TRONG MODAL WEB APP
  if (selectedPlan) {
    const qrUrl = activeOrder
      ? `https://img.vietqr.io/image/${BANK_CODE}-${BANK_ACC}-compact2.png?amount=${activeOrder.amount}&addInfo=${encodeURIComponent(
          activeOrder.transfer_note || activeOrder.order_id
        )}&accountName=${encodeURIComponent(BANK_OWNER)}`
      : '';

    return (
      <div className="w-full space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedPlan(null);
              setActiveOrder(null);
              setPaidSuccess(false);
              setOrderError('');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại chọn gói</span>
          </button>
          <span className="text-xs text-slate-500">
            Ngành kích hoạt: <strong className="text-slate-900">{industryLabel}</strong>
          </span>
        </div>

        {paidSuccess ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Kích hoạt thành công {selectedPlan.name}!</h3>
              <p className="text-xs text-slate-600 mt-1.5 max-w-md mx-auto leading-relaxed">
                Hệ thống đã nâng cấp hạn mức cho Gmail <strong className="text-slate-900">{user?.email}</strong> và gửi email xác nhận kèm hướng dẫn chi tiết.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedPlan(null);
                setActiveOrder(null);
                if (typeof onSelectFree === 'function') onSelectFree();
              }}
              className="h-10 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Bắt đầu làm việc ngay
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Cột trái: Modern Plan Summary Card */}
            <div
              className={`md:col-span-5 rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                selectedPlan.highlight
                  ? 'bg-slate-950 text-white border border-slate-800'
                  : 'bg-white text-slate-900 border border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">{selectedPlan.shortName}</span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-500">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {selectedPlan.cycle === 'yearly' ? 'Chu kỳ 1 năm' : 'Chu kỳ 1 tháng'}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums">
                    {formatVnd(selectedPlan.amount)}
                  </span>
                  <span className={`text-xs ${selectedPlan.highlight ? 'text-slate-400' : 'text-slate-500'}`}>
                    {selectedPlan.cycle === 'yearly' ? '/ năm' : '/ tháng'}
                  </span>
                </div>
                <div
                  className={`mt-4 pt-4 border-t space-y-2.5 text-xs ${
                    selectedPlan.highlight ? 'border-slate-800 text-slate-200' : 'border-slate-100 text-slate-700'
                  }`}
                >
                  {selectedPlan.bullets.map((b) => (
                    <div key={b} className="flex items-start gap-2">
                      <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${selectedPlan.highlight ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div
                className={`pt-3 border-t text-[11px] flex items-center gap-2 ${
                  selectedPlan.highlight ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Tự động kích hoạt sau 3–10 giây khi quét VietQR thành công.</span>
              </div>
            </div>

            {/* Cột phải: Xác nhận Gmail & Mã VietQR */}
            <div className="md:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              {!user ? (
                <div className="py-6 text-center space-y-3">
                  <div className="text-sm font-bold text-slate-900">Đăng nhập Google để gắn gói vào tài khoản</div>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Gói cước sẽ được kích hoạt trực tiếp trên Gmail của bạn để đồng bộ dữ liệu trên mọi thiết bị.
                  </p>
                  <button
                    type="button"
                    onClick={() => typeof onRequireLogin === 'function' && onRequireLogin()}
                    className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    Đăng nhập bằng Google
                  </button>
                </div>
              ) : !activeOrder ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-sm font-bold text-slate-900">Thông tin kích hoạt tài khoản</div>
                    <div className="text-xs text-slate-500 mt-0.5">Gói sẽ tự động mở khóa ngay cho Gmail bên dưới sau khi thanh toán.</div>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Gmail nhận quyền sử dụng</label>
                      <input
                        type="text"
                        readOnly
                        value={user.email || ''}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại / Zalo hỗ trợ (tùy chọn)</label>
                      <input
                        type="tel"
                        placeholder="Ví dụ: 0938134576"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  {orderError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {orderError}
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-600">Tổng thanh toán</span>
                    <span className="text-lg font-extrabold text-slate-900 tabular-nums">{formatVnd(selectedPlan.amount)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={creatingOrder}
                    onClick={handleCreateInAppOrder}
                    className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {creatingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>{creatingOrder ? 'Đang tạo mã VietQR...' : 'Tạo mã VietQR thanh toán'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900">Quét mã VietQR để kích hoạt tức thì</div>
                      <div className="text-xs text-slate-500">Hệ thống tự động xác nhận sau 3–10 giây, không cần gửi ảnh biên lai.</div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      Đang chờ chuyển khoản
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 flex justify-center">
                      <img
                        src={qrUrl}
                        alt="VietQR thanh toán"
                        className="w-48 h-auto rounded-xl border border-slate-200 bg-white p-1.5"
                      />
                    </div>
                    <div className="sm:col-span-7 space-y-2 text-xs">
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Ngân hàng</span>
                        <span className="font-semibold text-slate-900">{BANK_NAME}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Chủ tài khoản</span>
                        <span className="font-semibold text-slate-900">{BANK_OWNER}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Số tài khoản</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('acc', BANK_ACC)}
                          className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-900 hover:text-emerald-600"
                        >
                          <span>{BANK_ACC}</span>
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                        <span className="text-slate-500">Số tiền</span>
                        <span className="font-bold text-emerald-700 tabular-nums">{formatVnd(activeOrder.amount)}</span>
                      </div>
                      <div className="flex items-center justify-between py-1.5">
                        <span className="text-slate-500">Nội dung CK</span>
                        <button
                          type="button"
                          onClick={() => handleCopy('note', activeOrder.transfer_note || activeOrder.order_id)}
                          className="inline-flex items-center gap-1.5 font-mono font-bold text-emerald-700 hover:text-emerald-800"
                        >
                          <span>{activeOrder.transfer_note || activeOrder.order_id}</span>
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {copiedField && (
                        <div className="text-[11px] font-medium text-emerald-600 text-right">Đã sao chép vào bộ nhớ tạm</div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // BƯỚC 1: MODERN 4-TIER PRICING CARDS (ĐỒNG BỘ LANDING PAGE)
  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-center">
        <div className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-slate-50 border border-slate-200">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`h-8 px-4 rounded-lg text-xs font-semibold transition ${
              !isYear ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Trả theo tháng
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={`h-8 px-4 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              isYear ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Trả theo năm</span>
            <span className={`text-[11px] font-semibold ${isYear ? 'text-emerald-400' : 'text-emerald-600'}`}>
              -2 tháng
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
        {tiers.map((t) => {
          const isCurrent =
            normCur === t.tierKey ||
            (normCur === 'starter' && t.tierKey === 'plus') ||
            (normCur.startsWith('lifetime') && t.tierKey === 'pro');
          const pro = t.highlight;
          return (
            <div
              key={t.tierKey}
              className={`rounded-2xl p-5 flex flex-col justify-between gap-5 transition ${
                pro
                  ? 'bg-slate-950 text-white border border-slate-800 shadow-lg'
                  : 'bg-white text-slate-900 border border-slate-200 hover:border-slate-300'
              }`}
              style={
                pro
                  ? {
                      backgroundImage:
                        'radial-gradient(circle at 100% 0%, rgba(16, 185, 129, 0.22), transparent 55%)',
                    }
                  : undefined
              }
            >
              <div>
                <div className="flex items-center justify-between gap-2 min-h-[20px]">
                  <span className={`text-sm font-bold ${pro ? 'text-white' : 'text-slate-900'}`}>{t.name}</span>
                  {isCurrent ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Đang dùng
                    </span>
                  ) : t.badge ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                      {t.badge}
                    </span>
                  ) : null}
                </div>

                <div className="mt-3.5 flex items-baseline gap-1">
                  <span className={`text-3xl font-extrabold tracking-tight tabular-nums leading-none ${pro ? 'text-white' : 'text-slate-900'}`}>
                    {t.price}
                  </span>
                  <span className={`text-xs font-medium ${pro ? 'text-slate-400' : 'text-slate-500'}`}>{t.unit}</span>
                </div>

                <div className={`min-h-[16px] mt-1.5 text-[11px] font-medium ${pro ? 'text-emerald-400' : 'text-emerald-600'}`}>
                  {t.subPrice}
                </div>

                <p className={`mt-2 text-xs leading-relaxed min-h-[38px] ${pro ? 'text-slate-300' : 'text-slate-500'}`}>
                  {t.desc}
                </p>

                <ul
                  className={`mt-4 pt-4 border-t space-y-2.5 text-xs ${
                    pro ? 'border-white/10 text-slate-200' : 'border-slate-100 text-slate-700'
                  }`}
                >
                  {t.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 leading-snug">
                      <Check className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${pro ? 'text-emerald-400' : 'text-emerald-600'}`} />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent}
                onClick={() => handleSelectTier(t)}
                className={`w-full h-10 rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                  isCurrent
                    ? pro
                      ? 'bg-white/10 text-slate-400 cursor-default'
                      : 'bg-slate-100 text-slate-400 cursor-default'
                    : pro
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold'
                    : 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-200'
                }`}
              >
                <span>{isCurrent ? 'Gói hiện tại' : t.cta}</span>
                {!isCurrent && pro && <ArrowRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => setShowCompare((v) => !v)}
          className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5"
        >
          <span>{showCompare ? 'Thu gọn bảng so sánh chi tiết' : 'Xem bảng so sánh chi tiết 4 gói'}</span>
          {showCompare ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {showCompare && (
        <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50/60">
                <th className="py-2.5 px-3.5">So sánh quyền lợi</th>
                <th className="py-2.5 px-3 text-center">Free</th>
                <th className="py-2.5 px-3 text-center">Go {isYear ? '190k/năm' : '19k'}</th>
                <th className="py-2.5 px-3 text-center">Plus {isYear ? '390k/năm' : '39k'}</th>
                <th className="py-2.5 px-3 text-center text-emerald-700">Pro {isYear ? '490k/năm' : '49k'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {compareRows.map((row) => (
                <tr key={row.label}>
                  <td className="py-2.5 px-3.5 font-medium text-slate-800">{row.label}</td>
                  {row.vals.map((v, idx) => (
                    <td
                      key={idx}
                      className={`py-2.5 px-3 text-center tabular-nums ${
                        idx === 3 ? 'font-semibold text-emerald-700' : 'text-slate-600'
                      }`}
                    >
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
