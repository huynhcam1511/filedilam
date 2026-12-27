import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Package,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import FilterDropdown from '../components/FilterDropdown';
import { filterByPeriod, summarizePeriodFinancials } from '../services/quota';

const fmtVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Hôm nay' },
  { id: '7d', label: '7 ngày' },
  { id: 'month', label: 'Tháng này' },
  { id: 'all', label: 'Tất cả' },
];

function buildReportGroups(preset) {
  const hasShipping = Boolean(preset?.enableShipping);
  const hasChannel = Boolean(preset?.enableChannel);
  const itemWord = preset?.id === 'spa_salon' ? 'dịch vụ & sản phẩm' : 'sản phẩm';

  const groups = [
    {
      id: 'sales',
      title: 'Báo cáo bán hàng',
      icon: ShoppingBag,
      items: [
        { id: 'sales_time', label: 'Doanh thu theo thời gian' },
        { id: 'sales_product', label: `Doanh thu theo ${itemWord}` },
        { id: 'sales_channel', label: hasChannel ? 'Doanh thu theo kênh bán & thanh toán' : 'Doanh thu theo phương thức thanh toán' },
      ],
    },
    {
      id: 'profit',
      title: 'Báo cáo lợi nhuận',
      icon: Wallet,
      items: [
        { id: 'profit_summary', label: 'Báo cáo lợi nhuận tổng hợp' },
        { id: 'profit_order', label: 'Lợi nhuận theo hóa đơn / phiếu' },
        { id: 'profit_product', label: `Lợi nhuận theo ${itemWord}` },
      ],
    },
    {
      id: 'returns',
      title: hasShipping ? 'Báo cáo hoàn hàng' : 'Báo cáo hủy / hoàn phiếu',
      icon: RotateCcw,
      items: [
        { id: 'returns_order', label: hasShipping ? 'Hoàn hàng / Hủy đơn theo đơn hàng' : 'Danh sách phiếu hủy / hoàn tiền' },
        ...(hasChannel ? [{ id: 'returns_channel', label: 'Hoàn hàng theo kênh bán' }] : []),
      ],
    },
  ];

  if (hasShipping) {
    groups.push({
      id: 'ecom',
      title: 'Báo cáo chuyên sàn TMĐT & COD',
      icon: Store,
      items: [
        { id: 'ecom_fees', label: 'Chi phí sàn & giảm trừ doanh thu Sàn' },
        { id: 'ecom_cod', label: 'Đối soát COD theo kênh & ĐVVC' },
      ],
    });
  }

  groups.push(
    {
      id: 'inventory',
      title: preset?.id === 'spa_salon' ? 'Báo cáo kho vật tư & mỹ phẩm' : 'Báo cáo kho hàng',
      icon: Package,
      items: [
        { id: 'inv_valuation', label: 'Tồn kho & giá trị hàng tồn' },
        { id: 'inv_lowstock', label: 'Sắp hết hàng cần nhập thêm' },
      ],
    },
    {
      id: 'customers',
      title: 'Báo cáo khách hàng & đối tác',
      icon: Users,
      items: [
        { id: 'cust_top', label: 'Khách hàng chi tiêu nhiều nhất' },
        { id: 'cust_debt', label: 'Công nợ khách hàng & nhà cung cấp' },
      ],
    }
  );

  return groups;
}

