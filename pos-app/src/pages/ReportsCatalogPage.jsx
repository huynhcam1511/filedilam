import React, { useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import * as XLSX from 'xlsx';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  HelpCircle,
  Lock,
  RefreshCw,
  X,
} from 'lucide-react';
import FilterDropdown from '../components/FilterDropdown';
import PasswordConfirmDialog from '../components/PasswordConfirmDialog';
import EChartBox from '../components/EChartBox';
import SpotlightTour from '../components/SpotlightTour';
import {
  BiChartCard,
  BiKpiStrip,
  BiLockedOverlay,
  BiVisualMatrixTable,
  buildBiPagePayload,
  resolveBiPalette,
} from '../components/charts';
import {
  BI_TIME_OPTIONS,
  LEGACY_TAB_TO_BI_TAB,
  buildAllBiData,
  fmtBiVnd,
  normalizeChannelLabel,
} from '../utils/biMetrics';
import { loadAuditLogs, loadSecurityConfig } from '../services/auditLog';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { getShopTheme, resolveBrandChartColors } from '../services/shopTheme';
import { VN_PROVINCES } from '../services/vnProvinces';
import {
  canUseProAction,
  computeStockDeductions,
  filterByPeriod,
  hasPermission,
  hasTierFeature,
  isWithinHistoryWindow,
  loadPromotions,
  parseItemDate,
} from '../services/quota';

const fmtVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;
const fmtNum = (n) => new Intl.NumberFormat('vi-VN').format(Math.round((Number(n) || 0) * 100) / 100);
const fmtPct = (n) => `${(Number(n) || 0).toFixed(1)}%`;
const fmtShort = (n) => {
  const val = Number(n) || 0;
  if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
  if (Math.abs(val) >= 1000) return `${Math.round(val / 1000)}k`;
  return `${Math.round(val)}đ`;
};

const VALID_REPORT_TABS = new Set([
  'report_revenue',
  'report_products',
  'report_inventory',
  'report_finance',
  'report_promotions',
  'report_staff',
]);

const TAB_TITLES = {
  report_revenue: 'Báo cáo Doanh thu',
  report_products: 'Báo cáo mặt hàng',
  report_inventory: 'Báo cáo kho hàng',
  report_finance: 'Báo cáo tài chính',
  report_promotions: 'Báo cáo khuyến mãi',
  report_staff: 'Báo cáo nhân viên',
};

const TIME_OPTIONS = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: '7d', label: '7 ngày' },
  { value: 'month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'all', label: 'Tất cả' },
  { value: 'custom', label: 'Khoảng tùy chọn' },
];

const TIME_SLOT_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'morning', label: 'Sáng (06h–11h)' },
  { value: 'noon', label: 'Trưa (11h–14h)' },
  { value: 'afternoon', label: 'Chiều (14h–18h)' },
  { value: 'evening', label: 'Tối (18h–23h)' },
];

const COMPARE_OPTIONS = [
  { value: 'prev', label: 'Kỳ trước' },
  { value: 'none', label: 'Không so sánh' },
];

const SUB_REPORTS_BY_TAB = {
  report_revenue: [
    { value: 'overview', label: 'Doanh thu tổng quan' },
    { value: 'order_distribution', label: 'Phân tích Sức mua & Độ ổn định đơn' },
    { value: 'provinces_geo', label: 'Bản đồ Việt Nam 34 Tỉnh/Thành (Geo Map)' },
    { value: 'payment_methods', label: 'Phương thức thanh toán' },
    { value: 'staff_sales', label: 'Theo NV bán' },
    { value: 'cashier', label: 'Thu ngân' },
    { value: 'tax_fees', label: 'Thuế & phí' },
    { value: 'channels', label: 'Kênh bán' },
    { value: 'refunds', label: 'Hoàn tiền' },
    { value: 'cancel_unpaid', label: 'Hủy đơn chưa TT' },
    { value: 'cancel_paid', label: 'Hủy đơn đã TT' },
    { value: 'bookings_deposit', label: 'Đặt lịch / cọc' },
    { value: 'cod', label: 'Giao hàng COD' },
  ],
  report_products: [
    { value: 'categories', label: 'Danh mục mặt hàng' },
    { value: 'top_products', label: 'Mặt hàng bán chạy' },
    { value: 'menu_engineering', label: 'Menu Engineering (4 nhóm món)' },
    { value: 'option_groups', label: 'Nhóm lựa chọn' },
    { value: 'top_combos', label: 'Combo bán chạy' },
    { value: 'cancelled_products', label: 'Mặt hàng đã hủy' },
    { value: 'cancelled_combos', label: 'Combo đã hủy' },
  ],
  report_inventory: [
    { value: 'valuation', label: 'Tồn kho & Giá trị tồn' },
    { value: 'xnt', label: 'Xuất – Nhập – Tồn trong kỳ' },
    { value: 'low_stock', label: 'Sắp hết hàng cần nhập' },
    { value: 'broken_size', label: 'Hàng lẻ size / Cần xả kho' },
    { value: 'rental_roi', label: 'Hiệu suất & ROI Cho thuê Thiết bị' },
    { value: 'bom_consumed', label: 'NVL & BOM đã tiêu hao' },
  ],
  report_finance_owner: [
    { value: 'pnl', label: 'Kết quả kinh doanh (P&L A–H)' },
    { value: 'contract_pnl', label: 'Lời / Lỗ từng Hợp đồng & Dự án' },
    { value: 'profit_product', label: 'Lợi nhuận theo mặt hàng' },
    { value: 'profit_combo', label: 'Lợi nhuận theo combo' },
    { value: 'cashbook', label: 'Sổ quỹ' },
    { value: 'debt_customer', label: 'Công nợ khách hàng' },
    { value: 'debt_supplier', label: 'Công nợ nhà cung cấp' },
  ],
  report_finance_manager: [
    { value: 'cashbook', label: 'Sổ quỹ' },
    { value: 'debt_customer', label: 'Công nợ khách hàng' },
    { value: 'debt_supplier', label: 'Công nợ nhà cung cấp' },
  ],
  report_promotions: [
    { value: 'promo_campaigns', label: 'Báo cáo Khuyến mãi (CTKM)' },
    { value: 'discounts', label: 'Báo cáo Chiết khấu' },
  ],
  report_staff: [
    { value: 'staff_revenue', label: 'Doanh thu theo nhân viên' },
    { value: 'service_efficiency', label: 'Hiệu suất Khoang / Thợ dịch vụ' },
    { value: 'attendance', label: 'Chấm công & Giờ làm / OT' },
    { value: 'commission', label: 'Hoa hồng dịch vụ / bán hàng' },
    { value: 'shifts', label: 'Tổng hợp Chốt ca & Lệch két' },
  ],
};

function toIsoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function resolveAnchorDate(orders = [], cashbook = []) {
  const now = new Date();
  const hasToday =
    filterByPeriod(orders, 'today', now).length > 0 ||
    filterByPeriod(cashbook, 'today', now).length > 0;
  if (hasToday) return now;
  let latest = null;
  [...(orders || []), ...(cashbook || [])].forEach((it) => {
    const d = parseItemDate(it);
    if (d && (!latest || d > latest)) latest = d;
  });
  return latest || now;
}

function resolvePeriodKey(periodSelection, customStart, customEnd, anchor) {
  if (periodSelection === 'yesterday') {
    const y = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1);
    const iso = toIsoDate(y);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === 'last_month') {
    const lm = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
    return `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'custom') {
    const s = customStart || toIsoDate(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    const e = customEnd || toIsoDate(anchor);
    return s <= e ? `custom:${s}..${e}` : `custom:${e}..${s}`;
  }
  return periodSelection || '7d';
}

function resolvePrevPeriodKey(periodSelection, customStart, customEnd, anchor) {
  if (periodSelection === 'today') {
    const y = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1);
    const iso = toIsoDate(y);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === 'yesterday') {
    const d2 = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 2);
    const iso = toIsoDate(d2);
    return `custom:${iso}..${iso}`;
  }
  if (periodSelection === '7d') {
    const end = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 7);
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 13);
    return `custom:${toIsoDate(start)}..${toIsoDate(end)}`;
  }
  if (periodSelection === 'month') {
    const lm = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
    return `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'last_month') {
    const lm2 = new Date(anchor.getFullYear(), anchor.getMonth() - 2, 1);
    return `${lm2.getFullYear()}-${String(lm2.getMonth() + 1).padStart(2, '0')}`;
  }
  if (periodSelection === 'custom' && customStart && customEnd) {
    const s = new Date(customStart);
    const e = new Date(customEnd);
    const days = Math.max(1, Math.round((e - s) / 86400000) + 1);
    const pEnd = new Date(s.getTime() - 86400000);
    const pStart = new Date(pEnd.getTime() - (days - 1) * 86400000);
    return `custom:${toIsoDate(pStart)}..${toIsoDate(pEnd)}`;
  }
  return null;
}

function matchesTimeSlot(item, slot) {
  if (!slot || slot === 'all') return true;
  const raw = String(item?.timeStr || item?.time || '').trim();
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return true;
  const h = Number(m[1]);
  if (slot === 'morning') return h >= 6 && h < 11;
  if (slot === 'noon') return h >= 11 && h < 14;
  if (slot === 'afternoon') return h >= 14 && h < 18;
  if (slot === 'evening') return h >= 18 && h <= 23;
  return true;
}

function isOrderCancelledOrReturned(o) {
  return (
    o?.status === 'refunded' ||
    o?.status === 'cancelled' ||
    o?.shippingStatus === 'returned' ||
    o?.shippingStatus === 'cancelled' ||
    isSoftDeletedRecord(o)
  );
}

function getPaymentLabel(o) {
  const pm = String(o?.paymentMethod || 'cash').toLowerCase();
  if (pm === 'vietqr' || pm === 'qr' || pm === 'transfer') return 'Chuyển khoản (VietQR)';
  if (pm === 'card') return 'Quẹt thẻ';
  if (pm === 'debt') return 'Ghi nợ';
  if (pm === 'cod') return 'Thu hộ COD';
  if (pm === 'split') return 'Kết hợp (Tiền mặt + QR)';
  return 'Tiền mặt';
}

// Compact offline Vietnam 34-province GeoJSON polygons (matching VN_PROVINCES exact names)
const VIETNAM_34_BOUNDS = {
  'Lai Châu': [102.2, 21.95, 103.55, 22.8],
  'Điện Biên': [102.05, 20.95, 103.35, 21.95],
  'Lào Cai': [103.55, 21.65, 104.75, 22.8],
  'Tuyên Quang': [104.75, 21.65, 105.85, 23.25],
  'Cao Bằng': [105.85, 22.35, 106.85, 23.15],
  'Lạng Sơn': [106.2, 21.35, 107.25, 22.35],
  'Sơn La': [103.2, 20.55, 104.75, 21.65],
  'Phú Thọ': [104.75, 20.5, 105.55, 21.65],
  'Thái Nguyên': [105.55, 21.3, 106.2, 22.35],
  'Quảng Ninh': [106.65, 20.85, 108.05, 21.55],
  'Bắc Ninh': [105.95, 20.95, 106.65, 21.4],
  'Hà Nội': [105.4, 20.6, 105.95, 21.3],
  'Hải Phòng': [106.3, 20.5, 107.05, 20.95],
  'Hưng Yên': [105.95, 20.25, 106.55, 20.9],
  'Ninh Bình': [105.6, 19.9, 106.35, 20.55],
  'Thanh Hóa': [104.55, 19.25, 106.0, 20.35],
  'Nghệ An': [103.9, 18.55, 105.75, 19.65],
  'Hà Tĩnh': [105.15, 17.85, 106.5, 18.65],
  'Quảng Trị': [105.85, 16.55, 107.35, 17.85],
  'Huế': [107.0, 16.0, 108.15, 16.7],
  'Đà Nẵng': [107.35, 15.2, 108.7, 16.1],
  'Quảng Ngãi': [107.55, 14.3, 109.1, 15.2],
  'Gia Lai': [107.45, 13.3, 109.3, 14.4],
  'Đắk Lắk': [107.5, 12.2, 109.35, 13.4],
  'Khánh Hòa': [108.65, 11.35, 109.4, 12.8],
  'Lâm Đồng': [107.35, 10.75, 108.75, 12.2],
  'Đồng Nai': [106.6, 10.7, 107.5, 12.15],
  'Tây Ninh': [105.75, 10.45, 106.55, 11.75],
  'TP. Hồ Chí Minh': [106.35, 10.35, 107.4, 11.15],
  'Đồng Tháp': [105.2, 10.05, 106.8, 10.9],
  'An Giang': [104.35, 9.5, 105.45, 10.85],
  'Vĩnh Long': [105.85, 9.6, 106.8, 10.3],
  'Cần Thơ': [105.05, 9.2, 106.25, 10.1],
  'Cà Mau': [104.7, 8.55, 105.9, 9.45],
};

const VIETNAM_34_GEOJSON = {
  type: 'FeatureCollection',
  features: VN_PROVINCES.map((name) => {
    const [x1, y1, x2, y2] = VIETNAM_34_BOUNDS[name] || [105.5, 10.5, 106.2, 11.2];
    const xm = (x1 + x2) / 2;
    const ym = (y1 + y2) / 2;
    const dx = (x2 - x1) * 0.08;
    const dy = (y2 - y1) * 0.08;
    return {
      type: 'Feature',
      properties: { name },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [x1 + dx, ym],
            [x1 + dx * 2, y2 - dy],
            [xm, y2],
            [x2 - dx * 2, y2 - dy],
            [x2 - dx, ym],
            [x2 - dx * 2, y1 + dy],
            [xm, y1],
            [x1 + dx * 2, y1 + dy],
            [x1 + dx, ym],
          ],
        ],
      },
    };
  }),
};

let vietnam34MapRegistered = false;
function ensureVietnam34MapRegistered() {
  if (typeof echarts?.registerMap !== 'function') return false;
  if (!vietnam34MapRegistered) {
    const existing = typeof echarts?.getMap === 'function' ? echarts.getMap('vietnam_34') : null;
    if (!existing) {
      echarts.registerMap('vietnam_34', VIETNAM_34_GEOJSON);
    }
    vietnam34MapRegistered = true;
  }
  return true;
}

