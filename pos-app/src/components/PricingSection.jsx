import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  Sparkles,
  UserCog,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  calculateSubscriptionMonths,
  formatUserIdentity,
  getPlanExpiryMeta,
} from '../services/quota';
import { translateAppError } from '../services/errorMessages';
import AnimatedNumber from './AnimatedNumber.jsx';

const BANK_CODE = 'TPB';
const BANK_NAME = 'TPBank';
const BANK_ACC = '59215112002';
const BANK_OWNER = 'HUYNH KIEN CAM';

const MONTHLY_UNIT_PRICES = {
  go: 29000,
  plus: 49000,
  pro: 99000,
  addon_branch: 29000,
  addon_warehouse: 19000,
  addon_manager: 15000,
  addon_staff: 9000,
};

const PLAN_PRICES = {
  go: { '3month': 87000, '6month': 174000, yearly: 348000 },
  plus: { '3month': 147000, '6month': 294000, yearly: 588000 },
  pro: { '3month': 297000, '6month': 594000, yearly: 1188000 },
  addon_branch: { '3month': 87000, '6month': 174000, yearly: 348000 },
  addon_warehouse: { '3month': 57000, '6month': 114000, yearly: 228000 },
  addon_manager: { '3month': 45000, '6month': 90000, yearly: 180000 },
  addon_staff: { '3month': 27000, '6month': 54000, yearly: 108000 },
};

const BILLING_CYCLES = [
  {
    id: '3month',
    suffix: '_3month',
    label: '3 tháng',
    shortLabel: '3 tháng',
    bonusNote: 'Chu kỳ chuẩn',
    durationLabel: '90 ngày',
    paidMonths: 3,
    bonusMonths: 0,
    totalMonths: 3,
  },
  {
    id: '6month',
    suffix: '_6month',
    label: '6 tháng — Tặng +1 tháng = 7 tháng',
    shortLabel: '6 tháng (+1 tháng)',
    bonusNote: 'Tặng +1 tháng = 7 tháng',
    durationLabel: '210 ngày',
    paidMonths: 6,
    bonusMonths: 1,
    totalMonths: 7,
  },
  {
    id: 'yearly',
    suffix: '_yearly',
    label: '12 tháng — Tặng +2 tháng = 14 tháng',
    shortLabel: '12 tháng (+2 tháng)',
    bonusNote: 'Tặng +2 tháng = 14 tháng',
    durationLabel: '420 ngày',
    paidMonths: 12,
    bonusMonths: 2,
    totalMonths: 14,
  },
];

const CYCLE_MAP = Object.fromEntries(BILLING_CYCLES.map((c) => [c.id, c]));

const HARDWARE_CATEGORIES = [
  { id: 'all', label: 'Tất cả' },
  { id: 'printer', label: 'Máy in hóa đơn & tem' },
  { id: 'scanner', label: 'Đầu đọc mã vạch' },
  { id: 'drawer', label: 'Ngăn kéo đựng tiền' },
  { id: 'pos_terminal', label: 'Máy POS & Giá đỡ' },
  { id: 'paper', label: 'Giấy in & Phụ kiện' },
  { id: 'other', label: 'Thiết bị khác' },
];

const TIER_CATALOG = [
  {
    id: 'free',
    tierKey: 'free',
    name: 'Miễn phí',
    badge: '',
    desc: 'Bắt đầu gọn nhẹ cho tiệm mới mở',
    monthlyPrice: '0đ',
    unit: '/ tháng',
    lead: 'Gói Miễn phí bao gồm:',
    bullets: [
      '1.500 đơn/tháng • 200 sản phẩm & nguyên liệu',
      '1 Nhân viên • 1 Chi nhánh • 1 Kho',
      'Chủ tối đa 3 máy • Nhân viên 1 máy/tài khoản',
      'Lịch sử lưu trữ & tra cứu 30 ngày gần nhất',
      'Bán hàng, giữ đơn, tạo mã VietQR & in hóa đơn',
      'Quản lý kho, công nợ, Sổ thu chi & 30 lượt xuất Excel/tháng',
    ],
    cta: 'Tiếp tục dùng 0đ',
    highlight: false,
  },
  {
    id: 'go',
    tierKey: 'go',
    name: 'Cơ bản',
    badge: '',
    desc: 'Bán hàng & kiểm kho ổn định mỗi ngày',
    monthlyPrice: '29.000đ',
    unit: '/tháng',
    lead: 'Tất cả quyền lợi của gói Miễn phí, cùng với:',
    bullets: [
      '4.000 đơn/tháng • 600 sản phẩm & nguyên liệu',
      '4 Nhân viên • 1 Chi nhánh • 1 Kho',
      'Chủ tối đa 4 máy • Nhân viên 1 máy/tài khoản',
      'Lịch sử lưu trữ & tra cứu 90 ngày gần nhất',
      'Mở & chốt ca, xếp ca, chấm công & tính lương tự động',
      'Khuyến mãi, công nợ & 80 lượt xuất Excel/tháng',
    ],
    cta: 'Đăng ký gói Cơ bản',
    highlight: false,
  },
  {
    id: 'plus',
    tierKey: 'plus',
    name: 'Nâng cao',
    badge: 'Phổ biến nhất',
    desc: 'Bán đa kênh, giao hàng & phân quyền nhân viên',
    monthlyPrice: '49.000đ',
    unit: '/tháng',
    lead: 'Tất cả quyền lợi của gói Cơ bản, cùng với:',
    bullets: [
      '8.000 đơn/tháng • 2.000 sản phẩm & nguyên liệu',
      '4 Quản lý + 10 Nhân viên • 1 Chi nhánh • 2 Kho',
      'Chủ tối đa 4 máy • Nhân viên 1 máy/tài khoản',
      'Lịch sử lưu trữ & tra cứu 12 tháng gần nhất',
      'Kết nối đơn vị vận chuyển, đối soát thu hộ (COD) & phân quyền chi tiết',
      'Trừ kho nguyên liệu, đặt lịch hẹn, tích điểm & 200 lượt xuất Excel/tháng',
    ],
    cta: 'Đăng ký gói Nâng cao',
    highlight: true,
  },
  {
    id: 'pro',
    tierKey: 'pro',
    name: 'Chuyên nghiệp',
    badge: '',
    desc: 'Dành cho Chuỗi hệ thống & Đội ngũ vận hành lớn',
    monthlyPrice: '99.000đ',
    unit: '/tháng',
    lead: 'Tất cả quyền lợi của gói Nâng cao, cùng với:',
    bullets: [
      '20.000 đơn/tháng • 5.000 sản phẩm & nguyên liệu',
      '8 Quản lý + 30 Nhân viên • 2 Chi nhánh • 3 Kho',
      'Chủ tối đa 4 máy • Nhân viên 1 máy/tài khoản',
      'Lịch sử lưu trữ & tra cứu toàn thời gian',
      'Mở thêm nhiều Chi nhánh & Kho cho chuỗi',
      'Chấm công đúng vị trí quán, lịch sử thao tác & Xuất Excel không giới hạn',
    ],
    cta: 'Đăng ký gói Chuyên nghiệp',
    highlight: false,
  },
];

