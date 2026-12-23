import React, { useMemo, useState } from 'react';
import * as echarts from 'echarts';
import {
  AlertTriangle,
  ShoppingCart,
  Plus,
} from 'lucide-react';
import { getProductVisual, getShopTheme } from '../services/shopTheme';
import { filterByPeriod } from '../services/quota';
import { EXPENSE_GROUPS, classifyExpenseGroup } from './CoreOperationsPages';
import EChartBox from '../components/EChartBox';

export default function DashboardPage({
  products,
  orders,
  cashbook,
  shopBrand,
  onGoPos,
  onGoInventory,
  onGoCashbook,
}) {
  const [period, setPeriod] = useState('7d');
  const activeTheme = getShopTheme(shopBrand?.themeId);
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
  const formatShort = (n) => {
    const val = Number(n) || 0;
    if (Math.abs(val) >= 1000000) return `${(val / 1000000).toFixed(2).replace(/\.00$/, '')}tr`;
    if (Math.abs(val) >= 1000) return `${Math.round(val / 1000)}k`;
    return `${val}đ`;
  };

  const { filteredOrders, filteredCashbook } = useMemo(
    () => ({
      filteredOrders: filterByPeriod(orders, period),
      filteredCashbook: filterByPeriod(cashbook, period),
    }),
    [orders, cashbook, period]
  );

  const kpis = useMemo(() => {
    const orderRevenue = (filteredOrders || []).reduce((s, o) => s + (Number(o.total) || 0), 0);
    const extraIn = (filteredCashbook || [])
      .filter((c) => c.type === 'in')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalOut = (filteredCashbook || [])
      .filter((c) => c.type === 'out')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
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
    const totalDebt = (filteredCashbook || [])
      .filter((c) => c.type === 'debt')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);

    const totalIn = orderRevenue + extraIn;
    const netCashflow = totalIn - totalOut;
    const orderCount = (filteredOrders || []).length;
    const avgOrder = orderCount > 0 ? Math.round(orderRevenue / orderCount) : 0;
    const lowStockItems = (products || []).filter((p) => Number(p.stock ?? 0) <= 5);

    const cashTotal = (filteredOrders || [])
      .filter((o) => (o.paymentMethod || 'cash') === 'cash')
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const qrTotal = (filteredOrders || [])
      .filter((o) => o.paymentMethod === 'vietqr' || o.paymentMethod === 'qr')
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const paySum = Math.max(cashTotal + qrTotal, 1);
    const qrPct = Math.round((qrTotal / paySum) * 100);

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

    const weeklyTarget = 1500000;
    const targetPct = Math.min(100, Math.round((totalIn / weeklyTarget) * 100));

    return {
      totalIn,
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
      bubbles,
      weeklyTarget,
      targetPct,
    };
  }, [products, filteredOrders, filteredCashbook]);

  const chartSeries = useMemo(() => {
    const baseIn = Math.max(kpis.totalIn, 120000);
    const baseOut = Math.max(kpis.totalOut, 60000);
    const weights = [0.48, 0.65, 0.56, 0.82, 0.71, 0.92, 1.0];
    const outWeights = [0.35, 0.44, 0.48, 0.42, 0.58, 0.52, 0.72];
    const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    return labels.map((label, idx) => {
      const inc = Math.round(baseIn * weights[idx]);
      const exp = Math.round(baseOut * outWeights[idx]);
      return { label, inc, exp, net: Math.max(0, inc - exp) };
    });
  }, [kpis]);

  // 1. ECharts Smooth Area Option
  const areaOption = useMemo(() => ({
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
        lineStyle: { width: 2, type: 'dashed', color: '#94a3b8' },
        itemStyle: { color: '#94a3b8' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(148,163,184,0.22)' },
            { offset: 1, color: 'rgba(148,163,184,0.01)' },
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
  }), [chartSeries, activeTheme]);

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
            { value: kpis.totalIn, itemStyle: { color: activeTheme.primary, borderRadius: [6, 6, 0, 0] } },
            { value: kpis.totalOut, itemStyle: { color: '#cbd5e1', borderRadius: [6, 6, 6, 6] } },
            { value: net, itemStyle: { color: activeTheme.text, borderRadius: [6, 6, 0, 0] } },
          ],
        },
      ],
    };
  }, [kpis, activeTheme]);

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
        itemStyle: { borderColor: '#ffffff', borderWidth: 3, borderRadius: 10 },
        data: kpis.topProducts.map((tp, idx) => ({
          name: tp.name,
          value: tp.revenue,
          itemStyle: {
            color: idx === 0 ? activeTheme.primary : idx === 1 ? activeTheme.light : '#f1f5f9',
          },
          label: {
            color: idx === 0 ? '#ffffff' : idx === 1 ? activeTheme.text : '#334155',
          },
        })),
      },
    ],
  }), [kpis.topProducts, activeTheme]);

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
          { value: kpis.cashTotal, name: 'Tiền mặt', itemStyle: { color: '#cbd5e1' } },
        ],
      },
    ],
  }), [kpis, activeTheme]);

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
        itemStyle: { borderColor: '#ffffff', borderWidth: 2, borderRadius: 4 },
      },
    ],
  }), [kpis, activeTheme]);

  // 6. ECharts Sankey Option
  const sankeyOption = useMemo(() => {
    const expColors = {
      'Nhập hàng': '#64748b',
      'Mặt bằng': '#475569',
      'Điện nước': '#94a3b8',
      'Nhân viên': '#334155',
      'Chi khác': '#cbd5e1',
    };
    const expenseNodes =
      kpis.expenseBreakdown && kpis.expenseBreakdown.length > 0
        ? kpis.expenseBreakdown
        : [{ name: 'Chi & Nhập hàng', value: Math.max(kpis.totalOut, 10000) }];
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
          right: 122,
          top: 12,
          bottom: 12,
          nodeGap: 12,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.35 },
          label: { color: '#0f172a', fontSize: 11, fontWeight: 600 },
          data: [
            { name: 'VietQR', itemStyle: { color: activeTheme.primary } },
            { name: 'Tiền mặt', itemStyle: { color: '#94a3b8' } },
            { name: 'Thu khác & Nợ', itemStyle: { color: '#cbd5e1' } },
            { name: 'Tổng Thu', itemStyle: { color: activeTheme.primary } },
            ...expenseNodes.map((e) => ({
              name: e.name,
              itemStyle: { color: expColors[e.name] || '#64748b' },
            })),
            { name: 'Tiền Lời Ròng', itemStyle: { color: activeTheme.text } },
          ],
          links: [
            { source: 'VietQR', target: 'Tổng Thu', value: Math.max(kpis.qrTotal, 10000) },
            { source: 'Tiền mặt', target: 'Tổng Thu', value: Math.max(kpis.cashTotal, 10000) },
            { source: 'Thu khác & Nợ', target: 'Tổng Thu', value: Math.max(kpis.totalDebt, 10000) },
            ...expenseNodes.map((e) => ({
              source: 'Tổng Thu',
              target: e.name,
              value: Math.max(e.value, 10000),
            })),
            { source: 'Tổng Thu', target: 'Tiền Lời Ròng', value: Math.max(kpis.netCashflow, 10000) },
          ],
        },
      ],
    };
  }, [kpis, activeTheme]);

  // 7. ECharts Bubble / Scatter Option
  const bubbleOption = useMemo(() => {
    const maxRev = Math.max(...kpis.bubbles.map((b) => b.revenue), 1);
    const qtys = kpis.bubbles.map((b) => b.qty);
    const minQty = qtys.length ? Math.min(...qtys) : 1;
    const maxQty = qtys.length ? Math.max(...qtys) : 5;
    const profits = kpis.bubbles.map((b) => b.unitProfit);
    const minP = profits.length ? Math.max(0, Math.floor((Math.min(...profits) - 4000) / 5000) * 5000) : 0;
    const maxP = profits.length ? Math.ceil((Math.max(...profits) + 6000) / 5000) * 5000 : 40000;
    return {
      tooltip: {
        backgroundColor: '#0f172a',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 11 },
        formatter: (p) =>
          `${p.data[3]}<br/>Bán: <b>${p.data[4]} phần</b> &bull; Lời/phần: <b>${formatVnd(p.data[1])}</b><br/>Doanh thu: <b>${formatVnd(p.data[2])}</b>`,
      },
      grid: { top: 28, right: 28, bottom: 28, left: 48 },
      xAxis: {
        min: Math.max(0, minQty - 1),
        max: maxQty + 1,
        minInterval: 1,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#64748b', fontSize: 10, formatter: '{value} phần' },
      },
      yAxis: {
        min: minP,
        max: maxP,
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } },
        axisLabel: { color: '#64748b', fontSize: 10, formatter: (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`) },
      },
      series: [
        {
          type: 'scatter',
          symbolSize: (d) => 22 + Math.round((d[2] / maxRev) * 24),
          label: {
            show: true,
            position: 'top',
            distance: 4,
            formatter: (p) => String(p.data[3] || '').split(' ').slice(0, 2).join(' '),
            fontSize: 10,
            fontWeight: 600,
            color: '#334155',
          },
          labelLayout: { hideOverlap: true },
          itemStyle: {
            color: (p) => (p.dataIndex < 2 ? activeTheme.primary : '#94a3b8'),
            opacity: 0.78,
            borderColor: '#ffffff',
            borderWidth: 2,
          },
          data: kpis.bubbles.map((b) => [b.plotX, b.unitProfit, b.revenue, b.name, b.qty]),
        },
      ],
    };
  }, [kpis.bubbles, activeTheme]);

  // 8. ECharts Gauge Option
  const gaugeOption = useMemo(() => ({
    series: [
      {
        type: 'gauge',
        startAngle: 200,
        endAngle: -20,
        min: 0,
        max: 100,
        radius: '92%',
        center: ['50%', '62%'],
        progress: { show: true, width: 14, roundCap: true, itemStyle: { color: activeTheme.primary } },
        pointer: { show: false },
        axisLine: { lineStyle: { width: 14, color: [[1, '#f1f5f9']] }, roundCap: true },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        detail: {
          valueAnimation: true,
          offsetCenter: [0, '-6%'],
          fontSize: 24,
          fontWeight: 800,
          color: '#0f172a',
          formatter: '{value}%',
        },
        data: [{ value: kpis.targetPct }],
      },
    ],
  }), [kpis.targetPct, activeTheme]);

  // 9. ECharts Radar Option
  const radarOption = useMemo(() => ({
    tooltip: { backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    legend: { bottom: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 10, color: '#64748b' } },
    radar: {
      radius: '70%',
      center: ['50%', '46%'],
      indicator: [
        { name: 'Doanh thu', max: 100 },
        { name: 'Số đơn', max: 100 },
        { name: 'TB/Đơn', max: 100 },
        { name: 'Tiền lời', max: 100 },
        { name: 'Tỉ lệ QR', max: 100 },
      ],
      axisName: { color: '#64748b', fontSize: 10 },
      splitArea: { areaStyle: { color: ['#ffffff', '#f8fafc'] } },
      splitLine: { lineStyle: { color: '#e2e8f0' } },
    },
    series: [
      {
        type: 'radar',
        data: [
          {
            value: [86, 78, 74, 82, Math.max(40, kpis.qrPct)],
            name: 'Tuần này',
            itemStyle: { color: activeTheme.primary },
            areaStyle: { color: activeTheme.primary + '33' },
          },
          {
            value: [68, 62, 70, 58, 45],
            name: 'Tuần trước',
            itemStyle: { color: '#94a3b8' },
            lineStyle: { type: 'dashed' },
            areaStyle: { color: 'rgba(148,163,184,0.16)' },
          },
        ],
      },
    ],
  }), [kpis.qrPct, activeTheme]);

  // 10. ECharts Grouped Column Option
  const columnOption = useMemo(() => ({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#0f172a',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 11 },
      valueFormatter: (v) => formatVnd(v),
    },
    legend: { top: 0, right: 0, itemWidth: 10, itemHeight: 10, textStyle: { fontSize: 11, color: '#64748b' } },
    grid: { top: 28, right: 10, bottom: 24, left: 46 },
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
      { name: 'Thu', type: 'bar', barWidth: 12, itemStyle: { color: activeTheme.primary, borderRadius: [4, 4, 0, 0] }, data: chartSeries.map((d) => d.inc) },
      { name: 'Chi', type: 'bar', barWidth: 12, itemStyle: { color: '#cbd5e1', borderRadius: [4, 4, 0, 0] }, data: chartSeries.map((d) => d.exp) },
    ],
  }), [chartSeries, activeTheme]);

  const sparklines = [
    [14, 10, 12, 7, 9, 5, 3],
    [12, 13, 10, 11, 8, 9, 6],
    [15, 11, 13, 8, 10, 4, 3],
    [14, 12, 9, 11, 7, 5, 4],
    [10, 11, 9, 8, 7, 6, 5],
    [8, 9, 10, 8, 11, 9, 10],
  ];

  const cardCls =
    'rounded-2xl border border-slate-200/50 bg-white transition-all duration-200 hover:border-slate-200 hover:shadow-[0_6px_20px_rgba(15,23,42,0.05)]';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Freeze Header: Thanh tiêu đề + Lối tắt + Chọn kỳ */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeTheme.primary }} />
          <span className="text-sm font-bold text-slate-900">Việc hôm nay</span>
          <span className="text-xs text-slate-400">•</span>
          <span className="text-xs font-medium text-slate-500">
            {period === 'today' ? 'Hôm nay' : period === '7d' ? '7 ngày gần nhất' : period === 'month' ? 'Tháng này' : 'Tất cả'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onGoPos}
            style={{ backgroundColor: activeTheme.primary }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold hover:opacity-90 transition"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Bán hàng</span>
          </button>
          <button
            type="button"
            onClick={onGoInventory}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm món</span>
          </button>
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50/80 p-0.5">
            {[
              { id: 'today', label: 'Hôm nay' },
              { id: '7d', label: '7 ngày' },
              { id: 'month', label: 'Tháng này' },
              { id: 'all', label: 'Tất cả' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                style={
                  period === opt.id
                    ? { backgroundColor: '#ffffff', color: activeTheme.text, boxShadow: '0 1px 2px rgba(0,0,0,0.06)' }
                    : undefined
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition ${
                  period === opt.id ? '' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5">

      {/* Hàng 1: 6 KPI gọn + Mini Sparkline */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'Tổng Thu', val: formatVnd(kpis.totalIn), color: activeTheme.text, spark: sparklines[0], stroke: activeTheme.primary },
          { label: 'Tổng Chi', val: formatVnd(kpis.totalOut), color: '#1e293b', spark: sparklines[1], stroke: '#94a3b8' },
          { label: 'Tiền Lời', val: formatVnd(kpis.netCashflow), color: '#0f172a', spark: sparklines[2], stroke: activeTheme.primary },
          { label: 'Số Đơn', val: `${kpis.orderCount} đơn`, color: '#0f172a', spark: sparklines[3], stroke: '#94a3b8' },
          { label: 'TB / Đơn', val: formatVnd(kpis.avgOrder), color: '#0f172a', spark: sparklines[4], stroke: activeTheme.primary },
        ].map((item) => {
          const pts = item.spark.map((y, i) => `${i * 14},${y}`).join(' ');
          return (
            <div key={item.label} className={`${cardCls} px-3 py-2.5 flex items-end justify-between gap-1.5`}>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-500 truncate">{item.label}</div>
                <div className="mt-1 text-[15px] font-bold tabular-nums whitespace-nowrap" style={{ color: item.color }}>
                  {item.val}
                </div>
              </div>
              <svg viewBox="0 0 84 18" className="w-9 h-4 shrink-0 overflow-visible">
                <polyline fill="none" stroke={item.stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={pts} />
              </svg>
            </div>
          );
        })}

        <div className={`${cardCls} px-3 py-2.5 flex items-end justify-between gap-1.5`}>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-slate-500">Khách Nợ</span>
              <button type="button" onClick={onGoCashbook} style={{ color: activeTheme.text }} className="text-[10px] font-semibold hover:underline">
                Xem &rarr;
              </button>
            </div>
            <div className="mt-1 text-[15px] font-bold text-slate-900 tabular-nums whitespace-nowrap">
              {formatVnd(kpis.totalDebt)}
            </div>
          </div>
          <svg viewBox="0 0 84 18" className="w-9 h-4 shrink-0 overflow-visible">
            <polyline fill="none" stroke="#94a3b8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={sparklines[5].map((y, i) => `${i * 14},${y}`).join(' ')} />
          </svg>
        </div>
      </div>

      {/* Hàng 2 (7 : 5): ECharts Smooth Area | ECharts Waterfall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-7 ${cardCls} p-4`}>
          <div className="mb-2">
            <div className="text-xs font-bold text-slate-900">1. Xu hướng Thu &amp; Tiền Lời 7 ngày</div>
            <div className="text-[11px] text-slate-400">Rê chuột lên đường biểu đồ để xem đối chiếu Thu và Lời từng ngày</div>
          </div>
          <EChartBox option={areaOption} className="w-full h-56" />
        </div>

        <div className={`lg:col-span-5 ${cardCls} p-4`}>
          <div className="mb-2">
            <div className="text-xs font-bold text-slate-900">2. Dòng tiền Thu &rarr; Chi &rarr; Lời</div>
            <div className="text-[11px] text-slate-400">Phân rã bậc thang: tiền vào trừ chi phí còn lại tiền lời</div>
          </div>
          <EChartBox option={waterfallOption} className="w-full h-56" />
        </div>
      </div>

      {/* Hàng 3 (5 : 4 : 3): ECharts Treemap | ECharts Donut + Heatmap | Sắp hết & Đơn vừa bán tách 2 card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        <div className={`lg:col-span-5 ${cardCls} p-4 flex flex-col justify-between`}>
          <div className="mb-2">
            <div className="text-xs font-bold text-slate-900">3. Bản đồ Top món bán chạy</div>
            <div className="text-[11px] text-slate-400">Diện tích ô tỷ lệ theo doanh thu từng món</div>
          </div>
          <EChartBox option={treemapOption} className="w-full h-52" />
        </div>

        <div className={`lg:col-span-4 ${cardCls} p-4 flex flex-col justify-between gap-2`}>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div>
              <div className="text-xs font-bold text-slate-900">4. Tiền mặt vs VietQR</div>
              <div className="mt-1 space-y-0.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: activeTheme.primary }} />
                  <span className="text-slate-500">QR:</span>
                  <strong className="text-slate-900 tabular-nums">{formatShort(kpis.qrTotal)}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-300 inline-block" />
                  <span className="text-slate-500">Mặt:</span>
                  <strong className="text-slate-900 tabular-nums">{formatShort(kpis.cashTotal)}</strong>
                </div>
              </div>
            </div>
            <EChartBox option={donutOption} className="w-20 h-20 shrink-0" />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-900 mb-1">5. Giờ vàng bán chạy</div>
            <EChartBox option={heatmapOption} className="w-full h-28" />
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-col gap-3.5">
          <div className={`${cardCls} p-4 flex-1 flex flex-col justify-between`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Sắp hết hàng</span>
                <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 tabular-nums">
                  {kpis.lowStockItems.length}
                </span>
              </span>
              <button type="button" onClick={onGoInventory} style={{ color: activeTheme.text }} className="text-[11px] font-semibold hover:underline">
                Nhập &rarr;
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
              <div className="text-[11px] text-slate-400 py-2">Kho đang ổn định, chưa có món sắp hết.</div>
            )}
          </div>

          <div className={`${cardCls} p-4 flex-1 flex flex-col justify-between`}>
            <div className="text-xs font-bold text-slate-900 mb-2">Đơn vừa bán</div>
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

      {/* Hàng 4 (6 : 6): ECharts Sankey | ECharts Bubble */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className={`${cardCls} p-4`}>
          <div className="mb-1">
            <div className="text-xs font-bold text-slate-900">6. Dòng chảy tài chính</div>
            <div className="text-[11px] text-slate-400">Nguồn thu gộp vào Tổng Thu rồi tỏa ra Chi phí &amp; Tiền lời</div>
          </div>
          <EChartBox option={sankeyOption} className="w-full h-48" />
        </div>

        <div className={`${cardCls} p-4`}>
          <div className="mb-1">
            <div className="text-xs font-bold text-slate-900">7. Phân tích Bong bóng Menu</div>
            <div className="text-[11px] text-slate-400">Phải + Cao = Món bán nhiều &amp; tiền lời/phần cao nhất</div>
          </div>
          <EChartBox option={bubbleOption} className="w-full h-48" />
        </div>
      </div>

      {/* Hàng 5 (4 : 4 : 4): ECharts Gauge | Bullet | ECharts Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        <div className={`${cardCls} p-4 flex flex-col justify-between items-center text-center`}>
          <div className="w-full text-left">
            <div className="text-xs font-bold text-slate-900">8. Tiến độ Mục tiêu Tuần</div>
            <div className="text-[11px] text-slate-400">Mục tiêu: {formatVnd(kpis.weeklyTarget)}</div>
          </div>
          <EChartBox option={gaugeOption} className="w-full h-36" />
          <div className="text-[11px] text-slate-500">Còn {formatShort(Math.max(0, kpis.weeklyTarget - kpis.totalIn))} để cán mốc tuần</div>
        </div>

        <div className={`${cardCls} p-4 flex flex-col justify-between`}>
          <div className="mb-3">
            <div className="text-xs font-bold text-slate-900">9. Thực tế vs Định mức</div>
            <div className="text-[11px] text-slate-400">Vạch dọc đậm = Mục tiêu cần đạt</div>
          </div>
          <div className="space-y-3.5 flex-1">
            {[
              { label: 'Tổng Thu', pct: kpis.targetPct, mark: 80, val: formatShort(kpis.totalIn) },
              { label: 'Tiền Lời', pct: Math.min(100, Math.round((kpis.netCashflow / 400000) * 100)), mark: 75, val: formatShort(kpis.netCashflow) },
              { label: 'Số Đơn', pct: Math.min(100, Math.round((kpis.orderCount / 12) * 100)), mark: 70, val: `${kpis.orderCount} đơn` },
              { label: 'Tỉ lệ QR', pct: kpis.qrPct, mark: 60, val: `${kpis.qrPct}%` },
            ].map((b) => (
              <div key={b.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">{b.label}</span>
                  <span className="font-bold text-slate-900 tabular-nums">{b.val}</span>
                </div>
                <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className="absolute inset-y-0 left-0 bg-slate-200/60 rounded-full" style={{ width: `${b.mark}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${b.pct}%`, backgroundColor: activeTheme.primary }} />
                  <div className="absolute inset-y-0 w-0.5 bg-slate-700" style={{ left: `${b.mark}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`${cardCls} p-4 flex flex-col justify-between`}>
          <div>
            <div className="text-xs font-bold text-slate-900">10. So sánh 5 chỉ số</div>
            <div className="text-[11px] text-slate-400">Tuần này vs Tuần trước</div>
          </div>
          <EChartBox option={radarOption} className="w-full h-52" />
        </div>
      </div>

      {/* Hàng 6 (6 : 6): Lollipop | ECharts Grouped Column */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className={`${cardCls} p-4 flex flex-col justify-between`}>
          <div className="mb-3">
            <div className="text-xs font-bold text-slate-900">11. Xếp hạng Doanh thu món</div>
            <div className="text-[11px] text-slate-400">Thanh mảnh + chấm tròn hiện đại, dễ so sánh thứ hạng</div>
          </div>
          <div className="space-y-2.5">
            {kpis.topProducts.slice(0, 5).map((tp, idx) => {
              const maxRev = Math.max(kpis.topProducts[0]?.revenue || 1, 1);
              const pct = Math.max(15, Math.round((tp.revenue / maxRev) * 100));
              return (
                <div key={tp.name} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <div className="col-span-5 font-medium text-slate-800 truncate">
                    {getProductVisual({ name: tp.name }).emoji} {tp.name}
                  </div>
                  <div className="col-span-5 flex items-center">
                    <div className="w-full flex items-center">
                      <div className="h-0.5 rounded-full" style={{ width: `${pct}%`, backgroundColor: idx === 0 ? activeTheme.primary : '#94a3b8' }} />
                      <div className="w-3 h-3 rounded-full -ml-1.5 shrink-0 border-2 border-white shadow-sm" style={{ backgroundColor: idx === 0 ? activeTheme.primary : '#64748b' }} />
                    </div>
                  </div>
                  <div className="col-span-2 text-right font-bold tabular-nums text-[11px]" style={{ color: activeTheme.text }}>
                    {formatShort(tp.revenue)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className={`${cardCls} p-4`}>
          <div className="mb-1">
            <div className="text-xs font-bold text-slate-900">12. Đối chiếu Thu – Chi từng ngày</div>
            <div className="text-[11px] text-slate-400">So trực tiếp tiền thu vào và tiền chi ra từ T2 đến CN</div>
          </div>
          <EChartBox option={columnOption} className="w-full h-44" />
        </div>
      </div>
      </div>
    </div>
  );
}