function normalizeProvinceLookup(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/^(tp\.?|thanh pho|tinh)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const PROVINCE_34_ALIASES = new Map([
  ...VN_PROVINCES.map((p) => [normalizeProvinceLookup(p), p]),
  ['ho chi minh', 'TP. Hồ Chí Minh'],
  ['hcm', 'TP. Hồ Chí Minh'],
  ['tphcm', 'TP. Hồ Chí Minh'],
  ['sai gon', 'TP. Hồ Chí Minh'],
  ['binh duong', 'TP. Hồ Chí Minh'],
  ['ba ria vung tau', 'TP. Hồ Chí Minh'],
  ['ba ria - vung tau', 'TP. Hồ Chí Minh'],
  ['vung tau', 'TP. Hồ Chí Minh'],
  ['ha noi', 'Hà Nội'],
  ['hn', 'Hà Nội'],
  ['da nang', 'Đà Nẵng'],
  ['quang nam', 'Đà Nẵng'],
  ['hai phong', 'Hải Phòng'],
  ['hai duong', 'Hải Phòng'],
  ['can tho', 'Cần Thơ'],
  ['hau giang', 'Cần Thơ'],
  ['soc trang', 'Cần Thơ'],
  ['hue', 'Huế'],
  ['thua thien hue', 'Huế'],
  ['kien giang', 'An Giang'],
  ['phu quoc', 'An Giang'],
  ['bac giang', 'Bắc Ninh'],
  ['bac lieu', 'Cà Mau'],
  ['phu yen', 'Đắk Lắk'],
  ['binh phuoc', 'Đồng Nai'],
  ['tien giang', 'Đồng Tháp'],
  ['binh dinh', 'Gia Lai'],
  ['thai binh', 'Hưng Yên'],
  ['ninh thuan', 'Khánh Hòa'],
  ['yen bai', 'Lào Cai'],
  ['dak nong', 'Lâm Đồng'],
  ['binh thuan', 'Lâm Đồng'],
  ['ha nam', 'Ninh Bình'],
  ['nam dinh', 'Ninh Bình'],
  ['vinh phuc', 'Phú Thọ'],
  ['hoa binh', 'Phú Thọ'],
  ['kon tum', 'Quảng Ngãi'],
  ['quang binh', 'Quảng Trị'],
  ['long an', 'Tây Ninh'],
  ['bac kan', 'Thái Nguyên'],
  ['ha giang', 'Tuyên Quang'],
  ['ben tre', 'Vĩnh Long'],
  ['tra vinh', 'Vĩnh Long'],
]);

function resolveOrderProvince34(order) {
  const direct = String(
    order?.shippingProvince || order?.province || order?.deliveryProvince || ''
  ).trim();
  if (direct) {
    const norm = normalizeProvinceLookup(direct);
    if (PROVINCE_34_ALIASES.has(norm)) return PROVINCE_34_ALIASES.get(norm);
    for (const [alias, canonical] of PROVINCE_34_ALIASES.entries()) {
      if (norm.includes(alias)) return canonical;
    }
  }
  const addr = normalizeProvinceLookup(
    order?.shippingAddress || order?.deliveryAddress || order?.customerAddress || ''
  );
  if (addr) {
    for (const [alias, canonical] of PROVINCE_34_ALIASES.entries()) {
      if (alias.length >= 4 && addr.includes(alias)) return canonical;
    }
  }
  return '';
}

function computePercentile(sorted = [], p = 0.5) {
  if (!sorted.length) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function normalQuantile(p) {
  const clamped = Math.min(0.9999, Math.max(0.0001, Number(p) || 0.5));
  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.38357751867269e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  if (clamped < pLow) {
    const q = Math.sqrt(-2 * Math.log(clamped));
    return (
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    );
  }
  if (clamped <= pHigh) {
    const q = clamped - 0.5;
    const r = q * q;
    return (
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    );
  }
  const q = Math.sqrt(-2 * Math.log(1 - clamped));
  return -(
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  );
}

function niceBinStep(maxVal) {
  const target = Math.max(10000, maxVal / 7);
  const steps = [10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000, 2000000, 5000000, 10000000];
  return steps.find((s) => s >= target) || Math.ceil(target / 1000000) * 1000000;
}

function buildOrderDistributionReport({ validOrders = [], primaryColor, secondaryColor, accentColor }) {
  const orderTotals = (validOrders || [])
    .map((o) => Math.max(0, Number(o?.total) || 0))
    .filter((v) => Number.isFinite(v));
  const sorted = [...orderTotals].sort((a, b) => a - b);
  const n = sorted.length;
  const totalRev = sorted.reduce((s, v) => s + v, 0);
  const mean = n > 0 ? totalRev / n : 0;
  const variance = n > 1 ? sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);
  const q1 = computePercentile(sorted, 0.25);
  const q2 = computePercentile(sorted, 0.5);
  const q3 = computePercentile(sorted, 0.75);
  const upperNormal = Math.round(mean + 1.5 * stdDev);
  const lowerNormal = Math.max(0, Math.round(mean - 1.5 * stdDev));
  const highOrdersCount = sorted.filter((v) => v >= q3 && v > 0).length;

  // Daily avg & spread
  const dayMap = new Map();
  (validOrders || []).forEach((o) => {
    const dt = parseItemDate(o);
    const key = dt ? toIsoDate(dt) : String(o?.dateStr || o?.date || 'Khác');
    const label = dt ? `${key.slice(8, 10)}/${key.slice(5, 7)}` : key;
    const cur = dayMap.get(key) || { key, label, values: [] };
    cur.values.push(Math.max(0, Number(o?.total) || 0));
    dayMap.set(key, cur);
  });
  const dailyPoints = Array.from(dayMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((d) => {
      const cnt = d.values.length;
      const avg = cnt > 0 ? Math.round(d.values.reduce((s, x) => s + x, 0) / cnt) : 0;
      const spread =
        cnt > 1
          ? Math.round(
              Math.sqrt(d.values.reduce((s, x) => s + (x - avg) ** 2, 0) / (cnt - 1))
            )
          : 0;
      return { label: d.label, count: cnt, avg, spread };
    });

  // Histogram bins
  const maxOrderVal = sorted.length ? sorted[sorted.length - 1] : 100000;
  const step = niceBinStep(maxOrderVal);
  const numBins = Math.min(8, Math.max(4, Math.ceil(Math.max(step, maxOrderVal) / step)));
  const bins = Array.from({ length: numBins }, (_, idx) => {
    const min = idx * step;
    const max = (idx + 1) * step;
    const isLast = idx === numBins - 1;
    const label = isLast && maxOrderVal > max
      ? `Từ ${fmtShort(min)}+`
      : `${fmtShort(min)}–${fmtShort(max)}`;
    return { idx, min, max, isLast, label, count: 0, revenue: 0 };
  });
  sorted.forEach((v) => {
    const bIdx = Math.min(bins.length - 1, Math.floor(v / step));
    const bin = bins[bIdx];
    if (bin) {
      bin.count += 1;
      bin.revenue += v;
    }
  });
  const findBinLabel = (val) => {
    const idx = Math.min(bins.length - 1, Math.max(0, Math.floor((Number(val) || 0) / step)));
    return bins[idx]?.label || bins[0]?.label || '';
  };

  // Scatter: actual sorted orders vs expected steady-customer values
  const sampleLimit = 80;
  const stepPick = n > sampleLimit ? n / sampleLimit : 1;
  const scatterPoints = [];
  for (let i = 0; i < n; i += stepPick) {
    const idx = Math.min(n - 1, Math.floor(i));
    const p = (idx + 0.5) / n;
    const z = normalQuantile(p);
    const expected = Math.max(0, Math.round(mean + stdDev * z));
    scatterPoints.push([expected, Math.round(sorted[idx])]);
  }
  const maxDiag = Math.max(
    10000,
    ...scatterPoints.map((pt) => Math.max(pt[0], pt[1]))
  );

  const chartOption = {
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (params) => {
        const idx = params?.[0]?.dataIndex ?? 0;
        const pt = dailyPoints[idx];
        if (!pt) return 'Chưa có dữ liệu';
        return [
          `<div style="font-weight:700;margin-bottom:2px">Ngày ${pt.label}</div>`,
          `<div>Giá trị đơn TB: <b>${fmtVnd(pt.avg)}</b></div>`,
          `<div>Số đơn: <b>${pt.count} đơn</b></div>`,
        ].join('');
      },
    },
    grid: { top: 28, right: 24, bottom: 28, left: 60 },
    xAxis: {
      type: 'category',
      data: dailyPoints.length ? dailyPoints.map((d) => d.label) : ['Chưa có'],
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort },
    },
    series: [
      {
        name: 'Sức mua TB/đơn',
        type: 'line',
        smooth: true,
        symbolSize: 6,
        lineStyle: { width: 2.5, color: primaryColor },
        itemStyle: { color: primaryColor },
        data: dailyPoints.length ? dailyPoints.map((d) => d.avg) : [0],
        markLine: n > 0
          ? {
              silent: true,
              symbol: 'none',
              lineStyle: { type: 'dashed', width: 1.5 },
              data: [
                {
                  yAxis: upperNormal,
                  name: 'Ngưỡng trên bình thường',
                  lineStyle: { color: secondaryColor },
                  label: {
                    formatter: `Ngưỡng trên bình thường: ${fmtShort(upperNormal)}`,
                    position: 'insideEndTop',
                    fontSize: 10.5,
                    color: secondaryColor,
                  },
                },
                {
                  yAxis: lowerNormal,
                  name: 'Ngưỡng dưới bình thường',
                  lineStyle: { color: accentColor },
                  label: {
                    formatter: `Ngưỡng dưới bình thường: ${fmtShort(lowerNormal)}`,
                    position: 'insideEndBottom',
                    fontSize: 10.5,
                    color: accentColor,
                  },
                },
              ],
            }
          : undefined,
      },
    ],
  };

  const extraCharts = [
    {
      key: 'order_stability',
      title: 'Độ ổn định đơn hàng',
      badge: 'Chênh lệch đơn trong ngày',
      option: {
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          backgroundColor: '#0f172a',
          borderWidth: 0,
          textStyle: { color: '#fff', fontSize: 11 },
          valueFormatter: (v) => fmtVnd(v),
        },
        grid: { top: 24, right: 16, bottom: 28, left: 58 },
        xAxis: {
          type: 'category',
          data: dailyPoints.length ? dailyPoints.map((d) => d.label) : ['Chưa có'],
          axisLine: { lineStyle: { color: '#e2e8f0' } },
          axisTick: { show: false },
          axisLabel: { color: '#64748b', fontSize: 11 },
        },
        yAxis: {
          type: 'value',
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort },
        },
        series: [
          {
            name: 'Độ chênh lệch giá trị đơn',
            type: 'bar',
            barMaxWidth: 26,
            itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] },
            data: dailyPoints.length ? dailyPoints.map((d) => d.spread) : [0],
          },
        ],
      },
    },
    {
      key: 'order_price_histogram',
      title: 'Khách hay mua tầm giá nào?',
      badge: 'Tần suất tầm giá',
      option: {
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          backgroundColor: '#0f172a',
          borderWidth: 0,
          textStyle: { color: '#fff', fontSize: 11 },
          formatter: (params) => {
            const idx = params?.[0]?.dataIndex ?? 0;
            const bin = bins[idx];
            if (!bin) return '';
            return [
              `<div style="font-weight:700;margin-bottom:2px">Tầm giá ${bin.label}</div>`,
              `<div>Số đơn: <b>${bin.count} đơn</b></div>`,
              `<div>Doanh thu: <b>${fmtVnd(bin.revenue)}</b></div>`,
            ].join('');
          },
        },
        grid: { top: 34, right: 16, bottom: 34, left: 42 },
        xAxis: {
          type: 'category',
          data: bins.map((b) => b.label),
          axisLine: { lineStyle: { color: '#e2e8f0' } },
          axisTick: { show: false },
          axisLabel: { color: '#475569', fontSize: 10.5, interval: 0, rotate: bins.length > 5 ? 20 : 0 },
        },
        yAxis: {
          type: 'value',
          minInterval: 1,
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: { color: '#94a3b8', fontSize: 11 },
        },
        series: [
          {
            name: 'Số đơn',
            type: 'bar',
            barMaxWidth: 32,
            itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] },
            data: bins.map((b) => b.count),
            markLine: n > 0
              ? {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { type: 'dashed', width: 1.5 },
                  data: [
                    {
                      xAxis: findBinLabel(q1),
                      name: 'Q1',
                      lineStyle: { color: '#64748b' },
                      label: { formatter: 'Q1', position: 'insideEndTop', fontSize: 10, color: '#475569' },
                    },
                    {
                      xAxis: findBinLabel(q2),
                      name: 'Q2',
                      lineStyle: { color: accentColor },
                      label: { formatter: 'Q2', position: 'insideMiddleTop', fontSize: 10, color: accentColor },
                    },
                    {
                      xAxis: findBinLabel(mean),
                      name: 'Trung bình',
                      lineStyle: { color: primaryColor },
                      label: { formatter: 'Trung bình', position: 'end', fontSize: 10, color: primaryColor },
                    },
                    {
                      xAxis: findBinLabel(q3),
                      name: 'Q3',
                      lineStyle: { color: secondaryColor },
                      label: { formatter: 'Q3', position: 'insideStartTop', fontSize: 10, color: secondaryColor },
                    },
                  ],
                }
              : undefined,
          },
        ],
      },
    },
    {
      key: 'order_steady_vs_outlier',
      title: 'Tệp khách đều hay có đơn đột biến?',
      badge: 'So sánh đường khách ổn định',
      option: {
        tooltip: {
          trigger: 'item',
          backgroundColor: '#0f172a',
          borderWidth: 0,
          textStyle: { color: '#fff', fontSize: 11 },
          formatter: (p) => {
            const val = Array.isArray(p?.value) ? p.value : [0, 0];
            return `<div>Đơn thực tế: <b>${fmtVnd(val[1])}</b></div><div>Mức đều dự kiến: <b>${fmtVnd(val[0])}</b></div>`;
          },
        },
        grid: { top: 24, right: 20, bottom: 32, left: 58 },
        xAxis: {
          type: 'value',
          min: 0,
          max: maxDiag,
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort },
        },
        yAxis: {
          type: 'value',
          min: 0,
          max: maxDiag,
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
          axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort },
        },
        series: [
          {
            name: 'Đường khách lẻ ổn định',
            type: 'line',
            symbol: 'none',
            silent: true,
            lineStyle: { type: 'dashed', width: 1.5, color: '#94a3b8' },
            data: [[0, 0], [maxDiag, maxDiag]],
          },
          {
            name: 'Giá trị đơn thực tế',
            type: 'scatter',
            symbolSize: 8,
            itemStyle: { color: primaryColor },
            data: scatterPoints.length ? scatterPoints : [[0, 0]],
          },
        ],
      },
    },
  ];

  const rows = bins.map((b) => ({
    rangeLabel: b.label,
    ordersCount: b.count,
    sharePct: n > 0 ? fmtPct((b.count / n) * 100) : '0.0%',
    revenue: b.revenue,
    avgInBin: b.count > 0 ? Math.round(b.revenue / b.count) : 0,
  }));

  return {
    kpis: [
      { label: 'Tổng số đơn', value: `${n} đơn` },
      { label: 'Giá trị đơn TB', value: fmtVnd(mean), accent: true },
      { label: 'Mức phổ biến (Q2)', value: fmtVnd(q2) },
      { label: 'Đơn cao (Top 25% từ Q3)', value: `${highOrdersCount} đơn (từ ${fmtShort(q3)})` },
    ],
    chartTitle: 'Sức mua mỗi ngày',
    chartOption,
    extraCharts,
    columns: [
      { key: 'rangeLabel', label: 'Tầm giá trị đơn', bold: true },
      { key: 'ordersCount', label: 'Số đơn', align: 'right' },
      { key: 'sharePct', label: 'Tỷ trọng %', align: 'right' },
      { key: 'revenue', label: 'Tổng doanh thu', align: 'right', money: true },
      { key: 'avgInBin', label: 'Trung bình / đơn', align: 'right', money: true, bold: true },
    ],
    rows,
    totalsRow: {
      rangeLabel: 'Tổng cộng',
      ordersCount: n,
      sharePct: n > 0 ? '100.0%' : '0.0%',
      revenue: totalRev,
      avgInBin: Math.round(mean),
    },
  };
}

function computeRevenueMetrics(orderList = []) {
  let goodsAmount = 0;
  let cancelAmount = 0;
  let refundAmount = 0;
  let discountAmount = 0;
  let taxAmount = 0;
  let serviceAndShipFee = 0;
  let actualCollected = 0;
  let debtAmount = 0;
  let netRevenue = 0;

  orderList.forEach((o) => {
    const subtotal = Number(o.subtotal) || 0;
    const disc = Number(o.discount) || 0;
    const tax = Number(o.taxAmount || o.tax) || 0;
    const svc = (Number(o.surcharge) || 0) + (Number(o.shippingFee) || 0);
    const total = Number(o.total) || 0;
    if (o.status === 'refunded' || o.shippingStatus === 'returned') {
      refundAmount += total;
      return;
    }
    if (o.status === 'cancelled' || o.shippingStatus === 'cancelled') {
      cancelAmount += total;
      return;
    }
    goodsAmount += subtotal;
    discountAmount += disc;
    taxAmount += tax;
    serviceAndShipFee += svc;
    const debt =
      o.paymentMethod === 'debt'
        ? Math.max(0, Number(o.debtAmount) || total)
        : Math.max(0, Number(o.debtAmount) || 0);
    const paid =
      o.paidAmount !== undefined
        ? Math.max(0, Number(o.paidAmount) || 0)
        : Math.max(0, total - debt - (o.paymentMethod === 'cod' && o.codStatus !== 'received' ? Number(o.codAmount || total) : 0));
    debtAmount += debt;
    actualCollected += paid;
    netRevenue += Math.max(0, total - (Number(o.platformFee) || 0));
  });

  return {
    goodsAmount,
    cancelAmount,
    refundAmount,
    discountAmount,
    taxAmount,
    serviceAndShipFee,
    actualCollected,
    debtAmount,
    netRevenue,
  };
}

function buildRevenueColumns(firstLabel) {
  return [
    { key: 'group', label: firstLabel },
    { key: 'goodsAmount', label: 'Tiền hàng', align: 'right', money: true },
    { key: 'cancelAmount', label: 'Tiền hủy', align: 'right', money: true },
    { key: 'refundAmount', label: 'Tiền hoàn', align: 'right', money: true },
    { key: 'discountAmount', label: 'Giảm giá', align: 'right', money: true },
    { key: 'taxAmount', label: 'Thuế', align: 'right', money: true },
    { key: 'serviceAndShipFee', label: 'Phí DV/Giao hàng', align: 'right', money: true },
    { key: 'actualCollected', label: 'Thực thu', align: 'right', money: true },
    { key: 'debtAmount', label: 'Công nợ KH', align: 'right', money: true },
    { key: 'netRevenue', label: 'Doanh thu thuần', align: 'right', money: true, bold: true },
  ];
}

function computePnlStructure({ orders = [], cashbook = [], products = [], periodKey, anchor }) {
  const periodOrders = filterByPeriod(orders, periodKey, anchor);
  const periodCashbook = filterByPeriod(cashbook, periodKey, anchor).filter(
    (c) => c && !isSoftDeletedRecord(c)
  );
  const costMap = {};
  (products || []).forEach((p) => {
    const c = Number(p.cost) || 0;
    if (p.id) costMap[p.id] = c;
    if (p.name) costMap[p.name] = c;
    if (p.displayName) costMap[p.displayName] = c;
  });

  let a1Goods = 0;
  let a2Service = 0;
  let a3Tax = 0;
  let a4Shipping = 0;
  let b1Discount = 0;
  let b2Points = 0;
  let b3CancelRefund = 0;
  let b4CarrierFee = 0;
  let dCogs = 0;

  periodOrders.forEach((o) => {
    const subtotal = Number(o.subtotal) || 0;
    const surcharge = Number(o.surcharge) || 0;
    const tax = Number(o.taxAmount || o.tax) || 0;
    const ship = Number(o.shippingFee) || 0;
    const total = Number(o.total) || 0;

    a1Goods += subtotal;
    a2Service += surcharge;
    a3Tax += tax;
    a4Shipping += ship;

    if (isOrderCancelledOrReturned(o)) {
      b3CancelRefund += subtotal + surcharge + tax + ship || total;
      return;
    }

    const ptsDisc = Math.max(0, Number(o.pointsDiscountAmount) || 0);
    const totalDisc = Math.max(0, Number(o.discount) || 0);
    b2Points += ptsDisc;
    b1Discount += Math.max(0, totalDisc - ptsDisc);
    b4CarrierFee += Math.max(0, Number(o.platformFee) || 0);

    const orderCost = (o.items || []).reduce((acc, it) => {
      const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
      return acc + unitCost * (Number(it.qty) || 0);
    }, 0);
    dCogs += orderCost;
  });

  const aTotal = a1Goods + a2Service + a3Tax + a4Shipping;
  const bTotal = b1Discount + b2Points + b3CancelRefund + b4CarrierFee;
  const cNetRev = aTotal - bTotal;
  const eGrossProfit = cNetRev - dCogs;

  let f1Fixed = 0;
  let f2Payroll = 0;
  let f3OtherOp = 0;
  let g1Deposits = 0;
  let g2OtherIn = 0;

  periodCashbook.forEach((c) => {
    if (!c || isSoftDeletedRecord(c) || c.includeInPnl === false || c.source === 'pos_order') return;
    const amt = Math.max(0, Number(c.amount) || 0);
    if (!amt) return;
    const raw = `${c.expenseGroup || ''} ${c.category || ''} ${c.title || ''} ${c.categoryId || ''}`.toLowerCase();
    if (c.type === 'out') {
      if (raw.includes('lương') || raw.includes('hoa hồng') || raw.includes('nhân viên') || c.categoryId === 'CBC-200002') {
        f2Payroll += amt;
      } else if (raw.includes('mặt bằng') || raw.includes('điện') || raw.includes('internet') || raw.includes('cố định')) {
        f1Fixed += amt;
      } else if (!raw.includes('nhập hàng') && c.categoryId !== 'CBC-200003') {
        f3OtherOp += amt;
      }
    } else if (c.type === 'in') {
      if (c.categoryId === 'booking_deposit' || c.categoryId === 'CBC-100001' || c.pnlGroup === 'G1' || c.source === 'booking_deposit' || raw.includes('đặt cọc')) {
        g1Deposits += amt;
      } else {
        g2OtherIn += amt;
      }
    }
  });

  const fTotal = f1Fixed + f2Payroll + f3OtherOp;
  const gTotal = g1Deposits + g2OtherIn;
  const hNetProfit = eGrossProfit - fTotal + gTotal;

  return {
    aTotal, a1Goods, a2Service, a3Tax, a4Shipping,
    bTotal, b1Discount, b2Points, b3CancelRefund, b4CarrierFee,
    cNetRev,
    dCogs,
    eGrossProfit,
    fTotal, f1Fixed, f2Payroll, f3OtherOp,
    gTotal, g1Deposits, g2OtherIn,
    hNetProfit,
  };
}

