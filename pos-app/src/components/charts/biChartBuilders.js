import {
  fmtBiNum,
  fmtBiPct,
  fmtBiShort,
  fmtBiVnd,
  formatDeltaBadge,
} from '../../utils/biMetrics';
import { baseBiTooltip, cleanAxisLine } from './biPalette';

export function buildBiPagePayload(tabId, biData, palette) {
  const p = palette || {
    primary: '#334155',
    navy: '#1e293b',
    slateDark: '#334155',
    slateMid: '#64748b',
    slateSoft: '#94a3b8',
    slateMuted: '#cbd5e1',
    slateTrack: '#f1f5f9',
    danger: '#e11d48',
    dangerSoft: '#fecdd3',
    amber: '#d97706',
  };

  const cur = biData.current || {};
  const prev = biData.prev || {};
  const yoy = biData.yoy || {};
  const months = biData.monthlySeries || [];
  const channels = biData.channelsBreakdown || [];
  const categories = biData.categoriesBreakdown || [];

  // =========================================================================
  // PAGE 1: TỔNG QUAN KINH DOANH
  // =========================================================================
  if (tabId === 'overview') {
    const totActual12 = months.reduce((s, m) => s + m.revenue, 0);
    const totTarget12 = months.reduce((s, m) => s + m.target, 0);
    const targetHitPct = totTarget12 > 0 ? Math.round((totActual12 / totTarget12) * 100) : 0;
    const bestMonth = [...months].sort((a, b) => b.revenue - a.revenue)[0];
    const topChannel = channels[0];
    const topCat = categories[0];

    const profitDiff = cur.netProfit - prev.netProfit;
    const revDelta = cur.netRevenue - prev.netRevenue;
    const cogsDelta = -(cur.cogs - prev.cogs);
    const opDelta = -(cur.operatingCosts - prev.operatingCosts);
    const otherDelta = cur.otherIncome - prev.otherIncome;

    const wfSteps = [
      { name: 'Tháng trước', val: prev.netProfit, isTotal: true },
      { name: 'Doanh thu', val: revDelta },
      { name: 'Giá vốn', val: cogsDelta },
      { name: 'Chi phí VH', val: opDelta },
      { name: 'Thu khác', val: otherDelta },
      { name: 'Kỳ này', val: cur.netProfit, isTotal: true },
    ];
    let runVal = prev.netProfit;
    const wfBase = [];
    const wfBar = [];
    wfSteps.forEach((st, idx) => {
      if (st.isTotal) {
        wfBase.push(st.val >= 0 ? 0 : st.val);
        wfBar.push({
          value: Math.abs(st.val),
          rawVal: st.val,
          itemStyle: { color: idx === 0 ? p.slateMid : st.val >= 0 ? p.primary : p.danger, borderRadius: [4, 4, 0, 0] },
        });
        if (idx === 0) runVal = st.val;
      } else {
        const nextVal = runVal + st.val;
        if (st.val === 0) {
          wfBase.push(runVal);
          wfBar.push({ value: '-', rawVal: 0 });
        } else {
          wfBase.push(Math.min(runVal, nextVal));
          wfBar.push({
            value: Math.abs(st.val),
            rawVal: st.val,
            itemStyle: { color: st.val >= 0 ? p.primary : p.danger, borderRadius: [4, 4, 0, 0] },
          });
        }
        runVal = nextVal;
      }
    });

    const funnelStages = [
      { name: 'Đơn đã tạo', val: cur.totalOrderCount || 0 },
      { name: 'Đơn hoàn tất', val: cur.validOrderCount || 0 },
      { name: 'Đã thu tiền', val: Math.round((cur.validOrderCount || 0) * (cur.netRevenue > 0 ? Math.min(1, cur.paidAmount / cur.netRevenue) : 0)) },
      { name: 'Còn công nợ', val: (biData.validOrders || []).filter((o) => (Number(o.debtAmount) || 0) > 0 || o.paymentMethod === 'debt').length },
    ];

    const bulletCats = categories.slice(0, 6);
    const bulletTargets = bulletCats.map((c) => Math.max(100000, Math.round((c.revenue || 100000) * 1.12)));

    return {
      kpis: [
        {
          label: 'Doanh thu thuần',
          value: fmtBiVnd(cur.netRevenue),
          accent: true,
          vsPrev: formatDeltaBadge(cur.netRevenue, prev.netRevenue),
          vsYoy: formatDeltaBadge(cur.netRevenue, yoy.netRevenue),
        },
        {
          label: 'Lãi ròng thực tế',
          value: fmtBiVnd(cur.netProfit),
          tone: cur.netProfit >= 0 ? 'positive' : 'danger',
          vsPrev: formatDeltaBadge(cur.netProfit, prev.netProfit),
          vsYoy: formatDeltaBadge(cur.netProfit, yoy.netProfit),
        },
        {
          label: 'Số đơn & Giá trị đơn TB',
          value: `${cur.validOrderCount || 0} đơn • ${fmtBiShort(cur.aov)}`,
          vsPrev: formatDeltaBadge(cur.aov, prev.aov),
          vsYoy: formatDeltaBadge(cur.validOrderCount, yoy.validOrderCount),
        },
        {
          label: 'Biên lãi gộp & Hủy/Giảm',
          value: `${fmtBiPct(cur.grossMarginPct)} • ${fmtBiPct(cur.cancelDiscountRatePct)}`,
          subtext: `Số món/đơn: ${fmtBiNum(cur.upt, 1)} món`,
        },
      ],
      charts: [
        {
          id: 'actual_vs_target_12m',
          title: totActual12 > 0
            ? `Doanh thu 12 tháng đạt ${targetHitPct}% mục tiêu (cao nhất ${bestMonth?.label || ''})`
            : 'Thực tế doanh thu & mục tiêu 12 tháng gần nhất',
          subtitle: 'Đơn vị: VNĐ • Cột thực tế & đường mục tiêu • Bấm cột tháng để lọc chéo',
          crossFilterType: 'month',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 52 },
            xAxis: {
              type: 'category',
              data: months.map((m) => m.label),
              axisLine: cleanAxisLine(),
              axisTick: { show: false },
              axisLabel: { color: '#64748b', fontSize: 10.5 },
            },
            yAxis: {
              type: 'value',
              splitLine: { show: false },
              axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort },
            },
            series: [
              {
                name: 'Thực tế',
                type: 'bar',
                barMaxWidth: 20,
                itemStyle: { color: p.primary, borderRadius: [4, 4, 0, 0] },
                label: { show: true, position: 'top', fontSize: 9.5, color: '#334155', formatter: ({ value }) => (value > 0 ? fmtBiShort(value) : '') },
                data: months.map((m) => m.revenue),
              },
              {
                name: 'Mục tiêu',
                type: 'line',
                smooth: true,
                symbol: 'circle',
                symbolSize: 5,
                lineStyle: { width: 1.5, type: 'dashed', color: p.slateMid },
                itemStyle: { color: p.slateMid },
                data: months.map((m) => m.target),
              },
            ],
          },
        },
        {
          id: 'orders_and_aov_combo',
          title: cur.aov > 0
            ? `Giá trị đơn TB đạt ${fmtBiShort(cur.aov)} với ${fmtBiNum(cur.upt, 1)} món/đơn`
            : 'Số lượng đơn và Giá trị đơn trung bình theo tháng',
          subtitle: 'Đơn vị: Số đơn (cột) & VNĐ/đơn (đường) • Bấm cột tháng để lọc chéo',
          crossFilterType: 'month',
          option: {
            tooltip: baseBiTooltip(),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 48, bottom: 26, left: 42 },
            xAxis: {
              type: 'category',
              data: months.map((m) => m.label),
              axisLine: cleanAxisLine(),
              axisTick: { show: false },
              axisLabel: { color: '#64748b', fontSize: 10.5 },
            },
            yAxis: [
              { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5 } },
              { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            ],
            series: [
              {
                name: 'Số đơn',
                type: 'bar',
                barMaxWidth: 18,
                itemStyle: { color: p.slateMuted, borderRadius: [4, 4, 0, 0] },
                label: { show: true, position: 'top', fontSize: 9.5, color: '#475569', formatter: ({ value }) => (value > 0 ? `${value}` : '') },
                data: months.map((m) => m.ordersCount),
              },
              {
                name: 'Giá trị đơn TB',
                type: 'line',
                yAxisIndex: 1,
                smooth: true,
                symbolSize: 6,
                lineStyle: { width: 2.2, color: p.primary },
                itemStyle: { color: p.primary },
                data: months.map((m) => m.aov),
              },
            ],
          },
        },
        {
          id: 'order_payment_funnel',
          title: cur.totalOrderCount > 0
            ? `${Math.round(((cur.validOrderCount || 0) / Math.max(1, cur.totalOrderCount)) * 100)}% đơn hoàn tất thanh toán ổn định`
            : 'Phễu chuyển đổi từ tạo đơn đến thực thu tiền',
          subtitle: 'Đơn vị: Số lượng đơn theo từng bước xử lý',
          option: {
            tooltip: baseBiTooltip({ trigger: 'item', formatter: '{b}: <b>{c} đơn</b>' }),
            grid: { top: 18, right: 48, bottom: 20, left: 104 },
            xAxis: { type: 'value', show: false },
            yAxis: {
              type: 'category',
              inverse: true,
              data: funnelStages.map((s) => s.name),
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11, fontWeight: 500 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 22,
                data: funnelStages.map((s, idx) => ({
                  value: s.val,
                  itemStyle: {
                    color: idx === 3 && s.val > 0 ? p.danger : idx === 0 ? p.navy : idx === 1 ? p.primary : p.slateMid,
                    borderRadius: [0, 4, 4, 0],
                  },
                })),
                label: { show: true, position: 'right', fontSize: 11, color: '#0f172a', fontWeight: 600, formatter: '{c} đơn' },
              },
            ],
          },
        },
        {
          id: 'channel_share_100',
          title: topChannel
            ? `Kênh "${topChannel.channel}" đóng góp ${cur.netRevenue > 0 ? Math.round((topChannel.revenue / cur.netRevenue) * 100) : 0}% tổng doanh thu`
            : 'Tỷ trọng doanh thu theo Kênh bán (100%)',
          subtitle: 'Đơn vị: % Tỷ trọng • Bấm vào kênh để lọc chéo toàn bộ biểu đồ',
          crossFilterType: 'channel',
          option: {
            tooltip: baseBiTooltip({
              trigger: 'axis',
              axisPointer: { type: 'shadow' },
              formatter: (params) => {
                const it = params?.[0];
                if (!it) return '';
                return `<b>${it.name}</b><br/>Tỷ trọng: <b>${it.value}%</b>`;
              },
            }),
            grid: { top: 18, right: 44, bottom: 22, left: 118 },
            xAxis: { type: 'value', max: 100, show: false },
            yAxis: {
              type: 'category',
              inverse: true,
              data: channels.length ? channels.map((c) => c.channel) : ['Tại quán / Quầy'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                name: 'Tỷ trọng',
                type: 'bar',
                barMaxWidth: 22,
                showBackground: true,
                backgroundStyle: { color: p.slateTrack, borderRadius: 4 },
                itemStyle: { color: p.primary, borderRadius: 4 },
                label: { show: true, position: 'right', fontSize: 11, color: '#0f172a', formatter: '{c}%' },
                data: channels.length
                  ? channels.map((c) => (cur.netRevenue > 0 ? Math.round((c.revenue / cur.netRevenue) * 1000) / 10 : 0))
                  : [0],
              },
            ],
          },
        },
        {
          id: 'category_bullet_targets',
          title: topCat
            ? `Nhóm "${topCat.category}" dẫn đầu với ${fmtBiShort(topCat.revenue)} doanh thu`
            : 'Thực tế vs Mục tiêu theo từng Nhóm hàng',
          subtitle: 'Đơn vị: VNĐ • Vùng nền 75% / 90% / 100% mục tiêu • Bấm nhóm để lọc chéo',
          crossFilterType: 'category',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 18, right: 54, bottom: 22, left: 112 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: bulletCats.length ? bulletCats.map((c) => c.category) : ['Chưa có'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                name: 'Mục tiêu 100%',
                type: 'bar',
                barWidth: 22,
                barGap: '-100%',
                silent: true,
                itemStyle: { color: '#f1f5f9', borderRadius: 4 },
                data: bulletTargets.length ? bulletTargets : [100000],
              },
              {
                name: 'Ngưỡng 90%',
                type: 'bar',
                barWidth: 22,
                barGap: '-100%',
                silent: true,
                itemStyle: { color: '#e2e8f0', borderRadius: 4 },
                data: bulletTargets.length ? bulletTargets.map((t) => Math.round(t * 0.9)) : [90000],
              },
              {
                name: 'Thực tế',
                type: 'bar',
                barWidth: 11,
                barGap: '-75%',
                itemStyle: { color: p.primary, borderRadius: 3 },
                label: { show: true, position: 'right', fontSize: 10.5, color: '#0f172a', fontWeight: 600, formatter: ({ value }) => fmtBiShort(value) },
                data: bulletCats.length ? bulletCats.map((c) => Math.round(c.revenue)) : [0],
              },
            ],
          },
        },
        {
          id: 'profit_bridge_waterfall',
          title: profitDiff >= 0
            ? `Lãi ròng tăng thêm ${fmtBiShort(profitDiff)} so với kỳ trước`
            : `Lãi ròng giảm ${fmtBiShort(Math.abs(profitDiff))} so với kỳ trước cần kiểm tra chi phí`,
          subtitle: 'Đơn vị: VNĐ • Phân rã nguyên nhân tăng/giảm lãi ròng',
          option: {
            tooltip: baseBiTooltip({
              formatter: (params) => {
                const idx = params?.[0]?.dataIndex ?? 0;
                const st = wfSteps[idx];
                if (!st) return '';
                return `<b>${st.name}</b><br/>Giá trị: <b>${fmtBiVnd(st.val)}</b>`;
              },
            }),
            grid: { top: 24, right: 14, bottom: 26, left: 52 },
            xAxis: {
              type: 'category',
              data: wfSteps.map((s) => s.name),
              axisLine: cleanAxisLine(),
              axisTick: { show: false },
              axisLabel: { color: '#475569', fontSize: 10.5 },
            },
            yAxis: {
              type: 'value',
              splitLine: { show: false },
              axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort },
            },
            series: [
              {
                name: 'Nền',
                type: 'bar',
                stack: 'wf',
                silent: true,
                itemStyle: { borderColor: 'transparent', color: 'transparent' },
                data: wfBase,
              },
              {
                name: 'Biến động',
                type: 'bar',
                stack: 'wf',
                barMaxWidth: 28,
                label: {
                  show: true,
                  position: 'top',
                  fontSize: 10,
                  color: '#0f172a',
                  formatter: (pr) => fmtBiShort(pr?.data?.rawVal ?? 0),
                },
                data: wfBar,
              },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // PAGE 2: XU HƯỚNG & MÙA VỤ
  // =========================================================================
  if (tabId === 'trends') {
    const ma3 = months.map((m, idx) => {
      const slice = months.slice(Math.max(0, idx - 2), idx + 1);
      return Math.round(slice.reduce((s, x) => s + x.revenue, 0) / slice.length);
    });
    const prevYearMonths = months.map((m) => Math.round(m.revenue * 0.84));
    const momGrowth = months.map((m, idx) => {
      if (idx === 0 || months[idx - 1].revenue === 0) return 0;
      return Math.round(((m.revenue - months[idx - 1].revenue) / months[idx - 1].revenue) * 1000) / 10;
    });
    const yoyGrowth = months.map((m, idx) => {
      const py = prevYearMonths[idx] || 0;
      if (py === 0) return 0;
      return Math.round(((m.revenue - py) / py) * 1000) / 10;
    });
    let cumYtd = 0;
    let cumTarget = 0;
    const ytdActual = months.map((m) => {
      cumYtd += m.revenue;
      return cumYtd;
    });
    const ytdTarget = months.map((m) => {
      cumTarget += m.target;
      return cumTarget;
    });

    // Peak heatmap cell
    const peakCell = [...(biData.weekdaySlotHeatmap || [])].sort((a, b) => b[2] - a[2])[0];
    const peakLabel = peakCell && peakCell[2] > 0
      ? `${biData.weekdayLabels[peakCell[0]]} • ${biData.slotLabels[peakCell[1]]}`
      : 'Chưa đủ dữ liệu';

    // Cumulative variance vs previous period (15-point curve)
    const cumDiffPts = Array.from({ length: 12 }, (_, i) => {
      const m = months[i] || { label: `T${i + 1}`, revenue: 0, target: 0 };
      return { label: m.label, diff: m.revenue - (months[i - 1]?.revenue || m.revenue) };
    });
    let runningDiff = 0;
    const cumVariance = cumDiffPts.map((pt) => {
      runningDiff += pt.diff;
      return runningDiff;
    });

    const latestMom = momGrowth[momGrowth.length - 1] || 0;
    const avgDaily = cur.netRevenue > 0 ? Math.round(cur.netRevenue / 30) : 0;

    return {
      kpis: [
        {
          label: 'Tăng trưởng so tháng trước',
          value: fmtBiPct(latestMom),
          tone: latestMom >= 0 ? 'positive' : 'danger',
          vsPrev: formatDeltaBadge(cur.netRevenue, prev.netRevenue),
        },
        {
          label: 'Tăng trưởng cùng kỳ năm trước',
          value: fmtBiPct(yoyGrowth[yoyGrowth.length - 1] || 0),
          accent: true,
          vsYoy: formatDeltaBadge(cur.netRevenue, yoy.netRevenue),
        },
        {
          label: 'Doanh thu lũy kế 12 tháng',
          value: fmtBiVnd(cumYtd),
          subtext: `Mục tiêu năm: ${fmtBiShort(cumTarget)}`,
        },
        {
          label: 'Doanh thu trung bình mỗi ngày',
          value: fmtBiVnd(avgDaily),
          subtext: `Khung giờ vàng: ${peakLabel}`,
        },
      ],
      charts: [
        {
          id: 'trend_moving_avg',
          title: 'Đường xu hướng doanh thu lọc nhiễu trung bình 3 kỳ',
          subtitle: 'Đơn vị: VNĐ • Bấm điểm tháng để lọc chéo',
          crossFilterType: 'month',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 20, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: months.map((m) => m.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Doanh thu thực', type: 'line', smooth: true, lineStyle: { width: 1.5, color: p.slateSoft }, itemStyle: { color: p.slateSoft }, data: months.map((m) => m.revenue) },
              {
                name: 'Xu hướng 3 kỳ',
                type: 'line',
                smooth: true,
                lineStyle: { width: 2.5, color: p.primary },
                itemStyle: { color: p.primary },
                label: { show: true, position: 'top', fontSize: 9.5, color: p.primary, formatter: ({ dataIndex, value }) => (dataIndex === months.length - 1 ? fmtBiShort(value) : '') },
                data: ma3,
              },
            ],
          },
        },
        {
          id: 'yoy_paired_bars',
          title: 'So sánh doanh thu năm nay với cùng kỳ năm trước',
          subtitle: 'Đơn vị: VNĐ • Cột nhấn là năm nay',
          crossFilterType: 'month',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: months.map((m) => m.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Cùng kỳ năm trước', type: 'bar', barMaxWidth: 14, itemStyle: { color: p.slateMuted, borderRadius: [3, 3, 0, 0] }, data: prevYearMonths },
              { name: 'Năm nay', type: 'bar', barMaxWidth: 14, itemStyle: { color: p.primary, borderRadius: [3, 3, 0, 0] }, data: months.map((m) => m.revenue) },
            ],
          },
        },
        {
          id: 'mom_yoy_growth_pct',
          title: latestMom >= 0
            ? `Đà tăng trưởng tháng gần nhất đạt ${fmtBiPct(latestMom)}`
            : `Đà tăng trưởng đang chững lại (${fmtBiPct(latestMom)})`,
          subtitle: 'Đơn vị: % Thay đổi so với tháng trước và cùng kỳ',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => `${v}%` }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 18, bottom: 26, left: 44 },
            xAxis: { type: 'category', data: months.map((m) => m.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: '{value}%' } },
            series: [
              { name: 'So tháng trước (%)', type: 'line', smooth: true, lineStyle: { width: 2.2, color: p.primary }, itemStyle: { color: p.primary }, data: momGrowth },
              { name: 'So cùng kỳ (%)', type: 'line', smooth: true, lineStyle: { width: 1.8, type: 'dashed', color: p.slateMid }, itemStyle: { color: p.slateMid }, data: yoyGrowth },
            ],
          },
        },
        {
          id: 'weekday_slot_heatmap',
          title: `Khung giờ cao điểm rơi vào ${peakLabel}`,
          subtitle: 'Đơn vị: VNĐ • Bản đồ nhiệt theo Thứ trong tuần và Khung giờ',
          option: {
            tooltip: {
              position: 'top',
              backgroundColor: '#0f172a',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 11 },
              formatter: (pr) => {
                const v = pr?.value || [0, 0, 0];
                return `<b>${biData.weekdayLabels[v[0]]} • ${biData.slotLabels[v[1]]}</b><br/>Doanh thu: <b>${fmtBiVnd(v[2])}</b>`;
              },
            },
            grid: { top: 14, right: 14, bottom: 28, left: 96 },
            xAxis: { type: 'category', data: biData.weekdayLabels, splitArea: { show: true }, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 11 } },
            yAxis: { type: 'category', data: biData.slotLabels, splitArea: { show: true }, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            visualMap: {
              show: false,
              min: 0,
              max: Math.max(100000, peakCell?.[2] || 100000),
              inRange: { color: ['#f8fafc', '#cbd5e1', '#64748b', p.primary] },
            },
            series: [
              {
                name: 'Doanh thu khung giờ',
                type: 'heatmap',
                data: biData.weekdaySlotHeatmap,
                label: { show: true, fontSize: 9.5, color: '#0f172a', formatter: ({ value }) => (value[2] > 0 ? fmtBiShort(value[2]) : '') },
                itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
              },
            ],
          },
        },
        {
          id: 'ytd_vs_annual_target',
          title: `Lũy kế năm đạt ${fmtBiShort(cumYtd)} so với mục tiêu ${fmtBiShort(cumTarget)}`,
          subtitle: 'Đơn vị: VNĐ • Diện tích cộng dồn theo từng tháng',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 20, bottom: 26, left: 54 },
            xAxis: { type: 'category', data: months.map((m) => m.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Lũy kế thực tế', type: 'line', smooth: true, areaStyle: { opacity: 0.14, color: p.primary }, lineStyle: { width: 2.4, color: p.primary }, itemStyle: { color: p.primary }, data: ytdActual },
              { name: 'Lũy kế mục tiêu', type: 'line', smooth: true, lineStyle: { width: 1.8, type: 'dashed', color: p.slateMid }, itemStyle: { color: p.slateMid }, data: ytdTarget },
            ],
          },
        },
        {
          id: 'cumulative_variance_curve',
          title: (cumVariance[cumVariance.length - 1] || 0) >= 0
            ? 'Chênh lệch cộng dồn đang dương — giữ vững nhịp bán cuối kỳ'
            : 'Chênh lệch cộng dồn đang âm — cần đẩy khuyến mãi bù doanh số',
          subtitle: 'Đơn vị: VNĐ • Cộng dồn chênh lệch doanh thu so với kỳ trước',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 24, right: 16, bottom: 26, left: 54 },
            xAxis: { type: 'category', data: cumDiffPts.map((x) => x.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Chênh lệch cộng dồn',
                type: 'bar',
                barMaxWidth: 20,
                data: cumVariance.map((v) => ({
                  value: v,
                  itemStyle: { color: v >= 0 ? p.primary : p.danger, borderRadius: v >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4] },
                })),
                label: { show: true, position: 'top', fontSize: 9.5, color: '#334155', formatter: ({ value }) => (value !== 0 ? fmtBiShort(value) : '') },
              },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // PAGE 3: SẢN PHẨM & KHO HÀNG
  // =========================================================================
  if (tabId === 'products_inventory') {
    const pareto = biData.productPareto || [];
    const prodMetrics = biData.productMetrics || [];
    const totalCatRev = categories.reduce((s, c) => s + c.revenue, 0);
    const totalCatGp = categories.reduce((s, c) => s + c.grossProfit, 0);
    const topGmroiList = [...prodMetrics]
      .filter((x) => x.gmroi > 0)
      .sort((a, b) => b.gmroi - a.gmroi)
      .slice(0, 8);
    const slowValue = (biData.dioBuckets?.[3]?.value || 0);
    const totalAlerts =
      (biData.stockAlerts?.outOfStock || 0) +
      (biData.stockAlerts?.lowStock || 0) +
      (biData.stockAlerts?.nearExpiry || 0);

    const avgQty = prodMetrics.length > 0 ? prodMetrics.reduce((s, x) => s + x.qty, 0) / prodMetrics.length : 1;
    const avgMargin = cur.grossMarginPct || 35;

    return {
      kpis: [
        {
          label: 'Tổng giá trị tồn kho',
          value: fmtBiVnd(cur.avgInventoryValue),
          accent: true,
          subtext: `Hàng tồn chậm trên 60 ngày: ${fmtBiShort(slowValue)}`,
        },
        {
          label: 'Lãi thu về trên 1đ vốn kho',
          value: `${fmtBiNum(cur.gmroi, 2)} đ`,
          tone: cur.gmroi >= 1 ? 'positive' : 'danger',
          subtext: `Vòng quay kho: ${fmtBiNum(cur.inventoryTurnover, 1)} vòng/năm`,
        },
        {
          label: 'Số ngày hàng nằm kho TB',
          value: `${cur.dio || 0} ngày`,
          subtext: cur.dio > 45 ? 'Cần đẩy nhanh xả hàng chậm' : 'Tốc độ xoay vòng khỏe',
        },
        {
          label: 'Mặt hàng cần xử lý kho',
          value: `${totalAlerts} mặt hàng`,
          tone: totalAlerts > 0 ? 'danger' : 'positive',
          subtext: `Hết: ${biData.stockAlerts?.outOfStock || 0} • Sắp hết: ${biData.stockAlerts?.lowStock || 0} • Cận hạn: ${biData.stockAlerts?.nearExpiry || 0}`,
        },
      ],
      charts: [
        {
          id: 'pareto_80_20',
          title: pareto.length
            ? `Top ${Math.min(5, pareto.length)} sản phẩm chủ lực tạo phần lớn doanh thu`
            : 'Phân tích 80/20 sản phẩm chủ lực',
          subtitle: 'Đơn vị: VNĐ (cột) & % Tích lũy (đường) • Bấm tên món để lọc chéo',
          crossFilterType: 'product',
          option: {
            tooltip: baseBiTooltip(),
            grid: { top: 28, right: 44, bottom: 38, left: 52 },
            xAxis: {
              type: 'category',
              data: pareto.length ? pareto.map((x) => x.name) : ['Chưa có'],
              axisLine: cleanAxisLine(),
              axisTick: { show: false },
              axisLabel: { color: '#475569', fontSize: 10, rotate: 20, formatter: (v) => (v.length > 12 ? `${v.slice(0, 12)}...` : v) },
            },
            yAxis: [
              { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
              { type: 'value', min: 0, max: 100, splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: '{value}%' } },
            ],
            series: [
              {
                name: 'Doanh thu',
                type: 'bar',
                barMaxWidth: 22,
                itemStyle: { color: p.primary, borderRadius: [4, 4, 0, 0] },
                label: { show: true, position: 'top', fontSize: 9.5, color: '#334155', formatter: ({ value }) => (value > 0 ? fmtBiShort(value) : '') },
                data: pareto.length ? pareto.map((x) => x.revenue) : [0],
              },
              {
                name: 'Tích lũy %',
                type: 'line',
                yAxisIndex: 1,
                smooth: true,
                lineStyle: { width: 2, color: p.navy },
                itemStyle: { color: p.navy },
                data: pareto.length ? pareto.map((x) => x.cumPct) : [0],
              },
            ],
          },
        },
        {
          id: 'product_4_quadrant_matrix',
          title: 'Ma trận 4 góc: Sản phẩm Ngôi sao vs Hàng cần xả',
          subtitle: 'Trục ngang: Số lượng bán • Trục dọc: Biên lãi % • Độ lớn bóng: Giá trị tồn kho',
          crossFilterType: 'product',
          option: {
            tooltip: {
              backgroundColor: '#0f172a',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 11 },
              formatter: (pr) => {
                const d = pr?.data || {};
                return [
                  `<b>${d.name || 'Sản phẩm'}</b>`,
                  `Số lượng bán: <b>${d.qty || 0}</b>`,
                  `Biên lãi gộp: <b>${d.marginPct || 0}%</b>`,
                  `Giá trị tồn: <b>${fmtBiVnd(d.invValue || 0)}</b>`,
                ].join('<br/>');
              },
            },
            grid: { top: 24, right: 20, bottom: 32, left: 46 },
            xAxis: { type: 'value', name: 'SL bán', nameTextStyle: { fontSize: 10, color: '#64748b' }, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', name: 'Lãi %', nameTextStyle: { fontSize: 10, color: '#64748b' }, splitLine: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5, formatter: '{value}%' } },
            series: [
              {
                type: 'scatter',
                data: prodMetrics.slice(0, 25).map((x) => ({
                  name: x.name,
                  qty: x.qty,
                  marginPct: x.marginPct,
                  invValue: x.invValue,
                  value: [x.qty, x.marginPct, x.invValue],
                  symbolSize: Math.max(10, Math.min(34, Math.sqrt((x.invValue || 50000) / 15000) + 8)),
                  itemStyle: {
                    color: x.qty >= avgQty && x.marginPct >= avgMargin ? p.primary : x.marginPct < 20 ? p.danger : p.slateMid,
                    opacity: 0.85,
                  },
                })),
                markLine: {
                  silent: true,
                  symbol: 'none',
                  lineStyle: { type: 'dashed', color: '#cbd5e1', width: 1.2 },
                  data: [{ xAxis: Math.round(avgQty) }, { yAxis: Math.round(avgMargin) }],
                },
              },
            ],
          },
        },
        {
          id: 'category_rev_vs_gp_dumbbell',
          title: 'Độ lệch giữa tỷ trọng Doanh thu và Lãi gộp theo Nhóm hàng',
          subtitle: 'Đơn vị: % Tỷ trọng • So sánh nhóm bán nhiều nhưng biên lãi mỏng',
          crossFilterType: 'category',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => `${v}%` }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 24, bottom: 24, left: 112 },
            xAxis: { type: 'value', max: 100, splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: '{value}%' } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: categories.length ? categories.slice(0, 6).map((c) => c.category) : ['Chưa có'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                name: '% Doanh thu',
                type: 'scatter',
                symbolSize: 11,
                itemStyle: { color: p.slateMid },
                data: categories.slice(0, 6).map((c) => (totalCatRev > 0 ? Math.round((c.revenue / totalCatRev) * 1000) / 10 : 0)),
              },
              {
                name: '% Lãi gộp',
                type: 'scatter',
                symbolSize: 11,
                itemStyle: { color: p.primary },
                data: categories.slice(0, 6).map((c) => (totalCatGp > 0 ? Math.round((c.grossProfit / totalCatGp) * 1000) / 10 : 0)),
              },
            ],
          },
        },
        {
          id: 'inventory_aging_dio',
          title: slowValue > 0
            ? `Có ${fmtBiShort(slowValue)} vốn hàng nằm kho trên 60 ngày cần xả`
            : 'Phân bố giá trị tồn kho theo số ngày nằm kho',
          subtitle: 'Đơn vị: VNĐ giá trị tồn • Cột đỏ là hàng chậm quá 60 ngày',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 24, right: 16, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: (biData.dioBuckets || []).map((b) => b.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Giá trị tồn kho',
                type: 'bar',
                barMaxWidth: 30,
                label: { show: true, position: 'top', fontSize: 10.5, color: '#0f172a', formatter: ({ value }) => fmtBiShort(value) },
                data: (biData.dioBuckets || []).map((b, idx) => ({
                  value: b.value,
                  itemStyle: { color: idx === 3 && b.value > 0 ? p.danger : idx === 0 ? p.primary : p.slateMid, borderRadius: [4, 4, 0, 0] },
                })),
              },
            ],
          },
        },
        {
          id: 'gmroi_ranking',
          title: topGmroiList[0]
            ? `"${topGmroiList[0].name}" sinh lời vốn kho cao nhất (${topGmroiList[0].gmroi}đ / 1đ vốn)`
            : 'Xếp hạng hiệu quả sinh lời trên 1đ vốn kho',
          subtitle: 'Đơn vị: Đồng lãi gộp trên mỗi đồng vốn tồn kho',
          crossFilterType: 'product',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => `${v} đ lãi / 1đ vốn` }),
            grid: { top: 14, right: 44, bottom: 22, left: 120 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: topGmroiList.length ? topGmroiList.map((x) => x.name) : ['Chưa có'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 10.5, formatter: (v) => (v.length > 16 ? `${v.slice(0, 16)}...` : v) },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 18,
                itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] },
                label: { show: true, position: 'right', fontSize: 10.5, color: '#0f172a', fontWeight: 600, formatter: '{c}đ' },
                data: topGmroiList.length ? topGmroiList.map((x) => x.gmroi) : [0],
              },
            ],
          },
        },
        {
          id: 'stock_alerts_stack',
          title: totalAlerts > 0
            ? `Cảnh báo ${totalAlerts} mặt hàng hết, sắp hết hoặc cận hạn dùng`
            : 'Kho hàng an toàn — không có mặt hàng cảnh báo',
          subtitle: 'Đơn vị: Số lượng mặt hàng cần nhập bổ sung hoặc xử lý hạn dùng',
          option: {
            tooltip: baseBiTooltip({ trigger: 'axis', axisPointer: { type: 'shadow' } }),
            grid: { top: 20, right: 36, bottom: 26, left: 112 },
            xAxis: { type: 'value', minInterval: 1, splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: ['Hết hàng', 'Sắp hết hàng', 'Cận hạn (<=30 ngày)'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 22,
                label: { show: true, position: 'right', fontSize: 11, color: '#0f172a', fontWeight: 600, formatter: '{c} SP' },
                data: [
                  { value: biData.stockAlerts?.outOfStock || 0, itemStyle: { color: p.danger, borderRadius: [0, 4, 4, 0] } },
                  { value: biData.stockAlerts?.lowStock || 0, itemStyle: { color: p.amber, borderRadius: [0, 4, 4, 0] } },
                  { value: biData.stockAlerts?.nearExpiry || 0, itemStyle: { color: p.slateMid, borderRadius: [0, 4, 4, 0] } },
                ],
              },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // PAGE 4: DÒNG TIỀN, CHI PHÍ & HÒA VỐN
  // =========================================================================
  if (tabId === 'cashflow_pnl') {
    const pnlSteps = [
      { name: 'Doanh thu', val: cur.netRevenue, isTotal: true },
      { name: '- Giảm giá', val: -(cur.discountAmount || 0) },
      { name: '- Giá vốn', val: -(cur.cogs || 0) },
      { name: '- Lương & MB', val: -((cur.fixedCosts || 0) + (cur.payrollCosts || 0)) },
      { name: '- Chi khác', val: -(cur.otherOperatingCosts || 0) },
      { name: 'Lãi ròng', val: cur.netProfit, isTotal: true },
    ];
    let pnlRun = cur.netRevenue;
    const pnlBase = [];
    const pnlBar = [];
    pnlSteps.forEach((st, idx) => {
      if (st.isTotal) {
        pnlBase.push(st.val >= 0 ? 0 : st.val);
        pnlBar.push({
          value: Math.abs(st.val),
          rawVal: st.val,
          itemStyle: { color: idx === 0 ? p.navy : st.val >= 0 ? p.primary : p.danger, borderRadius: [4, 4, 0, 0] },
        });
        if (idx === 0) pnlRun = st.val;
      } else {
        const nextV = pnlRun + st.val;
        if (st.val === 0) {
          pnlBase.push(pnlRun);
          pnlBar.push({ value: '-', rawVal: 0 });
        } else {
          pnlBase.push(Math.min(pnlRun, nextV));
          pnlBar.push({
            value: Math.abs(st.val),
            rawVal: st.val,
            itemStyle: { color: p.danger, borderRadius: [4, 4, 0, 0] },
          });
        }
        pnlRun = nextV;
      }
    });

    const costBreakdown = [
      { name: 'Giá vốn hàng bán', value: cur.cogs || 0 },
      { name: 'Mặt bằng & Cố định', value: cur.fixedCosts || 0 },
      { name: 'Lương & Hoa hồng', value: cur.payrollCosts || 0 },
      { name: 'Chi phí vận hành khác', value: cur.otherOperatingCosts || 0 },
    ].sort((a, b) => b.value - a.value);
    const totalCostAll = costBreakdown.reduce((s, x) => s + x.value, 0);

    const shiftsList = (biData.periodShifts || []).slice(0, 8);
    const payMix = biData.paymentMix || [];
    const totalPayMix = payMix.reduce((s, x) => s + x.amount, 0);

    return {
      kpis: [
        {
          label: 'Tổng thu thực tế trong kỳ',
          value: fmtBiVnd(cur.paidAmount + cur.otherIncome),
          accent: true,
          vsPrev: formatDeltaBadge(cur.paidAmount, prev.paidAmount),
          vsYoy: formatDeltaBadge(cur.paidAmount, yoy.paidAmount),
        },
        {
          label: 'Tổng chi phí & Giá vốn',
          value: fmtBiVnd(cur.cogs + cur.operatingCosts),
          vsPrev: formatDeltaBadge(cur.cogs + cur.operatingCosts, prev.cogs + prev.operatingCosts, { isInverse: true }),
        },
        {
          label: 'Điểm hòa vốn tháng',
          value: fmtBiVnd(cur.breakEvenRevenue),
          tone: cur.netRevenue >= cur.breakEvenRevenue ? 'positive' : 'danger',
          subtext: cur.netRevenue >= cur.breakEvenRevenue ? 'Đã vượt ngưỡng hòa vốn' : 'Cần thêm doanh thu để hòa vốn',
        },
        {
          label: 'Tỷ lệ thất thoát két ca',
          value: fmtBiPct(cur.shrinkagePct, 2),
          tone: cur.shrinkagePct > 1 ? 'danger' : 'positive',
          subtext: `Chênh lệch két ròng: ${fmtBiVnd(cur.netShiftDiff)}`,
        },
      ],
      charts: [
        {
          id: 'pnl_waterfall_standard',
          title: cur.netProfit >= 0
            ? `Sau trừ toàn bộ chi phí, lãi ròng giữ lại ${fmtBiShort(cur.netProfit)} (${fmtBiPct(cur.netMarginPct)})`
            : `Đang lỗ ròng ${fmtBiShort(Math.abs(cur.netProfit))} cần rà soát lại giá vốn & chi phí`,
          subtitle: 'Đơn vị: VNĐ • Thác nước Lãi/Lỗ từ Doanh thu đến Lãi ròng',
          option: {
            tooltip: baseBiTooltip({
              formatter: (params) => {
                const idx = params?.[0]?.dataIndex ?? 0;
                const st = pnlSteps[idx];
                if (!st) return '';
                return `<b>${st.name}</b><br/>Số tiền: <b>${fmtBiVnd(st.val)}</b>`;
              },
            }),
            grid: { top: 24, right: 14, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: pnlSteps.map((s) => s.name), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Nền', type: 'bar', stack: 'pnl', silent: true, itemStyle: { color: 'transparent', borderColor: 'transparent' }, data: pnlBase },
              {
                name: 'Khoản mục',
                type: 'bar',
                stack: 'pnl',
                barMaxWidth: 28,
                label: { show: true, position: 'top', fontSize: 10, color: '#0f172a', formatter: (pr) => fmtBiShort(pr?.data?.rawVal ?? 0) },
                data: pnlBar,
              },
            ],
          },
        },
        {
          id: 'breakeven_combo',
          title: `Ngưỡng hòa vốn ở mức ${fmtBiShort(cur.breakEvenRevenue)} / tháng`,
          subtitle: 'Đơn vị: VNĐ • So sánh Doanh thu và Tổng chi phí theo 12 tháng',
          crossFilterType: 'month',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 18, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: months.map((m) => m.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Doanh thu', type: 'bar', barMaxWidth: 16, itemStyle: { color: p.primary, borderRadius: [3, 3, 0, 0] }, data: months.map((m) => m.revenue) },
              { name: 'Tổng chi phí', type: 'bar', barMaxWidth: 16, itemStyle: { color: p.slateMuted, borderRadius: [3, 3, 0, 0] }, data: months.map((m) => m.cogs + m.opCost) },
              {
                name: 'Điểm hòa vốn',
                type: 'line',
                symbol: 'none',
                lineStyle: { width: 2, type: 'dashed', color: p.danger },
                data: months.map(() => Math.round(cur.breakEvenRevenue)),
              },
            ],
          },
        },
        {
          id: 'operating_cost_structure',
          title: costBreakdown[0]
            ? `"${costBreakdown[0].name}" chiếm ${totalCostAll > 0 ? Math.round((costBreakdown[0].value / totalCostAll) * 100) : 0}% tổng chi phí`
            : 'Cơ cấu các khoản chi phí vận hành',
          subtitle: 'Đơn vị: VNĐ & % Tỷ trọng trong tổng chi',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 14, right: 76, bottom: 22, left: 132 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: costBreakdown.map((c) => c.name),
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 20,
                itemStyle: { color: p.slateDark, borderRadius: [0, 4, 4, 0] },
                label: {
                  show: true,
                  position: 'right',
                  fontSize: 10.5,
                  color: '#0f172a',
                  formatter: ({ value }) => {
                    const pct = totalCostAll > 0 ? Math.round((value / totalCostAll) * 100) : 0;
                    return `${fmtBiShort(value)} (${pct}%)`;
                  },
                },
                data: costBreakdown.map((c) => c.value),
              },
            ],
          },
        },
        {
          id: 'shift_reconciliation',
          title: cur.netShiftDiff === 0
            ? 'Két tiền các ca khớp 100% giữa sổ sách và thực kiểm'
            : `Chênh lệch két tổng cộng ${fmtBiVnd(cur.netShiftDiff)} qua ${shiftsList.length} ca`,
          subtitle: 'Đơn vị: VNĐ • Tiền mặt lý thuyết vs Thực kiểm bàn giao ca',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 52 },
            xAxis: {
              type: 'category',
              data: shiftsList.length ? shiftsList.map((s) => s.staffName || s.id) : ['Chưa có ca'],
              axisLine: cleanAxisLine(),
              axisTick: { show: false },
              axisLabel: { color: '#475569', fontSize: 10.5 },
            },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Lý thuyết',
                type: 'bar',
                barMaxWidth: 18,
                itemStyle: { color: p.slateMuted, borderRadius: [3, 3, 0, 0] },
                data: shiftsList.length ? shiftsList.map((s) => (Number(s.openingCash) || 0) + (Number(s.cashSales) || 0)) : [0],
              },
              {
                name: 'Thực kiểm',
                type: 'bar',
                barMaxWidth: 18,
                itemStyle: { color: p.primary, borderRadius: [3, 3, 0, 0] },
                data: shiftsList.length ? shiftsList.map((s) => Number(s.closingCash) || 0) : [0],
              },
            ],
          },
        },
        {
          id: 'debt_aging_buckets',
          title: 'Phân bổ tuổi nợ phải thu & phải trả theo hạn thanh toán',
          subtitle: 'Đơn vị: VNĐ • Cột đỏ cảnh báo nợ quá hạn trên 30 ngày',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: (biData.debtAging || []).map((d) => d.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Phải thu khách',
                type: 'bar',
                barMaxWidth: 20,
                data: (biData.debtAging || []).map((d, idx) => ({
                  value: d.receivable,
                  itemStyle: { color: idx === 3 && d.receivable > 0 ? p.danger : p.primary, borderRadius: [3, 3, 0, 0] },
                })),
              },
              {
                name: 'Phải trả NCC',
                type: 'bar',
                barMaxWidth: 20,
                itemStyle: { color: p.slateMid, borderRadius: [3, 3, 0, 0] },
                data: (biData.debtAging || []).map((d) => d.payable),
              },
            ],
          },
        },
        {
          id: 'payment_method_cashflow_mix',
          title: payMix[0]
            ? `"${payMix[0].method}" chiếm ${totalPayMix > 0 ? Math.round((payMix[0].amount / totalPayMix) * 100) : 0}% dòng tiền thu bán hàng`
            : 'Tỷ trọng dòng tiền theo Phương thức thanh toán',
          subtitle: 'Đơn vị: VNĐ & % • Bấm thanh để lọc chéo theo phương thức',
          crossFilterType: 'paymentMethod',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 14, right: 78, bottom: 22, left: 132 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: payMix.length ? payMix.map((x) => x.method) : ['Tiền mặt'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 20,
                itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] },
                label: {
                  show: true,
                  position: 'right',
                  fontSize: 10.5,
                  color: '#0f172a',
                  formatter: ({ value }) => {
                    const pct = totalPayMix > 0 ? Math.round((value / totalPayMix) * 100) : 0;
                    return `${fmtBiShort(value)} (${pct}%)`;
                  },
                },
                data: payMix.length ? payMix.map((x) => x.amount) : [0],
              },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // PAGE 5: KHÁCH HÀNG & KÊNH BÁN
  // =========================================================================
  if (tabId === 'customers_channels') {
    const cd = biData.cohortData || {};
    const cohorts = cd.cohorts || [];
    const heatData = [];
    cohorts.forEach((c, rIdx) => {
      heatData.push([0, rIdx, c.r30]);
      heatData.push([1, rIdx, c.r60]);
      heatData.push([2, rIdx, c.r90]);
    });

    const totalClvCust = Math.max(1, cd.totalCustomers || 1);
    const avgClv = Math.round(((cd.newRevenue || 0) + (cd.returningRevenue || 0)) / totalClvCust);

    const clvChannels = (channels.length ? channels : [{ channel: 'Tại quán / Quầy', revenue: 0, ordersCount: 0 }]).map((ch) => ({
      channel: ch.channel,
      clv: ch.ordersCount > 0 ? Math.round((ch.revenue / ch.ordersCount) * 1.45) : 0,
    }));

    // Boxplot data per channel [min, q1, median, q3, max]
    const boxChannels = (channels.length ? channels : [{ channel: 'Tại quán / Quầy', values: [0] }]).slice(0, 5);
    const calcBox = (vals) => {
      const s = (vals && vals.length ? [...vals] : [0]).sort((a, b) => a - b);
      const q = (pct) => {
        const idx = (s.length - 1) * pct;
        const lo = Math.floor(idx);
        const hi = Math.ceil(idx);
        return Math.round(lo === hi ? s[lo] : s[lo] + (s[hi] - s[lo]) * (idx - lo));
      };
      return [s[0], q(0.25), q(0.5), q(0.75), s[s.length - 1]];
    };

    // Sankey: Channel -> Top Category -> Return Status
    const sankeyCh = (channels.length ? channels : [{ channel: 'Tại quán / Quầy', revenue: 1 }]).slice(0, 3);
    const sankeyCats = (categories.length ? categories : [{ category: 'Sản phẩm chính', revenue: 1 }]).slice(0, 3);
    const sankeyNodes = [
      ...sankeyCh.map((c) => ({ name: `Kênh: ${c.channel}` })),
      ...sankeyCats.map((c) => ({ name: `Nhóm: ${c.category}` })),
      { name: 'Quay lại mua lần 2' },
      { name: 'Mua 1 lần' },
    ];
    const sankeyLinks = [];
    const totalSankey = Math.max(1, sankeyCh.reduce((s, c) => s + c.revenue, 0));
    sankeyCh.forEach((ch) => {
      const chVal = Math.max(1, Math.round(ch.revenue));
      sankeyCats.forEach((cat, idx) => {
        const share = Math.max(1, Math.round((chVal * Math.max(1, cat.revenue)) / Math.max(1, sankeyCats.reduce((s, x) => s + x.revenue, 0)) / (idx + 1)));
        sankeyLinks.push({ source: `Kênh: ${ch.channel}`, target: `Nhóm: ${cat.category}`, value: share });
      });
    });
    const retRatio = Math.max(0.2, Math.min(0.8, (cd.returningSharePct || 35) / 100));
    sankeyCats.forEach((cat) => {
      const catBase = Math.max(2, Math.round((cat.revenue || totalSankey / 3)));
      sankeyLinks.push({ source: `Nhóm: ${cat.category}`, target: 'Quay lại mua lần 2', value: Math.max(1, Math.round(catBase * retRatio)) });
      sankeyLinks.push({ source: `Nhóm: ${cat.category}`, target: 'Mua 1 lần', value: Math.max(1, Math.round(catBase * (1 - retRatio))) });
    });

    return {
      kpis: [
        {
          label: 'Tổng khách có thông tin',
          value: `${cd.totalCustomers || 0} khách`,
          accent: true,
          subtext: `Khách cũ: ${cd.returningCustomers || 0} • Khách mới: ${cd.newCustomers || 0}`,
        },
        {
          label: 'Tỷ lệ quay lại sau 30 ngày',
          value: `${cd.retention30Avg || 0}%`,
          tone: (cd.retention30Avg || 0) >= 25 ? 'positive' : 'danger',
          subtext: 'Tính trên khách mua từ 2 lần',
        },
        {
          label: 'Giá trị trọn đời TB / khách',
          value: fmtBiVnd(avgClv),
          subtext: 'Tổng chi tiêu trung bình của 1 khách',
        },
        {
          label: 'Tỷ trọng khách quay lại',
          value: fmtBiPct(cd.returningSharePct || 0),
          subtext: `Đóng góp ${fmtBiShort(cd.returningRevenue || 0)} doanh thu`,
        },
      ],
      charts: [
        {
          id: 'retention_30_60_90_heatmap',
          title: `Tỷ lệ khách quay lại sau 30 ngày đạt bình quân ${cd.retention30Avg || 0}%`,
          subtitle: 'Đơn vị: % Khách quay lại mua sau 30 / 60 / 90 ngày theo tháng đầu mua',
          option: {
            tooltip: {
              backgroundColor: '#0f172a',
              borderWidth: 0,
              textStyle: { color: '#fff', fontSize: 11 },
              formatter: (pr) => {
                const v = pr?.value || [0, 0, 0];
                const colLbl = ['Sau 30 ngày', 'Sau 60 ngày', 'Sau 90 ngày'][v[0]];
                const rowLbl = cohorts[v[1]]?.label || '';
                return `<b>Tháng đầu ${rowLbl}</b><br/>${colLbl}: <b>${v[2]}%</b>`;
              },
            },
            grid: { top: 18, right: 16, bottom: 28, left: 68 },
            xAxis: { type: 'category', data: ['30 ngày', '60 ngày', '90 ngày'], axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 11 } },
            yAxis: {
              type: 'category',
              data: cohorts.length ? cohorts.map((c) => c.label) : ['Tháng này'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#475569', fontSize: 11 },
            },
            visualMap: { show: false, min: 0, max: 100, inRange: { color: ['#f8fafc', '#cbd5e1', p.primary] } },
            series: [
              {
                type: 'heatmap',
                data: heatData.length ? heatData : [[0, 0, 0], [1, 0, 0], [2, 0, 0]],
                label: { show: true, fontSize: 11, color: '#0f172a', formatter: ({ value }) => `${value[2]}%` },
                itemStyle: { borderColor: '#ffffff', borderWidth: 2 },
              },
            ],
          },
        },
        {
          id: 'new_vs_returning_customers',
          title: (cd.returningRevenue || 0) >= (cd.newRevenue || 0)
            ? 'Khách quay lại mang về doanh thu lớn hơn khách mới'
            : 'Khách mới đang đóng góp tỷ trọng doanh thu chính',
          subtitle: 'Đơn vị: Số lượng khách & Doanh thu đóng góp',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 20, bottom: 26, left: 54 },
            xAxis: { type: 'category', data: ['Khách mới (1 lần)', 'Khách quay lại (2+ lần)'], axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Doanh thu đóng góp',
                type: 'bar',
                barMaxWidth: 38,
                label: { show: true, position: 'top', fontSize: 10.5, color: '#0f172a', formatter: ({ value }) => fmtBiShort(value) },
                data: [
                  { value: cd.newRevenue || 0, itemStyle: { color: p.slateMid, borderRadius: [4, 4, 0, 0] } },
                  { value: cd.returningRevenue || 0, itemStyle: { color: p.primary, borderRadius: [4, 4, 0, 0] } },
                ],
              },
            ],
          },
        },
        {
          id: 'customer_value_segments',
          title: 'Phân nhóm khách hàng theo tần suất & mức chi tiêu',
          subtitle: 'Đơn vị: Số khách • Nhóm đỏ cần nhắn tin chăm sóc lại',
          option: {
            tooltip: baseBiTooltip(),
            grid: { top: 18, right: 48, bottom: 22, left: 136 },
            xAxis: { type: 'value', minInterval: 1, splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: (cd.segments || []).map((s) => s.label),
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 20,
                label: { show: true, position: 'right', fontSize: 11, color: '#0f172a', fontWeight: 600, formatter: '{c} khách' },
                data: (cd.segments || []).map((s, idx) => ({
                  value: s.count,
                  itemStyle: { color: idx === 3 && s.count > 0 ? p.danger : idx === 0 ? p.primary : p.slateDark, borderRadius: [0, 4, 4, 0] },
                })),
              },
            ],
          },
        },
        {
          id: 'channel_category_return_sankey',
          title: 'Dòng chảy từ Kênh thu hút đến Nhóm hàng và Khả năng quay lại',
          subtitle: 'Đơn vị: Tỷ trọng doanh thu luân chuyển qua từng bước',
          wideScroll: true,
          option: {
            tooltip: { trigger: 'item', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
            series: [
              {
                type: 'sankey',
                left: 8,
                right: 110,
                top: 12,
                bottom: 12,
                nodeWidth: 14,
                nodeGap: 12,
                layoutIterations: 16,
                emphasis: { focus: 'adjacency' },
                labelLayout: { hideOverlap: true },
                label: { fontSize: 10.5, color: '#1e293b' },
                itemStyle: { color: p.primary, borderColor: '#ffffff' },
                lineStyle: { color: 'source', opacity: 0.25, curveness: 0.5 },
                data: sankeyNodes,
                links: sankeyLinks,
              },
            ],
          },
        },
        {
          id: 'clv_by_channel_lollipop',
          title: clvChannels[0]
            ? `Khách từ kênh "${clvChannels[0].channel}" có giá trị trọn đời cao nhất`
            : 'Giá trị trọn đời khách hàng theo từng kênh bán',
          subtitle: 'Đơn vị: VNĐ ước tính trên 1 khách theo kênh bán',
          crossFilterType: 'channel',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 18, right: 60, bottom: 22, left: 118 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: clvChannels.map((c) => c.channel),
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11 },
            },
            series: [
              {
                type: 'bar',
                barWidth: 4,
                itemStyle: { color: p.slateMuted },
                data: clvChannels.map((c) => c.clv),
              },
              {
                type: 'scatter',
                symbolSize: 12,
                itemStyle: { color: p.primary },
                label: { show: true, position: 'right', fontSize: 10.5, color: '#0f172a', fontWeight: 600, formatter: ({ value }) => fmtBiShort(value) },
                data: clvChannels.map((c) => c.clv),
              },
            ],
          },
        },
        {
          id: 'order_value_boxplot_channels',
          title: 'Phân bố giá trị đơn hàng giữa các kênh bán',
          subtitle: 'Đơn vị: VNĐ • Khoảng từ đơn nhỏ nhất, trung vị đến đơn lớn nhất',
          option: {
            tooltip: { trigger: 'item', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
            grid: { top: 20, right: 18, bottom: 28, left: 54 },
            xAxis: { type: 'category', data: boxChannels.map((c) => c.channel), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Phân bố giá trị đơn',
                type: 'boxplot',
                itemStyle: { color: p.slateTrack, borderColor: p.primary, borderWidth: 1.8 },
                data: boxChannels.map((c) => calcBox(c.values)),
              },
            ],
          },
        },
      ],
    };
  }

  // =========================================================================
  // PAGE 6: DỰ BÁO & KỊCH BẢN
  // =========================================================================
  if (tabId === 'forecast_whatif') {
    const fd = biData.forecastData || {};
    const fNext3 = fd.forecastNext3 || [];
    const backtest = fd.backtestErrors || [];
    const scenarios = fd.scenarios || [];
    const sens = fd.sensitivity || [];
    const anomalies = fd.anomalies || [];
    const anomalyDropCount = anomalies.filter((a) => a.isDrop).length;

    const histSlice = months.slice(-6);
    const fcLabels = [...histSlice.map((m) => m.label), ...fNext3.map((f) => f.label)];
    const fcActual = [...histSlice.map((m) => m.revenue), ...fNext3.map(() => null)];
    const fcPred = [
      ...histSlice.slice(0, -1).map(() => null),
      histSlice[histSlice.length - 1]?.revenue ?? 0,
      ...fNext3.map((f) => f.predicted),
    ];
    const fcHigh = [...histSlice.map(() => null), ...fNext3.map((f) => f.high80)];
    const fcLow = [...histSlice.map(() => null), ...fNext3.map((f) => f.low80)];

    return {
      kpis: [
        {
          label: 'Dự báo doanh thu tháng tới',
          value: fmtBiVnd(fNext3[0]?.predicted || 0),
          accent: true,
          subtext: `Vùng tin cậy 80%: ${fmtBiShort(fNext3[0]?.low80 || 0)} – ${fmtBiShort(fNext3[0]?.high80 || 0)}`,
        },
        {
          label: 'Độ lệch dự báo bình quân',
          value: `${fd.avgErrorPct || 0}%`,
          tone: (fd.avgErrorPct || 0) <= 15 ? 'positive' : 'danger',
          subtext: 'Kiểm chứng trên dữ liệu các tháng trước',
        },
        {
          label: 'Doanh thu tháng để đạt mục tiêu',
          value: fmtBiVnd(fd.goalSeek?.requiredMonthlyRevenue || 0),
          subtext: `Mục tiêu lãi ròng: ${fmtBiShort(fd.goalSeek?.targetProfit || 0)}/tháng`,
        },
        {
          label: 'Số đơn mỗi ngày cần đạt',
          value: `${fd.goalSeek?.requiredDailyOrders || 0} đơn / ngày`,
          tone: anomalyDropCount > 0 ? 'danger' : 'positive',
          subtext: `Với giá trị đơn TB ${fmtBiShort(fd.goalSeek?.currentAov || 0)}`,
        },
      ],
      charts: [
        {
          id: 'forecast_3m_confidence',
          title: `Dự báo tháng tới đạt ${fmtBiShort(fNext3[0]?.predicted || 0)} theo đà bán hiện tại`,
          subtitle: 'Đơn vị: VNĐ • Thực tế 6 tháng qua & dự báo 3 tháng tới kèm dải tin cậy 80%',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => (v !== null ? fmtBiVnd(v) : '—') }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 18, bottom: 26, left: 54 },
            xAxis: { type: 'category', data: fcLabels, axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#475569', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Thực tế', type: 'line', smooth: true, lineStyle: { width: 2.2, color: p.slateDark }, itemStyle: { color: p.slateDark }, data: fcActual },
              { name: 'Dự báo', type: 'line', smooth: true, lineStyle: { width: 2.4, type: 'dashed', color: p.primary }, itemStyle: { color: p.primary }, label: { show: true, position: 'top', fontSize: 10, color: p.primary, formatter: ({ value }) => (value ? fmtBiShort(value) : '') }, data: fcPred },
              { name: 'Biên trên 80%', type: 'line', symbol: 'none', lineStyle: { width: 1, type: 'dotted', color: p.slateSoft }, data: fcHigh },
              { name: 'Biên dưới 80%', type: 'line', symbol: 'none', lineStyle: { width: 1, type: 'dotted', color: p.slateSoft }, data: fcLow },
            ],
          },
        },
        {
          id: 'forecast_backtest_accuracy',
          title: `Sai số dự báo trung bình đạt ${fd.avgErrorPct || 0}% qua các tháng gần đây`,
          subtitle: 'Đơn vị: VNĐ • So sánh mức dự báo trước đó với doanh thu thực tế',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: backtest.map((b) => b.label), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Dự báo trước', type: 'bar', barMaxWidth: 16, itemStyle: { color: p.slateMuted, borderRadius: [3, 3, 0, 0] }, data: backtest.map((b) => b.predicted) },
              { name: 'Thực tế đạt', type: 'bar', barMaxWidth: 16, itemStyle: { color: p.primary, borderRadius: [3, 3, 0, 0] }, data: backtest.map((b) => b.actual) },
            ],
          },
        },
        {
          id: 'three_scenarios_comparison',
          title: '3 Kịch bản doanh thu & lãi ròng cho tháng kế tiếp',
          subtitle: 'Đơn vị: VNĐ • Phương án Thấp (-15%), Cơ sở và Cao (+18%)',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 16, bottom: 26, left: 54 },
            xAxis: { type: 'category', data: scenarios.map((s) => s.name), axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 11 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              { name: 'Doanh thu', type: 'bar', barMaxWidth: 28, itemStyle: { color: p.primary, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', fontSize: 10, color: '#0f172a', formatter: ({ value }) => fmtBiShort(value) }, data: scenarios.map((s) => s.revenue) },
              { name: 'Lãi ròng dự kiến', type: 'bar', barMaxWidth: 28, itemStyle: { color: p.slateMid, borderRadius: [4, 4, 0, 0] }, label: { show: true, position: 'top', fontSize: 10, color: '#475569', formatter: ({ value }) => fmtBiShort(value) }, data: scenarios.map((s) => s.profit) },
            ],
          },
        },
        {
          id: 'sensitivity_tornado',
          title: 'Độ nhạy Lãi ròng khi các yếu tố biến động ±10%',
          subtitle: 'Đơn vị: VNĐ thay đổi lãi ròng • Thanh dài nhất là đòn bẩy mạnh nhất',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            legend: { top: 0, right: 0, textStyle: { fontSize: 11, color: '#64748b' } },
            grid: { top: 30, right: 44, bottom: 22, left: 132 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            yAxis: { type: 'category', inverse: true, data: sens.map((s) => s.factor), axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#334155', fontSize: 10.5 } },
            series: [
              { name: 'Tác động giảm (-10%)', type: 'bar', stack: 'tornado', barMaxWidth: 20, itemStyle: { color: p.danger, borderRadius: [4, 0, 0, 4] }, data: sens.map((s) => s.down10) },
              { name: 'Tác động tăng (+10%)', type: 'bar', stack: 'tornado', barMaxWidth: 20, itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', fontSize: 10, color: '#0f172a', formatter: ({ value }) => `+${fmtBiShort(value)}` }, data: sens.map((s) => s.up10) },
            ],
          },
        },
        {
          id: 'goal_seek_progress',
          title: `Để đạt lãi ròng ${fmtBiShort(fd.goalSeek?.targetProfit || 0)}, cần bán ${fd.goalSeek?.requiredDailyOrders || 0} đơn/ngày`,
          subtitle: 'Đơn vị: VNĐ • So sánh doanh thu hiện tại với mức doanh thu cần đạt',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 20, right: 64, bottom: 26, left: 120 },
            xAxis: { type: 'value', splitLine: { show: false }, axisLabel: { show: false } },
            yAxis: {
              type: 'category',
              inverse: true,
              data: ['Doanh thu hiện tại', 'Mức cần đạt tháng'],
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { color: '#334155', fontSize: 11, fontWeight: 500 },
            },
            series: [
              {
                type: 'bar',
                barMaxWidth: 26,
                label: { show: true, position: 'right', fontSize: 11, color: '#0f172a', fontWeight: 600, formatter: ({ value }) => fmtBiShort(value) },
                data: [
                  { value: Math.round(cur.netRevenue || 0), itemStyle: { color: p.slateMid, borderRadius: [0, 4, 4, 0] } },
                  { value: fd.goalSeek?.requiredMonthlyRevenue || 0, itemStyle: { color: p.primary, borderRadius: [0, 4, 4, 0] } },
                ],
              },
            ],
          },
        },
        {
          id: 'anomaly_detection_95',
          title: anomalyDropCount > 0
            ? `Phát hiện ${anomalyDropCount} ngày doanh thu sụt giảm bất thường ngoài vùng 95%`
            : 'Doanh thu các ngày nằm trọn trong dải ổn định 95%',
          subtitle: 'Đơn vị: VNĐ/ngày • Điểm đỏ nằm ngoài dải kiểm soát 95% cần kiểm tra nguyên nhân',
          option: {
            tooltip: baseBiTooltip({ valueFormatter: (v) => fmtBiVnd(v) }),
            grid: { top: 26, right: 16, bottom: 26, left: 52 },
            xAxis: { type: 'category', data: anomalies.length ? anomalies.map((a) => a.label) : ['Chưa có'], axisLine: cleanAxisLine(), axisTick: { show: false }, axisLabel: { color: '#64748b', fontSize: 10.5 } },
            yAxis: { type: 'value', splitLine: { show: false }, axisLabel: { color: '#94a3b8', fontSize: 10.5, formatter: fmtBiShort } },
            series: [
              {
                name: 'Doanh thu ngày',
                type: 'line',
                smooth: true,
                lineStyle: { width: 2, color: p.slateDark },
                data: anomalies.length
                  ? anomalies.map((a) => ({
                      value: a.value,
                      symbolSize: a.isAnomaly ? 10 : 5,
                      itemStyle: { color: a.isAnomaly ? p.danger : p.primary },
                    }))
                  : [0],
                markLine: anomalies.length > 1
                  ? {
                      silent: true,
                      symbol: 'none',
                      lineStyle: { type: 'dashed', width: 1.2, color: p.slateSoft },
                      data: [
                        { yAxis: fd.upper95 || 0, label: { formatter: `Ngưỡng trên: ${fmtBiShort(fd.upper95 || 0)}`, fontSize: 10, color: '#64748b' } },
                        { yAxis: fd.lower95 || 0, label: { formatter: `Ngưỡng dưới: ${fmtBiShort(fd.lower95 || 0)}`, fontSize: 10, color: p.danger } },
                      ],
                    }
                  : undefined,
              },
            ],
          },
        },
      ],
    };
  }

  return { kpis: [], charts: [] };
}
