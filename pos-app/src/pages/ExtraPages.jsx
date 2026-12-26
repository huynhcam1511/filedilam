import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import * as echarts from 'echarts';
import {
  TrendingUp,
  AlertTriangle,
  Users,
  Settings,
  CheckCircle2,
  Printer,
  ArrowRight,
  PhoneCall,
  Palette,
  ImagePlus,
  Trash2,
  Search,
  X,
  MoreVertical,
  Plus,
  Store,
  CreditCard,
  Tag,
  Layers,
  LayoutList,
  ShieldCheck,
  BookOpen,
  RefreshCw,
  Clock,
  Copy,
  ListChecks,
  Sparkles,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Pencil,
  Sliders,
  Link2,
  ExternalLink,
  FileCheck,
} from 'lucide-react';
import { auth, db } from '../firebase';
import { VN_PROVINCES } from '../services/vnProvinces';
import BankPicker from '../components/BankPicker';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import ReceiptModal from '../components/ReceiptModal';
import SaasSelect from '../components/SaaSSelect';
import GuidedSetupChecklist from '../components/GuidedSetupChecklist';
import PricingSection from '../components/PricingSection';
import { getDefaultCatalogs } from '../services/masterCatalogs';
import { evaluateStoreSetup } from '../services/setupProgress';
import { getIndustryPreset } from '../services/industryPresets';
import {
  COLOR_FAMILIES,
  COLOR_PAIR_PRESETS,
  SHOP_THEMES,
  loadShopBrand,
  saveShopBrand,
  resizeImageToDataUrl,
  getProductVisual,
  getShopTheme,
} from '../services/shopTheme';
import { buildVietQrUrl, DEFAULT_ROLE_PERMISSIONS, filterByPeriod, formatUserIdentity, loadPromotions, PERMISSION_DEFINITIONS, savePromotions, slugifyShopName, summarizePeriodFinancials } from '../services/quota';
import EChartBox from '../components/EChartBox';
import FilterDropdown from '../components/FilterDropdown';
import PeriodFilterBar, { formatPeriodLabel } from '../components/PeriodFilterBar';
import { EXPENSE_GROUP_COLORS, classifyExpenseGroup } from './CoreOperationsPages';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

/**
 * 1. BÁO CÁO LỜI / LỖ CUỐI NGÀY (Thân thiện người lớn tuổi)
 */
