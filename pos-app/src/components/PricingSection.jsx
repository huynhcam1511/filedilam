import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, FileSpreadsheet, Loader2, ShieldCheck } from 'lucide-react';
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
  initialPlanId = '',
  user = null,
  coreVersion = 'v1.2.0',
  industryVersion = 'v1.2.0',
  onSelectFree,
  onRequireLogin,
  onUpgradeSuccess,
}) {
  const [billingCycle, setBillingCycle] = useState(() => (String(initialPlanId || '').endsWith('_yearly') ? 'yearly' : 'monthly'));
  const [selectedPlan, setSelectedPlan] = useState(() => {
    const clean = String(initialPlanId || '').trim().toLowerCase();
    const m = clean.match(/^(go|plus|pro)(_yearly)?$/);
    if (!m) return null;
    const tKey = m[1];
    const isYr = Boolean(m[2]);
    const labelMap = { go: 'Go', plus: 'Plus', pro: 'Pro' };
    const bulletMap = {
      go: ['Full 8 Core vận hành', '300 sản phẩm • 1.500 đơn/tháng', '1 Chủ + 2 Nhân viên Gmail • 3 thiết bị', '10 lượt/tháng tiện ích mở rộng'],
      plus: ['Full 8 Core: BOM, đối soát COD, Excel', '1.000 sản phẩm • 2.500 đơn/tháng', '1 Quản lý + 4 Nhân viên Gmail • 6 thiết bị', '20 lượt/tháng tiện ích mở rộng'],
      pro: ['Không giới hạn sản phẩm & đơn hàng*', 'Tới 5 Chi nhánh • 5 Quản lý & 15 Nhân viên Gmail', 'Không giới hạn thiết bị • Khóa GPS & Nhật ký', 'Không giới hạn tiện ích mở rộng'],
    };
    return {
      sku: `webapp_plan_${clean}`,
      tierKey: tKey,
      name: `Gói ${labelMap[tKey]} — ${isYr ? '1 Năm (Tiết kiệm 2 tháng)' : '1 Tháng'}`,
      shortName: labelMap[tKey],
      cycle: isYr ? 'yearly' : 'monthly',
      amount: PLAN_PRICES[tKey]?.[isYr ? 'yearly' : 'monthly'] || 19000,
      bullets: bulletMap[tKey] || [],
      highlight: tKey === 'pro',
    };
  });
  const [phoneInput, setPhoneInput] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [benefitsExpanded, setBenefitsExpanded] = useState(true);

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
      name: 'Miễn phí',
      badge: '',
      desc: 'Trải nghiệm trọn quy trình bán hàng hằng ngày',
      savePill: '',
      price: '0 đ',
      oldPrice: '',
      unit: '/ mãi mãi',
      ctaNote: 'Không cần thẻ tín dụng',
      lead: 'Gói Miễn phí bao gồm:',
      hero: { val: '300 đơn / tháng', sub: 'Tối đa 100 sản phẩm' },
      bullets: [
        { main: '1 tài khoản Chủ tiệm', sub: '1 chi nhánh • 1 thiết bị hoạt động' },
        { main: 'Quầy bán hàng 0 giây & tạo mã VietQR tự động' },
        { main: 'Quản lý tồn kho, nhập hàng & công nợ khách quen' },
        { main: 'Sổ Thu – Chi hằng ngày & báo cáo Lãi / Lỗ thực tế' },
        { main: 'Mở / chốt ca, bàn giao két & in hóa đơn K58/K80/A4' },
        { main: '5 lượt/tháng', sub: 'Xuất Excel & báo cáo nâng cao' },
      ],
      cta: 'Tiếp tục dùng 0đ',
      highlight: false,
    },
    {
      id: isYear ? 'go_yearly' : 'go',
      tierKey: 'go',
      name: 'Go',
      badge: '',
      desc: 'Mở rộng cho tiệm bán đều & có nhân viên phụ ca',
      savePill: 'Tiết kiệm 38.000đ / năm',
      price: isYear ? '190.000 đ' : '19.000 đ',
      oldPrice: isYear ? '228.000 đ' : '',
      unit: isYear ? '/ năm (~15.800đ/tháng)' : '/ tháng',
      ctaNote: 'Kích hoạt 5 giây qua VietQR',
      lead: 'Tất cả quyền lợi của gói Miễn phí, cộng thêm:',
      hero: { val: '1.500 đơn / tháng', sub: 'Gấp 5 lần Miễn phí • 300 sản phẩm' },
      bullets: [
        { main: 'Thêm 2 Nhân viên Gmail', sub: 'Đủ 2 ca Sáng / Chiều rõ ràng' },
        { main: '3 thiết bị đồng thời', sub: 'Chống dùng chung tài khoản nhân viên' },
        { main: 'Xếp lịch ca tuần, chấm công & tính lương tự động' },
        { main: '10 lượt/tháng', sub: 'Xuất Excel & báo cáo nâng cao' },
      ],
      cta: 'Chọn gói Go',
      highlight: false,
    },
    {
      id: isYear ? 'plus_yearly' : 'plus',
      tierKey: 'plus',
      name: 'Plus',
      badge: '',
      desc: 'Cho cửa hàng nhiều mã hàng & bán đa kênh',
      savePill: 'Tiết kiệm 78.000đ / năm',
      price: isYear ? '390.000 đ' : '39.000 đ',
      oldPrice: isYear ? '468.000 đ' : '',
      unit: isYear ? '/ năm (~32.500đ/tháng)' : '/ tháng',
      ctaNote: 'Kích hoạt 5 giây qua VietQR',
      lead: 'Tất cả quyền lợi của gói Go, cộng thêm:',
      hero: { val: '2.500 đơn / tháng', sub: 'Tối đa 1.000 sản phẩm' },
      bullets: [
        { main: '1 Quản lý & 4 Nhân viên Gmail', sub: 'Tự bật/tắt quyền theo từng màn hình' },
        { main: '6 thiết bị đồng thời', sub: 'Vận hành song song quầy, kho & di động' },
        { main: 'Tự trừ kho nguyên liệu theo công thức định lượng' },
        { main: 'Đối soát tiền thu hộ COD đa sàn (Shopee, TikTok, Zalo)' },
        { main: '20 lượt/tháng', sub: 'Xuất Excel & báo cáo nâng cao' },
      ],
      cta: 'Chọn gói Plus',
      highlight: false,
    },
    {
      id: isYear ? 'pro_yearly' : 'pro',
      tierKey: 'pro',
      name: 'Pro',
      badge: 'Phổ biến nhất',
      desc: 'Tối đa hóa kiểm soát cho đội ngũ & nhiều chi nhánh',
      savePill: 'Tiết kiệm 98.000đ / năm',
      price: isYear ? '490.000 đ' : '49.000 đ',
      oldPrice: isYear ? '588.000 đ' : '',
      unit: isYear ? '/ năm (~40.800đ/tháng)' : '/ tháng',
      ctaNote: isYear ? 'Tối ưu nhất • Tiết kiệm 2 tháng' : 'Chỉ thêm 10k so với gói Plus',
      lead: 'Tất cả quyền lợi của gói Plus, cộng thêm:',
      hero: { val: 'Không giới hạn*', sub: 'Sản phẩm & đơn hàng không chạm trần' },
      bullets: [
        { main: 'Tới 5 chi nhánh tập trung', sub: 'Quản lý chung trên 1 Gmail chủ tiệm' },
        { main: '5 Quản lý & 15 Nhân viên Gmail', sub: 'Mở rộng đội ngũ không lo thiếu tài khoản' },
        { main: 'Không giới hạn thiết bị', sub: 'Kèm tính năng đăng xuất nhân viên từ xa' },
        { main: 'Khóa định vị GPS chấm công & bán hàng tại tiệm' },
        { main: 'Nhật ký hệ thống chống sửa, xóa đơn & gian lận két' },
        { main: 'Không giới hạn tiện ích mới', sub: 'Xuất Excel & mọi tính năng cập nhật mới' },
      ],
      cta: 'Nâng cấp Pro',
      highlight: true,
    },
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
      lead: tierObj.lead,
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

  const handleSwitchCycle = (nextCycle) => {
    if (!selectedPlan || selectedPlan.cycle === nextCycle) return;
    const tKey = selectedPlan.tierKey;
    const isYr = nextCycle === 'yearly';
    const nextSkuId = isYr ? `${tKey}_yearly` : tKey;
    const nextAmount = PLAN_PRICES[tKey]?.[nextCycle] || selectedPlan.amount;
    setBillingCycle(nextCycle);
    setSelectedPlan((prev) =>
      prev
        ? {
            ...prev,
            sku: `webapp_plan_${nextSkuId}`,
            name: `Gói ${prev.shortName} — ${isYr ? '1 Năm (Tiết kiệm 2 tháng)' : '1 Tháng'}`,
            cycle: nextCycle,
            amount: nextAmount,
          }
        : prev
    );
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  // BƯỚC 2: THANH TOÁN VIETQR NGAY TRONG MODAL WEB APP
  if (selectedPlan) {
    const qrUrl = activeOrder
      ? `https://img.vietqr.io/image/${BANK_CODE}-${BANK_ACC}-compact2.png?amount=${activeOrder.amount}&addInfo=${encodeURIComponent(
          activeOrder.transfer_note || activeOrder.order_id
        )}&accountName=${encodeURIComponent(BANK_OWNER)}`
      : '';
    const tierPrices = PLAN_PRICES[selectedPlan.tierKey] || { monthly: selectedPlan.amount, yearly: selectedPlan.amount * 10 };
    const monthlyBaseTotal = tierPrices.monthly * 12;
    const yearlySavings = Math.max(0, monthlyBaseTotal - tierPrices.yearly);
    const yearlyMonthlyEq = Math.round(tierPrices.yearly / 12);
    const isSelectedYearly = selectedPlan.cycle === 'yearly';

    return (
      <div className="w-full space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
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
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold font-heading text-slate-900">Kích hoạt thành công {selectedPlan.name}!</h3>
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
              className="h-10 px-6 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Bắt đầu làm việc ngay
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Cột trái: Chọn chu kỳ thanh toán + Quyền lợi gói + Cross-sell /ecom */}
            <div className="lg:col-span-7 space-y-4">
              {/* Left-top: Billing Cycle Selection */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-heading text-slate-900">
                      Chọn chu kỳ thanh toán — Gói {selectedPlan.shortName}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Đổi chu kỳ bất cứ lúc nào, toàn bộ dữ liệu được bảo toàn.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    {isSelectedYearly ? 'Chu kỳ 1 năm' : 'Chu kỳ 1 tháng'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Card 1 tháng */}
                  <button
                    type="button"
                    onClick={() => handleSwitchCycle('monthly')}
                    className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-2.5 ${
                      !isSelectedYearly
                        ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs font-bold font-heading text-slate-900">1 tháng</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          !isSelectedYearly ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Linh hoạt
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-xl font-bold font-heading tracking-tight tabular-nums text-slate-900">
                          {formatVnd(tierPrices.monthly)}
                        </span>
                        <span className="text-xs text-slate-500">/ tháng</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">Gia hạn từng tháng theo nhu cầu</div>
                    </div>
                  </button>

                  {/* Card 1 năm */}
                  <button
                    type="button"
                    onClick={() => handleSwitchCycle('yearly')}
                    className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-2.5 ${
                      isSelectedYearly
                        ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 w-full">
                      <span className="text-xs font-bold font-heading text-slate-900">1 năm</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        Tiết kiệm 2 tháng
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-xl font-bold font-heading tracking-tight tabular-nums text-slate-900">
                          {formatVnd(tierPrices.yearly)}
                        </span>
                        <span className="text-xs text-slate-400 line-through tabular-nums">
                          {formatVnd(monthlyBaseTotal)}
                        </span>
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium mt-1">
                        Chỉ ~{formatVnd(yearlyMonthlyEq)}/tháng • Tiết kiệm {formatVnd(yearlySavings)}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Collapsible Plan Benefits Summary */}
                <div className="pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBenefitsExpanded((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 hover:text-emerald-700 py-1"
                  >
                    <span>Quyền lợi nổi bật của gói {selectedPlan.shortName}</span>
                    {benefitsExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {benefitsExpanded && (
                    <div className="mt-2.5 space-y-2 text-xs text-slate-700">
                      {selectedPlan.lead && (
                        <div className="text-[11px] font-medium text-slate-500">{selectedPlan.lead}</div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedPlan.bullets.map((b, i) => {
                          const text = typeof b === 'string' ? b : b.sub ? `${b.main} — ${b.sub}` : b.main;
                          return (
                            <div key={i} className="flex items-start gap-2 leading-snug">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                              <span>{text}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Tự động kích hoạt sau 3–10 giây khi quét VietQR thành công.</span>
                </div>
              </div>

              {/* Left-bottom: /ecom Google Sheets Template Cross-sell Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-emerald-600 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold font-heading text-slate-900">
                        Mẫu Google Sheets Sổ Quỹ, Kho &amp; Nhân sự
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                        Dùng trọn đời
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Cần file quản lý độc lập để đối chiếu sổ sách, KPI hoặc báo cáo? Mua 1 lần dùng trọn đời, không cần code hay cài đặt phức tạp.
                    </p>
                  </div>
                </div>
                <a
                  href="/ecom"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-600 text-emerald-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <span>Khám phá kho mẫu /ecom</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Cột phải: Chi tiết hóa đơn & Thanh toán VietQR */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900">Chi tiết hóa đơn</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Kích hoạt tự động trên tài khoản Gmail</p>
                </div>
                {activeOrder && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    Chờ thanh toán
                  </span>
                )}
              </div>

              {/* Invoice Line Items */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Gói dịch vụ</span>
                  <span className="font-semibold text-slate-900">Gói {selectedPlan.shortName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Chu kỳ</span>
                  <span className="font-semibold text-slate-900">
                    {isSelectedYearly ? '1 năm (12 tháng)' : '1 tháng'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Ngành áp dụng</span>
                  <span className="font-semibold text-slate-900">{industryLabel}</span>
                </div>
                {isSelectedYearly && yearlySavings > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Tiết kiệm (tặng 2 tháng)</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">-{formatVnd(yearlySavings)}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-700">Tổng thanh toán</span>
                  <span className="text-xl font-bold font-heading text-slate-900 tabular-nums">
                    {formatVnd(selectedPlan.amount)}
                  </span>
                </div>
              </div>

              {!user ? (
                <div className="pt-3 border-t border-slate-100 text-center space-y-3">
                  <div className="text-xs font-semibold text-slate-900">Đăng nhập Google để gắn gói vào tài khoản</div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Gói cước sẽ được kích hoạt trực tiếp trên Gmail của bạn để đồng bộ dữ liệu trên mọi thiết bị.
                  </p>
                  <button
                    type="button"
                    onClick={() => typeof onRequireLogin === 'function' && onRequireLogin()}
                    className="w-full h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Đăng nhập bằng Google</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : !activeOrder ? (
                <div className="pt-3 border-t border-slate-100 space-y-3.5">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Gmail nhận quyền sử dụng</label>
                      <input
                        type="text"
                        readOnly
                        value={user.email || ''}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Số điện thoại / Zalo hỗ trợ (tùy chọn)</label>
                      <input
                        type="tel"
                        placeholder="0938134576"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  {orderError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {orderError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={creatingOrder}
                    onClick={handleCreateInAppOrder}
                    className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
                  >
                    {creatingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>{creatingOrder ? 'Đang tạo mã VietQR...' : 'Tiếp tục thanh toán'}</span>
                    {!creatingOrder ? <ArrowRight className="w-4 h-4" /> : null}
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 space-y-4">
                  <div>
                    <div className="text-xs font-bold font-heading text-slate-900">Quét mã VietQR để kích hoạt tức thì</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Hệ thống tự động xác nhận sau 3–10 giây, không cần gửi ảnh biên lai.
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <img
                      src={qrUrl}
                      alt="VietQR thanh toán"
                      className="w-48 h-auto rounded-xl border border-slate-200 bg-white p-1.5"
                    />
                  </div>

                  <div className="space-y-1.5 text-xs">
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
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // BƯỚC 1: GOOGLE WORKSPACE × MATERIAL 3 EXPRESSIVE PRICING SHELL (ĐỒNG BỘ LANDING PAGE)
  return (
    <div className="w-full">
      <div className="rounded-3xl bg-slate-100/90 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-0.5">
          <div className="text-xs font-medium text-slate-600">
            Trọn bộ trên 1 tài khoản Gmail • Đổi gói giữ nguyên 100% dữ liệu
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-900 cursor-pointer select-none">
            <span>
              Trả theo năm <span className="text-emerald-600 font-bold">(Tiết kiệm 2 tháng)</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isYear}
              onClick={() => setBillingCycle((c) => (c === 'yearly' ? 'monthly' : 'yearly'))}
              className={`relative w-10 h-5 rounded-full transition-colors ${
                isYear ? 'bg-emerald-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  isYear ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="rounded-2xl bg-white p-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-1.5 shadow-sm">
          {tiers.map((t) => {
            const isCurrent =
              normCur === t.tierKey ||
              (normCur === 'starter' && t.tierKey === 'plus') ||
              (normCur.startsWith('lifetime') && t.tierKey === 'pro');
            const pro = t.highlight;
            return (
              <div
                key={t.tierKey}
                className={`p-4 rounded-2xl flex flex-col bg-white border-[1.5px] ${
                  pro
                    ? 'border-emerald-600 lg:-mt-2.5 lg:pt-6 shadow-[0_14px_32px_-16px_rgba(5,150,105,0.28)] z-10'
                    : 'border-transparent'
                }`}
              >
                <div className={`flex flex-col ${isYear ? 'md:min-h-[244px]' : 'md:min-h-[222px]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xl font-bold text-slate-900 font-heading tracking-tight">
                      {t.name}
                    </span>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Đang dùng
                      </span>
                    ) : t.badge ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        {t.badge}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1.5 text-xs leading-snug text-slate-600">{t.desc}</p>

                  {isYear && (
                    <div className="min-h-[22px] mt-2.5 flex items-center">
                      {t.savePill ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                          {t.savePill}
                        </span>
                      ) : null}
                    </div>
                  )}

                  <div className={`${isYear ? 'mt-1.5' : 'mt-3'} flex items-baseline flex-wrap gap-1.5`}>
                    <span className="text-2xl font-bold tracking-tight tabular-nums leading-none text-slate-900 font-heading">
                      {t.price}
                    </span>
                    {t.oldPrice ? (
                      <span className="text-xs text-slate-400 line-through tabular-nums">{t.oldPrice}</span>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-[11.5px] font-medium text-slate-500">{t.unit}</div>

                  <div className="mt-4 md:mt-auto pt-3 flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => handleSelectTier(t)}
                      className={`w-full h-10 rounded-lg text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                        isCurrent
                          ? 'bg-slate-100 text-slate-400 cursor-default'
                          : pro
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-300 hover:border-emerald-600'
                      }`}
                    >
                      <span>{isCurrent ? 'Gói hiện tại' : t.cta}</span>
                    </button>
                    <span className={`text-[11px] ${pro ? 'text-emerald-700 font-semibold' : 'text-slate-500'}`}>
                      {t.ctaNote}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex-1 space-y-2.5 text-xs">
                  <div className="font-bold text-slate-900 leading-snug md:min-h-[34px] flex items-end">{t.lead}</div>
                  <div className="pt-0.5 pb-1.5">
                    <div className={`text-lg font-bold font-heading leading-tight tracking-tight ${pro ? 'text-emerald-600' : 'text-slate-900'}`}>
                      {t.hero.val}
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">{t.hero.sub}</div>
                  </div>
                  <ul className="space-y-2.5 text-slate-700">
                    {t.bullets.map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-snug">
                        <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                        {b.sub ? (
                          <div>
                            <span className="block font-semibold text-slate-900">{b.main}</span>
                            <span className="block text-[11px] text-slate-500 mt-0.5">{b.sub}</span>
                          </div>
                        ) : (
                          <span>{b.main}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-0.5 text-[11.5px] text-slate-500">
          <span>Đổi gói linh hoạt bất cứ lúc nào, dữ liệu cửa hàng giữ nguyên 100%.</span>
          <span>* Chính sách sử dụng hợp lý • Đơn vị: VNĐ</span>
        </div>
      </div>
    </div>
  );
}
