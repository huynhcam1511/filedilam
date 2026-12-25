import React, { useEffect, useMemo, useState } from 'react';
import * as echarts from 'echarts';
import {
  AlertTriangle,
  ArrowRight,
  ShoppingCart,
  Plus,
} from 'lucide-react';
import { getProductVisual, getShopTheme } from '../services/shopTheme';
import { getChannelBrandStyle, getCodStatusInfo } from '../services/industryPresets';
import { buildKpiSparklines, buildTimeSeries, summarizePeriodFinancials } from '../services/quota';
import PeriodFilterBar, { formatPeriodLabel } from '../components/PeriodFilterBar';
import { EXPENSE_GROUPS, classifyExpenseGroup } from './CoreOperationsPages';
import EChartBox from '../components/EChartBox';

export default function DashboardPage({
  brandScopeKey,
  products,
  orders,
  cashbook,
  shopBrand,
  preset,
  period: controlledPeriod,
  isLoading = false,
  onChangePeriod,
  onGoPos,
  onGoInventory,
  onGoCashbook,
  onGoExpenses,
}) {
  const isEcom = preset?.id === 'ecom';
  const [localPeriod, setLocalPeriod] = useState('7d');
  const period = controlledPeriod || localPeriod;
  const setPeriod = onChangePeriod || setLocalPeriod;
  const targetStorageKey = `fdl_pos_targets_v1_${brandScopeKey || preset?.id || 'retail_fnb'}`;
  const [targets, setTargets] = useState(() => {
    const defaults = { today: 500000, '7d': 1500000, month: 6000000, all: 15000000 };
    try {
      const saved = JSON.parse(localStorage.getItem(targetStorageKey) || 'null');
      return saved && typeof saved === 'object' ? { ...defaults, ...saved } : defaults;
    } catch {
      return defaults;
    }
  });
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetInput, setTargetInput] = useState('');
  const activeTheme = getShopTheme(shopBrand?.themeId);
  const secondaryTheme = getShopTheme(shopBrand?.secondaryThemeId || 'amber');
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
  const formatShort = (n) => {
    const val = Number(n) || 0;
    if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
    if (Math.abs(val) >= 1000) return `${Math.round(val / 1000)}k`;
    return `${val}đ`;
  };

  const periodSummary = useMemo(
    () => summarizePeriodFinancials({ orders, cashbook, products, period }),
    [orders, cashbook, products, period]
  );
  const { filteredOrders, filteredCashbook } = periodSummary;

  const kpis = useMemo(() => {
    const {
      orderTotal: orderRevenue,
      extraIn,
      totalOut,
      totalDebt,
      totalIn,
      netCashflow,
      orderCount,
      avgOrder,
      cashOrders: cashTotal,
      qrOrders: qrTotal,
      qrPct,
    } = periodSummary;
    const expenseByGroup = {};
    EXPENSE_GROUPS.forEach((g) => { expenseByGroup[g] = 0; });
    (filteredCashbook || [])
      .filter((c) => c.type === 'out')
      .forEach((c) => {
        const grp = classifyExpenseGroup(c);
        expenseByGroup[grp] = (expenseByGroup[grp] || 0) + (Number(c.amount) || 0);
      });
    const expenseBreakdown = Object.entries(expenseByGroup)
      .filter(([, amt]) => amt > 0)
      .map(([name, value]) => ({ name, value }));

    const lowStockItems = (products || []).filter((p) => Number(p.stock ?? 0) <= 5);

    const soldMap = {};
    (filteredOrders || []).forEach((o) => {
      (o.items || []).forEach((it) => {
        const key = it.name || it.id;
        if (!soldMap[key]) soldMap[key] = { name: key, qty: 0, revenue: 0, price: Number(it.price) || 0 };
        soldMap[key].qty += Number(it.qty) || 0;
        soldMap[key].revenue += (Number(it.price) || 0) * (Number(it.qty) || 0);
      });
    });
    const topProducts = Object.values(soldMap).sort((a, b) => b.revenue - a.revenue).slice(0, 6);

    const heatSlots = ['06–10h', '10–14h', '14–18h', '18–22h'];
    const heatDays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const heatMatrix = [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ];
    (filteredOrders || []).forEach((o, i) => {
      const h = parseInt(String(o.timeStr || '09:00').split(':')[0], 10) || 9;
      const r = h < 10 ? 0 : h < 14 ? 1 : h < 18 ? 2 : 3;
      const c = i % 7;
      heatMatrix[r][c] += 1;
    });
    const heatData = [];
    for (let r = 0; r < heatSlots.length; r++) {
      for (let c = 0; c < heatDays.length; c++) {
        heatData.push([c, r, heatMatrix[r][c]]);
      }
    }
    const maxHeat = Math.max(...heatMatrix.flat(), 1);

    const prodCostMap = {};
    (products || []).forEach((p) => {
      prodCostMap[p.displayName || p.name] = Number(p.cost) || Math.round((Number(p.price) || 0) * 0.45);
    });
    const bubbles = topProducts.map((tp, idx) => {
      const cost = prodCostMap[tp.name] || Math.round(tp.price * 0.45);
      const unitProfit = Math.max(2000, tp.price - cost);
      const marginPct = tp.price > 0 ? Math.max(18, Math.min(82, Math.round(((tp.price - cost) / tp.price) * 100))) : 45;
      // Offset nhẹ nếu trùng tọa độ để bong bóng không đè nhau
      const jitterX = ((idx % 3) - 1) * 0.08;
      return { ...tp, unitProfit, marginPct, plotX: Number((tp.qty + jitterX).toFixed(2)) };
    });

    const activeTarget = Math.max(10000, Number(targets[period]) || 1500000);
    const rawTargetPct = Math.round((totalIn / activeTarget) * 100);
    const targetPct = Math.min(100, rawTargetPct);

    const channelMap = {};
    let pendingCodAmount = 0;
    let shippingCount = 0;
    let platformFeeTotal = 0;
    let codCount = 0;
    (filteredOrders || []).forEach((o) => {
      const ch = o.channel || 'Khác';
      channelMap[ch] = (channelMap[ch] || 0) + (Number(o.total) || 0);
      platformFeeTotal += Number(o.platformFee) || 0;
      if (o.paymentMethod === 'cod') {
        codCount += 1;
        const codInfo = getCodStatusInfo(o);
        if (codInfo.code === 'pending' || codInfo.code === 'overdue') {
          pendingCodAmount += Number(o.total) || 0;
        }
      }
      if (o.shippingStatus === 'shipping' || o.shippingStatus === 'new') {
        shippingCount += 1;
      }
    });
    const channelEntries = Object.entries(channelMap)
      .filter(([, val]) => val > 0)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const codPct = orderCount > 0 ? Math.round((codCount / orderCount) * 100) : 0;

    return {
      totalIn,
      extraIn,
      totalOut,
      expenseBreakdown,
      netCashflow,
      totalDebt,
      orderCount,
      avgOrder,
      lowStockItems,
      cashTotal,
      qrTotal,
      qrPct,
      topProducts,
      heatSlots,
      heatDays,
      heatData,
      maxHeat,
      weeklyTarget: activeTarget,
      targetPct,
      rawTargetPct,
      channelEntries,
      pendingCodAmount,
      shippingCount,
      platformFeeTotal,
      codPct,
    };
  }, [products, filteredOrders, filteredCashbook, targets, period]);

  const periodMeta = useMemo(() => {
    const mm = String(period || '').match(/^(\d{4})-(\d{2})$/);
    if (mm) return { title: `tháng ${mm[2]}/${mm[1]}`, short: `T${mm[2]}/${mm[1]}`, labels: ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'] };
    const cm = String(period || '').match(/^custom:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
    if (cm) return { title: formatPeriodLabel(period), short: 'Kỳ chọn', labels: ['Đầu kỳ', 'Giữa 1', 'Giữa 2', 'Cuối kỳ'] };
    if (period === 'today') return { title: 'hôm nay', short: 'Hôm nay', labels: ['08h', '10h', '12h', '14h', '16h', '18h', '20h'] };
    if (period === 'month') return { title: 'tháng này', short: 'Tháng', labels: ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'] };
    if (period === 'all') return { title: '3 tháng', short: 'Kỳ', labels: ['T12/25', 'T01/26', 'T02/26'] };
    return { title: '7 ngày', short: 'Tuần', labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] };
  }, [period]);

  const chartSeries = useMemo(
    () => buildTimeSeries({ filteredOrders, filteredCashbook, period }),
    [filteredOrders, filteredCashbook, period]
  );

  // 1. ECharts Smooth Area Option
  const areaOption = useMemo(() => ({
    animationDuration: 700,
    animationEasing: 'cubicOut',
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      valueFormatter: (v) => formatVnd(v),
    },
    grid: { top: 18, right: 16, bottom: 24, left: 48 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: chartSeries.map((d) => d.label),
      axisLine: { lineStyle: { color: '#e2e8f0' } },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
      axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v) => formatShort(v) },
    },
    series: [
      {
        name: 'Tổng Thu',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        lineStyle: { width: 2, type: 'dashed', color: secondaryTheme.primary },
        itemStyle: { color: secondaryTheme.primary },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: secondaryTheme.primary + '28' },
            { offset: 1, color: secondaryTheme.primary + '03' },
          ]),
        },
        data: chartSeries.map((d) => d.inc),
      },
      {
        name: 'Tiền Lời',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { width: 2.5, color: activeTheme.primary },
        itemStyle: { color: activeTheme.primary },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: activeTheme.primary + '40' },
            { offset: 1, color: activeTheme.primary + '05' },
          ]),
        },
        data: chartSeries.map((d) => d.net),
      },
    ],
  }), [chartSeries, activeTheme, secondaryTheme]);

  // 2. ECharts Waterfall Option
  const waterfallOption = useMemo(() => {
    const net = Math.max(0, kpis.netCashflow);
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
      },
      grid: { top: 24, right: 14, bottom: 24, left: 48 },
      xAxis: {
        type: 'category',
        data: ['Tổng Thu', 'Chi & Nhập', 'Tiền Lời'],
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#334155', fontSize: 11, fontWeight: 600 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v) => formatShort(v) },
      },
      series: [
        {
          type: 'bar',
          stack: 'wf',
          silent: true,
          itemStyle: { borderColor: 'transparent', color: 'transparent' },
          data: [0, net, 0],
        },
        {
          name: 'Dòng tiền',
          type: 'bar',
          stack: 'wf',
          barWidth: '46%',
          label: {
            show: true,
            position: 'top',
            fontSize: 11,
            fontWeight: 700,
            color: '#0f172a',
            formatter: (p) => (p.dataIndex === 1 ? `-${formatShort(p.value)}` : formatShort(p.value)),
          },
          data: [
            { value: kpis.totalIn, itemStyle: { color: activeTheme.primary, borderRadius: 0 } },
            { value: kpis.totalOut, itemStyle: { color: secondaryTheme.primary, borderRadius: 0 } },
            { value: net, itemStyle: { color: activeTheme.text, borderRadius: 0 } },
          ],
        },
      ],
    };
  }, [kpis, activeTheme, secondaryTheme]);

  // 3. ECharts Treemap Option
  const treemapOption = useMemo(() => ({
    tooltip: {
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (p) => `${p.name}<br/>Doanh thu: <b>${formatVnd(p.value)}</b>`,
    },
    series: [
      {
        type: 'treemap',
        roam: false,
        nodeClick: false,
        breadcrumb: { show: false },
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        label: {
          show: true,
          formatter: (p) => `${p.name}\n${formatShort(p.value)}`,
          fontSize: 11,
          fontWeight: 700,
        },
        itemStyle: { borderColor: '#ffffff', borderWidth: 2, borderRadius: 0 },
        data: kpis.topProducts.map((tp, idx) => {
          const shades = [
            activeTheme.primary,
            secondaryTheme.primary,
            activeTheme.primary + 'cc',
            secondaryTheme.primary + 'cc',
            activeTheme.border,
            secondaryTheme.border,
          ];
          return {
            name: tp.name,
            value: tp.revenue,
            itemStyle: { color: shades[idx] || activeTheme.light },
            label: { color: idx < 4 ? '#ffffff' : activeTheme.text },
          };
        }),
      },
    ],
  }), [kpis.topProducts, activeTheme, secondaryTheme]);

  // 4. ECharts Donut Option
  const donutOption = useMemo(() => ({
    tooltip: {
      trigger: 'item',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (p) => `${p.name}: <b>${formatVnd(p.value)}</b> (${p.percent}%)`,
    },
    series: [
      {
        type: 'pie',
        radius: ['62%', '88%'],
        center: ['50%', '50%'],
        label: {
          show: true,
          position: 'center',
          formatter: `${kpis.qrPct}%\nQR`,
          fontSize: 11,
          fontWeight: 800,
          color: '#0f172a',
        },
        data: [
          { value: kpis.qrTotal, name: 'VietQR', itemStyle: { color: activeTheme.primary } },
          { value: kpis.cashTotal, name: 'Tiền mặt', itemStyle: { color: secondaryTheme.primary } },
        ],
      },
    ],
  }), [kpis, activeTheme, secondaryTheme]);

  // 5. ECharts Heatmap Option
  const heatmapOption = useMemo(() => ({
    tooltip: {
      position: 'top',
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      formatter: (p) => `${kpis.heatDays[p.value[0]]} (${kpis.heatSlots[p.value[1]]}): <b>${p.value[2]} đơn</b>`,
    },
    grid: { top: 4, right: 6, bottom: 20, left: 46 },
    xAxis: {
      type: 'category',
      data: kpis.heatDays,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 10 },
    },
    yAxis: {
      type: 'category',
      data: kpis.heatSlots,
      inverse: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#64748b', fontSize: 10 },
    },
    visualMap: {
      show: false,
      min: 1,
      max: kpis.maxHeat,
      inRange: { color: ['#f1f5f9', activeTheme.border, activeTheme.primary] },
    },
    series: [
      {
        type: 'heatmap',
        data: kpis.heatData,
        label: { show: true, fontSize: 9, fontWeight: 700, color: '#334155' },
        itemStyle: { borderColor: '#ffffff', borderWidth: 2, borderRadius: 0 },
      },
    ],
  }), [kpis, activeTheme]);

  // 6. ECharts Sankey Option (Cân bằng 4 tầng + Bảng màu SaaS dịu mắt, không khối hồng khổng lồ)
  const sankeyOption = useMemo(() => {
    const expColors = {
      'Mặt bằng': '#475569',
      'Nhân viên': '#64748b',
      'Nhập hàng': '#94a3b8',
      'Điện nước': '#cbd5e1',
      'Internet & POS': '#94a3b8',
      'Chi khác': '#cbd5e1',
    };
    const rawExpenses = (kpis.expenseBreakdown || []).filter((e) => e.value > 0);
    const expenseNodes =
      rawExpenses.length > 0
        ? rawExpenses
        : kpis.totalOut > 0
        ? [{ name: 'Chi & Nhập hàng', value: kpis.totalOut }]
        : [];

    const totalExp = expenseNodes.reduce((s, e) => s + e.value, 0);
    const salesSum = (kpis.qrTotal || 0) + (kpis.cashTotal || 0);
    const extraIn = kpis.extraIn || 0;
    const revenueSum = salesSum + extraIn;
    const deficit = Math.max(0, totalExp - revenueSum);
    const profit = Math.max(0, revenueSum - totalExp);

    const nodesMap = new Map();
    const links = [];
    const addNode = (name, color, depth) => {
      if (!nodesMap.has(name)) {
        nodesMap.set(name, {
          name,
          ...(typeof depth === 'number' ? { depth } : {}),
          itemStyle: { color: color || activeTheme.primary, borderRadius: 0 },
        });
      }
    };
    const addLink = (source, target, value) => {
      if (value > 0) links.push({ source, target, value });
    };

    // Cột 0 -> Cột 1 -> Cột 2
    if (salesSum > 0) {
      addNode('Doanh thu bán hàng', activeTheme.primary, 1);
      if (isEcom && kpis.channelEntries?.length > 0) {
        kpis.channelEntries.forEach((ch) => {
          addNode(ch.name, getChannelBrandStyle(ch.name).hex, 0);
          addLink(ch.name, 'Doanh thu bán hàng', ch.value);
        });
      } else {
        if ((kpis.qrTotal || 0) > 0) {
          addNode('VietQR', activeTheme.primary, 0);
          addLink('VietQR', 'Doanh thu bán hàng', kpis.qrTotal);
        }
        if ((kpis.cashTotal || 0) > 0) {
          addNode('Tiền mặt', activeTheme.primary + 'aa', 0);
          addLink('Tiền mặt', 'Doanh thu bán hàng', kpis.cashTotal);
        }
      }
      addNode('Tổng Nguồn Thu', activeTheme.text, 2);
      addLink('Doanh thu bán hàng', 'Tổng Nguồn Thu', salesSum);
    }

    if (extraIn > 0) {
      addNode('Thu ngoài', activeTheme.border, 0);
      addNode('Tổng Nguồn Thu', activeTheme.text, 2);
      addLink('Thu ngoài', 'Tổng Nguồn Thu', extraIn);
    }

    if (revenueSum === 0 && totalExp === 0) {
      addNode('Nguồn thu', activeTheme.primary, 0);
      addNode('Tổng Nguồn Thu', activeTheme.text, 1);
      addNode('Tiền Lời Ròng', activeTheme.primary, 2);
      addLink('Nguồn thu', 'Tổng Nguồn Thu', 1);
      addLink('Tổng Nguồn Thu', 'Tiền Lời Ròng', 1);
    }

    if (totalExp > 0) {
      addNode('Tổng Nguồn Chi', '#64748b', 3);
      if (revenueSum > 0) {
        addLink('Tổng Nguồn Thu', 'Tổng Nguồn Chi', Math.min(revenueSum, totalExp));
      }
      if (deficit > 0) {
        addNode('Quỹ / Vốn lưu động', '#cbd5e1', 2);
        addLink('Quỹ / Vốn lưu động', 'Tổng Nguồn Chi', deficit);
      }
      expenseNodes.forEach((e) => {
        addNode(e.name, expColors[e.name] || '#94a3b8', 4);
        addLink('Tổng Nguồn Chi', e.name, e.value);
      });
    }

    if (profit > 0) {
      addNode('Tiền Lời Ròng', activeTheme.primary, 3);
      addNode('Lợi nhuận giữ lại', '#059669', 4);
      addLink('Tổng Nguồn Thu', 'Tiền Lời Ròng', profit);
      addLink('Tiền Lời Ròng', 'Lợi nhuận giữ lại', profit);
    }

    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        valueFormatter: (v) => formatVnd(v),
      },
      series: [
        {
          type: 'sankey',
          left: 8,
          right: 132,
          top: 12,
          bottom: 12,
          nodeGap: 14,
          nodeWidth: 12,
          draggable: false,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'source', curveness: 0.45, opacity: 0.24 },
          label: { color: '#334155', fontSize: 11, fontWeight: 600 },
          labelLayout: { hideOverlap: true },
          data: Array.from(nodesMap.values()),
          links,
        },
      ],
    };
  }, [kpis, activeTheme]);

  // 8. ECharts Gauge Option
  // 8. ECharts Donut Option (Tiến độ Mục tiêu)
  const gaugeOption = useMemo(() => {
    const doneVal = Math.min(100, Math.max(0, Number(kpis.targetPct) || 0));
    const remainVal = Math.max(0, 100 - doneVal);
    return {
      tooltip: {
        trigger: 'item',
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (p) => `${p.name}: <b>${p.value}%</b>`,
      },
      title: {
        text: `${kpis.rawTargetPct ?? doneVal}%`,
        left: 'center',
        top: 'center',
        textStyle: { fontSize: 26, fontWeight: 800, color: '#0f172a' },
      },
      series: [
        {
          type: 'pie',
          radius: ['62%', '88%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
          data: [
            { value: doneVal, name: 'Đã đạt', itemStyle: { color: activeTheme.primary } },
            ...(remainVal > 0 ? [{ value: remainVal, name: 'Còn lại', itemStyle: { color: '#f1f5f9' } }] : []),
          ],
        },
      ],
    };
  }, [kpis.targetPct, kpis.rawTargetPct, activeTheme]);

  // 9. ECharts Radar Option
  const radarOption = useMemo(() => ({
    tooltip: { backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    legend: { bottom: 2, itemWidth: 10, itemHeight: 10, itemGap: 16, textStyle: { fontSize: 11, color: '#475569', fontWeight: 500 } },
    radar: {
      radius: '76%',
      center: ['50%', '47%'],
      nameGap: 8,
      indicator: [
        { name: 'Doanh thu', max: 100 },
        { name: 'Số đơn', max: 100 },
        { name: 'TB/Đơn', max: 100 },
        { name: 'Tiền lời', max: 100 },
        { name: isEcom ? 'Tỉ lệ COD' : 'Tỉ lệ QR', max: 100 },
      ],
      axisName: { color: '#475569', fontSize: 11, fontWeight: 500 },
      splitArea: { areaStyle: { color: ['#ffffff', '#f8fafc'] } },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: [86, 78, 74, 82, Math.max(40, isEcom ? kpis.codPct : kpis.qrPct)],
            name: 'Kỳ này',
            itemStyle: { color: activeTheme.primary },
            lineStyle: { width: 2, color: activeTheme.primary },
            areaStyle: { color: activeTheme.primary + '30' },
          },
          {
            value: [68, 62, 70, 58, 45],
            name: 'Kỳ trước',
            itemStyle: { color: secondaryTheme.primary },
            lineStyle: { width: 2, type: 'dashed', color: secondaryTheme.primary },
            areaStyle: { color: secondaryTheme.primary + '22' },
          },
        ],
      },
    ],
  }), [kpis.qrPct, kpis.codPct, isEcom, activeTheme, secondaryTheme]);

  // 10. ECharts Grouped + Stacked Expense Column Option
  const columnOption = useMemo(() => {
    const expColors = {
      'Mặt bằng': secondaryTheme.primary,
      'Nhân viên': activeTheme.primary,
      'Nhập hàng': secondaryTheme.primary + 'aa',
      'Điện nước': activeTheme.primary + '88',
      'Chi khác': secondaryTheme.border || '#cbd5e1',
    };
    const totalExpSum = Math.max(kpis.totalOut, 1);
    const activeExpGroups =
      kpis.expenseBreakdown && kpis.expenseBreakdown.length > 0
        ? kpis.expenseBreakdown
        : [{ name: 'Tổng Chi', value: kpis.totalOut }];

    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        valueFormatter: (v) => formatVnd(v),
      },
      legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
      grid: { top: 30, right: 10, bottom: 24, left: 46 },
      xAxis: {
        type: 'category',
        data: chartSeries.map((d) => d.label),
        axisLine: { lineStyle: { color: '#e2e8f0' } },
        axisTick: { show: false },
        axisLabel: { color: '#64748b', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#94a3b8', fontSize: 10, formatter: (v) => formatShort(v) },
      },
      series: [
        {
          name: 'Thu',
          type: 'bar',
          barWidth: 14,
          itemStyle: { color: activeTheme.primary, borderRadius: 0 },
          data: chartSeries.map((d) => d.inc),
        },
        ...activeExpGroups.map((grp, idx) => {
          const share = grp.value / totalExpSum;
          const isTop = idx === activeExpGroups.length - 1;
          return {
            name: grp.name,
            type: 'bar',
            stack: 'chi',
            barWidth: 14,
            itemStyle: {
              color: expColors[grp.name] || '#cbd5e1',
              borderRadius: 0,
            },
            data: chartSeries.map((d) => Math.round(d.exp * share)),
          };
        }),
      ],
    };
  }, [chartSeries, kpis.expenseBreakdown, kpis.totalOut, activeTheme]);

  const sparklines = useMemo(
    () => buildKpiSparklines({ filteredOrders, filteredCashbook }),
    [filteredOrders, filteredCashbook]
  );

  const [barsReady, setBarsReady] = useState(false);
  useEffect(() => {
    setBarsReady(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setBarsReady(true));
    });
    return () => cancelAnimationFrame(id);
  }, [period, kpis.targetPct, kpis.netCashflow, kpis.orderCount, kpis.qrPct]);

  const cardCls =
    'rounded-2xl border border-slate-200/70 bg-white transition-all duration-200 hover:-translate-y-1 hover:border-slate-300/80 hover:shadow-[0_14px_28px_-8px_rgba(15,23,42,0.14),0_4px_10px_-2px_rgba(15,23,42,0.06)]';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-y-auto sm:overflow-hidden">
      {/* Freeze Header trên Desktop; cuộn tự nhiên trên Mobile để không chiếm diện tích */}
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 sm:px-5 py-2.5 min-h-[56px] flex items-center justify-between gap-2.5 sm:gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeTheme.primary }} />
          <span className="text-sm font-bold text-slate-900">Việc hôm nay</span>
          <span className="text-xs text-slate-400">•</span>
          <span className="text-xs font-medium text-slate-500">
            {formatPeriodLabel(period)}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <PeriodFilterBar
            period={period}
            onChange={setPeriod}
            orders={orders}
            cashbook={cashbook}
            activeTheme={activeTheme}
          />
        </div>
      </header>

      <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto p-4 sm:p-5 space-y-3.5">

      {isLoading ? (
        <div className="space-y-3.5 animate-pulse">
          {/* Row 1: 6 KPI Card Skeletons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl border border-slate-200/70 bg-white px-3.5 py-2.5 flex flex-col justify-between gap-2 h-[66px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-3 w-16 rounded bg-slate-100" />
                  <div className="h-3 w-10 rounded bg-slate-100" />
                </div>
                <div className="h-4 w-24 rounded bg-slate-200/70" />
              </div>
            ))}
          </div>

          {/* Row 2: Donut + Horizontal Bars + Low Stock / Recent Orders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-4 rounded-2xl border border-slate-200/70 bg-white p-4 flex flex-col justify-between min-h-[248px]">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="h-3.5 w-36 rounded bg-slate-200/70" />
                  <div className="h-2.5 w-28 rounded bg-slate-100" />
                </div>
                <div className="h-3 w-16 rounded bg-slate-100" />
              </div>
              <div className="my-4 mx-auto w-32 h-32 rounded-full border-[14px] border-slate-100 flex items-center justify-center">
                <div className="h-5 w-10 rounded bg-slate-100" />
              </div>
              <div className="h-2.5 w-40 rounded bg-slate-100 mx-auto" />
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200/70 bg-white p-4 flex flex-col justify-between min-h-[248px]">
              <div className="h-3.5 w-40 rounded bg-slate-200/70 mb-3" />
              <div className="space-y-4 flex-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="space-y-1.5">
                    <div className="flex justify-between">
                      <div className="h-3 w-20 rounded bg-slate-100" />
                      <div className="h-3 w-12 rounded bg-slate-100" />
                    </div>
                    <div className="h-2.5 w-full rounded-md bg-slate-100" />
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3 flex flex-col gap-3">
              <div className="rounded-2xl border border-slate-200/70 bg-white p-3.5 flex-1 space-y-2.5">
                <div className="h-3.5 w-28 rounded bg-slate-200/70" />
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex justify-between gap-2">
                    <div className="h-3 w-32 rounded bg-slate-100" />
                    <div className="h-3 w-6 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-slate-200/70 bg-white p-3.5 flex-1 space-y-2.5">
                <div className="h-3.5 w-24 rounded bg-slate-200/70" />
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex justify-between gap-2">
                    <div className="h-3 w-20 rounded bg-slate-100" />
                    <div className="h-3 w-12 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Area Chart Skeleton + Waterfall Bar Chart Skeleton */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200/70 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-48 rounded bg-slate-200/70" />
                <div className="h-3 w-28 rounded bg-slate-100" />
              </div>
              <div className="h-56 w-full rounded-xl bg-slate-50/70 border border-slate-100 p-4 flex flex-col justify-between">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="w-full border-b border-dashed border-slate-200/70" />
                ))}
                <div className="flex items-end justify-between gap-3 pt-4">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <div key={i} className="h-3 w-8 rounded bg-slate-100" />
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200/70 bg-white p-4 space-y-3">
              <div className="h-3.5 w-40 rounded bg-slate-200/70" />
              <div className="h-56 w-full rounded-xl bg-slate-50/70 border border-slate-100 p-4 flex items-end justify-around gap-4">
                <div className="w-12 h-24 rounded-t bg-slate-200/60" />
                <div className="w-12 h-36 rounded-t bg-slate-200/80" />
                <div className="w-12 h-16 rounded-t bg-slate-200/50" />
              </div>
            </div>
          </div>
        </div>
      ) : (
      <>
      {/* Hàng 1: 6 KPI gọn + Mini Sparkline */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'Tổng Thu', val: formatVnd(kpis.totalIn), color: activeTheme.text, spark: sparklines[0], stroke: activeTheme.primary },
          { label: 'Tổng Chi', val: formatVnd(kpis.totalOut), color: '#1e293b', spark: sparklines[1], stroke: '#94a3b8' },
          {
            label: 'Tiền Lời',
            val: formatVnd(kpis.netCashflow),
            color: kpis.netCashflow < 0 ? '#e11d48' : '#0f172a',
            spark: sparklines[2],
            stroke: kpis.netCashflow < 0 ? '#e11d48' : activeTheme.primary,
          },
          { label: 'Số Đơn', val: `${kpis.orderCount} đơn`, color: '#0f172a', spark: sparklines[3], stroke: '#94a3b8' },
          { label: 'TB / Đơn', val: formatVnd(kpis.avgOrder), color: '#0f172a', spark: sparklines[4], stroke: activeTheme.primary },
        ].map((item) => {
          const step = item.spark.length > 1 ? 84 / (item.spark.length - 1) : 14;
          const pts = item.spark.map((y, i) => `${Math.round(i * step)},${y}`).join(' ');
          return (
            <div key={item.label} className={`${cardCls} px-3.5 py-2.5 flex flex-col justify-between gap-1`}>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-medium text-slate-500 truncate">{item.label}</div>
                <svg viewBox="0 0 84 24" className="w-10 h-3.5 shrink-0">
                  <polyline fill="none" stroke={item.stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={pts} />
                </svg>
              </div>
              <div className="text-sm font-bold tabular-nums whitespace-nowrap truncate" style={{ color: item.color }}>
                {item.val}
              </div>
            </div>
          );
        })}

        <div className={`${cardCls} px-3.5 py-2.5 flex flex-col justify-between gap-1`}>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-medium text-slate-500 truncate">
              {isEcom ? 'COD chờ về' : 'Khách Nợ'}
            </span>
            {isEcom ? (
              <span className="text-[11px] text-sky-600 font-semibold whitespace-nowrap shrink-0">
                {kpis.shippingCount} đơn
              </span>
            ) : (
              <button type="button" onClick={onGoCashbook} style={{ color: activeTheme.text }} className="text-[11px] font-semibold hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-0.5">
                <span>Xem</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap truncate">
              {formatVnd(isEcom ? kpis.pendingCodAmount : kpis.totalDebt)}
            </div>
            <svg viewBox="0 0 84 24" className="w-10 h-3.5 shrink-0">
              <polyline
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={sparklines[5]
                  .map((y, i, arr) => `${Math.round(i * (arr.length > 1 ? 84 / (arr.length - 1) : 14))},${y}`)
                  .join(' ')}
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Hàng 2 (Đưa Mục tiêu lên đầu): Mục tiêu + Đặt mục tiêu | Thực tế vs Định mức | Sắp hết & Đơn vừa bán */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-4 ${cardCls} p-4 flex flex-col justify-between`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900">1. Tiến độ Mục tiêu Tháng</div>
              <div className="text-[11px] text-slate-400">Mục tiêu tháng: {formatVnd(kpis.weeklyTarget)}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTargetInput(String(kpis.weeklyTarget));
                setEditingTarget((v) => !v);
              }}
              style={{ color: activeTheme.text }}
              className="text-[11px] font-semibold hover:underline shrink-0 whitespace-nowrap"
            >
              {editingTarget ? 'Đóng' : 'Đặt mục tiêu'}
            </button>
          </div>

          {editingTarget && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const digits = String(targetInput || '').replace(/[^\d]/g, '');
                const val = Math.max(10000, Number(digits) || kpis.weeklyTarget);
                const next = { ...targets, [period]: val };
                setTargets(next);
                try { localStorage.setItem(targetStorageKey, JSON.stringify(next)); } catch {}
                setEditingTarget(false);
              }}
              className="mt-2.5 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={targetInput ? new Intl.NumberFormat('vi-VN').format(Number(String(targetInput).replace(/[^\d]/g, '')) || 0) : ''}
                    onChange={(e) => setTargetInput(e.target.value.replace(/[^\d]/g, ''))}
                    className="w-full h-8 pl-2.5 pr-6 rounded-lg border border-slate-200 text-xs font-bold tabular-nums focus:outline-none focus:border-emerald-600"
                    placeholder="2.000.000"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 pointer-events-none">đ</span>
                </div>
                <button
                  type="submit"
                  style={{ backgroundColor: activeTheme.primary }}
                  className="h-8 px-3 rounded-lg text-white text-xs font-semibold shrink-0"
                >
                  Lưu
                </button>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {[500000, 1500000, 3000000, 10000000, 20000000].map((presetAmt) => (
                  <button
                    key={presetAmt}
                    type="button"
                    onClick={() => setTargetInput(String(presetAmt))}
                    className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200/70 text-[11px] font-semibold text-slate-600 tabular-nums transition"
                  >
                    {formatShort(presetAmt)}
                  </button>
                ))}
              </div>
            </form>
          )}

          <EChartBox option={gaugeOption} className="w-full h-44" />
          <div className="text-[11px] text-slate-500 text-center tabular-nums">
            {kpis.totalIn >= kpis.weeklyTarget
              ? `Đạt ${kpis.rawTargetPct}% • Vượt +${formatShort(kpis.totalIn - kpis.weeklyTarget)}`
              : `Còn ${formatShort(Math.max(0, kpis.weeklyTarget - kpis.totalIn))} để cán mốc ${periodMeta.short.toLowerCase()}`}
          </div>
        </div>

        <div className={`lg:col-span-5 ${cardCls} p-4 flex flex-col justify-between`}>
          <div className="mb-3">
            <div className="text-xs font-bold text-slate-900">2. Thực tế vs Định mức {periodMeta.short}</div>
          </div>
          <div className="space-y-3.5 flex-1">
            {[
              { label: 'Tổng Thu', pct: kpis.targetPct, mark: 80, val: formatShort(kpis.totalIn) },
              { label: 'Tiền Lời', pct: Math.min(100, Math.round((kpis.netCashflow / Math.max(kpis.weeklyTarget * 0.3, 1)) * 100)), mark: 75, val: formatShort(kpis.netCashflow) },
              { label: 'Số Đơn', pct: Math.min(100, Math.round((kpis.orderCount / 12) * 100)), mark: 70, val: `${kpis.orderCount} đơn` },
              isEcom
                ? { label: 'Tỉ lệ COD', pct: kpis.codPct, mark: 60, val: `${kpis.codPct}%` }
                : { label: 'Tỉ lệ QR', pct: kpis.qrPct, mark: 60, val: `${kpis.qrPct}%` },
            ].map((b, idx) => (
              <div key={b.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">{b.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">{b.val}</span>
                </div>
                <div className="relative h-2.5 rounded-md bg-slate-100 overflow-hidden">
                  <div className="absolute inset-y-0 left-0 bg-slate-200/60 rounded-md" style={{ width: `${b.mark}%` }} />
                  <div
                    className="absolute inset-y-0 left-0 rounded-md transition-all ease-out"
                    style={{
                      width: `${barsReady ? Math.max(0, b.pct) : 0}%`,
                      transitionDuration: '1400ms',
                      transitionDelay: `${idx * 140}ms`,
                      backgroundColor: activeTheme.primary,
                    }}
                  />
                  <div className="absolute inset-y-0 w-0.5 bg-slate-700" style={{ left: `${b.mark}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-3.5">
          <div className={`${cardCls} p-4 flex-1 flex flex-col justify-between`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Sắp hết hàng</span>
                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-600 tabular-nums">
                  {kpis.lowStockItems.length}
                </span>
              </span>
              <button type="button" onClick={onGoInventory} style={{ color: activeTheme.text }} className="text-[11px] font-semibold hover:underline inline-flex items-center gap-0.5">
                <span>Nhập</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            </div>
            {kpis.lowStockItems.length > 0 ? (
              <div className="space-y-1.5">
                {kpis.lowStockItems.slice(0, 3).map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px] py-0.5">
                    <span className="font-medium text-slate-800 truncate pr-2">
                      {p.displayName || p.name}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-bold tabular-nums shrink-0">{p.stock ?? 0}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-slate-400 py-2">Kho đang ổn định, chưa có mặt hàng sắp hết.</div>
            )}
          </div>

          <div className={`${cardCls} p-4 flex-1 flex flex-col justify-between`}>
            <div className="text-xs font-bold text-slate-900 mb-2">{isEcom ? 'Đơn mới lên' : 'Đơn vừa bán'}</div>
            <div className="space-y-1.5">
              {(orders || []).slice(0, 3).map((o) => (
                <div key={o.id} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 truncate pr-1">{o.id}</span>
                  <span className="font-bold tabular-nums shrink-0" style={{ color: activeTheme.text }}>{formatShort(o.total)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Hàng 3 (7 : 5): ECharts Smooth Area theo chu kỳ | ECharts Waterfall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-7 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900">3. Xu hướng Thu &amp; Tiền Lời {periodMeta.title}</div>
            <span className="text-[11px] text-slate-400">
              Chu kỳ: {chartSeries[0]?.label || '—'} &rarr; {chartSeries[chartSeries.length - 1]?.label || '—'}
            </span>
          </div>
          <EChartBox option={areaOption} className="w-full h-72" />
        </div>

        <div className={`lg:col-span-5 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
          <div className="mb-2">
            <div className="text-xs font-bold text-slate-900">4. Dòng tiền Thu &rarr; Chi &rarr; Lời</div>
          </div>
          <EChartBox option={waterfallOption} className="w-full h-72" />
        </div>
      </div>

      {/* Hàng 4 (7 : 5): ECharts Treemap | ECharts Donut + Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-7 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
          <div className="mb-2">
            <div className="text-xs font-bold text-slate-900">{isEcom ? '5. Bản đồ Top sản phẩm bán chạy' : '5. Bản đồ Top món bán chạy'}</div>
          </div>
          <EChartBox option={treemapOption} className="w-full h-72" />
        </div>

        <div className={`lg:col-span-5 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between gap-3`}>
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div>
              <div className="text-xs font-bold text-slate-900">{isEcom ? '6. COD / Mặt vs VietQR' : '6. Tiền mặt vs VietQR'}</div>
              <div className="mt-1 flex items-center gap-4 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeTheme.primary }} />
                  <span className="text-slate-500">QR:</span>
                  <strong className="text-slate-900 tabular-nums">{formatShort(kpis.qrTotal)}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
                  <span className="text-slate-500">{isEcom ? 'COD / Mặt:' : 'Mặt:'}</span>
                  <strong className="text-slate-900 tabular-nums">{formatShort(kpis.cashTotal)}</strong>
                </div>
              </div>
            </div>
            <EChartBox option={donutOption} className="w-24 h-24 shrink-0" />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-900 mb-1.5">{isEcom ? '7. Khung giờ chốt đơn' : '7. Giờ vàng bán chạy'}</div>
            <EChartBox option={heatmapOption} className="w-full h-44" />
          </div>
        </div>
      </div>

      {/* Hàng 5 (Full-width Sankey): Dòng chảy tài chính chi tiết */}
      <div className={`${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
        <div className="mb-1">
          <div className="text-xs font-bold text-slate-900">8. Dòng chảy tài chính</div>
          <div className="text-[11px] text-slate-400">Kênh bán &rarr; Tổng Nguồn Thu &rarr; Tổng Nguồn Chi / Tiền Lời &rarr; Chi tiết từng khoản</div>
        </div>
        <div className="w-full overflow-x-auto no-scrollbar">
          <div className="min-w-[620px] sm:min-w-0">
            <EChartBox option={sankeyOption} className="w-full h-72" />
          </div>
        </div>
      </div>

      {/* Hàng 6 (7 : 5): Đối chiếu Thu – Chi theo chu kỳ | So sánh 5 chỉ số Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-7 ${cardCls} p-4 min-h-[348px] flex flex-col justify-between`}>
          <div className="mb-2 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold text-slate-900">9. Đối chiếu Thu &amp; Chi tiết Chi phí {periodMeta.title}</div>
            {onGoExpenses && (
              <button
                type="button"
                onClick={onGoExpenses}
                style={{ color: activeTheme.text }}
                className="text-[11px] font-semibold hover:underline"
              >
                + Nhập chi phí định kỳ
              </button>
            )}
          </div>
          {kpis.expenseBreakdown.length > 0 && (
            <div className="mb-2 flex items-center gap-2 flex-wrap">
              {kpis.expenseBreakdown.map((e) => (
                <span key={e.name} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                  <span>{e.name}: <strong className="text-slate-900">{formatShort(e.value)}</strong></span>
                </span>
              ))}
            </div>
          )}
          <EChartBox option={columnOption} className="w-full h-64 flex-1" />
        </div>

        <div className={`lg:col-span-5 ${cardCls} p-4 min-h-[348px] flex flex-col gap-1`}>
          <div>
            <div className="text-xs font-bold text-slate-900">10. So sánh 5 chỉ số</div>
            <div className="text-[11px] text-slate-400">Kỳ này vs Kỳ trước</div>
          </div>
          <EChartBox option={radarOption} className="w-full flex-1 min-h-[285px]" />
        </div>
      </div>
      </>
      )}
      </div>
    </div>
  );
}