export function DailyReportPage({
  orders = [],
  cashbook = [],
  products = [],
  shopBrand,
  preset,
  period: controlledPeriod,
  onChangePeriod,
  onGoPos,
  onGoOrders,
  onGoShifts,
}) {
  const isEcom = preset?.id === 'ecom';
  const [filterMode, setFilterMode] = useState('all');
  const [localPeriodMode, setLocalPeriodMode] = useState('7d');
  const periodMode = controlledPeriod || localPeriodMode;
  const setPeriodMode = onChangePeriod || setLocalPeriodMode;
  const activeTheme = useMemo(() => getShopTheme(shopBrand?.themeId), [shopBrand?.themeId]);
  const secondaryTheme = useMemo(() => getShopTheme(shopBrand?.secondaryThemeId || 'amber'), [shopBrand?.secondaryThemeId]);

  const periodSummary = useMemo(
    () => summarizePeriodFinancials({ orders, cashbook, products, period: periodMode }),
    [orders, cashbook, products, periodMode]
  );
  const { filteredOrders, filteredCashbook } = periodSummary;
  const summary = periodSummary;
  const totalPlatformFee = useMemo(
    () => (filteredOrders || []).reduce((s, o) => s + (Number(o.platformFee) || 0), 0),
    [filteredOrders]
  );
  const expenseGroupBreakdown = useMemo(() => {
    const map = {};
    let total = 0;
    (filteredCashbook || [])
      .filter((c) => c.type === 'out')
      .forEach((c) => {
        const g = c.expenseGroup || classifyExpenseGroup(c);
        const amt = Number(c.amount) || 0;
        if (amt > 0) {
          map[g] = (map[g] || 0) + amt;
          total += amt;
        }
      });
    return Object.entries(map)
      .map(([group, amount]) => ({
        group,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredCashbook]);

  const ledgerRows = useMemo(() => {
    const orderRows = (filteredOrders || []).map((o, idx) => {
      const pm = o.paymentMethod || 'cash';
      const kind =
        pm === 'vietqr' || pm === 'qr'
          ? 'Bán hàng (VietQR)'
          : pm === 'cod'
          ? 'Bán hàng (COD)'
          : pm === 'split'
          ? 'Bán hàng (Tiền mặt + VietQR)'
          : pm === 'debt'
          ? 'Bán hàng (Ghi nợ)'
          : 'Bán hàng (Tiền mặt)';
      return {
        id: o.code || o.id || `HD-${idx + 1}`,
        time: o.timeStr || o.createdAtStr || 'Hôm nay',
        kind,
        note: (o.items || []).map((i) => `${i.qty || 1}x ${i.name || i.displayName || (isEcom ? 'Sản phẩm' : 'Món')}`).join(', ') || (isEcom ? 'Đơn hàng online' : 'Đơn bán tại quầy'),
        amount: Number(o.total) || 0,
        direction: pm === 'debt' ? 'debt' : 'in',
      };
    });
    const cbRows = (filteredCashbook || []).map((c, idx) => ({
      id: c.code || c.id || `TC-${idx + 1}`,
      time: c.timeStr || c.dateStr || 'Hôm nay',
      kind: c.type === 'in' ? (isEcom ? 'Thu COD / Chuyển khoản' : 'Thu ngoài quầy') : c.type === 'out' ? 'Chi phí / Nhập hàng' : 'Khách ghi nợ',
      note: c.note || c.title || c.customerName || 'Phiếu sổ quỹ',
      amount: Number(c.amount) || 0,
      direction: c.type === 'out' ? 'out' : c.type === 'debt' ? 'debt' : 'in',
    }));
    const combined = [...orderRows, ...cbRows];
    if (filterMode === 'in') return combined.filter((r) => r.direction === 'in');
    if (filterMode === 'out') return combined.filter((r) => r.direction === 'out');
    if (filterMode === 'debt') return combined.filter((r) => r.direction === 'debt');
    return combined;
  }, [filteredOrders, filteredCashbook, filterMode]);

  const cashflowChartOption = useMemo(() => {
    const cash = summary.cashOrders || 0;
    const qr = summary.qrOrders || 0;
    const extraIn = summary.extraIn || 0;
    const out = summary.totalOut || 0;
    const totalIn = cash + qr + extraIn;
    const profit = totalIn - out;

    const fmtShort = (v) => {
      const abs = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(2).replace(/\.?0+$/, '')}tr`;
      if (abs >= 1000) return `${sign}${Math.round(abs / 1000)}k`;
      return `${sign}${abs}`;
    };

    const cats = isEcom
      ? ['COD', 'Chuyển khoản', 'Thu khác', 'Đã chi', 'Tiền lời']
      : ['Tiền mặt', 'VietQR', 'Thu ngoài', 'Đã chi', 'Tiền lời'];
    const baseData = [0, cash, cash + qr, profit >= 0 ? profit : 0, 0];

    const posData = [
      {
        value: cash,
        rawVal: cash,
        labelText: `+${fmtShort(cash)}`,
        itemStyle: { color: activeTheme.primary, borderRadius: 0 },
      },
      {
        value: qr,
        rawVal: qr,
        labelText: `+${fmtShort(qr)}`,
        itemStyle: { color: activeTheme.primary, opacity: 0.72, borderRadius: 0 },
      },
      {
        value: extraIn,
        rawVal: extraIn,
        labelText: `+${fmtShort(extraIn)}`,
        itemStyle: { color: secondaryTheme.primary, opacity: 0.72, borderRadius: 0 },
      },
      profit >= 0
        ? {
            value: out,
            rawVal: -out,
            labelText: `-${fmtShort(out)}`,
            itemStyle: { color: secondaryTheme.primary, borderRadius: 0 },
          }
        : {
            value: totalIn,
            rawVal: -out,
            labelText: `-${fmtShort(out)}`,
            itemStyle: { color: secondaryTheme.primary, borderRadius: 0 },
          },
      profit >= 0
        ? {
            value: profit,
            rawVal: profit,
            labelText: fmtShort(profit),
            itemStyle: { color: activeTheme.text, borderRadius: 0 },
          }
        : { value: 0, rawVal: profit, labelText: '' },
    ];

    const negData = [
      { value: 0 },
      { value: 0 },
      { value: 0 },
      profit < 0
        ? {
            value: profit,
            rawVal: -out,
            itemStyle: { color: activeTheme.border, borderRadius: 0 },
          }
        : { value: 0 },
      profit < 0
        ? {
            value: profit,
            rawVal: profit,
            labelText: fmtShort(profit),
            itemStyle: { color: '#e11d48', borderRadius: 0 },
          }
        : { value: 0 },
    ];

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (params) => {
          const item = (params || []).find((p) => p.seriesName !== 'Trụ ẩn' && p.data && typeof p.data.rawVal === 'number');
          if (!item) return '';
          const v = item.data.rawVal;
          const prefix = v > 0 && item.dataIndex < 3 ? '+' : '';
          return `${item.name}: <b>${prefix}${formatVnd(v)}</b>`;
        },
      },
      grid: { left: 14, right: 14, top: 28, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: cats,
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#475569', fontSize: 11, fontWeight: 600, interval: 0 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: {
          color: '#94a3b8',
          fontSize: 11,
          formatter: (v) => fmtShort(v),
        },
      },
      series: [
        {
          name: 'Trụ ẩn',
          type: 'bar',
          stack: 'wf',
          silent: true,
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          emphasis: { itemStyle: { borderColor: 'transparent', color: 'transparent' } },
          data: baseData,
        },
        {
          name: 'Dòng tiền dương',
          type: 'bar',
          stack: 'wf',
          barMaxWidth: 44,
          label: {
            show: true,
            position: 'top',
            fontSize: 11,
            fontWeight: 700,
            color: '#334155',
            formatter: (p) => p.data?.labelText || '',
          },
          data: posData,
        },
        {
          name: 'Dòng tiền âm',
          type: 'bar',
          stack: 'wf',
          barMaxWidth: 44,
          label: {
            show: true,
            position: 'bottom',
            fontSize: 11,
            fontWeight: 700,
            color: '#e11d48',
            formatter: (p) => p.data?.labelText || '',
          },
          data: negData,
        },
      ],
    };
  }, [summary, activeTheme, secondaryTheme]);

  const profitMixOption = useMemo(() => {
    const cogs = Math.max(0, summary.totalCogs || 0);
    const operatingOut = Math.max(0, summary.totalOut || 0);
    const net = Math.max(0, summary.profit || 0);
    const hasAny = cogs + operatingOut + net > 0;
    const data = hasAny
      ? [
          { name: 'Tiền lời ròng', value: net, itemStyle: { color: activeTheme.primary } },
          { name: 'Giá vốn bán hàng', value: cogs, itemStyle: { color: secondaryTheme.primary } },
          { name: 'Chi phí & Nhập hàng', value: operatingOut, itemStyle: { color: secondaryTheme.border } },
        ]
      : [{ name: 'Chưa có phát sinh', value: 1, itemStyle: { color: activeTheme.light } }];

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (p) => `${p.name}: <b>${formatVnd(p.value)}</b> (${p.percent}%)`,
      },
      legend: {
        bottom: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11, color: '#64748b' },
      },
      series: [
        {
          type: 'pie',
          radius: ['52%', '74%'],
          center: ['50%', '44%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
          label: { show: false },
          data,
        },
      ],
    };
  }, [summary.totalCogs, summary.totalOut, summary.profit, activeTheme, secondaryTheme]);

  const reportSparklines = useMemo(
    () => [
      [18, 14, 16, 10, 12, 6, 8],
      [20, 16, 14, 15, 11, 9, 7],
      [16, 18, 14, 12, 15, 11, 13],
      [14, 15, 13, 12, 14, 10, 11],
      [18, 15, 12, 14, 9, 10, 6],
      [19, 17, 13, 15, 10, 8, 5],
    ],
    []
  );

  const cardCls =
    'rounded-2xl border border-slate-200/70 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-slate-300/80 hover:shadow-[0_14px_28px_-8px_rgba(15,23,42,0.14),0_4px_10px_-2px_rgba(15,23,42,0.06)]';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng cố định đồng bộ với Trang chủ */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-2.5 min-h-[56px] flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeTheme.primary }} />
            <span className="text-sm font-bold text-slate-900">Báo cáo Lời / Lỗ</span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-xs font-medium text-slate-500">
              {formatPeriodLabel(periodMode)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <PeriodFilterBar
            period={periodMode}
            onChange={setPeriodMode}
            orders={orders}
            cashbook={cashbook}
            activeTheme={activeTheme}
          />
          <button
            type="button"
            onClick={() => window.print()}
            style={{ backgroundColor: activeTheme.primary }}
            className="h-8 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90 transition inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In tờ tổng kết</span>
          </button>
        </div>
      </header>

      {/* Nội dung Full-Bleed cuộn mượt đồng bộ với Trang chủ */}
      <div id="report-print-area" className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5">
        <div className="hidden print:block border-b border-slate-300 pb-3 mb-3">
          <div className="text-base font-bold text-slate-900">
            {shopBrand?.shopName || 'File Đi Làm'} — BÁO CÁO TỔNG KẾT LỜI / LỖ
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            Kỳ báo cáo: {formatPeriodLabel(periodMode)} &bull; Ngày in: {new Date().toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="space-y-3.5">
        {/* Hàng 1: 6 thẻ KPI gọn + Mini Sparkline đồng bộ 1:1 với Trang chủ */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            {
              label: 'Tổng tiền thu',
              sub: `${summary.orderCount} đơn`,
              val: formatVnd(summary.totalIn),
              color: activeTheme.text,
              stroke: activeTheme.primary,
              spark: reportSparklines[0],
            },
            {
              label: 'Chuyển khoản',
              sub: `QR ${summary.qrPct}%`,
              val: formatVnd(summary.qrOrders),
              color: '#0f172a',
              stroke: activeTheme.primary,
              spark: reportSparklines[1],
            },
            {
              label: 'Tiền đã chi',
              sub: `${summary.outCount} phiếu`,
              val: formatVnd(summary.totalOut),
              color: '#1e293b',
              stroke: '#94a3b8',
              spark: reportSparklines[2],
            },
            {
              label: 'Giá vốn bán',
              sub: 'COGS',
              val: formatVnd(summary.totalCogs),
              color: '#334155',
              stroke: secondaryTheme.primary,
              spark: reportSparklines[3],
            },
            {
              label: 'Lãi gộp đơn',
              sub: 'Sau giá vốn',
              val: formatVnd(summary.grossProfit),
              color: '#0f172a',
              stroke: activeTheme.primary,
              spark: reportSparklines[4],
            },
            {
              label: 'Lãi ròng',
              sub: `Biên ${summary.marginPct}%`,
              subHighlight: true,
              val: formatVnd(summary.profit),
              color: summary.profit < 0 ? '#e11d48' : activeTheme.text,
              stroke: summary.profit < 0 ? '#e11d48' : activeTheme.primary,
              spark: reportSparklines[5],
            },
          ].map((item) => {
            const step = item.spark.length > 1 ? 84 / (item.spark.length - 1) : 14;
            const pts = item.spark.map((y, i) => `${Math.round(i * step)},${y}`).join(' ');
            return (
              <div key={item.label} className={`${cardCls} px-3.5 py-2.5 flex flex-col justify-between gap-1`}>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 truncate">{item.label}</span>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                      item.subHighlight ? 'px-1 rounded' : 'text-slate-400'
                    }`}
                    style={item.subHighlight ? { backgroundColor: activeTheme.light, color: activeTheme.text } : undefined}
                  >
                    {item.sub}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold tabular-nums whitespace-nowrap truncate" style={{ color: item.color }}>
                    {item.val}
                  </div>
                  <svg viewBox="0 0 84 24" className="w-10 h-3.5 shrink-0">
                    <polyline fill="none" stroke={item.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
                  </svg>
                </div>
              </div>
            );
          })}
        </div>

        {/* Hàng 2: 2 Biểu đồ đồng bộ phong cách Dashboard + Bảng kê đối soát két */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div className={`lg:col-span-5 ${cardCls} p-4 min-h-[348px] flex flex-col`}>
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="text-xs font-bold text-slate-900">1. Dòng tiền Thu – Chi &amp; Tiền lời</div>
                <div className="text-[11px] text-slate-400">Cộng dồn tiền thu và trừ chi phí thành lãi ròng</div>
              </div>
              <span className="text-[11px] font-medium text-slate-400">VNĐ</span>
            </div>
            <EChartBox option={cashflowChartOption} className="w-full flex-1 min-h-[288px]" />
          </div>

          <div className={`lg:col-span-3 ${cardCls} p-4 min-h-[348px] flex flex-col`}>
            <div className="mb-2">
              <div className="text-xs font-bold text-slate-900">2. Cơ cấu Lời &amp; Chi phí</div>
              <div className="text-[11px] text-slate-400">Tỉ trọng tiền lời, giá vốn và khoản chi</div>
            </div>
            <EChartBox option={profitMixOption} className="w-full flex-1 min-h-[288px]" />
          </div>

          <div className={`lg:col-span-4 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
            <div>
              <div className="text-xs font-bold text-slate-900">{isEcom ? '3. Đối soát Sàn & Tiền COD' : '3. Đối soát két cuối ngày'}</div>
              <div className="text-[11px] text-slate-400 mb-3">Tự động cộng trừ theo kỳ đang chọn</div>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">{isEcom ? 'Đơn COD & Tiền mặt' : 'Tiền mặt bán tại quầy'}</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(summary.cashOrders)}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">{isEcom ? 'Thu COD về ví / khác' : 'Thu thêm ngoài quầy'} &bull; {summary.extraInCount} phiếu</span>
                  <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(summary.extraIn)}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">{isEcom ? 'Chi phí sàn, Ads & Nhập hàng' : 'Trừ tiền mặt đã chi'} &bull; {summary.outCount} phiếu</span>
                  <span className="font-semibold text-rose-600 tabular-nums">-{formatVnd(summary.totalOut)}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">Tiền về tài khoản VietQR</span>
                  <span className="font-semibold tabular-nums" style={{ color: activeTheme.text }}>{formatVnd(summary.qrOrders)}</span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">Giá vốn hàng bán</span>
                  <span className="font-semibold text-slate-700 tabular-nums">-{formatVnd(summary.totalCogs)}</span>
                </div>
                {isEcom && (
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-slate-600">Phí sàn TMĐT (trên đơn)</span>
                    <span className="font-semibold text-rose-600 tabular-nums">-{formatVnd(totalPlatformFee)}</span>
                  </div>
                )}
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">{isEcom ? 'Lãi gộp sau Giá vốn & Phí sàn' : 'Lãi gộp sau giá vốn'}</span>
                  <span className="font-semibold tabular-nums" style={{ color: activeTheme.text }}>
                    {formatVnd(isEcom ? summary.grossProfit - totalPlatformFee : summary.grossProfit)}
                  </span>
                </div>
                <div className="py-2 flex items-center justify-between">
                  <span className="text-slate-600">Khách đang ghi nợ &bull; {summary.debtCount} khách</span>
                  <span className="font-semibold text-amber-600 tabular-nums">{formatVnd(summary.totalDebt)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">{isEcom ? 'Dòng tiền ròng thực nhận' : 'Dòng tiền mặt ròng (Thu - Chi)'}</span>
                <span
                  className={`text-base font-extrabold tabular-nums ${summary.cashInDrawer < 0 ? 'text-rose-600' : ''}`}
                  style={summary.cashInDrawer >= 0 ? { color: activeTheme.text } : undefined}
                >
                  {formatVnd(summary.cashInDrawer)}
                </span>
              </div>
              {isEcom && typeof onGoOrders === 'function' ? (
                <button
                  type="button"
                  onClick={onGoOrders}
                  className="w-full h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-between transition"
                >
                  <span>Mở Đối soát COD &amp; Đơn hàng</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ) : typeof onGoShifts === 'function' ? (
                <button
                  type="button"
                  onClick={onGoShifts}
                  className="w-full h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-between transition"
                >
                  <span>Đếm tiền thực tế &amp; Chốt ca tại Két</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Hàng 2.5: Cơ cấu Chi phí thực tế theo Nhóm (gom từ Định kỳ & Sổ Quỹ) */}
        {expenseGroupBreakdown.length > 0 && (
          <div className={`${cardCls} p-4`}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <div className="text-xs font-bold text-slate-900">4. Cơ cấu Chi phí theo Nhóm (Định kỳ &amp; Phát sinh)</div>
                <div className="text-[11px] text-slate-400">Tổng hợp từ Sổ Thu–Chi và các khoản định kỳ trong kỳ đang chọn</div>
              </div>
              <span className="text-xs font-bold text-slate-700 tabular-nums">100% = {formatVnd(summary.totalOut)}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {expenseGroupBreakdown.map((g) => (
                <div key={g.group} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${EXPENSE_GROUP_COLORS[g.group] || 'bg-slate-400'}`} />
                      {g.group}
                    </span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {formatVnd(g.amount)} <span className="text-slate-400 font-normal">({g.pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-sm ${EXPENSE_GROUP_COLORS[g.group] || 'bg-slate-500'}`}
                      style={{ width: `${Math.max(4, g.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hàng 3: Bảng chi tiết giao dịch chuẩn Full-Bleed ALOCAL */}
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="text-sm font-bold text-slate-900">Chi tiết các khoản Thu – Chi &amp; Đơn bán hàng</div>
              <span className="text-xs font-medium text-slate-400">({ledgerRows.length} dòng)</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: `Tất cả (${filteredOrders.length + filteredCashbook.length})` },
                { id: 'in', label: 'Khoản Thu' },
                { id: 'out', label: 'Khoản Chi' },
                { id: 'debt', label: 'Ghi Nợ' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  style={
                    filterMode === f.id
                      ? { backgroundColor: activeTheme.light, color: activeTheme.text, borderColor: activeTheme.border }
                      : undefined
                  }
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition border ${
                    filterMode === f.id
                      ? ''
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium uppercase tracking-wide text-slate-500 bg-white">
                  <th className="px-3 py-2">Mã phiếu</th>
                  <th className="px-3 py-2">Thời gian</th>
                  <th className="px-3 py-2">Loại giao dịch</th>
                  <th className="px-3 py-2">Nội dung chi tiết</th>
                  <th className="px-3 py-2 text-right">Số tiền</th>
                </tr>
              </thead>
              <tbody>
                {ledgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-xs text-slate-500">
                      Chưa có giao dịch nào trong nhóm đã chọn.
                    </td>
                  </tr>
                ) : (
                  ledgerRows.map((row, idx) => (
                    <tr
                      key={`${row.id}-${idx}`}
                      className="group align-middle hover:bg-slate-50/70 [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                    >
                      <td className="px-3 py-2 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {row.id}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500 whitespace-nowrap">{row.time}</td>
                      <td className="px-3 py-2 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            row.direction === 'out'
                              ? 'text-rose-500'
                              : row.direction === 'debt'
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }
                        >
                          {row.kind}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs font-normal text-slate-600 max-w-md truncate">{row.note}</td>
                      <td
                        className={`px-3 py-2 text-xs font-normal text-right tabular-nums whitespace-nowrap ${
                          row.direction === 'out'
                            ? 'text-rose-500'
                            : row.direction === 'debt'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }`}
                      >
                        {row.direction === 'out' ? '-' : '+'}
                        {formatVnd(row.amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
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

export function LowStockPage({ products = [], onGoInventory }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'out' | 'low'

  const lowItems = useMemo(
    () =>
      (products || [])
        .filter((p) => {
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
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, mã SP, danh mục..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-emerald-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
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
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {filteredItems.length} mặt hàng cần nhập
          </span>
        </div>

        <button
          type="button"
          onClick={onGoInventory}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition whitespace-nowrap"
        >
          <span>Nhập hàng ngay</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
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
                <td colSpan={6} className="px-5 py-12 text-center text-xs text-slate-500">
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
                    className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <LowStockThumb item={item} />
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-slate-900 truncate">
                            {item.displayName || item.name}
                          </div>
                          <div className="font-mono text-xs text-slate-500">{item.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600">
                      {item.category || 'Sản phẩm'}
                    </td>
                    <td className={`px-3.5 py-2.5 text-right text-xs font-semibold tabular-nums whitespace-nowrap ${isOut ? 'text-rose-600' : 'text-amber-700'}`}>
                      {stock}{item.unit ? ` ${item.unit}` : ''}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-xs text-slate-600 tabular-nums whitespace-nowrap">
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
                        className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 text-xs font-semibold text-slate-700 transition"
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
 * 3. SỔ KHÁCH QUEN, ĐỐI TÁC & CÔNG NỢ (KH & NCC)
 */
const CUSTOMER_GROUPS = ['Khách lẻ', 'Khách quen', 'Khách sỉ', 'VIP'];
const CUSTOMER_TYPES = ['Cá nhân', 'Công ty'];
const SUPPLIER_GROUPS = ['Xưởng sản xuất', 'Nhà phân phối', 'Đại lý sỉ', 'Khác'];

const todayDdMmYyyy = () => new Date().toISOString().slice(0, 10).split('-').reverse().join('/');

export function CustomersPage({
  user,
  wsId,
  isDemoMode,
  cashbook = [],
  orders = [],
  partners = [],
  preset = null,
  initialLedgerKind = 'customer',
  onCollectDebt,
  onLocalCashbookAdd,
  onLocalPartnerSave,
  onLocalPartnerDelete,
  onGoCashbook,
}) {
  const [query, setQuery] = useState('');
  const [ledgerKind, setLedgerKind] = useState(initialLedgerKind || 'customer'); // 'customer' | 'supplier'

  useEffect(() => {
    if (initialLedgerKind === 'supplier' || initialLedgerKind === 'customer') {
      setLedgerKind(initialLedgerKind);
    }
  }, [initialLedgerKind]);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'debt' | 'paid'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPartnerId, setEditingPartnerId] = useState('');
  const [showExtended, setShowExtended] = useState(false);
  const [confirmDebtRow, setConfirmDebtRow] = useState(null);
  const [confirmDeletePartner, setConfirmDeletePartner] = useState(null);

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
  const [msg, setMsg] = useState('');

  const resetForm = (nextKind = ledgerKind) => {
    setEditingPartnerId('');
    setPartnerKind(nextKind === 'supplier' ? 'supplier' : 'customer');
    setPartnerName('');
    setPartnerPhone('');
    setCustomerGroup('Khách quen');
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
    setShowExtended(false);
  };

  const openCreateDrawer = () => {
    resetForm(ledgerKind);
    setDrawerOpen(true);
  };

  const openEditPartnerDrawer = (p) => {
    if (!p) return;
    const kind = p.kind === 'supplier' ? 'supplier' : 'customer';
    setEditingPartnerId(p.id || '');
    setPartnerKind(kind);
    setPartnerName(p.name || '');
    setPartnerPhone(p.phone || '');
    setCustomerGroup(p.customerGroup || 'Khách quen');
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
    setShowExtended(false);
    setDrawerOpen(true);
  };

  const allRows = useMemo(() => {
    const isSupEntry = (c) =>
      c.debtType === 'supplier' ||
      c.type === 'supplier_debt' ||
      String(c.id || '').startsWith('SUP-') ||
      String(c.title || '').toLowerCase().includes('nợ ncc');

    const partnerById = new Map((partners || []).map((p) => [p.id, p]));

    const partnerRows = (partners || []).map((p) => {
      const kind = p.kind === 'supplier' ? 'supplier' : 'customer';
      const openDebt = (cashbook || [])
        .filter(
          (c) =>
            c.type === 'debt' &&
            (isSupEntry(c) ? kind === 'supplier' : kind === 'customer') &&
            (c.partnerId === p.id || (p.name && c.partner === p.name))
        )
        .reduce((s, c) => s + (Number(c.amount) || 0), 0);
      const subtitleParts = [
        p.address,
        p.ward,
        p.province,
        p.title,
      ].filter(Boolean);
      return {
        id: p.id || (kind === 'supplier' ? 'SUPP-000000' : 'CUS-000000'),
        rowType: 'partner',
        debtType: kind,
        partner: p.name || (kind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'),
        phone: p.phone || '',
        email: p.email || '',
        groupBadge: kind === 'supplier' ? p.supplierGroup || 'Nhà phân phối' : p.customerGroup || 'Khách quen',
        typeBadge: kind === 'customer' && p.customerType === 'Công ty' ? 'Công ty' : '',
        taxId: kind === 'supplier' ? p.taxId || '' : '',
        province: p.province || '',
        title: subtitleParts.length ? subtitleParts.join(' • ') : (kind === 'supplier' ? 'Hồ sơ nhà cung cấp' : 'Hồ sơ khách hàng'),
        date: p.updatedAtStr || p.createdAtStr || '-',
        amount: openDebt,
        status: 'partner',
        raw: p,
      };
    });

    const debtRows = (cashbook || [])
      .filter((c) => c.type === 'debt' || c.type === 'supplier_debt' || ((c.type === 'in' || c.type === 'out') && String(c.title || '').toLowerCase().includes('nợ')))
      .map((c) => {
        const sup = isSupEntry(c);
        const linked = c.partnerId ? partnerById.get(c.partnerId) : null;
        return {
          id: c.id || (sup ? 'SUP-000000' : 'DEB-000000'),
          rowType: 'debt',
          debtType: sup ? 'supplier' : 'customer',
          partner: c.partner || (sup ? 'Nhà cung cấp' : 'Khách lẻ'),
          phone: c.phone || linked?.phone || '',
          groupBadge: linked ? (sup ? linked.supplierGroup : linked.customerGroup) : '',
          typeBadge: linked && !sup && linked.customerType === 'Công ty' ? 'Công ty' : '',
          taxId: linked && sup ? linked.taxId || '' : '',
          province: linked?.province || '',
          title: [c.title || (sup ? 'Ghi nợ nhập hàng NCC' : 'Ghi nợ tại quầy'), c.dueDate ? `Hạn ${c.dueDate}` : '', c.refCode ? `Ref ${c.refCode}` : '']
            .filter(Boolean)
            .join(' • '),
          date: c.date || '-',
          amount: Number(c.amount) || 0,
          status: c.type === 'debt' || c.type === 'supplier_debt' ? 'debt' : 'paid',
          raw: c,
        };
      });

    const orderCustRows = (orders || [])
      .filter((o) => o.customerName || o.customerPhone)
      .map((o) => ({
        id: o.id || 'POS-000000',
        rowType: 'order',
        debtType: 'customer',
        partner: o.customerName || o.customerPhone || 'Khách quen',
        phone: o.customerPhone || '',
        groupBadge: '',
        typeBadge: '',
        taxId: '',
        province: '',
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

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return kindRows.filter((r) => {
      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'debt' && r.status === 'debt') ||
        (statusFilter === 'paid' && r.status !== 'debt');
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

  const stats = useMemo(() => {
    const custDebts = allRows.filter((r) => r.rowType !== 'partner' && r.debtType === 'customer' && r.status === 'debt');
    const supDebts = allRows.filter((r) => r.rowType !== 'partner' && r.debtType === 'supplier' && r.status === 'debt');
    const paidItems = kindRows.filter((r) => r.status === 'paid');
    const loyalItems = kindRows.filter((r) => r.status === 'loyal');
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
    setMsg(`Đã xóa hồ sơ ${row.debtType === 'supplier' ? 'NCC' : 'khách hàng'} ${row.partner} (${row.id}).`);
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

    const partnerRecord = {
      id: partnerId,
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
      createdAtStr: existingPartner?.createdAtStr || nowDate,
      updatedAtStr: nowDate,
    };

    onLocalPartnerSave?.(partnerRecord);

    let createdDebtId = '';
    if (amt > 0) {
      createdDebtId = `${isSup ? 'SUP' : 'DEB'}-${stamp}`;
      const entry = {
        id: createdDebtId,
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

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <div className="relative w-56 max-w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={preset?.customersLabel ? `Tìm ${preset.customersLabel.toLowerCase()}, SĐT, mã...` : 'Tìm tên, SĐT, mã, MST...'}
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
            />
          </div>
          <FilterDropdown
            label="Đối tượng"
            value={ledgerKind}
            onChange={setLedgerKind}
            options={[
              { value: 'customer', label: `Khách hàng & Nợ (${stats.debtCount})` },
              { value: 'supplier', label: `Nhà cung cấp & Nợ (${stats.supDebtCount})` },
            ]}
          />
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: `Tất cả (${kindRows.length})` },
              { value: 'debt', label: 'Đang nợ' },
              { value: 'paid', label: ledgerKind === 'supplier' ? 'Đã trả NCC / Hồ sơ' : 'Đã thu / Hồ sơ KH' },
            ]}
          />
          {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoCashbook}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition"
          >
            <span>Sổ quỹ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Ghi nợ / Thêm đối tác</span>
          </button>
        </div>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Phải thu Khách (DEB-)</p>
          <p className="text-base font-bold text-rose-600 tabular-nums mt-0.5">{formatVnd(stats.totalDebt)}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Phải trả NCC (SUP-)</p>
          <p className="text-base font-bold text-amber-600 tabular-nums mt-0.5">{formatVnd(stats.totalSupDebt)}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Đã đối soát trong kỳ</p>
          <p className="text-base font-bold text-emerald-700 tabular-nums mt-0.5">{formatVnd(stats.totalPaid)}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Doanh số khách quen</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{formatVnd(stats.totalLoyal)}</p>
        </div>
      </div>

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">
                {ledgerKind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'}
              </th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Ngày ghi</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Nội dung</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Số tiền</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right w-36">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr
                key={`${r.rowType}-${r.id}-${idx}`}
                onClick={r.rowType === 'partner' ? () => openEditPartnerDrawer(r.raw) : undefined}
                className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                  r.rowType === 'partner' ? 'cursor-pointer' : ''
                }`}
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {r.id}
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>{r.partner}</span>
                    {r.groupBadge && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600">
                        {r.groupBadge}
                      </span>
                    )}
                    {r.typeBadge && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-sky-200 bg-sky-50 text-[11px] font-medium text-sky-700">
                        {r.typeBadge}
                      </span>
                    )}
                    {r.taxId && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-[11px] font-mono font-medium text-amber-800">
                        MST {r.taxId}
                      </span>
                    )}
                    {r.province && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border border-slate-200 bg-white text-[11px] font-normal text-slate-500">
                        {r.province}
                      </span>
                    )}
                  </div>
                  {(r.phone || r.email) && (
                    <div className="text-[11px] font-normal text-slate-400 mt-0.5">
                      {[r.phone, r.email].filter(Boolean).join(' • ')}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{r.date}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{r.title}</td>
                <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        r.status === 'debt'
                          ? 'bg-rose-500'
                          : r.status === 'paid'
                          ? 'bg-emerald-500'
                          : r.status === 'partner'
                          ? r.amount > 0
                            ? 'bg-amber-500'
                            : 'bg-slate-400'
                          : 'bg-sky-500'
                      }`}
                    />
                    <span className={r.status === 'debt' ? 'text-rose-700' : 'text-slate-700'}>
                      {r.status === 'debt'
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
                      : 'text-emerald-700'
                  }`}
                >
                  {r.status === 'partner' && r.amount === 0 ? '—' : formatVnd(r.amount)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {r.status === 'debt' ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDebtRow(r)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                        r.debtType === 'supplier'
                          ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                          : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {r.debtType === 'supplier' ? 'Trả nợ NCC' : 'Thu nợ'}
                    </button>
                  ) : r.rowType === 'partner' ? (
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => openEditPartnerDrawer(r.raw)}
                        className="h-7 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                        title="Chỉnh sửa hồ sơ"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePartner(r)}
                        className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center transition"
                        title="Xóa đối tác"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-300">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">
                  Không có dữ liệu khách quen, đối tác hoặc công nợ phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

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
        subtitle="Lưu hồ sơ đối tác (CUS-/SUPP-) & tùy chọn tạo phiếu nợ (DEB-/SUP-)"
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
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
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
                  partnerKind === opt.id ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                } ${editingPartnerId && partnerKind !== opt.id ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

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
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm khách</label>
                <SaasSelect
                  size="md"
                  value={customerGroup}
                  onChange={setCustomerGroup}
                  options={CUSTOMER_GROUPS}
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
                  {editingPartnerId ? 'Ghi nợ thêm (tùy chọn)' : 'Số tiền ghi nợ (tùy chọn)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={debtAmount ? new Intl.NumberFormat('vi-VN').format(Number(debtAmount) || 0) : ''}
                  onChange={(e) => setDebtAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0 đ"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums focus:outline-none focus:border-emerald-600"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingPartnerId ? 'Ghi nợ thêm (tùy chọn)' : 'Số tiền ghi nợ NCC (tùy chọn)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={debtAmount ? new Intl.NumberFormat('vi-VN').format(Number(debtAmount) || 0) : ''}
                  onChange={(e) => setDebtAmount(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="0 đ"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          </>
        )}

        {/* Tier 2: Thông tin mở rộng (Collapsible Accordion) */}
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowExtended((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-emerald-700 py-1 transition"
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
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tên công ty xuất hóa đơn</label>
                    <input
                      type="text"
                      value={invoiceCompanyName}
                      onChange={(e) => setInvoiceCompanyName(e.target.value)}
                      placeholder="Công ty TNHH..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tỉnh / Thành phố</label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-600"
                  >
                    <option value="">-- Chọn tỉnh/thành --</option>
                    {VN_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phường / Xã</label>
                  <input
                    type="text"
                    value={ward}
                    onChange={(e) => setWard(e.target.value)}
                    placeholder="Phường / Xã"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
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
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Zalo / Facebook</label>
                    <input
                      type="text"
                      value={socialLink}
                      onChange={(e) => setSocialLink(e.target.value)}
                      placeholder="SĐT Zalo hoặc link FB"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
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
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đơn / Phiếu liên quan</label>
                  <input
                    type="text"
                    value={debtRefCode}
                    onChange={(e) => setDebtRefCode(e.target.value)}
                    placeholder="POS-... / STK-..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          )}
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
        title={`Xóa hồ sơ ${confirmDeletePartner?.debtType === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'}`}
        description={
          confirmDeletePartner
            ? `Bạn chắc chắn muốn xóa ${confirmDeletePartner.partner} (${confirmDeletePartner.id}) khỏi danh sách đối tác? Các phiếu thu chi/công nợ đã ghi trong Sổ quỹ vẫn được giữ nguyên.`
            : ''
        }
        confirmLabel="Xóa đối tác"
        onClose={() => setConfirmDeletePartner(null)}
        onConfirm={() => {
          if (confirmDeletePartner) handleDeletePartner(confirmDeletePartner);
        }}
      />
    </div>
  );
}

/**
 * 4. TÙY BIẾN GIAO DIỆN (LOGO, MÀU CHỦ ĐẠO), NGÂN HÀNG & MÁY IN
 */
function normalizeSettingsSection(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'general') return 'general';
  if (s === 'theme') return 'theme';
  if (s === 'payment') return 'payment';
  if (s === 'catalogs') return 'catalogs';
  if (s === 'promos') return 'promos';
  if (s === 'security') return 'security';
  if (s === 'logs') return 'logs';
  if (s === 'subscription') return 'subscription';
  return 'profile';
}

export function SimpleSettingsPage({
  brandScopeKey,
  user,
  workspace,
  wsId,
  products = [],
  initialTab = 'profile',
  initialSection = '',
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
  onClearDemoData,
  versionInfo,
  industryName = 'Cửa hàng',
  onApplyUpdate,
  orders = [],
  staffList = [],
  tier = 'free',
  limits = null,
  activeEntitlement = null,
  preset = null,
  onOpenPricing,
  onSignInGoogle,
  onNavigateTab,
}) {
  const scope = brandScopeKey || wsId || industryId || 'retail_fnb';
  const sk = (k) => `${k}_${scope}`;
  const initialBrand = useMemo(() => loadShopBrand(scope), [scope]);
  const [shopName, setShopName] = useState(initialBrand.shopName || workspace?.name || 'Cửa hàng của tôi');
  const [shopTagline, setShopTagline] = useState(initialBrand.tagline || workspace?.tagline || '');
  const [ownerName, setOwnerName] = useState(initialBrand.ownerName || workspace?.ownerName || '');
  const [taxCode, setTaxCode] = useState(initialBrand.taxCode || workspace?.taxCode || '');
  const [fiscalYear, setFiscalYear] = useState(initialBrand.fiscalYear || workspace?.fiscalYear || String(new Date().getFullYear()));
  const [businessType, setBusinessType] = useState(initialBrand.businessType || workspace?.businessType || 'hkd_revenue');
  const [province, setProvince] = useState(() => {
    if (initialBrand.province) return initialBrand.province;
    if (workspace?.province) return workspace.province;
    try {
      const meta = JSON.parse(localStorage.getItem('fdl_trial_meta') || 'null');
      if (meta?.province) return meta.province;
    } catch {}
    return 'TP. Hồ Chí Minh';
  });
  const [notifyEmail, setNotifyEmail] = useState(() => {
    const raw = initialBrand.notifyEmail || workspace?.notifyEmail || user?.email || '';
    return raw.endsWith('@phone.filedilam.vn') ? '' : raw;
  });
  const [shopPhone, setShopPhone] = useState(initialBrand.phone || workspace?.phone || '');
  const [shopAddress, setShopAddress] = useState(initialBrand.address || workspace?.address || '');
  const [receiptFooter, setReceiptFooter] = useState(initialBrand.receiptFooter || workspace?.receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!');
  const [momoPhone, setMomoPhone] = useState(() => {
    if (workspace?.momoPhone) return workspace.momoPhone;
    try { return localStorage.getItem(sk('fdl_pos_momo_phone')) || ''; } catch { return ''; }
  });
  const [openingCashBalance, setOpeningCashBalance] = useState(() => {
    if (workspace?.openingCashBalance !== undefined) return String(workspace.openingCashBalance);
    try { return localStorage.getItem(sk('fdl_pos_opening_cash_bal')) || '0'; } catch { return '0'; }
  });
  const [logoUrl, setLogoUrl] = useState(initialBrand.logoUrl || '');
  const [themeId, setThemeId] = useState(initialBrand.themeId || 'mint');
  const [secondaryThemeId, setSecondaryThemeId] = useState(initialBrand.secondaryThemeId || 'amber');
  const [editingColorSlot, setEditingColorSlot] = useState(1);
  const [hexInput, setHexInput] = useState(() => getShopTheme(initialBrand.themeId || 'mint').primary);
  const [secondaryHexInput, setSecondaryHexInput] = useState(() => getShopTheme(initialBrand.secondaryThemeId || 'amber').primary);
  const [activeColorFamily, setActiveColorFamily] = useState(() => {
    const t = getShopTheme(initialBrand.themeId || 'mint');
    return t.familyId && t.familyId !== 'custom' ? t.familyId : 'green';
  });
  const [activeSecondaryFamily, setActiveSecondaryFamily] = useState(() => {
    const t = getShopTheme(initialBrand.secondaryThemeId || 'amber');
    return t.familyId && t.familyId !== 'custom' ? t.familyId : 'orange';
  });
  const [photoBusyId, setPhotoBusyId] = useState('');
  const [photoMsg, setPhotoMsg] = useState('');

  // State cho tab Danh mục Hệ thống
  const safeCatalogs = useMemo(
    () => catalogs || getDefaultCatalogs(industryId, workspace),
    [catalogs, industryId, workspace]
  );
  const [newProdCat, setNewProdCat] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const [newIncomeSrc, setNewIncomeSrc] = useState('');
  const [newExpName, setNewExpName] = useState('');
  const [newExpKind, setNewExpKind] = useState('variable');
  const [newAccLabel, setNewAccLabel] = useState('');
  const [newAccType, setNewAccType] = useState('bank');
  const [newAccNo, setNewAccNo] = useState('');
  const [catalogSubTab, setCatalogSubTab] = useState('finance'); // legacy state unused
  const [newPayMethod, setNewPayMethod] = useState('');
  const [newChannel, setNewChannel] = useState('');
  const [newWhName, setNewWhName] = useState('');
  const [newWhAddr, setNewWhAddr] = useState('');
  const [newWhMgr, setNewWhMgr] = useState('');

  // State cho tab Bảo mật, GPS Cửa hàng & Nhật ký Hệ thống
  const safeSec = useMemo(
    () =>
      securityConfig || {
        ownerEmail: user?.email || '',
        staffMembers: [],
        storeLocations: [],
        requireGpsForStaff: false,
      },
    [securityConfig, user?.email]
  );
  const [newLocName, setNewLocName] = useState('');
  const [newLocLat, setNewLocLat] = useState('');
  const [newLocLng, setNewLocLng] = useState('');
  const [newLocRadius, setNewLocRadius] = useState(150);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState('all');
  const [auditQuery, setAuditQuery] = useState('');
  const [confirmRevokeSessId, setConfirmRevokeSessId] = useState('');

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return (auditLogs || []).filter((l) => {
      const matchRole = auditRoleFilter === 'all' || l.actorRole === auditRoleFilter;
      const matchQ =
        !q ||
        String(l.actorEmail || '').toLowerCase().includes(q) ||
        formatUserIdentity(l.actorEmail).toLowerCase().includes(q) ||
        String(l.summary || '').toLowerCase().includes(q) ||
        String(l.module || '').toLowerCase().includes(q);
      return matchRole && matchQ;
    });
  }, [auditLogs, auditRoleFilter, auditQuery]);

  const handleUpdateProductImage = async (prod, file) => {
    if (!prod) return;
    setPhotoBusyId(prod.id);
    setPhotoMsg('');
    try {
      const nextUrl = file ? await resizeImageToDataUrl(file, 280) : '';
      // Cập nhật ngay trên giao diện & local cache (0ms)
      if (typeof onLocalImageUpdate === 'function') {
        onLocalImageUpdate(prod.id, nextUrl);
      }

      // Đồng bộ lên Firestore nếu đã đăng nhập & có wsId (có timeout 5s tránh treo UI)
      if (user?.uid && wsId) {
        const syncPromise = (async () => {
          if (!workspace) {
            await setDoc(
              doc(db, 'webapp_workspaces', wsId),
              {
                ownerUid: user.uid,
                appId: 'pos',
                name: shopName.trim() || 'Cửa hàng của tôi',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
          await setDoc(
            doc(db, 'webapp_workspaces', wsId, 'products', prod.id),
            {
              id: prod.id,
              name: prod.name || prod.displayName || 'Sản phẩm',
              category: prod.category || 'Sản phẩm',
              price: Number(prod.price) || 0,
              cost: Number(prod.cost) || 0,
              stock: Number(prod.stock ?? 20),
              imageUrl: nextUrl,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        })();
        await Promise.race([
          syncPromise,
          new Promise((_, rej) => setTimeout(() => rej(new Error('Cloud sync timeout')), 5000)),
        ]).catch(() => {});
      }

      setPhotoMsg(
        nextUrl
          ? `Đã cập nhật ảnh cho "${prod.displayName || prod.name}".`
          : `Đã gỡ ảnh của "${prod.displayName || prod.name}".`
      );
    } catch (err) {
      setPhotoMsg(`Đã lưu ảnh trên máy (Cloud chưa đồng bộ: ${err?.message || 'kiểm tra kết nối'}).`);
    } finally {
      setPhotoBusyId('');
    }
  };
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
  const [thermalBold, setThermalBold] = useState(() => {
    try {
      const v = localStorage.getItem(sk('fdl_pos_thermal_bw'));
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [showColorCustom, setShowColorCustom] = useState(false);
  const [posShowImages, setPosShowImages] = useState(() => loadShopBrand(scope).posShowImages !== false);
  const [shopCode, setShopCode] = useState(() => {
    if (workspace?.shopCode) return workspace.shopCode;
    try { return localStorage.getItem(sk('fdl_pos_shop_code')) || wsId || 'FDL-SHOP'; } catch { return wsId || 'FDL-SHOP'; }
  });
  const [currency, setCurrency] = useState(() => workspace?.currency || 'VND');
  const [timezone, setTimezone] = useState(() => workspace?.timezone || 'Asia/Ho_Chi_Minh');
  const [enableBomDeduct, setEnableBomDeduct] = useState(() => workspace?.enableBomDeduct !== false);
  const [defaultMinStock, setDefaultMinStock] = useState(() => String(workspace?.defaultMinStock ?? 5));
  const [orderPrefix, setOrderPrefix] = useState(() => workspace?.orderPrefix || 'POS');
  const [shopSlug, setShopSlug] = useState(() => workspace?.shopSlug || workspace?.trialSetup?.shopSlug || slugifyShopName(initialBrand.shopName || workspace?.shopName || ''));
  const [slugCopied, setSlugCopied] = useState(false);
  const [enabledPayMethods, setEnabledPayMethods] = useState(() => {
    if (workspace?.enabledPayMethods && typeof workspace.enabledPayMethods === 'object') {
      return workspace.enabledPayMethods;
    }
    return { cash: true, vietqr: true, card: true, debt: true };
  });
  const [transferNoteTemplate, setTransferNoteTemplate] = useState(() => workspace?.transferNoteTemplate || '{MaDon}');
  const [printCopies, setPrintCopies] = useState(() => {
    if (workspace?.printCopies) return Number(workspace.printCopies) || 1;
    try { return Number(localStorage.getItem(sk('fdl_pos_print_copies')) || 1) || 1; } catch { return 1; }
  });
  const [invoiceToggles, setInvoiceToggles] = useState(() => {
    if (workspace?.invoiceToggles && typeof workspace.invoiceToggles === 'object') {
      return workspace.invoiceToggles;
    }
    return { showLogo: true, showQr: true, showAddress: true, showCashier: true, showNote: true };
  });
  const [testPrintOrder, setTestPrintOrder] = useState(null);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [saveErrorMsg, setSaveErrorMsg] = useState('');
  const [saved, setSaved] = useState(false);

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 180);
      setLogoUrl(dataUrl);
      saveShopBrand({ shopName: shopName.trim(), logoUrl: dataUrl, themeId }, scope);
    } catch {}
  };

  const handleSelectTheme = (nextThemeId, slot = editingColorSlot) => {
    if (slot === 2) {
      setSecondaryThemeId(nextThemeId);
      setSecondaryHexInput(getShopTheme(nextThemeId).primary);
      saveShopBrand({
        shopName: shopName.trim(),
        logoUrl,
        phone: shopPhone.trim(),
        address: shopAddress.trim(),
        receiptFooter: receiptFooter.trim(),
        themeId,
        secondaryThemeId: nextThemeId,
      }, scope);
      return;
    }
    setThemeId(nextThemeId);
    setHexInput(getShopTheme(nextThemeId).primary);
    saveShopBrand({
      shopName: shopName.trim(),
      logoUrl,
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      themeId: nextThemeId,
      secondaryThemeId,
    }, scope);
  };

  const handleSelectColorPair = (pair) => {
    setThemeId(pair.primary);
    setSecondaryThemeId(pair.secondary);
    setHexInput(getShopTheme(pair.primary).primary);
    setSecondaryHexInput(getShopTheme(pair.secondary).primary);
    const pFam = getShopTheme(pair.primary).familyId;
    const sFam = getShopTheme(pair.secondary).familyId;
    if (pFam && pFam !== 'custom') setActiveColorFamily(pFam);
    if (sFam && sFam !== 'custom') setActiveSecondaryFamily(sFam);
    saveShopBrand({
      shopName: shopName.trim(),
      logoUrl,
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      themeId: pair.primary,
      secondaryThemeId: pair.secondary,
    }, scope);
  };

  const handleHexChange = (val) => {
    const clean = val.startsWith('#') ? val : `#${val}`;
    const sliced = clean.slice(0, 7).toUpperCase();
    if (editingColorSlot === 2) {
      setSecondaryHexInput(sliced);
      if (/^#[0-9a-f]{6}$/i.test(clean)) {
        const nextId = `custom:${sliced}`;
        setSecondaryThemeId(nextId);
        saveShopBrand({
          shopName: shopName.trim(),
          logoUrl,
          phone: shopPhone.trim(),
          address: shopAddress.trim(),
          receiptFooter: receiptFooter.trim(),
          themeId,
          secondaryThemeId: nextId,
        }, scope);
      }
      return;
    }
    setHexInput(sliced);
    if (/^#[0-9a-f]{6}$/i.test(clean)) {
      const nextId = `custom:${sliced}`;
      setThemeId(nextId);
      saveShopBrand({
        shopName: shopName.trim(),
        logoUrl,
        phone: shopPhone.trim(),
        address: shopAddress.trim(),
        receiptFooter: receiptFooter.trim(),
        themeId: nextId,
        secondaryThemeId,
      }, scope);
    }
  };

  const settingsMountedRef = useRef(false);

  const persistAllSettings = async () => {
    const cleanShop = shopName.trim() || 'Cửa hàng của tôi';
    const cleanBin = bankBin.trim();
    const cleanAcc = bankAcc.trim();
    const cleanAccName = accountName.trim().toUpperCase();
    const cleanSlug = slugifyShopName(shopSlug || cleanShop);

    setSaveStatus('saving');
    setSaveErrorMsg('');

    saveShopBrand({
      shopName: cleanShop,
      tagline: shopTagline.trim(),
      ownerName: ownerName.trim(),
      taxCode: taxCode.trim(),
      fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
      businessType,
      province: province.trim(),
      notifyEmail: notifyEmail.trim(),
      logoUrl,
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      themeId,
      secondaryThemeId,
      posShowImages,
    }, scope);
    try {
      localStorage.setItem(sk('fdl_pos_shop_name'), cleanShop);
      localStorage.setItem(sk('fdl_pos_shop_code'), shopCode.trim());
      localStorage.setItem(sk('fdl_pos_bank_bin'), cleanBin);
      localStorage.setItem(sk('fdl_pos_bank_acc'), cleanAcc);
      localStorage.setItem(sk('fdl_pos_bank_name'), cleanAccName);
      localStorage.setItem(sk('fdl_pos_momo_phone'), momoPhone.trim());
      localStorage.setItem(sk('fdl_pos_opening_cash_bal'), String(Number(openingCashBalance) || 0));
      localStorage.setItem(sk('fdl_pos_paper_size'), paperSize);
      localStorage.setItem(sk('fdl_pos_print_copies'), String(printCopies));
      // Also write global keys consumed by ReceiptModal
      localStorage.setItem('fdl_pos_paper_size', paperSize);
      localStorage.setItem('fdl_pos_thermal_bw', thermalBold ? '1' : '0');
    } catch {}

    const workspacePatch = {
      shopName: cleanShop,
      name: cleanShop,
      tagline: shopTagline.trim(),
      ownerName: ownerName.trim(),
      taxCode: taxCode.trim(),
      fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
      businessType,
      province: province.trim(),
      notifyEmail: notifyEmail.trim(),
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      bankBin: cleanBin,
      accountNo: cleanAcc,
      accountName: cleanAccName,
      momoPhone: momoPhone.trim(),
      openingCashBalance: Number(openingCashBalance) || 0,
      shopCode: shopCode.trim(),
      currency,
      timezone,
      enableBomDeduct,
      defaultMinStock: Math.max(0, Number(defaultMinStock) || 0),
      orderPrefix: orderPrefix.trim() || 'POS',
      shopSlug: cleanSlug,
      enabledPayMethods,
      transferNoteTemplate: transferNoteTemplate.trim() || '{MaDon}',
      printCopies: Math.max(1, Number(printCopies) || 1),
      invoiceToggles,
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
        setSaveStatus('saved');
      } catch (err) {
        setSaveStatus('error');
        setSaveErrorMsg(err?.message || 'Chưa đồng bộ được cấu hình lên máy chủ.');
        return;
      }
    } else {
      setSaveStatus('saved');
    }

    setSaved(true);
    setTimeout(() => {
      setSaved(false);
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
    taxCode,
    fiscalYear,
    businessType,
    province,
    notifyEmail,
    shopPhone,
    shopAddress,
    receiptFooter,
    logoUrl,
    themeId,
    secondaryThemeId,
    posShowImages,
    bankBin,
    bankAcc,
    accountName,
    momoPhone,
    openingCashBalance,
    paperSize,
    thermalBold,
    shopCode,
    currency,
    timezone,
    enableBomDeduct,
    defaultMinStock,
    orderPrefix,
    shopSlug,
    enabledPayMethods,
    transferNoteTemplate,
    printCopies,
    invoiceToggles,
  ]);

  const handleSave = (e) => {
    e.preventDefault();
    persistAllSettings();
  };

  const activeTheme = getShopTheme(themeId);
  const secondaryTheme = getShopTheme(secondaryThemeId);
  const slotTheme = editingColorSlot === 2 ? secondaryTheme : activeTheme;
  const slotThemeId = editingColorSlot === 2 ? secondaryThemeId : themeId;
  const slotFamily = editingColorSlot === 2 ? activeSecondaryFamily : activeColorFamily;
  const currentFamilyObj = COLOR_FAMILIES.find((f) => f.id === slotFamily) || COLOR_FAMILIES[0];

  const [settingsTab, setSettingsTab] = useState(() => normalizeSettingsSection(initialSection || initialTab));
  const [profileSubTab, setProfileSubTab] = useState(() => (String(initialSection || initialTab).toLowerCase() === 'updates' ? 'updates' : 'general'));
  const [settingsQuery, setSettingsQuery] = useState('');
  const [activeAnchorId, setActiveAnchorId] = useState('');
  const scrollBodyRef = useRef(null);

  useEffect(() => {
    const raw = initialSection || initialTab;
    if (raw) {
      setSettingsTab(normalizeSettingsSection(raw));
      if (String(raw).toLowerCase() === 'updates') {
        setProfileSubTab('updates');
      }
    }
  }, [initialSection, initialTab]);
  const [dragNavId, setDragNavId] = useState('');
  const [photoQuery, setPhotoQuery] = useState('');
  const [showRawMaterials, setShowRawMaterials] = useState(false);
  const [promotions, setPromotions] = useState(() => loadPromotions(wsId, workspace));
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [clearingDemo, setClearingDemo] = useState(false);
  const [clearedDemoMsg, setClearedDemoMsg] = useState('');
  const [newPromoLabel, setNewPromoLabel] = useState('');
  const [newPromoType, setNewPromoType] = useState('percent');
  const [newPromoVal, setNewPromoVal] = useState('');
  const [newPromoReason, setNewPromoReason] = useState('');
  const [newPromoTarget, setNewPromoTarget] = useState('Toàn đơn hàng');
  const [newPromoMinOrder, setNewPromoMinOrder] = useState('');
  const [newPromoStart, setNewPromoStart] = useState('');
  const [newPromoEnd, setNewPromoEnd] = useState('');

  const persistPromotions = (next) => {
    setPromotions(next);
    savePromotions(wsId, next);
    if (typeof onWorkspaceUpdate === 'function') {
      onWorkspaceUpdate({ promotions: next });
    }
  };

  const handleAddPromo = (e) => {
    e.preventDefault();
    const valNum = Number(String(newPromoVal || '').replace(/[^\d]/g, '')) || 0;
    if (!newPromoLabel.trim() || valNum <= 0) return;
    const suffix = newPromoType === 'percent' ? `(-${valNum}%)` : `(-${new Intl.NumberFormat('vi-VN').format(valNum)}đ)`;
    const labelText = newPromoLabel.trim().includes('(-') ? newPromoLabel.trim() : `${newPromoLabel.trim()} ${suffix}`;
    const next = [
      ...promotions,
      {
        id: `DSC-${Date.now().toString().slice(-6)}`,
        label: labelText,
        type: newPromoType,
        val: valNum,
        target: newPromoTarget,
        minOrder: Number(String(newPromoMinOrder || '').replace(/[^\d]/g, '')) || 0,
        startDate: newPromoStart,
        endDate: newPromoEnd,
        reason: newPromoReason.trim() || newPromoLabel.trim(),
        active: true,
      },
    ];
    persistPromotions(next);
    setNewPromoLabel('');
    setNewPromoVal('');
    setNewPromoReason('');
    setNewPromoMinOrder('');
    setNewPromoStart('');
    setNewPromoEnd('');
  };

  const sellableProducts = useMemo(() => {
    const q = photoQuery.trim().toLowerCase();
    return (products || []).filter((p) => {
      const isMaterial =
        p.isMaterial ||
        p.isSemiFinished ||
        String(p.id || '').startsWith('MAT-') ||
        String(p.id || '').startsWith('SEM-') ||
        ['nguyên liệu', 'bán thành phẩm'].includes(String(p.category || '').toLowerCase());
      if (!showRawMaterials && isMaterial) return false;
      if (!q) return true;
      return (
        String(p.displayName || p.name || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q)
      );
    });
  }, [products, photoQuery, showRawMaterials]);

  const previewQrUrl = useMemo(() => {
    if (!bankBin || !bankAcc.trim()) return '';
    return buildVietQrUrl({
      bankBin,
      accountNo: bankAcc.trim(),
      accountName: accountName.trim().toUpperCase(),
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

  const warehousesCount = Math.max(1, (safeCatalogs?.warehouses || []).length || 1);
  const normTier = String(tier || 'free').toLowerCase();
  const currentPlanLabel =
    limits?.label?.split(' (')[0] || (normTier === 'free' ? 'Miễn phí (0đ)' : normTier.toUpperCase());
  const extraBranches = Math.max(0, Number(activeEntitlement?.extraBranches) || 0);
  const maxBranchesLabel =
    limits?.maxBranches === -1 ? 'Không giới hạn' : ((limits?.maxBranches ?? 1) + extraBranches);
  const resolvedIndustryName = preset?.name || industryName || getIndustryPreset(industryId).name;

  const [subView, setSubView] = useState('plans'); // 'plans' | 'history'
  const [billingOrders, setBillingOrders] = useState([]);
  const [loadingBillingOrders, setLoadingBillingOrders] = useState(false);

  useEffect(() => {
    if (settingsTab !== 'subscription' || subView !== 'history' || !user) return undefined;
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
  }, [settingsTab, subView, user]);

  const expiryMeta = useMemo(() => {
    if (normTier.startsWith('lifetime')) {
      return { kind: 'lifetime', label: 'Trọn đời', dateStr: '' };
    }
    if (normTier === 'free' || !activeEntitlement?.expiresAt) {
      return { kind: 'unlimited', label: 'Không giới hạn', sub: normTier === 'free' ? 'Dùng thử 0đ' : '', dateStr: '' };
    }
    const rawExp = activeEntitlement.expiresAt;
    let expMs = null;
    if (typeof rawExp?.toMillis === 'function') expMs = rawExp.toMillis();
    else if (typeof rawExp?.seconds === 'number') expMs = rawExp.seconds * 1000;
    else {
      const parsed = new Date(rawExp).getTime();
      if (!Number.isNaN(parsed)) expMs = parsed;
    }
    if (expMs === null) {
      return { kind: 'unlimited', label: 'Không giới hạn', sub: '', dateStr: '' };
    }
    const daysLeft = Math.max(0, Math.ceil((expMs - Date.now()) / 86400000));
    const d = new Date(expMs);
    const dateStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    return {
      kind: daysLeft <= 3 ? 'danger' : daysLeft <= 7 ? 'warn' : 'ok',
      label: `Còn ${daysLeft} ngày`,
      dateStr,
    };
  }, [normTier, activeEntitlement?.expiresAt]);

  const settingsGroups = useMemo(
    () => [
      {
        groupLabel: 'Cửa hàng & Cấu hình',
        items: [
          {
            id: 'profile',
            label: 'Hồ sơ & Thông tin cửa hàng',
            icon: Store,
            keywords: 'hồ sơ thông tin cửa hàng tên sđt địa chỉ mst thuế cập nhật khởi tạo điều khoản',
            hasDot: Boolean(versionInfo?.hasUpdate),
          },
          {
            id: 'general',
            label: 'Cấu hình chung',
            icon: Sliders,
            keywords: 'cấu hình chung mã cửa hàng tiền tệ múi giờ bom định lượng tồn kho tiền tố đơn pos',
          },
          {
            id: 'theme',
            label: 'Giao diện & Chủ đề',
            icon: Palette,
            keywords: 'giao diện chủ đề màu thương hiệu logo link cửa hàng slug',
          },
        ],
      },
      {
        groupLabel: 'Vận hành & Danh mục',
        items: [
          {
            id: 'payment',
            label: 'Thanh toán & Máy in',
            icon: CreditCard,
            keywords: 'thanh toán vietqr ngân hàng momo máy in k58 k80 a4 a5 in thử hóa đơn',
          },
          {
            id: 'catalogs',
            label: 'Danh mục chuẩn hóa',
            icon: Layers,
            keywords: 'danh mục đơn vị chi phí nguồn thu quỹ kênh bán chi nhánh kho',
          },
          {
            id: 'promos',
            label: 'Khuyến mãi & Tích điểm',
            icon: Tag,
            count: promotions.filter((p) => p.active !== false).length,
            keywords: 'khuyến mãi chiết khấu giảm giá tích điểm',
          },
        ],
      },
      {
        groupLabel: 'Hệ thống & An toàn',
        items: [
          {
            id: 'security',
            label: 'Phân quyền & Bảo mật',
            icon: ShieldCheck,
            keywords: 'phân quyền bảo mật ma trận gps tọa độ thiết bị dữ liệu mẫu',
          },
          {
            id: 'logs',
            label: 'Nhật ký hệ thống',
            icon: Clock,
            count: auditLogs.length || undefined,
            keywords: 'nhật ký log lịch sử thao tác',
          },
          {
            id: 'subscription',
            label: 'Gói dịch vụ & Hạn mức',
            icon: Sparkles,
            keywords: 'gói dịch vụ nâng cấp gia hạn hạn mức lịch sử mua hàng',
          },
        ],
      },
    ],
    [versionInfo?.hasUpdate, promotions, auditLogs.length]
  );

  const flatSettingsItems = useMemo(
    () => settingsGroups.flatMap((g) => g.items),
    [settingsGroups]
  );

  const filteredSettingsGroups = useMemo(() => {
    const q = settingsQuery.trim().toLowerCase();
    if (!q) return settingsGroups;
    return settingsGroups
      .map((grp) => ({
        ...grp,
        items: grp.items.filter(
          (it) =>
            it.label.toLowerCase().includes(q) ||
            String(it.keywords || '').toLowerCase().includes(q)
        ),
      }))
      .filter((grp) => grp.items.length > 0);
  }, [settingsGroups, settingsQuery]);

  const activeNavMeta =
    flatSettingsItems.find((t) => t.id === settingsTab) || flatSettingsItems[0];

  const tocItems = useMemo(() => {
    if (settingsTab === 'profile') {
      if (profileSubTab === 'updates') {
        return [
          { id: 'sec-profile-updates', label: 'Phiên bản & Cập nhật' },
          { id: 'sec-profile-notes', label: 'Nội dung phát hành' },
        ];
      }
      return [
        { id: 'sec-profile-general', label: 'Thông tin cửa hàng' },
        { id: 'sec-profile-legal', label: 'Pháp lý & Thuế' },
        { id: 'sec-profile-links', label: 'Dịch vụ & Khởi tạo' },
      ];
    }
    if (settingsTab === 'general') {
      return [
        { id: 'sec-general-store', label: 'Định danh & Tiền tệ' },
        { id: 'sec-general-ops', label: 'Vận hành & Định mức' },
      ];
    }
    if (settingsTab === 'theme') {
      return [
        { id: 'sec-theme-logo', label: 'Logo & Link cửa hàng' },
        { id: 'sec-theme-colors', label: 'Bảng màu thương hiệu' },
        { id: 'sec-theme-preview', label: 'Xem trước giao diện' },
      ];
    }
    if (settingsTab === 'payment') {
      return [
        { id: 'sec-pay-methods', label: 'Phương thức thanh toán' },
        { id: 'sec-pay-vietqr', label: 'Tài khoản VietQR & Quỹ' },
        { id: 'sec-pay-printer', label: 'Khổ giấy & Máy in' },
        { id: 'sec-pay-invoice', label: 'Hiển thị hóa đơn & In thử' },
      ];
    }
    if (settingsTab === 'catalogs') {
      return [
        { id: 'sec-cat-products', label: '1. Danh mục & Đơn vị' },
        { id: 'sec-cat-finance', label: '2. Khoản mục Thu – Chi' },
        { id: 'sec-cat-channels', label: '3. Quỹ & Kênh bán hàng' },
      ];
    }
    if (settingsTab === 'promos') {
      return [
        { id: 'sec-promos-list', label: 'Danh sách chiết khấu' },
        { id: 'sec-promos-add', label: 'Thêm chính sách mới' },
      ];
    }
    if (settingsTab === 'security') {
      return [
        { id: 'sec-sec-staff-cta', label: 'Tài khoản nhân sự' },
        { id: 'sec-sec-matrix', label: 'Ma trận phân quyền' },
        { id: 'sec-sec-gps', label: 'Khóa tọa độ GPS' },
        { id: 'sec-sec-sessions', label: 'Thiết bị đang đăng nhập' },
        { id: 'sec-sec-demo', label: 'Dữ liệu mẫu khởi tạo' },
      ];
    }
    if (settingsTab === 'logs') {
      return [
        { id: 'sec-logs-filter', label: 'Bộ lọc nhật ký' },
        { id: 'sec-logs-table', label: 'Lịch sử thao tác' },
      ];
    }
    if (settingsTab === 'subscription') {
      return [
        { id: 'sec-sub-overview', label: 'Tổng quan hạn mức' },
        { id: 'sec-sub-plans', label: subView === 'history' ? 'Lịch sử mua hàng' : 'Bảng gói dịch vụ' },
      ];
    }
    return [];
  }, [settingsTab, profileSubTab, subView]);

  useEffect(() => {
    setActiveAnchorId(tocItems[0]?.id || '');
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [settingsTab, profileSubTab]);

  const jumpToSection = (secId) => {
    setActiveAnchorId(secId);
    const el = document.getElementById(secId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const sampleTestReceiptOrder = useMemo(
    () => ({
      id: `${(orderPrefix || 'POS').toUpperCase()}-TEST01`,
      createdAt: new Date().toISOString(),
      cashierName: user?.displayName || formatUserIdentity(user?.email) || ownerName || 'Thu ngân',
      customerName: 'Khách hàng mẫu',
      customerPhone: '0938134576',
      paymentMethod: enabledPayMethods?.vietqr !== false && bankAcc.trim() ? 'vietqr' : 'cash',
      subtotal: 115000,
      discount: 0,
      surcharge: 0,
      total: 115000,
      note: invoiceToggles?.showNote !== false ? 'Mẫu in thử kiểm tra máy in' : '',
      items: [
        { id: 'PRD-000001', name: 'Sản phẩm mẫu A', qty: 2, price: 45000 },
        { id: 'PRD-000002', name: 'Sản phẩm mẫu B', qty: 1, price: 25000 },
      ],
    }),
    [orderPrefix, user?.displayName, user?.email, ownerName, enabledPayMethods?.vietqr, bankAcc, invoiceToggles?.showNote]
  );

  const storefrontUrl = useMemo(() => {
    const clean = slugifyShopName(shopSlug || shopName);
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://filedilam.web.app';
    return `${origin}/?shop=${encodeURIComponent(clean)}`;
  }, [shopSlug, shopName]);

  return (
    <div className="flex h-full min-h-0 w-full bg-white overflow-hidden">
      {/* Column 1 — Left Secondary Sidebar */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white overflow-hidden">
        <div className="p-3 border-b border-slate-100 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Tìm thiết lập..."
              aria-label="Tìm kiếm thiết lập"
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
            />
            {settingsQuery && (
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                aria-label="Xóa tìm kiếm thiết lập"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <nav aria-label="Danh mục thiết lập" className="flex-1 min-h-0 overflow-y-auto p-3 space-y-5">
          {filteredSettingsGroups.length === 0 ? (
            <div className="px-2 py-6 text-center text-xs text-slate-400">
              Không tìm thấy mục thiết lập phù hợp.
            </div>
          ) : (
            filteredSettingsGroups.map((grp) => (
              <div key={grp.groupLabel} className="space-y-1">
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.groupLabel}
                </div>
                {grp.items.map((t) => {
                  const Icon = t.icon;
                  const active = settingsTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSettingsTab(t.id)}
                      style={
                        active
                          ? { backgroundColor: activeTheme.light, color: activeTheme.text }
                          : undefined
                      }
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition ${
                        active
                          ? 'font-semibold'
                          : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />}
                        <span className="truncate">{t.label}</span>
                      </span>
                      {t.hasDot ? (
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      ) : (
                        typeof t.count === 'number' && (
                          <span className="text-[11px] font-mono opacity-75 shrink-0">{t.count}</span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </nav>
      </aside>

      {/* Column 2 — Middle Workspace (Hidden Grid System) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
        {/* Mobile Nav Strip */}
        <div className="md:hidden border-b border-slate-200 bg-white px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {flatSettingsItems.map((t) => {
            const active = settingsTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSettingsTab(t.id)}
                style={active ? { backgroundColor: activeTheme.light, color: activeTheme.text } : undefined}
                className={`h-8 px-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active ? 'font-semibold' : 'font-medium text-slate-600'
                }`}
              >
                <span>{t.label}</span>
                {typeof t.count === 'number' && <span>({t.count})</span>}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body (NO sticky subheaders inside) */}
        <div ref={scrollBodyRef} className="flex-1 min-h-0 overflow-y-auto px-6 sm:px-8 py-6">
          <div className="max-w-4xl space-y-8">
            {/* Panel Header */}
            <div className="pb-4 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-base font-semibold font-heading text-slate-900">{activeNavMeta.label}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Thay đổi được đồng bộ tự động vào hồ sơ cửa hàng
                </p>
              </div>
              <div className="flex items-center gap-3">
                {photoMsg && (
                  <span className="text-xs font-medium text-emerald-700">{photoMsg}</span>
                )}
                {saveStatus === 'saving' && (
                  <span className="text-xs text-slate-400">Đang lưu...</span>
                )}
                {(saveStatus === 'saved' || saved) && saveStatus !== 'error' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Đã lưu tự động</span>
                  </span>
                )}
                {saveStatus === 'error' && (
                  <span className="text-xs font-medium text-rose-600">{saveErrorMsg}</span>
                )}
              </div>
            </div>

            {settingsTab === 'subscription' ? (
              <div className="space-y-8">
                <section id="sec-sub-overview" className="space-y-4">
                  <div className="text-[13px] font-semibold font-heading text-slate-900">
                    Tổng quan gói dịch vụ &amp; hạn mức
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-6 border-b border-slate-100">
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-500">Gói hiện tại</div>
                      <div className="text-sm font-bold font-heading text-slate-900 truncate">{currentPlanLabel}</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-500">Số chi nhánh</div>
                      <div className="text-sm font-bold font-heading text-slate-900 tabular-nums">
                        {warehousesCount} / {maxBranchesLabel}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-500">Ngành hàng</div>
                      <div className="text-sm font-bold font-heading text-slate-900 truncate">{resolvedIndustryName}</div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-500">Hạn sử dụng</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {expiryMeta.kind === 'lifetime' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#059669]" />
                            <span>{expiryMeta.label}</span>
                          </span>
                        ) : expiryMeta.kind === 'unlimited' ? (
                          <span className="text-sm font-bold font-heading text-slate-900">
                            {expiryMeta.label}
                          </span>
                        ) : (
                          <>
                            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${
                              expiryMeta.kind === 'danger'
                                ? 'text-rose-700'
                                : expiryMeta.kind === 'warn'
                                  ? 'text-amber-700'
                                  : 'text-[#059669]'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                expiryMeta.kind === 'danger'
                                  ? 'bg-rose-600'
                                  : expiryMeta.kind === 'warn'
                                    ? 'bg-amber-500'
                                    : 'bg-[#059669]'
                              }`} />
                              <span>{expiryMeta.label}</span>
                            </span>
                            {expiryMeta.dateStr && (
                              <span className="text-[11px] font-mono text-slate-500 tabular-nums">{expiryMeta.dateStr}</span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                <section id="sec-sub-plans" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100">
                      <button
                        type="button"
                        onClick={() => setSubView('plans')}
                        className={`h-8 px-3.5 rounded-md text-xs font-semibold transition ${
                          subView === 'plans' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Gói dịch vụ &amp; Gia hạn
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubView('history')}
                        className={`h-8 px-3.5 rounded-md text-xs font-semibold transition ${
                          subView === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Lịch sử mua hàng
                      </button>
                    </div>
                  </div>

                  {subView === 'history' ? (
                    <div className="overflow-x-auto">
                      {!user ? (
                        <div className="py-8 text-center space-y-2">
                          <div className="text-sm font-semibold text-slate-900">Đăng nhập để xem lịch sử giao dịch</div>
                          <p className="text-xs text-slate-500">Các đơn nâng cấp và gia hạn gắn với tài khoản của bạn sẽ hiển thị tại đây.</p>
                        </div>
                      ) : loadingBillingOrders ? (
                        <div className="py-6 text-xs text-slate-500 text-center">Đang tải lịch sử mua hàng...</div>
                      ) : billingOrders.length === 0 ? (
                        <div className="py-8 text-center space-y-2">
                          <div className="text-sm font-semibold text-slate-900">Chưa có giao dịch nâng cấp nào</div>
                          <p className="text-xs text-slate-500">Khi thanh toán nâng cấp hoặc gia hạn, hóa đơn sẽ lưu tự động tại đây.</p>
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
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
                                <tr key={ord.order_id} className="group hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100">
                                  <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">{ord.order_id}</td>
                                  <td className="px-3.5 py-2.5 text-slate-600 tabular-nums">{dateDisplay}</td>
                                  <td className="px-3.5 py-2.5 font-medium text-slate-900">{ord.product_name}</td>
                                  <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{formatVnd(ord.amount)}</td>
                                  <td className="px-3.5 py-2.5">
                                    <span className={`inline-flex items-center gap-1.5 font-semibold ${paid ? 'text-emerald-700' : 'text-amber-700'}`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${paid ? 'bg-emerald-600' : 'bg-amber-500'}`} />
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
                  ) : (
                    <PricingSection
                      currentTier={tier}
                      industryId={industryId}
                      user={user}
                      coreVersion={versionInfo?.currentCoreVer || 'v1.2.0'}
                      industryVersion={versionInfo?.currentIndVer || preset?.version || 'v1.0.0'}
                      onSelectFree={() => setSettingsTab('profile')}
                      onRequireLogin={onSignInGoogle || onOpenPricing}
                    />
                  )}
                </section>
              </div>
            ) : (
              <form id="fdl-settings-form" onSubmit={handleSave} className="space-y-8">
                {/* 1. HỒ SƠ & THÔNG TIN CỬA HÀNG */}
                {settingsTab === 'profile' && (
                  <div className="space-y-8">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 flex-wrap">
                      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100">
                        <button
                          type="button"
                          onClick={() => setProfileSubTab('general')}
                          className={`h-8 px-3.5 rounded-md text-xs font-semibold transition ${
                            profileSubTab === 'general' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Thông tin chung
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileSubTab('updates')}
                          className={`h-8 px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                            profileSubTab === 'updates' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <span>Lịch sử cập nhật</span>
                          {versionInfo?.hasUpdate && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                        </button>
                      </div>
                      <span className="text-xs text-slate-500">
                        Tiến độ khởi tạo: <strong className="text-slate-900">{storeSetup.completed}/{storeSetup.total}</strong>
                      </span>
                    </div>

                    {profileSubTab === 'general' ? (
                      <>
                        <section id="sec-profile-general" className="space-y-4 pb-8 border-b border-slate-100">
                          <div className="text-[13px] font-semibold font-heading text-slate-900">
                            Thông tin cửa hàng &amp; Liên hệ
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Tên cửa hàng</label>
                              <input
                                type="text"
                                value={shopName}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setShopName(v);
                                  try { localStorage.setItem(sk('fdl_pos_shop_name'), v.trim()); } catch {}
                                  if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ shopName: v.trim() || 'Cửa hàng của tôi', name: v.trim() || 'Cửa hàng của tôi' });
                                }}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Dòng mô tả phụ</label>
                              <input
                                type="text"
                                value={shopTagline}
                                onChange={(e) => setShopTagline(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Số điện thoại / Hotline</label>
                              <input
                                type="tel"
                                value={shopPhone}
                                onChange={(e) => setShopPhone(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Email nhận thông báo &amp; báo cáo</label>
                              <input
                                type="email"
                                value={notifyEmail}
                                onChange={(e) => setNotifyEmail(e.target.value)}
                                placeholder="chushop@gmail.com"
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Tỉnh / Thành phố</label>
                              <select
                                value={province}
                                onChange={(e) => setProvince(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              >
                                {[
                                  'TP. Hồ Chí Minh',
                                  'Hà Nội',
                                  'Đà Nẵng',
                                  'Cần Thơ',
                                  'Hải Phòng',
                                  'Bình Dương',
                                  'Đồng Nai',
                                  'Khánh Hòa',
                                  'Nghệ An',
                                  'Thanh Hóa',
                                  'Bắc Ninh',
                                  'Quảng Ninh',
                                  'Thừa Thiên Huế',
                                  'Lâm Đồng',
                                  'Bà Rịa - Vũng Tàu',
                                  'Long An',
                                  'Tiền Giang',
                                  'An Giang',
                                  'Kiên Giang',
                                  'Đắk Lắk',
                                  'Gia Lai',
                                  'Khác',
                                ].map((pv) => (
                                  <option key={pv} value={pv}>
                                    {pv}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Địa chỉ cửa hàng</label>
                              <input
                                type="text"
                                value={shopAddress}
                                onChange={(e) => setShopAddress(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-slate-600 mb-1">Lời cảm ơn cuối hóa đơn</label>
                              <input
                                type="text"
                                value={receiptFooter}
                                onChange={(e) => setReceiptFooter(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>
                        </section>

                        <section id="sec-profile-legal" className="space-y-4 pb-8 border-b border-slate-100">
                          <div className="text-[13px] font-semibold font-heading text-slate-900">
                            Thông tin pháp lý &amp; Thuế
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Chủ sở hữu / Người đại diện</label>
                              <input
                                type="text"
                                value={ownerName}
                                onChange={(e) => setOwnerName(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Loại hình kinh doanh (Thuế)</label>
                              <select
                                value={businessType}
                                onChange={(e) => setBusinessType(e.target.value)}
                                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                              >
                                <option value="hkd_revenue">HKD tính thuế theo % doanh thu</option>
                                <option value="hkd_declared">Hộ kinh doanh kê khai</option>
                                <option value="enterprise">Doanh nghiệp (VAT)</option>
                                <option value="individual">Cá nhân kinh doanh</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Mã số thuế</label>
                              <input
                                type="text"
                                value={taxCode}
                                onChange={(e) => setTaxCode(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Năm tài chính</label>
                              <input
                                type="number"
                                value={fiscalYear}
                                onChange={(e) => setFiscalYear(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums text-slate-900 focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>
                        </section>

                        <section id="sec-profile-links" className="space-y-4">
                          <div className="text-[13px] font-semibold font-heading text-slate-900">
                            Dịch vụ, Điều khoản &amp; Khởi tạo cửa hàng
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                setSubView('plans');
                                setSettingsTab('subscription');
                              }}
                              className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-between transition"
                            >
                              <span>Gói dịch vụ hiện tại: <strong className="text-slate-900">{currentPlanLabel}</strong></span>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSubView('history');
                                setSettingsTab('subscription');
                              }}
                              className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-between transition"
                            >
                              <span>Lịch sử mua hàng &amp; Gia hạn</span>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                            <a
                              href="/ecom.html#terms"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-between transition"
                            >
                              <span className="inline-flex items-center gap-2">
                                <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Xác nhận dịch vụ &amp; Điều khoản sử dụng</span>
                              </span>
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setSettingsTab('theme')}
                              className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center justify-between transition"
                            >
                              <span>Tùy chỉnh Logo &amp; Link cửa hàng</span>
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            </button>
                          </div>

                          <GuidedSetupChecklist
                            title="Tiến độ khởi tạo cửa hàng"
                            subtitle="Hoàn thành 5 bước cốt lõi để sẵn sàng bán hàng và theo dõi lãi ròng thực tế"
                            progress={storeSetup}
                            storageKey={`fdl_setup_store_${scope}`}
                            onStepAction={(step) => {
                              if (step?.settingsSubTab) setSettingsTab(normalizeSettingsSection(step.settingsSubTab));
                              else if (step?.targetTab === 'hr_staff' && onGoHrStaff && !onNavigateTab) onGoHrStaff();
                              else if (step?.targetTab && onNavigateTab) onNavigateTab(step.targetTab);
                            }}
                          />
                        </section>
                      </>
                    ) : (
                      <>
                        <section id="sec-profile-updates" className="space-y-4 pb-8 border-b border-slate-100">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="text-[13px] font-semibold font-heading text-slate-900">
                              Phiên bản &amp; Trạng thái cập nhật
                            </div>
                            {versionInfo?.hasUpdate && (
                              <button
                                type="button"
                                onClick={() => onApplyUpdate?.()}
                                style={{ backgroundColor: activeTheme.primary }}
                                className="h-9 px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Đã xem bản mới</span>
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            <div className="space-y-1">
                              <div className="text-xs font-medium text-slate-500">Phiên bản đang chạy</div>
                              <div className="text-sm font-bold text-slate-900 tabular-nums">
                                Core {versionInfo?.latestCoreVer || 'v1.2.0'}
                                {industryId !== 'core' ? ` • ${industryName} ${versionInfo?.latestIndVer || ''}` : ''}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {versionInfo?.latestRelease?.releasedAtLabel
                                  ? `Phát hành: ${versionInfo.latestRelease.releasedAtLabel}`
                                  : 'Tự động đồng bộ mới nhất • Giữ nguyên 100% dữ liệu cũ'}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <div className="text-xs font-medium text-slate-500">Trạng thái phát hành</div>
                              <div className="flex items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 text-sm font-bold ${versionInfo?.hasUpdate ? 'text-emerald-700' : 'text-slate-900'}`}>
                                  <span className={`w-2 h-2 rounded-full ${versionInfo?.hasUpdate ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                  {versionInfo?.hasUpdate ? 'Có bản mới' : 'Đã cập nhật'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </section>

                        <section id="sec-profile-notes" className="space-y-2">
                          <div className="text-[13px] font-semibold font-heading text-slate-900">
                            Chi tiết phiên bản{' '}
                            {versionInfo?.latestRelease?.version || (industryId !== 'core' ? versionInfo?.latestIndVer : versionInfo?.latestCoreVer)}
                          </div>
                          <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                            {versionInfo?.latestRelease?.notes ||
                              '• Đồng bộ đăng nhập Hybrid Auth (Số điện thoại hoặc Gmail + Mật khẩu).\n• Bổ sung trang Tài khoản của tôi & quản lý thiết bị đăng nhập từ xa.\n• Cải tiến Bảng nhân sự & Cài đặt cửa hàng 3 cột.\n• Bảo toàn 100% đơn hàng, sản phẩm, công nợ và sổ thu chi hiện có.'}
                          </div>
                        </section>
                      </>
                    )}
                  </div>
                )}

                {/* 2. CẤU HÌNH CHUNG */}
                {settingsTab === 'general' && (
                  <div className="space-y-8">
                    <section id="sec-general-store" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Định danh cửa hàng, Tiền tệ &amp; Múi giờ
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Mã cửa hàng</label>
                          <input
                            type="text"
                            value={shopCode}
                            onChange={(e) => setShopCode(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Đơn vị tiền tệ</label>
                          <select
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                          >
                            <option value="VND">VNĐ (Việt Nam Đồng)</option>
                            <option value="USD">USD (Đô la Mỹ)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Múi giờ</label>
                          <select
                            value={timezone}
                            onChange={(e) => setTimezone(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                          >
                            <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh (GMT+7)</option>
                            <option value="Asia/Bangkok">Asia/Bangkok (GMT+7)</option>
                          </select>
                        </div>
                      </div>
                    </section>

                    <section id="sec-general-ops" className="space-y-4">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Vận hành kho, Định lượng BOM &amp; Bán hàng
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-100">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Ngưỡng cảnh báo sắp hết hàng mặc định</label>
                          <input
                            type="number"
                            min="0"
                            value={defaultMinStock}
                            onChange={(e) => setDefaultMinStock(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums text-slate-900 focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Tiền tố mã hóa đơn bán tại quầy</label>
                          <input
                            type="text"
                            maxLength={6}
                            value={orderPrefix}
                            onChange={(e) => setOrderPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                            placeholder="POS"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100">
                        <label className="py-3 flex items-center justify-between gap-4 cursor-pointer">
                          <div>
                            <div className="text-xs font-medium text-slate-900">Tự động trừ nguyên vật liệu theo định lượng (BOM)</div>
                            <div className="text-[11px] text-slate-500">Khi bán món có gắn công thức, hệ thống tự trừ tồn nguyên liệu tương ứng</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={enableBomDeduct}
                            onChange={(e) => setEnableBomDeduct(e.target.checked)}
                            className="w-4 h-4 accent-emerald-600 shrink-0"
                          />
                        </label>
                        <div className="py-3 flex items-center justify-between gap-4">
                          <div>
                            <div className="text-xs font-medium text-slate-900">Hiển thị ảnh sản phẩm trên quầy POS</div>
                            <div className="text-[11px] text-slate-500">Tắt nếu bạn muốn danh sách món gọn hơn trên màn hình nhỏ</div>
                          </div>
                          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPosShowImages(true)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                                posShowImages ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Có ảnh
                            </button>
                            <button
                              type="button"
                              onClick={() => setPosShowImages(false)}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                                !posShowImages ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Không ảnh
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* 3. GIAO DIỆN & CHỦ ĐỀ */}
                {settingsTab === 'theme' && (
                  <div className="space-y-8">
                    <section id="sec-theme-logo" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Logo &amp; Đường dẫn cửa hàng
                      </div>
                      <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
                        <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          <img
                            src={logoUrl || '/assets/logo.jpg'}
                            alt="Logo cửa hàng"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="text-xs font-medium text-slate-700">Ảnh đại diện / Logo in hóa đơn</div>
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
                                  saveShopBrand({ shopName: shopName.trim(), logoUrl: '', themeId }, scope);
                                }}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Gỡ logo</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Định danh đường dẫn (Slug)</label>
                          <input
                            type="text"
                            value={shopSlug}
                            onChange={(e) => setShopSlug(e.target.value)}
                            placeholder="ten-cua-hang"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1">Link đăng nhập riêng cho nhân viên</label>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-mono text-slate-700 flex items-center gap-1.5 truncate">
                              <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{storefrontUrl}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(storefrontUrl).then(() => {
                                  setSlugCopied(true);
                                  setTimeout(() => setSlugCopied(false), 2000);
                                }).catch(() => {});
                              }}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-400" />
                              <span>{slugCopied ? 'Đã chép' : 'Chép link'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </section>

                    <section id="sec-theme-colors" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-[13px] font-semibold font-heading text-slate-900">
                          Bảng màu thương hiệu (Phối 2 màu)
                        </div>
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                          <button
                            type="button"
                            onClick={() => setEditingColorSlot(1)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                              editingColorSlot === 1 ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <span className="w-2.5 h-2.5 rounded-none border border-black/10" style={{ backgroundColor: activeTheme.primary }} />
                            <span>Màu 1 (Chính)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingColorSlot(2)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                              editingColorSlot === 2 ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <span className="w-2.5 h-2.5 rounded-none border border-black/10" style={{ backgroundColor: secondaryTheme.primary }} />
                            <span>Màu 2 (Phối)</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {COLOR_PAIR_PRESETS.map((pair) => {
                          const p1 = getShopTheme(pair.primary).primary;
                          const p2 = getShopTheme(pair.secondary).primary;
                          const activePair = themeId === pair.primary && secondaryThemeId === pair.secondary;
                          return (
                            <button
                              key={pair.id}
                              type="button"
                              onClick={() => handleSelectColorPair(pair)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition ${
                                activePair
                                  ? 'border-emerald-600 bg-emerald-50/60 text-slate-900 font-semibold'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="inline-flex items-center gap-0.5 shrink-0">
                                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: p1 }} />
                                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: p2 }} />
                              </span>
                              <span className="truncate">{pair.name}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                        <div className="inline-flex items-center gap-2 text-xs text-slate-600">
                          <span
                            className="w-5 h-5 rounded-md border border-black/10 shrink-0"
                            style={{ backgroundColor: slotTheme.primary }}
                          />
                          <span>
                            <strong className="text-slate-900">{slotTheme.name}</strong>
                            <span className="text-slate-400 ml-1.5">({currentFamilyObj.name})</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border border-slate-200 bg-white">
                            <span
                              className="w-3.5 h-3.5 rounded-xs border border-black/10 shrink-0"
                              style={{ backgroundColor: slotTheme.primary }}
                            />
                            <input
                              type="text"
                              value={editingColorSlot === 2 ? secondaryHexInput : hexInput}
                              onChange={(e) => handleHexChange(e.target.value)}
                              maxLength={7}
                              placeholder="#059669"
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
                        <div className="pt-3 border-t border-slate-100 space-y-2.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {COLOR_FAMILIES.map((fam) => {
                              const isFamSelected = slotFamily === fam.id;
                              return (
                                <button
                                  key={fam.id}
                                  type="button"
                                  title={fam.name}
                                  onClick={() => {
                                    if (editingColorSlot === 2) setActiveSecondaryFamily(fam.id);
                                    else setActiveColorFamily(fam.id);
                                    const alreadyInFam = fam.shades.some((s) => s.id === slotThemeId);
                                    if (!alreadyInFam && fam.shades[1]) {
                                      handleSelectTheme(fam.shades[1].id, editingColorSlot);
                                    }
                                  }}
                                  className={`w-6 h-6 rounded-md flex items-center justify-center transition ${
                                    isFamSelected ? 'ring-2 ring-offset-1 ring-slate-900 scale-105 z-10' : 'opacity-85 hover:opacity-100'
                                  }`}
                                  style={{ backgroundColor: fam.dot }}
                                />
                              );
                            })}
                          </div>

                          <div className="grid grid-cols-10 gap-1">
                            {currentFamilyObj.shades.map((sh) => {
                              const selected = slotThemeId === sh.id;
                              return (
                                <button
                                  key={sh.id}
                                  type="button"
                                  title={`${sh.name} (${sh.primary.toUpperCase()})`}
                                  onClick={() => handleSelectTheme(sh.id, editingColorSlot)}
                                  className={`h-8 w-full rounded-md transition relative ${
                                    selected
                                      ? 'ring-2 ring-offset-1 ring-slate-900 z-10 scale-[1.04]'
                                      : 'hover:opacity-90'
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
                    </section>

                    <section id="sec-theme-preview" className="space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[13px] font-semibold font-heading text-slate-900">
                          Xem trước đa thành phần
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className="h-8 px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center"
                            style={{ backgroundColor: activeTheme.primary }}
                          >
                            Nút chính (Màu 1)
                          </span>
                          <span
                            className="h-8 px-3 rounded-lg text-xs font-semibold text-white inline-flex items-center"
                            style={{ backgroundColor: secondaryTheme.primary }}
                          >
                            Chi phí (Màu 2)
                          </span>
                          <span
                            className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center border"
                            style={{ backgroundColor: activeTheme.light, color: activeTheme.text, borderColor: activeTheme.border }}
                          >
                            Nhãn nổi bật
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-5 gap-3 items-end h-36 pt-3 border-b border-slate-200 pb-2">
                        {[
                          { label: 'Tổng thu', h: '88%', color: activeTheme.primary, val: '2.32tr' },
                          { label: 'Chuyển khoản', h: '52%', color: activeTheme.primary, val: '800k' },
                          { label: 'Thu khác', h: '40%', color: secondaryTheme.primary, val: '936k' },
                          { label: 'Đã chi', h: '30%', color: secondaryTheme.primary, val: '-420k' },
                          { label: 'Tiền lời', h: '76%', color: activeTheme.text, val: '1.90tr' },
                        ].map((b) => (
                          <div key={b.label} className="flex flex-col items-center justify-end h-full gap-1">
                            <span className="text-[11px] font-bold text-slate-700 tabular-nums">{b.val}</span>
                            <div className="w-full max-w-[32px] rounded-none" style={{ height: b.h, backgroundColor: b.color }} />
                            <span className="text-[11px] text-slate-500 truncate max-w-full">{b.label}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                )}

                {/* 4. THANH TOÁN & MÁY IN */}
                {settingsTab === 'payment' && (
                  <div className="space-y-8">
                    <section id="sec-pay-methods" className="space-y-3 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Phương thức thanh toán tại quầy
                      </div>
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
                                  ? 'border-emerald-600 bg-emerald-50/40 text-slate-900'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              <span className="truncate">{pm.label}</span>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setEnabledPayMethods((prev) => ({ ...(prev || {}), [pm.key]: e.target.checked }))
                                }
                                className="w-4 h-4 accent-emerald-600 shrink-0"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </section>

                    <section id="sec-pay-vietqr" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Tài khoản nhận VietQR &amp; Đầu két tiền mặt
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        <div className="lg:col-span-7 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Ngân hàng nhận QR</label>
                              <BankPicker
                                value={bankBin}
                                onChange={(bin) => {
                                  setBankBin(bin);
                                  try { localStorage.setItem(sk('fdl_pos_bank_bin'), bin); } catch {}
                                  if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ bankBin: bin });
                                }}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Số tài khoản</label>
                              <input
                                type="text"
                                value={bankAcc}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setBankAcc(v);
                                  try { localStorage.setItem(sk('fdl_pos_bank_acc'), v.trim()); } catch {}
                                  if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountNo: v.trim() });
                                }}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Tên chủ tài khoản</label>
                              <input
                                type="text"
                                value={accountName}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  setAccountName(v);
                                  const upper = v.trim().toUpperCase();
                                  try { localStorage.setItem(sk('fdl_pos_bank_name'), upper); } catch {}
                                  if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountName: upper });
                                }}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs uppercase focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Mẫu nội dung chuyển khoản</label>
                              <input
                                type="text"
                                value={transferNoteTemplate}
                                onChange={(e) => setTransferNoteTemplate(e.target.value)}
                                placeholder="{MaDon}"
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Ví MoMo</label>
                              <input
                                type="text"
                                value={momoPhone}
                                onChange={(e) => setMomoPhone(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">Số dư đầu két tiền mặt (đ)</label>
                              <input
                                type="number"
                                min="0"
                                value={openingCashBalance}
                                onChange={(e) => setOpeningCashBalance(e.target.value)}
                                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="lg:col-span-5 text-center space-y-2">
                          <div className="text-xs font-medium text-slate-600">Xem trước mã VietQR</div>
                          {previewQrUrl ? (
                            <div className="p-4 rounded-lg bg-slate-50/70 space-y-2">
                              <div className="mx-auto w-fit p-2 rounded-lg bg-white">
                                <img src={previewQrUrl} alt="VietQR Preview" className="w-36 h-36 object-contain" />
                              </div>
                              <div className="text-xs font-bold text-slate-900 font-mono">{bankAcc}</div>
                              <div className="text-[11px] text-slate-500">{accountName || 'Chưa nhập tên chủ tài khoản'}</div>
                            </div>
                          ) : (
                            <div className="py-10 rounded-lg bg-slate-50/70 text-xs text-slate-400">
                              Nhập số tài khoản để xem trước mã VietQR
                            </div>
                          )}
                        </div>
                      </div>
                    </section>

                    <section id="sec-pay-printer" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Khổ giấy &amp; Chế độ máy in
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-slate-600 mb-1.5">Khổ giấy in mặc định</label>
                          <div className="grid grid-cols-4 rounded-lg bg-slate-100 p-0.5 gap-0.5">
                            {['K58', 'K80', 'A5', 'A4'].map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                onClick={() => {
                                  setPaperSize(sz);
                                  try {
                                    localStorage.setItem(sk('fdl_pos_paper_size'), sz);
                                    localStorage.setItem('fdl_pos_paper_size', sz);
                                  } catch {}
                                }}
                                className={`h-8 rounded-md text-xs font-bold transition ${
                                  paperSize === sz ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {sz}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-600 mb-1.5">Số liên in mỗi đơn</label>
                          <select
                            value={String(printCopies)}
                            onChange={(e) => setPrintCopies(Number(e.target.value) || 1)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
                          >
                            <option value="1">1 liên</option>
                            <option value="2">2 liên</option>
                            <option value="3">3 liên</option>
                          </select>
                        </div>
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={thermalBold}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setThermalBold(checked);
                            try { localStorage.setItem('fdl_pos_thermal_bw', checked ? '1' : '0'); } catch {}
                          }}
                          className="w-4 h-4 accent-emerald-600"
                        />
                        <span>In nét đậm tối ưu cho máy in nhiệt K58 / K80</span>
                      </label>
                    </section>

                    <section id="sec-pay-invoice" className="space-y-4">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="text-[13px] font-semibold font-heading text-slate-900">
                          Nội dung hiển thị trên hóa đơn &amp; In thử
                        </div>
                        <button
                          type="button"
                          onClick={() => setTestPrintOrder(sampleTestReceiptOrder)}
                          style={{ backgroundColor: activeTheme.primary }}
                          className="h-9 px-3.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>In thử</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {[
                          { key: 'showLogo', label: 'Hiện Logo' },
                          { key: 'showQr', label: 'Hiện mã VietQR' },
                          { key: 'showAddress', label: 'Địa chỉ & SĐT' },
                          { key: 'showCashier', label: 'Tên thu ngân' },
                          { key: 'showNote', label: 'Ghi chú đơn' },
                        ].map((tg) => (
                          <label key={tg.key} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer py-1">
                            <input
                              type="checkbox"
                              checked={invoiceToggles?.[tg.key] !== false}
                              onChange={(e) =>
                                setInvoiceToggles((prev) => ({ ...(prev || {}), [tg.key]: e.target.checked }))
                              }
                              className="w-4 h-4 accent-emerald-600"
                            />
                            <span>{tg.label}</span>
                          </label>
                        ))}
                      </div>

                      <div className="max-w-sm text-[11px] text-slate-600 space-y-2 py-4 bg-slate-50/70 px-4 border-t border-b border-slate-200">
                        <div className="text-center space-y-0.5 pb-2.5 border-b border-dotted border-slate-300">
                          <div className="text-xs font-extrabold uppercase text-slate-900">{shopName || 'CỬA HÀNG CỦA TÔI'}</div>
                          {invoiceToggles?.showAddress !== false && shopPhone && <div className="text-[11px]">Hotline: {shopPhone}</div>}
                          {invoiceToggles?.showAddress !== false && shopAddress && <div className="text-[11px]">{shopAddress}</div>}
                          <div className="text-[11px] font-mono text-slate-400 pt-0.5">
                            HÓA ĐƠN BÁN LẺ • {(orderPrefix || 'POS')}-910008
                          </div>
                        </div>
                        <div className="space-y-1 py-1 text-[11px]">
                          <div className="flex justify-between"><span>2x Sản phẩm mẫu A</span><span className="font-mono font-semibold text-slate-800">90.000 đ</span></div>
                          <div className="flex justify-between"><span>1x Sản phẩm mẫu B</span><span className="font-mono font-semibold text-slate-800">25.000 đ</span></div>
                        </div>
                        <div className="flex justify-between items-center pt-2 border-t border-slate-200 font-bold text-slate-900">
                          <span>TỔNG THANH TOÁN</span>
                          <span className="text-sm font-mono" style={{ color: activeTheme.text }}>115.000 đ</span>
                        </div>
                        <div className="pt-2 border-t border-dotted border-slate-300 text-center text-[11px] italic text-slate-500">
                          {receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!'}
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* 5. DANH MỤC CHUẨN HÓA (3 nhóm phẳng, không sub-tab lồng) */}
                {settingsTab === 'catalogs' && (
                  <div className="space-y-8">
                    <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                      <span className="text-xs text-slate-500">Tùy chỉnh danh mục theo ngành hàng của bạn</span>
                      <button
                        type="button"
                        onClick={() => onUpdateCatalogs?.(getDefaultCatalogs(industryId, workspace))}
                        className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        Khôi phục mặc định
                      </button>
                    </div>

                    {/* Nhóm 1: Danh mục & Đơn vị hàng hóa */}
                    <section id="sec-cat-products" className="space-y-5 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        1. Danh mục &amp; Đơn vị hàng hóa
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                        <div className="space-y-3">
                          <div className="text-xs font-semibold text-slate-700">Nhóm / Danh mục sản phẩm</div>
                          <div className="flex flex-wrap gap-1.5">
                            {safeCatalogs.productCategories.map((cat) => (
                              <span key={cat} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700">
                                <span>{cat}</span>
                                {safeCatalogs.productCategories.length > 1 && (
                                  <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, productCategories: safeCatalogs.productCategories.filter((x) => x !== cat) })} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                )}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <input type="text" value={newProdCat} onChange={(e) => setNewProdCat(e.target.value)} placeholder="Thêm nhóm sản phẩm" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                            <button type="button" onClick={() => { const v = newProdCat.trim(); if (!v || safeCatalogs.productCategories.includes(v)) return; onUpdateCatalogs?.({ ...safeCatalogs, productCategories: [...safeCatalogs.productCategories, v] }); setNewProdCat(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="text-xs font-semibold text-slate-700">Đơn vị tính (ĐVT)</div>
                          <div className="flex flex-wrap gap-1.5">
                            {safeCatalogs.units.map((u) => (
                              <span key={u} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700">
                                <span>{u}</span>
                                {safeCatalogs.units.length > 1 && (
                                  <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, units: safeCatalogs.units.filter((x) => x !== u) })} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                )}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <input type="text" value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="Thêm đơn vị tính" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                            <button type="button" onClick={() => { const v = newUnit.trim(); if (!v || safeCatalogs.units.includes(v)) return; onUpdateCatalogs?.({ ...safeCatalogs, units: [...safeCatalogs.units, v] }); setNewUnit(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Nhóm 2: Khoản mục Thu – Chi & Chi phí */}
                    <section id="sec-cat-finance" className="space-y-5 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        2. Khoản mục Thu – Chi &amp; Chi phí
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                        <div className="lg:col-span-7 space-y-3">
                          <div className="text-xs font-semibold text-slate-700">Danh mục chi phí (Định phí / Biến phí)</div>
                          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                            {safeCatalogs.expenseCategories.map((exp) => (
                              <div key={exp.id} className="py-2 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className={`w-2 h-2 rounded-full shrink-0 ${exp.color || 'bg-slate-400'}`} />
                                  <span className="text-xs font-medium text-slate-900 truncate">{exp.name}</span>
                                </div>
                                <div className="flex items-center gap-3 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = safeCatalogs.expenseCategories.map((x) =>
                                        x.id === exp.id ? { ...x, kind: x.kind === 'fixed' ? 'variable' : 'fixed' } : x
                                      );
                                      onUpdateCatalogs?.({ ...safeCatalogs, expenseCategories: next });
                                    }}
                                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 hover:text-slate-900"
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full ${exp.kind === 'fixed' ? 'bg-indigo-500' : 'bg-amber-500'}`} />
                                    <span>{exp.kind === 'fixed' ? 'Định phí' : 'Biến phí'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = safeCatalogs.expenseCategories.filter((x) => x.id !== exp.id);
                                      onUpdateCatalogs?.({ ...safeCatalogs, expenseCategories: next });
                                    }}
                                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="pt-2 flex items-center gap-2 flex-wrap">
                            <input
                              type="text"
                              value={newExpName}
                              onChange={(e) => setNewExpName(e.target.value)}
                              placeholder="Tên khoản chi"
                              className="flex-1 min-w-[160px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                            />
                            <SaasSelect
                              size="md"
                              accentColor={activeTheme.primary}
                              value={newExpKind}
                              onChange={setNewExpKind}
                              options={[
                                { value: 'variable', label: 'Biến phí' },
                                { value: 'fixed', label: 'Định phí' },
                              ]}
                              className="w-28"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newExpName.trim()) return;
                                const item = {
                                  id: `EXP-${Date.now().toString().slice(-6)}`,
                                  name: newExpName.trim(),
                                  kind: newExpKind,
                                  color: newExpKind === 'fixed' ? 'bg-indigo-500' : 'bg-amber-500',
                                };
                                onUpdateCatalogs?.({
                                  ...safeCatalogs,
                                  expenseCategories: [...safeCatalogs.expenseCategories, item],
                                });
                                setNewExpName('');
                              }}
                              style={{ backgroundColor: activeTheme.primary }}
                              className="h-9 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90"
                            >
                              + Thêm chi phí
                            </button>
                          </div>
                        </div>

                        <div className="lg:col-span-5 space-y-3">
                          <div className="text-xs font-semibold text-slate-700">Nguồn thu khác</div>
                          <div className="flex flex-wrap gap-1.5">
                            {safeCatalogs.incomeSources.map((src) => (
                              <span key={src} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <span>{src}</span>
                                {safeCatalogs.incomeSources.length > 1 && (
                                  <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, incomeSources: safeCatalogs.incomeSources.filter((x) => x !== src) })} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                )}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center gap-2 pt-1">
                            <input type="text" value={newIncomeSrc} onChange={(e) => setNewIncomeSrc(e.target.value)} placeholder="Thêm nguồn thu" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                            <button type="button" onClick={() => { const v = newIncomeSrc.trim(); if (!v || safeCatalogs.incomeSources.includes(v)) return; onUpdateCatalogs?.({ ...safeCatalogs, incomeSources: [...safeCatalogs.incomeSources, v] }); setNewIncomeSrc(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Nhóm 3: Tài khoản Quỹ & Kênh bán hàng */}
                    <section id="sec-cat-channels" className="space-y-5">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        3. Tài khoản Quỹ &amp; Kênh bán hàng
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                        <div className="space-y-3">
                          <div className="text-xs font-semibold text-slate-700">Tài khoản &amp; Quỹ nhận tiền</div>
                          <div className="divide-y divide-slate-100">
                            {safeCatalogs.paymentAccounts.map((acc) => (
                              <div key={acc.id} className="py-2 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-900 flex items-center gap-2">
                                    <span>{acc.label}</span>
                                    {acc.isDefault && (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                        Mặc định
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400 font-mono">
                                    {acc.type === 'cash' ? 'Tiền mặt' : acc.type === 'ewallet' ? 'Ví điện tử' : 'Chuyển khoản'}
                                    {acc.accountNo ? ` • ${acc.accountNo}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {!acc.isDefault && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const next = safeCatalogs.paymentAccounts.map((a) => ({ ...a, isDefault: a.id === acc.id }));
                                        onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: next });
                                      }}
                                      className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                                    >
                                      Đặt mặc định
                                    </button>
                                  )}
                                  {safeCatalogs.paymentAccounts.length > 1 && (
                                    <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: safeCatalogs.paymentAccounts.filter((a) => a.id !== acc.id) })} className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="w-3.5 h-3.5" /></button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="pt-2 flex items-center gap-2 flex-wrap">
                            <input type="text" value={newAccLabel} onChange={(e) => setNewAccLabel(e.target.value)} placeholder="Tên TK / Ví" className="flex-1 min-w-[130px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600" />
                            <SaasSelect size="md" accentColor={activeTheme.primary} value={newAccType} onChange={setNewAccType} options={[{ value: 'bank', label: 'Ngân hàng' }, { value: 'ewallet', label: 'Ví điện tử' }, { value: 'cash', label: 'Tiền mặt' }]} className="w-28" />
                            <input type="text" value={newAccNo} onChange={(e) => setNewAccNo(e.target.value)} placeholder="Số TK" className="w-28 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-emerald-600" />
                            <button type="button" onClick={() => { if (!newAccLabel.trim()) return; const item = { id: `ACC-${Date.now().toString().slice(-6)}`, label: newAccLabel.trim(), type: newAccType, accountNo: newAccNo.trim(), active: true, isDefault: false }; onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: [...safeCatalogs.paymentAccounts, item] }); setNewAccLabel(''); setNewAccNo(''); }} style={{ backgroundColor: activeTheme.primary }} className="h-9 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90">+ Thêm</button>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="space-y-2.5">
                            <div className="text-xs font-semibold text-slate-700">Kênh bán hàng (POS &amp; Online)</div>
                            <div className="flex flex-wrap gap-1.5">
                              {(safeCatalogs.salesChannels || []).map((ch) => (
                                <span key={ch} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700">
                                  <span>{ch}</span>
                                  {(safeCatalogs.salesChannels || []).length > 1 && (
                                    <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, salesChannels: safeCatalogs.salesChannels.filter((x) => x !== ch) })} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                                  )}
                                </span>
                              ))}
                            </div>
                            <div className="flex items-center gap-2">
                              <input type="text" value={newChannel} onChange={(e) => setNewChannel(e.target.value)} placeholder="Thêm kênh bán hàng" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                              <button type="button" onClick={() => { const v = newChannel.trim(); if (!v) return; onUpdateCatalogs?.({ ...safeCatalogs, salesChannels: [...(safeCatalogs.salesChannels || []), v] }); setNewChannel(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                            </div>
                          </div>

                          <div className="space-y-2.5 pt-3 border-t border-slate-100">
                            <div className="text-xs font-semibold text-slate-700">Kho hàng / Chi nhánh</div>
                            <div className="divide-y divide-slate-100">
                              {(safeCatalogs.warehouses || []).map((wh) => (
                                <div key={wh.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                                  <div>
                                    <span className="font-medium text-slate-900">{wh.name}</span>
                                    <span className="ml-2 font-mono text-[11px] text-slate-400">{wh.id}</span>
                                  </div>
                                  {(safeCatalogs.warehouses || []).length > 1 && (
                                    <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, warehouses: safeCatalogs.warehouses.filter((x) => x.id !== wh.id) })} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                                  )}
                                </div>
                              ))}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input type="text" value={newWhName} onChange={(e) => setNewWhName(e.target.value)} placeholder="Tên kho / chi nhánh" className="h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                              <input type="text" value={newWhMgr} onChange={(e) => setNewWhMgr(e.target.value)} placeholder="Người phụ trách" className="h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                              <button type="button" onClick={() => { if (!newWhName.trim()) return; const wh = { id: `KHO-${Date.now().toString().slice(-6)}`, code: `KHO-${(safeCatalogs.warehouses || []).length + 1}`, name: newWhName.trim(), address: newWhAddr.trim(), manager: newWhMgr.trim() }; onUpdateCatalogs?.({ ...safeCatalogs, warehouses: [...(safeCatalogs.warehouses || []), wh] }); setNewWhName(''); setNewWhAddr(''); setNewWhMgr(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm Kho</button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* 6. KHUYẾN MÃI & TÍCH ĐIỂM */}
                {settingsTab === 'promos' && (
                  <div className="space-y-8">
                    <section id="sec-promos-list" className="space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                        <div className="text-xs text-slate-500">Bật/tắt các mức giảm giá cố định hiển thị ngoài quầy POS &amp; Lên đơn</div>
                        <span className="text-[11px] font-mono text-slate-400">DSC-XXXXXX</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                              <th className="py-2.5 px-3 w-12">Bật</th>
                              <th className="py-2.5 px-3">Mã / Tên chương trình</th>
                              <th className="py-2.5 px-3">Áp dụng cho</th>
                              <th className="py-2.5 px-3">Mức giảm</th>
                              <th className="py-2.5 px-3">Đơn tối thiểu</th>
                              <th className="py-2.5 px-3">Hiệu lực / Ghi chú bill</th>
                              <th className="py-2.5 px-3 w-14"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {promotions.map((pr) => (
                              <tr key={pr.id} className={pr.active !== false ? 'bg-white hover:bg-slate-50/70' : 'bg-white opacity-55'}>
                                <td className="py-3 px-3">
                                  <input
                                    type="checkbox"
                                    checked={pr.active !== false}
                                    onChange={() =>
                                      persistPromotions(
                                        promotions.map((x) => (x.id === pr.id ? { ...x, active: x.active === false } : x))
                                      )
                                    }
                                    className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                  />
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold text-slate-900">
                                    {String(pr.label || '').replace(/\s*\(-[\d.,]+[%đd]\)\s*$/i, '').trim() || pr.label}
                                  </div>
                                  <div className="font-mono text-[11px] text-slate-400">{pr.id}</div>
                                </td>
                                <td className="py-3 px-3 text-slate-600">{pr.target || 'Toàn đơn hàng'}</td>
                                <td className="py-3 px-3 font-bold text-emerald-700 tabular-nums">
                                  {pr.type === 'percent' ? `-${pr.val}%` : `-${formatVnd(pr.val)}`}
                                </td>
                                <td className="py-3 px-3 text-slate-600 tabular-nums">
                                  {Number(pr.minOrder) > 0 ? formatVnd(pr.minOrder) : 'Không giới hạn'}
                                </td>
                                <td className="py-3 px-3 text-slate-600">
                                  <div>{pr.reason || '—'}</div>
                                  {(pr.startDate || pr.endDate) && (
                                    <div className="text-[11px] text-slate-400 font-mono">
                                      {pr.startDate || '...'} – {pr.endDate || '...'}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => persistPromotions(promotions.filter((x) => x.id !== pr.id))}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                    title="Xóa chương trình"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    <section id="sec-promos-add" className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">Thêm chính sách chiết khấu</div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Tên chính sách *</label>
                          <input
                            type="text"
                            value={newPromoLabel}
                            onChange={(e) => setNewPromoLabel(e.target.value)}
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Áp dụng cho</label>
                          <SaasSelect
                            size="md"
                            accentColor={activeTheme.primary}
                            value={newPromoTarget}
                            onChange={setNewPromoTarget}
                            options={['Toàn đơn hàng', 'Khách VIP / Sỉ', 'Theo Nhóm SP', 'Theo Kênh bán']}
                            className="w-full"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Kiểu &amp; Giá trị *</label>
                          <div className="flex gap-1.5">
                            <SaasSelect
                              size="md"
                              accentColor={activeTheme.primary}
                              value={newPromoType}
                              onChange={setNewPromoType}
                              options={[
                                { value: 'percent', label: '%' },
                                { value: 'amount', label: 'đ' },
                              ]}
                              className="w-16 shrink-0"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              value={newPromoVal}
                              onChange={(e) => setNewPromoVal(e.target.value.replace(/[^\d]/g, ''))}
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums focus:outline-none focus:border-emerald-600"
                            />
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Đơn tối thiểu (đ)</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={newPromoMinOrder}
                            onChange={(e) => setNewPromoMinOrder(e.target.value.replace(/[^\d]/g, ''))}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">Ghi chú in bill</label>
                          <input
                            type="text"
                            value={newPromoReason}
                            onChange={(e) => setNewPromoReason(e.target.value)}
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div className="sm:col-span-1">
                          <button
                            type="button"
                            onClick={handleAddPromo}
                            style={{ backgroundColor: activeTheme.primary }}
                            className="w-full h-9 px-2 rounded-lg text-white text-xs font-semibold hover:opacity-90 transition"
                          >
                            + Thêm
                          </button>
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* 7. PHÂN QUYỀN & BẢO MẬT (NO 4-digit PIN, NO duplicate staff table) */}
                {settingsTab === 'security' && (
                  <div className="space-y-8">
                    <section id="sec-sec-staff-cta" className="pb-6 border-b border-slate-100 flex items-center justify-between gap-4 flex-wrap">
                      <div className="space-y-1">
                        <div className="text-[13px] font-semibold font-heading text-slate-900">
                          Tài khoản &amp; Phân quyền nhân sự
                        </div>
                        <div className="text-xs text-slate-500">
                          Thêm nhân viên, cấp SĐT + mật khẩu đăng nhập, khóa hoặc thu hồi quyền tại trang Nhân sự.
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => (onGoHrStaff ? onGoHrStaff() : onNavigateTab?.('hr_staff'))}
                        style={{ backgroundColor: activeTheme.primary }}
                        className="h-9 px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition shrink-0"
                      >
                        <span>Quản lý tài khoản nhân sự</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </section>

                    <section id="sec-sec-matrix" className="space-y-3 pb-8 border-b border-slate-100">
                      <div className="text-[13px] font-semibold font-heading text-slate-900">
                        Ma trận phân quyền chi tiết
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                              <th className="py-2 pr-3">Quyền thao tác</th>
                              <th className="py-2 px-3 text-center w-24">Quản lý</th>
                              <th className="py-2 pl-3 text-center w-24">Thu ngân</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {PERMISSION_DEFINITIONS.map((perm) => {
                              const mgrVal = Boolean((rolePermissions?.manager ?? DEFAULT_ROLE_PERMISSIONS.manager)?.[perm.key]);
                              const staffVal = Boolean((rolePermissions?.staff ?? DEFAULT_ROLE_PERMISSIONS.staff)?.[perm.key]);
                              const togglePerm = (rKey, nextVal) => {
                                const base = {
                                  manager: { ...DEFAULT_ROLE_PERMISSIONS.manager, ...(rolePermissions?.manager || {}) },
                                  staff: { ...DEFAULT_ROLE_PERMISSIONS.staff, ...(rolePermissions?.staff || {}) },
                                };
                                base[rKey][perm.key] = nextVal;
                                onUpdateRolePermissions?.(base);
                              };
                              return (
                                <tr key={perm.key} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 pr-3 text-slate-700">{perm.label}</td>
                                  <td className="py-2.5 px-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={mgrVal}
                                      onChange={(e) => togglePerm('manager', e.target.checked)}
                                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                    />
                                  </td>
                                  <td className="py-2.5 pl-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={staffVal}
                                      onChange={(e) => togglePerm('staff', e.target.checked)}
                                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </section>

                    <section id="sec-sec-gps" className="space-y-4 pb-8 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-[13px] font-semibold font-heading text-slate-900">
                          Khóa tọa độ cửa hàng (GPS Geofencing)
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={!!safeSec.requireGpsForStaff}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              onUpdateSecurityConfig?.(
                                { ...safeSec, requireGpsForStaff: checked },
                                checked ? 'Bật khóa định vị GPS tại cửa hàng cho Nhân viên/Quản lý' : 'Tắt khóa định vị GPS tại cửa hàng'
                              );
                            }}
                            className="accent-emerald-600 w-4 h-4 shrink-0"
                          />
                          <span>Bắt buộc đứng trong bán kính cửa hàng</span>
                        </label>
                      </div>

                      <div className="divide-y divide-slate-100">
                        {(safeSec.storeLocations || []).map((loc) => (
                          <div key={loc.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">{loc.name}</div>
                              <div className="text-[11px] font-mono text-slate-500">
                                {Number(loc.lat).toFixed(5)}, {Number(loc.lng).toFixed(5)} &bull; Bán kính {loc.radiusMeters || 150}m
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextLocs = (safeSec.storeLocations || []).filter((x) => x.id !== loc.id);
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
                        {(safeSec.storeLocations || []).length === 0 && (
                          <div className="py-4 text-xs text-slate-400">
                            Chưa gắn tọa độ cửa hàng. Bấm &ldquo;Lấy GPS hiện tại&rdquo; khi đang đứng tại tiệm.
                          </div>
                        )}
                      </div>

                      <div className="pt-2 space-y-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newLocName}
                            onChange={(e) => setNewLocName(e.target.value)}
                            placeholder="Tên chi nhánh / cửa hàng"
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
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
                            className="w-32 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-emerald-600"
                          />
                          <input
                            type="text"
                            value={newLocLng}
                            onChange={(e) => setNewLocLng(e.target.value)}
                            placeholder="Kinh độ"
                            className="w-32 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-emerald-600"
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
                                  setGpsMsg('Không lấy được GPS. Hãy cấp quyền Vị trí trên trình duyệt.');
                                  setGpsLoading(false);
                                },
                                { enableHighAccuracy: true, timeout: 8000 }
                              );
                            }}
                            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                          >
                            {gpsLoading ? 'Đang lấy...' : 'Lấy GPS hiện tại'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const latNum = parseFloat(newLocLat);
                              const lngNum = parseFloat(newLocLng);
                              if (!newLocName.trim() || Number.isNaN(latNum) || Number.isNaN(lngNum)) return;
                              const loc = {
                                id: `LOC-${Date.now().toString().slice(-6)}`,
                                name: newLocName.trim(),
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
                            style={{ backgroundColor: activeTheme.primary }}
                            className="h-9 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90"
                          >
                            + Lưu điểm
                          </button>
                        </div>
                        {gpsMsg && <div className="text-[11px] text-emerald-700 font-medium">{gpsMsg}</div>}
                      </div>
                    </section>

                    <section id="sec-sec-sessions" className="space-y-3 pb-8 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[13px] font-semibold font-heading text-slate-900">
                          Thiết bị đang đăng nhập ({(activeSessions || []).filter((s) => !s.revoked).length})
                        </div>
                        <span className="text-[11px] text-slate-400">Chủ tối đa 2 máy • NV 1 máy/tài khoản</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {(activeSessions || []).filter((s) => !s.revoked).map((sess) => {
                          const isMe = sess.deviceId === currentDeviceId;
                          return (
                            <div key={sess.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-900 flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  <span className="truncate">{sess.deviceLabel || 'Trình duyệt'}</span>
                                  {isMe && <span className="text-[11px] font-semibold text-emerald-700">(Máy này)</span>}
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono truncate">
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
                          <div className="py-3 text-xs text-slate-400">Chưa có thiết bị nào đang hoạt động.</div>
                        )}
                      </div>
                    </section>

                    <section id="sec-sec-demo" className="space-y-2.5">
                      <div className="text-[13px] font-semibold font-heading text-rose-700">Dữ liệu mẫu khởi tạo</div>
                      <div className="text-xs text-slate-500 leading-relaxed">
                        Xóa toàn bộ sản phẩm, đơn hàng, sổ quỹ &amp; ca mẫu để bắt đầu nhập dữ liệu thật của tiệm (không xóa dữ liệu bạn tự tạo).
                      </div>
                      <button
                        type="button"
                        disabled={clearingDemo}
                        onClick={() => setConfirmClearDemo(true)}
                        className="h-9 px-3.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{clearingDemo ? 'Đang xóa...' : 'Xóa hết dữ liệu mẫu'}</span>
                      </button>
                      {clearedDemoMsg && (
                        <div className="text-xs font-medium text-emerald-700 pt-1">{clearedDemoMsg}</div>
                      )}
                    </section>
                  </div>
                )}

                {/* 8. NHẬT KÝ HỆ THỐNG */}
                {settingsTab === 'logs' && (
                  <div className="space-y-6">
                    <section id="sec-logs-filter" className="pb-3 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                      <div className="text-xs text-slate-500">Ghi nhận tự động mọi thao tác Thêm / Sửa / Xóa / Thiết lập bảo mật</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          type="search"
                          value={auditQuery}
                          onChange={(e) => setAuditQuery(e.target.value)}
                          placeholder="Tìm tài khoản, hành động..."
                          className="h-9 w-52 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                        />
                        <SaasSelect
                          size="md"
                          accentColor={activeTheme.primary}
                          value={auditRoleFilter}
                          onChange={setAuditRoleFilter}
                          options={[
                            { value: 'all', label: 'Tất cả vai trò' },
                            { value: 'owner', label: 'Chủ shop' },
                            { value: 'manager', label: 'Quản lý' },
                            { value: 'staff', label: 'Thu ngân' },
                          ]}
                          className="w-36"
                        />
                      </div>
                    </section>

                    <section id="sec-logs-table" className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                            <th className="py-2.5 pr-3 w-28">Mã Log</th>
                            <th className="py-2.5 px-3 w-36">Thời gian</th>
                            <th className="py-2.5 px-3 w-48">Tài khoản</th>
                            <th className="py-2.5 px-3 w-28">Vai trò</th>
                            <th className="py-2.5 px-3 w-36">Phân hệ</th>
                            <th className="py-2.5 pl-3">Chi tiết thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredAuditLogs.slice(0, 80).map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{log.id}</td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">{log.timeStr}</td>
                              <td className="py-2.5 px-3 text-[11px] font-mono font-medium text-slate-800 truncate max-w-[190px]">
                                {formatUserIdentity(log.actorEmail)}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      log.actorRole === 'owner'
                                        ? 'bg-emerald-500'
                                        : log.actorRole === 'manager'
                                          ? 'bg-indigo-500'
                                          : 'bg-slate-400'
                                    }`}
                                  />
                                  {log.actorRole === 'owner' ? 'Chủ shop' : log.actorRole === 'manager' ? 'Quản lý' : 'Thu ngân'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-700">{log.module}</td>
                              <td className="py-2.5 pl-3 text-slate-800">
                                {log.summary}
                                {log.geoNote && <span className="ml-2 text-[11px] text-slate-400 font-mono">({log.geoNote})</span>}
                              </td>
                            </tr>
                          ))}
                          {filteredAuditLogs.length === 0 && (
                            <tr>
                              <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                                Chưa có nhật ký thao tác nào.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </section>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Column 3 — Right Bookmark TOC */}
      <aside className="hidden xl:block w-52 shrink-0 px-4 py-6 border-l border-slate-100 overflow-y-auto bg-white">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
          Mục lục trang
        </div>
        <div className="space-y-1">
          {tocItems.map((item) => {
            const active = activeAnchorId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpToSection(item.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition ${
                  active
                    ? 'bg-emerald-50 text-[#059669] font-semibold'
                    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </aside>

      {testPrintOrder && (
        <ReceiptModal
          order={testPrintOrder}
          workspace={{
            ...(workspace || {}),
            bankBin,
            accountNo: bankAcc.trim(),
            accountName: accountName.trim().toUpperCase(),
            phone: shopPhone.trim(),
            address: shopAddress.trim(),
          }}
          shopBrand={{
            shopName: shopName.trim() || 'Cửa hàng của tôi',
            logoUrl: invoiceToggles?.showLogo !== false ? logoUrl : '',
            phone: invoiceToggles?.showAddress !== false ? shopPhone.trim() : '',
            address: invoiceToggles?.showAddress !== false ? shopAddress.trim() : '',
            receiptFooter: receiptFooter.trim(),
          }}
          preset={preset}
          onClose={() => setTestPrintOrder(null)}
        />
      )}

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
          } finally {
            setClearingDemo(false);
          }
        }}
      />
    </div>
  );
}
