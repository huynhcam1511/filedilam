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
  ShieldCheck,
  Warehouse,
  X,
} from 'lucide-react';
import { sendEmailVerification } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getIndustryPreset } from '../services/industryPresets';
import { formatUserIdentity, getEffectiveLimits, getTierDisplayName } from '../services/quota';
import { translateAppError } from '../services/errorMessages';

const BANK_CODE = 'TPB';
const BANK_NAME = 'TPBank';
const BANK_ACC = '59215112002';
const BANK_OWNER = 'HUYNH KIEN CAM';

const MONTHLY_UNIT_PRICES = {
  go: 19000,
  plus: 49000,
  pro: 99000,
  addon_branch: 49000,
  addon_warehouse: 29000,
};

const PLAN_PRICES = {
  go: { '3month': 57000, '6month': 114000, yearly: 228000 },
  plus: { '3month': 147000, '6month': 294000, yearly: 588000 },
  pro: { '3month': 297000, '6month': 594000, yearly: 1188000 },
  addon_branch: { '3month': 147000, '6month': 294000, yearly: 588000 },
  addon_warehouse: { '3month': 87000, '6month': 174000, yearly: 348000 },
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
    desc: 'Trải nghiệm trọn quy trình bán hàng hằng ngày',
    monthlyPrice: '0đ',
    unit: '/ mãi mãi',
    lead: 'Gói Miễn phí bao gồm:',
    bullets: [
      '300 đơn hàng / tháng • 80 đơn / tuần',
      'Tối đa 100 sản phẩm & nguyên liệu',
      '1 Chủ tiệm • 1 chi nhánh • 1 kho hàng',
      '1 thiết bị đăng nhập đồng thời',
      'Đủ 8 phân hệ quản lý bán hàng lõi',
      'Quầy POS 0 giây & tìm nhanh viết tắt',
      'Tạo mã VietQR tự động theo từng đơn',
      'Giữ nhiều hóa đơn & bán giao hàng',
      'In hóa đơn K58, K80, A5, A4 & RawBT',
      'Quản lý tồn kho, nhập hàng & nhà cung cấp',
      'Theo dõi công nợ khách hàng & NCC',
      'Sổ Thu – Chi & báo cáo Lãi / Lỗ thực tế',
      'Quản lý nhóm khách hàng & tích điểm',
      '5 lượt / tháng xuất Excel & báo cáo',
    ],
    cta: 'Tiếp tục dùng 0đ',
    highlight: false,
  },
  {
    id: 'go',
    tierKey: 'go',
    name: 'Cơ bản',
    badge: '',
    desc: 'Mở rộng cho tiệm bán đều & có nhân viên phụ ca',
    monthlyPrice: '19.000đ',
    unit: '/tháng',
    lead: 'Mọi quyền lợi gói Miễn phí, cộng thêm:',
    bullets: [
      '1.500 đơn hàng / tháng • 450 đơn / tuần',
      'Tối đa 300 sản phẩm & nguyên liệu',
      'Thêm 2 tài khoản Thu ngân đăng nhập',
      '3 thiết bị hoạt động đồng thời',
      '1 chi nhánh bán hàng • 1 kho hàng',
      'Mở đủ 8 phân hệ lõi & toàn bộ báo cáo',
      'Quầy POS 0 giây, giữ đơn & tạo VietQR',
      'In hóa đơn K58 / K80 / A5 / A4 & RawBT',
      'Mở ca, chốt ca & bàn giao két tiền mặt',
      'Xếp lịch ca tuần & chấm công nhân viên',
      'Tính bảng lương tháng & hoa hồng tự động',
      'Quản lý khuyến mãi & bảng giá / thực đơn',
      'Theo dõi công nợ khách quen & nhà cung cấp',
      'Tùy chỉnh màu thương hiệu & mẫu phiếu in',
      '10 lượt / tháng xuất Excel & báo cáo',
    ],
    cta: 'Chọn gói Cơ bản',
    highlight: false,
  },
  {
    id: 'plus',
    tierKey: 'plus',
    name: 'Nâng cao',
    badge: 'Phổ biến nhất',
    desc: 'Cho cửa hàng nhiều mã hàng & bán đa kênh',
    monthlyPrice: '49.000đ',
    unit: '/tháng',
    lead: 'Mọi quyền lợi gói Cơ bản, cộng thêm:',
    bullets: [
      '3.000 đơn hàng / tháng • 900 đơn / tuần',
      'Tối đa 1.000 sản phẩm & nguyên liệu',
      '2 Quản lý & 8 Nhân viên (10 tài khoản)',
      '8 thiết bị hoạt động đồng thời',
      '1 chi nhánh bán hàng • 1 kho hàng',
      'Tự trừ kho nguyên liệu theo định lượng BOM',
      'Lệnh sản xuất, lắp ráp & đóng gói Combo',
      'Nhóm lựa chọn, Topping & biến thể món',
      'Đối soát tiền thu hộ COD nhiều đơn vị',
      'Ma trận phân quyền chi tiết theo vai trò',
      'Quản lý đặt lịch, lịch hẹn & tiền cọc',
      'Xếp lịch ca, chấm công, OT & bảng lương',
      'Thẻ thành viên, tích điểm & chiết khấu nhóm',
      '6 báo cáo phân tích chuyên sâu & dòng tiền',
      '20 lượt / tháng xuất Excel & báo cáo',
      'Ưu tiên hỗ trợ cài đặt danh mục 1-1',
    ],
    cta: 'Chọn gói Nâng cao',
    highlight: true,
  },
  {
    id: 'pro',
    tierKey: 'pro',
    name: 'Chuyên nghiệp',
    badge: '',
    desc: 'Tối đa kiểm soát cho đội ngũ & nhiều chi nhánh',
    monthlyPrice: '99.000đ',
    unit: '/tháng',
    lead: 'Mọi quyền lợi gói Nâng cao, cộng thêm:',
    bullets: [
      '10.000 đơn hàng / tháng • Không giới hạn tuần',
      'Tối đa 5.000 sản phẩm & nguyên liệu',
      '5 Quản lý & 35 Nhân viên (40 tài khoản)',
      'Không giới hạn thiết bị đăng nhập đồng thời',
      'Tới 5 chi nhánh bán hàng & 5 kho hàng',
      'Khóa tọa độ GPS chấm công & bán tại tiệm',
      'Nhật ký thao tác chống sửa, xóa đơn ngầm',
      'Đăng xuất thiết bị nhân viên từ xa 1 chạm',
      'Khóa sổ kế toán chống chỉnh lùi ngày',
      'Xác thực mật khẩu khi xuất dữ liệu Excel',
      'Tự trừ kho định lượng BOM & lệnh sản xuất',
      'Đối soát COD, công nợ & sổ quỹ đa chi nhánh',
      '6 báo cáo phân tích chuyên sâu & P&L',
      'Tích điểm thành viên & phân hạng nhóm khách',
      'Không giới hạn xuất Excel & báo cáo',
      'Hỗ trợ kỹ thuật ưu tiên qua Zalo 1-1',
    ],
    cta: 'Nâng cấp Chuyên nghiệp',
    highlight: false,
  },
];