export default function ReportsCatalogPage({
  activeReportTab = '',
  tab = '',
  tier = '',
  workspace = null,
  user = null,
  wsId = '',
  staffSession = null,
  isDemoMode = false,
  roleMode = 'owner',
  rolePermissions = null,
  securityConfig = null,
  orders = [],
  products = [],
  cashbook = [],
  shifts = [],
  stockIns = [],
  staffList = [],
  attendance = [],
  bookings = [],
  promotions = [],
  partners = [],
  moduleCollections = null,
  repairOrders = null,
  contracts = null,
  rentalHandovers = null,
  catalogs = null,
  preset = null,
  shopBrand = null,
  lastSyncedAt = null,
  period: controlledPeriod,
  usage = null,
  limits = null,
  onChangePeriod,
  onNavigateTab = null,
  onOpenTour,
  onOpenPricing,
  onIncrementProAction,
  onToast,
}) {
  const incomingTab = activeReportTab || tab || 'report_revenue';
  const normalizedTab = VALID_REPORT_TABS.has(incomingTab) ? incomingTab : 'report_revenue';
  const isStaff = roleMode === 'staff';
  const isManager = roleMode === 'manager';

  const isBiUnlocked =
    ['plus', 'pro', 'starter', 'lifetime', 'lifetime_plus', 'lifetime_pro'].includes(
      String(tier || '').toLowerCase()
    ) || hasTierFeature(limits, 'codReconcile');

  const resolvedBiTab = LEGACY_TAB_TO_BI_TAB[normalizedTab] || 'report_revenue';
  const [viewMode, setViewMode] = useState('bi'); // 'bi' | 'legacy'
  const [branchFilter, setBranchFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [crossFilter, setCrossFilter] = useState(null);
  const [goalNetProfit, setGoalNetProfit] = useState(30000000);

  const subReportOptions = useMemo(() => {
    if (normalizedTab === 'report_finance') {
      return isManager ? SUB_REPORTS_BY_TAB.report_finance_manager : SUB_REPORTS_BY_TAB.report_finance_owner;
    }
    return SUB_REPORTS_BY_TAB[normalizedTab] || SUB_REPORTS_BY_TAB.report_revenue;
  }, [normalizedTab, isManager]);

  const [subReportId, setSubReportId] = useState(() => subReportOptions[0]?.value || 'overview');
  const [localPeriod, setLocalPeriod] = useState(controlledPeriod || '7d');
  const periodSelection = localPeriod;
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => toIsoDate(new Date()));
  const [timeSlot, setTimeSlot] = useState('all');
  const [compareMode, setCompareMode] = useState('prev');
  const [expandedPnl, setExpandedPnl] = useState(() => new Set(['A', 'B', 'F', 'G']));
  const [pwdExportOpen, setPwdExportOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [manualRefreshAt, setManualRefreshAt] = useState(() => {
    const incoming = Number(lastSyncedAt) || 0;
    return incoming > 0 ? incoming : Date.now();
  });

  useEffect(() => {
    const incoming =
      typeof lastSyncedAt === 'number'
        ? lastSyncedAt
        : lastSyncedAt instanceof Date
        ? lastSyncedAt.getTime()
        : Number(lastSyncedAt) || 0;
    setManualRefreshAt(incoming > 0 ? incoming : Date.now());
  }, [lastSyncedAt, orders, products, cashbook, stockIns, shifts]);

  const liveTimeHm = useMemo(() => {
    const d = new Date(manualRefreshAt || Date.now());
    const safe = Number.isNaN(d.getTime()) ? new Date() : d;
    return `${String(safe.getHours()).padStart(2, '0')}:${String(safe.getMinutes()).padStart(2, '0')}`;
  }, [manualRefreshAt]);

  useEffect(() => {
    const first = subReportOptions[0]?.value || '';
    if (!subReportOptions.some((o) => o.value === subReportId)) {
      setSubReportId(first);
    }
  }, [normalizedTab, subReportOptions, subReportId]);

  useEffect(() => {
    if (viewMode === 'legacy' && subReportId === 'provinces_geo') {
      ensureVietnam34MapRegistered();
    }
  }, [viewMode, subReportId]);

  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );

  const activeTheme = useMemo(() => getShopTheme(shopBrand?.themeId), [shopBrand?.themeId]);
  const brandColors = useMemo(() => resolveBrandChartColors(shopBrand), [shopBrand]);
  const primaryColor = brandColors.primary || activeTheme?.primary || '#334155';
  const secondaryColor = brandColors.secondary || '#d97706';
  const accentColor = brandColors.accent || '#0d9488';

  const historyDaysLimit = Number(limits?.historyDaysLimit || 0);
  const shouldEnforceHistoryWindow =
    !isDemoMode && workspace?.demoCleared !== false && historyDaysLimit > 0;

  const isOpenOrderOutsideHistory = (o) => {
    if (!o || isSoftDeletedRecord(o)) return false;
    if (
      o.status === 'cancelled' ||
      o.shippingStatus === 'cancelled' ||
      o.status === 'refunded' ||
      o.shippingStatus === 'returned'
    ) {
      return false;
    }
    return (
      o.status === 'unpaid' ||
      Number(o.debtAmount) > 0 ||
      (o.paymentMethod === 'debt' && o.status !== 'paid') ||
      o.shippingStatus === 'new' ||
      o.shippingStatus === 'shipping' ||
      o.codStatus === 'pending' ||
      o.codStatus === 'overdue'
    );
  };

  const scopedOrders = useMemo(() => {
    const raw = Array.isArray(orders) ? orders : [];
    if (!shouldEnforceHistoryWindow) return raw;
    return raw.filter(
      (r) => !r || r.isDemo === true || isWithinHistoryWindow(r, limits) || isOpenOrderOutsideHistory(r)
    );
  }, [orders, shouldEnforceHistoryWindow, limits]);

  const scopedCashbook = useMemo(() => {
    const raw = Array.isArray(cashbook) ? cashbook : [];
    if (!shouldEnforceHistoryWindow) return raw;
    return raw.filter(
      (r) => !r || r.isDemo === true || r.type === 'debt' || isWithinHistoryWindow(r, limits)
    );
  }, [cashbook, shouldEnforceHistoryWindow, limits]);

  const scopedShifts = useMemo(() => {
    const raw = Array.isArray(shifts) ? shifts : [];
    if (!shouldEnforceHistoryWindow) return raw;
    return raw.filter((r) => !r || r.isDemo === true || isWithinHistoryWindow(r, limits));
  }, [shifts, shouldEnforceHistoryWindow, limits]);

  const scopedStockIns = useMemo(() => {
    const raw = Array.isArray(stockIns) ? stockIns : [];
    if (!shouldEnforceHistoryWindow) return raw;
    return raw.filter((r) => !r || r.isDemo === true || isWithinHistoryWindow(r, limits));
  }, [stockIns, shouldEnforceHistoryWindow, limits]);

  const anchorDate = useMemo(() => resolveAnchorDate(scopedOrders, scopedCashbook), [scopedOrders, scopedCashbook]);
  const activePeriodKey = useMemo(
    () => resolvePeriodKey(periodSelection, customStart, customEnd, anchorDate),
    [periodSelection, customStart, customEnd, anchorDate]
  );
  const prevPeriodKey = useMemo(
    () => (compareMode === 'prev' ? resolvePrevPeriodKey(periodSelection, customStart, customEnd, anchorDate) : null),
    [compareMode, periodSelection, customStart, customEnd, anchorDate]
  );

  const handlePeriodChange = (val) => {
    setLocalPeriod(val);
    if (val !== 'custom' && val !== 'yesterday' && val !== 'last_month') {
      onChangePeriod?.(val);
    }
  };

  // Compute view payload: { kpis, chartOption, columns, rows, totalsRow, isPnl }
  const reportView = useMemo(() => {
    const periodOrdersRaw = filterByPeriod(scopedOrders || [], activePeriodKey, anchorDate).filter((o) =>
      matchesTimeSlot(o, timeSlot)
    );
    const validOrders = periodOrdersRaw.filter((o) => !isOrderCancelledOrReturned(o));
    const periodCashbook = filterByPeriod(scopedCashbook || [], activePeriodKey, anchorDate).filter(
      (c) => c && !isSoftDeletedRecord(c)
    );
    const periodStockIns = filterByPeriod(scopedStockIns || [], activePeriodKey, anchorDate).filter(
      (s) => s && !isSoftDeletedRecord(s)
    );
    const activeProducts = (products || []).filter((p) => p && !isSoftDeletedRecord(p));
    const periodBookings = filterByPeriod(bookings || [], activePeriodKey, anchorDate).filter(
      (b) => b && !isSoftDeletedRecord(b)
    );
    const periodAttendance = filterByPeriod(attendance || [], activePeriodKey, anchorDate).filter(
      (a) => a && !isSoftDeletedRecord(a)
    );
    const periodShifts = filterByPeriod(scopedShifts || [], activePeriodKey, anchorDate).filter(
      (s) => s && !isSoftDeletedRecord(s)
    );

    const costMap = {};
    const unitMap = {};
    const catMap = {};
    (products || []).forEach((p) => {
      const c = Number(p.cost) || 0;
      const u = p.unit || preset?.unitDefault?.split('/')[0]?.trim() || 'Cái';
      const cat = p.category || 'Khác';
      if (p.id) {
        costMap[p.id] = c;
        unitMap[p.id] = u;
        catMap[p.id] = cat;
      }
      if (p.name) {
        costMap[p.name] = c;
        unitMap[p.name] = u;
        catMap[p.name] = cat;
      }
    });

    // ------------------------------------------------------------------
    // 1. BÁO CÁO DOANH THU (`report_revenue`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_revenue') {
      if (subReportId === 'order_distribution') {
        return buildOrderDistributionReport({
          validOrders,
          primaryColor,
          secondaryColor,
          accentColor,
        });
      }

      if (subReportId === 'provinces_geo') {
        ensureVietnam34MapRegistered();
        const provOrderMap = new Map(VN_PROVINCES.map((p) => [p, []]));
        let unmatchedCount = 0;
        validOrders.forEach((o) => {
          const prov = resolveOrderProvince34(o);
          if (prov && provOrderMap.has(prov)) {
            provOrderMap.get(prov).push(o);
          } else {
            unmatchedCount += 1;
          }
        });

        const totalMatchedRev = Array.from(provOrderMap.values())
          .flat()
          .reduce((s, o) => s + Math.max(0, (Number(o.total) || 0) - (Number(o.platformFee) || 0)), 0);

        const rankedBase = VN_PROVINCES.map((province, origIdx) => {
          const list = provOrderMap.get(province) || [];
          const metrics = computeRevenueMetrics(list);
          return {
            origIdx,
            province,
            ordersCount: list.length,
            actualCollected: metrics.actualCollected,
            netRevenue: metrics.netRevenue,
            sharePct: totalMatchedRev > 0 ? fmtPct((metrics.netRevenue / totalMatchedRev) * 100) : '0.0%',
          };
        }).sort((a, b) => {
          if (b.netRevenue !== a.netRevenue) return b.netRevenue - a.netRevenue;
          if (b.ordersCount !== a.ordersCount) return b.ordersCount - a.ordersCount;
          return a.origIdx - b.origIdx;
        });

        const rows = rankedBase.map((r, idx) => ({
          rank: idx + 1,
          province: r.province,
          ordersCount: r.ordersCount,
          actualCollected: r.actualCollected,
          netRevenue: r.netRevenue,
          sharePct: r.sharePct,
        }));

        const activeProvincesCount = rows.filter((r) => r.ordersCount > 0).length;
        const totalGeoOrders = rows.reduce((s, r) => s + r.ordersCount, 0);
        const totalGeoCollected = rows.reduce((s, r) => s + r.actualCollected, 0);
        const topProvince = rows[0]?.ordersCount > 0 ? rows[0] : null;
        const maxProvinceRev = rows.reduce((m, r) => Math.max(m, r.netRevenue), 0);

        return {
          kpis: [
            { label: 'Tỉnh/Thành phát sinh đơn', value: `${activeProvincesCount} / 34` },
            { label: 'Tỉnh dẫn đầu', value: topProvince ? topProvince.province : 'Chưa có' },
            {
              label: 'Tổng đơn theo tỉnh',
              value: `${totalGeoOrders} đơn${unmatchedCount > 0 ? ` (${unmatchedCount} tại quầy)` : ''}`,
            },
            { label: 'Doanh thu định vị', value: fmtVnd(totalMatchedRev), accent: true },
          ],
          chartTitle: 'Bản đồ Việt Nam 34 Tỉnh/Thành (Geo Map)',
          chartOption: {
            tooltip: {
              trigger: 'item',
              backgroundColor: '#0f172a',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 11 },
              formatter: (params) => {
                const d = params?.data || {};
                const rev = Number(d.value) || 0;
                const ord = Number(d.ordersCount) || 0;
                return [
                  `<div style="font-weight:700;margin-bottom:2px">${params?.name || 'Tỉnh/Thành'}</div>`,
                  `<div>Doanh thu: <b>${fmtVnd(rev)}</b></div>`,
                  `<div>Số đơn: <b>${ord} đơn</b></div>`,
                ].join('');
              },
            },
            visualMap: {
              min: 0,
              max: Math.max(100000, maxProvinceRev),
              left: 12,
              bottom: 12,
              text: ['Cao', 'Thấp'],
              calculable: false,
              inRange: { color: ['#f1f5f9', `${primaryColor}66`, primaryColor] },
              textStyle: { fontSize: 11, color: '#475569' },
            },
            series: [
              {
                name: 'Doanh thu 34 Tỉnh/Thành',
                type: 'map',
                map: 'vietnam_34',
                roam: true,
                itemStyle: {
                  areaColor: '#f8fafc',
                  borderColor: '#cbd5e1',
                  borderWidth: 1,
                },
                emphasis: {
                  label: { show: true, fontSize: 11, color: '#0f172a', fontWeight: 600 },
                  itemStyle: { areaColor: secondaryColor },
                },
                select: { disabled: true },
                data: rows.map((r) => ({
                  name: r.province,
                  value: r.netRevenue,
                  ordersCount: r.ordersCount,
                })),
              },
            ],
          },
          columns: [
            { key: 'rank', label: 'Hạng', align: 'right' },
            { key: 'province', label: 'Tỉnh / Thành phố', bold: true },
            { key: 'ordersCount', label: 'Số đơn', align: 'right' },
            { key: 'actualCollected', label: 'Thực thu', align: 'right', money: true },
            { key: 'netRevenue', label: 'Doanh thu thuần', align: 'right', money: true, bold: true },
            { key: 'sharePct', label: 'Tỷ trọng %', align: 'right' },
          ],
          rows,
          totalsRow: {
            rank: '',
            province: 'Tổng 34 Tỉnh/Thành',
            ordersCount: totalGeoOrders,
            actualCollected: totalGeoCollected,
            netRevenue: totalMatchedRev,
            sharePct: totalMatchedRev > 0 ? '100.0%' : '0.0%',
          },
        };
      }

      const buildGroupedRevenue = (groupFn, firstColLabel, filterOrdersFn = null) => {
        const scopedOrders = filterOrdersFn ? periodOrdersRaw.filter(filterOrdersFn) : periodOrdersRaw;
        const map = new Map();
        scopedOrders.forEach((o) => {
          const k = groupFn(o) || 'Khác';
          if (!map.has(k)) map.set(k, []);
          map.get(k).push(o);
        });
        const rows = Array.from(map.entries()).map(([group, list]) => ({
          group,
          ...computeRevenueMetrics(list),
        }));
        const tot = computeRevenueMetrics(scopedOrders);
        return { scopedOrders, rows, totalsRow: { group: 'Tổng cộng', ...tot } };
      };

      let built;
      let firstCol = 'Ngày / Nhóm';
      if (subReportId === 'payment_methods') {
        firstCol = 'Phương thức thanh toán';
        built = buildGroupedRevenue((o) => getPaymentLabel(o), firstCol);
      } else if (subReportId === 'staff_sales') {
        firstCol = 'Nhân viên bán';
        built = buildGroupedRevenue((o) => o.staffName || o.cashierName || 'Chủ cửa hàng', firstCol);
      } else if (subReportId === 'cashier') {
        firstCol = 'Thu ngân';
        built = buildGroupedRevenue((o) => o.cashierName || 'Thu ngân quầy', firstCol);
      } else if (subReportId === 'tax_fees') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue((o) => o.dateStr || o.date || 'Không rõ', firstCol);
      } else if (subReportId === 'channels') {
        firstCol = 'Kênh bán';
        built = buildGroupedRevenue((o) => o.channel || 'Tại quầy (POS)', firstCol);
      } else if (subReportId === 'refunds') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => o.status === 'refunded' || o.shippingStatus === 'returned'
        );
      } else if (subReportId === 'cancel_unpaid') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => (o.status === 'cancelled' || o.shippingStatus === 'cancelled') && (Number(o.paidAmount) || 0) === 0
        );
      } else if (subReportId === 'cancel_paid') {
        firstCol = 'Ngày';
        built = buildGroupedRevenue(
          (o) => o.dateStr || o.date || 'Không rõ',
          firstCol,
          (o) => (o.status === 'cancelled' || o.shippingStatus === 'cancelled') && (Number(o.paidAmount) || 0) > 0
        );
      } else if (subReportId === 'bookings_deposit') {
        firstCol = 'Mã lịch / Khách hàng';
        const rows = periodBookings.map((b) => {
          const est = Number(b.estimatedAmount) || 0;
          const dep = Number(b.depositAmount) || 0;
          const rem = Math.max(0, est - dep);
          return {
            group: `${b.id || ''} • ${b.customerName || 'Khách đặt lịch'}`,
            goodsAmount: est,
            cancelAmount: b.status === 'cancelled' ? est : 0,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: dep,
            debtAmount: rem,
            netRevenue: b.status === 'cancelled' ? 0 : est,
          };
        });
        const totalsRow = rows.reduce(
          (acc, r) => ({
            group: 'Tổng cộng',
            goodsAmount: acc.goodsAmount + r.goodsAmount,
            cancelAmount: acc.cancelAmount + r.cancelAmount,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: acc.actualCollected + r.actualCollected,
            debtAmount: acc.debtAmount + r.debtAmount,
            netRevenue: acc.netRevenue + r.netRevenue,
          }),
          {
            group: 'Tổng cộng',
            goodsAmount: 0,
            cancelAmount: 0,
            refundAmount: 0,
            discountAmount: 0,
            taxAmount: 0,
            serviceAndShipFee: 0,
            actualCollected: 0,
            debtAmount: 0,
            netRevenue: 0,
          }
        );
        built = { scopedOrders: periodBookings, rows, totalsRow };
      } else if (subReportId === 'cod') {
        firstCol = 'Đơn vị vận chuyển';
        built = buildGroupedRevenue(
          (o) => o.carrier || 'Tự giao',
          firstCol,
          (o) => o.paymentMethod === 'cod' || Boolean(o.carrier) || Boolean(o.trackingCode)
        );
      } else {
        firstCol = 'Ngày';
        built = buildGroupedRevenue((o) => o.dateStr || o.date || 'Không rõ', firstCol);
      }

      const tot = built.totalsRow;
      const chartRows = built.rows.slice(0, 12);
      const isCategoryChart = ['payment_methods', 'channels', 'staff_sales', 'cashier', 'cod'].includes(subReportId);

      const chartOption = isCategoryChart
        ? {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 130 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => r.group) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Doanh thu thuần', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.netRevenue) : [0] },
              { name: 'Thực thu', type: 'bar', barMaxWidth: 20, itemStyle: { color: secondaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.actualCollected) : [0] },
            ],
          }
        : {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 16, bottom: 26, left: 56 },
            xAxis: { type: 'category', data: chartRows.length ? chartRows.map((r) => r.group) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            series: [
              { name: 'Doanh thu thuần', type: 'bar', barMaxWidth: 28, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: chartRows.length ? chartRows.map((r) => r.netRevenue) : [0] },
              { name: 'Thực thu', type: 'line', smooth: true, itemStyle: { color: secondaryColor }, lineStyle: { width: 2, color: secondaryColor }, data: chartRows.length ? chartRows.map((r) => r.actualCollected) : [0] },
            ],
          };

      return {
        kpis: [
          { label: 'Tiền hàng gộp', value: fmtVnd(tot.goodsAmount) },
          { label: 'Giảm giá & Hủy/Hoàn', value: fmtVnd(tot.discountAmount + tot.cancelAmount + tot.refundAmount) },
          { label: 'Thực thu trong kỳ', value: fmtVnd(tot.actualCollected) },
          { label: 'Doanh thu thuần', value: fmtVnd(tot.netRevenue), accent: true },
        ],
        chartTitle: subReportOptions.find((o) => o.value === subReportId)?.label || 'Doanh thu',
        chartOption,
        columns: buildRevenueColumns(firstCol),
        rows: built.rows,
        totalsRow: built.totalsRow,
      };
    }

    // ------------------------------------------------------------------
    // 2. BÁO CÁO MẶT HÀNG (`report_products`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_products') {
      if (subReportId === 'menu_engineering') {
        const itemMap = new Map();
        validOrders.forEach((o) => {
          const orderSub = Number(o.subtotal) || 0;
          const orderDisc = Number(o.discount) || 0;
          (o.items || []).forEach((it) => {
            const qty = Math.max(0, Number(it.qty) || 0);
            if (!qty) return;
            const key = it.id || it.name || 'Món';
            const gross = (Number(it.price) || 0) * qty;
            const itemDisc = Number(it.itemDiscount) || 0;
            const allocDisc = orderSub > 0 ? Math.round((gross / orderSub) * orderDisc) : 0;
            const rev = Math.max(0, gross - itemDisc - allocDisc);
            const unitCost =
              costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
            const cogs = unitCost * qty;
            const cur = itemMap.get(key) || {
              name: it.name || it.id || 'Món',
              qty: 0,
              rev: 0,
              cogs: 0,
            };
            cur.qty += qty;
            cur.rev += rev;
            cur.cogs += cogs;
            itemMap.set(key, cur);
          });
        });

        const baseItems = Array.from(itemMap.values()).map((r) => {
          const profit = r.rev - r.cogs;
          const unitProfit = r.qty > 0 ? Math.round(profit / r.qty) : 0;
          const marginPct = r.rev > 0 ? fmtPct((profit / r.rev) * 100) : '0.0%';
          return { ...r, profit, unitProfit, marginPct };
        });

        const avgQty =
          baseItems.length > 0
            ? baseItems.reduce((s, r) => s + r.qty, 0) / baseItems.length
            : 0;
        const avgUnitProfit =
          baseItems.length > 0
            ? baseItems.reduce((s, r) => s + r.unitProfit, 0) / baseItems.length
            : 0;

        const QUADRANT_COLOR = {
          'Ngôi sao': primaryColor,
          'Trâu cày': secondaryColor,
          'Tiềm năng': accentColor,
          'Cần loại bỏ': '#94a3b8',
        };

        const rows = baseItems
          .map((r) => {
            const highPop = r.qty >= avgQty;
            const highMargin = r.unitProfit >= avgUnitProfit;
            const quadrant = highPop
              ? highMargin
                ? 'Ngôi sao'
                : 'Trâu cày'
              : highMargin
              ? 'Tiềm năng'
              : 'Cần loại bỏ';
            return { ...r, quadrant };
          })
          .sort((a, b) => b.profit - a.profit);

        const starCount = rows.filter((r) => r.quadrant === 'Ngôi sao').length;
        const plowCount = rows.filter((r) => r.quadrant === 'Trâu cày').length;
        const puzzleCount = rows.filter((r) => r.quadrant === 'Tiềm năng').length;
        const dogCount = rows.filter((r) => r.quadrant === 'Cần loại bỏ').length;
        const sumQty = rows.reduce((s, r) => s + r.qty, 0);
        const sumRev = rows.reduce((s, r) => s + r.rev, 0);
        const sumCogs = rows.reduce((s, r) => s + r.cogs, 0);
        const sumProfit = rows.reduce((s, r) => s + r.profit, 0);

        return {
          kpis: [
            { label: 'Ngôi sao (Bán chạy & Lãi cao)', value: `${starCount} món`, accent: true },
            { label: 'Trâu cày (Bán chạy, Lãi thấp)', value: `${plowCount} món` },
            { label: 'Tiềm năng (Bán ít, Lãi cao)', value: `${puzzleCount} món` },
            { label: 'Cần loại bỏ / Tối ưu', value: `${dogCount} món` },
          ],
          chartTitle: 'Ma trận Menu Engineering (4 nhóm món theo Sức bán & Lãi/đơn vị)',
          chartOption: {
            tooltip: {
              trigger: 'item',
              backgroundColor: '#0f172a',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 11 },
              formatter: (p) => {
                const d = p?.data || {};
                return [
                  `<div style="font-weight:700;margin-bottom:2px">${d.name || 'Món'}</div>`,
                  `<div>Nhóm: <b>${d.quadrant || ''}</b></div>`,
                  `<div>SL bán: <b>${fmtNum(d.value?.[0] || 0)}</b></div>`,
                  `<div>Lãi / đv: <b>${fmtVnd(d.value?.[1] || 0)}</b></div>`,
                ].join('');
              },
            },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 34, right: 24, bottom: 32, left: 64 },
            xAxis: {
              type: 'value',
              name: 'SL bán',
              nameTextStyle: { color: '#64748b', fontSize: 10 },
              splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
              axisLabel: { color: '#64748b', fontSize: 11 },
            },
            yAxis: {
              type: 'value',
              name: 'Lãi/đv',
              nameTextStyle: { color: '#64748b', fontSize: 10 },
              splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
              axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort },
            },
            series: ['Ngôi sao', 'Trâu cày', 'Tiềm năng', 'Cần loại bỏ'].map((qName, qIdx) => ({
              name: qName,
              type: 'scatter',
              symbolSize: 11,
              itemStyle: { color: QUADRANT_COLOR[qName] },
              data: rows
                .filter((r) => r.quadrant === qName)
                .map((r) => ({
                  name: r.name,
                  quadrant: r.quadrant,
                  value: [r.qty, r.unitProfit],
                })),
              ...(qIdx === 0 && rows.length > 0
                ? {
                    markLine: {
                      silent: true,
                      symbol: 'none',
                      lineStyle: { type: 'dashed', color: '#94a3b8', width: 1 },
                      data: [
                        { xAxis: Math.round(avgQty * 10) / 10, label: { formatter: 'TB SL', fontSize: 10 } },
                        { yAxis: Math.round(avgUnitProfit), label: { formatter: 'TB Lãi/đv', fontSize: 10 } },
                      ],
                    },
                  }
                : {}),
            })),
          },
          columns: [
            { key: 'name', label: 'Tên món / Mặt hàng', bold: true },
            { key: 'quadrant', label: 'Nhóm 4 góc', bold: true },
            { key: 'qty', label: 'SL bán', align: 'right' },
            { key: 'rev', label: 'Doanh thu', align: 'right', money: true },
            { key: 'cogs', label: 'Giá vốn', align: 'right', money: true },
            { key: 'unitProfit', label: 'Lãi / đv', align: 'right', money: true },
            { key: 'profit', label: 'Tổng lãi gộp', align: 'right', money: true, bold: true },
            { key: 'marginPct', label: 'Biên lãi', align: 'right' },
          ],
          rows,
          totalsRow: {
            name: 'Tổng cộng',
            quadrant: `${rows.length} món`,
            qty: sumQty,
            rev: sumRev,
            cogs: sumCogs,
            unitProfit: sumQty > 0 ? Math.round(sumProfit / sumQty) : 0,
            profit: sumProfit,
            marginPct: sumRev > 0 ? fmtPct((sumProfit / sumRev) * 100) : '0.0%',
          },
        };
      }

      const isCancelledMode = subReportId === 'cancelled_products' || subReportId === 'cancelled_combos';
      const targetOrders = isCancelledMode
        ? periodOrdersRaw.filter(isOrderCancelledOrReturned)
        : validOrders;

      const rowMap = new Map();
      targetOrders.forEach((o) => {
        const orderSub = Number(o.subtotal) || 0;
        const orderDisc = Number(o.discount) || 0;
        const orderTax = Number(o.taxAmount || o.tax) || 0;
        (o.items || []).forEach((it) => {
          const isCombo = Boolean(it.isCombo) || String(it.id || '').startsWith('CMB-') || String(it.name || '').toLowerCase().includes('combo');
          if (subReportId === 'top_combos' && !isCombo) return;
          if (subReportId === 'cancelled_combos' && !isCombo) return;

          let key = it.name || it.id || 'Mặt hàng';
          let unit = unitMap[it.id] || unitMap[it.name] || 'Cái';

          if (subReportId === 'categories') {
            key = catMap[it.id] || catMap[it.name] || 'Khác';
            unit = 'Nhóm';
          } else if (subReportId === 'option_groups') {
            const m = String(it.name || '').match(/\(([^)]+)\)/);
            key = m ? m[1] : 'Tiêu chuẩn (Không tùy chọn)';
            unit = 'Lựa chọn';
          }

          const qty = Number(it.qty) || 0;
          const gross = (Number(it.price) || 0) * qty;
          const itemDisc = Number(it.itemDiscount) || 0;
          const allocOrderDisc = orderSub > 0 ? Math.round((gross / orderSub) * orderDisc) : 0;
          const disc = itemDisc + allocOrderDisc;
          const afterDisc = Math.max(0, gross - disc);
          const tax = orderSub > 0 ? Math.round((gross / orderSub) * orderTax) : 0;
          const total = afterDisc + tax;

          const cur = rowMap.get(key) || {
            name: key,
            unit,
            qty: 0,
            gross: 0,
            disc: 0,
            afterDisc: 0,
            tax: 0,
            total: 0,
          };
          cur.qty += qty;
          cur.gross += gross;
          cur.disc += disc;
          cur.afterDisc += afterDisc;
          cur.tax += tax;
          cur.total += total;
          rowMap.set(key, cur);
        });
      });

      const rawRows = Array.from(rowMap.values()).sort((a, b) => b.gross - a.gross);
      const sumQty = rawRows.reduce((s, r) => s + r.qty, 0);
      const sumGross = rawRows.reduce((s, r) => s + r.gross, 0);
      const sumDisc = rawRows.reduce((s, r) => s + r.disc, 0);
      const sumAfterDisc = rawRows.reduce((s, r) => s + r.afterDisc, 0);
      const sumTax = rawRows.reduce((s, r) => s + r.tax, 0);
      const sumTotal = rawRows.reduce((s, r) => s + r.total, 0);

      const rows = rawRows.map((r) => ({
        ...r,
        qtyPct: sumQty > 0 ? fmtPct((r.qty / sumQty) * 100) : '0.0%',
        grossPct: sumGross > 0 ? fmtPct((r.gross / sumGross) * 100) : '0.0%',
      }));

      const topChart = rows.slice(0, 10);
      const chartOption = {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
        grid: { top: 16, right: 24, bottom: 24, left: 150 },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
        yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
        series: [
          {
            name: 'Tiền hàng',
            type: 'bar',
            barMaxWidth: 20,
            itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] },
            data: topChart.length ? topChart.map((r) => r.total) : [0],
          },
        ],
      };

      return {
        kpis: [
          { label: 'Số mặt hàng / nhóm', value: `${rows.length}` },
          { label: 'Tổng SL bán', value: fmtNum(sumQty) },
          { label: 'Tổng tiền hàng', value: fmtVnd(sumGross) },
          { label: 'Tổng sau giảm & thuế', value: fmtVnd(sumTotal), accent: true },
        ],
        chartTitle: subReportOptions.find((o) => o.value === subReportId)?.label || 'Mặt hàng',
        chartOption,
        columns: [
          { key: 'name', label: 'Tên / Danh mục' },
          { key: 'unit', label: 'ĐVT' },
          { key: 'qty', label: 'SL bán', align: 'right' },
          { key: 'qtyPct', label: 'Tỷ lệ SL %', align: 'right' },
          { key: 'gross', label: 'Tiền hàng', align: 'right', money: true },
          { key: 'grossPct', label: 'Tỷ lệ tiền hàng %', align: 'right' },
          { key: 'disc', label: 'Giảm giá', align: 'right', money: true },
          { key: 'afterDisc', label: 'Tiền sau giảm', align: 'right', money: true },
          { key: 'tax', label: 'Thuế', align: 'right', money: true },
          { key: 'total', label: 'Tổng tiền', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: {
          name: 'Tổng cộng',
          unit: '',
          qty: sumQty,
          qtyPct: sumQty > 0 ? '100.0%' : '0.0%',
          gross: sumGross,
          grossPct: sumGross > 0 ? '100.0%' : '0.0%',
          disc: sumDisc,
          afterDisc: sumAfterDisc,
          tax: sumTax,
          total: sumTotal,
        },
      };
    }

    // ------------------------------------------------------------------
    // 3. BÁO CÁO KHO HÀNG (`report_inventory`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_inventory') {
      if (subReportId === 'bom_consumed') {
        const bomMap = new Map();
        const prodById = new Map((products || []).map((p) => [p.id, p]));
        validOrders.forEach((o) => {
          (o.items || []).forEach((it) => {
            const p = prodById.get(it.id);
            const soldQty = Number(it.qty) || 0;
            if (!p || !Array.isArray(p.recipe)) return;
            p.recipe.forEach((r) => {
              const mat = prodById.get(r.materialId);
              const used = (Number(r.qty) || 0) * soldQty;
              if (!used) return;
              const cur = bomMap.get(r.materialId) || {
                id: r.materialId,
                name: mat?.name || r.materialName || r.materialId,
                unit: mat?.unit || r.unit || 'đơn vị',
                usedQty: 0,
                stock: Number(mat?.stock) || 0,
                costVal: 0,
              };
              cur.usedQty += used;
              cur.costVal += Math.round(used * (Number(mat?.cost) || 0));
              bomMap.set(r.materialId, cur);
            });
          });
        });
        const rows = Array.from(bomMap.values()).sort((a, b) => b.costVal - a.costVal);
        const totCost = rows.reduce((s, r) => s + r.costVal, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Số loại NVL tiêu hao', value: `${rows.length} mã` },
            { label: 'Tổng giá trị tiêu hao', value: fmtVnd(totCost), accent: true },
          ],
          chartTitle: 'Nguyên vật liệu & Định lượng (BOM) đã tiêu hao',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 16, right: 24, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có BOM'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [{ name: 'Giá trị tiêu hao', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => r.costVal) : [0] }],
          },
          columns: [
            { key: 'id', label: 'Mã NVL', mono: true },
            { key: 'name', label: 'Tên nguyên vật liệu' },
            { key: 'unit', label: 'ĐVT' },
            { key: 'usedQty', label: 'SL tiêu hao', align: 'right' },
            { key: 'stock', label: 'Tồn hiện tại', align: 'right' },
            { key: 'costVal', label: 'Giá trị tiêu hao', align: 'right', money: true, bold: true },
          ],
          rows: rows.map((r) => ({ ...r, usedQty: Math.round(r.usedQty * 100) / 100 })),
          totalsRow: { id: '', name: 'Tổng cộng', unit: '', usedQty: '', stock: '', costVal: totCost },
        };
      }

      if (subReportId === 'xnt') {
        const inMap = new Map();
        const outMap = new Map();
        const prodByIdObj = Object.fromEntries((products || []).filter((p) => p?.id).map((p) => [p.id, p]));
        const addIn = (pid, qty) => {
          if (pid && qty > 0) inMap.set(pid, (inMap.get(pid) || 0) + qty);
        };
        const addOut = (pid, qty) => {
          if (pid && qty > 0) outMap.set(pid, (outMap.get(pid) || 0) + qty);
        };
        periodStockIns.forEach((s) => {
          const slipType = String(s?.slipType || 'NHAP').toUpperCase();
          const lines = Array.isArray(s?.items) && s.items.length > 0 ? s.items : [s];
          lines.forEach((ln) => {
            const pid = ln?.productId || ln?.id;
            if (!pid) return;
            if (slipType === 'KIEM_KE') {
              const diff = Number(ln?.diff ?? ln?.delta ?? 0);
              if (diff > 0) addIn(pid, diff);
              else if (diff < 0) addOut(pid, Math.abs(diff));
            } else if (slipType === 'XUAT') {
              addOut(pid, Math.abs(Number(ln?.qty) || 0));
            } else {
              addIn(pid, Math.abs(Number(ln?.qty) || 0));
            }
          });
        });
        validOrders.forEach((o) => {
          const deltas = computeStockDeductions(o.items || [], prodByIdObj);
          Object.entries(deltas).forEach(([targetId, qty]) => {
            if (!targetId || !qty) return;
            outMap.set(targetId, (outMap.get(targetId) || 0) + qty);
          });
        });

        const rows = activeProducts.map((p) => {
          const closing = Number(p.stock) || 0;
          const inQty = inMap.get(p.id) || 0;
          const outQty = outMap.get(p.id) || 0;
          const opening = Math.max(0, closing - inQty + outQty);
          const val = Math.round(closing * (Number(p.cost) || 0));
          return {
            id: p.id,
            name: p.displayName || p.name,
            unit: p.unit || 'Cái',
            opening,
            inQty,
            outQty,
            closing,
            val,
          };
        });
        const totIn = rows.reduce((s, r) => s + r.inQty, 0);
        const totOut = rows.reduce((s, r) => s + r.outQty, 0);
        const totClosing = rows.reduce((s, r) => s + r.closing, 0);
        const totVal = rows.reduce((s, r) => s + r.val, 0);
        const chartRows = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Tổng SL nhập kỳ', value: fmtNum(totIn) },
            { label: 'Tổng SL xuất/bán kỳ', value: fmtNum(totOut) },
            { label: 'Tổng SL tồn cuối', value: fmtNum(totClosing) },
            { label: 'Giá trị tồn cuối', value: fmtVnd(totVal), accent: true },
          ],
          chartTitle: 'Xuất – Nhập – Tồn theo mặt hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 16, bottom: 24, left: 140 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11 } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Nhập', type: 'bar', barMaxWidth: 14, itemStyle: { color: primaryColor }, data: chartRows.length ? chartRows.map((r) => r.inQty) : [0] },
              { name: 'Xuất/Bán', type: 'bar', barMaxWidth: 14, itemStyle: { color: secondaryColor }, data: chartRows.length ? chartRows.map((r) => r.outQty) : [0] },
            ],
          },
          columns: [
            { key: 'id', label: 'Mã hàng', mono: true },
            { key: 'name', label: 'Tên mặt hàng' },
            { key: 'unit', label: 'ĐVT' },
            { key: 'opening', label: 'Tồn đầu', align: 'right' },
            { key: 'inQty', label: 'Nhập kỳ', align: 'right' },
            { key: 'outQty', label: 'Xuất/Bán', align: 'right' },
            { key: 'closing', label: 'Tồn cuối', align: 'right', bold: true },
            { key: 'val', label: 'Giá trị tồn', align: 'right', money: true },
          ],
          rows,
          totalsRow: { id: '', name: 'Tổng cộng', unit: '', opening: '', inQty: totIn, outQty: totOut, closing: totClosing, val: totVal },
        };
      }

      if (subReportId === 'broken_size') {
        const brokenRows = [];
        activeProducts.forEach((p) => {
          if (!Array.isArray(p.variants) || p.variants.length < 2) return;
          const sizeStockMap = new Map();
          p.variants.forEach((v, idx) => {
            const sz = String(v?.size || v?.name || `Biến thể ${idx + 1}`).trim();
            const qty = Math.max(0, Number(v?.stock) || 0);
            sizeStockMap.set(sz, (sizeStockMap.get(sz) || 0) + qty);
          });
          const allSizes = Array.from(sizeStockMap.entries());
          const remaining = allSizes.filter(([, q]) => q > 0);
          const missing = allSizes.filter(([, q]) => q <= 0);
          if (remaining.length > 0 && remaining.length <= 2) {
            const remStock = remaining.reduce((s, [, q]) => s + q, 0);
            const cost = Number(p.cost) || 0;
            brokenRows.push({
              id: p.id,
              name: p.displayName || p.name,
              totalSizes: allSizes.length,
              remainingCount: remaining.length,
              remainingText: remaining.map(([s, q]) => `${s} (${q})`).join(', '),
              missingText: missing.length > 0 ? missing.map(([s]) => s).join(', ') : '—',
              remStock,
              stockValue: Math.round(remStock * cost),
            });
          }
        });
        brokenRows.sort((a, b) => b.stockValue - a.stockValue);
        const totRemStock = brokenRows.reduce((s, r) => s + r.remStock, 0);
        const totStockVal = brokenRows.reduce((s, r) => s + r.stockValue, 0);
        const totalMissingSizes = brokenRows.reduce((s, r) => s + (r.totalSizes - r.remainingCount), 0);
        const chartRows = brokenRows.slice(0, 10);

        return {
          actionLinks: [
            { label: 'Tạo CTKM Xả hàng lẻ size', targetTab: 'promotions', primary: true },
            { label: 'Mở Ma trận Biến thể', targetTab: 'variants_matrix', primary: false },
          ],
          kpis: [
            { label: 'Mẫu lẻ size (còn 1–2 size)', value: `${brokenRows.length} mẫu`, accent: true },
            { label: 'Số size đã đứt hàng', value: `${totalMissingSizes} size` },
            { label: 'Tổng SL tồn lẻ size', value: fmtNum(totRemStock) },
            { label: 'Vốn tồn đọng cần xả', value: fmtVnd(totStockVal) },
          ],
          chartTitle: 'Top mẫu hàng lẻ size cần xả kho (theo giá trị tồn)',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 16, right: 24, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => r.name) : ['Chưa có hàng lẻ size'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [{ name: 'Giá trị tồn lẻ size', type: 'bar', barMaxWidth: 20, itemStyle: { color: secondaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.stockValue) : [0] }],
          },
          columns: [
            { key: 'id', label: 'Mã SP', mono: true },
            { key: 'name', label: 'Tên sản phẩm', bold: true },
            { key: 'remainingText', label: 'Size còn tồn (1–2 size)' },
            { key: 'missingText', label: 'Size đã hết' },
            { key: 'remStock', label: 'SL còn', align: 'right' },
            { key: 'stockValue', label: 'Vốn tồn đọng', align: 'right', money: true, bold: true },
            { key: 'actions', label: 'Thao tác nhanh', actionType: 'broken_size' },
          ],
          rows: brokenRows,
          totalsRow: {
            id: '',
            name: 'Tổng cộng',
            remainingText: `${brokenRows.length} mẫu`,
            missingText: '',
            remStock: totRemStock,
            stockValue: totStockVal,
            actions: '',
          },
        };
      }

      if (subReportId === 'rental_roi') {
        const handoversPool = (
          Array.isArray(rentalHandovers)
            ? rentalHandovers
            : Array.isArray(moduleCollections?.rental_handovers)
            ? moduleCollections.rental_handovers
            : []
        ).filter((h) => h && !isSoftDeletedRecord(h) && h.status !== 'cancelled');
        const contractsPool = (
          Array.isArray(contracts)
            ? contracts
            : Array.isArray(moduleCollections?.contracts)
            ? moduleCollections.contracts
            : []
        ).filter((c) => c && !isSoftDeletedRecord(c) && c.status !== 'cancelled');

        const periodDays =
          periodSelection === 'today' || periodSelection === 'yesterday'
            ? 1
            : periodSelection === '7d'
            ? 7
            : 30;
        const prodById = new Map(activeProducts.map((p) => [p.id, p]));
        const assetMap = new Map();

        const ensureAsset = (prodId, fallbackName, fallbackRate) => {
          const key = prodId || fallbackName || 'ASSET';
          if (!assetMap.has(key)) {
            const p = prodById.get(prodId);
            assetMap.set(key, {
              id: prodId || '—',
              name: p?.displayName || p?.name || fallbackName || 'Thiết bị cho thuê',
              assetCost: Math.max(0, Number(p?.cost) || 0),
              dailyRate: Math.max(0, Number(p?.price) || Number(fallbackRate) || 0),
              bookingsCount: 0,
              rentedDays: 0,
              rentalRevenue: 0,
            });
          }
          return assetMap.get(key);
        };

        handoversPool.forEach((h) => {
          const entry = ensureAsset(h.productId, h.productName, h.dailyRate);
          const sMs = Date.parse(h.pickupDate || '') || 0;
          const eMs = Date.parse(h.returnDate || h.pickupDate || '') || sMs;
          const days = sMs > 0 ? Math.max(1, Math.round((eMs - sMs) / 86400000) + 1) : 1;
          const rev =
            Number(h.rentalFee) > 0
              ? Number(h.rentalFee)
              : days * (Number(h.dailyRate) || entry.dailyRate);
          entry.bookingsCount += 1;
          entry.rentedDays += days;
          entry.rentalRevenue += Math.round(rev);
        });

        if (handoversPool.length === 0) {
          contractsPool
            .filter((c) => c.contractType !== 'SALES')
            .forEach((c) => {
              (c.items || []).forEach((it) => {
                const entry = ensureAsset(it.productId || it.id, it.name, it.price);
                entry.bookingsCount += 1;
                entry.rentedDays += Math.max(1, Number(it.qty) || 1);
                entry.rentalRevenue += Math.round(
                  Number(it.total ?? (Number(it.qty || 1) * Number(it.price || 0))) || 0
                );
              });
            });
        }

        const rows = Array.from(assetMap.values())
          .map((r) => {
            const occupancyPct = Math.min(100, (r.rentedDays / Math.max(1, periodDays)) * 100);
            const roiPct = r.assetCost > 0 ? (r.rentalRevenue / r.assetCost) * 100 : 0;
            return {
              ...r,
              occupancyNum: occupancyPct,
              occupancyLabel: fmtPct(occupancyPct),
              roiLabel: r.assetCost > 0 ? fmtPct(roiPct) : '—',
            };
          })
          .sort((a, b) => b.rentalRevenue - a.rentalRevenue);

        const totRev = rows.reduce((s, r) => s + r.rentalRevenue, 0);
        const totCost = rows.reduce((s, r) => s + r.assetCost, 0);
        const avgOcc =
          rows.length > 0 ? rows.reduce((s, r) => s + r.occupancyNum, 0) / rows.length : 0;
        const avgRoi = totCost > 0 ? (totRev / totCost) * 100 : 0;
        const topChart = rows.slice(0, 10);

        return {
          kpis: [
            { label: 'Thiết bị / Đồ cho thuê', value: `${rows.length} mã` },
            { label: 'Tỷ lệ lấp đầy TB', value: fmtPct(avgOcc) },
            { label: 'Tổng doanh thu cho thuê', value: fmtVnd(totRev), accent: true },
            { label: 'ROI trên vốn đầu tư', value: totCost > 0 ? fmtPct(avgRoi) : '—' },
          ],
          chartTitle: 'Doanh thu thuê vs Vốn đầu tư thiết bị (ROI)',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có lượt thuê'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Doanh thu thuê', type: 'bar', barMaxWidth: 16, itemStyle: { color: primaryColor }, data: topChart.length ? topChart.map((r) => r.rentalRevenue) : [0] },
              { name: 'Giá vốn thiết bị', type: 'bar', barMaxWidth: 16, itemStyle: { color: secondaryColor }, data: topChart.length ? topChart.map((r) => r.assetCost) : [0] },
            ],
          },
          columns: [
            { key: 'id', label: 'Mã thiết bị', mono: true },
            { key: 'name', label: 'Tên thiết bị / Đồ thuê', bold: true },
            { key: 'bookingsCount', label: 'Lượt thuê', align: 'right' },
            { key: 'rentedDays', label: 'Số ngày thuê', align: 'right' },
            { key: 'occupancyLabel', label: 'Tỷ lệ lấp đầy', align: 'right' },
            { key: 'rentalRevenue', label: 'Doanh thu thuê', align: 'right', money: true, bold: true },
            { key: 'assetCost', label: 'Vốn thiết bị', align: 'right', money: true },
            { key: 'roiLabel', label: 'ROI %', align: 'right' },
          ],
          rows,
          totalsRow: {
            id: '',
            name: 'Tổng cộng',
            bookingsCount: rows.reduce((s, r) => s + r.bookingsCount, 0),
            rentedDays: rows.reduce((s, r) => s + r.rentedDays, 0),
            occupancyLabel: fmtPct(avgOcc),
            rentalRevenue: totRev,
            assetCost: totCost,
            roiLabel: totCost > 0 ? fmtPct(avgRoi) : '—',
          },
        };
      }

      const isLow = subReportId === 'low_stock';
      const rows = activeProducts
        .filter((p) => (isLow ? Number(p.stock || 0) <= Number(p.minStock ?? 5) : true))
        .map((p) => {
          const stock = Number(p.stock || 0);
          const minStock = Number(p.minStock ?? 5);
          const cost = Number(p.cost || 0);
          const idStr = String(p.id || '').toUpperCase();
          const isMat = Boolean(p.isMaterial) || idStr.startsWith('MAT-');
          const isSem = Boolean(p.isSemiFinished) || idStr.startsWith('SEM-');
          const itemKindLabel = isMat ? 'Nguyên liệu' : isSem ? 'Bán thành phẩm' : 'Hàng bán';
          return {
            id: p.id,
            name: p.displayName || p.name,
            itemKindLabel,
            isMatOrSem: isMat || isSem,
            category: p.category || 'Khác',
            unit: p.unit || 'Cái',
            stock,
            minStock,
            cost,
            value: Math.round(stock * cost),
          };
        })
        .sort((a, b) => (isLow ? a.stock - b.stock : b.value - a.value));
      const sellCount = rows.filter((r) => !r.isMatOrSem).length;
      const matCount = rows.filter((r) => r.isMatOrSem).length;
      const sellVal = rows.filter((r) => !r.isMatOrSem).reduce((s, r) => s + r.value, 0);
      const totStock = rows.reduce((s, r) => s + r.stock, 0);
      const totVal = rows.reduce((s, r) => s + r.value, 0);
      const topChart = rows.slice(0, 10);
      return {
        kpis: [
          {
            label: isLow ? 'Số mã sắp hết' : 'Tổng mã trong kho',
            value: `${rows.length} mã`,
            sub: matCount > 0 ? `${sellCount} hàng bán • ${matCount} NVL` : undefined,
          },
          { label: 'Tổng SL tồn', value: fmtNum(totStock) },
          {
            label: 'Giá trị tồn (theo giá vốn)',
            value: fmtVnd(totVal),
            sub: matCount > 0 ? `Hàng bán: ${fmtVnd(sellVal)}` : undefined,
            accent: true,
          },
        ],
        chartTitle: isLow ? 'Top mặt hàng tồn thấp cần nhập' : 'Top giá trị tồn kho theo mặt hàng',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => (isLow ? `${v} đv` : fmtVnd(v)) },
          grid: { top: 16, right: 24, bottom: 24, left: 150 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: isLow ? (v) => v : fmtShort } },
          yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [{ name: isLow ? 'Tồn hiện tại' : 'Giá trị tồn', type: 'bar', barMaxWidth: 20, itemStyle: { color: isLow ? secondaryColor : primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => (isLow ? r.stock : r.value)) : [0] }],
        },
        columns: [
          { key: 'id', label: 'Mã hàng', mono: true },
          { key: 'name', label: 'Tên mặt hàng' },
          { key: 'itemKindLabel', label: 'Loại' },
          { key: 'category', label: 'Danh mục' },
          { key: 'unit', label: 'ĐVT' },
          { key: 'stock', label: 'Tồn kho', align: 'right', bold: true },
          { key: 'minStock', label: 'Định mức tối thiểu', align: 'right' },
          { key: 'cost', label: 'Giá vốn', align: 'right', money: true },
          { key: 'value', label: 'Giá trị tồn', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: { id: '', name: 'Tổng cộng', itemKindLabel: '', category: '', unit: '', stock: totStock, minStock: '', cost: '', value: totVal },
      };
    }

    // ------------------------------------------------------------------
    // 4. BÁO CÁO TÀI CHÍNH (`report_finance`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_finance') {
      const effectiveSub = isManager && !['cashbook', 'debt_customer', 'debt_supplier'].includes(subReportId)
        ? 'cashbook'
        : subReportId;

      if (effectiveSub === 'pnl' && !isManager) {
        const cur = computePnlStructure({ orders: scopedOrders, cashbook: scopedCashbook, products, periodKey: activePeriodKey, anchor: anchorDate });
        const prev = prevPeriodKey
          ? computePnlStructure({ orders: scopedOrders, cashbook: scopedCashbook, products, periodKey: prevPeriodKey, anchor: anchorDate })
          : { aTotal: 0, a1Goods: 0, a2Service: 0, a3Tax: 0, a4Shipping: 0, bTotal: 0, b1Discount: 0, b2Points: 0, b3CancelRefund: 0, b4CarrierFee: 0, cNetRev: 0, dCogs: 0, eGrossProfit: 0, fTotal: 0, f1Fixed: 0, f2Payroll: 0, f3OtherOp: 0, gTotal: 0, g1Deposits: 0, g2OtherIn: 0, hNetProfit: 0 };

        const pctChange = (cVal, pVal) => {
          if (!prevPeriodKey || pVal === 0) return cVal === 0 ? '0.0%' : '—';
          const p = ((cVal - pVal) / Math.abs(pVal)) * 100;
          return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
        };

        const pnlRows = [
          { id: 'A', label: 'A. Doanh thu bán hàng', current: cur.aTotal, previous: prev.aTotal, isGroup: true },
          { id: 'A1', parent: 'A', label: 'A1. Tiền hàng', current: cur.a1Goods, previous: prev.a1Goods },
          { id: 'A2', parent: 'A', label: 'A2. Phí dịch vụ & Phụ thu', current: cur.a2Service, previous: prev.a2Service },
          { id: 'A3', parent: 'A', label: 'A3. Thuế', current: cur.a3Tax, previous: prev.a3Tax },
          { id: 'A4', parent: 'A', label: 'A4. Phí giao hàng thu khách', current: cur.a4Shipping, previous: prev.a4Shipping },
          { id: 'B', label: 'B. Giảm trừ doanh thu', current: cur.bTotal, previous: prev.bTotal, isGroup: true },
          { id: 'B1', parent: 'B', label: 'B1. Giảm giá & CTKM', current: cur.b1Discount, previous: prev.b1Discount },
          { id: 'B2', parent: 'B', label: 'B2. Quy đổi từ điểm', current: cur.b2Points, previous: prev.b2Points },
          { id: 'B3', parent: 'B', label: 'B3. Hủy / hoàn đơn', current: cur.b3CancelRefund, previous: prev.b3CancelRefund },
          { id: 'B4', parent: 'B', label: 'B4. Phí sàn / Trả ĐTGH', current: cur.b4CarrierFee, previous: prev.b4CarrierFee },
          { id: 'C', label: 'C. Doanh thu thuần (A − B)', current: cur.cNetRev, previous: prev.cNetRev, isSummary: true },
          { id: 'D', label: 'D. Giá vốn hàng bán', current: cur.dCogs, previous: prev.dCogs, isSummary: true },
          { id: 'E', label: 'E. Lãi gộp (C − D)', current: cur.eGrossProfit, previous: prev.eGrossProfit, isSummary: true },
          { id: 'F', label: 'F. Chi phí vận hành', current: cur.fTotal, previous: prev.fTotal, isGroup: true },
          { id: 'F1', parent: 'F', label: 'F1. Mặt bằng & Chi phí cố định', current: cur.f1Fixed, previous: prev.f1Fixed },
          { id: 'F2', parent: 'F', label: 'F2. Lương & Hoa hồng nhân viên', current: cur.f2Payroll, previous: prev.f2Payroll },
          { id: 'F3', parent: 'F', label: 'F3. Chi phí vận hành khác', current: cur.f3OtherOp, previous: prev.f3OtherOp },
          { id: 'G', label: 'G. Thu nhập khác', current: cur.gTotal, previous: prev.gTotal, isGroup: true },
          { id: 'G1', parent: 'G', label: 'G1. Đặt cọc', current: cur.g1Deposits, previous: prev.g1Deposits },
          { id: 'G2', parent: 'G', label: 'G2. Thu khác ngoài quầy', current: cur.g2OtherIn, previous: prev.g2OtherIn },
          { id: 'H', label: 'H. Lợi nhuận (E − F + G)', current: cur.hNetProfit, previous: prev.hNetProfit, isFinal: true },
        ].map((r) => ({ ...r, change: pctChange(r.current, r.previous) }));

        // Biểu đồ phụ 1: Xu hướng Doanh thu & Lợi nhuận theo ngày
        const dayTrendMap = new Map();
        validOrders.forEach((o) => {
          const dt = parseItemDate(o);
          if (!dt) return;
          const k = toIsoDate(dt);
          const lbl = `${k.slice(8, 10)}/${k.slice(5, 7)}`;
          const item = dayTrendMap.get(k) || { date: k, label: lbl, rev: 0, cogs: 0 };
          const oRev = Number(o.total) || 0;
          let oCogs = 0;
          (o.items || []).forEach((it) => {
            const qty = Number(it.qty) || 0;
            const uc = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
            oCogs += uc * qty;
          });
          item.rev += oRev;
          item.cogs += oCogs;
          dayTrendMap.set(k, item);
        });
        const trendRows = Array.from(dayTrendMap.values()).sort((a, b) => a.date.localeCompare(b.date));

        const extraCharts = [
          {
            key: 'pnl_trend',
            title: 'Xu hướng Doanh thu – Giá vốn – Lãi gộp theo ngày',
            badge: 'Diễn biến kỳ',
            option: {
              tooltip: { trigger: 'axis', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
              legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
              grid: { top: 30, right: 16, bottom: 26, left: 56 },
              xAxis: { type: 'category', data: trendRows.length ? trendRows.map((r) => r.label) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
              yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
              series: [
                { name: 'Doanh thu', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: trendRows.length ? trendRows.map((r) => r.rev) : [0] },
                { name: 'Giá vốn', type: 'bar', barMaxWidth: 20, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: trendRows.length ? trendRows.map((r) => r.cogs) : [0] },
                { name: 'Lãi gộp', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, lineStyle: { width: 2.5, color: accentColor }, itemStyle: { color: accentColor }, data: trendRows.length ? trendRows.map((r) => r.rev - r.cogs) : [0] },
              ],
            },
          },
          {
            key: 'pnl_cost_donut',
            title: 'Cơ cấu Giá vốn & Chi phí vận hành',
            badge: 'Tỷ trọng chi',
            option: {
              tooltip: { trigger: 'item', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, formatter: (p) => `${p.name}: <b>${fmtVnd(p.value)}</b> (${p.percent}%)` },
              legend: { bottom: 0, textStyle: { fontSize: 11, color: '#64748b' } },
              series: [
                {
                  name: 'Cơ cấu chi',
                  type: 'pie',
                  radius: ['46%', '72%'],
                  center: ['50%', '44%'],
                  label: { show: false },
                  data: [
                    { name: 'Giá vốn hàng bán', value: Math.max(0, cur.dCogs), itemStyle: { color: primaryColor } },
                    { name: 'Chi phí cố định', value: Math.max(0, cur.f1Fixed), itemStyle: { color: secondaryColor } },
                    { name: 'Lương & Hoa hồng', value: Math.max(0, cur.f2Payroll), itemStyle: { color: accentColor } },
                    { name: 'Chi phí khác', value: Math.max(0, cur.f3OtherOp), itemStyle: { color: '#cbd5e1' } },
                  ].filter((d) => d.value > 0),
                },
              ],
            },
          },
        ];

        return {
          isPnl: true,
          extraCharts,
          kpis: [
            { label: 'C. Doanh thu thuần', value: fmtVnd(cur.cNetRev) },
            { label: 'D. Giá vốn', value: fmtVnd(cur.dCogs) },
            { label: 'E. Lãi gộp', value: fmtVnd(cur.eGrossProfit) },
            { label: 'F. Chi phí vận hành', value: fmtVnd(cur.fTotal) },
            { label: 'H. Lợi nhuận ròng', value: fmtVnd(cur.hNetProfit), accent: true, profitTone: cur.hNetProfit >= 0 },
          ],
          chartTitle: 'Cấu trúc Kết quả kinh doanh (A - H)',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 20, right: 16, bottom: 26, left: 56 },
            xAxis: { type: 'category', data: ['Doanh thu (A)', 'Giảm trừ (B)', 'Thuần (C)', 'COGS (D)', 'Lãi gộp (E)', 'Chi phí (F)', 'Lợi nhuận (H)'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            series: [
              {
                name: 'Giá trị',
                type: 'bar',
                barMaxWidth: 34,
                data: [
                  { value: cur.aTotal, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.bTotal, itemStyle: { color: '#94a3b8', borderRadius: [4, 4, 0, 0] } },
                  { value: cur.cNetRev, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.dCogs, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.eGrossProfit, itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.fTotal, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] } },
                  { value: cur.hNetProfit, itemStyle: { color: cur.hNetProfit >= 0 ? primaryColor : '#e11d48', borderRadius: [4, 4, 0, 0] } },
                ],
              },
            ],
          },
          columns: [
            { key: 'label', label: 'Hạng mục kết quả kinh doanh' },
            { key: 'current', label: 'Kỳ hiện tại', align: 'right', money: true },
            { key: 'previous', label: 'Kỳ so sánh', align: 'right', money: true },
            { key: 'change', label: 'Thay đổi (%)', align: 'right' },
          ],
          rows: pnlRows,
          totalsRow: null,
        };
      }

      if (effectiveSub === 'contract_pnl' && !isManager) {
        const contractsPool = (
          Array.isArray(contracts)
            ? contracts
            : Array.isArray(moduleCollections?.contracts)
            ? moduleCollections.contracts
            : []
        ).filter((c) => c && !isSoftDeletedRecord(c) && c.status !== 'cancelled');

        const expenseByCont = new Map();
        const incomeByCont = new Map();
        (scopedCashbook || [])
          .filter((c) => c && !isSoftDeletedRecord(c))
          .forEach((c) => {
            const cid = String(c.refContractId || c.contractId || '').trim();
            if (!cid) return;
            const amt = Math.max(0, Number(c.amount) || 0);
            if (c.type === 'out') expenseByCont.set(cid, (expenseByCont.get(cid) || 0) + amt);
            else if (c.type === 'in') incomeByCont.set(cid, (incomeByCont.get(cid) || 0) + amt);
          });

        const rows = contractsPool
          .map((c) => {
            const contractValue = Math.max(0, Number(c.totalAmount) || 0);
            const paidAmount = Math.max(Number(c.paidAmount) || 0, incomeByCont.get(c.id) || 0);
            const projectExpense = expenseByCont.get(c.id) || 0;
            const netProfit = paidAmount - projectExpense;
            const baseRev = paidAmount > 0 ? paidAmount : contractValue;
            return {
              id: c.id,
              title: c.title || c.customerName || c.id,
              customerName: c.customerName || 'Khách hàng',
              contractValue,
              paidAmount,
              projectExpense,
              netProfit,
              marginPct: baseRev > 0 ? fmtPct(((baseRev - projectExpense) / baseRev) * 100) : '0.0%',
            };
          })
          .sort((a, b) => b.netProfit - a.netProfit);

        const totVal = rows.reduce((s, r) => s + r.contractValue, 0);
        const totPaid = rows.reduce((s, r) => s + r.paidAmount, 0);
        const totExp = rows.reduce((s, r) => s + r.projectExpense, 0);
        const totNet = rows.reduce((s, r) => s + r.netProfit, 0);
        const chartRows = rows.slice(0, 10);

        return {
          kpis: [
            { label: 'Số hợp đồng / Dự án', value: `${rows.length} HĐ` },
            { label: 'Tổng giá trị hợp đồng', value: fmtVnd(totVal) },
            { label: 'Chi phí dự án (Sổ quỹ)', value: fmtVnd(totExp) },
            { label: 'Lãi ròng thực tế', value: fmtVnd(totNet), accent: true, profitTone: totNet >= 0 },
          ],
          chartTitle: 'Lời / Lỗ thực tế theo từng Hợp đồng & Dự án (CONT-)',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 140 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => `${r.id} • ${r.customerName}`) : ['Chưa có hợp đồng'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Đã thu', type: 'bar', barMaxWidth: 14, itemStyle: { color: primaryColor }, data: chartRows.length ? chartRows.map((r) => r.paidAmount) : [0] },
              { name: 'Chi phí dự án', type: 'bar', barMaxWidth: 14, itemStyle: { color: secondaryColor }, data: chartRows.length ? chartRows.map((r) => r.projectExpense) : [0] },
              { name: 'Lãi ròng', type: 'bar', barMaxWidth: 14, itemStyle: { color: accentColor }, data: chartRows.length ? chartRows.map((r) => r.netProfit) : [0] },
            ],
          },
          columns: [
            { key: 'id', label: 'Mã HĐ', mono: true },
            { key: 'title', label: 'Tên hợp đồng / Dự án', bold: true },
            { key: 'customerName', label: 'Khách hàng' },
            { key: 'contractValue', label: 'Giá trị HĐ', align: 'right', money: true },
            { key: 'paidAmount', label: 'Đã thu', align: 'right', money: true },
            { key: 'projectExpense', label: 'Chi phí dự án', align: 'right', money: true },
            { key: 'netProfit', label: 'Lãi ròng thực tế', align: 'right', money: true, bold: true },
            { key: 'marginPct', label: 'Biên lãi', align: 'right' },
          ],
          rows,
          totalsRow: {
            id: '',
            title: 'Tổng cộng',
            customerName: '',
            contractValue: totVal,
            paidAmount: totPaid,
            projectExpense: totExp,
            netProfit: totNet,
            marginPct: totPaid > 0 ? fmtPct((totNet / totPaid) * 100) : '0.0%',
          },
        };
      }

      if ((effectiveSub === 'profit_product' || effectiveSub === 'profit_combo') && !isManager) {
        const isComboOnly = effectiveSub === 'profit_combo';
        const pMap = new Map();
        validOrders.forEach((o) => {
          (o.items || []).forEach((it) => {
            const isCombo = Boolean(it.isCombo) || String(it.id || '').startsWith('CMB-') || String(it.name || '').toLowerCase().includes('combo');
            if (isComboOnly && !isCombo) return;
            const key = it.name || it.id || 'Mặt hàng';
            const qty = Number(it.qty) || 0;
            const rev = Math.max(0, (Number(it.price) || 0) * qty - (Number(it.itemDiscount) || 0));
            const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
            const cogs = unitCost * qty;
            const cur = pMap.get(key) || { name: key, qty: 0, rev: 0, cogs: 0, profit: 0 };
            cur.qty += qty;
            cur.rev += rev;
            cur.cogs += cogs;
            cur.profit += rev - cogs;
            pMap.set(key, cur);
          });
        });
        const rows = Array.from(pMap.values())
          .map((r) => ({ ...r, margin: r.rev > 0 ? fmtPct((r.profit / r.rev) * 100) : '0.0%' }))
          .sort((a, b) => b.profit - a.profit);
        const totRev = rows.reduce((s, r) => s + r.rev, 0);
        const totCogs = rows.reduce((s, r) => s + r.cogs, 0);
        const totProfit = rows.reduce((s, r) => s + r.profit, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: 'Số mục phát sinh', value: `${rows.length}` },
            { label: 'Doanh thu', value: fmtVnd(totRev) },
            { label: 'Giá vốn', value: fmtVnd(totCogs) },
            { label: 'Lãi gộp', value: fmtVnd(totProfit), accent: true },
          ],
          chartTitle: isComboOnly ? 'Lợi nhuận theo Combo' : 'Lợi nhuận theo Mặt hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 28, right: 20, bottom: 24, left: 140 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [
              { name: 'Lãi gộp', type: 'bar', barMaxWidth: 16, itemStyle: { color: primaryColor }, data: topChart.length ? topChart.map((r) => r.profit) : [0] },
              { name: 'Giá vốn', type: 'bar', barMaxWidth: 16, itemStyle: { color: secondaryColor }, data: topChart.length ? topChart.map((r) => r.cogs) : [0] },
            ],
          },
          columns: [
            { key: 'name', label: isComboOnly ? 'Tên Combo' : 'Mặt hàng' },
            { key: 'qty', label: 'SL bán', align: 'right' },
            { key: 'rev', label: 'Doanh thu', align: 'right', money: true },
            { key: 'cogs', label: 'Giá vốn', align: 'right', money: true },
            { key: 'profit', label: 'Lãi gộp', align: 'right', money: true, bold: true },
            { key: 'margin', label: 'Biên lãi', align: 'right' },
          ],
          rows,
          totalsRow: { name: 'Tổng cộng', qty: rows.reduce((s, r) => s + r.qty, 0), rev: totRev, cogs: totCogs, profit: totProfit, margin: totRev > 0 ? fmtPct((totProfit / totRev) * 100) : '0.0%' },
        };
      }

      if (effectiveSub === 'debt_customer' || effectiveSub === 'debt_supplier') {
        const isSup = effectiveSub === 'debt_supplier';
        const partnerRows = (partners || [])
          .filter((p) => p && !isSoftDeletedRecord(p))
          .filter((p) => (isSup ? p.kind === 'supplier' : p.kind !== 'supplier'))
          .filter((p) => Number(p.debtBalance ?? p.debt ?? 0) > 0)
          .map((p) => ({
            id: p.id,
            name: p.name || 'Đối tác',
            phone: p.phone || '—',
            date: p.updatedAtStr || '—',
            amount: Number(p.debtBalance ?? p.debt ?? 0),
          }));
        const cbDebts = (scopedCashbook || [])
          .filter((c) => c && !isSoftDeletedRecord(c))
          .filter((c) => c.type === 'debt' && (isSup ? c.debtType === 'supplier' || String(c.id || '').startsWith('SUP-') : c.debtType !== 'supplier' && !String(c.id || '').startsWith('SUP-')))
          .map((d) => ({
            id: d.id,
            name: d.partner || d.title || 'Công nợ',
            phone: d.phone || '—',
            date: d.dateStr || d.date || '—',
            amount: Number(d.amount) || 0,
          }));
        const rows = [...partnerRows, ...cbDebts].sort((a, b) => b.amount - a.amount);
        const totDebt = rows.reduce((s, r) => s + r.amount, 0);
        const topChart = rows.slice(0, 10);
        return {
          kpis: [
            { label: isSup ? 'Số NCC còn nợ' : 'Số khoản khách nợ', value: `${rows.length}` },
            { label: isSup ? 'Tổng phải trả NCC' : 'Tổng phải thu KH', value: fmtVnd(totDebt), accent: true },
          ],
          chartTitle: isSup ? 'Công nợ nhà cung cấp' : 'Công nợ khách hàng',
          chartOption: {
            tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
            grid: { top: 16, right: 24, bottom: 24, left: 150 },
            xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
            yAxis: { type: 'category', inverse: true, data: topChart.length ? topChart.map((r) => r.name) : ['Không có nợ'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            series: [{ name: 'Số tiền nợ', type: 'bar', barMaxWidth: 20, itemStyle: { color: isSup ? secondaryColor : primaryColor, borderRadius: [0, 4, 4, 0] }, data: topChart.length ? topChart.map((r) => r.amount) : [0] }],
          },
          columns: [
            { key: 'id', label: 'Mã tham chiếu', mono: true },
            { key: 'name', label: isSup ? 'Nhà cung cấp' : 'Khách hàng' },
            { key: 'phone', label: 'SĐT' },
            { key: 'date', label: 'Ngày ghi nhận' },
            { key: 'amount', label: 'Dư nợ', align: 'right', money: true, bold: true },
          ],
          rows,
          totalsRow: { id: '', name: 'Tổng cộng', phone: '', date: '', amount: totDebt },
        };
      }

      // Cashbook (Sổ quỹ — Tiền mặt vs Khác)
      let cashIn = 0;
      let cashOut = 0;
      let bankIn = 0;
      let bankOut = 0;
      periodCashbook.forEach((c) => {
        if (!c || c.type === 'debt') return;
        const amt = Math.max(0, Number(c.amount) || 0);
        const isBank = c.accountId === 'bank' || ['vietqr', 'qr', 'card', 'transfer'].includes(String(c.paymentMethod || '').toLowerCase());
        if (c.type === 'in') {
          if (isBank) bankIn += amt;
          else cashIn += amt;
        } else if (c.type === 'out') {
          if (isBank) bankOut += amt;
          else cashOut += amt;
        }
      });
      const openingCash = Number(periodShifts[0]?.openingCash) || 0;
      const summaryRows = [
        { fund: 'Tiền mặt tại két', opening: openingCash, inflow: cashIn, outflow: cashOut, closing: openingCash + cashIn - cashOut },
        { fund: 'Chuyển khoản / Thẻ / Khác', opening: 0, inflow: bankIn, outflow: bankOut, closing: bankIn - bankOut },
      ];
      return {
        kpis: [
          { label: 'Đầu kỳ', value: fmtVnd(openingCash) },
          { label: 'Thu trong kỳ', value: fmtVnd(cashIn + bankIn) },
          { label: 'Chi trong kỳ', value: fmtVnd(cashOut + bankOut) },
          { label: 'Tồn quỹ cuối kỳ', value: fmtVnd(openingCash + cashIn - cashOut + bankIn - bankOut), accent: true },
        ],
        chartTitle: 'Sổ quỹ theo tài khoản (Tiền mặt vs Chuyển khoản / Khác)',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 26, left: 56 },
          xAxis: { type: 'category', data: summaryRows.map((r) => r.fund), axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          series: [
            { name: 'Thu', type: 'bar', barMaxWidth: 34, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.inflow) },
            { name: 'Chi', type: 'bar', barMaxWidth: 34, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.outflow) },
            { name: 'Cuối kỳ', type: 'bar', barMaxWidth: 34, itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] }, data: summaryRows.map((r) => r.closing) },
          ],
        },
        columns: [
          { key: 'fund', label: 'Quỹ / Tài khoản' },
          { key: 'opening', label: 'Đầu kỳ', align: 'right', money: true },
          { key: 'inflow', label: 'Thu trong kỳ', align: 'right', money: true },
          { key: 'outflow', label: 'Chi trong kỳ', align: 'right', money: true },
          { key: 'closing', label: 'Cuối kỳ', align: 'right', money: true, bold: true },
        ],
        rows: summaryRows,
        totalsRow: {
          fund: 'Tổng cộng',
          opening: openingCash,
          inflow: cashIn + bankIn,
          outflow: cashOut + bankOut,
          closing: openingCash + cashIn - cashOut + bankIn - bankOut,
        },
      };
    }

    // ------------------------------------------------------------------
    // 5. BÁO CÁO KHUYẾN MÃI (`report_promotions`)
    // ------------------------------------------------------------------
    if (normalizedTab === 'report_promotions') {
      const configuredPromos = (
        (Array.isArray(promotions) && promotions.length ? promotions : loadPromotions(wsId, null)) || []
      ).filter((p) => p && !isSoftDeletedRecord(p));
      const isDirectDiscount = subReportId === 'discounts';
      const map = new Map();

      if (!isDirectDiscount) {
        configuredPromos.forEach((p) => {
          map.set(p.reason || p.label, {
            name: p.label || p.id,
            kind: p.type === 'percent' ? `Giảm ${p.val}%` : `Giảm ${fmtVnd(p.val)}`,
            ordersCount: 0,
            relatedRevenue: 0,
            discountTotal: 0,
          });
        });
      }

      validOrders.forEach((o) => {
        const disc = Math.max(0, Number(o.discount) || 0);
        if (!disc) return;
        const rev = Number(o.total) || 0;
        const noteStr = String(o.note || '');
        const matchedPromo = configuredPromos.find(
          (p) => (p.reason && noteStr.includes(p.reason)) || (p.label && noteStr.includes(p.label))
        );
        if (isDirectDiscount && matchedPromo) return;
        if (!isDirectDiscount && !matchedPromo) return;

        const key = isDirectDiscount
          ? (o.discountReason || 'Chiết khấu trực tiếp trên đơn / món')
          : (matchedPromo.reason || matchedPromo.label);
        const cur = map.get(key) || {
          name: matchedPromo ? matchedPromo.label : key,
          kind: matchedPromo ? (matchedPromo.type === 'percent' ? `Giảm ${matchedPromo.val}%` : `Giảm ${fmtVnd(matchedPromo.val)}`) : 'Chiết khấu tay',
          ordersCount: 0,
          relatedRevenue: 0,
          discountTotal: 0,
        };
        cur.ordersCount += 1;
        cur.relatedRevenue += rev;
        cur.discountTotal += disc;
        map.set(key, cur);
      });

      const rows = Array.from(map.values())
        .map((r) => ({
          ...r,
          ratePct: r.relatedRevenue + r.discountTotal > 0 ? fmtPct((r.discountTotal / (r.relatedRevenue + r.discountTotal)) * 100) : '0.0%',
        }))
        .sort((a, b) => b.discountTotal - a.discountTotal);

      const totOrders = rows.reduce((s, r) => s + r.ordersCount, 0);
      const totRev = rows.reduce((s, r) => s + r.relatedRevenue, 0);
      const totDisc = rows.reduce((s, r) => s + r.discountTotal, 0);

      return {
        kpis: [
          { label: isDirectDiscount ? 'Nhóm chiết khấu' : 'Chương trình KM', value: `${rows.length}` },
          { label: 'Số đơn áp dụng', value: `${totOrders} đơn` },
          { label: 'Doanh thu liên quan', value: fmtVnd(totRev) },
          { label: 'Tổng tiền giảm giá', value: fmtVnd(totDisc), accent: true },
        ],
        chartTitle: isDirectDiscount ? 'Chiết khấu trực tiếp' : 'Hiệu quả Chương trình khuyến mãi',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 24, left: 150 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa phát sinh'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [
            { name: 'Doanh thu liên quan', type: 'bar', barMaxWidth: 16, itemStyle: { color: primaryColor }, data: rows.length ? rows.map((r) => r.relatedRevenue) : [0] },
            { name: 'Tổng giảm giá', type: 'bar', barMaxWidth: 16, itemStyle: { color: secondaryColor }, data: rows.length ? rows.map((r) => r.discountTotal) : [0] },
          ],
        },
        columns: [
          { key: 'name', label: isDirectDiscount ? 'Loại chiết khấu' : 'Tên chương trình KM' },
          { key: 'kind', label: 'Mức áp dụng' },
          { key: 'ordersCount', label: 'Số đơn', align: 'right' },
          { key: 'relatedRevenue', label: 'Doanh thu liên quan', align: 'right', money: true },
          { key: 'discountTotal', label: 'Tổng giảm giá', align: 'right', money: true, bold: true },
          { key: 'ratePct', label: 'Tỷ lệ giảm', align: 'right' },
        ],
        rows,
        totalsRow: {
          name: 'Tổng cộng',
          kind: '',
          ordersCount: totOrders,
          relatedRevenue: totRev,
          discountTotal: totDisc,
          ratePct: totRev + totDisc > 0 ? fmtPct((totDisc / (totRev + totDisc)) * 100) : '0.0%',
        },
      };
    }

    // ------------------------------------------------------------------
    // 6. BÁO CÁO NHÂN VIÊN (`report_staff`)
    // ------------------------------------------------------------------
    if (subReportId === 'service_efficiency') {
      const repairPool = (
        Array.isArray(repairOrders)
          ? repairOrders
          : Array.isArray(moduleCollections?.repair_orders)
          ? moduleCollections.repair_orders
          : []
      ).filter((r) => r && !isSoftDeletedRecord(r) && r.status !== 'cancelled');

      const filteredRepairs = filterByPeriod(repairPool, activePeriodKey, anchorDate);
      const effMap = new Map();
      const addJob = (stationName, techName, rev, isDone) => {
        const key = `${stationName} • ${techName}`;
        const cur = effMap.get(key) || {
          station: stationName,
          technician: techName,
          jobsCount: 0,
          completedCount: 0,
          revenue: 0,
        };
        cur.jobsCount += 1;
        if (isDone) cur.completedCount += 1;
        cur.revenue += Math.max(0, Number(rev) || 0);
        effMap.set(key, cur);
      };

      filteredRepairs.forEach((ro) => {
        const stationName = ro.bayName || ro.liftName || ro.station || 'Khoang / Bàn thợ';
        const techName =
          ro.mechanicName ||
          ro.technicianName ||
          ro.laborItems?.[0]?.mechanicName ||
          'KTV phụ trách';
        const isDone = ['completed', 'delivered', 'paid'].includes(String(ro.status || ''));
        addJob(stationName, techName, ro.totalAmount, isDone);
      });

      periodBookings.forEach((bk) => {
        const stationName = bk.bayName || bk.liftName || bk.station || bk.courtName || bk.roomName || 'Quầy / Lịch hẹn';
        const techName = bk.staffName || bk.assignedStaff || 'KTV phụ trách';
        const isDone = ['arrived', 'completed'].includes(String(bk.status || ''));
        const rev = Number(bk.estimatedAmount || bk.depositAmount || 0);
        addJob(stationName, techName, rev, isDone);
      });

      const baseRows = Array.from(effMap.values()).sort((a, b) => b.revenue - a.revenue);
      const totJobs = baseRows.reduce((s, r) => s + r.jobsCount, 0);
      const totDone = baseRows.reduce((s, r) => s + r.completedCount, 0);
      const totRev = baseRows.reduce((s, r) => s + r.revenue, 0);
      const rows = baseRows.map((r) => ({
        ...r,
        avgTicket: r.jobsCount > 0 ? Math.round(r.revenue / r.jobsCount) : 0,
        sharePct: totRev > 0 ? fmtPct((r.revenue / totRev) * 100) : '0.0%',
      }));
      const chartRows = rows.slice(0, 10);

      return {
        kpis: [
          { label: 'Khoang / Trạm & Thợ', value: `${rows.length} nhóm` },
          { label: 'Tổng lượt dịch vụ', value: `${totJobs} lượt` },
          { label: 'Hoàn tất bàn giao', value: `${totDone} lượt` },
          { label: 'Tổng doanh thu dịch vụ', value: fmtVnd(totRev), accent: true },
        ],
        chartTitle: 'Hiệu suất doanh thu & lượt xe / khách theo Khoang & Kỹ thuật viên',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          grid: { top: 16, right: 24, bottom: 24, left: 160 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          yAxis: { type: 'category', inverse: true, data: chartRows.length ? chartRows.map((r) => `${r.station} • ${r.technician}`) : ['Chưa có dữ liệu'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [{ name: 'Doanh thu dịch vụ', type: 'bar', barMaxWidth: 20, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: chartRows.length ? chartRows.map((r) => r.revenue) : [0] }],
        },
        columns: [
          { key: 'station', label: 'Khoang / Cầu nâng / Trạm', bold: true },
          { key: 'technician', label: 'Kỹ thuật viên / Thợ' },
          { key: 'jobsCount', label: 'Số lượt', align: 'right' },
          { key: 'completedCount', label: 'Hoàn tất', align: 'right' },
          { key: 'avgTicket', label: 'TB / lượt', align: 'right', money: true },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true, bold: true },
          { key: 'sharePct', label: 'Tỷ trọng %', align: 'right' },
        ],
        rows,
        totalsRow: {
          station: 'Tổng cộng',
          technician: '',
          jobsCount: totJobs,
          completedCount: totDone,
          avgTicket: totJobs > 0 ? Math.round(totRev / totJobs) : 0,
          revenue: totRev,
          sharePct: totRev > 0 ? '100.0%' : '0.0%',
        },
      };
    }

    if (subReportId === 'attendance') {
      const attMap = new Map();
      (staffList || []).forEach((e) => {
        attMap.set(e.name, { name: e.name, role: e.role || 'Nhân viên', shiftsCount: 0, hours: 0, otHours: 0 });
      });
      periodAttendance.forEach((a) => {
        const key = a.staffName || 'Nhân viên';
        const cur = attMap.get(key) || { name: key, role: 'Nhân viên', shiftsCount: 0, hours: 0, otHours: 0 };
        cur.shiftsCount += 1;
        cur.hours += Number(a.hours) || 0;
        cur.otHours += Number(a.otHours) || 0;
        attMap.set(key, cur);
      });
      const rows = Array.from(attMap.values()).map((r) => ({
        ...r,
        hours: Math.round(r.hours * 10) / 10,
        otHours: Math.round(r.otHours * 10) / 10,
      }));
      const totHours = rows.reduce((s, r) => s + r.hours, 0);
      const totOt = rows.reduce((s, r) => s + r.otHours, 0);
      return {
        kpis: [
          { label: 'Số nhân sự', value: `${rows.length} người` },
          { label: 'Tổng công ca', value: `${rows.reduce((s, r) => s + r.shiftsCount, 0)} ca` },
          { label: 'Tổng giờ làm', value: `${Math.round(totHours * 10) / 10} giờ`, accent: true },
          { label: 'Tổng giờ tăng ca (OT)', value: `${Math.round(totOt * 10) / 10} giờ` },
        ],
        chartTitle: 'Chấm công & Giờ làm theo nhân viên',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
          legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
          grid: { top: 28, right: 16, bottom: 24, left: 130 },
          xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11 } },
          yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
          series: [
            { name: 'Giờ chuẩn', type: 'bar', barMaxWidth: 18, itemStyle: { color: primaryColor }, data: rows.map((r) => r.hours) },
            { name: 'Tăng ca (OT)', type: 'bar', barMaxWidth: 18, itemStyle: { color: secondaryColor }, data: rows.map((r) => r.otHours) },
          ],
        },
        columns: [
          { key: 'name', label: 'Nhân viên' },
          { key: 'role', label: 'Chức vụ' },
          { key: 'shiftsCount', label: 'Số ca chấm công', align: 'right' },
          { key: 'hours', label: 'Tổng giờ làm', align: 'right', bold: true },
          { key: 'otHours', label: 'Giờ OT', align: 'right' },
        ],
        rows,
        totalsRow: { name: 'Tổng cộng', role: '', shiftsCount: rows.reduce((s, r) => s + r.shiftsCount, 0), hours: Math.round(totHours * 10) / 10, otHours: Math.round(totOt * 10) / 10 },
      };
    }

    if (subReportId === 'shifts') {
      const rows = periodShifts.map((sh) => ({
        id: sh.id,
        staffName: sh.staffName || 'Thu ngân',
        time: sh.closedAtStr || sh.openedAtStr || sh.date || '—',
        status: sh.status === 'closed' ? 'Đã chốt' : 'Đang mở',
        openingCash: Number(sh.openingCash) || 0,
        cashSales: Number(sh.cashSales) || 0,
        qrSales: Number(sh.qrSales) || 0,
        closingCash: Number(sh.closingCash) || 0,
        diff: Number(sh.diff) || 0,
      }));
      const totDiff = rows.reduce((s, r) => s + r.diff, 0);
      return {
        kpis: [
          { label: 'Tổng số ca', value: `${rows.length} ca` },
          { label: 'Doanh thu tiền mặt ca', value: fmtVnd(rows.reduce((s, r) => s + r.cashSales, 0)) },
          { label: 'Doanh thu QR ca', value: fmtVnd(rows.reduce((s, r) => s + r.qrSales, 0)) },
          { label: 'Tổng chênh lệch két', value: fmtVnd(totDiff), accent: true },
        ],
        chartTitle: 'Tổng hợp Chốt ca & Lệch két',
        chartOption: {
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
          grid: { top: 20, right: 16, bottom: 26, left: 56 },
          xAxis: { type: 'category', data: rows.slice(0, 12).map((r) => r.id), axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 11 } },
          yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
          series: [
            { name: 'Tiền mặt ca', type: 'bar', barMaxWidth: 24, itemStyle: { color: primaryColor, borderRadius: [4, 4, 0, 0] }, data: rows.slice(0, 12).map((r) => r.cashSales) },
            { name: 'QR ca', type: 'bar', barMaxWidth: 24, itemStyle: { color: secondaryColor, borderRadius: [4, 4, 0, 0] }, data: rows.slice(0, 12).map((r) => r.qrSales) },
          ],
        },
        columns: [
          { key: 'id', label: 'Mã ca', mono: true },
          { key: 'staffName', label: 'Nhân viên' },
          { key: 'time', label: 'Thời gian' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'openingCash', label: 'Đầu két', align: 'right', money: true },
          { key: 'cashSales', label: 'Thu tiền mặt', align: 'right', money: true },
          { key: 'qrSales', label: 'Thu QR', align: 'right', money: true },
          { key: 'closingCash', label: 'Thực đếm', align: 'right', money: true },
          { key: 'diff', label: 'Lệch két', align: 'right', money: true, bold: true },
        ],
        rows,
        totalsRow: {
          id: '',
          staffName: 'Tổng cộng',
          time: '',
          status: '',
          openingCash: rows.reduce((s, r) => s + r.openingCash, 0),
          cashSales: rows.reduce((s, r) => s + r.cashSales, 0),
          qrSales: rows.reduce((s, r) => s + r.qrSales, 0),
          closingCash: rows.reduce((s, r) => s + r.closingCash, 0),
          diff: totDiff,
        },
      };
    }

    // staff_revenue | commission
    const isComm = subReportId === 'commission';
    const empByName = new Map((staffList || []).map((e) => [e.name, e]));
    const stMap = new Map();
    (staffList || []).forEach((e) => {
      stMap.set(e.name, {
        name: e.name,
        role: e.role || 'Nhân viên',
        ordersCount: 0,
        revenue: 0,
        commRate: Number(e.commissionRate) || 0,
        commission: 0,
      });
    });
    validOrders.forEach((o) => {
      const sName = o.staffName || o.cashierName || 'Chủ cửa hàng';
      const emp = empByName.get(sName);
      const rate = Number(emp?.commissionRate) || 0;
      const rev = Number(o.total) || 0;
      const cur = stMap.get(sName) || { name: sName, role: emp?.role || 'Thu ngân', ordersCount: 0, revenue: 0, commRate: rate, commission: 0 };
      cur.ordersCount += 1;
      cur.revenue += rev;
      cur.commission = Math.round(cur.revenue * (cur.commRate / 100));
      stMap.set(sName, cur);
    });
    const rows = Array.from(stMap.values()).sort((a, b) => (isComm ? b.commission - a.commission : b.revenue - a.revenue));
    const totRev = rows.reduce((s, r) => s + r.revenue, 0);
    const totComm = rows.reduce((s, r) => s + r.commission, 0);
    return {
      kpis: [
        { label: 'Số nhân viên', value: `${rows.length}` },
        { label: 'Tổng số đơn', value: `${rows.reduce((s, r) => s + r.ordersCount, 0)} đơn` },
        { label: 'Tổng doanh thu NV', value: fmtVnd(totRev), accent: !isComm },
        { label: 'Tổng hoa hồng', value: fmtVnd(totComm), accent: isComm },
      ],
      chartTitle: isComm ? 'Hoa hồng dịch vụ / bán hàng theo NV' : 'Doanh thu theo nhân viên',
      chartOption: {
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 }, valueFormatter: (v) => fmtVnd(v) },
        grid: { top: 16, right: 24, bottom: 24, left: 130 },
        xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }, axisLabel: { color: '#94a3b8', fontSize: 11, formatter: fmtShort } },
        yAxis: { type: 'category', inverse: true, data: rows.length ? rows.map((r) => r.name) : ['Chưa có'], axisLine: { lineStyle: { color: '#e2e8f0' } }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
        series: [{ name: isComm ? 'Hoa hồng' : 'Doanh thu', type: 'bar', barMaxWidth: 22, itemStyle: { color: primaryColor, borderRadius: [0, 4, 4, 0] }, data: rows.map((r) => (isComm ? r.commission : r.revenue)) }],
      },
      columns: [
        { key: 'name', label: 'Nhân viên' },
        { key: 'role', label: 'Chức vụ' },
        { key: 'ordersCount', label: 'Số đơn', align: 'right' },
        { key: 'revenue', label: 'Doanh thu', align: 'right', money: true, bold: !isComm },
        { key: 'commRate', label: 'Tỷ lệ HH (%)', align: 'right' },
        { key: 'commission', label: 'Tiền hoa hồng', align: 'right', money: true, bold: isComm },
      ],
      rows: rows.map((r) => ({ ...r, commRate: `${r.commRate}%` })),
      totalsRow: { name: 'Tổng cộng', role: '', ordersCount: rows.reduce((s, r) => s + r.ordersCount, 0), revenue: totRev, commRate: '', commission: totComm },
    };
  }, [
    normalizedTab,
    subReportId,
    isManager,
    scopedOrders,
    products,
    scopedCashbook,
    scopedShifts,
    scopedStockIns,
    staffList,
    attendance,
    bookings,
    promotions,
    partners,
    moduleCollections,
    repairOrders,
    contracts,
    rentalHandovers,
    activePeriodKey,
    prevPeriodKey,
    anchorDate,
    periodSelection,
    timeSlot,
    primaryColor,
    secondaryColor,
    accentColor,
    preset,
    wsId,
    subReportOptions,
  ]);

  const visibleRows = useMemo(() => {
    if (!reportView.isPnl) return reportView.rows;
    return reportView.rows.filter((r) => !r.parent || expandedPnl.has(r.parent));
  }, [reportView, expandedPnl]);

  const branchOptions = useMemo(() => {
    const seen = new Map();
    const list = Array.isArray(workspace?.branches) ? workspace.branches : Array.isArray(catalogs?.branches) ? catalogs.branches : [];
    list.forEach((b) => {
      if (b?.id) seen.set(b.id, b.name || b.id);
    });
    (scopedOrders || []).forEach((o) => {
      const bid = String(o?.branchId || o?.branchCode || '').trim();
      if (bid && !seen.has(bid)) seen.set(bid, o.branchName || bid);
    });
    return [{ value: 'all', label: 'Tất cả chi nhánh' }, ...Array.from(seen.entries()).map(([value, label]) => ({ value, label }))];
  }, [workspace?.branches, catalogs?.branches, scopedOrders]);

  const channelOptions = useMemo(() => {
    const set = new Set(['Tại quán / Quầy', 'Mang về', 'Khách sỉ / Đại lý']);
    (scopedOrders || []).forEach((o) => {
      if (o && !isSoftDeletedRecord(o)) set.add(normalizeChannelLabel(o));
    });
    return [{ value: 'all', label: 'Tất cả kênh bán' }, ...Array.from(set).map((ch) => ({ value: ch, label: ch }))];
  }, [scopedOrders]);

  const categoryOptions = useMemo(() => {
    const set = new Set();
    (products || []).forEach((p) => {
      if (p && !isSoftDeletedRecord(p)) set.add(String(p.category || 'Chưa phân nhóm').trim() || 'Chưa phân nhóm');
    });
    return [{ value: 'all', label: 'Tất cả nhóm hàng' }, ...Array.from(set).map((cat) => ({ value: cat, label: cat }))];
  }, [products]);

  const viewSelectorOptions = useMemo(() => {
    const base = [{ value: 'bi_storytelling', label: 'Bảng điều khiển chuyên sâu' }];
    return [...base, ...subReportOptions];
  }, [subReportOptions]);

  const biPalette = useMemo(() => resolveBiPalette(shopBrand), [shopBrand]);

  const auditLogs = useMemo(() => loadAuditLogs(wsId), [wsId, manualRefreshAt]);

  const biData = useMemo(
    () =>
      buildAllBiData({
        orders: scopedOrders,
        cashbook: scopedCashbook,
        shifts: scopedShifts,
        stockIns: scopedStockIns,
        products,
        partners,
        staffList,
        attendance,
        promotions,
        bookings,
        auditLogs,
        preset,
        periodSelection,
        customStart,
        customEnd,
        branchId: branchFilter,
        channel: channelFilter,
        category: categoryFilter,
        crossFilter,
        goalNetProfit,
      }),
    [
      scopedOrders,
      scopedCashbook,
      scopedShifts,
      scopedStockIns,
      products,
      partners,
      staffList,
      attendance,
      promotions,
      bookings,
      auditLogs,
      preset,
      periodSelection,
      customStart,
      customEnd,
      branchFilter,
      channelFilter,
      categoryFilter,
      crossFilter,
      goalNetProfit,
    ]
  );

  const biPagePayload = useMemo(
    () => buildBiPagePayload(resolvedBiTab, biData, biPalette),
    [resolvedBiTab, biData, biPalette]
  );

  const page7Tables = useMemo(() => {
    const monthlyRows = (biData.monthlySeries || []).map((m) => ({
      label: m.label,
      ordersCount: m.ordersCount,
      revenue: m.revenue,
      cogs: m.cogs,
      netProfit: m.netProfit,
      aov: m.aov,
      spark: (biData.monthlySeries || []).map((x) => x.revenue),
    }));
    const monthlyTotals = {
      label: 'Tổng 12 tháng',
      ordersCount: monthlyRows.reduce((s, r) => s + r.ordersCount, 0),
      revenue: monthlyRows.reduce((s, r) => s + r.revenue, 0),
      cogs: monthlyRows.reduce((s, r) => s + r.cogs, 0),
      netProfit: monthlyRows.reduce((s, r) => s + r.netProfit, 0),
      aov:
        monthlyRows.reduce((s, r) => s + r.ordersCount, 0) > 0
          ? Math.round(
              monthlyRows.reduce((s, r) => s + r.revenue, 0) /
                monthlyRows.reduce((s, r) => s + r.ordersCount, 0)
            )
          : 0,
    };

    const revTrendSpark = (biData.monthlySeries || []).map((m) => m.revenue);
    const catRows = (biData.categoriesBreakdown || []).map((c) => ({
      category: c.category,
      qty: c.qty,
      revenue: c.revenue,
      grossProfit: c.grossProfit,
      marginPct: c.revenue > 0 ? (c.grossProfit / c.revenue) * 100 : 0,
      invValue: c.invValue,
      spark: revTrendSpark,
    }));
    const catTotRev = catRows.reduce((s, r) => s + r.revenue, 0);
    const catTotGp = catRows.reduce((s, r) => s + r.grossProfit, 0);
    const catTotals = {
      category: 'Tổng nhóm hàng',
      qty: catRows.reduce((s, r) => s + r.qty, 0),
      revenue: catTotRev,
      grossProfit: catTotGp,
      marginPct: catTotRev > 0 ? (catTotGp / catTotRev) * 100 : 0,
      invValue: catRows.reduce((s, r) => s + r.invValue, 0),
    };

    const staffRows = (biData.staffMatrix || []).map((st) => ({
      ...st,
      spark: revTrendSpark,
    }));
    const staffTotals = {
      name: 'Tổng nhân sự',
      role: '',
      ordersCount: staffRows.reduce((s, r) => s + r.ordersCount, 0),
      revenue: staffRows.reduce((s, r) => s + r.revenue, 0),
      shiftsCount: staffRows.reduce((s, r) => s + r.shiftsCount, 0),
      shiftDiff: staffRows.reduce((s, r) => s + r.shiftDiff, 0),
    };

    const descRows = (biData.descriptiveStats || []).map((d) => ({
      metric: d.metric,
      avg: d.isCount ? d.avg : fmtBiVnd(d.avg),
      median: d.isCount ? d.median : fmtBiVnd(d.median),
      std: d.isCount ? d.std : fmtBiVnd(d.std),
      min: d.isCount ? d.min : fmtBiVnd(d.min),
      max: d.isCount ? d.max : fmtBiVnd(d.max),
      spark: d.spark || [],
    }));

    return [
      {
        id: 'table_monthly',
        title: '1. Tổng hợp 12 tháng theo chỉ số chính',
        subtitle: 'Có thanh tỷ trọng doanh thu, tô đậm lãi ròng và đường xu hướng 12 kỳ',
        columns: [
          { key: 'label', label: 'Tháng', bold: true },
          { key: 'ordersCount', label: 'Số đơn', align: 'right' },
          { key: 'revenue', label: 'Doanh thu thuần', align: 'right', money: true, dataBar: true, bold: true },
          { key: 'cogs', label: 'Giá vốn', align: 'right', money: true },
          { key: 'netProfit', label: 'Lãi ròng', align: 'right', money: true, heatmap: true, bold: true },
          { key: 'aov', label: 'Giá trị đơn TB', align: 'right', money: true },
          { key: 'spark', label: 'Xu hướng 12 kỳ', align: 'right', sparkline: true },
        ],
        rows: monthlyRows,
        totalsRow: monthlyTotals,
      },
      {
        id: 'table_categories',
        title: '2. Ma trận hiệu quả theo Nhóm hàng',
        subtitle: 'Phân rã doanh thu, lãi gộp và tồn kho từng nhóm hàng',
        columns: [
          { key: 'category', label: 'Nhóm hàng', bold: true },
          { key: 'qty', label: 'SL bán', align: 'right' },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true, dataBar: true, bold: true },
          { key: 'grossProfit', label: 'Lãi gộp', align: 'right', money: true, heatmap: true, bold: true },
          { key: 'marginPct', label: 'Biên lãi %', align: 'right', pct: true },
          { key: 'invValue', label: 'Giá trị tồn', align: 'right', money: true },
          { key: 'spark', label: 'Xu hướng 12 kỳ', align: 'right', sparkline: true },
        ],
        rows: catRows,
        totalsRow: catTotals,
      },
      {
        id: 'table_staff',
        title: '3. Hiệu suất theo Nhân viên & Bàn giao ca',
        subtitle: 'Tổng hợp số đơn, doanh thu bán hàng và chênh lệch két theo từng nhân sự',
        columns: [
          { key: 'name', label: 'Nhân viên', bold: true },
          { key: 'role', label: 'Vai trò' },
          { key: 'ordersCount', label: 'Số đơn', align: 'right' },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true, dataBar: true, bold: true },
          { key: 'shiftsCount', label: 'Số ca', align: 'right' },
          { key: 'shiftDiff', label: 'Lệch két', align: 'right', money: true, heatmap: true },
          { key: 'spark', label: 'Xu hướng 12 kỳ', align: 'right', sparkline: true },
        ],
        rows: staffRows,
        totalsRow: staffTotals,
      },
      {
        id: 'table_descriptive',
        title: '4. Thống kê mô tả độ ổn định kinh doanh',
        subtitle: 'Trung bình, Trung vị, Độ lệch chuẩn, Thấp nhất và Cao nhất của các chỉ số cốt lõi',
        columns: [
          { key: 'metric', label: 'Chỉ số phân tích', bold: true },
          { key: 'avg', label: 'Trung bình', align: 'right', bold: true },
          { key: 'median', label: 'Trung vị', align: 'right' },
          { key: 'std', label: 'Độ lệch chuẩn', align: 'right' },
          { key: 'min', label: 'Thấp nhất', align: 'right' },
          { key: 'max', label: 'Cao nhất', align: 'right' },
          { key: 'spark', label: 'Xu hướng 12 kỳ', align: 'right', sparkline: true },
        ],
        rows: descRows,
        totalsRow: null,
      },
    ];
  }, [biData]);

  const handleBiChartClick = (chartMeta, params) => {
    const type = chartMeta?.crossFilterType;
    if (!type) return;
    const rawVal = String(params?.name || params?.data?.name || '').trim();
    if (!rawVal) return;
    setCrossFilter((prev) =>
      prev && prev.type === type && prev.value === rawVal
        ? null
        : { type, value: rawVal, label: rawVal }
    );
  };

  const runExportBiTable = (tableSpec) => {
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      onToast?.(
        `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`,
        'error'
      );
      return;
    }
    const exportRows = (tableSpec?.rows || []).map((r) => {
      const obj = {};
      (tableSpec.columns || [])
        .filter((c) => !c.sparkline)
        .forEach((c) => {
          obj[c.label] = r[c.key];
        });
      return obj;
    });
    if (tableSpec?.totalsRow) {
      const tot = {};
      (tableSpec.columns || [])
        .filter((c) => !c.sparkline)
        .forEach((c) => {
          tot[c.label] = tableSpec.totalsRow[c.key];
        });
      exportRows.push(tot);
    }
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCaoBI');
    XLSX.writeFile(wb, `FileDiLam_BI_${tableSpec?.id || resolvedBiTab}_${activePeriodKey.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`);
    Promise.resolve(onIncrementProAction?.()).catch(() => {});
    onToast?.('Đã xuất báo cáo Excel thành công.', 'success');
  };

  const isLockedReportTab =
    normalizedTab === 'report_finance' || normalizedTab === 'report_staff';

  const hasFinanceReportPerm =
    roleMode === 'owner' ||
    (roleMode === 'manager' &&
      hasPermission(roleMode, 'view_finance_reports', rolePermissions));

  const hasStaffReportPerm =
    roleMode === 'owner' ||
    (roleMode === 'manager' &&
      hasPermission(roleMode, 'view_reports', rolePermissions) &&
      hasPermission(roleMode, 'manage_hr', rolePermissions) &&
      (rolePermissions?.manager?.view_staff_reports === undefined ||
        hasPermission(roleMode, 'view_staff_reports', rolePermissions)));

  const hasActiveReportPermission =
    normalizedTab === 'report_finance'
      ? hasFinanceReportPerm
      : normalizedTab === 'report_staff'
      ? hasStaffReportPerm
      : true;

  const isCurrentReportLocked =
    isLockedReportTab && (!isBiUnlocked || !hasActiveReportPermission);
  const lockReason = !isBiUnlocked ? 'plan' : 'permission';

  const runExportExcel = () => {
    if (isCurrentReportLocked) return;
    if (viewMode === 'bi') {
      const targetTable =
        (Array.isArray(biPagePayload?.tables) && biPagePayload.tables[0]) || page7Tables[0];
      if (targetTable) runExportBiTable(targetTable);
      return;
    }
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      onToast?.(
        `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`,
        'error'
      );
      return;
    }
    const exportRows = visibleRows.map((r) => {
      const obj = {};
      reportView.columns
        .filter((col) => !col.actionType)
        .forEach((col) => {
          obj[col.label] = r[col.key];
        });
      return obj;
    });
    if (reportView.totalsRow) {
      const totObj = {};
      reportView.columns
        .filter((col) => !col.actionType)
        .forEach((col) => {
          totObj[col.label] = reportView.totalsRow[col.key];
        });
      exportRows.push(totObj);
    }
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
    XLSX.writeFile(wb, `FileDiLam_${normalizedTab}_${subReportId}_${activePeriodKey.replace(/[^a-zA-Z0-9_-]/g, '_')}.xlsx`);
    Promise.resolve(onIncrementProAction?.()).catch(() => {});
    onToast?.('Đã xuất báo cáo Excel thành công.', 'success');
  };

  const handleExportExcel = () => {
    if (isCurrentReportLocked) return;
    if (viewMode === 'legacy' && visibleRows.length === 0) return;
    const usedExports = Number(usage?.proActionsCount || 0);
    if (!canUseProAction(usedExports, limits)) {
      onToast?.(
        `Đã hết ${limits?.monthlyProActions || 30} lượt xuất Excel / tháng của gói hiện tại. Vui lòng nâng cấp để xuất tiếp.`,
        'error'
      );
      return;
    }
    if (resolvedSecurityConfig?.requirePwdOnExcelExport && user) {
      setPwdExportOpen(true);
      return;
    }
    runExportExcel();
  };

  if (isStaff || (!hasPermission(roleMode, 'view_reports', rolePermissions) && roleMode !== 'owner')) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col items-center justify-center bg-white p-8 text-center space-y-3">
        <div className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-500">
          <Lock className="w-5 h-5" />
        </div>
        <div className="text-sm font-semibold text-slate-900">Không có quyền truy cập Báo cáo</div>
        <p className="text-xs font-light text-slate-900 max-w-sm">
          Tài khoản hiện tại không được phân quyền xem nhóm Báo cáo phân tích. Liên hệ Chủ cửa hàng để điều chỉnh quyền.
        </p>
      </div>
    );
  }

  const activeReportTitle = TAB_TITLES[normalizedTab] || 'Báo cáo Doanh thu';

  const reportTourSteps = [
    {
      selector: '[data-tour="report-filters"]',
      placement: 'bottom',
      title: '1. Lọc đa chiều & Chế độ xem chi tiết',
      desc: 'Lọc theo Thời gian, Chi nhánh, Kênh bán, Nhóm hàng và chuyển Chế độ xem chi tiết hoặc bấm trực tiếp vào cột trên biểu đồ để lọc chéo.',
    },
    {
      selector: '[data-tour="report-chart"]',
      placement: 'top',
      title: '2. Biểu đồ & Bảng số liệu chuyên sâu',
      desc: 'Theo dõi xu hướng 6 tháng, dự báo, phân tích hiệu quả và bảng đối soát chi tiết theo từng nhóm báo cáo trên thanh điều hướng bên trái.',
    },
    {
      selector: '[data-tour="report-export"]',
      placement: 'bottom',
      title: '3. Xuất Excel & Đối soát',
      desc: 'Xuất số liệu ra file Excel hoặc xem chi tiết từng bảng đối soát theo đúng kỳ báo cáo đang chọn.',
    },
  ];

  const activeViewDropdownVal = viewMode === 'bi' ? 'bi_storytelling' : subReportId;

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* TIER 1: Sticky Top Filter Bar */}
      <header
        data-tour="report-filters"
        className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex flex-row items-center justify-between gap-2"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <FilterDropdown
            stacked
            label="Thời gian"
            value={periodSelection}
            onChange={handlePeriodChange}
            options={BI_TIME_OPTIONS}
            widthClass="w-auto min-w-[104px] max-w-[150px]"
          />
          {periodSelection === 'custom' && (
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <div className="relative h-9 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center text-xs tabular-nums">
                <span className="text-slate-900">{customStart.split('-').reverse().join('/')}</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
              <span className="text-xs font-light text-slate-900">-</span>
              <div className="relative h-9 px-2.5 rounded-lg border border-slate-200 bg-white flex items-center text-xs tabular-nums">
                <span className="text-slate-900">{customEnd.split('-').reverse().join('/')}</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
            </div>
          )}
          <FilterDropdown
            stacked
            label="Chi nhánh"
            value={branchFilter}
            onChange={setBranchFilter}
            options={branchOptions}
            widthClass="w-auto min-w-[104px] max-w-[155px]"
          />
          <FilterDropdown
            stacked
            label="Kênh bán"
            value={channelFilter}
            onChange={setChannelFilter}
            options={channelOptions}
            widthClass="w-auto min-w-[104px] max-w-[155px]"
          />
          <FilterDropdown
            stacked
            label="Nhóm hàng"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={categoryOptions}
            widthClass="w-auto min-w-[104px] max-w-[160px]"
          />
          <FilterDropdown
            stacked
            label="Chế độ xem"
            value={activeViewDropdownVal}
            onChange={(val) => {
              if (val === 'bi_storytelling') {
                setViewMode('bi');
              } else {
                setViewMode('legacy');
                setSubReportId(val);
              }
            }}
            options={viewSelectorOptions}
            widthClass="w-auto min-w-[140px] max-w-[220px]"
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {crossFilter ? (
            <button
              type="button"
              onClick={() => setCrossFilter(null)}
              className="h-9 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span className="max-w-[110px] truncate">{crossFilter.label || crossFilter.value}</span>
              <X className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (typeof onOpenTour === 'function') onOpenTour(normalizedTab);
              else setTourOpen(true);
            }}
            title="Hướng dẫn nhanh màn hình này"
            aria-label="Hướng dẫn nhanh"
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-tour="report-export"
            title="Xuất Excel"
            aria-label="Xuất Excel"
            onClick={handleExportExcel}
            disabled={isCurrentReportLocked || (viewMode === 'legacy' && visibleRows.length === 0)}
            className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Xuất</span>
          </button>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50/40">
        <BiLockedOverlay
          locked={isCurrentReportLocked}
          lockReason={lockReason}
          tabTitle={activeReportTitle}
          onUpgrade={(planId) => onOpenPricing?.(planId || 'plus')}
        >
          {viewMode === 'bi' ? (
            <div className="flex flex-col">
              {/* Sub-header context strip (merged with history window note into 1 compact row) */}
              <div className="px-4 sm:px-5 py-2 border-b border-slate-100 bg-white flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="text-[13px] font-semibold font-heading text-slate-900 truncate">
                    {activeReportTitle}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>Live (Cập nhật {liveTimeHm})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualRefreshAt(Date.now())}
                    title="Làm mới mốc đồng bộ"
                    aria-label="Làm mới mốc đồng bộ"
                    className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px] flex-wrap">
                  {shouldEnforceHistoryWindow ? (
                    <>
                      <span
                        title="Dữ liệu cũ hơn vẫn được lưu trữ an toàn trên hệ thống."
                        className="text-slate-600 tabular-nums"
                      >
                        Hiển thị {historyDaysLimit} ngày gần nhất
                      </span>
                      {roleMode === 'owner' && typeof onOpenPricing === 'function' && (
                        <button
                          type="button"
                          onClick={() => onOpenPricing('plus')}
                          className="font-semibold text-[var(--fdl-primary-text)] hover:underline whitespace-nowrap"
                        >
                          Nâng cấp xem toàn bộ
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="font-light text-slate-900">Bảng điều khiển chuyên sâu</span>
                  )}
                </div>
              </div>

              {/* 4 KPI Cards */}
              <BiKpiStrip items={biPagePayload.kpis} />

              {/* 6 Storytelling Charts */}
              <div
                data-tour="report-chart"
                className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-px bg-slate-200 border-b border-slate-200"
              >
                {biPagePayload.charts.map((ch) => (
                  <BiChartCard
                    key={`${resolvedBiTab}_${ch.id}`}
                    title={ch.title}
                    subtitle={ch.subtitle}
                    option={ch.option}
                    wideScroll={Boolean(ch.wideScroll)}
                    crossFilterType={ch.crossFilterType || null}
                    crossFilter={crossFilter}
                    onChartClick={(params) => handleBiChartClick(ch, params)}
                    onClearCrossFilter={() => setCrossFilter(null)}
                  />
                ))}
              </div>

              {/* Domain Matrix Tables */}
              {Array.isArray(biPagePayload.tables) && biPagePayload.tables.length > 0 ? (
                <div className="p-4 sm:p-5 space-y-5">
                  {biPagePayload.tables.map((tbl) => (
                    <BiVisualMatrixTable
                      key={tbl.id}
                      title={tbl.title}
                      subtitle={tbl.subtitle}
                      columns={tbl.columns}
                      rows={tbl.rows}
                      totalsRow={tbl.totalsRow}
                      primaryColor={biPalette.primary}
                      onExport={() => runExportBiTable(tbl)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
          /* Specialized Drill-down Mode (order_distribution, provinces_geo, legacy sub-reports) */
          <>
            <div
              className={`grid grid-cols-2 ${
                reportView.kpis.length >= 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
              } border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0`}
            >
              {reportView.kpis.map((k) => (
                <div key={k.label} className="px-5 py-3">
                  <div className="text-[11px] font-light text-slate-900 truncate">{k.label}</div>
                  <div
                    className={`text-base font-bold font-heading mt-0.5 tabular-nums truncate ${
                      k.profitTone === false
                        ? 'text-rose-600'
                        : k.profitTone === true
                        ? 'text-emerald-700' // semantic-status
                        : k.accent
                        ? 'text-[var(--fdl-primary-text)]'
                        : 'text-slate-900'
                    }`}
                  >
                    {k.value}
                  </div>
                </div>
              ))}
            </div>

            <div data-tour="report-chart" className="px-5 py-4 border-b border-slate-100 bg-white space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                  <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                    {reportView.chartTitle}
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>Live (Cập nhật {liveTimeHm})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setManualRefreshAt(Date.now())}
                    title="Làm mới mốc đồng bộ"
                    aria-label="Làm mới mốc đồng bộ"
                    className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>
                <span className="text-[11px] font-light text-slate-900">
                  {TAB_TITLES[normalizedTab]}
                </span>
              </div>
              <EChartBox
                key={`${normalizedTab}_${subReportId}`}
                option={reportView.chartOption}
                className={subReportId === 'provinces_geo' ? 'w-full h-96' : 'w-full h-64'}
              />
            </div>

            {Array.isArray(reportView.extraCharts) && reportView.extraCharts.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 border-b border-slate-100 bg-white">
                {reportView.extraCharts.map((ec) => (
                  <div key={ec.key} className="px-5 py-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[13px] font-semibold font-heading text-slate-900">{ec.title}</h3>
                      <span className="text-[11px] font-light text-slate-900">{ec.badge}</span>
                    </div>
                    <EChartBox option={ec.option} className="w-full h-56" />
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(reportView.actionLinks) && reportView.actionLinks.length > 0 && (
              <div className="px-5 py-2.5 border-b border-slate-100 bg-white flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-medium text-slate-700">
                  Thao tác nhanh xử lý hàng lẻ size
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {reportView.actionLinks.map((act) => (
                    <button
                      key={act.targetTab}
                      type="button"
                      onClick={() => onNavigateTab?.(act.targetTab)}
                      className={
                        act.primary
                          ? 'h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition whitespace-nowrap'
                          : 'h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition whitespace-nowrap'
                      }
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200">
                    {reportView.columns.map((col, cIdx) => (
                      <th
                        key={col.key}
                        className={`sticky top-0 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap ${
                          cIdx === 0 ? 'left-0 z-30 md:z-20' : 'z-20'
                        } ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.length === 0 ? (
                    <tr>
                      <td colSpan={reportView.columns.length} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                        Chưa có dữ liệu phát sinh trong kỳ đã chọn.
                      </td>
                    </tr>
                  ) : (
                    visibleRows.map((row, idx) => {
                      const isGroup = Boolean(row.isGroup);
                      const isChild = Boolean(row.parent);
                      const isSummary = Boolean(row.isSummary || row.isFinal);
                      const isOpen = isGroup && expandedPnl.has(row.id);

                      return (
                        <tr
                          key={row.id || idx}
                          onClick={
                            isGroup
                              ? () => {
                                  setExpandedPnl((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(row.id)) next.delete(row.id);
                                    else next.add(row.id);
                                    return next;
                                  });
                                }
                              : undefined
                          }
                          className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                            isGroup ? 'cursor-pointer bg-slate-50/40' : ''
                          } ${isSummary ? 'bg-slate-50/60 font-semibold' : ''}`}
                        >
                          {reportView.columns.map((col, cIdx) => {
                            const val = row[col.key];
                            const displayVal =
                              col.money && typeof val === 'number'
                                ? fmtVnd(val)
                                : col.money && val === ''
                                ? ''
                                : val;
                            return (
                              <td
                                key={col.key}
                                className={`px-3.5 py-2.5 text-[13px] ${
                                  cIdx === 0 ? 'sticky left-0 z-10 bg-white group-hover:bg-slate-50 md:static md:bg-transparent md:group-hover:bg-transparent' : ''
                                } ${
                                  col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                                } ${col.mono ? 'font-mono text-xs font-semibold text-slate-900' : 'text-slate-900'} ${
                                  col.bold || isGroup || isSummary ? 'font-semibold' : isChild && cIdx === 0 ? 'font-light pl-8' : ''
                                } ${row.isFinal && col.key === 'current' ? (row.current >= 0 ? 'text-emerald-700' : 'text-rose-600') : ''}`} // semantic-status
                              >
                                {col.actionType === 'broken_size' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => onNavigateTab?.('promotions')}
                                      className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold transition whitespace-nowrap"
                                    >
                                      Xả KM
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onNavigateTab?.('variants_matrix')}
                                      className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition whitespace-nowrap"
                                    >
                                      Ma trận
                                    </button>
                                  </div>
                                ) : cIdx === 0 && isGroup ? (
                                  <span className="inline-flex items-center gap-1.5">
                                    {isOpen ? (
                                      <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                    )}
                                    <span>{displayVal}</span>
                                  </span>
                                ) : (
                                  displayVal
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {reportView.totalsRow && visibleRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900">
                      {reportView.columns.map((col, cIdx) => {
                        const val = reportView.totalsRow[col.key];
                        const displayVal =
                          col.money && typeof val === 'number'
                            ? fmtVnd(val)
                            : val;
                        return (
                          <td
                            key={col.key}
                            className={`px-3.5 py-2.5 text-[13px] ${
                              cIdx === 0 ? 'sticky left-0 z-10 bg-slate-50/95 md:static md:bg-transparent' : ''
                            } ${
                              col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                            }`}
                          >
                            {displayVal}
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </>
        )}
        </BiLockedOverlay>
      </div>

      <PasswordConfirmDialog
        open={pwdExportOpen}
        title="Xác nhận xuất Excel"
        description="Nhập mật khẩu tài khoản để tải xuống báo cáo Excel."
        user={user}
        staffSession={staffSession}
        isDemoMode={isDemoMode}
        onVerified={() => {
          setPwdExportOpen(false);
          runExportExcel();
        }}
        onCancel={() => setPwdExportOpen(false)}
      />

      <SpotlightTour
        open={tourOpen}
        steps={reportTourSteps}
        onFinish={() => setTourOpen(false)}
        onSkip={() => setTourOpen(false)}
      />
    </div>
  );
}
