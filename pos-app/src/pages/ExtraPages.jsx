import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  Ban,
  Bell,
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  HelpCircle,
  ImagePlus,
  Link2,
  MoreVertical,
  Package,
  Palette,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db } from '../firebase';
import { getProvincesLevel2, getWardsByProvince } from '../services/vnAddressData';
import {
  getPosLockModeStorage,
  normalizeDateToYmd,
  normalizePosLockIdleMinutes,
  SECURITY_NAV_LABELS,
  setPosLockModeStorage,
} from '../services/auditLog';
import {
  hashManagerPasscode,
  isValidSixDigitPasscode,
  verifyManagerPasscode,
} from '../services/crypto';
import BankPicker, { findBankByBin } from '../components/BankPicker';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import PasswordConfirmDialog from '../components/PasswordConfirmDialog';
import ReceiptModal, { DocumentPrintPreview } from '../components/ReceiptModal';
import { buildQrSvgDataUrl } from '../services/qrSvg';
import SaasSelect from '../components/SaaSSelect';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import AddressPicker2Level, { composeFullAddress } from '../components/AddressPicker2Level';
import IndustryPicker from '../components/IndustryPicker';
import PricingSection from '../components/PricingSection';
import { translateAppError } from '../services/errorMessages';
import {
  formatSessionProgressLabel,
  isSessionPackageExpired,
  isSessionPackageUsable,
} from '../services/sessionPackages';
import {
  DEFAULT_CUSTOMER_GROUPS,
  DEFAULT_LOYALTY_CONFIG,
  getDefaultCatalogs,
} from '../services/masterCatalogs';
import { evaluateStoreSetup, isDemoRecord, isSoftDeletedRecord } from '../services/setupProgress';
import {
  CORE_12_MODULES,
  INDUSTRY_CATEGORIES_L1,
  getDefaultBusinessTypesForIndustry,
  getModuleDisplayLabel,
  getServiceSpotLabels,
  isSpaBeautyIndustry,
  normalizeIndustryId,
  resolveIndustryPosFeatures,
  resolveIndustryPreset,
  resolveWorkspaceBusinessTypes,
  resolveWorkspaceEnabledModules,
  syncModulesAndPosToggles,
} from '../services/industryPresets';
import { FNB_OPTION_INDUSTRIES } from '../components/SidebarNav';
import * as shopThemeService from '../services/shopTheme';
import {
  COLOR_FAMILIES,
  COLOR_PAIR_PRESETS,
  loadShopBrand,
  saveShopBrand,
  resizeImageToDataUrl,
  getProductVisual,
  getShopTheme,
} from '../services/shopTheme';
import * as quotaService from '../services/quota';
import {
  buildUsageMeters,
  buildVietQrUrl,
  canUseProAction,
  DEFAULT_PRINT_PAPER_SIZES_BY_TYPE,
  DEFAULT_ROLE_PERMISSIONS,
  formatOwnerCode,
  formatUserIdentity,
  getPlanExpiryMeta,
  getTierDisplayName,
  normalizeVietQrName,
  PERMISSION_DEFINITIONS,
  resolvePaperSizeForDocType,
  slugifyShopName,
  summarizePeriodFinancials,
} from '../services/quota';

const resolveLocationKind = (item) => {
  if (typeof quotaService.getLocationKind === 'function') {
    return quotaService.getLocationKind(item);
  }
  if (item?.kind === 'branch' || item?.kind === 'warehouse') return item.kind;
  const id = String(item?.id || '').toUpperCase();
  if (id.startsWith('CN-') || id.startsWith('BR-')) return 'branch';
  return 'warehouse';
};
import {
  CORE_VERSION,
  DEFAULT_NOTIFICATION_SETTINGS,
  buildFollowUpReminderMessage,
  checkInCustomerPackageTransaction,
  computeUtilityMeterReading,
  deleteFoodAppConfig,
  deleteGhnConfig,
  deleteGhtkConfig,
  deletePaymentGatewayConfig,
  deleteVtpConfig,
  deleteWorkspaceSubdoc,
  ensureWorkspaceShopCode,
  generateRecordId,
  getCustomerFollowUpAlert,
  getFoodAppConfig,
  getGhnConfig,
  getGhtkConfig,
  getPaymentGatewayConfig,
  getVtpConfig,
  isValidShopCode,
  loadDemoSubcollection,
  normalizeCustomerVehicles,
  normalizeShiftTemplates,
  refreshGhnStores,
  refreshGhtkStores,
  refreshVtpStores,
  regenerateWorkspaceShopCode,
  saveCustomerFollowUp,
  saveCustomerUtilityMeterReading,
  saveCustomerVehicles,
  saveDemoSubcollection,
  saveFoodAppConfig,
  saveGhnConfig,
  saveGhtkConfig,
  savePaymentGatewayConfig,
  saveVtpConfig,
  saveWorkspaceSubdoc,
  syncShopCodeMetadata,
} from '../services/posStore';
import { DEFAULT_CARRIER_OPTIONS, VTP_SERVICE_OPTIONS, formatZaloPhone } from '../services/shippingExcel';
import FilterDropdown from '../components/FilterDropdown';
import PeriodFilterBar, { formatPeriodLabel } from '../components/PeriodFilterBar';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const normalizePhoneKey = (phone) => String(phone || '').replace(/[\s.\-()]/g, '').trim();

const isPresetOrGenericShopName = (name, targetIndustryId) => {
  if (typeof shopThemeService.isGenericOrOtherPresetShopName === 'function') {
    return shopThemeService.isGenericOrOtherPresetShopName(name, targetIndustryId);
  }
  const clean = String(name || '').trim().toLowerCase();
  if (!clean || clean === 'cửa hàng của tôi') return true;
  if (targetIndustryId !== 'retail_fnb' && clean === 'tiệm cà phê & bánh') return true;
  return INDUSTRY_CATEGORIES_L1.some(
    (cat) => cat.id !== targetIndustryId && String(cat.defaultShopName || '').trim().toLowerCase() === clean
  );
};

const DEFAULT_TABLE_AREAS = [
  {
    id: 'AREA-1',
    name: 'Tầng trệt',
    tables: [
      'Bàn 01',
      'Bàn 02',
      'Bàn 03',
      'Bàn 04',
      'Bàn 05',
      'Bàn 06',
      'Bàn 07',
      'Bàn 08',
      'Bàn 09',
      'Bàn 10',
      'Bàn 11',
      'Bàn 12',
    ],
  },
];

const DEFAULT_SPA_BED_AREAS = [
  {
    id: 'SPA-AREA-1',
    name: 'Khu vực phòng / giường',
    tables: [
      'Giường 01',
      'Giường 02',
      'Giường 03',
      'Giường 04',
      'Giường 05',
      'Giường 06',
      'Giường 07',
      'Giường 08',
    ],
  },
];

function normalizeTableAreasList(raw, isSpa = false) {
  if (!Array.isArray(raw)) return isSpa ? DEFAULT_SPA_BED_AREAS : DEFAULT_TABLE_AREAS;
  return raw
    .filter((a) => a && typeof a === 'object')
    .map((a, idx) => {
      const name = String(a.name || '').trim() || `Khu vực ${idx + 1}`;
      const tables = Array.isArray(a.tables)
        ? Array.from(new Set(a.tables.map((t) => String(t || '').trim()).filter(Boolean)))
        : [];
      return {
        id: String(a.id || '').trim() || `AREA-${idx + 1}`,
        name,
        tables,
      };
    });
}

function parseTableNamesText(rawText) {
  return Array.from(
    new Set(
      String(rawText || '')
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

const POS_SPECIAL_FEATURE_ITEMS = [
  {
    key: 'enableTicketFlow',
    title: 'Phiếu nhận – Hẹn trả & Tiền cọc',
    desc: 'Quản lý ngày giờ hẹn trả đồ, tình trạng tiếp nhận và tiền cọc tại quầy POS',
  },
  {
    key: 'enableGiftCard',
    title: 'Ảnh mẫu thành phẩm & Thiệp chúc',
    desc: 'Đính kèm ảnh mẫu sản phẩm và lời nhắn thiệp chúc lên đơn hàng & phiếu in',
  },
  {
    key: 'enableContractMilestones',
    title: 'Hợp đồng & Thu tiền theo đợt',
    desc: 'Chia tiến độ thanh toán nhiều đợt cho đơn hàng, hợp đồng và công trình',
  },
  {
    key: 'enableUtilityMeter',
    title: 'Chốt chỉ số Điện – Nước',
    desc: 'Nhập số điện, nước đầu kỳ – cuối kỳ và cộng tự động vào hóa đơn thuê phòng',
  },
  {
    key: 'enableVehicleTracking',
    title: 'Biển số xe & Nhắc bảo dưỡng',
    desc: 'Ghi nhận biển số xe, số km và nhắc lịch bảo dưỡng định kỳ trên hóa đơn',
  },
];

const PRINT_DOC_TYPES = [
  { id: 'sales_receipt', label: 'Hóa đơn bán hàng' },
  { id: 'provisional', label: 'Phiếu tạm tính' },
  { id: 'delivery', label: 'Phiếu giao hàng' },
  { id: 'label', label: 'Tem nhãn / Tem ly' },
  { id: 'return', label: 'Phiếu trả / hoàn hàng' },
  { id: 'stock_in', label: 'Phiếu nhập kho' },
  { id: 'cash_in', label: 'Phiếu thu' },
  { id: 'cash_out', label: 'Phiếu chi' },
  { id: 'warranty', label: 'Phiếu bảo hành' },
];

const CATALOG_GROUPS_META = [
  {
    id: 'productCategories',
    title: 'Nhóm / Danh mục sản phẩm',
    description: 'Phân loại hàng hóa, món ăn hoặc dịch vụ đang kinh doanh',
    unitWord: 'nhóm hàng',
  },
  {
    id: 'units',
    title: 'Đơn vị tính (ĐVT)',
    description: 'Đơn vị bán lẻ, đóng gói và quy đổi khi nhập kho',
    unitWord: 'đơn vị',
  },
  {
    id: 'expenseCategories',
    title: 'Khoản mục chi phí',
    description: 'Phân loại định phí và biến phí trên Sổ Thu – Chi',
    unitWord: 'khoản mục',
  },
  {
    id: 'incomeSources',
    title: 'Nguồn thu khác',
    description: 'Các khoản thu ngoài hoạt động bán hàng trực tiếp tại quầy',
    unitWord: 'nguồn thu',
  },
  {
    id: 'paymentAccounts',
    title: 'Tài khoản quỹ & Ngân hàng',
    description: 'Két tiền mặt, ví điện tử và tài khoản nhận chuyển khoản',
    unitWord: 'tài khoản',
  },
  {
    id: 'salesChannels',
    title: 'Kênh bán hàng nội bộ',
    description: 'Nguồn đơn tại quầy POS, mang đi, giao tận nơi và đặt lịch',
    unitWord: 'kênh bán',
  },
  {
    id: 'warehouses',
    title: 'Kho hàng & Chi nhánh',
    description: 'Danh sách điểm bán và kho lưu trữ hàng hóa',
    unitWord: 'kho',
  },
];

function normalizeVnText(str) {
  return String(str || '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function SearchableAddressSelect({
  value = '',
  options = [],
  placeholder = 'Chọn...',
  searchPlaceholder = 'Tìm nhanh...',
  emptyLabel = 'Không tìm thấy kết quả phù hợp.',
  allowClear = false,
  allowCustom = false,
  clearLabel = 'Bỏ chọn',
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  const filtered = useMemo(() => {
    const q = normalizeVnText(query);
    if (!q) return options;
    const qStripped = q.replace(/^(phuong|p\.?|xa|x\.?|thi tran|tt\.?|dac khu|tp\.?|thanh pho|tinh)\s+/i, '').trim();
    return (options || []).filter((opt) => {
      const n = normalizeVnText(opt);
      return n.includes(q) || (qStripped && n.includes(qStripped));
    });
  }, [options, query]);

  const trimmedQuery = query.trim();
  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return true;
    const q = normalizeVnText(trimmedQuery);
    return (options || []).some((opt) => normalizeVnText(opt) === q);
  }, [options, trimmedQuery]);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative group">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 text-xs text-left flex items-center justify-between gap-2 focus:outline-none focus:border-[var(--fdl-primary)] transition"
      >
        <span className={`truncate ${value ? 'text-slate-900' : 'text-slate-400'}`}>
          {value || placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-all duration-150 ${
            open ? 'opacity-100 rotate-180' : 'opacity-0 group-hover:opacity-100'
          }`}
        />
      </button>
      {open && (
        <div className="absolute left-0 right-0 mt-1 z-40 rounded-lg border border-slate-200 bg-white shadow-lg overflow-hidden animate-popover-in">
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && allowCustom && trimmedQuery) {
                    e.preventDefault();
                    const picked = filtered.length > 0 ? filtered[0] : trimmedQuery;
                    onChange?.(picked);
                    setOpen(false);
                    setQuery('');
                  }
                }}
                placeholder={searchPlaceholder}
                className="w-full h-8 pl-8 pr-2 rounded-md border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
            {allowClear && value && (
              <button
                type="button"
                onClick={() => {
                  onChange?.('');
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full px-3 py-2 text-left text-xs text-slate-500 hover:bg-slate-50"
              >
                {clearLabel}
              </button>
            )}
            {filtered.length === 0 ? (
              allowCustom && trimmedQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange?.(trimmedQuery);
                    setOpen(false);
                    setQuery('');
                  }}
                  className="w-full px-3 py-2.5 text-left text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] transition"
                >
                  Dùng &ldquo;{trimmedQuery}&rdquo;
                </button>
              ) : (
                <div className="px-3 py-4 text-center text-xs font-light text-slate-900">
                  {emptyLabel}
                </div>
              )
            ) : (
              <>
                {filtered.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      onChange?.(item);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                      value === item
                        ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                        : 'text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{item}</span>
                    {value === item && <Check className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />}
                  </button>
                ))}
                {allowCustom && trimmedQuery && !hasExactMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange?.(trimmedQuery);
                      setOpen(false);
                      setQuery('');
                    }}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--fdl-primary-text)] bg-slate-50/70 hover:bg-[var(--fdl-primary-soft)] transition"
                  >
                    Dùng &ldquo;{trimmedQuery}&rdquo;
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function parseDmyStrict(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  return null;
}

function dmyToIsoStrict(val) {
  const norm = parseDmyStrict(val);
  if (!norm) return '';
  return `${norm.slice(6, 10)}-${norm.slice(3, 5)}-${norm.slice(0, 2)}`;
}

function ymdToDmyDisplay(ymd) {
  const norm = normalizeDateToYmd(ymd);
  if (!norm) return '';
  return `${norm.slice(8, 10)}/${norm.slice(5, 7)}/${norm.slice(0, 4)}`;
}

/**
 * 1. FALLBACK BÁO CÁO LỜI / LỖ (Đã nâng cấp lên ReportsCatalogPage)
 */
export function DailyReportPage({
  orders = [],
  cashbook = [],
  products = [],
  period: controlledPeriod,
  onChangePeriod,
  onGoOrders,
  onGoShifts,
}) {
  const [localPeriodMode, setLocalPeriodMode] = useState('7d');
  const periodMode = controlledPeriod || localPeriodMode;
  const setPeriodMode = onChangePeriod || setLocalPeriodMode;

  const summary = useMemo(
    () => summarizePeriodFinancials({ orders, cashbook, products, period: periodMode }),
    [orders, cashbook, products, periodMode]
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <span className="w-2 h-2 rounded-full bg-[var(--fdl-primary)] inline-block shrink-0" />
          <span className="text-sm font-bold text-slate-900 whitespace-nowrap">Tóm tắt Lời / Lỗ</span>
          <span className="text-xs font-light text-slate-900 truncate">&bull; {formatPeriodLabel(periodMode)}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PeriodFilterBar
            period={periodMode}
            onChange={setPeriodMode}
            orders={orders}
            cashbook={cashbook}
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In tổng kết</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
          <div className="px-4 py-3">
            <div className="text-[11px] font-light text-slate-900">Tổng thu ({summary.orderCount} đơn)</div>
            <div className="text-base font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">{formatVnd(summary.totalIn)}</div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-light text-slate-900">Giá vốn hàng bán</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{formatVnd(summary.totalCogs)}</div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-light text-slate-900">Chi phí ({summary.outCount} phiếu)</div>
            <div className="text-base font-bold text-rose-600 tabular-nums mt-0.5">{formatVnd(summary.totalOut)}</div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[11px] font-light text-slate-900">Lãi ròng ({summary.marginPct}%)</div>
            <div className={`text-base font-bold tabular-nums mt-0.5 ${summary.profit < 0 ? 'text-rose-600' : 'text-[var(--fdl-primary-text)]'}`}>
              {formatVnd(summary.profit)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {typeof onGoOrders === 'function' && (
            <button
              type="button"
              onClick={onGoOrders}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Xem hóa đơn &amp; vận đơn
            </button>
          )}
          {typeof onGoShifts === 'function' && (
            <button
              type="button"
              onClick={onGoShifts}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Kiểm két &amp; Chốt ca
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 2. HÀNG SẮP HẾT CẦN NHẬP (Archetype 1 — Master Table)
 */
function LowStockThumb({ item }) {
  const src = item?.imageUrl || item?.image || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={item?.displayName || item?.name || ''}
        onError={() => setImgError(true)}
        className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
      />
    );
  }

  const visual = getProductVisual(item);
  if (visual.colorHex) {
    return (
      <div
        className="w-9 h-9 rounded-md border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0"
        style={{ backgroundColor: `${visual.colorHex}18`, color: visual.colorHex }}
        title={item?.displayName || item?.name || ''}
      >
        {visual.initials}
      </div>
    );
  }

  return (
    <div
      className="w-9 h-9 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0"
      title={item?.displayName || item?.name || ''}
    >
      {visual.initials}
    </div>
  );
}

export function LowStockPage({ products = [], onGoInventory, onOpenTour }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'out' | 'low'

  const lowItems = useMemo(
    () =>
      (products || [])
        .filter((p) => {
          if (!p || p.active === false || p.status === 'cancelled' || p.deletedAt || p.deletedAtMs) {
            return false;
          }
          const minLimit = Math.max(0, Number(p.minStock ?? 5));
          return Number(p.stock ?? 0) <= minLimit;
        })
        .sort((a, b) => Number(a.stock ?? 0) - Number(b.stock ?? 0)),
    [products]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lowItems.filter((item) => {
      const stock = Number(item.stock ?? 0);
      if (statusFilter === 'out' && stock > 0) return false;
      if (statusFilter === 'low' && stock <= 0) return false;
      if (!q) return true;
      return (
        String(item.displayName || item.name || '').toLowerCase().includes(q) ||
        String(item.id || '').toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.sku || '').toLowerCase().includes(q)
      );
    });
  }, [lowItems, query, statusFilter]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, mã SP, danh mục..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'out', label: 'Hết hàng' },
              { value: 'low', label: 'Sắp hết' },
            ]}
          />
          <span className="text-xs font-light text-slate-900 tabular-nums whitespace-nowrap hidden sm:inline">
            {filteredItems.length} mặt hàng cần nhập
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              typeof onOpenTour === 'function'
                ? onOpenTour('lowstock')
                : window.dispatchEvent(new CustomEvent('fdl:open-tour', { detail: { screen: 'lowstock' } }))
            }
            title="Hướng dẫn nhanh"
            aria-label="Hướng dẫn nhanh"
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoInventory}
            title="Nhập hàng ngay"
            aria-label="Nhập hàng ngay"
            className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Sản phẩm</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Danh mục</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Tồn kho</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Định mức tối thiểu</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                  {lowItems.length === 0
                    ? 'Kho hàng vẫn còn đầy đủ! Chưa có mặt hàng nào chạm mức tồn tối thiểu.'
                    : 'Không tìm thấy mặt hàng phù hợp với bộ lọc hiện tại.'}
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => {
                const stock = Number(item.stock ?? 0);
                const minStock = Math.max(0, Number(item.minStock ?? 5));
                const isOut = stock <= 0;
                return (
                  <tr
                    key={item.id}
                    className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LowStockThumb item={item} />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-slate-900 truncate">
                            {item.displayName || item.name}
                          </div>
                          <div className="font-mono text-xs font-light text-slate-900">{item.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-light text-slate-900">
                      {item.category || 'Sản phẩm'}
                    </td>
                    <td className={`px-3.5 py-2.5 text-right text-xs font-semibold tabular-nums whitespace-nowrap ${isOut ? 'text-rose-600' : 'text-amber-700'}`}>
                      {stock}{item.unit ? ` ${item.unit}` : ''}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-xs font-light text-slate-900 tabular-nums whitespace-nowrap">
                      {minStock}{item.unit ? ` ${item.unit}` : ''}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span className={`w-1.5 h-1.5 rounded-full ${isOut ? 'bg-rose-500' : 'bg-amber-500'}`} />
                        <span className={isOut ? 'text-rose-700' : 'text-amber-700'}>
                          {isOut ? 'Hết hàng' : 'Sắp hết'}
                        </span>
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={onGoInventory}
                        className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] hover:text-[var(--fdl-primary-text)] text-xs font-semibold text-slate-700 transition"
                      >
                        Nhập thêm
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 3. KHÁCH HÀNG, NHÓM KHÁCH HÀNG & THẺ THÀNH VIÊN (Item 32.3)
 */
const CUSTOMER_GROUPS_FALLBACK = ['Khách lẻ', 'Khách quen', 'Khách sỉ', 'VIP'];
const CUSTOMER_TYPES = ['Cá nhân', 'Công ty'];
const SUPPLIER_GROUPS = ['Xưởng sản xuất', 'Nhà phân phối', 'Đại lý sỉ', 'Khác'];

const todayDdMmYyyy = () => new Date().toISOString().slice(0, 10).split('-').reverse().join('/');

function normalizeCustomersSubTab(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'group' || s === 'groups' || s === 'customer_groups') return 'groups';
  if (s === 'loyalty' || s === 'customer_loyalty') return 'loyalty';
  return 'list';
}

export function CustomersPage({
  user,
  wsId,
  isDemoMode,
  cashbook = [],
  orders = [],
  bookings = [],
  partners = [],
  shopBrand = null,
  branchId = '',
  customerGroups: customerGroupsProp = null,
  loyaltyConfig: loyaltyConfigProp = null,
  preset = null,
  initialLedgerKind = 'customer',
  initialSubTab = '',
  routeIntent = null,
  onClearRouteIntent,
  onQuickBookingForCustomer,
  onCollectDebt,
  onLocalCashbookAdd,
  onLocalCashbookDelete,
  onLocalPartnerSave,
  onLocalPartnerDelete,
  onSaveSubdoc,
  onDeleteSubdoc,
  onGoCashbook,
  onLogAudit,
  onOpenTour,
  onToast,
}) {
  const [activeSubTab, setActiveSubTab] = useState(() =>
    initialLedgerKind === 'supplier' ? 'list' : normalizeCustomersSubTab(initialSubTab)
  ); // 'list' | 'groups' | 'loyalty'
  const [query, setQuery] = useState('');
  const [ledgerKind, setLedgerKind] = useState(initialLedgerKind || 'customer'); // 'customer' | 'supplier'

  useEffect(() => {
    if (initialLedgerKind === 'supplier') {
      setLedgerKind('supplier');
      setActiveSubTab('list');
      return;
    }
    if (initialLedgerKind === 'customer') {
      setLedgerKind('customer');
    }
    if (initialSubTab) {
      setActiveSubTab(normalizeCustomersSubTab(initialSubTab));
    }
  }, [initialLedgerKind, initialSubTab]);

  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'debt' | 'paid' | 'cancelled'
  const [groupStatusFilter, setGroupStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState('');
  const [showExtended, setShowExtended] = useState(false);
  const [confirmDebtRow, setConfirmDebtRow] = useState(null);
  const [confirmDeletePartner, setConfirmDeletePartner] = useState(null);
  const [confirmCancelDebt, setConfirmCancelDebt] = useState(null);
  const [confirmPkgAction, setConfirmPkgAction] = useState(null);
  const [pkgBusyId, setPkgBusyId] = useState('');
  const [openMenuKey, setOpenMenuKey] = useState(null);

  // Unified Partner + Debt 2-Tier form state
  const [partnerKind, setPartnerKind] = useState('customer'); // 'customer' | 'supplier'
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [customerGroup, setCustomerGroup] = useState('Khách quen');
  const [customerType, setCustomerType] = useState('Cá nhân');
  const [supplierGroup, setSupplierGroup] = useState('Nhà phân phối');
  const [partnerEmail, setPartnerEmail] = useState('');
  const [debtAmount, setDebtAmount] = useState('');

  // Tier 2 extended fields
  const [address, setAddress] = useState('');
  const [province, setProvince] = useState('');
  const [ward, setWard] = useState('');
  const [birthday, setBirthday] = useState('');
  const [socialLink, setSocialLink] = useState('');
  const [taxId, setTaxId] = useState('');
  const [invoiceCompanyName, setInvoiceCompanyName] = useState('');
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtRefCode, setDebtRefCode] = useState('');
  const [debtTitle, setDebtTitle] = useState('');
  const [partnerDrawerTab, setPartnerDrawerTab] = useState('info'); // 'info' | 'care' | 'vehicles' | 'utility'
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [nextFollowUpNote, setNextFollowUpNote] = useState('');
  const [newCareNote, setNewCareNote] = useState('');
  const [careSaving, setCareSaving] = useState(false);
  // VII.1 Utility meter reading form state
  const [utilMonthKey, setUtilMonthKey] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [utilElectricStart, setUtilElectricStart] = useState('0');
  const [utilElectricEnd, setUtilElectricEnd] = useState('0');
  const [utilElectricRate, setUtilElectricRate] = useState('3500');
  const [utilWaterStart, setUtilWaterStart] = useState('0');
  const [utilWaterEnd, setUtilWaterEnd] = useState('0');
  const [utilWaterRate, setUtilWaterRate] = useState('15000');
  const [utilSaving, setUtilSaving] = useState(false);
  // VII.2 Vehicle profiles state
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [vehicleCurrentOdo, setVehicleCurrentOdo] = useState('');
  const [vehicleNextOdo, setVehicleNextOdo] = useState('');
  const [vehicleNextDate, setVehicleNextDate] = useState('');
  const [vehicleNote, setVehicleNote] = useState('');
  const [vehicleSaving, setVehicleSaving] = useState(false);
  const [msg, setMsg] = useState('');

  // Customer Groups state (CGR-XXXXXX)
  const [localGroups, setLocalGroups] = useState(() =>
    loadDemoSubcollection(wsId || 'demo', 'customerGroups', DEFAULT_CUSTOMER_GROUPS)
  );
  const effectiveGroups = useMemo(() => {
    if (Array.isArray(customerGroupsProp) && customerGroupsProp.length > 0) {
      return customerGroupsProp;
    }
    return localGroups;
  }, [customerGroupsProp, localGroups]);

  const [groupDrawerOpen, setGroupDrawerOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDiscount, setGroupDiscount] = useState('0');
  const [groupMinSpend, setGroupMinSpend] = useState('0');
  const [groupNote, setGroupNote] = useState('');
  const [groupSaving, setGroupSaving] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(null);

  // Loyalty Config state (LOY / default)
  const resolvedInitialLoyalty = useMemo(() => {
    const baseDefaults = {
      freeDrinkPoints: 100,
      freeDrinkMaxValue: 45000,
      ...DEFAULT_LOYALTY_CONFIG,
    };
    if (loyaltyConfigProp && typeof loyaltyConfigProp === 'object') {
      if (Array.isArray(loyaltyConfigProp)) {
        return { ...baseDefaults, ...(loyaltyConfigProp[0] || {}) };
      }
      return { ...baseDefaults, ...loyaltyConfigProp };
    }
    const cached = loadDemoSubcollection(wsId || 'demo', 'loyaltyConfig', []);
    return { ...baseDefaults, ...(cached[0] || {}) };
  }, [loyaltyConfigProp, wsId]);

  const [loyaltyForm, setLoyaltyForm] = useState(resolvedInitialLoyalty);
  const [loyaltySaving, setLoyaltySaving] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef(null);

  useEffect(() => {
    if (!actionsOpen && !openMenuKey) return undefined;
    const handleOutside = (e) => {
      if (actionsOpen && actionsRef.current && !actionsRef.current.contains(e.target)) {
        setActionsOpen(false);
      }
      if (openMenuKey && !e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuKey(null);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setActionsOpen(false);
        setOpenMenuKey(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [actionsOpen, openMenuKey]);

  useEffect(() => {
    setLoyaltyForm(resolvedInitialLoyalty);
  }, [resolvedInitialLoyalty]);

  const provincesList = useMemo(() => getProvincesLevel2(), []);
  const availableWards = useMemo(() => getWardsByProvince(province), [province]);

  const activePartner = useMemo(
    () => (partners || []).find((p) => p.id === editingPartnerId) || null,
    [partners, editingPartnerId]
  );

  const activePartnerVehicles = useMemo(
    () => normalizeCustomerVehicles(activePartner?.vehicles || []),
    [activePartner?.vehicles]
  );

  const activePartnerUtilityReadings = useMemo(
    () =>
      (Array.isArray(activePartner?.utilityMeterReadings) ? activePartner.utilityMeterReadings : []).filter(
        (r) => r && typeof r === 'object'
      ),
    [activePartner?.utilityMeterReadings]
  );

  const activePartnerOrders = useMemo(() => {
    if (!editingPartnerId || partnerKind !== 'customer') return [];
    const partnerPhoneKey = normalizePhoneKey(activePartner?.phone || partnerPhone);
    return (orders || [])
      .filter((o) => {
        if (!o || o.status === 'cancelled' || o.shippingStatus === 'cancelled') return false;
        const matchById = Boolean(o.customerId && o.customerId === editingPartnerId);
        const matchByPhone = Boolean(
          partnerPhoneKey && normalizePhoneKey(o.customerPhone) === partnerPhoneKey
        );
        return matchById || matchByPhone;
      })
      .sort((a, b) => {
        const msA = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime() || 0;
        const msB = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime() || 0;
        return msB - msA;
      });
  }, [orders, editingPartnerId, partnerKind, activePartner?.phone, partnerPhone]);

  const activePartnerBookings = useMemo(() => {
    if (!editingPartnerId || partnerKind !== 'customer') return [];
    const partnerPhoneKey = normalizePhoneKey(activePartner?.phone || partnerPhone);
    return (bookings || [])
      .filter((b) => {
        if (!b || b.status === 'cancelled' || b.active === false) return false;
        const matchById = Boolean(b.customerId && b.customerId === editingPartnerId);
        const matchByPhone = Boolean(
          partnerPhoneKey && normalizePhoneKey(b.customerPhone) === partnerPhoneKey
        );
        return matchById || matchByPhone;
      })
      .sort((a, b) => String(b.bookingDate || '').localeCompare(String(a.bookingDate || '')));
  }, [bookings, editingPartnerId, partnerKind, activePartner?.phone, partnerPhone]);

  const activePartnerPointHistory = useMemo(() => {
    if (!editingPartnerId || partnerKind !== 'customer') return [];
    const partnerPhoneKey = normalizePhoneKey(activePartner?.phone || partnerPhone);
    return (orders || [])
      .filter((o) => {
        if (!o || o.status === 'cancelled' || o.shippingStatus === 'cancelled') return false;
        const matchById = Boolean(o.customerId && o.customerId === editingPartnerId);
        const matchByPhone = Boolean(
          partnerPhoneKey && normalizePhoneKey(o.customerPhone) === partnerPhoneKey
        );
        if (!matchById && !matchByPhone) return false;
        return (
          Number(o.pointsEarned) > 0 ||
          Number(o.pointsRedeemed) > 0 ||
          Number(o.pointsDiscountAmount) > 0 ||
          o.loyaltyBalanceAfter !== undefined
        );
      })
      .sort((a, b) => {
        const msA = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime() || 0;
        const msB = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime() || 0;
        return msB - msA;
      });
  }, [orders, editingPartnerId, partnerKind, activePartner?.phone, partnerPhone]);

  const groupNameOptions = useMemo(() => {
    const names = effectiveGroups
      .filter((g) => g && g.status !== 'cancelled' && g.active !== false && !g.deletedAt && !g.deletedAtMs)
      .map((g) => g.name)
      .filter(Boolean);
    return names.length > 0 ? names : CUSTOMER_GROUPS_FALLBACK;
  }, [effectiveGroups]);

  const resetForm = (nextKind = ledgerKind) => {
    setEditingPartnerId('');
    setPartnerKind(nextKind === 'supplier' ? 'supplier' : 'customer');
    setPartnerName('');
    setPartnerPhone('');
    setCustomerGroup(groupNameOptions[1] || groupNameOptions[0] || 'Khách quen');
    setCustomerType('Cá nhân');
    setSupplierGroup('Nhà phân phối');
    setPartnerEmail('');
    setDebtAmount('');
    setAddress('');
    setProvince('');
    setWard('');
    setBirthday('');
    setSocialLink('');
    setTaxId('');
    setInvoiceCompanyName('');
    setDebtDueDate('');
    setDebtRefCode('');
    setDebtTitle('');
    setPartnerDrawerTab('info');
    setNextFollowUpDate('');
    setNextFollowUpNote('');
    setNewCareNote('');
    setVehiclePlate('');
    setVehicleModel('');
    setVehicleCurrentOdo('');
    setVehicleNextOdo('');
    setVehicleNextDate('');
    setVehicleNote('');
    setShowExtended(false);
  };

  const openCreateDrawer = () => {
    resetForm(ledgerKind);
    setDrawerOpen(true);
  };

  const openEditPartnerDrawer = (p, initialTab = 'info') => {
    if (!p) return;
    const kind = p.kind === 'supplier' ? 'supplier' : 'customer';
    setEditingPartnerId(p.id || '');
    setPartnerKind(kind);
    setPartnerName(p.name || '');
    setPartnerPhone(p.phone || '');
    setCustomerGroup(p.customerGroup || groupNameOptions[0] || 'Khách quen');
    setCustomerType(p.customerType || 'Cá nhân');
    setSupplierGroup(p.supplierGroup || 'Nhà phân phối');
    setPartnerEmail(p.email || '');
    setDebtAmount('');
    setAddress(p.address || '');
    setProvince(p.province || '');
    setWard(p.ward || '');
    setBirthday(p.birthday || '');
    setSocialLink(p.socialLink || '');
    setTaxId(p.taxId || '');
    setInvoiceCompanyName(p.invoiceCompanyName || '');
    setDebtDueDate(p.dueDate || '');
    setDebtRefCode(p.refCode || '');
    setDebtTitle(p.title || '');
    setPartnerDrawerTab(kind === 'customer' && initialTab === 'care' ? 'care' : 'info');
    setNextFollowUpDate(p.nextFollowUpDate || '');
    setNextFollowUpNote(p.nextFollowUpNote || '');
    setNewCareNote('');
    const latestUtil = Array.isArray(p.utilityMeterReadings) ? p.utilityMeterReadings[0] : null;
    if (latestUtil) {
      setUtilElectricStart(String(latestUtil.electricEnd ?? 0));
      setUtilElectricEnd(String(latestUtil.electricEnd ?? 0));
      setUtilElectricRate(String(latestUtil.electricRate || 3500));
      setUtilWaterStart(String(latestUtil.waterEnd ?? 0));
      setUtilWaterEnd(String(latestUtil.waterEnd ?? 0));
      setUtilWaterRate(String(latestUtil.waterRate || 15000));
    } else {
      setUtilElectricStart('0');
      setUtilElectricEnd('0');
      setUtilElectricRate('3500');
      setUtilWaterStart('0');
      setUtilWaterEnd('0');
      setUtilWaterRate('15000');
    }
    setVehiclePlate('');
    setVehicleModel('');
    setVehicleCurrentOdo('');
    setVehicleNextOdo('');
    setVehicleNextDate('');
    setVehicleNote('');
    setShowExtended(false);
    setDrawerOpen(true);
  };

  useEffect(() => {
    if (!routeIntent?.customerId) return;
    const target = (partners || []).find((p) => p && p.id === routeIntent.customerId);
    if (target) {
      setLedgerKind(target.kind === 'supplier' ? 'supplier' : 'customer');
      setActiveSubTab('list');
      openEditPartnerDrawer(target, routeIntent.openCareTab ? 'care' : 'info');
    }
    onClearRouteIntent?.();
  }, [routeIntent?.seq]);

  const allRows = useMemo(() => {
    const isSupEntry = (c) =>
      c.debtType === 'supplier' ||
      c.type === 'supplier_debt' ||
      String(c.id || '').startsWith('SUP-') ||
      String(c.title || '').toLowerCase().includes('nợ ncc');

    const partnerById = new Map((partners || []).map((p) => [p.id, p]));
    const todayIso = new Date().toISOString().slice(0, 10);

    const partnerRows = (partners || []).map((p) => {
      const kind = p.kind === 'supplier' ? 'supplier' : 'customer';
      const isCancelled =
        p.status === 'cancelled' || p.active === false || Boolean(p.deletedAt || p.deletedAtMs);
      const openDebt = (cashbook || [])
        .filter(
          (c) =>
            c.type === 'debt' &&
            c.status !== 'cancelled' &&
            (isSupEntry(c) ? kind === 'supplier' : kind === 'customer') &&
            (c.partnerId === p.id || (p.name && c.partner === p.name))
        )
        .reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const subtitleParts = [p.address, p.ward, p.province, p.title].filter(Boolean);
      const allPackages = Array.isArray(p.sessionPackages) ? p.sessionPackages : [];
      const usablePackages = allPackages.filter((pkg) => isSessionPackageUsable(pkg, todayIso));
      const totalRemainingSessions = usablePackages.reduce(
        (sum, pkg) => sum + Math.max(0, (Number(pkg.totalSessions) || 0) - (Number(pkg.usedSessions) || 0)),
        0
      );
      const primaryPkg = usablePackages[0] || allPackages[0] || null;
      return {
        id: p.id || (kind === 'supplier' ? 'SUPP-000000' : 'CUS-000000'),
        rowType: 'partner',
        debtType: kind,
        isCancelled,
        partner: p.name || (kind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'),
        phone: p.phone || '',
        email: p.email || '',
        groupBadge: kind === 'supplier' ? p.supplierGroup || 'Nhà phân phối' : p.customerGroup || 'Khách quen',
        typeBadge: kind === 'customer' && p.customerType === 'Công ty' ? 'Công ty' : '',
        taxId: kind === 'supplier' ? p.taxId || '' : '',
        province: p.province || '',
        loyaltyPoints: Number(p.loyaltyPoints) || 0,
        lastRating: Math.max(0, Number(p.lastRating) || 0),
        lastFeedback: String(p.lastFeedback || '').trim(),
        sessionPackages: allPackages,
        usablePackageCount: usablePackages.length,
        totalRemainingSessions,
        primaryPkg,
        title: subtitleParts.length
          ? subtitleParts.join(' • ')
          : kind === 'supplier'
          ? 'Hồ sơ nhà cung cấp'
          : 'Hồ sơ khách hàng',
        date: p.updatedAtStr || p.createdAtStr || '-',
        amount: openDebt,
        status: isCancelled ? 'cancelled' : 'partner',
        raw: p,
      };
    });

    const debtRows = (cashbook || [])
      .filter(
        (c) =>
          c.type === 'debt' ||
          c.type === 'supplier_debt' ||
          ((c.type === 'in' || c.type === 'out') && String(c.title || '').toLowerCase().includes('nợ'))
      )
      .map((c) => {
        const sup = isSupEntry(c);
        const linked = c.partnerId ? partnerById.get(c.partnerId) : null;
        const isCancelled =
          c.status === 'cancelled' || c.active === false || Boolean(c.deletedAt || c.deletedAtMs);
        return {
          id: c.id || (sup ? 'SUP-000000' : 'DEB-000000'),
          rowType: 'debt',
          debtType: sup ? 'supplier' : 'customer',
          isCancelled,
          partner: c.partner || (sup ? 'Nhà cung cấp' : 'Khách lẻ'),
          phone: c.phone || linked?.phone || '',
          groupBadge: linked ? (sup ? linked.supplierGroup : linked.customerGroup) : '',
          typeBadge: linked && !sup && linked.customerType === 'Công ty' ? 'Công ty' : '',
          taxId: linked && sup ? linked.taxId || '' : '',
          province: linked?.province || '',
          loyaltyPoints: 0,
          title: [
            c.title || (sup ? 'Ghi nợ nhập hàng NCC' : 'Ghi nợ tại quầy'),
            c.dueDate ? `Hạn ${c.dueDate}` : '',
            c.refCode ? `Ref ${c.refCode}` : '',
          ]
            .filter(Boolean)
            .join(' • '),
          date: c.date || '-',
          amount: Number(c.amount) || 0,
          status: isCancelled ? 'cancelled' : (c.type === 'debt' || c.type === 'supplier_debt' ? 'debt' : 'paid'),
          raw: c,
        };
      });

    const orderCustRows = (orders || [])
      .filter((o) => (o.customerName || o.customerPhone) && o.shippingStatus !== 'cancelled' && o.status !== 'cancelled')
      .map((o) => ({
        id: o.id || 'POS-000000',
        rowType: 'order',
        debtType: 'customer',
        isCancelled: false,
        partner: o.customerName || o.customerPhone || 'Khách quen',
        phone: o.customerPhone || '',
        groupBadge: '',
        typeBadge: '',
        taxId: '',
        province: '',
        loyaltyPoints: 0,
        lastRating: Math.max(0, Number(o.customerRating) || 0),
        lastFeedback: String(o.customerFeedback || '').trim(),
        title: `Mua ${(o.items || []).length} sản phẩm tại quầy`,
        date: o.dateStr || '-',
        amount: Number(o.total) || 0,
        status: o.paymentMethod === 'debt' ? 'debt' : 'loyal',
        raw: o,
      }));

    return [...partnerRows, ...debtRows, ...orderCustRows];
  }, [partners, cashbook, orders]);

  const kindRows = useMemo(
    () => allRows.filter((r) => r.debtType === ledgerKind),
    [allRows, ledgerKind]
  );

  const activeKindCount = useMemo(
    () => kindRows.filter((r) => !r.isCancelled).length,
    [kindRows]
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kindRows.filter((r) => {
      const matchStatus =
        statusFilter === 'cancelled'
          ? r.isCancelled
          : !r.isCancelled &&
            (statusFilter === 'all' ||
              (statusFilter === 'debt' && r.status === 'debt') ||
              (statusFilter === 'paid' && r.status !== 'debt') ||
              (statusFilter === 'rated' && Number(r.lastRating) > 0));
      const matchQ =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.partner.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        String(r.taxId || '').toLowerCase().includes(q) ||
        String(r.province || '').toLowerCase().includes(q) ||
        String(r.groupBadge || '').toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [kindRows, query, statusFilter]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveGroups.filter((g) => {
      if (!g) return false;
      const isCancelled =
        g.status === 'cancelled' || g.active === false || Boolean(g.deletedAt || g.deletedAtMs);
      if (groupStatusFilter === 'active' && isCancelled) return false;
      if (groupStatusFilter === 'cancelled' && !isCancelled) return false;
      if (!q) return true;
      return (
        String(g.name || '').toLowerCase().includes(q) ||
        String(g.id || '').toLowerCase().includes(q) ||
        String(g.note || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveGroups, query, groupStatusFilter]);

  const stats = useMemo(() => {
    const custDebts = allRows.filter((r) => !r.isCancelled && r.rowType !== 'partner' && r.debtType === 'customer' && r.status === 'debt');
    const supDebts = allRows.filter((r) => !r.isCancelled && r.rowType !== 'partner' && r.debtType === 'supplier' && r.status === 'debt');
    const paidItems = kindRows.filter((r) => !r.isCancelled && r.status === 'paid');
    const loyalItems = kindRows.filter((r) => !r.isCancelled && r.status === 'loyal');
    return {
      debtCount: custDebts.length,
      totalDebt: custDebts.reduce((s, r) => s + r.amount, 0),
      supDebtCount: supDebts.length,
      totalSupDebt: supDebts.reduce((s, r) => s + r.amount, 0),
      paidCount: paidItems.length,
      totalPaid: paidItems.reduce((s, r) => s + r.amount, 0),
      loyalCount: loyalItems.length,
      totalLoyal: loyalItems.reduce((s, r) => s + r.amount, 0),
    };
  }, [allRows, kindRows]);

  const handleCollect = async (row) => {
    if (typeof onCollectDebt === 'function') {
      await onCollectDebt(row);
      setMsg(
        row.debtType === 'supplier'
          ? `Đã ghi nhận trả nợ NCC ${formatVnd(row.amount)} cho ${row.partner}.`
          : `Đã ghi nhận thu nợ ${formatVnd(row.amount)} từ ${row.partner}.`
      );
      setTimeout(() => setMsg(''), 3000);
    }
  };

  const handleDeletePartner = (row) => {
    if (!row?.id) return;
    onLocalPartnerDelete?.(row.id);
    setMsg(`Đã ngừng giao dịch ${row.debtType === 'supplier' ? 'NCC' : 'khách hàng'} ${row.partner} (${row.id}).`);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleCancelDebt = async (row) => {
    if (!row?.id) return;
    onLocalCashbookDelete?.(row.id);
    if (!isDemoMode && wsId && user?.uid) {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId, 'cashbook', row.id),
        {
          active: false,
          status: 'cancelled',
          includeInPnl: false,
          deletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
    const okMsg = `Đã hủy phiếu nợ ${row.id}.`;
    setMsg(okMsg);
    onToast?.(okMsg, 'success');
    setTimeout(() => setMsg(''), 3000);
  };

  const handleAddDebt = async (e) => {
    e.preventDefault();
    if (!partnerName.trim()) return;

    const amt = Number(String(debtAmount || '').replace(/[^\d]/g, '')) || 0;
    const isSup = partnerKind === 'supplier';
    const nowDate = todayDdMmYyyy();
    const stamp = Date.now().toString().slice(-6);
    const partnerId = editingPartnerId || `${isSup ? 'SUPP' : 'CUS'}-${stamp}`;
    const existingPartner = editingPartnerId ? (partners || []).find((p) => p.id === editingPartnerId) : null;
    const matchedGroup = !isSup
      ? effectiveGroups.find((g) => String(g.name || '').toLowerCase() === String(customerGroup || '').toLowerCase())
      : null;

    const partnerRecord = {
      id: partnerId,
      isDemo: existingPartner?.isDemo !== undefined ? existingPartner.isDemo : false,
      kind: partnerKind,
      name: partnerName.trim(),
      phone: partnerPhone.trim(),
      ...(isSup
        ? {
            supplierGroup,
            email: partnerEmail.trim(),
            taxId: taxId.trim(),
            invoiceCompanyName: invoiceCompanyName.trim(),
          }
        : {
            customerGroup,
            customerGroupId: matchedGroup?.id || '',
            customerType,
            birthday: birthday.trim(),
            socialLink: socialLink.trim(),
          }),
      address: address.trim(),
      province,
      ward: ward.trim(),
      dueDate: debtDueDate.trim(),
      refCode: debtRefCode.trim(),
      title: debtTitle.trim(),
      ...(partnerKind === 'customer'
        ? {
            nextFollowUpDate: nextFollowUpDate.trim(),
            nextFollowUpNote: nextFollowUpNote.trim(),
            ...(Array.isArray(existingPartner?.careHistory)
              ? { careHistory: existingPartner.careHistory }
              : {}),
            ...(Array.isArray(existingPartner?.vehicles)
              ? { vehicles: existingPartner.vehicles }
              : {}),
            ...(Array.isArray(existingPartner?.utilityMeterReadings)
              ? { utilityMeterReadings: existingPartner.utilityMeterReadings }
              : {}),
          }
        : {}),
      ...(existingPartner?.sessionPackages !== undefined
        ? { sessionPackages: existingPartner.sessionPackages }
        : {}),
      ...(Array.isArray(existingPartner?.checkInLogs)
        ? { checkInLogs: existingPartner.checkInLogs }
        : {}),
      ...(existingPartner?.lastCheckInAtStr
        ? { lastCheckInAtStr: existingPartner.lastCheckInAtStr }
        : {}),
      ...(existingPartner?.totalSpent !== undefined
        ? { totalSpent: existingPartner.totalSpent }
        : {}),
      ...(existingPartner?.debtBalance !== undefined || amt > 0
        ? { debtBalance: (Number(existingPartner?.debtBalance) || 0) + amt }
        : {}),
      ...(existingPartner?.loyaltyPoints !== undefined
        ? { loyaltyPoints: existingPartner.loyaltyPoints }
        : {}),
      ...(existingPartner?.lastOrderId ? { lastOrderId: existingPartner.lastOrderId } : {}),
      createdAtStr: existingPartner?.createdAtStr || nowDate,
      updatedAtStr: nowDate,
    };

    onLocalPartnerSave?.(partnerRecord);

    let createdDebtId = '';
    if (amt > 0) {
      createdDebtId = `${isSup ? 'SUP' : 'DEB'}-${stamp}`;
      const entry = {
        id: createdDebtId,
        isDemo: false,
        type: 'debt',
        debtType: isSup ? 'supplier' : 'customer',
        partnerId,
        partner: partnerName.trim(),
        phone: partnerPhone.trim(),
        title: debtTitle.trim() || (isSup ? 'Ghi nợ nhập hàng NCC' : 'Ghi nợ khách quen'),
        dueDate: debtDueDate.trim(),
        refCode: debtRefCode.trim(),
        amount: amt,
        date: nowDate,
      };
      onLocalCashbookAdd?.(entry);
      if (!isDemoMode && wsId && user?.uid) {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', createdDebtId), {
          ...entry,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    setLedgerKind(partnerKind);
    setDrawerOpen(false);
    resetForm(partnerKind);
    setMsg(
      createdDebtId
        ? `Đã lưu ${partnerRecord.name} (${partnerId}) & phiếu nợ ${createdDebtId}.`
        : `Đã lưu hồ sơ ${isSup ? 'NCC' : 'khách hàng'} ${partnerRecord.name} (${partnerId}).`
    );
    setTimeout(() => setMsg(''), 3500);
  };

  const handleConfirmPackageAction = async () => {
    if (!confirmPkgAction?.partner?.id || !confirmPkgAction?.pkg?.id || pkgBusyId) return;
    const { partner: targetPartner, pkg: targetPkg, action } = confirmPkgAction;
    const todayIso = new Date().toISOString().slice(0, 10);
    const prevPartner = {
      ...targetPartner,
      sessionPackages: Array.isArray(targetPartner.sessionPackages)
        ? targetPartner.sessionPackages.map((p) => ({ ...p }))
        : [],
    };
    const nextPackages = prevPartner.sessionPackages.map((p) => {
      if (p.id !== targetPkg.id) return p;
      if (action === 'cancel') {
        return { ...p, status: 'cancelled' };
      }
      const total = Math.max(0, Math.floor(Number(p.totalSessions) || 0));
      const curUsed = Math.max(0, Math.floor(Number(p.usedSessions) || 0));
      if (p.status === 'cancelled' || isSessionPackageExpired(p, todayIso) || curUsed >= total) {
        return p;
      }
      const nextUsed = Math.min(total, curUsed + 1);
      return {
        ...p,
        usedSessions: nextUsed,
        status: nextUsed >= total ? 'completed' : 'active',
      };
    });
    const updatedPartner = {
      ...targetPartner,
      sessionPackages: nextPackages,
      updatedAtStr: todayDdMmYyyy(),
    };
    setPkgBusyId(targetPkg.id);
    onLocalPartnerSave?.(updatedPartner, { localOnly: true });
    try {
      if (!isDemoMode && wsId) {
        await saveWorkspaceSubdoc(wsId, 'partners', updatedPartner, { isDemoMode: false });
      }
      const okMsg =
        action === 'cancel'
          ? `Đã hủy thẻ "${targetPkg.packageName}".`
          : `Đã trừ 1 buổi thẻ "${targetPkg.packageName}".`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      onLocalPartnerSave?.(prevPartner, { localOnly: true });
      const errMsg = translateAppError(err, 'Không thể cập nhật thẻ liệu trình.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
      setTimeout(() => setMsg(''), 4000);
    } finally {
      setPkgBusyId('');
    }
  };

  const handleOneTapCheckIn = async (targetPartner, targetPkg) => {
    if (!targetPartner?.id || !targetPkg?.id || pkgBusyId) return;
    setPkgBusyId(targetPkg.id);
    try {
      const res = await checkInCustomerPackageTransaction({
        user,
        wsId,
        customer: targetPartner,
        packageId: targetPkg.id,
        staffId: user?.uid || '',
        staffName: user?.displayName || '',
        branchId,
        isDemoMode,
      });
      if (res?.customer) {
        onLocalPartnerSave?.(res.customer, { localOnly: true });
      }
      const rem = res?.checkInEntry?.remainingAfter ?? 0;
      const tot = res?.checkInEntry?.totalSessions ?? 0;
      const okMsg = `Đã check-in "${targetPkg.packageName}" cho ${targetPartner.name || targetPartner.id} • Còn ${rem}/${tot} buổi.`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      onLogAudit?.('UPDATE', 'Điểm danh Thẻ hội viên', okMsg);
      setTimeout(() => setMsg(''), 3500);
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể check-in thẻ hội viên / liệu trình.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
      setTimeout(() => setMsg(''), 4000);
    } finally {
      setPkgBusyId('');
    }
  };

  const handleSaveCareFollowUp = async () => {
    if (!activePartner?.id || careSaving) return;
    const rawDate = nextFollowUpDate.trim();
    const normDate = rawDate ? parseDmyStrict(rawDate) : '';
    if (rawDate && !normDate) {
      const errMsg = 'Ngày hẹn kế tiếp phải đúng định dạng dd/mm/yyyy.';
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
      return;
    }
    setCareSaving(true);
    try {
      const updated = await saveCustomerFollowUp({
        user,
        wsId,
        partner: activePartner,
        nextFollowUpDate: normDate || '',
        nextFollowUpNote: nextFollowUpNote.trim(),
        careNote: newCareNote.trim(),
        staffName: user?.displayName || '',
        isDemoMode,
      });
      onLocalPartnerSave?.(updated, { localOnly: true });
      setNextFollowUpDate(updated.nextFollowUpDate || '');
      setNewCareNote('');
      const okMsg = updated.nextFollowUpDate
        ? `Đã lưu lịch chăm sóc & hẹn ${updated.nextFollowUpDate} cho ${updated.name || updated.id}.`
        : `Đã lưu nhật ký chăm sóc cho ${updated.name || updated.id}.`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      onLogAudit?.('UPDATE', 'Chăm sóc & Nhắc hẹn', okMsg);
      setTimeout(() => setMsg(''), 3500);
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể lưu lịch chăm sóc.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
    } finally {
      setCareSaving(false);
    }
  };

  const handleZaloFollowUpReminder = async (targetPartner) => {
    if (!targetPartner) return;
    const previewPartner = {
      ...targetPartner,
      nextFollowUpDate: nextFollowUpDate.trim() || targetPartner.nextFollowUpDate || '',
      nextFollowUpNote: nextFollowUpNote.trim() || targetPartner.nextFollowUpNote || '',
    };
    const text = buildFollowUpReminderMessage(previewPartner, shopBrand?.shopName || '');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {}
    const zaloPhone = formatZaloPhone(previewPartner.phone);
    if (zaloPhone && typeof window !== 'undefined') {
      window.open(`https://zalo.me/${zaloPhone}`, '_blank', 'noopener,noreferrer');
      onToast?.(`Đã sao chép lời nhắc & mở Zalo ${zaloPhone}.`, 'success');
    } else {
      onToast?.('Đã sao chép nội dung nhắc lịch hẹn.', 'info');
    }
  };

  const utilPreview = useMemo(
    () =>
      computeUtilityMeterReading({
        monthKey: utilMonthKey,
        electricStart: utilElectricStart,
        electricEnd: utilElectricEnd,
        electricRate: utilElectricRate,
        waterStart: utilWaterStart,
        waterEnd: utilWaterEnd,
        waterRate: utilWaterRate,
      }),
    [utilMonthKey, utilElectricStart, utilElectricEnd, utilElectricRate, utilWaterStart, utilWaterEnd, utilWaterRate]
  );

  const handleSaveUtilityReading = async () => {
    if (!activePartner?.id || utilSaving) return;
    if (!utilPreview.valid) {
      onToast?.(utilPreview.error || 'Chỉ số điện nước không hợp lệ.', 'error');
      return;
    }
    setUtilSaving(true);
    try {
      const res = await saveCustomerUtilityMeterReading({
        user,
        wsId,
        partner: activePartner,
        reading: utilPreview,
        isDemoMode,
      });
      if (res?.partner) {
        onLocalPartnerSave?.(res.partner, { localOnly: true });
      }
      setUtilElectricStart(String(utilPreview.electricEnd));
      setUtilWaterStart(String(utilPreview.waterEnd));
      const okMsg = `Đã lưu chốt Điện – Nước (${utilPreview.monthKey}): ${formatVnd(utilPreview.totalAmount)}.`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      onLogAudit?.('UPDATE', 'Chốt chỉ số Điện – Nước', okMsg);
      setTimeout(() => setMsg(''), 3500);
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể lưu chốt chỉ số Điện – Nước.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
    } finally {
      setUtilSaving(false);
    }
  };

  const handleAddVehicle = async () => {
    if (!activePartner?.id || vehicleSaving) return;
    const cleanPlate = vehiclePlate.trim().toUpperCase();
    if (!cleanPlate) {
      onToast?.('Vui lòng nhập Biển số xe.', 'error');
      return;
    }
    const rawDate = vehicleNextDate.trim();
    const normDate = rawDate ? parseDmyStrict(rawDate) : '';
    if (rawDate && !normDate) {
      onToast?.('Ngày nhắc bảo dưỡng phải đúng định dạng dd/mm/yyyy.', 'error');
      return;
    }
    setVehicleSaving(true);
    try {
      const existingList = normalizeCustomerVehicles(activePartner.vehicles || []);
      const existingIdx = existingList.findIndex((v) => v.plate === cleanPlate);
      const nextItem = {
        id: existingIdx >= 0 ? existingList[existingIdx].id : generateRecordId('VEH'),
        plate: cleanPlate,
        model: vehicleModel.trim(),
        currentOdoKm: Math.max(0, Math.round(Number(vehicleCurrentOdo) || 0)),
        nextServiceOdoKm: Math.max(0, Math.round(Number(vehicleNextOdo) || 0)),
        nextServiceDate: normDate || '',
        note: vehicleNote.trim(),
      };
      const nextList =
        existingIdx >= 0
          ? existingList.map((v, i) => (i === existingIdx ? nextItem : v))
          : [nextItem, ...existingList];
      const updated = await saveCustomerVehicles({
        user,
        wsId,
        partner: activePartner,
        vehicles: nextList,
        isDemoMode,
      });
      onLocalPartnerSave?.(updated, { localOnly: true });
      setVehiclePlate('');
      setVehicleModel('');
      setVehicleCurrentOdo('');
      setVehicleNextOdo('');
      setVehicleNextDate('');
      setVehicleNote('');
      const okMsg = `Đã lưu hồ sơ xe ${cleanPlate} cho ${activePartner.name || activePartner.id}.`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      onLogAudit?.('UPDATE', 'Hồ sơ xe & Bảo dưỡng', okMsg);
      setTimeout(() => setMsg(''), 3500);
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể lưu hồ sơ xe.');
      setMsg(errMsg);
      onToast?.(errMsg, 'error');
    } finally {
      setVehicleSaving(false);
    }
  };

  const handleDeleteVehicle = async (vehId) => {
    if (!activePartner?.id || vehicleSaving) return;
    setVehicleSaving(true);
    try {
      const nextList = activePartnerVehicles.filter((v) => v.id !== vehId);
      const updated = await saveCustomerVehicles({
        user,
        wsId,
        partner: activePartner,
        vehicles: nextList,
        isDemoMode,
      });
      onLocalPartnerSave?.(updated, { localOnly: true });
      onToast?.('Đã xóa xe khỏi hồ sơ khách hàng.', 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể xóa hồ sơ xe.'), 'error');
    } finally {
      setVehicleSaving(false);
    }
  };

  const openCreateGroupDrawer = () => {
    setEditingGroupId('');
    setGroupName('');
    setGroupDiscount('5');
    setGroupMinSpend('0');
    setGroupNote('');
    setGroupDrawerOpen(true);
  };

  const openEditGroupDrawer = (grp) => {
    setEditingGroupId(grp.id || '');
    setGroupName(grp.name || '');
    setGroupDiscount(String(grp.discountPercent ?? 0));
    setGroupMinSpend(String(grp.minSpend ?? 0));
    setGroupNote(grp.note || '');
    setGroupDrawerOpen(true);
  };

  const handleSaveGroupSubmit = async (e) => {
    e.preventDefault();
    const cleanName = groupName.trim();
    if (!cleanName) return;
    setGroupSaving(true);
    try {
      const id = editingGroupId || generateRecordId('CGR');
      const existingGroup = editingGroupId
        ? effectiveGroups.find((g) => g?.id === editingGroupId)
        : null;
      const discountPercent = Math.max(0, Math.min(100, Number(groupDiscount) || 0));
      const minSpend = Math.max(0, Number(String(groupMinSpend || '').replace(/[^\d]/g, '')) || 0);
      const record = {
        id,
        isDemo: existingGroup?.isDemo !== undefined ? existingGroup.isDemo : false,
        name: cleanName,
        discountPercent,
        minSpend,
        note: groupNote.trim(),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('customerGroups', record);
      } else {
        const saved = await saveWorkspaceSubdoc(wsId, 'customerGroups', record, { isDemoMode });
        setLocalGroups((prev) => {
          const exists = prev.some((g) => g.id === id);
          const next = exists ? prev.map((g) => (g.id === id ? saved : g)) : [saved, ...prev];
          saveDemoSubcollection(wsId || 'demo', 'customerGroups', next);
          return next;
        });
      }
      setGroupDrawerOpen(false);
      const okMsg = `Đã lưu nhóm khách hàng "${cleanName}" (-${discountPercent}% tại POS).`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu nhóm khách hàng.'), 'error');
    } finally {
      setGroupSaving(false);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!confirmDeleteGroup?.id) return;
    const grp = confirmDeleteGroup;
    try {
      if (typeof onDeleteSubdoc === 'function') {
        await onDeleteSubdoc('customerGroups', grp.id, { softArchive: true });
      } else {
        await deleteWorkspaceSubdoc(wsId, 'customerGroups', grp.id, { isDemoMode, softArchive: true });
        setLocalGroups((prev) => {
          const next = prev.map((g) => (g.id === grp.id ? { ...g, active: false, status: 'cancelled' } : g));
          saveDemoSubcollection(wsId || 'demo', 'customerGroups', next);
          return next;
        });
      }
      const okMsg = `Đã hủy nhóm khách hàng "${grp.name}".`;
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể hủy nhóm khách hàng.'), 'error');
    }
  };

  const handleSaveLoyalty = async (e) => {
    if (e) e.preventDefault();
    setLoyaltySaving(true);
    try {
      const payload = {
        id: 'default',
        enabled: Boolean(loyaltyForm.enabled),
        earnAmountPerPoint: Math.max(1000, Number(loyaltyForm.earnAmountPerPoint) || 10000),
        pointValueVnd: Math.max(100, Number(loyaltyForm.pointValueVnd) || 1000),
        minRedeemPoints: Math.max(1, Number(loyaltyForm.minRedeemPoints) || 10),
        maxRedeemPercent: Math.max(1, Math.min(100, Number(loyaltyForm.maxRedeemPercent) || 50)),
        freeDrinkPoints: Math.max(0, Math.floor(Number(loyaltyForm.freeDrinkPoints) || 0)),
        freeDrinkMaxValue: Math.max(0, Math.round(Number(loyaltyForm.freeDrinkMaxValue) || 0)),
        applyOnDiscountedOrder: Boolean(loyaltyForm.applyOnDiscountedOrder),
      };
      if (typeof onSaveSubdoc === 'function') {
        await onSaveSubdoc('loyaltyConfig', payload);
      } else {
        await saveWorkspaceSubdoc(wsId, 'loyaltyConfig', payload, { isDemoMode });
      }
      setLoyaltyForm(payload);
      const okMsg = 'Đã lưu cấu hình Thẻ thành viên & Tích điểm.';
      setMsg(okMsg);
      onToast?.(okMsg, 'success');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu cấu hình tích điểm.'), 'error');
    } finally {
      setLoyaltySaving(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header
        data-tour="customers-toolbar"
        className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          {activeSubTab !== 'loyalty' && (
            <div className="relative w-44 xl:w-56 min-w-0 shrink">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  activeSubTab === 'groups'
                    ? 'Tìm nhóm khách hàng...'
                    : preset?.customersLabel
                    ? `Tìm ${preset.customersLabel.toLowerCase()}, SĐT, mã...`
                    : 'Tìm tên, SĐT, mã, MST...'
                }
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {activeSubTab === 'list' && (
            <>
              <FilterDropdown
                label="Đối tượng"
                value={ledgerKind}
                onChange={setLedgerKind}
                options={[
                  { value: 'customer', label: `Khách hàng (${stats.debtCount})` },
                  { value: 'supplier', label: `Nhà cung cấp (${stats.supDebtCount})` },
                ]}
              />
              <FilterDropdown
                label="Trạng thái"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: `Tất cả (${activeKindCount})` },
                  { value: 'debt', label: 'Đang nợ' },
                  { value: 'paid', label: ledgerKind === 'supplier' ? 'Đã trả NCC / Hồ sơ' : 'Đã thu / Hồ sơ KH' },
                  ...(ledgerKind === 'customer' ? [{ value: 'rated', label: 'Có đánh giá' }] : []),
                  { value: 'cancelled', label: 'Đã hủy' },
                ]}
              />
            </>
          )}

          {activeSubTab === 'groups' && (
            <FilterDropdown
              label="Trạng thái"
              value={groupStatusFilter}
              onChange={setGroupStatusFilter}
              options={[
                { value: 'active', label: 'Đang áp dụng' },
                { value: 'cancelled', label: 'Đã hủy' },
                { value: 'all', label: 'Tất cả nhóm' },
              ]}
            />
          )}

          {msg && <span className="text-xs font-semibold text-[var(--fdl-primary-text)] truncate">{msg}</span>}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              typeof onOpenTour === 'function'
                ? onOpenTour(
                    activeSubTab === 'groups'
                      ? 'customer_groups'
                      : activeSubTab === 'loyalty'
                      ? 'customer_loyalty'
                      : ledgerKind === 'supplier'
                      ? 'suppliers'
                      : 'customers'
                  )
                : window.dispatchEvent(
                    new CustomEvent('fdl:open-tour', {
                      detail: {
                        screen:
                          activeSubTab === 'groups'
                            ? 'customer_groups'
                            : activeSubTab === 'loyalty'
                            ? 'customer_loyalty'
                            : ledgerKind === 'supplier'
                            ? 'suppliers'
                            : 'customers',
                      },
                    })
                  )
            }
            title="Hướng dẫn nhanh"
            aria-label="Hướng dẫn nhanh"
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          {typeof onGoCashbook === 'function' && (
            <>
              <button
                type="button"
                onClick={onGoCashbook}
                className="hidden 2xl:inline-flex h-9 items-center gap-1.5 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                <span>Sổ quỹ</span>
              </button>
              <div ref={actionsRef} className="relative 2xl:hidden">
                <button
                  type="button"
                  onClick={() => setActionsOpen((o) => !o)}
                  className="group h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  <span>Thao tác</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-all duration-150 ${
                      actionsOpen ? 'rotate-180 opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />
                </button>
                {actionsOpen && (
                  <div className="absolute right-0 top-10 z-50 w-44 rounded-lg border border-slate-200 bg-white shadow-[0_10px_28px_-6px_rgba(15,23,42,0.14)] py-1 animate-popover-in">
                    <button
                      type="button"
                      onClick={() => {
                        setActionsOpen(false);
                        onGoCashbook();
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Wallet className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Sổ quỹ</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
          {activeSubTab === 'list' && (
            <button
              type="button"
              onClick={openCreateDrawer}
              title="Ghi nợ / Thêm đối tác"
              aria-label="Ghi nợ / Thêm đối tác"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
          {activeSubTab === 'groups' && (
            <button
              type="button"
              onClick={openCreateGroupDrawer}
              title="Thêm nhóm khách"
              aria-label="Thêm nhóm khách"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
          {activeSubTab === 'loyalty' && (
            <button
              type="button"
              disabled={loyaltySaving}
              onClick={handleSaveLoyalty}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-60 text-xs font-semibold transition whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{loyaltySaving ? 'Đang lưu...' : 'Lưu cấu hình'}</span>
            </button>
          )}
        </div>
      </header>

      {/* TAB 1: DANH SÁCH KHÁCH HÀNG / NHÀ CUNG CẤP */}
      {activeSubTab === 'list' && (
        <>
          {/* Flat KPI Strip (no nested cards) */}
          <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
            <div className="px-5 py-3">
              <p className="text-[11px] font-light text-slate-900">Phải thu khách hàng</p>
              <p className="text-base font-bold text-rose-600 tabular-nums mt-0.5">{formatVnd(stats.totalDebt)}</p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-light text-slate-900">Phải trả nhà cung cấp</p>
              <p className="text-base font-bold text-amber-600 tabular-nums mt-0.5">{formatVnd(stats.totalSupDebt)}</p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-light text-slate-900">Đã đối soát trong kỳ</p>
              <p className="text-base font-bold text-[var(--fdl-primary-text)] tabular-nums mt-0.5">{formatVnd(stats.totalPaid)}</p>
            </div>
            <div className="px-5 py-3">
              <p className="text-[11px] font-light text-slate-900">Doanh số khách quen</p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{formatVnd(stats.totalLoyal)}</p>
            </div>
          </div>

          <div data-tour="customers-list" className="flex-1 min-h-0 overflow-auto">
            <MobileListView
              isEmpty={rows.length === 0}
              emptyText="Không có dữ liệu công nợ hoặc khách hàng phù hợp."
            >
              {rows.map((r, idx) => {
                const followAlert = r.rowType === 'partner' && r.debtType === 'customer' ? getCustomerFollowUpAlert(r.raw) : null;
                const mobStatusLabel = r.isCancelled
                  ? 'Đã hủy'
                  : r.status === 'debt'
                  ? 'Đang nợ'
                  : r.status === 'paid'
                  ? r.debtType === 'supplier'
                    ? 'Đã trả NCC'
                    : 'Đã thu nợ'
                  : r.status === 'partner'
                  ? r.amount > 0
                    ? 'Đang có nợ'
                    : 'Hồ sơ đối tác'
                  : 'Khách quen';
                return (
                  <MobileListRow
                    key={`mob-${r.rowType}-${r.id}-${idx}`}
                    onClick={r.rowType === 'partner' ? () => openEditPartnerDrawer(r.raw) : undefined}
                    title={r.partner || r.id}
                    rightTop={r.status === 'partner' && r.amount === 0 ? '—' : formatVnd(r.amount)}
                    subtitle={`${r.id} • ${r.date || '-'}${r.title ? ` • ${r.title}` : ''}${r.loyaltyPoints > 0 ? ` • ${r.loyaltyPoints} điểm` : ''}${r.lastRating > 0 ? ` • ★ ${r.lastRating}/5` : ''}${r.primaryPkg ? ` • ${formatSessionProgressLabel(r.primaryPkg)}` : ''}${Array.isArray(r.raw?.vehicles) && r.raw.vehicles.length > 0 ? ` • Xe: ${r.raw.vehicles.map((v) => v.plate).filter(Boolean).join(', ')}` : ''}${followAlert && followAlert.dateDisplay ? ` • Hẹn: ${followAlert.dateDisplay}` : ''}`}
                    rightBottom={
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            r.isCancelled || r.status === 'debt'
                              ? 'bg-rose-500'
                              : r.status === 'paid'
                              ? 'bg-[var(--fdl-primary)]'
                              : 'bg-slate-400'
                          }`}
                        />
                        <span className={r.isCancelled || r.status === 'debt' ? 'text-rose-600' : 'text-slate-700'}>
                          {mobStatusLabel}
                        </span>
                      </span>
                    }
                    actions={
                      r.rowType === 'partner' && !r.isCancelled && r.usablePackageCount > 0 && r.primaryPkg ? (
                        <button
                          type="button"
                          disabled={pkgBusyId === r.primaryPkg.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOneTapCheckIn(r.raw, r.primaryPkg);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Check-in 1 chạm</span>
                        </button>
                      ) : null
                    }
                  />
                );
              })}
            </MobileListView>
            <table className="hidden md:table w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-700">
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mã phiếu</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">
                    {ledgerKind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'}
                  </th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Ngày ghi</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Nội dung</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Trạng thái</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Số tiền</th>
                  <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-12" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, idx) => {
                  const rowMenuKey = `${r.rowType}-${r.id}-${idx}`;
                  const hasMenu = r.rowType === 'partner' || r.rowType === 'debt';
                  const followAlert = r.rowType === 'partner' && r.debtType === 'customer' ? getCustomerFollowUpAlert(r.raw) : null;
                  const canOneTapCheckIn = r.rowType === 'partner' && !r.isCancelled && r.usablePackageCount > 0 && Boolean(r.primaryPkg);
                  return (
                  <tr
                    key={rowMenuKey}
                    onClick={r.rowType === 'partner' ? () => openEditPartnerDrawer(r.raw) : undefined}
                    className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                      r.rowType === 'partner' ? 'cursor-pointer' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {r.id}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{r.partner}</span>
                        {r.lastRating > 0 && (
                          <span
                            title={r.lastFeedback || `Đánh giá ${r.lastRating}/5 sao`}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 tabular-nums shrink-0"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500 shrink-0" />
                            <span>{r.lastRating}/5</span>
                          </span>
                        )}
                      </div>
                      {(() => {
                        const showPoints =
                          r.loyaltyPoints > 0 ||
                          (loyaltyForm?.enabled && r.rowType === 'partner' && r.debtType === 'customer');
                        const metaParts = [
                          r.phone,
                          r.email,
                          r.groupBadge,
                          r.typeBadge,
                          r.taxId ? `MST ${r.taxId}` : '',
                          r.province,
                          showPoints ? `${r.loyaltyPoints} điểm` : '',
                        ].filter(Boolean);
                        if (metaParts.length === 0) return null;
                        return (
                          <div className="text-[11px] font-light text-slate-600 mt-0.5 tabular-nums truncate">
                            {metaParts.join(' • ')}
                          </div>
                        );
                      })()}
                      {r.lastFeedback && (
                        <div className="text-[11px] italic text-slate-700 mt-0.5 line-clamp-1">
                          &ldquo;{r.lastFeedback}&rdquo;
                        </div>
                      )}
                      {Array.isArray(r.raw?.vehicles) && r.raw.vehicles.length > 0 && (
                        <div className="text-[11px] font-mono font-medium text-[var(--fdl-primary-text)] mt-0.5">
                          Xe: {r.raw.vehicles.map((v) => `${v.plate}${v.model ? ` (${v.model})` : ''}`).join(' • ')}
                        </div>
                      )}
                      {followAlert && followAlert.dateDisplay && (
                        <div className="text-[11px] font-medium mt-0.5 flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              followAlert.level === 'overdue'
                                ? 'bg-rose-500'
                                : followAlert.level === 'today' || followAlert.level === 'upcoming'
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                            }`}
                          />
                          <span
                            className={
                              followAlert.level === 'overdue'
                                ? 'text-rose-600'
                                : followAlert.level === 'today' || followAlert.level === 'upcoming'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }
                          >
                            Hẹn tái khám: {followAlert.dateDisplay}
                            {followAlert.label ? ` (${followAlert.label})` : ''}
                          </span>
                        </div>
                      )}
                      {r.primaryPkg && (
                        <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] mt-0.5 tabular-nums flex items-center gap-2 flex-wrap">
                          <span>
                            {r.usablePackageCount > 1 ? `${r.usablePackageCount} thẻ đang dùng • ` : ''}
                            {formatSessionProgressLabel(r.primaryPkg)}
                          </span>
                          {canOneTapCheckIn && (
                            <button
                              type="button"
                              disabled={pkgBusyId === r.primaryPkg.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOneTapCheckIn(r.raw, r.primaryPkg);
                              }}
                              className="h-6 px-2 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1 disabled:opacity-50 transition"
                            >
                              <UserCheck className="w-3 h-3 shrink-0" />
                              <span>{pkgBusyId === r.primaryPkg.id ? 'Đang lưu...' : 'Check-in 1 chạm'}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-light text-slate-900 whitespace-nowrap">{r.date}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{r.title}</td>
                    <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            r.isCancelled || r.status === 'debt'
                              ? 'bg-rose-500'
                              : r.status === 'paid'
                              ? 'bg-[var(--fdl-primary)]'
                              : r.status === 'partner'
                              ? r.amount > 0
                                ? 'bg-amber-500'
                                : 'bg-slate-400'
                              : 'bg-sky-500'
                          }`}
                        />
                        <span className={r.isCancelled || r.status === 'debt' ? 'text-rose-700' : 'text-slate-700'}>
                          {r.isCancelled
                            ? 'Đã hủy'
                            : r.status === 'debt'
                            ? 'Đang nợ'
                            : r.status === 'paid'
                            ? r.debtType === 'supplier'
                              ? 'Đã trả NCC'
                              : 'Đã thu nợ'
                            : r.status === 'partner'
                            ? r.amount > 0
                              ? 'Đang có nợ'
                              : 'Hồ sơ đối tác'
                            : 'Khách quen'}
                        </span>
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right text-xs font-bold tabular-nums whitespace-nowrap ${
                        r.status === 'debt' || (r.status === 'partner' && r.amount > 0)
                          ? 'text-rose-600'
                          : r.status === 'partner'
                          ? 'text-slate-400'
                          : 'text-[var(--fdl-primary-text)]'
                      }`}
                    >
                      {r.status === 'partner' && r.amount === 0 ? '—' : formatVnd(r.amount)}
                    </td>
                    <td data-row-menu className="px-4 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                      {hasMenu ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setOpenMenuKey(openMenuKey === rowMenuKey ? null : rowMenuKey)}
                            aria-label={`Thao tác ${r.id}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-80 group-hover:opacity-100 transition"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                          {openMenuKey === rowMenuKey && (
                            <div className="absolute right-4 top-10 z-40 w-max min-w-[190px] rounded-xl border border-slate-200 bg-white shadow-xl p-1 text-left space-y-0.5">
                              {r.rowType === 'partner' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuKey(null);
                                      openEditPartnerDrawer(r.raw);
                                    }}
                                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap text-left"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span>Xem / Sửa hồ sơ</span>
                                  </button>
                                  {!r.isCancelled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuKey(null);
                                        setConfirmDeletePartner(r);
                                      }}
                                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap text-left"
                                    >
                                      <Ban className="w-3.5 h-3.5 shrink-0" />
                                      <span>Hủy / Ngừng giao dịch</span>
                                    </button>
                                  )}
                                </>
                              )}
                              {r.rowType === 'debt' && (
                                <>
                                  {r.status === 'debt' && !r.isCancelled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuKey(null);
                                        setConfirmDebtRow(r);
                                      }}
                                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] whitespace-nowrap text-left"
                                    >
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                      <span>{r.debtType === 'supplier' ? 'Trả nợ NCC' : 'Thu nợ'}</span>
                                    </button>
                                  )}
                                  {!r.isCancelled && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenMenuKey(null);
                                        setConfirmCancelDebt(r);
                                      }}
                                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap text-left"
                                    >
                                      <Ban className="w-3.5 h-3.5 shrink-0" />
                                      <span>Hủy phiếu nợ</span>
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                      Không có dữ liệu khách quen, đối tác hoặc công nợ phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: NHÓM KHÁCH HÀNG */}
      {activeSubTab === 'groups' && (
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700">
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-32">Mã nhóm</th>
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Tên nhóm khách hàng</th>
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Chiết khấu tại POS</th>
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Chi tiêu tối thiểu</th>
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Ghi chú</th>
                <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-12" />
              </tr>
            </thead>
            <tbody>
              {filteredGroups.map((g) => {
                const grpMenuKey = `group-${g.id}`;
                const isGrpCancelled = g.status === 'cancelled' || g.active === false;
                return (
                <tr
                  key={g.id}
                  onClick={() => openEditGroupDrawer(g)}
                  className="group cursor-pointer align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                >
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                    {g.id}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                    <span>{g.name}</span>
                    {isGrpCancelled && (
                      <span className="ml-2 text-[11px] font-semibold text-rose-600">Đã hủy</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-bold text-[var(--fdl-primary-text)] tabular-nums">
                    {Number(g.discountPercent) > 0 ? `-${g.discountPercent}%` : '0%'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums">
                    {Number(g.minSpend) > 0 ? formatVnd(g.minSpend) : 'Không yêu cầu'}
                  </td>
                  <td className="px-4 py-3 text-xs font-light text-slate-900">{g.note || '—'}</td>
                  <td data-row-menu className="px-4 py-3 text-right relative" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setOpenMenuKey(openMenuKey === grpMenuKey ? null : grpMenuKey)}
                      aria-label={`Thao tác ${g.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 opacity-80 group-hover:opacity-100 transition"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {openMenuKey === grpMenuKey && (
                      <div className="absolute right-4 top-10 z-40 w-max min-w-[170px] rounded-xl border border-slate-200 bg-white shadow-xl p-1 text-left space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuKey(null);
                            openEditGroupDrawer(g);
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap text-left"
                        >
                          <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>Xem / Sửa</span>
                        </button>
                        {!isGrpCancelled && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuKey(null);
                              setConfirmDeleteGroup(g);
                            }}
                            className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap text-left"
                          >
                            <Ban className="w-3.5 h-3.5 shrink-0" />
                            <span>Hủy nhóm</span>
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
                );
              })}
              {filteredGroups.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                    Chưa có nhóm khách hàng phù hợp. Bấm &ldquo;Thêm nhóm khách&rdquo; để tạo mới.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: THẺ THÀNH VIÊN & TÍCH ĐIỂM */}
      {activeSubTab === 'loyalty' && (
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5">
          <form onSubmit={handleSaveLoyalty} className="w-full space-y-10 pb-8">
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                  Kích hoạt tích điểm thành viên
                </h2>
                <p className="text-xs font-light text-slate-900 leading-relaxed">
                  Tự động cộng điểm theo mỗi hóa đơn có gắn khách hàng trên POS và cho phép đổi điểm trừ tiền trực tiếp.
                </p>
              </div>
              <div className="lg:col-span-8">
                <div className="py-2 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">Bật chương trình Tích điểm &amp; Đổi thưởng</div>
                    <div className="text-[11px] font-light text-slate-900">
                      Giá trị quy đổi điểm khi thanh toán được hạch toán đồng bộ vào dòng B2. Quy đổi từ điểm trên Báo cáo tài chính
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(loyaltyForm.enabled)}
                    aria-label="Bật chương trình Tích điểm"
                    onClick={() => setLoyaltyForm((p) => ({ ...p, enabled: !p.enabled }))}
                    className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      loyaltyForm.enabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        loyaltyForm.enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <div className="lg:col-span-4 space-y-1">
                <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                  Quy tắc tích điểm &amp; Quy đổi
                </h2>
                <p className="text-xs font-light text-slate-900 leading-relaxed">
                  Thiết lập tỷ lệ chi tiêu để nhận 1 điểm và giá trị tiền VNĐ khi khách dùng điểm thanh toán tại POS.
                </p>
              </div>
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tỷ lệ tích điểm (VNĐ / 1 điểm)
                    </label>
                    <input
                      type="number"
                      min="1000"
                      step="1000"
                      value={loyaltyForm.earnAmountPerPoint}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, earnAmountPerPoint: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Giá trị quy đổi (1 điểm = VNĐ)
                    </label>
                    <input
                      type="number"
                      min="100"
                      step="100"
                      value={loyaltyForm.pointValueVnd}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, pointValueVnd: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Số điểm tối thiểu để bắt đầu đổi
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={loyaltyForm.minRedeemPoints}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, minRedeemPoints: Number(e.target.value) || 1 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Giảm tối đa trên mỗi đơn (%)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={loyaltyForm.maxRedeemPercent}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, maxRedeemPercent: Number(e.target.value) || 50 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Điểm đổi 1 ly miễn phí (0 = tắt)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={loyaltyForm.freeDrinkPoints ?? 100}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, freeDrinkPoints: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Giá trị tối đa ly miễn phí (VNĐ)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={loyaltyForm.freeDrinkMaxValue ?? 45000}
                      onChange={(e) =>
                        setLoyaltyForm((p) => ({ ...p, freeDrinkMaxValue: Number(e.target.value) || 0 }))
                      }
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-900 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={Boolean(loyaltyForm.applyOnDiscountedOrder)}
                    onChange={(e) =>
                      setLoyaltyForm((p) => ({ ...p, applyOnDiscountedOrder: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[var(--fdl-primary)]"
                  />
                  <span>Vẫn tích điểm đối với hóa đơn đã áp dụng khuyến mãi hoặc chiết khấu nhóm khách</span>
                </label>

                <div className="pt-2 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={loyaltySaving}
                    className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold transition"
                  >
                    {loyaltySaving ? 'Đang lưu...' : 'Lưu cấu hình tích điểm'}
                  </button>
                </div>
              </div>
            </section>
          </form>
        </div>
      )}

      {/* Drawer Thêm/Sửa Đối tác */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          resetForm(ledgerKind);
        }}
        title={
          editingPartnerId
            ? `Cập nhật ${partnerKind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'} (${editingPartnerId})`
            : partnerKind === 'supplier'
            ? 'Thêm Nhà cung cấp & Ghi nợ'
            : 'Thêm Khách hàng & Ghi nợ'
        }
        subtitle="Lưu hồ sơ đối tác và tạo nhanh phiếu công nợ"
        onSubmit={handleAddDebt}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                resetForm(ledgerKind);
              }}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {editingPartnerId ? 'Lưu cập nhật' : 'Lưu đối tác'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại đối tác</label>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'customer', label: 'Khách hàng' },
              { id: 'supplier', label: 'Nhà cung cấp' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={Boolean(editingPartnerId)}
                onClick={() => setPartnerKind(opt.id)}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  partnerKind === opt.id ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-700 hover:text-slate-900'
                } ${editingPartnerId && partnerKind !== opt.id ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {editingPartnerId && partnerKind === 'customer' && (
          <div className="border-b border-slate-200 flex items-center gap-4 -mt-1 overflow-x-auto no-scrollbar">
            {[
              { id: 'info', label: 'Thông tin & Thẻ' },
              { id: 'care', label: 'Chăm sóc & Hẹn' },
              ...((preset?.id === 'garage' || activePartnerVehicles.length > 0)
                ? [{ id: 'vehicles', label: `Hồ sơ xe (${activePartnerVehicles.length})` }]
                : []),
              ...((preset?.id === 'rental' || activePartnerUtilityReadings.length > 0)
                ? [{ id: 'utility', label: `Điện – Nước (${activePartnerUtilityReadings.length})` }]
                : []),
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPartnerDrawerTab(t.id)}
                className={`pb-2 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
                  partnerDrawerTab === t.id
                    ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        {(!editingPartnerId || partnerKind !== 'customer' || partnerDrawerTab === 'info') && (
          <>
        {/* Tier 1: Thông tin cốt lõi */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {partnerKind === 'supplier' ? 'Tên Nhà cung cấp / Xưởng *' : 'Tên khách hàng *'}
          </label>
          <input
            type="text"
            required
            value={partnerName}
            onChange={(e) => setPartnerName(e.target.value)}
            placeholder={partnerKind === 'supplier' ? 'VD: Xưởng may Minh Anh' : 'VD: Chị Lan - Q.3'}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>

        {partnerKind === 'customer' ? (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="tel"
                  value={partnerPhone}
                  onChange={(e) => setPartnerPhone(e.target.value)}
                  placeholder="09xx..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm khách</label>
                <SaasSelect
                  size="md"
                  value={customerGroup}
                  onChange={setCustomerGroup}
                  options={groupNameOptions}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Loại khách hàng</label>
                <SaasSelect
                  size="md"
                  value={customerType}
                  onChange={setCustomerType}
                  options={CUSTOMER_TYPES}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingPartnerId ? 'Ghi nợ thêm' : 'Số tiền ghi nợ'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={debtAmount ? new Intl.NumberFormat('vi-VN').format(Number(debtAmount) || 0) : ''}
                  onChange={(e) => setDebtAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0 đ"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                <input
                  type="tel"
                  value={partnerPhone}
                  onChange={(e) => setPartnerPhone(e.target.value)}
                  placeholder="09xx..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm NCC</label>
                <SaasSelect
                  size="md"
                  value={supplierGroup}
                  onChange={setSupplierGroup}
                  options={SUPPLIER_GROUPS}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={partnerEmail}
                  onChange={(e) => setPartnerEmail(e.target.value)}
                  placeholder="ncc@congty.vn"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingPartnerId ? 'Ghi nợ thêm' : 'Số tiền ghi nợ NCC'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={debtAmount ? new Intl.NumberFormat('vi-VN').format(Number(debtAmount) || 0) : ''}
                  onChange={(e) => setDebtAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0 đ"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
          </>
        )}

        {/* Điểm tích lũy & Lịch sử cộng / trừ điểm */}
        {editingPartnerId && partnerKind === 'customer' && (
          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Điểm tích lũy &amp; Lịch sử cộng / trừ</span>
              <span className="text-xs font-mono font-bold text-[var(--fdl-primary-text)] tabular-nums">
                {Math.max(0, Number(activePartner?.loyaltyPoints) || 0)} điểm
              </span>
            </div>
            {activePartnerPointHistory.length > 0 ? (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {activePartnerPointHistory.slice(0, 12).map((ord) => {
                  const earned = Math.max(0, Number(ord.pointsEarned) || 0);
                  const redeemed = Math.max(0, Number(ord.pointsRedeemed) || 0);
                  const discAmt = Math.max(0, Number(ord.pointsDiscountAmount) || 0);
                  return (
                    <div key={ord.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900">{ord.id}</div>
                        <div className="text-[11px] font-light text-slate-900 tabular-nums">
                          {ord.dateStr || ord.date || '-'}
                          {ord.total !== undefined ? ` • ${formatVnd(ord.total)}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                        <div className="flex items-center justify-end gap-2 font-mono font-semibold">
                          {earned > 0 && (
                            <span className="text-[var(--fdl-primary-text)]">+{earned} điểm</span>
                          )}
                          {redeemed > 0 && (
                            <span className="text-rose-600">
                              -{redeemed} điểm{discAmt > 0 ? ` (-${formatVnd(discAmt)})` : ''}
                            </span>
                          )}
                        </div>
                        {ord.loyaltyBalanceAfter !== undefined && (
                          <div className="text-[11px] font-light text-slate-900">
                            Tồn sau đơn: {Math.max(0, Number(ord.loyaltyBalanceAfter) || 0)} điểm
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs font-light text-slate-900 py-1">
                Chưa có giao dịch cộng hoặc trừ điểm nào.
              </div>
            )}
          </div>
        )}

        {/* Thẻ liệu trình / Gói buổi (Module 1) */}
        {editingPartnerId &&
          partnerKind === 'customer' &&
          ((Array.isArray(activePartner?.sessionPackages) && activePartner.sessionPackages.length > 0) ||
            preset?.enableSessionPackages) && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">Thẻ liệu trình / Gói buổi</span>
                {Array.isArray(activePartner?.sessionPackages) && activePartner.sessionPackages.length > 0 && (
                  <span className="text-[11px] font-light text-slate-900 tabular-nums">
                    {activePartner.sessionPackages.length} thẻ
                  </span>
                )}
              </div>
              {Array.isArray(activePartner?.sessionPackages) && activePartner.sessionPackages.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartner.sessionPackages.map((pkg) => {
                    const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
                    const used = Math.max(0, Math.min(total, Math.floor(Number(pkg.usedSessions) || 0)));
                    const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
                    const usable = isSessionPackageUsable(pkg);
                    const expired = isSessionPackageExpired(pkg);
                    const cancelled = pkg.status === 'cancelled';
                    const completed = !cancelled && total > 0 && used >= total;
                    const expiryVn = /^\d{4}-\d{2}-\d{2}$/.test(String(pkg.expiryDate || '').trim())
                      ? String(pkg.expiryDate).trim().split('-').reverse().join('/')
                      : pkg.expiryDate || '';
                    return (
                      <div key={pkg.id} className="py-2.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {pkg.packageName || 'Gói liệu trình'}
                            </div>
                            <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                              {formatSessionProgressLabel(pkg)}
                              {expiryVn ? ` • HSD: ${expiryVn}` : ''}
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium shrink-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                cancelled
                                  ? 'bg-rose-500'
                                  : expired
                                  ? 'bg-amber-500'
                                  : completed
                                  ? 'bg-slate-400'
                                  : 'bg-[var(--fdl-primary)]'
                              }`}
                            />
                            <span className={cancelled ? 'text-rose-700' : 'text-slate-700'}>
                              {cancelled
                                ? 'Đã hủy'
                                : expired
                                ? 'Hết hạn'
                                : completed
                                ? 'Hoàn thành'
                                : 'Đang dùng'}
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-sm bg-[var(--fdl-primary)] transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        {(usable || !cancelled) && (
                          <div className="flex items-center justify-end gap-1.5 pt-0.5">
                            {usable && (
                              <button
                                type="button"
                                disabled={pkgBusyId === pkg.id}
                                onClick={() => handleOneTapCheckIn(activePartner, pkg)}
                                className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1 disabled:opacity-50 transition"
                              >
                                <UserCheck className="w-3 h-3 shrink-0" />
                                <span>{pkgBusyId === pkg.id ? 'Đang lưu...' : 'Check-in 1 chạm'}</span>
                              </button>
                            )}
                            {!cancelled && (
                              <button
                                type="button"
                                disabled={pkgBusyId === pkg.id}
                                onClick={() =>
                                  setConfirmPkgAction({
                                    partner: activePartner,
                                    pkg,
                                    action: 'cancel',
                                  })
                                }
                                className="h-7 px-2.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-[11px] font-semibold text-rose-600 disabled:opacity-50 transition"
                              >
                                Hủy thẻ
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900 py-1">
                  Khách hàng chưa có thẻ liệu trình / gói buổi nào.
                </div>
              )}

              {Array.isArray(activePartner?.checkInLogs) && activePartner.checkInLogs.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                    <span>Lịch sử điểm danh / Check-in</span>
                    <span className="font-light text-slate-900 tabular-nums">
                      {activePartner.checkInLogs.length} lượt
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {activePartner.checkInLogs.slice(0, 8).map((log) => (
                      <div key={log.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {log.packageName || 'Thẻ hội viên'}
                          </div>
                          <div className="font-light text-slate-900 tabular-nums">
                            {log.id} • {log.dateStr || log.date} {log.timeStr || ''}
                            {log.staffName ? ` • ${log.staffName}` : ''}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                          Còn {log.remainingAfter ?? 0}/{log.totalSessions ?? 0}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

        {/* Tier 2: Thông tin mở rộng (Collapsible Accordion) */}
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowExtended((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] py-1 transition"
          >
            <span>Thông tin mở rộng</span>
            {showExtended ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {showExtended && (
            <div className="mt-3 space-y-3">
              {partnerKind === 'supplier' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mã số thuế</label>
                    <input
                      type="text"
                      value={taxId}
                      onChange={(e) => setTaxId(e.target.value)}
                      placeholder="03xxxxxxxx"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công ty xuất hóa đơn</label>
                    <input
                      type="text"
                      value={invoiceCompanyName}
                      onChange={(e) => setInvoiceCompanyName(e.target.value)}
                      placeholder="Công ty TNHH..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Số nhà, tên đường..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tỉnh / Thành phố</label>
                  <SearchableAddressSelect
                    value={province}
                    options={provincesList}
                    placeholder="Chọn Tỉnh / Thành..."
                    searchPlaceholder="Tìm Tỉnh / Thành..."
                    allowClear
                    allowCustom
                    onChange={(nextProv) => {
                      setProvince(nextProv);
                      const nextWards = getWardsByProvince(nextProv);
                      if (ward && !nextWards.includes(ward)) setWard('');
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phường / Xã</label>
                  {availableWards.length > 0 ? (
                    <SearchableAddressSelect
                      value={ward}
                      options={availableWards}
                      placeholder="Chọn Phường / Xã..."
                      searchPlaceholder="Tìm Phường / Xã..."
                      allowClear
                      allowCustom
                      onChange={setWard}
                    />
                  ) : (
                    <input
                      type="text"
                      value={ward}
                      onChange={(e) => setWard(e.target.value)}
                      placeholder="Phường / Xã"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  )}
                </div>
              </div>

              {partnerKind === 'customer' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày sinh</label>
                    <input
                      type="text"
                      value={birthday}
                      onChange={(e) => setBirthday(e.target.value)}
                      placeholder="dd/mm/yyyy"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Zalo / Facebook</label>
                    <input
                      type="text"
                      value={socialLink}
                      onChange={(e) => setSocialLink(e.target.value)}
                      placeholder="SĐT Zalo hoặc link FB"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn thanh toán</label>
                  <input
                    type="text"
                    value={debtDueDate}
                    onChange={(e) => setDebtDueDate(e.target.value)}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đơn / Phiếu liên quan</label>
                  <input
                    type="text"
                    value={debtRefCode}
                    onChange={(e) => setDebtRefCode(e.target.value)}
                    placeholder="POS-... / STK-..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung / Ghi chú</label>
                <input
                  type="text"
                  value={debtTitle}
                  onChange={(e) => setDebtTitle(e.target.value)}
                  placeholder="Ghi chú công nợ hoặc lưu ý giao hàng..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
          )}
        </div>
          </>
        )}

        {editingPartnerId && partnerKind === 'customer' && partnerDrawerTab === 'care' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ngày hẹn kế tiếp (dd/mm/yyyy)
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    onBlur={() => {
                      const norm = parseDmyStrict(nextFollowUpDate);
                      if (norm) setNextFollowUpDate(norm);
                    }}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nội dung tái khám / Nhắc lịch
                  </label>
                  <input
                    type="text"
                    value={nextFollowUpNote}
                    onChange={(e) => setNextFollowUpNote(e.target.value)}
                    placeholder="VD: Tái khám da / Thay dầu 5.000km"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ghi chú chăm sóc lần này
                </label>
                <input
                  type="text"
                  value={newCareNote}
                  onChange={(e) => setNewCareNote(e.target.value)}
                  placeholder="Ghi nhận tình trạng sau dịch vụ hoặc lời dặn khách..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>

              <div className="flex items-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  disabled={careSaving}
                  onClick={handleSaveCareFollowUp}
                  className="h-8 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold disabled:opacity-50 transition"
                >
                  {careSaving ? 'Đang lưu...' : 'Lưu chăm sóc & Hẹn'}
                </button>
                {onQuickBookingForCustomer && (
                  <button
                    type="button"
                    onClick={() => {
                      const snapshotCust = {
                        ...(activePartner || {}),
                        id: editingPartnerId,
                        name: partnerName.trim() || activePartner?.name || '',
                        phone: partnerPhone.trim() || activePartner?.phone || '',
                        nextFollowUpDate: nextFollowUpDate.trim(),
                        nextFollowUpNote: nextFollowUpNote.trim(),
                      };
                      setDrawerOpen(false);
                      onQuickBookingForCustomer(snapshotCust);
                    }}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                  >
                    Tạo lịch hẹn BOK-
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleZaloFollowUpReminder(activePartner)}
                  className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                >
                  Nhắn Zalo nhắc lịch
                </button>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>Lịch hẹn liên kết (BOK-)</span>
                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                  {activePartnerBookings.length} lịch
                </span>
              </div>
              {activePartnerBookings.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartnerBookings.slice(0, 10).map((b) => (
                    <div key={b.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900">{b.id}</div>
                        <div className="text-[11px] font-light text-slate-900 truncate">
                          {(b.items || []).map((it) => it.name).join(', ') || b.note || 'Đặt lịch dịch vụ'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-mono text-xs font-medium text-slate-900">
                          {b.bookingDate || b.dateStr || '-'} {b.bookingTime || ''}
                        </div>
                        <div className="text-[11px] font-light text-slate-900">
                          {b.status === 'arrived' || b.status === 'completed'
                            ? 'Đã đến / Hoàn tất'
                            : b.status === 'pending'
                            ? 'Chờ xác nhận'
                            : 'Đã xác nhận'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900">Chưa có lịch hẹn BOK- nào.</div>
              )}
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>Đơn hàng &amp; Dịch vụ đã làm (POS-)</span>
                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                  {activePartnerOrders.length} đơn
                </span>
              </div>
              {activePartnerOrders.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartnerOrders.slice(0, 10).map((ord) => (
                    <div key={ord.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900">{ord.id}</div>
                        <div className="text-[11px] font-light text-slate-900 truncate">
                          {(ord.items || []).map((it) => `${it.name} x${it.qty || 1}`).join(', ') || ord.note || 'Hóa đơn'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-semibold text-slate-900">{formatVnd(ord.total)}</div>
                        <div className="text-[11px] font-light text-slate-900">{ord.dateStr || ord.date || '-'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900">Chưa có đơn hàng nào gắn khách hàng này.</div>
              )}
            </div>

            {(activePartner?.lastRating > 0 || activePartner?.lastFeedback) && (
              <div className="border-t border-slate-200 pt-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                  <span>Đánh giá gần nhất từ khách</span>
                  {activePartner?.lastRating > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-700 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                      <span>{activePartner.lastRating}/5</span>
                    </span>
                  )}
                </div>
                {activePartner?.lastFeedback && (
                  <div className="border-l-2 border-amber-500 pl-3 py-0.5 text-xs text-slate-900">
                    &ldquo;{activePartner.lastFeedback}&rdquo;
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>Nhật ký chăm sóc</span>
                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                  {Array.isArray(activePartner?.careHistory) ? activePartner.careHistory.length : 0} ghi chú
                </span>
              </div>
              {Array.isArray(activePartner?.careHistory) && activePartner.careHistory.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartner.careHistory.map((c) => (
                    <div key={c.id} className="py-2 space-y-0.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-medium text-slate-900">
                          {c.dateStr} {c.timeStr || ''}
                        </span>
                        {c.followUpDate && (
                          <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">
                            Hẹn lại: {c.followUpDate}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-900">{c.note}</div>
                      {c.staffName && (
                        <div className="text-[11px] font-light text-slate-900">Nhân viên: {c.staffName}</div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900">Chưa có ghi chú chăm sóc nào.</div>
              )}
            </div>
          </div>
        )}

        {editingPartnerId && partnerKind === 'customer' && partnerDrawerTab === 'vehicles' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Biển số xe *</label>
                  <input
                    type="text"
                    value={vehiclePlate}
                    onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                    placeholder="VD: 51H-888.99"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono uppercase focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dòng xe / Hãng</label>
                  <input
                    type="text"
                    value={vehicleModel}
                    onChange={(e) => setVehicleModel(e.target.value)}
                    placeholder="VD: Toyota Vios / SH 150"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ODO hiện tại (km)</label>
                  <input
                    type="number"
                    min="0"
                    value={vehicleCurrentOdo}
                    onChange={(e) => setVehicleCurrentOdo(e.target.value)}
                    placeholder="40000"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ODO nhắc tới (km)</label>
                  <input
                    type="number"
                    min="0"
                    value={vehicleNextOdo}
                    onChange={(e) => setVehicleNextOdo(e.target.value)}
                    placeholder="45000"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày nhắc BD</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={vehicleNextDate}
                    onChange={(e) => setVehicleNextDate(e.target.value)}
                    onBlur={() => {
                      const norm = parseDmyStrict(vehicleNextDate);
                      if (norm) setVehicleNextDate(norm);
                    }}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú kỹ thuật</label>
                <input
                  type="text"
                  value={vehicleNote}
                  onChange={(e) => setVehicleNote(e.target.value)}
                  placeholder="VD: Thay nhớt Motul + Lọc dầu..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={vehicleSaving}
                  onClick={handleAddVehicle}
                  className="h-8 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold disabled:opacity-50 transition"
                >
                  {vehicleSaving ? 'Đang lưu...' : 'Lưu hồ sơ xe'}
                </button>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>Danh sách xe đã lưu</span>
                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                  {activePartnerVehicles.length} xe
                </span>
              </div>
              {activePartnerVehicles.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartnerVehicles.map((veh) => (
                    <div key={veh.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-900">
                          {veh.plate}
                          {veh.model ? <span className="font-sans font-medium text-slate-700 ml-1.5">• {veh.model}</span> : null}
                        </div>
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          ODO: {veh.currentOdoKm.toLocaleString('vi-VN')} km
                          {veh.nextServiceOdoKm > 0 ? ` • Nhắc ở ${veh.nextServiceOdoKm.toLocaleString('vi-VN')} km` : ''}
                          {veh.nextServiceDate ? ` • Ngày nhắc: ${veh.nextServiceDate}` : ''}
                        </div>
                        {veh.note && <div className="text-[11px] text-slate-700 mt-0.5">{veh.note}</div>}
                      </div>
                      <button
                        type="button"
                        disabled={vehicleSaving}
                        onClick={() => handleDeleteVehicle(veh.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                        aria-label={`Xóa xe ${veh.plate}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900">Chưa có hồ sơ xe nào.</div>
              )}
            </div>
          </div>
        )}

        {editingPartnerId && partnerKind === 'customer' && partnerDrawerTab === 'utility' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kỳ tháng</label>
                  <input
                    type="text"
                    value={utilMonthKey}
                    onChange={(e) => setUtilMonthKey(e.target.value)}
                    placeholder="YYYY-MM"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá Điện (đ)</label>
                  <input
                    type="number"
                    min="0"
                    value={utilElectricRate}
                    onChange={(e) => setUtilElectricRate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn giá Nước (đ)</label>
                  <input
                    type="number"
                    min="0"
                    value={utilWaterRate}
                    onChange={(e) => setUtilWaterRate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Điện cũ</label>
                    <input
                      type="number"
                      min="0"
                      value={utilElectricStart}
                      onChange={(e) => setUtilElectricStart(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Điện mới</label>
                    <input
                      type="number"
                      min="0"
                      value={utilElectricEnd}
                      onChange={(e) => setUtilElectricEnd(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nước cũ</label>
                    <input
                      type="number"
                      min="0"
                      value={utilWaterStart}
                      onChange={(e) => setUtilWaterStart(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nước mới</label>
                    <input
                      type="number"
                      min="0"
                      value={utilWaterEnd}
                      onChange={(e) => setUtilWaterEnd(e.target.value)}
                      className="w-full h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                </div>
              </div>
              {!utilPreview.valid ? (
                <div className="border-l-2 border-rose-500 pl-3 py-1 text-xs text-rose-600">
                  {utilPreview.error}
                </div>
              ) : (
                <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 tabular-nums space-y-0.5">
                  <div>
                    Điện: {utilPreview.electricUsage} kWh × {formatVnd(utilPreview.electricRate)} = <strong>{formatVnd(utilPreview.electricAmount)}</strong>
                  </div>
                  <div>
                    Nước: {utilPreview.waterUsage} m³ × {formatVnd(utilPreview.waterRate)} = <strong>{formatVnd(utilPreview.waterAmount)}</strong>
                  </div>
                  <div className="font-bold text-[var(--fdl-primary-text)]">
                    Tổng Điện – Nước: {formatVnd(utilPreview.totalAmount)}
                  </div>
                </div>
              )}
              <button
                type="button"
                disabled={utilSaving || !utilPreview.valid}
                onClick={handleSaveUtilityReading}
                className="h-8 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold disabled:opacity-50 transition"
              >
                {utilSaving ? 'Đang lưu...' : 'Lưu chốt chỉ số tháng'}
              </button>
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                <span>Lịch sử chốt Điện – Nước</span>
                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                  {activePartnerUtilityReadings.length} kỳ
                </span>
              </div>
              {activePartnerUtilityReadings.length > 0 ? (
                <div className="divide-y divide-slate-100 border-t border-slate-100">
                  {activePartnerUtilityReadings.map((ur) => (
                    <div key={ur.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900">
                          Kỳ {ur.monthKey || ur.dateStr}
                          {ur.orderId ? <span className="ml-2 text-[var(--fdl-primary-text)]">{ur.orderId}</span> : null}
                        </div>
                        <div className="text-[11px] font-light text-slate-900 tabular-nums mt-0.5">
                          Điện: {ur.electricStart} - {ur.electricEnd} ({ur.electricUsage} kWh) • Nước: {ur.waterStart} - {ur.waterEnd} ({ur.waterUsage} m³)
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="font-bold text-slate-900">{formatVnd(ur.totalAmount)}</div>
                        <div className="text-[11px] font-light text-slate-600">{ur.dateStr}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-light text-slate-900">Chưa có lịch sử chốt điện nước.</div>
              )}
            </div>
          </div>
        )}
      </SideDrawer>

      {/* Drawer Thêm/Sửa Nhóm khách hàng */}
      <SideDrawer
        open={groupDrawerOpen}
        onClose={() => !groupSaving && setGroupDrawerOpen(false)}
        title={editingGroupId ? `Sửa nhóm khách (${editingGroupId})` : 'Thêm nhóm khách hàng'}
        subtitle="Chiết khấu tự động áp dụng khi chọn khách thuộc nhóm tại quầy POS"
        onSubmit={handleSaveGroupSubmit}
        footer={
          <>
            <button
              type="button"
              disabled={groupSaving}
              onClick={() => setGroupDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={groupSaving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold"
            >
              {groupSaving ? 'Đang lưu...' : 'Lưu nhóm khách'}
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên nhóm khách hàng *</label>
          <input
            type="text"
            required
            autoFocus
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="VD: Khách VIP, Khách sỉ, CTV..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chiết khấu tự động (%)</label>
            <input
              type="number"
              min="0"
              max="100"
              value={groupDiscount}
              onChange={(e) => setGroupDiscount(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chi tiêu tối thiểu (đ)</label>
            <input
              type="text"
              inputMode="numeric"
              value={groupMinSpend ? new Intl.NumberFormat('vi-VN').format(Number(groupMinSpend) || 0) : ''}
              onChange={(e) => setGroupMinSpend(e.target.value.replace(/[^\d]/g, ''))}
              placeholder="0"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-right focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
          <input
            type="text"
            value={groupNote}
            onChange={(e) => setGroupNote(e.target.value)}
            placeholder="Điều kiện hoặc quyền lợi riêng..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmDebtRow)}
        tone="primary"
        title={confirmDebtRow?.debtType === 'supplier' ? 'Xác nhận trả nợ Nhà cung cấp' : 'Xác nhận thu nợ Khách hàng'}
        description={
          confirmDebtRow
            ? `${confirmDebtRow.debtType === 'supplier' ? 'Ghi nhận đã trả' : 'Ghi nhận đã thu đủ'} ${formatVnd(confirmDebtRow.amount)} ${
                confirmDebtRow.debtType === 'supplier' ? 'cho' : 'từ'
              } ${confirmDebtRow.partner} (${confirmDebtRow.id}) và tự động tạo phiếu trong Sổ Thu – Chi?`
            : ''
        }
        confirmLabel={confirmDebtRow?.debtType === 'supplier' ? 'Xác nhận trả nợ' : 'Xác nhận thu nợ'}
        onClose={() => setConfirmDebtRow(null)}
        onConfirm={() => {
          if (confirmDebtRow) handleCollect(confirmDebtRow);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeletePartner)}
        tone="danger"
        title={`Ngừng giao dịch ${confirmDeletePartner?.debtType === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'}?`}
        description={
          confirmDeletePartner
            ? `Chuyển ${confirmDeletePartner.partner} (${confirmDeletePartner.id}) sang trạng thái Đã hủy / Ngừng giao dịch? Các phiếu thu chi và công nợ đã ghi vẫn được lưu giữ để đối soát.`
            : ''
        }
        confirmLabel="Xác nhận ngừng"
        onClose={() => setConfirmDeletePartner(null)}
        onConfirm={() => {
          if (confirmDeletePartner) handleDeletePartner(confirmDeletePartner);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmCancelDebt)}
        tone="danger"
        title="Xác nhận hủy phiếu nợ?"
        description={
          confirmCancelDebt
            ? `Hủy phiếu nợ ${confirmCancelDebt.id} (${confirmCancelDebt.partner} • ${formatVnd(confirmCancelDebt.amount)}) và ẩn khỏi số dư công nợ hiện hành?`
            : ''
        }
        confirmLabel="Xác nhận hủy phiếu"
        onClose={() => setConfirmCancelDebt(null)}
        onConfirm={() => {
          if (confirmCancelDebt) handleCancelDebt(confirmCancelDebt);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteGroup)}
        tone="danger"
        title="Hủy nhóm khách hàng?"
        description={
          confirmDeleteGroup
            ? `Chuyển nhóm "${confirmDeleteGroup.name}" (${confirmDeleteGroup.id}) sang trạng thái Đã hủy và ngừng áp dụng chiết khấu mới tại POS?`
            : ''
        }
        confirmLabel="Hủy nhóm"
        onClose={() => setConfirmDeleteGroup(null)}
        onConfirm={handleConfirmDeleteGroup}
      />

      <ConfirmDialog
        open={Boolean(confirmPkgAction)}
        tone={confirmPkgAction?.action === 'cancel' ? 'danger' : 'primary'}
        title={
          confirmPkgAction?.action === 'cancel'
            ? 'Xác nhận hủy thẻ liệu trình?'
            : 'Xác nhận trừ 1 buổi liệu trình?'
        }
        description={
          confirmPkgAction
            ? confirmPkgAction.action === 'cancel'
              ? `Hủy thẻ "${confirmPkgAction.pkg?.packageName || ''}" của khách hàng ${confirmPkgAction.partner?.name || ''}? Thẻ đã hủy không thể tiếp tục sử dụng tại quầy POS.`
              : `Trừ 1 buổi sử dụng cho thẻ "${confirmPkgAction.pkg?.packageName || ''}" của khách hàng ${confirmPkgAction.partner?.name || ''}?`
            : ''
        }
        confirmLabel={confirmPkgAction?.action === 'cancel' ? 'Xác nhận hủy thẻ' : 'Trừ 1 buổi'}
        onClose={() => setConfirmPkgAction(null)}
        onConfirm={handleConfirmPackageAction}
      />
    </div>
  );
}

/**
 * 4. THIẾT LẬP CỬA HÀNG — HUB & SPOKE ARCHITECTURE (Archetype 3)
 */
function normalizeSettingsSection(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s === 'hub' || s === 'index') return 'hub';
  if (s === 'profile') return 'profile';
  if (s === 'theme' || s === 'brand') return 'theme';
  if (s === 'branches') return 'branches';
  if (s === 'updates') return 'updates';
  if (s === 'catalogs') return 'catalogs';
  if (s === 'orders_shifts' || s === 'general') return 'orders_shifts';
  if (s === 'shipping' || s === 'vtp' || s === 'viettelpost' || s === 'ghn' || s === 'ghtk' || s === 'carrier') return 'shipping';
  if (s === 'notifications' || s === 'notification' || s === 'alerts') return 'notifications';
  if (s === 'payment') return 'payment';
  if (s === 'print') return 'print';
  if (s === 'roles' || s === 'employees') return 'roles';
  if (s === 'security') return 'security';
  if (s === 'logs') return 'logs';
  if (s === 'clear_demo') return 'clear_demo';
  if (s === 'subscription' || s === 'plans' || s === 'billing') return 'subscription';
  return 'hub';
}

const SPOKE_TITLES = {
  profile: 'Thông tin cửa hàng',
  theme: 'Giao diện & Chủ đề',
  branches: 'Quản lý chi nhánh',
  updates: 'Lịch sử cập nhật',
  catalogs: 'Thiết lập hàng hóa & Đơn vị',
  orders_shifts: 'Thiết lập đơn hàng & Ca làm',
  shipping: 'Kết nối vận chuyển',
  notifications: 'Cài đặt thông báo',
  payment: 'Sổ quỹ & Phương thức thanh toán',
  print: 'Thiết lập in & Mẫu in',
  roles: 'Quản lý người dùng & Phân quyền',
  security: SECURITY_NAV_LABELS.securityLabel,
  logs: 'Nhật ký hệ thống',
  clear_demo: 'Xóa dữ liệu mẫu',
  subscription: 'Gói dịch vụ & Hạn mức',
};

const TOKEN_GUIDE_DATA = {
  vtp: {
    domain: 'viettelpost.vn',
    url: 'https://viettelpost.vn',
    title: 'Hướng dẫn lấy API Token Viettel Post',
    pathParts: ['viettelpost.vn', 'Cài đặt tài khoản', 'Quản lý token', 'Thêm mới token'],
    steps: [
      'Đăng nhập cổng đối tác viettelpost.vn bằng tài khoản của cửa hàng.',
      'Mở mục Cài đặt tài khoản ở thanh điều hướng bên trái.',
      'Chọn Quản lý token để mở danh sách mã kết nối API.',
      'Bấm nút Thêm mới token, đặt tên gợi nhớ và sao chép Token dán vào ô trên.',
    ],
    sidebarItems: ['Thông tin shop', 'Cài đặt tài khoản', 'Quản lý token'],
    activeNavIndex: 2,
    panelHeader: 'Danh sách Token API',
    highlightAction: 'Thêm mới token',
    highlightSub: 'Sao chép chuỗi Token vừa tạo',
  },
  ghn: {
    domain: 'khachhang.ghn.vn',
    url: 'https://khachhang.ghn.vn',
    title: 'Hướng dẫn lấy Token API & ShopID GHN',
    pathParts: ['khachhang.ghn.vn', 'Thông tin tài khoản', 'Bảo mật', 'Token API & IP tin cậy'],
    steps: [
      'Đăng nhập cổng khách hàng khachhang.ghn.vn.',
      'Vào mục Thông tin tài khoản ở thanh menu bên trái.',
      'Chọn tab Bảo mật và tìm khối Token API & IP tin cậy.',
      'Bấm Quản lý để xem/tạo Token API và kiểm tra mã ShopID của cửa hàng.',
    ],
    sidebarItems: ['Thông tin tài khoản', 'Bảo mật', 'Token API & IP tin cậy'],
    activeNavIndex: 2,
    panelHeader: 'Token API & IP tin cậy',
    highlightAction: 'Quản lý / ShopID',
    highlightSub: 'Sao chép Token và chọn đúng ShopID',
  },
  ghtk: {
    domain: 'khachhang.giaohangtietkiem.vn',
    url: 'https://khachhang.giaohangtietkiem.vn',
    title: 'Hướng dẫn lấy Token API GHTK',
    pathParts: ['khachhang.giaohangtietkiem.vn', 'Thông tin tài khoản', 'Cấu hình API', '+ Token'],
    steps: [
      'Đăng nhập cổng đối tác khachhang.giaohangtietkiem.vn.',
      'Chọn mục Thông tin tài khoản trên thanh menu.',
      'Mở tab Cấu hình API để xem thiết lập tích hợp.',
      'Bấm nút + Token để tạo hoặc hiển thị Token API và dán vào ô trên.',
    ],
    sidebarItems: ['Thông tin tài khoản', 'Kho lấy hàng', 'Cấu hình API'],
    activeNavIndex: 2,
    panelHeader: 'Cấu hình tích hợp API',
    highlightAction: '+ Token',
    highlightSub: 'Tạo và sao chép Token API',
  },
};

function TokenGuidePanel({ carrier = 'vtp', connected = false }) {
  const [expanded, setExpanded] = useState(!connected);
  const guide = TOKEN_GUIDE_DATA[carrier] || TOKEN_GUIDE_DATA.vtp;

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{expanded ? `Ẩn ${guide.title.toLowerCase()}` : `Xem ${guide.title.toLowerCase()}`}</span>
        {expanded ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
      </button>

      {expanded && (
        <div className="mt-2.5 border border-slate-200 rounded-lg bg-slate-50/50 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 flex-wrap text-[11px] font-medium text-slate-700">
              {guide.pathParts.map((part, idx) => (
                <React.Fragment key={part}>
                  {idx > 0 && <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />}
                  <span
                    className={
                      idx === guide.pathParts.length - 1
                        ? 'font-semibold text-rose-700'
                        : 'text-slate-900'
                    }
                  >
                    {part}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <a
              href={guide.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline shrink-0"
            >
              <span>Mở {guide.domain}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
            <ol className="xl:col-span-6 space-y-1.5 text-xs text-slate-900">
              {guide.steps.map((step, i) => (
                <li key={step} className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {i + 1}
                  </span>
                  <span className="font-light leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <div className="xl:col-span-6 rounded-lg border border-slate-200 bg-white overflow-hidden">
              <div className="px-2.5 py-1.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-medium text-slate-700 truncate">
                  {guide.domain}
                </span>
                <span className="text-[11px] font-light text-slate-900">Minh họa vị trí nút</span>
              </div>
              <div className="grid grid-cols-12 min-h-[104px]">
                <div className="col-span-5 border-r border-slate-100 p-2 space-y-1 bg-slate-50/40">
                  {guide.sidebarItems.map((item, idx) => (
                    <div
                      key={item}
                      className={`px-2 py-1 rounded text-[11px] truncate ${
                        idx === guide.activeNavIndex
                          ? 'bg-white border border-slate-200 font-semibold text-slate-900'
                          : 'font-light text-slate-700'
                      }`}
                    >
                      {item}
                    </div>
                  ))}
                </div>
                <div className="col-span-7 p-2.5 flex flex-col justify-between gap-2">
                  <div className="text-[11px] font-semibold text-slate-900">{guide.panelHeader}</div>
                  <div className="border-2 border-rose-500 bg-rose-50/40 rounded-md px-2.5 py-1.5 space-y-0.5">
                    <div className="text-[11px] font-bold text-rose-700">{guide.highlightAction}</div>
                    <div className="text-[11px] font-light text-slate-900">{guide.highlightSub}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SpokeSection({ id, title, description, children }) {
  return (
    <section id={id} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
      <div className="lg:col-span-4 lg:pr-6 max-w-[320px] space-y-1">
        <h2 className="text-[13px] font-semibold font-heading text-slate-900">{title}</h2>
        {description && (
          <p className="text-xs font-light text-slate-900 leading-relaxed">{description}</p>
        )}
      </div>
      <div className="lg:col-span-8 min-w-0">{children}</div>
    </section>
  );
}

export function SimpleSettingsPage({
  brandScopeKey,
  user,
  workspace,
  wsId = '',
  products = [],
  initialTab = 'hub',
  initialSection = '',
  initialSubTab = '',
  initialUpgradePlan = null,
  onClearUpgradePlan = null,
  navSeq = 0,
  industryId = 'retail_fnb',
  catalogs,
  onUpdateCatalogs,
  securityConfig,
  auditLogs = [],
  rolePermissions,
  onUpdateRolePermissions,
  activeSessions = [],
  currentDeviceId = '',
  onRevokeSession,
  onGoHrStaff,
  onUpdateSecurityConfig,
  onLogAudit,
  onLocalImageUpdate,
  onWorkspaceUpdate,
  onBrandChange = null,
  onIndustryChange,
  onClearDemoData,
  onSeedDemoData = null,
  versionInfo,
  industryName = 'Cửa hàng',
  onApplyUpdate,
  orders = [],
  staffList = [],
  tier = 'free',
  limits = null,
  usage = null,
  activeEntitlement = null,
  productsCount,
  monthlyOrdersCount,
  staffCount,
  devicesCount,
  proActionsCount,
  branchesCount,
  warehousesCount: warehousesCountProp,
  hasPriorPaidBaseOrder = false,
  firstTimeBonusMonths = 1,
  preset = null,
  linkedEmailStatus = null,
  onOpenPricing,
  onIncrementProAction,
  onToast,
  onSignInGoogle,
  onNavigateTab,
  onOpenTour,
  onPosLockModeChange = null,
  roleMode = 'owner',
  isDemoMode = false,
  visibleIndustryIds = null,
}) {
  const effectiveRoleMode =
    roleMode !== 'owner'
      ? roleMode
      : user?.uid && workspace?.ownerUid && workspace.ownerUid !== user.uid
      ? 'staff'
      : 'owner';
  const resolvedWsId = wsId || workspace?.wsId || '';
  const scope = brandScopeKey || resolvedWsId || industryId || 'retail_fnb';
  const sk = (k) => `${k}_${scope}`;
  const initialBrand = useMemo(() => loadShopBrand(scope), [scope]);
  const resolvedInitialShopName = (() => {
    const brandName = String(initialBrand.shopName || '').trim();
    if (brandName && !isPresetOrGenericShopName(brandName, industryId)) return brandName;
    const wsName = String(workspace?.shopName || workspace?.name || '').trim();
    if (wsName && !isPresetOrGenericShopName(wsName, industryId)) return wsName;
    return String(preset?.defaultShopName || wsName || brandName || 'Cửa hàng của tôi').trim();
  })();
  const prevScopeRef = useRef(scope);
  const initialShopNameRef = useRef(resolvedInitialShopName);
  if (prevScopeRef.current !== scope) {
    prevScopeRef.current = scope;
    initialShopNameRef.current = resolvedInitialShopName;
  }

  const [shopName, setShopName] = useState(resolvedInitialShopName);
  const [shopTagline, setShopTagline] = useState(
    initialBrand.tagline || workspace?.tagline || preset?.shortDesc || ''
  );
  const [ownerName, setOwnerName] = useState(initialBrand.ownerName || workspace?.ownerName || '');
  const [legalEntityType, setLegalEntityType] = useState(
    () => initialBrand.legalEntityType || workspace?.legalEntityType || ''
  );
  const [legalName, setLegalName] = useState(
    () => initialBrand.legalName || workspace?.legalName || ''
  );
  const [taxCode, setTaxCode] = useState(initialBrand.taxCode || workspace?.taxCode || '');
  const [fiscalYear, setFiscalYear] = useState(
    initialBrand.fiscalYear || workspace?.fiscalYear || String(new Date().getFullYear())
  );
  const [businessType, setBusinessType] = useState(
    initialBrand.businessType || workspace?.businessType || 'hkd_revenue'
  );
  const [customIndustryName, setCustomIndustryName] = useState(
    () => initialBrand.customIndustryName || workspace?.customIndustryName || ''
  );
  const [draftCustomIndustryName, setDraftCustomIndustryName] = useState(
    () => initialBrand.customIndustryName || workspace?.customIndustryName || ''
  );
  const [selectedIndustryId, setSelectedIndustryId] = useState(() => {
    const rawId = String(workspace?.industryId || workspace?.industry || industryId || '').trim();
    if (rawId.toLowerCase() === 'custom') return 'custom';
    return resolveIndustryPreset(
      rawId,
      initialBrand.customIndustryName || workspace?.customIndustryName || ''
    ).id;
  });
  const [selectedBusinessTypes, setSelectedBusinessTypes] = useState(() =>
    resolveWorkspaceBusinessTypes({
      ...(workspace || {}),
      industryId: workspace?.industryId || workspace?.industry || industryId,
    })
  );

  const [province, setProvince] = useState(() => {
    if (initialBrand.province) return initialBrand.province;
    if (workspace?.addressMeta?.province) return workspace.addressMeta.province;
    if (workspace?.province) return workspace.province;
    try {
      const meta = JSON.parse(localStorage.getItem('fdl_trial_meta') || 'null');
      if (meta?.province) return meta.province;
    } catch {}
    return 'TP. Hồ Chí Minh';
  });
  const [ward, setWard] = useState(() => {
    if (initialBrand.ward) return initialBrand.ward;
    if (workspace?.addressMeta?.ward) return workspace.addressMeta.ward;
    if (workspace?.ward) return workspace.ward;
    return '';
  });
  const [notifyEmail, setNotifyEmail] = useState(() => {
    const raw = initialBrand.notifyEmail || workspace?.notifyEmail || user?.email || '';
    return raw.endsWith('@phone.filedilam.vn') ? '' : raw;
  });
  const [shopPhone, setShopPhone] = useState(initialBrand.phone || workspace?.phone || '');
  const validateShopPhone = (val) => {
    const raw = String(val || '').trim();
    if (!raw) return 'Vui lòng nhập số điện thoại / hotline cửa hàng.';
    let cleaned = raw.replace(/[\s.\-()]/g, '');
    if (cleaned.startsWith('+84')) cleaned = `0${cleaned.slice(3)}`;
    else if (cleaned.startsWith('84') && cleaned.length >= 10 && cleaned.length <= 12) {
      cleaned = `0${cleaned.slice(2)}`;
    }
    const digits = cleaned.replace(/\D/g, '');
    if (!/^0\d{8,10}$/.test(digits)) {
      return 'Số điện thoại chưa đúng định dạng (VD: 0938 134 576).';
    }
    return '';
  };
  const [shopPhoneError, setShopPhoneError] = useState(() =>
    validateShopPhone(initialBrand.phone || workspace?.phone || '')
  );
  const [shopAddress, setShopAddress] = useState(
    initialBrand.address || workspace?.addressMeta?.address || workspace?.address || ''
  );
  const [receiptFooter, setReceiptFooter] = useState(
    initialBrand.receiptFooter ||
      workspace?.printConfig?.receiptFooter ||
      workspace?.receiptFooter ||
      'Cảm ơn quý khách & Hẹn gặp lại!'
  );
  const [receiptWifi, setReceiptWifi] = useState(
    initialBrand.receiptWifi ||
      workspace?.printConfig?.receiptWifi ||
      workspace?.receiptWifi ||
      ''
  );
  const [momoPhone, setMomoPhone] = useState(() => {
    if (workspace?.momoPhone) return workspace.momoPhone;
    try {
      return localStorage.getItem(sk('fdl_pos_momo_phone')) || '';
    } catch {
      return '';
    }
  });
  const [openingCashBalance, setOpeningCashBalance] = useState(() => {
    if (workspace?.openingCashBalance !== undefined) return String(workspace.openingCashBalance);
    try {
      return localStorage.getItem(sk('fdl_pos_opening_cash_bal')) || '0';
    } catch {
      return '0';
    }
  });
  const [logoUrl, setLogoUrl] = useState(initialBrand.logoUrl || '');
  const [themeId, setThemeId] = useState(initialBrand.themeId || 'charcoal');
  const [secondaryThemeId, setSecondaryThemeId] = useState(initialBrand.secondaryThemeId || 'amber');
  const [tertiaryThemeId, setTertiaryThemeId] = useState(initialBrand.tertiaryThemeId || 'teal');
  const [editingColorSlot, setEditingColorSlot] = useState(1);
  const [hexInput, setHexInput] = useState(() => getShopTheme(initialBrand.themeId || 'charcoal').primary);
  const [secondaryHexInput, setSecondaryHexInput] = useState(
    () => getShopTheme(initialBrand.secondaryThemeId || 'amber').primary
  );
  const [tertiaryHexInput, setTertiaryHexInput] = useState(
    () => getShopTheme(initialBrand.tertiaryThemeId || 'teal').primary
  );
  const [activeColorFamily, setActiveColorFamily] = useState(() => {
    const t = getShopTheme(initialBrand.themeId || 'charcoal');
    return t.familyId && t.familyId !== 'custom' ? t.familyId : 'neutral';
  });
  const [activeSecondaryFamily, setActiveSecondaryFamily] = useState(() => {
    const t = getShopTheme(initialBrand.secondaryThemeId || 'amber');
    return t.familyId && t.familyId !== 'custom' ? t.familyId : 'orange';
  });
  const [activeTertiaryFamily, setActiveTertiaryFamily] = useState(() => {
    const t = getShopTheme(initialBrand.tertiaryThemeId || 'teal');
    return t.familyId && t.familyId !== 'custom' ? t.familyId : 'teal';
  });

  // Catalogs & Drill-down state
  const safeCatalogs = useMemo(
    () => catalogs || getDefaultCatalogs(selectedIndustryId || industryId, workspace),
    [catalogs, selectedIndustryId, industryId, workspace]
  );
  const [activeCatalogId, setActiveCatalogId] = useState(null);
  const [catalogDrawer, setCatalogDrawer] = useState({
    open: false,
    categoryId: '',
    mode: 'add',
    oldItem: null,
    name: '',
    kind: 'variable',
    accType: 'bank',
    accNo: '',
    whKind: 'branch',
    whMgr: '',
    whProvince: '',
    whWard: '',
    whAddr: '',
  });
  const [confirmCatalogAction, setConfirmCatalogAction] = useState({
    open: false,
    type: 'delete',
    title: '',
    description: '',
    confirmLabel: 'Xác nhận',
    payload: null,
  });

  // Security, GPS & Logs state
  const safeSec = useMemo(
    () => ({
      ownerEmail: user?.email || '',
      staffMembers: [],
      storeLocations: [],
      requireGpsForStaff: false,
      lockBeforeEnabled: false,
      lockBeforeDate: '',
      requirePwdOnExcelExport: false,
      requirePwdOnPosToAdmin: false,
      managerPasscodeHash: '',
      posLockEnabled: false,
      posLockIdleMinutes: 15,
      ...(securityConfig || {}),
    }),
    [securityConfig, user?.email]
  );
  const [lockDateInput, setLockDateInput] = useState(() =>
    ymdToDmyDisplay(securityConfig?.lockBeforeDate || '')
  );
  const [lockDateError, setLockDateError] = useState('');
  useEffect(() => {
    setLockDateInput(ymdToDmyDisplay(safeSec.lockBeforeDate || ''));
    setLockDateError('');
  }, [safeSec.lockBeforeDate]);

  const [posLockMode, setPosLockMode] = useState(() =>
    Boolean(securityConfig?.posLockEnabled === true)
  );
  useEffect(() => {
    setPosLockMode(Boolean(securityConfig?.posLockEnabled === true));
  }, [securityConfig?.posLockEnabled, resolvedWsId]);
  useEffect(() => {
    const handlePosLockSync = (ev) => {
      if (ev?.detail?.wsId && resolvedWsId && ev.detail.wsId !== resolvedWsId) return;
      if (typeof ev?.detail?.enabled === 'boolean') {
        setPosLockMode(ev.detail.enabled);
      } else {
        setPosLockMode(Boolean(securityConfig?.posLockEnabled === true));
      }
    };
    window.addEventListener('fdl:pos-lock-changed', handlePosLockSync);
    return () => window.removeEventListener('fdl:pos-lock-changed', handlePosLockSync);
  }, [resolvedWsId, securityConfig?.posLockEnabled]);

  const [passcodeEditorOpen, setPasscodeEditorOpen] = useState(false);
  const [passcodeCurrentInput, setPasscodeCurrentInput] = useState('');
  const [passcodeNewInput, setPasscodeNewInput] = useState('');
  const [passcodeConfirmInput, setPasscodeConfirmInput] = useState('');
  const [showCurrentPasscode, setShowCurrentPasscode] = useState(false);
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [showConfirmPasscode, setShowConfirmPasscode] = useState(false);
  const [passcodeSaving, setPasscodeSaving] = useState(false);
  const [passcodeFeedback, setPasscodeFeedback] = useState({ tone: '', text: '' });
  const [passcodeOwnerReauthed, setPasscodeOwnerReauthed] = useState(false);
  const [passcodeReauthIntent, setPasscodeReauthIntent] = useState('');
  const [confirmDisablePasscode, setConfirmDisablePasscode] = useState(false);
  const [otpStep, setOtpStep] = useState('email'); // 'email' | 'verify'
  const [otpMaskedEmail, setOtpMaskedEmail] = useState('');
  const [otpConfirmEmail, setOtpConfirmEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpNewPasscode, setOtpNewPasscode] = useState('');
  const [otpConfirmPasscode, setOtpConfirmPasscode] = useState('');
  const [otpPreviewLoading, setOtpPreviewLoading] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [otpInfoMsg, setOtpInfoMsg] = useState('');

  const [newLocName, setNewLocName] = useState('');
  const [newLocLat, setNewLocLat] = useState('');
  const [newLocLng, setNewLocLng] = useState('');
  const [newLocRadius, setNewLocRadius] = useState(150);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState('all');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditBranchFilter, setAuditBranchFilter] = useState('all');
  const [auditQuery, setAuditQuery] = useState('');
  const [selectedAuditLog, setSelectedAuditLog] = useState(null);
  const [pwdDialogOpen, setPwdDialogOpen] = useState(false);
  const [confirmRevokeSessId, setConfirmRevokeSessId] = useState('');

  const auditBranchOptions = useMemo(() => {
    const names = new Set(['Cửa hàng chính']);
    (workspace?.branches || []).forEach((b) => b?.name && names.add(b.name));
    (auditLogs || []).forEach((l) => l?.branchName && names.add(l.branchName));
    return [{ value: 'all', label: 'Tất cả chi nhánh' }, ...Array.from(names).map((n) => ({ value: n, label: n }))];
  }, [workspace?.branches, auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return (auditLogs || []).filter((l) => {
      const matchRole = auditRoleFilter === 'all' || l.actorRole === auditRoleFilter;
      const matchAction =
        auditActionFilter === 'all' ||
        String(l.action || '').toUpperCase() === auditActionFilter;
      const bName = l.branchName || 'Cửa hàng chính';
      const matchBranch = auditBranchFilter === 'all' || bName === auditBranchFilter;
      const matchQ =
        !q ||
        String(l.id || '').toLowerCase().includes(q) ||
        String(l.actorEmail || '').toLowerCase().includes(q) ||
        formatUserIdentity(l.actorEmail).toLowerCase().includes(q) ||
        String(l.summary || '').toLowerCase().includes(q) ||
        String(l.module || '').toLowerCase().includes(q) ||
        String(bName).toLowerCase().includes(q);
      return matchRole && matchAction && matchBranch && matchQ;
    });
  }, [auditLogs, auditRoleFilter, auditActionFilter, auditBranchFilter, auditQuery]);

  const [bankBin, setBankBin] = useState(() => {
    if (workspace?.bankBin) return workspace.bankBin;
    try {
      return localStorage.getItem(sk('fdl_pos_bank_bin')) || '970422';
    } catch {
      return '970422';
    }
  });
  const [bankAcc, setBankAcc] = useState(() => {
    if (workspace?.accountNo) return workspace.accountNo;
    try {
      return localStorage.getItem(sk('fdl_pos_bank_acc')) || '';
    } catch {
      return '';
    }
  });
  const [accountName, setAccountName] = useState(() => {
    if (workspace?.accountName) return workspace.accountName;
    try {
      return localStorage.getItem(sk('fdl_pos_bank_name')) || '';
    } catch {
      return '';
    }
  });
  const [paperSize, setPaperSize] = useState(() => {
    try {
      return localStorage.getItem(sk('fdl_pos_paper_size')) || 'K80';
    } catch {
      return 'K80';
    }
  });
  const [printPaperSizesByType, setPrintPaperSizesByType] = useState(() => {
    let fromLs = {};
    try {
      const raw = localStorage.getItem('fdl_pos_print_paper_sizes_by_type');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') fromLs = parsed;
      }
    } catch {}
    const fromWs =
      workspace?.printPaperSizesByType || workspace?.printConfig?.printPaperSizesByType || {};
    const docIds = Array.from(
      new Set([
        ...Object.keys(DEFAULT_PRINT_PAPER_SIZES_BY_TYPE),
        ...Object.keys(fromLs || {}),
        ...Object.keys(fromWs || {}),
      ])
    );
    const normalized = {};
    docIds.forEach((docId) => {
      const resolved = resolvePaperSizeForDocType(
        docId,
        workspace,
        fromWs?.[docId] || fromLs?.[docId] || ''
      );
      normalized[docId] =
        docId === 'label' && resolved !== '50x30' && resolved !== '40x30'
          ? DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.label
          : resolved;
    });
    return normalized;
  });
  useEffect(() => {
    const handleExternalSavePaperSize = (ev) => {
      const dType = ev?.detail?.docType;
      const pSize = ev?.detail?.paperSize;
      if (!dType || !pSize) return;
      const resolved = resolvePaperSizeForDocType(dType, workspace, pSize);
      const nextSize =
        dType === 'label' && resolved !== '50x30' && resolved !== '40x30'
          ? DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.label
          : resolved;
      setPrintPaperSizesByType((prev) => ({
        ...DEFAULT_PRINT_PAPER_SIZES_BY_TYPE,
        ...(prev || {}),
        [dType]: nextSize,
      }));
    };
    window.addEventListener('fdl:save-paper-size', handleExternalSavePaperSize);
    return () => window.removeEventListener('fdl:save-paper-size', handleExternalSavePaperSize);
  }, []);
  const [printOrientationsByType, setPrintOrientationsByType] = useState(() => {
    let fromLs = {};
    try {
      const raw = localStorage.getItem('fdl_pos_print_orientations_by_type');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') fromLs = parsed;
      }
    } catch {}
    return {
      sales_receipt: 'portrait',
      provisional: 'portrait',
      delivery: 'portrait',
      label: 'landscape',
      cash_in: 'landscape',
      cash_out: 'landscape',
      stock_in: 'landscape',
      return: 'portrait',
      warranty: 'portrait',
      ...fromLs,
      ...(workspace?.printOrientationsByType || workspace?.printConfig?.printOrientationsByType || {}),
    };
  });
  const [thermalBold, setThermalBold] = useState(() => {
    try {
      const v = localStorage.getItem(sk('fdl_pos_thermal_bw'));
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [openCashDrawerOnCash, setOpenCashDrawerOnCash] = useState(() => {
    if (workspace?.printConfig?.openCashDrawerOnCash !== undefined) {
      return Boolean(workspace.printConfig.openCashDrawerOnCash);
    }
    if (workspace?.openCashDrawerOnCash !== undefined) {
      return Boolean(workspace.openCashDrawerOnCash);
    }
    try {
      return localStorage.getItem('fdl_pos_open_cash_drawer') === '1';
    } catch {
      return false;
    }
  });
  const [quickPrintOnCheckout, setQuickPrintOnCheckout] = useState(() => {
    if (workspace?.printConfig?.quickPrintOnCheckout !== undefined) {
      return Boolean(workspace.printConfig.quickPrintOnCheckout);
    }
    if (workspace?.quickPrintOnCheckout !== undefined) {
      return Boolean(workspace.quickPrintOnCheckout);
    }
    try {
      return localStorage.getItem('fdl_pos_quick_print_on_checkout') === '1';
    } catch {
      return false;
    }
  });
  const [buffetMode, setBuffetMode] = useState(() => Boolean(workspace?.buffetMode));
  const [showColorCustom, setShowColorCustom] = useState(false);
  const [posShowImages, setPosShowImages] = useState(() => loadShopBrand(scope).posShowImages !== false);
  const [currency, setCurrency] = useState(() => workspace?.currency || 'VND');
  const [timezone, setTimezone] = useState(() => workspace?.timezone || 'Asia/Ho_Chi_Minh');
  const [enableBomDeduct, setEnableBomDeduct] = useState(() => workspace?.enableBomDeduct !== false);
  const [defaultMinStock, setDefaultMinStock] = useState(() => String(workspace?.defaultMinStock ?? 5));
  const [orderPrefix, setOrderPrefix] = useState(() => workspace?.orderPrefix || 'POS');
  const [lockOrderEditTime, setLockOrderEditTime] = useState(() => Boolean(workspace?.lockOrderEditTime));
  const [enableShiftClosing, setEnableShiftClosing] = useState(() => workspace?.enableShiftClosing !== false);
  const [requireOpenShiftBeforePos, setRequireOpenShiftBeforePos] = useState(() => {
    if (typeof workspace?.requireOpenShiftBeforePos === 'boolean') {
      return workspace.requireOpenShiftBeforePos;
    }
    try {
      const raw = localStorage.getItem(sk('fdl_require_open_shift_pos'));
      if (raw === '0' || raw === '1') return raw === '1';
    } catch {}
    return true;
  });
  const [shiftTemplates, setShiftTemplates] = useState(() => {
    if (Array.isArray(workspace?.shiftTemplates) && workspace.shiftTemplates.length > 0) {
      return normalizeShiftTemplates(workspace.shiftTemplates);
    }
    try {
      const raw = JSON.parse(localStorage.getItem(sk('fdl_shift_templates')) || 'null');
      if (Array.isArray(raw) && raw.length > 0) return normalizeShiftTemplates(raw);
    } catch {}
    return normalizeShiftTemplates(workspace?.shiftTemplates);
  });
  const [editingShiftTplId, setEditingShiftTplId] = useState('');
  const [editShiftTplName, setEditShiftTplName] = useState('');
  const [editShiftTplStart, setEditShiftTplStart] = useState('08:00');
  const [editShiftTplEnd, setEditShiftTplEnd] = useState('14:00');
  const [newShiftTplName, setNewShiftTplName] = useState('');
  const [newShiftTplStart, setNewShiftTplStart] = useState('08:00');
  const [newShiftTplEnd, setNewShiftTplEnd] = useState('14:00');
  const [confirmDeleteShiftTpl, setConfirmDeleteShiftTpl] = useState(null);
  const activeSettingsPreset = useMemo(
    () => resolveIndustryPreset(selectedIndustryId || industryId, customIndustryName),
    [selectedIndustryId, industryId, customIndustryName]
  );
  const [enabledModules, setEnabledModules] = useState(() => {
    const initInd = workspace?.industryId || workspace?.industry || industryId || 'retail_fnb';
    const initPreset = resolveIndustryPreset(initInd, workspace?.customIndustryName || '');
    return resolveWorkspaceEnabledModules(initPreset, workspace);
  });
  const [enableKitchenFlow, setEnableKitchenFlow] = useState(() => {
    const initInd = workspace?.industryId || workspace?.industry || industryId || 'retail_fnb';
    return resolveIndustryPosFeatures(resolveIndustryPreset(initInd), workspace).enableKitchenFlow;
  });
  const [kitchenAutoPrintOnCheckout, setKitchenAutoPrintOnCheckout] = useState(
    () => workspace?.kitchenAutoPrintOnCheckout !== false
  );
  const [posFeatureToggles, setPosFeatureToggles] = useState(() => {
    const initInd = workspace?.industryId || workspace?.industry || industryId || 'retail_fnb';
    return resolveIndustryPosFeatures(resolveIndustryPreset(initInd), workspace);
  });

  const handleToggleHybridModule = (moduleId) => {
    const exists = enabledModules.includes(moduleId);
    const nextRaw = exists
      ? enabledModules.filter((id) => id !== moduleId)
      : [...enabledModules, moduleId];
    const synced = syncModulesAndPosToggles(nextRaw, posFeatureToggles, activeSettingsPreset, {
      changedModuleId: moduleId,
    });
    setEnabledModules(synced.enabledModules);
    setPosFeatureToggles(synced.posFeatureToggles);
    setEnableKitchenFlow(Boolean(synced.posFeatureToggles.enableKitchenFlow));
  };

  const handleTogglePosSpecialFeature = (key) => {
    const nextTogglesInput = {
      ...posFeatureToggles,
      [key]: !Boolean(posFeatureToggles?.[key]),
    };
    const synced = syncModulesAndPosToggles(enabledModules, nextTogglesInput, activeSettingsPreset, {
      changedToggleKey: key,
    });
    setEnabledModules(synced.enabledModules);
    setPosFeatureToggles(synced.posFeatureToggles);
    if (key === 'enableKitchenFlow') {
      setEnableKitchenFlow(Boolean(synced.posFeatureToggles.enableKitchenFlow));
    }
  };
  const [tableAreas, setTableAreas] = useState(() => {
    const initInd = workspace?.industryId || workspace?.industry || industryId || 'retail_fnb';
    return normalizeTableAreasList(workspace?.tableAreas, isSpaBeautyIndustry(initInd));
  });
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaTablesText, setNewAreaTablesText] = useState('');
  const [editingAreaId, setEditingAreaId] = useState('');
  const [editAreaName, setEditAreaName] = useState('');
  const [editAreaTablesText, setEditAreaTablesText] = useState('');
  const [selectedQrSpot, setSelectedQrSpot] = useState('');
  const [confirmDeleteArea, setConfirmDeleteArea] = useState(null);
  const [shopSlug, setShopSlug] = useState(
    () =>
      workspace?.shopSlug ||
      workspace?.trialSetup?.shopSlug ||
      slugifyShopName(initialBrand.shopName || workspace?.shopName || '')
  );
  const [shopCode, setShopCode] = useState(() =>
    isValidShopCode(workspace?.shopCode) ? workspace.shopCode.trim() : ''
  );
  const [regeneratingCode, setRegeneratingCode] = useState(false);
  const [confirmRegenerateCode, setConfirmRegenerateCode] = useState(false);
  const [pendingIndustryChange, setPendingIndustryChange] = useState(null);
  const ensuredShopCodeRef = useRef('');
  const [slugCopied, setSlugCopied] = useState(false);
  const [shopCodeCopied, setShopCodeCopied] = useState(false);
  const [ownerCodeCopied, setOwnerCodeCopied] = useState(false);
  const ownerDisplayCode = useMemo(
    () => formatOwnerCode(workspace?.ownerUid || user?.uid || ''),
    [workspace?.ownerUid, user?.uid]
  );
  const [defaultCarrier, setDefaultCarrier] = useState(() => workspace?.defaultCarrier || 'self');
  const [notificationSettings, setNotificationSettings] = useState(() => ({
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(workspace?.notificationSettings || {}),
    emailRecipientRoles: {
      ...DEFAULT_NOTIFICATION_SETTINGS.emailRecipientRoles,
      ...(workspace?.notificationSettings?.emailRecipientRoles || {}),
    },
  }));
  const [enabledPayMethods, setEnabledPayMethods] = useState(() => {
    if (workspace?.enabledPayMethods && typeof workspace.enabledPayMethods === 'object') {
      return workspace.enabledPayMethods;
    }
    return { cash: true, vietqr: true, card: true, debt: true };
  });
  const [transferNoteTemplate, setTransferNoteTemplate] = useState(
    () => workspace?.transferNoteTemplate || '{MaDon}'
  );
  const [printCopies, setPrintCopies] = useState(() => {
    if (workspace?.printCopies) return Number(workspace.printCopies) || 1;
    try {
      return Number(localStorage.getItem(sk('fdl_pos_print_copies')) || 1) || 1;
    } catch {
      return 1;
    }
  });
  const [invoiceToggles, setInvoiceToggles] = useState(() => {
    const base = {
      showLogo: true,
      showQr: true,
      showAddress: true,
      showCashier: true,
      showNote: true,
      showFeedbackQr: false,
    };
    const fromWs =
      (workspace?.invoiceToggles && typeof workspace.invoiceToggles === 'object'
        ? workspace.invoiceToggles
        : null) ||
      (workspace?.printConfig?.invoiceToggles &&
      typeof workspace.printConfig.invoiceToggles === 'object'
        ? workspace.printConfig.invoiceToggles
        : null);
    let lsFeedbackQr = undefined;
    try {
      const raw = localStorage.getItem('fdl_pos_show_feedback_qr');
      if (raw === '1') lsFeedbackQr = true;
      else if (raw === '0') lsFeedbackQr = false;
    } catch {}
    return {
      ...base,
      ...(fromWs || {}),
      ...(fromWs?.showFeedbackQr === undefined && lsFeedbackQr !== undefined
        ? { showFeedbackQr: lsFeedbackQr }
        : {}),
    };
  });
  const [posTerminalId, setPosTerminalId] = useState(() => {
    try {
      const fromLs = localStorage.getItem('fdl_pos_terminal_id');
      if (fromLs && fromLs.trim()) return fromLs.trim().toUpperCase();
    } catch {}
    return String(workspace?.defaultTerminalId || 'POS01').trim().toUpperCase() || 'POS01';
  });
  const [receiptLayout, setReceiptLayout] = useState(() => {
    const fromWs = workspace?.printConfig?.receiptLayout || workspace?.receiptLayout;
    if (['tabular', 'compact', 'ticket'].includes(fromWs)) return fromWs;
    try {
      const fromLs = localStorage.getItem('fdl_pos_receipt_layout');
      if (['tabular', 'compact', 'ticket'].includes(fromLs)) return fromLs;
    } catch {}
    return 'tabular';
  });
  const [selectedPrintDocType, setSelectedPrintDocType] = useState('sales_receipt');
  const [testPrintPayload, setTestPrintPayload] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [saveErrorMsg, setSaveErrorMsg] = useState('');

  const provincesLevel2 = useMemo(() => getProvincesLevel2(), []);
  const availableWards = useMemo(() => getWardsByProvince(province), [province]);

  const handleProvinceChange = (nextProv) => {
    setProvince(nextProv);
    const nextWards = getWardsByProvince(nextProv);
    if (ward && !nextWards.includes(ward)) {
      setWard('');
    }
  };

  useEffect(() => {
    const remoteCode = isValidShopCode(workspace?.shopCode) ? workspace.shopCode.trim() : '';
    if (remoteCode) {
      setShopCode(remoteCode);
    } else if (!user?.uid) {
      setShopCode('');
    }
  }, [workspace?.shopCode, user?.uid]);

  useEffect(() => {
    if (!user?.uid || !resolvedWsId) return undefined;
    if (workspace?.ownerUid && workspace.ownerUid !== user.uid) return undefined;
    if (isValidShopCode(workspace?.shopCode)) return undefined;
    if (ensuredShopCodeRef.current === resolvedWsId) return undefined;
    ensuredShopCodeRef.current = resolvedWsId;
    let cancelled = false;
    ensureWorkspaceShopCode(user, resolvedWsId, {
      shopName: shopName.trim() || workspace?.shopName || 'Cửa hàng của tôi',
      tagline: shopTagline.trim(),
      logoUrl,
      industry: selectedIndustryId,
      businessTypes: selectedBusinessTypes,
    }).then((code) => {
      if (cancelled || !isValidShopCode(code)) return;
      setShopCode(code);
      onWorkspaceUpdate?.({ shopCode: code });
    });
    return () => {
      cancelled = true;
    };
  }, [user?.uid, resolvedWsId, workspace?.ownerUid, workspace?.shopCode]);

  const handleIndustryPickerChange = (nextInd, meta = {}) => {
    const rawNext = String(nextInd || '').trim();
    if (!rawNext) return;
    const nextCustom =
      meta?.isCustom || rawNext.toLowerCase() === 'custom'
        ? String(meta?.customIndustryName ?? draftCustomIndustryName ?? '').trim()
        : '';
    const resolved =
      rawNext.toLowerCase() === 'custom'
        ? resolveIndustryPreset('custom', nextCustom)
        : resolveIndustryPreset(rawNext, nextCustom);
    const targetId = rawNext.toLowerCase() === 'custom' ? 'custom' : resolved.id;
    if (targetId === selectedIndustryId && nextCustom === customIndustryName) return;
    setPendingIndustryChange({
      id: targetId,
      customName: nextCustom,
      name: nextCustom || meta?.name || resolved.name,
    });
  };

  const [logoError, setLogoError] = useState('');

  const handleLogoChange = async (e) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    setLogoError('');
    try {
      const dataUrl = await resizeImageToDataUrl(file, 180);
      setLogoUrl(dataUrl);
      saveShopBrand({ shopName: shopName.trim(), logoUrl: dataUrl, themeId }, scope);
      if (user?.uid && resolvedWsId && isValidShopCode(shopCode)) {
        syncShopCodeMetadata(user, resolvedWsId, shopCode, {
          shopName: shopName.trim() || 'Cửa hàng của tôi',
          tagline: shopTagline.trim(),
          logoUrl: dataUrl,
          industry: selectedIndustryId,
          businessTypes: selectedBusinessTypes,
        }).catch(() => {});
      }
      onToast?.('Đã cập nhật logo cửa hàng.', 'success');
    } catch (err) {
      const errMsg = translateAppError(err, 'Không thể tải ảnh logo lên.');
      setLogoError(errMsg);
      setSaveStatus('error');
      setSaveErrorMsg(errMsg);
      onToast?.(errMsg, 'error');
    }
  };

  const handleConfirmRegenerateShopCode = async () => {
    if (!user?.uid || !resolvedWsId || regeneratingCode) return;
    setRegeneratingCode(true);
    try {
      const newCode = await regenerateWorkspaceShopCode(user, resolvedWsId, shopCode, {
        shopName: shopName.trim() || 'Cửa hàng của tôi',
        tagline: shopTagline.trim(),
        logoUrl,
        industry: selectedIndustryId,
        businessTypes: selectedBusinessTypes,
      });
      if (isValidShopCode(newCode)) {
        setShopCode(newCode);
        setSlugCopied(false);
        onWorkspaceUpdate?.({ shopCode: newCode });
        onLogAudit?.(
          'SECURITY',
          'Link đăng nhập',
          `Tạo lại mã truy cập cửa hàng mới (${newCode}) và vô hiệu hóa link cũ`
        );
      }
    } finally {
      setRegeneratingCode(false);
    }
  };

  const handleSelectTheme = (nextThemeId, slot = editingColorSlot) => {
    const basePayload = {
      shopName: shopName.trim(),
      logoUrl,
      phone: shopPhone.trim(),
      province: province.trim(),
      ward: ward.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      receiptWifi: receiptWifi.trim(),
      themeId,
      secondaryThemeId,
      tertiaryThemeId,
    };
    if (slot === 3) {
      setTertiaryThemeId(nextThemeId);
      setTertiaryHexInput(getShopTheme(nextThemeId).primary);
      saveShopBrand({ ...basePayload, tertiaryThemeId: nextThemeId }, scope);
      return;
    }
    if (slot === 2) {
      setSecondaryThemeId(nextThemeId);
      setSecondaryHexInput(getShopTheme(nextThemeId).primary);
      saveShopBrand({ ...basePayload, secondaryThemeId: nextThemeId }, scope);
      return;
    }
    setThemeId(nextThemeId);
    setHexInput(getShopTheme(nextThemeId).primary);
    saveShopBrand({ ...basePayload, themeId: nextThemeId }, scope);
  };

  const handleSelectColorPair = (pair) => {
    const nextTert = pair.tertiary || 'teal';
    setThemeId(pair.primary);
    setSecondaryThemeId(pair.secondary);
    setTertiaryThemeId(nextTert);
    setHexInput(getShopTheme(pair.primary).primary);
    setSecondaryHexInput(getShopTheme(pair.secondary).primary);
    setTertiaryHexInput(getShopTheme(nextTert).primary);
    const pFam = getShopTheme(pair.primary).familyId;
    const sFam = getShopTheme(pair.secondary).familyId;
    const tFam = getShopTheme(nextTert).familyId;
    if (pFam && pFam !== 'custom') setActiveColorFamily(pFam);
    if (sFam && sFam !== 'custom') setActiveSecondaryFamily(sFam);
    if (tFam && tFam !== 'custom') setActiveTertiaryFamily(tFam);
    saveShopBrand(
      {
        shopName: shopName.trim(),
        logoUrl,
        phone: shopPhone.trim(),
        province: province.trim(),
        ward: ward.trim(),
        address: shopAddress.trim(),
        receiptFooter: receiptFooter.trim(),
        receiptWifi: receiptWifi.trim(),
        themeId: pair.primary,
        secondaryThemeId: pair.secondary,
        tertiaryThemeId: nextTert,
      },
      scope
    );
  };

  const handleHexChange = (val) => {
    const clean = val.startsWith('#') ? val : `#${val}`;
    const sliced = clean.slice(0, 7).toUpperCase();
    const basePayload = {
      shopName: shopName.trim(),
      logoUrl,
      phone: shopPhone.trim(),
      province: province.trim(),
      ward: ward.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      receiptWifi: receiptWifi.trim(),
      themeId,
      secondaryThemeId,
      tertiaryThemeId,
    };
    if (editingColorSlot === 3) {
      setTertiaryHexInput(sliced);
      if (/^#[0-9a-f]{6}$/i.test(clean)) {
        const nextId = `custom:${sliced}`;
        setTertiaryThemeId(nextId);
        saveShopBrand({ ...basePayload, tertiaryThemeId: nextId }, scope);
      }
      return;
    }
    if (editingColorSlot === 2) {
      setSecondaryHexInput(sliced);
      if (/^#[0-9a-f]{6}$/i.test(clean)) {
        const nextId = `custom:${sliced}`;
        setSecondaryThemeId(nextId);
        saveShopBrand({ ...basePayload, secondaryThemeId: nextId }, scope);
      }
      return;
    }
    setHexInput(sliced);
    if (/^#[0-9a-f]{6}$/i.test(clean)) {
      const nextId = `custom:${sliced}`;
      setThemeId(nextId);
      saveShopBrand(
        {
          shopName: shopName.trim(),
          logoUrl,
          phone: shopPhone.trim(),
          province: province.trim(),
          ward: ward.trim(),
          address: shopAddress.trim(),
          receiptFooter: receiptFooter.trim(),
          receiptWifi: receiptWifi.trim(),
          themeId: nextId,
          secondaryThemeId,
          tertiaryThemeId,
        },
        scope
      );
    }
  };

  const settingsMountedRef = useRef(false);

  const persistAllSettings = async () => {
    setShopPhoneError(validateShopPhone(shopPhone));
    const cleanShop = shopName.trim() || 'Cửa hàng của tôi';
    const cleanBin = bankBin.trim();
    const cleanAcc = bankAcc.trim();
    const cleanAccName = normalizeVietQrName(accountName, { trim: true });
    const nameChanged = cleanShop !== initialShopNameRef.current;
    const cleanSlug = slugifyShopName(!nameChanged && shopSlug ? shopSlug : cleanShop);
    if (nameChanged) {
      initialShopNameRef.current = cleanShop;
      setShopSlug(cleanSlug);
    }

    setSaveStatus('saving');
    setSaveErrorMsg('');

    saveShopBrand(
      {
        shopName: cleanShop,
        tagline: shopTagline.trim(),
        ownerName: ownerName.trim(),
        legalEntityType,
        legalName: legalName.trim(),
        taxCode: taxCode.trim(),
        fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
        businessType,
        customIndustryName: customIndustryName.trim(),
        province: province.trim(),
        ward: ward.trim(),
        notifyEmail: notifyEmail.trim(),
        logoUrl,
        phone: shopPhone.trim(),
        address: shopAddress.trim(),
        receiptFooter: receiptFooter.trim(),
        receiptWifi: receiptWifi.trim(),
        themeId,
        secondaryThemeId,
        tertiaryThemeId,
        posShowImages,
      },
      scope
    );
    try {
      localStorage.setItem(sk('fdl_pos_shop_name'), cleanShop);
      localStorage.setItem(sk('fdl_pos_bank_bin'), cleanBin);
      localStorage.setItem(sk('fdl_pos_bank_acc'), cleanAcc);
      localStorage.setItem(sk('fdl_pos_bank_name'), cleanAccName);
      localStorage.setItem(sk('fdl_pos_momo_phone'), momoPhone.trim());
      localStorage.setItem(sk('fdl_pos_opening_cash_bal'), String(Number(openingCashBalance) || 0));
      localStorage.setItem(sk('fdl_pos_paper_size'), paperSize);
      localStorage.setItem(sk('fdl_pos_print_copies'), String(printCopies));
      localStorage.setItem('fdl_pos_paper_size', paperSize);
      localStorage.setItem('fdl_pos_print_paper_sizes_by_type', JSON.stringify(printPaperSizesByType));
      localStorage.setItem('fdl_pos_thermal_bw', thermalBold ? '1' : '0');
      localStorage.setItem('fdl_pos_open_cash_drawer', openCashDrawerOnCash ? '1' : '0');
      localStorage.setItem('fdl_pos_quick_print_on_checkout', quickPrintOnCheckout ? '1' : '0');
      localStorage.setItem('fdl_pos_terminal_id', posTerminalId.trim() || 'POS01');
      localStorage.setItem('fdl_pos_show_feedback_qr', invoiceToggles?.showFeedbackQr ? '1' : '0');
      localStorage.setItem(sk('fdl_require_open_shift_pos'), requireOpenShiftBeforePos ? '1' : '0');
      localStorage.setItem(
        sk('fdl_shift_templates'),
        JSON.stringify(normalizeShiftTemplates(shiftTemplates))
      );
    } catch {}

    const safeBusinessTypes =
      Array.isArray(selectedBusinessTypes) && selectedBusinessTypes.length > 0
        ? selectedBusinessTypes
        : getDefaultBusinessTypesForIndustry(selectedIndustryId);

    const normalizedShifts = normalizeShiftTemplates(shiftTemplates);
    const workspacePatch = {
      shopName: cleanShop,
      name: cleanShop,
      tagline: shopTagline.trim(),
      ownerName: ownerName.trim(),
      legalEntityType,
      legalName: legalName.trim(),
      taxCode: taxCode.trim(),
      fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
      businessType,
      industry: selectedIndustryId,
      industryId: selectedIndustryId,
      customIndustryName: customIndustryName.trim(),
      businessTypes: safeBusinessTypes,
      tertiaryThemeId,
      province: province.trim(),
      addressMeta: {
        province: province.trim(),
        ward: ward.trim(),
        address: shopAddress.trim(),
      },
      notifyEmail: notifyEmail.trim(),
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      printConfig: {
        receiptFooter: receiptFooter.trim(),
        receiptWifi: receiptWifi.trim(),
        paperSize,
        printPaperSizesByType,
        printCopies: Math.max(1, Number(printCopies) || 1),
        thermalBold,
        openCashDrawerOnCash: Boolean(openCashDrawerOnCash),
        quickPrintOnCheckout: Boolean(quickPrintOnCheckout),
        invoiceToggles,
      },
      defaultTerminalId: posTerminalId.trim() || 'POS01',
      openCashDrawerOnCash: Boolean(openCashDrawerOnCash),
      quickPrintOnCheckout: Boolean(quickPrintOnCheckout),
      buffetMode: Boolean(buffetMode),
      printPaperSizesByType,
      bankBin: cleanBin,
      accountNo: cleanAcc,
      accountName: cleanAccName,
      momoPhone: momoPhone.trim(),
      openingCashBalance: Number(openingCashBalance) || 0,
      currency,
      timezone,
      enableBomDeduct,
      defaultMinStock: Math.max(0, Number(defaultMinStock) || 0),
      orderPrefix: orderPrefix.trim() || 'POS',
      lockOrderEditTime: Boolean(lockOrderEditTime),
      enableShiftClosing: Boolean(enableShiftClosing),
      requireOpenShiftBeforePos: Boolean(requireOpenShiftBeforePos),
      shiftTemplates: normalizedShifts,
      enableKitchenFlow: Boolean(enableKitchenFlow),
      kitchenAutoPrintOnCheckout: Boolean(kitchenAutoPrintOnCheckout),
      enabledModules,
      posFeatureToggles: {
        ...posFeatureToggles,
        enableKitchenFlow: Boolean(enableKitchenFlow),
      },
      tableAreas,
      shopSlug: cleanSlug,
      enabledPayMethods,
      transferNoteTemplate: transferNoteTemplate.trim() || '{MaDon}',
      printCopies: Math.max(1, Number(printCopies) || 1),
      invoiceToggles,
      defaultCarrier,
      notificationSettings,
    };

    if (typeof onWorkspaceUpdate === 'function') {
      onWorkspaceUpdate(workspacePatch);
    }

    if (user?.uid && wsId) {
      try {
        await setDoc(
          doc(db, 'webapp_workspaces', wsId),
          {
            ownerUid: user.uid,
            appId: 'pos',
            ...workspacePatch,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        if (resolvedWsId && isValidShopCode(shopCode)) {
          syncShopCodeMetadata(user, resolvedWsId, shopCode, {
            shopName: cleanShop,
            tagline: shopTagline.trim(),
            logoUrl,
            industry: selectedIndustryId,
            businessTypes: safeBusinessTypes,
          }).catch(() => {});
        }
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        setSaveErrorMsg(translateAppError(err, 'Chưa đồng bộ được cấu hình lên máy chủ.'));
        return;
      }
    } else {
      setSaveStatus('saved');
    }

    setTimeout(() => {
      setSaveStatus((cur) => (cur === 'saved' ? 'idle' : cur));
    }, 2000);
  };

  useEffect(() => {
    if (!settingsMountedRef.current) {
      settingsMountedRef.current = true;
      return;
    }
    const t = setTimeout(persistAllSettings, 450);
    return () => clearTimeout(t);
  }, [
    shopName,
    shopTagline,
    ownerName,
    legalEntityType,
    legalName,
    taxCode,
    fiscalYear,
    businessType,
    selectedIndustryId,
    customIndustryName,
    selectedBusinessTypes,
    province,
    ward,
    notifyEmail,
    shopPhone,
    shopAddress,
    receiptFooter,
    receiptWifi,
    logoUrl,
    themeId,
    secondaryThemeId,
    tertiaryThemeId,
    posShowImages,
    bankBin,
    bankAcc,
    accountName,
    momoPhone,
    openingCashBalance,
    paperSize,
    printPaperSizesByType,
    thermalBold,
    openCashDrawerOnCash,
    quickPrintOnCheckout,
    buffetMode,
    currency,
    timezone,
    enableBomDeduct,
    defaultMinStock,
    orderPrefix,
    lockOrderEditTime,
    enableShiftClosing,
    requireOpenShiftBeforePos,
    shiftTemplates,
    enableKitchenFlow,
    kitchenAutoPrintOnCheckout,
    enabledModules,
    posFeatureToggles,
    tableAreas,
    shopSlug,
    enabledPayMethods,
    transferNoteTemplate,
    printCopies,
    invoiceToggles,
    posTerminalId,
    defaultCarrier,
    notificationSettings,
  ]);

  const handleSave = (e) => {
    e.preventDefault();
    persistAllSettings();
  };

  const activeTheme = getShopTheme(themeId);
  const secondaryTheme = getShopTheme(secondaryThemeId);
  const tertiaryTheme = getShopTheme(tertiaryThemeId);
  const slotTheme =
    editingColorSlot === 3 ? tertiaryTheme : editingColorSlot === 2 ? secondaryTheme : activeTheme;
  const slotThemeId =
    editingColorSlot === 3 ? tertiaryThemeId : editingColorSlot === 2 ? secondaryThemeId : themeId;
  const slotFamily =
    editingColorSlot === 3
      ? activeTertiaryFamily
      : editingColorSlot === 2
      ? activeSecondaryFamily
      : activeColorFamily;
  const currentFamilyObj = COLOR_FAMILIES.find((f) => f.id === slotFamily) || COLOR_FAMILIES[0];

  const [upgradeTarget, setUpgradeTarget] = useState(() => ({
    planId: initialUpgradePlan || '',
    seq: initialUpgradePlan ? 1 : 0,
    autoCheckout: false,
    renewMode: String(initialUpgradePlan || '').startsWith('renew_'),
  }));
  const [settingsTab, setSettingsTab] = useState(() =>
    initialUpgradePlan
      ? 'subscription'
      : normalizeSettingsSection(initialSubTab || initialSection || initialTab)
  );
  const [isSubscriptionCheckoutActive, setIsSubscriptionCheckoutActive] = useState(() =>
    Boolean(initialUpgradePlan)
  );
  useEffect(() => {
    if (settingsTab !== 'subscription') {
      setIsSubscriptionCheckoutActive(false);
    }
  }, [settingsTab]);
  const scrollBodyRef = useRef(null);
  const lastNavSigRef = useRef(`${initialTab}|${initialSection}|${initialSubTab}|${navSeq}`);
  const skipNextClearRef = useRef(false);

  useEffect(() => {
    const navSig = `${initialTab}|${initialSection}|${initialSubTab}|${navSeq}`;
    if (initialUpgradePlan) {
      skipNextClearRef.current = true;
      lastNavSigRef.current = navSig;
      setSettingsTab('subscription');
      setUpgradeTarget((prev) => ({
        planId: initialUpgradePlan,
        seq: prev.seq + 1,
        autoCheckout: false,
        renewMode: String(initialUpgradePlan || '').startsWith('renew_'),
      }));
      onClearUpgradePlan?.();
      return;
    }
    if (skipNextClearRef.current) {
      skipNextClearRef.current = false;
      if (lastNavSigRef.current === navSig) {
        return;
      }
    }
    lastNavSigRef.current = navSig;
    const raw = initialSubTab || initialSection || initialTab;
    if (raw) {
      const nextTab = normalizeSettingsSection(raw);
      setSettingsTab(nextTab);
    }
  }, [initialTab, initialSection, initialSubTab, navSeq, initialUpgradePlan]);

  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [confirmSeedDemo, setConfirmSeedDemo] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [clearedDemoMsg, setClearedDemoMsg] = useState('');

  // Viettel Post Integration state (Spoke 'shipping')
  const [vtpAuthMode, setVtpAuthMode] = useState('login'); // 'login' | 'token'
  const [vtpUsername, setVtpUsername] = useState('');
  const [vtpPassword, setVtpPassword] = useState('');
  const [vtpShowPassword, setVtpShowPassword] = useState(false);
  const [vtpTokenSource, setVtpTokenSource] = useState('');
  const [vtpLoading, setVtpLoading] = useState(false);
  const [vtpSaving, setVtpSaving] = useState(false);
  const [vtpRefreshingStores, setVtpRefreshingStores] = useState(false);
  const [vtpDisconnecting, setVtpDisconnecting] = useState(false);
  const [vtpTokenInput, setVtpTokenInput] = useState('');
  const [vtpShowToken, setVtpShowToken] = useState(false);
  const [vtpConnected, setVtpConnected] = useState(() => Boolean(workspace?.vtpConnected));
  const [vtpTokenMasked, setVtpTokenMasked] = useState('');
  const [vtpPickupStores, setVtpPickupStores] = useState([]);
  const [vtpDefaultStoreId, setVtpDefaultStoreId] = useState('');
  const [vtpDefaultStoreName, setVtpDefaultStoreName] = useState(() => workspace?.vtpPickupStoreName || '');
  const [vtpDefaultService, setVtpDefaultService] = useState(() => workspace?.vtpDefaultService || 'LCOD');
  const [vtpAutoSyncCod, setVtpAutoSyncCod] = useState(true);
  const [vtpWebhookUrl, setVtpWebhookUrl] = useState('');
  const [vtpWebhookCopied, setVtpWebhookCopied] = useState(false);
  const [vtpFeedback, setVtpFeedback] = useState({ tone: '', text: '' });
  const [confirmDisconnectVtp, setConfirmDisconnectVtp] = useState(false);

  // Giao Hàng Nhanh (GHN) Integration state (Spoke 'shipping')
  const [ghnLoading, setGhnLoading] = useState(false);
  const [ghnSaving, setGhnSaving] = useState(false);
  const [ghnRefreshingStores, setGhnRefreshingStores] = useState(false);
  const [ghnDisconnecting, setGhnDisconnecting] = useState(false);
  const [ghnTokenInput, setGhnTokenInput] = useState('');
  const [ghnShowToken, setGhnShowToken] = useState(false);
  const [ghnConnected, setGhnConnected] = useState(() => Boolean(workspace?.ghnConnected));
  const [ghnTokenMasked, setGhnTokenMasked] = useState('');
  const [ghnShops, setGhnShops] = useState([]);
  const [ghnShopId, setGhnShopId] = useState(() =>
    workspace?.ghnShopId ? String(workspace.ghnShopId) : ''
  );
  const [ghnShopName, setGhnShopName] = useState(() => workspace?.ghnShopName || '');
  const [ghnServiceTypeId, setGhnServiceTypeId] = useState(() =>
    String(workspace?.ghnServiceTypeId || 2)
  );
  const [ghnRequiredNote, setGhnRequiredNote] = useState('CHOXEMHANGKHONGTHU');
  const [ghnAutoSyncCod, setGhnAutoSyncCod] = useState(true);
  const [ghnWebhookUrl, setGhnWebhookUrl] = useState('');
  const [ghnWebhookCopied, setGhnWebhookCopied] = useState(false);
  const [ghnFeedback, setGhnFeedback] = useState({ tone: '', text: '' });
  const [confirmDisconnectGhn, setConfirmDisconnectGhn] = useState(false);

  // Giao Hàng Tiết Kiệm (GHTK) Integration state (Spoke 'shipping')
  const [ghtkLoading, setGhtkLoading] = useState(false);
  const [ghtkSaving, setGhtkSaving] = useState(false);
  const [ghtkRefreshingStores, setGhtkRefreshingStores] = useState(false);
  const [ghtkDisconnecting, setGhtkDisconnecting] = useState(false);
  const [ghtkTokenInput, setGhtkTokenInput] = useState('');
  const [ghtkShowToken, setGhtkShowToken] = useState(false);
  const [ghtkConnected, setGhtkConnected] = useState(() => Boolean(workspace?.ghtkConnected));
  const [ghtkTokenMasked, setGhtkTokenMasked] = useState('');
  const [ghtkPickupAddresses, setGhtkPickupAddresses] = useState([]);
  const [ghtkDefaultPickId, setGhtkDefaultPickId] = useState('');
  const [ghtkDefaultPickName, setGhtkDefaultPickName] = useState(() => workspace?.ghtkPickupName || '');
  const [ghtkDefaultTransport, setGhtkDefaultTransport] = useState('road');
  const [ghtkAutoSyncCod, setGhtkAutoSyncCod] = useState(true);
  const [ghtkWebhookUrl, setGhtkWebhookUrl] = useState('');
  const [ghtkWebhookCopied, setGhtkWebhookCopied] = useState(false);
  const [ghtkFeedback, setGhtkFeedback] = useState({ tone: '', text: '' });
  const [confirmDisconnectGhtk, setConfirmDisconnectGhtk] = useState(false);

  // Sàn Food App (GrabFood & ShopeeFood) Integration state (Spoke 'shipping')
  const [foodAppLoading, setFoodAppLoading] = useState(false);
  const [foodAppSaving, setFoodAppSaving] = useState(false);
  const [foodAppDisconnecting, setFoodAppDisconnecting] = useState(false);
  const [foodAppConnected, setFoodAppConnected] = useState(() =>
    Boolean(workspace?.foodAppSettings?.connected)
  );
  const [foodAppGrabEnabled, setFoodAppGrabEnabled] = useState(() =>
    Boolean(workspace?.foodAppSettings?.grabConnected)
  );
  const [foodAppGrabMerchantId, setFoodAppGrabMerchantId] = useState('');
  const [foodAppGrabClientId, setFoodAppGrabClientId] = useState('');
  const [foodAppGrabClientSecret, setFoodAppGrabClientSecret] = useState('');
  const [foodAppGrabSecretMasked, setFoodAppGrabSecretMasked] = useState('');
  const [foodAppHasGrabSecret, setFoodAppHasGrabSecret] = useState(false);
  const [foodAppShowGrabSecret, setFoodAppShowGrabSecret] = useState(false);
  const [foodAppShopeeEnabled, setFoodAppShopeeEnabled] = useState(() =>
    Boolean(workspace?.foodAppSettings?.shopeeConnected)
  );
  const [foodAppShopeeAppId, setFoodAppShopeeAppId] = useState('');
  const [foodAppShopeeShopId, setFoodAppShopeeShopId] = useState('');
  const [foodAppShopeePartnerKey, setFoodAppShopeePartnerKey] = useState('');
  const [foodAppShopeeKeyMasked, setFoodAppShopeeKeyMasked] = useState('');
  const [foodAppHasShopeeKey, setFoodAppHasShopeeKey] = useState(false);
  const [foodAppShowShopeeKey, setFoodAppShowShopeeKey] = useState(false);
  const [foodAppAutoPrintLabels, setFoodAppAutoPrintLabels] = useState(() =>
    Boolean(workspace?.foodAppSettings?.autoPrintLabels)
  );
  const [foodAppAutoPrintReceipt, setFoodAppAutoPrintReceipt] = useState(() =>
    Boolean(workspace?.foodAppSettings?.autoPrintReceipt)
  );
  const [foodAppWebhookUrl, setFoodAppWebhookUrl] = useState('');
  const [foodAppWebhookCopied, setFoodAppWebhookCopied] = useState(false);
  const [foodAppFeedback, setFoodAppFeedback] = useState({ tone: '', text: '' });
  const [confirmDisconnectFoodApp, setConfirmDisconnectFoodApp] = useState(false);

  // Tự động xác nhận chuyển khoản VietQR (SePay / Casso) state (Spoke 'payment')
  const [pgLoading, setPgLoading] = useState(false);
  const [pgSaving, setPgSaving] = useState(false);
  const [pgDisconnecting, setPgDisconnecting] = useState(false);
  const [pgProvider, setPgProvider] = useState(() => {
    const p = String(workspace?.paymentGateway?.provider || '').trim().toLowerCase();
    return p === 'casso' ? 'casso' : 'sepay';
  });
  const [pgConnected, setPgConnected] = useState(() =>
    Boolean(workspace?.paymentGateway?.connected)
  );
  const [pgEnabled, setPgEnabled] = useState(() =>
    Boolean(workspace?.paymentGateway?.connected)
  );
  const [pgAutoPrintOnPaid, setPgAutoPrintOnPaid] = useState(() =>
    workspace?.paymentGateway?.autoPrintOnPaid !== false
  );
  const [pgApiKeyInput, setPgApiKeyInput] = useState('');
  const [pgApiKeyMasked, setPgApiKeyMasked] = useState('');
  const [pgHasApiKey, setPgHasApiKey] = useState(false);
  const [pgShowApiKey, setPgShowApiKey] = useState(false);
  const [pgWebhookUrl, setPgWebhookUrl] = useState(() =>
    String(workspace?.paymentGateway?.webhookUrl || '')
  );
  const [pgWebhookCopied, setPgWebhookCopied] = useState(false);
  const [pgFeedback, setPgFeedback] = useState({ tone: '', text: '' });
  const [confirmDisconnectPg, setConfirmDisconnectPg] = useState(false);

  useEffect(() => {
    if (settingsTab !== 'shipping' || isDemoMode || !user?.uid || !resolvedWsId) return undefined;
    let cancelled = false;
    setGhnLoading(true);
    setGhnFeedback({ tone: '', text: '' });
    getGhnConfig(user, resolvedWsId)
      .then((res) => {
        if (cancelled) return;
        setGhnConnected(Boolean(res?.connected));
        setGhnTokenMasked(res?.tokenMasked || '');
        setGhnShops(Array.isArray(res?.shops) ? res.shops : []);
        setGhnShopId(res?.shopId ? String(res.shopId) : '');
        setGhnShopName(res?.shopName || '');
        setGhnServiceTypeId(String(res?.defaultServiceTypeId || 2));
        setGhnRequiredNote(res?.defaultRequiredNote || 'CHOXEMHANGKHONGTHU');
        setGhnAutoSyncCod(res?.autoSyncCod !== false);
        setGhnWebhookUrl(res?.webhookUrl || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setGhnFeedback({
          tone: 'err',
          text: translateAppError(err, 'Không tải được trạng thái kết nối GHN.'),
        });
      })
      .finally(() => {
        if (!cancelled) setGhnLoading(false);
      });

    setGhtkLoading(true);
    setGhtkFeedback({ tone: '', text: '' });
    getGhtkConfig(user, resolvedWsId)
      .then((res) => {
        if (cancelled) return;
        setGhtkConnected(Boolean(res?.connected));
        setGhtkTokenMasked(res?.tokenMasked || '');
        setGhtkPickupAddresses(Array.isArray(res?.pickupAddresses) ? res.pickupAddresses : []);
        setGhtkDefaultPickId(res?.defaultPickAddressId ? String(res.defaultPickAddressId) : '');
        setGhtkDefaultPickName(res?.defaultPickName || '');
        setGhtkDefaultTransport(res?.defaultTransport || 'road');
        setGhtkAutoSyncCod(res?.autoSyncCod !== false);
        setGhtkWebhookUrl(res?.webhookUrl || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setGhtkFeedback({
          tone: 'err',
          text: translateAppError(err, 'Không tải được trạng thái kết nối GHTK.'),
        });
      })
      .finally(() => {
        if (!cancelled) setGhtkLoading(false);
      });

    if (effectiveRoleMode === 'owner') {
      setFoodAppLoading(true);
      setFoodAppFeedback({ tone: '', text: '' });
      getFoodAppConfig(user, resolvedWsId)
        .then((res) => {
          if (cancelled) return;
          setFoodAppConnected(Boolean(res?.connected));
          setFoodAppGrabEnabled(Boolean(res?.grabEnabled));
          setFoodAppGrabMerchantId(res?.grabMerchantId || '');
          setFoodAppGrabClientId(res?.grabClientId || '');
          setFoodAppGrabSecretMasked(res?.grabClientSecretMasked || '');
          setFoodAppHasGrabSecret(Boolean(res?.hasGrabClientSecret));
          setFoodAppShopeeEnabled(Boolean(res?.shopeeEnabled));
          setFoodAppShopeeAppId(res?.shopeeAppId || '');
          setFoodAppShopeeShopId(res?.shopeeShopId || '');
          setFoodAppShopeeKeyMasked(res?.shopeePartnerKeyMasked || '');
          setFoodAppHasShopeeKey(Boolean(res?.hasShopeePartnerKey));
          setFoodAppAutoPrintLabels(Boolean(res?.autoPrintLabels));
          setFoodAppAutoPrintReceipt(Boolean(res?.autoPrintReceipt));
          setFoodAppWebhookUrl(res?.webhookUrl || '');
        })
        .catch((err) => {
          if (cancelled) return;
          setFoodAppFeedback({
            tone: 'err',
            text: translateAppError(err, 'Không tải được cấu hình Sàn Food App.'),
          });
        })
        .finally(() => {
          if (!cancelled) setFoodAppLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [settingsTab, isDemoMode, user?.uid, resolvedWsId, effectiveRoleMode]);

  useEffect(() => {
    if (settingsTab !== 'payment' || isDemoMode || !user?.uid || !resolvedWsId) return undefined;
    if (effectiveRoleMode !== 'owner') return undefined;
    let cancelled = false;
    setPgLoading(true);
    setPgFeedback({ tone: '', text: '' });
    getPaymentGatewayConfig(user, resolvedWsId)
      .then((res) => {
        if (cancelled) return;
        const p = String(res?.provider || 'sepay').trim().toLowerCase();
        setPgProvider(p === 'casso' ? 'casso' : 'sepay');
        setPgConnected(Boolean(res?.connected));
        setPgEnabled(Boolean(res?.enabled));
        setPgAutoPrintOnPaid(res?.autoPrintOnPaid !== false);
        setPgApiKeyMasked(res?.apiKeyMasked || '');
        setPgHasApiKey(Boolean(res?.hasApiKey));
        setPgWebhookUrl(res?.webhookUrl || '');
      })
      .catch((err) => {
        if (cancelled) return;
        setPgFeedback({
          tone: 'err',
          text: translateAppError(err, 'Không tải được cấu hình Webhook VietQR.'),
        });
      })
      .finally(() => {
        if (!cancelled) setPgLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settingsTab, isDemoMode, user?.uid, resolvedWsId, effectiveRoleMode]);

  const handleSaveVtpConfig = async (e) => {
    e?.preventDefault?.();
    if (vtpSaving || effectiveRoleMode !== 'owner') return;
    if (!user?.uid || !resolvedWsId || isDemoMode) {
      setVtpFeedback({ tone: 'err', text: 'Vui lòng đăng nhập tài khoản Chủ cửa hàng để lưu cấu hình Viettel Post.' });
      return;
    }

    const cleanUser = vtpUsername.trim();
    const cleanPass = vtpPassword;
    const cleanToken = vtpTokenInput.trim();
    const usingCreds = vtpAuthMode === 'login' && (Boolean(cleanUser) || Boolean(cleanPass));

    if (vtpAuthMode === 'login') {
      if (usingCreds) {
        if (!cleanUser || !cleanPass) {
          setVtpFeedback({
            tone: 'err',
            text: 'Vui lòng nhập đầy đủ Số điện thoại/Email và Mật khẩu Viettel Post.',
          });
          return;
        }
      } else if (!vtpConnected) {
        setVtpFeedback({
          tone: 'err',
          text: 'Vui lòng nhập Số điện thoại/Email và Mật khẩu Viettel Post để kết nối.',
        });
        return;
      }
    } else if (!vtpConnected && !cleanToken) {
      setVtpFeedback({ tone: 'err', text: 'Vui lòng nhập API Token Viettel Post để kiểm tra và kết nối.' });
      return;
    }

    setVtpSaving(true);
    setVtpFeedback({ tone: '', text: '' });
    try {
      const payload =
        vtpAuthMode === 'login' && usingCreds
          ? {
              username: cleanUser,
              password: cleanPass,
              defaultPickupStoreId: vtpDefaultStoreId,
              defaultServiceCode: vtpDefaultService,
              autoSyncCod: vtpAutoSyncCod,
            }
          : {
              ...(vtpAuthMode === 'token' && cleanToken ? { token: cleanToken } : {}),
              defaultPickupStoreId: vtpDefaultStoreId,
              defaultServiceCode: vtpDefaultService,
              autoSyncCod: vtpAutoSyncCod,
            };

      const res = await saveVtpConfig(user, resolvedWsId, payload);
      setVtpConnected(Boolean(res?.connected));
      setVtpTokenMasked(res?.tokenMasked || vtpTokenMasked);
      setVtpTokenSource(res?.tokenSource || (usingCreds ? 'ownerconnect' : vtpTokenSource));
      setVtpPickupStores(Array.isArray(res?.pickupStores) ? res.pickupStores : []);
      setVtpDefaultStoreId(res?.defaultPickupStoreId || '');
      setVtpDefaultStoreName(res?.defaultPickupStoreName || '');
      setVtpDefaultService(res?.defaultServiceCode || vtpDefaultService);
      setVtpAutoSyncCod(res?.autoSyncCod !== false);
      setVtpWebhookUrl(res?.webhookUrl || '');
      if (usingCreds) {
        setVtpUsername('');
        setVtpPassword('');
        setVtpShowPassword(false);
      } else {
        setVtpTokenInput('');
        setVtpShowToken(false);
      }
      onWorkspaceUpdate?.({
        vtpConnected: Boolean(res?.connected),
        vtpDefaultService: res?.defaultServiceCode || vtpDefaultService,
        vtpPickupStoreName: res?.defaultPickupStoreName || '',
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Cập nhật cấu hình Viettel Post');
      setVtpFeedback({
        tone: 'ok',
        text: usingCreds
          ? 'Đã đăng nhập & cấp Token đối tác 1 năm Viettel Post thành công.'
          : cleanToken && vtpAuthMode === 'token'
          ? 'Đã xác thực Token và lưu cấu hình Viettel Post thành công.'
          : 'Đã lưu cấu hình vận chuyển Viettel Post.',
      });
    } catch (err) {
      const rawErr = String(err?.rawMessage || err?.message || '');
      const friendlyErr = /another machine/i.test(rawErr)
        ? 'Viettel Post báo tài khoản này đang đăng nhập ở máy hoặc trình duyệt khác nên Token vừa bị thu hồi. Hãy dùng tab Đăng nhập lấy Token 1 năm hoặc lấy lại Token mới trên viettelpost.vn.'
        : translateAppError(err, 'Thông tin đăng nhập hoặc Token Viettel Post không hợp lệ.');
      setVtpFeedback({
        tone: 'err',
        text: friendlyErr,
      });
    } finally {
      setVtpSaving(false);
    }
  };

  const handleRefreshVtpStores = async () => {
    if (vtpRefreshingStores || !user?.uid || !resolvedWsId || isDemoMode) return;
    setVtpRefreshingStores(true);
    setVtpFeedback({ tone: '', text: '' });
    try {
      const res = await refreshVtpStores(user, resolvedWsId);
      const stores = Array.isArray(res?.pickupStores) ? res.pickupStores : [];
      setVtpPickupStores(stores);
      if (!vtpDefaultStoreId && stores[0]?.groupaddressId) {
        setVtpDefaultStoreId(stores[0].groupaddressId);
        setVtpDefaultStoreName(stores[0].name || '');
      }
      setVtpFeedback({
        tone: 'ok',
        text: `Đã cập nhật ${stores.length} kho lấy hàng từ Viettel Post.`,
      });
    } catch (err) {
      setVtpFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể tải danh sách kho lấy hàng Viettel Post.'),
      });
    } finally {
      setVtpRefreshingStores(false);
    }
  };

  const handleExecuteDisconnectVtp = async () => {
    if (vtpDisconnecting || !user?.uid || !resolvedWsId || effectiveRoleMode !== 'owner') return;
    setVtpDisconnecting(true);
    setVtpFeedback({ tone: '', text: '' });
    try {
      await deleteVtpConfig(user, resolvedWsId);
      setVtpConnected(false);
      setVtpTokenMasked('');
      setVtpTokenSource('');
      setVtpTokenInput('');
      setVtpShowToken(false);
      setVtpUsername('');
      setVtpPassword('');
      setVtpShowPassword(false);
      setVtpPickupStores([]);
      setVtpDefaultStoreId('');
      setVtpDefaultStoreName('');
      setVtpWebhookUrl('');
      onWorkspaceUpdate?.({
        vtpConnected: false,
        vtpDefaultService: '',
        vtpPickupStoreName: '',
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Ngắt kết nối tài khoản Viettel Post');
      setVtpFeedback({ tone: 'ok', text: 'Đã ngắt kết nối tài khoản Viettel Post.' });
    } catch (err) {
      setVtpFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể ngắt kết nối Viettel Post.'),
      });
    } finally {
      setVtpDisconnecting(false);
      setConfirmDisconnectVtp(false);
    }
  };

  const handleSaveGhnConfig = async (e) => {
    e?.preventDefault?.();
    if (ghnSaving || effectiveRoleMode !== 'owner') return;
    if (!user?.uid || !resolvedWsId || isDemoMode) {
      setGhnFeedback({ tone: 'err', text: 'Vui lòng đăng nhập tài khoản Chủ cửa hàng để lưu cấu hình GHN.' });
      return;
    }
    const cleanToken = ghnTokenInput.trim();
    if (!ghnConnected && !cleanToken) {
      setGhnFeedback({ tone: 'err', text: 'Vui lòng nhập API Token GHN để kiểm tra và kết nối.' });
      return;
    }
    setGhnSaving(true);
    setGhnFeedback({ tone: '', text: '' });
    try {
      const res = await saveGhnConfig(user, resolvedWsId, {
        ...(cleanToken ? { token: cleanToken } : {}),
        shopId: ghnShopId ? Number(ghnShopId) || ghnShopId : '',
        defaultServiceTypeId: Number(ghnServiceTypeId) || 2,
        defaultRequiredNote: ghnRequiredNote || 'CHOXEMHANGKHONGTHU',
        autoSyncCod: ghnAutoSyncCod,
      });
      setGhnConnected(Boolean(res?.connected));
      setGhnTokenMasked(res?.tokenMasked || ghnTokenMasked);
      setGhnShops(Array.isArray(res?.shops) ? res.shops : []);
      setGhnShopId(res?.shopId ? String(res.shopId) : '');
      setGhnShopName(res?.shopName || '');
      setGhnServiceTypeId(String(res?.defaultServiceTypeId || ghnServiceTypeId || 2));
      setGhnRequiredNote(res?.defaultRequiredNote || ghnRequiredNote);
      setGhnAutoSyncCod(res?.autoSyncCod !== false);
      setGhnWebhookUrl(res?.webhookUrl || '');
      setGhnTokenInput('');
      setGhnShowToken(false);
      onWorkspaceUpdate?.({
        ghnConnected: Boolean(res?.connected),
        ghnShopId: res?.shopId || '',
        ghnShopName: res?.shopName || '',
        ghnServiceTypeId: Number(res?.defaultServiceTypeId || ghnServiceTypeId || 2),
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Cập nhật cấu hình Giao Hàng Nhanh (GHN)');
      setGhnFeedback({
        tone: 'ok',
        text: cleanToken
          ? 'Đã xác thực Token và lưu cấu hình GHN thành công.'
          : 'Đã lưu cấu hình vận chuyển GHN.',
      });
    } catch (err) {
      setGhnFeedback({
        tone: 'err',
        text: translateAppError(err, 'Token GHN không hợp lệ hoặc không thể kết nối.'),
      });
    } finally {
      setGhnSaving(false);
    }
  };

  const handleRefreshGhnStores = async () => {
    if (ghnRefreshingStores || !user?.uid || !resolvedWsId || isDemoMode) return;
    setGhnRefreshingStores(true);
    setGhnFeedback({ tone: '', text: '' });
    try {
      const res = await refreshGhnStores(user, resolvedWsId);
      const shops = Array.isArray(res?.shops) ? res.shops : [];
      setGhnShops(shops);
      if (!ghnShopId && shops[0]?.shopId) {
        setGhnShopId(String(shops[0].shopId));
        setGhnShopName(shops[0].name || '');
      }
      setGhnFeedback({
        tone: 'ok',
        text: `Đã cập nhật ${shops.length} ShopID từ Giao Hàng Nhanh.`,
      });
    } catch (err) {
      setGhnFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể tải danh sách ShopID từ GHN.'),
      });
    } finally {
      setGhnRefreshingStores(false);
    }
  };

  const handleExecuteDisconnectGhn = async () => {
    if (ghnDisconnecting || !user?.uid || !resolvedWsId || effectiveRoleMode !== 'owner') return;
    setGhnDisconnecting(true);
    setGhnFeedback({ tone: '', text: '' });
    try {
      await deleteGhnConfig(user, resolvedWsId);
      setGhnConnected(false);
      setGhnTokenMasked('');
      setGhnTokenInput('');
      setGhnShowToken(false);
      setGhnShops([]);
      setGhnShopId('');
      setGhnShopName('');
      setGhnWebhookUrl('');
      onWorkspaceUpdate?.({
        ghnConnected: false,
        ghnShopId: '',
        ghnShopName: '',
        ghnServiceTypeId: 2,
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Ngắt kết nối tài khoản Giao Hàng Nhanh (GHN)');
      setGhnFeedback({ tone: 'ok', text: 'Đã ngắt kết nối tài khoản GHN.' });
    } catch (err) {
      setGhnFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể ngắt kết nối GHN.'),
      });
    } finally {
      setGhnDisconnecting(false);
      setConfirmDisconnectGhn(false);
    }
  };

  const handleSaveGhtkConfig = async (e) => {
    e?.preventDefault?.();
    if (ghtkSaving || effectiveRoleMode !== 'owner') return;
    if (!user?.uid || !resolvedWsId || isDemoMode) {
      setGhtkFeedback({ tone: 'err', text: 'Vui lòng đăng nhập tài khoản Chủ cửa hàng để lưu cấu hình GHTK.' });
      return;
    }
    const cleanToken = ghtkTokenInput.trim();
    if (!ghtkConnected && !cleanToken) {
      setGhtkFeedback({ tone: 'err', text: 'Vui lòng nhập API Token GHTK để kiểm tra và kết nối.' });
      return;
    }
    setGhtkSaving(true);
    setGhtkFeedback({ tone: '', text: '' });
    try {
      const res = await saveGhtkConfig(user, resolvedWsId, {
        ...(cleanToken ? { token: cleanToken } : {}),
        defaultPickAddressId: ghtkDefaultPickId,
        defaultTransport: ghtkDefaultTransport || 'road',
        autoSyncCod: ghtkAutoSyncCod,
      });
      setGhtkConnected(Boolean(res?.connected));
      setGhtkTokenMasked(res?.tokenMasked || ghtkTokenMasked);
      setGhtkPickupAddresses(Array.isArray(res?.pickupAddresses) ? res.pickupAddresses : []);
      setGhtkDefaultPickId(res?.defaultPickAddressId ? String(res.defaultPickAddressId) : '');
      setGhtkDefaultPickName(res?.defaultPickName || '');
      setGhtkDefaultTransport(res?.defaultTransport || ghtkDefaultTransport || 'road');
      setGhtkAutoSyncCod(res?.autoSyncCod !== false);
      setGhtkWebhookUrl(res?.webhookUrl || '');
      setGhtkTokenInput('');
      setGhtkShowToken(false);
      onWorkspaceUpdate?.({
        ghtkConnected: Boolean(res?.connected),
        ghtkPickupName: res?.defaultPickName || '',
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Cập nhật cấu hình Giao Hàng Tiết Kiệm (GHTK)');
      setGhtkFeedback({
        tone: 'ok',
        text: cleanToken
          ? 'Đã xác thực Token và lưu cấu hình GHTK thành công.'
          : 'Đã lưu cấu hình vận chuyển GHTK.',
      });
    } catch (err) {
      setGhtkFeedback({
        tone: 'err',
        text: translateAppError(err, 'Token GHTK không hợp lệ hoặc không thể kết nối.'),
      });
    } finally {
      setGhtkSaving(false);
    }
  };

  const handleRefreshGhtkStores = async () => {
    if (ghtkRefreshingStores || !user?.uid || !resolvedWsId || isDemoMode) return;
    setGhtkRefreshingStores(true);
    setGhtkFeedback({ tone: '', text: '' });
    try {
      const res = await refreshGhtkStores(user, resolvedWsId);
      const list = Array.isArray(res?.pickupAddresses) ? res.pickupAddresses : [];
      setGhtkPickupAddresses(list);
      if (!ghtkDefaultPickId && list[0]?.pickAddressId) {
        setGhtkDefaultPickId(String(list[0].pickAddressId));
        setGhtkDefaultPickName(list[0].pickName || '');
      }
      setGhtkFeedback({
        tone: 'ok',
        text: `Đã cập nhật ${list.length} kho lấy hàng từ GHTK.`,
      });
    } catch (err) {
      setGhtkFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể tải danh sách kho lấy hàng GHTK.'),
      });
    } finally {
      setGhtkRefreshingStores(false);
    }
  };

  const handleExecuteDisconnectGhtk = async () => {
    if (ghtkDisconnecting || !user?.uid || !resolvedWsId || effectiveRoleMode !== 'owner') return;
    setGhtkDisconnecting(true);
    setGhtkFeedback({ tone: '', text: '' });
    try {
      await deleteGhtkConfig(user, resolvedWsId);
      setGhtkConnected(false);
      setGhtkTokenMasked('');
      setGhtkTokenInput('');
      setGhtkShowToken(false);
      setGhtkPickupAddresses([]);
      setGhtkDefaultPickId('');
      setGhtkDefaultPickName('');
      setGhtkWebhookUrl('');
      onWorkspaceUpdate?.({
        ghtkConnected: false,
        ghtkPickupName: '',
      });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Ngắt kết nối tài khoản Giao Hàng Tiết Kiệm (GHTK)');
      setGhtkFeedback({ tone: 'ok', text: 'Đã ngắt kết nối tài khoản GHTK.' });
    } catch (err) {
      setGhtkFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể ngắt kết nối GHTK.'),
      });
    } finally {
      setGhtkDisconnecting(false);
      setConfirmDisconnectGhtk(false);
    }
  };

  const handleSaveFoodAppConfig = async (e) => {
    e?.preventDefault?.();
    if (foodAppSaving || effectiveRoleMode !== 'owner') return;
    if (!user?.uid || !resolvedWsId || isDemoMode) {
      setFoodAppFeedback({
        tone: 'err',
        text: 'Vui lòng đăng nhập tài khoản Chủ cửa hàng để lưu cấu hình Sàn Food App.',
      });
      return;
    }
    setFoodAppSaving(true);
    setFoodAppFeedback({ tone: '', text: '' });
    try {
      const cleanGrabSecret = foodAppGrabClientSecret.trim();
      const cleanShopeeKey = foodAppShopeePartnerKey.trim();
      const res = await saveFoodAppConfig(user, resolvedWsId, {
        grabEnabled: foodAppGrabEnabled,
        grabMerchantId: foodAppGrabMerchantId.trim(),
        grabClientId: foodAppGrabClientId.trim(),
        ...(cleanGrabSecret ? { grabClientSecret: cleanGrabSecret } : {}),
        shopeeEnabled: foodAppShopeeEnabled,
        shopeeAppId: foodAppShopeeAppId.trim(),
        shopeeShopId: foodAppShopeeShopId.trim(),
        ...(cleanShopeeKey ? { shopeePartnerKey: cleanShopeeKey } : {}),
        autoPrintLabels: foodAppAutoPrintLabels,
        autoPrintReceipt: foodAppAutoPrintReceipt,
      });
      const nextFlags = res?.foodAppSettings || {
        connected: Boolean(res?.connected),
        grabConnected: Boolean(res?.grabConnected),
        shopeeConnected: Boolean(res?.shopeeConnected),
        autoPrintLabels: Boolean(res?.autoPrintLabels),
        autoPrintReceipt: Boolean(res?.autoPrintReceipt),
      };
      setFoodAppConnected(Boolean(res?.connected));
      setFoodAppGrabEnabled(Boolean(res?.grabEnabled));
      setFoodAppGrabMerchantId(res?.grabMerchantId || '');
      setFoodAppGrabClientId(res?.grabClientId || '');
      setFoodAppGrabSecretMasked(res?.grabClientSecretMasked || '');
      setFoodAppHasGrabSecret(Boolean(res?.hasGrabClientSecret));
      setFoodAppGrabClientSecret('');
      setFoodAppShowGrabSecret(false);
      setFoodAppShopeeEnabled(Boolean(res?.shopeeEnabled));
      setFoodAppShopeeAppId(res?.shopeeAppId || '');
      setFoodAppShopeeShopId(res?.shopeeShopId || '');
      setFoodAppShopeeKeyMasked(res?.shopeePartnerKeyMasked || '');
      setFoodAppHasShopeeKey(Boolean(res?.hasShopeePartnerKey));
      setFoodAppShopeePartnerKey('');
      setFoodAppShowShopeeKey(false);
      setFoodAppAutoPrintLabels(Boolean(res?.autoPrintLabels));
      setFoodAppAutoPrintReceipt(Boolean(res?.autoPrintReceipt));
      setFoodAppWebhookUrl(res?.webhookUrl || '');
      onWorkspaceUpdate?.({ foodAppSettings: nextFlags });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Cập nhật cấu hình Sàn Food App (GrabFood & ShopeeFood)');
      setFoodAppFeedback({
        tone: 'ok',
        text: 'Đã lưu cấu hình Sàn Food App thành công.',
      });
    } catch (err) {
      setFoodAppFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể lưu cấu hình Sàn Food App.'),
      });
    } finally {
      setFoodAppSaving(false);
    }
  };

  const handleExecuteDisconnectFoodApp = async () => {
    if (foodAppDisconnecting || !user?.uid || !resolvedWsId || effectiveRoleMode !== 'owner') return;
    setFoodAppDisconnecting(true);
    setFoodAppFeedback({ tone: '', text: '' });
    try {
      await deleteFoodAppConfig(user, resolvedWsId);
      const emptyFlags = {
        connected: false,
        grabConnected: false,
        shopeeConnected: false,
        autoPrintLabels: false,
        autoPrintReceipt: false,
      };
      setFoodAppConnected(false);
      setFoodAppGrabEnabled(false);
      setFoodAppGrabMerchantId('');
      setFoodAppGrabClientId('');
      setFoodAppGrabClientSecret('');
      setFoodAppGrabSecretMasked('');
      setFoodAppHasGrabSecret(false);
      setFoodAppShowGrabSecret(false);
      setFoodAppShopeeEnabled(false);
      setFoodAppShopeeAppId('');
      setFoodAppShopeeShopId('');
      setFoodAppShopeePartnerKey('');
      setFoodAppShopeeKeyMasked('');
      setFoodAppHasShopeeKey(false);
      setFoodAppShowShopeeKey(false);
      setFoodAppAutoPrintLabels(false);
      setFoodAppAutoPrintReceipt(false);
      setFoodAppWebhookUrl('');
      onWorkspaceUpdate?.({ foodAppSettings: emptyFlags });
      onLogAudit?.('CONFIG', 'Kết nối vận chuyển', 'Ngắt kết nối Sàn Food App (GrabFood & ShopeeFood)');
      setFoodAppFeedback({
        tone: 'ok',
        text: 'Đã ngắt kết nối Sàn Food App.',
      });
    } catch (err) {
      setFoodAppFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể ngắt kết nối Sàn Food App.'),
      });
    } finally {
      setFoodAppDisconnecting(false);
      setConfirmDisconnectFoodApp(false);
    }
  };

  const handleSavePaymentGatewayConfig = async (e) => {
    e?.preventDefault?.();
    if (pgSaving || effectiveRoleMode !== 'owner') return;
    if (!user?.uid || !resolvedWsId || isDemoMode) {
      setPgFeedback({
        tone: 'err',
        text: 'Vui lòng đăng nhập tài khoản Chủ cửa hàng để lưu cấu hình Webhook VietQR.',
      });
      return;
    }
    setPgSaving(true);
    setPgFeedback({ tone: '', text: '' });
    try {
      const cleanApiKey = pgApiKeyInput.trim();
      const res = await savePaymentGatewayConfig(user, resolvedWsId, {
        provider: pgProvider,
        enabled: pgEnabled,
        autoPrintOnPaid: pgAutoPrintOnPaid,
        ...(cleanApiKey ? { apiKey: cleanApiKey } : {}),
      });
      const nextFlags = res?.paymentGateway || {
        provider: res?.connected ? res?.provider || pgProvider : '',
        connected: Boolean(res?.connected),
        autoPrintOnPaid: res?.autoPrintOnPaid !== false,
        webhookUrl: res?.webhookUrl || '',
      };
      const p = String(res?.provider || pgProvider).trim().toLowerCase();
      setPgProvider(p === 'casso' ? 'casso' : 'sepay');
      setPgConnected(Boolean(res?.connected));
      setPgEnabled(Boolean(res?.enabled));
      setPgAutoPrintOnPaid(res?.autoPrintOnPaid !== false);
      setPgApiKeyMasked(res?.apiKeyMasked || '');
      setPgHasApiKey(Boolean(res?.hasApiKey));
      setPgApiKeyInput('');
      setPgShowApiKey(false);
      setPgWebhookUrl(res?.webhookUrl || '');
      onWorkspaceUpdate?.({ paymentGateway: nextFlags });
      onLogAudit?.(
        'CONFIG',
        'Thanh toán VietQR',
        `Cập nhật Webhook xác nhận chuyển khoản (${p === 'casso' ? 'Casso' : 'SePay'})`
      );
      setPgFeedback({
        tone: 'ok',
        text: 'Đã lưu cấu hình Webhook xác nhận VietQR thành công.',
      });
    } catch (err) {
      setPgFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể lưu cấu hình Webhook VietQR.'),
      });
    } finally {
      setPgSaving(false);
    }
  };

  const handleExecuteDisconnectPaymentGateway = async () => {
    if (pgDisconnecting || !user?.uid || !resolvedWsId || effectiveRoleMode !== 'owner') return;
    setPgDisconnecting(true);
    setPgFeedback({ tone: '', text: '' });
    try {
      await deletePaymentGatewayConfig(user, resolvedWsId);
      const emptyFlags = {
        provider: '',
        connected: false,
        autoPrintOnPaid: false,
        webhookUrl: '',
      };
      setPgConnected(false);
      setPgEnabled(false);
      setPgAutoPrintOnPaid(true);
      setPgApiKeyInput('');
      setPgApiKeyMasked('');
      setPgHasApiKey(false);
      setPgShowApiKey(false);
      setPgWebhookUrl('');
      onWorkspaceUpdate?.({ paymentGateway: emptyFlags });
      onLogAudit?.('CONFIG', 'Thanh toán VietQR', 'Ngắt kết nối Webhook SePay / Casso');
      setPgFeedback({
        tone: 'ok',
        text: 'Đã ngắt kết nối Webhook VietQR.',
      });
    } catch (err) {
      setPgFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể ngắt kết nối Webhook VietQR.'),
      });
    } finally {
      setPgDisconnecting(false);
      setConfirmDisconnectPg(false);
    }
  };

  const handleSaveManagerPasscode = async () => {
    if (passcodeSaving || effectiveRoleMode !== 'owner') return;
    const hasExisting = Boolean(String(safeSec.managerPasscodeHash || '').trim());
    if (hasExisting && !passcodeOwnerReauthed) {
      if (!isValidSixDigitPasscode(passcodeCurrentInput)) {
        setPasscodeFeedback({
          tone: 'err',
          text: 'Vui lòng nhập đúng Passcode hiện tại gồm 6 chữ số.',
        });
        return;
      }
    }
    if (!isValidSixDigitPasscode(passcodeNewInput)) {
      setPasscodeFeedback({
        tone: 'err',
        text: 'Passcode Quản lý mới phải gồm đúng 6 chữ số (0-9).',
      });
      return;
    }
    if (passcodeNewInput !== passcodeConfirmInput) {
      setPasscodeFeedback({
        tone: 'err',
        text: 'Hai lần nhập Passcode mới không khớp.',
      });
      return;
    }
    setPasscodeSaving(true);
    setPasscodeFeedback({ tone: '', text: '' });
    try {
      const targetWsId = resolvedWsId || 'demo';
      if (hasExisting && !passcodeOwnerReauthed) {
        const okCurrent = await verifyManagerPasscode(
          passcodeCurrentInput,
          targetWsId,
          safeSec.managerPasscodeHash
        );
        if (!okCurrent) {
          setPasscodeFeedback({
            tone: 'err',
            text: 'Passcode hiện tại không chính xác.',
          });
          return;
        }
      }
      const nextHash = await hashManagerPasscode(passcodeNewInput, targetWsId);
      const nextIdle = normalizePosLockIdleMinutes(safeSec.posLockIdleMinutes, 15);
      const nextPosLockEnabled = !hasExisting ? true : Boolean(safeSec.posLockEnabled === true);
      onUpdateSecurityConfig?.(
        {
          ...safeSec,
          managerPasscodeHash: nextHash,
          posLockIdleMinutes: nextIdle,
          posLockEnabled: nextPosLockEnabled,
        },
        hasExisting ? 'Đổi Passcode Quản lý 6 số' : 'Thiết lập Passcode Quản lý 6 số'
      );
      if (!hasExisting) {
        setPosLockModeStorage(targetWsId, true);
        setPosLockMode(true);
        onPosLockModeChange?.(true);
      }
      setPasscodeCurrentInput('');
      setPasscodeNewInput('');
      setPasscodeConfirmInput('');
      setShowCurrentPasscode(false);
      setShowNewPasscode(false);
      setShowConfirmPasscode(false);
      setPasscodeOwnerReauthed(false);
      setPasscodeEditorOpen(false);
      setPasscodeFeedback({
        tone: 'ok',
        text: hasExisting
          ? 'Đã cập nhật Passcode Quản lý 6 số thành công.'
          : 'Đã thiết lập Passcode Quản lý 6 số thành công.',
      });
    } catch (err) {
      setPasscodeFeedback({
        tone: 'err',
        text: translateAppError(err, 'Không thể lưu Passcode Quản lý 6 số.'),
      });
    } finally {
      setPasscodeSaving(false);
    }
  };

  const startPasscodeOtpFlow = async (intent) => {
    if (isDemoMode || !user?.uid) {
      setPasscodeOwnerReauthed(true);
      setPasscodeFeedback({ tone: '', text: '' });
      if (intent === 'disable') {
        setConfirmDisablePasscode(true);
      } else {
        setPasscodeEditorOpen(true);
      }
      return;
    }
    setOtpStep('email');
    setOtpMaskedEmail('');
    setOtpConfirmEmail('');
    setOtpCode('');
    setOtpNewPasscode('');
    setOtpConfirmPasscode('');
    setOtpError('');
    setOtpInfoMsg('');
    setPasscodeReauthIntent(intent);
    setOtpPreviewLoading(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/send-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ wsId: resolvedWsId, action: 'preview' }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'OWNER_EMAIL_REQUIRED') {
          setOtpError('Tài khoản Chủ cửa hàng chưa có Email/Gmail thật để nhận OTP. Hãy cập nhật Email tại mục Tài khoản hoặc liên hệ Zalo 0938.134.576.');
        } else {
          setOtpError(data?.message || 'Không thể kiểm tra Email Chủ cửa hàng lúc này.');
        }
        return;
      }
      setOtpMaskedEmail(String(data?.maskedEmail || ''));
    } catch {
      setOtpError('Lỗi kết nối mạng. Không thể tải thông tin Email Chủ cửa hàng.');
    } finally {
      setOtpPreviewLoading(false);
    }
  };

  const handleSendSettingsPasscodeOtp = async (e) => {
    e?.preventDefault?.();
    if (otpBusy || !user?.uid) return;
    const cleanEmail = String(otpConfirmEmail || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setOtpError('Vui lòng nhập đầy đủ Email / Gmail của Chủ cửa hàng để xác nhận.');
      return;
    }
    setOtpBusy(true);
    setOtpError('');
    setOtpInfoMsg('');
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/webapp/send-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ wsId: resolvedWsId, confirmEmail: cleanEmail }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'EMAIL_MISMATCH') {
          setOtpError('Email xác nhận chưa khớp với Email Chủ cửa hàng.');
        } else if (code === 'RATE_LIMITED') {
          setOtpError('Bạn vừa gửi yêu cầu. Vui lòng đợi 60 giây trước khi gửi lại mã OTP.');
        } else if (code === 'SMTP_NOT_CONFIGURED') {
          setOtpError('Hệ thống tạm chưa gửi được email OTP tự động. Vui lòng liên hệ Zalo 0938.134.576 để được hỗ trợ.');
        } else if (code === 'OWNER_EMAIL_REQUIRED') {
          setOtpError('Tài khoản Chủ cửa hàng chưa có Email thật để nhận OTP.');
        } else {
          setOtpError(data?.message || 'Không thể gửi mã OTP lúc này.');
        }
        return;
      }
      const masked = String(data?.maskedEmail || otpMaskedEmail || cleanEmail);
      setOtpMaskedEmail(masked);
      setOtpInfoMsg(`Đã gửi mã OTP 6 chữ số tới ${masked} (hiệu lực 10 phút).`);
      setOtpStep('verify');
    } catch {
      setOtpError('Lỗi kết nối mạng. Không thể gửi mã OTP lúc này.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifySettingsPasscodeOtp = async (e) => {
    e?.preventDefault?.();
    if (otpBusy || !user?.uid) return;
    const cleanOtp = String(otpCode || '').replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanOtp)) {
      setOtpError('Vui lòng nhập đủ 6 chữ số mã OTP đã gửi về Email.');
      return;
    }
    const isDisableIntent = passcodeReauthIntent === 'disable';
    if (!isDisableIntent) {
      if (!isValidSixDigitPasscode(otpNewPasscode)) {
        setOtpError('Passcode mới phải gồm đúng 6 chữ số (0-9).');
        return;
      }
      if (otpNewPasscode !== otpConfirmPasscode) {
        setOtpError('Hai lần nhập Passcode mới không khớp.');
        return;
      }
    }
    setOtpBusy(true);
    setOtpError('');
    try {
      const token = await user.getIdToken();
      const targetWsId = resolvedWsId || 'demo';
      const newHash = isDisableIntent ? '' : await hashManagerPasscode(otpNewPasscode, targetWsId);
      const resp = await fetch('/api/webapp/verify-passcode-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(
          isDisableIntent
            ? { wsId: targetWsId, otp: cleanOtp, action: 'disable' }
            : { wsId: targetWsId, otp: cleanOtp, newPasscodeHash: newHash }
        ),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false) {
        const code = String(data?.error || '').toUpperCase();
        if (code === 'INVALID_OTP') {
          const rem = Number(data?.remainingAttempts);
          setOtpError(
            Number.isFinite(rem)
              ? `Mã OTP không chính xác. Còn ${rem} lần thử.`
              : 'Mã OTP không chính xác.'
          );
        } else if (code === 'OTP_EXPIRED') {
          setOtpError('Mã OTP đã hết hạn 10 phút. Vui lòng quay lại và gửi mã mới.');
        } else if (code === 'OTP_ALREADY_USED') {
          setOtpError('Mã OTP này đã được sử dụng. Vui lòng gửi mã mới.');
        } else if (code === 'OTP_TOO_MANY_ATTEMPTS') {
          setOtpError('Đã nhập sai OTP quá 5 lần. Vui lòng quay lại và gửi mã OTP mới.');
        } else {
          setOtpError(data?.message || 'Không thể xác thực mã OTP. Vui lòng thử lại.');
        }
        return;
      }
      if (isDisableIntent) {
        onUpdateSecurityConfig?.(
          { ...safeSec, managerPasscodeHash: '', posLockEnabled: false },
          'Tắt Passcode Quản lý 6 số qua OTP'
        );
        setPosLockModeStorage(targetWsId, false);
        setPosLockMode(false);
        onPosLockModeChange?.(false);
        setPasscodeFeedback({ tone: 'ok', text: 'Đã tắt Passcode Quản lý 6 số.' });
      } else {
        onUpdateSecurityConfig?.(
          { ...safeSec, managerPasscodeHash: newHash },
          'Đặt lại Passcode Quản lý 6 số qua OTP'
        );
        setPasscodeFeedback({ tone: 'ok', text: 'Đã đặt lại Passcode Quản lý 6 số thành công.' });
      }
      setPasscodeReauthIntent('');
      setPasscodeEditorOpen(false);
      setPasscodeCurrentInput('');
      setPasscodeNewInput('');
      setPasscodeConfirmInput('');
      setPasscodeOwnerReauthed(false);
    } catch (err) {
      setOtpError(translateAppError(err, 'Không thể xác thực mã OTP lúc này.'));
    } finally {
      setOtpBusy(false);
    }
  };

  const handleRequestDisablePasscode = async () => {
    if (passcodeSaving || effectiveRoleMode !== 'owner') return;
    if (passcodeOwnerReauthed) {
      setConfirmDisablePasscode(true);
      return;
    }
    if (isValidSixDigitPasscode(passcodeCurrentInput)) {
      const okCurrent = await verifyManagerPasscode(
        passcodeCurrentInput,
        resolvedWsId || 'demo',
        safeSec.managerPasscodeHash
      );
      if (okCurrent) {
        setPasscodeFeedback({ tone: '', text: '' });
        setConfirmDisablePasscode(true);
        return;
      }
      setPasscodeFeedback({
        tone: 'err',
        text: 'Passcode hiện tại không chính xác.',
      });
      return;
    }
    startPasscodeOtpFlow('disable');
  };

  const previewQrUrl = useMemo(() => {
    if (!bankBin || !bankAcc.trim()) return '';
    return buildVietQrUrl({
      bankBin,
      accountNo: bankAcc.trim(),
      accountName: normalizeVietQrName(accountName, { trim: true }),
      amount: 10000,
      addInfo: 'TEST VIETQR',
    }).replace('-compact2.png', '-qr_only.png');
  }, [bankBin, bankAcc, accountName]);

  const storeSetup = useMemo(
    () =>
      evaluateStoreSetup({
        workspace: {
          ...(workspace || {}),
          bankBin,
          accountNo: bankAcc,
          phone: shopPhone,
          address: shopAddress,
        },
        shopBrand: {
          ...initialBrand,
          shopName,
          phone: shopPhone,
          address: shopAddress,
        },
        products,
        staffList,
        orders,
        securityConfig,
      }),
    [
      workspace,
      bankBin,
      bankAcc,
      shopPhone,
      shopAddress,
      initialBrand,
      shopName,
      products,
      staffList,
      orders,
      securityConfig,
    ]
  );

  const computedBranchesCount = Math.max(
    1,
    (safeCatalogs?.warehouses || []).filter(
      (w) =>
        w &&
        w.active !== false &&
        w.status !== 'cancelled' &&
        !w.deletedAt &&
        !w.deletedAtMs &&
        resolveLocationKind(w) === 'branch'
    ).length
  );
  const computedWarehousesCount = Math.max(
    1,
    (safeCatalogs?.warehouses || []).filter(
      (w) =>
        w &&
        w.active !== false &&
        w.status !== 'cancelled' &&
        !w.deletedAt &&
        !w.deletedAtMs &&
        resolveLocationKind(w) === 'warehouse'
    ).length
  );
  const effectiveBranchesCount =
    branchesCount !== undefined && branchesCount !== null
      ? Math.max(1, Number(branchesCount) || 1)
      : computedBranchesCount;
  const effectiveWarehousesCount =
    warehousesCountProp !== undefined && warehousesCountProp !== null
      ? Math.max(1, Number(warehousesCountProp) || 1)
      : computedWarehousesCount;
  const normTier = String(tier || 'free').toLowerCase();
  const currentPlanLabel =
    limits?.label?.split(' (')[0] || (normTier === 'free' ? 'Miễn phí (0đ)' : normTier.toUpperCase());
  const maxBranchesLimit = Number(limits?.maxBranches ?? 1);
  const maxWarehousesLimit = Number(limits?.maxWarehouses ?? 1);
  const maxBranchesLabel = maxBranchesLimit === -1 ? 'Không giới hạn' : maxBranchesLimit;
  const maxWarehousesLabel = maxWarehousesLimit === -1 ? 'Không giới hạn' : maxWarehousesLimit;
  const resolvedIndustryName =
    resolveIndustryPreset(selectedIndustryId || industryId, customIndustryName).name || preset?.name || industryName;
  const isSpaIndustry = isSpaBeautyIndustry(selectedIndustryId || industryId);
  const spotLabels = getServiceSpotLabels(
    resolveIndustryPreset(selectedIndustryId || industryId, customIndustryName)
  );
  const isIndustryLocked = Boolean(
    user &&
      !isDemoMode &&
      ((products || []).some((p) => p && !isSoftDeletedRecord(p) && !isDemoRecord(p, 'product')) ||
        (orders || []).some((o) => o && !isSoftDeletedRecord(o) && !isDemoRecord(o, 'order')) ||
        workspace?.industryLocked === true)
  );

  const [billingOrders, setBillingOrders] = useState([]);
  const [loadingBillingOrders, setLoadingBillingOrders] = useState(false);

  useEffect(() => {
    if (settingsTab !== 'subscription' || !user) return undefined;
    let alive = true;
    setLoadingBillingOrders(true);
    (async () => {
      try {
        const token = auth.currentUser ? await auth.currentUser.getIdToken() : '';
        if (!token) {
          if (alive) setBillingOrders([]);
          return;
        }
        const resp = await fetch('/api/webapp/my-orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await resp.json().catch(() => ({}));
        if (alive) setBillingOrders(Array.isArray(json.orders) ? json.orders : []);
      } catch {
        if (alive) setBillingOrders([]);
      } finally {
        if (alive) setLoadingBillingOrders(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [settingsTab, user]);

  const expiryMeta = useMemo(
    () => getPlanExpiryMeta(normTier, activeEntitlement),
    [normTier, activeEntitlement]
  );

  const resolvedProductsCount = useMemo(
    () =>
      productsCount !== undefined && productsCount !== null
        ? Math.max(0, Number(productsCount) || 0)
        : (products || []).filter((p) => p && p.active !== false && p.status !== 'cancelled').length,
    [productsCount, products]
  );
  const resolvedMonthlyOrdersCount = useMemo(
    () =>
      monthlyOrdersCount !== undefined && monthlyOrdersCount !== null
        ? Math.max(0, Number(monthlyOrdersCount) || 0)
        : Math.max(0, Number(usage?.ordersCount || 0)),
    [monthlyOrdersCount, usage?.ordersCount]
  );
  const resolvedStaffCount = useMemo(
    () =>
      staffCount !== undefined && staffCount !== null
        ? Math.max(0, Number(staffCount) || 0)
        : (staffList || []).filter((e) => e.loginEnabled && e.status !== 'inactive' && e.status !== 'cancelled').length,
    [staffCount, staffList]
  );
  const resolvedDevicesCount = useMemo(
    () =>
      devicesCount !== undefined && devicesCount !== null
        ? Math.max(1, Number(devicesCount) || 1)
        : (activeSessions || []).filter((s) =>
            typeof quotaService.isSessionFresh === 'function'
              ? quotaService.isSessionFresh(s)
              : !s?.revoked && s?.status !== 'revoked'
          ).length || 1,
    [devicesCount, activeSessions]
  );
  const resolvedProActionsCount = useMemo(
    () =>
      proActionsCount !== undefined && proActionsCount !== null
        ? Math.max(0, Number(proActionsCount) || 0)
        : Math.max(0, Number(usage?.proActionsCount || 0)),
    [proActionsCount, usage?.proActionsCount]
  );

  const profileUsageMeters = useMemo(
    () =>
      buildUsageMeters({
        limits: limits || undefined,
        productsCount: resolvedProductsCount,
        monthlyOrdersCount: resolvedMonthlyOrdersCount,
        staffCount: resolvedStaffCount,
        devicesCount: resolvedDevicesCount,
        branchesCount: effectiveBranchesCount,
        warehousesCount: effectiveWarehousesCount,
        proActionsCount: resolvedProActionsCount,
        entitlement: activeEntitlement,
      }),
    [
      limits,
      resolvedProductsCount,
      resolvedMonthlyOrdersCount,
      resolvedStaffCount,
      resolvedDevicesCount,
      effectiveBranchesCount,
      effectiveWarehousesCount,
      resolvedProActionsCount,
      activeEntitlement,
    ]
  );
  const rawBaseEntitlementTier = String(activeEntitlement?.tier || normTier || 'free').trim().toLowerCase();
  const canOneClickRenew =
    rawBaseEntitlementTier === 'go' || rawBaseEntitlementTier === 'plus' || rawBaseEntitlementTier === 'pro';
  const defaultRenewCycle = ['3month', '6month', 'yearly'].includes(activeEntitlement?.billingCycle)
    ? activeEntitlement.billingCycle
    : '6month';

  // 3 Groups x 15 Hub Items (Zero secondary desc clutter)
  const hubGroups = useMemo(
    () => [
      {
        title: 'Thiết lập thông tin',
        items: [
          {
            id: 'profile',
            title: 'Thông tin cửa hàng',
            icon: Store,
          },
          {
            id: 'account_jump',
            title: 'Thiết lập tài khoản',
            icon: UserCheck,
            action: 'account',
          },
          {
            id: 'theme',
            title: 'Giao diện & Chủ đề',
            icon: Palette,
          },
          {
            id: 'branches',
            title: 'Quản lý chi nhánh',
            icon: Building2,
          },
          {
            id: 'subscription',
            title: 'Gói dịch vụ & Hạn mức',
            icon: Sparkles,
          },
        ],
      },
      {
        title: 'Thiết lập chức năng & vận hành',
        items: [
          {
            id: 'catalogs',
            title: 'Thiết lập hàng hóa & Đơn vị',
            icon: Package,
          },
          {
            id: 'orders_shifts',
            title: 'Thiết lập đơn hàng & Ca làm',
            icon: Receipt,
          },
          {
            id: 'shipping',
            title: 'Kết nối vận chuyển',
            icon: Truck,
          },
          {
            id: 'notifications',
            title: 'Cài đặt thông báo',
            icon: Bell,
          },
          {
            id: 'payment',
            title: 'Sổ quỹ & Phương thức thanh toán',
            icon: CreditCard,
          },
          {
            id: 'print',
            title: 'Thiết lập in & Mẫu in',
            icon: Printer,
          },
          {
            id: 'roles',
            title: 'Quản lý người dùng & Phân quyền',
            icon: Users,
          },
        ],
      },
      {
        title: 'Dữ liệu & Kiểm soát cửa hàng',
        items: [
          {
            id: 'security',
            title: 'Kiểm soát GPS & Khóa sổ',
            icon: ShieldCheck,
          },
          {
            id: 'logs',
            title: 'Nhật ký hệ thống',
            icon: Clock,
          },
          {
            id: 'clear_demo',
            title: 'Xóa dữ liệu mẫu',
            icon: Trash2,
          },
        ],
      },
    ],
    []
  );

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [settingsTab, activeCatalogId]);

  useEffect(() => {
    if (settingsTab !== 'catalogs' && settingsTab !== 'payment' && settingsTab !== 'orders_shifts' && settingsTab !== 'branches') {
      setActiveCatalogId(null);
    }
  }, [settingsTab]);

  const previewSamplePayload = useMemo(() => {
    const prefix = (orderPrefix || 'POS').toUpperCase();
    const displayCashier =
      invoiceToggles?.showCashier !== false
        ? user?.displayName || formatUserIdentity(user?.email) || ownerName || 'Thu ngân'
        : '';
    const useQr =
      invoiceToggles?.showQr !== false &&
      enabledPayMethods?.vietqr !== false &&
      Boolean(bankAcc.trim());
    const nowIso = new Date().toISOString();
    const baseOrder = {
      id: `${prefix}-910008`,
      createdAt: nowIso,
      cashierName: displayCashier,
      terminalId: posTerminalId.trim() || 'POS01',
      branchCode: shopCode || workspace?.shopCode || 'CN-01',
      shopCode: shopCode || workspace?.shopCode || '',
      serviceMode: 'dine_in',
      tableName: 'Bàn 05',
      customerName: 'Khách hàng mẫu',
      customerPhone: '0938134576',
      paymentMethod: useQr ? 'vietqr' : 'cash',
      showQr: invoiceToggles?.showQr !== false,
      showFeedbackQr: Boolean(invoiceToggles?.showFeedbackQr),
      subtotal: 115000,
      discount: 10000,
      surcharge: 0,
      total: 105000,
      cashGiven: useQr ? 0 : 150000,
      cashChange: useQr ? 0 : 45000,
      note: invoiceToggles?.showNote !== false ? 'Giao giờ hành chính' : '',
      items: [
        { id: 'PRD-000001', name: 'Sản phẩm mẫu A', qty: 2, price: 45000 },
        { id: 'PRD-000002', name: 'Sản phẩm mẫu B', qty: 1, price: 25000 },
      ],
    };

    if (selectedPrintDocType === 'provisional') {
      return {
        docType: 'provisional',
        order: { ...baseOrder, isProvisional: true, cashGiven: 0, cashChange: 0 },
        docData: null,
      };
    }
    if (selectedPrintDocType === 'label') {
      return {
        docType: 'label',
        order: {
          ...baseOrder,
          channel: 'Tại quầy',
          sttLabel: '#08',
          items: [
            {
              id: 'PRD-000001',
              sku: 'SP-001',
              name: 'Trà sữa trân châu đường đen',
              qty: 1,
              price: 45000,
              size: 'Size L',
              sugar: '70% đường',
              ice: 'Ít đá',
              toppings: ['Trân châu đen'],
              note: 'Ít ngọt',
            },
            {
              id: 'PRD-000002',
              sku: 'SP-002',
              name: 'Cà phê sữa đá',
              qty: 1,
              price: 25000,
              size: 'Size M',
              note: 'Mang đi',
            },
          ],
        },
        docData: null,
      };
    }
    if (selectedPrintDocType === 'delivery') {
      return {
        docType: 'delivery',
        order: {
          ...baseOrder,
          channel: 'Giao tận nơi',
          carrier: 'Nội bộ',
          trackingCode: 'VD882910',
          shippingAddress: '123 Lê Lợi, Phường Bến Thành, TP. Hồ Chí Minh',
          paymentMethod: 'cod',
          cashGiven: 0,
          cashChange: 0,
        },
        docData: null,
      };
    }
    if (selectedPrintDocType === 'return') {
      return {
        docType: 'return',
        order: {
          ...baseOrder,
          status: 'returned',
          returnReason: 'Khách đổi mẫu / hoàn hàng',
          refundAmount: 105000,
        },
        docData: null,
      };
    }
    if (selectedPrintDocType === 'stock_in') {
      return {
        docType: 'stock_in',
        order: null,
        docData: {
          id: 'STK-910008',
          slipType: 'Nhập mua NCC',
          supplierName: 'Nhà cung cấp Minh An',
          supplierPhone: '0909123456',
          warehouseName:
            (safeCatalogs?.warehouses || []).find(
              (w) =>
                w &&
                w.active !== false &&
                w.status !== 'cancelled' &&
                !w.deletedAt &&
                !w.deletedAtMs
            )?.name || 'Kho chính',
          staffName: displayCashier,
          createdAt: nowIso,
          note: 'Nhập hàng định kỳ đầu tuần',
          total: 850000,
          items: [
            { id: 'PRD-000001', name: 'Sản phẩm mẫu A', qty: 20, unit: 'Cái', unitCost: 30000 },
            { id: 'PRD-000002', name: 'Sản phẩm mẫu B', qty: 10, unit: 'Hộp', unitCost: 25000 },
          ],
        },
      };
    }
    if (selectedPrintDocType === 'cash_in') {
      return {
        docType: 'cash_in',
        order: null,
        docData: {
          id: 'TXN-910008',
          type: 'in',
          title: 'Thu tiền công nợ khách hàng',
          partner: 'Anh Minh - Khách quen',
          phone: '0938134576',
          amount: 1550000,
          accountLabel: 'Tiền mặt tại két',
          collectorName: displayCashier,
          createdAt: nowIso,
          note: 'Thanh toán công nợ kỳ trước',
        },
      };
    }
    if (selectedPrintDocType === 'cash_out') {
      return {
        docType: 'cash_out',
        order: null,
        docData: {
          id: 'TXN-910009',
          type: 'out',
          title: 'Chi tiền nhập hàng nhà cung cấp',
          partner: 'Xưởng cung cấp Minh An',
          phone: '0909123456',
          amount: 2350000,
          accountLabel: 'Tiền mặt tại két',
          collectorName: displayCashier,
          createdAt: nowIso,
          note: 'Thanh toán lô hàng tháng này',
        },
      };
    }
    if (selectedPrintDocType === 'warranty') {
      return {
        docType: 'warranty',
        order: baseOrder,
        docData: {
          id: 'BH-910008',
          orderId: baseOrder.id,
          customerName: 'Khách hàng mẫu',
          customerPhone: '0938134576',
          productName: 'Sản phẩm mẫu A',
          serialNumber: 'SN-2026-0088',
          warrantyMonths: 12,
          expiryDateStr: '28/12/2027',
          condition: 'Bảo hành lỗi kỹ thuật của nhà sản xuất, còn nguyên tem niêm phong.',
          staffName: displayCashier,
          createdAt: nowIso,
        },
      };
    }
    return {
      docType: 'sales_receipt',
      order: baseOrder,
      docData: null,
    };
  }, [
    selectedPrintDocType,
    orderPrefix,
    user?.displayName,
    user?.email,
    ownerName,
    enabledPayMethods?.vietqr,
    bankAcc,
    invoiceToggles?.showNote,
    invoiceToggles?.showCashier,
    invoiceToggles?.showQr,
    invoiceToggles?.showFeedbackQr,
    posTerminalId,
    shopCode,
    workspace?.shopCode,
    safeCatalogs?.warehouses,
  ]);

  const livePreviewWorkspace = useMemo(
    () => ({
      ...(workspace || {}),
      defaultTerminalId: posTerminalId.trim() || 'POS01',
      shopCode: shopCode || workspace?.shopCode || '',
      bankBin,
      accountNo: bankAcc.trim(),
      accountName: normalizeVietQrName(accountName, { trim: true }),
      phone: shopPhone.trim(),
      province: province.trim(),
      ward: ward.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      receiptWifi: receiptWifi.trim(),
      transferNoteTemplate: transferNoteTemplate.trim() || '{MaDon}',
      addressMeta: {
        province: province.trim(),
        ward: ward.trim(),
        address: shopAddress.trim(),
      },
      invoiceToggles,
      printConfig: {
        receiptFooter: receiptFooter.trim(),
        receiptWifi: receiptWifi.trim(),
        paperSize,
        printPaperSizesByType,
        printCopies: Math.max(1, Number(printCopies) || 1),
        thermalBold,
        openCashDrawerOnCash: Boolean(openCashDrawerOnCash),
        quickPrintOnCheckout: Boolean(quickPrintOnCheckout),
        receiptLayout,
        invoiceToggles,
      },
      openCashDrawerOnCash: Boolean(openCashDrawerOnCash),
      quickPrintOnCheckout: Boolean(quickPrintOnCheckout),
      receiptLayout,
      printPaperSizesByType,
    }),
    [
      workspace,
      posTerminalId,
      shopCode,
      bankBin,
      bankAcc,
      accountName,
      shopPhone,
      province,
      ward,
      shopAddress,
      receiptFooter,
      receiptWifi,
      transferNoteTemplate,
      paperSize,
      printPaperSizesByType,
      printCopies,
      thermalBold,
      openCashDrawerOnCash,
      quickPrintOnCheckout,
      receiptLayout,
      invoiceToggles,
    ]
  );

  const livePreviewShopBrand = useMemo(
    () => ({
      shopName: shopName.trim() || 'Cửa hàng của tôi',
      logoUrl: invoiceToggles?.showLogo !== false ? logoUrl : '',
      phone: invoiceToggles?.showAddress !== false ? shopPhone.trim() : '',
      province: invoiceToggles?.showAddress !== false ? province.trim() : '',
      ward: invoiceToggles?.showAddress !== false ? ward.trim() : '',
      address: invoiceToggles?.showAddress !== false ? shopAddress.trim() : '',
      receiptFooter: receiptFooter.trim(),
      receiptWifi: receiptWifi.trim(),
    }),
    [
      shopName,
      invoiceToggles?.showLogo,
      invoiceToggles?.showAddress,
      logoUrl,
      shopPhone,
      province,
      ward,
      shopAddress,
      receiptFooter,
      receiptWifi,
    ]
  );

  const exportAuditLogsToExcel = () => {
    if (!canUseProAction(resolvedProActionsCount, limits)) {
      const limitMsg = `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để tiếp tục.`;
      setSaveStatus('error');
      setSaveErrorMsg(limitMsg);
      onToast?.(limitMsg, 'error');
      return;
    }
    const rows = filteredAuditLogs.map((l) => ({
      'Mã Log': l.id || '',
      'Thời gian': l.timeStr || '',
      'Tài khoản': formatUserIdentity(l.actorEmail) || '',
      'Vai trò':
        l.actorRole === 'owner'
          ? 'Chủ shop'
          : l.actorRole === 'manager'
          ? 'Quản lý'
          : 'Thu ngân',
      'Hành động': l.action || '',
      'Phân hệ': l.module || '',
      'Chi tiết thao tác': l.summary || '',
      'Vị trí GPS': l.geoNote || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'NhatKyHeThong');
    XLSX.writeFile(wb, `Nhat_ky_he_thong_${new Date().toISOString().slice(0, 10)}.xlsx`);
    Promise.resolve(onIncrementProAction?.()).catch(() => {});
    onLogAudit?.('SECURITY', 'Nhật ký hệ thống', `Xuất Excel ${rows.length} dòng nhật ký`);
    onToast?.('Đã xuất file Excel nhật ký hệ thống.', 'success');
  };

  const handleOpenCatalogAdd = (catId) => {
    setCatalogDrawer({
      open: true,
      categoryId: catId,
      mode: 'add',
      oldItem: null,
      name: '',
      kind: 'variable',
      accType: 'bank',
      accNo: '',
      whKind: 'branch',
      whMgr: '',
      whProvince: '',
      whWard: '',
      whAddr: '',
    });
  };

  const handleOpenCatalogEdit = (catId, item) => {
    if (typeof item === 'string') {
      setCatalogDrawer({
        open: true,
        categoryId: catId,
        mode: 'edit',
        oldItem: item,
        name: item,
        kind: 'variable',
        accType: 'bank',
        accNo: '',
        whKind: 'warehouse',
        whMgr: '',
        whAddr: '',
      });
      return;
    }
    if (catId === 'expenseCategories') {
      setCatalogDrawer({
        open: true,
        categoryId: catId,
        mode: 'edit',
        oldItem: item,
        name: item.name || '',
        kind: item.kind || 'variable',
        accType: 'bank',
        accNo: '',
        whKind: 'warehouse',
        whMgr: '',
        whAddr: '',
      });
      return;
    }
    if (catId === 'paymentAccounts') {
      setCatalogDrawer({
        open: true,
        categoryId: catId,
        mode: 'edit',
        oldItem: item,
        name: item.label || '',
        kind: 'variable',
        accType: item.type || 'bank',
        accNo: item.accountNo || '',
        whKind: 'warehouse',
        whMgr: '',
        whAddr: '',
      });
      return;
    }
    if (catId === 'warehouses') {
      setCatalogDrawer({
        open: true,
        categoryId: catId,
        mode: 'edit',
        oldItem: item,
        name: item.name || '',
        kind: 'variable',
        accType: 'bank',
        accNo: '',
        whKind: resolveLocationKind(item),
        whMgr: item.manager || '',
        whProvince: item.province || '',
        whWard: item.ward || '',
        whAddr: item.addressDetail ?? (item.province || item.ward ? '' : (item.address || '')),
      });
    }
  };

  const targetLocationKind = catalogDrawer.whKind === 'branch' ? 'branch' : 'warehouse';
  const oldLocationKind =
    catalogDrawer.categoryId === 'warehouses' && catalogDrawer.mode === 'edit' && catalogDrawer.oldItem
      ? resolveLocationKind(catalogDrawer.oldItem)
      : null;
  const isOverLocationQuota =
    catalogDrawer.categoryId === 'warehouses' &&
    ((targetLocationKind === 'branch' &&
      maxBranchesLimit !== -1 &&
      (catalogDrawer.mode === 'add' || oldLocationKind !== 'branch') &&
      effectiveBranchesCount >= maxBranchesLimit) ||
      (targetLocationKind === 'warehouse' &&
        maxWarehousesLimit !== -1 &&
        (catalogDrawer.mode === 'add' || oldLocationKind !== 'warehouse') &&
        effectiveWarehousesCount >= maxWarehousesLimit));

  const handleCatalogDrawerSubmit = (e) => {
    e.preventDefault();
    const cleanName = catalogDrawer.name.trim();
    if (!cleanName) return;
    const cid = catalogDrawer.categoryId;
    if (cid === 'warehouses' && isOverLocationQuota) return;

    if (cid === 'productCategories' || cid === 'units' || cid === 'incomeSources' || cid === 'salesChannels') {
      const list = Array.isArray(safeCatalogs[cid]) ? safeCatalogs[cid] : [];
      if (catalogDrawer.mode === 'add') {
        if (!list.includes(cleanName)) {
          onUpdateCatalogs?.({ ...safeCatalogs, [cid]: [...list, cleanName] });
        }
      } else {
        const nextList = list.map((x) => (x === catalogDrawer.oldItem ? cleanName : x));
        onUpdateCatalogs?.({ ...safeCatalogs, [cid]: nextList });
      }
    } else if (cid === 'expenseCategories') {
      const list = safeCatalogs.expenseCategories || [];
      if (catalogDrawer.mode === 'add') {
        const item = {
          id: `EXP-${Date.now().toString().slice(-6)}`,
          name: cleanName,
          kind: catalogDrawer.kind,
          color: catalogDrawer.kind === 'fixed' ? 'bg-indigo-500' : 'bg-amber-500',
        };
        onUpdateCatalogs?.({ ...safeCatalogs, expenseCategories: [...list, item] });
      } else {
        const nextList = list.map((x) =>
          x.id === catalogDrawer.oldItem?.id
            ? {
                ...x,
                name: cleanName,
                kind: catalogDrawer.kind,
                color: catalogDrawer.kind === 'fixed' ? 'bg-indigo-500' : 'bg-amber-500',
              }
            : x
        );
        onUpdateCatalogs?.({ ...safeCatalogs, expenseCategories: nextList });
      }
    } else if (cid === 'paymentAccounts') {
      const list = safeCatalogs.paymentAccounts || [];
      if (catalogDrawer.mode === 'add') {
        const item = {
          id: `ACC-${Date.now().toString().slice(-6)}`,
          label: cleanName,
          type: catalogDrawer.accType,
          accountNo: catalogDrawer.accNo.trim(),
          active: true,
          isDefault: false,
        };
        onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: [...list, item] });
      } else {
        const nextList = list.map((x) =>
          x.id === catalogDrawer.oldItem?.id
            ? {
                ...x,
                label: cleanName,
                type: catalogDrawer.accType,
                accountNo: catalogDrawer.accNo.trim(),
              }
            : x
        );
        onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: nextList });
      }
    } else if (cid === 'warehouses') {
      const list = safeCatalogs.warehouses || [];
      const locKind = catalogDrawer.whKind === 'branch' ? 'branch' : 'warehouse';
      const prefix = locKind === 'branch' ? 'CN' : 'KHO';
      if (catalogDrawer.mode === 'add') {
        const item = {
          id: `${prefix}-${Date.now().toString().slice(-6)}`,
          code: `${prefix}-${list.length + 1}`,
          kind: locKind,
          name: cleanName,
          province: catalogDrawer.whProvince || '',
          ward: catalogDrawer.whWard || '',
          addressDetail: catalogDrawer.whAddr.trim(),
          address: composeFullAddress(catalogDrawer.whAddr, catalogDrawer.whWard, catalogDrawer.whProvince) || catalogDrawer.whAddr.trim(),
          manager: catalogDrawer.whMgr.trim(),
        };
        onUpdateCatalogs?.({ ...safeCatalogs, warehouses: [...list, item] });
      } else {
        const nextList = list.map((x) =>
          x.id === catalogDrawer.oldItem?.id
            ? {
                ...x,
                kind: locKind,
                name: cleanName,
                province: catalogDrawer.whProvince || '',
                ward: catalogDrawer.whWard || '',
                addressDetail: catalogDrawer.whAddr.trim(),
                address: composeFullAddress(catalogDrawer.whAddr, catalogDrawer.whWard, catalogDrawer.whProvince) || catalogDrawer.whAddr.trim(),
                manager: catalogDrawer.whMgr.trim(),
              }
            : x
        );
        onUpdateCatalogs?.({ ...safeCatalogs, warehouses: nextList });
      }
    }

    setCatalogDrawer((prev) => ({ ...prev, open: false }));
  };

  const handleConfirmCatalogDelete = () => {
    const p = confirmCatalogAction.payload;
    if (!p) return;
    if (confirmCatalogAction.type === 'reset') {
      onUpdateCatalogs?.(getDefaultCatalogs(selectedIndustryId || industryId, workspace));
      setActiveCatalogId(null);
      return;
    }
    const { categoryId, item } = p;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    if (categoryId === 'productCategories' || categoryId === 'units' || categoryId === 'incomeSources' || categoryId === 'salesChannels') {
      const list = Array.isArray(safeCatalogs[categoryId]) ? safeCatalogs[categoryId] : [];
      const prevArchived = Array.isArray(safeCatalogs.archivedCatalogItems)
        ? safeCatalogs.archivedCatalogItems
        : [];
      onUpdateCatalogs?.({
        ...safeCatalogs,
        [categoryId]: list.filter((x) => x !== item),
        archivedCatalogItems: [
          ...prevArchived,
          {
            categoryId,
            value: item,
            active: false,
            status: 'cancelled',
            deletedAt: nowIso,
            deletedAtMs: nowMs,
          },
        ],
      });
    } else if (categoryId === 'expenseCategories') {
      onUpdateCatalogs?.({
        ...safeCatalogs,
        expenseCategories: (safeCatalogs.expenseCategories || []).map((x) =>
          x.id === item.id
            ? { ...x, active: false, status: 'cancelled', deletedAt: nowIso, deletedAtMs: nowMs }
            : x
        ),
      });
    } else if (categoryId === 'paymentAccounts') {
      onUpdateCatalogs?.({
        ...safeCatalogs,
        paymentAccounts: (safeCatalogs.paymentAccounts || []).map((x) =>
          x.id === item.id
            ? { ...x, active: false, status: 'cancelled', deletedAt: nowIso, deletedAtMs: nowMs }
            : x
        ),
      });
    } else if (categoryId === 'warehouses') {
      onUpdateCatalogs?.({
        ...safeCatalogs,
        warehouses: (safeCatalogs.warehouses || []).map((x) =>
          x.id === item.id
            ? { ...x, active: false, status: 'cancelled', deletedAt: nowIso, deletedAtMs: nowMs }
            : x
        ),
      });
    }
  };

  const isActiveCatalogEntry = (entry) =>
    typeof entry === 'string' ||
    Boolean(
      entry &&
        entry.active !== false &&
        entry.status !== 'cancelled' &&
        !entry.deletedAt &&
        !entry.deletedAtMs
    );

  const renderCatalogDrillList = (catIds = [], allowReset = false) => {
    if (activeCatalogId && catIds.includes(activeCatalogId)) {
      const meta = CATALOG_GROUPS_META.find((c) => c.id === activeCatalogId) || CATALOG_GROUPS_META[0];
      const rawItems = Array.isArray(safeCatalogs[activeCatalogId]) ? safeCatalogs[activeCatalogId] : [];
      const items = rawItems.filter(isActiveCatalogEntry);
      const minOneRequired =
        activeCatalogId === 'productCategories' ||
        activeCatalogId === 'units' ||
        activeCatalogId === 'incomeSources' ||
        activeCatalogId === 'paymentAccounts' ||
        activeCatalogId === 'salesChannels' ||
        activeCatalogId === 'warehouses';

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveCatalogId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 hover:text-[var(--fdl-primary-text)] transition"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Quay lại nhóm danh mục ({meta.title})</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenCatalogAdd(activeCatalogId)}
              className="h-8 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm mới</span>
            </button>
          </div>

          {items.length === 0 ? (
            <div className="py-6 text-xs font-light text-slate-900">
              Chưa có mục nào trong {meta.title}. Bấm &ldquo;Thêm mới&rdquo; để tạo.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
              {items.map((item, idx) => {
                const isString = typeof item === 'string';
                const rowKey = isString ? `${item}-${idx}` : item.id || idx;
                const titleText = isString
                  ? item
                  : activeCatalogId === 'paymentAccounts'
                  ? item.label
                  : item.name;
                const canDelete = !minOneRequired || items.length > 1;

                return (
                  <div
                    key={rowKey}
                    className="py-2.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
                      {activeCatalogId === 'expenseCategories' && (
                        <span className={`w-2 h-2 rounded-full shrink-0 ${item.color || 'bg-slate-400'}`} />
                      )}
                      <span className="text-xs font-semibold text-slate-900 truncate">{titleText}</span>
                      {activeCatalogId === 'expenseCategories' && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = safeCatalogs.expenseCategories.map((x) =>
                              x.id === item.id ? { ...x, kind: x.kind === 'fixed' ? 'variable' : 'fixed' } : x
                            );
                            onUpdateCatalogs?.({ ...safeCatalogs, expenseCategories: next });
                          }}
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 hover:text-slate-900"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${item.kind === 'fixed' ? 'bg-indigo-500' : 'bg-amber-500'}`} />
                          <span>{item.kind === 'fixed' ? 'Định phí' : 'Biến phí'}</span>
                        </button>
                      )}
                      {activeCatalogId === 'paymentAccounts' && (
                        <span className="text-[11px] font-mono font-light text-slate-900">
                          {item.type === 'cash' ? 'Tiền mặt' : item.type === 'ewallet' ? 'Ví điện tử' : 'Chuyển khoản'}
                          {item.accountNo ? ` • ${item.accountNo}` : ''}
                        </span>
                      )}
                      {activeCatalogId === 'paymentAccounts' && item.isDefault && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                          <span>Mặc định</span>
                        </span>
                      )}
                      {activeCatalogId === 'warehouses' && (
                        <>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              resolveLocationKind(item) === 'branch'
                                ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {resolveLocationKind(item) === 'branch' ? 'Chi nhánh' : 'Kho hàng'}
                          </span>
                          <span className="text-[11px] font-light text-slate-900">
                            <span className="font-mono">{item.id}</span>
                            {item.manager ? ` • Phụ trách: ${item.manager}` : ''}
                            {item.address ? ` • ${item.address}` : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeCatalogId === 'paymentAccounts' && !item.isDefault && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = safeCatalogs.paymentAccounts.map((a) => ({
                              ...a,
                              isDefault: a.id === item.id,
                            }));
                            onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: next });
                          }}
                          className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                        >
                          Đặt mặc định
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenCatalogEdit(activeCatalogId, item)}
                        className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-medium inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Sửa</span>
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmCatalogAction({
                              open: true,
                              type: 'delete',
                              title: `Xóa "${titleText}"?`,
                              description: `Mục "${titleText}" sẽ bị xóa khỏi danh mục ${meta.title}. Dữ liệu chứng từ cũ vẫn được giữ nguyên.`,
                              confirmLabel: 'Xóa mục này',
                              payload: { categoryId: activeCatalogId, item },
                            })
                          }
                          title="Xóa"
                          className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
          {catIds.map((cid) => {
            const cat = CATALOG_GROUPS_META.find((c) => c.id === cid);
            if (!cat) return null;
            const rawItems = Array.isArray(safeCatalogs[cat.id]) ? safeCatalogs[cat.id] : [];
            const items = rawItems.filter(isActiveCatalogEntry);
            const countLabel = items.length > 0 ? `${items.length} ${cat.unitWord}` : `Chưa có ${cat.unitWord}`;
            return (
              <div
                key={cat.id}
                className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{cat.title}</div>
                  <div className="text-[11px] font-light text-slate-900 mt-0.5">{cat.description}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-medium text-slate-700 tabular-nums">{countLabel}</span>
                  <button
                    type="button"
                    onClick={() => setActiveCatalogId(cat.id)}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                  >
                    Tùy chỉnh
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {allowReset && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setConfirmCatalogAction({
                  open: true,
                  type: 'reset',
                  title: 'Khôi phục danh mục mặc định?',
                  description: `Toàn bộ danh mục chuẩn hóa của ngành "${resolvedIndustryName}" sẽ được đặt lại theo cấu hình chuẩn ban đầu.`,
                  confirmLabel: 'Khôi phục mặc định',
                  payload: { reset: true },
                })
              }
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Khôi phục danh mục mặc định
            </button>
          </div>
        )}
      </div>
    );
  };

  const [termsModalOpen, setTermsModalOpen] = useState(false);

  const storefrontUrl = useMemo(() => {
    if (!user || !isValidShopCode(shopCode)) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://filedilam.web.app';
    return `${origin}/?s=${shopCode.trim()}`;
  }, [user, shopCode]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Spoke Sub-Page Top Bar (ONLY shown when inside a Spoke, hidden during subscription checkout) */}
      {settingsTab !== 'hub' && !(settingsTab === 'subscription' && isSubscriptionCheckoutActive) && (
        <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
          <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveCatalogId(null);
                setIsSubscriptionCheckoutActive(false);
                setSettingsTab('hub');
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Quay lại thiết lập cửa hàng</span>
            </button>
            <span className="text-slate-300 select-none shrink-0">/</span>
            <h1 className="text-sm sm:text-base font-bold font-heading text-slate-900 truncate">
              {SPOKE_TITLES[settingsTab] || 'Thiết lập cửa hàng'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {saveStatus === 'saving' && (
              <span className="text-[11px] font-light text-slate-900 whitespace-nowrap">Đang lưu...</span>
            )}
            {saveStatus === 'saved' && (
              <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)] whitespace-nowrap">Đã lưu tự động</span>
            )}
            <button
              type="button"
              onClick={() =>
                typeof onOpenTour === 'function'
                  ? onOpenTour(`settings_${settingsTab}`)
                  : window.dispatchEvent(new CustomEvent('fdl:open-tour', { detail: { screen: `settings_${settingsTab}` } }))
              }
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className={`${
                settingsTab === 'subscription' ? 'hidden lg:inline-flex' : 'inline-flex'
              } h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 items-center justify-center transition shrink-0`}
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Scrollable Workspace Body (NO Secondary Settings Sidebar!) */}
      <div ref={scrollBodyRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-5">
        <div className="w-full pb-10 space-y-8">
          {saveStatus === 'error' && (
            <div className="border-l-2 border-rose-600 pl-3 py-0.5 text-xs font-medium text-rose-600">
              {saveErrorMsg}
            </div>
          )}

          {/* ==================== DEFAULT HUB VIEW (3-Column Grid x 14 Items) ==================== */}
          {settingsTab === 'hub' && (
            <div data-tour="settings-hub" className="space-y-14">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h1 className="text-lg font-bold font-heading text-slate-900">
                    Thiết lập cửa hàng
                  </h1>
                  <p className="text-xs font-light text-slate-900 mt-0.5">
                    Cấu hình toàn bộ thông tin cửa hàng, quy trình vận hành, thanh toán, mẫu in và bảo mật tại một nơi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    typeof onOpenTour === 'function'
                      ? onOpenTour('settings_hub')
                      : window.dispatchEvent(new CustomEvent('fdl:open-tour', { detail: { screen: 'settings_hub' } }))
                  }
                  title="Hướng dẫn nhanh"
                  aria-label="Hướng dẫn nhanh"
                  className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>

              {hubGroups.map((grp, idx) => (
                <section key={grp.title} className={idx > 0 ? 'space-y-4 border-t border-slate-100 pt-8' : 'space-y-4'}>
                  <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                    {grp.title}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-6">
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (item.action === 'account') {
                              onNavigateTab?.('account');
                              return;
                            }
                            setActiveCatalogId(null);
                            setSettingsTab(item.id);
                          }}
                          className="group flex items-center gap-3 text-left p-2.5 -m-2.5 rounded-xl hover:bg-slate-50/90 transition"
                        >
                          <div className="w-8 h-8 rounded-lg text-slate-600 group-hover:text-[var(--fdl-primary-text)] flex items-center justify-center shrink-0 transition">
                            <Icon className="w-4 h-4" strokeWidth={1.6} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold text-[var(--fdl-primary-text)] flex items-center gap-2">
                              <span className="truncate">{item.title}</span>
                              {item.hasDot && (
                                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* ==================== SPOKE 1: THÔNG TIN CỬA HÀNG ==================== */}
          {settingsTab === 'profile' && (
            <form id="fdl-settings-form" onSubmit={handleSave} className="space-y-10">
              {/* Logo + Link đăng nhập nhân viên đặt cạnh nhau (Item 19) */}
              <SpokeSection
                id="sec-profile-brand-link"
                title="Logo & Link cửa hàng"
                description="Logo hiển thị ở góc trái màn hình quản lý và trên hóa đơn in. Link cửa hàng giúp nhân viên mở đúng màn đăng nhập của cửa hàng."
              >
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        src={
                          logoUrl ||
                          `${String(import.meta?.env?.BASE_URL || '/').replace(/\/+$/, '')}/assets/logo.jpg`
                        }
                        alt="Logo cửa hàng"
                        onError={(e) => {
                          const fallback = `${String(import.meta?.env?.BASE_URL || '/').replace(/\/+$/, '')}/assets/logo.jpg`;
                          if (e.currentTarget.dataset.fallbackTried !== '1' && e.currentTarget.src !== fallback) {
                            e.currentTarget.dataset.fallbackTried = '1';
                            e.currentTarget.src = fallback;
                          }
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="text-xs font-medium text-slate-700">Ảnh đại diện / Logo cửa hàng</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5 text-slate-500" />
                          <span>Chọn ảnh Logo</span>
                          <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogoUrl('');
                              setLogoError('');
                              saveShopBrand({ shopName: shopName.trim(), logoUrl: '', themeId }, scope);
                              if (user?.uid && resolvedWsId && isValidShopCode(shopCode)) {
                                syncShopCodeMetadata(user, resolvedWsId, shopCode, {
                                  shopName: shopName.trim() || 'Cửa hàng của tôi',
                                  tagline: shopTagline.trim(),
                                  logoUrl: '',
                                  industry: selectedIndustryId,
                                  businessTypes: selectedBusinessTypes,
                                }).catch(() => {});
                              }
                            }}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Gỡ logo</span>
                          </button>
                        )}
                      </div>
                      {logoError && (
                        <div className="border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs text-rose-600">
                          {logoError}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Link cửa hàng
                    </label>
                    {user && isValidShopCode(shopCode) ? (
                      <div className="h-9 pl-3 pr-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-900 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Link2 className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
                          <span className="truncate">{storefrontUrl}</span>
                        </span>
                        <button
                          type="button"
                          title={slugCopied ? 'Đã sao chép link' : 'Sao chép link cửa hàng'}
                          aria-label="Sao chép link cửa hàng"
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(storefrontUrl)
                              .then(() => {
                                setSlugCopied(true);
                                setTimeout(() => setSlugCopied(false), 2000);
                              })
                              .catch(() => {});
                          }}
                          className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
                        >
                          {slugCopied ? (
                            <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                          )}
                        </button>
                      </div>
                    ) : !user ? (
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Đăng nhập tài khoản Chủ cửa hàng để nhận link cửa hàng cho nhân viên
                      </div>
                    ) : (
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Đang khởi tạo link cửa hàng...
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div className="space-y-1">
                        <div className="text-[11px] font-light text-slate-900">Mã cửa hàng</div>
                        <div className="h-9 pl-3 pr-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono font-semibold text-slate-900 flex items-center justify-between gap-1.5">
                          <span className="truncate">
                            {isValidShopCode(shopCode) ? shopCode.trim() : 'Chưa cấp'}
                          </span>
                          {isValidShopCode(shopCode) && (
                            <button
                              type="button"
                              title={shopCodeCopied ? 'Đã sao chép' : 'Sao chép mã cửa hàng'}
                              aria-label="Sao chép mã cửa hàng"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(shopCode.trim())
                                  .then(() => {
                                    setShopCodeCopied(true);
                                    setTimeout(() => setShopCodeCopied(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                              className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
                            >
                              {shopCodeCopied ? (
                                <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                              ) : (
                                <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-[11px] font-light text-slate-900">Mã Chủ cửa hàng</div>
                        <div className="h-9 pl-3 pr-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono font-semibold text-slate-900 flex items-center justify-between gap-1.5">
                          <span className="truncate">{ownerDisplayCode || 'Chưa cấp'}</span>
                          {ownerDisplayCode && (
                            <button
                              type="button"
                              title={ownerCodeCopied ? 'Đã sao chép' : 'Sao chép mã Chủ cửa hàng'}
                              aria-label="Sao chép mã Chủ cửa hàng"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(ownerDisplayCode)
                                  .then(() => {
                                    setOwnerCodeCopied(true);
                                    setTimeout(() => setOwnerCodeCopied(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                              className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
                            >
                              {ownerCodeCopied ? (
                                <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                              ) : (
                                <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </SpokeSection>

              {/* Thông tin cửa hàng & Địa chỉ 2 cấp (Item 17) */}
              <SpokeSection
                id="sec-profile-general"
                title="Thông tin cửa hàng & Liên hệ"
                description="Hiển thị trên đầu trang quản trị, hóa đơn bán hàng và phiếu thu chi."
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tên cửa hàng</label>
                    <input
                      type="text"
                      value={shopName}
                      onChange={(e) => {
                        const v = e.target.value;
                        const cleanName = v.trim() || 'Cửa hàng của tôi';
                        setShopName(v);
                        try {
                          localStorage.setItem(sk('fdl_pos_shop_name'), cleanName);
                        } catch {}
                        const nextBrandPayload = {
                          shopName: cleanName,
                          tagline: shopTagline.trim(),
                          ownerName: ownerName.trim(),
                          legalEntityType,
                          legalName: legalName.trim(),
                          taxCode: taxCode.trim(),
                          fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
                          businessType,
                          customIndustryName: customIndustryName.trim(),
                          province: province.trim(),
                          ward: ward.trim(),
                          notifyEmail: notifyEmail.trim(),
                          logoUrl,
                          phone: shopPhone.trim(),
                          address: shopAddress.trim(),
                          receiptFooter: receiptFooter.trim(),
                          receiptWifi: receiptWifi.trim(),
                          themeId,
                          secondaryThemeId,
                          tertiaryThemeId,
                          posShowImages,
                        };
                        saveShopBrand(nextBrandPayload, scope);
                        onBrandChange?.(nextBrandPayload);
                        if (typeof onWorkspaceUpdate === 'function') {
                          onWorkspaceUpdate({
                            shopName: cleanName,
                            name: cleanName,
                          });
                        }
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Dòng mô tả phụ</label>
                    <input
                      type="text"
                      value={shopTagline}
                      onChange={(e) => {
                        const v = e.target.value;
                        setShopTagline(v);
                        const nextBrandPayload = {
                          shopName: shopName.trim() || 'Cửa hàng của tôi',
                          tagline: v.trim(),
                          logoUrl,
                          phone: shopPhone.trim(),
                          province: province.trim(),
                          ward: ward.trim(),
                          address: shopAddress.trim(),
                          receiptFooter: receiptFooter.trim(),
                          receiptWifi: receiptWifi.trim(),
                          themeId,
                          secondaryThemeId,
                          tertiaryThemeId,
                          posShowImages,
                        };
                        saveShopBrand(nextBrandPayload, scope);
                        onBrandChange?.(nextBrandPayload);
                        onWorkspaceUpdate?.({ tagline: v.trim() });
                      }}
                      placeholder="VD: Cà phê rang xay & Bánh ngọt"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="settings-shop-phone"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Số điện thoại / Hotline <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="settings-shop-phone"
                      type="tel"
                      value={shopPhone}
                      onChange={(e) => {
                        const v = e.target.value;
                        setShopPhone(v);
                        setShopPhoneError(validateShopPhone(v));
                      }}
                      onBlur={(e) => setShopPhoneError(validateShopPhone(e.target.value))}
                      placeholder="VD: 0938 134 576"
                      className={`w-full h-9 px-3 rounded-lg border text-base md:text-xs font-mono text-slate-900 focus:outline-none ${
                        shopPhoneError
                          ? 'border-rose-500 focus:border-rose-600'
                          : 'border-slate-200 focus:border-[var(--fdl-primary)]'
                      }`}
                    />
                    <p className="text-[11px] font-light text-slate-900 mt-1">
                      Hiển thị trên hóa đơn &amp; phiếu giao hàng; dùng hỗ trợ khôi phục tài khoản
                    </p>
                    {shopPhoneError && (
                      <div
                        role="alert"
                        className="border-l-2 border-rose-600 pl-2.5 py-0.5 mt-1 text-xs font-medium text-rose-600"
                      >
                        {shopPhoneError}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Email nhận thông báo &amp; báo cáo</label>
                    <input
                      type="email"
                      value={notifyEmail}
                      onChange={(e) => setNotifyEmail(e.target.value)}
                      placeholder="chushop@gmail.com"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tỉnh / Thành phố</label>
                    <SearchableAddressSelect
                      value={province}
                      options={provincesLevel2}
                      placeholder="Chọn Tỉnh / Thành phố..."
                      searchPlaceholder="Tìm nhanh Tỉnh / Thành phố..."
                      allowCustom
                      onChange={handleProvinceChange}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phường / Xã</label>
                    <SearchableAddressSelect
                      value={ward}
                      options={availableWards}
                      placeholder={
                        availableWards.length > 0 ? 'Chọn Phường / Xã...' : 'Chưa có danh sách Phường / Xã'
                      }
                      searchPlaceholder="Tìm nhanh Phường / Xã..."
                      emptyLabel="Không tìm thấy Phường / Xã phù hợp."
                      allowClear
                      allowCustom
                      clearLabel="Bỏ chọn Phường / Xã"
                      onChange={setWard}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Địa chỉ cửa hàng (Số nhà, tên đường)
                    </label>
                    <input
                      type="text"
                      value={shopAddress}
                      onChange={(e) => setShopAddress(e.target.value)}
                      placeholder="VD: 123 Nguyễn Trãi"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              </SpokeSection>

              {/* Ngành nghề kinh doanh */}
              <SpokeSection
                id="sec-profile-industry"
                title="Ngành nghề kinh doanh"
                description="Chọn đúng ngành để áp dụng thuật ngữ, dữ liệu gợi ý & mẫu in phù hợp với cửa hàng (mọi cửa hàng đều mở đủ Bán hàng, Kho BOM và Dịch vụ)."
              >
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">Ngành cụ thể</label>
                    <IndustryPicker
                      value={selectedIndustryId}
                      customName={draftCustomIndustryName}
                      visibleIndustryIds={visibleIndustryIds}
                      disabled={isIndustryLocked}
                      onChange={handleIndustryPickerChange}
                      onCustomNameChange={(val) => {
                        setDraftCustomIndustryName(val);
                        if (selectedIndustryId === 'custom') {
                          setCustomIndustryName(val);
                        }
                      }}
                    />
                  </div>
                </div>
              </SpokeSection>

              {/* Pháp lý & Thuế + Điều khoản */}
              <SpokeSection
                id="sec-profile-legal"
                title="Thông tin pháp lý & Thuế"
                description="Thông tin người đại diện, mã số thuế và điều khoản sử dụng dịch vụ."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Loại hình pháp lý</label>
                      <SaasSelect
                        size="md"
                        value={legalEntityType}
                        onChange={setLegalEntityType}
                        placeholder="Chọn loại hình pháp lý"
                        options={[
                          { value: '', label: 'Chưa thiết lập' },
                          { value: 'individual', label: 'Cá nhân kinh doanh' },
                          { value: 'hkd', label: 'Hộ kinh doanh' },
                          { value: 'dntn', label: 'DNTN' },
                          { value: 'tnhh_mtv', label: 'Công ty TNHH MTV' },
                          { value: 'tnhh', label: 'Công ty TNHH' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Tên pháp lý / Hộ kinh doanh / Công ty</label>
                      <input
                        type="text"
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                        placeholder="VD: Hộ kinh doanh Cà Phê Hoa Cúc"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Chủ sở hữu / Người đại diện</label>
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Loại hình kinh doanh (Thuế)</label>
                      <SaasSelect
                        size="md"
                        value={businessType}
                        onChange={setBusinessType}
                        options={[
                          { value: 'hkd_revenue', label: 'HKD tính thuế theo % doanh thu' },
                          { value: 'hkd_declared', label: 'Hộ kinh doanh kê khai' },
                          { value: 'enterprise', label: 'Doanh nghiệp (VAT)' },
                          { value: 'individual', label: 'Cá nhân kinh doanh' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Mã số thuế</label>
                      <input
                        type="text"
                        value={taxCode}
                        onChange={(e) => setTaxCode(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Năm tài chính</label>
                      <input
                        type="number"
                        value={fiscalYear}
                        onChange={(e) => setFiscalYear(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-4 pt-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setTermsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline"
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      <span>Điều khoản sử dụng dịch vụ</span>
                    </button>
                  </div>
                </div>
              </SpokeSection>

              {/* Gói dịch vụ & 7 hạn mức đang dùng (VI.17) */}
              <SpokeSection
                id="sec-profile-usage"
                title="Gói dịch vụ & Hạn mức đang dùng"
                description="Theo dõi 7 chỉ số sử dụng thực tế trong tháng và gia hạn nhanh chỉ với 1 chạm."
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-sm font-bold font-heading text-slate-900">
                        Gói {getTierDisplayName(normTier)}
                      </span>
                      {expiryMeta.kind === 'lifetime' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fdl-primary-text)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                          <span>{expiryMeta.label}</span>
                        </span>
                      ) : expiryMeta.kind === 'unlimited' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                          <span>
                            {/không giới hạn/i.test(expiryMeta.label || '')
                              ? normTier === 'free'
                                ? 'Đang sử dụng'
                                : 'Đang hoạt động'
                              : expiryMeta.label}
                          </span>
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                            expiryMeta.kind === 'danger' || expiryMeta.kind === 'expired'
                              ? 'text-rose-700'
                              : expiryMeta.kind === 'warn'
                              ? 'text-amber-700'
                              : 'text-[var(--fdl-primary-text)]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              expiryMeta.kind === 'danger' || expiryMeta.kind === 'expired'
                                ? 'bg-rose-600'
                                : expiryMeta.kind === 'warn'
                                ? 'bg-amber-500'
                                : 'bg-[var(--fdl-primary)]'
                            }`}
                          />
                          <span>
                            {expiryMeta.label}
                            {expiryMeta.dateStr ? ` • Hết hạn ${expiryMeta.dateStr}` : ''}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {canOneClickRenew && (
                        <button
                          type="button"
                          onClick={() => {
                            setUpgradeTarget((prev) => ({
                              planId: `renew_${rawBaseEntitlementTier}_${defaultRenewCycle}`,
                              seq: prev.seq + 1,
                              autoCheckout: true,
                              renewMode: true,
                            }));
                            setSettingsTab('subscription');
                          }}
                          className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
                        >
                          Gia hạn ngay 1 chạm
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setUpgradeTarget((prev) => ({
                            planId: '',
                            seq: prev.seq,
                            autoCheckout: false,
                            renewMode: false,
                          }));
                          setSettingsTab('subscription');
                        }}
                        className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                      >
                        Xem gói &amp; Nâng cấp
                      </button>
                    </div>
                  </div>

                  {expiryMeta.isExpiringSoon && (
                    <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                      <strong className="font-semibold text-amber-700">Sắp hết hạn gói:</strong>{' '}
                      {expiryMeta.label}
                      {expiryMeta.dateStr ? ` (${expiryMeta.dateStr})` : ''}. Gia hạn sớm để cộng dồn ngày sử dụng còn lại.
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {profileUsageMeters.map((m) => {
                      const isUnlimited = m.max === -1;
                      const barColor =
                        !isUnlimited && m.isExhausted
                          ? 'bg-rose-500'
                          : !isUnlimited && m.isWarning
                          ? 'bg-amber-500'
                          : 'bg-[var(--fdl-primary)]';
                      const fullNote = String(m.extraNote || '')
                        .replace(/\bNV\b/g, 'Nhân viên')
                        .replace(/\bTK\b/g, 'tài khoản');
                      return (
                        <div key={m.key} className="py-2.5 flex items-center justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-xs font-medium text-slate-900">{m.label}</div>
                            {fullNote && (
                              <div className="text-[11px] font-light text-slate-900 leading-snug">{fullNote}</div>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className={`text-xs font-semibold tabular-nums whitespace-nowrap ${
                                !isUnlimited && m.isExhausted
                                  ? 'text-rose-600'
                                  : !isUnlimited && m.isWarning
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {m.used.toLocaleString('vi-VN')} / {isUnlimited ? '∞' : m.max.toLocaleString('vi-VN')}
                            </span>
                            <div className="w-24 sm:w-32 h-1.5 rounded-sm bg-slate-100 overflow-hidden shrink-0">
                              <div className={`h-full rounded-sm transition-all ${barColor}`} style={{ width: `${m.pct}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </SpokeSection>
            </form>
          )}

          {/* ==================== SPOKE 2: GIAO DIỆN & CHỦ ĐỀ (ONLY Palette & Preview — Item 19) ==================== */}
          {settingsTab === 'theme' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-theme-colors"
                title="Bảng màu thương hiệu"
                description="Chọn màu chủ đạo cho nút thao tác, thanh điều hướng và màu phối dùng trên biểu đồ báo cáo."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {COLOR_PAIR_PRESETS.map((pair) => {
                      const p1 = getShopTheme(pair.primary).primary;
                      const p2 = getShopTheme(pair.secondary).primary;
                      const p3 = getShopTheme(pair.tertiary || 'teal').primary;
                      const activePair =
                        themeId === pair.primary &&
                        secondaryThemeId === pair.secondary &&
                        tertiaryThemeId === (pair.tertiary || 'teal');
                      return (
                        <button
                          key={pair.id}
                          type="button"
                          onClick={() => handleSelectColorPair(pair)}
                          className={`inline-flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition ${
                            activePair
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900 font-semibold'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p1 }} />
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p2 }} />
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p3 }} />
                          </span>
                          <span className="truncate">{pair.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 3 ô Màu 1 / Màu 2 / Màu 3 tách riêng bên dưới lưới gợi ý */}
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { slot: 1, label: 'Màu 1', themeObj: activeTheme },
                      { slot: 2, label: 'Màu 2', themeObj: secondaryTheme },
                      { slot: 3, label: 'Màu 3', themeObj: tertiaryTheme },
                    ].map((s) => {
                      const isEditing = editingColorSlot === s.slot;
                      return (
                        <button
                          key={s.slot}
                          type="button"
                          onClick={() => setEditingColorSlot(s.slot)}
                          className={`px-3 py-2 rounded-lg border text-left flex items-center gap-2.5 transition ${
                            isEditing
                              ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                            style={{ backgroundColor: s.themeObj.primary }}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold truncate">{s.label}</span>
                            <span className="block text-[11px] font-light text-slate-600 truncate">
                              {s.themeObj.name}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                      <span
                        className="w-4 h-4 rounded-full border border-black/10 shrink-0"
                        style={{ backgroundColor: slotTheme.primary }}
                      />
                      <span>
                        <strong className="text-slate-900">{slotTheme.name}</strong>
                        <span className="text-slate-500 ml-1.5">({currentFamilyObj.name})</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                          style={{ backgroundColor: slotTheme.primary }}
                        />
                        <input
                          type="text"
                          value={
                            editingColorSlot === 3
                              ? tertiaryHexInput
                              : editingColorSlot === 2
                              ? secondaryHexInput
                              : hexInput
                          }
                          onChange={(e) => handleHexChange(e.target.value)}
                          maxLength={7}
                          placeholder="#0F766E"
                          aria-label="Mã màu HEX"
                          className="w-[66px] font-mono text-xs font-semibold text-slate-800 uppercase focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowColorCustom((v) => !v)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                      >
                        {showColorCustom ? 'Thu gọn bảng màu' : 'Tùy chỉnh sắc độ'}
                      </button>
                    </div>
                  </div>

                  {showColorCustom && (
                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      {/* Hàng 1 (Mẹ): chấm tròn họ màu nằm ngang */}
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                        {COLOR_FAMILIES.map((fam) => {
                          const isFamSelected = slotFamily === fam.id;
                          return (
                            <button
                              key={fam.id}
                              type="button"
                              title={fam.name}
                              onClick={() => {
                                if (editingColorSlot === 3) setActiveTertiaryFamily(fam.id);
                                else if (editingColorSlot === 2) setActiveSecondaryFamily(fam.id);
                                else setActiveColorFamily(fam.id);
                                const alreadyInFam = fam.shades.some((s) => s.id === slotThemeId);
                                if (!alreadyInFam && fam.shades[1]) {
                                  handleSelectTheme(fam.shades[1].id, editingColorSlot);
                                }
                              }}
                              className={`w-6 h-6 rounded-full shrink-0 transition ${
                                isFamSelected ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: fam.dot }}
                            />
                          );
                        })}
                      </div>

                      {/* Hàng 2 (Con): chấm tròn sắc độ nằm ngang */}
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                        {currentFamilyObj.shades.map((sh) => {
                          const selected = slotThemeId === sh.id;
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              title={`${sh.name} (${sh.primary.toUpperCase()})`}
                              onClick={() => handleSelectTheme(sh.id, editingColorSlot)}
                              className={`w-7 h-7 rounded-full shrink-0 transition relative ${
                                selected ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'hover:opacity-90'
                              }`}
                              style={{ backgroundColor: sh.primary }}
                            >
                              {selected && (
                                <span className="absolute inset-0 flex items-center justify-center">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white shadow-xs" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-theme-preview"
                title="Xem trước đa thành phần"
                description="Kiểm tra độ tương phản giữa nút hành động chính, nhãn nổi bật và biểu đồ tài chính."
              >
                <div className="space-y-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="h-8 px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center"
                      style={{ backgroundColor: activeTheme.primary }}
                    >
                      Màu 1
                    </span>
                    <span
                      className="h-8 px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center"
                      style={{ backgroundColor: secondaryTheme.primary }}
                    >
                      Màu 2
                    </span>
                    <span
                      className="h-8 px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center"
                      style={{ backgroundColor: tertiaryTheme.primary }}
                    >
                      Màu 3
                    </span>
                    <span
                      className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center border"
                      style={{
                        backgroundColor: '#ffffff',
                        color: activeTheme.text,
                        borderColor: activeTheme.border,
                      }}
                    >
                      Chữ nhấn (Màu 1)
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-3 items-end h-36 pt-3 border-b border-slate-200 pb-2">
                    {[
                      { label: 'Tổng thu', h: '88%', color: activeTheme.primary, val: '2.32tr' },
                      { label: 'Chuyển khoản', h: '52%', color: activeTheme.primary, val: '800k' },
                      { label: 'Thu khác', h: '40%', color: secondaryTheme.primary, val: '936k' },
                      { label: 'Đã chi', h: '30%', color: secondaryTheme.primary, val: '-420k' },
                      { label: 'Tiền lời', h: '76%', color: tertiaryTheme.primary, val: '1.90tr' },
                    ].map((b) => (
                      <div key={b.label} className="flex flex-col items-center justify-end h-full gap-1">
                        <span className="text-[11px] font-bold text-slate-700 tabular-nums">{b.val}</span>
                        <div className="w-full max-w-[32px] rounded-none" style={{ height: b.h, backgroundColor: b.color }} />
                        <span className="text-[11px] text-slate-500 truncate max-w-full">{b.label}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-4 flex-wrap text-[11px] font-light text-slate-900">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeTheme.primary }} />
                      <span>Màu 1 ({activeTheme.name})</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: secondaryTheme.primary }} />
                      <span>Màu 2 ({secondaryTheme.name})</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: tertiaryTheme.primary }} />
                      <span>Màu 3 ({tertiaryTheme.name})</span>
                    </span>
                  </div>
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 3: QUẢN LÝ CHI NHÁNH ==================== */}
          {settingsTab === 'branches' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-branches-list"
                title="Danh sách chi nhánh & Kho hàng"
                description={`Đang dùng ${effectiveBranchesCount} / ${maxBranchesLabel} chi nhánh và ${effectiveWarehousesCount} / ${maxWarehousesLabel} kho hàng theo gói hiện tại.`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    {((maxBranchesLimit !== -1 && effectiveBranchesCount >= maxBranchesLimit) ||
                      (maxWarehousesLimit !== -1 && effectiveWarehousesCount >= maxWarehousesLimit)) ? (
                      <div className="border-l-2 border-amber-500 pl-3 py-0.5 text-xs text-slate-900">
                        <span>Đã chạm hạn mức gói hiện tại. </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsTab('subscription');
                          }}
                          className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                        >
                          Mở rộng thêm chi nhánh / kho tại Gói dịch vụ &amp; Hạn mức
                        </button>
                      </div>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCatalogAdd('warehouses')}
                      className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Thêm chi nhánh / kho</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {(safeCatalogs.warehouses || []).filter(isActiveCatalogEntry).map((wh, _idx, activeWhList) => {
                      const locKind = resolveLocationKind(wh);
                      return (
                      <div key={wh.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-slate-900">{wh.name}</span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                locKind === 'branch'
                                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {locKind === 'branch' ? 'Chi nhánh' : 'Kho hàng'}
                            </span>
                          </div>
                          <div className="text-[11px] font-light text-slate-900 mt-0.5">
                            <span className="font-mono">{wh.id}</span>
                            {wh.manager ? ` • Phụ trách: ${wh.manager}` : ''}
                            {wh.address ? ` • ${wh.address}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenCatalogEdit('warehouses', wh)}
                            className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Sửa</span>
                          </button>
                          {activeWhList.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmCatalogAction({
                                  open: true,
                                  type: 'delete',
                                  title: `Xóa "${wh.name}"?`,
                                  description: `${locKind === 'branch' ? 'Chi nhánh' : 'Kho hàng'} "${wh.name}" sẽ bị gỡ khỏi danh sách. Lịch sử phiếu kho cũ vẫn được giữ nguyên.`,
                                  confirmLabel: locKind === 'branch' ? 'Xóa chi nhánh' : 'Xóa kho hàng',
                                  payload: { categoryId: 'warehouses', item: wh },
                                })
                              }
                              className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 4: LỊCH SỬ CẬP NHẬT (Item 18) ==================== */}
          {settingsTab === 'updates' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-updates-status"
                title="Phiên bản & Trạng thái cập nhật"
                description="Hệ thống tự động đồng bộ bản cập nhật mới nhất mà không làm mất dữ liệu bán hàng hay tồn kho."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-1">
                      <div className="text-xs font-light text-slate-900">Phiên bản đang chạy</div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums">
                        Core {versionInfo?.latestCoreVer || 'v2.0.0'}
                        {selectedIndustryId !== 'core'
                          ? ` • ${resolvedIndustryName} ${versionInfo?.latestIndVer || ''}`
                          : ''}
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        {versionInfo?.latestRelease?.releasedAtLabel
                          ? `Phát hành: ${versionInfo.latestRelease.releasedAtLabel}`
                          : 'Tự động đồng bộ mới nhất • Giữ nguyên 100% dữ liệu cũ'}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs font-light text-slate-900">Trạng thái phát hành</div>
                      <div className="flex items-center gap-3 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                            versionInfo?.hasUpdate ? 'text-[var(--fdl-primary-text)]' : 'text-slate-900'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              versionInfo?.hasUpdate ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                            }`}
                          />
                          <span>{versionInfo?.hasUpdate ? 'Có bản mới' : 'Đã cập nhật'}</span>
                        </span>
                        {versionInfo?.hasUpdate && (
                          <button
                            type="button"
                            onClick={() => onApplyUpdate?.()}
                            className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                          >
                            Đã xem bản mới
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-updates-notes"
                title={`Chi tiết phiên bản ${
                  versionInfo?.latestRelease?.version ||
                  (selectedIndustryId !== 'core' ? versionInfo?.latestIndVer : versionInfo?.latestCoreVer) ||
                  'v2.0.0'
                }`}
                description="Tổng hợp các cải tiến mới nhất đã áp dụng cho cửa hàng."
              >
                <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                  {versionInfo?.latestRelease?.notes ||
                    '• Link đăng nhập mã ngẫu nhiên 10 ký tự ?s= và tạo lại mã mới ngay trong Thiết lập.\n• Quản lý SĐT và đổi / cấp lại mật khẩu nhân viên trực tiếp tại Hồ sơ nhân sự.\n• Mở đủ 3 loại hình Thương mại / Sản xuất / Dịch vụ cho mọi ngành mà không phát sinh phụ phí.\n• Bảo toàn 100% đơn hàng, sản phẩm, công nợ và sổ thu chi hiện có.'}
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 5: THIẾT LẬP HÀNG HÓA & ĐƠN VỊ ==================== */}
          {settingsTab === 'catalogs' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-catalogs-ops"
                title="Định lượng BOM & Cảnh báo tồn kho"
                description="Cấu hình trừ nguyên liệu tự động khi bán món và hiển thị quầy POS."
              >
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">
                        Tự động trừ nguyên vật liệu theo định lượng (BOM)
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        Khi bán món có gắn công thức, hệ thống tự trừ tồn nguyên liệu tương ứng
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enableBomDeduct}
                      aria-label="Tự động trừ nguyên vật liệu theo định lượng BOM"
                      onClick={() => setEnableBomDeduct((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        enableBomDeduct ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          enableBomDeduct ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Ngưỡng cảnh báo sắp hết hàng mặc định</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Tự động đưa sản phẩm vào danh sách cần nhập khi tồn bằng hoặc thấp hơn mức này
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={defaultMinStock}
                      onChange={(e) => setDefaultMinStock(e.target.value)}
                      className="w-28 h-9 px-3 rounded-lg border border-slate-200 text-xs text-right tabular-nums text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)] shrink-0"
                    />
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Hiển thị ảnh sản phẩm trên quầy POS</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Tắt nếu muốn danh sách món hiển thị gọn hơn trên màn hình nhỏ
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={posShowImages}
                      aria-label="Hiển thị ảnh sản phẩm trên quầy POS"
                      onClick={() => setPosShowImages((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        posShowImages ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          posShowImages ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-catalogs-lists"
                title="Đơn vị tính & Nhóm sản phẩm"
                description="Tùy chỉnh danh mục hàng hóa và đơn vị bán/nhập kho cho cửa hàng."
              >
                {renderCatalogDrillList(['productCategories', 'units'], true)}
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 6: THIẾT LẬP ĐƠN HÀNG & CA LÀM ==================== */}
          {settingsTab === 'orders_shifts' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-orders-rules"
                title="Đơn hàng, Tiền tố & Ca làm việc"
                description="Kiểm soát quy tắc đánh mã đơn, thời gian giao dịch và quy trình mở/chốt ca của thu ngân."
              >
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Tiền tố mã hóa đơn bán tại quầy</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Tiền tố 2–6 ký tự đứng trước mã đơn sinh mới tại quầy POS
                      </div>
                    </div>
                    <input
                      type="text"
                      maxLength={6}
                      value={orderPrefix}
                      onChange={(e) => setOrderPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="POS"
                      className="w-28 h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)] shrink-0"
                    />
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Khóa sửa giờ giao dịch trên hóa đơn</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Giờ tạo đơn lấy tự động theo thời gian thực máy chủ, tránh chỉnh lùi ngày giờ
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lockOrderEditTime}
                      aria-label="Khóa sửa giờ giao dịch"
                      onClick={() => setLockOrderEditTime((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        lockOrderEditTime ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          lockOrderEditTime ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Bật quy trình Mở ca &amp; Chốt ca kiểm két</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Thu ngân mở ca đầu ngày, đếm tiền mặt thực tế và bàn giao cuối ca ngay tại POS
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enableShiftClosing}
                      aria-label="Bật quy trình Mở ca và Chốt ca"
                      onClick={() => setEnableShiftClosing((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        enableShiftClosing ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          enableShiftClosing ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Bắt buộc mở ca trước khi thu tiền POS</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Chặn xác nhận thanh toán tại POS khi chưa mở ca và tự động mở hộp thoại khai tiền đầu két
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={requireOpenShiftBeforePos}
                      aria-label="Bắt buộc mở ca trước khi thu tiền POS"
                      onClick={() => setRequireOpenShiftBeforePos((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        requireOpenShiftBeforePos ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          requireOpenShiftBeforePos ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {!isSpaIndustry && (
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900">Bật quy trình Bếp / Bar &amp; Tách gộp bàn</div>
                        <div className="text-[11px] font-light text-slate-900">
                          Hiển thị chọn bàn, sơ đồ bàn, tách/gộp bàn và màn hình Bếp / Bar
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enableKitchenFlow}
                        aria-label="Bật quy trình Bếp / Bar và Tách gộp bàn"
                        onClick={() => {
                          const next = !enableKitchenFlow;
                          const synced = syncModulesAndPosToggles(
                            enabledModules,
                            { ...posFeatureToggles, enableKitchenFlow: next },
                            activeSettingsPreset,
                            { changedToggleKey: 'enableKitchenFlow' }
                          );
                          setEnableKitchenFlow(next);
                          setPosFeatureToggles(synced.posFeatureToggles);
                          setEnabledModules(synced.enabledModules);
                        }}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          enableKitchenFlow ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            enableKitchenFlow ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {!isSpaIndustry && enableKitchenFlow && (
                    <div className="py-3.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900">
                          Tự động mở in phiếu bếp khi thanh toán
                        </div>
                        <div className="text-[11px] font-light text-slate-900">
                          Khi hoàn tất thanh toán tại quầy POS, tự động tạo phiếu bếp và mở khung in phiếu chế biến
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={kitchenAutoPrintOnCheckout}
                        aria-label="Tự động mở in phiếu bếp khi thanh toán"
                        onClick={() => setKitchenAutoPrintOnCheckout((v) => !v)}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          kitchenAutoPrintOnCheckout ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            kitchenAutoPrintOnCheckout ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">
                        Chế độ Buffet &amp; Đếm giờ theo bàn
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        Hiển thị thiết lập vé Buffet và đồng hồ đếm ngược thời gian dùng bữa tại quầy POS
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={buffetMode}
                      aria-label="Chế độ Buffet và Đếm giờ theo bàn"
                      onClick={() => setBuffetMode((v) => !v)}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        buffetMode ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          buffetMode ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Đơn vị tiền tệ</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Đơn vị hiển thị giá bán, công nợ và báo cáo doanh thu
                      </div>
                    </div>
                    <div className="w-52 shrink-0">
                      <SaasSelect
                        size="md"
                        value={currency}
                        onChange={setCurrency}
                        options={[
                          { value: 'VND', label: 'VNĐ (Việt Nam Đồng)' },
                          { value: 'USD', label: 'USD (Đô la Mỹ)' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Múi giờ hoạt động</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Áp dụng cho thời gian lập hóa đơn, chốt ca và nhật ký hệ thống
                      </div>
                    </div>
                    <div className="w-52 shrink-0">
                      <SaasSelect
                        size="md"
                        value={timezone}
                        onChange={setTimezone}
                        options={[
                          { value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh (GMT+7)' },
                          { value: 'Asia/Bangkok', label: 'Asia/Bangkok (GMT+7)' },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-orders-shift-templates"
                title="Khung ca làm việc"
                description="Thêm, sửa hoặc xóa các khung ca (Ca Sáng, Ca Chiều, Ca Tối...) để áp dụng đồng bộ cho Mở ca POS, Bếp / Bar và Xếp lịch ca nhân sự."
              >
                <div className="space-y-4">
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {shiftTemplates.map((tpl) => {
                      const isEditing = editingShiftTplId === tpl.id;
                      if (isEditing) {
                        return (
                          <div key={tpl.id} className="py-3 space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <div className="sm:col-span-6">
                                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                  Tên khung ca *
                                </label>
                                <input
                                  type="text"
                                  value={editShiftTplName}
                                  onChange={(e) => setEditShiftTplName(e.target.value)}
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                  Giờ bắt đầu
                                </label>
                                <input
                                  type="time"
                                  value={editShiftTplStart}
                                  onChange={(e) => setEditShiftTplStart(e.target.value)}
                                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                  Giờ kết thúc
                                </label>
                                <input
                                  type="time"
                                  value={editShiftTplEnd}
                                  onChange={(e) => setEditShiftTplEnd(e.target.value)}
                                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!editShiftTplName.trim()}
                                onClick={() => {
                                  const cleanName = editShiftTplName.trim();
                                  if (!cleanName) return;
                                  const startVal = String(editShiftTplStart || '').trim();
                                  const endVal = String(editShiftTplEnd || '').trim();
                                  setShiftTemplates((prev) =>
                                    normalizeShiftTemplates(
                                      prev.map((item) =>
                                        item.id === tpl.id
                                          ? {
                                              ...item,
                                              name: cleanName,
                                              startTime: startVal,
                                              endTime: endVal,
                                            }
                                          : item
                                      )
                                    )
                                  );
                                  setEditingShiftTplId('');
                                }}
                                className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition"
                              >
                                Lưu khung ca
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingShiftTplId('')}
                                className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                              >
                                Hủy
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div key={tpl.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="text-xs font-semibold text-slate-900">{tpl.name}</div>
                            <div className="text-[11px] font-mono font-light text-slate-900">
                              {tpl.startTime && tpl.endTime ? `${tpl.startTime} – ${tpl.endTime}` : tpl.label}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Sửa khung ca ${tpl.name}`}
                              onClick={() => {
                                setEditingShiftTplId(tpl.id);
                                setEditShiftTplName(tpl.name);
                                setEditShiftTplStart(tpl.startTime || '08:00');
                                setEditShiftTplEnd(tpl.endTime || '14:00');
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={shiftTemplates.length <= 1}
                              aria-label={`Xóa khung ca ${tpl.name}`}
                              onClick={() => {
                                if (shiftTemplates.length <= 1) return;
                                setConfirmDeleteShiftTpl(tpl);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Tên khung ca mới
                      </label>
                      <input
                        type="text"
                        value={newShiftTplName}
                        onChange={(e) => setNewShiftTplName(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Bắt đầu
                      </label>
                      <input
                        type="time"
                        value={newShiftTplStart}
                        onChange={(e) => setNewShiftTplStart(e.target.value)}
                        className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Kết thúc
                      </label>
                      <input
                        type="time"
                        value={newShiftTplEnd}
                        onChange={(e) => setNewShiftTplEnd(e.target.value)}
                        className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        disabled={!newShiftTplName.trim()}
                        onClick={() => {
                          const cleanName = newShiftTplName.trim();
                          if (!cleanName) return;
                          const nextTpl = {
                            id: `SHF_T${Date.now().toString().slice(-5)}`,
                            name: cleanName,
                            startTime: String(newShiftTplStart || '').trim(),
                            endTime: String(newShiftTplEnd || '').trim(),
                          };
                          setShiftTemplates((prev) => normalizeShiftTemplates([...prev, nextTpl]));
                          setNewShiftTplName('');
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm khung ca</span>
                      </button>
                    </div>
                  </div>
                </div>
              </SpokeSection>

              {(() => {
                const resolvedMatrixPos = resolveIndustryPosFeatures(activeSettingsPreset, workspace);
                const showTableAreasSection =
                  Boolean(posFeatureToggles?.tableServiceMode) ||
                  Boolean(resolvedMatrixPos?.tableServiceMode) ||
                  enabledModules.includes('table_kds_qr') ||
                  Boolean(enableKitchenFlow) ||
                  Boolean(posFeatureToggles?.enableSpotMap);
                if (!showTableAreasSection) return null;
                const spotLower = spotLabels.spotNoun.toLowerCase();
                const allQrSpots = tableAreas.flatMap((a) =>
                  (Array.isArray(a.tables) ? a.tables : []).map((tName) => ({
                    zone: a.name,
                    name: tName,
                  }))
                );
                const activeQrSpotName =
                  (selectedQrSpot && allQrSpots.some((s) => s.name === selectedQrSpot)
                    ? selectedQrSpot
                    : allQrSpots[0]?.name) || `${spotLabels.spotNoun} 01`;
                const qrScopeCode = shopCode || resolvedWsId || 'demo';
                const activeQrUrl = `https://filedilam.web.app/?s=${encodeURIComponent(qrScopeCode)}&table=${encodeURIComponent(activeQrSpotName)}`;
                const activeQrImg = buildQrSvgDataUrl(activeQrUrl, { size: 132, margin: 2 });

                const handleDownloadSpotQr = () => {
                  if (typeof document === 'undefined' || !activeQrImg) return;
                  const a = document.createElement('a');
                  a.href = activeQrImg;
                  a.download = `QR_${activeQrSpotName.replace(/\s+/g, '_')}.svg`;
                  a.click();
                };

                const handlePrintAllQrSheet = () => {
                  if (typeof window === 'undefined') return;
                  const list =
                    allQrSpots.length > 0
                      ? allQrSpots
                      : [{ zone: spotLabels.areaHeadingFallback, name: `${spotLabels.spotNoun} 01` }];
                  const cardsHtml = list
                    .map((item) => {
                      const itemUrl = `https://filedilam.web.app/?s=${encodeURIComponent(qrScopeCode)}&table=${encodeURIComponent(item.name)}`;
                      const itemSvg = buildQrSvgDataUrl(itemUrl, { size: 140, margin: 2 });
                      const safeName = String(item.name || '').replace(/[<>&"]/g, '');
                      const safeZone = String(item.zone || '').replace(/[<>&"]/g, '');
                      const safeShop = String(shopName || 'Cửa hàng').replace(/[<>&"]/g, '');
                      return `<div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;text-align:center;break-inside:avoid;"><div style="font-size:11px;color:#475569;">${safeShop}</div><div style="font-size:15px;font-weight:700;margin:4px 0 8px;color:#0f172a;">${safeName}</div><img src="${itemSvg}" alt="${safeName}" style="width:132px;height:132px;margin:0 auto;display:block;" /><div style="font-size:11px;color:#475569;margin-top:6px;">${safeZone} • Quét QR gọi món</div></div>`;
                    })
                    .join('');
                  const w = window.open('', '_blank', 'width=820,height=720');
                  if (!w) return;
                  w.document.write(
                    `<!doctype html><html><head><meta charset="utf-8" /><title>Bảng mã QR Menu</title><style>body{font-family:Inter,Arial,sans-serif;padding:20px;margin:0;}@media print{@page{margin:10mm;}}</style></head><body><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;">${cardsHtml}</div></body></html>`
                  );
                  w.document.close();
                  w.focus();
                  setTimeout(() => w.print(), 250);
                };

                return (
                <SpokeSection
                  id="sec-orders-table-areas"
                  title={`Khu vực & Danh sách ${spotLower}`}
                  description={`Khai báo khu vực, tên ${spotLower} và tải / in mã QR Menu để hiển thị trên ${spotLabels.mapLabel.toLowerCase()} tại quầy POS.`}
                >
                  <div className="space-y-4">
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                      {tableAreas.map((area) => {
                        const isEditing = editingAreaId === area.id;
                        if (isEditing) {
                          return (
                            <div key={area.id} className="py-3 space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <div className="sm:col-span-4">
                                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                    Tên khu vực *
                                  </label>
                                  <input
                                    type="text"
                                    value={editAreaName}
                                    onChange={(e) => setEditAreaName(e.target.value)}
                                    placeholder="VD: Tầng trệt"
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                                  />
                                </div>
                                <div className="sm:col-span-8">
                                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                    Danh sách {spotLower} cách nhau bằng dấu phẩy
                                  </label>
                                  <input
                                    type="text"
                                    value={editAreaTablesText}
                                    onChange={(e) => setEditAreaTablesText(e.target.value)}
                                    placeholder={
                                      spotLabels.spotNoun === 'Giường'
                                        ? 'Giường 01, Giường 02, Phòng VIP'
                                        : spotLabels.spotNoun === 'Phòng'
                                        ? 'Phòng 101, Phòng 102, VIP 01'
                                        : 'Bàn 01, Bàn 02, Bàn 03'
                                    }
                                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const cleanName = editAreaName.trim();
                                    if (!cleanName) return;
                                    const nextTables = parseTableNamesText(editAreaTablesText);
                                    setTableAreas((prev) =>
                                      prev.map((a) =>
                                        a.id === area.id ? { ...a, name: cleanName, tables: nextTables } : a
                                      )
                                    );
                                    setEditingAreaId('');
                                  }}
                                  className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition"
                                >
                                  Lưu khu vực
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingAreaId('')}
                                  className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                                >
                                  Hủy
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div key={area.id} className="py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-slate-900">{area.name}</span>
                                <span className="text-[11px] font-light text-slate-900 tabular-nums">
                                  {area.tables.length} {spotLower}
                                </span>
                              </div>
                              <div className="text-[11px] font-light text-slate-900 leading-relaxed break-words">
                                {area.tables.length > 0
                                  ? area.tables.join(', ')
                                  : `Chưa có ${spotLower} nào trong khu vực này`}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                aria-label={`Sửa khu vực ${area.name}`}
                                onClick={() => {
                                  setEditingAreaId(area.id);
                                  setEditAreaName(area.name);
                                  setEditAreaTablesText(area.tables.join(', '));
                                }}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Xóa khu vực ${area.name}`}
                                onClick={() => {
                                  if (area.tables.length > 0) {
                                    setConfirmDeleteArea(area);
                                  } else {
                                    setTableAreas((prev) => prev.filter((a) => a.id !== area.id));
                                  }
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                      {tableAreas.length === 0 && (
                        <div className="py-4 text-xs font-light text-slate-900">
                          Chưa có khu vực {spotLower} nào. Thêm khu vực mới bên dưới để sử dụng {spotLabels.mapLabel.toLowerCase()} tại POS.
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Tên khu vực mới
                        </label>
                        <input
                          type="text"
                          value={newAreaName}
                          onChange={(e) => setNewAreaName(e.target.value)}
                          placeholder={
                            spotLabels.spotNoun === 'Giường'
                              ? 'VD: Phòng VIP, Tầng 2'
                              : spotLabels.spotNoun === 'Phòng'
                              ? 'VD: Tầng 1, Tầng 2'
                              : 'VD: Sân vườn, Tầng 2'
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Tên các {spotLower} cách nhau bằng dấu phẩy
                        </label>
                        <input
                          type="text"
                          value={newAreaTablesText}
                          onChange={(e) => setNewAreaTablesText(e.target.value)}
                          placeholder={
                            spotLabels.spotNoun === 'Giường'
                              ? 'Giường 01, Giường 02, Phòng VIP'
                              : spotLabels.spotNoun === 'Phòng'
                              ? 'Phòng 101, Phòng 102, VIP 01'
                              : 'Bàn 13, Bàn 14, VIP 01'
                          }
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={!newAreaName.trim()}
                          onClick={() => {
                            const cleanName = newAreaName.trim();
                            if (!cleanName) return;
                            const nextArea = {
                              id: `AREA-${Date.now().toString().slice(-6)}`,
                              name: cleanName,
                              tables: parseTableNamesText(newAreaTablesText),
                            };
                            setTableAreas((prev) => [...prev, nextArea]);
                            setNewAreaName('');
                            setNewAreaTablesText('');
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm khu vực</span>
                        </button>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={activeQrImg}
                          alt={`QR Menu ${activeQrSpotName}`}
                          className="w-20 h-20 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                        />
                        <div className="min-w-0 space-y-1.5">
                          <div className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                            <QrCode className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
                            <span>QR Menu tại {spotLower}: {activeQrSpotName}</span>
                          </div>
                          <div className="w-52 max-w-full">
                            <SaasSelect
                              size="sm"
                              value={activeQrSpotName}
                              onChange={setSelectedQrSpot}
                              options={(allQrSpots.length > 0
                                ? allQrSpots
                                : [{ zone: spotLabels.areaHeadingFallback, name: `${spotLabels.spotNoun} 01` }]
                              ).map((s) => ({
                                value: s.name,
                                label: `${s.name} (${s.zone})`,
                              }))}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={handleDownloadSpotQr}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Tải mã QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={handlePrintAllQrSheet}
                          className="h-9 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In bảng QR tất cả {spotLower}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </SpokeSection>
                );
              })()}

              <SpokeSection
                id="sec-hybrid-modules"
                title="Bật / Tắt 12 Module Nghiệp vụ (Mô hình lai)"
                description="Kích hoạt hoặc tắt từng module nghiệp vụ chuyên biệt theo mô hình kinh doanh thực tế của cửa hàng."
              >
                <div className="space-y-3">
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {CORE_12_MODULES.map((mod) => {
                      const isEnabled = enabledModules.includes(mod.id);
                      const modTitle = getModuleDisplayLabel(mod.id, activeSettingsPreset);
                      return (
                        <div key={mod.id} className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">{modTitle}</div>
                            <div className="text-[11px] font-light text-slate-900">{mod.description}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isEnabled}
                            aria-label={modTitle}
                            onClick={() => handleToggleHybridModule(mod.id)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              isEnabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                isEnabled ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const defaultToggles = resolveIndustryPosFeatures(activeSettingsPreset, null);
                        const synced = syncModulesAndPosToggles(
                          activeSettingsPreset?.modules || [],
                          defaultToggles,
                          activeSettingsPreset
                        );
                        setEnabledModules(synced.enabledModules);
                        setPosFeatureToggles(synced.posFeatureToggles);
                        setEnableKitchenFlow(Boolean(synced.posFeatureToggles.enableKitchenFlow));
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                    >
                      Khôi phục 12 module theo ngành
                    </button>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-orders-pos-features"
                title="Tính năng đặc thù tại quầy POS"
                description="Bật hoặc tắt các nghiệp vụ chuyên biệt theo mô hình kinh doanh để giữ màn hình thu ngân gọn gàng."
              >
                <div className="space-y-3">
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {POS_SPECIAL_FEATURE_ITEMS.map((item) => {
                      const enabled = Boolean(posFeatureToggles?.[item.key]);
                      return (
                        <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">{item.title}</div>
                            <div className="text-[11px] font-light text-slate-900">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={item.title}
                            onClick={() => handleTogglePosSpecialFeature(item.key)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              enabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                enabled ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                    {isSpaIndustry && (
                      <div className="py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900">Sơ đồ giường &amp; Phòng dịch vụ</div>
                          <div className="text-[11px] font-light text-slate-900">
                            Hiển thị chọn giường, phòng dịch vụ và sơ đồ giường ngay tại quầy POS
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(posFeatureToggles?.enableSpotMap)}
                          aria-label="Sơ đồ giường và Phòng dịch vụ"
                          onClick={() => handleTogglePosSpecialFeature('enableSpotMap')}
                          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            posFeatureToggles?.enableSpotMap ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              posFeatureToggles?.enableSpotMap ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        const defaults = resolveIndustryPosFeatures(activeSettingsPreset, null);
                        const synced = syncModulesAndPosToggles(
                          enabledModules,
                          defaults,
                          activeSettingsPreset,
                          { changedToggleKey: 'enableKitchenFlow' }
                        );
                        setPosFeatureToggles(synced.posFeatureToggles);
                        setEnabledModules(synced.enabledModules);
                        setEnableKitchenFlow(Boolean(synced.posFeatureToggles.enableKitchenFlow));
                      }}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                    >
                      Khôi phục mặc định theo ngành
                    </button>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-orders-channels"
                title="Kênh bán hàng nội bộ"
                description="Quản lý nhãn nguồn đơn tự định nghĩa tại cửa hàng (Tại quán, Mang đi, Giao tận nơi, Đặt lịch, Online...)."
              >
                {renderCatalogDrillList(['salesChannels'], false)}
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 6B: KẾT NỐI VẬN CHUYỂN (ĐVVC MẶC ĐỊNH, VTP, GHN, GHTK, J&T) ==================== */}
          {settingsTab === 'shipping' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-shipping-default"
                title="Đối tác giao hàng mặc định của cửa hàng"
                description="Chọn đơn vị vận chuyển ưu tiên để tự động điền sẵn trên POS Bán giao hàng, Đơn hàng mới và mẫu Xuất Excel ĐVVC."
              >
                <div className="space-y-3">
                  <div className="max-w-md">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Đơn vị vận chuyển mặc định
                    </label>
                    <SaasSelect
                      size="md"
                      value={defaultCarrier}
                      onChange={(val) => {
                        setDefaultCarrier(val);
                        onWorkspaceUpdate?.({ defaultCarrier: val });
                      }}
                      options={DEFAULT_CARRIER_OPTIONS.map((opt) => ({
                        value: opt.id,
                        label: opt.label,
                      }))}
                    />
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-shipping-vtp"
                title="Viettel Post — Xuất Excel chuẩn 22 cột (SCN)"
                description="Tạm ẩn kết nối API Token Viettel Post để đảm bảo ổn định. Cửa hàng xuất file Excel chuẩn 22 cột tải lên cổng Viettel Post và nhập tay mã vận đơn khi cần."
              >
                <div className="space-y-3">
                  <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-light text-slate-900 leading-relaxed">
                    Chọn mặc định <strong className="font-semibold">Viettel Post</strong> ở mục trên, sau đó vào{' '}
                    <strong className="font-semibold">Bán hàng &amp; Vận đơn &gt; Xuất Excel ĐVVC</strong> để tải mẫu chuẩn 22 cột (<span className="font-mono font-semibold">SCN</span>) và nhập mã vận đơn thủ công trên từng đơn.
                  </div>
                  {typeof onNavigateTab === 'function' && (
                    <div>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('orders')}
                        className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                      >
                        Mở Đơn hàng để Xuất Excel Viettel Post
                      </button>
                    </div>
                  )}
                </div>
              </SpokeSection>

              <form onSubmit={handleSaveGhnConfig}>
                <SpokeSection
                  id="sec-shipping-ghn"
                  title="Giao Hàng Nhanh (GHN)"
                  description="Kết nối Token API & ShopID GHN để đẩy đơn hàng nhẹ / hàng nặng trực tiếp, đồng bộ trạng thái và đối soát COD tự động."
                >
                  {!user || isDemoMode ? (
                    <div className="space-y-3">
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Vui lòng đăng nhập bằng tài khoản Chủ cửa hàng thật để kết nối API GHN.
                      </div>
                      <TokenGuidePanel carrier="ghn" connected={false} />
                    </div>
                  ) : effectiveRoleMode !== 'owner' ? (
                    <div className="space-y-4">
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Chỉ <strong className="font-semibold">Chủ cửa hàng</strong> mới có quyền cập nhật hoặc ngắt kết nối API Token GHN.
                      </div>
                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">Trạng thái kết nối</span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <span className={`w-2 h-2 rounded-full ${ghnConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'}`} />
                            <span>{ghnLoading ? 'Đang kiểm tra...' : ghnConnected ? 'Đã kết nối' : 'Chưa kết nối'}</span>
                          </span>
                        </div>
                        {ghnConnected && (
                          <>
                            <div className="py-2.5 flex items-center justify-between gap-3">
                              <span className="font-light text-slate-900">ShopID mặc định</span>
                              <span className="font-medium text-slate-900">
                                {ghnShopName ? `${ghnShopName} (${ghnShopId})` : ghnShopId || 'Chưa chọn'}
                              </span>
                            </div>
                            <div className="py-2.5 flex items-center justify-between gap-3">
                              <span className="font-light text-slate-900">Loại hàng mặc định</span>
                              <span className="font-medium text-slate-900">
                                {Number(ghnServiceTypeId) === 5 ? 'Hàng nặng' : 'Hàng nhẹ / Chuẩn'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-100">
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <span className={`w-2 h-2 rounded-full ${ghnConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'}`} />
                          <span>{ghnLoading ? 'Đang kiểm tra kết nối...' : ghnConnected ? 'Đã kết nối GHN' : 'Chưa kết nối GHN'}</span>
                        </div>
                        {ghnConnected && ghnTokenMasked && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono font-semibold text-slate-700">
                            Token: {ghnTokenMasked}
                          </span>
                        )}
                      </div>

                      {ghnFeedback.text && (
                        <div
                          className={`border-l-2 pl-3 py-1 text-xs font-medium ${
                            ghnFeedback.tone === 'err'
                              ? 'border-rose-600 text-rose-600'
                              : 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                          }`}
                        >
                          {ghnFeedback.text}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label htmlFor="ghn-api-token" className="block text-xs font-medium text-slate-700">
                          {ghnConnected ? 'Cập nhật Token API GHN mới' : 'Token API GHN *'}
                        </label>
                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                          <div className="relative flex-1 min-w-0 w-full">
                            <input
                              id="ghn-api-token"
                              type={ghnShowToken ? 'text' : 'password'}
                              autoComplete="off"
                              value={ghnTokenInput}
                              onChange={(e) => setGhnTokenInput(e.target.value)}
                              placeholder={ghnConnected ? 'Nhập token mới nếu muốn thay thế...' : 'Dán Token API lấy từ khachhang.ghn.vn...'}
                              className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                            />
                            <button
                              type="button"
                              onClick={() => setGhnShowToken((v) => !v)}
                              aria-label={ghnShowToken ? 'Ẩn Token GHN' : 'Hiện Token GHN'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            >
                              {ghnShowToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <button
                            type="submit"
                            disabled={ghnSaving}
                            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition"
                          >
                            {ghnSaving ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra Token'}
                          </button>
                        </div>
                      </div>

                      <TokenGuidePanel carrier="ghn" connected={ghnConnected} />

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-xs font-medium text-slate-700">ShopID mặc định</label>
                            {ghnConnected && (
                              <button
                                type="button"
                                disabled={ghnRefreshingStores}
                                onClick={handleRefreshGhnStores}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline disabled:opacity-50"
                              >
                                <RefreshCw className={`w-3 h-3 ${ghnRefreshingStores ? 'animate-spin' : ''}`} />
                                <span>Làm mới ShopID</span>
                              </button>
                            )}
                          </div>
                          <SaasSelect
                            size="md"
                            value={ghnShopId}
                            onChange={setGhnShopId}
                            placeholder={ghnShops.length ? 'Chọn ShopID GHN...' : 'Chưa có danh sách Shop'}
                            options={
                              ghnShops.length > 0
                                ? ghnShops.map((st) => ({
                                    value: String(st.shopId || ''),
                                    label: `${st.name || 'Shop'} (${st.shopId})${st.address ? ` — ${st.address}` : ''}`,
                                  }))
                                : [{ value: '', label: 'Kết nối Token để tải ShopID' }]
                            }
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Loại hàng mặc định</label>
                          <SaasSelect
                            size="md"
                            value={ghnServiceTypeId}
                            onChange={setGhnServiceTypeId}
                            options={[
                              { value: '2', label: 'Hàng nhẹ / Chuẩn' },
                              { value: '5', label: 'Hàng nặng' },
                            ]}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Yêu cầu xem hàng</label>
                          <SaasSelect
                            size="md"
                            value={ghnRequiredNote}
                            onChange={setGhnRequiredNote}
                            options={[
                              { value: 'CHOXEMHANGKHONGTHU', label: 'Cho xem, không thử' },
                              { value: 'CHOTHUHANG', label: 'Cho thử hàng' },
                              { value: 'KHONGCHOXEMHANG', label: 'Không cho xem hàng' },
                            ]}
                          />
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">
                              Tự động đối soát COD GHN về Sổ quỹ
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              Khi GHN báo giao thành công (delivered), tự động ghi phiếu thu vào Sổ Thu – Chi
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ghnAutoSyncCod}
                            aria-label="Tự động đối soát COD GHN về Sổ quỹ"
                            onClick={() => setGhnAutoSyncCod((v) => !v)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              ghnAutoSyncCod ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                ghnAutoSyncCod ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {ghnConnected && ghnWebhookUrl && (
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-700">
                            Webhook URL nhận trạng thái tự động từ GHN
                          </label>
                          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <input
                              type="text"
                              readOnly
                              value={ghnWebhookUrl}
                              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(ghnWebhookUrl)
                                  .then(() => {
                                    setGhnWebhookCopied(true);
                                    setTimeout(() => setGhnWebhookCopied(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              <span>{ghnWebhookCopied ? 'Đã chép' : 'Chép URL'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {ghnConnected && (
                        <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                          <button
                            type="submit"
                            disabled={ghnSaving}
                            className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                          >
                            {ghnSaving ? 'Đang lưu...' : 'Lưu thay đổi cấu hình'}
                          </button>
                          <button
                            type="button"
                            disabled={ghnDisconnecting}
                            onClick={() => setConfirmDisconnectGhn(true)}
                            className="h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Ngắt kết nối</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </SpokeSection>
              </form>

              <form onSubmit={handleSaveGhtkConfig}>
                <SpokeSection
                  id="sec-shipping-ghtk"
                  title="Giao Hàng Tiết Kiệm (GHTK)"
                  description="Kết nối Token API GHTK và chọn Kho lấy hàng mặc định để đẩy đơn 1 chạm, theo dõi hành trình và đối soát COD."
                >
                  {!user || isDemoMode ? (
                    <div className="space-y-3">
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Vui lòng đăng nhập bằng tài khoản Chủ cửa hàng thật để kết nối API GHTK.
                      </div>
                      <TokenGuidePanel carrier="ghtk" connected={false} />
                    </div>
                  ) : effectiveRoleMode !== 'owner' ? (
                    <div className="space-y-4">
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Chỉ <strong className="font-semibold">Chủ cửa hàng</strong> mới có quyền cập nhật hoặc ngắt kết nối API Token GHTK.
                      </div>
                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">Trạng thái kết nối</span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <span className={`w-2 h-2 rounded-full ${ghtkConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'}`} />
                            <span>{ghtkLoading ? 'Đang kiểm tra...' : ghtkConnected ? 'Đã kết nối' : 'Chưa kết nối'}</span>
                          </span>
                        </div>
                        {ghtkConnected && (
                          <>
                            <div className="py-2.5 flex items-center justify-between gap-3">
                              <span className="font-light text-slate-900">Kho lấy hàng mặc định</span>
                              <span className="font-medium text-slate-900">{ghtkDefaultPickName || 'Chưa chọn'}</span>
                            </div>
                            <div className="py-2.5 flex items-center justify-between gap-3">
                              <span className="font-light text-slate-900">Vận chuyển mặc định</span>
                              <span className="font-medium text-slate-900">
                                {ghtkDefaultTransport === 'fly' ? 'Đường bay' : 'Đường bộ'}
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-100">
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <span className={`w-2 h-2 rounded-full ${ghtkConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'}`} />
                          <span>{ghtkLoading ? 'Đang kiểm tra kết nối...' : ghtkConnected ? 'Đã kết nối GHTK' : 'Chưa kết nối GHTK'}</span>
                        </div>
                        {ghtkConnected && ghtkTokenMasked && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono font-semibold text-slate-700">
                            Token: {ghtkTokenMasked}
                          </span>
                        )}
                      </div>

                      {ghtkFeedback.text && (
                        <div
                          className={`border-l-2 pl-3 py-1 text-xs font-medium ${
                            ghtkFeedback.tone === 'err'
                              ? 'border-rose-600 text-rose-600'
                              : 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                          }`}
                        >
                          {ghtkFeedback.text}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label htmlFor="ghtk-api-token" className="block text-xs font-medium text-slate-700">
                          {ghtkConnected ? 'Cập nhật Token API GHTK mới' : 'Token API GHTK *'}
                        </label>
                        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                          <div className="relative flex-1 min-w-0 w-full">
                            <input
                              id="ghtk-api-token"
                              type={ghtkShowToken ? 'text' : 'password'}
                              autoComplete="off"
                              value={ghtkTokenInput}
                              onChange={(e) => setGhtkTokenInput(e.target.value)}
                              placeholder={ghtkConnected ? 'Nhập token mới nếu muốn thay thế...' : 'Dán Token API lấy từ khachhang.giaohangtietkiem.vn...'}
                              className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                            />
                            <button
                              type="button"
                              onClick={() => setGhtkShowToken((v) => !v)}
                              aria-label={ghtkShowToken ? 'Ẩn Token GHTK' : 'Hiện Token GHTK'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            >
                              {ghtkShowToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          <button
                            type="submit"
                            disabled={ghtkSaving}
                            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition"
                          >
                            {ghtkSaving ? 'Đang kiểm tra...' : 'Lưu & Kiểm tra Token'}
                          </button>
                        </div>
                      </div>

                      <TokenGuidePanel carrier="ghtk" connected={ghtkConnected} />

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label className="block text-xs font-medium text-slate-700">Kho lấy hàng mặc định</label>
                            {ghtkConnected && (
                              <button
                                type="button"
                                disabled={ghtkRefreshingStores}
                                onClick={handleRefreshGhtkStores}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline disabled:opacity-50"
                              >
                                <RefreshCw className={`w-3 h-3 ${ghtkRefreshingStores ? 'animate-spin' : ''}`} />
                                <span>Làm mới kho lấy hàng</span>
                              </button>
                            )}
                          </div>
                          <SaasSelect
                            size="md"
                            value={ghtkDefaultPickId}
                            onChange={setGhtkDefaultPickId}
                            placeholder={ghtkPickupAddresses.length ? 'Chọn kho lấy hàng...' : 'Chưa có danh sách kho'}
                            options={
                              ghtkPickupAddresses.length > 0
                                ? ghtkPickupAddresses.map((st) => ({
                                    value: String(st.pickAddressId || ''),
                                    label: `${st.pickName || st.pickAddressId}${st.pickAddress ? ` — ${st.pickAddress}` : ''}`,
                                  }))
                                : [{ value: '', label: 'Kết nối Token để tải kho lấy hàng' }]
                            }
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Hình thức vận chuyển</label>
                          <SaasSelect
                            size="md"
                            value={ghtkDefaultTransport}
                            onChange={setGhtkDefaultTransport}
                            options={[
                              { value: 'road', label: 'Đường bộ (Tiêu chuẩn)' },
                              { value: 'fly', label: 'Đường bay (Nhanh)' },
                            ]}
                          />
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">
                              Tự động đối soát COD GHTK về Sổ quỹ
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              Khi GHTK báo giao thành công / đã đối soát (mã 5, 6), tự động ghi phiếu thu vào Sổ Thu – Chi
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={ghtkAutoSyncCod}
                            aria-label="Tự động đối soát COD GHTK về Sổ quỹ"
                            onClick={() => setGhtkAutoSyncCod((v) => !v)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              ghtkAutoSyncCod ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                ghtkAutoSyncCod ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {ghtkConnected && ghtkWebhookUrl && (
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-700">
                            Webhook URL nhận trạng thái tự động từ GHTK
                          </label>
                          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <input
                              type="text"
                              readOnly
                              value={ghtkWebhookUrl}
                              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(ghtkWebhookUrl)
                                  .then(() => {
                                    setGhtkWebhookCopied(true);
                                    setTimeout(() => setGhtkWebhookCopied(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-500" />
                              <span>{ghtkWebhookCopied ? 'Đã chép' : 'Chép URL'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {ghtkConnected && (
                        <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                          <button
                            type="submit"
                            disabled={ghtkSaving}
                            className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                          >
                            {ghtkSaving ? 'Đang lưu...' : 'Lưu thay đổi cấu hình'}
                          </button>
                          <button
                            type="button"
                            disabled={ghtkDisconnecting}
                            onClick={() => setConfirmDisconnectGhtk(true)}
                            className="h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Ngắt kết nối</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </SpokeSection>
              </form>

              <form onSubmit={handleSaveFoodAppConfig}>
                <SpokeSection
                  id="sec-shipping-foodapp"
                  title="Sàn Food App (GrabFood & ShopeeFood)"
                  description="Kết nối API hoặc Webhook từ GrabFood / ShopeeFood để tự động đẩy đơn về Đơn hàng và mở in tách tem 50x30."
                >
                  {!user || isDemoMode ? (
                    <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                      Vui lòng đăng nhập bằng tài khoản Chủ cửa hàng thật để kết nối Sàn Food App (GrabFood &amp; ShopeeFood).
                    </div>
                  ) : effectiveRoleMode !== 'owner' ? (
                    <div className="space-y-4">
                      <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                        Chỉ <strong className="font-semibold">Chủ cửa hàng</strong> mới có quyền cập nhật hoặc ngắt kết nối API GrabFood / ShopeeFood.
                      </div>
                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">Trạng thái kết nối</span>
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <span
                              className={`w-2 h-2 rounded-full ${
                                foodAppConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                              }`}
                            />
                            <span>{foodAppConnected ? 'Đã kết nối' : 'Chưa kết nối'}</span>
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">GrabFood</span>
                          <span className="font-medium text-slate-900">
                            {workspace?.foodAppSettings?.grabConnected ? 'Đang bật' : 'Chưa bật'}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">ShopeeFood</span>
                          <span className="font-medium text-slate-900">
                            {workspace?.foodAppSettings?.shopeeConnected ? 'Đang bật' : 'Chưa bật'}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">Tự động mở in tách tem 50x30</span>
                          <span className="font-medium text-slate-900">
                            {workspace?.foodAppSettings?.autoPrintLabels ? 'Đang bật' : 'Đang tắt'}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-900">Tự động mở in hóa đơn</span>
                          <span className="font-medium text-slate-900">
                            {workspace?.foodAppSettings?.autoPrintReceipt ? 'Đang bật' : 'Đang tắt'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-100">
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              foodAppConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'
                            }`}
                          />
                          <span>
                            {foodAppLoading
                              ? 'Đang kiểm tra kết nối...'
                              : foodAppConnected
                              ? 'Đã kết nối Sàn Food App'
                              : 'Chưa kết nối Sàn Food App'}
                          </span>
                        </div>
                        {(foodAppHasGrabSecret || foodAppHasShopeeKey) && (
                          <div className="flex items-center gap-2 flex-wrap">
                            {foodAppHasGrabSecret && foodAppGrabSecretMasked && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono font-semibold text-slate-700">
                                Grab: {foodAppGrabSecretMasked}
                              </span>
                            )}
                            {foodAppHasShopeeKey && foodAppShopeeKeyMasked && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono font-semibold text-slate-700">
                                Shopee: {foodAppShopeeKeyMasked}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {foodAppFeedback.text && (
                        <div
                          className={`border-l-2 pl-3 py-1 text-xs font-medium ${
                            foodAppFeedback.tone === 'err'
                              ? 'border-rose-600 text-rose-600'
                              : 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                          }`}
                        >
                          {foodAppFeedback.text}
                        </div>
                      )}

                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                        <div className="py-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900">Kết nối GrabFood</div>
                              <div className="text-[11px] font-light text-slate-900">
                                Nhập thông tin GrabFood Partner API hoặc bật để nhận đơn qua Webhook
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={foodAppGrabEnabled}
                              aria-label="Kết nối GrabFood"
                              onClick={() => setFoodAppGrabEnabled((v) => !v)}
                              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                foodAppGrabEnabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                  foodAppGrabEnabled ? 'translate-x-5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>

                          {foodAppGrabEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                              <div>
                                <label htmlFor="foodapp-grab-merchant" className="block text-xs font-medium text-slate-700 mb-1">
                                  Merchant ID GrabFood
                                </label>
                                <input
                                  id="foodapp-grab-merchant"
                                  type="text"
                                  autoComplete="off"
                                  value={foodAppGrabMerchantId}
                                  onChange={(e) => setFoodAppGrabMerchantId(e.target.value)}
                                  placeholder="VD: 1-C34X..."
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div>
                                <label htmlFor="foodapp-grab-client" className="block text-xs font-medium text-slate-700 mb-1">
                                  Client ID GrabFood
                                </label>
                                <input
                                  id="foodapp-grab-client"
                                  type="text"
                                  autoComplete="off"
                                  value={foodAppGrabClientId}
                                  onChange={(e) => setFoodAppGrabClientId(e.target.value)}
                                  placeholder="Client ID từ Grab Portal"
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div>
                                <label htmlFor="foodapp-grab-secret" className="block text-xs font-medium text-slate-700 mb-1">
                                  Client Secret GrabFood
                                </label>
                                <div className="relative">
                                  <input
                                    id="foodapp-grab-secret"
                                    type={foodAppShowGrabSecret ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={foodAppGrabClientSecret}
                                    onChange={(e) => setFoodAppGrabClientSecret(e.target.value)}
                                    placeholder={
                                      foodAppHasGrabSecret && foodAppGrabSecretMasked
                                        ? `Đã lưu (${foodAppGrabSecretMasked})`
                                        : 'Nhập Client Secret...'
                                    }
                                    className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setFoodAppShowGrabSecret((v) => !v)}
                                    aria-label={foodAppShowGrabSecret ? 'Ẩn Client Secret' : 'Hiện Client Secret'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                  >
                                    {foodAppShowGrabSecret ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="py-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900">Kết nối ShopeeFood</div>
                              <div className="text-[11px] font-light text-slate-900">
                                Nhập App ID, Shop ID và Partner Key từ ShopeeFood Open Platform
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={foodAppShopeeEnabled}
                              aria-label="Kết nối ShopeeFood"
                              onClick={() => setFoodAppShopeeEnabled((v) => !v)}
                              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                foodAppShopeeEnabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                  foodAppShopeeEnabled ? 'translate-x-5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>

                          {foodAppShopeeEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                              <div>
                                <label htmlFor="foodapp-shopee-app" className="block text-xs font-medium text-slate-700 mb-1">
                                  App ID ShopeeFood
                                </label>
                                <input
                                  id="foodapp-shopee-app"
                                  type="text"
                                  autoComplete="off"
                                  value={foodAppShopeeAppId}
                                  onChange={(e) => setFoodAppShopeeAppId(e.target.value)}
                                  placeholder="VD: 100234..."
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div>
                                <label htmlFor="foodapp-shopee-shop" className="block text-xs font-medium text-slate-700 mb-1">
                                  Shop ID ShopeeFood
                                </label>
                                <input
                                  id="foodapp-shopee-shop"
                                  type="text"
                                  autoComplete="off"
                                  value={foodAppShopeeShopId}
                                  onChange={(e) => setFoodAppShopeeShopId(e.target.value)}
                                  placeholder="Mã quán ShopeeFood"
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                                />
                              </div>
                              <div>
                                <label htmlFor="foodapp-shopee-key" className="block text-xs font-medium text-slate-700 mb-1">
                                  Partner Key ShopeeFood
                                </label>
                                <div className="relative">
                                  <input
                                    id="foodapp-shopee-key"
                                    type={foodAppShowShopeeKey ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    value={foodAppShopeePartnerKey}
                                    onChange={(e) => setFoodAppShopeePartnerKey(e.target.value)}
                                    placeholder={
                                      foodAppHasShopeeKey && foodAppShopeeKeyMasked
                                        ? `Đã lưu (${foodAppShopeeKeyMasked})`
                                        : 'Nhập Partner Key...'
                                    }
                                    className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setFoodAppShowShopeeKey((v) => !v)}
                                    aria-label={foodAppShowShopeeKey ? 'Ẩn Partner Key' : 'Hiện Partner Key'}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                  >
                                    {foodAppShowShopeeKey ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">
                              Tự động mở in tách tem 50x30 khi có đơn Food App mới
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              Khi nhận đơn GrabFood hoặc ShopeeFood mới, tự động mở mẫu in tem từng ly / từng món
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={foodAppAutoPrintLabels}
                            aria-label="Tự động mở in tách tem 50x30 khi có đơn Food App mới"
                            onClick={() => setFoodAppAutoPrintLabels((v) => !v)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              foodAppAutoPrintLabels ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                foodAppAutoPrintLabels ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>

                        <div className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">
                              Tự động mở in hóa đơn khi có đơn Food App mới
                            </div>
                            <div className="text-[11px] font-light text-slate-900">
                              In kèm phiếu bill kẹp túi giao cho tài xế Grab / Shopee
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={foodAppAutoPrintReceipt}
                            aria-label="Tự động mở in hóa đơn khi có đơn Food App mới"
                            onClick={() => setFoodAppAutoPrintReceipt((v) => !v)}
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              foodAppAutoPrintReceipt ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                foodAppAutoPrintReceipt ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {foodAppWebhookUrl && (
                        <div className="space-y-1.5">
                          <label className="block text-xs font-medium text-slate-700">
                            Webhook URL nhận đơn tự động từ GrabFood / ShopeeFood
                          </label>
                          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                            <input
                              type="text"
                              readOnly
                              value={foodAppWebhookUrl}
                              className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-900 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard
                                  ?.writeText(foodAppWebhookUrl)
                                  .then(() => {
                                    setFoodAppWebhookCopied(true);
                                    setTimeout(() => setFoodAppWebhookCopied(false), 2000);
                                  })
                                  .catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                            >
                              {foodAppWebhookCopied ? (
                                <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                              )}
                              <span>{foodAppWebhookCopied ? 'Đã chép' : 'Chép URL'}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                        <button
                          type="submit"
                          disabled={foodAppSaving}
                          className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition"
                        >
                          {foodAppSaving ? 'Đang lưu...' : 'Lưu cấu hình Food App'}
                        </button>
                        {(foodAppConnected || foodAppWebhookUrl || foodAppGrabEnabled || foodAppShopeeEnabled) && (
                          <button
                            type="button"
                            disabled={foodAppDisconnecting}
                            onClick={() => setConfirmDisconnectFoodApp(true)}
                            className="h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Ngắt kết nối</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </SpokeSection>
              </form>
            </div>
          )}

          {/* ==================== SPOKE 6C: CÀI ĐẶT THÔNG BÁO ==================== */}
          {settingsTab === 'notifications' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-notifications-ops"
                title="Cảnh báo vận hành & Âm thanh quầy POS"
                description="Bật hoặc tắt các cảnh báo hiển thị ngay trên Tổng quan, Chốt ca và âm thanh xác nhận thanh toán tại quầy."
              >
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {[
                    {
                      key: 'lowStockAlert',
                      title: 'Cảnh báo hàng sắp hết tồn kho',
                      desc: 'Nhắc nhở trên Tổng quan và danh sách Cần xử lý khi có mặt hàng chạm định mức tối thiểu',
                    },
                    {
                      key: 'codDebtDueAlert',
                      title: 'Nhắc đơn COD & công nợ đến hạn đối soát',
                      desc: 'Hiển thị nhắc việc đối soát COD và thu hồi công nợ cần xử lý trong ngày',
                    },
                    {
                      key: 'shiftDiffAlert',
                      title: 'Cảnh báo chênh lệch két tiền mặt khi chốt ca',
                      desc: 'Hiện cảnh báo nổi bật khi tiền thực kiểm lệch với tiền lý thuyết trong két lúc bàn giao ca',
                    },
                    {
                      key: 'posPaymentSound',
                      title: 'Phát âm thanh xác nhận khi thanh toán thành công tại quầy POS',
                      desc: 'Phát tiếng chuông nhẹ khi hoàn tất thu tiền đơn hàng trên máy tính tiền',
                    },
                    {
                      key: 'planRenewalInApp',
                      title: 'Nhắc gia hạn gói dịch vụ ngay trên màn hình',
                      desc: 'Hiển thị thông báo kèm nút Gia hạn ngay khi gói trả phí còn từ 7 ngày trở xuống',
                    },
                  ].map((item) => {
                    const checked = notificationSettings?.[item.key] !== false;
                    return (
                      <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900">{item.title}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={item.title}
                          onClick={() =>
                            setNotificationSettings((prev) => ({
                              ...DEFAULT_NOTIFICATION_SETTINGS,
                              ...(prev || {}),
                              [item.key]: !checked,
                            }))
                          }
                          className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            checked ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              checked ? 'translate-x-5' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-notifications-email"
                title="Thông báo qua Email"
                description="Gửi tổng kết doanh thu cuối ngày và nhắc gia hạn gói dịch vụ về email nhận báo cáo của cửa hàng."
              >
                <div className="space-y-4">
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {[
                      {
                        key: 'dailySummaryEmail',
                        title: 'Gửi email tổng kết doanh thu cuối ngày',
                        desc: notifyEmail.trim()
                          ? `Gửi báo cáo thu chi và số đơn cuối ngày về ${notifyEmail.trim()}`
                          : 'Chưa có email nhận thông báo — vui lòng cập nhật tại Thông tin cửa hàng',
                      },
                      {
                        key: 'planRenewalEmail',
                        title: 'Gửi email nhắc gia hạn gói dịch vụ trước khi hết hạn',
                        desc: 'Nhắc trước khi gói trả phí hết hạn để không gián đoạn vận hành nhiều nhân viên',
                      },
                    ].map((item) => {
                      const checked = Boolean(notificationSettings?.[item.key]);
                      return (
                        <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900">{item.title}</div>
                            <div className="text-[11px] font-light text-slate-900">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            aria-label={item.title}
                            onClick={() =>
                              setNotificationSettings((prev) => ({
                                ...DEFAULT_NOTIFICATION_SETTINGS,
                                ...(prev || {}),
                                [item.key]: !checked,
                              }))
                            }
                            className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                              checked ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                checked ? 'translate-x-5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {(notificationSettings?.dailySummaryEmail || notificationSettings?.planRenewalEmail) && (
                    <div className="space-y-2.5 pt-1">
                      <div className="text-xs font-medium text-slate-700">
                        Vai trò nhận thông báo qua Email
                      </div>
                      <div className="flex items-center gap-5 flex-wrap">
                        {[
                          { roleKey: 'owner', label: 'Chủ tiệm' },
                          { roleKey: 'manager', label: 'Quản lý' },
                        ].map((r) => {
                          const roleChecked = Boolean(
                            notificationSettings?.emailRecipientRoles?.[r.roleKey]
                          );
                          return (
                            <label
                              key={r.roleKey}
                              className="inline-flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={roleChecked}
                                onChange={(e) => {
                                  const nextVal = e.target.checked;
                                  setNotificationSettings((prev) => ({
                                    ...DEFAULT_NOTIFICATION_SETTINGS,
                                    ...(prev || {}),
                                    emailRecipientRoles: {
                                      ...DEFAULT_NOTIFICATION_SETTINGS.emailRecipientRoles,
                                      ...(prev?.emailRecipientRoles || {}),
                                      [r.roleKey]: nextVal,
                                    },
                                  }));
                                }}
                                className="w-4 h-4 accent-[var(--fdl-primary)]"
                              />
                              <span>{r.label}</span>
                            </label>
                          );
                        })}
                      </div>
                      {!notifyEmail.trim() && (
                        <div className="border-l-2 border-amber-500 pl-3 py-0.5 text-xs text-slate-900">
                          Chưa điền Email nhận báo cáo.{' '}
                          <button
                            type="button"
                            onClick={() => setSettingsTab('profile')}
                            className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                          >
                            Cập nhật ngay trong Thông tin cửa hàng
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 7: SỔ QUỸ & PHƯƠNG THỨC THANH TOÁN ==================== */}
          {settingsTab === 'payment' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-pay-methods"
                title="Phương thức thanh toán tại quầy"
                description="Bật hoặc tắt các phương thức thanh toán hiển thị ở Bước 2 thanh toán trên POS."
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'cash', label: 'Tiền mặt' },
                    { key: 'vietqr', label: 'Chuyển khoản VietQR' },
                    { key: 'card', label: 'Quẹt thẻ POS' },
                    { key: 'debt', label: 'Ghi nợ khách quen' },
                  ].map((pm) => {
                    const checked = enabledPayMethods?.[pm.key] !== false;
                    return (
                      <label
                        key={pm.key}
                        className={`h-10 px-3 rounded-lg border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition ${
                          checked
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <span className="truncate">{pm.label}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setEnabledPayMethods((prev) => ({ ...(prev || {}), [pm.key]: e.target.checked }))
                          }
                          className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-pay-vietqr"
                title="Tài khoản nhận VietQR & Ví MoMo"
                description="Sinh mã VietQR tự động kèm số tiền và mã đơn ngay khi khách chuyển khoản."
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Ngân hàng nhận QR</label>
                        <BankPicker
                          value={bankBin}
                          onChange={(bin) => {
                            setBankBin(bin);
                            try {
                              localStorage.setItem(sk('fdl_pos_bank_bin'), bin);
                            } catch {}
                            if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ bankBin: bin });
                          }}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Số tài khoản</label>
                        <input
                          type="text"
                          value={bankAcc}
                          onChange={(e) => {
                            const v = e.target.value;
                            setBankAcc(v);
                            try {
                              localStorage.setItem(sk('fdl_pos_bank_acc'), v.trim());
                            } catch {}
                            if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountNo: v.trim() });
                          }}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Tên chủ tài khoản</label>
                        <input
                          type="text"
                          value={accountName}
                          onChange={(e) => {
                            const normalized = normalizeVietQrName(e.target.value, { trim: false });
                            setAccountName(normalized);
                            const clean = normalized.trim();
                            try {
                              localStorage.setItem(sk('fdl_pos_bank_name'), clean);
                            } catch {}
                            if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountName: clean });
                          }}
                          onBlur={() => {
                            const trimmed = normalizeVietQrName(accountName, { trim: true });
                            setAccountName(trimmed);
                          }}
                          placeholder="NGUYEN VAN A"
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Ví MoMo</label>
                        <input
                          type="text"
                          value={momoPhone}
                          onChange={(e) => setMomoPhone(e.target.value)}
                          placeholder="09xx..."
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">Mẫu nội dung chuyển khoản</label>
                      <input
                        type="text"
                        value={transferNoteTemplate}
                        onChange={(e) => setTransferNoteTemplate(e.target.value)}
                        placeholder="{MaDon}"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                        {['{MaDon}', '{TenShop}'].map((token) => (
                          <button
                            key={token}
                            type="button"
                            onClick={() =>
                              setTransferNoteTemplate((prev) => {
                                const cur = String(prev || '').trim();
                                if (!cur) return token;
                                if (cur.includes(token)) return cur;
                                return `${cur} ${token}`;
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white hover:bg-slate-50 px-2 py-0.5 text-[11px] font-mono text-slate-900 transition"
                          >
                            {token}
                          </button>
                        ))}
                        <span className="text-[11px] font-light text-slate-900">
                          Khuyến nghị dùng TT {'{MaDon}'} để dễ đối soát sao kê.
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 text-center space-y-2">
                    <div className="text-xs font-medium text-slate-700">Xem trước mã VietQR</div>
                    {previewQrUrl ? (
                      <div className="p-4 rounded-lg bg-slate-50/70 space-y-1.5">
                        <div className="mx-auto w-fit p-2 rounded-lg bg-white">
                          <img src={previewQrUrl} alt="VietQR Preview" className="w-36 h-36 object-contain" />
                        </div>
                        <div className="text-xs font-semibold text-slate-900">
                          {findBankByBin(bankBin)?.shortName || findBankByBin(bankBin)?.name || 'Ngân hàng'}
                        </div>
                        <div className="text-xs font-bold text-slate-900 font-mono">STK: {bankAcc}</div>
                        <div className="text-[11px] font-light text-slate-900">
                          {normalizeVietQrName(accountName, { trim: true }) || 'Chưa nhập tên chủ tài khoản'}
                        </div>
                      </div>
                    ) : (
                      <div className="py-10 rounded-lg bg-slate-50/70 text-xs font-light text-slate-900">
                        Nhập số tài khoản để xem trước mã VietQR
                      </div>
                    )}
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-pay-auto-vietqr"
                title="Tự động xác nhận chuyển khoản VietQR (SePay / Casso)"
                description="Nhận thông báo biến động số dư qua Webhook để tự động báo Đã nhận tiền và chốt đơn tại quầy POS."
              >
                {!user || isDemoMode ? (
                  <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                    Vui lòng đăng nhập bằng tài khoản Chủ cửa hàng thật để kết nối Webhook SePay hoặc Casso.
                  </div>
                ) : effectiveRoleMode !== 'owner' ? (
                  <div className="space-y-3">
                    <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                      Chỉ <strong className="font-semibold">Chủ cửa hàng</strong> mới có quyền cấu hình API Key và Webhook VietQR.
                    </div>
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-900">Trạng thái kết nối</span>
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              pgConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                            }`}
                          />
                          <span>{pgConnected ? 'Đã kích hoạt' : 'Chưa kết nối'}</span>
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-900">Cổng đối soát</span>
                        <span className="font-medium text-slate-900">
                          {pgProvider === 'casso' ? 'Casso' : 'SePay'}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSavePaymentGatewayConfig} className="space-y-4">
                    <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-slate-100">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            pgConnected ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'
                          }`}
                        />
                        <span>
                          {pgLoading
                            ? 'Đang tải cấu hình Webhook...'
                            : pgConnected
                            ? `Đang bật (${pgProvider === 'casso' ? 'Casso' : 'SePay'})`
                            : 'Chưa kích hoạt tự động xác nhận'}
                        </span>
                      </div>
                      {pgHasApiKey && pgApiKeyMasked && (
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          Key: {pgApiKeyMasked}
                        </span>
                      )}
                    </div>

                    {pgFeedback.text && (
                      <div
                        className={`border-l-2 pl-3 py-1 text-xs font-medium ${
                          pgFeedback.tone === 'err'
                            ? 'border-rose-600 text-rose-600'
                            : 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                        }`}
                      >
                        {pgFeedback.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nhà cung cấp Webhook
                        </label>
                        <SaasSelect
                          size="md"
                          value={pgProvider}
                          onChange={(val) => setPgProvider(val === 'casso' ? 'casso' : 'sepay')}
                          options={[
                            { value: 'sepay', label: 'SePay (Khuyên dùng)' },
                            { value: 'casso', label: 'Casso' },
                          ]}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          {pgProvider === 'casso' ? 'Secure Token (Casso)' : 'API Key (SePay)'}
                        </label>
                        <div className="relative">
                          <input
                            type={pgShowApiKey ? 'text' : 'password'}
                            value={pgApiKeyInput}
                            onChange={(e) => setPgApiKeyInput(e.target.value)}
                            placeholder={
                              pgHasApiKey && pgApiKeyMasked
                                ? pgApiKeyMasked
                                : pgProvider === 'casso'
                                ? 'Nhập Secure Token từ Casso...'
                                : 'Nhập API Key từ SePay...'
                            }
                            autoComplete="new-password"
                            className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
                          />
                          <button
                            type="button"
                            onClick={() => setPgShowApiKey((v) => !v)}
                            aria-label={pgShowApiKey ? 'Ẩn API Key' : 'Hiện API Key'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          >
                            {pgShowApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pgEnabled}
                          onChange={(e) => setPgEnabled(e.target.checked)}
                          className="w-4 h-4 accent-[var(--fdl-primary)]"
                        />
                        <span>Kích hoạt tự động báo Đã nhận tiền</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pgAutoPrintOnPaid}
                          onChange={(e) => setPgAutoPrintOnPaid(e.target.checked)}
                          className="w-4 h-4 accent-[var(--fdl-primary)]"
                        />
                        <span>Tự động mở hộp thoại in bill ngay khi nhận tiền</span>
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-700">
                        Webhook URL nhận thông báo tiền vào
                      </label>
                      <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          type="text"
                          readOnly
                          value={pgWebhookUrl || 'Nhấn Lưu cấu hình Webhook để tạo URL riêng cho cửa hàng'}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={!pgWebhookUrl}
                          onClick={() => {
                            if (!pgWebhookUrl) return;
                            navigator.clipboard
                              ?.writeText(pgWebhookUrl)
                              .then(() => {
                                setPgWebhookCopied(true);
                                setTimeout(() => setPgWebhookCopied(false), 2000);
                              })
                              .catch(() => {});
                          }}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                        >
                          {pgWebhookCopied ? (
                            <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          <span>{pgWebhookCopied ? 'Đã chép' : 'Chép URL'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                      <button
                        type="submit"
                        disabled={pgSaving}
                        className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition"
                      >
                        {pgSaving ? 'Đang lưu...' : 'Lưu cấu hình Webhook'}
                      </button>
                      {(pgConnected || pgWebhookUrl || pgHasApiKey) && (
                        <button
                          type="button"
                          disabled={pgDisconnecting}
                          onClick={() => setConfirmDisconnectPg(true)}
                          className="h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 disabled:opacity-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Ngắt kết nối</span>
                        </button>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-900">
                        Hướng dẫn thiết lập nhanh trong 3 bước
                      </div>
                      <ol className="divide-y divide-slate-100 text-xs text-slate-900">
                        <li className="py-2 flex items-start gap-2.5">
                          <span className="font-mono text-xs font-semibold text-slate-700 shrink-0">1.</span>
                          <span className="font-light">
                            Copy <strong className="font-semibold">Webhook URL</strong> và <strong className="font-semibold">API Key / Secure Token</strong> ở phía trên.
                          </span>
                        </li>
                        <li className="py-2 flex items-start gap-2.5">
                          <span className="font-mono text-xs font-semibold text-slate-700 shrink-0">2.</span>
                          <span className="font-light">
                            Đăng nhập <strong className="font-semibold">SePay.vn</strong> hoặc <strong className="font-semibold">Casso.vn</strong>, vào mục <strong className="font-semibold">Tích hợp Webhook</strong>, dán URL và chọn chứng thực <span className="font-mono">API Key</span> / <span className="font-mono">Secure-Token</span>.
                          </span>
                        </li>
                        <li className="py-2 flex items-start gap-2.5">
                          <span className="font-mono text-xs font-semibold text-slate-700 shrink-0">3.</span>
                          <span className="font-light">
                            Chọn đúng tài khoản ngân hàng nhận VietQR của shop và bật thông báo giao dịch tiền vào.
                          </span>
                        </li>
                      </ol>
                    </div>
                  </form>
                )}
              </SpokeSection>

              <SpokeSection
                id="sec-pay-cashbook-catalogs"
                title="Khoản mục Thu – Chi & Tài khoản quỹ"
                description="Tùy chỉnh các khoản mục thu chi trên Sổ quỹ, tài khoản ngân hàng và số dư quỹ đầu kỳ."
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <div className="text-xs font-medium text-slate-900">Số dư tiền mặt đầu kỳ (VNĐ)</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Làm mốc tính tồn quỹ tiền mặt trên Sổ Thu – Chi
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={openingCashBalance ? new Intl.NumberFormat('vi-VN').format(Number(openingCashBalance) || 0) : ''}
                      onChange={(e) => setOpeningCashBalance(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="0"
                      className="w-40 h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-mono font-semibold text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  {renderCatalogDrillList(['expenseCategories', 'incomeSources', 'paymentAccounts'], false)}
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 8: THIẾT LẬP IN & MẪU IN ==================== */}
          {settingsTab === 'print' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-print-paper"
                title="Khổ giấy & Chế độ máy in"
                description="Hỗ trợ máy in hóa đơn nhiệt K58, K80, máy in văn phòng A5, A4 và RawBT trên điện thoại."
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Khổ giấy in mặc định</label>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
                        {[
                          { id: 'K58', dim: '58 mm' },
                          { id: 'K80', dim: '80 mm' },
                          { id: 'A5', dim: '148 × 210 mm' },
                          { id: 'A4', dim: '210 × 297 mm' },
                        ].map((sz) => {
                          const active = paperSize === sz.id;
                          return (
                            <button
                              key={sz.id}
                              type="button"
                              onClick={() => {
                                setPaperSize(sz.id);
                                try {
                                  localStorage.setItem(sk('fdl_pos_paper_size'), sz.id);
                                  localStorage.setItem('fdl_pos_paper_size', sz.id);
                                } catch {}
                              }}
                              className={`py-1.5 px-2 rounded-md text-center transition ${
                                active
                                  ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                                  : 'text-slate-700 hover:text-slate-900'
                              }`}
                            >
                              <div className="text-xs font-bold leading-tight">{sz.id}</div>
                              <div className="text-[11px] font-light text-slate-900 leading-tight">{sz.dim}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Số liên in mỗi đơn</label>
                      <SaasSelect
                        size="md"
                        value={String(printCopies)}
                        onChange={(v) => setPrintCopies(Number(v) || 1)}
                        options={[
                          { value: '1', label: '1 liên' },
                          { value: '2', label: '2 liên' },
                          { value: '3', label: '3 liên' },
                        ]}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
                    <div>
                      <label htmlFor="settings-pos-terminal-id" className="block text-xs font-medium text-slate-700 mb-1">
                        Mã máy POS (in trên hóa đơn)
                      </label>
                      <input
                        id="settings-pos-terminal-id"
                        type="text"
                        maxLength={10}
                        value={posTerminalId}
                        onChange={(e) => {
                          const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
                          setPosTerminalId(clean);
                          try {
                            localStorage.setItem('fdl_pos_terminal_id', clean || 'POS01');
                          } catch {}
                        }}
                        className="w-full sm:w-44 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <p className="text-[11px] font-light text-slate-900 mt-1">
                        Lưu riêng theo từng thiết bị thu ngân (ví dụ POS01, POS02)
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={thermalBold}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setThermalBold(checked);
                          try {
                            localStorage.setItem('fdl_pos_thermal_bw', checked ? '1' : '0');
                          } catch {}
                        }}
                        className="w-4 h-4 accent-[var(--fdl-primary)]"
                      />
                      <span>In nét đậm tối ưu cho máy in nhiệt K58 / K80</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={openCashDrawerOnCash}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setOpenCashDrawerOnCash(checked);
                          try {
                            localStorage.setItem('fdl_pos_open_cash_drawer', checked ? '1' : '0');
                          } catch {}
                        }}
                        className="w-4 h-4 accent-[var(--fdl-primary)]"
                      />
                      <span>Tự mở két tiền khi thu tiền mặt</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={quickPrintOnCheckout}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setQuickPrintOnCheckout(checked);
                          try {
                            localStorage.setItem('fdl_pos_quick_print_on_checkout', checked ? '1' : '0');
                          } catch {}
                        }}
                        className="w-4 h-4 accent-[var(--fdl-primary)]"
                      />
                      <span>In nhanh 1 chạm ngay khi thu tiền</span>
                    </label>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Khổ in mặc định theo từng loại phiếu
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700">
                          <th className="py-2 pr-3">Loại chứng từ</th>
                          <th className="py-2 px-2 text-right w-32">Khổ giấy</th>
                          <th className="py-2 pl-2 text-right w-28">Hướng in</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[
                          {
                            id: 'sales_receipt',
                            label: 'Hóa đơn bán hàng',
                            sizes: ['K58', 'K80', 'A5', 'A4'],
                          },
                          {
                            id: 'provisional',
                            label: 'Phiếu tạm tính',
                            sizes: ['K58', 'K80', 'A5', 'A4'],
                          },
                          {
                            id: 'delivery',
                            label: 'Phiếu giao hàng / Vận đơn',
                            sizes: ['K80', 'A6', 'A5', 'A4'],
                          },
                          {
                            id: 'label',
                            label: 'Tem nhãn / Tem ly',
                            sizes: ['50x30', '40x30'],
                          },
                          {
                            id: 'cash_pair',
                            label: 'Phiếu Thu – Chi',
                            sizes: ['K58', 'K80', 'A5', 'A4'],
                          },
                          {
                            id: 'stock_in',
                            label: 'Phiếu Nhập / Xuất / Kiểm kê kho',
                            sizes: ['K58', 'K80', 'A5', 'A4'],
                          },
                          {
                            id: 'return',
                            label: 'Phiếu Đổi / Trả hàng',
                            sizes: ['K58', 'K80', 'A5', 'A4'],
                          },
                        ].map((row) => {
                          const isLabelDoc = row.id === 'label';
                          const curSize =
                            row.id === 'cash_pair'
                              ? printPaperSizesByType.cash_in || DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.cash_in
                              : printPaperSizesByType[row.id] || DEFAULT_PRINT_PAPER_SIZES_BY_TYPE[row.id] || paperSize;
                          const curOrient =
                            row.id === 'cash_pair'
                              ? printOrientationsByType.cash_in || 'landscape'
                              : printOrientationsByType[row.id] ||
                                (row.id === 'stock_in' || isLabelDoc ? 'landscape' : 'portrait');
                          const isSheetSize = curSize === 'A5' || curSize === 'A4';
                          return (
                            <tr key={row.id} className="hover:bg-slate-50/70">
                              <td className="py-2 pr-3 font-medium text-slate-900">{row.label}</td>
                              <td className="py-2 px-2 text-right">
                                <SaasSelect
                                  size="md"
                                  value={curSize}
                                  onChange={(nextSz) => {
                                    setPrintPaperSizesByType((prev) => {
                                      const base = { ...DEFAULT_PRINT_PAPER_SIZES_BY_TYPE, ...(prev || {}) };
                                      const next =
                                        row.id === 'cash_pair'
                                          ? { ...base, cash_in: nextSz, cash_out: nextSz }
                                          : { ...base, [row.id]: nextSz };
                                      try {
                                        localStorage.setItem(
                                          'fdl_pos_print_paper_sizes_by_type',
                                          JSON.stringify(next)
                                        );
                                      } catch {}
                                      return next;
                                    });
                                  }}
                                  options={row.sizes.map((s) => ({ value: s, label: s }))}
                                />
                              </td>
                              <td className="py-2 pl-2 text-right">
                                <SaasSelect
                                  size="md"
                                  value={isLabelDoc ? 'landscape' : isSheetSize ? curOrient : 'portrait'}
                                  disabled={!isSheetSize || isLabelDoc}
                                  onChange={(nextOr) => {
                                    setPrintOrientationsByType((prev) => {
                                      const base = { ...(prev || {}) };
                                      const next =
                                        row.id === 'cash_pair'
                                          ? { ...base, cash_in: nextOr, cash_out: nextOr }
                                          : { ...base, [row.id]: nextOr };
                                      try {
                                        localStorage.setItem(
                                          'fdl_pos_print_orientations_by_type',
                                          JSON.stringify(next)
                                        );
                                      } catch {}
                                      onWorkspaceUpdate?.({ printOrientationsByType: next });
                                      return next;
                                    });
                                  }}
                                  options={[
                                    { value: 'portrait', label: 'Dọc' },
                                    { value: 'landscape', label: 'Ngang' },
                                  ]}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-print-templates"
                title="Quản lý mẫu in & Xem trước 9 chứng từ"
                description="Chọn từng loại chứng từ để xem trước bố cục thực tế, tùy chỉnh lời cảm ơn và Wi-Fi quán."
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="text-xs font-light text-slate-900">
                      Đang xem mẫu: <strong className="font-semibold text-slate-900">{PRINT_DOC_TYPES.find((d) => d.id === selectedPrintDocType)?.label}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setTestPrintPayload(previewSamplePayload)}
                      className="h-9 px-3.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>In thử</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-5 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Chọn mẫu chứng từ
                        </label>
                        <SaasSelect
                          size="md"
                          value={selectedPrintDocType}
                          onChange={setSelectedPrintDocType}
                          options={PRINT_DOC_TYPES.map((dt) => ({
                            value: dt.id,
                            label: dt.label,
                          }))}
                        />
                      </div>
                      {(selectedPrintDocType === 'sales_receipt' || selectedPrintDocType === 'provisional') && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Kiểu bố cục bill nhiệt (K58 / K80)
                          </label>
                          <SaasSelect
                            size="md"
                            value={receiptLayout}
                            onChange={(nextLayout) => {
                              setReceiptLayout(nextLayout);
                              try {
                                localStorage.setItem('fdl_pos_receipt_layout', nextLayout);
                              } catch {}
                              onWorkspaceUpdate?.({
                                receiptLayout: nextLayout,
                                printConfig: {
                                  ...(workspace?.printConfig || {}),
                                  receiptLayout: nextLayout,
                                },
                              });
                            }}
                            options={[
                              { value: 'tabular', label: 'Kẻ bảng chi tiết (Mặc định)' },
                              { value: 'compact', label: 'Danh sách tối giản (Tiết kiệm giấy)' },
                              { value: 'ticket', label: 'Nổi bật số đơn / Bàn (Quán nước, Bếp)' },
                            ]}
                          />
                        </div>
                      )}
                      {selectedPrintDocType === 'label' && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Kích thước tem nhãn
                          </label>
                          <SaasSelect
                            size="md"
                            value={printPaperSizesByType.label || DEFAULT_PRINT_PAPER_SIZES_BY_TYPE.label || '50x30'}
                            onChange={(nextSz) => {
                              setPrintPaperSizesByType((prev) => {
                                const base = { ...DEFAULT_PRINT_PAPER_SIZES_BY_TYPE, ...(prev || {}) };
                                const next = { ...base, label: nextSz };
                                try {
                                  localStorage.setItem('fdl_pos_print_paper_sizes_by_type', JSON.stringify(next));
                                } catch {}
                                return next;
                              });
                            }}
                            options={[
                              { value: '50x30', label: '50x30 mm (Phổ thông)' },
                              { value: '40x30', label: '40x30 mm (Tem nhỏ)' },
                            ]}
                          />
                        </div>
                      )}
                      <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                        {[
                          { key: 'showLogo', label: 'Hiện Logo cửa hàng' },
                          { key: 'showQr', label: 'Hiện mã VietQR thanh toán' },
                          { key: 'showAddress', label: 'Địa chỉ & Hotline cửa hàng' },
                          { key: 'showCashier', label: 'Tên nhân viên lập phiếu' },
                          { key: 'showNote', label: 'Ghi chú chứng từ' },
                          {
                            key: 'showFeedbackQr',
                            label: 'In QR Phản hồi khách hàng ở chân bill',
                            defaultOff: true,
                          },
                        ].map((tg) => (
                          <label
                            key={tg.key}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs text-slate-900 cursor-pointer"
                          >
                            <span className="font-medium">{tg.label}</span>
                            <input
                              type="checkbox"
                              checked={
                                tg.defaultOff
                                  ? Boolean(invoiceToggles?.[tg.key])
                                  : invoiceToggles?.[tg.key] !== false
                              }
                              onChange={(e) => {
                                const checked = e.target.checked;
                                if (tg.key === 'showFeedbackQr') {
                                  try {
                                    localStorage.setItem('fdl_pos_show_feedback_qr', checked ? '1' : '0');
                                  } catch {}
                                }
                                setInvoiceToggles((prev) => ({ ...(prev || {}), [tg.key]: checked }));
                              }}
                              className="w-4 h-4 accent-[var(--fdl-primary)] shrink-0"
                            />
                          </label>
                        ))}
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Lời cảm ơn chân trang
                          </label>
                          <input
                            type="text"
                            value={receiptFooter}
                            onChange={(e) => setReceiptFooter(e.target.value)}
                            placeholder="Cảm ơn quý khách & Hẹn gặp lại!"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Wi-Fi quán
                          </label>
                          <input
                            type="text"
                            value={receiptWifi}
                            onChange={(e) => setReceiptWifi(e.target.value)}
                            placeholder="VD: TenWifi / Pass: 12345678"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-7">
                      <div className="rounded-xl border border-slate-200 bg-white p-4 flex justify-center overflow-x-auto">
                        <DocumentPrintPreview
                          docType={selectedPrintDocType}
                          order={previewSamplePayload.order}
                          docData={previewSamplePayload.docData}
                          paperSize={
                            printPaperSizesByType[selectedPrintDocType] ||
                            DEFAULT_PRINT_PAPER_SIZES_BY_TYPE[selectedPrintDocType] ||
                            paperSize
                          }
                          orientation={
                            selectedPrintDocType === 'label'
                              ? 'landscape'
                              : printOrientationsByType[selectedPrintDocType] || 'portrait'
                          }
                          thermalBold={thermalBold}
                          shopBrand={livePreviewShopBrand}
                          workspace={{ ...livePreviewWorkspace, printOrientationsByType }}
                          preset={preset}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 9: QUẢN LÝ NGƯỜI DÙNG & PHÂN QUYỀN ==================== */}
          {settingsTab === 'roles' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-roles-shortcuts"
                title="Link cửa hàng & Tài khoản nhân sự"
                description="Gửi Link cửa hàng cho nhân viên mở đúng màn đăng nhập, hoặc cấp quyền theo SĐT / Gmail độc lập trong Hồ sơ nhân sự."
              >
                <div className="space-y-4">
                  {user && isValidShopCode(shopCode) && (
                    <div className="space-y-1.5 max-w-md">
                      <label className="block text-xs font-medium text-slate-700">
                        Link cửa hàng
                      </label>
                      <div className="h-9 pl-3 pr-1.5 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-900 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Link2 className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
                          <span className="truncate">{storefrontUrl}</span>
                        </span>
                        <button
                          type="button"
                          title={slugCopied ? 'Đã sao chép link' : 'Sao chép link cửa hàng'}
                          aria-label="Sao chép link cửa hàng"
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(storefrontUrl)
                              .then(() => {
                                setSlugCopied(true);
                                setTimeout(() => setSlugCopied(false), 2000);
                              })
                              .catch(() => {});
                          }}
                          className="w-7 h-7 rounded-md hover:bg-slate-200/70 text-slate-500 hover:text-slate-900 flex items-center justify-center shrink-0 transition"
                        >
                          {slugCopied ? (
                            <Check className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.8} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.6} />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => (onGoHrStaff ? onGoHrStaff() : onNavigateTab?.('hr_staff'))}
                      className="h-9 px-4 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition"
                    >
                      Mở Hồ sơ Nhân sự
                    </button>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-roles-matrix"
                title="Ma trận phân quyền mặc định"
                description="Bật/tắt quyền thao tác áp dụng ngay lập tức cho các tài khoản Quản lý và Thu ngân."
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700">
                        <th className="py-2 pr-3">Quyền thao tác</th>
                        <th className="py-2 px-3 text-center w-24">Quản lý</th>
                        <th className="py-2 pl-3 text-center w-24">Thu ngân</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {PERMISSION_DEFINITIONS.map((perm) => {
                        const mgrVal = Boolean(
                          (rolePermissions?.manager ?? DEFAULT_ROLE_PERMISSIONS.manager)?.[perm.key]
                        );
                        const staffVal = Boolean(
                          (rolePermissions?.staff ?? DEFAULT_ROLE_PERMISSIONS.staff)?.[perm.key]
                        );
                        const togglePerm = (rKey, nextVal) => {
                          const base = {
                            ...(rolePermissions || {}),
                            manager: {
                              ...DEFAULT_ROLE_PERMISSIONS.manager,
                              ...(rolePermissions?.manager || {}),
                            },
                            staff: {
                              ...DEFAULT_ROLE_PERMISSIONS.staff,
                              ...(rolePermissions?.staff || {}),
                            },
                            kitchen: {
                              ...DEFAULT_ROLE_PERMISSIONS.kitchen,
                              ...(rolePermissions?.kitchen || {}),
                            },
                          };
                          base[rKey][perm.key] = nextVal;
                          onUpdateRolePermissions?.(base);
                        };
                        return (
                          <tr key={perm.key} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pr-3 text-slate-900">{perm.label}</td>
                            <td className="py-2.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={mgrVal}
                                onChange={(e) => togglePerm('manager', e.target.checked)}
                                className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 pl-3 text-center">
                              <input
                                type="checkbox"
                                checked={staffVal}
                                onChange={(e) => togglePerm('staff', e.target.checked)}
                                className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 10: BẢO MẬT & KHÓA SỔ ==================== */}
          {settingsTab === 'security' && (
            <div className="space-y-10">
              <SpokeSection
                id="sec-sec-rules"
                title="Kiểm soát dữ liệu & Xác thực mật khẩu"
                description="Khóa sổ kế toán chống sửa lùi ngày, bắt buộc mật khẩu khi chuyển POS sang Quản lý hoặc khi xuất Excel."
              >
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Khóa sổ kế toán trước ngày</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Chặn tạo, sửa hoặc xóa đơn hàng, phiếu thu chi và nhập kho có ngày trước mốc khóa sổ
                      </div>
                      {lockDateError && (
                        <div className="mt-1 border-l-2 border-rose-600 pl-2 text-[11px] font-medium text-rose-600">
                          {lockDateError}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <input
                        type="text"
                        value={lockDateInput}
                        onChange={(e) => {
                          setLockDateInput(e.target.value);
                          if (lockDateError) setLockDateError('');
                        }}
                        onBlur={() => {
                          const trimmed = lockDateInput.trim();
                          if (!trimmed) {
                            onUpdateSecurityConfig?.(
                              { ...safeSec, lockBeforeDate: '', lockBeforeEnabled: false },
                              'Xóa mốc ngày khóa sổ kế toán'
                            );
                            return;
                          }
                          const ymd = dmyToIsoStrict(trimmed);
                          if (!ymd) {
                            setLockDateError('Vui lòng nhập ngày đúng định dạng dd/mm/yyyy (VD: 01/12/2026).');
                            return;
                          }
                          const normalizedDmy = ymdToDmyDisplay(ymd);
                          setLockDateInput(normalizedDmy);
                          onUpdateSecurityConfig?.(
                            { ...safeSec, lockBeforeDate: ymd },
                            `Cập nhật ngày khóa sổ kế toán: ${normalizedDmy}`
                          );
                        }}
                        placeholder="dd/mm/yyyy"
                        aria-label="Ngày khóa sổ kế toán"
                        className="w-28 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!!safeSec.lockBeforeEnabled}
                        aria-label="Bật khóa sổ kế toán trước ngày"
                        onClick={() => {
                          const nextEnabled = !safeSec.lockBeforeEnabled;
                          let nextYmd = normalizeDateToYmd(safeSec.lockBeforeDate || '');
                          if (nextEnabled && lockDateInput.trim()) {
                            const parsedYmd = dmyToIsoStrict(lockDateInput.trim());
                            if (!parsedYmd) {
                              setLockDateError('Vui lòng nhập ngày hợp lệ dạng dd/mm/yyyy trước khi bật khóa sổ.');
                              return;
                            }
                            nextYmd = parsedYmd;
                          } else if (nextEnabled && !nextYmd) {
                            const now = new Date();
                            nextYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
                              now.getDate()
                            ).padStart(2, '0')}`;
                            setLockDateInput(ymdToDmyDisplay(nextYmd));
                          }
                          setLockDateError('');
                          onUpdateSecurityConfig?.(
                            { ...safeSec, lockBeforeEnabled: nextEnabled, lockBeforeDate: nextYmd },
                            nextEnabled
                              ? `Bật khóa sổ kế toán trước ngày ${ymdToDmyDisplay(nextYmd)}`
                              : 'Tắt khóa sổ kế toán'
                          );
                        }}
                        className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          safeSec.lockBeforeEnabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                            safeSec.lockBeforeEnabled ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">Xác thực mật khẩu khi xuất file Excel</div>
                      <div className="text-[11px] font-light text-slate-900">
                        Yêu cầu xác nhận mật khẩu tài khoản trước khi tải xuống Excel kho, báo cáo hoặc nhật ký
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!safeSec.requirePwdOnExcelExport}
                      aria-label="Xác thực mật khẩu khi xuất file Excel"
                      onClick={() => {
                        const next = !safeSec.requirePwdOnExcelExport;
                        onUpdateSecurityConfig?.(
                          { ...safeSec, requirePwdOnExcelExport: next },
                          next ? 'Bật xác thực mật khẩu khi xuất Excel' : 'Tắt xác thực mật khẩu khi xuất Excel'
                        );
                      }}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        safeSec.requirePwdOnExcelExport ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          safeSec.requirePwdOnExcelExport ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="py-3.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900">
                        Yêu cầu nhập lại mật khẩu khi chuyển từ POS sang Quản lý
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        Tránh thu ngân thao tác nhầm sang trang quản trị khi quản lý rời quầy thu ngân
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={!!safeSec.requirePwdOnPosToAdmin}
                      aria-label="Yêu cầu nhập lại mật khẩu khi chuyển từ POS sang Quản lý"
                      onClick={() => {
                        const next = !safeSec.requirePwdOnPosToAdmin;
                        onUpdateSecurityConfig?.(
                          { ...safeSec, requirePwdOnPosToAdmin: next },
                          next
                            ? 'Bật yêu cầu mật khẩu khi chuyển POS sang Quản lý'
                            : 'Tắt yêu cầu mật khẩu khi chuyển POS sang Quản lý'
                        );
                      }}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        safeSec.requirePwdOnPosToAdmin ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          safeSec.requirePwdOnPosToAdmin ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-sec-pos-lock"
                title="Passcode Quản lý 6 số & Khóa Quầy POS"
                description="Khóa thiết bị tại Quầy Thu tiền (POS) và yêu cầu Passcode 6 số khi chuyển sang màn hình Quản lý."
              >
                {effectiveRoleMode !== 'owner' ? (
                  <div className="border-l-2 border-slate-300 pl-3 py-1 text-xs font-light text-slate-900">
                    Chỉ <strong className="font-semibold">Chủ cửa hàng</strong> mới có quyền thiết lập Passcode Quản lý 6 số và bật/tắt chế độ khóa máy tại quầy POS.
                  </div>
                ) : (
                  (() => {
                    const hasManagerPasscode = Boolean(String(safeSec.managerPasscodeHash || '').trim());
                    const currentIdleMinutes = normalizePosLockIdleMinutes(safeSec.posLockIdleMinutes, 15);
                    return (
                      <div className="space-y-4">
                        <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                          <div className="py-3.5 space-y-3">
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-medium text-slate-900">Passcode Quản lý 6 số</span>
                                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        hasManagerPasscode ? 'bg-[var(--fdl-primary)]' : 'bg-slate-300'
                                      }`}
                                    />
                                    <span>{hasManagerPasscode ? 'Đã thiết lập' : 'Chưa thiết lập'}</span>
                                  </span>
                                </div>
                                <div className="text-[11px] font-light text-slate-900 mt-0.5">
                                  Dùng để mở khóa từ Quầy POS sang Quản lý mà không cần nhập lại mật khẩu tài khoản dài
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {!hasManagerPasscode ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPasscodeFeedback({ tone: '', text: '' });
                                      setPasscodeCurrentInput('');
                                      setPasscodeNewInput('');
                                      setPasscodeConfirmInput('');
                                      setPasscodeOwnerReauthed(false);
                                      setPasscodeEditorOpen((v) => !v);
                                    }}
                                    className="h-8 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition"
                                  >
                                    {passcodeEditorOpen ? 'Đóng' : 'Thiết lập Passcode'}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPasscodeFeedback({ tone: '', text: '' });
                                        setPasscodeCurrentInput('');
                                        setPasscodeNewInput('');
                                        setPasscodeConfirmInput('');
                                        setPasscodeOwnerReauthed(false);
                                        setPasscodeEditorOpen((v) => !v);
                                      }}
                                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                                    >
                                      {passcodeEditorOpen ? 'Đóng' : 'Đổi Passcode'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={handleRequestDisablePasscode}
                                      className="h-8 px-3 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 transition"
                                    >
                                      Tắt Passcode
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {passcodeFeedback.text && (
                              <div
                                className={`border-l-2 pl-3 py-1 text-xs font-medium ${
                                  passcodeFeedback.tone === 'err'
                                    ? 'border-rose-600 text-rose-600'
                                    : 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
                                }`}
                              >
                                {passcodeFeedback.text}
                              </div>
                            )}

                            {passcodeEditorOpen && (
                              <div className="pt-2 space-y-3">
                                {hasManagerPasscode && !passcodeOwnerReauthed && (
                                  <div className="space-y-1.5 max-w-sm">
                                    <div className="flex items-center justify-between gap-2">
                                      <label htmlFor="sec-passcode-current" className="block text-xs font-medium text-slate-700">
                                        Passcode hiện tại (6 số)
                                      </label>
                                      <button
                                        type="button"
                                        onClick={() => startPasscodeOtpFlow('reset_or_change')}
                                        className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline"
                                      >
                                        Quên Passcode?
                                      </button>
                                    </div>
                                    <div className="relative">
                                      <input
                                        id="sec-passcode-current"
                                        type={showCurrentPasscode ? 'text' : 'password'}
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        maxLength={6}
                                        autoComplete="off"
                                        value={passcodeCurrentInput}
                                        onChange={(e) =>
                                          setPasscodeCurrentInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                                        }
                                        placeholder="••••••"
                                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-base md:text-sm font-mono tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowCurrentPasscode((v) => !v)}
                                        aria-label={showCurrentPasscode ? 'Ẩn Passcode hiện tại' : 'Hiện Passcode hiện tại'}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                      >
                                        {showCurrentPasscode ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {hasManagerPasscode && passcodeOwnerReauthed && (
                                  <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-medium text-[var(--fdl-primary-text)]">
                                    Đã xác thực Chủ cửa hàng — vui lòng nhập Passcode 6 số mới bên dưới.
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                                  <div>
                                    <label htmlFor="sec-passcode-new" className="block text-xs font-medium text-slate-700 mb-1">
                                      Passcode mới (6 số)
                                    </label>
                                    <div className="relative">
                                      <input
                                        id="sec-passcode-new"
                                        type={showNewPasscode ? 'text' : 'password'}
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        maxLength={6}
                                        autoComplete="new-password"
                                        value={passcodeNewInput}
                                        onChange={(e) =>
                                          setPasscodeNewInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                                        }
                                        placeholder="••••••"
                                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-base md:text-sm font-mono tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowNewPasscode((v) => !v)}
                                        aria-label={showNewPasscode ? 'Ẩn Passcode mới' : 'Hiện Passcode mới'}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                      >
                                        {showNewPasscode ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>

                                  <div>
                                    <label htmlFor="sec-passcode-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                                      Nhập lại Passcode mới
                                    </label>
                                    <div className="relative">
                                      <input
                                        id="sec-passcode-confirm"
                                        type={showConfirmPasscode ? 'text' : 'password'}
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        maxLength={6}
                                        autoComplete="new-password"
                                        value={passcodeConfirmInput}
                                        onChange={(e) =>
                                          setPasscodeConfirmInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                                        }
                                        placeholder="••••••"
                                        className="w-full h-9 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-base md:text-sm font-mono tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] [&::-ms-reveal]:hidden"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => setShowConfirmPasscode((v) => !v)}
                                        aria-label={showConfirmPasscode ? 'Ẩn xác nhận Passcode' : 'Hiện xác nhận Passcode'}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                                      >
                                        {showConfirmPasscode ? (
                                          <EyeOff className="w-3.5 h-3.5" />
                                        ) : (
                                          <Eye className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    disabled={passcodeSaving}
                                    onClick={handleSaveManagerPasscode}
                                    className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold transition"
                                  >
                                    {passcodeSaving ? 'Đang lưu...' : 'Lưu Passcode 6 số'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={passcodeSaving}
                                    onClick={() => {
                                      setPasscodeEditorOpen(false);
                                      setPasscodeCurrentInput('');
                                      setPasscodeNewInput('');
                                      setPasscodeConfirmInput('');
                                      setPasscodeOwnerReauthed(false);
                                      setPasscodeFeedback({ tone: '', text: '' });
                                    }}
                                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="py-3.5 flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900">
                                Khóa máy này ở Quầy POS (Yêu cầu Passcode 6 số khi sang Quản lý)
                              </div>
                              <div className="text-[11px] font-light text-slate-900">
                                Đồng bộ theo cửa hàng — khi bật, thu ngân chỉ thao tác được tại quầy POS và cần Passcode 6 số để mở Quản lý
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(posLockMode && hasManagerPasscode)}
                              aria-label="Khóa máy này ở Quầy POS"
                              onClick={() => {
                                if (!hasManagerPasscode) {
                                  setPasscodeFeedback({
                                    tone: 'err',
                                    text: 'Vui lòng thiết lập Passcode Quản lý 6 số ở trên trước khi bật Khóa máy này ở Quầy POS.',
                                  });
                                  setPasscodeEditorOpen(true);
                                  return;
                                }
                                const nextVal = !posLockMode;
                                const targetWsId = resolvedWsId || 'demo';
                                setPosLockModeStorage(targetWsId, nextVal);
                                setPosLockMode(nextVal);
                                onPosLockModeChange?.(nextVal);
                                onUpdateSecurityConfig?.(
                                  { ...safeSec, posLockEnabled: nextVal },
                                  nextVal
                                    ? 'Bật khóa Quầy POS (Passcode 6 số)'
                                    : 'Tắt khóa Quầy POS'
                                );
                                try {
                                  window.dispatchEvent(
                                    new CustomEvent('fdl:pos-lock-changed', {
                                      detail: { wsId: targetWsId, enabled: nextVal },
                                    })
                                  );
                                } catch {}
                              }}
                              className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                posLockMode && hasManagerPasscode ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                  posLockMode && hasManagerPasscode ? 'translate-x-5' : 'translate-x-0.5'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="py-3.5 flex items-center justify-between gap-4 flex-wrap">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-900">
                                Tự khóa lại khi không thao tác
                              </div>
                              <div className="text-[11px] font-light text-slate-900">
                                Tự động khóa lại về Quầy POS nếu màn Quản lý không có thao tác trong khoảng thời gian đã chọn
                              </div>
                            </div>
                            <div className="w-44 shrink-0">
                              <SaasSelect
                                size="md"
                                value={String(currentIdleMinutes)}
                                onChange={(val) => {
                                  const nextMins = normalizePosLockIdleMinutes(val, 15);
                                  onUpdateSecurityConfig?.(
                                    { ...safeSec, posLockIdleMinutes: nextMins },
                                    nextMins === 0
                                      ? 'Tắt tự khóa lại POS khi không thao tác'
                                      : `Đặt tự khóa lại POS sau ${nextMins} phút không thao tác`
                                  );
                                }}
                                options={[
                                  { value: '0', label: 'Không tự khóa' },
                                  { value: '5', label: '5 phút' },
                                  { value: '15', label: '15 phút' },
                                  { value: '30', label: '30 phút' },
                                ]}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </SpokeSection>

              <SpokeSection
                id="sec-sec-gps"
                title="Khóa tọa độ cửa hàng (GPS Geofencing)"
                description="Bắt buộc nhân viên đứng trong bán kính cửa hàng khi chấm công và bán hàng (gói Chuyên nghiệp)."
              >
                <div className="space-y-4">
                  <div className="py-2 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-slate-900">Bật kiểm tra định vị GPS tại cửa hàng</span>
                      {!limits?.gpsLock && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0">
                          Gói Chuyên nghiệp
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(limits?.gpsLock && safeSec.requireGpsForStaff)}
                      aria-label="Bắt buộc đứng trong bán kính cửa hàng"
                      onClick={() => {
                        if (!limits?.gpsLock) {
                          setUpgradeTarget({ planId: 'pro', seq: Date.now() });
                          setSettingsTab('subscription');
                          return;
                        }
                        const checked = !safeSec.requireGpsForStaff;
                        onUpdateSecurityConfig?.(
                          { ...safeSec, requireGpsForStaff: checked },
                          checked
                            ? 'Bật khóa định vị GPS tại cửa hàng cho Nhân viên/Quản lý'
                            : 'Tắt khóa định vị GPS tại cửa hàng'
                        );
                      }}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                        limits?.gpsLock && safeSec.requireGpsForStaff ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          limits?.gpsLock && safeSec.requireGpsForStaff ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {(safeSec.storeLocations || [])
                      .filter(
                        (loc) =>
                          loc &&
                          loc.active !== false &&
                          loc.status !== 'cancelled' &&
                          !loc.deletedAt &&
                          !loc.deletedAtMs
                      )
                      .map((loc) => (
                      <div key={loc.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{loc.name}</div>
                          <div className="text-[11px] font-mono font-light text-slate-900">
                            {Number(loc.lat).toFixed(5)}, {Number(loc.lng).toFixed(5)} &bull; Bán kính {loc.radiusMeters || 150}m
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextLocs = (safeSec.storeLocations || []).map((x) =>
                              x.id === loc.id
                                ? {
                                    ...x,
                                    active: false,
                                    status: 'cancelled',
                                    deletedAt: new Date().toISOString(),
                                    deletedAtMs: Date.now(),
                                  }
                                : x
                            );
                            onUpdateSecurityConfig?.(
                              { ...safeSec, storeLocations: nextLocs },
                              `Xóa điểm bán GPS "${loc.name}"`
                            );
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    {(safeSec.storeLocations || []).filter(
                      (loc) =>
                        loc &&
                        loc.active !== false &&
                        loc.status !== 'cancelled' &&
                        !loc.deletedAt &&
                        !loc.deletedAtMs
                    ).length === 0 && (
                      <div className="py-4 text-xs font-light text-slate-900">
                        Chưa gắn tọa độ cửa hàng. Bấm &ldquo;Lấy GPS hiện tại&rdquo; khi đang đứng tại tiệm.
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newLocName}
                        onChange={(e) => setNewLocName(e.target.value)}
                        placeholder="Tên chi nhánh / cửa hàng"
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <SaasSelect
                        size="md"
                        accentColor={activeTheme.primary}
                        value={String(newLocRadius)}
                        onChange={(v) => setNewLocRadius(Number(v) || 150)}
                        options={[
                          { value: '50', label: '50m' },
                          { value: '100', label: '100m' },
                          { value: '150', label: '150m' },
                          { value: '300', label: '300m' },
                          { value: '500', label: '500m' },
                        ]}
                        className="w-24"
                      />
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="text"
                        value={newLocLat}
                        onChange={(e) => setNewLocLat(e.target.value)}
                        placeholder="Vĩ độ"
                        className="w-32 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <input
                        type="text"
                        value={newLocLng}
                        onChange={(e) => setNewLocLng(e.target.value)}
                        placeholder="Kinh độ"
                        className="w-32 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                      <button
                        type="button"
                        disabled={gpsLoading}
                        onClick={() => {
                          if (!navigator.geolocation) {
                            setGpsMsg('Trình duyệt không hỗ trợ GPS.');
                            return;
                          }
                          setGpsLoading(true);
                          setGpsMsg('');
                          navigator.geolocation.getCurrentPosition(
                            (pos) => {
                              setNewLocLat(pos.coords.latitude.toFixed(6));
                              setNewLocLng(pos.coords.longitude.toFixed(6));
                              setGpsMsg('Đã lấy tọa độ hiện tại.');
                              setGpsLoading(false);
                            },
                            () => {
                              setGpsMsg('Không lấy được GPS. Khi trình duyệt hỏi quyền vị trí, hãy chọn "Allow while visiting / Cho phép khi truy cập".');
                              setGpsLoading(false);
                            },
                            { enableHighAccuracy: true, timeout: 8000 }
                          );
                        }}
                        className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        {gpsLoading ? 'Đang lấy...' : 'Lấy GPS hiện tại'}
                      </button>
                      {!Number.isNaN(parseFloat(newLocLat)) && !Number.isNaN(parseFloat(newLocLng)) && (
                        <button
                          type="button"
                          onClick={() => {
                            const latNum = parseFloat(newLocLat);
                            const lngNum = parseFloat(newLocLng);
                            const branchTitle = newLocName.trim() || 'Cửa hàng chính';
                            if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return;
                            const loc = {
                              id: `LOC-${Date.now().toString().slice(-6)}`,
                              name: branchTitle,
                              lat: latNum,
                              lng: lngNum,
                              radiusMeters: newLocRadius,
                              active: true,
                            };
                            onUpdateSecurityConfig?.(
                              {
                                ...safeSec,
                                storeLocations: [...(safeSec.storeLocations || []), loc],
                              },
                              `Thêm tọa độ cửa hàng "${loc.name}" (${latNum.toFixed(4)}, ${lngNum.toFixed(4)}, ±${newLocRadius}m)`
                            );
                            setNewLocName('');
                            setNewLocLat('');
                            setNewLocLng('');
                          }}
                          className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition"
                        >
                          Lưu vị trí chi nhánh
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] font-light text-slate-700">
                      Khi trình duyệt hỏi quyền vị trí, hãy chọn <strong className="font-semibold">Allow while visiting / Cho phép khi truy cập</strong>.
                    </div>
                    {gpsMsg && <div className="text-[11px] text-[var(--fdl-primary-text)] font-medium">{gpsMsg}</div>}
                  </div>
                </div>
              </SpokeSection>

              <SpokeSection
                id="sec-sec-sessions"
                title={`Thiết bị đang đăng nhập (${(activeSessions || []).filter((s) => !s.revoked).length})`}
                description={`Chủ tối đa ${limits?.maxOwnerDevices || 3} máy • Nhân viên hoạt động tối đa ${limits?.maxStaffDevices || 1} máy tại cùng thời điểm.`}
              >
                <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                  {(activeSessions || [])
                    .filter((s) => !s.revoked)
                    .map((sess) => {
                      const isMe = sess.deviceId === currentDeviceId;
                      return (
                        <div key={sess.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-slate-900 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                              <span className="truncate">{sess.deviceLabel || 'Trình duyệt'}</span>
                              {isMe && (
                                <span className="text-[11px] font-semibold text-[var(--fdl-primary-text)]">(Máy này)</span>
                              )}
                            </div>
                            <div className="text-[11px] font-light text-slate-900 font-mono truncate">
                              {formatUserIdentity(sess.email)} &bull; {sess.lastActiveStr || 'Đang hoạt động'}
                            </div>
                          </div>
                          {!isMe && onRevokeSession && (
                            <button
                              type="button"
                              onClick={() => setConfirmRevokeSessId(sess.id)}
                              className="h-8 px-3 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold shrink-0"
                            >
                              Đăng xuất từ xa
                            </button>
                          )}
                        </div>
                      );
                    })}
                  {(activeSessions || []).filter((s) => !s.revoked).length === 0 && (
                    <div className="py-3 text-xs font-light text-slate-900">Chưa có thiết bị nào đang hoạt động.</div>
                  )}
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 11: NHẬT KÝ HỆ THỐNG ==================== */}
          {settingsTab === 'logs' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
                <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
                  <div className="relative w-44 xl:w-56 min-w-0 shrink">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      placeholder="Tìm mã log, tài khoản, chi tiết..."
                      className="h-9 w-full pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                    {auditQuery && (
                      <button
                        type="button"
                        onClick={() => setAuditQuery('')}
                        aria-label="Xóa tìm kiếm nhật ký"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <FilterDropdown
                    label="Vai trò"
                    value={auditRoleFilter}
                    onChange={setAuditRoleFilter}
                    options={[
                      { value: 'all', label: 'Tất cả vai trò' },
                      { value: 'owner', label: 'Chủ shop' },
                      { value: 'manager', label: 'Quản lý' },
                      { value: 'staff', label: 'Thu ngân' },
                    ]}
                  />
                  <FilterDropdown
                    label="Chi nhánh"
                    value={auditBranchFilter}
                    onChange={setAuditBranchFilter}
                    options={auditBranchOptions}
                  />
                  <FilterDropdown
                    label="Hành động"
                    value={auditActionFilter}
                    onChange={setAuditActionFilter}
                    options={[
                      { value: 'all', label: 'Tất cả' },
                      { value: 'CREATE', label: 'Tạo mới' },
                      { value: 'UPDATE', label: 'Cập nhật' },
                      { value: 'DELETE', label: 'Xóa' },
                      { value: 'CONFIG', label: 'Cấu hình' },
                      { value: 'SECURITY', label: 'Bảo mật' },
                    ]}
                  />
                </div>

                <button
                  type="button"
                  title="Xuất Excel"
                  onClick={() => {
                    if (!canUseProAction(resolvedProActionsCount, limits)) {
                      const limitMsg = `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để tiếp tục.`;
                      setSaveStatus('error');
                      setSaveErrorMsg(limitMsg);
                      onToast?.(limitMsg, 'error');
                      return;
                    }
                    if (safeSec?.requirePwdOnExcelExport && user) {
                      setPwdDialogOpen(true);
                    } else {
                      exportAuditLogsToExcel();
                    }
                  }}
                  className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Xuất</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 pr-3 w-28">Mã Log</th>
                      <th className="py-2.5 px-3 w-36">Thời gian</th>
                      <th className="py-2.5 px-3 w-44">Tài khoản</th>
                      <th className="py-2.5 px-3 w-28">Vai trò</th>
                      <th className="py-2.5 px-3 w-36">Chi nhánh</th>
                      <th className="py-2.5 px-3 w-32">Phân hệ</th>
                      <th className="py-2.5 pl-3">Chi tiết thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAuditLogs.slice(0, 80).map((log) => (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedAuditLog(log)}
                        className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors text-xs"
                      >
                        <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">{log.id}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] font-light text-slate-900 whitespace-nowrap">{log.timeStr}</td>
                        <td className="py-2.5 px-3 text-[11px] font-mono font-medium text-slate-900 truncate max-w-[180px]">
                          {formatUserIdentity(log.actorEmail)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                log.actorRole === 'owner'
                                  ? 'bg-[var(--fdl-primary)]'
                                  : log.actorRole === 'manager'
                                  ? 'bg-indigo-500'
                                  : 'bg-slate-400'
                              }`}
                            />
                            {log.actorRole === 'owner' ? 'Chủ shop' : log.actorRole === 'manager' ? 'Quản lý' : 'Thu ngân'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-800 whitespace-nowrap">
                          {log.branchName || 'Cửa hàng chính'}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">{log.module}</td>
                        <td className="py-2.5 pl-3 text-slate-900">
                          {log.summary}
                          {log.geoNote && <span className="ml-2 text-[11px] font-light text-slate-900 font-mono">({log.geoNote})</span>}
                        </td>
                      </tr>
                    ))}
                    {filteredAuditLogs.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-xs font-light text-slate-900">
                          Chưa có nhật ký thao tác nào.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <SideDrawer
                open={Boolean(selectedAuditLog)}
                onClose={() => setSelectedAuditLog(null)}
                title={selectedAuditLog ? `Chi tiết nhật ký ${selectedAuditLog.id}` : 'Chi tiết nhật ký'}
                subtitle={selectedAuditLog?.timeStr}
                footer={
                  <button
                    type="button"
                    onClick={() => setSelectedAuditLog(null)}
                    className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    Đóng
                  </button>
                }
              >
                {selectedAuditLog && (
                  <div className="space-y-5 text-xs">
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-700">Tài khoản thực hiện</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatUserIdentity(selectedAuditLog.actorEmail)}
                          {selectedAuditLog.memberCode ? ` (${selectedAuditLog.memberCode})` : ''}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-700">Vai trò</span>
                        <span className="font-semibold text-slate-900">
                          {selectedAuditLog.actorRole === 'owner' ? 'Chủ shop' : selectedAuditLog.actorRole === 'manager' ? 'Quản lý' : 'Thu ngân'}
                        </span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-700">Chi nhánh</span>
                        <span className="font-semibold text-slate-900">{selectedAuditLog.branchName || 'Cửa hàng chính'}</span>
                      </div>
                      <div className="py-2.5 flex items-center justify-between gap-3">
                        <span className="font-light text-slate-700">Phân hệ</span>
                        <span className="font-semibold text-slate-900">{selectedAuditLog.module}</span>
                      </div>
                      {selectedAuditLog.geoNote && (
                        <div className="py-2.5 flex items-center justify-between gap-3">
                          <span className="font-light text-slate-700">Vị trí GPS</span>
                          <span className="font-mono text-slate-900">{selectedAuditLog.geoNote}</span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-900">Nội dung thao tác</div>
                      <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-slate-900 leading-relaxed">
                        {selectedAuditLog.summary}
                      </div>
                    </div>

                    {Array.isArray(selectedAuditLog.meta?.changes) && selectedAuditLog.meta.changes.length > 0 && (
                      <div className="space-y-2">
                        <div className="font-semibold text-slate-900">Đối chiếu thay đổi (Trước / Sau)</div>
                        <table className="w-full text-left border-collapse text-xs border border-slate-200 rounded-lg overflow-hidden">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold">
                              <th className="py-2 px-3">Trường dữ liệu</th>
                              <th className="py-2 px-3">Trước</th>
                              <th className="py-2 px-3">Sau</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedAuditLog.meta.changes.map((ch, idx) => (
                              <tr key={idx}>
                                <td className="py-2 px-3 font-medium text-slate-900">{ch.label}</td>
                                <td className="py-2 px-3 text-slate-600 line-through">{ch.before}</td>
                                <td className="py-2 px-3 font-semibold text-[var(--fdl-primary-text)]">{ch.after}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </SideDrawer>
            </div>
          )}

          {/* ==================== SPOKE 12: XÓA / ĐỔ DỮ LIỆU MẪU ==================== */}
          {settingsTab === 'clear_demo' && (
            <div className="space-y-8">
              <SpokeSection
                id="sec-clear-demo"
                title="Dữ liệu mẫu theo ngành & Dọn sạch dữ liệu dùng thử"
                description="Đổ bộ dữ liệu mẫu theo đúng ngành đang chọn (đầy đủ 8 Core + 12 Module) hoặc xóa sạch toàn bộ bản ghi mẫu. Dữ liệu thật bạn tự tạo (isDemo = false) luôn được giữ nguyên 100%."
              >
                <div className="py-3 flex items-center justify-between gap-4 flex-wrap border-t border-b border-slate-100">
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="text-xs font-semibold text-slate-900">Quản lý dữ liệu mẫu ngành {activeSettingsPreset?.name || ''}</div>
                    <div className="text-[11px] font-light text-slate-900">
                      Cả hai thao tác đều yêu cầu xác nhận 2 bước và không làm ảnh hưởng đến dữ liệu thật của cửa hàng.
                    </div>
                    {clearedDemoMsg && (
                      <div className="text-xs font-semibold text-[var(--fdl-primary-text)] pt-1">{clearedDemoMsg}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {typeof onSeedDemoData === 'function' && (
                      <button
                        type="button"
                        disabled={seedingDemo || clearingDemo}
                        onClick={() => setConfirmSeedDemo(true)}
                        className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{seedingDemo ? 'Đang đổ dữ liệu...' : 'Đổ dữ liệu mẫu theo ngành'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={clearingDemo || seedingDemo}
                      onClick={() => setConfirmClearDemo(true)}
                      className="h-9 px-3.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-600 inline-flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{clearingDemo ? 'Đang xóa...' : 'Xóa dữ liệu mẫu'}</span>
                    </button>
                  </div>
                </div>
              </SpokeSection>
            </div>
          )}

          {/* ==================== SPOKE 13: GÓI DỊCH VỤ & HẠN MỨC ==================== */}
          {settingsTab === 'subscription' && (
            <div className="space-y-8">
              <PricingSection
                currentTier={tier}
                industryId={selectedIndustryId || industryId}
                initialPlanId={upgradeTarget.planId}
                initialPlanSeq={upgradeTarget.seq}
                user={user}
                workspace={workspace}
                wsId={resolvedWsId}
                linkedEmailStatus={linkedEmailStatus}
                entitlement={activeEntitlement}
                limits={limits}
                usage={usage}
                productsCount={resolvedProductsCount}
                monthlyOrdersCount={resolvedMonthlyOrdersCount}
                staffCount={resolvedStaffCount}
                devicesCount={resolvedDevicesCount}
                branchesCount={effectiveBranchesCount}
                warehousesCount={effectiveWarehousesCount}
                proActionsCount={resolvedProActionsCount}
                hasPriorPaidBaseOrder={hasPriorPaidBaseOrder}
                firstTimeBonusMonths={firstTimeBonusMonths}
                autoCheckout={Boolean(upgradeTarget.autoCheckout)}
                renewMode={Boolean(upgradeTarget.renewMode)}
                coreVersion={versionInfo?.currentCoreVer || CORE_VERSION}
                industryVersion={versionInfo?.currentIndVer || preset?.version || 'v1.0.0'}
                onCheckoutStepChange={setIsSubscriptionCheckoutActive}
                onSelectFree={() => {
                  setIsSubscriptionCheckoutActive(false);
                  setSettingsTab('profile');
                }}
                onRequireLogin={onSignInGoogle || onOpenPricing}
                onUpgradeSuccess={() =>
                  onLogAudit?.('UPDATE', 'Gói dịch vụ', 'Kích hoạt nâng cấp gói thành công qua VietQR')
                }
              />

              {!isSubscriptionCheckoutActive && (
                <>
                  <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
                <div className="px-4 py-3 space-y-1">
                  <div className="text-[11px] font-light text-slate-900">Gói hiện tại</div>
                  <div className="text-sm font-bold font-heading text-slate-900 truncate">{currentPlanLabel}</div>
                </div>
                <div className="px-4 py-3 space-y-1">
                  <div className="text-[11px] font-light text-slate-900">Chi nhánh / Kho</div>
                  <div className="text-sm font-bold font-heading text-slate-900 tabular-nums">
                    {effectiveBranchesCount}/{maxBranchesLabel} Chi nhánh • {effectiveWarehousesCount}/{maxWarehousesLabel} Kho
                  </div>
                </div>
                <div className="px-4 py-3 space-y-1">
                  <div className="text-[11px] font-light text-slate-900">Ngành hàng</div>
                  <div className="text-sm font-bold font-heading text-slate-900 truncate">{resolvedIndustryName}</div>
                </div>
                <div className="px-4 py-3 space-y-1">
                  <div className="text-[11px] font-light text-slate-900">Hạn sử dụng</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {expiryMeta.kind === 'lifetime' ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--fdl-primary-text)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                        <span>{expiryMeta.label}</span>
                      </span>
                    ) : expiryMeta.kind === 'unlimited' ? (
                      <span className="text-sm font-bold font-heading text-slate-900">
                        {/không giới hạn/i.test(expiryMeta.label || '')
                          ? normTier === 'free'
                            ? 'Đang sử dụng'
                            : 'Đang hoạt động'
                          : expiryMeta.label}
                      </span>
                    ) : (
                      <>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                            expiryMeta.kind === 'danger'
                              ? 'text-rose-700'
                              : expiryMeta.kind === 'warn'
                              ? 'text-amber-700'
                              : 'text-[var(--fdl-primary-text)]'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              expiryMeta.kind === 'danger'
                                ? 'bg-rose-600'
                                : expiryMeta.kind === 'warn'
                                ? 'bg-amber-500'
                                : 'bg-[var(--fdl-primary)]'
                            }`}
                          />
                          <span>{expiryMeta.label}</span>
                        </span>
                        {expiryMeta.dateStr && (
                          <span className="text-[11px] font-mono font-light text-slate-900 tabular-nums">
                            {expiryMeta.dateStr}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[13px] font-semibold font-heading text-slate-900">Lịch sử mua hàng</h3>
                </div>
                <div className="overflow-x-auto">
                  {!user ? (
                    <div className="py-6 text-center space-y-1.5 border-t border-slate-100">
                      <div className="text-xs font-semibold text-slate-900">Đăng nhập để xem lịch sử giao dịch</div>
                      <p className="text-xs font-light text-slate-900">
                        Các đơn nâng cấp và gia hạn gắn với tài khoản của bạn sẽ hiển thị tại đây.
                      </p>
                    </div>
                  ) : loadingBillingOrders ? (
                    <div className="py-6 text-xs font-light text-slate-900 text-center border-t border-slate-100">Đang tải lịch sử mua hàng...</div>
                  ) : billingOrders.length === 0 ? (
                    <div className="py-6 text-center space-y-1.5 border-t border-slate-100">
                      <div className="text-xs font-semibold text-slate-900">Chưa có giao dịch nâng cấp nào</div>
                      <p className="text-xs font-light text-slate-900">
                        Khi thanh toán nâng cấp hoặc gia hạn, hóa đơn sẽ lưu tự động tại đây.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700">
                          <th className="px-3.5 py-2.5">Mã đơn</th>
                          <th className="px-3.5 py-2.5">Ngày tạo</th>
                          <th className="px-3.5 py-2.5">Gói dịch vụ</th>
                          <th className="px-3.5 py-2.5 text-right">Số tiền</th>
                          <th className="px-3.5 py-2.5">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {billingOrders.map((ord) => {
                          const paid = String(ord.status || '').toUpperCase() === 'PAID';
                          const rawDate = ord.paid_at || ord.created_at;
                          let dateDisplay = '—';
                          if (rawDate) {
                            const dt = new Date(rawDate);
                            if (!Number.isNaN(dt.getTime())) {
                              const dd = String(dt.getDate()).padStart(2, '0');
                              const mm = String(dt.getMonth() + 1).padStart(2, '0');
                              const hh = String(dt.getHours()).padStart(2, '0');
                              const mi = String(dt.getMinutes()).padStart(2, '0');
                              dateDisplay = `${dd}/${mm}/${dt.getFullYear()} ${hh}:${mi}`;
                            }
                          }
                          return (
                            <tr
                              key={ord.order_id}
                              className="group hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100"
                            >
                              <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">{ord.order_id}</td>
                              <td className="px-3.5 py-2.5 font-light text-slate-900 tabular-nums">{dateDisplay}</td>
                              <td className="px-3.5 py-2.5 font-medium text-slate-900">{ord.product_name}</td>
                              <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900 tabular-nums">
                                {formatVnd(ord.amount)}
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-semibold ${
                                    paid ? 'text-[var(--fdl-primary-text)]' : 'text-amber-700'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      paid ? 'bg-[var(--fdl-primary)]' : 'bg-amber-500'
                                    }`}
                                  />
                                  {paid ? 'Đã thanh toán' : 'Chờ chuyển khoản'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {testPrintPayload && (
        <ReceiptModal
          docType={testPrintPayload.docType}
          order={testPrintPayload.order}
          docData={testPrintPayload.docData}
          workspace={livePreviewWorkspace}
          catalogs={safeCatalogs}
          shopBrand={livePreviewShopBrand}
          preset={preset}
          onClose={() => setTestPrintPayload(null)}
        />
      )}

      <SideDrawer
        open={catalogDrawer.open}
        onClose={() => setCatalogDrawer((prev) => ({ ...prev, open: false }))}
        title={
          catalogDrawer.mode === 'add'
            ? `Thêm mới vào ${CATALOG_GROUPS_META.find((c) => c.id === catalogDrawer.categoryId)?.title || 'Danh mục'}`
            : `Chỉnh sửa ${CATALOG_GROUPS_META.find((c) => c.id === catalogDrawer.categoryId)?.title || 'Danh mục'}`
        }
        onSubmit={handleCatalogDrawerSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCatalogDrawer((prev) => ({ ...prev, open: false }))}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isOverLocationQuota}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold"
            >
              Lưu thay đổi
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {catalogDrawer.categoryId === 'paymentAccounts'
                ? 'Tên tài khoản / Quỹ *'
                : catalogDrawer.categoryId === 'warehouses'
                ? 'Tên kho / Chi nhánh *'
                : 'Tên mục *'}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={catalogDrawer.name}
              onChange={(e) => setCatalogDrawer((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="Nhập tên hiển thị..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>

          {catalogDrawer.categoryId === 'expenseCategories' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phân loại chi phí</label>
              <SaasSelect
                size="md"
                accentColor={activeTheme.primary}
                value={catalogDrawer.kind}
                onChange={(v) => setCatalogDrawer((prev) => ({ ...prev, kind: v }))}
                options={[
                  { value: 'variable', label: 'Biến phí' },
                  { value: 'fixed', label: 'Định phí' },
                ]}
              />
            </div>
          )}

          {catalogDrawer.categoryId === 'paymentAccounts' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Loại quỹ</label>
                <SaasSelect
                  size="md"
                  accentColor={activeTheme.primary}
                  value={catalogDrawer.accType}
                  onChange={(v) => setCatalogDrawer((prev) => ({ ...prev, accType: v }))}
                  options={[
                    { value: 'bank', label: 'Ngân hàng' },
                    { value: 'ewallet', label: 'Ví điện tử' },
                    { value: 'cash', label: 'Tiền mặt' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Số tài khoản (nếu có)</label>
                <input
                  type="text"
                  value={catalogDrawer.accNo}
                  onChange={(e) => setCatalogDrawer((prev) => ({ ...prev, accNo: e.target.value }))}
                  placeholder="Số tài khoản ngân hàng hoặc SĐT ví"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </>
          )}

          {catalogDrawer.categoryId === 'warehouses' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Loại địa điểm</label>
                <SaasSelect
                  size="md"
                  accentColor={activeTheme.primary}
                  value={catalogDrawer.whKind || 'branch'}
                  onChange={(v) => setCatalogDrawer((prev) => ({ ...prev, whKind: v }))}
                  options={[
                    { value: 'branch', label: 'Chi nhánh bán hàng' },
                    { value: 'warehouse', label: 'Kho hàng' },
                  ]}
                />
              </div>
              {isOverLocationQuota && (
                <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 space-y-1">
                  <div>
                    Đã đạt giới hạn{' '}
                    {targetLocationKind === 'branch'
                      ? `${maxBranchesLabel} chi nhánh`
                      : `${maxWarehousesLabel} kho hàng`}{' '}
                    của gói hiện tại.
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCatalogDrawer((prev) => ({ ...prev, open: false }));
                      setSettingsTab('subscription');
                    }}
                    className="font-semibold text-[var(--fdl-primary-text)] hover:underline"
                  >
                    Nâng cấp hoặc mua thêm tại Gói dịch vụ &amp; Hạn mức
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Người phụ trách</label>
                <input
                  type="text"
                  value={catalogDrawer.whMgr}
                  onChange={(e) => setCatalogDrawer((prev) => ({ ...prev, whMgr: e.target.value }))}
                  placeholder="Tên quản lý"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Địa chỉ kho / chi nhánh</label>
                <AddressPicker2Level
                  compact
                  province={catalogDrawer.whProvince || ''}
                  ward={catalogDrawer.whWard || ''}
                  detail={catalogDrawer.whAddr || ''}
                  onChangeAll={(next) =>
                    setCatalogDrawer((prev) => ({
                      ...prev,
                      whProvince: next.province,
                      whWard: next.ward,
                      whAddr: next.detail,
                    }))
                  }
                  detailPlaceholder="Số nhà, đường..."
                />
              </div>
            </>
          )}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={confirmCatalogAction.open}
        tone={confirmCatalogAction.type === 'delete' ? 'danger' : 'primary'}
        title={confirmCatalogAction.title}
        description={confirmCatalogAction.description}
        confirmLabel={confirmCatalogAction.confirmLabel}
        onClose={() => setConfirmCatalogAction((prev) => ({ ...prev, open: false }))}
        onConfirm={handleConfirmCatalogDelete}
      />

      <PasswordConfirmDialog
        open={pwdDialogOpen}
        title="Xác thực trước khi xuất Excel"
        description="Tính năng yêu cầu mật khẩu khi xuất file Excel đang được bật. Vui lòng xác nhận mật khẩu tài khoản để tải file Nhật ký hệ thống."
        user={user}
        isDemoMode={!user}
        onCancel={() => setPwdDialogOpen(false)}
        onVerified={() => {
          setPwdDialogOpen(false);
          exportAuditLogsToExcel();
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmRevokeSessId)}
        tone="danger"
        title="Xác nhận đăng xuất từ xa"
        description="Thiết bị này sẽ bị buộc đăng xuất ngay lập tức khỏi cửa hàng. Bạn chắc chắn muốn tiếp tục?"
        confirmLabel="Đăng xuất từ xa"
        onClose={() => setConfirmRevokeSessId('')}
        onConfirm={() => {
          if (confirmRevokeSessId) onRevokeSession?.(confirmRevokeSessId);
        }}
      />

      <ConfirmDialog
        open={confirmRegenerateCode}
        tone="danger"
        title="Tạo lại mã link đăng nhập mới?"
        description="Link đăng nhập cũ sẽ ngừng hoạt động ngay lập tức. Nhân viên cần sử dụng đường dẫn mới để đăng nhập cửa hàng."
        confirmLabel="Tạo lại mã mới"
        onClose={() => setConfirmRegenerateCode(false)}
        onConfirm={handleConfirmRegenerateShopCode}
      />

      <ConfirmDialog
        open={Boolean(pendingIndustryChange)}
        tone="primary"
        title="Xác nhận đổi ngành nghề"
        description={
          pendingIndustryChange
            ? `Đổi sang ngành "${
                pendingIndustryChange.name ||
                resolveIndustryPreset(pendingIndustryChange.id, pendingIndustryChange.customName).name
              }" sẽ cập nhật thuật ngữ hiển thị và gợi ý danh mục phù hợp. Toàn bộ sản phẩm, đơn hàng và sổ thu chi hiện có được giữ nguyên 100%.`
            : ''
        }
        confirmLabel="Đổi ngành nghề"
        onClose={() => setPendingIndustryChange(null)}
        onConfirm={() => {
          if (!pendingIndustryChange) return;
          const nextId = pendingIndustryChange.id;
          const nextCustom = pendingIndustryChange.customName || '';
          const nextPreset = resolveIndustryPreset(nextId, nextCustom);
          setPendingIndustryChange(null);
          setSelectedIndustryId(nextId);
          setCustomIndustryName(nextCustom);
          setDraftCustomIndustryName(nextCustom);
          setSelectedBusinessTypes(
            getDefaultBusinessTypesForIndustry(nextId === 'custom' ? 'retail_fnb' : nextId)
          );
          const shouldSwitchName =
            Boolean(nextPreset?.defaultShopName) && isPresetOrGenericShopName(shopName, nextId);
          const nextShopName = shouldSwitchName
            ? nextPreset.defaultShopName
            : shopName.trim() || 'Cửa hàng của tôi';
          const isTaglineGeneric =
            !shopTagline.trim() ||
            INDUSTRY_CATEGORIES_L1.some((c) => c.shortDesc && c.shortDesc === shopTagline.trim());
          const nextTagline = isTaglineGeneric && nextPreset?.shortDesc ? nextPreset.shortDesc : shopTagline.trim();
          if (shouldSwitchName) {
            setShopName(nextShopName);
            initialShopNameRef.current = nextShopName;
            try {
              localStorage.setItem(sk('fdl_pos_shop_name'), nextShopName);
            } catch {}
          }
          if (nextTagline !== shopTagline.trim()) {
            setShopTagline(nextTagline);
          }
          const nextBrandPayload = {
            shopName: nextShopName,
            tagline: nextTagline,
            customIndustryName: nextCustom,
            logoUrl,
            phone: shopPhone.trim(),
            province: province.trim(),
            ward: ward.trim(),
            address: shopAddress.trim(),
            receiptFooter: receiptFooter.trim(),
            receiptWifi: receiptWifi.trim(),
            themeId,
            secondaryThemeId,
            tertiaryThemeId,
            posShowImages,
          };
          saveShopBrand(nextBrandPayload, scope);
          onBrandChange?.(nextBrandPayload);
          const defaultNextToggles = resolveIndustryPosFeatures(nextPreset, null);
          const syncedNext = syncModulesAndPosToggles(
            nextPreset?.modules || [],
            defaultNextToggles,
            nextPreset
          );
          setEnabledModules(syncedNext.enabledModules);
          setPosFeatureToggles(syncedNext.posFeatureToggles);
          setEnableKitchenFlow(Boolean(syncedNext.posFeatureToggles.enableKitchenFlow));
          onWorkspaceUpdate?.({
            industry: nextId,
            industryId: nextId,
            customIndustryName: nextCustom,
            enabledModules: syncedNext.enabledModules,
            posFeatureToggles: syncedNext.posFeatureToggles,
            enableKitchenFlow: Boolean(syncedNext.posFeatureToggles.enableKitchenFlow),
            ...(shouldSwitchName ? { shopName: nextShopName, name: nextShopName } : {}),
            ...(nextTagline !== shopTagline.trim() ? { tagline: nextTagline } : {}),
          });
          onIndustryChange?.(nextId, nextCustom);
        }}
      />

      <ConfirmDialog
        open={confirmDisconnectVtp}
        tone="danger"
        title="Ngắt kết nối Viettel Post?"
        description="Hệ thống sẽ xóa API Token Viettel Post khỏi cửa hàng. Các đơn đã đẩy trước đó vẫn được giữ nguyên mã vận đơn."
        confirmLabel="Ngắt kết nối"
        onClose={() => setConfirmDisconnectVtp(false)}
        onConfirm={handleExecuteDisconnectVtp}
      />

      <ConfirmDialog
        open={confirmDisconnectGhn}
        tone="danger"
        title="Ngắt kết nối Giao Hàng Nhanh (GHN)?"
        description="Hệ thống sẽ xóa API Token GHN khỏi cửa hàng. Các đơn đã đẩy trước đó vẫn được giữ nguyên mã vận đơn."
        confirmLabel="Ngắt kết nối"
        onClose={() => setConfirmDisconnectGhn(false)}
        onConfirm={handleExecuteDisconnectGhn}
      />

      <ConfirmDialog
        open={confirmDisconnectGhtk}
        tone="danger"
        title="Ngắt kết nối Giao Hàng Tiết Kiệm (GHTK)?"
        description="Hệ thống sẽ xóa API Token GHTK khỏi cửa hàng. Các đơn đã đẩy trước đó vẫn được giữ nguyên mã vận đơn."
        confirmLabel="Ngắt kết nối"
        onClose={() => setConfirmDisconnectGhtk(false)}
        onConfirm={handleExecuteDisconnectGhtk}
      />

      <ConfirmDialog
        open={confirmDisconnectFoodApp}
        tone="danger"
        title="Ngắt kết nối Sàn Food App (GrabFood & ShopeeFood)?"
        description="Hệ thống sẽ xóa cấu hình API & Webhook Food App khỏi cửa hàng. Các đơn đã đồng bộ trước đó vẫn được giữ nguyên."
        confirmLabel="Ngắt kết nối"
        onClose={() => setConfirmDisconnectFoodApp(false)}
        onConfirm={handleExecuteDisconnectFoodApp}
      />

      <ConfirmDialog
        open={confirmDisconnectPg}
        tone="danger"
        title="Ngắt kết nối Webhook xác nhận VietQR?"
        description="Hệ thống sẽ xóa API Key / Secure Token khỏi cửa hàng và tắt tự động báo Đã nhận tiền khi khách chuyển khoản VietQR."
        confirmLabel="Ngắt kết nối"
        onClose={() => setConfirmDisconnectPg(false)}
        onConfirm={handleExecuteDisconnectPaymentGateway}
      />

      <SideDrawer
        open={Boolean(passcodeReauthIntent)}
        onClose={() => {
          if (!otpBusy) setPasscodeReauthIntent('');
        }}
        title={
          passcodeReauthIntent === 'disable'
            ? 'Xác nhận Email OTP để tắt Passcode'
            : 'Quên Passcode — Xác nhận Email OTP'
        }
        subtitle={
          otpStep === 'email'
            ? 'Bước 1/2: Nhập đúng Email Chủ cửa hàng để nhận mã OTP 6 chữ số'
            : 'Bước 2/2: Nhập mã OTP từ Email để hoàn tất'
        }
        onSubmit={otpStep === 'email' ? handleSendSettingsPasscodeOtp : handleVerifySettingsPasscodeOtp}
        footer={
          <>
            <button
              type="button"
              disabled={otpBusy}
              onClick={() => {
                if (otpStep === 'verify') {
                  setOtpStep('email');
                  setOtpError('');
                  setOtpInfoMsg('');
                } else {
                  setPasscodeReauthIntent('');
                }
              }}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              {otpStep === 'verify' ? 'Gửi lại mã' : 'Hủy'}
            </button>
            <button
              type="submit"
              disabled={otpBusy || otpPreviewLoading}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {otpStep === 'email'
                ? otpBusy
                  ? 'Đang gửi OTP...'
                  : 'Gửi mã OTP'
                : otpBusy
                ? 'Đang xác nhận...'
                : passcodeReauthIntent === 'disable'
                ? 'Xác nhận tắt Passcode'
                : 'Lưu Passcode mới'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {otpError && (
            <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
              {otpError}
            </div>
          )}
          {otpInfoMsg && (
            <div role="status" className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-medium text-slate-900">
              {otpInfoMsg}
            </div>
          )}

          {otpStep === 'email' ? (
            <div className="space-y-3">
              <p className="text-xs font-light text-slate-900 leading-relaxed">
                {otpPreviewLoading
                  ? 'Đang kiểm tra Email Chủ cửa hàng...'
                  : otpMaskedEmail
                  ? <>Nhập đúng địa chỉ Email Chủ cửa hàng (<strong className="font-mono font-semibold">{otpMaskedEmail}</strong>) để nhận mã OTP 6 chữ số.</>
                  : 'Nhập đúng địa chỉ Email Chủ cửa hàng để nhận mã OTP 6 chữ số.'}
              </p>
              <div>
                <label htmlFor="settings-otp-confirm-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Chủ cửa hàng *
                </label>
                <input
                  id="settings-otp-confirm-email"
                  type="email"
                  required
                  disabled={otpPreviewLoading || otpBusy}
                  value={otpConfirmEmail}
                  onChange={(e) => {
                    setOtpConfirmEmail(e.target.value);
                    if (otpError) setOtpError('');
                  }}
                  placeholder="ten@gmail.com"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="settings-otp-code" className="block text-xs font-medium text-slate-700 mb-1">
                  Mã OTP 6 chữ số (trong Email) *
                </label>
                <input
                  id="settings-otp-code"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  required
                  disabled={otpBusy}
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (otpError) setOtpError('');
                  }}
                  placeholder="000000"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>

              {passcodeReauthIntent !== 'disable' && (
                <>
                  <div>
                    <label htmlFor="settings-otp-new-passcode" className="block text-xs font-medium text-slate-700 mb-1">
                      Passcode mới (6 chữ số) *
                    </label>
                    <input
                      id="settings-otp-new-passcode"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      required
                      disabled={otpBusy}
                      value={otpNewPasscode}
                      onChange={(e) => setOtpNewPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-otp-confirm-passcode" className="block text-xs font-medium text-slate-700 mb-1">
                      Nhập lại Passcode mới *
                    </label>
                    <input
                      id="settings-otp-confirm-passcode"
                      type="password"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      required
                      disabled={otpBusy}
                      value={otpConfirmPasscode}
                      onChange={(e) => setOtpConfirmPasscode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white font-mono text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={confirmDisablePasscode}
        tone="danger"
        title="Tắt Passcode Quản lý 6 số?"
        description="Sau khi tắt, Passcode 6 số sẽ bị xóa và chế độ Khóa máy này ở Quầy POS sẽ tự động tắt."
        confirmLabel="Tắt Passcode"
        onClose={() => setConfirmDisablePasscode(false)}
        onConfirm={() => {
          setConfirmDisablePasscode(false);
          onUpdateSecurityConfig?.(
            { ...safeSec, managerPasscodeHash: '', posLockEnabled: false },
            'Tắt Passcode Quản lý 6 số'
          );
          const targetWsId = resolvedWsId || 'demo';
          setPosLockModeStorage(targetWsId, false);
          setPosLockMode(false);
          onPosLockModeChange?.(false);
          try {
            window.dispatchEvent(
              new CustomEvent('fdl:pos-lock-changed', {
                detail: { wsId: targetWsId, enabled: false },
              })
            );
          } catch {}
          setPasscodeEditorOpen(false);
          setPasscodeCurrentInput('');
          setPasscodeNewInput('');
          setPasscodeConfirmInput('');
          setPasscodeOwnerReauthed(false);
          setPasscodeFeedback({ tone: 'ok', text: 'Đã tắt Passcode Quản lý 6 số.' });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteShiftTpl)}
        tone="danger"
        title={`Xóa khung ca "${confirmDeleteShiftTpl?.name || ''}"?`}
        description="Khung ca này sẽ không còn xuất hiện trong danh sách Mở ca POS, Bếp / Bar và Xếp lịch ca mới. Các phiếu ca cũ vẫn được giữ nguyên."
        confirmLabel="Xóa khung ca"
        onClose={() => setConfirmDeleteShiftTpl(null)}
        onConfirm={() => {
          if (!confirmDeleteShiftTpl) return;
          setShiftTemplates((prev) =>
            normalizeShiftTemplates(prev.filter((item) => item.id !== confirmDeleteShiftTpl.id))
          );
          if (editingShiftTplId === confirmDeleteShiftTpl.id) setEditingShiftTplId('');
          setConfirmDeleteShiftTpl(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteArea)}
        tone="danger"
        title={`Xóa khu vực "${confirmDeleteArea?.name || ''}"?`}
        description={`Khu vực này đang có ${confirmDeleteArea?.tables?.length || 0} bàn (${(confirmDeleteArea?.tables || []).join(', ')}). Sau khi xóa, danh sách bàn này sẽ không còn hiển thị trên sơ đồ bàn POS.`}
        confirmLabel="Xóa khu vực"
        onClose={() => setConfirmDeleteArea(null)}
        onConfirm={() => {
          if (!confirmDeleteArea) return;
          setTableAreas((prev) => prev.filter((a) => a.id !== confirmDeleteArea.id));
          if (editingAreaId === confirmDeleteArea.id) setEditingAreaId('');
          setConfirmDeleteArea(null);
        }}
      />

      <ConfirmDialog
        open={confirmSeedDemo}
        tone="primary"
        title="Đổ dữ liệu mẫu theo ngành"
        description={`Hệ thống sẽ nạp lại bộ dữ liệu mẫu đầy đủ (8 Core + 12 Module) cho ngành "${activeSettingsPreset?.name || 'hiện tại'}". Toàn bộ dữ liệu thật bạn tự tạo (isDemo = false) được giữ nguyên 100%.`}
        confirmLabel="Đổ dữ liệu mẫu"
        onClose={() => setConfirmSeedDemo(false)}
        onConfirm={async () => {
          setSeedingDemo(true);
          try {
            await onSeedDemoData?.(selectedIndustryId || industryId);
            onLogAudit?.('CREATE', 'Dữ liệu mẫu', `Đổ dữ liệu mẫu theo ngành ${activeSettingsPreset?.name || selectedIndustryId || industryId}`);
            setClearedDemoMsg(`Đã nạp xong bộ dữ liệu mẫu ngành "${activeSettingsPreset?.name || ''}".`);
          } finally {
            setSeedingDemo(false);
          }
        }}
      />

      <ConfirmDialog
        open={confirmClearDemo}
        tone="danger"
        title="Xác nhận xóa dữ liệu mẫu"
        description="Xóa toàn bộ sản phẩm, đơn hàng, sổ quỹ, nhân sự và ca mẫu khởi tạo? Dữ liệu bạn tự tạo sẽ được giữ nguyên."
        confirmLabel="Xóa hết dữ liệu mẫu"
        onClose={() => setConfirmClearDemo(false)}
        onConfirm={async () => {
          setClearingDemo(true);
          try {
            await onClearDemoData?.();
            onLogAudit?.('DELETE', 'Dữ liệu mẫu', 'Xóa toàn bộ dữ liệu mẫu khởi tạo');
            setClearedDemoMsg('Đã xóa sạch toàn bộ dữ liệu mẫu. Bạn có thể bắt đầu nhập dữ liệu thật.');
          } catch (err) {
            setClearedDemoMsg(`Không thể xóa hết dữ liệu mẫu: ${err?.message || 'Vui lòng thử lại'}`);
          } finally {
            setClearingDemo(false);
          }
        }}
      />
      <SideDrawer
        open={termsModalOpen}
        onClose={() => setTermsModalOpen(false)}
        title="Điều khoản sử dụng dịch vụ"
        subtitle="Hệ sinh thái quản lý bán hàng File Đi Làm"
        widthClass="max-w-2xl"
      >
        <div className="space-y-4 text-xs text-slate-900 leading-relaxed">
          <div className="space-y-1.5">
            <h3 className="text-[13px] font-semibold font-heading text-slate-900">1. Quyền sở hữu &amp; Bảo mật dữ liệu cửa hàng</h3>
            <p className="font-light">
              Toàn bộ dữ liệu sản phẩm, đơn hàng, sổ quỹ và khách hàng thuộc quyền sở hữu hoàn toàn của Chủ cửa hàng. Hệ thống cam kết tách biệt dữ liệu từng gian hàng và hỗ trợ xuất toàn bộ dữ liệu ra file Excel bất kỳ lúc nào.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-[13px] font-semibold font-heading text-slate-900">2. Tài khoản, Gói dịch vụ &amp; Gia hạn</h3>
            <p className="font-light">
              Gói Miễn phí 0đ mở đầy đủ 8 phân hệ cốt lõi. Khi nâng cấp gói trả phí hoặc mở rộng chi nhánh/kho hàng, hệ thống kích hoạt tự động theo đúng kỳ hạn đã thanh toán qua VietQR và bảo lưu 100% dữ liệu hiện có.
            </p>
          </div>
          <div className="space-y-1.5">
            <h3 className="text-[13px] font-semibold font-heading text-slate-900">3. Lưu ý chứng từ &amp; Hỗ trợ kỹ thuật</h3>
            <p className="font-light">
              Phiếu tính tiền in từ quầy POS phục vụ quản lý bán hàng nội bộ. Mọi yêu cầu hỗ trợ cài đặt máy in, nhập liệu hoặc đối soát gói cước vui lòng liên hệ Hotline / Zalo: <strong className="font-semibold">0938.134.576</strong>.
            </p>
          </div>
        </div>
      </SideDrawer>
    </div>
  );
}

const FEEDBACK_RATING_LABELS = {
  1: 'Chưa hài lòng',
  2: 'Cần cải thiện',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Rất hài lòng',
};

export function PublicFeedbackView({ shopCode = '', orderId = '', onBackToHome }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [shopInfo, setShopInfo] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cleanShop = String(shopCode || '').trim();
    const cleanOrder = String(orderId || '').trim();
    if (!cleanShop || !cleanOrder) {
      setLoadError('Liên kết phản hồi chưa đầy đủ mã cửa hàng hoặc mã hóa đơn.');
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    setLoadError('');
    const params = new URLSearchParams({ s: cleanShop, o: cleanOrder });
    fetch(`/api/webapp/public-feedback?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then(async (resp) => {
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data?.ok === false || data?.error) {
          throw new Error(data?.message || data?.error || `HTTP_${resp.status}`);
        }
        if (cancelled) return;
        setShopInfo(data);
        if (data?.alreadySubmitted) {
          const prevRating = Number(data?.existingRating);
          if (prevRating >= 1 && prevRating <= 5) setRating(prevRating);
          setSubmitted(true);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          translateAppError(err, 'Không tìm thấy thông tin hóa đơn để đánh giá.')
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shopCode, orderId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');
    setSubmitting(true);
    try {
      const resp = await fetch('/api/webapp/public-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          s: String(shopCode || '').trim(),
          o: String(orderId || '').trim(),
          rating: Math.max(1, Math.min(5, Number(rating) || 5)),
          comment: String(comment || '').trim().slice(0, 1000),
          customerName: String(customerName || '').trim().slice(0, 120),
          customerPhone: String(customerPhone || '').trim().slice(0, 30),
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data?.ok === false || data?.error) {
        throw new Error(data?.message || data?.error || `HTTP_${resp.status}`);
      }
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        translateAppError(err, 'Chưa gửi được đánh giá. Vui lòng thử lại.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {shopInfo?.logoUrl ? (
            <img
              src={shopInfo.logoUrl}
              alt={shopInfo.shopName || 'Logo'}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {(shopInfo?.shopName || 'F').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-sm font-semibold text-slate-900 truncate">
              {shopInfo?.shopName || 'Đánh giá trải nghiệm mua hàng'}
            </h1>
            <p className="text-[11px] font-light text-slate-900 truncate">
              {shopInfo?.tagline || 'Ý kiến của bạn giúp cửa hàng phục vụ tốt hơn mỗi ngày'}
            </p>
          </div>
        </div>
        {typeof onBackToHome === 'function' && (
          <button
            type="button"
            onClick={onBackToHome}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0"
          >
            Trang chủ
          </button>
        )}
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="space-y-4 py-8">
            <div className="h-6 w-48 rounded bg-slate-100 animate-pulse" />
            <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
            <div className="h-36 rounded-lg bg-slate-100 animate-pulse" />
          </div>
        ) : loadError ? (
          <div className="py-10 space-y-3 border-l-2 border-rose-500 pl-4">
            <h2 className="text-sm font-semibold text-slate-900">Không thể mở trang đánh giá</h2>
            <p className="text-xs font-light text-slate-900">{loadError}</p>
            {typeof onBackToHome === 'function' && (
              <button
                type="button"
                onClick={onBackToHome}
                className="h-9 px-4 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Về trang chủ File Đi Làm
              </button>
            )}
          </div>
        ) : submitted ? (
          <div className="py-8 space-y-5 border-t border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold font-heading text-slate-900">
                  Cảm ơn bạn đã gửi đánh giá!
                </h2>
                <p className="text-xs font-light text-slate-900">
                  Cửa hàng <span className="font-semibold">{shopInfo?.shopName}</span> đã ghi nhận phản hồi của bạn cho hóa đơn{' '}
                  <span className="font-mono font-semibold">{shopInfo?.orderId || orderId}</span>.
                </p>
              </div>
            </div>

            <div className="border-y border-slate-200 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Mức độ hài lòng</span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                  <span>
                    {rating}/5 — {FEEDBACK_RATING_LABELS[rating] || ''}
                  </span>
                </span>
              </div>
              {comment.trim() && (
                <div className="py-2.5 flex items-start justify-between gap-3">
                  <span className="font-light text-slate-900 shrink-0">Nhận xét</span>
                  <span className="text-right text-slate-900">{comment.trim()}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="border-y border-slate-200 divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="font-light text-slate-900">Mã hóa đơn</span>
                <span className="font-mono font-semibold text-slate-900">
                  {shopInfo?.orderId || orderId}
                </span>
              </div>
              {shopInfo?.orderDateStr && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-light text-slate-900">Ngày giao dịch</span>
                  <span className="font-mono text-slate-900">{shopInfo.orderDateStr}</span>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-slate-900">
                Bạn đánh giá trải nghiệm tại cửa hàng thế nào?
              </label>
              <div className="flex items-center gap-2" role="radiogroup" aria-label="Chọn số sao đánh giá">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = starVal <= rating;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      role="radio"
                      aria-checked={rating === starVal}
                      aria-label={`${starVal} sao`}
                      onClick={() => setRating(starVal)}
                      className={`min-w-[44px] min-h-[44px] rounded-lg border flex items-center justify-center transition ${
                        active
                          ? 'border-amber-300 bg-amber-50 text-amber-500'
                          : 'border-slate-200 bg-white text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <Star
                        className={`w-6 h-6 ${active ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                      />
                    </button>
                  );
                })}
                <span className="ml-2 text-xs font-semibold text-slate-900">
                  {FEEDBACK_RATING_LABELS[rating]}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="public-fb-comment" className="block text-xs font-medium text-slate-900">
                Góp ý hoặc nhận xét thêm
              </label>
              <textarea
                id="public-fb-comment"
                rows={4}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full p-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="public-fb-name" className="block text-xs font-medium text-slate-900 mb-1">
                  Tên của bạn
                </label>
                <input
                  id="public-fb-name"
                  type="text"
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label htmlFor="public-fb-phone" className="block text-xs font-medium text-slate-900 mb-1">
                  Số điện thoại
                </label>
                <input
                  id="public-fb-phone"
                  type="tel"
                  maxLength={30}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            {submitError && (
              <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
                {submitError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] px-5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold transition"
            >
              {submitting ? 'Đang gửi đánh giá...' : 'Gửi đánh giá'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
