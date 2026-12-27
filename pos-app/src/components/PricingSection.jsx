import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Minus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getIndustryPreset } from '../services/industryPresets';
import { formatUserIdentity, getEffectiveLimits, getTierDisplayName } from '../services/quota';

const BANK_CODE = 'TPB';
const BANK_NAME = 'TPBank';
const BANK_ACC = '59215112002';
const BANK_OWNER = 'HUYNH KIEN CAM';

const PLAN_PRICES = {
  go: { monthly: 19000, yearly: 190000, biennial: 360000 },
  plus: { monthly: 49000, yearly: 490000, biennial: 890000 },
  pro: { monthly: 99000, yearly: 990000, biennial: 1890000 },
  addon_branch: { monthly: 25000, yearly: 250000 },
  addon_staff: { monthly: 15000, yearly: 150000 },
};

const CYCLE_META = {
  monthly: { suffix: '', label: '1 Tháng', shortBadge: 'Chu kỳ 1 tháng' },
  yearly: { suffix: '_yearly', label: '1 Năm (Tiết kiệm 2 tháng)', shortBadge: 'Chu kỳ 1 năm' },
  biennial: { suffix: '_2year', label: '2 Năm (Tiết kiệm 5 tháng)', shortBadge: 'Chu kỳ 2 năm' },
};

