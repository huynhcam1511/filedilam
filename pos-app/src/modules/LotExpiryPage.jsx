import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  PackageX,
  Plus,
  Printer,
  Search,
  Sparkles,
  Tag,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import { translateAppError } from '../services/errorMessages';
import {
  formatExpiryDmy,
  getExpiryAlertMeta,
  normalizeExpiryIso,
  sortLotsFefo,
} from '../services/inventoryLots';
import {
  createLossAdjustmentTransaction,
  generateRecordId,
  saveProductLotTransaction,
  scrapOrAdjustLotTransaction,
} from '../services/posStore';
import { getTodayKey } from '../services/quota';

const formatVnd = (n) => `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0))} đ`;

export default function LotExpiryPage({
  user = null,
  wsId = '',
  isDemoMode = false,
  preset = null,
  products = [],
  orders = [],
  productLots = [],
  lossAdjustments = [],
  onLocalLotSave,
  onLocalProductPatch,
  onLocalLossAdjustmentAdd,
  onPromotionCreate,
  onToast,
}) {
  const [mainTab, setMainTab] = useState('lots'); // 'lots' | 'gpp'
  const [query, setQuery] = useState('');
  const [bucketFilter, setBucketFilter] = useState('ALL'); // 'ALL' | '30' | '60' | '90' | 'expired'
  const [saving, setSaving] = useState(false);

  // Add/Edit Lot drawer
  const [lotDrawerOpen, setLotDrawerOpen] = useState(false);
  const [lotForm, setLotForm] = useState({
    productId: (products || []).find((p) => p && !p.isMaterial)?.id || products[0]?.id || '',
    lotCode: '',
    mfgDate: getTodayKey(),
    expiryDate: '',
    qty: '10',
    cost: '',
    registrationNo: '',
    supplierName: '',
    ingredientsNote: '',
  });

  // Batch Recall Lookup drawer
  const [recallDrawerOpen, setRecallDrawerOpen] = useState(false);
  const [recallLotQuery, setRecallLotQuery] = useState('');

  // Confirm dialogs
  const [confirmMarkdownLot, setConfirmMarkdownLot] = useState(null);
  const [confirmScrapLot, setConfirmScrapLot] = useState(null);
  const [printLabelLot, setPrintLabelLot] = useState(null);

  // GPP Temperature / Humidity Log state (PHASE 10.6)
  const [gppDrawerOpen, setGppDrawerOpen] = useState(false);
  const [gppForm, setGppForm] = useState({
    session: 'Sáng (08:00)',
    area: 'Kho thuốc chính',
    temperatureC: '24.5',
    humidityPct: '58',
    note: '',
  });

  const todayIso = useMemo(() => getTodayKey(), []);

  const productsById = useMemo(() => {
    const map = new Map();
    (products || []).forEach((p) => {
      if (p?.id) map.set(p.id, p);
    });
    return map;
  }, [products]);

  const productOptions = useMemo(() => {
    const list = (products || []).filter((p) => p && p.active !== false);
    if (list.length === 0) return [{ value: '', label: 'Chưa có sản phẩm' }];
    return list.map((p) => ({
      value: p.id,
      label: `${p.displayName || p.name} (${p.unit || 'ĐV'})`,
    }));
  }, [products]);

  // Merge SSOT from productLots subcollection + products[].lots
  const mergedLots = useMemo(() => {
    const map = new Map();
    const pushLot = (lot, fallbackProd = null) => {
      if (!lot || lot.active === false || lot.status === 'cancelled' || lot.status === 'scrapped') return;
      const pid = lot.productId || fallbackProd?.id || '';
      const prod = productsById.get(pid) || fallbackProd;
      const key = lot.id || `${pid}::${lot.lotCode || ''}::${lot.expiryDate || ''}`;
      const existing = map.get(key);
      const qty = Number(lot.qty) || 0;
      if (qty <= 0 && existing) return;
      map.set(key, {
        ...existing,
        ...lot,
        productId: pid,
        productName: lot.productName || prod?.displayName || prod?.name || 'Sản phẩm theo lô',
        unit: lot.unit || prod?.unit || 'ĐV',
        price: Number(prod?.price) || 0,
        cost: Number(lot.cost ?? prod?.cost ?? 0) || 0,
        expiryDate: normalizeExpiryIso(lot.expiryDate),
      });
    };

    (products || []).forEach((p) => {
      if (!p || !Array.isArray(p.lots)) return;
      p.lots.forEach((l) => pushLot(l, p));
    });
    (productLots || []).forEach((l) => pushLot(l, null));

    return sortLotsFefo(Array.from(map.values())).map((l) => ({
      ...l,
      alert: getExpiryAlertMeta(l.expiryDate, todayIso, 90),
    }));
  }, [products, productLots, productsById, todayIso]);

  const kpiStats = useMemo(() => {
    let le30 = 0;
    let le60 = 0;
    let le90 = 0;
    let expired = 0;
    mergedLots.forEach((l) => {
      const d = l.alert?.daysLeft;
      if (d === null || d === undefined) return;
      if (d < 0) expired += 1;
      else {
        if (d <= 30) le30 += 1;
        if (d <= 60) le60 += 1;
        if (d <= 90) le90 += 1;
      }
    });
    return { le30, le60, le90, expired };
  }, [mergedLots]);

  const filteredLots = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mergedLots.filter((l) => {
      const d = l.alert?.daysLeft;
      if (bucketFilter === 'expired') {
        if (d === null || d >= 0) return false;
      } else if (bucketFilter === '30') {
        if (d === null || d < 0 || d > 30) return false;
      } else if (bucketFilter === '60') {
        if (d === null || d < 0 || d > 60) return false;
      } else if (bucketFilter === '90') {
        if (d === null || d < 0 || d > 90) return false;
      }
      if (!q) return true;
      return (
        String(l.lotCode || '').toLowerCase().includes(q) ||
        String(l.productName || '').toLowerCase().includes(q) ||
        String(l.registrationNo || '').toLowerCase().includes(q) ||
        String(l.supplierName || '').toLowerCase().includes(q)
      );
    });
  }, [mergedLots, bucketFilter, query]);

  // Batch Recall Lookup across all orders
  const recallMatches = useMemo(() => {
    const needle = recallLotQuery.trim().toLowerCase();
    if (!needle) return [];
    const out = [];
    (orders || []).forEach((ord) => {
      if (!ord || ord.status === 'cancelled' || ord.shippingStatus === 'cancelled') return;
      const items = Array.isArray(ord.items) ? ord.items : [];
      items.forEach((it) => {
        const allocs = Array.isArray(it?.lotAllocations) ? it.lotAllocations : [];
        const matchedAlloc = allocs.filter((a) =>
          String(a?.lotCode || '').toLowerCase().includes(needle)
        );
        const directMatch =
          String(it?.lotCode || '').toLowerCase().includes(needle) ||
          String(ord?.lotCode || '').toLowerCase().includes(needle);
        if (matchedAlloc.length > 0 || directMatch) {
          out.push({
            orderId: ord.id,
            dateStr: ord.dateStr || ord.date || '',
            customerName: ord.customerName || 'Khách lẻ',
            customerPhone: ord.customerPhone || '',
            productName: it.name || it.productName || 'Sản phẩm',
            qty: matchedAlloc.length > 0
              ? matchedAlloc.reduce((s, a) => s + (Number(a.qty) || 0), 0)
              : Number(it.qty) || 1,
            lotCodes: matchedAlloc.length > 0
              ? matchedAlloc.map((a) => a.lotCode).join(', ')
              : it.lotCode || ord.lotCode || recallLotQuery,
          });
        }
      });
    });
    return out;
  }, [orders, recallLotQuery]);

  // GPP Temperature / Humidity Logs
  const gppLogs = useMemo(
    () =>
      (lossAdjustments || [])
        .filter((a) => a && a.active !== false && a.entryType === 'gpp_log')
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    [lossAdjustments]
  );

  const handleSaveLot = async (e) => {
    e.preventDefault();
    if (!lotForm.productId) {
      onToast?.('Vui lòng chọn sản phẩm.', 'error');
      return;
    }
    const expIso = normalizeExpiryIso(lotForm.expiryDate);
    if (!expIso) {
      onToast?.('Vui lòng nhập Hạn sử dụng hợp lệ (YYYY-MM-DD hoặc dd/mm/yyyy).', 'error');
      return;
    }
    const qtyNum = Number(lotForm.qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      onToast?.('Số lượng lô phải lớn hơn 0.', 'error');
      return;
    }

    setSaving(true);
    try {
      const prod = productsById.get(lotForm.productId);
      const res = await saveProductLotTransaction({
        wsId,
        productId: lotForm.productId,
        lot: {
          productId: lotForm.productId,
          productName: prod?.displayName || prod?.name || 'Sản phẩm',
          lotCode: lotForm.lotCode.trim() || `LOT-${expIso.replace(/-/g, '')}`,
          mfgDate: normalizeExpiryIso(lotForm.mfgDate),
          expiryDate: expIso,
          qty: qtyNum,
          cost: Number(lotForm.cost) || Number(prod?.cost) || 0,
          registrationNo: lotForm.registrationNo.trim(),
          supplierName: lotForm.supplierName.trim(),
          ingredientsNote: lotForm.ingredientsNote.trim(),
        },
        isDemoMode,
      });
      onLocalLotSave?.(res.lot);
      if (prod) {
        const nextLots = [...(Array.isArray(prod.lots) ? prod.lots : [])];
        const idx = nextLots.findIndex((l) => l.id === res.lot.id || l.lotCode === res.lot.lotCode);
        if (idx >= 0) nextLots[idx] = res.lot;
        else nextLots.push(res.lot);
        const nextStock = nextLots
          .filter((l) => l && l.active !== false && l.status !== 'cancelled')
          .reduce((s, l) => s + Math.max(0, Number(l.qty) || 0), 0);
        onLocalProductPatch?.([{ ...prod, trackExpiry: true, lots: nextLots, stock: nextStock }]);
      }
      onToast?.(`Đã lưu lô hàng ${res.lot.lotCode} (HSD ${formatExpiryDmy(res.lot.expiryDate)})`, 'success');
      setLotDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu lô hàng.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmMarkdown = async () => {
    if (!confirmMarkdownLot) return;
    const promo = {
      id: generateRecordId('PRM'),
      isDemo: false,
      label: `Xả cận date ${confirmMarkdownLot.productName} (-30%)`,
      type: 'percent',
      val: 30,
      target: 'Theo Sản phẩm',
      targetProductId: confirmMarkdownLot.productId,
      lotCode: confirmMarkdownLot.lotCode,
      minOrder: 0,
      reason: `Xả lô ${confirmMarkdownLot.lotCode} (HSD ${formatExpiryDmy(confirmMarkdownLot.expiryDate)})`,
      active: true,
      status: 'active',
    };
    await onPromotionCreate?.(promo);
    onToast?.(`Đã tạo khuyến mãi -30% cho lô ${confirmMarkdownLot.lotCode}`, 'success');
  };

  const handleConfirmScrap = async () => {
    if (!confirmScrapLot) return;
    setSaving(true);
    try {
      const res = await scrapOrAdjustLotTransaction({
        user,
        wsId,
        lot: confirmScrapLot,
        productId: confirmScrapLot.productId,
        qty: confirmScrapLot.qty,
        reason: `Xuất hủy lô ${confirmScrapLot.lotCode} (HSD ${formatExpiryDmy(confirmScrapLot.expiryDate)})`,
        isDemoMode,
      });
      onLocalLossAdjustmentAdd?.(res.adjustment);
      onLocalLotSave?.({ ...confirmScrapLot, qty: 0, status: 'scrapped', active: false });
      const prod = productsById.get(confirmScrapLot.productId);
      if (prod) {
        const nextLots = (Array.isArray(prod.lots) ? prod.lots : []).map((l) =>
          l.id === confirmScrapLot.id || l.lotCode === confirmScrapLot.lotCode
            ? { ...l, qty: 0, active: false }
            : l
        );
        onLocalProductPatch?.([
          {
            ...prod,
            lots: nextLots,
            stock: Math.max(0, (Number(prod.stock) || 0) - (Number(confirmScrapLot.qty) || 0)),
          },
        ]);
      }
      onToast?.(`Đã xuất hủy lô ${confirmScrapLot.lotCode} (${res.adjustment.id})`, 'success');
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể xuất hủy lô.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGppLog = async (e) => {
    e.preventDefault();
    const temp = Number(gppForm.temperatureC);
    const hum = Number(gppForm.humidityPct);
    const gppOk = temp >= 15 && temp <= 30 && hum <= 75;
    setSaving(true);
    try {
      const res = await createLossAdjustmentTransaction({
        user,
        wsId,
        adjustment: {
          entryType: 'gpp_log',
          qty: 0,
          temperatureC: temp,
          humidityPct: hum,
          session: gppForm.session,
          area: gppForm.area,
          gppCompliant: gppOk,
          reason: `${gppForm.session} • ${gppForm.area}: ${temp}°C / ${hum}% (${gppOk ? 'Đạt chuẩn GPP' : 'Cảnh báo vượt ngưỡng GPP'})${gppForm.note ? ` • ${gppForm.note}` : ''}`,
        },
        isDemoMode,
      });
      onLocalLossAdjustmentAdd?.(res.adjustment);
      onToast?.(`Đã ghi nhật ký nhiệt độ/độ ẩm ${res.adjustment.id}`, 'success');
      setGppDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể lưu nhật ký GPP.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* 1-Row Sticky Toolbar */}
      <header className="sm:sticky sm:top-0 z-30 shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
          <span className="text-sm font-bold text-slate-900 truncate">
            {preset?.moduleLabels?.lot_expiry || 'Lô hàng & Hạn sử dụng (FEFO)'}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {mainTab === 'lots' && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm số lô, SĐK, tên SP..."
                  className="h-9 pl-8 pr-3 w-44 sm:w-56 rounded-lg border border-slate-200 text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setRecallDrawerOpen(true)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Thu hồi theo lô</span>
              </button>
              <button
                type="button"
                onClick={() => setLotDrawerOpen(true)}
                className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nhập / Thêm lô</span>
              </button>
            </>
          )}
          {mainTab === 'gpp' && (
            <button
              type="button"
              onClick={() => setGppDrawerOpen(true)}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Thermometer className="w-3.5 h-3.5" />
              <span>Ghi sổ Nhiệt độ / Độ ẩm</span>
            </button>
          )}
        </div>
      </header>

      {/* 4 Flat Divider KPI Alert Cards */}
      <div className="shrink-0 grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white">
        <button
          type="button"
          onClick={() => setBucketFilter((prev) => (prev === '30' ? 'ALL' : '30'))}
          className={`px-4 py-2.5 text-left transition ${bucketFilter === '30' ? 'bg-amber-50/70' : 'hover:bg-slate-50'}`}
        >
          <div className="text-[11px] font-light text-slate-600">Cận date &le; 30 ngày</div>
          <div className="text-sm font-bold text-amber-700 tabular-nums mt-0.5">{kpiStats.le30} lô</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter((prev) => (prev === '60' ? 'ALL' : '60'))}
          className={`px-4 py-2.5 text-left transition ${bucketFilter === '60' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
        >
          <div className="text-[11px] font-light text-slate-600">Cận date &le; 60 ngày</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.le60} lô</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter((prev) => (prev === '90' ? 'ALL' : '90'))}
          className={`px-4 py-2.5 text-left transition ${bucketFilter === '90' ? 'bg-slate-100' : 'hover:bg-slate-50'}`}
        >
          <div className="text-[11px] font-light text-slate-600">Theo dõi &le; 90 ngày</div>
          <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{kpiStats.le90} lô</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter((prev) => (prev === 'expired' ? 'ALL' : 'expired'))}
          className={`px-4 py-2.5 text-left transition ${bucketFilter === 'expired' ? 'bg-rose-50/70' : 'hover:bg-slate-50'}`}
        >
          <div className="text-[11px] font-light text-slate-600">Đã hết hạn / Cần xử lý</div>
          <div className={`text-sm font-bold tabular-nums mt-0.5 ${kpiStats.expired > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {kpiStats.expired} lô
          </div>
        </button>
      </div>

      {/* Main Tabs: FEFO Lots vs GPP Temp/Humidity Log */}
      <div className="shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 flex items-center gap-6">
        <button
          type="button"
          onClick={() => setMainTab('lots')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition ${
            mainTab === 'lots'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Danh sách Lô &amp; HSD FEFO ({filteredLots.length})
        </button>
        <button
          type="button"
          onClick={() => setMainTab('gpp')}
          className={`py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap inline-flex items-center gap-1.5 transition ${
            mainTab === 'gpp'
              ? 'border-[var(--fdl-primary)] text-[var(--fdl-primary-text)]'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Thermometer className="w-3.5 h-3.5" />
          <span>Nhật ký Nhiệt độ / Độ ẩm Kho GPP ({gppLogs.length})</span>
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto fdl-thin-scroll bg-white">
        {mainTab === 'lots' && (
          <>
            <div className="hidden md:block">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Số lô / Mã lô</th>
                    <th className="py-2.5 px-3">Sản phẩm</th>
                    <th className="py-2.5 px-3">SĐK / Nguồn gốc</th>
                    <th className="py-2.5 px-3">NSX / HSD</th>
                    <th className="py-2.5 px-3 text-right">Tồn lô</th>
                    <th className="py-2.5 px-3">Cảnh báo FEFO</th>
                    <th className="py-2.5 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLots.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-500 font-light">
                        Không có lô hàng nào phù hợp điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    filteredLots.map((lot) => {
                      const dLeft = lot.alert?.daysLeft;
                      const isExpired = dLeft !== null && dLeft < 0;
                      const isSoon = dLeft !== null && dLeft >= 0 && dLeft <= 30;
                      return (
                        <tr key={lot.id || `${lot.productId}-${lot.lotCode}`} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            <div>{lot.lotCode || lot.id}</div>
                            <div className="text-[11px] font-light text-slate-500">{lot.id}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{lot.productName}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums">Vốn: {formatVnd(lot.cost)}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div>{lot.registrationNo ? `SĐK: ${lot.registrationNo}` : '—'}</div>
                            <div className="text-[11px] text-slate-500">{lot.supplierName || 'NCC nội bộ'}</div>
                          </td>
                          <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                            <div className="text-slate-600 text-[11px]">NSX: {formatExpiryDmy(lot.mfgDate) || '—'}</div>
                            <div className="font-semibold text-slate-900">HSD: {formatExpiryDmy(lot.expiryDate) || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                            {lot.qty} {lot.unit}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold ${
                                isExpired
                                  ? 'text-rose-600'
                                  : isSoon
                                  ? 'text-amber-700'
                                  : 'text-emerald-700' // semantic-status
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  isExpired
                                    ? 'bg-rose-500'
                                    : isSoon
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600' // semantic-status
                                }`}
                              />
                              <span>{lot.alert?.label || 'Đang theo dõi'}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {!isExpired && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmMarkdownLot(lot)}
                                  className="h-7 px-2.5 rounded-md border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold"
                                >
                                  Xả cận date -30%
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintLabelLot(lot)}
                                title="In tem NSX-HSD"
                                className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRecallLotQuery(lot.lotCode || '');
                                  setRecallDrawerOpen(true);
                                }}
                                title="Truy xuất đơn mua lô này"
                                className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] text-slate-700"
                              >
                                Truy xuất
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmScrapLot(lot)}
                                title="Xuất hủy lô"
                                className="h-7 w-7 rounded-md border border-slate-200 bg-white hover:bg-rose-50 text-rose-600 inline-flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <MobileListView
              isEmpty={filteredLots.length === 0}
              emptyText="Không có lô hàng nào phù hợp."
            >
              {filteredLots.map((lot) => (
                <MobileListRow
                  key={lot.id || `${lot.productId}-${lot.lotCode}`}
                  title={lot.productName}
                  rightTop={`${lot.qty} ${lot.unit}`}
                  subtitle={`${lot.lotCode || lot.id} • HSD: ${formatExpiryDmy(lot.expiryDate)}`}
                  rightBottom={
                    <span className={lot.alert?.level === 'expired' ? 'text-rose-600 font-semibold' : 'text-amber-700 font-semibold'}>
                      {lot.alert?.label}
                    </span>
                  }
                  footer={
                    <div className="w-full flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmMarkdownLot(lot)}
                        className="h-8 px-2.5 rounded-md border border-[var(--fdl-primary-border)] text-[var(--fdl-primary-text)] text-xs font-semibold"
                      >
                        Xả -30%
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmScrapLot(lot)}
                        className="h-8 px-2.5 rounded-md border border-rose-200 text-rose-600 text-xs font-semibold"
                      >
                        Xuất hủy
                      </button>
                    </div>
                  }
                />
              ))}
            </MobileListView>
          </>
        )}

        {mainTab === 'gpp' && (
          <div className="p-4 xl:p-5 space-y-3">
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 text-xs text-slate-700">
              Chuẩn GPP Nhà thuốc: Nhiệt độ bảo quản khuyến nghị <strong>15°C – 30°C</strong>, Độ ẩm <strong>&le; 75%</strong> (Ghi nhận 2 lần Sáng/Chiều).
            </div>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <tr>
                    <th className="py-2.5 px-4">Mã ghi</th>
                    <th className="py-2.5 px-3">Ngày / Buổi đo</th>
                    <th className="py-2.5 px-3">Khu vực kho</th>
                    <th className="py-2.5 px-3 text-right">Nhiệt độ</th>
                    <th className="py-2.5 px-3 text-right">Độ ẩm</th>
                    <th className="py-2.5 px-3">Nhân viên đo</th>
                    <th className="py-2.5 px-4">Kết luận</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {gppLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500 font-light">
                        Chưa có bản ghi nhiệt độ/độ ẩm GPP nào. Bấm &ldquo;Ghi sổ Nhiệt độ / Độ ẩm&rdquo; để thêm.
                      </td>
                    </tr>
                  ) : (
                    gppLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">{log.id}</td>
                        <td className="py-2.5 px-3">
                          <div>{log.dateStr || formatExpiryDmy(log.date)}</div>
                          <div className="text-[11px] text-slate-500">{log.session || 'Định kỳ'}</div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{log.area || 'Kho thuốc chính'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{log.temperatureC ?? '—'}°C</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{log.humidityPct ?? '—'}%</td>
                        <td className="py-2.5 px-3 text-slate-700">{log.staffName || 'Dược sĩ'}</td>
                        <td className="py-2.5 px-4">
                          <span className={log.gppCompliant === false ? 'text-rose-600 font-semibold' : 'text-emerald-700 font-semibold'}> {/* // semantic-status */}
                            {log.reason || 'Đạt chuẩn GPP'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Add / Merge Lot Drawer */}
      <SideDrawer
        open={lotDrawerOpen}
        onClose={() => setLotDrawerOpen(false)}
        title="Nhập / Thêm Lô hàng & Hạn sử dụng (LOT-)"
        subtitle="Tự động gộp nếu trùng Số lô & Hạn sử dụng, ưu tiên xuất kho theo FEFO"
        widthClass="max-w-lg"
        onSubmit={handleSaveLot}
        footer={
          <>
            <button
              type="button"
              onClick={() => setLotDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Lưu lô hàng'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Sản phẩm</label>
            <SaasSelect
              size="md"
              value={lotForm.productId}
              onChange={(val) => setLotForm((p) => ({ ...p, productId: val }))}
              options={productOptions}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số lô (LOT Code)</label>
              <input
                type="text"
                value={lotForm.lotCode}
                onChange={(e) => setLotForm((p) => ({ ...p, lotCode: e.target.value }))}
                placeholder="VD: LOT-2027A"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số đăng ký (SĐK)</label>
              <input
                type="text"
                value={lotForm.registrationNo}
                onChange={(e) => setLotForm((p) => ({ ...p, registrationNo: e.target.value }))}
                placeholder="VD: VD-34901-24"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 font-mono text-base lg:text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày sản xuất (NSX)</label>
              <input
                type="date"
                value={lotForm.mfgDate}
                onChange={(e) => setLotForm((p) => ({ ...p, mfgDate: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Hạn sử dụng (HSD) *</label>
              <input
                type="date"
                value={lotForm.expiryDate}
                onChange={(e) => setLotForm((p) => ({ ...p, expiryDate: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số lượng nhập lô *</label>
              <input
                type="number"
                min="0.01"
                step="any"
                value={lotForm.qty}
                onChange={(e) => setLotForm((p) => ({ ...p, qty: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giá vốn lô</label>
              <input
                type="number"
                min="0"
                value={lotForm.cost}
                onChange={(e) => setLotForm((p) => ({ ...p, cost: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nhà cung cấp / Nguồn gốc</label>
            <input
              type="text"
              value={lotForm.supplierName}
              onChange={(e) => setLotForm((p) => ({ ...p, supplierName: e.target.value }))}
              placeholder="Tên công ty dược / Xưởng sản xuất"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Thành phần (In lên tem HSD)</label>
            <input
              type="text"
              value={lotForm.ingredientsNote}
              onChange={(e) => setLotForm((p) => ({ ...p, ingredientsNote: e.target.value }))}
              placeholder="VD: Bột mì, bơ Pháp, đường tinh luyện..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Batch Recall Lookup Drawer */}
      <SideDrawer
        open={recallDrawerOpen}
        onClose={() => setRecallDrawerOpen(false)}
        title="Truy xuất & Thu hồi theo Số lô"
        subtitle="Tìm nhanh toàn bộ hóa đơn khách hàng đã mua lô hàng lỗi"
        widthClass="max-w-lg"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={recallLotQuery}
              onChange={(e) => setRecallLotQuery(e.target.value)}
              placeholder="Nhập Số lô cần truy xuất (VD: LOT-012027A)"
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 font-mono text-base lg:text-xs"
            />
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-200">
            {!recallLotQuery.trim() ? (
              <div className="py-8 text-center text-xs font-light text-slate-500">
                Nhập mã Số lô để tra cứu danh sách đơn hàng đã xuất bán từ lô đó.
              </div>
            ) : recallMatches.length === 0 ? (
              <div className="py-8 text-center text-xs font-light text-slate-500">
                Chưa phát hiện đơn hàng nào xuất bán Số lô &ldquo;{recallLotQuery}&rdquo;.
              </div>
            ) : (
              recallMatches.map((m, idx) => (
                <div key={`${m.orderId}-${idx}`} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">{m.orderId}</span>
                    <span className="text-[11px] text-slate-500">{m.dateStr}</span>
                  </div>
                  <div className="font-medium text-slate-900">
                    {m.customerName} {m.customerPhone ? `• ${m.customerPhone}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    {m.productName} &bull; SL: <strong className="tabular-nums">{m.qty}</strong> &bull; Lô: {m.lotCodes}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SideDrawer>

      {/* GPP Temp/Humidity Drawer */}
      <SideDrawer
        open={gppDrawerOpen}
        onClose={() => setGppDrawerOpen(false)}
        title="Ghi Sổ Nhiệt độ / Độ ẩm Kho GPP"
        subtitle="Lưu nhật ký theo dõi điều kiện bảo quản chuẩn GPP"
        widthClass="max-w-md"
        onSubmit={handleSaveGppLog}
        footer={
          <>
            <button
              type="button"
              onClick={() => setGppDrawerOpen(false)}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              {saving ? 'Đang lưu...' : 'Ghi nhật ký GPP'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Buổi đo</label>
            <SaasSelect
              size="md"
              value={gppForm.session}
              onChange={(val) => setGppForm((p) => ({ ...p, session: val }))}
              options={['Sáng (08:00)', 'Chiều (14:00)', 'Kiểm tra đột xuất']}
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Khu vực đo</label>
            <input
              type="text"
              value={gppForm.area}
              onChange={(e) => setGppForm((p) => ({ ...p, area: e.target.value }))}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Nhiệt độ (°C)</label>
              <input
                type="number"
                step="0.1"
                value={gppForm.temperatureC}
                onChange={(e) => setGppForm((p) => ({ ...p, temperatureC: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Độ ẩm (%)</label>
              <input
                type="number"
                step="1"
                value={gppForm.humidityPct}
                onChange={(e) => setGppForm((p) => ({ ...p, humidityPct: e.target.value }))}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ghi chú xử lý</label>
            <input
              type="text"
              value={gppForm.note}
              onChange={(e) => setGppForm((p) => ({ ...p, note: e.target.value }))}
              placeholder="Bật điều hòa / máy hút ẩm..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-base lg:text-xs"
            />
          </div>
        </div>
      </SideDrawer>

      {/* Print HSD Label Modal */}
      {printLabelLot && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setPrintLabelLot(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 print:hidden">
              <div className="text-sm font-bold text-slate-900">Tem NSX – HSD – Thành phần</div>
              <button
                type="button"
                onClick={() => setPrintLabelLot(null)}
                className="p-1 text-slate-500 hover:bg-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="border border-dashed border-slate-400 rounded p-3 text-xs space-y-1">
              <div className="font-bold text-slate-900">{printLabelLot.productName}</div>
              <div className="font-mono text-[11px]">Số lô: {printLabelLot.lotCode}</div>
              <div className="tabular-nums">NSX: {formatExpiryDmy(printLabelLot.mfgDate) || '—'}</div>
              <div className="tabular-nums font-bold">HSD: {formatExpiryDmy(printLabelLot.expiryDate)}</div>
              {printLabelLot.ingredientsNote && (
                <div className="text-[11px] text-slate-600">Thành phần: {printLabelLot.ingredientsNote}</div>
              )}
            </div>
            <div className="flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> In tem HSD
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmMarkdownLot)}
        tone="primary"
        title={`Tạo KM Xả cận date -30% cho ${confirmMarkdownLot?.lotCode || ''}?`}
        description={`Hệ thống sẽ tự động tạo chương trình giảm 30% cho "${confirmMarkdownLot?.productName || ''}" (HSD ${formatExpiryDmy(confirmMarkdownLot?.expiryDate)}) để thu hồi vốn nhanh tại POS.`}
        confirmLabel="Tạo khuyến mãi -30%"
        onConfirm={handleConfirmMarkdown}
        onClose={() => setConfirmMarkdownLot(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmScrapLot)}
        tone="danger"
        title={`Xuất hủy lô ${confirmScrapLot?.lotCode || ''}?`}
        description={`Thao tác này sẽ xuất hủy ${confirmScrapLot?.qty || 0} ${confirmScrapLot?.unit || ''} của "${confirmScrapLot?.productName || ''}", trừ tồn kho và ghi nhận chi phí hủy vào ADJ-.`}
        confirmLabel="Xác nhận xuất hủy"
        onConfirm={handleConfirmScrap}
        onClose={() => setConfirmScrapLot(null)}
      />
    </div>
  );
}