const COMPARISON_GROUPS = [
  {
    id: 'sales',
    title: 'Bán hàng & Hóa đơn',
    rows: [
      { label: 'Số đơn hàng mỗi tháng', free: '300 đơn', go: '1.500 đơn', plus: '3.000 đơn', pro: '10.000 đơn' },
      { label: 'Quầy POS bán hàng 0 giây & tạo mã VietQR', free: true, go: true, plus: true, pro: true },
      { label: 'In hóa đơn K58 / K80 / A5 / A4 & RawBT', free: true, go: true, plus: true, pro: true },
      { label: 'Giữ nhiều hóa đơn & Bán giao hàng COD', free: true, go: true, plus: true, pro: true },
      { label: 'Đối soát tiền thu hộ COD đa đơn vị', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'inventory',
    title: 'Kho hàng & Định lượng',
    rows: [
      { label: 'Số sản phẩm & nguyên liệu', free: '100 mã', go: '300 mã', plus: '1.000 mã', pro: '5.000 mã' },
      { label: 'Cảnh báo sắp hết hàng & Nhập hàng NCC', free: true, go: true, plus: true, pro: true },
      { label: 'Tự trừ kho nguyên liệu theo định lượng BOM', free: false, go: false, plus: true, pro: true },
      { label: 'Lệnh sản xuất / đóng gói combo', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'hr',
    title: 'Nhân sự & Phân quyền',
    rows: [
      { label: 'Tài khoản nhân sự đăng nhập riêng', free: '1 Chủ tiệm', go: '2 Nhân viên', plus: '2 Quản lý + 8 NV', pro: '5 Quản lý + 35 NV' },
      { label: 'Số thiết bị hoạt động đồng thời', free: '1 thiết bị', go: '3 thiết bị', plus: '8 thiết bị', pro: 'Không giới hạn' },
      { label: 'Xếp lịch ca tuần, chấm công & tính lương', free: false, go: true, plus: true, pro: true },
      { label: 'Ma trận phân quyền chi tiết theo vai trò', free: false, go: false, plus: true, pro: true },
    ],
  },
  {
    id: 'reports',
    title: 'Chi nhánh, Kho & Bảo mật',
    rows: [
      { label: 'Số chi nhánh & kho hàng mặc định', free: '1 CN • 1 Kho', go: '1 CN • 1 Kho', plus: '1 CN • 1 Kho', pro: '5 CN • 5 Kho' },
      { label: 'Sổ Thu – Chi, Công nợ & Báo cáo Lời / Lỗ', free: true, go: true, plus: true, pro: true },
      { label: 'Xuất Excel & báo cáo nâng cao', free: '5 lượt/tháng', go: '10 lượt/tháng', plus: '20 lượt/tháng', pro: 'Không giới hạn' },
      { label: 'Khóa định vị GPS & Nhật ký thao tác chống gian lận', free: false, go: false, plus: false, pro: true },
    ],
  },
];

function formatVnd(n) {
  return `${Number(n || 0).toLocaleString('vi-VN')}đ`;
}

function isValidRealEmail(val) {
  const clean = String(val || '').trim().toLowerCase();
  if (!clean || clean.endsWith('@phone.filedilam.vn')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

function isSafeHttpUrl(url) {
  return /^https?:\/\//i.test(String(url || '').trim());
}

function parseInitialPlanSelection(rawPlanId) {
  const clean = String(rawPlanId || '').trim().toLowerCase();
  if (!clean) {
    return { active: false, tierKey: '', cycle: '6month', addonBranch: 0, addonWarehouse: 0 };
  }
  const parseCycle = (str) => {
    if (str.includes('3month')) return '3month';
    if (str.includes('6month')) return '6month';
    if (str.includes('yearly') || str.includes('2year')) return 'yearly';
    return '6month';
  };
  const cyc = parseCycle(clean);
  if (clean.startsWith('addon_branch') || clean.startsWith('webapp_addon_branch')) {
    return { active: true, tierKey: '', cycle: cyc, addonBranch: 1, addonWarehouse: 0 };
  }
  if (clean.startsWith('addon_warehouse') || clean.startsWith('webapp_addon_warehouse')) {
    return { active: true, tierKey: '', cycle: cyc, addonBranch: 0, addonWarehouse: 1 };
  }
  const m = clean.match(/^(?:webapp_plan_)?(go|plus|pro)(?:_3month|_6month|_yearly|_2year)?$/);
  if (m) {
    return { active: true, tierKey: m[1], cycle: cyc, addonBranch: 0, addonWarehouse: 0 };
  }
  return { active: false, tierKey: '', cycle: '6month', addonBranch: 0, addonWarehouse: 0 };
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
  branchesCount,
  warehousesCount,
  onSelectFree,
  onRequireLogin,
  onUpgradeSuccess,
}) {
  const initialParsed = useMemo(() => parseInitialPlanSelection(initialPlanId), [initialPlanId]);

  const [inCheckoutStep, setInCheckoutStep] = useState(initialParsed.active);
  const [selectedTierKey, setSelectedTierKey] = useState(initialParsed.tierKey);
  const [billingCycle, setBillingCycle] = useState(initialParsed.cycle);
  const [addonBranchQty, setAddonBranchQty] = useState(initialParsed.addonBranch);
  const [addonWarehouseQty, setAddonWarehouseQty] = useState(initialParsed.addonWarehouse);
  const [expandedCards, setExpandedCards] = useState({});

  useEffect(() => {
    if (!initialPlanId) return;
    const parsed = parseInitialPlanSelection(initialPlanId);
    if (!parsed.active) return;
    setInCheckoutStep(true);
    setSelectedTierKey(parsed.tierKey);
    setBillingCycle(parsed.cycle);
    setAddonBranchQty(parsed.addonBranch);
    setAddonWarehouseQty(parsed.addonWarehouse);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  }, [initialPlanId, initialPlanSeq]);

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
  const [sendingVerify, setSendingVerify] = useState(false);
  const [emailNotice, setEmailNotice] = useState('');
  const [verifyLink, setVerifyLink] = useState('');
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
  const isSyntheticAuth = String(user?.email || '').trim().toLowerCase().endsWith('@phone.filedilam.vn');
  const isEmailVerified = Boolean(
    activeRealEmail &&
      ((savedEmail && savedEmail !== resolvedEmail ? false : linkedEmailStatus?.verified === true) ||
        (!isSyntheticAuth &&
          user?.emailVerified &&
          String(user?.email || '').trim().toLowerCase() === activeRealEmail) ||
        (workspace?.ownerProfile?.linkedEmailVerified &&
          String(workspace?.ownerProfile?.linkedEmailVerifiedFor || '').trim().toLowerCase() === activeRealEmail) ||
        (entitlement?.linkedEmailVerified &&
          String(entitlement?.linkedEmailVerifiedFor || '').trim().toLowerCase() === activeRealEmail))
  );

  const normCur = String(currentTier || '').toLowerCase();
  const industryLabel = getIndustryPreset(industryId || 'retail_fnb')?.name || 'Đa ngành';
  const effectiveLimits = limitsProp || getEffectiveLimits(normCur || 'free', false, entitlement);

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
    setBillingCycle((prev) => (CYCLE_MAP[prev] ? prev : '6month'));
    setInCheckoutStep(true);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const handleOpenAddonCheckout = (addonKind) => {
    setSelectedTierKey('');
    setAddonBranchQty(addonKind === 'addon_branch' ? 1 : 0);
    setAddonWarehouseQty(addonKind === 'addon_warehouse' ? 1 : 0);
    setBillingCycle((prev) => (CYCLE_MAP[prev] ? prev : '6month'));
    setInCheckoutStep(true);
    setActiveOrder(null);
    setPaidSuccess(false);
    setOrderError('');
  };

  const handleSendVerification = async () => {
    if (!isValidRealEmail(activeRealEmail)) {
      setOrderError('Vui lòng nhập địa chỉ Email thật hợp lệ trước khi xác thực.');
      return;
    }
    setSendingVerify(true);
    setOrderError('');
    setEmailNotice('');
    setVerifyLink('');
    try {
      if (typeof onSendEmailVerification === 'function' && activeRealEmail === resolvedEmail) {
        const res = await onSendEmailVerification(activeRealEmail);
        if (res && res.ok === true) {
          if (res.verificationLink) setVerifyLink(res.verificationLink);
          setEmailNotice(
            res.message ||
              (res.mode === 'dev_link'
                ? 'Máy chủ chưa cấu hình SMTP, vui lòng mở liên kết xác thực trực tiếp.'
                : `Đã gửi email xác thực tới ${res.maskedEmail || activeRealEmail}. Vui lòng kiểm tra hộp thư.`)
          );
          return;
        }
        if (res && res.ok === false && !isSyntheticAuth) {
          const e = new Error(res.message || res.error || 'Không thể gửi email xác thực lúc này.');
          e.code = res.error || '';
          throw e;
        }
      }
      if (!isSyntheticAuth && auth.currentUser && String(auth.currentUser.email || '').trim().toLowerCase() === activeRealEmail) {
        await sendEmailVerification(auth.currentUser);
        setEmailNotice(`Đã gửi email xác thực tới ${activeRealEmail}. Vui lòng kiểm tra hộp thư đến hoặc thư rác.`);
        return;
      }
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      const resp = await fetch('/api/webapp/send-email-verification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          email: activeRealEmail,
          ...(resolvedWsId ? { workspaceId: resolvedWsId } : {}),
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || json.ok === false) {
        const e = new Error(json.message || json.error || `HTTP_${resp.status}`);
        e.status = resp.status;
        e.code = json.error || '';
        throw e;
      }
      if (json.verificationLink) setVerifyLink(json.verificationLink);
      setEmailNotice(
        json.message ||
          (json.mode === 'dev_link'
            ? 'Máy chủ chưa cấu hình SMTP, vui lòng mở liên kết xác thực trực tiếp.'
            : `Đã gửi email xác thực tới ${json.maskedEmail || activeRealEmail}.`)
      );
    } catch (err) {
      setOrderError(translateAppError(err, 'Không thể gửi email xác thực lúc này.'));
    } finally {
      setSendingVerify(false);
    }
  };

  const activeCycleMeta = CYCLE_MAP[billingCycle] || CYCLE_MAP['6month'];
  const selectedTierObj = TIER_CATALOG.find((t) => t.tierKey === selectedTierKey) || null;
  const basePlanAmount = selectedTierKey ? PLAN_PRICES[selectedTierKey]?.[activeCycleMeta.id] || 0 : 0;
  const branchUnitAmount = PLAN_PRICES.addon_branch?.[activeCycleMeta.id] || 0;
  const warehouseUnitAmount = PLAN_PRICES.addon_warehouse?.[activeCycleMeta.id] || 0;
  const branchAddonAmount = Math.max(0, addonBranchQty) * branchUnitAmount;
  const warehouseAddonAmount = Math.max(0, addonWarehouseQty) * warehouseUnitAmount;
  const totalAmount = basePlanAmount + branchAddonAmount + warehouseAddonAmount;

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
    if (!selectedTierObj && parts.length > 0) {
      return `${parts.join(' ')} (${activeCycleMeta.shortLabel})`;
    }
    return parts.join(' ');
  }, [selectedTierObj, activeCycleMeta.shortLabel, addonBranchQty, addonWarehouseQty]);

  const handleCreateInAppOrder = async () => {
    if (!user || totalAmount <= 0) return;
    setOrderError('');

    const orderItems = [];
    if (selectedTierKey && PLAN_PRICES[selectedTierKey]) {
      orderItems.push({
        product_id: `webapp_plan_${selectedTierKey}${activeCycleMeta.suffix}`,
        qty: 1,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (addonBranchQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_branch${activeCycleMeta.suffix}`,
        qty: addonBranchQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }
    if (addonWarehouseQty > 0) {
      orderItems.push({
        product_id: `webapp_addon_warehouse${activeCycleMeta.suffix}`,
        qty: addonWarehouseQty,
        product_type: 'web_app',
        webapp_industry: industryId || 'retail_fnb',
      });
    }

    const filteredItems = orderItems.filter((it) => Number(it.qty) > 0);
    if (filteredItems.length === 0) {
      setOrderError('Vui lòng chọn ít nhất 1 gói dịch vụ hoặc tiện ích mở rộng.');
      return;
    }

    setCreatingOrder(true);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      let checkoutEmail = activeRealEmail;

      if (!isValidRealEmail(checkoutEmail)) {
        const cleanEmail = String(emailInput || '').trim().toLowerCase();
        if (!isValidRealEmail(cleanEmail)) {
          setOrderError('Vui lòng nhập địa chỉ Email thật hợp lệ (không dùng email SĐT nội bộ).');
          return;
        }
        const saveResp = await fetch('/api/webapp/account-profile', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            linkedEmail: cleanEmail,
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
        setSavedEmail(cleanEmail);
        setEmailInput(cleanEmail);
        checkoutEmail = cleanEmail;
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
          product_name: checkoutSummaryTitle,
          product_type: 'web_app',
          amount: totalAmount,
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
    } catch (err) {
      setOrderError(translateAppError(err, 'Lỗi kết nối máy chủ thanh toán.'));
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

  const resetCheckoutOrderState = () => {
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

  // ==================== BƯỚC 2: CẤU HÌNH ĐƠN & THANH TOÁN VIETQR ====================
  if (inCheckoutStep) {
    const qrUrl = activeOrder
      ? `https://img.vietqr.io/image/${BANK_CODE}-${BANK_ACC}-compact2.png?amount=${activeOrder.amount}&addInfo=${encodeURIComponent(
          activeOrder.transfer_note || activeOrder.order_id
        )}&accountName=${encodeURIComponent(BANK_OWNER)}`
      : '';
    const displayAccountId = formatUserIdentity(user?.email || '');

    return (
      <div className="w-full space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setInCheckoutStep(false);
              resetCheckoutOrderState();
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
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Cột trái: Cấu hình gói, chu kỳ & mua thêm Chi nhánh / Kho */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                {/* Chọn gói cơ bản hoặc chỉ mua thêm */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold font-heading text-slate-900">
                        {selectedTierObj ? `Gói ${selectedTierObj.name}` : 'Mua thêm chi nhánh & kho hàng'}
                      </h3>
                      <p className="text-xs font-light text-slate-900 mt-0.5">
                        Chọn gói dịch vụ, chu kỳ sử dụng và số lượng mở rộng thêm nếu cần.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      {activeCycleMeta.durationLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { id: '', label: 'Chỉ mua thêm' },
                      { id: 'go', label: 'Cơ bản (19k/th)' },
                      { id: 'plus', label: 'Nâng cao (49k/th)' },
                      { id: 'pro', label: 'Chuyên nghiệp (99k/th)' },
                    ].map((opt) => {
                      const active = selectedTierKey === opt.id;
                      return (
                        <button
                          key={opt.id || 'addon-only'}
                          type="button"
                          onClick={() => {
                            setSelectedTierKey(opt.id);
                            resetCheckoutOrderState();
                          }}
                          className={`h-8 px-3 rounded-lg border text-xs transition ${
                            active
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                              : 'border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3 Radio chu kỳ Cách 2 */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">Chọn chu kỳ thanh toán</div>
                  <div role="radiogroup" aria-label="Chu kỳ thanh toán" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {BILLING_CYCLES.map((cyc) => {
                      const selected = activeCycleMeta.id === cyc.id;
                      const previewAmt = selectedTierKey
                        ? PLAN_PRICES[selectedTierKey]?.[cyc.id] || 0
                        : addonBranchQty * (PLAN_PRICES.addon_branch?.[cyc.id] || 0) +
                          addonWarehouseQty * (PLAN_PRICES.addon_warehouse?.[cyc.id] || 0);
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
                          className={`text-left rounded-xl border p-3.5 transition flex flex-col justify-between gap-2 ${
                            selected
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 w-full">
                            <span className="text-xs font-bold font-heading text-slate-900 leading-snug">
                              {cyc.label}
                            </span>
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                                selected ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary)]' : 'border-slate-300 bg-white'
                              }`}
                            >
                              {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                            </span>
                          </div>
                          <div>
                            <div className="text-base font-bold font-heading tracking-tight tabular-nums text-slate-900">
                              {previewAmt > 0 ? formatVnd(previewAmt) : `${cyc.paidMonths} tháng`}
                            </div>
                            <div className="text-[11px] font-light text-slate-900 mt-0.5">
                              Thời hạn {cyc.durationLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2 dòng checkbox stepper mua thêm Chi nhánh & Kho */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900">Mua thêm tài nguyên mở rộng</div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                    {[
                      {
                        key: 'branch',
                        label: 'Mua thêm chi nhánh',
                        monthly: MONTHLY_UNIT_PRICES.addon_branch,
                        cycleUnit: branchUnitAmount,
                        qty: addonBranchQty,
                        setQty: setAddonBranchQty,
                        icon: Building2,
                      },
                      {
                        key: 'warehouse',
                        label: 'Mua thêm kho',
                        monthly: MONTHLY_UNIT_PRICES.addon_warehouse,
                        cycleUnit: warehouseUnitAmount,
                        qty: addonWarehouseQty,
                        setQty: setAddonWarehouseQty,
                        icon: Warehouse,
                      },
                    ].map((row) => {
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
                                {formatVnd(row.monthly)}/tháng &bull; {formatVnd(row.cycleUnit)} / {activeCycleMeta.shortLabel}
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

                {selectedTierObj && (
                  <div className="pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setBenefitsExpanded((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)] py-1"
                    >
                      <span>Quyền lợi nổi bật — Gói {selectedTierObj.name}</span>
                      {benefitsExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </button>
                    {benefitsExpanded && (
                      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-800">
                        {selectedTierObj.bullets.map((line, i) => (
                          <div key={i} className="flex items-start gap-2 leading-snug">
                            <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                            <span>{line}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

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

            {/* Cột phải: Chi tiết hóa đơn sticky */}
            <div className="lg:col-span-5 lg:sticky lg:top-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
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
                {selectedTierObj && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">Gói {selectedTierObj.name}</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(basePlanAmount)}</span>
                  </div>
                )}
                {addonBranchQty > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">+{addonBranchQty} Chi nhánh</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(branchAddonAmount)}</span>
                  </div>
                )}
                {addonWarehouseQty > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-light text-slate-900">+{addonWarehouseQty} Kho hàng</span>
                    <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(warehouseAddonAmount)}</span>
                  </div>
                )}
                {totalAmount <= 0 && (
                  <div className="text-[11px] font-light text-slate-900">
                    Chưa chọn gói hoặc tiện ích mở rộng nào.
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Chu kỳ</span>
                  <span className="font-semibold text-slate-900">
                    {activeCycleMeta.label} ({activeCycleMeta.durationLabel})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Ngành áp dụng</span>
                  <span className="font-semibold text-slate-900">{industryLabel}</span>
                </div>
                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">Tổng thanh toán</span>
                  <span className="text-xl font-bold font-heading text-slate-900 tabular-nums">
                    {formatVnd(totalAmount)}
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

                    {!isValidRealEmail(activeRealEmail) ? (
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-900">
                          Email thật nhận hóa đơn &amp; kích hoạt gói <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="email"
                          placeholder="tenban@gmail.com"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                        <p className="text-[11px] font-light text-slate-900">
                          Hệ thống sẽ tự động lưu Email thật khi bạn tiếp tục tạo mã VietQR.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-slate-900">Email nhận hóa đơn</span>
                          {isEmailVerified ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fdl-primary-text)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                              Đã xác thực Email
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Chưa xác thực Email
                            </span>
                          )}
                        </div>
                        <input
                          type="email"
                          readOnly
                          value={activeRealEmail}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900"
                        />
                        {!isEmailVerified && (
                          <div className="border-l-2 border-amber-500 pl-2.5 py-1 space-y-1.5 text-[11px] text-slate-900">
                            <div className="font-light leading-snug">
                              Hãy xác thực Email để đảm bảo quyền sở hữu gói cước và khôi phục tài khoản.
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={sendingVerify}
                                onClick={handleSendVerification}
                                className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline disabled:opacity-60"
                              >
                                {sendingVerify ? 'Đang gửi...' : 'Gửi email xác thực'}
                              </button>
                              {verifyLink && (
                                <a
                                  href={verifyLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-[var(--fdl-primary-text)] underline"
                                >
                                  Mở liên kết xác thực
                                </a>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-slate-900 mb-1">Số điện thoại / Zalo hỗ trợ</label>
                      <input
                        type="tel"
                        placeholder=""
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                  {emailNotice && (
                    <div className="border-l-2 border-[var(--fdl-primary)] pl-2.5 py-1 text-xs text-slate-900">
                      {emailNotice}
                    </div>
                  )}
                  {orderError && (
                    <div className="border-l-2 border-rose-600 pl-2.5 py-1 text-xs text-rose-700">
                      {orderError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={creatingOrder || totalAmount <= 0}
                    onClick={handleCreateInAppOrder}
                    className="w-full h-11 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition"
                  >
                    {creatingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    <span>{creatingOrder ? 'Đang tạo mã VietQR...' : 'Tiếp tục thanh toán'}</span>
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

        <HardwareAffiliateSection items={filteredHardware} onOpenModal={() => setHardwareModalOpen(true)} />
        {hardwareModal}
      </div>
    );
  }

  // ==================== BƯỚC 1: BẢNG GIÁ 4 GÓI + 4 METERS + SO SÁNH + MỞ RỘNG + AFFILIATE ====================
  const resolvedUsage = usage || {
    productsCount: productsCount ?? 0,
    monthlyOrdersCount: monthlyOrdersCount ?? 0,
    branchesCount: branchesCount ?? 1,
    warehousesCount: warehousesCount ?? 1,
  };

  const extraBranchesCount = Math.max(0, Number(entitlement?.extraBranches || 0));
  const extraWarehousesCount = Math.max(0, Number(entitlement?.extraWarehouses || 0));

  const meterItems = [
    {
      label: 'Sản phẩm',
      used: Number(resolvedUsage.productsCount ?? resolvedUsage.products ?? 0),
      max: Number(effectiveLimits?.maxProducts ?? 100),
      extraNote: '',
    },
    {
      label: 'Đơn hàng / tháng',
      used: Number(resolvedUsage.monthlyOrdersCount ?? resolvedUsage.monthlyOrders ?? resolvedUsage.ordersCount ?? 0),
      max: Number(effectiveLimits?.monthlyOrders ?? 300),
      extraNote: '',
    },
    {
      label: 'Chi nhánh',
      used: Number(resolvedUsage.branchesCount ?? resolvedUsage.branches ?? 1),
      max: Number(effectiveLimits?.maxBranches ?? 1),
      extraNote: extraBranchesCount > 0 ? `+${extraBranchesCount} đã mua thêm` : '',
    },
    {
      label: 'Kho hàng',
      used: Number(resolvedUsage.warehousesCount ?? resolvedUsage.warehouses ?? 1),
      max: Number(effectiveLimits?.maxWarehouses ?? 1),
      extraNote: extraWarehousesCount > 0 ? `+${extraWarehousesCount} đã mua thêm` : '',
    },
  ];

  const DEFAULT_VISIBLE_CAPABILITIES = 6;

  return (
    <div className="w-full space-y-8">
      {/* 1. 4 CỘT BẢNG GIÁ (CHỈ HIỆN GIÁ THÁNG SẠCH) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {TIER_CATALOG.map((t) => {
            const isCurrent =
              normCur === t.tierKey ||
              (normCur === 'starter' && t.tierKey === 'plus') ||
              (normCur === 'lifetime_plus' && t.tierKey === 'plus') ||
              ((normCur === 'lifetime' || normCur === 'lifetime_pro') && t.tierKey === 'pro');
            const isHighlight = t.highlight;
            const isExpanded = Boolean(expandedCards[t.tierKey]);
            const visibleBullets = isExpanded ? t.bullets : t.bullets.slice(0, DEFAULT_VISIBLE_CAPABILITIES);
            const hiddenCount = Math.max(0, t.bullets.length - DEFAULT_VISIBLE_CAPABILITIES);

            return (
              <div
                key={t.tierKey}
                className={`p-4 rounded-xl flex flex-col bg-white border ${
                  isHighlight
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
                      <span>{isCurrent ? 'Gói hiện tại' : t.cta}</span>
                    </button>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex-1 flex flex-col justify-between gap-3 text-xs">
                  <div className="space-y-2.5">
                    <div className="font-semibold text-slate-900 leading-snug">{t.lead}</div>
                    <ul className="space-y-2 text-slate-800">
                      {visibleBullets.map((line, idx) => (
                        <li key={idx} className="flex items-start gap-2 leading-snug">
                          <Check className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--fdl-primary)]" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCards((prev) => ({ ...prev, [t.tierKey]: !prev[t.tierKey] }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline self-start"
                    >
                      <span>{isExpanded ? 'Thu gọn' : `Xem thêm (${hiddenCount})`}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-light text-slate-900">
          <span>Thanh toán VietQR kích hoạt tự động trong 3–10 giây • Tặng thêm tháng khi đăng ký 6 hoặc 12 tháng</span>
          <span>Đơn vị: VNĐ • Giá đã bao gồm cập nhật tính năng mới</span>
        </div>
      </div>

      {/* 2. 4 METERS MỨC SỬ DỤNG THỰC TẾ */}
      <section className="space-y-3" aria-label="Mức sử dụng hiện tại">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold font-heading text-slate-900">
              Mức sử dụng thực tế của cửa hàng
            </h3>
            <p className="text-xs font-light text-slate-900 mt-0.5">
              Đang áp dụng hạn mức gói <strong className="font-semibold text-slate-900">{getTierDisplayName(normCur || 'free')}</strong>
              {entitlement?.grandfathering ? ' • Bảo lưu hạn mức cũ' : ''}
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
                    {m.used.toLocaleString('vi-VN')} / {isUnlimited ? '∞' : m.max.toLocaleString('vi-VN')}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-sm transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                {m.extraNote && (
                  <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] leading-tight">
                    {m.extraNote}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. BẢNG SO SÁNH CHI TIẾT VỚI ACCORDION */}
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

      {/* 4. MỞ RỘNG LINH HOẠT: +1 CHI NHÁNH (49K/TH) & +1 KHO (29K/TH) + KHO MẪU /ECOM */}
      <section className="space-y-3" aria-label="Mở rộng linh hoạt theo nhu cầu">
        <div>
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">
            Mở rộng linh hoạt theo nhu cầu
          </h3>
          <p className="text-xs font-light text-slate-900 mt-0.5">
            Chỉ mua thêm đúng chi nhánh hoặc kho hàng cần dùng mà không cần đổi sang gói cao hơn nếu chưa cần thiết.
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
                  <div className="text-xs font-semibold text-slate-900">+1 Chi nhánh</div>
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">49.000đ/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Mở thêm 1 điểm bán hàng độc lập trên cùng tài khoản quản lý của cửa hàng.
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
                  <div className="text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">29.000đ/tháng</div>
                </div>
              </div>
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                Mở thêm 1 kho lưu trữ hàng hóa &amp; nguyên vật liệu tách biệt theo từng điểm chứa.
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

      {/* 5. HARDWARE AFFILIATES (NẾU CÓ) */}
      <HardwareAffiliateSection items={filteredHardware} onOpenModal={() => setHardwareModalOpen(true)} />
      {hardwareModal}
    </div>
  );
}