const COMPARISON_GROUPS = [
  {
    id: 'sales',
    title: 'Bán hàng & Hóa đơn',
    rows: [
      { label: 'Số đơn hàng mỗi tháng', free: '300 đơn', go: '1.500 đơn', plus: '2.500 đơn', pro: '10.000 đơn' },
      { label: 'Quầy POS bán hàng 0 giây & tạo mã VietQR', free: true, go: true, plus: true, pro: true },
      { label: 'In hóa đơn K58 / K80 / A5 / A4 & RawBT', free: true, go: true, plus: true, pro: true },
      { label: 'Giữ nhiều hóa đơn & Bán giao hàng COD', free: true, go: true, plus: true, pro: true },
      { label: 'Đối soát tiền thu hộ COD đa sàn (Shopee, TikTok)', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'inventory',
    title: 'Kho hàng & Định lượng',
    rows: [
      { label: 'Số sản phẩm & nguyên liệu', free: '100 mã', go: '300 mã', plus: '1.000 mã', pro: '5.000 mã' },
      { label: 'Cảnh báo sắp hết hàng & Nhập hàng NCC', free: true, go: true, plus: true, pro: true },
      { label: 'Tự trừ kho nguyên liệu theo định lượng (BOM)', free: false, go: false, plus: true, pro: true },
      { label: 'Lệnh sản xuất / đóng gói combo', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'hr',
    title: 'Nhân sự & Phân quyền',
    rows: [
      { label: 'Tài khoản nhân sự đăng nhập riêng', free: '1 Chủ tiệm', go: '2 Nhân viên', plus: '1 Quản lý + 4 NV', pro: '5 Quản lý + 15 NV' },
      { label: 'Số thiết bị hoạt động đồng thời', free: '1 thiết bị', go: '3 thiết bị', plus: '6 thiết bị', pro: 'Không giới hạn' },
      { label: 'Xếp lịch ca tuần, chấm công & tính lương', free: false, go: true, plus: true, pro: true },
      { label: 'Ma trận phân quyền chi tiết theo vai trò', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'reports',
    title: 'Báo cáo & Bảo mật',
    rows: [
      { label: 'Số chi nhánh / kho hàng quản lý', free: '1 chi nhánh', go: '1 chi nhánh', plus: '1 chi nhánh', pro: 'Tới 5 chi nhánh' },
      { label: 'Sổ Thu – Chi, Công nợ & Báo cáo Lời / Lỗ', free: true, go: true, plus: true, pro: true },
      { label: 'Xuất Excel & báo cáo nâng cao', free: '5 lượt/tháng', go: '10 lượt/tháng', plus: '20 lượt/tháng', pro: 'Không giới hạn' },
      { label: 'Khóa định vị GPS & Nhật ký thao tác chống gian lận', free: false, go: false, plus: false, pro: true },
    ],
  },
];

function formatVnd(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`;
}

function renderComparisonCell(val, highlight = false) {
  if (val === true) {
    return (
      <span className="inline-flex items-center justify-center text-[var(--fdl-primary)]" aria-label="Có hỗ trợ">
        <Check className="w-4 h-4" />
      </span>
    );
  }
  if (val === false) {
    return (
      <span className="inline-flex items-center justify-center text-slate-300" aria-label="Không hỗ trợ">
        <Minus className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span className={`text-xs ${highlight ? 'font-semibold text-[var(--fdl-primary-text)]' : 'font-medium text-slate-800'}`}>
      {val}
    </span>
  );
}

export default function PricingSection({
  currentTier = '',
  industryId = '',
  initialPlanId = '',
  user = null,
  coreVersion = 'v1.2.0',
  industryVersion = 'v1.2.0',
  entitlement = null,
  limits: limitsProp = null,
  usage = null,
  productsCount,
  monthlyOrdersCount,
  staffCount,
  branchesCount,
  onSelectFree,
  onRequireLogin,
  onUpgradeSuccess,
}) {
  const [billingCycle, setBillingCycle] = useState(() => {
    const clean = String(initialPlanId || '').trim().toLowerCase();
    if (clean.endsWith('_2year')) return 'biennial';
    if (clean.endsWith('_monthly')) return 'monthly';
    if (clean.endsWith('_yearly')) return 'yearly';
    return 'yearly';
  });

  const [selectedPlan, setSelectedPlan] = useState(() => {
    const clean = String(initialPlanId || '').trim().toLowerCase();
    const addonMatch = clean.match(/^(addon_branch|addon_staff)(_monthly|_yearly)?$/);
    if (addonMatch) {
      const aKey = addonMatch[1];
      const cyc = addonMatch[2] === '_monthly' ? 'monthly' : 'yearly';
      const isBranch = aKey === 'addon_branch';
      return {
        sku: `webapp_${aKey}_${cyc}`,
        tierKey: aKey,
        isAddon: true,
        name: `${isBranch ? '+1 Chi nhánh phụ' : '+1 Nhân viên'} — ${cyc === 'yearly' ? '1 Năm' : '1 Tháng'}`,
        shortName: isBranch ? '+1 Chi nhánh phụ' : '+1 Nhân viên',
        cycle: cyc,
        amount: PLAN_PRICES[aKey]?.[cyc] || (isBranch ? 250000 : 150000),
        bullets: isBranch
          ? ['Cộng thêm 1 chi nhánh / kho bãi vào gói hiện tại', 'Giữ nguyên chu kỳ và dữ liệu cửa hàng']
          : ['Cộng thêm 1 tài khoản nhân viên đăng nhập riêng', 'Phân quyền theo vai trò ngay trong mục Nhân sự'],
        highlight: false,
      };
    }

    const m = clean.match(/^(go|plus|pro)(_yearly|_2year)?$/);
    if (!m) return null;
    const tKey = m[1];
    const cyc = m[2] === '_2year' ? 'biennial' : m[2] === '_yearly' ? 'yearly' : 'monthly';
    const shortLabel = getTierDisplayName(tKey);
    const bulletMap = {
      go: [
        '1.500 đơn/tháng • 300 sản phẩm',
        'Thêm 2 Nhân viên • 3 thiết bị đồng thời',
        'Xếp lịch ca tuần, chấm công & tính lương',
        '10 lượt/tháng xuất Excel & báo cáo nâng cao',
      ],
      plus: [
        '2.500 đơn/tháng • 1.000 sản phẩm',
        '1 Quản lý & 4 Nhân viên • 6 thiết bị',
        'Tự trừ kho định lượng & đối soát COD đa sàn',
        '20 lượt/tháng xuất Excel & báo cáo nâng cao',
      ],
      pro: [
        '10.000 đơn/tháng • 5.000 sản phẩm',
        'Tới 5 Chi nhánh • 5 Quản lý & 15 Nhân viên',
        'Không giới hạn thiết bị • Khóa GPS & Nhật ký',
        'Không giới hạn xuất Excel & tiện ích mới',
      ],
    };
    return {
      sku: `webapp_plan_${tKey}${CYCLE_META[cyc].suffix}`,
      tierKey: tKey,
      isAddon: false,
      name: `Gói ${shortLabel} — ${CYCLE_META[cyc].label}`,
      shortName: shortLabel,
      cycle: cyc,
      amount: PLAN_PRICES[tKey]?.[cyc] || 19000,
      bullets: bulletMap[tKey] || [],
      highlight: tKey === 'plus',
    };
  });

  const [phoneInput, setPhoneInput] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [benefitsExpanded, setBenefitsExpanded] = useState(true);
  const [openGroups, setOpenGroups] = useState({
    sales: true,
    inventory: true,
    hr: true,
    reports: true,
  });

  const normCur = String(currentTier || '').toLowerCase();
  const industryLabel = getIndustryPreset(industryId || 'retail_fnb')?.name || 'Đa ngành';
  const effectiveLimits = limitsProp || getEffectiveLimits(normCur || 'free', false, entitlement);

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
      regularMonthlyPrice: '',
      effectiveMonthlyPrice: '0đ',
      unit: '/ mãi mãi',
      lead: 'Gói Miễn phí bao gồm:',
      bullets: [
        '300 đơn / tháng • Tối đa 100 sản phẩm',
        '1 Chủ tiệm • 1 chi nhánh • 1 thiết bị',
        'Quầy bán hàng 0 giây & mã VietQR tự động',
        'Quản lý tồn kho, nhập hàng & công nợ',
        'Sổ Thu – Chi & báo cáo Lãi / Lỗ thực tế',
        '5 lượt/tháng xuất Excel & báo cáo',
      ],
      cta: 'Tiếp tục dùng 0đ',
      highlight: false,
    },
    {
      id: 'go_yearly',
      tierKey: 'go',
      name: 'Cơ bản',
      badge: '',
      desc: 'Mở rộng cho tiệm bán đều & có nhân viên phụ ca',
      regularMonthlyPrice: '19.000đ',
      effectiveMonthlyPrice: '15.800đ',
      unit: '/tháng',
      lead: 'Mọi quyền lợi gói Miễn phí, cộng thêm:',
      bullets: [
        '1.500 đơn / tháng • Tối đa 300 sản phẩm',
        'Thêm 2 Nhân viên • 3 thiết bị đồng thời',
        'Xếp lịch ca tuần, chấm công & tính lương',
        '10 lượt/tháng xuất Excel & báo cáo',
      ],
      cta: 'Chọn gói Cơ bản',
      highlight: false,
    },
    {
      id: 'plus_yearly',
      tierKey: 'plus',
      name: 'Nâng cao',
      badge: 'Phổ biến nhất',
      desc: 'Cho cửa hàng nhiều mã hàng & bán đa kênh',
      regularMonthlyPrice: '49.000đ',
      effectiveMonthlyPrice: '40.800đ',
      unit: '/tháng',
      lead: 'Mọi quyền lợi gói Cơ bản, cộng thêm:',
      bullets: [
        '2.500 đơn / tháng • Tối đa 1.000 sản phẩm',
        '1 Quản lý & 4 Nhân viên • 6 thiết bị',
        'Tự trừ kho nguyên liệu theo định lượng BOM',
        'Đối soát tiền thu hộ COD đa sàn',
        '20 lượt/tháng xuất Excel & báo cáo',
      ],
      cta: 'Chọn gói Nâng cao',
      highlight: true,
    },
    {
      id: 'pro_yearly',
      tierKey: 'pro',
      name: 'Chuyên nghiệp',
      badge: '',
      desc: 'Tối đa kiểm soát cho đội ngũ & nhiều chi nhánh',
      regularMonthlyPrice: '99.000đ',
      effectiveMonthlyPrice: '82.500đ',
      unit: '/tháng',
      lead: 'Mọi quyền lợi gói Nâng cao, cộng thêm:',
      bullets: [
        '10.000 đơn / tháng • Tối đa 5.000 sản phẩm',
        'Tới 5 chi nhánh • 5 Quản lý & 15 Nhân viên',
        'Không giới hạn thiết bị • Đăng xuất từ xa',
        'Khóa GPS chấm công & bán hàng tại tiệm',
        'Nhật ký hệ thống chống sửa, xóa đơn',
        'Không giới hạn xuất Excel & tiện ích mới',
      ],
      cta: 'Nâng cấp Chuyên nghiệp',
      highlight: false,
    },
  ];

  const handleSelectTier = (tierObj) => {
    if (tierObj.tierKey === 'free') {
      if (typeof onSelectFree === 'function') onSelectFree();
      return;
    }
    const defaultCycle = billingCycle === 'biennial' ? 'biennial' : 'yearly';
    const meta = CYCLE_META[defaultCycle];
    const rawAmount = PLAN_PRICES[tierObj.tierKey]?.[defaultCycle] || 19000;
    setSelectedPlan({
      sku: `webapp_plan_${tierObj.tierKey}${meta.suffix}`,
      tierKey: tierObj.tierKey,
      isAddon: false,
      name: `Gói ${tierObj.name} — ${meta.label}`,
      shortName: tierObj.name,
      cycle: defaultCycle,
      amount: rawAmount,
      lead: tierObj.lead,
      bullets: tierObj.bullets,
      highlight: tierObj.highlight,
    });
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const handleSelectAddon = (addonKey, cycle = 'yearly') => {
    const cyc = cycle === 'monthly' ? 'monthly' : 'yearly';
    const isBranch = addonKey === 'addon_branch';
    const shortName = isBranch ? '+1 Chi nhánh phụ' : '+1 Nhân viên';
    const meta = CYCLE_META[cyc];
    const amount = PLAN_PRICES[addonKey]?.[cyc] || (isBranch ? 250000 : 150000);
    setBillingCycle(cyc);
    setSelectedPlan({
      sku: `webapp_${addonKey}_${cyc}`,
      tierKey: addonKey,
      isAddon: true,
      name: `${shortName} — ${meta.label}`,
      shortName,
      cycle: cyc,
      amount,
      lead: 'Mở rộng hạn mức trực tiếp trên gói đang dùng:',
      bullets: isBranch
        ? [
            'Thêm +1 chi nhánh / kho hàng vào không gian quản lý',
            'Áp dụng ngay sau khi quét VietQR thành công',
          ]
        : [
            'Thêm +1 tài khoản nhân viên đăng nhập riêng biệt',
            'Phân quyền màn hình & theo dõi thao tác ngay lập tức',
          ],
      highlight: false,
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
    const meta = CYCLE_META[nextCycle] || CYCLE_META.monthly;
    const nextAmount = PLAN_PRICES[tKey]?.[nextCycle] || selectedPlan.amount;
    const nextSku = selectedPlan.isAddon
      ? `webapp_${tKey}_${nextCycle}`
      : `webapp_plan_${tKey}${meta.suffix}`;
    const nextTitle = selectedPlan.isAddon
      ? `${selectedPlan.shortName} — ${meta.label}`
      : `Gói ${selectedPlan.shortName} — ${meta.label}`;
    setBillingCycle(nextCycle);
    setSelectedPlan((prev) =>
      prev
        ? {
            ...prev,
            sku: nextSku,
            name: nextTitle,
            cycle: nextCycle,
            amount: nextAmount,
          }
        : prev
    );
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // BƯỚC 2: THANH TOÁN VIETQR NGAY TRONG MODAL WEB APP
  if (selectedPlan) {
    const qrUrl = activeOrder
      ? `https://img.vietqr.io/image/${BANK_CODE}-${BANK_ACC}-compact2.png?amount=${activeOrder.amount}&addInfo=${encodeURIComponent(
          activeOrder.transfer_note || activeOrder.order_id
        )}&accountName=${encodeURIComponent(BANK_OWNER)}`
      : '';
    const tierPrices = PLAN_PRICES[selectedPlan.tierKey] || {
      monthly: selectedPlan.amount,
      yearly: selectedPlan.amount * 10,
      biennial: selectedPlan.amount * 19,
    };
    const monthlyBase12 = tierPrices.monthly * 12;
    const yearlySavings = Math.max(0, monthlyBase12 - tierPrices.yearly);
    const yearlyMonthlyEq = Math.round(tierPrices.yearly / 12);
    const monthlyBase24 = tierPrices.monthly * 24;
    const biennialSavings = Math.max(0, (tierPrices.biennial ? monthlyBase24 - tierPrices.biennial : 0));
    const biennialMonthlyEq = tierPrices.biennial ? Math.round(tierPrices.biennial / 24) : 0;
    const curCycle = selectedPlan.cycle || 'yearly';
    const curCycleBadge = (CYCLE_META[curCycle] || CYCLE_META.monthly).shortBadge;
    const displayAccountId = formatUserIdentity(user?.email || '');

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
            <span>Quay lại bảng giá</span>
          </button>
          <span className="text-xs font-light text-slate-900">
            Ngành áp dụng: <strong className="font-semibold text-slate-900">{industryLabel}</strong>
          </span>
        </div>

        {paidSuccess ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">{/* // semantic-status */}
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold font-heading text-slate-900">
                Kích hoạt thành công {selectedPlan.name}!
              </h3>
              <p className="text-xs font-light text-slate-900 mt-1.5 max-w-md mx-auto leading-relaxed">
                Hệ thống đã nâng cấp hạn mức cho tài khoản{' '}
                <strong className="font-semibold text-slate-900">{displayAccountId || user?.email}</strong> và đồng bộ ngay lập tức.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedPlan(null);
                setActiveOrder(null);
                if (typeof onSelectFree === 'function') onSelectFree();
              }}
              className="h-10 px-6 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
            >
              Bắt đầu làm việc ngay
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-heading text-slate-900">
                      Chọn chu kỳ thanh toán — {selectedPlan.isAddon ? selectedPlan.shortName : `Gói ${selectedPlan.shortName}`}
                    </h3>
                    <p className="text-xs font-light text-slate-900 mt-0.5">
                      Đổi chu kỳ bất cứ lúc nào, toàn bộ dữ liệu được bảo toàn.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    {curCycleBadge}
                  </span>
                </div>

                <div className={`grid grid-cols-1 ${selectedPlan.isAddon ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3`}>
                  <button
                    type="button"
                    onClick={() => handleSwitchCycle('monthly')}
                    className={`text-left rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 ${
                      curCycle === 'monthly'
                        ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-xs font-bold font-heading text-slate-900">1 tháng</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          curCycle === 'monthly' ? 'bg-[var(--fdl-primary)] text-white' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        Linh hoạt
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-lg font-bold font-heading tracking-tight tabular-nums text-slate-900">
                          {formatVnd(tierPrices.monthly)}
                        </span>
                        <span className="text-[11px] font-light text-slate-900">/ tháng</span>
                      </div>
                      <div className="text-[11px] font-light text-slate-900 mt-1">Gia hạn từng tháng</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSwitchCycle('yearly')}
                    className={`text-left rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 ${
                      curCycle === 'yearly'
                        ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-xs font-bold font-heading text-slate-900">1 năm</span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-bold">
                        Đề xuất • -2 th
                      </span>
                    </div>
                    <div>
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-lg font-bold font-heading tracking-tight tabular-nums text-slate-900">
                          {formatVnd(tierPrices.yearly)}
                        </span>
                        <span className="text-[11px] text-slate-400 line-through tabular-nums">
                          {formatVnd(monthlyBase12)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--fdl-primary-text)] font-medium mt-1">
                        ~{formatVnd(yearlyMonthlyEq)}/th • Tiết kiệm {formatVnd(yearlySavings)}
                      </div>
                    </div>
                  </button>

                  {!selectedPlan.isAddon && (
                    <button
                      type="button"
                      onClick={() => handleSwitchCycle('biennial')}
                      className={`text-left rounded-xl border p-3.5 transition flex flex-col justify-between gap-2.5 ${
                        curCycle === 'biennial'
                          ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <span className="text-xs font-bold font-heading text-slate-900">2 năm</span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold">
                          Tặng 5 tháng
                        </span>
                      </div>
                      <div>
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-lg font-bold font-heading tracking-tight tabular-nums text-slate-900">
                            {formatVnd(tierPrices.biennial)}
                          </span>
                          <span className="text-[11px] text-slate-400 line-through tabular-nums">
                            {formatVnd(monthlyBase24)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--fdl-primary-text)] font-medium mt-1">
                          ~{formatVnd(biennialMonthlyEq)}/th • Tiết kiệm {formatVnd(biennialSavings)}
                        </div>
                      </div>
                    </button>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBenefitsExpanded((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)] py-1"
                  >
                    <span>
                      Quyền lợi nổi bật — {selectedPlan.isAddon ? selectedPlan.shortName : `Gói ${selectedPlan.shortName}`}
                    </span>
                    {benefitsExpanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                  </button>
                  {benefitsExpanded && (
                    <div className="mt-2.5 space-y-2 text-xs text-slate-800">
                      {selectedPlan.lead && (
                        <div className="text-[11px] font-light text-slate-900">{selectedPlan.lead}</div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {selectedPlan.bullets.map((b, i) => {
                          const text = typeof b === 'string' ? b : b.sub ? `${b.main} — ${b.sub}` : b.main;
                          return (
                            <div key={i} className="flex items-start gap-2 leading-snug">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                              <span>{text}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 text-[11px] font-light text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                  <span>Tự động kích hoạt sau 3–10 giây khi quét VietQR thành công.</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold font-heading text-slate-900">
                        Mẫu Google Sheets Sổ Quỹ, Kho &amp; Nhân sự
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                        Dùng trọn đời
                      </span>
                    </div>
                    <p className="text-xs font-light text-slate-900 leading-relaxed">
                      Cần file quản lý độc lập để đối chiếu sổ sách, KPI hoặc báo cáo? Mua 1 lần dùng trọn đời, không cần cài đặt phức tạp.
                    </p>
                  </div>
                </div>
                <a
                  href="/ecom"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <span>Khám phá kho mẫu /ecom</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900">Chi tiết hóa đơn</h3>
                  <p className="text-[11px] font-light text-slate-900 mt-0.5">Kích hoạt tự động trên tài khoản của bạn</p>
                </div>
                {activeOrder && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    Chờ thanh toán
                  </span>
                )}
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Dịch vụ</span>
                  <span className="font-semibold text-slate-900">
                    {selectedPlan.isAddon ? selectedPlan.shortName : `Gói ${selectedPlan.shortName}`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Chu kỳ</span>
                  <span className="font-semibold text-slate-900">
                    {curCycle === 'biennial' ? '2 năm (24 tháng)' : curCycle === 'yearly' ? '1 năm (12 tháng)' : '1 tháng'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Ngành áp dụng</span>
                  <span className="font-semibold text-slate-900">{industryLabel}</span>
                </div>
                {curCycle === 'yearly' && yearlySavings > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">Tiết kiệm (tặng 2 tháng)</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">-{formatVnd(yearlySavings)}</span>
                  </div>
                )}
                {curCycle === 'biennial' && biennialSavings > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">Tiết kiệm (tặng 5 tháng)</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">-{formatVnd(biennialSavings)}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">Tổng thanh toán</span>
                  <span className="text-xl font-bold font-heading text-slate-900 tabular-nums">
                    {formatVnd(selectedPlan.amount)}
                  </span>
                </div>
              </div>

              {!user ? (
                <div className="pt-3 border-t border-slate-100 text-center space-y-3">
                  <div className="text-xs font-semibold text-slate-900">Đăng nhập để gắn gói vào tài khoản</div>
                  <p className="text-xs font-light text-slate-900 leading-relaxed">
                    Gói cước sẽ được kích hoạt trực tiếp trên tài khoản của bạn để đồng bộ dữ liệu trên mọi thiết bị.
                  </p>
                  <button
                    type="button"
                    onClick={() => typeof onRequireLogin === 'function' && onRequireLogin()}
                    className="w-full h-10 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Đăng nhập ngay</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : !activeOrder ? (
                <div className="pt-3 border-t border-slate-100 space-y-3.5">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-900 mb-1">Tài khoản nhận quyền sử dụng</label>
                      <input
                        type="text"
                        readOnly
                        value={displayAccountId || user.email || ''}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-900 mb-1">Số điện thoại / Zalo hỗ trợ (tùy chọn)</label>
                      <input
                        type="tel"
                        placeholder="0938134576"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                  {orderError && (
                    <div className="border-l-2 border-rose-600 pl-2.5 py-1 text-xs text-rose-700">
                      {orderError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={creatingOrder}
                    onClick={handleCreateInAppOrder}
                    className="w-full h-11 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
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
                    <div className="text-[11px] font-light text-slate-900 mt-0.5">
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
                      <span className="font-light text-slate-900">Ngân hàng</span>
                      <span className="font-semibold text-slate-900">{BANK_NAME}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="font-light text-slate-900">Chủ tài khoản</span>
                      <span className="font-semibold text-slate-900">{BANK_OWNER}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="font-light text-slate-900">Số tài khoản</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('acc', BANK_ACC)}
                        className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-900 hover:text-[var(--fdl-primary-text)]"
                      >
                        <span>{BANK_ACC}</span>
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <span className="font-light text-slate-900">Số tiền</span>
                      <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(activeOrder.amount)}</span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="font-light text-slate-900">Nội dung CK</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('note', activeOrder.transfer_note || activeOrder.order_id)}
                        className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--fdl-primary-text)] hover:opacity-80"
                      >
                        <span>{activeOrder.transfer_note || activeOrder.order_id}</span>
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {copiedField && (
                      <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] text-right">Đã sao chép vào bộ nhớ tạm</div>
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

  const resolvedUsage = usage || (
    productsCount !== undefined ||
    monthlyOrdersCount !== undefined ||
    staffCount !== undefined ||
    branchesCount !== undefined
      ? {
          productsCount: productsCount ?? 0,
          monthlyOrdersCount: monthlyOrdersCount ?? 0,
          staffCount: staffCount ?? 0,
          branchesCount: branchesCount ?? 1,
        }
      : null
  );

  const meterItems = resolvedUsage
    ? [
        {
          label: 'Sản phẩm',
          used: Number(resolvedUsage.productsCount ?? resolvedUsage.products ?? 0),
          max: Number(effectiveLimits?.maxProducts ?? 100),
        },
        {
          label: 'Đơn hàng / tháng',
          used: Number(resolvedUsage.monthlyOrdersCount ?? resolvedUsage.monthlyOrders ?? resolvedUsage.ordersCount ?? 0),
          max: Number(effectiveLimits?.monthlyOrders ?? 300),
        },
        {
          label: 'Nhân sự đăng nhập',
          used: Number(resolvedUsage.staffCount ?? resolvedUsage.staff ?? 0),
          max: Number(effectiveLimits?.maxStaff ?? 0),
          zeroNote:
            Number(effectiveLimits?.maxStaff ?? 0) === 0
              ? 'Gói Miễn phí chỉ gồm 1 Chủ tiệm'
              : '',
        },
        {
          label: 'Chi nhánh',
          used: Number(resolvedUsage.branchesCount ?? resolvedUsage.branches ?? 1),
          max: Number(effectiveLimits?.maxBranches ?? 1),
        },
      ]
    : [];

  const extraBranchesCount = Math.max(0, Number(entitlement?.extraBranches || 0));
  const extraStaffCount = Math.max(0, Number(entitlement?.extraStaff || 0));

  // BƯỚC 1: BẢNG GIÁ SAPO-STYLE + METERING + BẢNG SO SÁNH ACCORDION + ADD-ONS
  return (
    <div className="w-full space-y-8">
      {/* 1. 4 CỘT BẢNG GIÁ SAPO-STYLE */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-0.5">
          <div className="text-xs font-light text-slate-900">
            Mở đủ 8 phân hệ lõi ở mọi gói • Đổi gói giữ nguyên 100% dữ liệu cửa hàng
          </div>
          {normCur ? (
            <div className="text-xs font-light text-slate-900">
              Gói hiện tại:{' '}
              <strong className="font-semibold text-slate-900">{getTierDisplayName(normCur)}</strong>
            </div>
          ) : null}
        </div>

        <div className="rounded-xl bg-white p-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 border border-slate-200/80">
          {tiers.map((t) => {
            const isCurrent =
              normCur === t.tierKey ||
              (normCur === 'starter' && t.tierKey === 'plus') ||
              (normCur === 'lifetime_plus' && t.tierKey === 'plus') ||
              ((normCur === 'lifetime' || normCur === 'lifetime_pro') && t.tierKey === 'pro');
            const isHighlight = t.highlight;
            return (
              <div
                key={t.tierKey}
                className={`p-4 rounded-xl flex flex-col bg-white border ${
                  isHighlight
                    ? 'border-[var(--fdl-primary)] ring-1 ring-[var(--fdl-primary)] shadow-[0_12px_28px_-16px_rgba(15,23,42,0.14)]'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col md:min-h-[214px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold text-slate-900 font-heading tracking-tight">
                      {t.name}
                    </span>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)] shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                        Đang dùng
                      </span>
                    ) : t.badge ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-bold shrink-0">
                        {t.badge}
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1.5 text-xs font-light leading-snug text-slate-900">{t.desc}</p>

                  <div className="mt-4 space-y-0.5">
                    {t.regularMonthlyPrice ? (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-400 line-through tabular-nums">
                            {t.regularMonthlyPrice}
                          </span>
                          <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">
                            Khi mua từ 1 năm
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 pt-0.5">
                          <span className="text-2xl font-bold tracking-tight tabular-nums leading-none text-slate-900 font-heading">
                            {t.effectiveMonthlyPrice}
                          </span>
                          <span className="text-xs font-light text-slate-900">{t.unit}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-[11px] font-light text-slate-900">
                          Sử dụng không giới hạn ngày
                        </div>
                        <div className="flex items-baseline gap-1 pt-0.5">
                          <span className="text-2xl font-bold tracking-tight tabular-nums leading-none text-slate-900 font-heading">
                            {t.effectiveMonthlyPrice}
                          </span>
                          <span className="text-xs font-light text-slate-900">{t.unit}</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="mt-4 md:mt-auto pt-3">
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => handleSelectTier(t)}
                      className={`w-full h-10 rounded-lg text-xs font-semibold transition inline-flex items-center justify-center ${
                        isCurrent
                          ? 'bg-slate-100 text-slate-400 cursor-default'
                          : isHighlight
                          ? 'bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white'
                          : 'bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] border border-slate-300 hover:border-[var(--fdl-primary)]'
                      }`}
                    >
                      <span>{isCurrent ? 'Gói hiện tại' : t.cta}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex-1 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-900 leading-snug">{t.lead}</div>
                  <ul className="space-y-2 text-slate-800">
                    {t.bullets.map((line, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-snug">
                        <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-0.5 text-[11px] font-light text-slate-900">
          <span>Thanh toán VietQR kích hoạt tự động trong 3–10 giây • Hỗ trợ 0938.134.576</span>
          <span>Đơn vị: VNĐ • Giá đã bao gồm cập nhật tính năng mới</span>
        </div>
      </div>

      {/* 2. USAGE METERING STRIP (HIỂN THỊ KHI CÓ DỮ LIỆU WORKSPACE) */}
      {meterItems.length > 0 && (
        <section className="space-y-3" aria-label="Mức sử dụng hiện tại">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold font-heading text-slate-900">
                Mức sử dụng thực tế của cửa hàng
              </h3>
              <p className="text-xs font-light text-slate-900 mt-0.5">
                Đang áp dụng hạn mức gói <strong className="font-semibold text-slate-900">{getTierDisplayName(normCur || 'free')}</strong>
                {entitlement?.grandfathering ? ' (Bảo lưu hạn mức cũ)' : ''}
                {extraBranchesCount > 0 ? ` • +${extraBranchesCount} chi nhánh mở rộng` : ''}
                {extraStaffCount > 0 ? ` • +${extraStaffCount} nhân viên mở rộng` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {meterItems.map((m) => {
              const isUnlimited = m.max === -1;
              const pct = isUnlimited
                ? 15
                : m.max > 0
                ? Math.min(100, Math.round((m.used / m.max) * 100))
                : m.used > 0
                ? 100
                : 0;
              const barColor =
                !isUnlimited && pct >= 100
                  ? 'bg-rose-500'
                  : !isUnlimited && pct >= 85
                  ? 'bg-amber-500'
                  : 'bg-[var(--fdl-primary)]';

              return (
                <div key={m.label} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-900 truncate">{m.label}</span>
                    <span className="font-semibold tabular-nums text-slate-900 whitespace-nowrap shrink-0">
                      {m.used.toLocaleString('vi-VN')} / {isUnlimited ? '∞' : m.max === 0 ? '0 NV' : m.max.toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-sm transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                  {m.zeroNote && (
                    <div className="text-[11px] font-light text-slate-900 leading-tight">{m.zeroNote}</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. BẢNG SO SÁNH CHI TIẾT VỚI ACCORDION THEO NGHIỆP VỤ */}
      <section className="space-y-3" aria-label="Bảng so sánh chi tiết các gói">
        <div>
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">
            So sánh chi tiết quyền lợi theo nghiệp vụ
          </h3>
          <p className="text-xs font-light text-slate-900 mt-0.5">
            Bấm vào từng nhóm nghiệp vụ để thu gọn hoặc mở rộng đối chiếu.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="sticky top-0 z-10 bg-white px-3.5 py-3 text-xs font-semibold text-slate-700 w-[36%]">
                  Tính năng &amp; Hạn mức
                </th>
                <th className="sticky top-0 z-10 bg-white px-3.5 py-3 text-xs font-semibold text-slate-700 text-center w-[16%]">
                  Miễn phí
                </th>
                <th className="sticky top-0 z-10 bg-white px-3.5 py-3 text-xs font-semibold text-slate-700 text-center w-[16%]">
                  Cơ bản
                </th>
                <th className="sticky top-0 z-10 bg-white px-3.5 py-3 text-xs font-semibold text-[var(--fdl-primary-text)] text-center w-[16%]">
                  Nâng cao
                </th>
                <th className="sticky top-0 z-10 bg-white px-3.5 py-3 text-xs font-semibold text-slate-900 text-center w-[16%]">
                  Chuyên nghiệp
                </th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON_GROUPS.map((group) => {
                const isOpen = openGroups[group.id] !== false;
                return (
                  <React.Fragment key={group.id}>
                    <tr className="bg-slate-50/80 border-b border-slate-200">
                      <td colSpan={5} className="p-0">
                        <button
                          type="button"
                          onClick={() => toggleGroup(group.id)}
                          aria-expanded={isOpen}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)] transition"
                        >
                          <span>{group.title}</span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isOpen &&
                      group.rows.map((row) => (
                        <tr
                          key={row.label}
                          className="group align-middle hover:bg-slate-50 [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                        >
                          <td className="px-3.5 py-2.5 text-xs text-slate-800">{row.label}</td>
                          <td className="px-3.5 py-2.5 text-center">{renderComparisonCell(row.free)}</td>
                          <td className="px-3.5 py-2.5 text-center">{renderComparisonCell(row.go)}</td>
                          <td className="px-3.5 py-2.5 text-center">{renderComparisonCell(row.plus, true)}</td>
                          <td className="px-3.5 py-2.5 text-center">{renderComparisonCell(row.pro)}</td>
                        </tr>
                      ))}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. ADD-ONS GRID & KHO MẪU /ECOM */}
      <section className="space-y-3" aria-label="Tiện ích mở rộng và kho mẫu">
        <div>
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">
            Mở rộng linh hoạt theo nhu cầu
          </h3>
          <p className="text-xs font-light text-slate-900 mt-0.5">
            Chỉ mua thêm đúng tài nguyên cần dùng mà không cần đổi sang gói cao hơn nếu chưa cần thiết.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Add-on +1 Chi nhánh */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">+1 Chi nhánh phụ</div>
                  <div className="text-[11px] font-light text-slate-900">25.000đ/tháng • 250.000đ/năm</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Mở thêm 1 điểm bán hoặc kho hàng tập trung trên cùng tài khoản quản lý.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectAddon('addon_branch', 'monthly')}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                25.000đ/tháng
              </button>
              <button
                type="button"
                onClick={() => handleSelectAddon('addon_branch', 'yearly')}
                className="h-9 px-2.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
              >
                250.000đ/năm
              </button>
            </div>
          </div>

          {/* Add-on +1 Nhân viên */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">+1 Nhân viên</div>
                  <div className="text-[11px] font-light text-slate-900">15.000đ/tháng • 150.000đ/năm</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Cấp thêm 1 tài khoản đăng nhập cho thu ngân hoặc nhân viên kho bán hàng.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectAddon('addon_staff', 'monthly')}
                className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                15.000đ/tháng
              </button>
              <button
                type="button"
                onClick={() => handleSelectAddon('addon_staff', 'yearly')}
                className="h-9 px-2.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
              >
                150.000đ/năm
              </button>
            </div>
          </div>

          {/* Link sang kho mẫu /ecom */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">Kho mẫu Google Sheets</div>
                  <div className="text-[11px] font-light text-slate-900">Mua 1 lần • Dùng trọn đời</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Bộ template Sổ Quỹ, Kho hàng, Nhân sự và Checklist SOP chuẩn chỉnh tại /ecom.
              </p>
            </div>
            <a
              href="/ecom"
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
            >
              <span>Xem kho mẫu /ecom</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
