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
} from 'lucide-react';
import { db } from '../firebase';
import BankPicker from '../components/BankPicker';
import SideDrawer from '../components/SideDrawer';
import SaasSelect from '../components/SaaSSelect';
import { getDefaultCatalogs } from '../services/masterCatalogs';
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
import { buildVietQrUrl, DEFAULT_NAV_ORDER, filterByPeriod, loadPromotions, savePromotions, summarizePeriodFinancials } from '../services/quota';
import EChartBox from '../components/EChartBox';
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
              <div key={item.label} className={`${cardCls} px-3 py-2.5 flex items-start justify-between gap-1.5`}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium text-slate-500 truncate">{item.label}</span>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        item.subHighlight ? 'px-1 rounded' : 'text-slate-400'
                      }`}
                      style={item.subHighlight ? { backgroundColor: activeTheme.light, color: activeTheme.text } : undefined}
                    >
                      {item.sub}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[15px] font-bold tabular-nums whitespace-nowrap" style={{ color: item.color }}>
                    {item.val}
                  </div>
                </div>
                <svg viewBox="0 0 84 24" className="w-12 h-6 shrink-0 self-end overflow-visible">
                  <polyline fill="none" stroke={item.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
                </svg>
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
 * 2. HÀNG SẮP HẾT CẦN NHẬP (Danh sách to, rõ ràng cho người lớn tuổi)
 */
export function LowStockPage({ products = [], onGoInventory }) {
  const lowItems = useMemo(
    () =>
      products
        .filter((p) => Number(p.stock ?? 0) <= 5)
        .sort((a, b) => Number(a.stock ?? 0) - Number(b.stock ?? 0)),
    [products]
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-2.5 min-h-[56px] flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>Hàng sắp hết cần nhập thêm ({lowItems.length})</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tự động lọc những món chỉ còn từ 5 cái trở xuống để cô/chú gọi lấy hàng kịp thời.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoInventory}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
        >
          <span>Mở Kho để nhập thêm</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto p-5">
      {lowItems.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 flex items-center gap-3 text-emerald-800">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
          <div>
            <div className="font-bold text-sm">Kho hàng vẫn còn đầy đủ!</div>
            <div className="text-xs text-emerald-700 mt-0.5">Chưa có món nào dưới 5 sản phẩm.</div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {lowItems.map((item) => {
            const stock = Number(item.stock ?? 0);
            const visual = getProductVisual(item);
            return (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${visual.bg} flex items-center justify-center text-2xl shrink-0 overflow-hidden`}>
                    {item.imageUrl || item.image ? (
                      <img src={item.imageUrl || item.image} alt="" className="w-full h-full object-cover" />
                    ) : (
                      visual.emoji
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {item.displayName || item.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Giá bán: <strong className="text-slate-700">{formatVnd(item.price)}</strong>
                    </div>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <span className={`w-1.5 h-1.5 rounded-full ${stock <= 0 ? 'bg-rose-500' : 'bg-amber-500'}`} />
                    <span className={stock <= 0 ? 'text-rose-700' : 'text-amber-700'}>
                      {stock <= 0 ? 'Đã hết hàng' : `Chỉ còn ${stock}`}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}

/**
 * 3. SỔ KHÁCH QUEN & GHI NỢ (Dễ nhìn, không thuật ngữ CRM)
 */
export function CustomersPage({ user, wsId, isDemoMode, cashbook = [], orders = [], onCollectDebt, onLocalCashbookAdd, onGoCashbook }) {
  const [query, setQuery] = useState('');
  const [ledgerKind, setLedgerKind] = useState('customer'); // 'customer' | 'supplier'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'debt' | 'paid'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [debtPartner, setDebtPartner] = useState('');
  const [debtPhone, setDebtPhone] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtTitle, setDebtTitle] = useState('');
  const [debtKind, setDebtKind] = useState('customer'); // 'customer' | 'supplier'
  const [debtDueDate, setDebtDueDate] = useState('');
  const [debtRefCode, setDebtRefCode] = useState('');
  const [msg, setMsg] = useState('');

  const allRows = useMemo(() => {
    const isSupEntry = (c) =>
      c.debtType === 'supplier' ||
      String(c.id || '').startsWith('SUP-') ||
      String(c.title || '').toLowerCase().includes('nợ ncc');

    const debtRows = (cashbook || [])
      .filter((c) => c.type === 'debt' || ((c.type === 'in' || c.type === 'out') && String(c.title || '').toLowerCase().includes('nợ')))
      .map((c) => {
        const sup = isSupEntry(c);
        return {
          id: c.id || (sup ? 'SUP-000000' : 'DEB-000000'),
          debtType: sup ? 'supplier' : 'customer',
          partner: c.partner || (sup ? 'Nhà cung cấp' : 'Khách lẻ'),
          phone: c.phone || '',
          title: c.title || (sup ? 'Ghi nợ nhập hàng NCC' : 'Ghi nợ tại quầy'),
          date: c.date || '-',
          amount: Number(c.amount) || 0,
          status: c.type === 'debt' ? 'debt' : 'paid',
          raw: c,
        };
      });

    const orderCustRows = (orders || [])
      .filter((o) => o.customerName || o.customerPhone)
      .map((o) => ({
        id: o.id || 'POS-000000',
        debtType: 'customer',
        partner: o.customerName || o.customerPhone || 'Khách quen',
        phone: o.customerPhone || '',
        title: `Mua ${(o.items || []).length} món tại quầy`,
        date: o.dateStr || '-',
        amount: Number(o.total) || 0,
        status: o.paymentMethod === 'debt' ? 'debt' : 'loyal',
        raw: o,
      }));

    return [...debtRows, ...orderCustRows];
  }, [cashbook, orders]);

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
        r.title.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [kindRows, query, statusFilter]);

  const stats = useMemo(() => {
    const custDebts = allRows.filter((r) => r.debtType === 'customer' && r.status === 'debt');
    const supDebts = allRows.filter((r) => r.debtType === 'supplier' && r.status === 'debt');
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

  const handleAddDebt = async (e) => {
    e.preventDefault();
    const amt = Number(String(debtAmount || '').replace(/[^\d]/g, '')) || 0;
    if (!debtPartner.trim() || amt <= 0) return;
    const id = `${debtKind === 'supplier' ? 'SUP' : 'DEB'}-${Date.now().toString().slice(-6)}`;
    const entry = {
      id,
      type: debtKind === 'supplier' ? 'supplier_debt' : 'debt',
      partner: debtPartner.trim(),
      phone: debtPhone.trim(),
      title: debtTitle.trim() || (debtKind === 'supplier' ? 'Ghi nợ nhập hàng NCC' : 'Ghi nợ khách quen'),
      dueDate: debtDueDate,
      refCode: debtRefCode.trim(),
      amount: amt,
      date: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
    };
    onLocalCashbookAdd?.(entry);
    if (!isDemoMode && wsId && user?.uid) {
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id), {
        ...entry,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
    setDebtPartner('');
    setDebtPhone('');
    setDebtAmount('');
    setDebtTitle('');
    setDebtDueDate('');
    setDebtRefCode('');
    setDrawerOpen(false);
    setMsg(`Đã tạo phiếu nợ ${id} cho ${entry.partner}.`);
    setTimeout(() => setMsg(''), 3000);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap flex-1 min-w-0">
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5 h-9">
            <button
              type="button"
              onClick={() => setLedgerKind('customer')}
                  className={`h-7 px-2.5 rounded-md text-xs font-semibold transition ${
                    ledgerKind === 'customer' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Khách nợ ({stats.debtCount})
                </button>
                <button
                  type="button"
                  onClick={() => setLedgerKind('supplier')}
                  className={`h-7 px-2.5 rounded-md text-xs font-semibold transition ${
                    ledgerKind === 'supplier' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Nợ NCC ({stats.supDebtCount})
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {[
                  { id: 'all', label: `Tất cả (${kindRows.length})` },
                  { id: 'debt', label: 'Đang nợ' },
                  { id: 'paid', label: ledgerKind === 'supplier' ? 'Đã trả NCC' : 'Đã thu / Khách quen' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={`h-9 px-3 rounded-lg text-xs font-medium border transition ${
                      statusFilter === f.id
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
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
            onClick={() => setDrawerOpen(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ghi nợ mới</span>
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
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Khách hàng</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Ngày ghi</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Nội dung</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Số tiền</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right w-28">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr
                key={`${r.id}-${idx}`}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                  {r.id}
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                  <div>{r.partner}</div>
                  {r.phone && <div className="text-[11px] font-normal text-slate-400">{r.phone}</div>}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">{r.date}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{r.title}</td>
                <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        r.status === 'debt' ? 'bg-rose-500' : r.status === 'paid' ? 'bg-emerald-500' : 'bg-sky-500'
                      }`}
                    />
                    <span className={r.status === 'debt' ? 'text-rose-700' : 'text-slate-700'}>
                      {r.status === 'debt' ? 'Đang nợ' : r.status === 'paid' ? 'Đã thu nợ' : 'Khách quen'}
                    </span>
                  </span>
                </td>
                <td
                  className={`px-4 py-3 text-right text-xs font-bold tabular-nums whitespace-nowrap ${
                    r.status === 'debt' ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {formatVnd(r.amount)}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                      {r.status === 'debt' ? (
                        <button
                          type="button"
                          onClick={() => handleCollect(r)}
                          className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                            r.debtType === 'supplier'
                              ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800'
                              : 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {r.debtType === 'supplier' ? 'Trả nợ NCC' : 'Thu nợ'}
                        </button>
                      ) : (
                    <span className="text-[11px] text-slate-300">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">
                  Không có dữ liệu khách quen hoặc công nợ phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Ghi nhận công nợ khách hàng"
        subtitle="Sinh mã phiếu chuẩn DEB-XXXXXX / SUP-XXXXXX"
        onSubmit={handleAddDebt}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Lưu phiếu nợ
            </button>
          </>
        }
      >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại công nợ</label>
                  <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                    {[
                      { id: 'customer', label: 'Phải thu khách (DEB-)' },
                      { id: 'supplier', label: 'Phải trả NCC (SUP-)' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDebtKind(opt.id)}
                        className={`h-8 rounded-md text-xs font-semibold transition ${
                          debtKind === opt.id ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {debtKind === 'supplier' ? 'Tên Nhà cung cấp / Xưởng *' : 'Tên khách hàng *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={debtPartner}
                    onChange={(e) => setDebtPartner(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
                    <input
                      type="tel"
                      value={debtPhone}
                      onChange={(e) => setDebtPhone(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hạn thanh toán</label>
                    <input
                      type="date"
                      value={debtDueDate}
                      onChange={(e) => setDebtDueDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền ghi nợ (đ) *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={debtAmount ? new Intl.NumberFormat('vi-VN').format(Number(debtAmount) || 0) : ''}
                      onChange={(e) => setDebtAmount(e.target.value.replace(/[^\d]/g, ''))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs text-right font-bold tabular-nums focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mã đơn / Phiếu liên quan</label>
                    <input
                      type="text"
                      value={debtRefCode}
                      onChange={(e) => setDebtRefCode(e.target.value)}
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
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
      </SideDrawer>
    </div>
  );
}

/**
 * 4. TÙY BIẾN GIAO DIỆN (LOGO, MÀU CHỦ ĐẠO), NGÂN HÀNG & MÁY IN
 */
export function SimpleSettingsPage({
  user,
  workspace,
  wsId,
  products = [],
  initialTab = 'brand',
  industryId = 'retail_fnb',
  catalogs,
  onUpdateCatalogs,
  securityConfig,
  auditLogs = [],
  onUpdateSecurityConfig,
  onLogAudit,
  navCatalog = [],
  navPrefs = { order: DEFAULT_NAV_ORDER, hidden: [] },
  hiddenNavSet,
  onUpdateNavPrefs,
  onLocalImageUpdate,
  onWorkspaceUpdate,
  onOpenGuide,
  onOpenFeedback,
  onClearDemoData,
  versionInfo,
  industryName = 'Cửa hàng',
  onApplyUpdate,
}) {
  const initialBrand = useMemo(() => loadShopBrand(), []);
  const [shopName, setShopName] = useState(initialBrand.shopName || workspace?.name || 'Cửa hàng của tôi');
  const [shopTagline, setShopTagline] = useState(initialBrand.tagline || workspace?.tagline || '');
  const [ownerName, setOwnerName] = useState(initialBrand.ownerName || workspace?.ownerName || '');
  const [taxCode, setTaxCode] = useState(initialBrand.taxCode || workspace?.taxCode || '');
  const [fiscalYear, setFiscalYear] = useState(initialBrand.fiscalYear || workspace?.fiscalYear || String(new Date().getFullYear()));
  const [shopPhone, setShopPhone] = useState(initialBrand.phone || workspace?.phone || '');
  const [shopAddress, setShopAddress] = useState(initialBrand.address || workspace?.address || '');
  const [receiptFooter, setReceiptFooter] = useState(initialBrand.receiptFooter || workspace?.receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!');
  const [momoPhone, setMomoPhone] = useState(() => {
    if (workspace?.momoPhone) return workspace.momoPhone;
    try { return localStorage.getItem('fdl_pos_momo_phone') || ''; } catch { return ''; }
  });
  const [openingCashBalance, setOpeningCashBalance] = useState(() => {
    if (workspace?.openingCashBalance !== undefined) return String(workspace.openingCashBalance);
    try { return localStorage.getItem('fdl_pos_opening_cash_bal') || '0'; } catch { return '0'; }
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
  const [catalogSubTab, setCatalogSubTab] = useState('finance'); // 'finance' | 'products' | 'channels' | 'warehouses'
  const [newPayMethod, setNewPayMethod] = useState('');
  const [newChannel, setNewChannel] = useState('');
  const [newWhName, setNewWhName] = useState('');
  const [newWhAddr, setNewWhAddr] = useState('');
  const [newWhMgr, setNewWhMgr] = useState('');
  const [newZaloName, setNewZaloName] = useState('');
  const [newZaloBody, setNewZaloBody] = useState('');
  const [guideSection, setGuideSection] = useState('quickstart'); // 'quickstart' | 'buttons' | 'roles' | 'modules' | 'faq'

  // State cho tab Bảo mật Gmail, GPS Cửa hàng & Nhật ký Hệ thống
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
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffRole, setNewStaffRole] = useState('staff');
  const [newLocName, setNewLocName] = useState('');
  const [newLocLat, setNewLocLat] = useState('');
  const [newLocLng, setNewLocLng] = useState('');
  const [newLocRadius, setNewLocRadius] = useState(150);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsMsg, setGpsMsg] = useState('');
  const [auditRoleFilter, setAuditRoleFilter] = useState('all');
  const [auditQuery, setAuditQuery] = useState('');
  const [showLegacyPin, setShowLegacyPin] = useState(false);

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return (auditLogs || []).filter((l) => {
      const matchRole = auditRoleFilter === 'all' || l.actorRole === auditRoleFilter;
      const matchQ =
        !q ||
        String(l.actorEmail || '').toLowerCase().includes(q) ||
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
      return localStorage.getItem('fdl_pos_bank_bin') || '970422';
    } catch {
      return '970422';
    }
  });
  const [bankAcc, setBankAcc] = useState(() => {
    if (workspace?.accountNo) return workspace.accountNo;
    try {
      return localStorage.getItem('fdl_pos_bank_acc') || '';
    } catch {
      return '';
    }
  });
  const [accountName, setAccountName] = useState(() => {
    if (workspace?.accountName) return workspace.accountName;
    try {
      return localStorage.getItem('fdl_pos_bank_name') || '';
    } catch {
      return '';
    }
  });
  const [paperSize, setPaperSize] = useState(() => {
    try {
      return localStorage.getItem('fdl_pos_paper_size') || 'K80';
    } catch {
      return 'K80';
    }
  });
  const [thermalBold, setThermalBold] = useState(() => {
    try {
      const v = localStorage.getItem('fdl_pos_thermal_bw');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [showColorCustom, setShowColorCustom] = useState(false);
  const [posShowImages, setPosShowImages] = useState(() => loadShopBrand().posShowImages !== false);
  const [ownerPin, setOwnerPin] = useState(() => {
    try { return localStorage.getItem('fdl_pos_owner_pin') || '1234'; } catch { return '1234'; }
  });
  const [managerPin, setManagerPin] = useState(() => {
    try { return localStorage.getItem('fdl_pos_manager_pin') || '2222'; } catch { return '2222'; }
  });
  const [staffPin, setStaffPin] = useState(() => {
    try { return localStorage.getItem('fdl_pos_staff_pin') || '0000'; } catch { return '0000'; }
  });
  const [defaultRole, setDefaultRole] = useState(() => {
    try { return localStorage.getItem('fdl_pos_default_role') || 'owner'; } catch { return 'owner'; }
  });
  const [requirePinOnOpen, setRequirePinOnOpen] = useState(() => {
    try { return localStorage.getItem('fdl_pos_require_pin_on_open') === '1'; } catch { return false; }
  });
  const [saved, setSaved] = useState(false);

  const handleLogoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 180);
      setLogoUrl(dataUrl);
      saveShopBrand({ shopName: shopName.trim(), logoUrl: dataUrl, themeId });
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
      });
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
    });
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
    });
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
        });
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
      });
    }
  };

  const settingsMountedRef = useRef(false);

  const persistAllSettings = () => {
    const cleanShop = shopName.trim() || 'Cửa hàng của tôi';
    const cleanBin = bankBin.trim();
    const cleanAcc = bankAcc.trim();
    const cleanAccName = accountName.trim().toUpperCase();

    saveShopBrand({
      shopName: cleanShop,
      tagline: shopTagline.trim(),
      ownerName: ownerName.trim(),
      taxCode: taxCode.trim(),
      fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
      logoUrl,
      phone: shopPhone.trim(),
      address: shopAddress.trim(),
      receiptFooter: receiptFooter.trim(),
      themeId,
      secondaryThemeId,
      posShowImages,
    });
    try {
      localStorage.setItem('fdl_pos_shop_name', cleanShop);
      localStorage.setItem('fdl_pos_bank_bin', cleanBin);
      localStorage.setItem('fdl_pos_bank_acc', cleanAcc);
      localStorage.setItem('fdl_pos_bank_name', cleanAccName);
      localStorage.setItem('fdl_pos_momo_phone', momoPhone.trim());
      localStorage.setItem('fdl_pos_opening_cash_bal', String(Number(openingCashBalance) || 0));
      localStorage.setItem('fdl_pos_paper_size', paperSize);
      localStorage.setItem('fdl_pos_owner_pin', ownerPin.trim() || '1234');
      localStorage.setItem('fdl_pos_manager_pin', managerPin.trim() || '2222');
      localStorage.setItem('fdl_pos_staff_pin', staffPin.trim() || '0000');
      localStorage.setItem('fdl_pos_default_role', defaultRole);
      localStorage.setItem('fdl_pos_require_pin_on_open', requirePinOnOpen ? '1' : '0');
    } catch {}

    if (typeof onWorkspaceUpdate === 'function') {
      onWorkspaceUpdate({
        shopName: cleanShop,
        name: cleanShop,
        tagline: shopTagline.trim(),
        ownerName: ownerName.trim(),
        taxCode: taxCode.trim(),
        fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
        phone: shopPhone.trim(),
        address: shopAddress.trim(),
        receiptFooter: receiptFooter.trim(),
        bankBin: cleanBin,
        accountNo: cleanAcc,
        accountName: cleanAccName,
        momoPhone: momoPhone.trim(),
        openingCashBalance: Number(openingCashBalance) || 0,
      });
    }

    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId),
        {
          ownerUid: user.uid,
          appId: 'pos',
          name: cleanShop,
          shopName: cleanShop,
          tagline: shopTagline.trim(),
          ownerName: ownerName.trim(),
          taxCode: taxCode.trim(),
          fiscalYear: fiscalYear.trim() || String(new Date().getFullYear()),
          phone: shopPhone.trim(),
          address: shopAddress.trim(),
          receiptFooter: receiptFooter.trim(),
          bankBin: cleanBin,
          accountNo: cleanAcc,
          accountName: cleanAccName,
          momoPhone: momoPhone.trim(),
          openingCashBalance: Number(openingCashBalance) || 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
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
    ownerPin,
    managerPin,
    staffPin,
    defaultRole,
    requirePinOnOpen,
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

  const [settingsTab, setSettingsTab] = useState(initialTab || 'brand'); // 'brand' | 'payment' | 'photos' | 'promos' | 'menu' | 'security'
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

  const settingsNavItems = [
    { id: 'brand', label: 'Thông tin & Thương hiệu', icon: Store },
    { id: 'payment', label: 'Thanh toán & Máy in', icon: CreditCard },
    { id: 'photos', label: 'Ảnh món', count: sellableProducts.length, icon: ImagePlus },
    { id: 'promos', label: 'Chính sách Chiết khấu', count: promotions.filter((p) => p.active !== false).length, icon: Tag },
    { id: 'catalogs', label: 'Danh mục chuẩn hóa', icon: Layers },
    { id: 'menu', label: 'Menu & Sidebar', icon: LayoutList },
    { id: 'security', label: 'Nhân viên & Bảo mật', icon: ShieldCheck },
    { id: 'updates', label: 'Cập nhật & Phiên bản', icon: RefreshCw, hasDot: Boolean(versionInfo?.hasUpdate) },
    { id: 'guide', label: 'Hướng dẫn sử dụng', icon: BookOpen },
  ];
  const activeNavMeta = settingsNavItems.find((t) => t.id === settingsTab) || settingsNavItems[0];

  return (
    <div className="flex h-full min-h-0 w-full flex-col md:flex-row bg-white overflow-hidden">
      {/* Secondary Sidebar (Desktop) */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col justify-between border-r border-slate-200 bg-slate-50/40 p-3">
        <div className="space-y-0.5">
          <div className="px-2.5 pt-1 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Cài đặt cửa hàng
          </div>
          {settingsNavItems.map((t) => {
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
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition ${
                  active
                    ? 'font-semibold'
                    : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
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

        <div className="pt-3 border-t border-slate-200/70 px-2">
          <div
            className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
              saved ? 'text-emerald-700' : 'text-slate-400'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>{saved ? 'Đã tự động lưu' : 'Tự động lưu'}</span>
          </div>
        </div>
      </aside>

      {/* Main Settings Content Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
        {/* Mobile Tab Strip */}
        <div className="md:hidden border-b border-slate-200 bg-white px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {settingsNavItems.map((t) => {
            const active = settingsTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSettingsTab(t.id)}
                style={active ? { backgroundColor: activeTheme.light, color: activeTheme.text } : undefined}
                className={`h-8 px-2.5 rounded-lg text-xs whitespace-nowrap shrink-0 ${
                  active ? 'font-semibold' : 'font-medium text-slate-600'
                }`}
              >
                {t.label}
                {typeof t.count === 'number' ? ` (${t.count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Clean Section Header */}
        <header className="sticky top-0 z-20 flex-shrink-0 border-b border-slate-200/80 bg-white px-6 py-3 flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-semibold font-heading text-slate-900">{activeNavMeta.label}</h2>
          <div className="flex items-center gap-2.5">
            {photoMsg && (
              <span className="text-xs font-medium text-emerald-700">{photoMsg}</span>
            )}
            <span
              className={`md:hidden inline-flex items-center gap-1.5 text-[11px] font-medium ${
                saved ? 'text-emerald-700' : 'text-slate-400'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>{saved ? 'Đã lưu' : 'Tự động lưu'}</span>
            </span>
          </div>
        </header>

      {/* Single clean Full-Bleed scroll body */}
      <form id="fdl-settings-form" onSubmit={handleSave} className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
        <div className="w-full space-y-5">
          {settingsTab === 'brand' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-5 flex flex-col justify-between">
                <div className="space-y-4 pb-5 border-b border-slate-200/80">
                  <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
                    <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                      <img
                        src={logoUrl || '/assets/logo.jpg'}
                        alt="Logo tiệm"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="text-xs font-medium text-slate-700">Logo cửa hàng</div>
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
                              saveShopBrand({ shopName: shopName.trim(), logoUrl: '', themeId });
                            }}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Mặc định</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Tên cửa hàng</label>
                      <input
                        type="text"
                        value={shopName}
                        onChange={(e) => {
                          const v = e.target.value;
                          setShopName(v);
                          try { localStorage.setItem('fdl_pos_shop_name', v.trim()); } catch {}
                          if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ shopName: v.trim() || 'Cửa hàng của tôi', name: v.trim() || 'Cửa hàng của tôi' });
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Dòng mô tả phụ</label>
                      <input
                        type="text"
                        value={shopTagline}
                        onChange={(e) => setShopTagline(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Chủ sở hữu / Đại diện</label>
                      <input
                        type="text"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Mã số thuế</label>
                      <input
                        type="text"
                        value={taxCode}
                        onChange={(e) => setTaxCode(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Năm tài chính</label>
                      <input
                        type="number"
                        value={fiscalYear}
                        onChange={(e) => setFiscalYear(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-mono text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Hotline</label>
                      <input
                        type="text"
                        value={shopPhone}
                        onChange={(e) => setShopPhone(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Địa chỉ cửa hàng</label>
                      <input
                        type="text"
                        value={shopAddress}
                        onChange={(e) => setShopAddress(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Lời cảm ơn cuối hóa đơn</label>
                    <input
                      type="text"
                      value={receiptFooter}
                      onChange={(e) => setReceiptFooter(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="text-xs font-medium text-slate-700">Hiển thị ảnh món trên POS</div>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPosShowImages(true)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                          posShowImages ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Có ảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => setPosShowImages(false)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                          !posShowImages ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        Không ảnh
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold text-slate-800">Bảng màu thương hiệu (Phối 2 màu)</label>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                      <button
                        type="button"
                        onClick={() => setEditingColorSlot(1)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                          editingColorSlot === 1 ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-none border border-black/10" style={{ backgroundColor: activeTheme.primary }} />
                        <span>Màu 1 (Chính)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingColorSlot(2)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                          editingColorSlot === 2 ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-none border border-black/10" style={{ backgroundColor: secondaryTheme.primary }} />
                        <span>Màu 2 (Phối)</span>
                      </button>
                    </div>
                  </div>

                  {/* Bộ đôi màu gợi ý 1 chạm — lưới gọn 4 cột */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {COLOR_PAIR_PRESETS.map((pair) => {
                      const p1 = getShopTheme(pair.primary).primary;
                      const p2 = getShopTheme(pair.secondary).primary;
                      const activePair = themeId === pair.primary && secondaryThemeId === pair.secondary;
                      return (
                        <button
                          key={pair.id}
                          type="button"
                          onClick={() => handleSelectColorPair(pair)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition truncate ${
                            activePair
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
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

                  {/* Thanh màu đang chọn + HEX + nút mở rộng chi tiết */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <div className="inline-flex items-center gap-2 text-[11px] text-slate-600">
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
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition"
                      >
                        {showColorCustom ? 'Thu gọn bảng màu' : 'Tùy chỉnh sắc độ'}
                      </button>
                    </div>
                  </div>

                  {showColorCustom && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                      <div className="flex items-center gap-1 flex-wrap">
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
                </div>
              </div>

              {/* Live Brand & Bill Header Preview */}
              <div className="lg:col-span-7 lg:border-l lg:border-slate-200 lg:pl-6 space-y-5 flex flex-col min-h-[600px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-800">Xem trước nhận diện 2 màu &amp; đầu bill</div>
                  <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-none" style={{ backgroundColor: activeTheme.primary }} />
                      Màu 1: {activeTheme.name}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-none" style={{ backgroundColor: secondaryTheme.primary }} />
                      Màu 2: {secondaryTheme.name}
                    </span>
                  </div>
                </div>

                {/* Live Topbar & KPI 2-color preview */}
                <div className="space-y-4 pt-1 flex-1 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={logoUrl || '/assets/logo.jpg'}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate">{shopName || 'Cửa hàng của tôi'}</div>
                          <div className="text-[11px] text-slate-500 truncate">{shopAddress || 'Địa chỉ cửa hàng'}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                          style={{ backgroundColor: activeTheme.primary }}
                        >
                          Thu tiền (Màu 1)
                        </span>
                        <span
                          className="px-3 py-1.5 rounded-lg text-[11px] font-bold text-white"
                          style={{ backgroundColor: secondaryTheme.primary }}
                        >
                          Chi phí (Màu 2)
                        </span>
                      </div>
                    </div>

                    {/* Mini 2-color chart bar preview */}
                    <div className="py-3 border-b border-slate-100 space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span>Mô phỏng biểu đồ Thu – Chi – Lời (2 màu)</span>
                        <span className="font-mono text-slate-400">24/02 → 28/02</span>
                      </div>
                      <div className="grid grid-cols-5 gap-3 items-end h-28 pt-3 px-2 bg-slate-50/70">
                        {[
                          { label: 'Tổng thu', h: '88%', color: activeTheme.primary, val: '2.32tr' },
                          { label: 'Chuyển khoản', h: '52%', color: activeTheme.primary, val: '800k' },
                          { label: 'Thu khác', h: '40%', color: secondaryTheme.primary, val: '936k' },
                          { label: 'Đã chi', h: '30%', color: secondaryTheme.primary, val: '-420k' },
                          { label: 'Tiền lời', h: '76%', color: activeTheme.text, val: '1.90tr' },
                        ].map((b) => (
                          <div key={b.label} className="flex flex-col items-center justify-end h-full gap-1">
                            <span className="text-[11px] font-bold text-slate-700 tabular-nums">{b.val}</span>
                            <div className="w-full max-w-[34px] rounded-none" style={{ height: b.h, backgroundColor: b.color }} />
                            <span className="text-[11px] text-slate-500 truncate max-w-full">{b.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Live Receipt Preview */}
                  <div className="text-[11px] text-slate-600 space-y-2 py-5 bg-slate-50/70 px-5 border-t border-slate-200">
                    <div className="text-center space-y-0.5 pb-3 border-b border-dotted border-slate-300">
                      <div className="text-xs font-extrabold uppercase text-slate-900">{shopName || 'CỬA HÀNG CỦA TÔI'}</div>
                      {shopPhone && <div className="text-[11px]">Hotline: {shopPhone}</div>}
                      {shopAddress && <div className="text-[11px]">{shopAddress}</div>}
                      <div className="text-[11px] font-mono text-slate-400 pt-1">HÓA ĐƠN BÁN LẺ • POS-910008</div>
                    </div>
                    <div className="space-y-1 py-1 text-[11px]">
                      <div className="flex justify-between"><span>2x Trà Sữa Trân Châu (Size L)</span><span className="font-mono font-semibold text-slate-800">90.000 đ</span></div>
                      <div className="flex justify-between"><span>1x Bánh Mì Que Bơ Tỏi</span><span className="font-mono font-semibold text-slate-800">25.000 đ</span></div>
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-slate-200 font-bold text-slate-900">
                      <span>TỔNG THANH TOÁN</span>
                      <span className="text-sm font-mono" style={{ color: activeTheme.text }}>115.000 đ</span>
                    </div>
                    <div className="pt-2 border-t border-dotted border-slate-300 text-center text-[11px] italic text-slate-500">
                      {receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            </div>
          )}

          {settingsTab === 'payment' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-5 flex flex-col justify-between">
                <div className="space-y-4 pb-5 border-b border-slate-200/80">
                  <div className="text-[13px] font-semibold font-heading text-slate-900">Tài khoản nhận chuyển khoản VietQR</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Ngân hàng nhận QR</label>
                      <BankPicker
                        value={bankBin}
                        onChange={(bin) => {
                          setBankBin(bin);
                          try { localStorage.setItem('fdl_pos_bank_bin', bin); } catch {}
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
                          try { localStorage.setItem('fdl_pos_bank_acc', v.trim()); } catch {}
                          if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountNo: v.trim() });
                        }}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-mono focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Tên chủ tài khoản</label>
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => {
                        const v = e.target.value;
                        setAccountName(v);
                        const upper = v.trim().toUpperCase();
                        try { localStorage.setItem('fdl_pos_bank_name', upper); } catch {}
                        if (typeof onWorkspaceUpdate === 'function') onWorkspaceUpdate({ accountName: upper });
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] uppercase focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Ví MoMo</label>
                      <input
                        type="text"
                        value={momoPhone}
                        onChange={(e) => setMomoPhone(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-mono focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Số dư đầu két tiền mặt</label>
                      <input
                        type="number"
                        min="0"
                        value={openingCashBalance}
                        onChange={(e) => setOpeningCashBalance(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-mono focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-800">Khổ giấy máy in hóa đơn</label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={thermalBold}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setThermalBold(checked);
                          try { localStorage.setItem('fdl_pos_thermal_bw', checked ? '1' : '0'); } catch {}
                        }}
                        className="accent-emerald-600"
                      />
                      <span>In Nét Đậm Nhiệt</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-4 rounded-lg bg-slate-100 p-0.5 gap-0.5">
                    {['K58', 'K80', 'A5', 'A4'].map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setPaperSize(sz);
                          try { localStorage.setItem('fdl_pos_paper_size', sz); } catch {}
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
              </div>

              <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6 text-center space-y-3">
                <div className="text-xs font-bold text-slate-800">Xem trước mã VietQR</div>
                {previewQrUrl ? (
                  <div className="p-4 rounded-lg bg-slate-50/70 space-y-2">
                    <div className="mx-auto w-fit p-2 rounded-lg bg-white">
                      <img src={previewQrUrl} alt="VietQR Preview" className="w-44 h-44 object-contain" />
                    </div>
                    <div className="text-xs font-bold text-slate-900 font-mono">{bankAcc}</div>
                    <div className="text-[11px] text-slate-500">{accountName || 'Chưa nhập tên chủ tài khoản'}</div>
                  </div>
                ) : (
                  <div className="py-12 rounded-lg bg-slate-50/70 text-xs text-slate-400">
                    Nhập số tài khoản để xem trước mã VietQR
                  </div>
                )}
              </div>
            </div>
            </div>
          )}

          {settingsTab === 'photos' && (
            <div className="w-full space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="relative w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={photoQuery}
                    onChange={(e) => setPhotoQuery(e.target.value)}
                    placeholder="Tìm tên món, mã PRD-..."
                    className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                  {photoQuery && (
                    <button
                      type="button"
                      onClick={() => setPhotoQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRawMaterials}
                    onChange={(e) => setShowRawMaterials(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>Hiện cả nguyên liệu (MAT-)</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                {sellableProducts.map((p) => {
                  const visual = getProductVisual(p);
                  const img = p.imageUrl || p.image || '';
                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col hover:border-slate-300 transition"
                    >
                      <div className={`aspect-square bg-gradient-to-br ${visual.bg} flex items-center justify-center relative overflow-hidden`}>
                        {img ? (
                          <img src={img} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-3xl">{visual.emoji}</span>
                        )}
                      </div>
                      <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                            {p.displayName || p.name}
                          </div>
                          <div className="text-[11px] font-bold text-emerald-700 tabular-nums mt-0.5">
                            {formatVnd(p.price)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <label className="flex-1 inline-flex items-center justify-center gap-1 h-7 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer">
                            <ImagePlus className="w-3 h-3 text-slate-500" />
                            <span>{photoBusyId === p.id ? 'Đang lưu...' : img ? 'Đổi ảnh' : 'Tải ảnh'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUpdateProductImage(p, f);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {img && (
                            <button
                              type="button"
                              onClick={() => handleUpdateProductImage(p, null)}
                              className="h-7 px-2 rounded-lg text-rose-600 hover:bg-rose-50"
                              title="Gỡ ảnh"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {sellableProducts.length === 0 && (
                <div className="py-12 text-center text-xs text-slate-400">
                  Không có sản phẩm nào phù hợp.
                </div>
              )}
            </div>
          )}

          {settingsTab === 'promos' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <div className="text-[13px] font-semibold font-heading text-slate-900">Chính sách Chiết khấu &amp; Khuyến mãi</div>
                <span className="text-[11px] font-mono text-slate-400">DSC-XXXXXX</span>
              </div>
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
                        <div className="font-semibold text-slate-900">{pr.label}</div>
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
                            {pr.startDate || '...'} → {pr.endDate || '...'}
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

              <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tên chính sách chiết khấu *</label>
                  <input
                    type="text"
                    value={newPromoLabel}
                    onChange={(e) => setNewPromoLabel(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Áp dụng cho</label>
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
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kiểu &amp; Giá trị *</label>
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
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Đơn tối thiểu (đ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={newPromoMinOrder}
                    onChange={(e) => setNewPromoMinOrder(e.target.value.replace(/[^\d]/g, ''))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Ghi chú in bill</label>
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
            </div>
          )}

          {settingsTab === 'catalogs' && (
            <div className="w-full space-y-5">
              <div className="flex items-center justify-between gap-3 flex-wrap pb-3 border-b border-slate-200/80">
                <div className="text-[13px] font-semibold font-heading text-slate-900">Danh mục Chuẩn hóa</div>
                <button
                  type="button"
                  onClick={() => onUpdateCatalogs?.(getDefaultCatalogs(industryId, workspace))}
                  className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  Khôi phục mặc định
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Cột trái: Danh mục Chi phí + Tài khoản Thu / Quỹ */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="pb-6 border-b border-slate-200">
                    <div className="pb-2 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div className="text-xs font-bold font-heading text-slate-900">1. Danh mục Chi phí</div>
                    </div>
                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {safeCatalogs.expenseCategories.map((exp) => (
                        <div key={exp.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${exp.color || 'bg-slate-400'}`} />
                            <span className="text-xs font-semibold text-slate-900 truncate">{exp.name}</span>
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
                              title="Bấm để đổi giữa Định phí và Biến phí"
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 hover:text-slate-900 transition"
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
                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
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

                  <div>
                    <div className="pb-2 border-b border-slate-200">
                      <div className="text-xs font-bold font-heading text-slate-900">2. Tài khoản &amp; Quỹ nhận tiền</div>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {safeCatalogs.paymentAccounts.map((acc) => (
                        <div key={acc.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 flex items-center gap-2.5">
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
                                  const next = safeCatalogs.paymentAccounts.map((a) => ({
                                    ...a,
                                    isDefault: a.id === acc.id,
                                  }));
                                  onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: next });
                                }}
                                className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                              >
                                Đặt mặc định
                              </button>
                            )}
                            {safeCatalogs.paymentAccounts.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const next = safeCatalogs.paymentAccounts.filter((a) => a.id !== acc.id);
                                  onUpdateCatalogs?.({ ...safeCatalogs, paymentAccounts: next });
                                }}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                      <input
                        type="text"
                        value={newAccLabel}
                        onChange={(e) => setNewAccLabel(e.target.value)}
                        placeholder="Tên TK / Ví"
                        className="flex-1 min-w-[150px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <SaasSelect
                        size="md"
                        accentColor={activeTheme.primary}
                        value={newAccType}
                        onChange={setNewAccType}
                        options={[
                          { value: 'bank', label: 'Ngân hàng' },
                          { value: 'ewallet', label: 'Ví điện tử' },
                          { value: 'cash', label: 'Tiền mặt' },
                        ]}
                        className="w-32"
                      />
                      <input
                        type="text"
                        value={newAccNo}
                        onChange={(e) => setNewAccNo(e.target.value)}
                        placeholder="Số TK"
                        className="w-36 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newAccLabel.trim()) return;
                          const item = {
                            id: `ACC-${Date.now().toString().slice(-6)}`,
                            label: newAccLabel.trim(),
                            type: newAccType,
                            accountNo: newAccNo.trim(),
                            active: true,
                            isDefault: false,
                          };
                          onUpdateCatalogs?.({
                            ...safeCatalogs,
                            paymentAccounts: [...safeCatalogs.paymentAccounts, item],
                          });
                          setNewAccLabel('');
                          setNewAccNo('');
                        }}
                        style={{ backgroundColor: activeTheme.primary }}
                        className="h-9 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90"
                      >
                        + Thêm TK
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cột phải: Danh mục Sản phẩm, Đơn vị tính, Nguồn thu khác */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="pb-5 border-b border-slate-200 space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">3. Danh mục Sản phẩm</div>
                    <div className="flex flex-wrap gap-1.5">
                      {safeCatalogs.productCategories.map((cat) => (
                        <span
                          key={cat}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700"
                        >
                          <span>{cat}</span>
                          {safeCatalogs.productCategories.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCatalogs?.({
                                  ...safeCatalogs,
                                  productCategories: safeCatalogs.productCategories.filter((x) => x !== cat),
                                })
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newProdCat}
                        onChange={(e) => setNewProdCat(e.target.value)}
                        placeholder="Thêm danh mục SP"
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = newProdCat.trim();
                          if (!v || safeCatalogs.productCategories.includes(v)) return;
                          onUpdateCatalogs?.({
                            ...safeCatalogs,
                            productCategories: [...safeCatalogs.productCategories, v],
                          });
                          setNewProdCat('');
                        }}
                        className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        + Thêm
                      </button>
                    </div>
                  </div>

                  <div className="pb-5 border-b border-slate-200 space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">4. Đơn vị tính</div>
                    <div className="flex flex-wrap gap-1.5">
                      {safeCatalogs.units.map((u) => (
                        <span
                          key={u}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700"
                        >
                          <span>{u}</span>
                          {safeCatalogs.units.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCatalogs?.({
                                  ...safeCatalogs,
                                  units: safeCatalogs.units.filter((x) => x !== u),
                                })
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newUnit}
                        onChange={(e) => setNewUnit(e.target.value)}
                        placeholder="Thêm đơn vị tính"
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = newUnit.trim();
                          if (!v || safeCatalogs.units.includes(v)) return;
                          onUpdateCatalogs?.({
                            ...safeCatalogs,
                            units: [...safeCatalogs.units, v],
                          });
                          setNewUnit('');
                        }}
                        className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        + Thêm
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">5. Nguồn thu khác</div>
                    <div className="flex flex-wrap gap-1.5">
                      {safeCatalogs.incomeSources.map((src) => (
                        <span
                          key={src}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>{src}</span>
                          {safeCatalogs.incomeSources.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateCatalogs?.({
                                  ...safeCatalogs,
                                  incomeSources: safeCatalogs.incomeSources.filter((x) => x !== src),
                                })
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newIncomeSrc}
                        onChange={(e) => setNewIncomeSrc(e.target.value)}
                        placeholder="Thêm nguồn thu"
                        className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = newIncomeSrc.trim();
                          if (!v || safeCatalogs.incomeSources.includes(v)) return;
                          onUpdateCatalogs?.({
                            ...safeCatalogs,
                            incomeSources: [...safeCatalogs.incomeSources, v],
                          });
                          setNewIncomeSrc('');
                        }}
                        className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                      >
                        + Thêm
                      </button>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">6. Hình thức Thanh toán (HTTT)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {(safeCatalogs.paymentMethods || []).map((pm) => (
                        <span key={pm} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs font-medium text-slate-700">
                          <span>{pm}</span>
                          {(safeCatalogs.paymentMethods || []).length > 1 && (
                            <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, paymentMethods: safeCatalogs.paymentMethods.filter((x) => x !== pm) })} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                          )}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input type="text" value={newPayMethod} onChange={(e) => setNewPayMethod(e.target.value)} placeholder="Thêm hình thức thanh toán" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                      <button type="button" onClick={() => { const v = newPayMethod.trim(); if (!v) return; onUpdateCatalogs?.({ ...safeCatalogs, paymentMethods: [...(safeCatalogs.paymentMethods || []), v] }); setNewPayMethod(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">7. Kênh Bán hàng (POS &amp; Online)</div>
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
                    <div className="flex items-center gap-2 pt-1">
                      <input type="text" value={newChannel} onChange={(e) => setNewChannel(e.target.value)} placeholder="Thêm kênh bán hàng" className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                      <button type="button" onClick={() => { const v = newChannel.trim(); if (!v) return; onUpdateCatalogs?.({ ...safeCatalogs, salesChannels: [...(safeCatalogs.salesChannels || []), v] }); setNewChannel(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm</button>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-bold font-heading text-slate-900">8. Kho hàng / Chi nhánh lưu kho</div>
                    <div className="divide-y divide-slate-100">
                      {(safeCatalogs.warehouses || []).map((wh) => (
                        <div key={wh.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-slate-900">{wh.name}</span>
                            <span className="ml-2 font-mono text-[11px] text-slate-400">{wh.id}</span>
                            {(wh.address || wh.manager) && <div className="text-[11px] text-slate-500">{[wh.address, wh.manager].filter(Boolean).join(' • ')}</div>}
                          </div>
                          {(safeCatalogs.warehouses || []).length > 1 && (
                            <button type="button" onClick={() => onUpdateCatalogs?.({ ...safeCatalogs, warehouses: safeCatalogs.warehouses.filter((x) => x.id !== wh.id) })} className="p-1 text-slate-400 hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input type="text" value={newWhName} onChange={(e) => setNewWhName(e.target.value)} placeholder="Tên kho mới" className="h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                      <input type="text" value={newWhMgr} onChange={(e) => setNewWhMgr(e.target.value)} placeholder="Người phụ trách" className="h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-emerald-600" />
                      <button type="button" onClick={() => { if (!newWhName.trim()) return; const wh = { id: `KHO-${Date.now().toString().slice(-6)}`, code: `KHO-${(safeCatalogs.warehouses || []).length + 1}`, name: newWhName.trim(), address: newWhAddr.trim(), manager: newWhMgr.trim() }; onUpdateCatalogs?.({ ...safeCatalogs, warehouses: [...(safeCatalogs.warehouses || []), wh] }); setNewWhName(''); setNewWhAddr(''); setNewWhMgr(''); }} className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">+ Thêm Kho</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'menu' && (
            <div className="w-full space-y-3">
              <div className="pb-3 border-b border-slate-200/80 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-[13px] font-semibold font-heading text-slate-900">Thứ tự &amp; Hiển thị Sidebar</div>
                <button
                  type="button"
                  onClick={() => onUpdateNavPrefs?.({ order: DEFAULT_NAV_ORDER, hidden: [], resetDefault: true })}
                  className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  Khôi phục mặc định
                </button>
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-4 w-14 text-center">STT</th>
                    <th className="py-2.5 px-4">Mục menu</th>
                    <th className="py-2.5 px-4 w-44">Phân nhóm</th>
                    <th className="py-2.5 px-4 w-32 text-center">Sắp xếp</th>
                    <th className="py-2.5 px-4 w-32 text-right">Hiển thị</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {navCatalog.map((item, idx) => {
                    const Icon = item.icon;
                    const isPinned = item.id === 'dashboard';
                    const effectiveHidden = hiddenNavSet || new Set(navPrefs?.hidden || []);
                    const isHidden = !isPinned && effectiveHidden.has(item.id);
                    const orderList = navCatalog.map((x) => x.id);
                    const moveItem = (dir) => {
                      const targetIdx = idx + dir;
                      if (targetIdx < 0 || targetIdx >= orderList.length) return;
                      const nextOrder = [...orderList];
                      const [moved] = nextOrder.splice(idx, 1);
                      nextOrder.splice(targetIdx, 0, moved);
                      onUpdateNavPrefs?.({ ...navPrefs, order: nextOrder, hidden: Array.from(effectiveHidden) });
                    };
                    const toggleHidden = () => {
                      if (isPinned) return;
                      const curHidden = Array.from(effectiveHidden);
                      const nextHidden = curHidden.includes(item.id)
                        ? curHidden.filter((x) => x !== item.id)
                        : [...curHidden, item.id];
                      onUpdateNavPrefs?.({ ...navPrefs, order: orderList, hidden: nextHidden });
                    };
                    return (
                      <tr
                        key={item.id}
                        draggable
                        onDragStart={() => setDragNavId(item.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (!dragNavId || dragNavId === item.id) return;
                          const fromIdx = orderList.indexOf(dragNavId);
                          if (fromIdx < 0) return;
                          const nextOrder = [...orderList];
                          const [moved] = nextOrder.splice(fromIdx, 1);
                          nextOrder.splice(idx, 0, moved);
                          onUpdateNavPrefs?.({ ...navPrefs, order: nextOrder });
                          setDragNavId('');
                        }}
                        className={`cursor-grab active:cursor-grabbing transition ${
                          isHidden ? 'bg-slate-50/80 opacity-60' : 'bg-white hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2.5 px-4 text-center font-mono text-slate-400">
                          <span className="mr-1.5 select-none text-slate-300">⋮⋮</span>{idx + 1}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2.5">
                            {Icon && <Icon className="w-4 h-4 text-slate-500 shrink-0" />}
                            <span className="font-semibold text-slate-900">{item.label}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-[11px] font-medium text-slate-500">{item.group}</td>
                        <td className="py-2.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveItem(-1)}
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 text-xs font-bold text-slate-600"
                              title="Đẩy lên"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={idx === navCatalog.length - 1}
                              onClick={() => moveItem(1)}
                              className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-35 text-xs font-bold text-slate-600"
                              title="Đẩy xuống"
                            >
                              ↓
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              disabled={isPinned}
                              checked={!isHidden}
                              onChange={toggleHidden}
                              className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            />
                            <span>{isPinned ? 'Cố định' : isHidden ? 'Đang ẩn' : 'Hiện'}</span>
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {settingsTab === 'security' && (
            <div className="w-full space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Cột trái: Phân quyền theo Gmail (SaaS chuẩn) */}
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    <div className="pb-2 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
                      <div className="text-xs font-bold font-heading text-slate-900">1. Phân quyền Gmail</div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Chủ tiệm: <span className="font-mono text-slate-900">{safeSec.ownerEmail || user?.email || 'Chưa gắn email'}</span>
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(safeSec.staffMembers || []).map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {m.name || m.email}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">{m.email}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <SaasSelect
                              size="xs"
                              accentColor={activeTheme.primary}
                              value={m.role || 'staff'}
                              onChange={(nextRole) => {
                                const nextMembers = (safeSec.staffMembers || []).map((x) =>
                                  x.id === m.id ? { ...x, role: nextRole } : x
                                );
                                onUpdateSecurityConfig?.(
                                  { ...safeSec, staffMembers: nextMembers },
                                  `Đổi quyền Gmail ${m.email} sang ${nextRole === 'manager' ? 'Quản lý' : 'Thu ngân'}`
                                );
                              }}
                              options={[
                                { value: 'staff', label: 'Thu ngân (POS & Ca)', shortLabel: 'Thu ngân' },
                                { value: 'manager', label: 'Quản lý (Kho & Sổ)', shortLabel: 'Quản lý' },
                              ]}
                              className="w-36"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextMembers = (safeSec.staffMembers || []).filter((x) => x.id !== m.id);
                                onUpdateSecurityConfig?.(
                                  { ...safeSec, staffMembers: nextMembers },
                                  `Thu hồi quyền Gmail ${m.email}`
                                );
                              }}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              title="Xóa tài khoản này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {(safeSec.staffMembers || []).length === 0 && (
                        <div className="py-6 text-center text-xs text-slate-400">
                          Chưa thêm Gmail nhân viên/quản lý. Thêm Gmail bên dưới để cấp quyền truy cập cho từng người.
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2 flex-wrap">
                      <input
                        type="email"
                        value={newStaffEmail}
                        onChange={(e) => setNewStaffEmail(e.target.value)}
                        placeholder="Gmail nhân viên"
                        className="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <input
                        type="text"
                        value={newStaffName}
                        onChange={(e) => setNewStaffName(e.target.value)}
                        placeholder="Tên nhân sự"
                        className="w-32 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                      />
                      <SaasSelect
                        size="md"
                        accentColor={activeTheme.primary}
                        value={newStaffRole}
                        onChange={setNewStaffRole}
                        options={[
                          { value: 'staff', label: 'Thu ngân' },
                          { value: 'manager', label: 'Quản lý' },
                        ]}
                        className="w-32"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const em = newStaffEmail.trim().toLowerCase();
                          if (!em || !em.includes('@')) return;
                          const item = {
                            id: `USR-${Date.now().toString().slice(-6)}`,
                            email: em,
                            name: newStaffName.trim() || em.split('@')[0],
                            role: newStaffRole,
                            active: true,
                          };
                          onUpdateSecurityConfig?.(
                            {
                              ...safeSec,
                              ownerEmail: safeSec.ownerEmail || user?.email || '',
                              staffMembers: [...(safeSec.staffMembers || []), item],
                            },
                            `Cấp quyền ${newStaffRole === 'manager' ? 'Quản lý' : 'Thu ngân'} cho Gmail ${em}`
                          );
                          setNewStaffEmail('');
                          setNewStaffName('');
                        }}
                        style={{ backgroundColor: activeTheme.primary }}
                        className="h-9 px-3 rounded-lg text-white text-xs font-semibold hover:opacity-90"
                      >
                        + Cấp quyền Gmail
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cột phải: Tọa độ Cửa hàng (GPS Geofencing) + Dữ liệu mẫu */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="pb-5 border-b border-slate-200">
                    <div className="pb-2.5 border-b border-slate-200 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold font-heading text-slate-900">2. Tọa độ cửa hàng</div>
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-slate-700">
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
                        <span>Bắt buộc đứng trong bán kính cửa hàng mới được thao tác</span>
                      </label>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(safeSec.storeLocations || []).map((loc) => (
                        <div key={loc.id} className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/60">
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
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      {(safeSec.storeLocations || []).length === 0 && (
                        <div className="py-4 text-center text-[11px] text-slate-400">
                          Chưa gắn tọa độ cửa hàng. Bấm "Lấy GPS hiện tại" khi đang đứng tại tiệm.
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2">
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
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700"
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
                  </div>

                  {/* Dữ liệu mẫu khởi tạo */}
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-rose-700">Dữ liệu mẫu khởi tạo</div>
                    <div className="text-[11px] text-slate-500 leading-relaxed">
                      Xóa toàn bộ sản phẩm, đơn hàng, sổ quỹ &amp; ca mẫu để bắt đầu nhập dữ liệu thật của tiệm (không xóa dữ liệu bạn tự tạo).
                    </div>
                    {!confirmClearDemo ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearDemo(true)}
                        className="h-8 px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 inline-flex items-center gap-1.5 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa hết dữ liệu mẫu</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={clearingDemo}
                          onClick={async () => {
                            setClearingDemo(true);
                            try {
                              await onClearDemoData?.();
                              onLogAudit?.('DELETE', 'Dữ liệu mẫu', 'Xóa toàn bộ dữ liệu mẫu khởi tạo');
                              setClearedDemoMsg('Đã xóa sạch toàn bộ dữ liệu mẫu. Bạn có thể bắt đầu nhập dữ liệu thật.');
                              setConfirmClearDemo(false);
                            } finally {
                              setClearingDemo(false);
                            }
                          }}
                          className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold transition"
                        >
                          {clearingDemo ? 'Đang xóa...' : 'Xác nhận xóa hết'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearDemo(false)}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Hủy
                        </button>
                      </div>
                    )}
                    {clearedDemoMsg && (
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
                        {clearedDemoMsg}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Hàng 2 Full-width: Nhật ký Hệ thống (Audit Log) */}
              <div className="pt-4 border-t border-slate-200">
                <div className="pb-3 flex items-center justify-between gap-3 flex-wrap">
                  <div className="text-xs font-bold font-heading text-slate-900">3. Nhật ký hệ thống</div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="search"
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      placeholder="Tìm email, hành động"
                      className="h-9 w-48 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
                    />
                    <SaasSelect
                      size="md"
                      accentColor={activeTheme.primary}
                      value={auditRoleFilter}
                      onChange={setAuditRoleFilter}
                      options={[
                        { value: 'all', label: 'Tất cả vai trò' },
                        { value: 'owner', label: 'Chủ tiệm' },
                        { value: 'manager', label: 'Quản lý' },
                        { value: 'staff', label: 'Thu ngân' },
                      ]}
                      className="w-36"
                    />
                  </div>
                </div>
                <div className="max-h-72 overflow-auto border-t border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider sticky top-0">
                        <th className="py-2 pr-3 w-28">Mã Log</th>
                        <th className="py-2 px-3 w-36">Thời gian</th>
                        <th className="py-2 px-3 w-48">Tài khoản Gmail</th>
                        <th className="py-2 px-3 w-28">Vai trò</th>
                        <th className="py-2 px-3 w-36">Phân hệ</th>
                        <th className="py-2 pl-3">Chi tiết thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredAuditLogs.slice(0, 50).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{log.id}</td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">{log.timeStr}</td>
                          <td className="py-2 px-3 text-[11px] font-medium text-slate-800 truncate max-w-[190px]">{log.actorEmail}</td>
                          <td className="py-2 px-3">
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
                              {log.actorRole === 'owner' ? 'Chủ tiệm' : log.actorRole === 'manager' ? 'Quản lý' : 'Thu ngân'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-700">{log.module}</td>
                          <td className="py-2 pl-3 text-slate-800">
                            {log.summary}
                            {log.geoNote && <span className="ml-2 text-[11px] text-slate-400 font-mono">({log.geoNote})</span>}
                          </td>
                        </tr>
                      ))}
                      {filteredAuditLogs.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                            Chưa có nhật ký thao tác nào. Mọi chỉnh sửa, thêm/xóa từ lúc này sẽ tự động được ghi lại tại đây.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'updates' && (
            <div className="w-full max-w-3xl space-y-6">
              <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-[13px] font-semibold font-heading text-slate-900">Cập nhật &amp; Phiên bản</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Chỉ hiển thị phiên bản mới nhất. Dữ liệu kinh doanh cũ được giữ nguyên 100% khi cập nhật.
                  </div>
                </div>
                {versionInfo?.hasUpdate ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onApplyUpdate?.();
                      window.location.reload();
                    }}
                    style={{ backgroundColor: activeTheme.primary }}
                    className="h-9 px-4 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 transition"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      Cập nhật lên{' '}
                      {industryId !== 'core' ? versionInfo.latestIndVer : versionInfo.latestCoreVer}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Kiểm tra lại</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Đang sử dụng
                  </div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">
                    Core {versionInfo?.currentCoreVer || 'v1.2.0'}
                    {industryId !== 'core' ? ` • ${industryName} ${versionInfo?.currentIndVer || ''}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {versionInfo?.updatedAtLabel ? `Cập nhật lần cuối: ${versionInfo.updatedAtLabel}` : 'Phiên bản mặc định khi khởi tạo'}
                  </div>
                </div>
                <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Phiên bản mới nhất
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      Core {versionInfo?.latestCoreVer || 'v1.2.0'}
                      {industryId !== 'core' ? ` • ${industryName} ${versionInfo?.latestIndVer || ''}` : ''}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${versionInfo?.hasUpdate ? 'text-emerald-700' : 'text-slate-500'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${versionInfo?.hasUpdate ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      {versionInfo?.hasUpdate ? 'Có bản mới' : 'Đã mới nhất'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {versionInfo?.latestRelease?.releasedAtLabel
                      ? `Phát hành: ${versionInfo.latestRelease.releasedAtLabel}`
                      : 'Đồng bộ từ hệ thống quản trị trung tâm'}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-bold text-slate-900">
                  Có gì mới ở phiên bản{' '}
                  {versionInfo?.latestRelease?.version || (industryId !== 'core' ? versionInfo?.latestIndVer : versionInfo?.latestCoreVer)}
                </div>
                <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50/70 p-4 rounded-lg border border-slate-200/80">
                  {versionInfo?.latestRelease?.notes ||
                    '• Chuẩn hóa toàn bộ giao diện SaaS Full-Bleed, Side Drawer và dropdown.\n• Nâng cấp tạo đơn nhiều sản phẩm, liên kết định lượng kho (BOM) tự động.\n• Bảo toàn 100% đơn hàng, sản phẩm, công nợ và sổ thu chi hiện có.'}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-start gap-2.5 text-[11px] text-slate-600">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Cam kết bảo toàn dữ liệu:</strong> Mọi bản cập nhật đều giữ nguyên toàn bộ đơn hàng, tồn kho, sổ thu chi, công nợ và cấu hình shop hiện tại của bạn. Các trường dữ liệu mới được bổ sung tự động theo chế độ an toàn (<code className="font-mono">merge</code>).
                </div>
              </div>
            </div>
          )}

          {settingsTab === 'guide' && (
            <div className="w-full space-y-5">
              <div className="border-b border-slate-200 flex items-center justify-between gap-4 flex-wrap">
                <div className="text-[13px] font-semibold font-heading text-slate-900 pb-2.5">Hướng dẫn sử dụng</div>
                <div className="flex items-center gap-5 flex-wrap">
                  {[
                    { id: 'quickstart', label: '1. Lộ trình 6 bước (A–Z)' },
                    { id: 'buttons', label: '2. Phân biệt nút nhập liệu' },
                    { id: 'roles', label: '3. Theo 3 Vai trò' },
                    { id: 'modules', label: '4. Chi tiết 10 Phân hệ' },
                    { id: 'faq', label: '5. FAQ xử lý nhanh' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGuideSection(g.id)}
                      style={guideSection === g.id ? { borderColor: activeTheme.primary, color: activeTheme.text } : undefined}
                      className={`pb-2.5 text-xs font-semibold border-b-2 transition ${
                        guideSection === g.id
                          ? ''
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              {guideSection === 'quickstart' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-700 leading-relaxed">
                  <div className="space-y-4">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 1 — Xem thử dữ liệu mẫu rồi Xóa Về Trống</div>
                      <p className="mt-1">Hệ thống nạp sẵn dữ liệu mẫu theo đúng ngành của bạn để trải nghiệm ngay (bán hàng, đối soát COD, biểu đồ Lời/Lỗ, in phiếu). Khi chạy thật: vào <strong>Nhân viên &amp; Bảo mật</strong> → bấm <strong>Xóa hết dữ liệu mẫu</strong> (sạch toàn bộ 8 phân hệ mẫu, giữ nguyên thông tin shop &amp; VietQR).</p>
                    </div>
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 2 — Cài Tên shop, Logo, Phối 2 màu &amp; VietQR</div>
                      <p className="mt-1">Vào tab <strong>Thông tin &amp; Thương hiệu</strong> nhập Tên shop, Hotline, Địa chỉ, MST và chọn cặp 2 màu nhận diện. Sang tab <strong>Thanh toán &amp; Máy in</strong> chọn 1 trong 50+ Ngân hàng VietQR, nhập STK và Tên chủ TK không dấu + chọn khổ giấy (<code>K58 / K80 / A5 / A4</code>).</p>
                    </div>
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 3 — Chuẩn hóa Danh mục &amp; Chính sách Chiết khấu</div>
                      <p className="mt-1">Vào tab <strong>Danh mục chuẩn hóa</strong> kiểm tra Nhóm chi phí (Định phí/Biến phí), Đơn vị tính, Hình thức thanh toán, Kênh bán (Shopee, TikTok, Lazada, Zalo/FB, Sỉ...) và Kho hàng. Nếu có giảm giá cố định, thêm tại tab <strong>Chính sách Chiết khấu</strong>.</p>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 4 — Nhập Sản phẩm, Nguyên liệu &amp; Định lượng (BOM)</div>
                      <p className="mt-1">Vào <strong>Kho hàng &amp; Combo sỉ/lẻ</strong> (hoặc <strong>Kho hàng &amp; Thêm món</strong>): tạo <strong>Thành phẩm (<code>PRD-</code>)</strong>, <strong>Bán thành phẩm (<code>SEM-</code>)</strong> và <strong>Nguyên liệu (<code>MAT-</code>)</strong>. Nếu bán hàng đóng gói/combo/pha chế, bấm <strong>+ Gắn NL</strong> ngay trong Drawer tạo SP để khi bán hệ thống tự động trừ tồn kho từng nguyên liệu; để trống nếu bán trừ thẳng tồn thành phẩm.</p>
                    </div>
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 5 — Cấp quyền Gmail cho Nhân viên &amp; Mở Ca</div>
                      <p className="mt-1">Vào <strong>Nhân viên &amp; Bảo mật</strong> thêm Gmail của Thu ngân / Quản lý (không dùng chung tài khoản). Đầu ngày vào <strong>Mở / Đóng Ca &amp; Checklist</strong> chọn khung giờ ca, khu vực phụ trách, tiền lẻ đầu két và tích Checklist nhận ca.</p>
                    </div>
                    <div className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">Bước 6 — Lên đơn, Đối soát COD &amp; Xem Lời/Lỗ mỗi ngày</div>
                      <p className="mt-1">Lên đơn tại <strong>Lên đơn Online &amp; Sỉ</strong> / <strong>Quầy Thu tiền (POS)</strong> hoặc bấm <strong>+ Tạo đơn nhanh</strong> (nhiều sản phẩm) ở <strong>Đơn hàng &amp; Đối soát COD</strong>. In <strong>Phiếu gửi hàng A6</strong> hoặc <strong>Hóa đơn</strong>, đối soát COD về ví và mở <strong>Báo cáo Lời / Lỗ</strong> để xem lãi ròng thực tế.</p>
                    </div>
                  </div>
                </div>
              )}

              {guideSection === 'buttons' && (
                <div className="divide-y divide-slate-200 text-xs text-slate-700 leading-relaxed">
                  <div className="py-3">
                    <div className="font-bold text-emerald-700">1. Lên đơn Online &amp; Sỉ / Quầy Thu tiền (POS) — Bán hàng &amp; Giữ nhiều đơn</div>
                    <p className="mt-1">Chạm chọn sản phẩm để lên đơn, hỗ trợ <strong>Giữ đơn</strong> (tối đa 10 đơn song song), chọn Kênh bán / ĐVVC / Mã vận đơn / Phí sàn, tạo VietQR động và tự động trừ kho thành phẩm hoặc nguyên liệu BOM. Sinh mã <code>DH-</code> / <code>POS-</code>.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">2. Đơn hàng &amp; Đối soát COD — Tạo đơn nhanh nhiều SP &amp; Đối soát tiền về</div>
                    <p className="mt-1">Bấm <strong>+ Tạo đơn nhanh</strong> để lên đơn nhiều sản phẩm kèm thông tin ĐVVC, phí sàn, ngày COD dự kiến. Tích chọn các đơn đã giao để bấm <strong>Đối soát COD</strong> — hệ thống tự cộng tiền thực nhận (sau phí sàn) vào Sổ Thu – Chi.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">3. Phiếu Nhập / Xuất kho — Biến động kho &amp; Công nợ NCC</div>
                    <p className="mt-1">Dùng <strong>Tạo Phiếu Nhập (<code>STK-</code>)</strong> khi nhập hàng từ NCC/xưởng (tự cộng kho, cập nhật giá vốn &amp; ghi công nợ NCC nếu chọn Ghi nợ). Dùng <strong>Phiếu Xuất / Kiểm kho</strong> để xuất hủy (<code>EXP-</code>) hoặc kiểm kê điều chỉnh tồn thực tế (<code>CHK-</code>).</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">4. Thu – Chi &amp; Chi phí định kỳ — Dòng tiền ngoài đơn hàng</div>
                    <p className="mt-1">Dùng <strong>Ghi Thu / Chi (<code>TXN-</code>)</strong> cho chi phí Ads, đóng gói, điện nước, thu khác (kèm ngày chứng từ, số HĐ). Dùng <strong>Chi phí định kỳ &amp; Lương (<code>REC-</code>)</strong> để khai báo tiền kho/mặt bằng, lương cứng theo chu kỳ và hạch toán hàng loạt cuối tháng.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">5. Công nợ KH &amp; NCC — Theo dõi Phải thu (<code>DEB-</code>) / Phải trả (<code>SUP-</code>)</div>
                    <p className="mt-1">Mọi đơn bán ghi nợ hoặc phiếu nhập nợ NCC tự động đổ về đây. Có thể bấm <strong>+ Ghi nợ mới</strong> (kèm hạn thanh toán, mã phiếu liên quan) và bấm <strong>Thu nợ / Trả nợ</strong> để tất toán trực tiếp vào Sổ Thu – Chi.</p>
                  </div>
                </div>
              )}

              {guideSection === 'roles' && (
                <div className="divide-y divide-slate-200 text-xs text-slate-700 leading-relaxed">
                  <div className="pb-4 space-y-1.5">
                    <div className="font-bold text-slate-900">1. Thu ngân / Nhân viên bán hàng &amp; đóng gói</div>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Đăng nhập bằng Gmail riêng do Chủ shop cấp tại tab <strong>Nhân viên &amp; Bảo mật</strong> (có thể đổi vai trò trong menu Avatar khi test).</li>
                      <li>Đầu ca: Vào <strong>Mở / Đóng Ca &amp; Checklist</strong> chọn khung giờ ca, tiền lẻ đầu két và tích hoàn thành Checklist đầu ca.</li>
                      <li>Trong ca: Lên đơn tại <strong>Lên đơn Online &amp; Sỉ / POS</strong>, giữ nhiều đơn song song, in <strong>Phiếu gửi hàng A6</strong> hoặc <strong>Hóa đơn</strong> (K58/K80/A5/A4).</li>
                      <li>Cuối ca: Đối soát đơn VietQR đã vào tiền, kiểm đếm tiền mặt thực tế trong két để bàn giao.</li>
                    </ul>
                  </div>
                  <div className="py-4 space-y-1.5">
                    <div className="font-bold text-slate-900">2. Quản lý / Trưởng ca &amp; Kho vận</div>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Thiết lập đầu việc <strong>Checklist</strong>, phân lịch ca / OT tuần và duyệt chấm công nhân viên.</li>
                      <li>Kiểm soát <strong>Kho hàng &amp; Định lượng (BOM)</strong>, lập <strong>Phiếu Nhập (STK-) / Xuất (EXP-) / Kiểm kê (CHK-)</strong> khi hàng sắp hết hoặc lệch tồn.</li>
                      <li>Theo dõi <strong>Đơn hàng &amp; Đối soát COD</strong>, xử lý đơn hoàn/quá hạn và chốt ca đối soát lệch két, in <strong>Phiếu Kết Ca</strong>.</li>
                    </ul>
                  </div>
                  <div className="pt-4 space-y-1.5">
                    <div className="font-bold text-slate-900">3. Chủ cửa hàng / Chủ shop</div>
                    <ul className="list-disc pl-4 space-y-1">
                      <li>Toàn quyền xem <strong>Báo cáo Lời / Lỗ</strong>, <strong>Chi phí định kỳ &amp; Lương</strong> và <strong>Công nợ KH &amp; NCC</strong>.</li>
                      <li>Cấu hình tài khoản nhận tiền <strong>VietQR</strong> (50+ ngân hàng), <strong>Danh mục chuẩn hóa</strong>, chính sách <strong>Chiết khấu</strong> và cấp/thu hồi quyền <strong>Gmail nhân viên</strong>.</li>
                      <li>Bật khóa <strong>Tọa độ GPS cửa hàng</strong>, theo dõi <strong>Nhật ký Hệ thống (<code className="font-mono">LOG-XXXXXX</code>)</strong> và chủ động kiểm tra/bấm cập nhật phiên bản mới tại tab <strong>Cập nhật &amp; Phiên bản</strong>.</li>
                    </ul>
                  </div>
                </div>
              )}

              {guideSection === 'modules' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
                  {[
                    ['1. Báo cáo Lời / Lỗ', 'Tính Lãi gộp = Doanh thu − Giá vốn (theo SP hoặc định lượng BOM) − Phí sàn TMĐT, trừ Định phí + Biến phí ra Lãi ròng thực tế & đối soát dòng tiền COD.'],
                    ['2. Trang chủ & Việc hôm nay', 'Tổng hợp 6 KPI quan trọng, tiến độ mục tiêu tháng, định mức tuần, cảnh báo hàng sắp hết và đơn mới lên theo bộ lọc Hôm nay / 7 ngày / Tháng / Khoảng ngày.'],
                    ['3. Lên đơn Online & Sỉ / POS', 'Tìm nhanh theo chữ cái đầu, giữ tối đa 10 đơn song song, gắn kênh bán & ĐVVC, tự động tính phí sàn, tạo VietQR động và in Phiếu gửi hàng A6 / Hóa đơn.'],
                    ['4. Đơn hàng & Đối soát COD', 'Tra cứu đơn, tạo đơn nhanh nhiều sản phẩm, cập nhật trạng thái giao hàng, đối soát hàng loạt tiền COD về ví trừ phí sàn và đồng bộ Sổ Thu – Chi.'],
                    ['5. Mở / Đóng Ca & Checklist', 'Mở ca theo khung giờ & khu vực, tích Checklist đầu/trong/đóng ca, kiểm đếm tiền két cuối ca, chấm công, lịch ca tuần & bảng lương phụ cấp.'],
                    ['6. Kho hàng & Combo sỉ/lẻ (BOM)', 'Quản lý Thành phẩm (PRD-), Bán thành phẩm (SEM-) và Nguyên liệu (MAT-). Gắn định lượng nguyên liệu ngay khi tạo SP để tự động trừ kho khi bán.'],
                    ['7. Phiếu Nhập / Xuất & Kiểm kho', 'Lập Phiếu Nhập (STK-), Phiếu Xuất hủy (EXP-) và Kiểm kê (CHK-). Tự động cộng/trừ tồn kho, cập nhật giá vốn và ghi công nợ NCC nếu chọn Ghi nợ.'],
                    ['8. Thu – Chi & Tiền COD', 'Tách bạch dòng tiền Tiền mặt / Ngân hàng / Ví, ghi nhận nguồn thu, nhóm chi (Định phí/Biến phí), ngày chứng từ, số hóa đơn tham chiếu.'],
                    ['9. Chi phí định kỳ & Lương', 'Khai báo tiền thuê kho/mặt bằng, lương cứng, điện nước, phần mềm theo chu kỳ tháng/tuần/quý và bấm hạch toán hàng loạt vào Sổ Thu – Chi.'],
                    ['10. Công nợ KH/NCC & Cài đặt', 'Theo dõi Phải thu khách (DEB-) & Phải trả NCC (SUP-) kèm hạn thanh toán; tùy biến 2 màu, VietQR, phân quyền Gmail, GPS và Cập nhật phiên bản an toàn.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="pb-3 border-b border-slate-100">
                      <div className="font-bold text-slate-900">{title}</div>
                      <p className="mt-0.5 text-slate-600">{desc}</p>
                    </div>
                  ))}
                </div>
              )}

              {guideSection === 'faq' && (
                <div className="divide-y divide-slate-200 text-xs text-slate-700 leading-relaxed">
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Bán hàng trừ tồn Thành phẩm hay trừ Nguyên liệu tự động thế nào?</div>
                    <p className="mt-1">Nếu sản phẩm <strong>không gắn định lượng</strong>, khi bán hệ thống tự trừ thẳng tồn kho Thành phẩm (<code>PRD-</code>). Nếu sản phẩm có bấm <strong>+ Gắn NL</strong> (Combo / Đồ pha chế), khi bán hệ thống tự động trừ tồn kho từng Nguyên liệu (<code>MAT-</code>) theo đúng định lượng đã khai báo.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Làm sao xóa sạch dữ liệu mẫu ban đầu để nhập dữ liệu thật?</div>
                    <p className="mt-1">Vào tab <strong>Nhân viên &amp; Bảo mật</strong> → bấm <strong>Xóa hết dữ liệu mẫu</strong>. Toàn bộ đơn hàng, sản phẩm, phiếu kho, thu chi, chi phí định kỳ và công nợ mẫu sẽ được dọn sạch mà vẫn giữ nguyên cấu hình shop &amp; ngân hàng của bạn.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Khi hệ thống có phiên bản mới, dữ liệu cũ có bị mất không?</div>
                    <p className="mt-1">Không. Bạn luôn làm việc bình thường; khi có bản mới, mục <strong>Cài đặt → Cập nhật &amp; Phiên bản</strong> sẽ báo chấm xanh và chỉ hiện bản mới nhất kèm ghi chú thay đổi. Bấm cập nhật sẽ giữ nguyên 100% dữ liệu hiện có.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Tồn kho bị sai do bán nhầm hoặc đếm thiếu thì sửa ở đâu?</div>
                    <p className="mt-1">Vào mục <strong>Phiếu Nhập / Xuất kho</strong> → bấm <strong>+ Phiếu Xuất / Kiểm kê</strong> → chọn <strong>Kiểm kê</strong> và nhập số tồn thực tế đếm được. Hệ thống tự tính chênh lệch và cập nhật tồn kho minh bạch.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Làm sao in bill từ điện thoại Android ra máy in nhiệt Bluetooth?</div>
                    <p className="mt-1">Cài ứng dụng <strong>RawBT</strong> trên Android, kết nối máy in Bluetooth K58/K80, sau đó trên Drawer in hóa đơn của app bấm nút <strong>RawBT</strong> hoặc <strong>ESC/POS</strong>.</p>
                  </div>
                  <div className="py-3">
                    <div className="font-bold text-slate-900">Cần hỗ trợ kỹ thuật trực tiếp?</div>
                    <p className="mt-1">Liên hệ Hotline / Zalo hỗ trợ chính thức của FILE ĐI LÀM: <strong className="font-mono text-slate-900">0938.134.576</strong>.</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </form>
      </div>
    </div>
  );
}