export default function ReportsCatalogPage({
  orders = [],
  products = [],
  cashbook = [],
  partners = [],
  preset = null,
  period = 'month',
  onChangePeriod,
  onGoOverview,
}) {
  const [query, setQuery] = useState('');
  const [activeReportId, setActiveReportId] = useState('');

  const reportGroups = useMemo(() => buildReportGroups(preset), [preset]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reportGroups;
    return reportGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (it) => it.label.toLowerCase().includes(q) || g.title.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [query, reportGroups]);

  const activeReportMeta = useMemo(() => {
    for (const g of reportGroups) {
      const found = g.items.find((i) => i.id === activeReportId);
      if (found) return { ...found, groupTitle: g.title };
    }
    return null;
  }, [activeReportId, reportGroups]);

  const reportData = useMemo(() => {
    if (!activeReportId) return null;
    const periodOrders = filterByPeriod(orders || [], period);
    const validOrders = periodOrders.filter(
      (o) => o.status !== 'refunded' && o.shippingStatus !== 'returned' && o.shippingStatus !== 'cancelled'
    );
    const returnedOrders = periodOrders.filter(
      (o) => o.status === 'refunded' || o.shippingStatus === 'returned' || o.shippingStatus === 'cancelled'
    );
    const costMap = {};
    (products || []).forEach((p) => {
      const c = Number(p.cost) || 0;
      if (p.id) costMap[p.id] = c;
      if (p.name) costMap[p.name] = c;
    });

    const calcOrderCost = (o) =>
      (o.items || []).reduce((sum, it) => {
        const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
        return sum + unitCost * (Number(it.qty) || 0);
      }, 0);

    if (activeReportId === 'sales_time') {
      const byDay = new Map();
      validOrders.forEach((o) => {
        const key = o.dateStr || o.date || 'Không rõ ngày';
        const cur = byDay.get(key) || { date: key, count: 0, qty: 0, revenue: 0 };
        cur.count += 1;
        cur.qty += (o.items || []).reduce((s, i) => s + (Number(i.qty) || 0), 0);
        cur.revenue += Number(o.total) || 0;
        byDay.set(key, cur);
      });
      const rows = Array.from(byDay.values());
      const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
      return {
        kpis: [
          { label: 'Tổng doanh thu', value: fmtVnd(totalRev), accent: true },
          { label: 'Tổng số đơn', value: `${validOrders.length} đơn` },
          { label: 'Giá trị TB / đơn', value: fmtVnd(validOrders.length ? totalRev / validOrders.length : 0) },
        ],
        columns: [
          { key: 'date', label: 'Ngày' },
          { key: 'count', label: 'Số đơn', align: 'right' },
          { key: 'qty', label: 'SL sản phẩm', align: 'right' },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'sales_product' || activeReportId === 'profit_product') {
      const byProd = new Map();
      validOrders.forEach((o) => {
        (o.items || []).forEach((it) => {
          const key = it.name || it.id || 'Sản phẩm';
          const qty = Number(it.qty) || 0;
          const rev = (Number(it.price) || 0) * qty;
          const unitCost = costMap[it.id] ?? costMap[it.name] ?? Math.round((Number(it.price) || 0) * 0.45);
          const cost = unitCost * qty;
          const cur = byProd.get(key) || { name: key, qty: 0, revenue: 0, cost: 0, profit: 0 };
          cur.qty += qty;
          cur.revenue += rev;
          cur.cost += cost;
          cur.profit += rev - cost;
          byProd.set(key, cur);
        });
      });
      const rows = Array.from(byProd.values())
        .map((r) => ({
          ...r,
          margin: r.revenue > 0 ? `${Math.round((r.profit / r.revenue) * 100)}%` : '0%',
        }))
        .sort((a, b) => b.revenue - a.revenue);
      const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
      const totalProfit = rows.reduce((s, r) => s + r.profit, 0);
      return {
        kpis: [
          { label: 'Tổng doanh thu SP', value: fmtVnd(totalRev), accent: true },
          { label: 'Tổng lãi gộp', value: fmtVnd(totalProfit) },
          { label: 'Số mặt hàng đã bán', value: `${rows.length} mã` },
        ],
        columns:
          activeReportId === 'profit_product'
            ? [
                { key: 'name', label: 'Sản phẩm' },
                { key: 'qty', label: 'SL bán', align: 'right' },
                { key: 'revenue', label: 'Doanh thu', align: 'right', money: true },
                { key: 'cost', label: 'Giá vốn', align: 'right', money: true },
                { key: 'profit', label: 'Lãi gộp', align: 'right', money: true },
                { key: 'margin', label: 'Biên lãi', align: 'right' },
              ]
            : [
                { key: 'name', label: 'Sản phẩm' },
                { key: 'qty', label: 'SL bán', align: 'right' },
                { key: 'revenue', label: 'Doanh thu', align: 'right', money: true },
              ],
        rows,
      };
    }

    if (activeReportId === 'sales_channel') {
      const byCh = new Map();
      validOrders.forEach((o) => {
        const key = o.channel || (o.paymentMethod === 'vietqr' ? 'Tại quầy (VietQR)' : o.paymentMethod === 'debt' ? 'Bán ghi nợ' : 'Tại quầy (Tiền mặt)');
        const cur = byCh.get(key) || { channel: key, count: 0, revenue: 0, fee: 0 };
        cur.count += 1;
        cur.revenue += Number(o.total) || 0;
        cur.fee += Number(o.platformFee) || 0;
        byCh.set(key, cur);
      });
      const rows = Array.from(byCh.values())
        .map((r) => ({ ...r, net: r.revenue - r.fee }))
        .sort((a, b) => b.revenue - a.revenue);
      const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
      return {
        kpis: [
          { label: 'Tổng doanh thu', value: fmtVnd(totalRev), accent: true },
          { label: 'Số kênh hoạt động', value: `${rows.length} kênh` },
          { label: 'Tổng phí sàn', value: fmtVnd(rows.reduce((s, r) => s + r.fee, 0)) },
        ],
        columns: [
          { key: 'channel', label: 'Kênh bán / Phương thức' },
          { key: 'count', label: 'Số đơn', align: 'right' },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true },
          { key: 'fee', label: 'Phí sàn', align: 'right', money: true },
          { key: 'net', label: 'Thực thu', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'profit_summary') {
      const fin = summarizePeriodFinancials({ orders, cashbook, products, period });
      const rows = [
        { item: 'Doanh thu bán hàng', amount: fin.orderTotal },
        { item: 'Thu khác ngoài quầy', amount: fin.extraIn },
        { item: 'Giá vốn hàng bán (COGS)', amount: -fin.totalCogs },
        { item: 'Lợi nhuận gộp', amount: fin.grossProfit },
        { item: 'Tổng chi phí & nhập hàng', amount: -fin.totalOut },
        { item: 'Lợi nhuận ròng dòng tiền', amount: fin.netCashflow },
      ];
      return {
        kpis: [
          { label: 'Tổng thu', value: fmtVnd(fin.totalIn) },
          { label: 'Lãi gộp', value: fmtVnd(fin.grossProfit) },
          { label: 'Lãi ròng dòng tiền', value: fmtVnd(fin.netCashflow), accent: true },
        ],
        columns: [
          { key: 'item', label: 'Hạng mục tài chính' },
          { key: 'amount', label: 'Giá trị (VNĐ)', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'profit_order') {
      const rows = validOrders.slice(0, 200).map((o) => {
        const rev = Number(o.total) || 0;
        const cost = calcOrderCost(o);
        const fee = Number(o.platformFee) || 0;
        return {
          id: o.id,
          date: o.dateStr || o.date || '—',
          channel: o.channel || 'Tại quầy',
          revenue: rev,
          cost,
          profit: rev - cost - fee,
        };
      });
      const totalProfit = rows.reduce((s, r) => s + r.profit, 0);
      return {
        kpis: [
          { label: 'Số đơn tính lãi', value: `${rows.length} đơn` },
          { label: 'Tổng lãi sau giá vốn & phí', value: fmtVnd(totalProfit), accent: true },
        ],
        columns: [
          { key: 'id', label: 'Mã đơn', mono: true },
          { key: 'date', label: 'Ngày' },
          { key: 'channel', label: 'Kênh bán' },
          { key: 'revenue', label: 'Doanh thu', align: 'right', money: true },
          { key: 'cost', label: 'Giá vốn', align: 'right', money: true },
          { key: 'profit', label: 'Lãi gộp', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'returns_order' || activeReportId === 'returns_channel') {
      if (activeReportId === 'returns_channel') {
        const byCh = new Map();
        returnedOrders.forEach((o) => {
          const key = o.channel || 'Tại quầy';
          const cur = byCh.get(key) || { channel: key, count: 0, value: 0 };
          cur.count += 1;
          cur.value += Number(o.total) || 0;
          byCh.set(key, cur);
        });
        const rows = Array.from(byCh.values()).sort((a, b) => b.count - a.count);
        return {
          kpis: [
            { label: 'Tổng đơn hoàn / hủy', value: `${returnedOrders.length} đơn` },
            { label: 'Giá trị hàng hoàn', value: fmtVnd(returnedOrders.reduce((s, o) => s + (Number(o.total) || 0), 0)) },
          ],
          columns: [
            { key: 'channel', label: 'Kênh bán' },
            { key: 'count', label: 'Số đơn hoàn', align: 'right' },
            { key: 'value', label: 'Giá trị hoàn', align: 'right', money: true },
          ],
          rows,
        };
      }
      const rows = returnedOrders.map((o) => ({
        id: o.id,
        date: o.dateStr || o.date || '—',
        channel: o.channel || 'Tại quầy',
        status: o.shippingStatus === 'returned' ? 'Hoàn hàng' : o.shippingStatus === 'cancelled' ? 'Đã hủy' : 'Hoàn tiền',
        total: Number(o.total) || 0,
      }));
      return {
        kpis: [
          { label: 'Tổng đơn hoàn / hủy', value: `${rows.length} đơn` },
          { label: 'Giá trị hoàn', value: fmtVnd(rows.reduce((s, r) => s + r.total, 0)) },
        ],
        columns: [
          { key: 'id', label: 'Mã đơn', mono: true },
          { key: 'date', label: 'Ngày' },
          { key: 'channel', label: 'Kênh bán' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'total', label: 'Giá trị', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'ecom_fees' || activeReportId === 'ecom_cod') {
      const onlineOrders = periodOrders.filter((o) => o.channel || o.paymentMethod === 'cod' || Number(o.platformFee) > 0);
      if (activeReportId === 'ecom_fees') {
        const byCh = new Map();
        onlineOrders.forEach((o) => {
          const key = o.channel || 'Khác';
          const cur = byCh.get(key) || { channel: key, count: 0, gross: 0, fee: 0 };
          cur.count += 1;
          cur.gross += Number(o.total) || 0;
          cur.fee += Number(o.platformFee) || 0;
          byCh.set(key, cur);
        });
        const rows = Array.from(byCh.values()).map((r) => ({ ...r, net: r.gross - r.fee }));
        return {
          kpis: [
            { label: 'Tổng đơn sàn / Online', value: `${onlineOrders.length} đơn` },
            { label: 'Tổng phí sàn', value: fmtVnd(rows.reduce((s, r) => s + r.fee, 0)) },
            { label: 'Doanh thu sau phí', value: fmtVnd(rows.reduce((s, r) => s + r.net, 0)), accent: true },
          ],
          columns: [
            { key: 'channel', label: 'Sàn / Kênh' },
            { key: 'count', label: 'Số đơn', align: 'right' },
            { key: 'gross', label: 'Doanh thu gốc', align: 'right', money: true },
            { key: 'fee', label: 'Phí sàn', align: 'right', money: true },
            { key: 'net', label: 'Thực nhận', align: 'right', money: true },
          ],
          rows,
        };
      }
      const rows = onlineOrders.map((o) => ({
        id: o.id,
        channel: o.channel || 'Online',
        carrier: o.carrier || '—',
        codStatus: o.codStatus === 'received' ? 'Đã nhận COD' : o.codStatus === 'failed' ? 'Thất bại' : 'Chờ đối soát',
        total: Number(o.total) || 0,
        fee: Number(o.platformFee) || 0,
      }));
      const pendingAmt = onlineOrders
        .filter((o) => o.codStatus !== 'received' && o.codStatus !== 'failed')
        .reduce((s, o) => s + Math.max(0, (Number(o.total) || 0) - (Number(o.platformFee) || 0)), 0);
      return {
        kpis: [
          { label: 'Đơn COD / Sàn', value: `${rows.length} đơn` },
          { label: 'COD chờ về', value: fmtVnd(pendingAmt), accent: true },
        ],
        columns: [
          { key: 'id', label: 'Mã đơn', mono: true },
          { key: 'channel', label: 'Kênh' },
          { key: 'carrier', label: 'ĐVVC' },
          { key: 'codStatus', label: 'Trạng thái COD' },
          { key: 'total', label: 'Tổng đơn', align: 'right', money: true },
          { key: 'fee', label: 'Phí sàn', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'inv_valuation' || activeReportId === 'inv_lowstock') {
      const list = (products || []).filter((p) => {
        if (activeReportId === 'inv_lowstock') {
          const min = Number(p.minStock ?? 5);
          return Number(p.stock || 0) <= min;
        }
        return true;
      });
      const rows = list.map((p) => {
        const stock = Number(p.stock || 0);
        const cost = Number(p.cost || 0);
        return {
          id: p.id,
          name: p.displayName || p.name,
          unit: p.unit || 'cái',
          stock,
          cost,
          value: Math.round(stock * cost),
        };
      });
      const totalVal = rows.reduce((s, r) => s + r.value, 0);
      return {
        kpis: [
          { label: activeReportId === 'inv_lowstock' ? 'Mặt hàng sắp hết' : 'Tổng số mã hàng', value: `${rows.length} mã` },
          { label: 'Tổng giá trị tồn (theo giá vốn)', value: fmtVnd(totalVal), accent: true },
        ],
        columns: [
          { key: 'id', label: 'Mã SP', mono: true },
          { key: 'name', label: 'Tên sản phẩm' },
          { key: 'unit', label: 'ĐVT' },
          { key: 'stock', label: 'Tồn kho', align: 'right' },
          { key: 'cost', label: 'Giá vốn', align: 'right', money: true },
          { key: 'value', label: 'Giá trị tồn', align: 'right', money: true },
        ],
        rows,
      };
    }

    if (activeReportId === 'cust_top') {
      const byCust = new Map();
      validOrders.forEach((o) => {
        const name = (o.customerName || o.customer || '').trim() || 'Khách lẻ';
        const cur = byCust.get(name) || { name, count: 0, spent: 0 };
        cur.count += 1;
        cur.spent += Number(o.total) || 0;
        byCust.set(name, cur);
      });
      const rows = Array.from(byCust.values()).sort((a, b) => b.spent - a.spent);
      return {
        kpis: [
          { label: 'Tổng nhóm khách', value: `${rows.length} khách` },
          { label: 'Tổng doanh số', value: fmtVnd(rows.reduce((s, r) => s + r.spent, 0)), accent: true },
        ],
        columns: [
          { key: 'name', label: 'Khách hàng' },
          { key: 'count', label: 'Số đơn', align: 'right' },
          { key: 'spent', label: 'Tổng chi tiêu', align: 'right', money: true },
        ],
        rows,
      };
    }

    // cust_debt
    const debtItems = (cashbook || []).filter((c) => c.type === 'debt');
    const rows = [
      ...(partners || []).map((p) => ({
        name: p.name || 'Đối tác',
        kind: p.kind === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng',
        phone: p.phone || '—',
        debt: Number(p.debt || 0),
      })),
      ...debtItems.map((d) => ({
        name: d.partner || d.title || 'Công nợ',
        kind: 'Ghi nợ đơn hàng',
        phone: '—',
        debt: Number(d.amount || 0),
      })),
    ].filter((r) => r.debt > 0);
    return {
      kpis: [
        { label: 'Số khoản công nợ', value: `${rows.length} khoản` },
        { label: 'Tổng công nợ', value: fmtVnd(rows.reduce((s, r) => s + r.debt, 0)), accent: true },
      ],
      columns: [
        { key: 'name', label: 'Đối tác / Khoản nợ' },
        { key: 'kind', label: 'Phân loại' },
        { key: 'phone', label: 'SĐT' },
        { key: 'debt', label: 'Số tiền nợ', align: 'right', money: true },
      ],
      rows,
    };
  }, [activeReportId, orders, products, cashbook, partners, period]);

  const handleExportExcel = () => {
    if (!reportData || !activeReportMeta) return;
    const sheetRows = reportData.rows.map((r) => {
      const obj = {};
      reportData.columns.forEach((col) => {
        obj[col.label] = r[col.key];
      });
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
    XLSX.writeFile(wb, `FileDiLam_${activeReportId}_${period}.xlsx`);
  };

  if (activeReportMeta && reportData) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
        <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setActiveReportId('')}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
              <span>Danh sách báo cáo</span>
            </button>
            <FilterDropdown
              label="Kỳ báo cáo"
              value={period}
              onChange={(v) => onChangePeriod?.(v)}
              options={PERIOD_OPTIONS.map((p) => ({ value: p.id, label: p.label }))}
            />
            <span className="text-xs font-semibold text-slate-800 truncate pl-1">
              {activeReportMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={reportData.rows.length === 0}
              className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Xuất Excel</span>
            </button>
          </div>
        </header>

        {/* KPI Strip đồng bộ 100% với CustomersPage / OrdersPage */}
        <div className="px-5 py-3 border-b border-slate-100 grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
          {reportData.kpis.map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <div className="text-[11px] font-light text-slate-900">{k.label}</div>
              <div className={`text-sm font-bold font-heading mt-0.5 tabular-nums ${k.accent ? 'text-[var(--fdl-primary-text)]' : 'text-slate-900'}`}>
                {k.value}
              </div>
            </div>
          ))}
        </div>

        {/* Full-Bleed Table */}
        <div className="flex-1 min-h-0 overflow-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                {reportData.columns.map((col) => (
                  <th
                    key={col.key}
                    className={`sticky top-0 z-20 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.columns.length} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                    Chưa có dữ liệu phát sinh trong kỳ đã chọn.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                  >
                    {reportData.columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-3.5 py-2.5 text-[13px] ${
                          col.align === 'right' ? 'text-right tabular-nums' : 'text-left'
                        } ${col.mono ? 'font-mono text-xs font-semibold text-slate-900' : 'text-slate-800'}`}
                      >
                        {col.money ? fmtVnd(row[col.key]) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng đồng bộ 100% với CustomersPage / OrdersPage */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <div className="relative w-56 max-w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên báo cáo..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FilterDropdown
            label="Kỳ báo cáo"
            value={period}
            onChange={(v) => onChangePeriod?.(v)}
            options={PERIOD_OPTIONS.map((p) => ({ value: p.id, label: p.label }))}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onGoOverview && (
            <button
              type="button"
              onClick={onGoOverview}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
              <span>Tổng quan Lời / Lỗ</span>
            </button>
          )}
        </div>
      </header>

      {/* Flat Editorial Full-Bleed 3-Column Reports Hub */}
      <div className="flex-1 min-h-0 overflow-auto px-5 py-5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-8 gap-y-8 w-full">
          {filteredGroups.map((group) => {
            const Icon = group.icon;
            return (
              <section key={group.id}>
                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200">
                  <Icon className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                  <h2 className="text-[13px] font-semibold font-heading text-slate-900">
                    {group.title}
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveReportId(item.id)}
                      className="w-full flex items-center justify-between gap-3 py-3 px-2 text-left text-[13px] font-medium text-slate-700 hover:text-[var(--fdl-primary-text)] hover:bg-slate-50/80 transition-colors"
                    >
                      <span>{item.label}</span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