const COMPARISON_GROUPS = [
  {
    id: 'sales',
    title: 'Bán hàng & Hóa đơn',
    rows: [
      { label: 'Số đơn hàng mỗi tháng', free: '1.500 đơn', go: '4.000 đơn', plus: '8.000 đơn', pro: '20.000 đơn' },
      { label: 'Quầy POS bán hàng 0 giây & tạo mã VietQR', free: true, go: true, plus: true, pro: true },
      { label: 'In hóa đơn K58 / K80 / A5 / A4 & RawBT', free: true, go: true, plus: true, pro: true },
      { label: 'Màn hình bếp / pha chế & Đặt món qua mã QR', free: true, go: true, plus: true, pro: true },
      { label: 'Lịch hẹn theo giờ & Thẻ liệu trình nhiều buổi', free: true, go: true, plus: true, pro: true },
      { label: 'Giữ nhiều hóa đơn & Bán giao hàng COD', free: true, go: true, plus: true, pro: true },
      { label: 'Kết nối đơn vị vận chuyển & Đối soát thu hộ (COD)', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'inventory',
    title: 'Kho hàng & Định lượng',
    rows: [
      { label: 'Số sản phẩm & nguyên liệu', free: '200 mã', go: '600 mã', plus: '2.000 mã', pro: '5.000 mã' },
      { label: 'Cảnh báo sắp hết hàng & Nhập hàng nhà cung cấp', free: true, go: true, plus: true, pro: true },
      { label: 'Tự trừ nguyên liệu theo công thức món', free: true, go: true, plus: true, pro: true },
      { label: 'Lệnh sản xuất / đóng gói combo', free: true, go: true, plus: true, pro: true },
      { label: 'Quản lý lô, hạn sử dụng & Phiếu bảo hành', free: true, go: true, plus: true, pro: true },
      { label: 'Chuyển hàng giữa các kho & chi nhánh', free: true, go: true, plus: true, pro: true },
    ],
  },
  {
    id: 'hr',
    title: 'Nhân sự & Phân quyền',
    rows: [
      { label: 'Tài khoản nhân sự đăng nhập riêng', free: '1 Nhân viên', go: '4 Nhân viên', plus: '4 Quản lý + 10 Nhân viên', pro: '8 Quản lý + 30 Nhân viên' },
      { label: 'Thiết bị đồng thời theo tài khoản', free: 'Chủ 3 máy • Nhân viên 1 máy', go: 'Chủ 4 máy • Nhân viên 1 máy', plus: 'Chủ 4 máy • Nhân viên 1 máy', pro: 'Chủ 4 máy • Nhân viên 1 máy' },
      { label: 'Xếp lịch ca tuần, chấm công & tính lương', free: true, go: true, plus: true, pro: true },
      { label: 'Phân quyền chi tiết từng nhân viên', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'reports',
    title: 'Chi nhánh, Kho & Bảo mật',
    rows: [
      { label: 'Số chi nhánh & kho hàng mặc định', free: '1 Chi nhánh • 1 Kho', go: '1 Chi nhánh • 1 Kho', plus: '1 Chi nhánh • 2 Kho', pro: '2 Chi nhánh • 3 Kho' },
      { label: 'Thời gian lưu trữ & tra cứu lịch sử', free: '30 ngày', go: '90 ngày', plus: '12 tháng', pro: 'Toàn thời gian' },
      { label: 'Sổ Thu – Chi, Công nợ & Báo cáo Lời / Lỗ', free: true, go: true, plus: true, pro: true },
      { label: 'Xuất Excel & báo cáo nâng cao', free: '30 lượt/tháng', go: '80 lượt/tháng', plus: '200 lượt/tháng', pro: 'Không giới hạn' },
      { label: 'Chấm công đúng vị trí quán & Lịch sử thao tác', free: false, go: false, plus: false, pro: true },
    ],
  },
];

function formatVnd(n) {
  return `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
}

function isValidRealEmail(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (!clean || clean.endsWith('@phone.filedilam.vn')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

function isSafeHttpUrl(url) {
  return /^https?:\/\//i.test(String(url || '').trim());
}

function resolveAddonBaseTier(currentTier = '') {
  const norm = String(currentTier || '').trim().toLowerCase();
  if (norm === 'go') return 'go';
  if (norm === 'pro' || norm === 'lifetime' || norm === 'lifetime_pro') return 'pro';
  if (norm === 'plus' || norm === 'starter' || norm === 'lifetime_plus') return 'plus';
  return 'plus';
}

function parseInitialPlanSelection(rawPlanId, currentTier = '') {
  const rawClean = String(rawPlanId || '').trim().toLowerCase();
  const clean = rawClean.startsWith('renew_') ? rawClean.slice(6) : rawClean;
  if (!clean) {
    return {
      active: false,
      isRenew: false,
      tierKey: '',
      cycle: '6month',
      addonBranch: 0,
      addonWarehouse: 0,
      addonManager: 0,
      addonStaff: 0,
    };
  }
  const isRenew = rawClean.startsWith('renew_');
  const parseCycle = (str) => {
    if (str.includes('3month')) return '3month';
    if (str.includes('6month')) return '6month';
    if (str.includes('yearly') || str.includes('2year')) return 'yearly';
    return '6month';
  };
  const cyc = parseCycle(clean);
  if (clean.startsWith('addon_branch') || clean.startsWith('webapp_addon_branch')) {
    return { active: true, isRenew: false, tierKey: resolveAddonBaseTier(currentTier), cycle: cyc, addonBranch: 1, addonWarehouse: 0, addonManager: 0, addonStaff: 0 };
  }
  if (clean.startsWith('addon_warehouse') || clean.startsWith('webapp_addon_warehouse')) {
    return { active: true, isRenew: false, tierKey: resolveAddonBaseTier(currentTier), cycle: cyc, addonBranch: 0, addonWarehouse: 1, addonManager: 0, addonStaff: 0 };
  }
  if (clean.startsWith('addon_manager') || clean.startsWith('webapp_addon_manager')) {
    return { active: true, isRenew: false, tierKey: resolveAddonBaseTier(currentTier), cycle: cyc, addonBranch: 0, addonWarehouse: 0, addonManager: 1, addonStaff: 0 };
  }
  if (clean.startsWith('addon_staff') || clean.startsWith('webapp_addon_staff')) {
    return { active: true, isRenew: false, tierKey: resolveAddonBaseTier(currentTier), cycle: cyc, addonBranch: 0, addonWarehouse: 0, addonManager: 0, addonStaff: 1 };
  }
  const m = clean.match(/^(?:webapp_plan_)?(go|plus|pro)(?:_3month|_6month|_yearly|_2year)?$/);
  if (m) {
    return { active: true, isRenew, tierKey: m[1], cycle: cyc, addonBranch: 0, addonWarehouse: 0, addonManager: 0, addonStaff: 0 };
  }
  return { active: false, isRenew: false, tierKey: '', cycle: '6month', addonBranch: 0, addonWarehouse: 0, addonManager: 0, addonStaff: 0 };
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

function HardwareAffiliateSection({
  items = [],
  onOpenModal,
}) {
  if (!items || items.length === 0) return null;
  const previewItems = items.slice(0, 4);

  return (
    <section className="space-y-3 pt-2 border-t border-slate-100" aria-label="Thiết bị bán hàng tương thích">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">
            Thiết bị bán hàng tương thích
          </h3>
          <p className="text-xs font-light text-slate-900 mt-0.5">
            Máy in nhiệt K58/K80, đầu đọc mã vạch và ngăn kéo tiền tương thích trực tiếp với File Đi Làm.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModal}
          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:border-[var(--fdl-primary)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1 transition shrink-0"
        >
          <span>Xem thêm {items.length} thiết bị</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {previewItems.map((it) => {
          const safeUrl = String(it.affiliateUrl || '').trim();
          const hasImg = isSafeHttpUrl(it.imageUrl);
          return (
            <div
              key={it.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-start gap-2.5">
                  {hasImg ? (
                    <img
                      src={String(it.imageUrl).trim()}
                      alt={it.name}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    {it.badge && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                        {it.badge}
                      </span>
                    )}
                    <div className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                      {it.name}
                    </div>
                  </div>
                </div>
                {it.description && (
                  <p className="text-[11px] font-light text-slate-900 line-clamp-2 leading-relaxed">
                    {it.description}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs font-bold font-heading text-slate-900 tabular-nums">
                  {Number(it.price) > 0 ? formatVnd(it.price) : 'Xem giá'}
                </span>
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition shrink-0"
                >
                  <span>Đặt mua</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function PricingSection({
  currentTier = '',
  industryId = '',
  initialPlanId = '',
  initialPlanSeq = 0,
  user = null,
  wsId = '',
  workspace = null,
  linkedEmailStatus = null,
  onSendEmailVerification = null,
  coreVersion = 'v2.1.0',
  industryVersion = 'v2.1.0',
  entitlement = null,
  limits: limitsProp = null,
  usage = null,
  productsCount,
  monthlyOrdersCount,
  staffCount,
  devicesCount,
  branchesCount,
  warehousesCount,
  proActionsCount,
  hasPriorPaidBaseOrder = false,
  firstTimeBonusMonths = 1,
  autoCheckout = false,
  renewMode = false,
  onSelectFree,
  onRequireLogin,
  onUpgradeSuccess,
  onCheckoutStepChange,
}) {
  const initialParsed = useMemo(() => parseInitialPlanSelection(initialPlanId, currentTier), [initialPlanId, currentTier]);

  const [inCheckoutStep, setInCheckoutStep] = useState(initialParsed.active);
  const [checkoutSubStep, setCheckoutSubStep] = useState('order');
  const [selectedTierKey, setSelectedTierKey] = useState(initialParsed.tierKey);
  const [billingCycle, setBillingCycle] = useState(initialParsed.cycle);
  const [addonBranchQty, setAddonBranchQty] = useState(initialParsed.addonBranch);
  const [addonWarehouseQty, setAddonWarehouseQty] = useState(initialParsed.addonWarehouse);
  const [addonManagerQty, setAddonManagerQty] = useState(initialParsed.addonManager);
  const [addonStaffQty, setAddonStaffQty] = useState(initialParsed.addonStaff);
  const [manualBankOpen, setManualBankOpen] = useState(false);
  const autoTriggeredSeqRef = useRef('');

  useEffect(() => {
    onCheckoutStepChange?.(Boolean(inCheckoutStep));
  }, [inCheckoutStep, onCheckoutStepChange]);

  useEffect(() => {
    if (!initialPlanId) return;
    const parsed = parseInitialPlanSelection(initialPlanId, currentTier);
    if (!parsed.active) return;
    setInCheckoutStep(true);
    setCheckoutSubStep('order');
    setSelectedTierKey(parsed.tierKey);
    setBillingCycle(parsed.cycle);
    setAddonBranchQty(parsed.addonBranch);
    setAddonWarehouseQty(parsed.addonWarehouse);
    setAddonManagerQty(parsed.addonManager);
    setAddonStaffQty(parsed.addonStaff);
    setManualBankOpen(false);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  }, [initialPlanId, initialPlanSeq, currentTier]);

  const resolvedEmail = (() => {
    const candidates = [
      linkedEmailStatus?.email,
      workspace?.ownerProfile?.linkedEmail,
      entitlement?.linkedEmail,
      user?.email,
    ];
    for (const c of candidates) {
      const clean = String(c || '').trim().toLowerCase();
      if (isValidRealEmail(clean)) return clean;
    }
    return '';
  })();

  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState(resolvedEmail);
  const [savedEmail, setSavedEmail] = useState('');
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [activeOrder, setActiveOrder] = useState(null);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [copiedField, setCopiedField] = useState('');
  const [benefitsExpanded, setBenefitsExpanded] = useState(false);
  const [openGroups, setOpenGroups] = useState({
    sales: true,
    inventory: true,
    hr: true,
    reports: true,
  });

  // Hardware affiliates state (webapp_catalog/hardware_affiliates)
  const [hardwareItems, setHardwareItems] = useState([]);
  const [hardwareModalOpen, setHardwareModalOpen] = useState(false);
  const [hardwareSearch, setHardwareSearch] = useState('');
  const [hardwareCat, setHardwareCat] = useState('all');

  useEffect(() => {
    if (resolvedEmail) {
      setEmailInput((prev) => (prev ? prev : resolvedEmail));
    }
  }, [resolvedEmail]);

  useEffect(() => {
    if (!db) return undefined;
    try {
      const unsub = onSnapshot(
        doc(db, 'webapp_catalog', 'hardware_affiliates'),
        (snap) => {
          if (!snap.exists()) {
            setHardwareItems([]);
            return;
          }
          const data = snap.data() || {};
          const raw = Array.isArray(data.items) ? data.items : [];
          setHardwareItems(raw);
        },
        () => {
          setHardwareItems([]);
        }
      );
      return () => unsub();
    } catch {
      return undefined;
    }
  }, []);

  const filteredHardware = useMemo(
    () =>
      (hardwareItems || [])
        .filter((it) => it && it.active === true && isSafeHttpUrl(it.affiliateUrl))
        .sort((a, b) => (Number(a.sortOrder) || 999) - (Number(b.sortOrder) || 999)),
    [hardwareItems]
  );

  const modalHardwareList = useMemo(() => {
    const q = hardwareSearch.trim().toLowerCase();
    return filteredHardware.filter((it) => {
      const matchCat = hardwareCat === 'all' || String(it.category || 'other') === hardwareCat;
      const matchQ =
        !q ||
        String(it.name || '').toLowerCase().includes(q) ||
        String(it.description || '').toLowerCase().includes(q) ||
        String(it.categoryLabel || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [filteredHardware, hardwareSearch, hardwareCat]);

  const resolvedWsId = String(wsId || workspace?.id || '').trim();
  const activeRealEmail = isValidRealEmail(savedEmail) ? savedEmail : resolvedEmail;

  const normCur = String(currentTier || '').toLowerCase();

  const onUpgradeSuccessRef = useRef(onUpgradeSuccess);
  onUpgradeSuccessRef.current = onUpgradeSuccess;
  const notifiedOrderIdRef = useRef('');

  // Lắng nghe trạng thái thanh toán real-time khi đã tạo mã VietQR
  useEffect(() => {
    if (!activeOrder?.order_id) return undefined;
    const unsub = onSnapshot(doc(db, 'orders', activeOrder.order_id), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() || {};
      if (String(d.status || '').toUpperCase() === 'PAID') {
        setPaidSuccess(true);
        if (notifiedOrderIdRef.current !== activeOrder.order_id) {
          notifiedOrderIdRef.current = activeOrder.order_id;
          onUpgradeSuccessRef.current?.(d);
        }
      }
    });
    return () => unsub();
  }, [activeOrder?.order_id]);

  const handleSelectTier = (tierObj) => {
    if (tierObj.tierKey === 'free') {
      if (typeof onSelectFree === 'function') onSelectFree();
      return;
    }
    setSelectedTierKey(tierObj.tierKey);
    setAddonBranchQty(0);
    setAddonWarehouseQty(0);
    setAddonManagerQty(0);
    setAddonStaffQty(0);
    setBillingCycle((prev) => (CYCLE_MAP[prev] ? prev : '6month'));
    setCheckoutSubStep('order');
    setManualBankOpen(false);
    setInCheckoutStep(true);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const handleOpenAddonCheckout = (addonKind) => {
    setSelectedTierKey(resolveAddonBaseTier(currentTier));
    setAddonBranchQty(addonKind === 'addon_branch' ? 1 : 0);
    setAddonWarehouseQty(addonKind === 'addon_warehouse' ? 1 : 0);
    setAddonManagerQty(addonKind === 'addon_manager' ? 1 : 0);
    setAddonStaffQty(addonKind === 'addon_staff' ? 1 : 0);
    setBillingCycle((prev) => (CYCLE_MAP[prev] ? prev : '6month'));
    setCheckoutSubStep('order');
    setManualBankOpen(false);
    setInCheckoutStep(true);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const activeCycleMeta = CYCLE_MAP[billingCycle] || CYCLE_MAP['6month'];
  const selectedTierObj = TIER_CATALOG.find((t) => t.tierKey === selectedTierKey) || null;
  const basePlanAmount = selectedTierKey ? PLAN_PRICES[selectedTierKey]?.[activeCycleMeta.id] || 0 : 0;
  const branchUnitAmount = PLAN_PRICES.addon_branch?.[activeCycleMeta.id] || 0;
  const warehouseUnitAmount = PLAN_PRICES.addon_warehouse?.[activeCycleMeta.id] || 0;
  const managerUnitAmount = PLAN_PRICES.addon_manager?.[activeCycleMeta.id] || 0;
  const staffUnitAmount = PLAN_PRICES.addon_staff?.[activeCycleMeta.id] || 0;
  const branchAddonAmount = Math.max(0, addonBranchQty) * branchUnitAmount;
  const warehouseAddonAmount = Math.max(0, addonWarehouseQty) * warehouseUnitAmount;
  const managerAddonAmount = Math.max(0, addonManagerQty) * managerUnitAmount;
  const staffAddonAmount = Math.max(0, addonStaffQty) * staffUnitAmount;
  const totalAmount = basePlanAmount + branchAddonAmount + warehouseAddonAmount + managerAddonAmount + staffAddonAmount;

  const isFirstPaidOrderForCalc = Boolean(selectedTierKey) && !hasPriorPaidBaseOrder;
  const activeBonusSummary = calculateSubscriptionMonths({
    cycleId: activeCycleMeta.id,
    isFirstPaidOrder: isFirstPaidOrderForCalc,
    firstTimeBonusMonths,
  });

  const rawBaseTier = String(entitlement?.tier || '').trim().toLowerCase();
  const isRenewablePaidBase = rawBaseTier === 'go' || rawBaseTier === 'plus' || rawBaseTier === 'pro';
  const expiryMeta = getPlanExpiryMeta(normCur || rawBaseTier || 'free', entitlement);
  const remainingDays =
    selectedTierKey &&
    isRenewablePaidBase &&
    expiryMeta.daysLeft !== null &&
    expiryMeta.daysLeft > 0
      ? expiryMeta.daysLeft
      : 0;

  const checkoutSummaryTitle = useMemo(() => {
    const parts = [];
    if (selectedTierObj) {
      parts.push(`Gói ${selectedTierObj.name} (${activeCycleMeta.shortLabel})`);
    }
    if (addonBranchQty > 0) {
      parts.push(`${selectedTierObj ? `+ ${addonBranchQty}` : `Mua thêm ${addonBranchQty}`} Chi nhánh`);
    }
    if (addonWarehouseQty > 0) {
      parts.push(`${selectedTierObj || addonBranchQty > 0 ? `+ ${addonWarehouseQty}` : `Mua thêm ${addonWarehouseQty}`} Kho`);
    }
    if (addonManagerQty > 0) {
      parts.push(`${selectedTierObj || addonBranchQty > 0 || addonWarehouseQty > 0 ? `+ ${addonManagerQty}` : `Mua thêm ${addonManagerQty}`} Quản lý`);
    }
    if (addonStaffQty > 0) {
      parts.push(`${selectedTierObj || addonBranchQty > 0 || addonWarehouseQty > 0 || addonManagerQty > 0 ? `+ ${addonStaffQty}` : `Mua thêm ${addonStaffQty}`} Nhân viên`);
    }
    if (!selectedTierObj && parts.length > 0) {
      return `${parts.join(' ')} (${activeCycleMeta.shortLabel})`;
    }
    return parts.join(' ');
  }, [selectedTierObj, activeCycleMeta.shortLabel, addonBranchQty, addonWarehouseQty, addonManagerQty, addonStaffQty]);

  const handleCreateInAppOrder = async (tierOverride = null, cycleOverride = null) => {
    const effTierKey = tierOverride !== null ? tierOverride : selectedTierKey;
    const effCycleMeta = CYCLE_MAP[cycleOverride] || activeCycleMeta;
    const effBaseAmt = effTierKey ? PLAN_PRICES[effTierKey]?.[effCycleMeta.id] || 0 : 0;
    const effBranchQty = tierOverride !== null ? 0 : Math.max(0, addonBranchQty);
    const effWhQty = tierOverride !== null ? 0 : Math.max(0, addonWarehouseQty);
    const effMgrQty = tierOverride !== null ? 0 : Math.max(0, addonManagerQty);
    const effStaffQty = tierOverride !== null ? 0 : Math.max(0, addonStaffQty);
    const effBranchAmt = effBranchQty * (PLAN_PRICES.addon_branch?.[effCycleMeta.id] || 0);
    const effWhAmt = effWhQty * (PLAN_PRICES.addon_warehouse?.[effCycleMeta.id] || 0);
    const effMgrAmt = effMgrQty * (PLAN_PRICES.addon_manager?.[effCycleMeta.id] || 0);
    const effStaffAmt = effStaffQty * (PLAN_PRICES.addon_staff?.[effCycleMeta.id] || 0);
    const effTotalAmt = effBaseAmt + effBranchAmt + effWhAmt + effMgrAmt + effStaffAmt;

    if (!user || effTotalAmt <= 0) return;
    setOrderError('');

    const orderItems = [];
    if (effTierKey && PLAN_PRICES[effTierKey]) {
      orderItems.push({
        product_id: `webapp_plan_${effTierKey}${effCycleMeta.suffix}`,
        qty: 1,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (effBranchQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_branch${effCycleMeta.suffix}`,
        qty: effBranchQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (effWhQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_warehouse${effCycleMeta.suffix}`,
        qty: effWhQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (effMgrQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_manager${effCycleMeta.suffix}`,
        qty: effMgrQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (effStaffQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_staff${effCycleMeta.suffix}`,
        qty: effStaffQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }

    const filteredItems = orderItems.filter((it) => Number(it.qty) > 0);
    if (filteredItems.length === 0) {
      setOrderError('Vui lòng chọn ít nhất 1 gói dịch vụ hoặc tiện ích mở rộng.');
      return;
    }

    const effTierObj = TIER_CATALOG.find((t) => t.tierKey === effTierKey) || null;
    const summaryParts = [];
    if (effTierObj) summaryParts.push(`Gói ${effTierObj.name} (${effCycleMeta.shortLabel})`);
    if (effBranchQty > 0) summaryParts.push(`${effTierObj ? `+ ${effBranchQty}` : `Mua thêm ${effBranchQty}`} Chi nhánh`);
    if (effWhQty > 0) summaryParts.push(`${effTierObj || effBranchQty > 0 ? `+ ${effWhQty}` : `Mua thêm ${effWhQty}`} Kho`);
    if (effMgrQty > 0) summaryParts.push(`${effTierObj || effBranchQty > 0 || effWhQty > 0 ? `+ ${effMgrQty}` : `Mua thêm ${effMgrQty}`} Quản lý`);
    if (effStaffQty > 0) summaryParts.push(`${effTierObj || effBranchQty > 0 || effWhQty > 0 || effMgrQty > 0 ? `+ ${effStaffQty}` : `Mua thêm ${effStaffQty}`} Nhân viên`);
    const effSummaryTitle =
      !effTierObj && summaryParts.length > 0
        ? `${summaryParts.join(' ')} (${effCycleMeta.shortLabel})`
        : summaryParts.join(' ');

    setCreatingOrder(true);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const cleanEmailInput = String(emailInput || '').trim().toLowerCase();
      let checkoutEmail = isValidRealEmail(cleanEmailInput) ? cleanEmailInput : activeRealEmail;

      if (!isValidRealEmail(checkoutEmail)) {
        setOrderError('Vui lòng nhập địa chỉ Email nhận hóa đơn hợp lệ.');
        return;
      }

      if (!isValidRealEmail(activeRealEmail)) {
        const saveResp = await fetch('/api/webapp/account-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            linkedEmail: checkoutEmail,
            ...(resolvedWsId ? { wsId: resolvedWsId } : {}),
          }),
        });
        const saveJson = await saveResp.json().catch(() => ({}));
        if (!saveResp.ok || saveJson.ok === false) {
          const errMap = {
            LINKED_EMAIL_ALREADY_IN_USE: 'Email này đang được gắn với một tài khoản khác.',
            EMAIL_ALREADY_LINKED: 'Email này đã được liên kết với một tài khoản khác.',
            INVALID_LINKED_EMAIL: 'Địa chỉ Email không hợp lệ.',
            INVALID_EMAIL: 'Địa chỉ Email không hợp lệ.',
          };
          const e = new Error(errMap[saveJson.error] || saveJson.message || saveJson.error || `HTTP_${saveResp.status}`);
          e.status = saveResp.status;
          e.code = saveJson.error || '';
          throw e;
        }
        setSavedEmail(checkoutEmail);
        setEmailInput(checkoutEmail);
      }

      const cleanPhone = String(phoneInput || '').replace(/\D/g, '');
      const resp = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          product_id: filteredItems[0].product_id,
          product_name: effSummaryTitle || checkoutSummaryTitle,
          product_type: 'web_app',
          amount: effTotalAmt,
          items: filteredItems,
          customer_email: checkoutEmail,
          customer_name: user.displayName || '',
          customer_phone: cleanPhone,
          webapp_industry: industryId || 'retail_fnb',
          webapp_version: industryVersion || 'v2.1.0',
          webapp_core_version: coreVersion || 'v2.1.0',
          order_source: 'in_app_fullscreen',
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.order_id) {
        const e = new Error(json.message || json.error || `HTTP_${resp.status}`);
        e.status = resp.status;
        e.code = json.error || '';
        throw e;
      }
      setActiveOrder(json);
      setCheckoutSubStep('payment');
      setManualBankOpen(false);
    } catch (err) {
      setOrderError(translateAppError(err, 'Lỗi kết nối máy chủ thanh toán.'));
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleOneClickRenew = () => {
    if (!isRenewablePaidBase) return;
    const renewTier = rawBaseTier;
    const renewCycle = CYCLE_MAP[entitlement?.billingCycle] ? entitlement.billingCycle : '6month';
    setSelectedTierKey(renewTier);
    setBillingCycle(renewCycle);
    setAddonBranchQty(0);
    setAddonWarehouseQty(0);
    setAddonManagerQty(0);
    setAddonStaffQty(0);
    setCheckoutSubStep('order');
    setManualBankOpen(false);
    setInCheckoutStep(true);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
    if (user && isValidRealEmail(activeRealEmail)) {
      handleCreateInAppOrder(renewTier, renewCycle);
    }
  };

  useEffect(() => {
    const shouldAuto = Boolean(autoCheckout || renewMode || initialParsed.isRenew);
    if (!shouldAuto || !initialParsed.active) return;
    const seqKey = `${initialPlanId}:${initialPlanSeq}`;
    if (autoTriggeredSeqRef.current === seqKey) return;
    if (!user || !isValidRealEmail(activeRealEmail)) return;
    const targetTier = initialParsed.tierKey || (isRenewablePaidBase ? rawBaseTier : '');
    if (!targetTier) return;
    autoTriggeredSeqRef.current = seqKey;
    handleCreateInAppOrder(targetTier, initialParsed.cycle);
  }, [autoCheckout, renewMode, initialParsed.active, initialParsed.isRenew, initialParsed.tierKey, initialParsed.cycle, initialPlanId, initialPlanSeq, user, activeRealEmail, isRenewablePaidBase, rawBaseTier]);

  const handleCopy = (label, text) => {
    try {
      navigator.clipboard.writeText(String(text || ''));
      setCopiedField(label);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {}
  };

  const resetCheckoutOrderState = () => {
    setCheckoutSubStep('order');
    setManualBankOpen(false);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const hardwareModal = hardwareModalOpen ? (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 animate-fade-in"
      onClick={() => setHardwareModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chọn thiết bị hỗ trợ"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[85vh] rounded-xl border border-slate-200 bg-white shadow-xl flex flex-col overflow-hidden animate-popover-in"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-sm font-bold font-heading text-slate-900">Chọn thiết bị hỗ trợ</h3>
            <p className="text-[11px] font-light text-slate-900 mt-0.5">
              Các thiết bị POS đã kiểm tra tương thích với hóa đơn K58, K80 và mã vạch.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHardwareModalOpen(false)}
            aria-label="Đóng"
            className="h-8 w-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-100 space-y-3 shrink-0">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={hardwareSearch}
              onChange={(e) => setHardwareSearch(e.target.value)}
              placeholder="Tìm máy in, đầu đọc mã vạch..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {hardwareSearch && (
              <button
                type="button"
                onClick={() => setHardwareSearch('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {HARDWARE_CATEGORIES.map((cat) => {
              const active = hardwareCat === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setHardwareCat(cat.id)}
                  className={`h-8 px-3 rounded-lg border text-xs transition ${
                    active
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                      : 'border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {modalHardwareList.length === 0 ? (
            <div className="py-12 text-center text-xs font-light text-slate-900">
              Không tìm thấy thiết bị phù hợp với từ khóa đã chọn.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {modalHardwareList.map((it) => {
                const safeUrl = String(it.affiliateUrl || '').trim();
                const hasImg = isSafeHttpUrl(it.imageUrl);
                return (
                  <div
                    key={it.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start gap-2.5">
                        {hasImg ? (
                          <img
                            src={String(it.imageUrl).trim()}
                            alt={it.name}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0 bg-white"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {it.categoryLabel && (
                              <span className="text-[11px] font-light text-slate-900">{it.categoryLabel}</span>
                            )}
                            {it.badge && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                                {it.badge}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-slate-900 leading-snug">{it.name}</div>
                        </div>
                      </div>
                      {it.description && (
                        <p className="text-[11px] font-light text-slate-900 leading-relaxed">{it.description}</p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-heading text-slate-900 tabular-nums">
                        {Number(it.price) > 0 ? formatVnd(it.price) : 'Xem giá'}
                      </span>
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition shrink-0"
                      >
                        <span>Đặt mua</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  // ==================== BƯỚC 2: CẤU HÌNH ĐƠN (1. ĐƠN HÀNG -> 2. THANH TOÁN VIETQR) ====================
  if (inCheckoutStep) {
    const qrUrl = activeOrder
      ? `https://img.vietqr.io/image/${BANK_CODE}-${BANK_ACC}-compact2.png?amount=${activeOrder.amount}&addInfo=${encodeURIComponent(
          activeOrder.transfer_note || activeOrder.order_id
        )}&accountName=${encodeURIComponent(BANK_OWNER)}`
      : '';
    const displayAccountId = formatUserIdentity(user?.email || '');
    const invoiceEmailDisplay = isValidRealEmail(emailInput)
      ? String(emailInput).trim().toLowerCase()
      : activeRealEmail || displayAccountId || user?.email || '';

    const addonRows = [
      {
        key: 'branch',
        label: 'Mua thêm chi nhánh',
        shortLabel: 'Chi nhánh',
        monthly: MONTHLY_UNIT_PRICES.addon_branch,
        amount: branchAddonAmount,
        qty: addonBranchQty,
        setQty: setAddonBranchQty,
        icon: Building2,
      },
      {
        key: 'warehouse',
        label: 'Mua thêm kho',
        shortLabel: 'Kho hàng',
        monthly: MONTHLY_UNIT_PRICES.addon_warehouse,
        amount: warehouseAddonAmount,
        qty: addonWarehouseQty,
        setQty: setAddonWarehouseQty,
        icon: Warehouse,
      },
      {
        key: 'manager',
        label: 'Mua thêm quản lý',
        shortLabel: 'Quản lý',
        monthly: MONTHLY_UNIT_PRICES.addon_manager,
        amount: managerAddonAmount,
        qty: addonManagerQty,
        setQty: setAddonManagerQty,
        icon: UserCog,
      },
      {
        key: 'staff',
        label: 'Mua thêm nhân viên',
        shortLabel: 'Nhân viên',
        monthly: MONTHLY_UNIT_PRICES.addon_staff,
        amount: staffAddonAmount,
        qty: addonStaffQty,
        setQty: setAddonStaffQty,
        icon: Users,
      },
    ];

    const isPaymentSubStep = checkoutSubStep === 'payment' && Boolean(activeOrder);

    return (
      <div className="w-full space-y-5">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="min-w-0 sm:w-44 flex justify-start">
            {isPaymentSubStep ? (
              <button
                type="button"
                onClick={() => {
                  setCheckoutSubStep('order');
                  setManualBankOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Quay lại đơn hàng</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setInCheckoutStep(false);
                  resetCheckoutOrderState();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Quay lại bảng giá</span>
              </button>
            )}
          </div>

          <div
            className="rounded-lg border border-slate-200 bg-slate-50 p-0.5 inline-flex items-center gap-1 shrink-0"
            role="tablist"
            aria-label="Các bước thanh toán"
          >
            <button
              type="button"
              onClick={() => {
                if (isPaymentSubStep) {
                  setCheckoutSubStep('order');
                  setManualBankOpen(false);
                }
              }}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition whitespace-nowrap ${
                !isPaymentSubStep
                  ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1. Đơn hàng
            </button>
            <span className="text-slate-300 select-none text-xs px-0.5">&bull;</span>
            <span
              className={`px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
                isPaymentSubStep
                  ? 'bg-white text-[var(--fdl-primary-text)] shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              2. Thanh toán
            </span>
          </div>

          <div className="hidden sm:block w-44 shrink-0" aria-hidden="true" />
        </div>

        {paidSuccess ? (
          <div className="rounded-xl border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[var(--fdl-primary)] text-white flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold font-heading text-slate-900">
                Kích hoạt thành công {checkoutSummaryTitle}!
              </h3>
              <p className="text-xs font-light text-slate-900 mt-1.5 max-w-md mx-auto leading-relaxed">
                Hệ thống đã nâng cấp hạn mức cho tài khoản{' '}
                <strong className="font-semibold text-slate-900">{displayAccountId || user?.email}</strong> và đồng bộ ngay lập tức.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInCheckoutStep(false);
                resetCheckoutOrderState();
                if (typeof onSelectFree === 'function') onSelectFree();
              }}
              className="h-10 px-6 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
            >
              Bắt đầu làm việc ngay
            </button>
          </div>
        ) : isPaymentSubStep ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Bước 2 - Trái: Tóm tắt đơn hàng (read-only) */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold font-heading text-slate-900">Tóm tắt đơn hàng</h3>
                  <p className="text-[11px] font-light text-slate-900 mt-0.5 font-mono">
                    Mã đơn: {activeOrder.order_id}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  Chờ thanh toán
                </span>
              </div>

              <div className="space-y-2 text-xs">
                {selectedTierObj && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">Gói {selectedTierObj.name}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(basePlanAmount)}</span>
                  </div>
                )}
                {addonRows.filter((r) => r.qty > 0).map((r) => (
                  <div key={r.key} className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">+{r.qty} {r.shortLabel}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(r.amount)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="font-light text-slate-900">Chu kỳ thanh toán</span>
                  <span className="font-semibold text-slate-900">{activeBonusSummary.paidMonths} tháng</span>
                </div>
                {activeBonusSummary.cycleBonusMonths + activeBonusSummary.firstTimeBonusMonths > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">Tháng tặng thêm</span>
                    <span className="font-semibold text-[var(--fdl-primary-text)]">
                      +{activeBonusSummary.cycleBonusMonths + activeBonusSummary.firstTimeBonusMonths} tháng
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Tổng thời hạn</span>
                  <span className="font-semibold text-slate-900">{activeBonusSummary.totalMonths} tháng</span>
                </div>
                {invoiceEmailDisplay && (
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span className="font-light text-slate-900">Email nhận hóa đơn</span>
                    <span className="font-semibold text-slate-900 truncate max-w-[220px]">{invoiceEmailDisplay}</span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Tổng thanh toán</span>
                  <span className="text-xl font-bold font-heading text-slate-900 tabular-nums">
                    {formatVnd(activeOrder.amount)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bước 2 - Phải: VietQR sạch + Thông tin chuyển khoản đầy đủ */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="pb-2 border-b border-slate-100">
                <h3 className="text-sm font-bold font-heading text-slate-900">Quét mã VietQR để thanh toán</h3>
              </div>

              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
                <img
                  src={qrUrl}
                  alt="VietQR thanh toán"
                  className="w-48 md:w-64 lg:w-52 h-auto bg-white rounded-lg border border-slate-200 p-2 shrink-0"
                />
                <div className="w-full flex-1 min-w-0 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                    <span className="font-light text-slate-900">Ngân hàng</span>
                    <span className="font-semibold text-slate-900">{BANK_NAME}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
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
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                    <span className="font-light text-slate-900">Chủ tài khoản</span>
                    <span className="font-semibold text-slate-900">{BANK_OWNER}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                    <span className="font-light text-slate-900">Số tiền</span>
                    <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(activeOrder.amount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1.5">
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
                    <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] text-right">
                      Đã sao chép vào bộ nhớ tạm
                    </div>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  aria-expanded={manualBankOpen}
                  onClick={() => setManualBankOpen((v) => !v)}
                  className="w-full flex items-center justify-between gap-2 py-1 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {manualBankOpen ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span>Chuyển khoản thủ công</span>
                  </span>
                  <span className="text-[11px] font-light text-slate-600">
                    {manualBankOpen ? 'Thu gọn' : 'Hướng dẫn nhanh'}
                  </span>
                </button>

                {manualBankOpen && (
                  <p className="mt-2 text-xs font-light text-slate-900 leading-relaxed">
                    Mở ứng dụng ngân hàng, chọn chuyển khoản nhanh 24/7 tới <strong className="font-semibold">{BANK_NAME}</strong> số <span className="font-mono font-semibold">{BANK_ACC}</span> ({BANK_OWNER}), nhập đúng số tiền <strong className="font-semibold">{formatVnd(activeOrder.amount)}</strong> và nội dung <span className="font-mono font-semibold">{activeOrder.transfer_note || activeOrder.order_id}</span>.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Bước 1 - Cột trái: Thông tin gói + Quyền lợi gộp 1 card, Chu kỳ & 4 Add-on */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                {/* Thông tin gói đang chọn + Quyền lợi nổi bật gộp chung 1 khối */}
                {selectedTierObj ? (
                  <div className="space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold font-heading text-slate-900">
                          Gói {selectedTierObj.name}
                        </h3>
                        <p className="text-xs font-light text-slate-900 mt-0.5 leading-relaxed">
                          {selectedTierObj.desc}
                        </p>
                      </div>
                      <div className="inline-flex items-baseline gap-0.5 px-2.5 py-1 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] shrink-0 tabular-nums">
                        <span className="text-sm font-bold font-heading">{selectedTierObj.monthlyPrice}</span>
                        <span className="text-[11px] font-medium">{selectedTierObj.unit}</span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <button
                        type="button"
                        onClick={() => setBenefitsExpanded((v) => !v)}
                        className="w-full flex items-center justify-between gap-3 text-left group"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-800 group-hover:text-[var(--fdl-primary-text)] transition">
                            Quyền lợi gói {selectedTierObj.name}
                          </div>
                          {!benefitsExpanded && Array.isArray(selectedTierObj.bullets) && selectedTierObj.bullets.length > 0 && (
                            <p className="text-[11px] text-slate-600 truncate mt-0.5">
                              {selectedTierObj.bullets.slice(0, 2).join(' • ')}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)] shrink-0">
                          <span>{benefitsExpanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
                          {benefitsExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </button>
                      {benefitsExpanded && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-700">
                          {selectedTierObj.bullets.map((line, i) => (
                            <div key={i} className="flex items-start gap-2 leading-snug">
                              <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                              <span>{line}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div>
                      <h3 className="text-sm font-bold font-heading text-slate-900">
                        Chọn gói dịch vụ
                      </h3>
                      <p className="text-xs font-light text-slate-900 mt-0.5">
                        Chọn gói dịch vụ, chu kỳ sử dụng và số lượng mở rộng thêm nếu cần.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { id: 'go', name: 'Cơ bản', price: '29k/th' },
                        { id: 'plus', name: 'Nâng cao', price: '49k/th' },
                        { id: 'pro', name: 'Chuyên nghiệp', price: '99k/th' },
                      ].map((opt) => {
                        const active = selectedTierKey === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setSelectedTierKey(opt.id);
                              resetCheckoutOrderState();
                            }}
                            className={`rounded-xl border px-3.5 py-2.5 text-left transition flex items-center justify-between gap-2 ${
                              active
                                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <span className="text-xs font-bold font-heading truncate">{opt.name}</span>
                            <span
                              className={`text-xs font-semibold tabular-nums shrink-0 ${
                                active ? 'text-[var(--fdl-primary-text)]' : 'text-slate-600'
                              }`}
                            >
                              {opt.price}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3 Radio chu kỳ (bỏ dòng Tổng X tháng thừa) */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">Chọn chu kỳ thanh toán</div>
                  <div role="radiogroup" aria-label="Chu kỳ thanh toán" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {BILLING_CYCLES.map((cyc) => {
                      const selected = activeCycleMeta.id === cyc.id;
                      const previewAmt = selectedTierKey
                        ? PLAN_PRICES[selectedTierKey]?.[cyc.id] || 0
                        : addonBranchQty * (PLAN_PRICES.addon_branch?.[cyc.id] || 0) +
                          addonWarehouseQty * (PLAN_PRICES.addon_warehouse?.[cyc.id] || 0) +
                          addonManagerQty * (PLAN_PRICES.addon_manager?.[cyc.id] || 0) +
                          addonStaffQty * (PLAN_PRICES.addon_staff?.[cyc.id] || 0);
                      const cycBonus = calculateSubscriptionMonths({
                        cycleId: cyc.id,
                        isFirstPaidOrder: Boolean(selectedTierKey) && !hasPriorPaidBaseOrder,
                        firstTimeBonusMonths,
                      });
                      const totalBonusMonths = cycBonus.cycleBonusMonths + cycBonus.firstTimeBonusMonths;
                      const bonusBadgeText =
                        totalBonusMonths > 0 ? `Tặng ${totalBonusMonths} tháng` : '';
                      return (
                        <button
                          key={cyc.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => {
                            setBillingCycle(cyc.id);
                            resetCheckoutOrderState();
                          }}
                          className={`text-left rounded-xl border p-3 transition flex flex-col justify-between gap-1.5 ${
                            selected
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="text-xs font-bold font-heading text-slate-900 leading-snug whitespace-nowrap">
                                {cyc.paidMonths} tháng
                              </span>
                              {bonusBadgeText && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold whitespace-nowrap">
                                  {bonusBadgeText}
                                </span>
                              )}
                            </div>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                selected ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary)]' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                          </div>
                          <div className="text-base font-bold font-heading tracking-tight tabular-nums text-slate-900">
                            {previewAmt > 0 ? (
                              <AnimatedNumber value={previewAmt} duration={320} formatter={formatVnd} />
                            ) : (
                              `${cyc.paidMonths} tháng`
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4 dòng checkbox stepper mua thêm (Chi nhánh, Kho, Quản lý, Nhân viên) — bỏ phần sau dấu chấm */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">Mở rộng quy mô sử dụng</div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                    {addonRows.map((row) => {
                      const RowIcon = row.icon;
                      const checked = row.qty > 0;
                      return (
                        <div key={row.key} className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                          <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                row.setQty(e.target.checked ? 1 : 0);
                                resetCheckoutOrderState();
                              }}
                              className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0"
                            />
                            <RowIcon className="w-4 h-4 text-slate-500 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900">{row.label}</div>
                              <div className="text-[11px] font-light text-slate-900 tabular-nums">
                                {formatVnd(row.monthly)}/tháng
                              </div>
                            </div>
                          </label>

                          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white shrink-0">
                            <button
                              type="button"
                              aria-label={`Giảm ${row.label}`}
                              disabled={row.qty <= 0}
                              onClick={() => {
                                row.setQty((q) => Math.max(0, q - 1));
                                resetCheckoutOrderState();
                              }}
                              className="w-8 h-8 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold tabular-nums text-slate-900">
                              {row.qty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tăng ${row.label}`}
                              disabled={row.qty >= 20}
                              onClick={() => {
                                row.setQty((q) => Math.min(20, q + 1));
                                resetCheckoutOrderState();
                              }}
                              className="w-8 h-8 inline-flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Bước 1 - Cột phải: Chi tiết hóa đơn sticky (bảng có cột Số tháng, Email sửa được, CTA Tiếp tục thanh toán) */}
            <div className="lg:col-span-5 lg:sticky lg:top-16 self-start rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <h3 className="text-sm font-bold font-heading text-slate-900">Chi tiết hóa đơn</h3>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-700">
                      <th className="py-2 pr-2 font-semibold">Hạng mục</th>
                      <th className="py-2 px-2 font-semibold text-center whitespace-nowrap">Số tháng</th>
                      <th className="py-2 pl-2 font-semibold text-right whitespace-nowrap">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedTierObj && (
                      <tr>
                        <td className="py-2 pr-2 font-semibold text-slate-900">Gói {selectedTierObj.name}</td>
                        <td className="py-2 px-2 text-center font-semibold text-slate-900 whitespace-nowrap">{activeBonusSummary.paidMonths} tháng</td>
                        <td className="py-2 pl-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          <AnimatedNumber value={basePlanAmount} duration={320} formatter={formatVnd} />
                        </td>
                      </tr>
                    )}
                    {addonRows.filter((r) => r.qty > 0).map((r) => (
                      <tr key={r.key}>
                        <td className="py-2 pr-2 font-semibold text-slate-900">+{r.qty} {r.shortLabel}</td>
                        <td className="py-2 px-2 text-center font-semibold text-slate-900 whitespace-nowrap">{activeBonusSummary.paidMonths} tháng</td>
                        <td className="py-2 pl-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          <AnimatedNumber value={r.amount} duration={320} formatter={formatVnd} />
                        </td>
                      </tr>
                    ))}
                    {activeBonusSummary.cycleBonusMonths > 0 && (
                      <tr>
                        <td className="py-2 pr-2 font-normal text-slate-700">Ưu đãi chu kỳ ({activeBonusSummary.paidMonths}T)</td>
                        <td className="py-2 px-2 text-center font-normal text-slate-700 whitespace-nowrap">
                          {activeBonusSummary.cycleBonusMonths} tháng
                        </td>
                        <td className="py-2 pl-2 text-right font-normal text-slate-500 whitespace-nowrap">&mdash;</td>
                      </tr>
                    )}
                    {activeBonusSummary.firstTimeBonusMonths > 0 && (
                      <tr>
                        <td className="py-2 pr-2 font-normal text-slate-700">Tặng kích hoạt lần đầu</td>
                        <td className="py-2 px-2 text-center font-normal text-slate-700 whitespace-nowrap">
                          {activeBonusSummary.firstTimeBonusMonths} tháng
                        </td>
                        <td className="py-2 pl-2 text-right font-normal text-slate-500 whitespace-nowrap">&mdash;</td>
                      </tr>
                    )}
                    {totalAmount <= 0 && (
                      <tr>
                        <td colSpan={3} className="py-2 text-[11px] font-light text-slate-900">
                          Chưa chọn gói hoặc tiện ích mở rộng nào.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200">
                      <td className="pt-2.5 pr-2 text-sm font-bold text-slate-900">Tổng cộng</td>
                      <td className="pt-2.5 px-2 text-center text-sm font-bold text-slate-900 whitespace-nowrap">
                        {activeBonusSummary.totalMonths} tháng
                      </td>
                      <td className="pt-2.5 pl-2 text-right text-sm font-bold font-heading text-slate-900 tabular-nums whitespace-nowrap">
                        <AnimatedNumber value={totalAmount} duration={320} formatter={formatVnd} />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {remainingDays > 0 && (
                <div className="border-l-2 border-[var(--fdl-primary)] pl-2.5 py-1 text-[11px] font-medium text-slate-900">
                  Cộng dồn thêm {remainingDays} ngày còn lại từ gói hiện tại (không mất ngày dư).
                </div>
              )}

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
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 space-y-3.5">
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <label htmlFor="fdl-checkout-invoice-email" className="block text-xs font-medium text-slate-900">
                        Email nhận hóa đơn <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="fdl-checkout-invoice-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>

                    <div>
                      <label htmlFor="fdl-checkout-phone" className="block text-xs font-medium text-slate-900 mb-1">
                        Số điện thoại / Zalo hỗ trợ
                      </label>
                      <input
                        id="fdl-checkout-phone"
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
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
                    disabled={creatingOrder || totalAmount <= 0}
                    onClick={() => handleCreateInAppOrder()}
                    className="w-full h-11 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
                  >
                    {creatingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>{creatingOrder ? 'Đang tạo mã VietQR...' : 'Tiếp tục thanh toán'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <HardwareAffiliateSection items={filteredHardware} onOpenModal={() => setHardwareModalOpen(true)} />
        {hardwareModal}
      </div>
    );
  }

  // ==================== BƯỚC 1: BẢNG GIÁ 4 GÓI + SO SÁNH + MỞ RỘNG + AFFILIATE ====================
  return (
    <div className="w-full space-y-8">
      {/* 1. 4 CỘT BẢNG GIÁ (CHỈ HIỆN GIÁ THÁNG SẠCH) */}
      <div className="space-y-3">
        {isRenewablePaidBase && (
          <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2.5 min-w-0 pr-1">
            <button
              type="button"
              onClick={handleOneClickRenew}
              className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
            >
              <span>Gia hạn ngay 1 chạm</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {TIER_CATALOG.map((t) => {
            const isCurrent =
              normCur === t.tierKey ||
              (normCur === 'starter' && t.tierKey === 'plus') ||
              (normCur === 'lifetime_plus' && t.tierKey === 'plus') ||
              ((normCur === 'lifetime' || normCur === 'lifetime_pro') && t.tierKey === 'pro');
            const isHighlight = t.highlight;
            const useHighlightFrame = isCurrent || isHighlight;

            return (
              <div
                key={t.tierKey}
                className={`p-4 rounded-xl flex flex-col bg-white border ${
                  useHighlightFrame
                    ? 'border-[var(--fdl-primary)] ring-1 ring-[var(--fdl-primary)] shadow-[0_12px_28px_-16px_rgba(15,23,42,0.14)]'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col md:min-h-[192px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-lg font-bold text-slate-900 font-heading tracking-tight">
                      {t.name}
                    </span>
                    {isCurrent ? (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold shrink-0">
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

                  <div className="mt-4">
                    <div className="flex items-baseline gap-1">
                      <span className="text-2xl font-bold tracking-tight tabular-nums leading-none text-slate-900 font-heading">
                        {t.monthlyPrice}
                      </span>
                      <span className="text-xs font-light text-slate-900">{t.unit}</span>
                    </div>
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
                      <span>{isCurrent ? 'Đang dùng' : t.cta}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex-1 flex flex-col justify-between gap-3 text-xs">
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-1.5 font-semibold text-slate-900 leading-snug">
                      <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                      <span>{t.lead}</span>
                    </div>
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
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-light text-slate-900">
          <span>Thanh toán VietQR kích hoạt tự động • Tặng thêm tháng khi đăng ký 6 hoặc 12 tháng</span>
          <span>Đơn vị: VNĐ • Giá đã bao gồm cập nhật tính năng mới</span>
        </div>
      </div>

      {/* 3. BẢNG SO SÁNH CHI TIẾT VỚI ACCORDION */}
      <section className="space-y-3" aria-label="Bảng so sánh chi tiết các gói">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold font-heading text-slate-900">
              So sánh chi tiết quyền lợi theo nghiệp vụ
            </h3>
            <p className="text-xs font-light text-slate-900 mt-0.5">
              Bấm vào từng nhóm nghiệp vụ để thu gọn hoặc mở rộng đối chiếu.
            </p>
          </div>
          <span className="md:hidden text-[11px] font-light text-slate-500">Vuốt ngang để xem 4 gói</span>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto lg:overflow-visible">
          <table className="w-full min-w-[560px] sm:min-w-[680px] text-left border-separate border-spacing-0">
            <thead className="sticky top-0 z-20 bg-white shadow-[0_-1px_0_0_#ffffff]">
              <tr className="bg-white">
                <th className="sticky top-0 z-20 bg-white border-b border-slate-200 rounded-tl-xl px-3.5 py-3 text-xs font-semibold text-slate-700 w-[150px] sm:w-[36%]">
                  Tính năng &amp; Hạn mức
                </th>
                <th className="sticky top-0 z-20 bg-white border-b border-slate-200 px-3.5 py-3 text-xs font-semibold text-slate-700 text-center w-[16%]">
                  Miễn phí
                </th>
                <th className="sticky top-0 z-20 bg-white border-b border-slate-200 px-3.5 py-3 text-xs font-semibold text-slate-700 text-center w-[16%]">
                  Cơ bản
                </th>
                <th className="sticky top-0 z-20 bg-white border-b border-slate-200 px-3.5 py-3 text-xs font-semibold text-[var(--fdl-primary-text)] text-center w-[16%]">
                  Nâng cao
                </th>
                <th className="sticky top-0 z-20 bg-white border-b border-slate-200 rounded-tr-xl px-3.5 py-3 text-xs font-semibold text-slate-900 text-center w-[16%]">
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

      {/* 4. MỞ RỘNG LINH HOẠT: 4 ADD-ON (+29K CHI NHÁNH, +19K KHO, +15K QUẢN LÝ, +9K NHÂN VIÊN) */}
      <section className="space-y-3" aria-label="Mở rộng linh hoạt theo nhu cầu">
        <div>
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">
            Mở rộng linh hoạt theo nhu cầu
          </h3>
          <p className="text-xs font-light text-slate-900 mt-0.5">
            Chỉ mua thêm đúng chi nhánh, kho hàng hoặc tài khoản nhân sự cần dùng mà không cần đổi gói cao hơn.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Add-on +1 Chi nhánh */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">+1 Chi nhánh</div>
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">+29k/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Mở thêm 1 cửa hàng mới, quản lý chung doanh thu và đơn hàng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenAddonCheckout('addon_branch')}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
            >
              Mua thêm chi nhánh
            </button>
          </div>

          {/* Add-on +1 Kho */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <Warehouse className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">+1 Kho</div>
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">+19k/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Tách riêng tồn kho cho kho tổng, kho nguyên liệu hoặc từng chi nhánh.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenAddonCheckout('addon_warehouse')}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
            >
              Mua thêm kho
            </button>
          </div>

          {/* Add-on +1 Quản lý */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 text-[var(--fdl-primary)] flex items-center justify-center shrink-0">
                  <UserCog className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-900">+1 Quản lý</div>
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">+15k/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Thêm người phụ trách coi ca, kiểm kho và xem báo cáo chi nhánh.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenAddonCheckout('addon_manager')}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
            >
              Mua thêm quản lý
            </button>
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
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">+9k/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Thêm thu ngân hoặc nhân viên bán hàng dùng máy riêng.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenAddonCheckout('addon_staff')}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-xs font-semibold text-white transition"
            >
              Mua thêm nhân viên
            </button>
          </div>
        </div>

        {/* Link gọn sang kho mẫu /ecom */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
            <div className="text-xs text-slate-900 min-w-0">
              <strong className="font-semibold">Kho mẫu Google Sheets</strong>{' '}
              <span className="font-light text-slate-700">
                &bull; Bộ template Sổ Quỹ, Kho hàng, Nhân sự và Checklist SOP chuẩn chỉnh tại /ecom.
              </span>
            </div>
          </div>
          <a
            href="/ecom"
            target="_blank"
            rel="noopener noreferrer"
            className="h-8 px-3 rounded-lg border border-slate-300 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
          >
            <span>Xem kho mẫu /ecom</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {/* 5. HARDWARE AFFILIATES (NẾU CÓ) */}
      <HardwareAffiliateSection items={filteredHardware} onOpenModal={() => setHardwareModalOpen(true)} />
      {hardwareModal}
    </div>
  );
}
